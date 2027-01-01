// The blackjack table: bets, drawing, and keeping an unfinished hand through a reload.
import { initSite, $, draw, gamePlayed } from '../../js/site.js';
import { initPeople } from '../../js/people-ui.js';
import { current, watch } from '../../js/account.js';
import { wallet, watchWallet, walletProblem, money } from '../../js/wallet.js';
import { cardHTML, shuffled, suitMark, SUITS } from '../../js/cards.js';
import { MIN, DECKS, newHand, moves, cost, act, total, natural, result, payout, staked } from './engine.js';
import { chips } from '../../js/chips.js';
import { lettering, BULBS, TRAY, SHOE } from './table.js';
import { practiceShoe, COACH } from './tutorial.js';
import { unlock, mute, cut, play, playCards } from './sound.js';

const KEY = 'blackjack-hand-', BET = 'blackjack-bet', MUTED = 'blackjack-muted';
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage blocked: a reload loses the hand */ } }, clear(k) { try { localStorage.removeItem(k); } catch { /* same */ } } };
const sleep = ms => new Promise(r => setTimeout(r, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : ms));
const SHUFFLE = 750; // ms the cards wait for the shuffle to be heard
const shuffleHeard = () => new Promise(r => setTimeout(r, store.get(MUTED) ? 0 : SHUFFLE));
const key = () => KEY + current()?.uid;

let S = null, busy = false, problem = '';
let seen = 1;         // dealer cards turned over so far
let paid = false;     // whether a finished hand has been settled
let step = -1;        // tutorial step, -1 when off
let was = new Map();  // how many cards each hand had at the last drawing, so only new ones move
const free = () => !current()?.name; // signed out: hands are for fun, with no bet, no wallet and nothing stored
const showing = () => S?.over && seen >= S.dealer.length;

// A sign across a hand that bust or has blackjack. It lands once: a redraw while it lands carries on from the same moment.
const LANDS = 700;
function plaque(id, kind, title, text) {
  if (!was.has('sign' + id)) was.set('sign' + id, Date.now());
  const ago = Date.now() - was.get('sign' + id);
  return `<span class="plaque ${kind}" ${ago < LANDS ? `style="animation:land .35s cubic-bezier(.2,.9,.3,1) ${250 - ago}ms backwards"` : ''}><b>${title}</b><small>${text}</small></span>`;
}
const bust = cards => total(cards).n > 21;
const over = cards => `${total(cards).n} is ${total(cards).n - 21} too many`;
const signFor = (h, i) => bust(h.cards) ? plaque('h' + i, 'bust', 'Bust!', over(h.cards))
  : showing() && natural(S, h) ? plaque('h' + i, 'natural', 'Blackjack!', result(S, h).how === 'push' ? 'The dealer has it too' : S.free ? 'The best hand' : 'Pays 3 to 2') : '';
