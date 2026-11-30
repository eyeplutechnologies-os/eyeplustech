import 'dotenv/config';
import express from 'express';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import pg from 'pg';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url));
const env = process.env;
if (!env.JWT_SECRET || env.JWT_SECRET.length < 24) throw new Error('Set JWT_SECRET (24+ characters) in server/.env or deployment environment');

pg.types.setTypeParser(20, (v) => parseInt(v, 10));

const ssl = env.DB_SSL === '1' ? { rejectUnauthorized: env.DB_SSL_REJECT_UNAUTHORIZED !== '0' } : undefined;
const dbConfig = env.DATABASE_URL
  ? { connectionString: env.DATABASE_URL, ssl }
  : { host: env.DB_HOST || '127.0.0.1', port: +(env.DB_PORT || 5432), user: env.DB_USER || 'eyeplus', password: env.DB_PASSWORD || '', database: env.DB_NAME || 'eyeplus', ssl };

/* ---- database: open the pool, apply schema ---- */
const pool = new pg.Pool({ ...dbConfig, max: 10 });
pool.on('error', (e) => console.error('Postgres pool error:', e.message));
const db = { query: async (sql, params) => (await pool.query(sql, params)).rows };

await pool.query(fs.readFileSync(path.join(here, '../database/schema.sql'), 'utf8'));

if (env.ADMIN_EMAIL && env.ADMIN_PASSWORD) {
  const [{ n }] = await db.query('SELECT COUNT(*) AS n FROM admins');
  if (!n) { await db.query('INSERT INTO admins (email, password_hash) VALUES ($1, $2)', [env.ADMIN_EMAIL.toLowerCase(), await bcrypt.hash(env.ADMIN_PASSWORD, 12)]); console.log('Created first admin:', env.ADMIN_EMAIL); }
}

/* ---- app ---- */
const app = express();
if (env.TRUST_PROXY === '1') app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(helmet({ contentSecurityPolicy: { directives: {
  defaultSrc: ["'self'"], scriptSrc: ["'self'"], styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
  fontSrc: ["'self'", 'https://fonts.gstatic.com'], imgSrc: ["'self'", 'data:', 'blob:'], connectSrc: ["'self'"], objectSrc: ["'none'"], frameAncestors: ["'none'"] } } }));
app.use(express.json({ limit: '32kb' }));
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const limiter = (windowMs, limit) => rateLimit({ windowMs, limit, standardHeaders: true, legacyHeaders: false });
const stamp = "to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS')"; // UTC text, as the admin UI expects

/* ---- public ---- */
const TYPES = new Set(['pageview', 'nav', 'cta', 'contact_click', 'section_view', 'scroll', 'chat_open', 'enquiry_submit', 'theme']);
app.post('/api/track', limiter(60_000, 120), wrap(async (req, res) => {
  const b = req.body || {};
  if (!TYPES.has(b.type) || !/^[\w-]{6,32}$/.test(b.visitor || '') || !/^[\w-]{6,32}$/.test(b.session || '')) return res.sendStatus(204);
  await db.query('INSERT INTO events (type,label,path,visitor,session,ref,device) VALUES ($1,$2,$3,$4,$5,$6,$7)',
    [b.type, str(b.label, 120), str(b.path, 160), b.visitor, b.session, str(b.ref, 120), ['mobile', 'tablet', 'desktop'].includes(b.device) ? b.device : '']);
  res.sendStatus(204);
}));

app.get('/api/content', wrap(async (_req, res) => {
  const rows = await db.query('SELECT k, value FROM content');
  res.set('Cache-Control', 'no-cache').json(Object.fromEntries(rows.map((r) => [r.k, r.value])));
}));

app.post('/api/enquiries', limiter(15 * 60_000, 8), wrap(async (req, res) => {
  const b = req.body || {}, name = str(b.name, 120), email = str(b.email, 190), message = str(b.message, 4000);
  if (!name || !message || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: 'Please complete name, a valid email and message.' });
  await db.query('INSERT INTO enquiries (name,email,interest,message) VALUES ($1,$2,$3,$4)', [name, email, str(b.interest, 120), message]);
  res.status(201).json({ ok: true });
}));

/* ---- admin auth ---- */
const DUMMY = bcrypt.hashSync('not-a-real-password', 12);
app.post('/api/auth/login', limiter(15 * 60_000, 10), wrap(async (req, res) => {
  const email = str(req.body?.email, 190).toLowerCase(), pass = str(req.body?.password, 200);
  const [u] = await db.query('SELECT id,email,password_hash FROM admins WHERE email=$1', [email]);
  const ok = await bcrypt.compare(pass, u ? u.password_hash : DUMMY);
  if (!u || !ok) return res.status(401).json({ error: 'Incorrect email or password.' });
  res.json({ token: jwt.sign({ sub: u.id, email: u.email }, env.JWT_SECRET, { expiresIn: '8h' }), email: u.email });
}));
const admin = express.Router();
admin.use((req, res, next) => {
  try { req.user = jwt.verify((req.headers.authorization || '').replace(/^Bearer /, ''), env.JWT_SECRET); next(); }
  catch { res.status(401).json({ error: 'Please sign in again.' }); }
});

admin.post('/password', wrap(async (req, res) => {
  const cur = str(req.body?.current, 200), next = str(req.body?.next, 200);
  if (next.length < 10) return res.status(400).json({ error: 'New password must be at least 10 characters.' });
  const [u] = await db.query('SELECT password_hash FROM admins WHERE id=$1', [req.user.sub]);
  if (!u || !(await bcrypt.compare(cur, u.password_hash))) return res.status(400).json({ error: 'Current password is incorrect.' });
  await db.query('UPDATE admins SET password_hash=$1 WHERE id=$2', [await bcrypt.hash(next, 12), req.user.sub]);
  res.json({ ok: true });
}));

