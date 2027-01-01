// The table before an online game: looking, sitting, leaving, and closing it to start. PeerJS is replaced by plain objects.
import assert from 'node:assert/strict';
import { hostRoom } from '../js/rooms.js';
import { checkTable } from '../games/tideline/online.js';

let peer;
class Peer { constructor() { this.on = (k, f) => { (this.f ||= {})[k] = f; }; peer = this; } destroy() {} }
globalThis.window = { Peer };
globalThis.document = { createElement: () => ({}), head: { append: s => setTimeout(() => s.onload()) } };
const wait = ms => new Promise(r => setTimeout(r, ms));
function visitor(token) {
  const f = {}, got = [], c = { open: true, on: (k, g) => { f[k] = g; }, send: m => got.push(structuredClone(m)), close() { if (c.open) { c.open = false; f.close?.(); } } };
  peer.f.connection(c);
  return { got, c, say: t => f.data({ t, token: token.padEnd(24, 'x'), name: token }), last: () => got.at(-1) };
}
const room = () => {
  const changed = [], net = hostRoom({ prefix: 't-', room: 'test', seats: new Map([[2, {}], [3, {}]]), onStatus() {}, onChange: i => changed.push(i),
    table: you => ({ you, seats: [{ kind: 'host', name: 'Host' }, null, ...[2, 3].map(i => ({ kind: net.here(i) ? 'friend' : 'open', name: net.seats.get(i)?.name }))] }) });
  return { net, changed };
};

const { net, changed } = room(); await wait(10);
const ada = visitor('ada'), kofi = visitor('kofi'), eve = visitor('eve');
ada.say('look');
assert.deepEqual([ada.last().t, ada.last().you, net.here(2)], ['table', null, false], 'looking takes no seat');
ada.say('hello'); assert.equal(net.seats.get(2).name, 'ada');
net.showTable(); assert.equal(checkTable(ada.last()).you, 2);
ada.say('bye'); assert.deepEqual([net.seats.get(2).token, net.here(2)], [null, false], 'leaving frees the seat');
kofi.say('hello'); ada.say('hello'); assert.deepEqual([net.seats.get(2).name, net.seats.get(3).name], ['kofi', 'ada']);
kofi.c.close(); assert.equal(net.here(2), false);
eve.say('hello'); assert.equal(eve.last().t, 'full', 'a dropped friend keeps their seat');
const back = visitor('kofi'); back.say('look'); assert.equal(net.here(2), true, 'and gets it back by opening the link');
net.release(3); assert.equal(ada.last().t, 'replaced');
net.add(3); eve.say('look'); assert.equal(eve.last().t, 'table'); eve.say('hello'); assert.equal(net.seats.get(3).name, 'eve');
const late = visitor('late'); late.say('look');
net.begin([0, 2, 3]);
assert.equal(late.last().t, 'full'); assert.deepEqual([...net.seats].map(([i, s]) => [i, s.name]), [[1, 'kofi'], [2, 'eve']], 'empty seats close up');
back.say('bye'); assert.equal(net.here(1), true, 'no giving seats back mid-game');
assert.ok(changed.length >= 6);
net.close();

assert.equal(checkTable({ seats: [null], you: null }).seats[0], null);
for (const bad of [{ seats: Array(5).fill(null) }, { seats: [{ kind: 'x' }] }, { seats: [{ kind: 'bot', level: 'x' }] }, { seats: [null], you: 3 }, {}]) assert.throws(() => checkTable(bad));
console.log('Table: looking, sitting, leaving and starting');
process.exit(0);
