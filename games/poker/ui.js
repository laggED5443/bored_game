// The poker page: the lobby, hosting or joining a table, drawing it, and keeping chips level with the wallet.
// Everyone draws from view(): the host from its own table, guests from what the host sends.
import { initSite, $, esc, draw, toast, gamePlayed } from '../../js/site.js';
import { initPeople } from '../../js/people-ui.js';
import { current, watch } from '../../js/account.js';
import { signedInFirst } from '../../js/account-ui.js';
import { wallet, watchWallet, walletProblem, money } from '../../js/wallet.js';
import { cardHTML, suitMark, SUITS } from '../../js/cards.js';
import { chips } from '../../js/chips.js';
import { hostRoom, joinRoom, newRoom, cleanRoom, cleanName } from '../../js/rooms.js';
import { SEATS, STAKES, newTable, options, holding, playing } from './engine.js';
import { PREFIX, view, checkView, checkSay } from './online.js';
import { runTable, CLOCK } from './host.js';
import { rackArt, ROOM, TABLE } from './racks.js';
import { changes, timed, heard } from './effects.js';
import { before, move, clear } from './motion.js';
import { unlock, mute, cut, play as sound } from './sound.js';
import { practiceTable, practiceDeck, practiceMove, coach } from './tutorial.js';

const SAVE = 'rack-poker-table-', MUTED = 'rack-poker-muted';
const muted = { get() { try { return !!localStorage.getItem(MUTED); } catch { return false; } }, set(on) { try { if (on) localStorage.setItem(MUTED, '1'); else localStorage.removeItem(MUTED); } catch { /* storage blocked: lasts until the page closes */ } } };
const store = { key: () => SAVE + current()?.uid, get() { try { return JSON.parse(localStorage.getItem(this.key())); } catch { return null; } }, set(v) { try { localStorage.setItem(this.key(), JSON.stringify(v)); } catch { /* storage blocked: a reload ends the table */ } }, clear() { try { localStorage.removeItem(this.key()); } catch { /* same */ } } };
const forgetSeat = room => { try { localStorage.removeItem(`${PREFIX}seat-${room}`); } catch { /* storage blocked */ } };
const askedRoom = () => cleanRoom(new URLSearchParams(location.search).get('join'));

let mode = null;       // null in the lobby, or 'host', 'guest', 'learn'
let V = null;          // what this person may see of the table
let T = null, net = null, room = '', status = ''; // T: the running table, for the host and the practice hand
let guest = null, lost = ''; // lost: why the host can't be heard, if so
let stack = null;      // this person's chips, last known. null while they have no seat
let busy = false, problem = '', stake = 1;
let counted = 0;
let drawn = null, hurry; // drawn: the table as last drawn. hurry: the timer for the sound when your time runs short
let gone = 0;          // goes up on leaving, so late replies are ignored

/* ---------- chips and the wallet ---------- */
// While seated, the wallet holds the same number of chips as the seat, in case this page closes. Only the newest number matters.
let want = null, sending = false;
async function keepLevel(amount) {
  want = { room, amount }; if (sending) return; sending = true;
  while (want) {
    const w = want; want = null;
    try { await wallet.hold(w.room, w.amount); }
    catch (e) { console.warn(e); if (e.code === 'held') { want = null; if (w.room === room && stack !== null) evicted(); } else if (!want) { await new Promise(r => setTimeout(r, 3000)); want ??= w.room === room && stack !== null ? { room, amount: stack } : null; } }
  }
  sending = false;
}
// The seat's chips went home from somewhere else, such as another tab.
function evicted() { stack = null; end('Your chips at this table were already taken home from somewhere else'); }
async function takeHome(at, amount) { // keeps trying: the chips stay held in the account until it works
  want = null;
  try { await wallet.settle('poker', at, amount); return true; }
  catch (e) { console.warn(e); problem = `Your ${money(amount)} chips aren’t back in your balance yet. ${walletProblem(e)}`; return false; }
}
// Called with every new view.
function seeView() {
  const me = V.you === null ? null : V.players[V.you], mine = me && !me.gone ? me : null;
  if (mode === 'learn') return;
  if (mine) { if (stack !== mine.stack) { stack = mine.stack; keepLevel(stack); } }
  else if (V.you === null && stack !== null && !busy) { const had = stack; stack = null; takeHome(room, had).then(paint); if (!had) toast('You’re out of chips'); else toast(`You left the table with ${money(had)}`); }
  if (V.street === 'show' && V.hand !== counted && mine?.cards.length) { counted = V.hand; gamePlayed(); }
}

