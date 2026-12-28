const express = require('express');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const pool = require('../config/db');
const router = express.Router();

// helper: run a query and send rows (numbers as real numbers, not strings)
const send = (sql, params = []) => async (req, res) => {
  try {
    const r = await pool.query(typeof sql === 'function' ? sql(req) : sql,
                               typeof params === 'function' ? params(req) : params);
    res.json(r.rows);
  } catch (e) { res.status(500).json({ error: e.message }); }
};

// big numbers at the top of the dashboard
router.get('/admin/summary', async (req, res) => {
  try {
    const r = await pool.query(`
      SELECT
        (SELECT COALESCE(SUM(toll_deducted),0)::float8 FROM Toll_Transit_Trip
          WHERE exit_time > NOW() - INTERVAL '30 days')                    AS revenue_30d,
        (SELECT COUNT(*)::int FROM Toll_Transit_Trip
          WHERE (entry_time AT TIME ZONE 'Asia/Karachi')::date =
                (NOW()      AT TIME ZONE 'Asia/Karachi')::date)            AS trips_today,
        (SELECT COALESCE(SUM(fine_amount),0)::float8 FROM E_Challan_Ticket
          WHERE payment_status = 'Unpaid')                                 AS unpaid_fines,
        (SELECT COUNT(*)::int FROM Highway_Incident WHERE status <> 'Cleared') AS open_incidents,
        (SELECT COUNT(*)::int FROM Patrol_Fleet_Unit
          WHERE operational_status IN ('Available','On Patrol'))           AS units_ready,
        (SELECT COUNT(*)::int FROM Patrol_Fleet_Unit)                      AS units_total`);
    res.json(r.rows[0]);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ?days=14 (1-90)
router.get('/admin/revenue-daily', send(
  `SELECT day::text AS day, trips, toll_collected::float8 AS toll_collected
   FROM v_daily_revenue
   WHERE day >= (NOW() AT TIME ZONE 'Asia/Karachi')::date - $1::int
   ORDER BY day`,
  (req) => { const d = parseInt(req.query.days, 10); return [d >= 1 && d <= 90 ? d : 14]; }));

router.get('/admin/plaza-traffic', send(
  `SELECT plaza_code, interchange, trips, toll_collected::float8 AS toll_collected
   FROM v_plaza_traffic ORDER BY plaza_id`));

router.get('/admin/violations', send(
  `SELECT violation_type, challans, total_fines::float8 AS total_fines,
          unpaid_fines::float8 AS unpaid_fines
   FROM v_violation_summary ORDER BY challans DESC`));

router.get('/admin/incident-response', send(
  `SELECT incident_type, incidents, still_open, avg_response_mins::float8 AS avg_response_mins
   FROM v_incident_response ORDER BY incident_type`));

router.get('/admin/fleet-status', send(
  `SELECT operational_status, units FROM v_fleet_status ORDER BY units DESC`));

router.get('/admin/top-offenders', send(
  `SELECT motorist_id, motorist, demerit_points, license_status, challans,
          total_fines::float8 AS total_fines
   FROM v_top_offenders ORDER BY demerit_points DESC, total_fines DESC LIMIT 5`));


/* ====================================================================
   UPGRADE: challan register (filters + CSV) and "Add motorist"
   (all routes here are admin-only: security.js guards /api/admin)
   ==================================================================== */

const STATUSES = ['Unpaid', 'Paid', 'Disputed', 'Waived'];

// builds WHERE + params from ?status=&type=&q=&from=&to=
function challanFilter(q) {
  const where = [], params = [];
  const add = (sql, v) => { params.push(v); where.push(sql.replace('?', '$' + params.length)); };
  if (STATUSES.includes(q.status)) add('c.payment_status = ?', q.status);
  if (q.type) add('c.violation_type = ?', String(q.type));
  if (q.q) {
    params.push('%' + String(q.q).trim() + '%');
    const n = '$' + params.length;
    where.push(`(v.plate_no ILIKE ${n} OR m.first_name || ' ' || m.last_name ILIKE ${n})`);
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(q.from || '')) add('c.issued_at >= ?::date', q.from);
  if (/^\d{4}-\d{2}-\d{2}$/.test(q.to || ''))   add("c.issued_at < (?::date + 1)", q.to);
  return { sql: where.length ? 'WHERE ' + where.join(' AND ') : '', params };
}

const CHALLAN_FROM = `
  FROM E_Challan_Ticket c
  JOIN Registered_Vehicle v ON v.vehicle_id = c.vehicle_id
  JOIN Motorist m ON m.motorist_id = v.motorist_id`;

// list + totals for the filtered set
router.get('/admin/challans', async (req, res) => {
  const f = challanFilter(req.query);
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 200, 1), 1000);
  try {
    const rows = await pool.query(
      `SELECT c.challan_id, v.plate_no, m.first_name || ' ' || m.last_name AS motorist,
              c.violation_type, c.recorded_speed_kmh::float8 AS speed,
              c.fine_amount::float8 AS fine, c.demerit_added, c.issued_at,
              c.payment_status, c.trip_id
       ${CHALLAN_FROM} ${f.sql}
       ORDER BY c.issued_at DESC, c.challan_id DESC LIMIT ${limit}`, f.params);
    const tot = await pool.query(
      `SELECT COUNT(*)::int AS count,
              COALESCE(SUM(c.fine_amount),0)::float8 AS total,
              COALESCE(SUM(c.fine_amount) FILTER (WHERE c.payment_status = 'Unpaid'),0)::float8 AS unpaid
       ${CHALLAN_FROM} ${f.sql}`, f.params);
    const types = await pool.query(
      'SELECT DISTINCT violation_type FROM E_Challan_Ticket ORDER BY violation_type');
    res.json({ rows: rows.rows, totals: tot.rows[0], types: types.rows.map((t) => t.violation_type) });
  } catch (e) { console.error(e); res.status(500).json({ error: 'Could not load challans' }); }
});

// same filters, downloaded as a CSV file
router.get('/admin/challans/export', async (req, res) => {
  const f = challanFilter(req.query);
  try {
    const r = await pool.query(
      `SELECT c.challan_id, v.plate_no, m.first_name || ' ' || m.last_name AS motorist,
              c.violation_type, c.recorded_speed_kmh, c.fine_amount, c.demerit_added,
              to_char(c.issued_at AT TIME ZONE 'Asia/Karachi', 'YYYY-MM-DD HH24:MI') AS issued_at,
              c.payment_status
       ${CHALLAN_FROM} ${f.sql}
       ORDER BY c.issued_at DESC LIMIT 5000`, f.params);
    const cols = ['challan_id', 'plate_no', 'motorist', 'violation_type', 'recorded_speed_kmh',
                  'fine_amount', 'demerit_added', 'issued_at', 'payment_status'];
    // quote every cell; a leading = + - @ would be run as a formula by Excel, so neutralise it
    const cell = (v) => {
      let t = v == null ? '' : String(v);
      if (/^[=+\-@]/.test(t)) t = "'" + t;
      return '"' + t.replace(/"/g, '""') + '"';
    };
    const csv = [cols.join(','), ...r.rows.map((row) => cols.map((c) => cell(row[c])).join(','))].join('\r\n');
    res.set({ 'Content-Type': 'text/csv; charset=utf-8',
              'Content-Disposition': 'attachment; filename="challans.csv"' });
    res.send('\ufeff' + csv);
  } catch (e) { console.error(e); res.status(500).json({ error: 'Could not export challans' }); }
});

// admin changes the payment status (e.g. waive a fine)
router.patch('/admin/challans/:id/status', async (req, res) => {
  const status = req.body?.payment_status;
  if (!STATUSES.includes(status)) return res.status(400).json({ error: 'Invalid status' });
  if (!/^\d+$/.test(req.params.id)) return res.status(400).json({ error: 'Invalid id' });
  try {
    const r = await pool.query(
      `UPDATE E_Challan_Ticket SET payment_status = $1 WHERE challan_id = $2
       RETURNING challan_id, payment_status`, [status, req.params.id]);
    if (!r.rows.length) return res.status(404).json({ error: 'Challan not found' });
    res.json(r.rows[0]);
  } catch (e) { console.error(e); res.status(500).json({ error: 'Could not update challan' }); }
});

// dropdown data for the Add-motorist form
router.get('/admin/vehicle-classes', send(
  `SELECT vclass_id, class_code, category_name FROM Vehicle_Class ORDER BY vclass_id`));

// recently added motorists with their login + M-Tag
router.get('/admin/motorist-accounts', send(
  `SELECT m.motorist_id, m.first_name || ' ' || m.last_name AS name, m.cnic_no,
          u.username, v.plate_no, t.rfid_tag_uid, t.wallet_balance::float8 AS wallet_balance
   FROM Motorist m
   LEFT JOIN App_User u ON u.motorist_id = m.motorist_id
   LEFT JOIN Registered_Vehicle v ON v.motorist_id = m.motorist_id
   LEFT JOIN MTag_Account t ON t.vehicle_id = v.vehicle_id
   ORDER BY m.motorist_id DESC LIMIT 15`));

const clean = (v) => (typeof v === 'string' ? v.trim() : v);

// ONE transaction creates: Motorist -> Registered_Vehicle -> MTag_Account -> App_User.
// If any step fails (duplicate CNIC, plate, username ...) nothing is saved.
router.post('/admin/motorists', async (req, res) => {
  const b = Object.fromEntries(Object.entries(req.body || {}).map(([k, v]) => [k, clean(v)]));
  const need = ['first_name', 'last_name', 'cnic_no', 'plate_no', 'chassis_no', 'vclass_id', 'username', 'password'];
  const missing = need.filter((k) => !b[k]);
  if (missing.length) return res.status(400).json({ error: 'Missing: ' + missing.join(', ') });
  if (!/^\d{5}-\d{7}-\d$/.test(b.cnic_no)) return res.status(400).json({ error: 'CNIC must look like 35202-1234567-1' });
  if (!/^[a-zA-Z0-9_.]{3,40}$/.test(b.username)) return res.status(400).json({ error: 'Username: 3-40 letters, digits, _ or .' });
  if (String(b.password).length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters' });
  if (b.email && !/^\S+@\S+\.\S+$/.test(b.email)) return res.status(400).json({ error: 'Email looks invalid' });
  const wallet = b.wallet === '' || b.wallet == null ? 3000 : Number(b.wallet);
  if (!Number.isFinite(wallet) || wallet < 0 || wallet > 100000) return res.status(400).json({ error: 'Wallet must be 0 to 100000' });
  const year = b.manufacture_year ? parseInt(b.manufacture_year, 10) : null;
  if (year !== null && (year < 1980 || year > new Date().getFullYear() + 1)) return res.status(400).json({ error: 'Manufacture year is out of range' });

  const hash = await bcrypt.hash(String(b.password), 10);
  const rfid = b.rfid_tag_uid || 'RFID-' + crypto.randomBytes(5).toString('hex').toUpperCase();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const m = await client.query(
      `INSERT INTO Motorist (cnic_no, first_name, last_name, phone, email, license_no, license_expiry)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING motorist_id`,
      [b.cnic_no, b.first_name, b.last_name, b.phone || null, b.email || null,
       b.license_no || null, b.license_expiry || null]);
    const mid = m.rows[0].motorist_id;
    const v = await client.query(
      `INSERT INTO Registered_Vehicle (motorist_id, vclass_id, plate_no, chassis_no, make_model, manufacture_year)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING vehicle_id`,
      [mid, b.vclass_id, b.plate_no.toUpperCase(), b.chassis_no, b.make_model || null, year]);
    const t = await client.query(
      `INSERT INTO MTag_Account (vehicle_id, rfid_tag_uid, wallet_balance, min_balance_threshold)
       VALUES ($1,$2,$3,500) RETURNING mtag_id`, [v.rows[0].vehicle_id, rfid, wallet]);
    await client.query(
      `INSERT INTO App_User (username, password_hash, full_name, role, motorist_id)
       VALUES ($1,$2,$3,'motorist',$4)`, [b.username, hash, `${b.first_name} ${b.last_name}`, mid]);
    await client.query('COMMIT');
    res.status(201).json({ motorist_id: mid, vehicle_id: v.rows[0].vehicle_id,
                           mtag_id: t.rows[0].mtag_id, rfid_tag_uid: rfid, username: b.username });
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    if (e.code === '23505') {
      const what = /cnic/i.test(e.constraint) ? 'CNIC' : /plate/i.test(e.constraint) ? 'Plate number'
        : /chassis/i.test(e.constraint) ? 'Chassis number' : /username/i.test(e.constraint) ? 'Username'
        : /email/i.test(e.constraint) ? 'Email' : /license/i.test(e.constraint) ? 'Licence number'
        : /rfid/i.test(e.constraint) ? 'RFID tag' : 'A value';
      return res.status(409).json({ error: `${what} is already registered` });
    }
    if (e.code === '23503') return res.status(400).json({ error: 'Unknown vehicle class' });
    if (e.code === '23514' || e.code === '22P02' || e.code === '22007') return res.status(400).json({ error: 'One of the values is invalid (check dates and numbers)' });
    console.error(e);
    res.status(500).json({ error: 'Could not create motorist' });
  } finally { client.release(); }
});


/* ====================================================================
   UPGRADE 4: enforcement desk (weighbridge reading + officer challan)
   ==================================================================== */
const OFFICER_TYPES = ['Lane Violation', 'Seatbelt', 'Illegal Parking', 'Reckless Driving', 'Expired Documents', 'Other'];

router.get('/admin/enforcement/options', async (req, res) => {
  try {
    const [st, ve, of] = await Promise.all([
      pool.query(`SELECT wb_id, station_code, status FROM Weighbridge_Station ORDER BY station_code`),
      pool.query(`SELECT v.vehicle_id, v.plate_no, vc.class_code, vc.max_gross_weight_kg,
                         m.first_name || ' ' || m.last_name AS motorist
                  FROM Registered_Vehicle v JOIN Vehicle_Class vc ON vc.vclass_id = v.vclass_id
                  JOIN Motorist m ON m.motorist_id = v.motorist_id ORDER BY v.plate_no`),
      pool.query(`SELECT officer_id, badge_no, first_name || ' ' || last_name AS name
                  FROM Patrol_Officer WHERE duty_status = 'Active' ORDER BY badge_no`),
    ]);
    res.json({ stations: st.rows, vehicles: ve.rows, officers: of.rows, types: OFFICER_TYPES });
  } catch (e) { console.error(e); res.status(500).json({ error: 'Could not load options' }); }
});

router.get('/admin/weigh-log', send(
  `SELECT l.weight_log_id, v.plate_no, w.station_code, l.measured_weight_kg, l.overload_kg,
          l.action_taken, l.weighed_at
   FROM Axle_Weight_Log l JOIN Registered_Vehicle v ON v.vehicle_id = l.vehicle_id
   JOIN Weighbridge_Station w ON w.wb_id = l.wb_id
   ORDER BY l.weighed_at DESC, l.weight_log_id DESC LIMIT 12`));

// Insert one weighing. The trigger trg_weight works out overload_kg and creates the challan itself.
router.post('/admin/weigh', async (req, res) => {
  const wb = parseInt(req.body?.wb_id, 10), veh = parseInt(req.body?.vehicle_id, 10);
  const kg = parseInt(req.body?.measured_weight_kg, 10);
  if (!wb || !veh || !kg || kg <= 0 || kg > 200000) return res.status(400).json({ error: 'Choose a station and vehicle and enter a weight (1 to 200000 kg)' });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const st = await client.query('SELECT status FROM Weighbridge_Station WHERE wb_id = $1', [wb]);
    if (!st.rows[0]) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'Unknown weighbridge' }); }
    if (st.rows[0].status !== 'Active') {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: `This weighbridge is "${st.rows[0].status}" and cannot take readings` });
    }
    const r = await client.query(
      `INSERT INTO Axle_Weight_Log (wb_id, vehicle_id, measured_weight_kg) VALUES ($1,$2,$3)
       RETURNING weight_log_id, measured_weight_kg, overload_kg, action_taken`, [wb, veh, kg]);
    let challan = null;
    if (r.rows[0].overload_kg > 0) {
      const c = await client.query(
        `SELECT challan_id, fine_amount::float8 AS fine_amount FROM E_Challan_Ticket
         WHERE vehicle_id = $1 AND violation_type = 'Overloading' ORDER BY challan_id DESC LIMIT 1`, [veh]);
      challan = c.rows[0] || null;
    }
    await client.query('COMMIT');
    res.status(201).json({ ...r.rows[0], challan });
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    if (e.code === '23503') return res.status(400).json({ error: 'Unknown vehicle or weighbridge' });
    console.error(e); res.status(500).json({ error: 'Could not record the weighing' });
  } finally { client.release(); }
});

