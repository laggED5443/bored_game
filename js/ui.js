import { CARDS, ZONES, FOODS, FAMILIES, WHEN, EFFECTS, effectOf, GOALS, NOTES, CROWDING, POOLS, MOONS, ROUNDS, powerText, goalPrize } from './data.js';
import { newGame, createGame, quote, legal, score, tideZone, current, totalFood, owner, goalPoints, places } from './engine.js';
import { botFor } from './bot.js';
import { hostRoom, joinRoom, newRoom, cleanRoom, cleanName, hideFrom, checkState, checkRequest, checkMoon } from './online.js';
import { art, foodIcon } from './art.js';
import { rulesHTML } from './rules.js';
import { before, after, resetMotion } from './motion.js';
import { STEPS, tutorialGame } from './tutorial.js';

const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const SAVE = 'slack-water-save';
const store = { get() { try { return JSON.parse(localStorage.getItem(SAVE)); } catch { return null; } }, set(S) { try { localStorage.setItem(SAVE, JSON.stringify(S)); } catch { /* storage blocked: play on without saving */ } }, clear() { try { localStorage.removeItem(SAVE); } catch { /* same */ } } };

let S = null, viewer = 0, session = 0;
let active = 0;       // seat whose turn it is: the main board follows it
let pin = null;       // seat this person chose to zoom in on instead
let look = 0;         // seat on the main board, worked out from the two above
let inspect = null;  // face-up card being read
let showOpen = false; // small screens: face-up cards opened by hand
let pulse = null;     // { i, zone } just worked, shown once
let wait = null;      // { kind:'turn'|'ask', req, resolve }
let picked = null;    // card id chosen from hand
let step = -1;        // tutorial step, -1 when off
let shown = -1;       // tutorial step last scrolled to
let flash = null;     // creature whose power just ran
let thinking = null;  // seat of the person being waited for
let net = null, lobby = null;    // set while hosting an online game
let guest = null, notice = '';   // set while playing in someone else's

/* ---------- drawing ---------- */
const costIcons = c => [...c.cost].map(foodIcon).join('');
const costWords = c => [...c.cost].map(k => FOODS[k]).join(', ');
const stepNow = () => STEPS[step];
const allowed = a => step < 0 || !stepNow() || (stepNow().want ? stepNow().want(a) : false);
const myTurn = () => wait?.kind === 'turn';
const choice = key => wait?.kind === 'ask' && wait.req.options.some(o => o.key === key);

