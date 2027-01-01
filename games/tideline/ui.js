import { CARDS, ZONES, FOODS, FAMILIES, WHEN, EFFECTS, effectOf, GOALS, NOTES, CROWDING, POOLS, MOONS, ROUNDS, powerText, goalPrize } from './data.js';
import { newGame, createGame, quote, legal, tideZone, current, totalFood, owner, goalPoints, places } from './engine.js';
import { botFor } from './bot.js';
import { hostRoom, joinRoom, newRoom, cleanRoom, cleanName } from '../../js/rooms.js';
import { PREFIX, hideFrom, checkState, checkTable, checkRequest, checkMoon } from './online.js';
import { gameHistory } from '../../js/history.js';
import { accountHistory } from '../../js/sync.js';
import { current as signedIn, watch, remoteGames } from '../../js/account.js';
import { initAccount, signedInFirst, refresh as refreshAccount } from '../../js/account-ui.js';
import { initPeople, renderPeople } from '../../js/people-ui.js';
import { draw, gamePlayed, showBucks } from '../../js/site.js';
import { toRecord, fromRecord, scoreOf, ranking, winners } from './record.js';
import { art, foodIcon, effectIcon, timingIcon } from './art.js';
import { timing, effect, creatureHTML, zoneHTML } from './board.js';
import { tableHTML } from './table.js';
import { shoreScene } from './shore-scene.js';
import { rulesHTML } from './rules.js';
import { before, after, resetMotion } from './motion.js';
import { STEPS, tutorialGame } from './tutorial.js';
import { fit } from './fit.js';
import { unlock, mute } from './sound.js';

const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const SAVE = 'slack-water-save', MUTED = 'slack-water-muted';
const muted = { get() { try { return !!localStorage.getItem(MUTED); } catch { return false; } }, set(on) { try { if (on) localStorage.setItem(MUTED, '1'); else localStorage.removeItem(MUTED); } catch { /* storage blocked: lasts until the page closes */ } } };
const store = { get() { try { return JSON.parse(localStorage.getItem(SAVE)); } catch { return null; } }, set(S) { try { localStorage.setItem(SAVE, JSON.stringify(S)); } catch { /* storage blocked: play on without saving */ } }, clear() { try { localStorage.removeItem(SAVE); } catch { /* same */ } } };

// The name a guest joined with. Finding one for the room in the address means a reload can rejoin by itself.
const seatName = {
  key: room => 'slack-water-seat-name-' + room,
  get(room) { try { return localStorage.getItem(this.key(room)); } catch { return null; } },
  set(room, name) { try { localStorage.setItem(this.key(room), name); } catch { /* storage blocked: a reload asks again */ } },
  clear(room) { try { localStorage.removeItem(this.key(room)); } catch { /* same */ } },
};

let S = null, viewer = 0, session = 0;
let active = 0;       // seat whose turn it is: the main board follows it
let pin = null;       // seat this person chose to zoom in on instead
let look = 0;         // seat on the main board, worked out from the two above
let showOpen = false; // small screens: face-up cards opened by hand
let pulse = null;     // { i, zone } just worked, shown once
let wait = null;      // { kind:'turn'|'ask', req, resolve }
let picked = null;    // card id chosen from hand
let step = -1;        // tutorial step, -1 when off
let shown = -1;       // tutorial step last scrolled to
let flash = null;     // creature whose power just ran
let thinking = null;  // seat of the person being waited for
let net = null, lobby = null;    // set while hosting an online game. lobby: only until it starts, with the saved game S if resuming one
let guest = null, notice = '';   // set while playing in someone else's
let visit = null;                // the host's table as a guest sees it before the game: { seats, you, text }
let past = null;      // the history record being looked at, if any
let kept = null;      // whether the game that just ended was stored
const deviceGames = gameHistory('tideline'); // finished without an account
let pastGames = deviceGames;                 // or the account's own list, while signed in
let leaving = null;                          // the account list last switched away from

/* ---------- drawing ---------- */
const costIcons = c => [...c.cost].map(foodIcon).join('');
const costWords = c => [...c.cost].map(k => FOODS[k]).join(', ');
const stepNow = () => STEPS[step];
const allowed = a => step < 0 || !stepNow() || (stepNow().want ? stepNow().want(a) : false);
const myTurn = () => wait?.kind === 'turn';
const choice = key => wait?.kind === 'ask' && wait.req.options.some(o => o.key === key);

