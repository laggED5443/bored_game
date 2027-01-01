// Tideline's own sounds: water, pebbles and shells. Playing them is in js/sound.js.
import { addSounds, N, T, tune, BELL } from '../../js/sound.js';

const SHELL = [1, 0, .3, 0, .12];
const bubble = (t, f, g, d = .09) => T(t, d, f, g, f * 1.9, [1], .004);
const clink = (t, f, g) => [T(t, .09, f, g, f, SHELL), N(t, .01, 5000, 1, g * .8)];
addSounds({
  settle: [.6, 0, [T(0, .1, 210, .7, 120), N(0, .28, 1300, .8, .55, 500, .01), bubble(.07, 380, .5), bubble(.15, 560, .32, .07)]],
  food: [.4, 0, [...clink(0, 2100, .5), ...clink(.045, 2650, .28)]],
  young: [.45, 0, [bubble(0, 420, .5), bubble(.09, 560, .5), bubble(.18, 750, .5, .11)]],
  card: [.4, -5, [N(0, .24, 2400, .8, .7, 1100, .06), N(.17, .05, 600, .8, .5)]],
  tide: [.5, 0, [N(0, 2, 320, .9, .9, 1000, .55), N(.55, 1.5, 2000, .7, .12, 900, .4), bubble(1.1, 480, .05), bubble(1.27, 620, .04)]],
  moon: [.6, 0, [N(0, 1.6, 600, .7, .35, 1600, .4), ...tune([587, 740, 880, 1175], .13, 1.2, BELL, .4)]],
});

// What to play between two of motion.js's snapshots, as [name, seconds to wait], soonest first.
// The waits match the flights there. Things that happen to several people at once sound like one.
const LAND = .57, SLIDE = .3;
export function heard(was, now) {
  const out = []; let food = 0, cards = 0, settled = false, young = false;
  if (now.tide !== was.tide) out.push(['tide', 0]);
  now.players.forEach((b, i) => {
    const a = was.players[i]; let fresh = 0, tucked = 0;
    if (b.goals > a.goals && !out.some(s => s[0] === 'moon')) out.push(['moon', 0]);
    for (const id in b.shore) {
      const o = a.shore[id], c = b.shore[id];
      if (!o) fresh++;
      if (!o || o.zi !== c.zi) { settled = true; continue; }
      if (c.young > o.young) young = true;
      tucked += Math.max(0, c.shoal - o.shoal);
    }
    food = Math.max(food, Object.keys(b.food).reduce((n, k) => n + Math.min(4, Math.max(0, b.food[k] - a.food[k])), 0));
    cards = Math.max(cards, tucked, b.hand - a.hand + fresh);
  });
  if (young) out.push(['young', 0]);
  for (let n = 0; n < Math.min(cards, 5); n++) out.push(['card', SLIDE + n * .11]);
  if (settled) out.push(['settle', LAND]);
  for (let n = 0; n < Math.min(food, 5); n++) out.push(['food', LAND + n * .09]);
  return out.sort((x, y) => x[1] - y[1]);
}
export * from '../../js/sound.js';
