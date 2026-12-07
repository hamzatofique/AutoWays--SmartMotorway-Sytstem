const express = require('express');
const router = express.Router();
const pool = require('../config/db');   // same line as at the top of toll.js

// All units with their status
router.get('/patrol/units', async (req, res) => {
  try {
    const r = await pool.query(
      `SELECT unit_id, call_sign, unit_type, operational_status, odometer_km
       FROM Patrol_Fleet_Unit ORDER BY unit_id`);
    res.json(r.rows);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// All incidents, newest first
router.get('/patrol/incidents', async (req, res) => {
  try {
    const r = await pool.query(
      `SELECT incident_id, sector_id, km_marker, incident_type, severity,
              lanes_blocked, reported_at, status
       FROM Highway_Incident ORDER BY reported_at DESC`);
    res.json(r.rows);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// Dispatch a unit to an incident (the trigger checks the rules)
router.post('/patrol/dispatch', async (req, res) => {
  const { incident_id, unit_id } = req.body;
  try {
    const r = await pool.query(
      `INSERT INTO Incident_Rescue_Dispatch (incident_id, unit_id)
       VALUES ($1, $2) RETURNING *`, [incident_id, unit_id]);
    res.status(201).json(r.rows[0]);
  } catch (e) { res.status(400).json({ error: e.message }); }
});

// Mark a unit as arrived (the trigger calculates response time)
router.patch('/patrol/dispatch/:id/arrive', async (req, res) => {
  try {
    const r = await pool.query(
      `UPDATE Incident_Rescue_Dispatch SET arrived_at = NOW()
       WHERE dispatch_id = $1 AND arrived_at IS NULL RETURNING *`, [req.params.id]);
    if (!r.rows.length) return res.status(404).json({ error: 'Not found or already arrived' });
    res.json(r.rows[0]);
  } catch (e) { res.status(400).json({ error: e.message }); }
});

// Clear an incident (the trigger frees the units)
router.patch('/patrol/incidents/:id/clear', async (req, res) => {
  try {
    const r = await pool.query(
      `UPDATE Highway_Incident SET status = 'Cleared'
       WHERE incident_id = $1 RETURNING *`, [req.params.id]);
    if (!r.rows.length) return res.status(404).json({ error: 'Incident not found' });
    res.json(r.rows[0]);
  } catch (e) { res.status(400).json({ error: e.message }); }
});

module.exports = router;