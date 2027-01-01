// What a Tideline table sends online: hiding secrets, and checking everything received. Rooms themselves are in js/rooms.js.
import { CARDS, FOODS, GOALS, NOTES, MAX_PLAYERS } from './data.js';

export const PREFIX = 'slack-water-'; // from the game's old name. Changing it breaks links and seats

/* ---------- what each side may see ---------- */
// The host's view of the game with other people's hands, notes and the deck order removed.
export function hideFrom(S, seat) {
  const { online, ...open } = S;
  return {
    ...open, you: seat, rng: 0, deck: Array(S.deck.length).fill(-1), log: S.log.slice(-12),
    players: S.players.map((p, i) => i === seat || S.over ? p : { ...p, hand: p.hand.map(() => -1), note: null, offer: [] }),
  };
}
// Rebuilds a received game from checked numbers and strings only.
const int = (x, lo, hi) => { if (!Number.isInteger(x) || x < lo || x > hi) throw new Error('Bad message from host'); return x; };
const list = (a, max, f) => { if (!Array.isArray(a) || a.length > max) throw new Error('Bad message from host'); return a.map(f); };
const id = x => int(x, 0, CARDS.length - 1), str = (s, n) => String(s).slice(0, n);
const food = k => { if (!Object.hasOwn(FOODS, k)) throw new Error('Bad message from host'); return k; };
export function checkState(m) {
  const n = m.players?.length; int(n, 2, MAX_PLAYERS);
  const maybe = (x, hi) => x === null || x === undefined ? null : int(x, 0, hi);
  return {
    moon: int(m.moon, 0, 4), round: int(m.round, 0, 6), seat: int(m.seat, 0, n), tide: int(m.tide, 0, 99), over: !!m.over, ready: !!m.ready,
    deck: Array(int(m.deck?.length, 0, CARDS.length)).fill(-1), discard: list(m.discard, CARDS.length, id), open: list(m.open, 3, id), drift: list(m.drift, 6, food),
    goals: list(m.goals, 4, g => int(g, 0, GOALS.length - 1)), tally: list(m.tally ?? [], 4, c => { const a = list(c, n, x => int(x, 0, 999)); int(a.length, n, n); return a; }), log: list(m.log, 12, l => str(l, 200)),
    players: list(m.players, n, p => ({
      name: str(p.name, 20), bot: !!p.bot, remote: !!p.remote, note: maybe(p.note, NOTES.length - 1),
      food: { p: int(p.food?.p, 0, 999), a: int(p.food?.a, 0, 999), s: int(p.food?.s, 0, 999) },
      hand: list(p.hand, CARDS.length, c => int(c, -1, CARDS.length - 1)), goals: list(p.goals, 4, g => int(g, 0, 99)),
      shore: list(p.shore, 3, z => list(z, 4, c => ({ id: id(c.id), young: int(c.young, 0, CARDS[id(c.id)].room), shoal: int(c.shoal, 0, CARDS.length) }))),
    })),
  };
}
// The table before a game: who sits where. null is a seat nobody was asked to fill.
const SEATS = ['host', 'friend', 'away', 'open', 'bot'], LEVELS = ['easy', 'medium', 'hard'];
export function checkTable(m) {
  const pick = (x, from) => { if (!from.includes(x)) throw new Error('Bad message from host'); return x; };
  const seats = list(m.seats, MAX_PLAYERS, s => s === null ? null : { kind: pick(s.kind, SEATS), name: str(s.name ?? '', 20), level: s.kind === 'bot' ? pick(s.level, LEVELS) : null });
  return { seats, you: m.you === null || m.you === undefined ? null : int(m.you, 0, seats.length - 1) };
}
export function checkRequest(r) {
  return {
    type: str(r.type, 10), prompt: str(r.prompt, 120), optional: !!r.optional,
    options: list(r.options, CARDS.length, o => { const key = str(o.key, 20); if (!/^[a-z]+(-[a-z0-9]+)?$/.test(key)) throw new Error('Bad message from host'); return { key, label: str(o.label, 60), detail: o.detail ? str(o.detail, 120) : '' }; }),
  };
}
export function checkMoon(m, n) {
  return { goal: str(m.goal, 60), counts: list(m.counts, n, x => int(x, 0, 999)), prizes: list(m.prizes, n, x => int(x, 0, 99)) };
}