const dealerNatural = () => S.dealer.length === 2 && total(S.dealer).n === 21;
const dealerSign = () => !showing() ? '' : bust(S.dealer) ? plaque('d', 'bust', 'Dealer busts!', over(S.dealer)) : dealerNatural() ? plaque('d', 'dark', 'Blackjack', 'Dealer’s hand') : '';
function fan(id, cards, sign = '') {
  const had = was.get(id) ?? 0; was.set(id, cards.length);
  return `<div class="fan">${cards.map((c, i) => cardHTML(c, i >= had ? 'new' : '')).join('') || '<span class="slot"></span><span class="slot"></span>'}${sign}</div>`;
}
const count = cards => { const t = total(cards); return `<b>${t.n}</b>`; };
// The circle a bet sits in. Lost chips are taken away, and winnings are put beside the bet.
function spot(bet, back = bet) {
  const won = back - bet;
  return `<div class="spot"><span class="ring">${back ? chips(bet) : ''}${won > 0 ? chips(won) : ''}</span><span class="bet">${bet ? `Bet ${money(bet)}` : ''}</span></div>`;
}
const spotFor = h => step >= 0 || S.free ? '' : spot(h.bet, showing() || bust(h.cards) ? result(S, h).back : h.bet);
const nextBet = () => Math.min(store.get(BET) ?? 1000, Math.floor(wallet.state.balance / MIN) * MIN);
const betting = () => !S && !free() && wallet.state && !held() && wallet.state.balance >= MIN;
// Before the deal, the chips follow the amount being typed.
function showBet() { const el = $('#hands .spot'), n = Number($('#bet input')?.value); if (!S && el) el.outerHTML = spot(Math.max(0, Math.min(n || 0, wallet.state?.balance ?? 0))); }
// Who came out ahead once the round is over. 'won' and 'lost' are as the player sees them; a split can have both.
const sides = () => { const all = S.hands.map(h => result(S, h).how); return { won: all.filter(x => x === 'win' || x === 'blackjack').length, lost: all.filter(x => x === 'lose' || x === 'bust').length }; };
const handClass = h => ({ win: 'won', blackjack: 'won', lose: 'lost', bust: 'lost', push: '' })[result(S, h).how];
function dealerSide() {
  if (!S || !showing()) return ['', 'Dealer'];
  const { won, lost } = sides();
  return won && !lost ? ['lost', 'Dealer loses'] : lost && !won ? ['won', 'Dealer wins'] : ['', 'Dealer'];
}
function middle() {
  if (!S || !showing()) return lettering('Blackjack pays 3 to 2', 'Dealer holds on 17');
  const { won, lost } = sides(), gain = payout(S) - staked(S), one = S.hands.length === 1, me = total(S.hands[0].cards).n, it = total(S.dealer).n;
  const big = gain > 0 ? step >= 0 || S.free ? 'You win!' : `You win ${money(gain)}!` : gain < 0 ? one || !won ? 'Dealer wins' : `You lose ${money(-gain)}` : one ? 'It’s a tie' : 'You break even';
  const why = !one ? [[won, 'won'], [lost, 'lost'], [S.hands.length - won - lost, 'tied']].filter(([n]) => n).map(([n, w]) => `${n} ${n === S.hands.length ? 'hands ' : ''}${w}`).join(', ')
    : bust(S.hands[0].cards) ? 'you went bust' : bust(S.dealer) ? 'dealer went bust' : !won && !lost ? `both have ${me}`
    : natural(S, S.hands[0]) ? 'you have blackjack' : dealerNatural() ? 'dealer has blackjack' : `${Math.max(me, it)} beats ${Math.min(me, it)}`;
  return lettering(big, `Round over: ${why}`, 54);
}
const YOU = { win: 'You win', lose: 'You lose' }; // with one hand
const WORDS = { bust: 'Bust', blackjack: 'Blackjack', win: 'Win', push: 'Tie, bet returned', lose: 'Lost' };
function headline() {
  if (problem) return problem;
  if (!S) return wallet.state ? held() ? 'You left a hand open on another device.' : 'Place your bet.' : current()?.name ? 'Getting your Quantabucks…' : 'Play for fun, or sign in to bet.';
  if (!S.over) return S.hands.length > 1 ? `Hand ${S.at + 1} of ${S.hands.length}: your move.` : 'Your move.';
  const mine = S.hands.length === 1 && bust(S.hands[0].cards) ? `Bust with ${total(S.hands[0].cards).n}.` : '';
  if (!showing()) return mine || 'The dealer plays…';
  const gain = payout(S) - staked(S), one = S.hands.length === 1 ? result(S, S.hands[0]).how : '';
  const how = mine ? mine + ' ' : one === 'blackjack' ? 'Blackjack! ' : bust(S.dealer) ? `The dealer busts with ${total(S.dealer).n}. ` : dealerNatural() && one !== 'push' ? 'The dealer has blackjack. ' : '';
  if (step >= 0) return gain > 0 ? `${how}You win.` : 'The dealer wins.';
  if (S.free) return gain > 0 ? `${how}You win.` : gain < 0 ? `${how}You lose.` : one === 'push' ? 'A tie.' : 'You come out even.';
  return one === 'push' ? 'A tie. Your bet comes back.' : gain > 0 ? `${how}You win ${money(gain)}.` : gain < 0 ? `${how}You lose ${money(-gain)}.` : 'You come out even.';
}
const held = () => wallet.state?.blackjack && wallet.state.blackjack.id !== S?.id ? wallet.state.blackjack : null;
function render() {
  const dealt = S ? S.dealer.map((c, i) => i < seen ? c : null) : [];
  const [side, dealer] = dealerSide(), ended = !!S && showing();
  $('#motto').classList.toggle('ended', ended); $('#motto').classList.toggle('won', ended && payout(S) > staked(S)); draw($('#motto'), middle());
  $('#table').classList.toggle('opening', !!S && seen === 1 && S.hands.length === 1 && S.hands[0].cards.length === 2);
  draw($('#dealer'), `<div class="hand ${side}">${fan('d' + seen, dealt, S ? dealerSign() : '')}<p class="count">${S ? `${count(S.dealer.slice(0, seen))}${dealer}` : dealer}</p></div>`);
  $('#table').classList.toggle('lit', showing() && result(S, S.hands[0]).how === 'blackjack');
  $('#hands').classList.toggle('split', (S?.hands.length ?? 0) > 1);
  draw($('#hands'), (S?.hands ?? [{ cards: [] }]).map((h, i) => `<div class="hand ${!S ? '' : ended ? handClass(h) : S.over ? '' : i === S.at ? 'on' : bust(h.cards) ? '' : 'wait'}">${S ? spotFor(h) : betting() ? spot(nextBet()) : ''}${fan('h' + i, h.cards, S ? signFor(h, i) : '')}<p class="count">${S ? `${count(h.cards)}${bust(h.cards) ? WORDS.bust : showing() ? S.free && result(S, h).how === 'push' ? 'Tie' : (S.hands.length === 1 && YOU[result(S, h).how] || WORDS[result(S, h).how]) : natural(S, h) ? 'Blackjack' : 'You'}` : 'You'}</p></div>`).join(''));
  draw($('#say'), headline());
  const broke = wallet.state && !S && wallet.state.balance < MIN;
  let html = '';
  if (S && !S.over) html = [['hit', 'Hit'], ['stand', 'Stand'], ['double', 'Double'], ['split', 'Split']].filter(([m]) => moves(S).includes(m)).map(([m, l]) => `<button class="btn ${m === 'hit' || m === 'stand' ? 'main' : ''}" data-move="${m}" ${busy || step >= 0 && COACH[step].want !== m || step < 0 && !S.free && cost(S, m) > (wallet.state?.balance ?? 0) ? 'disabled' : ''}>${l}</button>`).join('');
  else if (S && !showing()) html = '';
  else if (S && step < 0 && !paid) html = problem ? '<button class="btn main" id="retry">Try again</button>' : '';
  else if (step >= 0) html = '';
  else if (free()) html = `<button class="btn main" id="fun">${S ? 'Deal again' : 'Deal'}</button><button class="btn" data-sign-in>Sign in to bet Quantabucks</button>`;
  else if (held()) html = `<button class="btn main" id="giveup">Give up that ${money(held().amount)} bet and play here</button>`;
  else if (broke) html = '<p>You’re out of Quantabucks. Finish a game of <a href="../tideline/" style="color:inherit">Tideline</a> to collect today’s 100,000, if you haven’t yet.</p>';
  else if (wallet.state) { const bet = nextBet(); html = `<form id="bet"><button type="button" class="btn" data-chip="half">Half</button><label>Bet<input name="bet" type="number" inputmode="numeric" required min="${MIN}" step="${MIN}" max="${Math.floor(wallet.state.balance / MIN) * MIN}" value="${bet}"></label><button type="button" class="btn" data-chip="double">Double it</button><button type="button" class="btn" data-chip="all">All in</button><button class="btn main" type="submit" ${busy ? 'disabled' : ''}>${S ? 'Deal again' : 'Deal'}</button></form>`; }
  else if (problem) html = '<button class="btn main" id="reopen">Try again</button>';
  draw($('#controls'), html);
  const c = COACH[step]; $('#coach').hidden = !c; $('#learn').disabled = busy || !!S && !paid && step < 0;
  if (c) draw($('#coach'), `<h3>${c.title}</h3><p>${c.text}</p><div>${c.want ? '' : `<button class="btn small main" id="next">${step === COACH.length - 1 ? 'Play for real' : 'Next'}</button>`}${step === COACH.length - 1 ? '' : '<button class="btn small quiet" id="skip">End practice</button>'}</div>`);
}