/* ---------- hosting ---------- */
const tokens = () => [...net.seats].flatMap(([i, s]) => s.token ? [[i, { name: s.name, token: s.token }]] : []);
const save = () => { if (mode === 'host' && net) store.set({ v: 1, room, S: T.S, seats: tokens(), me: myName, hosting: hostSeat, going: T.going() }); };
let hostSeat = false, myName = '';
const viewFor = you => view(T.S, you, { left: T.left(), going: T.going(), closing: T.closing(), here: i => i === 0 || !!net?.here(i) });
function host(saved = null) {
  if (!signedInFirst()) return;
  const mine = ++gone; mode = 'host'; lost = ''; room = saved?.room ?? newRoom(); status = 'connecting'; counted = saved?.S.hand ?? 0;
  hostSeat = saved ? saved.hosting : true; myName = saved?.me ?? cleanName(current().name);
  const S = saved?.S ?? newTable(STAKES[stake]), seats = new Map(Array.from({ length: SEATS - 1 }, (_, i) => [i + 1, {}])); for (const [i, s] of saved?.seats ?? []) seats.set(i, s);
  const live = f => (...a) => { if (mine === gone) f(...a); };
  T = runTable({ S, present: i => i === 0 || !!net?.here(i),
    waiting: () => [...(hostSeat ? [[0, myName]] : []), ...[...net.seats].flatMap(([i, s]) => s.token ? [[i, s.name]] : [])],
    onChange: live(() => { V = viewFor(hostSeat ? 0 : null); seeView(); save(); net.showTable(); paint(); }),
    onBust: live(i => { if (i) net.vacate(i); else hostSeat = false; }),
    onEnd: live(async () => { const had = stack, at = room; stack = null; net.close(); net = null; store.clear(); if (had !== null) await takeHome(at, had); home(had === null ? '' : `You took ${money(had)} home`); }) });
  net = hostRoom({ prefix: PREFIX, room, seats, table: viewFor,
    onStatus: live((s, why) => { const first = s === 'open' && status !== 'open'; status = s; problem = s === 'failed' ? why : ''; if (first && saved?.going && !T.going()) T.start(); paint(); }),
    onChange: live(i => { const s = net.seats.get(i), p = T.S.players[i]; if (!s?.token && p && !p.gone) T.leave(i); else T.refresh(); }),
    onSay: live((i, raw) => { const v = checkSay(raw); if (!v) return; if (v.t === 'out') T.sitOut(i, v.out); else if (v.hand === T.S.hand && v.street === T.S.street) T.play(i, v); }) });
  T.refresh();
}
async function openTable() {
  if (!signedInFirst()) return;
  if (busy) return; busy = true; problem = ''; paint(); const s = STAKES[stake], at = newRoom();
  try { await wallet.stake('poker', at, s.buyin); } catch (e) { console.warn(e); problem = walletProblem(e); busy = false; return paint(); }
  busy = false; host({ room: at, S: newTable(s), seats: [], hosting: true, going: false });
}
// A seat for someone watching: the host after going bust, or a guest.
async function sit() {
  if (busy) return; busy = true; problem = ''; paint(); const mine = gone;
  try { await wallet.stake('poker', room, V.buyin); } catch (e) { console.warn(e); problem = walletProblem(e); busy = false; return paint(); }
  if (mine !== gone) { busy = false; return; }
  stack = V.buyin;
  if (mode === 'host') { busy = false; hostSeat = true; T.refresh(); } else guest.sit(); // busy until the host answers
  paint();
}