const timing = p => `<b class="timing on-${p.when}">${WHEN[p.when]}</b>`;
const effect = p => `<b class="effect"><span class="sr">Effect: </span>${EFFECTS[effectOf(p)]}</b>`;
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
// Small version for the tray. Its details show in the line above the cards.
function slimHTML(id, { cls = '', attrs = '' } = {}) {
  const c = CARDS[id];
  return `<button class="card slim ${cls}" data-info="${id}" ${attrs}><span class="pic">${art(c)}<b class="pts" title="Points">${c.pts}</b></span>
    <span class="name">${c.name}</span><span class="cost"><span class="sr">Costs ${costWords(c)}.</span>${costIcons(c)}</span>
    <span class="homes" title="${c.zones.map(z => ZONES[z].name).join(' or ')}">${[0, 1, 2].map(z => `<i class="${c.zones.includes(z) ? 'z' + z : ''}"></i>`).join('')}</span></button>`;
}
function infoHTML(id) {
  if (id === null) { // nothing being read: remind this person of their secret note
    const me = S.players[viewer];
    return me.note === null ? 'Pick a card to read it.' : `<b>Your secret note:</b> ${NOTES[me.note].text} (now ${NOTES[me.note].score(me)}). <span>Pick a card to read it.</span>`;
  }
  const c = CARDS[id];
  return `<b>${c.name}</b> <span>${FAMILIES[c.fam]}. Lives in the ${c.zones.map(z => ZONES[z].name).join(' or ')}. Costs ${costWords(c)}. Room for ${c.room} young.</span> <span>${timing(c.power)} ${effect(c.power)} ${powerText(c.power)}</span>`;
}
function creatureHTML(c) {
  const d = CARDS[c.id], key = 'c-' + c.id, on = look === viewer && choice(key), tag = on ? 'button' : 'div';
  return `<${tag} data-at="c${c.id}" class="creature ${on ? 'can' : ''} ${flash === c.id ? 'flash' : ''}" ${on ? `data-key="${key}"` : `tabindex="0" role="group" aria-label="${d.name}"`} data-fid="c${c.id}">
    <span class="pic">${art(d)}<b class="pts">${d.pts}</b>${effect(d.power)}</span>
    <span class="body"><span class="name">${d.name}</span><span class="sr">${FAMILIES[d.fam]}.</span>
    <span class="pow">${timing(d.power)} ${powerText(d.power)}</span>
    <span class="brood" aria-label="${c.young} of ${d.room} young${c.shoal ? `, ${c.shoal} tucked` : ''}">${'<i class="full"></i>'.repeat(c.young)}${'<i></i>'.repeat(d.room - c.young)}${c.shoal ? `<em>${c.shoal} tucked</em>` : ''}</span></span></${tag}>`;
}
// Details of a settled creature, shown beside it on hover, tap or keyboard focus.
let peeked = null; // data-at of the creature being read
function peek(el) {
  const box = $('#peek'), id = el && +el.dataset.at.match(/\d+$/)[0];
  const c = el && S?.players.flatMap(p => p.shore.flat()).find(x => x.id === id);
  peeked = c ? el.dataset.at : null; box.hidden = !c;
  if (!c) return;
  const d = CARDS[id];
  box.innerHTML = `<h3>${d.name}</h3><p class="ptype">${FAMILIES[d.fam]}</p>
    <p>${timing(d.power)} ${effect(d.power)}</p><p>${powerText(d.power)}</p>
    <dl><dt>Points</dt><dd>${d.pts}</dd><dt>Young</dt><dd>${c.young} of ${d.room}${c.young >= d.room ? ', full brood' : ''}</dd>
    <dt>Tucked cards</dt><dd>${c.shoal}</dd><dt>Can live in</dt><dd>${d.zones.map(z => ZONES[z].name).join(', ')}</dd><dt>Cost</dt><dd>${costWords(d)}</dd></dl>`;
  placePeek();
}
const peekSpot = () => peeked && document.querySelector(`[data-at="${peeked}"]`);
function placePeek() {
  const el = peekSpot(); if (!el) return;
  const box = $('#peek'), r = el.getBoundingClientRect(), w = box.offsetWidth, h = box.offsetHeight;
  const top = r.top - h - 8 >= 4 ? r.top - h - 8 : r.bottom + 8;
  box.style.left = Math.max(8, Math.min(r.left + r.width / 2 - w / 2, innerWidth - w - 8)) + 'px';
  box.style.top = Math.max(4, Math.min(top, innerHeight - h - 4)) + 'px';
}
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

  $('#zones').innerHTML = ZONES.map((z, zi) => {
    const here = p.shore[zi], y = z.yields[here.length] + (tide === zi ? 1 : 0);
    const workable = mine && myTurn() && allowed({ do: 'work', zone: zi });
    const unit = z.gain === 'cards' && y === 1 ? 'card' : z.gain;
    const q = mine && myTurn() && picked !== null ? quote(S, me, picked, zi) : null;
    const canPool = q?.ok && allowed({ do: 'settle', id: picked, zone: zi });
    return `<section data-at="z${zi}" class="zone ${tide === zi ? 'tidal' : ''}" aria-label="${z.name}">
      <div class="zhead"><h3>${z.name}</h3>
        <button class="btn work" data-work="${zi}" data-fid="w${zi}" ${workable ? '' : 'disabled'}>${z.act}<small>${y} ${unit}${tide === zi ? ' with tide' : ''}</small></button>
        ${choice('zone-' + zi) && mine ? `<button class="btn small" data-key="zone-${zi}">Move here</button>` : tide === zi ? '<span class="tag">Tide is here</span>' : !S.over && tideZone(S, 1) === zi ? '<span class="tag next">Tide next turn</span>' : ''}</div>
      ${tide === zi && !S.over ? `<span class="flow">Tide ${tideZone(S, 1) > tide ? 'going out' : 'coming in'}</span>` : ''}
      ${Array.from({ length: POOLS }, (_, n) => here[n] ? creatureHTML(here[n])
        : n === here.length && canPool ? `<button class="pool can" data-pool="${zi}" data-fid="p${zi}">Settle here<small>${payText(q.pay)}</small></button>`
        : `<div class="pool">${n === here.length && q && !q.ok ? 'Not enough food' : CROWDING[n] ? `${CROWDING[n]} extra food` : ''}${n === here.length && tide === zi && !(q && !q.ok) ? '<span class="less">Tide: 1 less food</span>' : ''}</div>`).join('')}
    </section>`;
  }).join('');

  const drawing = S.open.some(id => choice('open-' + id)) || choice('deck'), foraging = Object.keys(FOODS).some(k => choice('drift-' + k));
  $('#tray').className = `${drawing ? 'drawing' : ''} ${showOpen ? 'showopen' : ''}`;
  if (inspect !== null && !S.open.includes(inspect)) inspect = null;
  $('#cardinfo').innerHTML = infoHTML(picked ?? inspect);
  $('#strand').innerHTML = `<h3>Driftline</h3><div class="slots" data-at="drift">${S.drift.map(k => choice('drift-' + k) ? `<button data-at="drift-${k}" class="tok can" data-key="drift-${k}" aria-label="Take ${FOODS[k]}">${foodIcon(k)}</button>` : `<span data-at="drift-${k}" class="tok" title="${FOODS[k]}">${foodIcon(k)}</span>`).join('')}${'<span class="gap"></span>'.repeat(Math.max(0, 6 - S.drift.length))}</div>
    <span class="says">${foraging ? '<b>Take your food here.</b>' : 'Forage takes food from here.'} ${S.drift.length} of 6 left.</span>`;
  $('#strand').classList.toggle('foraging', foraging);
  $('#market').innerHTML = `<div class="open"><h3>${drawing ? 'Take a card' : 'Face-up cards'}</h3><div class="row">${S.open.map(id => choice('open-' + id) ? cardHTML(id, { tag: 'button', cls: 'can', attrs: `data-at="o${id}" data-key="open-${id}"` })
      : slimHTML(id, { cls: inspect === id ? 'read' : '', attrs: `data-at="o${id}" data-inspect="${id}" data-fid="o${id}" aria-pressed="${inspect === id}"` })).join('')}
    ${choice('deck') ? `<button data-at="deck" class="deck can" data-key="deck">Deck<small>${S.deck.length} left</small></button>` : `<div data-at="deck" class="deck">Deck<small>${S.deck.length} left</small></div>`}</div></div>`;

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
  $('#players').innerHTML = `<h3>Everyone’s shore</h3><div class="minis">${S.players.map(miniHTML).join('')}</div>`;
  $('#goals').innerHTML = `<h3>Moon goals</h3><ol>${S.goals.map((g, m) => `<li class="${m === S.moon ? 'on' : m < S.moon ? 'past' : ''}"><span>Moon ${m + 1}${m < S.moon ? ', finished' : m === S.moon ? ', now' : ''}</span><b>${GOALS[g].name}</b>${m < S.moon ? standings(m) : `<small>${goalPrize(m)[0]} points for most, ${goalPrize(m)[1]} for second</small>`}</li>`).join('')}</ol>`;
  $('#log').innerHTML = `<h3>What happened</h3><ul>${S.log.slice(-9).reverse().map(l => `<li>${esc(l)}</li>`).join('')}</ul>`;
  renderPrompt(); renderCoach();
  after(S, at, { look, viewer, flash, pulse }); pulse = null;
  if (peeked) peek(peekSpot());
  if (focus) document.querySelector(`[data-fid="${focus}"]`)?.focus({ preventScroll: true });
}
const ORD = ['1st', '2nd', '3rd'];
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
  const s = score(q), total = i === viewer || S.over ? s.total : s.total - s.note, turn = !S.over && i === active;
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
  if (S.over) h = '<b>The game is over.</b> <button class="btn small" id="results">See final scores</button>';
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
  const s = S.players.map(p => ({ p, ...score(p) })).sort((a, b) => b.total - a.total || totalFood(b.p) - totalFood(a.p));
  const tie = s[1].total === s[0].total && totalFood(s[1].p) === totalFood(s[0].p);
  modal(`<h2>${tie ? 'A shared shore: it’s a tie' : `${esc(s[0].p.name)} ${s[0].p.name === 'You' ? 'win' : 'wins'}`}</h2>
    <table><thead><tr><td></td>${s.map(x => `<th scope="col">${esc(x.p.name)}</th>`).join('')}</tr></thead><tbody>
    ${[['Creatures', 'creatures'], ['Young', 'young'], ['Tucked cards', 'tucked'], ['Moon goals', 'goals'], ['Secret note', 'note'], ['Total', 'total']].map(([l, k]) => `<tr class="${k}"><th scope="row">${l}</th>${s.map(x => `<td>${x[k]}</td>`).join('')}</tr>`).join('')}</tbody></table>
    <p>${s.map(x => `${esc(x.p.name)}: ${NOTES[x.p.note].name}`).join('. ')}.</p>
    <p><button class="btn main" id="again">New game</button> <button class="btn" data-close>Look at the shores</button></p>`, { closable: true });
}

