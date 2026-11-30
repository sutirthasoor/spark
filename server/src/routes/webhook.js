const { db, FV, TS } = require('../helpers');

// RevenueCat -> entitlements (Apple/Google billing handled by RevenueCat)
exports.revenuecat = async (req, res) => {
  const secret = process.env.REVENUECAT_AUTH;
  if (!secret || req.get('Authorization') !== `Bearer ${secret}`) return res.status(401).end();
  const e = req.body?.event || {}; const uid = e.app_user_id; if (!uid) return res.status(200).end();
  const until = e.expiration_at_ms ? TS.fromMillis(e.expiration_at_ms) : null;
  const on = ['INITIAL_PURCHASE', 'RENEWAL', 'UNCANCELLATION', 'PRODUCT_CHANGE', 'NON_RENEWING_PURCHASE'].includes(e.type);
  const off = ['EXPIRATION', 'REFUND'].includes(e.type) || (e.type === 'CANCELLATION' && e.cancel_reason === 'CUSTOMER_SUPPORT');
  if (on) await db.doc(`users/${uid}`).set({ premium: true, premiumUntil: until }, { merge: true });
  if (off) await db.doc(`users/${uid}`).set({ premium: false, premiumUntil: until }, { merge: true });
  await db.doc(`subscriptions/${uid}`).set({ uid, status: e.type, product: e.product_id, store: e.store, until, country: e.country_code || null, at: FV.serverTimestamp() }, { merge: true });
  res.status(200).end();
};
