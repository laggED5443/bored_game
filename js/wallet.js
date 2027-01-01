// Quantabucks: the play money every game shares. Kept in the account, so nothing here works signed out.
// A wallet is { balance, daily, blackjack, poker }. The last two hold what is on a table, as { id, amount }:
// it has left the balance but is not won or lost yet. Naming the hand or table makes every step safe to repeat.
import { current, watch as watchAccount, reach } from './account.js';

export const START = 1_000_000, DAILY = 100_000;
const fail = code => Object.assign(new Error(code), { code });
const day = ms => Math.floor(ms / 864e5); // days change at midnight UTC, as in firestore.rules
export const claimed = (w, now = Date.now()) => !!w.daily && day(w.daily) === day(now);
export const coin = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="#f0c43c" stroke="#12303a" stroke-width="2"/><path d="M12 6.5a5.3 5.3 0 1 0 0 10.6 5.3 5.3 0 0 0 0-10.6zM13 13l4.5 5" fill="none" stroke="#12303a" stroke-width="2.6" stroke-linecap="round"/></svg>';
export const money = n => n.toLocaleString('en-US');

// Each step takes a wallet and gives what changes, or null if it is done already.
export const steps = {
  bonus: now => w => claimed(w, now) ? null : { balance: w.balance + DAILY, daily: now },
  // total: everything staked on this hand or table so far, so a double adds to the first bet.
  stake: (game, id, total) => w => {
    const held = w[game]; if (held && held.id !== id) throw fail('held');
    const extra = total - (held?.amount ?? 0); if (extra <= 0) return null;
    if (extra > w.balance) throw fail('short');
    return { balance: w.balance - extra, [game]: { id, amount: total } };
  },
  hold: (id, amount) => w => { if (w.poker?.id !== id) throw fail('held'); return w.poker.amount === amount ? null : { poker: { id, amount } }; },
  settle: (game, id, pay) => w => w[game]?.id !== id ? null : { balance: w.balance + pay, [game]: null },
};

// transact(step) applies one step to the stored wallet and gives the result.
export function makeWallet(transact, onChange = () => {}) {
  let line = Promise.resolve(), state = null;
  const run = step => { // one at a time, in order
    const mine = line.then(async () => { const w = await transact(step); state = w; onChange(w); return w; });
    line = mine.catch(() => {}); return mine;
  };
  return {
    get state() { return state; },
    forget() { state = null; onChange(null); },
    open: () => run(() => null),
    stake: (...a) => run(steps.stake(...a)), hold: (...a) => run(steps.hold(...a)), settle: (...a) => run(steps.settle(...a)),
    // Call when any game ends. True if that earned today's bonus. Never throws: a game must not fail over it.
    async played() {
      let got = false;
      try { await run(w => { const p = steps.bonus(Date.now())(w); got = !!p; return p; }); } catch (e) { console.warn('No daily bonus', e); return false; }
      return got;
    },
  };
}

async function transact(step) {
  const me = current(); if (!me?.name) throw fail('signed-out');
  const { F, db } = await reach(), ref = F.doc(db, 'users', me.uid, 'wallet', 'main');
  const plain = d => { const w = d.data(); return { ...w, daily: w.daily?.toMillis() ?? null }; };
  for (;;) {
    const w = await F.runTransaction(db, async t => {
      const d = await t.get(ref);
      if (!d.exists()) { t.set(ref, { balance: START }); return null; } // a new account, or one from before Quantabucks
      const was = plain(d), p = step(was); if (!p) return was;
      t.update(ref, p.daily ? { ...p, daily: F.serverTimestamp() } : p); return { ...was, ...p };
    });
    if (w) { if (current()?.uid !== me.uid) throw fail('signed-out'); return w; }
  }
}
const watchers = [];
export const watchWallet = f => { watchers.push(f); };
export const wallet = makeWallet(transact, w => watchers.forEach(f => f(w)));
watchAccount(() => wallet.forget());
export const walletProblem = e => ({ short: 'You don’t have enough Quantabucks for that.', 'signed-out': 'Sign in first.', held: 'You have another one of these open. Finish that first.' })[e.code] ?? 'Can’t reach your Quantabucks. Check your connection and try again.';
