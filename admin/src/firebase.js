import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
const app = initializeApp({
  apiKey: 'AIzaSyBaZFjbTWUdIZktZkqmtu1dvmoHMYygMew', authDomain: 'blog-app-55355.firebaseapp.com', projectId: 'blog-app-55355',
  storageBucket: 'blog-app-55355.firebasestorage.app', messagingSenderId: '170320183967', appId: '1:170320183967:web:0225aad733b3894fd698aa',
});
export const auth = getAuth(app), db = getFirestore(app);
const API = import.meta.env.VITE_API_BASE || 'http://localhost:8080';
// POST to the Express server with the signed-in admin's ID token (replaces httpsCallable)
export const adminAction = async (data) => {
  const token = await auth.currentUser?.getIdToken();
  let r;
  try {
    r = await fetch(`${API}/api/adminAction`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify(data) });
  } catch { throw new Error('Cannot reach server'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error?.message || 'Request failed');
  return j;
};
