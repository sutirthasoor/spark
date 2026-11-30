const { db, FV, TS, cloudinary, snapPublicId, selfiePublicId, signedUrl, destroyMedia, push, HttpsError, pair, day, need, isPremium, blockedEither, activeProfile } = require('../helpers');
const FREE_LIKES = 50, FREE_SUPER = 1, PREMIUM_SUPER = 5, FREE_FRIEND_REQ = 30;

// Each handler receives { uid, role, data } — identical contract to the old callable functions.
exports.swipe = async ({ uid: me, data: { to, action } }) => {
  need(to && to !== me && ['like', 'superlike', 'pass'].includes(action), 'invalid-argument');
  need(await activeProfile(me), 'permission-denied');
  need(await activeProfile(to), 'not-found');
  if (await blockedEither(me, to)) throw new HttpsError('permission-denied', 'blocked');
  const prem = await isPremium(me);
  return db.runTransaction(async (tx) => {
    const uref = db.doc(`users/${me}`);
    const u = (await tx.get(uref)).data() || {};
    const fresh = u.quotaDay !== day();
    const likes = fresh ? 0 : u.likesCount || 0, sup = fresh ? 0 : u.superCount || 0;
    if (action !== 'pass') {
      if (!prem && likes >= FREE_LIKES) throw new HttpsError('resource-exhausted', 'Daily like limit reached. Go Premium for more.');
      if (action === 'superlike' && sup >= (prem ? PREMIUM_SUPER : FREE_SUPER)) throw new HttpsError('resource-exhausted', 'No Super Likes left today.');
    }
    if (action === 'pass') {
      tx.set(db.doc(`passes/${me}_${to}`), { from: me, to, at: FV.serverTimestamp() });
      tx.set(uref, { quotaDay: day(), likesCount: likes, superCount: sup, lastSwipe: { to, action } }, { merge: true });
      return { matched: false };
    }
    const mref = db.doc(`matches/${pair(me, to)}`);
    const [rev, ex] = await Promise.all([tx.get(db.doc(`likes/${to}_${me}`)), tx.get(mref)]);
    tx.set(db.doc(`likes/${me}_${to}`), { from: me, to, super: action === 'superlike', at: FV.serverTimestamp() });
    tx.set(uref, { quotaDay: day(), likesCount: likes + 1, superCount: sup + (action === 'superlike' ? 1 : 0), lastSwipe: { to, action } }, { merge: true });
    if (rev.exists && !ex.exists) {
      tx.set(mref, { users: [me, to].sort(), status: 'active', createdAt: FV.serverTimestamp(), lastMessage: '' });
      return { matched: true };
    }
    return { matched: false };
  });
};

exports.rewind = async ({ uid: me }) => {
  need(await isPremium(me), 'permission-denied');
  const u = (await db.doc(`users/${me}`).get()).data() || {};
  need(u.lastSwipe, 'not-found');
  const { to, action } = u.lastSwipe;
  if ((await db.doc(`matches/${pair(me, to)}`).get()).exists) throw new HttpsError('failed-precondition', 'Cannot rewind a match');
  await db.doc(action === 'pass' ? `passes/${me}_${to}` : `likes/${me}_${to}`).delete();
  await db.doc(`users/${me}`).update({ lastSwipe: FV.delete() });
  return { to };
};

exports.boost = async ({ uid: me }) => {
  need(await isPremium(me), 'permission-denied');
  await db.doc(`profiles/${me}`).update({ boostUntil: TS.fromMillis(Date.now() + 30 * 60 * 1000) });
  return { ok: true };
};

exports.likesYou = async ({ uid: me }) => {
  const snap = await db.collection('likes').where('to', '==', me).limit(100).get();
  const prem = await isPremium(me);
  const out = [];
  for (const d of snap.docs) {
    const from = d.data().from;
    if ((await db.doc(`passes/${me}_${from}`).get()).exists || (await db.doc(`likes/${me}_${from}`).get()).exists) continue;
    if (await blockedEither(me, from)) continue;
    out.push(from);
  }
  if (!prem) return { premium: false, count: out.length, profiles: [] };
  const profiles = (await Promise.all(out.map((u) => db.doc(`profiles/${u}`).get()))).filter((p) => p.exists && p.data().status === 'active').map((p) => p.data());
  return { premium: true, count: profiles.length, profiles };
};

