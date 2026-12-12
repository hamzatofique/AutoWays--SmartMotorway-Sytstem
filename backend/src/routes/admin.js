const express = require('express');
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

module.exports = router;