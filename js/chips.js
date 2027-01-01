// Quantabucks as chips on a table, drawn as SVG in code.
// Chip values, largest first, and their colours.
export const CHIPS = [[500_000, '#e0ae1f'], [100_000, '#26323a'], [25_000, '#14773f'], [5_000, '#bd1f45'], [1_000, '#1766b0'], [500, '#d8862b'], [100, '#77868e']];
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