exports.friendRequest = async ({ uid: me, data: { to } }) => {
  need(to && to !== me, 'invalid-argument');
  need(await activeProfile(me), 'permission-denied');
  if (await blockedEither(me, to)) throw new HttpsError('permission-denied', 'blocked');
  if ((await db.doc(`friendships/${pair(me, to)}`).get()).exists) return { already: true };
  await db.runTransaction(async (tx) => {
    const uref = db.doc(`users/${me}`); const u = (await tx.get(uref)).data() || {};
    const n = u.frDay === day() ? u.frCount || 0 : 0;
    if (n >= FREE_FRIEND_REQ) throw new HttpsError('resource-exhausted', 'Friend request limit reached today');
    tx.set(uref, { frDay: day(), frCount: n + 1 }, { merge: true });
    tx.set(db.doc(`friend_requests/${me}_${to}`), { from: me, to, status: 'pending', at: FV.serverTimestamp() });
  });
  return { ok: true };
};

// Snap open: server-authorised, short-lived signed URL
exports.getSnapUrl = async ({ uid: me, data: { snapId } }) => {
  need(typeof snapId === 'string' && snapId, 'invalid-argument');
  const s = (await db.doc(`snaps/${snapId}`).get()).data();
  need(s && s.status === 'sent' && s.recipients.includes(me), 'permission-denied');
  need((await db.doc(`friendships/${pair(s.sender, me)}`).get()).exists, 'permission-denied');
  if (await blockedEither(s.sender, me)) throw new HttpsError('permission-denied', 'blocked');
  const rref = db.doc(`snaps/${snapId}/recipients/${me}`);
  const ok = await db.runTransaction(async (tx) => {
    const r = (await tx.get(rref)).data();
    if (!r) return false;
    if (Date.now() > r.expiresAt.toMillis() || (r.viewCount || 0) >= (r.maxViews || 1)) { tx.update(rref, { state: 'expired' }); return false; }
    tx.update(rref, { viewCount: FV.increment(1), state: 'opened', openedAt: FV.serverTimestamp() });
    return true;
  });
  if (!ok) throw new HttpsError('failed-precondition', 'expired');
  const url = signedUrl(snapPublicId(snapId), s.mediaType, 60); // expires in 60s
  push(s.sender, 'snap', 'Snap opened', 'Someone opened your Snap');
  return { url, mediaType: s.mediaType, caption: s.caption || '', seconds: s.mediaType === 'video' ? 30 : 10 };
};

// Signed direct-to-Cloudinary upload. The API secret never leaves the server; the app POSTs the file
// straight to Cloudinary with these params. kind: 'profile' | 'snap' | 'selfie'
exports.uploadSign = async ({ uid, data: { kind, snapId, video } }) => {
  need(['profile', 'snap', 'selfie'].includes(kind), 'invalid-argument');
  const IMG = 'jpg,jpeg,png,webp,heic';
  let resourceType = 'image', params;
  if (kind === 'profile') {
    params = { public_id: `spark/profiles/${uid}/p${Date.now()}${Math.random().toString(36).slice(2, 6)}`, type: 'upload', allowed_formats: IMG };
  } else if (kind === 'selfie') {
    params = { public_id: selfiePublicId(uid), type: 'authenticated', allowed_formats: IMG, overwrite: 'true', invalidate: 'true' };
  } else {
    need(typeof snapId === 'string' && /^[A-Za-z0-9]{10,40}$/.test(snapId), 'invalid-argument');
    const ex = (await db.doc(`snaps/${snapId}`).get()).data();
    if (ex && ex.sender !== uid) throw new HttpsError('permission-denied', 'permission-denied');
    resourceType = video ? 'video' : 'image';
    params = { public_id: snapPublicId(snapId), type: 'authenticated', allowed_formats: video ? 'mp4,mov' : IMG };
  }
  params.timestamp = String(Math.floor(Date.now() / 1000));
  params.signature = cloudinary.utils.api_sign_request(params, cloudinary.config().api_secret);
  return { cloudName: cloudinary.config().cloud_name, apiKey: cloudinary.config().api_key, resourceType, params };
};

// Sender unsend (was done client-side against Storage)
exports.deleteSnap = async ({ uid, data: { snapId } }) => {
  need(typeof snapId === 'string' && snapId, 'invalid-argument');
  const ref = db.doc(`snaps/${snapId}`); const s = (await ref.get()).data();
  need(s && s.sender === uid, 'permission-denied');
  await destroyMedia(snapPublicId(snapId), s.mediaType);
  const rs = await ref.collection('recipients').get(); await Promise.all(rs.docs.map((d) => d.ref.delete()));
  await ref.delete();
  return { ok: true };
};
