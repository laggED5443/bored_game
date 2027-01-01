// Plays many hands and checks the rules and the money. Run with: npm test
import assert from 'node:assert/strict';
import { shuffled } from '../../../js/cards.js';
import { newHand, moves, act, cost, total, result, payout, staked, worth, natural, HOLD } from '../engine.js';
import { practiceShoe, COACH } from '../tutorial.js';
import { SOUNDS, samples } from '../sound.js';

const R = { A: 12, K: 11, Q: 10, J: 9, T: 8 }, c = (s, suit = 0) => suit * 13 + (R[s] ?? s - 2);
const play = (cards, ...todo) => { const S = newHand('t', 100, [...cards].map((x, i) => c(x, i % 4)).reverse()); todo.forEach(m => act(S, m)); return S; }; // player, dealer, player, dealer, then draws
const ends = S => S.hands.map(h => result(S, h).how).join();

assert.deepEqual(total([c('A'), c('A'), c('9')]), { n: 21, soft: true });
assert.deepEqual(total([c('A'), c('K'), c('5')]), { n: 16, soft: false });
let S = play('A5KT'); assert(S.over); assert.deepEqual([ends(S), payout(S)], ['blackjack', 250]);
S = play('AAKK'); assert.deepEqual([ends(S), payout(S)], ['push', 100], 'two blackjacks push');
S = play('TA9K'); assert(S.over && payout(S) === 0, 'a dealer blackjack ends the hand');
S = play('TA86', 'stand'); assert.equal(S.dealer.length, 2, 'the dealer holds on a soft 17'); assert.equal(ends(S), 'win');
S = play('TT7652', 'stand'); assert.equal(S.dealer.length, 3, 'the dealer draws on 16'); assert.equal(ends(S), 'lose');
S = play('TT76T', 'stand'); assert.equal(ends(S), 'win', 'a dealer bust pays');
S = play('TT677', 'hit'); assert.deepEqual([ends(S), S.dealer.length], ['bust', 2]);
S = play('565TTT', 'double'); assert.deepEqual([staked(S), payout(S)], [200, 400]);
S = play('8687T3', 'split', 'stand'); assert.equal(S.hands.length, 2); assert.deepEqual(moves(S).slice(0, 3), ['hit', 'stand', 'double']);
S = play('A6ATKK4', 'split'); assert(S.over, 'split aces get one card each'); assert.deepEqual([ends(S), payout(S)], ['win,win', 400], '21 after a split pays even money');
S = play('K5QT'); assert(moves(S).includes('split'), 'any two tens can split');

let bet = 0, back = 0; const N = 40000;
for (let g = 0; g < N; g++) {
  const S = newHand('g', 100, shuffled(6, n => Math.floor(Math.random() * n)));
  while (!S.over) {
    const h = S.hands[S.at], m = moves(S), t = total(h.cards), up = worth(S.dealer[0]); assert(t.n < 21);
    const want = m.includes('split') && [8, 11].includes(worth(h.cards[0])) ? 'split' : m.includes('double') && !t.soft && (t.n === 11 || t.n === 10 && up < 10) ? 'double' : (t.soft ? t.n < 18 : t.n < (up > 6 ? 17 : 12)) ? 'hit' : 'stand';
    const before = staked(S), price = cost(S, want); act(S, want); assert.equal(staked(S), before + price);
  }
  const d = total(S.dealer); if (S.hands.some(h => result(S, h).how !== 'bust' && !natural(S, h)) && S.dealer.length > 2) assert(d.n >= HOLD && total(S.dealer.slice(0, -1)).n < HOLD, 'draws to 17 and no further');
  const p = payout(S); assert(Number.isInteger(p) && p <= staked(S) * 2.5); bet += 100; back += p - staked(S);
}
const edge = back / bet; assert(edge > -.035 && edge < .025, `sensible play should come close to even, got ${edge}`);

S = newHand('t', 1000, practiceShoe()); for (const s of COACH) if (s.want) act(S, s.want);
assert(S.over && ends(S) === 'win', 'the practice hand ends as the coach says');
for (const [name, sound] of Object.entries(SOUNDS)) { const d = samples(sound); assert(d.every(Number.isFinite) && Math.abs(Math.max(...d.map(Math.abs)) - sound[0]) < .001, `${name} can be heard and is as loud as it should be`); }
console.log(`Blackjack: ${N} hands, sensible play returns ${(100 * (1 + edge)).toFixed(1)}%`);
