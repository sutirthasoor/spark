// Usage: GOOGLE_APPLICATION_CREDENTIALS=key.json node scripts/setAdmin.js admin@email.com
// Create the user first in Firebase Console > Authentication (email/password).
const admin = require('../server/node_modules/firebase-admin');
admin.initializeApp({ projectId: 'blog-app-55355' });
(async () => {
  const u = await admin.auth().getUserByEmail(process.argv[2]);
  await admin.auth().setCustomUserClaims(u.uid, { role: 'admin' });
  await admin.firestore().doc(`admin_users/${u.uid}`).set({ uid: u.uid, email: u.email, role: 'admin' });
  console.log('Admin set:', u.uid);
})();
