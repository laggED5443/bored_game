// The server room: the cabinets you choose stakes from, the room behind them, and the poker table in it. Drawn in code.
import { LIGHT } from '../../js/cards.js';

const list = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
// A unit's front, 168 wide and 24 tall: vents, drives, ports or fans.
const FRONT = [
  '<path d="M12 9h86M12 15h86" stroke="#8b9aa2" stroke-width="2.6"/>',
  '<path d="M12 5h22v14H12zM39 5h22v14H39zM66 5h22v14H66z" fill="#77868e"/>',
  `<g fill="#0d1216" stroke="#8b9aa2" stroke-width="1.4">${list(6, i => `<path d="M${12 + i * 14} 7h9v10h-9z"/>`)}</g>`,
  `<g fill="#0d1216" stroke="#8b9aa2" stroke-width="2">${list(3, i => `<circle cx="${24 + i * 26}" cy="12" r="7"/>`)}</g>`,
];
const unit = (kind, y) => `<g transform="translate(16 ${y})"><rect width="168" height="24" rx="3" fill="#4a5a63"/>${FRONT[kind]}<path d="M118 8h38v8h-38z" fill="${LIGHT[kind]}"/></g>`;
// The inside of a cabinet with room for ten units, filled from the bottom.
export const rackArt = n => `<svg viewBox="0 0 200 290" aria-hidden="true">${list(10, i => i < n ? unit((i * 3 + n) % 4, 262 - i * 28) : `<path d="M16 ${285 - i * 28}h168" stroke="#33424b" stroke-width="2"/>`)}<path d="M6 0v290M194 0v290" stroke="#5d6c74" stroke-width="5" stroke-dasharray="5 9"/></svg>`;

const far = i => `<g transform="translate(${i * 96} 0)"><rect x="2" width="92" height="300" rx="4" fill="#18222a"/>${list(11, j => `<path d="M12 ${26 + j * 24}h72" stroke="#22303a" stroke-width="12"/>${(i * 5 + j * 3) % 4 ? '' : `<path d="M68 ${26 + j * 24}h10" stroke="${LIGHT[(i + j) % 4]}" stroke-width="3" opacity=".65"/>`}`)}</g>`;
export const ROOM = `<div class="room" aria-hidden="true"><svg class="far" viewBox="0 0 1536 300" preserveAspectRatio="xMidYMax slice">${list(16, far)}</svg>
  <svg class="floor" viewBox="0 0 1536 210" preserveAspectRatio="none"><path d="M0 0h1536v210H0z" fill="#3d4f59"/><path d="${list(33, i => `M${i * 96 - 768} 0L${768 + (i - 16) * 201.6} 210`)}M0 34h1536M0 84h1536M0 152h1536" stroke="#2f3f48" stroke-width="2.5"/></svg></div>`;
// The table top. Two sets of bulbs along the rail take turns when a big hand wins. Shapes come from style.css.
export const TABLE = '<div id="top" aria-hidden="true"><svg class="bulbs"><rect/><rect/></svg></div>';
