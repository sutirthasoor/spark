const path = require('path');
try { process.loadEnvFile?.(path.join(__dirname, '..', '.env')); } catch { /* no .env file: rely on real env */ }
const express = require('express');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const { admin, HttpsError, STATUS } = require('./helpers');
const user = require('./routes/user');
const adminRoutes = require('./routes/admin');
const webhook = require('./routes/webhook');

const app = express();
app.use(cors()); 
app.set('trust proxy', 1);
const origins = (process.env.CORS_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
app.use(cors({ origin: origins.length ? origins : true }));
app.use(express.json({ limit: '100kb' }));
app.use('/api', rateLimit({ windowMs: 60e3, limit: 120, standardHeaders: true, legacyHeaders: false }));

// Verifies the Firebase ID token the apps already hold (replaces callable-function auth).
async function auth(req, _res, next) {
  try {
    const h = req.get('Authorization') || '';
    if (!h.startsWith('Bearer ')) throw new HttpsError('unauthenticated', 'Login required');
    const t = await admin.auth().verifyIdToken(h.slice(7), true);
    req.user = { uid: t.uid, role: t.role };
    next();
  } catch (e) { next(e instanceof HttpsError ? e : new HttpsError('unauthenticated', 'Invalid or expired token')); }
}
const handle = (fn) => async (req, res, next) => {
  try { res.json((await fn({ ...req.user, data: req.body || {} })) ?? { ok: true }); } catch (e) { next(e); }
};

app.get('/health', (_req, res) => res.json({ ok: true }));
app.post('/webhooks/revenuecat', (req, res, next) => webhook.revenuecat(req, res).catch(next));
for (const n of ['swipe', 'rewind', 'boost', 'likesYou', 'friendRequest', 'getSnapUrl', 'uploadSign', 'deleteSnap']) app.post(`/api/${n}`, auth, handle(user[n]));
app.post('/api/adminAction', auth, handle(adminRoutes.adminAction));

app.use((_req, res) => res.status(404).json({ error: { code: 'not-found', message: 'Not found' } }));
app.use((err, _req, res, _next) => {
  if (!(err instanceof HttpsError)) console.error(err);
  const code = err instanceof HttpsError ? err.code : 'internal';
  res.status(STATUS[code] || 500).json({ error: { code, message: err instanceof HttpsError ? err.message : 'Internal error' } });
});

const port = process.env.PORT || 8080;
const server = app.listen(port, () => console.log(`Spark server on :${port}`));
if (process.env.RUN_BACKGROUND !== 'false') {
  require('./listeners').start();
  require('./workers').start();
}
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => server.close(() => process.exit(0)));
