// Blackjack rules. No DOM, no currency: amounts are plain numbers.
// Every hand is dealt from six freshly shuffled decks, so counting cards does not help.
import { rank } from '../../js/cards.js';

export const MIN = 100, HOLD = 17, DECKS = 6, MAX_HANDS = 4; // bets go in steps of MIN, so 3 to 2 stays a whole number
export const worth = c => { const r = rank(c); return r === 12 ? 11 : Math.min(r + 2, 10); };
// soft: an ace is still counting as 11.
export function total(cards) {
  let n = 0, aces = 0;
  for (const c of cards) { n += worth(c); if (rank(c) === 12) aces++; }
  while (n > 21 && aces) { n -= 10; aces--; }
  return { n, soft: aces > 0 };
}
const two21 = cards => cards.length === 2 && total(cards).n === 21;
export const natural = (S, h) => S.hands.length === 1 && two21(h.cards); // not after a split
export const staked = S => S.hands.reduce((a, h) => a + h.bet, 0);

export function newHand(id, bet, shoe) {
  const S = { v: 1, id, bet, shoe, dealer: [], hands: [{ cards: [], bet, done: false }], at: 0, over: false }, d = () => S.shoe.pop();
  S.hands[0].cards.push(d()); S.dealer.push(d()); S.hands[0].cards.push(d()); S.dealer.push(d());
  if (two21(S.dealer) || two21(S.hands[0].cards)) S.over = true; // nothing left to decide
  return S;
}
export function moves(S) {
  const h = S.hands[S.at]; if (S.over || !h) return [];
  const first = h.cards.length === 2;
  return ['hit', 'stand', ...(first ? ['double'] : []), ...(first && worth(h.cards[0]) === worth(h.cards[1]) && S.hands.length < MAX_HANDS ? ['split'] : [])];
}
// What a move adds to the stake.
export const cost = (S, move) => move === 'double' || move === 'split' ? S.hands[S.at].bet : 0;
export function act(S, move) {
  if (!moves(S).includes(move)) throw new Error('Not allowed now: ' + move);
  const h = S.hands[S.at], d = () => S.shoe.pop();
  if (move === 'stand') h.done = true;
  if (move === 'hit') h.cards.push(d());
  if (move === 'double') { h.bet *= 2; h.cards.push(d()); h.done = true; }
  if (move === 'split') {
    const other = { cards: [h.cards.pop()], bet: h.bet, done: false }, aces = rank(h.cards[0]) === 12;
    h.cards.push(d()); other.cards.push(d()); S.hands.splice(S.at + 1, 0, other);
    if (aces) h.done = other.done = true; // split aces get one card each
  }
  while (S.hands[S.at] && (S.hands[S.at].done || total(S.hands[S.at].cards).n >= 21)) S.hands[S.at++].done = true;
  if (S.at >= S.hands.length) {
    // The dealer holds on every 17, soft ones too, and doesn't draw if all hands are bust.
    if (S.hands.some(x => total(x.cards).n <= 21)) while (total(S.dealer).n < HOLD) S.dealer.push(d());
    S.over = true;
  }
  return S;
}
// How one hand ended, and what comes back for it, bet included.
export function result(S, h) {
  const me = total(h.cards).n, it = total(S.dealer).n, mine = natural(S, h), its = two21(S.dealer);
  if (me > 21) return { how: 'bust', back: 0 };
  if (mine && !its) return { how: 'blackjack', back: h.bet * 5 / 2 };
  if (its && !mine) return { how: 'lose', back: 0 };
  if (it > 21 || me > it) return { how: 'win', back: h.bet * 2 };
  return me === it ? { how: 'push', back: h.bet } : { how: 'lose', back: 0 };
}
export const payout = S => S.hands.reduce((a, h) => a + result(S, h).back, 0);
