// Sound effects, made in code: no audio files. Nothing here touches the page until unlock() is called.
// A sound is a list of layers: N is filtered noise (paper, felt), T is a tone that dies away (clay, wood, bells).
// t: start, d: length in seconds, f to f2: pitch, g: loudness, a: fade in, q: how narrow the noise is, h: strength of each overtone.
const RATE = 44100;
const N = (t, d, f, q, g, f2 = f, a = .002) => ({ noise: true, t, d, f, q, g, f2, a });
const T = (t, d, f, g, f2 = f, h = [1], a = .003) => ({ t, d, f, g, f2, h, a });
const many = (n, f) => Array.from({ length: n }, (_, i) => f(i)).flat();
const WOOD = [1, 0, 0, .22], BELL = [1, .35, .12, .08], HORN = [1, .7, .5, .3, .18];
const chip = (t, g = 1, p = 1) => [N(t, .012, 5200, 1, g * .6), T(t, .07, 2350 * p, g * .5), T(t, .05, 3870 * p, g * .32), T(t, .03, 5900 * p, g * .16)];
const thud = (t, g, f) => [T(t, .11, f, g, f * .55), N(t, .05, 420, .8, g * .7)];
const tune = (notes, gap, d, h, g = .5) => notes.map((f, i) => T(i * gap, d, f, g, f, h));

// Loudness, semitones up or down, layers.
export const SOUNDS = {
  bet: [.6, 0, [...thud(0, .8, 190), ...chip(.01, .35, .8)]],
  shuffle: [.5, -3, many(34, i => N(i * .017 + (i % 3) * .003, .022, 2600 + i * 45, 1.2, .5 + .5 * Math.sin(i / 34 * Math.PI)))],
  deal: [.5, -6, [N(0, .15, 3800, .9, .8, 1700, .03), N(.11, .04, 700, .8, .7)]],
  flip: [.6, -3, [N(0, .09, 1800, 1, .5, 5000, .05), N(.085, .03, 4800, .9, .7), T(.09, .4, 587, .22, 587, WOOD)]],
  turn: [.35, -3, [T(0, .07, 880, .6, 820, WOOD)]],
  win: [.6, 0, [392, 494, 587, 784].map((f, i) => T(i * .018, 1, f, .35, f, [1, .3, .1], .02))],
  blackjack: [.75, -3, [...tune([1047, 1319, 1568, 2093], .08, 1.1, BELL, .4), ...many(7, i => chip(.42 + i * .06, .3, 1 + i * .03))]],
  payout: [.6, -3, many(4, i => [...chip(i * .15, 1, 1 + i * .06), ...chip(i * .15 + .04, .4, 1.1 + i * .06)])],
  bust: [.6, 0, [T(0, .25, 311, .4, 294, HORN, .04), T(.24, .6, 277, .4, 208, HORN, .05)]],
  lose: [.45, -6, [N(0, .4, 1700, .7, .8, 600, .08), ...many(4, i => chip(.03 + i * .06, .5 - i * .1, .9 - i * .05))]],
  tie: [.45, 0, tune([523, 523], .15, .4, WOOD)],
};
export function samples([level, semitones, layers]) {
  const out = new Float32Array(Math.ceil((Math.max(...layers.map(l => l.t + l.d)) + .02) * RATE)), pitch = 2 ** (semitones / 12);
  let seed = 7; const random = () => (seed = seed * 16807 % 2147483647) / 1073741823.5 - 1; // the same noise every time
  for (const l of layers) {
    const n = Math.floor(l.d * RATE), from = Math.floor(l.t * RATE); let low = 0, band = 0, phase = 0;
    for (let i = 0; i < n; i++) {
      const x = i / n, f = pitch * l.f * (l.f2 / l.f) ** x, fade = Math.min(1, i / RATE / l.a) * Math.exp(-4.5 * x) * (1 - x); let v = 0;
      if (l.noise) { const k = 2 * Math.sin(Math.PI * Math.min(f, 7000) / RATE); low += k * band; band += k * (random() - low - band / l.q); v = band; }
      else { phase += 2 * Math.PI * f / RATE; l.h.forEach((g, j) => { v += g * Math.sin(phase * (j + 1)); }); }
      out[from + i] += v * fade * l.g;
    }
  }
  const peak = out.reduce((a, v) => Math.max(a, Math.abs(v)), 0);
  return out.map(v => v * level / peak);
}

const VOLUME = .7, GAP = .09; // GAP: the least time between two starts, so cards shown all at once are still heard one by one
let ctx = null, gain, ready, muted = false, last = 0;
const made = {}, playing = new Map(); // playing: each source and when it starts
export function mute(on) { muted = on; if (ctx) gain.gain.value = on ? 0 : VOLUME; if (on) cut(); }
// Browsers allow sound only after a click or a key press. Call this on each, as some pause it again later.
export function unlock() {
  try {
    if (!ctx) { ctx = new AudioContext(); gain = ctx.createGain(); gain.connect(ctx.destination); gain.gain.value = muted ? 0 : VOLUME; }
    if (ctx.state !== 'running' || !ready) { ready = ctx.resume(); ready.catch(() => {}); }
  } catch { ctx = null; /* no sound in this browser */ }
}
// Drops sounds that are still waiting to start. Ones being heard finish.
export function cut() { last = 0; if (ctx) for (const [s, at] of playing) if (at > ctx.currentTime) { s.stop(); playing.delete(s); } }
export function play(name, wait = 0, speed = 1) {
  if (muted || !ctx) return;
  const asked = performance.now();
  ready.then(() => {
    if (muted || performance.now() - asked > 400) return; // sound was held back: too late to fit what is on the table
    if (!made[name]) { const d = samples(SOUNDS[name]); made[name] = ctx.createBuffer(1, d.length, RATE); made[name].copyToChannel(d, 0); }
    const s = ctx.createBufferSource(), at = last = Math.max(ctx.currentTime + wait, last + GAP);
    s.buffer = made[name]; s.playbackRate.value = speed; s.connect(gain); s.onended = () => playing.delete(s); playing.set(s, at); s.start(at);
  }, () => {});
}
// Cards, each sounding slightly different.
export const playCards = (n, wait = 0) => { for (let i = 0; i < n; i++) play('deal', wait + i * .12, .94 + Math.random() * .12); };
