// A practice hand with fixed cards against two scripted players, and no Quantabucks.
import { RANKS } from '../../js/cards.js';
import { newTable, seat, options, playing } from './engine.js';

const c = (r, s) => s * 13 + RANKS.indexOf(r); // suits: 0 Compute, 1 Storage, 2 Network, 3 Power
// Each seat's two cards, then the five on the table.
const ORDER = [c('A', 2), c('K', 2), c('K', 0), c('Q', 3), c('8', 1), c('7', 1), c('K', 1), c('9', 2), c('4', 2), c('2', 3), c('6', 2)];
export const practiceDeck = () => [...ORDER].reverse();
export function practiceTable() {
  const S = newTable({ blind: 1000, buyin: 100_000 }); ['You', 'Patch', 'Tower'].forEach((n, i) => seat(S, i, n, S.buyin)); return S;
}
// Patch never folds. Tower gives up as soon as somebody bets after the flop.
export const practiceMove = S => i => i === 0 ? null : { do: i === 2 && S.street !== 'pre' && options(S, i).call ? 'fold' : 'call' };

export function coach(v) {
  const me = v.players[0]; if (!me) return null;
  if (v.street === 'show') {
    const won = v.wins.some(w => w.i === 0);
    return { title: me.folded ? 'You folded' : won && v.shown ? 'Your flush takes the pot' : won ? 'Everyone else folded' : 'Hand over', last: true,
      text: me.folded ? 'You lose only what you had put in. Folding weak cards early is most of good poker.' : 'The best five cards win, from your two and the five everyone shares. That’s a full hand. At a real table you play with Quantabucks.' };
  }
  if (!playing(v) || v.turn !== 0) return { title: 'Watch the others', text: 'Each person in turn folds, calls or raises. The betting ends once everyone still in has put in the same.' };
  return {
    pre: { title: 'You have an ace and a king', text: 'Two people posted blinds, small bets that start the pot. Strong cards like yours are worth playing. Press Call, or drag the slider and raise.' },
    flop: { title: 'You have a pair of kings', text: 'These three cards belong to everyone. You also hold four Network cards, one short of a flush. Nobody has bet yet, so you can check for free. Try a bet instead.' },
    turn: { title: 'One card to go', text: 'The fourth card didn’t help anyone much. Bet again, or check to see the last card for free.' },
    river: { title: 'Five Network cards make a flush', text: 'No hand beats yours here, so bet as much as you think will be called.' },
  }[v.street];
}
