// Checks that finished games are stored and reopened unchanged. Run with: npm test
import assert from 'node:assert/strict';
const box = new Map(); let full = false;
globalThis.localStorage = { getItem: k => box.get(k) ?? null, setItem: (k, v) => { if (full) throw new Error('full'); box.set(k, String(v)); }, removeItem: k => box.delete(k) };
const { gameHistory } = await import('../js/history.js');
const { toRecord, fromRecord, ranking, winners } = await import('../js/record.js');
const { newGame, createGame, score } = await import('../js/engine.js');
const { bot } = await import('../js/bot.js');
const { hideFrom, checkState } = await import('../js/online.js');

const past = gameHistory('tideline'); let biggest = 0;
for (let g = 0; g < 30; g++) {
  const n = 2 + g % 3, you = g % n, S = newGame(Array.from({ length: n }, (_, i) => ({ name: 'P' + i, bot: i !== you })), { seed: g });
  S.online = { room: 'r', tokens: { 1: 'secret-token' } };
  await createGame(S, S.players.map(() => bot))();
  const r = toRecord(S, you, 1000 + g), text = JSON.stringify(r); biggest = Math.max(biggest, text.length);
  assert(!text.includes('secret-token'), 'room keys must not be stored');
  assert(past.add(r)); assert(past.add(toRecord(S, you, 5000)));
  const kept = past.list()[0], back = fromRecord(kept);
  assert.equal(past.list().length, g + 1, 'the same game was stored twice'); assert.equal(kept.at, 1000 + g);
  S.players.forEach((p, i) => { for (const k of ['name', 'hand', 'shore', 'food', 'goals', 'note']) assert.deepEqual(back.players[i][k], p[k]); assert.deepEqual(back.scores[i], score(p)); });
  assert.deepEqual(ranking(back).map(x => x.i), ranking(S).map(x => x.i));
  assert.deepEqual(kept.players.flatMap((p, i) => p.won ? [i] : []), winners(S)); assert.equal(kept.players[you].kind, 'you');
  // A guest only holds what the host sent, first on time and then again after a reload.
  const sent = () => checkState(JSON.parse(JSON.stringify(hideFrom(S, you)))); assert.equal(toRecord(sent(), you).id, toRecord(sent(), you).id);
  assert.deepEqual(fromRecord(toRecord(sent(), you)).scores, back.scores);
  kept.scores[0].total = 99; assert.equal(ranking(fromRecord(kept)).find(x => x.i === 0).total, 99, 'old scores must not be worked out again');
}
assert.equal(gameHistory('other').list().length, 0);
const [one] = past.list(); past.remove(one.id); assert.equal(past.list().length, 29); assert(!past.list().some(r => r.id === one.id));
assert.throws(() => fromRecord({ ...one, board: { ...one.board, over: false } })); assert.throws(() => fromRecord({ ...one, scores: [] }));
full = true; assert.equal(past.add(one), false); full = false;
for (let i = 0; i < 310; i++) past.add({ ...one, id: 'x' + i, at: 9000 + i });
assert.equal(past.list().length, 300); assert.equal(past.list()[0].id, 'x309');
box.set('bored-game-history-tideline', JSON.stringify([null, { v: 2, id: 'later' }, one])); assert.equal(past.list().length, 1);
past.add({ ...one, id: 'new' }); assert(box.get('bored-game-history-tideline').includes('later'), 'unknown records must be kept');
box.set('bored-game-history-tideline', 'broken'); assert.deepEqual(past.list(), []);
console.log('Past games stored and reopened. Largest record:', biggest, 'characters');
