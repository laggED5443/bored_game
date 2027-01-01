// Shows, and sounds, what just happened by comparing the table before and after each step.
// Works the same for the host and for online guests, who only receive finished states.
import { CARDS, FOODS } from './data.js';
import { art, foodIcon } from './art.js';
import { fit } from './fit.js';
import { heard, play, cut } from './sound.js';

const FLY = 620;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = s => document.querySelector(s);
const box = el => { const r = el?.getBoundingClientRect(); return r?.width ? r : null; };
const mid = r => [r.left + r.width / 2, r.top + r.height / 2];
let prev = null, prevLook = null;

const snapshot = S => ({
  open: [...S.open], drift: S.drift.join(''), tide: S.tide,
  players: S.players.map(p => ({ food: { ...p.food }, hand: p.hand.length, goals: p.goals.length, shore: Object.fromEntries(p.shore.flatMap((z, zi) => z.map(c => [c.id, { zi, young: c.young, shoal: c.shoal }]))) })),
});
export function resetMotion() { prev = null; prevLook = null; $('#fx').replaceChildren(); cut(); }

// Call before the page is redrawn: things about to vanish are still in place then.
export function before() {
  if (still || !prev) return null;
  const at = {};
  document.querySelectorAll('[data-at]').forEach(el => { at[el.dataset.at] ||= box(el); });
  return at;
}

function add(cls, html, life) {
  const el = document.createElement('div'); el.className = cls; el.innerHTML = html;
  $('#fx').append(el); setTimeout(() => el.remove(), life + 80); return el;
}
function fly(html, cls, from, to, delay = 0) {
  if (!from || !to) return;
  const el = add('fly ' + cls, html, FLY + delay), [x1, y1] = mid(from), [x2, y2] = mid(to);
  const p = (x, y, s) => `translate(${x}px,${y}px) translate(-50%,-50%) scale(${s * fit})`;
  el.animate([
    { transform: p(x1, y1, .8), opacity: 0 }, { opacity: 1, offset: .12 },
    { transform: p((x1 + x2) / 2, Math.min(y1, y2) - 30, 1.15), opacity: 1, offset: .5 },
    { transform: p(x2, y2, .75), opacity: 1, offset: .92 }, { transform: p(x2, y2, .5), opacity: 0 },
  ], { duration: FLY, delay, easing: 'cubic-bezier(.45,0,.25,1)', fill: 'both' });
}
function float(text, r, kind, delay = 0) {
  if (!r) return;
  const life = 1300, el = add('float ' + kind, text, life + delay), [x, y] = mid(r);
  const p = dy => `translate(${x}px,${y + dy * fit}px) translate(-50%,-50%) scale(${fit})`;
  el.animate([{ transform: p(10), opacity: 0 }, { transform: p(-4), opacity: 1, offset: .15 }, { transform: p(-14), opacity: 1, offset: .75 }, { transform: p(-30), opacity: 0 }], { duration: life, delay, fill: 'both', easing: 'ease-out' });
}
const pop = (el, delay = 0) => el?.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.09)' }, { transform: 'scale(1)' }], { duration: 420, delay, easing: 'ease-out' });

