// The blackjack table: bets, drawing, and keeping an unfinished hand through a reload.
import { initSite, $, draw, gamePlayed } from '../../js/site.js';
import { initPeople } from '../../js/people-ui.js';
import { current, watch } from '../../js/account.js';
import { wallet, watchWallet, walletProblem, money } from '../../js/wallet.js';
import { cardHTML, shuffled, suitMark, SUITS } from '../../js/cards.js';
import { MIN, DECKS, newHand, moves, cost, act, total, natural, result, payout, staked } from './engine.js';
import { practiceShoe, COACH } from './tutorial.js';

const KEY = 'blackjack-hand-', BET = 'blackjack-bet';
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage blocked: a reload loses the hand */ } }, clear(k) { try { localStorage.removeItem(k); } catch { /* same */ } } };
const sleep = ms => new Promise(r => setTimeout(r, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : ms));
const key = () => KEY + current()?.uid;

let S = null, busy = false, problem = '';
let seen = 1;         // dealer cards turned over so far
let paid = false;     // whether a finished hand has been settled
let step = -1;        // tutorial step, -1 when off
let was = new Map();  // how many cards each hand had at the last drawing, so only new ones move
const free = () => !current()?.name; // signed out: hands are for fun, with no bet, no wallet and nothing stored
const showing = () => S?.over && seen >= S.dealer.length;

function fan(id, cards) {
  const had = was.get(id) ?? 0; was.set(id, cards.length);
  return `<div class="fan">${cards.map((c, i) => cardHTML(c, i >= had ? 'new' : '')).join('') || '<span class="slot"></span><span class="slot"></span>'}</div>`;
}
const count = cards => { const t = total(cards); return `<b>${t.n}</b>`; };
const WORDS = { bust: 'Over 21', blackjack: 'Blackjack', win: 'Win', push: 'Tie, bet returned', lose: 'Lost' };
function headline() {
  if (problem) return problem;
  if (!S) return wallet.state ? held() ? 'You left a hand open on another device.' : 'Place your bet.' : current()?.name ? 'Getting your Quantabucks…' : 'Play for fun, or sign in to bet.';
  if (!S.over) return S.hands.length > 1 ? `Hand ${S.at + 1} of ${S.hands.length}: your move.` : 'Your move.';
  if (!showing()) return 'The dealer plays…';
  const gain = payout(S) - staked(S), one = S.hands.length === 1 ? result(S, S.hands[0]).how : '';
  if (step >= 0) return gain > 0 ? 'You win.' : 'The dealer wins.';
  if (S.free) return gain > 0 ? one === 'blackjack' ? 'Blackjack! You win.' : 'You win.' : gain < 0 ? one === 'bust' ? 'Over 21. You lose.' : 'You lose.' : one === 'push' ? 'A tie.' : 'You come out even.';
  return one === 'push' ? 'A tie. Your bet comes back.' : gain > 0 ? `${one === 'blackjack' ? 'Blackjack! ' : ''}You win ${money(gain)}.` : gain < 0 ? `${one === 'bust' ? 'Over 21. ' : ''}You lose ${money(-gain)}.` : 'You come out even.';
}
const held = () => wallet.state?.blackjack && wallet.state.blackjack.id !== S?.id ? wallet.state.blackjack : null;
function render() {
  const dealt = S ? S.dealer.map((c, i) => i < seen ? c : null) : [];
  draw($('#dealer'), `<div class="hand">${fan('d' + seen, dealt)}<p class="count">${S ? `${count(S.dealer.slice(0, seen))}Dealer` : 'Dealer'}</p></div>`);
  $('#hands').classList.toggle('split', (S?.hands.length ?? 0) > 1);
  draw($('#hands'), (S?.hands ?? [{ cards: [] }]).map((h, i) => `<div class="hand ${!S || S.over ? '' : i === S.at ? 'on' : 'wait'}">${fan('h' + i, h.cards)}<p class="count">${S ? `${count(h.cards)}${showing() ? S.free && result(S, h).how === 'push' ? 'Tie' : WORDS[result(S, h).how] : natural(S, h) ? 'Blackjack' : step >= 0 || S.free ? 'You' : `Bet ${money(h.bet)}`}` : 'You'}</p></div>`).join(''));
  draw($('#say'), headline());
  const broke = wallet.state && !S && wallet.state.balance < MIN;
  let html = '';
  if (S && !S.over) html = [['hit', 'Hit'], ['stand', 'Stand'], ['double', 'Double'], ['split', 'Split']].filter(([m]) => moves(S).includes(m)).map(([m, l]) => `<button class="btn ${m === 'hit' || m === 'stand' ? 'main' : ''}" data-move="${m}" ${busy || step >= 0 && COACH[step].want !== m || step < 0 && !S.free && cost(S, m) > (wallet.state?.balance ?? 0) ? 'disabled' : ''}>${l}</button>`).join('');
  else if (S && !showing()) html = '';
  else if (S && step < 0 && !paid) html = problem ? '<button class="btn main" id="retry">Try again</button>' : '';
  else if (step >= 0) html = '';
  else if (free()) html = '<button class="btn main" id="fun">Deal</button><button class="btn" data-sign-in>Sign in to bet Quantabucks</button>';
  else if (held()) html = `<button class="btn main" id="giveup">Give up that ${money(held().amount)} bet and play here</button>`;
  else if (broke) html = '<p>You’re out of Quantabucks. Finish a game of <a href="../tideline/" style="color:inherit">Tideline</a> to collect today’s 100,000, if you haven’t yet.</p>';
  else if (wallet.state) { const bet = Math.min(store.get(BET) ?? 1000, Math.floor(wallet.state.balance / MIN) * MIN); html = `<form id="bet"><button type="button" class="btn" data-chip="half">Half</button><label>Bet<input name="bet" type="number" inputmode="numeric" required min="${MIN}" step="${MIN}" max="${Math.floor(wallet.state.balance / MIN) * MIN}" value="${bet}"></label><button type="button" class="btn" data-chip="double">Double it</button><button type="button" class="btn" data-chip="all">All in</button><button class="btn main" type="submit" ${busy ? 'disabled' : ''}>Deal</button></form>`; }
  else if (problem) html = '<button class="btn main" id="reopen">Try again</button>';
  draw($('#controls'), html);
  const c = COACH[step]; $('#coach').hidden = !c; $('#learn').disabled = !!S && !paid && step < 0;
  if (c) draw($('#coach'), `<h3>${c.title}</h3><p>${c.text}</p><div>${c.want ? '' : `<button class="btn small main" id="next">${step === COACH.length - 1 ? 'Play for real' : 'Next'}</button>`}${step === COACH.length - 1 ? '' : '<button class="btn small quiet" id="skip">End practice</button>'}</div>`);
}

