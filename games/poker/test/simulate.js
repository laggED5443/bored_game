// Hand ranking, betting rules, side pots, and a full table run by random players. Run with: npm test
import assert from 'node:assert/strict';
import { shuffled, RANKS } from '../../../js/cards.js';
import { best, compare, handName, newTable, seat, deal, act, advance, options, legal, drop, clean, canDeal, playing, pot, STAKES } from '../engine.js';
import { view, checkView, checkSay } from '../online.js';
import { runTable } from '../host.js';
import { changes, timed, heard } from '../effects.js';
import { SOUNDS, samples } from '../sound.js';
import { practiceTable, practiceDeck, practiceMove, coach } from '../tutorial.js';

const rnd = n => Math.floor(Math.random() * n), C = s => s.split(' ').map(x => 'csnp'.indexOf(x.at(-1)) * 13 + RANKS.indexOf(x.slice(0, -1)));
const name = s => handName(best(C(s)).score);
assert.equal(name('Ac Kc Qc Jc 10c 2s 3s'), 'Royal flush');
assert.equal(name('Ac 2c 3c 4c 5c Ks Kn'), 'Straight flush, five high');
assert.equal(name('6c 6s 6n 6p 5c Ks Kn'), 'Four of a kind, sixes');
assert.equal(name('Kc Ks Kn 4p 4c 9s 9n'), 'Full house, kings over nines');
assert.equal(name('Ac 9c 7c 4c 2c As An'), 'Flush, ace high');
assert.equal(name('Ac 2s 3n 4p 5c 9s Kn'), 'Straight, five high');
assert.equal(name('Kc Ks 9n 9p 4c 4s An'), 'Two pair, kings and nines');
assert.equal(name('2c 2s 9n Jp 4c 7s An'), 'Pair of twos');
assert(compare(best(C('Kc Ks 9n 9p 4c 4s An')).score, best(C('Kc Ks 9n 9p 4c 4s Qn')).score) > 0, 'the kicker decides');
assert.equal(compare(best(C('2c 3s Ac Ks Qn Jp 9c')).score, best(C('4c 5s Ac Ks Qn Jp 9c')).score), 0, 'the board can tie');

// A table with set stacks and cards. hands: one per seat; board: five cards.
function table(stacks, hands, board) {
  const S = newTable(STAKES[0]); stacks.forEach((n, i) => seat(S, i, 'p' + i, n));
  deal(S, [...hands.flatMap(C), ...C(board)].reverse()); return S;
}
const run = S => { while (playing(S)) { if (S.turn === null) advance(S); else act(S, S.turn, { do: 'call' }); } return S; };
const stacks = S => S.players.slice(0, 4).map(p => p?.stack);
// Three all in for different amounts: the short stack can win only its share from each.
let S = table([1000, 3000, 9000], ['Ac As', 'Kc Ks', '2c 7s'], '3n 4p 9c Js Qn');
act(S, 0, { do: 'raise', to: 1000 }); act(S, 1, { do: 'raise', to: 3000 }); assert.equal(options(S, 2).raise, null, 'nobody is left to raise'); act(S, 2, { do: 'call' });
assert.equal(S.turn, null); run(S); assert.deepEqual(stacks(S).slice(0, 3), [3000, 4000, 6000]);
// Two people: the button posts the small blind and acts first, and last after the flop.
S = table([5000, 5000], ['Ac As', 'Kc Ks'], '3n 4p 9c Js Qn'); assert.deepEqual([S.button, S.turn, S.players[0].bet, S.players[1].bet], [0, 0, 100, 200]);
act(S, 0, { do: 'call' }); assert.equal(S.turn, 1, 'the big blind may still raise'); assert(options(S, 1).raise); act(S, 1, { do: 'call' }); advance(S); assert.equal(S.turn, 1);
// Minimum raises, and a short all-in that does not reopen the betting.
S = table([9000, 9000, 1100], ['Ac As', 'Kc Ks', 'Qc Qs'], '3n 4p 9c Js 2n');
assert(!legal(S, 0, { do: 'raise', to: 399 }) && legal(S, 0, { do: 'raise', to: 400 }) && !legal(S, 0, { do: 'raise', to: 9001 }) && !legal(S, 1, { do: 'call' }) && !legal(S, 0, { do: 'raise', to: 400.5 }) && !legal(S, 0, null));
act(S, 0, { do: 'raise', to: 800 }); assert.equal(options(S, 1).raise.min, 1400); act(S, 1, { do: 'call' }); act(S, 2, { do: 'raise', to: 1100 });
assert.deepEqual([S.turn, options(S, 0).raise, options(S, 0).call], [0, null, 300]);
// Ties split, and the odd chip goes to the first winner left of the button.
S = table([301, 301, 301], ['2c 3s', '2s 3c', '4c 5s'], 'Ac Ks Qn Jp 10c'); act(S, 0, { do: 'raise', to: 301 }); act(S, 1, { do: 'call' }); act(S, 2, { do: 'fold' }); run(S); assert.deepEqual(stacks(S).slice(0, 3), [401, 401, 101]);
// A blind nobody can match in full comes back.
S = table([5000, 50], ['2c 3s', 'As Ac'], 'Kc Ks 9n 9p 4c'); run(S); assert.deepEqual(stacks(S).slice(0, 2), [4950, 100]);
// Leaving mid-hand folds, on or off turn.
S = table([5000, 5000, 5000], ['2c 3s', 'As Ac', 'Ks Kc'], 'Kn 4p 9c Js 2n'); drop(S, 2); assert.equal(S.turn, 0); drop(S, 0); assert.equal(S.turn, null); run(S); assert.deepEqual([S.shown, S.wins[0].i, S.players[1].stack], [false, 1, 5200]);

