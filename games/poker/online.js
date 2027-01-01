// What a poker table sends to each person, and how they check it. Nothing that arrives is trusted.
import { SEATS, pot } from './engine.js';

export const PREFIX = 'rack-poker-';
// Hides the deck and other people's cards. you: their seat, or null for someone watching.
// A seat can pass to someone new while the last person's hand is still being played, so gone players are nobody's.
export function view(S, you, { left = 0, going = false, closing = false, here = () => true } = {}) {
  return {
    you, blind: S.blind, buyin: S.buyin, button: S.button, hand: S.hand, street: S.street, board: S.board, bet: S.bet, raise: S.raise, turn: S.turn, pot: pot(S), wins: S.wins, shown: S.shown, left, going, closing,
    players: S.players.map((p, i) => p && {
      name: p.name, stack: p.stack, bet: p.bet, put: p.put, folded: p.folded, acted: p.acted, out: p.out, gone: p.gone, did: p.did, here: here(i),
      cards: i === you && !p.gone || S.shown && !p.folded ? p.cards : p.cards.map(() => -1),
    }),
  };
}
const bad = () => { throw new Error('Bad message from host'); };
const int = (x, lo, hi) => Number.isInteger(x) && x >= lo && x <= hi ? x : bad();
const list = (a, max, f) => Array.isArray(a) && a.length <= max ? a.map(f) : bad();
const str = (s, n) => typeof s === 'string' ? s.slice(0, n) : bad();
const chips = x => int(x, 0, 1_000_000_000);
const STREETS = ['wait', 'pre', 'flop', 'turn', 'river', 'show'];
export function checkView(m) {
  const spot = x => x === null || x === undefined ? null : int(x, 0, SEATS - 1), card = c => int(c, 0, 51);
  const v = {
    you: spot(m.you), blind: int(m.blind, 2, 1e6), buyin: int(m.buyin, 2, 1e8), button: int(m.button, -1, SEATS - 1), hand: int(m.hand, 0, 1e9),
    street: STREETS.includes(m.street) ? m.street : bad(), board: list(m.board, 5, card), bet: chips(m.bet), raise: chips(m.raise), turn: spot(m.turn), pot: chips(m.pot),
    wins: list(m.wins, SEATS, w => ({ i: int(w.i, 0, SEATS - 1), amount: chips(w.amount), hand: str(w.hand, 60), cards: list(w.cards, 5, card) })),
    shown: !!m.shown, left: int(Math.round(m.left), 0, 600_000), going: !!m.going, closing: !!m.closing,
    players: list(m.players, SEATS, p => p === null ? null : {
      name: str(p.name, 20), stack: chips(p.stack), bet: chips(p.bet), put: chips(p.put), folded: !!p.folded, acted: !!p.acted, out: !!p.out, gone: !!p.gone, did: str(p.did, 20), here: !!p.here, cards: list(p.cards, 2, c => int(c, -1, 51)),
    }),
  };
  if (v.players.length !== SEATS || v.turn !== null && !v.players[v.turn] || v.wins.some(w => !v.players[w.i])) bad();
  const me = v.players[v.you]; if (me && !me.gone && me.cards.includes(-1)) bad();
  return v;
}
// What a guest may ask for. Moves are checked again against the rules by the table.
export function checkSay(v) {
  if (v?.t === 'play' && ['fold', 'call', 'raise'].includes(v.do)) return { t: 'play', do: v.do, to: v.to, hand: v.hand, street: v.street };
  return v?.t === 'out' ? { t: 'out', out: !!v.out } : null;
}
