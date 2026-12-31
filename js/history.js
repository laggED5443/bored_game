// Finished games kept on this device. Knows nothing about any one game: each game has its own list, and
// a record is { v, id, game, at, you, players: [{ name, kind, score, won }], ...whatever that game needs to show it again }.
const LIMIT = 300; // a record is about 2 KB, and browsers allow about 5 MB
const KINDS = ['you', 'friend', 'computer'];
const readable = r => r?.v === 1 && typeof r.id === 'string' && Number.isFinite(r.at) && Array.isArray(r.players) && r.players.length > 0
  && r.players.every(p => p && typeof p.name === 'string' && KINDS.includes(p.kind) && Number.isFinite(p.score)) && Number.isInteger(r.you) && !!r.players[r.you];

export function gameHistory(game) {
  const key = `bored-game-history-${game}`;
  const read = () => { try { const a = JSON.parse(localStorage.getItem(key)); return Array.isArray(a) ? a : []; } catch { return []; } };
  const write = a => { try { localStorage.setItem(key, JSON.stringify(a)); return true; } catch { return false; } }; // blocked or full
  return {
    // Newest first. Records this version can't read are left out here but stay in storage.
    list: () => read().filter(r => readable(r) && r.game === game).sort((a, b) => b.at - a.at),
    // True once the game is stored. Adding the same game twice, as after a reload, keeps the first.
    add(record) { const a = read(); return a.some(r => r?.id === record.id) || write([...a, record].slice(-LIMIT)); },
    remove: id => write(read().filter(r => r?.id !== id)),
  };
}
