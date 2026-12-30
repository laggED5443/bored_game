// Checks each difficulty beats the one below it. Splits games across processor cores.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import assert from 'node:assert/strict';
import { newGame, createGame, score } from '../js/engine.js';
import { LEVELS } from '../js/bot.js';

const GAMES = { 'medium vs easy': 400, 'hard vs medium': 120 };
if (!isMainThread) {
  const { shard, shards } = workerData, out = {};
  for (const [pair, total] of Object.entries(GAMES)) {
    const [a, b] = pair.split(' vs '), r = out[pair] = { win: 0, tie: 0, n: 0, slowest: 0 };
    for (let g = shard; g < total; g += shards) {
      const seat = Math.floor(g / 2) % 2; // take turns going first
      const S = newGame([{ name: 'A', bot: true }, { name: 'B', bot: true }], { seed: 5000 + g });
      let t = Date.now();
      const time = { ...LEVELS[a], turn: async (...x) => { t = Date.now(); const m = await LEVELS[a].turn(...x); r.slowest = Math.max(r.slowest, Date.now() - t); return m; } };
      await createGame(S, [0, 1].map(i => i === seat ? time : LEVELS[b]))();
      const d = score(S.players[seat]).total - score(S.players[1 - seat]).total;
      r.n++; if (d > 0) r.win++; if (!d) r.tie++;
    }
  }
  parentPort.postMessage(out);
} else {
  const shards = Math.max(1, Math.min(6, availableParallelism() - 1));
  const res = await Promise.all(Array.from({ length: shards }, (_, shard) => new Promise((ok, no) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { shard, shards } }); w.on('message', ok); w.on('error', no);
  })));
  for (const pair in GAMES) {
    const s = k => res.reduce((n, r) => n + r[pair][k], 0), rate = (s('win') + s('tie') / 2) / s('n');
    console.log(`${pair}: wins ${Math.round(rate * 100)}% of ${s('n')} games, slowest turn ${Math.max(...res.map(r => r[pair].slowest))} ms`);
    assert(rate > .6, pair);
  }
}
