// What every page shares around a game: the balance, the daily bonus message and signing out properly.
import { current, watch, remoteGames, HISTORIES } from './account.js';
import { initAccount } from './account-ui.js';
import { accountHistory } from './sync.js';
import { wallet, watchWallet, coin, money, DAILY } from './wallet.js';

export const $ = s => document.querySelector(s);
export const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
// Redraws only what changed, so focus, sliders and running animations survive.
const drawn = new WeakMap();
export function draw(el, html) { if (drawn.get(el) === html) return false; drawn.set(el, html); el.innerHTML = html; return true; }

let hide;
export function toast(text) {
  let el = $('#toast');
  if (!el) { el = document.createElement('div'); el.id = 'toast'; el.popover = 'manual'; el.setAttribute('role', 'status'); document.body.append(el); }
  if (el.matches(':popover-open')) el.hidePopover();
  el.textContent = text; el.showPopover(); // the top layer, so it also shows over dialogs
  clearTimeout(hide); hide = setTimeout(() => el.hidePopover(), 5000);
}
// Call when a game on the site ends.
export const gamePlayed = async () => { if (await wallet.played()) toast(`+${money(DAILY)} Quantabucks for today’s first game`); };

// Keeps every [data-bucks] showing the balance.
export function showBucks() {
  const paint = w => document.querySelectorAll('[data-bucks]').forEach(el => { el.hidden = !w; el.classList.add('bucks'); draw(el, w ? `${coin}<span>${money(w.balance)}<span class="sr"> Quantabucks</span></span>` : ''); });
  watchWallet(paint); paint(wallet.state);
  const open = () => { if (current()?.name) wallet.open().catch(console.warn); };
  watch(open); open();
}
// For pages without past games of their own: signing out there still uploads and clears every game's list.
export function initSite({ playing = () => false, invited = () => false, required = true } = {}) {
  let uid = current()?.uid;
  const lists = () => uid ? HISTORIES.map(g => accountHistory(g, uid, remoteGames(g, uid))) : [];
  watch(me => { if (me) uid = me.uid; });
  showBucks();
  initAccount({ extra: () => '', playing, invited, required,
    flush: async () => { let left = 0; for (const h of lists()) { if (h.waiting()) await h.sync(); left += h.waiting(); } return left; },
    forget: () => { lists().forEach(h => h.clear()); uid = null; } });
}
