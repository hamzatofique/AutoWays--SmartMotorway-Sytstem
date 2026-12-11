const express = require('express');
const pool = require('../config/db');
const router = express.Router();

// All motorists (admin only: security.js hides this from motorists)
router.get('/motorists', async (req, res) => {
  try {
    const r = await pool.query(
      `SELECT motorist_id, first_name, last_name, license_status, demerit_points
       FROM Motorist ORDER BY motorist_id`);
    res.json(r.rows);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// Everything the portal shows for one motorist
router.get('/motorists/:id/summary', async (req, res) => {
  const id = req.params.id;
  try {
    const profile = await pool.query(
      `SELECT motorist_id, first_name, last_name, phone, license_no,
              license_expiry, demerit_points, license_status
       FROM Motorist WHERE motorist_id = $1`, [id]);
    if (!profile.rows.length) return res.status(404).json({ error: 'Motorist not found' });

    const vehicles = await pool.query(
      `SELECT v.vehicle_id, v.plate_no, v.make_model, c.class_code,
              t.mtag_id, t.rfid_tag_uid, t.status AS mtag_status,
              t.wallet_balance::float8 AS wallet_balance,
              t.min_balance_threshold::float8 AS min_balance
       FROM Registered_Vehicle v
       JOIN Vehicle_Class c ON c.vclass_id = v.vclass_id
       LEFT JOIN MTag_Account t ON t.vehicle_id = v.vehicle_id
       WHERE v.motorist_id = $1 ORDER BY v.vehicle_id`, [id]);

    const trips = await pool.query(
      `SELECT tr.trip_id, v.plate_no, tr.entry_time, tr.exit_time,
              tr.computed_avg_speed_kmh::float8 AS avg_speed,
              tr.toll_deducted::float8 AS toll, tr.trip_status
       FROM Toll_Transit_Trip tr
       JOIN MTag_Account t ON t.mtag_id = tr.mtag_id
       JOIN Registered_Vehicle v ON v.vehicle_id = t.vehicle_id
       WHERE v.motorist_id = $1
       ORDER BY tr.entry_time DESC LIMIT 20`, [id]);

    const challans = await pool.query(
      `SELECT c.challan_id, v.plate_no, c.violation_type,
              c.fine_amount::float8 AS fine, c.issued_at, c.payment_status
       FROM E_Challan_Ticket c
       JOIN Registered_Vehicle v ON v.vehicle_id = c.vehicle_id
       WHERE v.motorist_id = $1
       ORDER BY c.issued_at DESC`, [id]);

    res.json({ profile: profile.rows[0], vehicles: vehicles.rows,
               trips: trips.rows, challans: challans.rows });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// Top up a wallet. A transaction keeps "payment record" and "new balance" together.
router.post('/mtag/:id/topup', async (req, res) => {
  const amount = Number(req.body?.amount);
  if (!Number.isFinite(amount) || amount < 1 || amount > 100000) {
    return res.status(400).json({ error: 'Amount must be between 1 and 100000' });
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const t = await client.query(
      'SELECT status FROM MTag_Account WHERE mtag_id = $1 FOR UPDATE', [req.params.id]);
    if (!t.rows.length) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'M-Tag not found' }); }
    if (['Blocked', 'Closed'].includes(t.rows[0].status)) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: `Cannot top up a ${t.rows[0].status} M-Tag` });
    }
    const ref = 'WEB-' + Date.now() + '-' + Math.floor(Math.random() * 1000);
    await client.query(
      `INSERT INTO MTag_Topup_Payment (mtag_id, amount, payment_channel, transaction_ref)
       VALUES ($1, $2, 'Online', $3)`, [req.params.id, amount, ref]);
    const u = await client.query(
      `UPDATE MTag_Account SET wallet_balance = wallet_balance + $1
       WHERE mtag_id = $2 RETURNING wallet_balance::float8 AS wallet_balance`,
      [amount, req.params.id]);
    await client.query('COMMIT');
    res.json({ wallet_balance: u.rows[0].wallet_balance, transaction_ref: ref });
  } catch (e) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: e.message });
  } finally { client.release(); }
});

// Pay a challan
router.post('/challans/:id/pay', async (req, res) => {
  try {
    const r = await pool.query(
      `UPDATE E_Challan_Ticket SET payment_status = 'Paid'
       WHERE challan_id = $1 AND payment_status = 'Unpaid'
       RETURNING challan_id, payment_status`, [req.params.id]);
    if (!r.rows.length) return res.status(404).json({ error: 'Challan not found or not unpaid' });
    res.json(r.rows[0]);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

module.exports = router;