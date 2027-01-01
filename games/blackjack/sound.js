// Blackjack's own sounds. The rest, and playing them, are in js/sound.js.
import { addSounds, T, many, chip, tune, BELL, HORN } from '../../js/sound.js';

addSounds({
  blackjack: [.75, -3, [...tune([1047, 1319, 1568, 2093], .08, 1.1, BELL, .4), ...many(7, i => chip(.42 + i * .06, .3, 1 + i * .03))]],
  bust: [.6, 0, [T(0, .25, 311, .4, 294, HORN, .04), T(.24, .6, 277, .4, 208, HORN, .05)]],
});
export * from '../../js/sound.js';
