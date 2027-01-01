// Quantabucks: the opening balance, one bonus a day, and steps that are safe to repeat. The stored wallet is a stand-in.
import assert from 'node:assert/strict';
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }; console.warn = () => {};
const { makeWallet, steps, claimed, START, DAILY } = await import('../js/wallet.js');
let w = { balance: START }, lose = false, offline = false;
const wallet = makeWallet(async step => { if (offline) throw new Error('offline'); const p = step(w); if (p) w = { ...w, ...p }; if (lose) { lose = false; throw new Error('the answer got lost'); } return w; });
const all = () => w.balance + (w.blackjack?.amount ?? 0) + (w.poker?.amount ?? 0);

assert.equal((await wallet.open()).balance, 1_000_000);
assert.equal(await wallet.played(), true); assert.equal(w.balance, START + DAILY); assert.equal(await wallet.played(), false, 'once a day');
const t = Date.UTC(2026, 11, 31, 23, 59); assert(claimed({ daily: t }, t + 30_000) && !claimed({ daily: t }, t + 120_000)); assert(!claimed({}));
lose = true; await assert.rejects(wallet.stake('blackjack', 'h1', 500)); await wallet.stake('blackjack', 'h1', 500); assert.equal(w.balance, START + DAILY - 500, 'a repeated bet is taken once');
await wallet.stake('blackjack', 'h1', 1000); assert.equal(w.balance, START + DAILY - 1000, 'a double adds only the difference');
await assert.rejects(wallet.stake('blackjack', 'h2', 100), { code: 'held' });
lose = true; await assert.rejects(wallet.settle('blackjack', 'h1', 2000)); await wallet.settle('blackjack', 'h1', 2000); assert.equal(w.balance, START + DAILY + 1000, 'a repeated payout is paid once');
await assert.rejects(wallet.stake('poker', 'room', 5_000_000), { code: 'short' });
await wallet.stake('poker', 'room', 100_000); assert.equal(all(), START + DAILY + 1000);
await wallet.hold('room', 140_000); await assert.rejects(wallet.hold('other', 5), { code: 'held' }); await wallet.settle('poker', 'room', 140_000); assert.equal(w.balance, START + DAILY + 41_000);
await assert.rejects(wallet.hold('room', 5), { code: 'held' });
offline = true; assert.equal(await wallet.played(), false, 'the bonus never throws'); offline = false;
assert.equal(steps.settle('poker', 'x', 9)({ balance: 1 }), null);
console.log('Quantabucks: bets, payouts and the daily bonus');
