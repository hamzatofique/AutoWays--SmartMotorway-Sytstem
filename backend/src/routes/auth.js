const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const pool = require('../config/db');
const { authenticate } = require('../middleware/auth');
const { loginGuard, loginFailed, loginOk } = require('../middleware/rateLimit');
const router = express.Router();

// used when the username does not exist, so the response time looks the same
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 10);

router.post('/auth/login', loginGuard, async (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) {
    return res.status(400).json({ error: 'Username and password are required' });
  }
  try {
    const r = await pool.query(
      'SELECT * FROM App_User WHERE username = $1 AND is_active', [String(username)]);
    const u = r.rows[0];
    const ok = await bcrypt.compare(String(password), u ? u.password_hash : DUMMY_HASH);
    if (!u || !ok) {
      loginFailed(req);
      return res.status(401).json({ error: 'Invalid username or password' });
    }
    loginOk(req);
    const user = {
      user_id: u.user_id, username: u.username, full_name: u.full_name,
      role: u.role, motorist_id: u.motorist_id,
    };
    const token = jwt.sign(user, process.env.JWT_SECRET, { expiresIn: '8h' });
    res.json({ token, user });
  } catch (e) { console.error(e); res.status(500).json({ error: 'Login failed, please try again' }); }
});

router.get('/auth/me', authenticate, (req, res) => res.json(req.user));

// logged-in user changes their own password
router.post('/auth/change-password', authenticate, async (req, res) => {
  const { current_password, new_password } = req.body || {};
  if (!current_password || !new_password) return res.status(400).json({ error: 'Both passwords are required' });
  if (String(new_password).length < 8) return res.status(400).json({ error: 'New password must be at least 8 characters' });
  if (new_password === current_password) return res.status(400).json({ error: 'New password must be different' });
  try {
    const r = await pool.query('SELECT password_hash FROM App_User WHERE user_id = $1 AND is_active', [req.user.user_id]);
    if (!r.rows[0] || !(await bcrypt.compare(String(current_password), r.rows[0].password_hash))) {
      return res.status(401).json({ error: 'Current password is wrong' });
    }
    const hash = await bcrypt.hash(String(new_password), 10);
    await pool.query('UPDATE App_User SET password_hash = $1 WHERE user_id = $2', [hash, req.user.user_id]);
    res.json({ ok: true });
  } catch (e) { console.error(e); res.status(500).json({ error: 'Could not change password' }); }
});

module.exports = router;