/* ---------- joining ---------- */
async function join(at) {
  if (!signedInFirst()) return;
  const mine = ++gone; mode = 'guest'; room = at; V = null; stack = null; lost = 'Finding the table…'; problem = ''; busy = false; counted = 0; paint();
  history.replaceState(null, '', `${location.pathname}?join=${at}`);
  try { await wallet.open(); } catch (e) { console.warn(e); if (mine === gone) { home(); problem = walletProblem(e); paint(); } return; }
  if (mine !== gone) return;
  const held = wallet.state.poker?.id === at ? wallet.state.poker.amount : null; stack = held;
  if (held === null) forgetSeat(at); // no chips there any more, so no old seat to go back to
  guest = joinRoom({ prefix: PREFIX, room: at, name: cleanName(current()?.name), sit: false, reseat: false,
    onStatus(s, why) { if (mine !== gone) return; lost = { noroom: 'The host isn’t there right now. Trying again…', lost: 'Connection lost. Trying again…', failed: why || '' }[s]; paint(); },
    async onMessage(m) {
      if (mine !== gone) return;
      try {
        if (m.t === 'table') {
          const v = checkView(m); lost = ''; if (busy && v.you !== null) busy = false;
          V = v; if (v.you !== null && stack === null) { guest.leave(); forgetSeat(room); return end('Your chips at this table were already taken home'); }
          seeView(); paint();
        } else if (m.t === 'welcome') busy = false;
        else if (m.t === 'elsewhere') { stack = null; end('You opened this table in another tab'); }
        else if (m.t === 'full' || m.t === 'ended' || m.t === 'replaced') {
          const had = stack; stack = null; forgetSeat(room); if (had !== null) await takeHome(at, had);
          if (mine === gone) end(m.t === 'full' ? 'Every seat was taken' : 'The host closed the table', had ? `${money(had)} Quantabucks went back to your balance.` : '');
        }
      } catch (e) { console.error(e); if (mine === gone) { guest.close(); end('This table sent something that doesn’t make sense', stack ? 'Your chips are safe. Take them home from the lobby.' : ''); } }
    } });
}

/* ---------- leaving ---------- */
function home(said = '') {
  gone++; T?.stop(); guest?.close(); mode = null; T = net = guest = V = null; stack = null; lost = problem = ''; busy = false; want = null; room = '';
  if (location.search) history.replaceState(null, '', location.pathname);
  if (said) toast(said); paint();
}
function end(title, text = '') { home(); modal(`<h2>${esc(title)}</h2>${text ? `<p>${esc(text)}</p>` : ''}<p><button class="btn main" data-close>Back to the lobby</button></p>`); }
function modal(html) { const m = $('#modal'); m.innerHTML = html; if (!m.open) m.showModal(); }
const inPlay = () => V && playing(V) && V.players[V.you]?.cards.length > 0 && !V.players[V.you].folded;
function askLeave() {
  if (mode === 'learn') return home();
  const others = mode === 'host' && V?.players.some((p, i) => p && i), lose = inPlay() && V.players[V.you].put && !lost;
  if (!lose && !others) return leave();
  modal(`<h2>${mode === 'host' ? 'Close this table?' : 'Leave this table?'}</h2>${lose ? `<p>You’re in a hand. Leaving folds it, and the ${money(V.players[V.you].put)} you’ve put in stays in the pot.</p>` : ''}${others ? '<p>The table runs on your device, so it closes for everyone once this hand is over. Everyone keeps their chips.</p>' : ''}
    <p><button class="btn main" id="leave-sure">${mode === 'host' ? 'Close table' : 'Leave table'}</button> <button class="btn" data-close>Stay</button></p>`);
}
async function leave() {
  if ($('#modal').open) $('#modal').close();
  if (mode === 'host') { T.close(); if (T && playing(T.S)) T.leave(0); return; } // onEnd does the rest
  const me = V?.players[V.you], had = stack === null ? null : lost && V && playing(V) && me ? stack + me.put : stack, at = room; // a hand the host abandoned is void
  stack = null; want = null; guest?.leave(); forgetSeat(at); gone++;
  if (had !== null && !await takeHome(at, had)) { const p = problem; home(); problem = p; return paint(); }
  home(had ? `You took ${money(had)} home` : '');
}

/* ---------- practice ---------- */
function learn() {
  const mine = ++gone; mode = 'learn'; const S = practiceTable(); problem = lost = '';
  T = runTable({ S, auto: practiceMove(S), deck: practiceDeck, clock: 3_600_000, onChange: () => { if (mine !== gone) return; V = view(S, 0, { going: true }); if (S.street === 'show') T.stop(); paint(); } });
  T.refresh(); T.start(); // the empty table first, so the deal can be seen
}

