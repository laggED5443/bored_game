// Every creature is drawn in code: one drawing per body plan, tinted per species.
const eye = (x, y, r = 3) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff"/><circle cx="${x}" cy="${y}" r="${r * .55}" fill="#10272e"/>`;
const ring = (n, f, off = 0) => Array.from({ length: n }, (_, i) => f(i * 2 * Math.PI / n + off, i)).join('');
const pt = (a, r, cx = 50, cy = 40) => `${(cx + Math.cos(a) * r).toFixed(1)} ${(cy + Math.sin(a) * r).toFixed(1)}`;
const line = (d, c, w) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;

const draw = {
  crab: (a, b) => [0, 1, 2].map(i => line(`M34 ${46 + i * 4}L${20 - i * 2} ${44 + i * 8}L${14 + i * 3} ${54 + i * 7}M66 ${46 + i * 4}L${80 + i * 2} ${44 + i * 8}L${86 - i * 3} ${54 + i * 7}`, a, 4)).join('')
    + line('M34 40L22 30M66 40L78 30', a, 6) + `<path d="M22 32q-14-4-8-20l7 9 6-9q7 14-5 20zM78 32q14-4 8-20l-7 9-6-9q-7 14 5 20z" fill="${a}"/><path d="M26 44q2-16 24-16t24 16q-4 20-24 20T26 44z" fill="${a}"/>`
    + `<path d="M34 41q16-9 32 0" fill="none" stroke="${b}" stroke-width="4" stroke-linecap="round"/><circle cx="42" cy="52" r="2.5" fill="${b}"/><circle cx="58" cy="52" r="2.5" fill="${b}"/>` + eye(43, 27) + eye(57, 27),
  hermit: (a, b) => `<path d="M40 58q-4-34 22-44 4 8 12 10 14 8 12 34z" fill="${b}"/>` + line('M52 28q12 4 26 0M46 42q18 6 38 0', '#0002', 3)
    + line('M40 56L26 66M46 58L38 70M34 50L16 56', a, 5) + `<ellipse cx="36" cy="50" rx="13" ry="10" fill="${a}"/><path d="M18 58q-12 0-12-13l8 5 2-9q10 6 2 17z" fill="${a}"/>` + eye(28, 40) + eye(38, 38),
  shrimp: (a, b) => line('M24 34Q8 22 6 8M26 32Q18 14 22 4', a, 1.8) + line('M36 50l-6 14M44 54l-4 14M54 56v13M62 54l4 13', a, 3)
    + `<path d="M18 38q12-18 38-14 26 4 26 28l10 8-4 4 2 8-14-8q-4-12-20-10-28 2-38-16z" fill="${a}"/>` + line('M44 24q-6 14 0 28M58 25q-4 12 0 28M70 32q-6 8-6 20', b, 3) + eye(28, 34),
  barnacle: (a, b) => [[30, 60, 22], [66, 62, 24], [49, 40, 20]].map(([x, y, s]) => `<path d="M${x - s} ${y + 12}L${x - s * .4} ${y - s * .8}H${x + s * .4}L${x + s} ${y + 12}z" fill="${a}"/><path d="M${x - s * .4} ${y - s * .8}L${x} ${y - s * .1} ${x + s * .4} ${y - s * .8}z" fill="#10272e"/>` + line(`M${x - 4} ${y - s * .3}L${x - s * .7} ${y + 10}M${x + 4} ${y - s * .3}L${x + s * .7} ${y + 10}`, b, 2.5)).join(''),
  limpet: (a, b) => `<path d="M12 64Q28 20 52 16q22 6 36 48-38 10-76 0z" fill="${a}"/>` + line('M51 20L26 62M52 20L42 65M53 20l5 45M54 20l20 42', b, 3),
  snail: (a, b) => `<path d="M10 66q2-12 18-12h50q12 2 14 12z" fill="${b}"/>` + line('M18 56l-6-14M26 55l-2-15', b, 3) + `<circle cx="56" cy="38" r="25" fill="${a}"/>` + line('M56 38q6-6 9 2t-10 12-20-12 18-22 27 20', b, 3.5) + eye(12, 41, 2.5) + eye(24, 39, 2.5),
  bivalve: (a, b) => `<path d="M50 70L42 64Q6 52 12 32 24 8 50 10t38 22q6 20-30 32z" fill="${a}"/>` + line('M50 62L22 30M50 62L36 18M50 62V16M50 62l14-44M50 62l28-32', b, 3),
  slug: (a, b) => ring(9, (_, i) => line(`M${28 + i * 6} 50q${-4 + i} -16 ${i % 2 ? 6 : -2} -${22 + (i % 3) * 4}`, b, 5)) + `<path d="M8 60q4-16 20-16h36q18 2 28 18-40 8-84-2z" fill="${a}"/>` + line('M18 46l-6-14M25 45l-1-15', a, 4) + eye(20, 53, 2.5),
  octopus: (a, b) => [0, 1, 2, 3, 4, 5].map(i => line(`M${34 + i * 6.4} 46q${(i - 2.5) * 7} 12 ${(i - 2.5) * 9} 22t${(i - 2.5) * 4} 4`, a, 7)).join('') + `<path d="M28 42q-4-34 22-34t22 34q-4 14-22 14T28 42z" fill="${a}"/><circle cx="40" cy="20" r="3" fill="${b}"/><circle cx="54" cy="16" r="4" fill="${b}"/><circle cx="62" cy="26" r="2.5" fill="${b}"/>` + eye(41, 40, 4.5) + eye(59, 40, 4.5),
  fish: (a, b) => `<path d="M70 40L94 20q-6 20 0 40z" fill="${b}"/><path d="M34 22q14-16 34 4zM40 58q8 12 20 0z" fill="${b}"/><path d="M8 42q16-24 40-22 20 2 30 20-12 20-34 21Q22 62 8 42z" fill="${a}"/>` + line('M42 30q8 10 0 22M54 30q8 10 0 20', b, 3.5) + eye(24, 37, 4),
  eel: (a, b) => line('M14 26Q40 8 52 32T88 56', a, 14) + line('M36 21Q46 22 52 35T86 57', b, 3) + eye(17, 24, 3) + line('M8 31l8 1', '#10272e', 1.5),
  seahorse: (a, b) => line('M50 44Q62 60 48 68t-10-6 6-3', a, 6) + `<path d="M42 26q-4-18 12-20 12 2 10 16-2 8 0 14 0 18-14 18-10-6-4-20z" fill="${a}"/>` + line('M46 18L28 24', a, 7) + line('M58 34l12 2-10 8', b, 4) + line('M46 40h12M46 47h11', b, 2.5) + eye(51, 16, 3),
  star: (a, b) => `<path d="M${ring(10, (t, i) => (i ? 'L' : '') + pt(t, i % 2 ? 15 : 35), -Math.PI / 2)}z" fill="${a}" stroke="${a}" stroke-width="8" stroke-linejoin="round"/>` + ring(5, t => [11, 20, 29].map(r => `<circle cx="${pt(t, r).replace(' ', '" cy="')}" r="2.3" fill="${b}"/>`).join(''), -Math.PI / 2) + `<circle cx="50" cy="40" r="3" fill="${b}"/>`,
  sunstar: (a, b) => `<path d="M${ring(22, (t, i) => (i ? 'L' : '') + pt(t, i % 2 ? 21 : 36), -Math.PI / 2)}z" fill="${a}" stroke="${a}" stroke-width="4" stroke-linejoin="round"/>` + ring(11, t => line(`M${pt(t, 19)}L${pt(t, 30)}`, b, 2.5), -Math.PI / 2) + `<circle cx="50" cy="40" r="13" fill="none" stroke="${b}" stroke-width="3"/><circle cx="50" cy="40" r="4" fill="${b}"/>`,
  urchin: (a, b) => ring(24, (t, i) => line(`M${pt(t, 18)}L${pt(t, i % 2 ? 34 : 38)}`, i % 2 ? b : a, 3)) + `<circle cx="50" cy="40" r="22" fill="${a}"/>` + ring(5, t => line(`M${pt(t, 7)}L${pt(t, 18)}`, b, 3)),
  anemone: (a, b) => [...Array(9)].map((_, i) => line(`M${34 + i * 4} 40Q${20 + i * 7.5} 28 ${14 + i * 9} ${22 - 10 * Math.sin(i / 8 * Math.PI)}`, i % 2 ? b : a, 6)).join('') + `<path d="M32 38h36q-4 18 8 32H24q12-14 8-32z" fill="${a}"/><ellipse cx="50" cy="38" rx="19" ry="6" fill="${b}"/>`,
  jelly: (a, b) => [0, 1, 2, 3, 4].map(i => line(`M${30 + i * 10} 38q${i % 2 ? 7 : -7} 10 0 20t0 16`, i % 2 ? b : a, 3.5)).join('') + `<path d="M18 38Q18 8 50 8t32 30q-8 6-16 0-8 6-16 0-8 6-16 0-8 6-16 0z" fill="${a}"/>` + line('M36 30q0-12 6-14M50 30V14M64 30q0-12-6-14', b, 3),
  coral: (a, b) => line('M50 74V44L34 28V14M50 50l20-16V16M42 36L24 34V22M62 40l20-4V24M50 44V12', a, 9) + line('M50 70V46M34 28V16M70 32V18M50 40V14', b, 2.5),
};
export const art = c => `<svg class="art" viewBox="0 0 100 80" aria-hidden="true">${draw[c.art](c.c1, c.c2)}</svg>`;

