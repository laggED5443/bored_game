// No-limit Texas hold'em for up to six. No DOM. The table S is plain JSON with a fixed list of seats; an empty seat is null.
// act() plays the person whose turn it is. When S.turn is null during a hand, advance() deals the next card or pays out.
import { rank, suit, rankWord, RANKS } from '../../js/cards.js';

export const SEATS = 6;
export const STAKES = [{ blind: 200, buyin: 20_000 }, { blind: 1000, buyin: 100_000 }, { blind: 5000, buyin: 500_000 }]; // 100 big blinds each
const STREETS = ['pre', 'flop', 'turn', 'river'];

/* ---------- hands ---------- */
const NAMES = ['High card', 'Pair', 'Two pair', 'Three of a kind', 'Straight', 'Flush', 'Full house', 'Four of a kind', 'Straight flush'];
// Scores five cards as [kind, tie-breaking ranks...].
function five(cards) {
  const rs = cards.map(rank).sort((a, b) => b - a), n = new Map(); for (const r of rs) n.set(r, (n.get(r) ?? 0) + 1);
  const g = [...n].sort((a, b) => b[1] - a[1] || b[0] - a[0]), by = g.map(x => x[0]), shape = g.map(x => x[1]).join('');
  const flush = cards.every(c => suit(c) === suit(cards[0]));
  const top = by.length < 5 ? -1 : rs[0] - rs[4] === 4 ? rs[0] : rs[0] === 12 && rs[1] === 3 ? 3 : -1; // ace to five is five high
  if (top >= 0) return [flush ? 8 : 4, top];
  return [{ 41: 7, 32: 6, 311: 3, 221: 2, 2111: 1 }[shape] ?? (flush ? 5 : 0), ...by];
}
export function compare(a, b) { for (let i = 0; i < Math.max(a.length, b.length); i++) if ((a[i] ?? -1) !== (b[i] ?? -1)) return (a[i] ?? -1) - (b[i] ?? -1); return 0; }
// The best five of up to seven cards: { score, cards }.
export function best(cards) {
  let top = null;
  const pick = (from, got) => {
    if (got.length === 5) { const score = five(got); if (!top || compare(score, top.score) > 0) top = { score, cards: got }; return; }
    for (let i = from; i <= cards.length - (5 - got.length); i++) pick(i + 1, [...got, cards[i]]);
  };
  pick(0, []); return top;
}
const many = r => rankWord(r) === 'six' ? 'sixes' : rankWord(r) + 's';
export function handName([kind, a, b]) {
  if (kind === 8 && a === 12) return 'Royal flush';
  const high = () => `, ${rankWord(a)}${kind ? ' high' : ''}`;
  return NAMES[kind] + (kind === 1 ? ` of ${many(a)}` : kind === 2 ? `, ${many(a)} and ${many(b)}` : kind === 6 ? `, ${many(a)} over ${many(b)}` : kind === 3 || kind === 7 ? `, ${many(a)}` : high());
}
// What someone holds so far, for showing them. Before the flop that is at most a pair.
export function holding(cards, board) {
  if (cards.length + board.length >= 5) return handName(best([...cards, ...board]).score);
  return rank(cards[0]) === rank(cards[1]) ? handName([1, rank(cards[0])]) : `${[...cards].sort((a, b) => rank(b) - rank(a)).map(c => RANKS[rank(c)]).join(' ')}${suit(cards[0]) === suit(cards[1]) ? ' suited' : ''}`;
}

/* ---------- the table ---------- */
export const newTable = ({ blind, buyin }) => ({ v: 1, blind, buyin, button: -1, hand: 0, street: 'wait', board: [], deck: [], bet: 0, raise: 0, turn: null, players: Array(SEATS).fill(null), wins: [], shown: false });
export const playing = S => STREETS.includes(S.street);
export const seat = (S, i, name, stack) => { S.players[i] = { name, stack, bet: 0, put: 0, cards: [], folded: false, acted: false, out: false, gone: false, did: '' }; };
const ready = p => !!p && !p.out && !p.gone && p.stack > 0;
export const canDeal = S => S.players.filter(ready).length >= 2;
const inHand = p => !!p && p.cards.length > 0 && !p.folded;
const live = S => S.players.flatMap((p, i) => inHand(p) ? [i] : []);
const after = (S, i, ok) => { for (let k = 1; k <= SEATS; k++) { const j = (i + k + SEATS) % SEATS; if (ok(S.players[j], j)) return j; } return null; };
export const pot = S => S.players.reduce((a, p) => a + (p?.put ?? 0), 0);

function pay(p, n) { const x = Math.min(n, p.stack); p.stack -= x; p.bet += x; p.put += x; return x; }
export function deal(S, deck) {
  Object.assign(S, { deck, board: [], street: 'pre', bet: S.blind, raise: S.blind, wins: [], shown: false, hand: S.hand + 1 });
  for (const p of S.players) if (p) Object.assign(p, { bet: 0, put: 0, cards: [], folded: false, acted: false, did: '' });
  const inn = S.players.flatMap((p, i) => ready(p) ? [i] : []); // before the blinds, which can empty a stack
  S.button = after(S, S.button, ready);
  const small = inn.length === 2 ? S.button : after(S, S.button, ready), big = after(S, small, ready);
  for (const i of inn) S.players[i].cards = [S.deck.pop(), S.deck.pop()];
  pay(S.players[small], S.blind / 2); S.players[small].did = 'Small blind';
  pay(S.players[big], S.blind); S.players[big].did = 'Big blind';
  S.turn = next(S, big);
}
function mustAct(S, i) {
  const p = S.players[i]; if (!inHand(p) || !p.stack) return false;
  const others = live(S).filter(j => j !== i); if (!others.length) return false;
  const owed = Math.max(...others.map(j => S.players[j].bet)) > p.bet;
  if (!others.some(j => S.players[j].stack)) return owed; // everyone else is all in: only a call is left to make
  return !p.acted || p.bet < S.bet;
}
const next = (S, i) => after(S, i, (_, j) => mustAct(S, j));