function cardHTML(id, { tag = 'div', attrs = '', cls = '' } = {}) {
  const c = CARDS[id];
  return `<${tag} class="card ${cls}" ${attrs}>
    <span class="pic">${art(c)}<b class="pts" title="Points">${c.pts}</b>${effect(c.power)}</span>
    <span class="name">${c.name}</span>
    <span class="meta"><span class="cost" title="Cost: ${costWords(c)}"><span class="sr">Costs ${costWords(c)}.</span>${costIcons(c)}</span><span>${plural(c.room, 'young').replace('youngs', 'young')} max</span></span>
    <span class="lives">${c.zones.map(z => `<i class="z${z}">${ZONES[z].name}</i>`).join(' ')}</span>
    <span class="pow">${timing(c.power)} ${powerText(c.power)}</span>
    <span class="fam">${FAMILIES[c.fam]}</span></${tag}>`;
}
// Small version for the tray. Its details pop out as a larger card.
function slimHTML(id, { cls = '', attrs = '' } = {}) {
  const c = CARDS[id];
  return `<button class="card slim ${cls}" ${attrs}><span class="pic">${art(c)}<b class="pts" title="Points">${c.pts}</b></span>
    <span class="name">${c.name}</span><span class="cost"><span class="sr">Costs ${costWords(c)}.</span>${costIcons(c)}</span>
    <span class="homes" title="${c.zones.map(z => ZONES[z].name).join(' or ')}">${[0, 1, 2].map(z => `<i class="${c.zones.includes(z) ? 'z' + z : ''}"></i>`).join('')}</span></button>`;
}
function noteHTML() {
  const me = S.players[viewer], tip = '<span>Point at or tap a card to see it larger.</span>';
  return me.note === null ? tip : `<b>Your secret note:</b> ${NOTES[me.note].text} (now ${NOTES[me.note].score(me)}). ${tip}`;
}
function settledHTML(c) {
  const key = 'c-' + c.id, on = look === viewer && choice(key);
  return creatureHTML(c, { tag: on ? 'button' : 'div', cls: `${on ? 'can' : ''} ${flash === c.id ? 'flash' : ''}`,
    attrs: `data-at="c${c.id}" data-fid="c${c.id}" ${on ? `data-key="${key}"` : `tabindex="0" role="group" aria-label="${CARDS[c.id].name}"`}` });
}
// The larger card that pops out beside a small card or a settled creature on hover, tap or keyboard focus.
const foodList = o => Object.keys(FOODS).filter(k => o[k]).map(k => `<span class="fd">${foodIcon(k).repeat(o[k])} ${o[k]} ${FOODS[k]}</span>`).join('') || 'Free';
function settleHTML(id) { // what it would cost this person in each of its zones, as things stand
  const me = S.players[viewer];
  return `<div class="now"><h4>To settle it now</h4><ul>${CARDS[id].zones.map(z => {
    const q = quote(S, me, id, z), extra = CROWDING[me.shore[z].length];
    const why = q ? [tideZone(S) === z && 'tide: 1 less', extra && `crowded: ${extra} extra`].filter(Boolean).join(', ') : '';
    return `<li><span class="zn z${z}">${ZONES[z].name}</span><b>${!q ? 'Zone is full' : q.ok ? foodList(q.pay) : 'Not enough food'}</b>${why ? `<small>${why}</small>` : ''}</li>`;
  }).join('')}</ul></div>`;
}
function bigHTML(id, on) { // on: the settled creature, if it is one
  const c = CARDS[id], p = c.power, count = [...c.cost].reduce((o, k) => ({ ...o, [k]: (o[k] ?? 0) + 1 }), {}), young = on?.young ?? 0;
  return `<div class="bigpic">${art(c)}<b class="bigpts">${c.pts}<small>${c.pts === 1 ? 'point' : 'points'}</small></b><span class="fx">${effectIcon(effectOf(p))}<span class="sr">Effect: </span>${EFFECTS[effectOf(p)]}</span></div>
    <div class="facts"><div><h3>${c.name}</h3><p class="ptype">${FAMILIES[c.fam]}</p></div>
    <div class="power on-${p.when}"><b>${timingIcon(p.when)}${WHEN[p.when]}</b>${powerText(p)}</div>
    <dl><dt>Cost</dt><dd>${foodList(count)}</dd><dt>Lives in</dt><dd>${c.zones.map(z => `<span class="zn z${z}">${ZONES[z].name}</span>`).join('')}</dd>
    <dt>Young</dt><dd><span class="dots">${'<i class="full"></i>'.repeat(young)}${'<i></i>'.repeat(c.room - young)}</span>${on ? `${young} of ${c.room}${young >= c.room ? ', full brood' : ''}` : `room for ${c.room}`}</dd>
    ${on ? `<dt>Tucked</dt><dd>${plural(on.shoal, 'card')}</dd>` : ''}</dl>${on || S.over ? '' : settleHTML(id)}</div>`;
}
let peeked = null; // data-at of the card or creature being read
function peek(el, held = false) { // held: opened by touch, so a tap on the pop-out closes it instead of reaching what it covers
  const box = $('#peek'), id = el && S ? +el.dataset.at.match(/\d+$/)[0] : null, small = !!el?.matches('.card');
  const on = id === null || small ? null : S.players.flatMap(p => p.shore.flat()).find(x => x.id === id);
  document.querySelector('[aria-describedby="peek"]')?.removeAttribute('aria-describedby');
  peeked = id !== null && (small || on) ? el.dataset.at : null; box.hidden = !peeked;
  if (!peeked) return;
  el.setAttribute('aria-describedby', 'peek');
  box.classList.toggle('held', held);
  box.innerHTML = bigHTML(id, on);
  placePeek();
}
const peekSpot = () => peeked && document.querySelector(`[data-at="${peeked}"]`);
function placePeek() {
  const el = peekSpot(); if (!el) return;
  const box = $('#peek'), r = el.getBoundingClientRect(), { width: w, height: h } = box.getBoundingClientRect(), gap = 8;
  let x = r.left + r.width / 2 - w / 2, y;
  if (el.matches('.card')) y = $('#tray').getBoundingClientRect().top - h - gap; // clear of the tray, so the secret note stays readable
  else if (r.top - h - gap >= 4) y = r.top - h - gap;
  else if (r.bottom + h + gap <= innerHeight - 4) y = r.bottom + gap;
  else { // no room above or below: go beside it
    y = r.top + r.height / 2 - h / 2;
    if (r.right + gap + w <= innerWidth - gap) x = r.right + gap; else if (r.left - gap - w >= gap) x = r.left - gap - w; else y = r.bottom + gap;
  }
  box.style.left = Math.max(gap, Math.min(x, innerWidth - w - gap)) / fit + 'px'; // the pop-out is scaled too
  box.style.top = Math.max(4, Math.min(y, innerHeight - h - 4)) / fit + 'px';
}
// An empty deck refills from the missed hunts, so say when a draw is still possible.
const deckLeft = () => S.deck.length ? `${S.deck.length} left` : S.discard.length ? `0 left, plus ${plural(S.discard.length, 'discard')}` : 'Empty';
const setActive = i => { active = i; if (i === viewer) pin = null; };
function render() {
  if (!S) return;
  const at = before();
  look = pin ?? (wait || S.over ? viewer : active);
  const focus = document.activeElement?.dataset?.fid;
  const tide = tideZone(S), me = S.players[viewer], p = S.players[look], mine = look === viewer;
  const moon = Math.min(S.moon, MOONS - 1), round = Math.min(S.round, ROUNDS - 1);
  const marks = (n, at, cls) => `<span class="${cls}" aria-hidden="true">${Array.from({ length: n }, (_, i) => `<i class="${i < at ? 'done' : i === at ? 'now' : ''}"></i>`).join('')}</span>`;
  $('#when').innerHTML = S.over ? '<b>Game over</b>' : `<b>Moon ${moon + 1} of ${MOONS}, turn ${round + 1} of ${ROUNDS}</b>${marks(MOONS, moon, 'moons')}${marks(ROUNDS, round, 'pips')}`;
  $('#goalbar').hidden = S.over;
  if (S.moon < MOONS) {
    const g = GOALS[S.goals[S.moon]], n = S.players.map(q => g.count(q)), pts = goalPoints(n, S.moon), left = ROUNDS - round, [first, second] = goalPrize(S.moon);
    $('#goalbar').innerHTML = `<h2>${g.name}</h2><span>${first} points for most, ${second} for second. ${left === 1 ? '<b>Scores after this turn.</b>' : `Scores in ${left} turns.`}</span>
      <span class="who">${S.players.map((q, i) => `<span class="${pts[i] === first ? 'lead' : ''}">${esc(q.name)} <b>${n[i]}</b>${pts[i] ? `, +${pts[i]}` : ''}</span>`).join('')}</span>`;
  }
  $('#tide').innerHTML = `<span>Tide</span><ol>${[0, 1, 2, 3, 4].map(n => `<li class="z${tideZone(S, n)}" ${n ? '' : 'aria-current="true"'}>${n ? '' : 'Now: '}${ZONES[tideZone(S, n)].name}</li>`).join('')}</ol>`;
  $('#water').style.setProperty('--level', tide);

  $('#zones').innerHTML = ZONES.map((_, zi) => {
    const workable = mine && myTurn() && allowed({ do: 'work', zone: zi });
    const q = mine && myTurn() && picked !== null ? quote(S, me, picked, zi) : null;
    const canPool = q?.ok && allowed({ do: 'settle', id: picked, zone: zi });
    return zoneHTML(zi, p.shore[zi], {
      tide, next: S.over ? null : tideZone(S, 1), attrs: `data-at="z${zi}"`, creature: settledHTML,
      work: `data-work="${zi}" data-fid="w${zi}" ${workable ? '' : 'disabled'}`,
      move: choice('zone-' + zi) && mine ? `<button class="btn small" data-key="zone-${zi}">Move here</button>` : '',
      pool: () => canPool ? { html: `<button class="pool can" data-pool="${zi}" data-fid="p${zi}">Settle here<small>${payText(q.pay)}</small></button>` } : { poor: q && !q.ok },
    });
  }).join('');

  const drawing = S.open.some(id => choice('open-' + id)) || choice('deck'), foraging = Object.keys(FOODS).some(k => choice('drift-' + k));
  $('#tray').className = `${drawing ? 'drawing' : ''} ${showOpen ? 'showopen' : ''}`;
  $('#cardinfo').innerHTML = noteHTML();
  $('#strand').innerHTML = `<h3>Driftline</h3><div class="slots" data-at="drift">${S.drift.map(k => choice('drift-' + k) ? `<button data-at="drift-${k}" class="tok can" data-key="drift-${k}" aria-label="Take ${FOODS[k]}">${foodIcon(k)}</button>` : `<span data-at="drift-${k}" class="tok" title="${FOODS[k]}">${foodIcon(k)}</span>`).join('')}${'<span class="gap"></span>'.repeat(Math.max(0, 6 - S.drift.length))}</div>
    <span class="says">${foraging ? '<b>Take your food here.</b>' : 'Forage takes food from here.'} ${S.drift.length} of 6 left.</span>`;
  $('#strand').classList.toggle('foraging', foraging);
  $('#market').innerHTML = `<div class="open"><h3>${drawing ? 'Take a card' : 'Face-up cards'}</h3><div class="row">${S.open.map(id => choice('open-' + id) ? cardHTML(id, { tag: 'button', cls: 'can', attrs: `data-at="o${id}" data-key="open-${id}"` })
      : slimHTML(id, { attrs: `data-at="o${id}" data-fid="o${id}"` })).join('')}
    ${choice('deck') ? `<button data-at="deck" class="deck can" data-key="deck">Deck<small>${deckLeft()}</small></button>` : `<div data-at="deck" class="deck">Deck<small>${deckLeft()}</small></div>`}</div></div>`;

  const scrolled = $('#hand .row')?.scrollLeft || 0;
  $('#hand').innerHTML = `<div class="handbar"><h3>${esc(owner(me.name))} hand, ${me.hand.length}</h3><span class="store" data-at="store">${Object.keys(FOODS).map(k => `<span data-at="store-${k}" title="${FOODS[k]}">${foodIcon(k)} ${me.food[k]} <span class="fw">${FOODS[k]}</span></span>`).join('')}</span><button class="btn small" id="toggleopen" aria-expanded="${showOpen}">${showOpen ? 'Hide' : 'See'} face-up cards</button></div>
    <div class="row">${me.hand.map(id => {
      const key = 'hand-' + id;
      if (choice(key)) return slimHTML(id, { cls: 'can', attrs: `data-at="h${id}" data-key="${key}"` });
      const ok = CARDS[id].zones.some(z => quote(S, me, id, z)?.ok);
      return slimHTML(id, { cls: `${picked === id ? 'picked' : ''} ${ok ? '' : 'poor'}`, attrs: `data-at="h${id}" data-card="${id}" data-fid="h${id}" aria-pressed="${picked === id}"` });
    }).join('') || '<p>No cards. Survey the Drop-off to draw some.</p>'}</div>`;
  $('#hand .row').scrollLeft = scrolled;

  $('#boardname').innerHTML = `<h2 class="seat${look}">${esc(owner(p.name))} shore</h2>${mine ? '' : `<span class="store">${Object.keys(FOODS).map(k => `<span title="${FOODS[k]}">${foodIcon(k)} ${p.food[k]}</span>`).join('')}</span><span>${plural(p.hand.length, 'card')} in hand</span>`}
    ${pin === null ? '' : `<button class="btn small" data-follow>${wait || S.over ? 'Back to my shore' : 'Follow the turn'}</button>`}`;
  $('#players').innerHTML = `<h3>Everyone’s shore</h3><div class="minis n${S.players.length}">${S.players.map(miniHTML).join('')}</div>`;
  $('#goals').innerHTML = `<h3>Moon goals</h3><ol>${S.goals.map((g, m) => `<li class="${m === S.moon ? 'on' : m < S.moon ? 'past' : ''}"><span>Moon ${m + 1}${m < S.moon ? ', finished' : m === S.moon ? ', now' : ''}</span><b>${GOALS[g].name}</b>${m < S.moon ? standings(m) : `<small>${goalPrize(m)[0]} points for most, ${goalPrize(m)[1]} for second</small>`}</li>`).join('')}</ol>`;
  $('#log').innerHTML = `<h3>What happened</h3><ul>${S.log.slice(-9).reverse().map(l => `<li>${esc(l)}</li>`).join('')}</ul>`;
  renderPrompt(); renderCoach();
  after(S, at, { look, viewer, flash, pulse }); pulse = null;
  if (peeked) peek(peekSpot(), $('#peek').classList.contains('held'));
  if (focus) document.querySelector(`[data-fid="${focus}"]`)?.focus({ preventScroll: true });
}
const ORD = ['1st', '2nd', '3rd', '4th'];
// How a finished moon was placed. Games saved before counts were kept only know the points.
function placing(m) {
  const n = S.tally?.[m], pts = S.players.map(q => q.goals[m] ?? 0), pl = n ? places(n) : places(pts);
  return S.players.map((q, i) => ({ i, name: q.name, place: pl[i], count: n?.[i], pts: pts[i] })).sort((a, b) => a.place - b.place || a.i - b.i);
}
const medal = (place, pts) => `<span class="medal ${pts ? 'p' + place : ''}">${ORD[place - 1]}</span>`;
const standings = m => `<span class="stand">${placing(m).map(x => `<span>${medal(x.place, x.pts)}<span>${esc(x.name)}${x.count === undefined ? '' : ` <small>had ${x.count}</small>`}</span><b>+${x.pts}</b></span>`).join('')}</span>`;
function badges(i) {
  const done = Math.min(S.moon, MOONS), won = Array.from({ length: done }, (_, m) => placing(m).find(x => x.i === i));
  return done ? `<span class="badges">${won.map((x, m) => `<span title="Moon ${m + 1}: ${ORD[x.place - 1]}, +${x.pts}">${medal(x.place, x.pts)}</span>`).join('')}</span>` : '';
}
function miniHTML(q, i) {
  const s = scoreOf(S, i), total = i === viewer || S.over ? s.total : s.total - s.note, turn = !S.over && i === active;
  const cells = ZONES.map((z, zi) => `<span class="mrow" data-at="m${i}-z${zi}">${Array.from({ length: POOLS }, (_, n) => {
    const c = q.shore[zi][n]; if (!c) return '<span class="mcell"></span>';
    return `<span class="mcell full" data-at="m${i}-${c.id}">${art(CARDS[c.id])}${c.young + c.shoal ? `<b>${c.young + c.shoal}</b>` : ''}</span>`;
  }).join('')}</span>`).join('');
  return `<button class="mini seat${i} ${turn ? 'turn' : ''}" data-look="${i}" data-fid="l${i}" aria-pressed="${i === look}" aria-label="Zoom in on ${esc(owner(q.name))} shore. ${total} points, ${plural(q.shore.flat().length, 'creature')}.${turn ? ' Playing now.' : ''}">
    <span class="mhead" data-at="p${i}"><b>${esc(q.name)}${(net || guest) && i === viewer ? ' (you)' : ''}</b><span class="n">${total}</span><small>${turn ? 'Playing now' : `${plural(q.hand.length, 'card')}, ${totalFood(q)} food`}</small>${badges(i)}</span>
    <span class="mgrid" data-at="grid${i}" style="--level:${tideZone(S)}"><span class="mwater"></span>${cells}</span></button>`;
}
const payText = pay => { const s = Object.entries(pay).filter(([, n]) => n).map(([k, n]) => `${n} ${FOODS[k]}`).join(', '); return s ? 'Pay ' + s : 'Free'; };