// Officer-issued challan. No trigger handles demerits for these, so the same rule is applied here
// (20 points = licence suspended), in the same transaction as the insert.
router.post('/admin/officer-challan', async (req, res) => {
  const b = req.body || {};
  const veh = parseInt(b.vehicle_id, 10), off = parseInt(b.officer_id, 10);
  const fine = Number(b.fine_amount), dem = b.demerit_added === '' || b.demerit_added == null ? 0 : parseInt(b.demerit_added, 10);
  if (!veh || !off) return res.status(400).json({ error: 'Choose a vehicle and an officer' });
  if (!OFFICER_TYPES.includes(b.violation_type)) return res.status(400).json({ error: 'Choose a violation type' });
  if (!Number.isFinite(fine) || fine < 0 || fine > 100000) return res.status(400).json({ error: 'Fine must be 0 to 100000' });
  if (!Number.isInteger(dem) || dem < 0 || dem > 10) return res.status(400).json({ error: 'Demerit points must be 0 to 10' });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const c = await client.query(
      `INSERT INTO E_Challan_Ticket (vehicle_id, officer_id, violation_type, fine_amount, demerit_added)
       VALUES ($1,$2,$3,$4,$5) RETURNING challan_id`, [veh, off, b.violation_type, fine, dem]);
    const m = await client.query(
      `UPDATE Motorist SET demerit_points = demerit_points + $2,
              license_status = CASE WHEN license_status = 'Valid' AND demerit_points + $2 >= 20
                               THEN 'Suspended' ELSE license_status END
       WHERE motorist_id = (SELECT motorist_id FROM Registered_Vehicle WHERE vehicle_id = $1)
       RETURNING demerit_points, license_status`, [veh, dem]);
    await client.query('COMMIT');
    res.status(201).json({ challan_id: c.rows[0].challan_id, ...m.rows[0] });
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    if (e.code === '23503') return res.status(400).json({ error: 'Unknown vehicle or officer' });
    console.error(e); res.status(500).json({ error: 'Could not issue the challan' });
  } finally { client.release(); }
});

module.exports = router;
