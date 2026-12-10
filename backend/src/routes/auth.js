const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const pool = require('../config/db');
const { authenticate } = require('../middleware/auth');
const router = express.Router();

// used when the username does not exist, so the response time looks the same
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 10);

router.post('/auth/login', async (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) {
    return res.status(400).json({ error: 'Username and password are required' });
  }
  try {
    const r = await pool.query(
      'SELECT * FROM App_User WHERE username = $1 AND is_active', [username]);
    const u = r.rows[0];
    const ok = await bcrypt.compare(password, u ? u.password_hash : DUMMY_HASH);
    if (!u || !ok) {
      return res.status(401).json({ error: 'Invalid username or password' });
    }
    const user = {
      user_id: u.user_id, username: u.username, full_name: u.full_name,
      role: u.role, motorist_id: u.motorist_id,
    };
    const token = jwt.sign(user, process.env.JWT_SECRET, { expiresIn: '8h' });
    res.json({ token, user });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.get('/auth/me', authenticate, (req, res) => res.json(req.user));

module.exports = router;