function renderPrompt() {
  const el = $('#prompt'); let h;
  if (S.over) h = `<b>${past ? `Finished ${when(past.at)}.` : 'The game is over.'}</b> <button class="btn small" id="results">See final scores</button>`;
  else if (notice) h = `<b>${notice}</b>`;
  else if (!wait) {
    const i = thinking ?? current(S) ?? 0, away = net && S.players[i].remote && !net.here(i);
    h = away ? `<b>${esc(S.players[i].name)} lost connection.</b> They can rejoin with the same link. ${canHandOver(i)}` : `<b>${esc(S.players[i].name)} ${S.players[i].name === 'You' ? 'are' : 'is'} ${thinking === null ? 'playing' : 'choosing'}</b>${S.log.length ? ` <span class="cap">${esc(S.log.at(-1))}</span>` : ''}`;
  }
  else if (wait.kind === 'turn') h = picked === null ? '<b>Your turn.</b> Pick a card to settle, or work a zone.' : `<b>${CARDS[picked].name}:</b> choose a pool. <button class="btn small" id="unpick">Put it back</button>`;
  else h = `<b>${esc(wait.req.prompt)}</b> ${wait.req.options.map(o => `<button class="btn small" data-key="${o.key}">${o.key.startsWith('drift-') || o.key.startsWith('food-') ? foodIcon(o.key.at(-1)) + ' ' : ''}${esc(o.label)}</button>`).join('')}${wait.req.optional ? '<button class="btn small quiet" data-key="">Skip</button>' : ''}`;
  el.innerHTML = h; el.classList.toggle('active', !!wait);
}
function renderCoach() {
  const el = $('#coach'), s = stepNow();
  document.querySelectorAll('.lit').forEach(x => x.classList.remove('lit'));
  el.hidden = !s; if (!s) return;
  const holding = s.want && !myTurn() && wait?.kind !== 'ask';
  if (s.at && !holding) $(s.at)?.classList.add('lit');
  if (shown !== step && !holding) { shown = step; if (s.at) $(s.at)?.scrollIntoView({ block: 'nearest', behavior: quick ? 'auto' : 'smooth' }); }
  el.innerHTML = `<h3>${s.title}</h3><p>${s.text}</p><div><small>Step ${step + 1} of ${STEPS.length}</small><span>${s.last ? '<button class="btn small main" id="next">Play on</button>' : `<button class="btn small quiet" id="skip">End tutorial</button>${s.want ? `<small>${holding ? 'Waiting for your rival' : 'Your move'}</small>` : '<button class="btn small main" id="next">Next</button>'}`}</span></div>`;
}

