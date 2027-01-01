// The "Who's online" dialog, a short version of it for a page with room to spare, and the pop-up for invitations. Shared by every page.
import { current, watch } from './account.js';
import { esc, draw } from './site.js';
import * as people from './people.js';

const BEAT = 120_000, LOOK = 30_000, LAST = 'bored-game-beat'; // often enough to be useful, rare enough for Firebase's free plan
const box = document.createElement('dialog'), card = document.createElement('div');
box.id = 'people'; box.setAttribute('aria-labelledby', 'people-h'); card.id = 'invitation'; card.popover = 'manual'; card.setAttribute('role', 'alertdialog'); card.setAttribute('aria-label', 'Invitation');
document.body.append(box, card);

let hooks = {}, mine = null, list = null, full = null, problem = '', sent = new Map(), shown = null, skipped = new Set(), saving = false, started = 0;
let near = null, glanced = 0, trouble = ''; // the short list, when it was last read, and what went wrong with it
const named = () => current()?.name, active = () => !document.hidden || hooks.playing();

async function beat(force = false, hidden = mine?.hidden) {
  const me = current(); if (!me?.name || !mine) return;
  const game = hooks.game(), key = `${me.uid} ${hidden} ${game}`;
  let last = {}; try { last = JSON.parse(localStorage.getItem(LAST)) ?? {}; } catch { /* storage blocked */ }
  if (!force && last.key === key && Math.abs(Date.now() - last.t) < BEAT - 15_000) return; // another page just did it
  await people.beat(hidden, game, force);
  try { localStorage.setItem(LAST, JSON.stringify({ key, t: Date.now() })); } catch { /* same */ }
}
async function start() {
  const run = ++started; mine = null; list = full = near = null; glanced = 0; sent.clear(); close(); renderPeople(); if (!named()) return;
  try { const m = await people.myself(); if (run !== started) return; mine = m; await beat(true); look(); } // without knowing whether they hide, nothing is sent
  catch (e) { console.warn('Who’s online is not available', e); }
  if (run !== started) return;
  if (box.open) refresh(); glance();
}
const tick = () => { if (!named() || !active()) return; if (!mine) return void start(); beat().catch(e => { console.warn(e); start(); }); }; // refused if they hid on another device: start() finds out

/* ---------- the list ---------- */
async function refresh(opened = false) {
  if (!named()) return render();
  const run = started;
  try { mine ??= await people.myself(); const { admin } = mine, [news, all] = await Promise.all([people.everyone(admin), admin && (opened || !full) ? people.accounts().catch(e => { console.warn(e); return null; }) : null]);
    if (run !== started) return; if (all) full = all; list = admin && full ? people.merge(full, news) : news; problem = admin && !full ? 'Only recent visitors could be loaded, not every account.' : ''; } catch (e) { console.warn(e); problem = 'Can’t reach the list. Check your connection and try again.'; }
  render();
}
function rowHTML(p, table) {
  const me = p.uid === current()?.uid, here = p.at !== null && people.now() - p.at < people.ONLINE, game = here && people.GAMES[p.game], state = table && sent.get(p.uid + table.room);
  return `<li class="${here ? 'here' : ''}"><div><b>${esc(p.name)}</b>${me ? ' (you)' : ''}${p.hidden ? ' <span class="tag">Hidden</span>' : ''}<small>${people.seen(p.at, people.now())}${game ? `, in ${game}` : ''}</small></div>
    ${!me && table ? `<button class="btn small" data-ask="${esc(p.uid)}" aria-label="Invite ${esc(p.name)}" ${state ? 'disabled' : ''}>${state ?? 'Invite'}</button>` : ''}</li>`;
}
function render() {
  if (!box.open) return;
  const table = hooks.table(), on = document.activeElement?.dataset?.ask;
  const fresh = draw(box, `<div class="rules-top"><h2 id="people-h">Who’s online</h2><button class="btn small" data-shut>Close</button></div>
    ${!named() ? '<p>Sign in to see who’s here.</p>' : `<p>${table ? `Invite people to your ${people.GAMES[table.game]} table. They see it within about half a minute if they have the site open.` : hooks.hint}</p>
    ${problem ? `<p class="alert" role="alert">${problem}</p>` : ''}
    ${full && list ? `<p><small>You’re an admin, so this shows all ${list.length} accounts, most recently active first.</small></p>` : ''}
    ${list ? `<ul>${list.map(p => rowHTML(p, table)).join('')}</ul>${list.length ? '' : '<p>Nobody has been here in the last week.</p>'}` : problem ? '' : '<p>Looking…</p>'}
    ${mine ? `<label class="hide"><input type="checkbox" id="hide-me" ${mine.hidden ? 'checked' : ''} ${saving ? 'disabled' : ''}> <span>Hide me from this list<small>Other players won’t see you here. The site’s admin still can.</small></span></label>` : ''}`}`);
  if (fresh && on) (box.querySelector(`[data-ask="${CSS.escape(on)}"]:not(:disabled)`) ?? box.querySelector('[data-shut]')).focus();
}
export function openPeople() { sent.clear(); if (!box.open) box.showModal(); render(); refresh(true); }

