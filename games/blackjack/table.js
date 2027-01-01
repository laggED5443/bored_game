// What lies on the blackjack table besides the cards: chips, the dealer's chip tray and the card shoe. Drawn in code.
const list = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');

// Chip values, largest first, and their colours.
const CHIPS = [[500_000, '#e0ae1f'], [100_000, '#26323a'], [25_000, '#14773f'], [5_000, '#bd1f45'], [1_000, '#1766b0'], [500, '#d8862b'], [100, '#77868e']];
const MOST = 12, TALL = 6; // chips shown for one bet, and in one pile. The amount is always written next to them
const chip = (x, y, c) => `<path d="M${x - 30} ${y}v8a30 12.6 0 0 0 60 0v-8z" fill="#0d1216"/><path d="M${x - 30} ${y}v6a30 12.6 0 0 0 60 0v-6z" fill="${c}"/><path d="M${x - 16.5} ${y + 10}v6M${x + 16.5} ${y + 10}v6M${x} ${y + 12.6}v6" stroke="#fff" stroke-width="6"/><ellipse cx="${x}" cy="${y}" rx="30" ry="12.6" fill="${c}" stroke="#ffffff80" stroke-width="1.5"/>`;
const pile = (x, colors) => colors.map((c, i) => chip(x, 72 - i * 9, c)).join('') + `<ellipse cx="${x}" cy="${72 - (colors.length - 1) * 9}" rx="18" ry="7.5" fill="#fff"/>`;
export function chips(amount) {
  const all = [];
  for (const [value, color] of CHIPS) while (amount >= value && all.length < MOST) { all.push(color); amount -= value; }
  if (!all.length) return '';
  const piles = all.length > TALL ? [all.slice(0, TALL), all.slice(TALL)] : [all], w = piles.length * 64, top = 72 - (piles[0].length - 1) * 9 - 14;
  return `<svg class="chips" viewBox="0 ${top} ${w} ${94 - top}" style="--piles:${piles.length}" aria-hidden="true">${piles.map((p, i) => pile(32 + i * 64, p)).join('')}</svg>`;
}

export const TRAY = `<svg class="tray" viewBox="0 0 250 74" aria-hidden="true"><rect width="250" height="74" rx="8" fill="#0d1216"/>${[4, 5, 2, 3].map((k, i) => `<rect x="${10 + i * 59}" y="9" width="53" height="56" rx="5" fill="#26323a"/>${list(7, j => `<rect x="${13 + i * 59}" y="${13 + j * 7}" width="47" height="5.5" rx="2" fill="${CHIPS[k][1]}"/><rect x="${29 + i * 59}" y="${13 + j * 7}" width="14" height="5.5" fill="#fff"/>`)}`).join('')}</svg>`;
export const SHOE = `<svg class="shoe" viewBox="0 0 208 110" aria-hidden="true"><path d="M17 15L207 1V93L17 105z" fill="#0d1216"/><path d="M25 22L199 9V87L25 97z" fill="#26323a"/>${list(14, i => `<path d="M${57 + i * 10} ${19 - i * .7}V${95 - i * .6}" stroke="#f7f9f8" stroke-width="4"/>`)}<path d="M1 41L47 33V103L1 109z" fill="#414f57"/><rect x="13" y="61" width="7" height="24" rx="3" fill="#f0c43c"/></svg>`;
// Bulbs along the rail, lit for a blackjack. Two sets that take turns. The rail's shape comes from style.css.
export const BULBS = '<svg class="bulbs" aria-hidden="true"><rect/><rect/></svg>';
// The lettering across the middle: the house rules, or how the round ended. Long results are set smaller, to stay on the arc.
export const lettering = (big, small, size = 36) => `<svg viewBox="0 0 480 124"><path id="arc-1" d="M0 20Q240 112 480 20" fill="none"/><path id="arc-2" d="M10 54Q240 148 470 54" fill="none"/><path d="M-80 -36Q240 72 560 -36M-60 44Q240 192 540 44" fill="none" stroke="#ffd9a8" stroke-width="2"/>
  <text font-size="${Math.min(size, Math.floor(1000 / big.length))}" font-weight="800"><textPath href="#arc-1" startOffset="50%">${big}</textPath></text><text font-size="21" font-weight="650"><textPath href="#arc-2" startOffset="50%">${small}</textPath></text></svg>`;
