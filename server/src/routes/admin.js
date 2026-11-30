const { admin, db, FV, TS, snapPublicId, selfiePublicId, signedUrl, HttpsError, need, push, audit } = require('../helpers');

exports.adminAction = async ({ uid: actor, role: r, data: d }) => {
  need(['admin', 'moderator'].includes(r), 'permission-denied');
  const isAdmin = r === 'admin';
  const setStatus = async (uid, status, reason) => {
    await db.doc(`profiles/${uid}`).update({ status, statusReason: reason || '', statusAt: FV.serverTimestamp() });
    const off = ['suspended', 'banned'].includes(status);
    await admin.auth().updateUser(uid, { disabled: off }).catch(() => {});
    if (off) await admin.auth().revokeRefreshTokens(uid).catch(() => {});
  };
  switch (d.type) {
    case 'setUserStatus':
      need(['active', 'restricted', 'suspended', 'banned'].includes(d.status), 'invalid-argument');
      await setStatus(d.uid, d.status, d.reason); await audit(actor, `user_${d.status}`, d.uid, d.reason); break;
    case 'assignReport':
      await db.doc(`reports/${d.reportId}`).update({ assignee: actor, status: 'in_review', history: FV.arrayUnion({ by: actor, act: 'assigned', at: Date.now() }) });
      await audit(actor, 'report_assigned', d.reportId); break;
    case 'resolveReport': {
      const map = { warning: null, content_removal: null, temporary_restriction: 'restricted', chat_snap_restriction: 'restricted', suspension: 'suspended', permanent_ban: 'banned', escalation: null, dismiss: null };
      need(d.action in map, 'invalid-argument');
      const rep = (await db.doc(`reports/${d.reportId}`).get()).data();
      need(rep, 'not-found');
      if (map[d.action]) await setStatus(rep.target, map[d.action], d.note);
      if (d.action === 'warning') await push(rep.target, 'service', 'Community warning', 'Your account received a warning for violating our guidelines.');
      await db.doc(`reports/${d.reportId}`).update({ status: d.action === 'escalation' ? 'escalated' : 'resolved', action: d.action, note: d.note || '', resolvedBy: actor, history: FV.arrayUnion({ by: actor, act: d.action, note: d.note || '', at: Date.now() }) });
      await audit(actor, `report_${d.action}`, d.reportId, d.note, { target: rep.target }); break; }
    case 'decideAppeal':
      await db.doc(`appeals/${d.appealId}`).update({ status: d.approved ? 'approved' : 'rejected', decidedBy: actor });
      if (d.approved) await setStatus(d.uid, 'active', 'appeal approved');
      await audit(actor, d.approved ? 'appeal_approved' : 'appeal_rejected', d.uid, d.note); break;
    case 'reviewVerification': {
      const f = d.verType === 'id' ? 'verifiedId' : 'verifiedPhoto';
      await db.doc(`profiles/${d.uid}`).update({ [f]: !!d.approved });
      await db.doc(`verifications/${d.uid}`).update({ status: d.approved ? 'approved' : 'rejected', reviewedBy: actor, providerRef: d.providerRef || null });
      await audit(actor, `verification_${d.approved ? 'approved' : 'rejected'}`, d.uid, d.verType); break; }
    case 'snapEvidence': {
      const s = (await db.doc(`snaps/${d.snapId}`).get()).data(); need(s && s.reported, 'failed-precondition');
      const url = signedUrl(snapPublicId(d.snapId), s.mediaType, 120);
      await audit(actor, 'evidence_viewed', d.snapId, d.reason || 'case review'); return { url, mediaType: s.mediaType }; }
    case 'verificationImage': {
      need(typeof d.uid === 'string' && d.uid, 'invalid-argument');
      await audit(actor, 'verification_selfie_viewed', d.uid, 'review');
      return { url: signedUrl(selfiePublicId(d.uid), 'photo', 120) }; }
    case 'setRole':
      need(isAdmin && ['admin', 'moderator', 'none'].includes(d.role), 'permission-denied');
      await admin.auth().setCustomUserClaims(d.uid, d.role === 'none' ? {} : { role: d.role });
      await db.doc(`admin_users/${d.uid}`).set({ uid: d.uid, email: d.email || '', role: d.role, at: FV.serverTimestamp() });
      await audit(actor, 'role_set', d.uid, d.role); break;
    case 'grantPremium':
      need(isAdmin, 'permission-denied');
      await db.doc(`users/${d.uid}`).set({ premium: true, premiumUntil: TS.fromMillis(Date.now() + (d.days || 30) * 864e5) }, { merge: true });
      await audit(actor, 'premium_granted', d.uid, `${d.days} days`); break;
    default: throw new HttpsError('invalid-argument', 'unknown action');
  }
  return { ok: true };
};