/* ---------- the short list ---------- */
// Only what others may see, even for an admin, and read far less often than the dialog because it stays on screen.
const NEAR = 4;
async function glance() {
  if (!hooks.panel?.offsetParent || !named() || document.hidden || Date.now() - glanced < BEAT - 15_000) return;
  glanced = Date.now(); const run = started;
  try { const got = await people.everyone(false, NEAR + 1); if (run !== started) return; near = got.filter(p => p.uid !== current()?.uid).slice(0, NEAR); trouble = ''; }
  catch (e) { if (run !== started) return; console.warn(e); trouble = 'Can’t reach the list right now.'; }
  renderPeople();
}
export function renderPeople() {
  const { panel } = hooks; if (!panel) return;
  const table = hooks.table() ?? (hooks.canOpen() ? { room: '' } : null), on = panel.contains(document.activeElement) ? document.activeElement.dataset.ask : null;
  const fresh = draw(panel, `<div class="side-top"><h2>Who’s online</h2><button class="btn small" data-people>See everyone</button></div>
    ${!named() ? '<p>Sign in to see who’s here.</p>' : `${trouble ? `<p class="alert" role="alert">${trouble}</p>` : ''}
    ${near?.length ? `<ul class="people">${near.map(p => rowHTML(p, table)).join('')}</ul>` : near ? '<p>Nobody else has been here in the last week.</p>' : trouble ? '' : '<p>Looking…</p>'}`}`);
  if (fresh && on) (panel.querySelector(`[data-ask="${CSS.escape(on)}"]:not(:disabled)`) ?? panel.querySelector('[data-people]')).focus();
}

/* ---------- invitations ---------- */
const close = () => { shown = null; if (card.matches(':popover-open')) card.hidePopover(); };
async function look() {
  if (!named() || !mine || document.hidden || hooks.playing()) return; // never interrupts a game: it waits until they are done
  const run = started; let all; try { all = await people.invites(); } catch (e) { return console.warn(e); }
  if (run !== started || hooks.playing()) return;
  const next = all.find(i => !skipped.has(i.from + i.room) && hooks.table()?.room !== i.room);
  if (!next) return close();
  if (shown?.from === next.from && shown.room === next.room) return;
  shown = next;
  card.innerHTML = `<p><b>${esc(next.name)}</b> invites you to ${people.GAMES[next.game]}</p><div><button class="btn small main" data-join>Join</button><button class="btn small" data-no>Not now</button></div>`;
  if (!card.matches(':popover-open')) card.showPopover();
}
async function answer(join) {
  const i = shown; if (!i) return; close(); skipped.add(i.from + i.room);
  const gone = people.dismiss(i.from).catch(console.warn);
  if (!join) { await gone; return look(); }
  await Promise.race([gone, new Promise(r => setTimeout(r, 1500))]);
  location.href = new URL(`../games/${i.game}/?join=${i.room}`, import.meta.url).href;
}

// game(): which game they are in, or ''. playing(): whether they are in the middle of one. table(): the { game, room } they can invite to, or null.
// hint: what to say when there is no table.
// panel: an element for the short list, or null. It is only read while it is on screen. canOpen() and open(): whether inviting from it may open a table, and doing so.
export function initPeople({ game = () => '', playing = () => false, table = () => null, panel = null, canOpen = () => false, open = () => {}, hint = 'To invite someone, open a table in <a href="games/poker/">Rack Poker</a> or <a href="games/tideline/">Tideline</a> first.' } = {}) {
  hooks = { game, playing, table, hint, panel, canOpen, open };
  watch(start); start();
  if (panel) { panel.addEventListener('click', ask); setInterval(glance, BEAT); new ResizeObserver(glance).observe(panel); } // also when the window grows enough to show it
  setInterval(tick, BEAT); setInterval(() => { look(); if (box.open && !document.hidden) refresh(); }, LOOK);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { tick(); look(); glance(); } });
}
document.addEventListener('click', e => { if (e.target.closest('[data-people]')) openPeople(); });
async function ask(e) {
  const b = e.target.closest('button'); if (!b || b.disabled) return;
  if ('shut' in b.dataset) return box.close();
  const to = b.dataset.ask; if (!to) return;
  if (!hooks.table() && hooks.canOpen()) hooks.open();
  const table = hooks.table(); if (!table) return;
  const key = to + table.room, show = () => { render(); renderPeople(); };
  sent.set(key, 'Inviting…'); show();
  try { await people.invite(to, table); sent.set(key, 'Invited'); problem = trouble = ''; } catch (err) { console.warn(err); sent.delete(key); problem = trouble = 'That invitation didn’t go through. Wait a few seconds and try again.'; }
  show();
}
box.addEventListener('click', ask);
box.addEventListener('change', async e => {
  if (e.target.id !== 'hide-me' || saving) return; const hidden = e.target.checked; saving = true;
  try { await beat(true, hidden); mine.hidden = hidden; problem = ''; } catch (err) { console.warn(err); problem = 'That wasn’t saved. Try again.'; }
  saving = false; draw(box, ''); await refresh(); box.querySelector('#hide-me')?.focus();
});
card.addEventListener('click', e => { const b = e.target.closest('button'); if (b) answer('join' in b.dataset); });
