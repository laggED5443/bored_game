// The site's deck: 52 cards drawn as server racks. A card is a number: rank is c % 13 (0 is a 2, 12 is an ace), suit is c / 13.
// On number cards the cabinet holds that many units.
export const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
const WORDS = ['Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Jack', 'Queen', 'King', 'Ace'];
export const SUITS = [{ name: 'Compute', color: '#1766b0' }, { name: 'Storage', color: '#b25a00' }, { name: 'Network', color: '#14773f' }, { name: 'Power', color: '#bd1f45' }];
export const rank = c => c % 13, suit = c => Math.floor(c / 13);
export const cardName = c => `${WORDS[rank(c)]} of ${SUITS[suit(c)].name}`;
export const rankWord = r => WORDS[r].toLowerCase();

const random = n => { const a = new Uint32Array(1), top = Math.floor(2 ** 32 / n) * n; do crypto.getRandomValues(a); while (a[0] >= top); return a[0] % n; };
export function shuffled(decks = 1, pick = random) {
  const d = Array.from({ length: 52 * decks }, (_, i) => i % 52);
  for (let i = d.length - 1; i > 0; i--) { const j = pick(i + 1); [d[i], d[j]] = [d[j], d[i]]; }
  return d;
}

// Suit marks, drawn in a 20 by 20 box: a chip, a stack of disks, linked ports, a bolt.
const MARK = [
  '<path d="M4 4h12v12H4zM7 0v4M13 0v4M7 16v4M13 16v4M0 7h4M0 13h4M16 7h4M16 13h4" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M7.5 7.5h5v5h-5z" fill="currentColor"/>',
  '<path d="M2 4.5a8 3.5 0 0 1 16 0v11a8 3.5 0 0 1-16 0z" fill="currentColor"/><path d="M2 8q8 5 16 0M2 12.5q8 5 16 0" fill="none" stroke="#fff" stroke-width="1.7"/>',
  '<path d="M10 5v5M10 10H4v4M10 10h6v4" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M6.5 0h7v6h-7zM.5 13h7v6h-7zM12.5 13h7v6h-7z" fill="currentColor"/>',
  '<path d="M12.5 0L3 11.5h6L7.5 20 17 8h-6z" fill="currentColor"/>',
];
export const suitMark = s => `<svg class="mark" viewBox="0 0 20 20" style="color:${SUITS[s].color}" aria-hidden="true">${MARK[s]}</svg>`;
const mark = (s, x, y, size) => `<g transform="translate(${x} ${y}) scale(${size / 20})">${MARK[s]}</g>`;