/* ---------- drawing ---------- */
const note = (title, html) => `<div class="note"><h2>${title}</h2>${html}</div>`;
const UNITS = [2, 5, 10]; // how full each cabinet is
function rackHTML(s, i, short) {
  return `<div class="rack"><input type="radio" name="stake" value="${i}" aria-label="${money(s.buyin)} to sit down, blinds ${money(s.blind / 2)} and ${money(s.blind)}" ${short ? 'disabled' : ''}>
    <div class="body"><p class="plate"><b>${money(s.buyin)}</b><span>to sit down</span><span>Blinds ${money(s.blind / 2)} and ${money(s.blind)}</span></p><div class="inside">${rackArt(UNITS[i])}<i class="door"></i></div>
    <div class="foot">${short ? '<span>You don’t have enough</span>' : `<button class="btn main" data-open="${i}" ${busy ? 'disabled' : ''}>Open a table</button>`}</div></div></div>`;
}
function lobbyHTML() {
  const w = wallet.state, saved = w && store.get(), held = w?.poker, problems = problem ? `<p class="problem" role="alert">${esc(problem)}</p>` : '';
  if (!current()?.name) return note('Rack Poker', '<p>Sign in to play with other people. You can play a practice hand without an account.</p><p><button class="btn main" data-sign-in>Sign in</button><button class="btn" id="practise">Practice hand</button></p>');
  if (!w) return note(problem ? 'Your Quantabucks didn’t load' : 'Getting your Quantabucks…', `${problems}${problem ? '<p><button class="btn main" id="reopen">Try again</button></p>' : ''}`);
  if (saved?.v === 1 && (held?.id === saved.room || !saved.hosting && !held)) return note('Your table is still open', `${problems}<p>${saved.hosting ? `You have ${money(held.amount)} chips on it. ` : ''}Friends who still have the page open come back by themselves.</p><p><button class="btn main" id="resume">Go back to it</button><button class="btn" id="discard">Close it${saved.hosting ? ' and take my chips' : ''}</button></p>`);
  if (held) return note('You left chips on a table', `${problems}<p>${money(held.amount)} chips are still at your last table.</p><p><button class="btn main" id="rejoin">Go back to it</button><button class="btn" id="cash">Take them home</button></p>`);
  return `${problems}${STAKES[0].buyin > w.balance ? '<p class="poor">You need 20,000 Quantabucks for the smallest table. Finish any game on the site to collect today’s 100,000, if you haven’t yet.</p>' : ''}
    <fieldset class="racks"><legend class="sr">Choose the stakes</legend>${STAKES.map((s, i) => rackHTML(s, i, s.buyin > w.balance)).join('')}</fieldset>
    <form class="orjoin" id="join"><label for="room">Have a link or code?</label><input id="room" required autocomplete="off" autocapitalize="none" spellcheck="false"><button class="btn" type="submit">Join</button></form>`;
}
// The chosen rack is set here and not in the HTML: choosing another must not redraw the lobby, or its door couldn't swing.
function paintLobby() {
  draw($('#lobby'), ROOM + (mode === 'guest' ? note('Joining a table', `<p role="status">${esc(lost)}</p>`) : lobbyHTML()));
  const open = [...document.querySelectorAll('#lobby [name=stake]:enabled')], pick = open.find(r => Number(r.value) === stake) ?? open.at(-1);
  if (pick) pick.checked = true;
}
const winOf = i => V.wins.find(w => w.i === i), winCards = () => new Set(V.wins.flatMap(w => w.cards));
const pairHTML = (p, i, small) => { const win = winCards(); return p.cards.map(c => cardHTML(c, `${small ? 'small' : ''} ${V.shown && winOf(i) && win.has(c) ? 'glow' : ''}`)).join('') + (playing(V) && p.did === 'All in' && !p.folded ? '<span class="plaque">All in!</span>' : ''); };
const betHTML = (p, i) => { const w = winOf(i), n = w ? w.amount : p.bet; return n ? `${chips(n)}<span>${w ? '+' : ''}${money(n)}</span>` : ''; };
const button = i => V.button === i ? '<span class="btnmark" title="Dealer button">D</span>' : '';
const state = (p, i) => winOf(i) ? `Wins ${money(winOf(i).amount)}` : p.gone ? 'Left' : !p.here && mode !== 'learn' ? 'Lost connection' : p.out ? 'Sitting out' : V.shown && !p.folded && p.cards.length ? holding(p.cards, V.board) : p.did || (V.turn === i ? 'Thinking…' : '');
// Each part of a seat is drawn on its own, so one person's move doesn't cut short another's animation.
function paintSeats(around) {
  const ul = $('#seats'), key = around.map(i => V.players[i] ? i : mode === 'learn' ? '' : `${i}-`).join();
  if (ul.dataset.at !== key) { ul.dataset.at = key; ul.innerHTML = around.map(i => V.players[i] ? `<li data-seat="${i}"><div class="cab"><div class="name"></div><div class="two"></div><div class="did"></div></div><div class="in"></div></li>` : mode === 'learn' ? '' : '<li class="free">Open seat</li>').join(''); }
  for (const i of around) {
    const p = V.players[i]; if (!p) continue;
    const li = ul.querySelector(`[data-seat="${i}"]`), part = c => li.querySelector(c);
    const kick = mode === 'host' && i && !p.gone && (!p.here || p.out) ? `<button class="btn small" data-kick="${i}">Remove</button>` : '';
    part('.cab').className = `cab ${V.turn === i ? 'turn' : ''} ${p.folded ? 'fold' : ''} ${winOf(i) ? 'won' : ''} ${p.out || p.gone || !p.here && mode !== 'learn' ? 'off' : ''}`;
    draw(part('.name'), `<b title="${esc(p.name)}">${esc(p.name)}</b><span class="stack">${money(p.stack)}</span>${button(i)}`);
    draw(part('.two'), pairHTML(p, i, true)); draw(part('.did'), `${esc(state(p, i))}${kick}`); draw(part('.in'), betHTML(p, i));
  }
}
// Under the shared cards: the pot, or how the hand ended.
function potHTML() {
  if (V.street === 'show' && V.wins.length) {
    const mine = winOf(V.you), one = V.wins.length === 1 && V.wins[0];
    const big = mine ? `You win ${money(mine.amount)}!` : one ? `${esc(V.players[one.i].name)} wins ${money(one.amount)}` : 'The pot is shared';
    return `<p class="result ${mine ? 'mine' : ''}"><b>${big}</b><small>${one ? esc(one.hand) || 'Everyone else folded' : V.wins.map(w => `${w.i === V.you ? 'You' : esc(V.players[w.i].name)} ${money(w.amount)}`).join(', ')}</small></p>`;
  }
  return V.pot ? `${chips(V.pot - V.players.reduce((a, p) => a + (p?.bet ?? 0), 0))}<span>Pot ${money(V.pot)}</span>` : `<span>Blinds ${money(V.blind / 2)} and ${money(V.blind)}</span>`;
}
const seated = () => V && V.you !== null;
function sayText(me) {
  if (lost) return lost;
  if (problem) return problem;
  if (!seated()) return V.closing ? 'This table is closing.' : 'You’re watching.';
  if (!me || me.gone) return V.going ? 'You’re in. You get cards on the next hand.' : 'You’re in. Waiting for the host to start.';
  if (V.street === 'show') { const w = V.wins.map(x => `${x.i === V.you ? 'You win' : `${V.players[x.i].name} wins`} ${money(x.amount)}${x.hand ? ` with ${/^(Pair|Straight|Flush|Full|Royal)/.test(x.hand) ? 'a ' : ''}${x.hand[0].toLowerCase()}${x.hand.slice(1)}` : ''}`); return w.join('. ') + '.'; }
  if (V.turn === V.you) return 'Your turn.';
  if (me.out) return 'You’re sitting out.';
  if (V.turn !== null) return `Waiting for ${V.players[V.turn].name}.`;
  if (playing(V)) return 'Dealing…';
  const n = V.players.filter(Boolean).length;
  return n < 2 ? 'Waiting for someone to join.' : !V.going ? mode === 'host' ? 'Deal when everyone is here.' : 'Waiting for the host to start.' : 'Waiting for another player.';
}
function actHTML(me) {
  if (lost) return '';
  if (!seated()) { const free = V.players.some((p, i) => !p && (mode === 'guest' ? i : !i)); return V.closing ? '' : `<button class="btn main" id="sit" ${busy || !free || (wallet.state?.balance ?? 0) < V.buyin ? 'disabled' : ''}>${busy ? 'Sitting down…' : free ? `Sit down with ${money(V.buyin)}` : 'Every seat is taken'}</button>${free && (wallet.state?.balance ?? 0) < V.buyin ? '<span>You don’t have enough Quantabucks for this table.</span>' : ''}`; }
  if (!me || me.gone) return '';
  const o = options(V, V.you);
  if (!o) return V.going && mode !== 'learn' ? me.out ? '<button class="btn main" data-out="0">Deal me in</button>' : '<button class="btn small" data-out="1">Sit out</button>' : '';
  const r = o.raise, word = V.bet ? 'Raise to' : 'Bet', clip = n => Math.max(r.min, Math.min(r.max, Math.round(n)));
  const potAfter = V.pot + o.call, presets = r ? [['Half pot', clip(V.bet + potAfter / 2)], ['Pot', clip(V.bet + potAfter)], ['All in', r.max]].filter(([, n], i, a) => n > r.min && !a.slice(i + 1).some(x => x[1] === n)) : [];
  return `${o.call ? '<button class="btn" data-do="fold">Fold</button>' : ''}<button class="btn main" data-do="call">${o.call ? `Call ${money(o.call)}${o.call === me.stack ? ', all in' : ''}` : 'Check'}</button>
    ${r ? `<form id="raise"><button class="btn" type="submit">${word} <span id="to">${money(r.min)}</span></button>${r.max > r.min ? `<input type="range" min="${r.min}" max="${r.max}" step="1" value="${r.min}" aria-label="${word}"><input type="number" name="to" min="${r.min}" max="${r.max}" step="1" value="${r.min}" aria-label="${word}, exact amount">${presets.map(([l, n]) => `<button type="button" class="btn small" data-set="${n}">${l}</button>`).join('')}` : `<input type="hidden" name="to" value="${r.min}">`}</form>` : ''}`;
}
function paintMe(me) {
  const el = $('#me'); if (!me) { draw(el, ''); return; }
  if (!el.querySelector('.in')) { draw(el, ''); draw(el, '<div class="in"></div><div class="two"></div><div class="who"></div>'); }
  const part = c => el.querySelector(c);
  el.className = `${me.folded ? 'fold' : ''} ${V.turn === V.you ? 'turn' : ''} ${winOf(V.you) ? 'won' : ''}`;
  draw(part('.in'), betHTML(me, V.you)); draw(part('.two'), pairHTML(me, V.you));
  draw(part('.who'), `<b>${esc(me.name)}</b><span class="stack">${money(me.stack)} chips</span><span class="did">${me.folded ? 'Folded' : me.cards.length ? holding(me.cards, V.board) : ''}</span>${button(V.you)}`);
}
function paint() {
  const table = !!mode && !!V; $('#lobby').hidden = table; $('#felt').hidden = !table;
  $('#leave').hidden = !mode; $('#leave-site').hidden = $('#learn').disabled = $('#account-open').disabled = !!mode; $('#leave').textContent = mode === 'learn' ? 'End practice' : mode === 'host' ? 'Close table' : 'Leave table';
  if (!table) { if (drawn) { drawn = null; cut(); clear(); clearTimeout(hurry); $('#clock').dataset.at = ''; } return paintLobby(); }
  const list = timed(changes(drawn, V)), was = before(list, drawn);
  const me = V.you === null ? null : V.players[V.you], base = V.you ?? 0;
  const around = Array.from({ length: SEATS }, (_, k) => (base + k) % SEATS).filter(i => i !== V.you).slice(0, mode === 'learn' ? 2 : SEATS);
  $('#felt').className = mode === 'learn' ? 'learn' : V.you === null ? 'watching' : '';
  paintSeats(around);
  const win = winCards();
  draw($('#board'), V.board.map(c => cardHTML(c, V.shown ? win.has(c) ? 'glow' : 'dim' : '')).join('') + '<span class="gap"></span>'.repeat(5 - V.board.length));
  draw($('#pot'), potHTML());
  const end = list.find(e => e.k === 'end'); if (end) $('#table').classList.toggle('lit', end.big); else if (V.street !== 'show') $('#table').classList.remove('lit');
  paintMe(me && !me.gone ? me : null);
  const turn = `${V.hand}-${V.street}-${V.turn}-${V.bet}`, clock = $('#clock');
  if (clock.dataset.at !== turn) { clock.dataset.at = turn; clock.innerHTML = V.turn !== null && V.left && mode !== 'learn' ? `<i style="animation-duration:${CLOCK}ms;animation-delay:${Math.min(0, V.left - CLOCK)}ms"></i>` : '';
    clearTimeout(hurry); if (V.turn === V.you && mode !== 'learn' && V.left > 10_000) hurry = setTimeout(() => sound('hurry'), V.left - 10_000); }
  draw($('#say'), esc(sayText(me)));
  const wasActing = document.activeElement?.closest('#act');
  if (draw($('#act'), actHTML(me)) && (wasActing || document.activeElement === document.body) && options(V, V.you)) $('#act [data-do=call]')?.focus({ preventScroll: true });
  const link = mode === 'host' && `${location.origin}${location.pathname}?join=${room}`, others = V.players.some((p, i) => p && i), count = V.players.filter(p => p && !p.out).length;
  draw($('#hostbar'), mode !== 'host' ? '' : V.closing ? '<b>Closing once this hand is over.</b>' : `${V.going ? '' : `<button class="btn main" id="begin" ${count < 2 ? 'disabled' : ''}>Deal the first hand</button>`}<b>${{ connecting: 'Opening the table…', offline: 'Can’t reach the matchmaking service. Trying again…', failed: '' }[status] ?? (others ? 'Keep this page open: the table runs here.' : 'Send this link, and keep this page open.')}</b><div class="invite"><input readonly aria-label="Invite link" id="link" value="${esc(link)}"><button class="btn small" id="copy">Copy link</button></div><button class="btn small" data-people>Invite someone online</button>`);
  const c = mode === 'learn' ? coach(V) : null; $('#coach').hidden = !c;
  if (c) draw($('#coach'), `<h3>${c.title}</h3><p>${c.text}</p>${c.last ? '<div><button class="btn small main" id="practised">Back to the lobby</button></div>' : ''}`);
  if (list.length) {
    if (list.some(e => e.k !== 'join' && e.k !== 'turn')) { cut(); clear(); }
    move(list, V, was); for (const s of heard(list)) sound(...s);
  }
  drawn = structuredClone(V); // the host's view shares its board and cards with the running table
}

