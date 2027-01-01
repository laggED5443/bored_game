// Who has been on the site lately, and invitations to a table. No DOM.
// Someone is in `online`, or in `unseen` if they hide: only an admin may read that one. firestore.rules keeps them out of both at once.
import { current, reach } from './account.js';

export const GAMES = { tideline: 'Tideline', poker: 'Rack Poker', blackjack: 'Blackjack' };
export const JOINABLE = ['tideline', 'poker'];
const MIN = 60_000, DAY = 1440 * MIN;
export const ONLINE = 5 * MIN, RECENT = 7 * DAY, FRESH = 30 * MIN; // counted as here now, listed at all, and how long an invitation lasts

export function seen(at, now) {
  if (at === null) return 'No visit recorded yet';
  const m = Math.floor((now - at) / MIN); if (now - at < ONLINE) return 'Online now';
  const n = m < 60 ? [m, 'minute'] : m < 1440 ? [Math.floor(m / 60), 'hour'] : [Math.floor(m / 1440), 'day'];
  return `Seen ${n[0]} ${n[1]}${n[0] === 1 ? '' : 's'} ago`;
}
// Invitations are written by other people, so nothing in them is trusted. null if it makes no sense.
export const checkInvite = (from, d) => JOINABLE.includes(d?.game) && /^[a-z0-9]{4,12}$/.test(d.room) && typeof d.name === 'string' && d.at?.toMillis
  ? { from, name: d.name.slice(0, 14), game: d.game, room: d.room, at: d.at.toMillis() } : null;

let skew = 0; // how far this device's clock is from the server's
export const now = () => Date.now() + skew;
const spot = (F, db, hidden, uid) => F.doc(db, hidden ? 'unseen' : 'online', uid);

// What this person's account says about them: { hidden, admin }.
export async function myself() {
  const { F, db } = await reach(), { uid } = current();
  const [h, a] = await Promise.all([F.getDoc(spot(F, db, true, uid)), F.getDoc(F.doc(db, 'admins', uid))]);
  return { hidden: h.exists(), admin: a.exists() };
}
// Says this person is here. Also used to hide or show them, which moves them from one list to the other.
export async function beat(hidden, game, first) {
  const { F, db } = await reach(), me = current(), ref = spot(F, db, hidden, me.uid), t = Date.now();
  await F.writeBatch(db).delete(spot(F, db, !hidden, me.uid)).set(ref, { name: me.name, game, at: F.serverTimestamp() }).commit();
  if (first) { const d = await F.getDoc(ref); if (d.exists()) skew = d.data().at.toMillis() - (t + Date.now()) / 2; }
}
// most: how many to read from each list. Every one is a read on Firebase's free plan.
export async function everyone(admin, most = 60) {
  const { F, db } = await reach(), from = F.Timestamp.fromMillis(now() - RECENT);
  const get = async where => (await F.getDocs(F.query(F.collection(db, where), F.where('at', '>', from), F.orderBy('at', 'desc'), F.limit(most)))).docs
    .map(d => ({ uid: d.id, name: String(d.data().name), game: d.data().game, at: d.data().at.toMillis(), hidden: where === 'unseen' }));
  return (await Promise.all([get('online'), ...(admin ? [get('unseen')] : [])])).flat().sort((a, b) => b.at - a.at);
}
// Every account on the site, for admins, with when each was last here. at is null for people not seen since this was first recorded.
// Reads two documents for each account, so it is loaded when the list is opened and not on every refresh.
export async function accounts() {
  const { F, db } = await reach();
  const all = async where => { const out = []; for (;;) { const page = await F.getDocs(F.query(F.collection(db, where), F.orderBy(F.documentId()), ...(out.length ? [F.startAfter(out.at(-1))] : []), F.limit(300))); out.push(...page.docs); if (page.size < 300) return out; } };
  const [users, online, unseen] = await Promise.all(['users', 'online', 'unseen'].map(all));
  const visit = hidden => d => ({ uid: d.id, name: String(d.data().name), game: d.data().game, at: d.data().at.toMillis(), hidden });
  return merge(users.map(d => ({ uid: d.id, name: String(d.data().name), game: '', at: null, hidden: false })), [...online.map(visit(false)), ...unseen.map(visit(true))]);
}
// Puts newer news over an older list, most recently active first.
export function merge(list, news) {
  const by = new Map(list.map(p => [p.uid, p])); for (const p of news) by.set(p.uid, p);
  return [...by.values()].sort((a, b) => (b.at ?? -1) - (a.at ?? -1) || a.name.localeCompare(b.name));
}
export async function invite(to, { game, room }) {
  const { F, db } = await reach(), me = current();
  await F.setDoc(F.doc(db, 'users', to, 'invites', me.uid), { name: me.name, game, room, at: F.serverTimestamp() });
}
export async function dismiss(from) { const { F, db } = await reach(); await F.deleteDoc(F.doc(db, 'users', current().uid, 'invites', from)); }
export async function invites() { // newest first. Old and broken ones are thrown away
  const { F, db } = await reach(), got = await F.getDocs(F.query(F.collection(db, 'users', current().uid, 'invites'), F.limit(20))), out = [];
  for (const d of got.docs) { const i = checkInvite(d.id, d.data()); if (i && now() - i.at < FRESH) out.push(i); else dismiss(d.id).catch(console.warn); }
  return out.sort((a, b) => b.at - a.at);
}