const foodPath = {
  p: '<circle cx="8" cy="8" r="6.5" fill="#f0c43c"/><circle cx="6" cy="7" r="1.6" fill="#7a5a00"/><circle cx="10.5" cy="9.5" r="1.3" fill="#7a5a00"/>',
  a: '<path d="M8 15C2 10 3 4 8 1c5 3 6 9 0 14z" fill="#4f9a3a"/><path d="M8 13V5" stroke="#d9f0c0" stroke-width="1.4"/>',
  s: '<path d="M1 8l4 3.500q7 4 10-3.500-3-7.500-10-3.500z" fill="#d6336c"/><path d="M11 4v8" stroke="#fff" stroke-width="1.300"/>',
};
export const foodIcon = k => `<svg class="food" viewBox="0 0 16 16" aria-hidden="true">${foodPath[k]}</svg>`;

// Icons for what a power gives and when it runs.
const icon = d => `<svg class="ic" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const effectPath = {
  food: '<g stroke="none"><circle cx="10" cy="5.5" r="4" fill="#f0c43c"/><circle cx="5.5" cy="13.5" r="4" fill="#4f9a3a"/><circle cx="14.5" cy="13.5" r="4" fill="#d6336c"/></g>',
  young: '<g stroke="#c2255c"><circle cx="6" cy="13" r="3.5" fill="#c2255c"/><circle cx="14" cy="13" r="3.5"/><circle cx="10" cy="6" r="3.5" fill="#c2255c"/></g>',
  cards: '<rect x="3" y="5" width="9" height="12" rx="2"/><path d="M8 2.5h7a2 2 0 0 1 2 2V14"/>',
  tuck: '<rect x="3" y="2.5" width="14" height="8" rx="2" fill="currentColor"/><path d="M5.5 14v1.5a2 2 0 0 0 2 2h5a2 2 0 0 0 2-2V14"/>',
  move: '<path d="M10 2v16M6.5 5.5L10 2l3.5 3.5M6.5 14.5L10 18l3.5-3.5"/>',
};
const timingPath = {
  arrive: '<path d="M10 2v10M6 8.5l4 4 4-4M3 17h14"/>',
  work: '<path d="M16 10a6 6 0 1 1-2-4.5M14.5 2v4h-4"/>',
  tide: '<path d="M2 8q4-5 8 0t8 0M2 14q4-5 8 0t8 0"/>',
};
export const effectIcon = k => icon(effectPath[k]);
export const timingIcon = k => icon(timingPath[k]);