/* ---- content editor ---- */
admin.get('/content', wrap(async (_req, res) => {
  const rows = await db.query('SELECT k, value FROM content');
  res.json(Object.fromEntries(rows.map((r) => [r.k, r.value])));
}));
admin.put('/content', wrap(async (req, res) => {
  const ch = req.body?.changes; if (!ch || typeof ch !== 'object') return res.status(400).json({ error: 'No changes sent.' });
  const entries = Object.entries(ch).slice(0, 500);
  for (const [k, v] of entries) {
    if (!/^[\w-]{1,60}\.\d{1,4}$/.test(k) || (v !== null && (typeof v !== 'string' || v.length > 5000))) return res.status(400).json({ error: `Invalid entry: ${k}` });
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    for (const [k, v] of entries) {
      if (v === null) await client.query('DELETE FROM content WHERE k=$1', [k]);
      else await client.query('INSERT INTO content (k,value,updated_by) VALUES ($1,$2,$3) ON CONFLICT (k) DO UPDATE SET value=EXCLUDED.value, updated_by=EXCLUDED.updated_by', [k, v, req.user.email]);
    }
    await client.query('COMMIT');
  } catch (e) { await client.query('ROLLBACK'); throw e; } finally { client.release(); }
  res.json({ ok: true, saved: entries.length });
}));

/* ---- enquiries ---- */
const idOf = (req, res) => { const id = Number(req.params.id); if (!Number.isInteger(id) || id < 1 || id > 2147483647) { res.status(400).json({ error: 'Invalid id.' }); return null; } return id; };
admin.get('/enquiries', wrap(async (_req, res) => {
  res.json(await db.query(`SELECT id,name,email,interest,message,is_read,${stamp} AS created_at FROM enquiries ORDER BY id DESC LIMIT 1000`));
}));
admin.patch('/enquiries/:id', wrap(async (req, res) => { const id = idOf(req, res); if (id === null) return; await db.query('UPDATE enquiries SET is_read=$1 WHERE id=$2', [!!req.body?.is_read, id]); res.json({ ok: true }); }));
admin.delete('/enquiries/:id', wrap(async (req, res) => { const id = idOf(req, res); if (id === null) return; await db.query('DELETE FROM enquiries WHERE id=$1', [id]); res.json({ ok: true }); }));

/* ---- report ---- */
admin.get('/report', wrap(async (req, res) => {
  const days = Math.min(Math.max(parseInt(req.query.days, 10) || 30, 1), 365);
  // Start of the UTC day (days-1) days ago, as a timestamptz
  const W = "created_at >= (date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') - make_interval(days => $1::int)";
  const top = (type, limit = 15, col = 'label') => db.query(
    `SELECT ${col} AS label, COUNT(*) AS count FROM events WHERE type=$1 AND ${col}<>'' AND ${W.replace('$1', '$2')} GROUP BY ${col} ORDER BY count DESC LIMIT ${limit}`, [type, days - 1]);
  const [totals] = await db.query(`SELECT
      (COUNT(*) FILTER (WHERE type='pageview'))::int AS views,
      (COUNT(DISTINCT visitor) FILTER (WHERE type='pageview'))::int AS visitors,
      (COUNT(DISTINCT session) FILTER (WHERE type='pageview'))::int AS sessions,
      (COUNT(*) FILTER (WHERE type='nav'))::int AS "navClicks",
      (COUNT(*) FILTER (WHERE type='cta'))::int AS "ctaClicks",
      (COUNT(*) FILTER (WHERE type='contact_click'))::int AS "contactClicks",
      (COUNT(*) FILTER (WHERE type='chat_open'))::int AS "chatOpens"
    FROM events WHERE ${W}`, [days - 1]);
  const [{ enquiries }] = await db.query(`SELECT COUNT(*) AS enquiries FROM enquiries WHERE ${W}`, [days - 1]);
  const daily = await db.query(`SELECT to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day,
      (COUNT(*) FILTER (WHERE type='pageview'))::int AS views,
      (COUNT(DISTINCT visitor) FILTER (WHERE type='pageview'))::int AS visitors,
      (COUNT(*) FILTER (WHERE type='nav'))::int AS "navClicks"
    FROM events WHERE ${W} GROUP BY 1 ORDER BY 1`, [days - 1]);
  const [{ unread }] = await db.query('SELECT COUNT(*) AS unread FROM enquiries WHERE NOT is_read');
  res.json({ days, totals: { ...totals, enquiries, unread }, daily,
    sections: await top('section_view'), depth: await top('scroll', 4), nav: await top('nav'), cta: await top('cta'), contact: await top('contact_click'),
    referrers: await top('pageview', 10, 'ref'), devices: await top('pageview', 5, 'device') });
}));
app.use('/api/admin', admin);
app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found' }));

/* ---- serve the built React app ---- */
const dist = path.join(here, '../client/dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist, { maxAge: '1h', index: false }));
  app.get('*', (_req, res) => res.sendFile(path.join(dist, 'index.html')));
}
app.use((err, _req, res, _next) => { console.error(err); res.status(500).json({ error: 'Server error' }); });
if (!env.VERCEL) app.listen(+(env.PORT || 4000), () => console.log(`Eyeplus server on http://localhost:${env.PORT || 4000}`));

export default app;
