// Checks that an account's games reach every device, offline or not, using a stand-in for the server. Run with: npm test
import assert from 'node:assert/strict';
let box; const devices = {}; const on = d => { box = devices[d] ??= new Map(); };
globalThis.localStorage = { getItem: k => box.get(k) ?? null, setItem: (k, v) => box.set(k, String(v)), removeItem: k => box.delete(k) };
console.warn = () => {};
const { gameHistory } = await import('../js/history.js');
const { accountHistory } = await import('../js/sync.js');
const server = new Map(); let clock = 1000, offline = false, reads = 0;
const remote = {
  async send(items) { if (offline) throw new Error('offline'); clock += 100; for (const x of items) server.set(x.id, { ...x, saved: [clock, 0] }); },
  async since(after) { if (offline) throw new Error('offline'); const r = [...server.values()].filter(x => !after || x.saved[0] > after[0]).sort((a, b) => a.saved[0] - b.saved[0]); reads += r.length; return structuredClone(r); },
};
const game = (id, at) => ({ v: 1, id, game: 't', at, you: 0, players: [{ name: 'A', kind: 'you', score: 1, won: true }] });
const ids = h => h.list().map(r => r.id).join();
on('laptop'); const a = accountHistory('t', 'u1', remote);
assert(a.add(game('g1', 1))); assert(await a.sync()); assert.equal(a.waiting(), 0);
on('phone'); const b = accountHistory('t', 'u1', remote); await b.sync(); assert.equal(ids(b), 'g1');
offline = true; b.add(game('g2', 2)); b.remove('g1'); assert.equal(await b.sync(), false); assert.equal(b.waiting(), 2); assert.equal(ids(b), 'g2', 'works offline');
offline = false; assert(await b.sync()); assert.equal(b.waiting(), 0); assert.equal(server.get('g1').record, null, 'deleted games keep no content');
on('laptop'); await a.sync(); assert.equal(ids(a), 'g2', 'deleting on one device reaches the others');
reads = 0; await a.sync(); assert(reads <= 2, 'an idle sync should not fetch everything');
assert.equal(accountHistory('t', 'u2', remote).list().length, 0, 'accounts on one device are separate');
const device = gameHistory('t'); device.add(game('d1', 3)); assert.equal(ids(a), 'g2');
offline = true; await assert.rejects(a.adopt(device)); assert.equal(device.list().length, 1, 'a failed move must lose nothing');
offline = false; await a.adopt(device); assert.equal(device.list().length, 0); assert.equal(ids(a), 'd1,g2'); assert(server.has('d1'));
// Fetching old games must not push out newer ones.
for (let i = 0; i < 320; i++) server.set('o' + i, { id: 'o' + i, record: game('o' + i, 0.001 * i), saved: [++clock, 0] });
await a.sync(); assert.equal(a.list().length, 300); assert.equal(ids(a).slice(0, 5), 'd1,g2');
a.clear(); assert(![...box.keys()].some(k => k.includes('u1')), 'signing out leaves nothing behind');
console.log('Accounts sync across devices, offline changes included');