// The first four cards go out, then it is your turn.
function opening() { playCards(4); if (!S.over && step < 0) play('turn', .75); }
// How the round ended, all hands together. A single bust was already heard when it happened.
function ending() {
  const gain = payout(S) - staked(S), how = S.hands.length === 1 ? result(S, S.hands[0]).how : '';
  if (S.hands.every(h => bust(h.cards))) return;
  play(how === 'blackjack' ? how : gain > 0 ? 'win' : gain < 0 ? 'lose' : 'tie', .35);
  if (gain > 0 && step < 0 && !S.free) play('payout', how === 'blackjack' ? 1.45 : 1.1);
}
async function dealFree() {
  if (busy || !free()) return;
  busy = true; cut(); play('shuffle'); render();
  await shuffleHeard(); busy = false;
  if (!free()) return render(); // signed in meanwhile
  S = newHand('free', MIN, shuffled(DECKS)); S.free = true; seen = 1; paid = false; problem = ''; was = new Map(); render(); opening();
  if (S.over) await finish(); else $('#controls [data-move]')?.focus();
}
async function deal(bet) {
  if (busy) return; busy = true; problem = ''; store.set(BET, bet);
  const H = newHand(crypto.randomUUID(), bet, shuffled(DECKS));
  store.set(key(), H); // before the bet is taken, so a bet always has its hand
  cut(); play('bet'); play('shuffle', .12); render();
  try { await Promise.all([wallet.stake('blackjack', H.id, bet), shuffleHeard()]); }
  catch (e) { console.warn(e); problem = walletProblem(e); busy = false; return render(); } // if the bet did go through, opening the page again finds the hand
  S = H; seen = 1; paid = false; was = new Map(); busy = false; render(); opening();
  if (S.over) await finish(); else $('#controls [data-move]')?.focus();
}
async function move(m) {
  if (busy || !S || !moves(S).includes(m)) return; busy = true; problem = '';
  if (step < 0 && !S.free && cost(S, m)) {
    render();
    try { await wallet.stake('blackjack', S.id, staked(S) + cost(S, m)); } catch (e) { console.warn(e); problem = walletProblem(e); busy = false; return render(); }
  }
  const h = S.hands[S.at], at = S.at, chipsDown = step < 0 && !S.free && cost(S, m);
  act(S, m); if (step >= 0) step++; else if (!S.free) store.set(key(), S);
  busy = false; render();
  cut(); if (chipsDown) play('bet'); playCards({ hit: 1, double: 1, split: 2 }[m] ?? 0, chipsDown ? .12 : 0);
  if (bust(h.cards)) play('bust', .25);
  if (!S.over && S.at !== at) play('turn', .5);
  if (S.over) await finish(); else $(`#controls [data-move="${m}"]:not(:disabled), #controls [data-move]:not(:disabled)`)?.focus();
}
async function finish() {
  const mine = S;
  while (S === mine && seen < S.dealer.length) { await sleep(seen === 1 ? 500 : 750); if (S !== mine) return; seen++; render(); if (seen === 2) play('flip'); else playCards(1); }
  if (S === mine) ending();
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
function learn() { S = newHand('practice', MIN, practiceShoe()); seen = 1; paid = false; step = 0; problem = ''; was = new Map(); render(); cut(); opening(); }
function endLearning() { cut(); step = -1; S = null; paid = false; was = new Map(); render(); open(); }

const showMuted = () => { const off = !!store.get(MUTED); mute(off); $('#mute').textContent = off ? 'Unmute' : 'Mute'; };
for (const type of ['click', 'keydown']) document.addEventListener(type, unlock, true);
document.addEventListener('submit', e => { if (e.target.id !== 'bet') return; e.preventDefault(); deal(Number(new FormData(e.target).get('bet'))); });
document.addEventListener('input', e => { if (e.target.name === 'bet') showBet(); });
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || b.disabled) return;
  if (b.dataset.move) return move(b.dataset.move);
  if (b.dataset.chip) {
    const i = $('#bet input'), top = Number(i.max), now = Number(i.value) || MIN, to = { half: now / 2, double: now * 2, all: top }[b.dataset.chip];
    i.value = Math.max(MIN, Math.min(top, Math.round(to / MIN) * MIN)); return showBet();
  }
  if ('close' in b.dataset) return b.closest('dialog')?.close();
  switch (b.id) {
    case 'rules-open': return $('#rules').showModal();
    case 'mute': store.set(MUTED, !store.get(MUTED)); return showMuted();
    case 'learn': return learn();
    case 'fun': return dealFree();
    case 'next': if (step === COACH.length - 1) return endLearning(); step++; render(); $('#controls [data-move]:not(:disabled)')?.focus(); return;
    case 'skip': return endLearning();
    case 'retry': return settle();
    case 'reopen': return open();
    case 'giveup': b.disabled = true; wallet.settle('blackjack', held().id, 0).then(render, err => { problem = walletProblem(err); render(); }); return;
  }
});
$('#table').insertAdjacentHTML('afterbegin', BULBS + TRAY + SHOE);
$('#rules').innerHTML = `<div class="rules-top"><h2 id="rules-h">How to play blackjack</h2><button class="btn small" data-close>Close</button></div>
  <p>Get closer to 21 than the dealer without going over, which is called a bust and loses at once. You play alone against the computer.</p>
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
showMuted(); render(); open();