async function dealFree() {
  if (busy || !free()) return;
  S = newHand('free', MIN, shuffled(DECKS)); S.free = true; seen = 1; paid = false; problem = ''; was = new Map(); render();
  if (S.over) await finish(); else $('#controls [data-move]')?.focus();
}
async function deal(bet) {
  if (busy) return; busy = true; problem = ''; store.set(BET, bet);
  const H = newHand(crypto.randomUUID(), bet, shuffled(DECKS));
  store.set(key(), H); // before the bet is taken, so a bet always has its hand
  render();
  try { await wallet.stake('blackjack', H.id, bet); }
  catch (e) { console.warn(e); problem = walletProblem(e); busy = false; return render(); } // if the bet did go through, opening the page again finds the hand
  S = H; seen = 1; paid = false; was = new Map(); busy = false; render();
  if (S.over) await finish(); else $('#controls [data-move]')?.focus();
}
async function move(m) {
  if (busy || !S || !moves(S).includes(m)) return; busy = true; problem = '';
  if (step < 0 && !S.free && cost(S, m)) {
    render();
    try { await wallet.stake('blackjack', S.id, staked(S) + cost(S, m)); } catch (e) { console.warn(e); problem = walletProblem(e); busy = false; return render(); }
  }
  act(S, m); if (step >= 0) step++; else if (!S.free) store.set(key(), S);
  busy = false; render();
  if (S.over) await finish(); else $(`#controls [data-move="${m}"]:not(:disabled), #controls [data-move]:not(:disabled)`)?.focus();
}
async function finish() {
  const mine = S;
  while (S === mine && seen < S.dealer.length) { await sleep(seen === 1 ? 500 : 750); if (S !== mine) return; seen++; render(); }
  if (S === mine && step < 0) await settle();
}
async function settle() {
  problem = '';
  if (S.free) { paid = true; render(); $('#controls .main')?.focus(); return; }
  // A reload in the middle of doubling can leave more staked than the hand knows about. That part comes back.
  const extra = Math.max(0, (wallet.state?.blackjack?.id === S.id ? wallet.state.blackjack.amount : 0) - staked(S));
  try { await wallet.settle('blackjack', S.id, payout(S) + extra); } catch (e) { console.warn(e); problem = `Your result isn’t saved yet. ${walletProblem(e)}`; return render(); }
  store.clear(key()); paid = true; render(); $('#controls .main')?.focus(); gamePlayed();
}
// Brings back a hand interrupted by a reload.
async function open() {
  if (!current()?.name || step >= 0) return;
  const saved = store.get(key()), me = current().uid; problem = '';
  try { await wallet.open(); } catch (e) { console.warn(e); problem = walletProblem(e); return render(); }
  if (current()?.uid !== me || S && !paid) return render();
  if (saved?.v === 1 && wallet.state.blackjack?.id === saved.id) { S = saved; seen = 1; paid = false; was = new Map(); render(); if (S.over) await finish(); }
  else { store.clear(key()); render(); }
}
function learn() { S = newHand('practice', MIN, practiceShoe()); seen = 1; paid = false; step = 0; problem = ''; was = new Map(); render(); }
function endLearning() { step = -1; S = null; paid = false; was = new Map(); render(); open(); }

