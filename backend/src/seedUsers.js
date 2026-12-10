// Creates demo accounts. Run:  node src/seedUsers.js
// Safe to re-run (updates the password hash of existing usernames).
require('dotenv').config();
const bcrypt = require('bcryptjs');
const pool = require('./config/db');

const users = [
  ['admin',       'Admin@123',      'System Administrator', 'admin',      null],
  ['supervisor1', 'Toll@123',       'Toll Plaza Supervisor', 'supervisor', null],
  ['dispatcher1', 'Patrol@123',     'Patrol Dispatcher',    'dispatcher', null],
  ['motorist1',   'Motorist@123',   'Motorist 1',           'motorist',   1],
  ['motorist2',   'Motorist@123',   'Motorist 2',           'motorist',   2],
];

(async () => {
  for (const [username, pw, name, role, mid] of users) {
    const hash = await bcrypt.hash(pw, 10);
    await pool.query(
      `INSERT INTO App_User (username, password_hash, full_name, role, motorist_id)
       VALUES ($1,$2,$3,$4,$5)
       ON CONFLICT (username) DO UPDATE SET password_hash = EXCLUDED.password_hash`,
      [username, hash, name, role, mid]);
    console.log('user ready:', username, `(${role})`);
  }
  await pool.end();
})().catch(e => { console.error(e.message); process.exit(1); });