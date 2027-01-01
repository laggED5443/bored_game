// Plays whole games headlessly and checks the rules hold. Run with: npm test
import assert from 'node:assert/strict';
import { CARDS, deckFor, FAMILIES, EFFECTS, effectOf, powerText, POOLS } from '../data.js';
import { newGame, createGame, score, card, quote, goalPoints, places } from '../engine.js';
import { EXAMPLE, rulesHTML } from '../rules.js';
import { bot } from '../bot.js';
import { hideFrom, checkState } from '../online.js';
import { SOUNDS, samples, heard } from '../sound.js';

for (const c of CARDS) { assert(powerText(c.power), c.name); assert(EFFECTS[effectOf(c.power)], c.name); assert(FAMILIES[c.fam], c.name); assert(c.zones.every(z => z >= 0)); }
assert.equal(new Set(CARDS.map(c => c.name)).size, CARDS.length);

// The rules card's example shore must be one that could happen.
assert.equal(new Set(EXAMPLE.flat().map(c => c.id)).size, EXAMPLE.flat().length);
EXAMPLE.forEach((here, zone) => { assert(here.length <= POOLS); here.forEach(c => { assert(card(c)?.zones.includes(zone)); assert(c.young <= card(c).room); }); });
assert(rulesHTML && !/undefined|NaN/.test(rulesHTML));

const chaos = { // picks legal moves at random, to reach odd corners
  async turn(S, i) {
    const p = S.players[i], m = [0, 1, 2].map(zone => ({ do: 'work', zone }));
    for (const id of p.hand) for (const zone of card(id).zones) if (quote(S, p, id, zone)?.ok) m.push({ do: 'settle', id, zone });
    return m[Math.floor(Math.random() * m.length)];
  },
  async ask(S, i, r) { return r.optional && Math.random() < .3 ? null : r.options[Math.floor(Math.random() * r.options.length)].key; },
};
function check(S) {
  const ids = [...S.deck, ...S.discard, ...S.open, ...S.players.flatMap(p => [...p.hand, ...p.shore.flat().map(c => c.id)])];
  assert.equal(new Set(ids).size, ids.length, 'a card is in two places');
  const tucked = S.players.reduce((n, p) => n + p.shore.flat().reduce((m, c) => m + c.shoal, 0), 0);
  assert.equal(ids.length + tucked, deckFor(S.players.length).length, 'cards went missing');
  for (const p of S.players) {
    assert(Object.values(p.food).every(n => n >= 0));
    for (const z of [0, 1, 2]) { assert(p.shore[z].length <= POOLS); for (const c of p.shore[z]) { assert(c.young <= card(c).room); assert(card(c).zones.includes(z)); } }
  }
}
const totals = [], parts = {}, seatWins = [0, 0]; let vsChaos = 0;
for (let g = 0; g < 900; g++) {
  const n = 2 + g % 3, mixed = g >= 600;
  const S = newGame(Array.from({ length: n }, (_, i) => ({ name: 'P' + i, bot: true })), { seed: g });
  let turns = 0;
  await createGame(S, S.players.map((_, i) => mixed && i ? chaos : bot), { turnDone: () => { turns++; check(S); } })();
  assert.equal(turns, 24 * n);
  if (g < 60) S.players.forEach((_, i) => { // what a guest receives must survive the checks unchanged
    const sent = JSON.parse(JSON.stringify(hideFrom(S, i))), got = checkState(sent);
    for (const k of ['players', 'tally', 'discard', 'deck']) for (const [j, x] of got[k].entries()) k === 'players' ? ['hand', 'shore', 'food', 'goals', 'note'].forEach(f => assert.deepEqual(x[f], sent.players[j][f])) : assert.deepEqual(x, sent[k][j]);
  });
  const sc = S.players.map(score);
  if (mixed) vsChaos += sc.slice(1).every(s => s.total < sc[0].total);
  else { sc.forEach(s => { totals.push(s.total); for (const k in s) parts[k] = (parts[k] || 0) + s[k]; }); if (n === 2) { if (sc[0].total > sc[1].total) seatWins[0]++; if (sc[1].total > sc[0].total) seatWins[1]++; } }
}
// A game saved mid-way and resumed must finish exactly like one played straight through.
let snap; const mk = () => newGame([{ name: 'A' }, { name: 'B' }], { seed: 7 });
const A = mk(); let k = 0; await createGame(A, [bot, bot], { save: S => { if (++k === 20) snap = JSON.stringify(S); } })();
const B = JSON.parse(snap); await createGame(B, [bot, bot])();
assert.deepEqual(B.players, A.players);
// The same must hold for a game saved while players are still choosing their starting food and note.
const setups = []; await createGame(mk(), [bot, bot], { save: S => { if (!S.ready) setups.push(JSON.stringify(S)); } })();
assert.equal(setups.length, 2);
for (const s of setups) { const C = JSON.parse(s); await createGame(C, [bot, bot])(); assert.deepEqual(C.players, A.players); }

totals.sort((a, b) => a - b);
console.log('900 games passed. Scores min/median/max:', totals[0], totals[totals.length >> 1], totals.at(-1));
console.log('average by part:', Object.fromEntries(Object.entries(parts).map(([k, v]) => [k, +(v / totals.length).toFixed(1)])));
console.log('2-player seat wins:', seatWins, ' beats random play:', vsChaos + '/300');
// Moon goal prizes: ties share the higher prize, a tie for first removes second, zero scores nothing.
assert.deepEqual(goalPoints([3, 2, 1], 0), [4, 2, 0]); assert.deepEqual(goalPoints([3, 3, 1], 0), [4, 4, 0]);
assert.deepEqual(goalPoints([3, 1, 1], 1), [5, 3, 3]); assert.deepEqual(goalPoints([0, 0], 0), [0, 0]);
assert.deepEqual(places([3, 3, 1]), [1, 1, 3]);
A.tally.forEach((n, m) => assert.deepEqual(A.players.map(p => p.goals[m]), goalPoints(n, m))); assert.equal(A.tally.length, 4);

// Sounds: each can be heard, and each thing that happens plays its own, in the order it lands.
for (const [name, sound] of Object.entries(SOUNDS)) { const d = samples(sound); assert(d.every(Number.isFinite) && Math.abs(Math.max(...d.map(Math.abs)) - sound[0]) < .001, `${name} can be heard and is as loud as it should be`); }
const seat = (o = {}) => ({ food: { p: 1, a: 1, s: 1 }, hand: 4, goals: 0, shore: { 5: { zi: 0, young: 0, shoal: 0 } }, ...o });
const names = (a, b, tide = 0) => heard({ tide: 0, players: [seat(), a] }, { tide, players: [seat(), b] }).map(s => s[0]).join(' ');
assert.equal(names(seat(), seat()), '');
assert.equal(names(seat(), seat({ hand: 3, food: { p: 0, a: 1, s: 1 }, shore: { ...seat().shore, 9: { zi: 1, young: 0, shoal: 0 } } })), 'settle');
assert.equal(names(seat(), seat({ shore: { 5: { zi: 1, young: 0, shoal: 0 } } })), 'settle');
assert.equal(names(seat(), seat({ shore: { 5: { zi: 0, young: 1, shoal: 1 } } })), 'young card');
assert.equal(names(seat(), seat({ hand: 6, food: { p: 3, a: 1, s: 0 } })), 'card card food food');
assert.equal(names(seat(), seat(), 1), 'tide'); assert.equal(names(seat(), seat({ goals: 1 })), 'moon');