/* ---------- dialogs ---------- */
function modal(html, { closable = false } = {}) {
  const m = $('#modal'); m.innerHTML = html; m.oncancel = e => { if (!closable) e.preventDefault(); };
  if (!m.open) m.showModal();
  return m;
}
const pressed = (html, sel) => new Promise(res => { const m = modal(html); m.querySelectorAll(sel).forEach(b => b.onclick = () => { m.close(); res(b.dataset.v); }); });
function results() {
  const s = ranking(S), tie = winners(S).length > 1;
  modal(`<h2>${tie ? 'A shared shore: it’s a tie' : `${esc(s[0].p.name)} ${s[0].p.name === 'You' ? 'win' : 'wins'}`}</h2>
    <table><thead><tr><td></td>${s.map(x => `<th scope="col">${esc(x.p.name)}</th>`).join('')}</tr></thead><tbody>
    ${[['Creatures', 'creatures'], ['Young', 'young'], ['Tucked cards', 'tucked'], ['Moon goals', 'goals'], ['Secret note', 'note'], ['Total', 'total']].map(([l, k]) => `<tr class="${k}"><th scope="row">${l}</th>${s.map(x => `<td>${x[k]}</td>`).join('')}</tr>`).join('')}</tbody></table>
    <p>${s.map(x => `${esc(x.p.name)}: ${NOTES[x.p.note].name}`).join('. ')}.</p>
    ${past ? '' : `<p><small>${kept ? signedIn() ? 'Saved to your past games.' : 'Saved to Past games on this device.' : 'This browser would not store the game, so it is not in Past games.'}</small></p>`}
    <p>${past ? '<button class="btn main" id="topast">Back to past games</button>' : '<button class="btn main" id="again">New game</button>'} <button class="btn" data-close>Look at the shores</button></p>`, { closable: true });
}