// Random play: chips never appear or vanish, and every view hides what it should.
let hands = 0, shows = 0;
for (let t = 0; t < 120; t++) {
  const S = newTable(STAKES[1]), n = 2 + rnd(5); for (let i = 0; i < n; i++) seat(S, i, 'p' + i, 1 + rnd(4) * 33_333 + rnd(3000));
  const all = S.players.reduce((a, p) => a + (p?.stack ?? 0), 0);
  for (let h = 0; h < 30 && canDeal(S); h++) {
    deal(S, shuffled(1, rnd)); hands++;
    while (playing(S)) {
      assert.equal(S.players.reduce((a, p) => a + (p?.stack ?? 0), 0) + pot(S), all);
      if (S.turn === null) advance(S);
      else {
        const o = options(S, S.turn), x = Math.random();
        if (x < .02) drop(S, rnd(n)); else act(S, S.turn, x < .2 ? { do: 'fold' } : x < .4 && o.raise ? { do: 'raise', to: x < .24 ? o.raise.max : o.raise.min + rnd(Math.min(8000, o.raise.max - o.raise.min + 1)) } : { do: 'call' });
      }
      for (const you of [null, 0, 1]) { const v = checkView(JSON.parse(JSON.stringify(view(S, you)))); assert(!('deck' in v)); v.players.forEach((p, i) => { if (p && i !== you && (!S.shown || p.folded)) assert(p.cards.every(c => c === -1)); }); }
    }
    shows += S.shown; assert.equal(S.players.reduce((a, p) => a + (p?.stack ?? 0), 0), all); assert(S.wins.length); clean(S);
  }
}
S = table([5000, 5000], ['Ac As', 'Kc Ks'], '3n 4p 9c Js Qn'); S.players[1].gone = true; assert.deepEqual(view(S, 1).players[1].cards, [-1, -1], 'a new person in a seat must not see the last one’s cards');
for (const bad of [{}, { ...view(S, 0), turn: 5 }, { ...view(S, 0), board: [99] }, { ...view(S, 0), players: [] }, { ...view(S, 0), pot: '1' }]) assert.throws(() => checkView(bad));
assert.equal(checkSay({ t: 'play', do: 'steal' }), null); assert.equal(checkSay(null), null);

