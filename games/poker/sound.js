// Poker's own sounds. The rest, and playing them, are in js/sound.js.
import { addSounds, N, T, many, chip, thud, tune, BELL, WOOD } from '../../js/sound.js';

addSounds({
  check: [.5, 0, [...thud(0, .8, 165), ...thud(.13, .6, 150)]], // two knocks on the table
  raise: [.65, 0, [...thud(0, .7, 170), ...many(4, i => chip(.01 + i * .055, .6 - i * .08, .85 + i * .07))]],
  allin: [.8, -2, [T(0, .7, 70, .7, 130, [1, .5, .2], .25), ...many(12, i => chip(.06 + i * .035 + (i % 3) * .008, .35 + (i % 4) * .08, .8 + i * .035)), ...thud(.52, 1, 120)]],
  fold: [.4, -6, [N(0, .2, 2600, .8, .7, 900, .04), N(.06, .16, 2000, .9, .5, 700, .03)]],
  collect: [.45, -4, [N(0, .3, 1500, .7, .5, 2600, .08), ...many(5, i => chip(.05 + i * .05 + (i % 2) * .012, .35, .85 + i * .05))]],
  bighand: [.75, -3, [...tune([523, 659, 784, 1047, 1319], .09, 1.2, BELL, .4), ...many(8, i => chip(.55 + i * .055, .25, 1 + i * .03))]],
  hurry: [.4, 0, [T(0, .09, 1175, .5, 1175, WOOD), T(.16, .09, 1175, .5, 1175, WOOD)]],
  join: [.35, 0, tune([440, 659], .1, .35, WOOD, .4)],
});
export * from '../../js/sound.js';