/* ---------- past games ---------- */
const when = at => new Date(at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const keep = () => { try { kept = pastGames.add(toRecord(S, viewer)); } catch (e) { console.error(e); kept = false; } gamePlayed(); };
const hasPast = () => pastGames.list().length + deviceGames.list().length > 0;
// Offers games finished while signed out to the account. Never automatic: they may be someone else's.
const adoptHTML = () => { const n = signedIn() ? deviceGames.list().length : 0; return n ? `<p class="adopt">${plural(n, 'game')} on this device ${n === 1 ? 'is' : 'are'} not in your account. <button type="button" class="btn small" data-adopt>Add to my account</button></p>` : ''; };
function useAccount(me) {
  if ((pastGames.uid ?? null) === (me?.uid ?? null)) return;
  if (pastGames.uid) leaving = pastGames;
  pastGames = me ? accountHistory('tideline', me.uid, remoteGames('tideline', me.uid), () => {
    showHasPast(); if ($('#modal').open && $('#modal .pastbox') && !$('#modal .sure')) showPast();
  }) : deviceGames;
  if (me) pastGames.sync();
}
const resultOf = r => { const won = r.players.filter(p => p.won), mine = r.players[r.you].won; return won.length > 1 && mine ? 'You tied' : mine ? 'You won' : `${esc(won.map(p => p.name).join(' and '))} won`; };
const scoresOf = r => r.players.map(p => `${esc(p.name)}${p.kind === 'you' && p.name !== 'You' ? ' (you)' : ''} <b>${p.score}</b>`).join(', ');
// The button for past games and, on a large screen, the newest few beside the table.
function showHasPast() {
  const all = pastGames.list(), any = hasPast(); $('#past').hidden = !any;
  draw($('#recent'), `<div class="side-top"><h2>Past games</h2>${any ? '<button class="btn small" id="past-all">See all</button>' : ''}</div>
    ${all.length ? `<ul class="pastlist">${all.slice(0, 3).map(r => `<li><div><b>${resultOf(r)}</b> <small>${esc(when(r.at))}</small><span>${scoresOf(r)}</span></div><button class="btn small" data-past="${esc(r.id)}" aria-label="See the shores from ${esc(when(r.at))}">See shores</button></li>`).join('')}</ul>`
      : `<p>${any ? 'The games on this device are not in your account yet.' : 'No games here yet. Finished games are added by themselves.'}</p>`}`);
}
function showPast(problem = '') {
  const all = pastGames.list(), waiting = pastGames.waiting?.() ?? 0;
  modal(`<h2 class="pastbox">Past games</h2>${problem ? `<p role="alert"><b>${problem}</b></p>` : ''}
    ${adoptHTML()}
    ${all.length ? `<p>${!signedIn() ? 'Kept on this device only. Clearing your browser data removes them.' : `Kept in your account, so you can see them wherever you sign in.${waiting ? ` ${plural(waiting, 'change')} still to upload.` : ''}`}</p><ul class="pastlist">${all.map(r => {
      const date = esc(when(r.at));
      return `<li><div><b>${resultOf(r)}</b> <small>${date}</small>
        <span>${scoresOf(r)}</span></div>
        <button class="btn small" data-past="${esc(r.id)}" aria-label="See the shores from ${date}">See shores</button><button class="btn small quiet" data-forget="${esc(r.id)}" aria-label="Delete the game from ${date}">Delete</button></li>`;
    }).join('')}</ul>` : '<p>No games here yet. Finished games are added by themselves.</p>'}
    <p><button class="btn" data-close>Close</button></p>`, { closable: true });
}
function review(id) {
  const r = pastGames.list().find(x => x.id === id); let G;
  try { G = fromRecord(r); } catch (e) { console.error(e); return showPast('That game can’t be opened.'); }
  session++; S = G; past = r; viewer = active = r.you; pin = null; wait = null; picked = null; flash = null; pulse = null; thinking = null; step = -1;
  resetMotion(); $('#modal').close(); openGame();
}

/* ---------- running a game ---------- */
const sleep = ms => new Promise(r => setTimeout(r, ms));
const quick = matchMedia('(prefers-reduced-motion: reduce)').matches;
const isLocal = p => !p.bot && !p.remote;
// The header is the same everywhere. What can't be used during a game, or at a table, is greyed out.
function topBar() {
  const game = !$('#game').hidden, table = !game && !!(lobby || visit);
  document.body.classList.toggle('playing', game);
  $('#leave-site').hidden = game || table; $('#again').hidden = !table; $('#quit').hidden = $('.brand').hidden = $('#tide').hidden = !game;
  $('#learn').disabled = $('#past').disabled = game || table; $('#account-open').disabled = game;
}
const openGame = () => { $('#home').hidden = true; $('#game').hidden = false; topBar(); $('#quit').textContent = past ? 'Past games' : 'Leave game'; window.scrollTo(0, 0); render(); };

const pickHTML = (req, hand) => `<h2>${esc(req.prompt)}</h2><div class="picks">${req.options.map(o => `<button class="btn" data-v="${o.key}">${req.type === 'start' ? foodIcon(o.key.at(-1)) + ' ' : ''}${esc(o.label)}${o.detail ? `<small>${esc(o.detail)}</small>` : ''}</button>`).join('')}</div>
  <p>Your opening hand:</p><div class="cards">${hand.map(id => cardHTML(id)).join('')}</div>`;
const moonHTML = (m, moon, button) => {
  const pl = places(m.counts), rows = S.players.map((p, i) => ({ p, i })).sort((a, b) => pl[a.i] - pl[b.i] || a.i - b.i);
  return `<h2>Moon ${moon} is over</h2><p>Goal: <b>${esc(m.goal)}</b></p><table class="placed"><thead><tr><th scope="col">Place</th><th scope="col">Player</th><th scope="col">Count</th><th scope="col">Points</th><th scope="col">All moons</th></tr></thead><tbody>${rows.map(({ p, i }) => `<tr><td>${medal(pl[i], m.prizes[i])}</td><th scope="row">${esc(p.name)}</th><td>${m.counts[i]}</td><td><b>+${m.prizes[i]}</b></td><td>${p.goals.reduce((a, b) => a + b, 0)}</td></tr>`).join('')}</tbody></table><p>${button}</p>`;
};

function broadcast() { if (net) for (const seat of net.seats.keys()) net.send(seat, { t: 'state', S: hideFrom(S, seat), flash, thinking, active, pulse }); }

function start(state) {
  S = state; const mine = ++session; picked = null; wait = null; flash = null; thinking = null;
  viewer = Math.max(0, S.players.findIndex(isLocal)); pin = null; pulse = null; active = current(S) ?? viewer; resetMotion();
  const live = v => mine === session ? v : new Promise(() => {}); // a left game simply stops
  const wants = (kind, req) => new Promise(resolve => { wait = { kind, req, resolve }; if (kind === 'ask') pin = null; render(); if (req?.type === 'food') $('#strand').scrollIntoView({ block: 'nearest' }); });
  const human = {
    async turn() { return live(await wants('turn')); },
    async ask(_, i, req) {
      if (req.type === 'note' || req.type === 'start') { render(); return live(await pressed(pickHTML(req, S.players[i].hand), '.picks button')); }
      return live(await wants('ask', req));
    },
  };
  const remote = {
    turn: async (_, i) => live(await net.request(i, { t: 'turn' }, v => legal(S, S.players[i], v))),
    ask: async (_, i, req) => live(await net.request(i, { t: 'ask', req }, v => v === null ? !!req.optional : req.options.some(o => o.key === v))),
  };
  // Looked up each time, because the computer can take over a friend's seat mid-game.
  const agent = i => {
    const call = how => async (...a) => {
      const p = () => S.players[i], ai = () => botFor(p().level)[how](...a);
      if (how === 'turn') { setActive(i); flash = null; }
      if (p().bot) {
        if (how === 'turn') { render(); broadcast(); await sleep(quick ? 0 : 650); await live(); } // let the zoom land first
        return live(await ai());
      }
      thinking = i; broadcast(); render();
      let v = await (p().remote ? remote : human)[how](...a);
      if (v === undefined) v = live(await ai()); // the seat was handed over while we waited
      thinking = null; return v;
    };
    return { turn: call('turn'), ask: call('ask') };
  };
  const hooks = {
    save: s => {
      if (mine !== session) return;
      if (s.over) keep();
      if (!s.tutorial) s.over ? store.clear() : store.set(s);
    },
    async event(ev) {
      await live();
      flash = ev.creature ?? null; pulse = ev.zone === undefined ? null : { i: ev.i, zone: ev.zone }; broadcast(); render();
      if (ev.moonEnd && S.moon < MOONS - 1) {
        if (net) for (const seat of net.seats.keys()) net.send(seat, { t: 'moon', m: ev.moonEnd, moon: S.moon + 1 });
        const html = b => moonHTML(ev.moonEnd, S.moon + 1, b);
        // Online, nobody should have to wait for someone else to close a summary.
        if (net) modal(html('<button class="btn main" data-close>Keep playing</button>'), { closable: true });
        else await pressed(html(`<button class="btn main" data-v="1">Start moon ${S.moon + 2}</button>`), 'button');
      } else await sleep(quick ? 150 : ev.i !== undefined && !isLocal(S.players[ev.i]) ? 1000 : ev.tide !== undefined ? 1100 : 550);
      await live();
    },
    turnDone: async (i, a) => { await live(); if (step >= 0 && !S.players[i].bot && stepNow()?.want?.(a)) step++; },
  };
  openGame(); broadcast();
  createGame(S, S.players.map((_, i) => agent(i)), hooks)().then(() => { if (mine === session) { flash = null; pin = null; broadcast(); render(); results(); } })
    .catch(e => { console.error(e); if (mine === session) modal(`<h2>The game hit a problem</h2><p>${esc(e.message)}. Your last turn is saved, so you can go home and resume.</p><button class="btn main" id="again">Go home</button>`); });
}
// One person per device. Older saves can hold several, so the computer takes over all but the first.
function oneHere(s) {
  for (const p of s.players.filter(isLocal).slice(1)) { p.bot = true; p.level = 'medium'; s.log.push(`The computer now plays for ${p.name}.`); }
}
function home() {
  session++; net?.close(); net = null; notice = ''; lobby = null; roomCode = null;
  if (S) guest?.close(); else if (guest) { guest.leave(); seatName.clear(visit.room); }
  guest = null; visit = null;
  seats = seats.map(s => s?.kind === 'friend' ? null : s); if (!seats.some((s, i) => i && s)) seats[1] = newBot();
  if (location.search) history.replaceState(null, '', location.pathname);
  S = null; past = null; wait = null; thinking = null; step = -1; pin = null; resetMotion(); renderHome();
  $('#modal').close(); $('#game').hidden = true; $('#home').hidden = false; $('#coach').hidden = true; topBar();
}

/* ---------- online: hosting ---------- */
const canHandOver = seat => `<button class="btn small" data-handover="${seat}">Let the computer play</button>`;
const tokens = () => Object.fromEntries([...net.seats].map(([i, x]) => [i, x.token]));
function openRoom(room, at, saved = null) {
  if (!signedInFirst()) return;
  lobby = { S: saved, status: 'connecting' };
  const own = net = hostRoom({ prefix: PREFIX, room, seats: at, resuming: !!saved, table: you => ({ seats: atTable(), you }),
    onStatus: (s, why) => { if (lobby && net === own) { lobby.status = s; lobby.why = why; renderHome(); } },
    onChange: seat => {
      if (net !== own) return;
      const G = lobby ? lobby.S : S;
      if (G) G.online = { room, tokens: tokens() };
      if (lobby) { renderHome(); net.showTable(); }
      else if (S && net.seats.has(seat)) { net.send(seat, { t: 'state', S: hideFrom(S, seat), flash, thinking, active, pulse }); render(); }
    } });
  renderHome();
}
function resumeRoom(state) { // brings everyone back to a saved online game
  const was = state.online?.tokens || {};
  openRoom(state.online?.room || newRoom(), new Map(state.players.flatMap((p, i) => p.remote ? [[i, { name: p.name, token: was[i] || null }]] : [])), state);
}
function unique(taken, name) {
  let out = name; for (let n = 2; taken.includes(out); n++) out = `${name} ${n}`;
  return out;
}
function handOver(seat) {
  const G = lobby ? lobby.S : S, p = G.players[seat];
  p.remote = false; p.bot = true; p.level = 'medium';
  net.release(seat);
  if (lobby) { renderHome(); net.showTable(); } else render();
}

/* ---------- online: joining ---------- */
// sit: take a seat at once, or show the table first.
function join(room, name, sit) {
  if (!signedInFirst()) return;
  guest?.close();
  const mine = ++session; step = -1; S = null; wait = null; visit = { room, seats: [], you: null, text: '' };
  const waiting = text => { visit.text = text; renderHome(); };
  const ended = text => { wait = null; modal(`<h2>${text}</h2><button class="btn main" id="again">Go home</button>`); };
  history.replaceState(null, '', `${location.pathname}?join=${room}`); if (sit) seatName.set(room, name);
  waiting('Finding the table…');
  guest = joinRoom({ prefix: PREFIX, room, name, sit,
    onStatus(s, why) {
      if (mine !== session || S?.over) return;
      const text = { noroom: 'The host isn’t there right now. Trying again…', lost: 'Connection lost. Trying again…', failed: why || '' }[s];
      if (!S) visit.seats = [];
      if (S) { notice = esc(text); wait = null; $('#modal').close(); render(); } else waiting(text);
    },
    onMessage(m) {
      if (mine !== session) return;
      // These can arrive before the first state, so they come before anything that needs a game.
      if (m.t === 'full' || m.t === 'replaced') seatName.clear(room); // no seat left to rejoin
      if (m.t === 'full') return ended('This game is already full');
      if (m.t === 'elsewhere') return ended('You opened this game in another tab');
      if (m.t === 'replaced') return ended(S ? 'The computer took over your seat' : 'The host closed your seat');
      if (m.t === 'ended') { if (S?.over) return; notice = 'The host left. You’ll rejoin if they come back.'; wait = null; if (S) { $('#modal').close(); render(); } else { visit.seats = []; waiting(notice); } return; }
      try {
        if (m.t === 'welcome') { notice = ''; if (!S) { seatName.set(room, name); waiting('You’re in. The game begins when the host starts it.'); } }
        else if (m.t === 'table') { if (S) return; const t = checkTable(m); Object.assign(visit, t); waiting(t.you !== null ? 'You’re in. The game begins when the host starts it.' : t.seats.some(s => s?.kind === 'open') ? 'There’s a seat for you.' : 'Every seat is taken right now. This changes if one opens up.'); }
        else if (m.t === 'state') {
          const first = !S; let was = S?.over; S = checkState(m.S);
          flash = Number.isInteger(m.flash) ? m.flash : null; thinking = Number.isInteger(m.thinking) && S.players[m.thinking] ? m.thinking : null;
          viewer = m.S.you; if (!Number.isInteger(viewer) || !S.players[viewer] || S.players[viewer].hand.includes(-1) && !S.over) throw new Error('Bad message from host');
          if (first) { pin = null; resetMotion(); }
          const turn = Number.isInteger(m.active) && S.players[m.active] ? m.active : viewer;
          if (turn !== active) setActive(turn);
          pulse = m.pulse && S.players[m.pulse.i] && ZONES[m.pulse.zone] ? { i: Number(m.pulse.i), zone: Number(m.pulse.zone) } : null;
          if (first) { visit = null; $('#modal').close(); openGame(); }
          if (!S.players[viewer].hand.includes(picked)) picked = null;
          render(); if (S.over && !was) { keep(); pin = null; wait = null; render(); results(); }
        } else if (!S) return;
        else if (m.t === 'moon') modal(moonHTML(checkMoon(m.m, S.players.length), Number(m.moon) || 1, '<button class="btn main" data-close>Keep playing</button>'), { closable: true });
        else if (m.t === 'turn') { wait = { kind: 'turn', resolve: v => guest.answer(m.n, v) }; render(); }
        else if (m.t === 'ask') {
          const req = checkRequest(m.req);
          if (req.type === 'note' || req.type === 'start') pressed(pickHTML(req, S.players[viewer].hand), '.picks button').then(v => guest?.answer(m.n, v));
          else { wait = { kind: 'ask', req, resolve: v => guest.answer(m.n, v) }; pin = null; render(); if (req.type === 'food') $('#strand').scrollIntoView({ block: 'nearest' }); }
        }
      } catch (e) { console.error(e); guest.close(); ended('This game sent something that doesn’t make sense'); }
    } });
}
function act(v) { const w = wait; wait = null; picked = null; renderPrompt(); w.resolve(v); }

/* ---------- home screen ---------- */
// Seats at a new table: the host first, then { kind: 'bot', name, level }, { kind: 'friend' } or null.
const BOTS = ['Marnie', 'Pike', 'Wren'], LEVELS = ['easy', 'medium', 'hard'];
const newBot = () => ({ kind: 'bot', name: BOTS.find(n => !seats.some(s => s?.name === n)), level: 'medium' });
let seats = [{ kind: 'host' }, { kind: 'bot', name: 'Marnie', level: 'medium' }, null, null];
let roomCode = null; // kept until the host goes home, so a link already sent keeps working
const friends = () => seats.filter(s => s?.kind === 'friend').length;
// The table as everyone sees it, with friends' names filled in and no two alike.
function atTable() {
  if (lobby?.S) return lobby.S.players.map((p, i) => ({ kind: p.bot ? 'bot' : !p.remote ? 'host' : net.here(i) ? 'friend' : 'away', name: p.name, level: p.level }));
  const taken = [];
  return seats.map((s, i) => {
    if (!s) return null;
    const x = s.kind === 'friend' ? net?.seats.get(i) : null;
    if (s.kind === 'friend' && !x?.token) return { kind: 'open', name: '' };
    const name = unique(taken, s.kind === 'host' ? signedIn()?.name || (friends() ? 'Host' : 'You') : x ? (x.name === 'You' ? 'Guest' : x.name) : s.name);
    taken.push(name);
    return { kind: x ? (net.here(i) ? 'friend' : 'away') : s.kind, name, level: s.level };
  });
}
const put = (el, k, v) => { if (el[k] !== v) el[k] = v; }; // leaves unchanged text alone, so it isn't read out again
function renderHome() {
  $('#resume').hidden = !store.get(); showHasPast(); renderPeople();
  $('#home').classList.toggle('busy', !!(lobby || visit)); topBar();
  const t = visit?.seats ?? atTable(), here = document.activeElement?.closest('#table') && document.activeElement.id;
  $('#table').innerHTML = tableHTML(t, visit ? visit.you : t.findIndex(s => s?.kind === 'host'), visit ? 'guest' : lobby?.S ? 'resume' : 'edit', signedIn()?.name || 'Guest');
  if (here) (document.getElementById(here) || $(`#table [id^="${here.replace(/[^-]*$/, '')}"]`) || $('#table button') || $('#again')).focus();
  const missing = t.filter(s => s?.kind === 'open' || s?.kind === 'away').length, count = t.filter(Boolean).length;
  const begin = $('#begin'); begin.hidden = !!visit; begin.disabled = !!missing || count < 2;
  put(begin, 'textContent', missing ? `Waiting for ${missing}` : lobby?.S ? 'Carry on' : 'Start game');
  $('#invite').hidden = !lobby; $('#join').hidden = !!(lobby || visit);
  put($('#again'), 'textContent', lobby && !lobby.S ? 'Close table' : 'Leave table');
  if (lobby) put($('#link'), 'value', `${location.origin}${location.pathname}?join=${net.room}`);
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  put($('#table-status'), 'textContent', visit ? visit.text : !lobby ? (count < 2 ? 'Invite a friend or add a computer to play.' : '')
    : { connecting: 'Opening the table…', offline: 'Can’t reach the matchmaking service. Trying again…', failed: lobby.why || '' }[lobby.status]
      ?? (!missing ? 'Everyone is here.' : `${lobby.S ? 'Friends with the game still open rejoin by themselves.' : 'Send this link, and keep this page open.'}${local ? ' On localhost it only works on this computer.' : ''}`));
}
function copyLink() {
  const b = $('#copy'), pick = () => { $('#link').focus(); $('#link').select(); };
  navigator.clipboard?.writeText($('#link').value).then(() => { b.textContent = 'Copied'; setTimeout(() => { b.textContent = 'Copy link'; }, 2000); }, pick) ?? pick();
}
function setSeat(what, i, copy = true) {
  if (what === 'invite' && !signedInFirst()) return;
  if (what === 'sit') { if (guest && visit) { visit.text = 'Sitting down…'; guest.sit(); renderHome(); } return; }
  if (lobby?.S) { if (what === 'bot') handOver(i); return; }
  if (what === 'level') { const s = seats[i]; s.level = LEVELS[(LEVELS.indexOf(s.level) + 1) % 3]; }
  else {
    if (seats[i]?.kind === 'friend') net.release(i);
    seats[i] = what === 'invite' ? { kind: 'friend' } : what === 'bot' ? newBot() : null;
  }
  if (what === 'invite') { if (net) net.add(i); else openRoom(roomCode ||= newRoom(), new Map([[i, {}]])); }
  else if (net && !friends()) { net.close(); net = lobby = null; }
  renderHome(); net?.showTable();
  if (what === 'invite' && copy) copyLink();
}
function begin() {
  step = -1;
  const saved = lobby?.S, t = atTable(), order = t.flatMap((s, i) => s ? [i] : []);
  const G = saved || newGame(order.map(i => ({ name: t[i].name, bot: t[i].kind === 'bot', level: t[i].level, remote: t[i].kind === 'friend' })));
  if (net) { net.begin(saved ? null : order); G.online = { room: net.room, tokens: tokens() }; }
  lobby = null; start(G);
}
$('#join').addEventListener('submit', e => { e.preventDefault(); const room = cleanRoom($('#room').value.split('join=').pop()); if (room) join(room, cleanName(signedIn()?.name), true); });
function learn() {
  const g = newGame([{ name: 'You' }, { name: 'Marnie', bot: true }], { ...tutorialGame, tutorial: true });
  g.ready = true; g.players[0].note = 3; g.players[1].note = 6; g.players[0].food.p++; g.players[1].food.a++;
  step = 0; shown = -1; start(g);
}

/* ---------- input ---------- */
const showMuted = on => { mute(on); $('#mute').textContent = on ? 'Unmute' : 'Mute'; };
showMuted(muted.get());
for (const type of ['click', 'keydown']) document.addEventListener(type, unlock, true);
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || b.disabled) return;
  const d = b.dataset;
  if ('rules' in d) { $('#rules').showModal(); return; }
  if ('close' in d) { b.closest('dialog').close(); return; }
  if ('look' in d) { const i = +d.look; pin = i === (wait || S.over ? viewer : active) ? null : i; render(); return; }
  if ('follow' in d) { pin = null; render(); return; }
  if ('key' in d && wait?.kind === 'ask') return act(d.key || null);
  if (b.id === 'toggleopen') { showOpen = !showOpen; render(); return; }
  if (myTurn()) {
    if ('work' in d) { const a = { do: 'work', zone: +d.work }; if (allowed(a)) act(a); return; }
    if ('card' in d) { picked = picked === +d.card ? null : +d.card; pin = null; render(); $('.pool.can')?.scrollIntoView({ block: 'nearest', behavior: quick ? 'auto' : 'smooth' }); return; }
    if ('pool' in d) { const a = { do: 'settle', id: picked, zone: +d.pool }; if (allowed(a)) act(a); return; }
  }
  if ('past' in d) return review(d.past);
  if ('adopt' in d) {
    b.disabled = true; b.textContent = 'Adding…'; const inAccount = !!b.closest('#account');
    pastGames.adopt(deviceGames).then(() => inAccount ? refreshAccount('Your games are in your account.') : showPast(), e => { console.warn(e); b.disabled = false; b.textContent = 'Couldn’t add them. Try again'; });
    return;
  }
  if ('forget' in d) { // asks once more on the same button
    if (!b.classList.contains('sure')) { b.classList.add('sure'); b.textContent = 'Delete for good'; b.ariaLabel = null; return; }
    const ok = pastGames.remove(d.forget); showPast(ok ? '' : 'This browser would not delete that game.'); $('#modal .pastlist button, #modal [data-close]')?.focus(); showHasPast(); return;
  }
  if ('seat' in d) { const [what, i] = d.seat.split(':'); return setSeat(what, +i); }
  if ('handover' in d) return handOver(+d.handover);
  switch (b.id) {
    case 'begin': return begin();
    case 'copy': return copyLink();
    case 'mute': { const on = b.textContent === 'Mute'; muted.set(on); return showMuted(on); }
    case 'learn': return learn();
    case 'resume': { step = -1; const s = store.get(); if (s?.v !== 1) return renderHome(); oneHere(s); return s.players.some(p => p.remote) ? resumeRoom(s) : start(s); }
    case 'unpick': picked = null; return render();
    case 'next': step = stepNow().last ? -1 : step + 1; return render();
    case 'skip': step = -1; return render();
    case 'past': case 'past-all': showPast(); if (signedIn()) pastGames.sync(); return;
    case 'quit': case 'topast': { const back = past; home(); if (back) showPast(); return; }
    case 'again': return home();
    case 'results': return results();
    case 'print': return window.print();
  }
});
// Reading a card: small cards in the tray, and creatures on the big board and the small shores.
const READABLE = '#tray .card, .creature[data-at], .mcell.full', readable = e => e.target.closest?.(READABLE) ?? null;
const focused = () => { const el = document.activeElement; return el?.matches('.card:focus-visible, .creature:focus-visible') ? el : null; };
document.addEventListener('pointerover', e => { if (e.pointerType === 'mouse') peek(readable(e) ?? focused()); }); // scrolling to a focused creature also moves the page under the mouse
document.documentElement.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') peek(null); });
document.addEventListener('pointerup', e => { // a tap opens it, and the next tap closes it. Things being chosen act at once instead
  if (e.pointerType === 'mouse') return;
  const el = e.target.closest?.('#tray .card:not([data-key]), .creature[data-at]:not([data-key])');
  peek(el && el.dataset.at !== peeked ? el : null, true);
});
document.addEventListener('focusin', () => { if (focused()) peek(focused()); });
document.addEventListener('focusout', e => { if (e.target.matches('.card, .creature') && !$('#peek').classList.contains('held')) peek(null); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') peek(null); });
document.addEventListener('scroll', placePeek, { capture: true, passive: true });
new ResizeObserver(() => document.documentElement.style.setProperty('--tray', $('#tray').getBoundingClientRect().height + 'px')).observe($('#tray'));
$('#rules').innerHTML = rulesHTML;
$('#scene').innerHTML = shoreScene();
const invited = cleanRoom(new URLSearchParams(location.search).get('join'));
const enter = () => { // from an invite link, once signed in: back into a seat this device had, or a look at the table
  const me = invited && location.search && !S && !guest && !lobby && signedIn()?.name;
  if (me) { const had = seatName.get(invited); join(invited, had || me, !!had); }
};
watch(me => { useAccount(me); if (!me && (lobby || visit)) home(); renderHome(); net?.showTable(); enter(); });
useAccount(signedIn());
initAccount({
  extra: adoptHTML, invited: () => !!(invited && location.search),
  flush: async () => { await pastGames.sync?.(); return pastGames.waiting?.() ?? 0; },
  forget: () => { leaving?.clear(); leaving = null; renderHome(); },
});
showBucks();
initPeople({ game: () => S && !past ? 'tideline' : '', playing: () => !!(S || guest || lobby), table: () => lobby && !lobby.S && net ? { game: 'tideline', room: net.room } : null, hint: 'Press “Invite a friend” on an empty seat first, then invite people from here.',
  panel: $('#near'), canOpen: () => !lobby && !visit && !S && seats.includes(null), open: () => setSeat('invite', seats.indexOf(null), false) });
addEventListener('online', () => pastGames.sync?.());
renderHome();
enter();
// Leaving the page by accident would end an online game for everyone.
addEventListener('beforeunload', e => { if (net && S && !S.over) e.preventDefault(); });
