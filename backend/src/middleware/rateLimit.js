// Tiny in-memory limiter (no extra npm package). Stops password guessing on /auth/login.
// Resets when the server restarts, which is fine for a university project.
const hits = new Map();           // key -> { count, first }
const WINDOW = 15 * 60 * 1000;    // 15 minutes
const MAX_FAILS = 8;

setInterval(() => {
  const now = Date.now();
  for (const [k, v] of hits) if (now - v.first > WINDOW) hits.delete(k);
}, 5 * 60 * 1000).unref();

const keyOf = (req) => {
  const ip = (req.headers['x-forwarded-for'] || req.ip || '').toString().split(',')[0].trim();
  return `${String(req.body?.username || '').toLowerCase()}|${ip}`;
};

function loginGuard(req, res, next) {
  const h = hits.get(keyOf(req));
  if (h && Date.now() - h.first < WINDOW && h.count >= MAX_FAILS) {
    const mins = Math.ceil((WINDOW - (Date.now() - h.first)) / 60000);
    return res.status(429).json({ error: `Too many failed attempts. Try again in ${mins} minute(s).` });
  }
  next();
}
const loginFailed = (req) => {
  const k = keyOf(req), now = Date.now(), h = hits.get(k);
  if (!h || now - h.first > WINDOW) hits.set(k, { count: 1, first: now });
  else h.count += 1;
};
const loginOk = (req) => hits.delete(keyOf(req));

module.exports = { loginGuard, loginFailed, loginOk };
