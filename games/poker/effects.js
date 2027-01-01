// What just happened at the table, from two views of it, and when each part is shown and heard. No DOM.
// Guests only ever receive whole tables, so this is how everyone finds out what moved.
import { SEATS, best, playing } from './engine.js';

const STEP = { card: .1, board: .16, reveal: .28 }; // seconds between one card, or one person's cards, and the next
const isBig = w => w.cards.length === 5 && best(w.cards).score[0] >= 6; // a full house or better
// a: the table as last drawn, or null if it wasn't. b: the table now.
export function changes(a, b) {
  const list = [], add = (k, more) => list.push({ k, ...more }), me = b.players[b.you], fresh = a && b.hand !== a.hand;
  const seats = f => b.players.flatMap((p, i) => p && f(p, i) ? [i] : []);
  if (a) {
    for (const i of seats((p, i) => !a.players[i] && i !== b.you)) add('join', { i });
    if (fresh && b.street === 'pre') {
      for (const i of seats(p => p.bet)) add('bet', { i, how: 'call' });
      const from = b.button + 1;
      add('deal', { seats: seats(p => p.cards.length).sort((x, y) => (x - from + SEATS) % SEATS - (y - from + SEATS) % SEATS) });
    } else if (!fresh) {
      for (const i of seats((p, i) => a.players[i])) {
        const was = a.players[i], p = b.players[i];
        if (p.folded && !was.folded) add('fold', { i });
        else if (p.bet > was.bet) add('bet', { i, how: p.did === 'All in' ? 'allin' : p.bet > a.bet ? 'raise' : 'call' });
        else if (p.did === 'Check' && was.did !== 'Check') add('check', { i });
      }
      if (b.street !== a.street && b.street !== 'wait') {
        const bets = seats((p, i) => a.players[i]?.bet && !p.bet); if (bets.length) add('collect', { seats: bets });
      }
      if (b.board.length > a.board.length) add('board', { from: a.board.length, n: b.board.length - a.board.length });
      if (b.street === 'show' && a.street !== 'show') {
        const shown = seats((p, i) => p.cards.length && !p.cards.includes(-1) && a.players[i]?.cards.includes(-1)); if (shown.length) add('reveal', { seats: shown });
        const was = a.players[b.you], gain = me && was?.cards.length && !was.folded ? me.stack - was.stack - was.put : null; // null: you weren't in it
        add('end', { winners: b.wins.map(w => w.i), gain, big: b.wins.some(isBig) });
      }
    }
  }
  if (b.turn !== null && b.turn === b.you && playing(b) && (a?.turn !== b.turn || fresh || a.street !== b.street)) add('turn', {});
  return list;
}
// Gives every change the second it starts at, one after another.
export function timed(list) {
  let t = 0;
  return list.map(e => {
    const at = t;
    if (e.k === 'deal') { t += .45; const from = t; t += e.seats.length * 2 * STEP.card + .15; return { ...e, at, cards: e.seats.map((i, n) => ({ i, at: [0, 1].map(k => from + (k * e.seats.length + n) * STEP.card) })) }; }
    if (e.k === 'collect') t += .4;
    if (e.k === 'board') { t += e.n * STEP.board + .15; return { ...e, at, cards: Array.from({ length: e.n }, (_, k) => ({ i: e.from + k, at: at + k * STEP.board })) }; }
    if (e.k === 'reveal') { t += e.seats.length * STEP.reveal + .2; return { ...e, at, cards: e.seats.map((i, n) => ({ i, at: at + n * STEP.reveal })) }; }
    return { ...e, at };
  });
}
// What is heard: [name, seconds from now, speed], in the order it is heard.
const HEARD = {
  join: e => [['join', e.at]], check: e => [['check', e.at]], fold: e => [['fold', e.at]], collect: e => [['collect', e.at]], turn: e => [['turn', e.at + .1]],
  bet: e => [[e.how === 'call' ? 'bet' : e.how, e.at]],
  deal: e => [['shuffle', e.at], ...e.cards.flatMap(c => c.at.map((t, k) => ['deal', t, .95 + .03 * ((c.i + k) % 4)]))],
  board: e => e.cards.map(c => ['flip', c.at, 1 + .05 * c.i]), reveal: e => e.cards.map(c => ['deal', c.at, 1.1]),
  end: e => e.gain > 0 ? [[e.big ? 'bighand' : 'win', e.at], ['payout', e.at + (e.big ? 1 : .6)]] : e.gain === 0 ? [['tie', e.at]] : e.gain < 0 ? [['lose', e.at]] : [['collect', e.at]],
};
export const heard = list => list.flatMap(e => HEARD[e.k](e)).sort((a, b) => a[1] - b[1]);