document.addEventListener('submit', e => { if (e.target.id !== 'bet') return; e.preventDefault(); deal(Number(new FormData(e.target).get('bet'))); });
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || b.disabled) return;
  if (b.dataset.move) return move(b.dataset.move);
  if (b.dataset.chip) {
    const i = $('#bet input'), top = Number(i.max), now = Number(i.value) || MIN, to = { half: now / 2, double: now * 2, all: top }[b.dataset.chip];
    i.value = Math.max(MIN, Math.min(top, Math.round(to / MIN) * MIN)); return;
  }
  if ('close' in b.dataset) return b.closest('dialog')?.close();
  switch (b.id) {
    case 'rules-open': return $('#rules').showModal();
    case 'learn': return learn();
    case 'fun': return dealFree();
    case 'next': if (step === COACH.length - 1) return endLearning(); step++; render(); $('#controls [data-move]:not(:disabled)')?.focus(); return;
    case 'skip': return endLearning();
    case 'retry': return settle();
    case 'reopen': return open();
    case 'giveup': b.disabled = true; wallet.settle('blackjack', held().id, 0).then(render, err => { problem = walletProblem(err); render(); }); return;
  }
});
$('#rules').innerHTML = `<div class="rules-top"><h2 id="rules-h">How to play blackjack</h2><button class="btn small" data-close>Close</button></div>
  <p>Get closer to 21 than the dealer without going over. You play alone against the computer.</p>
  <h3>What cards count</h3><table><tr><th>2 to 10</th><td>Their number</td></tr><tr><th>J, Q, K</th><td>10</td></tr><tr><th>A</th><td>11, or 1 if 11 would take you over 21</td></tr></table>
  <h3>Your move</h3><table><tr><th>Hit</th><td>Take a card.</td></tr><tr><th>Stand</th><td>Stop with what you have.</td></tr><tr><th>Double</th><td>On your first two cards: double the bet and take exactly one more.</td></tr><tr><th>Split</th><td>With two cards of equal value: play them as two hands, each with its own bet, up to four hands. Split aces get one card each.</td></tr></table>
  <h3>The dealer</h3><p>The dealer draws up to 16 and always holds on 17 or more, even when an ace counts as 11. It makes no other choices.</p>
  <h3>What it pays</h3><table><tr><th>Win</th><td>As much as you bet</td></tr><tr><th>Blackjack</th><td>An ace and a 10 as your first two cards pay 3 to 2</td></tr><tr><th>Tie</th><td>Your bet comes back</td></tr></table>
  <h3>The cards</h3><p>${DECKS} decks, shuffled afresh for every hand. Suits don’t matter here.</p><p class="suits">${SUITS.map((s, i) => `<span>${suitMark(i)} ${s.name}</span>`).join('')}</p>
  <p>Bets go in steps of ${MIN} Quantabucks. They are play money and can’t be bought or cashed in.</p>`;
watchWallet(render);
watch(() => { if (step < 0 && !(S?.free && free())) { S = null; paid = false; } render(); open(); });
initSite();
initPeople({ game: () => 'blackjack', playing: () => step >= 0 || !!S && !paid, hint: 'To invite someone, open a table in <a href="../poker/">Rack Poker</a> or <a href="../tideline/">Tideline</a> first.' });
render(); open();
