// The home screen's beach, seen from above like the shore in the game: dry sand at the top, deep water at the bottom.
// Drawn once and centred, so waves keep their shape on every screen. --s in style.css is the size of one unit of the drawing:
// 1px, or more on a screen wider than the drawing.
import { art } from './art.js';

const W = 2400, H = 3000;
// Scalloped wave front: rounded lobes running up the beach, meeting in points that face the sea.
function front(y, amp, lobe, shift) {
  let d = '';
  for (let x = 0; x <= W; x += 12) {
    const at = (x + shift + 60 * Math.sin((x + shift * 3) / 310)) / lobe;
    const up = Math.sqrt(Math.abs(Math.sin(at * Math.PI))) * amp * (.75 + .25 * Math.sin(Math.floor(at) * 2.4 + shift));
    d += `${x ? 'L' : 'M'}${x} ${(y - up + 16 * Math.sin((x + shift) / 420)).toFixed(1)}`;
  }
  return d;
}
const layer = (cls, body) => `<svg class="${cls}" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${body}</svg>`;
const area = (d, fill) => `<path d="${d}V${H}H0z" fill="${fill}"/>`;
const noise = n => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };

function wave(cls, color, amp, lobe, shift) {
  const edge = front(90, amp, lobe, shift);
  // Froth left behind the front, thinning out toward the sea.
  const froth = Array.from({ length: 150 }, (_, i) => `<circle cx="${(noise(i + shift) * W).toFixed()}" cy="${(98 + noise(i + shift + 500) ** 2 * 62).toFixed()}" r="${(1.5 + noise(i + shift + 900) * 4).toFixed(1)}"/>`).join('');
  return layer(cls, area(edge, color)
    + `<g fill="none" stroke="#fff" stroke-linejoin="round"><path d="${front(112, amp * .8, lobe, shift + 14)}" stroke-width="3" opacity=".55" stroke-dasharray="70 16 26 22"/><path d="${edge}" stroke-width="9"/></g><g fill="#fff" opacity=".7">${froth}</g>`);
}

// What the last high tide left: weed and pebbles along the top of the wet sand.
const weed = Array.from({ length: 64 }, (_, i) => {
  const x = i * 38 + noise(i) * 26, y = 62 + 15 * Math.sin((x + 40) / 420) + noise(i + 70) * 20, c = ['#5f6b2c', '#7b5a2c', '#474f26'][i % 3];
  return i % 4 === 3 ? `<ellipse cx="${x.toFixed()}" cy="${y.toFixed()}" rx="${(4 + noise(i + 9) * 5).toFixed(1)}" ry="4" fill="#8f8375"/>`
    : `<path d="M${x.toFixed()} ${y.toFixed()}q9 -12 18 -2t20 -4M${(x + 12).toFixed()} ${(y - 4).toFixed()}q4 8 14 9" fill="none" stroke="${c}" stroke-width="4" stroke-linecap="round"/>`;
}).join('');

// Where a wading bird walked.
const tracks = Array.from({ length: 15 }, (_, i) => `<path transform="translate(${1210 + i * 56} ${238 - i * 13 + (i % 2) * 20}) rotate(${76 + 5 * Math.sin(i)})" d="M0 11V-11M0 3L-9 -8M0 3L9 -8"/>`).join('');

const found = [ // art, colours, left %, top (px or share of the water line), width, turn
  ['star', '#d9622b', '#ffd7a8', 58, '26%', 82, 14], ['bivalve', '#f4ebe0', '#c58f86', 1.5, '30%', 62, -24],
  ['hermit', '#c2512f', '#e8c48e', 93, '36%', 80, 0], ['snail', '#8d5a3b', '#f0d9ad', 4, '88%', 58, -8],
];

export const shoreScene = () => `<div class="sand">${layer('tracks', `<g fill="none" stroke="#a98d56" stroke-width="3" stroke-linecap="round">${tracks}</g>`)}
  ${found.map(([kind, c1, c2, x, y, w, r]) => `<span class="found found-${kind}" style="left:${x}%;top:calc(var(--waterline)*${parseFloat(y) / 100});width:calc(var(--s)*${w});rotate:${r}deg">${art({ art: kind, c1, c2 })}</span>`).join('')}</div>
  ${layer('wet', area(front(90, 26, 520, 40), '#b99a63') + weed)}
  ${wave('w1', '#8fd0c4', 58, 430, 130)}${wave('w2', '#35a5a8', 46, 360, 610)}${wave('w3', '#147f8c', 40, 480, 1040)}
  ${layer('w4', area(front(90, 30, 640, 300), '#0d4a66'))}`;
