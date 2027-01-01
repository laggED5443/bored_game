// Moves cards and chips across the poker table. Everything is already drawn in its new place: this only shows how it got there.
import { chips } from '../../js/chips.js';
import { cardHTML } from '../../js/cards.js';

const $ = s => document.querySelector(s), still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const EASE = 'cubic-bezier(.2,.8,.3,1)';
const seat = (i, you) => i === you ? $('#me') : $(`#seats [data-seat="${i}"]`);
const middle = el => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
const go = (el, frames, at, ms, more) => el.animate(frames, { delay: at * 1000, duration: ms, easing: EASE, fill: 'backwards', ...more });
// Brings an element in from a point on the screen.
function from(el, [x, y], at, ms, start = '') { const [a, b] = middle(el); go(el, [{ transform: `translate(${x - a}px,${y - b}px) ${start}`, opacity: 0 }, { opacity: 1, offset: .3 }, { transform: 'none', opacity: 1 }], at, ms); }
// Something that isn't on the table any more: a copy over the page that is gone when it arrives.
function ghost(html, rect, frames, at, ms) {
  const el = document.createElement('div'); el.className = 'ghost'; el.innerHTML = html; el.style.cssText = `left:${rect.left}px;top:${rect.top}px;width:${rect.width}px;--card:${rect.width}px`;
  $('#flights').append(el); go(el, frames, at, ms, { fill: 'both' }).onfinish = () => el.remove();
}
const away = (rect, [x, y], end = '') => [{ transform: 'none', opacity: 1 }, { opacity: 1, offset: .7 }, { transform: `translate(${x - rect.left - rect.width / 2}px,${y - rect.top - rect.height / 2}px) ${end}`, opacity: 0 }];
const rectOf = el => el?.getBoundingClientRect();

export const clear = () => $('#flights').replaceChildren();
// Call before redrawing: remembers where the things that are about to go away were.
export function before(list, old) {
  const was = { bets: [], pot: !!$('#pot .chips') };
  if (!still()) for (const e of list) if (e.k === 'collect') for (const i of e.seats) { const r = rectOf(seat(i, old.you)?.querySelector('.in .chips')); if (r) was.bets.push([r, old.players[i].bet]); }
  return was;
}
// Call after redrawing.
export function move(list, V, was) {
  const end = list.find(e => e.k === 'end'); $('#table').style.setProperty('--after', `${still() || !end ? 0 : end.at}s`);
  if (still()) return;
  const pot = middle($('#pot')), cards = i => [...seat(i, V.you)?.querySelectorAll('.two .pc') ?? []];
  for (const e of list) {
    if (e.k === 'join') { const el = seat(e.i, V.you); if (el) go(el.querySelector('.cab'), [{ transform: 'translateY(40px)', opacity: 0 }, { transform: 'none', opacity: 1 }], 0, 400); }
    if (e.k === 'deal') for (const c of e.cards) cards(c.i).forEach((el, k) => from(el, pot, c.at[k], 340, 'rotate(-25deg) scale(.6)'));
    if (e.k === 'bet') { const s = seat(e.i, V.you), el = s?.querySelector('.in .chips'); if (el) from(el, middle(s.querySelector('.stack')), e.at, 320); }
    if (e.k === 'fold') for (const el of cards(e.i)) { const r = rectOf(el); ghost(cardHTML(null), r, away(r, pot, 'rotate(35deg) scale(.5)'), e.at, 480); }
    if (e.k === 'collect') { for (const [r, n] of was.bets) ghost(chips(n), r, away(r, pot), e.at, 420); const el = $('#pot .chips'); if (el && !was.pot) go(el, [{ opacity: 0 }, { opacity: 1 }], e.at + .3, 120); }
    if (e.k === 'board') for (const c of e.cards) { const el = $('#board').children[c.i], r = rectOf(el); from(el, [pot[0], r.top - r.height], c.at, 380, 'rotate(10deg)'); }
    if (e.k === 'reveal') for (const c of e.cards) cards(c.i).forEach((el, k) => {
      const r = rectOf(el), at = c.at + k * .06;
      ghost(cardHTML(null), r, [{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)' }], at, 130); go(el, [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], at + .13, 200);
    });
    if (e.k === 'end') for (const i of e.winners) { const el = seat(i, V.you)?.querySelector('.in .chips'); if (el) from(el, pot, e.at, 620); }
  }
}