// call 0 means a check. raise gives the range a bet can be raised to, or null.
export function options(S, i) {
  if (S.turn !== i || !playing(S)) return null;
  const p = S.players[i], owe = S.bet - p.bet, top = p.bet + p.stack;
  // Someone who has acted may raise again only after a full raise, which clears acted.
  const can = !p.acted && p.stack > owe && live(S).some(j => j !== i && S.players[j].stack);
  return { call: Math.min(owe, p.stack), raise: can ? { min: Math.min(S.bet + S.raise, top), max: top } : null };
}
export function legal(S, i, m) {
  const o = options(S, i); if (!o || !m || typeof m !== 'object') return false;
  if (m.do === 'raise') return !!o.raise && Number.isInteger(m.to) && m.to >= o.raise.min && m.to <= o.raise.max;
  return m.do === 'fold' || m.do === 'call';
}
export function act(S, i, m) {
  if (!legal(S, i, m)) throw new Error('Not allowed now');
  const p = S.players[i], o = options(S, i);
  if (m.do === 'fold') { p.folded = true; p.did = 'Fold'; }
  if (m.do === 'call') { pay(p, o.call); p.did = o.call ? 'Call' : 'Check'; }
  if (m.do === 'raise') {
    const size = m.to - S.bet; p.did = S.bet ? 'Raise' : 'Bet';
    if (size >= S.raise) { S.raise = size; for (const q of S.players) if (q) q.acted = false; } // a short all-in does not reopen the betting
    pay(p, m.to - p.bet); S.bet = m.to;
  }
  if (!p.stack && !p.folded) p.did = 'All in';
  p.acted = true; S.turn = next(S, i);
}
// Takes someone out of the hand whoever's turn it is, for when they leave.
export function drop(S, i) {
  const p = S.players[i]; if (!playing(S) || !inHand(p)) return;
  p.folded = true; p.did = 'Left';
  if (S.turn !== null && !mustAct(S, S.turn)) S.turn = next(S, S.turn);
}

export function advance(S) {
  if (!playing(S) || S.turn !== null) throw new Error('Not ready');
  const inn = live(S);
  if (inn.length > 1 && S.street !== 'river') {
    const n = S.street === 'pre' ? 3 : 1; for (let k = 0; k < n; k++) S.board.push(S.deck.pop());
    S.street = STREETS[STREETS.indexOf(S.street) + 1]; S.bet = 0; S.raise = S.blind;
    for (const p of S.players) if (p) { p.bet = 0; p.acted = false; if (inHand(p) && p.stack) p.did = ''; }
    S.turn = next(S, S.button); return;
  }
  S.shown = inn.length > 1; settle(S, inn); S.street = 'show'; S.bet = 0;
  for (const p of S.players) if (p) { p.bet = 0; p.put = 0; }
}
function settle(S, inn) {
  const all = S.players.flatMap((p, i) => p?.put ? [i] : []), won = new Map(), give = (i, n) => { S.players[i].stack += n; };
  const [most, second] = all.map(i => S.players[i].put).sort((a, b) => b - a);
  const lone = inn.find(i => S.players[i].put === most);
  if (most > (second ?? 0) && lone !== undefined) { S.players[lone].put = second ?? 0; give(lone, most - (second ?? 0)); } // nobody matched this part. Anyone who folded leaves theirs
  const hands = new Map(inn.map(i => [i, S.shown ? best([...S.players[i].cards, ...S.board]) : null]));
  let under = 0, left = all.reduce((a, i) => a + S.players[i].put, 0);
  const levels = [...new Set(inn.map(i => S.players[i].put))].sort((a, b) => a - b);
  levels.forEach((level, k) => { // one pot for each size of stake still in
    let size = all.reduce((a, i) => a + Math.max(0, Math.min(S.players[i].put, level) - under), 0);
    if (k === levels.length - 1) size = left; // with whatever people who folded put in above it
    left -= size; under = level; if (!size) return;
    const able = inn.filter(i => S.players[i].put >= level), top = S.shown ? able.reduce((a, i) => compare(hands.get(i).score, hands.get(a).score) > 0 ? i : a) : able[0];
    const wins = able.filter(i => !S.shown || compare(hands.get(i).score, hands.get(top).score) === 0);
    const order = wins.sort((a, b) => (a - S.button - 1 + SEATS) % SEATS - (b - S.button - 1 + SEATS) % SEATS), each = Math.floor(size / wins.length);
    order.forEach((i, n) => { const x = each + (n < size % wins.length ? 1 : 0); give(i, x); won.set(i, (won.get(i) ?? 0) + x); }); // odd chips go left of the button first
  });
  S.wins = [...won].map(([i, amount]) => ({ i, amount, hand: S.shown ? handName(hands.get(i).score) : '', cards: S.shown ? hands.get(i).cards : [] }));
}
// Between hands: clears seats of people who left or ran out. Gives the seats that ran out.
export function clean(S) {
  const bust = [];
  S.players.forEach((p, i) => { if (!p) return; p.cards = []; p.folded = false; p.did = ''; if (p.gone) S.players[i] = null; else if (!p.stack) { bust.push(i); S.players[i] = null; } });
  Object.assign(S, { street: 'wait', board: [], wins: [], shown: false, turn: null, deck: [] }); return bust;
}