/* ---------- input ---------- */
function play(m) { if (mode === 'guest') guest.say({ t: 'play', ...m, hand: V.hand, street: V.street }); else T.play(V.you, m); }
const showMuted = on => { mute(on); $('#mute').textContent = on ? 'Unmute' : 'Mute'; };
for (const type of ['click', 'keydown']) document.addEventListener(type, unlock, true);
document.addEventListener('input', e => {
  if (e.target.name === 'stake') { stake = Number(e.target.value); return; }
  const f = e.target.closest('#raise'); if (!f) return;
  const n = Number(e.target.value); for (const i of f.querySelectorAll('input')) if (i !== e.target) i.value = n; $('#to').textContent = money(n);
});
document.addEventListener('submit', e => {
  e.preventDefault();
  if (e.target.id === 'raise') play({ do: 'raise', to: Number(new FormData(e.target).get('to')) });
  if (e.target.id === 'join') { const r = cleanRoom($('#room').value.split('join=').pop()); if (r) join(r); }
});
document.addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b || b.disabled) return; const d = b.dataset;
  if (d.open) { stake = Number(d.open); return openTable(); }
  if (d.do) return play({ do: d.do });
  if (d.set) { const i = $('#raise [type=number]'); i.value = d.set; i.dispatchEvent(new Event('input', { bubbles: true })); return; }
  if (d.out) { const out = d.out === '1'; if (mode === 'guest') guest.say({ t: 'out', out }); else T.sitOut(0, out); return; }
  if (d.kick) { const i = Number(d.kick); net.vacate(i); T.leave(i); return; }
  if ('close' in d) return b.closest('dialog')?.close();
  switch (b.id) {
    case 'mute': { const on = b.textContent === 'Mute'; muted.set(on); return showMuted(on); }
    case 'sit': return sit();
    case 'begin': return T.start();
    case 'leave': return askLeave();
    case 'leave-sure': return leave();
    case 'learn': case 'practise': return learn();
    case 'practised': return home();
    case 'rules-open': return $('#rules').showModal();
    case 'reopen': return start();
    case 'rejoin': return join(wallet.state.poker.id);
    case 'resume': { const s = store.get(); stack = s.hosting ? wallet.state.poker.amount : null; return host(s); }
    case 'discard': case 'cash': {
      b.disabled = true; const h = wallet.state.poker; problem = '';
      if (h && !await takeHome(h.id, h.amount)) return paint();
      if (h) forgetSeat(h.id); store.clear(); paint(); if (h) toast(`You took ${money(h.amount)} home`); return;
    }
    case 'copy': { const pick = () => $('#link').select(); navigator.clipboard?.writeText($('#link').value).then(() => { b.textContent = 'Copied'; setTimeout(() => { b.textContent = 'Copy link'; }, 2000); }, pick) ?? pick(); }
  }
});
$('#rules').innerHTML = `<div class="rules-top"><h2 id="rules-h">How to play Rack Poker</h2><button class="btn small" data-close>Close</button></div>
  <p>This is no-limit Texas hold’em. Win the pot by making the best five-card hand, or by betting until everyone else folds.</p>
  <h3>A hand</h3><ul><li>Everyone gets two cards only they can see.</li><li>The two people after the dealer button (D) put in the small and big blind. With two people, the button pays the small blind.</li><li>Three shared cards are turned over, then a fourth, then a fifth. There is a round of betting before the first three and after each turn of cards.</li><li>Whoever is left shows their cards. Your best five can use both of yours, one or none.</li></ul>
  <h3>Your turn</h3><table><tr><th>Check</th><td>Pass, when there is nothing to match.</td></tr><tr><th>Call</th><td>Match the highest bet.</td></tr><tr><th>Bet or raise</th><td>Put in more. A raise must be at least as big as the last one, or all you have.</td></tr><tr><th>Fold</th><td>Give up the hand and what you’ve put in.</td></tr></table>
  <p>You have ${CLOCK / 1000} seconds. After that you check, or fold if there is a bet. Miss two turns in a row and you sit out until you press “Deal me in”.</p>
  <h3>Hands, best first</h3><table><tr><th>Straight flush</th><td>Five in a row, one suit</td></tr><tr><th>Four of a kind</th><td>Four of one rank</td></tr><tr><th>Full house</th><td>Three of one rank and two of another</td></tr><tr><th>Flush</th><td>Five of one suit</td></tr><tr><th>Straight</th><td>Five in a row. An ace can be high or low</td></tr><tr><th>Three of a kind</th><td>Three of one rank</td></tr><tr><th>Two pair</th><td>Two ranks, two of each</td></tr><tr><th>Pair</th><td>Two of one rank</td></tr><tr><th>High card</th><td>None of these: the highest card counts</td></tr></table>
  <p>Equal hands split the pot. If you’re all in, you can win only as much from each person as you put in yourself.</p>
  <h3>The deck</h3><p>Every card is a server rack. Number cards hold that many units. A jack is a patch panel, a queen a core switch, a king a mainframe, and an ace has its door shut.</p><p class="suits">${SUITS.map((s, i) => `<span>${suitMark(i)} ${s.name}</span>`).join('')}</p>
  <h3>Chips</h3><p>Chips are Quantabucks. You sit down with a fixed amount, and what you have left goes back to your balance when you leave. They are play money and can’t be bought or cashed in.</p>
  <p>The table runs in the host’s browser, so play with people you trust.</p>`;

async function start() {
  if (!current()?.name || mode) return paint();
  problem = ''; const asked = askedRoom(), saved = store.get();
  if (asked && saved?.room !== asked) return join(asked);
  try { await wallet.open(); } catch (e) { console.warn(e); problem = walletProblem(e); }
  paint();
}
watchWallet(() => paint());
watch(me => { if (!me && mode && mode !== 'learn') { stack = null; home(); } start(); });
initSite({ invited: () => !!askedRoom() });
initPeople({ game: () => mode && mode !== 'learn' ? 'poker' : '', playing: () => !!mode, table: () => V && !lost && !V.closing && (mode === 'host' || mode === 'guest') ? { game: 'poker', room } : null, hint: 'Open a table first, then invite people from here.' });
$('#felt').insertAdjacentHTML('afterbegin', ROOM); $('#table').insertAdjacentHTML('afterbegin', TABLE); showMuted(muted.get());
paint(); start();
addEventListener('beforeunload', e => { if (mode === 'host' && V?.players.some((p, i) => p && i) || mode && mode !== 'learn' && inPlay()) e.preventDefault(); });
