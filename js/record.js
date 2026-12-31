// Turns a finished Tideline game into a history record, and back into a table that can be drawn.
import { score, totalFood } from './engine.js';
import { hideFrom, checkState } from './online.js';

const PARTS = ['creatures', 'young', 'tucked', 'goals', 'note', 'total'];
// A past game carries the scores it ended with, so later card changes never alter an old result.
export const scoreOf = (S, i) => S.scores?.[i] ?? score(S.players[i]);
const byRank = (a, b) => b.total - a.total || totalFood(b.p) - totalFood(a.p);
export const ranking = S => S.players.map((p, i) => ({ p, i, ...scoreOf(S, i) })).sort(byRank);
export const winners = S => { const r = ranking(S); return r.filter(x => byRank(r[0], x) === 0).map(x => x.i); };

function hash(s) { // two 32-bit FNV-style hashes: only has to tell one person's games apart
  let a = 0x811c9dc5, b = 0x9e3779b9;
  for (let i = 0; i < s.length; i++) { a = Math.imul(a ^ s.charCodeAt(i), 16777619); b = Math.imul(b ^ s.charCodeAt(i), 2654435761); }
  return [a, b].map(n => (n >>> 0).toString(16).padStart(8, '0')).join('');
}
export function toRecord(S, you, at = Date.now()) {
  const board = checkState(hideFrom(S, you)), won = winners(S); // also drops the online room's keys
  return {
    // Made from the final table, so a guest who reloads after the end does not store the game twice.
    v: 1, id: hash(JSON.stringify([you, board.players, board.goals, board.discard])), game: 'tideline', at, you,
    players: S.players.map((p, i) => ({ name: p.name, kind: i === you ? 'you' : p.bot ? 'computer' : 'friend', score: scoreOf(S, i).total, won: won.includes(i) })),
    scores: S.players.map((_, i) => Object.fromEntries(PARTS.map(k => [k, scoreOf(S, i)[k]]))), board,
  };
}
// Throws if the stored game is damaged.
export function fromRecord(r) {
  const S = checkState(r.board);
  if (!S.over || !S.players[r.you] || S.players.some(p => p.note === null || p.hand.includes(-1))) throw new Error('Not a finished game');
  S.scores = S.players.map((_, i) => Object.fromEntries(PARTS.map(k => { const n = r.scores?.[i]?.[k]; if (!Number.isFinite(n)) throw new Error('Missing score'); return [k, n]; })));
  return S;
}
