// Computer players.
// medium: scores every legal move with simple estimates and takes the best.
// easy:   the same, but it misjudges moves and makes choices at random.
// hard:   takes medium's best few moves and plays each out many times before deciding.
import { ZONES, NOTES, GOALS } from './data.js';
import { card, quote, tideZone, turnsLeft, createGame, score } from './engine.js';

const WORTH = { food: .7, drift: .8, draw: .7, young: 1, kin: 1.5, shoal: 1.1, shoalDeck: 1, hunt: .6, trade: .9, share: .6, wander: .2 };
const room = p => p.shore.flat().reduce((n, c) => n + card(c).room - c.young, 0);

function settleValue(S, p, id, q) {
  const c = card(id), left = turnsLeft(S) - 1, w = c.power;
  const uses = w.when === 'arrive' ? w.n : w.when === 'tide' ? left / 3 : left / 4;
  let v = c.pts + WORTH[w.op] * uses + Math.min(c.room, left) * .35 + left * .1;
  v -= .45 * (q.pay.p + q.pay.a + q.pay.s);
  const trial = { ...p, shore: p.shore.map((z, i) => i === q.zone ? [...z, { id, young: 0, shoal: 0 }] : z) };
  if (p.note !== null) v += NOTES[p.note].score(trial) - NOTES[p.note].score(p);
  if (S.moon < 4) { const g = GOALS[S.goals[S.moon]]; v += .8 * (g.count(trial) - g.count(p)); }
  return v;
}
function workValue(S, p, z) {
  const left = turnsLeft(S) - 1, n = ZONES[z].yields[p.shore[z].length] + (tideZone(S) === z ? 1 : 0);
  let v = p.shore[z].reduce((s, c) => card(c).power.when === 'work' ? s + WORTH[card(c).power.op] : s, 0) * (left ? 1 : .6);
  if (z === 0) v += n * (!left ? 0 : p.hand.length ? 1.35 : .4) * Math.max(.25, 1 - (p.food.p + p.food.a + p.food.s) / 9);
  if (z === 1) v += Math.min(n, room(p));
  if (z === 2) v += n * (left < 2 ? 0 : p.hand.length < 2 ? 1.6 : .5 / (p.hand.length - 1));
  return v;
}
function rankMoves(S, i) {
    const p = S.players[i], moves = [];
    for (const id of p.hand) for (const z of card(id).zones) {
      const q = quote(S, p, id, z);
      if (q?.ok) moves.push({ v: settleValue(S, p, id, q), do: 'settle', id, zone: z });
    }
    for (let z = 0; z < 3; z++) moves.push({ v: workValue(S, p, z), do: 'work', zone: z });
    return moves.sort((a, b) => b.v - a.v);
}
export const bot = {
  async turn(S, i) { return rankMoves(S, i)[0]; },
  async ask(S, i, req) {
    const p = S.players[i], best = f => req.options.map(o => [f(o.key), o.key]).sort((a, b) => b[0] - a[0])[0][1];
    switch (req.type) {
      case 'food': case 'start': return best(k => {
        const f = k.at(-1); let want = 0;
        for (const id of p.hand) want += Math.max(0, [...card(id).cost].filter(x => x === f).length - p.food[f]);
        return want - p.food[f] * .3;
      });
      case 'note': return best(k => { const n = +k.slice(5); return NOTES[n].score({ ...p, shore: [p.hand.map(id => ({ id, young: 0, shoal: 0 })), [], []] }); });
      case 'young': return best(k => { const c = p.shore.flat().find(c => 'c-' + c.id === k), l = card(c).room - c.young; return p.note === 5 ? -l : l; });
      case 'card': return best(k => { if (k === 'deck') return 3.2; const c = card(+k.slice(5)); return c.pts + WORTH[c.power.op] * 2 - c.cost.length; });
      case 'tuck': { const k = best(k => -card(+k.slice(5)).pts); return p.hand.length > 1 || turnsLeft(S) < 3 ? k : null; }
      case 'trade': return turnsLeft(S) < 3 && req.gain === 'cards' ? null : 'pay';
      case 'wander': return p.shore[req.zone].length > 2 ? req.options[0].key : null;
    }
  },
};

const pick = a => a[Math.floor(Math.random() * a.length)];
const easy = {
  async turn(S, i) { return rankMoves(S, i).map(m => ({ ...m, v: m.v + Math.random() * 7 })).sort((a, b) => b.v - a.v)[0]; },
  async ask(S, i, req) { return pick(req.options).key; },
};

const TRIES = 24, CONSIDER = 5;
const mix = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
// A copy of the game with everything player i cannot see dealt out afresh, so hard never peeks.
function imagine(S, i) {
  const G = JSON.parse(JSON.stringify({ ...S, log: [] })), me = G.players[i];
  const unseen = mix([...G.deck, ...G.players.flatMap((p, j) => j === i ? [] : p.hand)]);
  const notes = mix(NOTES.map((_, n) => n).filter(n => !me.offer.includes(n)));
  G.players.forEach((p, j) => { if (j !== i) { p.hand = unseen.splice(0, p.hand.length); p.note = notes.pop(); } });
  G.deck = unseen; G.rng = Math.random() * 2 ** 32 | 0;
  return JSON.stringify(G);
}
const hard = {
  ask: bot.ask,
  async turn(S, i) {
    const moves = rankMoves(S, i).slice(0, CONSIDER).map(m => ({ ...m, sum: 0 }));
    if (moves.length === 1) return moves[0];
    let last = Date.now();
    for (let n = 0; n < TRIES; n++) {
      const world = imagine(S, i); // the same world for every move keeps the comparison fair
      for (const m of moves) {
        const G = JSON.parse(world); let first = true;
        const opener = { ask: bot.ask, async turn(s, j) { if (first) { first = false; return m; } return bot.turn(s, j); } };
        await createGame(G, G.players.map((_, j) => j === i ? opener : bot))();
        const t = G.players.map(p => score(p).total);
        m.sum += t[i] - Math.max(...t.filter((_, j) => j !== i));
      }
      if (Date.now() - last > 30) { await new Promise(r => setTimeout(r)); last = Date.now(); } // let the page breathe
    }
    return moves.sort((a, b) => b.sum - a.sum)[0];
  },
};
export const LEVELS = { easy, medium: bot, hard };
export const botFor = level => LEVELS[level] || bot;
