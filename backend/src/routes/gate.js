const express = require('express');
const pool = require('../config/db');
const router = express.Router();

// Rule errors raised by our triggers (RAISE EXCEPTION) have code P0001.
// Those are "the gate said no" -> 400. Anything else is a real server problem -> 500.
const fail = (res, e) =>
  res.status(e.code === 'P0001' ? 400 : 500).json({ error: e.message });

// M-Tags the supervisor can scan
router.get('/toll/scan/tags', async (req, res) => {
  try {
    const r = await pool.query(
      `SELECT t.mtag_id, t.rfid_tag_uid, t.status,
              t.wallet_balance::float8 AS wallet_balance,
              t.min_balance_threshold::float8 AS min_balance, v.plate_no
       FROM MTag_Account t JOIN Registered_Vehicle v ON v.vehicle_id = t.vehicle_id
       ORDER BY t.mtag_id`);
    res.json(r.rows);
  } catch (e) { fail(res, e); }
});

// every lane on the motorway, with its plaza
router.get('/toll/scan/lanes', async (req, res) => {
  try {
    const r = await pool.query(
      `SELECT l.lane_id, p.plaza_code, l.lane_number, l.lane_type, l.barrier_status
       FROM Toll_Lane l JOIN Toll_Plaza p ON p.plaza_id = l.plaza_id
       ORDER BY p.plaza_id, l.lane_number`);
    res.json(r.rows);
  } catch (e) { fail(res, e); }
});

// vehicles currently on the motorway
router.get('/toll/scan/open-trips', async (req, res) => {
  try {
    const r = await pool.query(
      `SELECT tr.trip_id, v.plate_no, tr.entry_time, p.plaza_code AS entry_plaza
       FROM Toll_Transit_Trip tr
       JOIN MTag_Account t ON t.mtag_id = tr.mtag_id
       JOIN Registered_Vehicle v ON v.vehicle_id = t.vehicle_id
       JOIN Toll_Lane l ON l.lane_id = tr.entry_lane_id
       JOIN Toll_Plaza p ON p.plaza_id = l.plaza_id
       WHERE tr.trip_status = 'In Transit'
       ORDER BY tr.entry_time DESC`);
    res.json(r.rows);
  } catch (e) { fail(res, e); }
});

// ENTRY scan: the database function + trigger decide if the barrier opens
router.post('/toll/scan/entry', async (req, res) => {
  const { rfid_tag, lane_id } = req.body || {};
  if (!rfid_tag || !lane_id) return res.status(400).json({ error: 'Choose an M-Tag and a lane' });
  try {
    const r = await pool.query('SELECT * FROM fn_gate_entry($1, $2)', [rfid_tag, lane_id]);
    res.status(201).json({ trip: r.rows[0], message: 'Barrier open. Trip started.' });
  } catch (e) { fail(res, e); }
});

// EXIT scan: exit time = entry time + travel minutes (so you can simulate fast or slow drivers)
router.post('/toll/scan/exit', async (req, res) => {
  const { trip_id, lane_id } = req.body || {};
  const minutes = Number(req.body?.travel_minutes);
  if (!trip_id || !lane_id) return res.status(400).json({ error: 'Choose a trip and an exit lane' });
  if (!Number.isFinite(minutes) || minutes <= 0 || minutes > 1440) {
    return res.status(400).json({ error: 'Travel time must be between 1 and 1440 minutes' });
  }
  try {
    const r = await pool.query(
      `SELECT * FROM fn_gate_exit(
         $1, $2,
         (SELECT entry_time FROM Toll_Transit_Trip WHERE trip_id = $1) + ($3 * INTERVAL '1 minute'))`,
      [trip_id, lane_id, minutes]);
    const trip = r.rows[0];
    const challans = await pool.query(
      `SELECT violation_type, fine_amount::float8 AS fine_amount
       FROM E_Challan_Ticket WHERE trip_id = $1 ORDER BY challan_id`, [trip_id]);
    const wallet = await pool.query(
      `SELECT wallet_balance::float8 AS wallet_balance FROM MTag_Account WHERE mtag_id = $1`,
      [trip.mtag_id]);
    res.json({ trip, challans: challans.rows, wallet_balance: wallet.rows[0].wallet_balance });
  } catch (e) { fail(res, e); }
});

module.exports = router;