// Call after the redraw. `look` is the zoomed-in seat, `pulse` the zone just worked.
export function after(S, at, { look, viewer, flash, pulse }) {
  const was = prev, wasLook = prevLook, zoomed = wasLook !== null && wasLook !== look;
  prev = snapshot(S); prevLook = look;
  if (!was || was.players.length !== S.players.length) return;
  for (const [name, wait] of heard(was, prev)) play(name, still ? 0 : wait);
  if (still || !at) return;
  const now = prev, find = k => document.querySelector(`[data-at="${k}"]`);
  const spot = (i, id) => look === i ? find('c' + id) : find(`m${i}-${id}`);
  const purse = (i, k) => box(i === viewer ? find('store-' + k) : find('p' + i));
  const finder = flash === null ? -1 : now.players.findIndex(p => p.shore[flash]);
  const back = '<i class="cardback"></i>';

  S.players.forEach((p, i) => {
    const a = was.players[i], b = now.players[i], person = box(i === viewer ? find('hand') : find('p' + i));
    // creatures: settled, moved, new young, tucked cards
    for (const id in b.shore) {
      const o = a.shore[id], c = b.shore[id], el = spot(i, id), r = box(el), face = `<span class="tile">${art(CARDS[id])}</span>`;
      if (!o || o.zi !== c.zi) {
        const from = o ? at[wasLook === i ? 'c' + id : `m${i}-${id}`] : i === viewer && at['h' + id] || at['p' + i];
        fly(face, '', from, r);
        el?.animate([{ opacity: 0 }, { opacity: 0, offset: .85 }, { opacity: 1 }], { duration: FLY });
        if (!o) float('Settled', r, 'settle', FLY);
        continue;
      }
      if (c.young > o.young) { pop(el); float(`+${c.young - o.young} young`, r, 'young'); }
      if (c.shoal > o.shoal) { fly(back, '', CARDS[id].power.op === 'shoal' ? person : box(find('deck')), r); float('Tucked', r, 'tuck', FLY - 150); }
    }
    // food: from the driftline if it changed, otherwise from the creature that found it
    let shown = 0; const words = [];
    const source = was.drift === now.drift && finder >= 0 ? box(spot(finder, flash)) : null;
    for (const k in FOODS) {
      const d = b.food[k] - a.food[k];
      if (d) words.push(`${d > 0 ? '+' : '−'}${Math.abs(d)} ${FOODS[k]}`);
      for (let n = 0; n < Math.min(d, 4); n++) fly(foodIcon(k), 'token', source || at['drift-' + k] || at.drift, purse(i, k), 90 * shown++);
    }
    if (words.length) float(words.join(', '), i === viewer ? box(find('store')) : person, 'foodtext', shown ? FLY - 100 : 0);
    // cards: a taken face-up card is public, a deck card stays face down
    const settled = Object.keys(b.shore).filter(id => !a.shore[id]).length;
    let drew = b.hand - a.hand + settled;
    if (drew > 0) {
      let n = 0;
      for (const id of was.open) if (!now.open.includes(id) && n < drew) fly(`<span class="tile">${art(CARDS[id])}</span>`, '', at['o' + id], person, 110 * n++);
      for (; n < Math.min(drew, 5); n++) fly(back, '', box(find('deck')), person, 110 * n);
      float(`+${drew} card${drew > 1 ? 's' : ''}`, person, 'tuck', FLY - 100);
    }
  });
  if (now.drift.length > was.drift.length) document.querySelectorAll('#strand .tok').forEach((el, n) => el.animate([{ transform: 'translateX(70px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 600, delay: n * 50, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'backwards' })); // new food washes in
  if (flash !== null) S.players.forEach((_, i) => pop(spot(i, flash)));
  if (pulse) {
    const el = look === pulse.i ? find('z' + pulse.zone) : find(`m${pulse.i}-z${pulse.zone}`);
    const r = box(el);
    if (r) {
      const s = add('sweep', '', 800); Object.assign(s.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
      s.animate([{ clipPath: 'inset(0 100% 0 0)', opacity: .9 }, { clipPath: 'inset(0 0 0 0)', opacity: .7, offset: .6 }, { clipPath: 'inset(0 0 0 0)', opacity: 0 }], { duration: 800, easing: 'ease-out', fill: 'both' });
    }
  }
  // zoom last, so everything above was measured with the board at rest
  if (zoomed) {
    const shore = $('#shore'), to = box(shore), from = box(find('grid' + look));
    if (to && from) shore.animate([
      { transformOrigin: '0 0', transform: `translate(${(from.left - to.left) / fit}px,${(from.top - to.top) / fit}px) scale(${from.width / to.width},${from.height / to.height})`, opacity: .5 },
      { transformOrigin: '0 0', transform: 'none', opacity: 1 },
    ], { duration: 460, easing: 'cubic-bezier(.3,.7,.2,1)' });
  }
}