/* ---------- running a game ---------- */
const sleep = ms => new Promise(r => setTimeout(r, ms));
const quick = matchMedia('(prefers-reduced-motion: reduce)').matches;
const isLocal = p => !p.bot && !p.remote;
const openGame = () => { $('#home').hidden = true; $('#game').hidden = false; window.scrollTo(0, 0); render(); };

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
  let seen = S.players.filter(isLocal).length > 1 ? -1 : viewer;
  const live = v => mine === session ? v : new Promise(() => {}); // a left game simply stops
  async function toSeat(i) {
    if (seen !== i) {
      S.over || await pressed(`<h2>Pass to ${esc(S.players[i].name)}</h2><p>Their hand shows when you continue.</p><button class="btn main" data-v="1">I’m ${esc(S.players[i].name)}</button>`, 'button');
      seen = viewer = i; pin = null;
    }
  }
  const wants = (kind, req) => new Promise(resolve => { wait = { kind, req, resolve }; if (kind === 'ask') pin = null; render(); if (req?.type === 'food') $('#strand').scrollIntoView({ block: 'nearest' }); });
  const human = {
    async turn(_, i) { await toSeat(i); return live(await wants('turn')); },
    async ask(_, i, req) {
      await toSeat(i);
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
    save: s => { if (mine === session && !s.tutorial) s.over ? store.clear() : store.set(s); },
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
function home() {
  session++; net?.close(); net = null; guest?.close(); guest = null; notice = ''; lobby = null;
  if (location.search) history.replaceState(null, '', location.pathname);
  S = null; wait = null; thinking = null; step = -1; pin = null; resetMotion(); renderHome();
  $('#modal').close(); $('#game').hidden = true; $('#home').hidden = false; $('#coach').hidden = true;
}

/* ---------- online: hosting ---------- */
const canHandOver = seat => `<button class="btn small" data-handover="${seat}">Let the computer play</button>`;
function openLobby(state) {
  const room = state.online?.room || newRoom(), was = state.online?.tokens || {};
  const seats = new Map(state.players.flatMap((p, i) => p.remote ? [[i, { name: p.name, token: was[i] || null }]] : []));
  lobby = { S: state, returning: !!state.online, status: 'connecting' };
  net = hostRoom({ room, seats,
    onStatus: (s, why) => { if (lobby) { lobby.status = s; lobby.why = why; renderLobby(); } },
    onChange: seat => {
      const s = net.seats.get(seat), G = lobby ? lobby.S : S;
      if (!s || !G) return;
      if (lobby) {
        if (s.token && !lobby.returning) G.players[seat].name = unique(G.players, seat, s.name);
        renderLobby();
      } else { net.send(seat, { t: 'state', S: hideFrom(S, seat), flash, thinking, active, pulse }); render(); }
      G.online = { room, tokens: Object.fromEntries([...net.seats].map(([i, x]) => [i, x.token])) };
    } });
  renderLobby();
}
function unique(players, seat, name) {
  if (name === 'You') name = 'Guest';
  let out = name; for (let n = 2; players.some((p, i) => i !== seat && p.name === out); n++) out = `${name} ${n}`;
  return out;
}
function renderLobby() {
  const link = `${location.origin}${location.pathname}?join=${net.room}`, all = [...net.seats.keys()].every(net.here);
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  modal(`<h2>${lobby.returning ? 'Bring everyone back' : 'Invite your friends'}</h2>
    <p>Send this link. ${lobby.returning ? 'Anyone who still has the game open rejoins by themselves.' : 'It works for as long as this page stays open.'}</p>
    <div class="invite"><input readonly aria-label="Invite link" value="${esc(link)}" id="link"><button class="btn" id="copy">Copy link</button></div>
    ${local ? '<p><small>You are on localhost, so this link only opens on this computer. It will work anywhere once the game is on the web.</small></p>' : ''}
    <ul class="seats">${lobby.S.players.map((p, i) => `<li>${p.remote && !lobby.returning && !net.here(i) ? `Player ${i + 1}` : `<b>${esc(p.name)}</b>`}: ${p.bot ? 'computer' : !p.remote ? 'here with you' : net.here(i) ? 'connected' : `waiting ${canHandOver(i)}`}</li>`).join('')}</ul>
    <p role="status">${{ connecting: 'Opening the room…', open: all ? 'Everyone is here.' : 'The room is open.', offline: 'Can’t reach the matchmaking service. Trying again…', failed: esc(lobby.why || '') }[lobby.status]}</p>
    <p><button class="btn main" id="begin" ${all ? '' : 'disabled'}>${lobby.returning ? 'Carry on' : 'Start game'}</button> <button class="btn" id="again">Cancel</button></p>`);
}
function handOver(seat) {
  const G = lobby ? lobby.S : S, p = G.players[seat];
  p.remote = false; p.bot = true; p.level = 'medium';
  net.release(seat);
  if (lobby) { if (!lobby.returning) p.name = unique(G.players, seat, 'Marnie'); renderLobby(); } else render();
}

/* ---------- online: joining ---------- */
function join(room, name) {
  const mine = ++session; step = -1; S = null; wait = null;
  const waiting = text => modal(`<h2>Joining the game</h2><p role="status">${text}</p><button class="btn" id="again">Leave</button>`);
  const ended = text => { wait = null; modal(`<h2>${text}</h2><button class="btn main" id="again">Go home</button>`); };
  waiting('Connecting…');
  guest = joinRoom({ room, name,
    onStatus(s, why) {
      if (mine !== session || S?.over) return;
      const text = { noroom: 'The host isn’t there right now. Trying again…', lost: 'Connection lost. Trying again…', failed: esc(why || '') }[s];
      if (S) { notice = text; wait = null; $('#modal').close(); render(); } else waiting(text);
    },
    onMessage(m) {
      if (mine !== session) return;
      try {
        if (m.t === 'welcome') { notice = ''; if (!S) waiting('You’re in. The game starts when the host is ready.'); }
        else if (m.t === 'state') {
          const first = !S; let was = S?.over; S = checkState(m.S);
          flash = Number.isInteger(m.flash) ? m.flash : null; thinking = Number.isInteger(m.thinking) && S.players[m.thinking] ? m.thinking : null;
          viewer = m.S.you; if (!Number.isInteger(viewer) || !S.players[viewer] || S.players[viewer].hand.includes(-1) && !S.over) throw new Error('Bad message from host');
          if (first) { pin = null; resetMotion(); }
          const turn = Number.isInteger(m.active) && S.players[m.active] ? m.active : viewer;
          if (turn !== active) setActive(turn);
          pulse = m.pulse && S.players[m.pulse.i] && ZONES[m.pulse.zone] ? { i: Number(m.pulse.i), zone: Number(m.pulse.zone) } : null;
          if (first) { $('#modal').close(); openGame(); }
          if (!S.players[viewer].hand.includes(picked)) picked = null;
          render(); if (S.over && !was) { pin = null; wait = null; render(); results(); }
        } else if (!S) return;
        else if (m.t === 'moon') modal(moonHTML(checkMoon(m.m, S.players.length), Number(m.moon) || 1, '<button class="btn main" data-close>Keep playing</button>'), { closable: true });
        else if (m.t === 'turn') { wait = { kind: 'turn', resolve: v => guest.answer(m.n, v) }; render(); }
        else if (m.t === 'ask') {
          const req = checkRequest(m.req);
          if (req.type === 'note' || req.type === 'start') pressed(pickHTML(req, S.players[viewer].hand), '.picks button').then(v => guest?.answer(m.n, v));
          else { wait = { kind: 'ask', req, resolve: v => guest.answer(m.n, v) }; pin = null; render(); if (req.type === 'food') $('#strand').scrollIntoView({ block: 'nearest' }); }
        }
        if (m.t === 'ended' && !S?.over) { notice = 'The host left. You’ll rejoin if they come back.'; wait = null; $('#modal').close(); S ? render() : waiting(notice); }
      } catch (e) { console.error(e); guest.close(); ended('This game sent something that doesn’t make sense'); }
      if (m.t === 'full') ended('This game is already full');
      if (m.t === 'elsewhere') ended('You opened this game in another tab');
      if (m.t === 'replaced') ended('The computer took over your seat');
    } });
}
function act(v) { const w = wait; wait = null; picked = null; renderPrompt(); w.resolve(v); }

/* ---------- home screen ---------- */
const KINDS = { human: 'A person here', online: 'A friend online', easy: 'Computer, easy', medium: 'Computer, medium', hard: 'Computer, hard', off: 'Nobody' };
let seats = [{ name: 'You', kind: 'human' }, { name: 'Marnie', kind: 'medium' }, { name: 'Pike', kind: 'off' }];
function renderHome() {
  $('#resume').hidden = !store.get();
  $('#seats').innerHTML = seats.map((s, i) => `<div class="seat"><label>Player ${i + 1}<input maxlength="14" data-name="${i}" ${s.kind === 'online' ? 'disabled value="Chosen by friend"' : `value="${esc(s.name)}"`}></label>
    <label>Played by<select data-kind="${i}">${Object.entries(KINDS).filter(([v]) => (v !== 'off' || i === 2) && (v !== 'online' || i)).map(([v, l]) => `<option value="${v}" ${s.kind === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label></div>`).join('');
}
$('#seats').addEventListener('input', e => { const { name, kind } = e.target.dataset; if (name) seats[name].name = e.target.value; if (kind) { seats[kind].kind = e.target.value; renderHome(); $(`[data-kind="${kind}"]`).focus(); } });
$('#setup').addEventListener('submit', e => {
  e.preventDefault(); step = -1;
  const online = seats.some(s => s.kind === 'online');
  const G = newGame(seats.filter(s => s.kind !== 'off').map((s, i) => ({
    name: s.kind === 'online' ? `Player ${i + 1}` : online && s.name.trim() === 'You' ? 'Host' : s.name.trim() || `Player ${i + 1}`,
    bot: ['easy', 'medium', 'hard'].includes(s.kind), level: s.kind, remote: s.kind === 'online',
  })));
  online ? openLobby(G) : start(G);
});
$('#join').addEventListener('submit', e => { e.preventDefault(); const room = cleanRoom($('#room').value.split('join=').pop()); if (room) join(room, cleanName($('#who').value)); });
function learn() {
  const g = newGame([{ name: 'You' }, { name: 'Marnie', bot: true }], { ...tutorialGame, tutorial: true });
  g.ready = true; g.players[0].note = 3; g.players[1].note = 6; g.players[0].food.p++; g.players[1].food.a++;
  step = 0; shown = -1; start(g);
}

/* ---------- input ---------- */
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || b.disabled) return;
  const d = b.dataset;
  if ('rules' in d) { $('#rules').showModal(); return; }
  if ('close' in d) { b.closest('dialog').close(); return; }
  if ('look' in d) { const i = +d.look; pin = i === (wait || S.over ? viewer : active) ? null : i; render(); return; }
  if ('follow' in d) { pin = null; render(); return; }
  if ('key' in d && wait?.kind === 'ask') return act(d.key || null);
  if ('inspect' in d) { inspect = inspect === +d.inspect ? null : +d.inspect; picked = null; render(); return; }
  if (b.id === 'toggleopen') { showOpen = !showOpen; render(); return; }
  if ('card' in d && !myTurn()) { $('#cardinfo').innerHTML = infoHTML(+d.card); return; } // readable at any time
  if (myTurn()) {
    if ('work' in d) { const a = { do: 'work', zone: +d.work }; if (allowed(a)) act(a); return; }
    if ('card' in d) { picked = picked === +d.card ? null : +d.card; inspect = null; pin = null; render(); $('.pool.can')?.scrollIntoView({ block: 'nearest', behavior: quick ? 'auto' : 'smooth' }); return; }
    if ('pool' in d) { const a = { do: 'settle', id: picked, zone: +d.pool }; if (allowed(a)) act(a); return; }
  }
  if ('handover' in d) return handOver(+d.handover);
  switch (b.id) {
    case 'begin': { const G = lobby.S; lobby = null; $('#modal').close(); return start(G); }
    case 'copy': navigator.clipboard?.writeText($('#link').value).then(() => { b.textContent = 'Copied'; }, () => $('#link').select()) ?? $('#link').select(); return;
    case 'learn': return learn();
    case 'resume': { step = -1; const s = store.get(); if (s?.v !== 1) return renderHome(); return s.players.some(p => p.remote) ? openLobby(s) : start(s); }
    case 'unpick': picked = null; return render();
    case 'next': step = stepNow().last ? -1 : step + 1; return render();
    case 'skip': step = -1; return render();
    case 'quit': case 'again': return home();
    case 'results': return results();
    case 'print': return window.print();
  }
});
// Pointing at or tabbing to a small card reads it out above the tray.
const readCard = e => { const c = e.target.closest?.('[data-info]'); if (S && $('#cardinfo')) $('#cardinfo').innerHTML = infoHTML(c ? +c.dataset.info : picked ?? inspect); };
$('#tray').addEventListener('pointerover', e => { if (e.pointerType === 'mouse') readCard(e); });
$('#tray').addEventListener('pointerleave', () => { if (S) $('#cardinfo').innerHTML = infoHTML(picked ?? inspect); });
$('#tray').addEventListener('focusin', readCard);
// Settled creatures, on the big board and the small shores.
const settled = e => e.target.closest?.('.creature, .mcell.full') ?? null;
document.addEventListener('pointerover', e => { if (e.pointerType === 'mouse') peek(settled(e) ?? document.querySelector('.creature:focus-visible')); }); // scrolling to a focused creature also moves the page under the mouse
document.documentElement.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') peek(null); });
document.addEventListener('pointerup', e => { if (e.pointerType !== 'mouse') peek(e.target.closest?.('.creature:not([data-key])') ?? null); });
document.addEventListener('focusin', e => { if (e.target.matches('.creature:focus-visible')) peek(e.target); });
document.addEventListener('focusout', e => { if (e.target.matches('.creature')) peek(null); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') peek(null); });
document.addEventListener('scroll', placePeek, { capture: true, passive: true });
new ResizeObserver(() => document.documentElement.style.setProperty('--tray', $('#tray').offsetHeight + 'px')).observe($('#tray'));
$('#rules').innerHTML = rulesHTML;
renderHome();
const invited = cleanRoom(new URLSearchParams(location.search).get('join'));
if (invited) { $('#room').value = invited; $('#join h2').textContent = 'You’re invited to a game'; $('#who').focus(); }
// Leaving the page by accident would end an online game for everyone.
addEventListener('beforeunload', e => { if (net && S && !S.over) e.preventDefault(); });
