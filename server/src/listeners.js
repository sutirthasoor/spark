// Replaces Firestore-triggered Cloud Functions with Admin-SDK realtime listeners.
// Each listener only watches documents created/updated AFTER `since`, and `since` is checkpointed
// in system/listeners every 30s, so a restart replays at most ~30s of events (no full-collection reads).
const { db, TS, snapPublicId, destroyMedia, pair, blockedEither, push, scanText } = require('./helpers');
const SNAPS_PER_HOUR = 60;

function watch(name, query, onAdded, onModified) {
  const sub = () => query().onSnapshot(
    (snap) => snap.docChanges().forEach((c) => {
      const h = c.type === 'added' ? onAdded : c.type === 'modified' ? onModified : null;
      if (h) Promise.resolve(h(c.doc)).catch((e) => console.error(`[listener:${name}]`, e.message));
    }),
    (err) => { console.error(`[listener:${name}] ${err.message} - retrying in 5s`); setTimeout(sub, 5000); },
  );
  sub();
}

async function onSnapCreated(doc) {
  const ref = doc.ref, s = doc.data(), id = doc.id;
  if (s.status !== 'sent' || s.scanned) return;
  const kill = async () => { await destroyMedia(snapPublicId(id), s.mediaType); const rs = await ref.collection('recipients').get(); await Promise.all(rs.docs.map((d) => d.ref.delete())); await ref.delete(); };
  const recent = await db.collection('snaps').where('sender', '==', s.sender).where('createdAt', '>', TS.fromMillis(Date.now() - 3600e3)).count().get();
  if (recent.data().count > SNAPS_PER_HOUR) return kill();
  const valid = [];
  for (const r of s.recipients) {
    if ((await db.doc(`friendships/${pair(s.sender, r)}`).get()).exists && !(await blockedEither(s.sender, r))) valid.push(r);
    else await ref.collection('recipients').doc(r).delete();
  }
  if (!valid.length) return kill();
  const exp = (await ref.collection('recipients').get()).docs.map((d) => d.data().expiresAt.toMillis());
  await ref.update({ recipients: valid, expireAt: TS.fromMillis(Math.max(...exp)), scanned: true });
  await scanText(s.caption, s.sender, id, 'snap');
  await Promise.all(valid.map((r) => push(r, 'snap', 'New Snap', 'You have a new Snap', { snapId: id }))); // generic preview
}

const lastBio = new Map();
function start() {
  db.doc('system/listeners').get().then((d) => {
    const cp = d.data()?.since?.toMillis?.();
    const since = TS.fromMillis(cp ? Math.min(cp, Date.now()) : Date.now());
    const beat = () => db.doc('system/listeners').set({ since: TS.now() }, { merge: true }).catch(() => {});
    setInterval(beat, 30e3).unref();

    watch('snaps', () => db.collection('snaps').where('createdAt', '>', since), onSnapCreated);

    watch('messages', () => db.collectionGroup('messages').where('at', '>', since), async (d) => {
      const m = d.data(), mid = d.ref.parent.parent.id;
      const match = (await db.doc(`matches/${mid}`).get()).data(); if (!match) return;
      const other = match.users.find((u) => u !== m.sender);
      await push(other, 'chat', 'New message', 'You have a new message', { matchId: mid });
      await scanText(m.text, m.sender, `${mid}/${d.id}`, 'chat');
    });

    watch('matches', () => db.collection('matches').where('createdAt', '>', since),
      (d) => Promise.all(d.data().users.map((u) => push(u, 'match', "It's a match!", 'Open Spark to say hi'))));

    watch('likes', () => db.collection('likes').where('at', '>', since),
      (d) => push(d.data().to, 'like', 'Someone likes you', 'See who in Likes You'));

    watch('friend_requests', () => db.collection('friend_requests').where('at', '>', since),
      (d) => push(d.data().to, 'friend', 'Friend request', 'Someone wants to be your friend'));

    // Acceptance creates a friendship doc (client batch also flips the request to "accepted")
    watch('friendships', () => db.collection('friendships').where('at', '>', since), async (d) => {
      const [a, b] = d.data().users;
      for (const k of [`${a}_${b}`, `${b}_${a}`]) {
        const r = (await db.doc(`friend_requests/${k}`).get()).data();
        if (r?.status === 'accepted') return push(r.from, 'friend', 'Friend request accepted', 'You can now exchange Snaps');
      }
    });

    const bio = (d) => { const b = d.data().bio; if (lastBio.get(d.id) === b) return; lastBio.set(d.id, b); return scanText(b, d.id, d.id, 'profile'); };
    watch('profiles', () => db.collection('profiles').where('updatedAt', '>', since), bio, bio);

    watch('reports', () => db.collection('reports').where('at', '>', since), async (d) => {
      const r = d.data();
      if (r.contentType === 'snap' && r.evidenceRef) await db.doc(`snaps/${r.evidenceRef}`).update({ reported: true }).catch(() => {});
      if (!r.history || !r.priority) await d.ref.update({ history: r.history || [], priority: r.priority || 'normal' }).catch(() => {});
    });
    console.log('Firestore listeners started, since', since.toDate().toISOString());
  }).catch((e) => console.error('listeners failed to start', e));
}
module.exports = { start };
