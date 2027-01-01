// Accounts for the whole site, on Firebase. No DOM, and nothing about any one game.
import { firebaseConfig, emulators } from './config.js';

const KEY = 'bored-game-account', HISTORIES = ['tideline']; // every game with a history, so deleting an account finds them all
export const NAME = /^[A-Za-z0-9_-]{2,14}$/, RESERVED = ['you', 'host', 'guest'];
const remember = m => { try { m ? localStorage.setItem(KEY, JSON.stringify({ uid: m.uid, name: m.name })) : localStorage.removeItem(KEY); } catch { /* storage blocked */ } };
const remembered = () => { try { const m = JSON.parse(localStorage.getItem(KEY)); return typeof m?.uid === 'string' ? { uid: m.uid, name: NAME.test(m.name) ? m.name : null } : null; } catch { return null; } };

let me = remembered(), busy = false, loading = null, A, F, auth, db;
const watchers = [];
export const current = () => me; // { uid, name }, where name is null until one is chosen
export const watch = f => { watchers.push(f); };
function set(next) {
  const same = me?.uid === next?.uid && me?.name === next?.name;
  me = next; remember(me); if (!same) watchers.forEach(f => f(me));
}

export function load() {
  return loading ??= (async () => {
    const [app, a, f] = await Promise.all([import('../vendor/firebase/firebase-app.js'), import('../vendor/firebase/firebase-auth.js'), import('../vendor/firebase/firebase-firestore-lite.js')]);
    A = a; F = f; const site = app.initializeApp(firebaseConfig);
    auth = A.initializeAuth(site, { persistence: [A.indexedDBLocalPersistence, A.browserLocalPersistence] }); db = F.getFirestore(site);
    if (emulators) { A.connectAuthEmulator(auth, emulators.auth, { disableWarnings: true }); F.connectFirestoreEmulator(db, ...emulators.firestore); }
    await auth.authStateReady();
    A.onAuthStateChanged(auth, u => { if (!busy) settle(u).catch(console.error); }); // also hears other tabs
    await settle(auth.currentUser).catch(console.error);
  })().catch(e => { loading = null; throw e; });
}
export { HISTORIES };
export async function reach() { await load(); return { F, db }; } // for wallet.js
const userDoc = uid => F.doc(db, 'users', uid), nameDoc = n => F.doc(db, 'usernames', n.toLowerCase());
async function settle(u) {
  if (!u) return set(null);
  if (me?.uid === u.uid && me.name) return;
  const d = await F.getDoc(userDoc(u.uid)); set({ uid: u.uid, name: d.exists() ? d.data().name : null });
}
// Runs a step without the auth listener reacting half way through it.
async function quietly(f) { await load(); busy = true; try { return await f(); } finally { busy = false; } }
const fail = code => Object.assign(new Error(code), { code });

async function claim(name) {
  const u = auth.currentUser, mine = await F.getDoc(userDoc(u.uid));
  if (mine.exists()) return set({ uid: u.uid, name: mine.data().name }); // chosen already, on another device
  if ((await F.getDoc(nameDoc(name))).exists()) throw fail('name-taken');
  await F.writeBatch(db).set(userDoc(u.uid), { name }).set(nameDoc(name), { uid: u.uid }).commit();
  set({ uid: u.uid, name });
}
const checkName = n => { if (!NAME.test(n)) throw fail('name-bad'); if (RESERVED.includes(n.toLowerCase())) throw fail('name-taken'); };
export const chooseName = name => quietly(async () => { checkName(name); await claim(name); });
export const signUp = (name, email, password) => quietly(async () => {
  checkName(name);
  if ((await F.getDoc(nameDoc(name))).exists()) throw fail('name-taken'); // before an account exists
  const { user } = await A.createUserWithEmailAndPassword(auth, email, password);
  A.sendEmailVerification(user).catch(console.error);
  // If the name can't be saved now, the account still exists and the dialog asks for a name again.
  try { await claim(name); } catch (e) { set({ uid: user.uid, name: null }); throw e; }
});
export const signIn = (email, password) => quietly(async () => {
  const { user } = await A.signInWithEmailAndPassword(auth, email, password);
  try { await settle(user); } catch (e) { await A.signOut(auth); throw e; }
});
export const signOut = () => quietly(async () => { await A.signOut(auth); set(null); });
export async function forgot(email) { await load(); await A.sendPasswordResetEmail(auth, email).catch(e => { if (e.code !== 'auth/user-not-found') throw e; }); }
export async function details() { // null if this device turns out to be signed out
  await load(); const u = auth.currentUser; if (!u) return null;
  if (!u.emailVerified) await u.reload().catch(() => {}); return { email: u.email, verified: u.emailVerified };
}
export async function sendLink() { await load(); await A.sendEmailVerification(auth.currentUser); }
const prove = password => A.reauthenticateWithCredential(auth.currentUser, A.EmailAuthProvider.credential(auth.currentUser.email, password));
export const changePassword = (old, next) => quietly(async () => { await prove(old); await A.updatePassword(auth.currentUser, next); });
export const deleteAccount = password => quietly(async () => {
  await prove(password); const u = auth.currentUser;
  for (const g of HISTORIES) for (;;) {
    const some = await F.getDocs(F.query(played(u.uid, g), F.limit(400))); if (some.empty) break;
    const b = F.writeBatch(db); some.forEach(d => b.delete(d.ref)); await b.commit();
  }
  const asked = await F.getDocs(F.collection(db, 'users', u.uid, 'invites')), gone = F.writeBatch(db); asked.forEach(x => gone.delete(x.ref));
  await gone.delete(F.doc(db, 'online', u.uid)).delete(F.doc(db, 'unseen', u.uid)).commit();
  const d = await F.getDoc(userDoc(u.uid));
  if (d.exists()) await F.writeBatch(db).delete(F.doc(db, 'users', u.uid, 'wallet', 'main')).delete(userDoc(u.uid)).delete(nameDoc(d.data().name)).commit();
  await A.deleteUser(u); set(null);
});

/* ---------- finished games ---------- */
const played = (uid, game) => F.collection(db, 'users', uid, 'games', game, 'played');
// What sync.js needs to reach one person's games. A deleted game stays as an empty record.
export const remoteGames = (game, uid) => ({
  async send(items) { // [{ id, record }], record null to delete
    await load();
    for (let i = 0; i < items.length; i += 100) {
      const b = F.writeBatch(db); for (const x of items.slice(i, i + 100)) b.set(F.doc(played(uid, game), x.id), { record: x.record && JSON.stringify(x.record), saved: F.serverTimestamp() });
      await b.commit();
    }
  },
  async since(after) { // everything saved after a [seconds, nanoseconds] mark, or all of it
    await load(); const out = []; let last = null;
    for (;;) {
      const page = await F.getDocs(F.query(played(uid, game), F.orderBy('saved'), ...(last ? [F.startAfter(last)] : after ? [F.where('saved', '>', new F.Timestamp(...after))] : []), F.limit(300)));
      for (const d of page.docs) { const { record, saved } = d.data(); let r = null; try { r = record && JSON.parse(record); } catch { continue; } out.push({ id: d.id, record: r, saved: [saved.seconds, saved.nanoseconds] }); }
      if (page.size < 300) return out; last = page.docs.at(-1);
    }
  },
});
