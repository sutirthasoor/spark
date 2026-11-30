const admin = require('firebase-admin');
const cloudinary = require('cloudinary').v2;
admin.initializeApp({ projectId: process.env.FIREBASE_PROJECT_ID || 'blog-app-55355' });
cloudinary.config({ cloud_name: process.env.CLOUDINARY_CLOUD_NAME, api_key: process.env.CLOUDINARY_API_KEY, api_secret: process.env.CLOUDINARY_API_SECRET, secure: true });
const db = admin.firestore(), FV = admin.firestore.FieldValue, TS = admin.firestore.Timestamp;

// ---------- Cloudinary media (replaces Firebase Storage) ----------
// Profile photos: public ("upload" type). Snaps + verification selfies: private ("authenticated" type),
// only viewable through short-lived signed download URLs minted here.
const rtype = (mediaType) => (mediaType === 'video' ? 'video' : 'image');
const snapPublicId = (snapId) => `spark/snaps/${snapId}/media`;
const selfiePublicId = (uid) => `spark/verifications/${uid}/selfie`;
const signedUrl = (publicId, mediaType, seconds) => cloudinary.utils.private_download_url(publicId, mediaType === 'video' ? 'mp4' : 'jpg',
  { resource_type: rtype(mediaType), type: 'authenticated', expires_at: Math.floor(Date.now() / 1000) + seconds });
const destroyMedia = (publicId, mediaType) => cloudinary.uploader.destroy(publicId, { resource_type: rtype(mediaType), type: 'authenticated', invalidate: true }).catch(() => {});
const deleteByPrefix = async (prefix) => {
  for (const type of ['upload', 'authenticated']) for (const resource_type of ['image', 'video'])
    await cloudinary.api.delete_resources_by_prefix(prefix, { type, resource_type }).catch(() => {});
};

// Same error shape as Firebase HttpsError so business logic stays unchanged.
class HttpsError extends Error { constructor(code, message) { super(message || code); this.code = code; } }
const STATUS = { 'invalid-argument': 400, unauthenticated: 401, 'permission-denied': 403, 'not-found': 404, 'failed-precondition': 412, 'resource-exhausted': 429 };

const pair = (a, b) => (a < b ? `${a}_${b}` : `${b}_${a}`);
const day = () => new Date().toISOString().slice(0, 10);
const need = (c, m = 'failed-precondition') => { if (!c) throw new HttpsError(m, m); };

async function isPremium(uid) {
  const u = (await db.doc(`users/${uid}`).get()).data() || {};
  const until = u.premiumUntil?.toMillis?.() ?? 0;
  return u.premium === true && (until === 0 || until > Date.now());
}
async function blockedEither(a, b) {
  const [x, y] = await Promise.all([db.doc(`blocks/${a}_${b}`).get(), db.doc(`blocks/${b}_${a}`).get()]);
  return x.exists || y.exists;
}
async function activeProfile(uid) {
  const p = await db.doc(`profiles/${uid}`).get();
  return p.exists && p.data().status === 'active' ? p.data() : null;
}
async function push(uid, type, title, body, data = {}) {
  try {
    const u = (await db.doc(`users/${uid}`).get()).data() || {};
    if (!u.fcmToken || u.notifPrefs?.[type] === false) return;
    await admin.messaging().send({ token: u.fcmToken, notification: { title, body }, data: { type, ...data } });
  } catch (e) { /* stale tokens are ignored */ }
}
async function audit(actor, action, target, reason, extra = {}) {
  await db.collection('audit_logs').add({ actor, action, target, reason: reason || '', ...extra, at: FV.serverTimestamp() });
}
const BAD = ['kill yourself', 'send nudes', 'rape', 'underage', 'child porn', 'western union', 'gift card', 'crypto investment'];
async function scanText(text, target, ref, type) {
  const t = (text || '').toLowerCase();
  const hit = BAD.find((w) => t.includes(w));
  if (hit) await db.collection('reports').add({ reporter: 'system', target, category: 'auto-flag', note: `keyword: ${hit}`, contentType: type, evidenceRef: ref, status: 'open', priority: 'high', at: FV.serverTimestamp(), history: [] });
}

module.exports = { admin, db, FV, TS, cloudinary, rtype, snapPublicId, selfiePublicId, signedUrl, destroyMedia, deleteByPrefix, HttpsError, STATUS, pair, day, need, isPremium, blockedEither, activeProfile, push, audit, scanText };
