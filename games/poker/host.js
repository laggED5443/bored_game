// Runs a table in the host's browser: dealing, turn clocks, and people coming and going. No DOM and no network.
import { playing, seat, canDeal, deal, legal, options, act, drop, advance, clean } from './engine.js';
import { shuffled } from '../../js/cards.js';

export const CLOCK = 40_000, GRACE = 15_000; // to decide, and to come back after a lost connection
// waiting(): [[seat, name]] of people who hold a seat. present(i): whether they are connected.
// auto(i): a move for seats played by the computer, in the practice hand only.
export function runTable({ S, waiting = () => [], present = () => true, onChange, onBust = () => {}, onEnd = () => {}, auto = () => null, deck = shuffled, pace = 1, clock = CLOCK, grace = GRACE }) {
  let timer, until = 0, turnKey = '', stopped = false, closing = false, going = false;
  const later = (f, ms) => { clearTimeout(timer); timer = setTimeout(() => { if (!stopped) f(); }, ms); };
  const taken = () => S.players.flatMap(p => p ? [p.name] : []);
  function seatWaiting() {
    if (playing(S) || S.street === 'show') return;
    for (const [i, name] of waiting()) if (!S.players[i]) {
      let n = name; for (let k = 2; taken().includes(n); k++) n = `${name} ${k}`;
      seat(S, i, n, S.buyin);
    }
  }
  function rest() { // between hands
    for (const i of clean(S)) onBust(i);
    if (closing) { stop(); onChange(); return onEnd(); }
    seatWaiting();
    S.players.forEach((p, i) => { if (p && !present(i)) { p.out = true; p.lost = true; } });
    if (going && canDeal(S)) deal(S, deck());
    step();
  }
  function step() {
    if (stopped) return;
    if (!playing(S)) { until = 0; if (S.street === 'show') later(rest, 6500 * pace); else clearTimeout(timer); return onChange(); }
    if (S.turn === null) { until = 0; later(() => { advance(S); step(); }, 1100 * pace); return onChange(); }
    const i = S.turn, p = S.players[i], key = `${S.hand}-${S.street}-${i}-${S.bet}`, m = auto(i);
    if (m) { later(() => { act(S, i, m); step(); }, 1300 * pace); return onChange(); }
    const ms = p.out ? 700 * pace : present(i) ? clock : Math.min(grace, clock);
    if (key !== turnKey || until - Date.now() > ms) { turnKey = key; until = Date.now() + ms; }
    later(() => { if (!p.out && (p.misses = (p.misses ?? 0) + 1) >= 2) p.out = true; if (!present(i)) p.out = p.lost = true; act(S, i, { do: options(S, i).call ? 'fold' : 'call' }); step(); }, Math.max(0, until - Date.now()));
    onChange();
  }
  const between = () => S.street === 'wait';
  const stop = () => { stopped = true; clearTimeout(timer); };
  return {
    S, left: () => until ? Math.max(0, until - Date.now()) : 0, going: () => going, closing: () => closing,
    start() { going = true; if (between()) rest(); else step(); },
    play(i, m) { if (stopped || !legal(S, i, m)) return false; S.players[i].misses = 0; act(S, i, { do: m.do, ...(m.do === 'raise' ? { to: m.to } : {}) }); step(); return true; },
    // Someone sat down, came back or lost their connection.
    refresh() {
      S.players.forEach((p, i) => { if (p?.lost && present(i)) { p.out = false; p.lost = false; p.misses = 0; } });
      if (stopped) return; if (between()) rest(); else step();
    },
    sitOut(i, out) { const p = S.players[i]; if (!p || p.gone) return; p.out = out; p.lost = false; p.misses = 0; if (between()) rest(); else step(); },
    leave(i) { const p = S.players[i]; if (!p || p.gone) return; p.gone = true; drop(S, i); if (between()) rest(); else step(); },
    // Ends the table once the hand being played is over.
    close() { closing = true; if (!playing(S)) rest(); },
    stop,
  };
}