// What moved between two views, as the page sees them: every bet, card and pot is announced, and heard.
{
  const see = (S, you = 0) => checkView(JSON.parse(JSON.stringify(view(S, you)))), kinds = l => l.map(e => e.k);
  const S = table([5000, 5000, 5000], ['As Ac', 'Ks Kc', '2c 7n'], 'Kn 4p 9c Js 2n'), names = new Set(); S.button = 0; S.turn = 0;
  let a = see(S); const go = f => { f(); const b = see(S), l = changes(a, b); a = b; for (const [n] of heard(timed(l))) { assert(SOUNDS[n], n); names.add(n); } return l; };
  assert.deepEqual(changes(null, a), [{ k: 'turn' }], 'a table opened in the middle of a hand doesn’t replay it'); assert.deepEqual(changes(a, a), []);
  assert.deepEqual(go(() => act(S, 0, { do: 'raise', to: 400 })), [{ k: 'bet', i: 0, how: 'raise' }]);
  assert.deepEqual(go(() => act(S, 1, { do: 'call' })), [{ k: 'bet', i: 1, how: 'call' }]); assert.deepEqual(go(() => act(S, 2, { do: 'fold' })), [{ k: 'fold', i: 2 }]);
  assert.deepEqual(go(() => advance(S)), [{ k: 'collect', seats: a.players.flatMap((p, i) => p?.put ? [i] : []) }, { k: 'board', from: 0, n: 3 }]);
  assert.deepEqual(go(() => act(S, 1, { do: 'call' })), [{ k: 'check', i: 1 }, { k: 'turn' }]);
  assert.deepEqual(go(() => act(S, 0, { do: 'raise', to: S.players[0].stack })), [{ k: 'bet', i: 0, how: 'allin' }]); go(() => act(S, 1, { do: 'call' }));
  assert.deepEqual(kinds(go(() => advance(S))), ['collect', 'board']); go(() => advance(S));
  const end = go(() => advance(S)); assert.deepEqual(kinds(end), ['reveal', 'end']); assert.deepEqual(end[0].seats, [1]); assert.deepEqual(end[1], { k: 'end', winners: [1], gain: -5000, big: false });
  go(() => { S.players[0].stack = 5000; clean(S); }); assert.deepEqual(kinds(go(() => deal(S, shuffled()))).filter(k => k !== 'turn'), ['bet', 'bet', 'deal']);
  for (const n of ['raise', 'allin', 'bet', 'check', 'fold', 'collect', 'flip', 'lose', 'shuffle', 'deal', 'turn']) assert(names.has(n), n);
}
for (const [name, sound] of Object.entries(SOUNDS)) { const d = samples(sound); assert(d.every(Number.isFinite) && Math.abs(Math.max(...d.map(Math.abs)) - sound[0]) < .001, `${name} can be heard and is as loud as it should be`); }

// A hosted table: waiting seats, a silent player, leaving, going bust and closing.
const wait = ms => new Promise(r => setTimeout(r, ms)), until = async f => { for (let i = 0; i < 2000; i++) { if (f()) return; await wait(2); } assert.fail('took too long: ' + f); };
{
  const S = newTable(STAKES[0]), seats = new Map([[0, 'Ada'], [1, 'Ada']]), here = new Set([0, 1, 2]); let ended = false, busts = [];
  const T = runTable({ S, waiting: () => [...seats], present: i => here.has(i), onChange() {}, onBust: i => { busts.push(i); seats.delete(i); }, onEnd: () => { ended = true; }, pace: .002, clock: 60, grace: 30 });
  T.refresh(); assert.deepEqual(S.players.slice(0, 2).map(p => p.name), ['Ada', 'Ada 2']); assert.equal(S.street, 'wait', 'nothing is dealt before the host starts');
  T.start(); assert.equal(S.street, 'pre'); seats.set(2, 'Kofi'); T.refresh(); assert.equal(S.players[2], null, 'a newcomer waits for the next hand');
  assert.equal(T.play(1, { do: 'call' }), false, 'not their turn'); assert(T.play(0, { do: 'fold' })); await until(() => S.hand === 2); assert.equal(S.players[2].name, 'Kofi');
  await until(() => S.street === 'wait' && !canDeal(S)); assert(S.players.filter(p => p?.out).length >= 2, 'people who never answer are sat out');
  here.delete(2); T.sitOut(0, false); T.sitOut(1, false); assert.equal(S.street, 'pre'); assert.equal(S.players[2].cards.length, 0);
  const a = S.turn; S.deck = [...S.deck]; T.play(a, { do: 'raise', to: options(S, a).raise.max }); T.play(S.turn, { do: 'call' });
  await until(() => S.hand && !playing(S) && S.street === 'wait' || busts.length); 
  seats.delete(0); T.leave(0); T.close(); await until(() => ended);
}
// The practice hand, played the way the coach suggests.
{
  const S = practiceTable(); let done = false, titles = new Set();
  const T = runTable({ S, auto: practiceMove(S), deck: practiceDeck, pace: .002, onChange() { const v = checkView(view(S, 0)), c = coach(v); titles.add(c?.title); if (S.street === 'show') done = true; if (S.turn === 0) setTimeout(() => { const o = options(S, 0); if (o) T.play(0, o.raise ? { do: 'raise', to: o.raise.min } : { do: 'call' }); }); } });
  T.start(); await until(() => done); T.stop();
  assert.deepEqual(S.wins.map(w => [w.i, w.hand]), [[0, 'Flush, ace high']]); assert(titles.has('Your flush takes the pot'));
}
console.log(`Poker: ${hands} hands, ${shows} showdowns, every chip accounted for`);