// One rack unit, 50 wide and 9 tall, with the front its suit would have.
const FRONT = [
  '<path d="M4 3h26M4 6h26" stroke="#77868e" stroke-width="1.2"/>',
  '<path d="M4 2h7v5H4zM13 2h7v5h-7zM22 2h7v5h-7z" fill="#77868e"/>',
  '<path d="M4 3h3v3H4zM9 3h3v3H9zM14 3h3v3h-3zM19 3h3v3h-3zM24 3h3v3h-3z" fill="#0d1216" stroke="#77868e" stroke-width=".8"/>',
  '<circle cx="8" cy="4.5" r="2.4" fill="#0d1216" stroke="#77868e"/><circle cx="17" cy="4.5" r="2.4" fill="#0d1216" stroke="#77868e"/><circle cx="26" cy="4.5" r="2.4" fill="#0d1216" stroke="#77868e"/>',
];
export const LIGHT = ['#55b4ff', '#ffb04d', '#4ee08d', '#ff6d8e'];
const unit = (s, y) => `<g transform="translate(37 ${y})"><rect width="50" height="9" rx="1.2" fill="#414f57"/>${FRONT[s]}<path d="M35 3h11v3H35z" fill="${LIGHT[s]}"/></g>`;
const inside = (r, s) => {
  const c = LIGHT[s];
  if (r < 9) return Array.from({ length: r + 2 }, (_, i) => unit(s, 117 - i * 11)).join('');
  if (r === 9) // jack: a patch panel and its cables
    return `<rect x="37" y="20" width="50" height="20" rx="2" fill="#414f57"/><rect x="37" y="104" width="50" height="20" rx="2" fill="#414f57"/>`
      + [0, 1, 2, 3].map(i => `<circle cx="${43 + i * 12.5}" cy="30" r="3.5" fill="#0d1216"/><circle cx="${43 + i * 12.5}" cy="114" r="3.5" fill="#0d1216"/>`).join('')
      + `<g fill="none" stroke="${c}" stroke-width="4" stroke-linecap="round"><path d="M43 30C43 78 80 62 80.5 114M55.5 30C55 62 43 76 43 114M68 30C68 74 54 78 55.5 114M80.5 30C82 60 68 80 68 114"/></g>`;
  if (r === 10) // queen: a modular core switch, line cards upright
    return `<rect x="37" y="18" width="50" height="108" rx="2" fill="#414f57"/><rect x="41" y="22" width="42" height="12" rx="1" fill="#0d1216"/><path d="M45 28h20" stroke="${c}" stroke-width="3"/>`
      + [0, 1, 2, 3, 4].map(i => `<rect x="${41 + i * 8.6}" y="38" width="7.4" height="84" rx="1" fill="#26323a"/>${[0, 1, 2, 3, 4, 5, 6].map(k => `<rect x="${42.7 + i * 8.6}" y="${43 + k * 11}" width="4" height="6" fill="${(i * 3 + k) % 4 ? c : '#77868e'}"/>`).join('')}`).join('');
  if (r === 11) // king: a mainframe filling the whole cabinet
    return `<path d="M37 18h50v108H37z" fill="#414f57"/><path d="M37 62L87 36v22L37 84z" fill="${c}"/><path d="M37 92L87 66v6L37 98z" fill="${c}" opacity=".55"/><rect x="56" y="102" width="26" height="16" rx="1.5" fill="#0d1216"/><path d="M60 107h14M60 112h9" stroke="${c}" stroke-width="2"/>`;
  return `<rect x="37" y="18" width="50" height="108" rx="2" fill="#26323a"/><g style="color:${c}">${mark(s, 43, 53, 38)}</g>`; // ace: the door shut, one mark on it
};
const holes = x => Array.from({ length: 13 }, (_, i) => `<rect x="${x}" y="${19 + i * 8.3}" width="2" height="3" fill="#5d6c74"/>`).join('');
export function cardHTML(c, cls = '') {
  if (c === null || c < 0) return `<span class="pc ${cls}" role="img" aria-label="Face-down card"><svg viewBox="0 0 100 140"><rect x="1" y="1" width="98" height="138" rx="9" fill="#26323a" stroke="#0d1216" stroke-width="2"/><g stroke="#4d5d66" stroke-width="5" stroke-linecap="round" stroke-dasharray="0 9">${Array.from({ length: 13 }, (_, i) => `<path d="M${i % 2 ? 18.5 : 14} ${16 + i * 9}H87"/>`).join('')}</g><rect x="76" y="56" width="8" height="28" rx="4" fill="#f0c43c"/></svg></span>`;
  const r = rank(c), s = suit(c);
  return `<span class="pc ${cls}" role="img" aria-label="${cardName(c)}"><svg viewBox="0 0 100 140"><rect x="1" y="1" width="98" height="138" rx="9" fill="#f7f9f8" stroke="#0d1216" stroke-width="2"/>
    <g style="color:${SUITS[s].color}"><text x="17" y="34" text-anchor="middle" font-size="${r === 8 ? 27 : 33}" font-weight="800" fill="currentColor" ${r === 8 ? 'textLength="26" lengthAdjust="spacingAndGlyphs"' : ''}>${RANKS[r]}</text>${mark(s, 6, 43, 22)}</g>
    <rect x="30" y="11" width="64" height="120" rx="3" fill="#151c21"/>${holes(32)}${holes(90)}${inside(r, s)}</svg></span>`;
}
