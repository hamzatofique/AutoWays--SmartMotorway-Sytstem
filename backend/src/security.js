// All access rules in one place. Call protect(app) BEFORE mounting the routes.
const pool = require('./config/db');
const { authenticate, requireRole } = require('./middleware/auth');

// A motorist may only touch their own records. Admin may touch everything.
const ownMotorist = (req, res, next) =>
  req.user.role === 'admin' || String(req.user.motorist_id) === req.params.id
    ? next()
    : res.status(403).json({ error: 'You can only access your own account' });

const ownBy = (sql) => async (req, res, next) => {
  if (!/^\d+$/.test(req.params.id)) return res.status(400).json({ error: 'Invalid id' });
  if (req.user.role === 'admin') return next();
  try {
    const r = await pool.query(sql, [req.params.id, req.user.motorist_id]);
    r.rows.length ? next() : res.status(403).json({ error: 'This record is not yours' });
  } catch (e) { console.error(e); res.status(500).json({ error: 'Server error' }); }
};

module.exports = function protect(app) {
  // fail at start-up with a clear message, instead of at the first login
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 16) {
    throw new Error('JWT_SECRET is missing or too short (use 16+ random characters) in backend/.env');
  }
  // basic security headers + hide that this is Express
  app.disable('x-powered-by');
  app.use((req, res, next) => {
    res.set({
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'no-referrer',
      'Cache-Control': 'no-store',
    });
    if (req.headers['x-forwarded-proto'] === 'https') {
      res.set('Strict-Transport-Security', 'max-age=15552000');
    }
    next();
  });
  const motorist = [authenticate, requireRole('motorist', 'admin')];

  // motorist list: a motorist only ever sees their own row
  app.get('/api/motorists', ...motorist, async (req, res, next) => {
    if (req.user.role === 'admin') return next();
    try {
      const r = await pool.query(
        'SELECT * FROM Motorist WHERE motorist_id = $1', [req.user.motorist_id]);
      res.json(r.rows);
    } catch (e) { console.error(e); res.status(500).json({ error: 'Server error' }); }
  });
  app.use('/api/motorists', ...motorist);
  app.use('/api/motorists/:id', ownMotorist);

  app.use('/api/mtag', ...motorist);
  app.use('/api/mtag/:id', ownBy(
    `SELECT 1 FROM MTag_Account t JOIN Registered_Vehicle v ON v.vehicle_id = t.vehicle_id
     WHERE t.mtag_id = $1 AND v.motorist_id = $2`));

  app.use('/api/challans', ...motorist);
  app.use('/api/challans/:id', ownBy(
    `SELECT 1 FROM E_Challan_Ticket c JOIN Registered_Vehicle v ON v.vehicle_id = c.vehicle_id
     WHERE c.challan_id = $1 AND v.motorist_id = $2`));

  app.use('/api/toll',   authenticate, requireRole('supervisor', 'admin'));
  app.use('/api/patrol', authenticate, requireRole('dispatcher', 'admin'));
  app.use('/api/admin',  authenticate, requireRole('admin'));
  // /api/health, /api/stats and /api/auth/login stay public
};
