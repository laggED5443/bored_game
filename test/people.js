// Who's online: wording of times, and invitations from strangers.
import assert from 'node:assert/strict';
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
const { seen, checkInvite, merge } = await import('../js/people.js');
const M = 60_000, ago = m => seen(0, m * M);
assert.deepEqual([0, 4, 5, 59, 60, 119, 120, 1440, 2880].map(ago), ['Online now', 'Online now', 'Seen 5 minutes ago', 'Seen 59 minutes ago', 'Seen 1 hour ago', 'Seen 1 hour ago', 'Seen 2 hours ago', 'Seen 1 day ago', 'Seen 2 days ago']);
assert.equal(seen(M, 0), 'Online now', 'a clock slightly off is not a problem');
const at = { toMillis: () => 5 }, ok = { name: 'Ada', game: 'poker', room: 'abcd2345', at };
assert.deepEqual(checkInvite('u', ok), { from: 'u', name: 'Ada', game: 'poker', room: 'abcd2345', at: 5 });
for (const bad of [{}, null, { ...ok, game: '../x' }, { ...ok, game: 'blackjack' }, { ...ok, room: 'a&b=c' }, { ...ok, room: 7 }, { ...ok, name: 1 }, { ...ok, at: 5 }]) assert.equal(checkInvite('u', bad), null);
const P = (uid, at, hidden = false) => ({ uid, name: uid, at, hidden });
assert.deepEqual(merge([P('zoe', null), P('bo', null), P('cy', 5), P('ann', 9)], [P('cy', 20, true), P('new', 7)]).map(p => p.uid + (p.hidden ? '*' : '')), ['cy*', 'ann', 'new', 'bo', 'zoe'], 'latest first, never seen last');
assert.equal(seen(null, 5), 'No visit recorded yet');
console.log('Who’s online: times and invitations');
