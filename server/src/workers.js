// Replaces scheduled Cloud Functions. Run on ONE instance only (RUN_BACKGROUND=false elsewhere).
const cron = require('node-cron');
const { admin, db, FV, TS, snapPublicId, destroyMedia, deleteByPrefix, audit } = require('./helpers');

const guard = (name, fn) => { let busy = false; return async () => { if (busy) return; busy = true; try { await fn(); } catch (e) { console.error(`[worker:${name}]`, e); } finally { busy = false; } }; };

const snapWorker = async () => {
  const now = TS.now();
  const exp = await db.collectionGroup('recipients').where('expiresAt', '<', now).where('state', '==', 'delivered').limit(400).get();
  await Promise.all(exp.docs.map((d) => d.ref.update({ state: 'expired' })));
  const old = await db.collection('snaps').where('status', '==', 'sent').where('expireAt', '<', TS.fromMillis(Date.now() - 3600e3)).limit(200).get();
  for (const d of old.docs) {
    const s = d.data();
    if (s.reported && !(s.retainUntil && s.retainUntil.toMillis() < Date.now())) { if (!s.retainUntil) await d.ref.update({ retainUntil: TS.fromMillis(Date.now() + 30 * 864e5) }); continue; }
    await destroyMedia(snapPublicId(d.id), s.mediaType);
    await d.ref.update({ status: 'purged', purgedAt: FV.serverTimestamp() });
  }
  await db.doc('system/health').set({ snapWorkerLastRun: FV.serverTimestamp(), expired: exp.size, purged: old.size }, { merge: true });
};

const deletionWorker = async () => {
  const q = await db.collection('profiles').where('status', '==', 'deletion_requested').limit(50).get();
  for (const d of q.docs) {
    const u = d.id;
    for (const c of ['likes', 'passes']) { const s = await db.collection(c).where('from', '==', u).get(); await Promise.all(s.docs.map((x) => x.ref.delete())); }
    const f = await db.collection('friendships').where('users', 'array-contains', u).get(); await Promise.all(f.docs.map((x) => x.ref.delete()));
    const m = await db.collection('matches').where('users', 'array-contains', u).get(); await Promise.all(m.docs.map((x) => x.ref.update({ status: 'deleted' })));
    await deleteByPrefix(`spark/profiles/${u}/`);
    await deleteByPrefix(`spark/verifications/${u}/`);
    await db.doc(`users/${u}`).delete().catch(() => {}); await d.ref.delete();
    await admin.auth().deleteUser(u).catch(() => {});
    await audit('system', 'account_deleted', u, 'user request');
  }
};

const reconcileSubs = async () => {
  const q = await db.collection('users').where('premium', '==', true).where('premiumUntil', '<', TS.now()).limit(300).get();
  await Promise.all(q.docs.map((d) => d.ref.update({ premium: false })));
};

function start() {
  cron.schedule('*/15 * * * *', guard('snap', snapWorker));
  cron.schedule('0 3 * * *', guard('deletion', deletionWorker));
  cron.schedule('30 3 * * *', guard('reconcile', reconcileSubs));
  console.log('Workers scheduled');
}
module.exports = { start };
