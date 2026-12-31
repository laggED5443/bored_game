import { CARDS, ZONES, CROWDING, FOODS, NOTES, TIDE_PATH, MOONS, ROUNDS, goalPrize, WHEN, EFFECTS, deckFor } from './data.js';
import { score } from './engine.js';
import { art, foodIcon, effectIcon } from './art.js';
import { creatureHTML, zoneHTML } from './board.js';

const row = (h, cells) => `<tr><th scope="row">${h}</th>${cells.map(c => `<td>${c}</td>`).join('')}</tr>`;
const moons = Array.from({ length: MOONS }, (_, m) => m);

// The example shore, drawn by the same code as the board in play. Its points are counted by the engine.
const settled = (name, young, shoal = 0) => ({ id: CARDS.findIndex(c => c.name === name), young, shoal });
export const EXAMPLE = [[settled('Shore crab', 3), settled('Blue mussel', 0, 2)], [settled('Painted topshell', 2)], [settled('Common octopus', 1)]];
const worth = shore => score({ shore, goals: [], note: null }).total;
const tide = TIDE_PATH[1], next = TIDE_PATH[2];
const tagged = c => creatureHTML(c, { extra: `<b class="worth">${worth([[c]])} pts</b>` });
const shore = `<div class="shore"><div class="water" style="--level:${tide}"></div><div class="zones">${ZONES.map((_, zi) => zoneHTML(zi, EXAMPLE[zi], { tide, next, creature: tagged })).join('')}</div></div>`;

const chart = `<div class="tides"><div class="tide-names" aria-hidden="true">${ZONES.map(z => `<span>${z.name}</span>`).join('')}</div>${moons.map(m => {
  const path = Array.from({ length: ROUNDS }, (_, r) => TIDE_PATH[(m * ROUNDS + r) % TIDE_PATH.length]);
  return `<div><div class="bars" role="img" aria-label="Tide each round: ${path.map(z => ZONES[z].name).join(', ')}">${path.map(z => `<i style="height:${(ZONES.length - z) / ZONES.length * 100}%"></i>`).join('')}</div><b>Moon ${m + 1}</b><span>goal pays ${goalPrize(m)[0]}</span></div>`;
}).join('')}</div>`;

export const rulesHTML = `
<div class="rules">
  <div class="rules-top"><h2 id="rules-h">How to play</h2><span><button class="btn small" id="print">Print</button> <button class="btn small" data-close>Close</button></span></div>
  <div class="aim"><h3>Have the most points after four moons</h3><p>Settle sea creatures on your shore and raise their young. Those two make most of your score.</p></div>
  <h3 class="part">What scores on your shore</h3>
  ${shore}
  <div class="count"><b>${worth(EXAMPLE)} points</b><p>Each creature scores <b class="corner">${CARDS[EXAMPLE[0][0].id].pts}</b> its corner number, <i class="dot"></i> 1 for each filled dot (a young) and 1 for each tucked card. Moon goals and your secret note are added on top.</p></div>
  <h3 class="part">Each round</h3>
  <ol class="round">
    <li><h4>You take one turn</h4><p>Do <b>one</b> of these:</p>
      <div class="either"><div>${art(CARDS[EXAMPLE[0][0].id])}<h4>Settle a creature</h4><p>Pay food, place a card from your hand.</p></div><b>or</b>
      <div><span class="gains">${effectIcon('food')}${effectIcon('young')}${effectIcon('cards')}</span><h4>Work a zone</h4><p>Splash line gives food, Kelp bed raises young, Drop-off gives cards. Creatures there add their powers.</p></div></div></li>
    <li><h4>Everyone else takes one</h4><p>Then the round is over.</p></li>
    <li><h4>The tide moves</h4><p>In its new zone, settling costs 1 less food and working gives 1 extra.</p></li>
  </ol>
  <h3 class="part">The whole game: ${MOONS} moons of ${ROUNDS} rounds</h3>
  ${chart}
  <p class="caption">Each bar is one round, and its height shows where the tide is. When a moon ends, its goal is scored. After moon ${MOONS}, add your secret note and count up.</p>
  <h3 class="part lookup">Look it up</h3>
  <div class="rules-grid">
    <section><h4>Setting up</h4>
      <p>You begin with 4 cards and 1 of each food. Choose 1 more food, then keep one of two secret notes.</p></section>
    <section><h4>Paying for a creature</h4>
      <p>Pay the food on the card and place it in the next free pool of a zone it can live in. Each zone holds four.</p>
      <p>The third creature in a zone costs ${CROWDING[2]} extra food and the fourth costs ${CROWDING[3]}, of any kind.</p>
      <p>Missing a food? Any 2 others replace it. The game pays for you, using what you have most of.</p></section>
    <section><h4>What working a zone gives</h4>
      <table><thead><tr><th scope="col">Creatures there</th>${[0, 1, 2, 3, 4].map(n => `<th scope="col">${n}</th>`).join('')}</tr></thead><tbody>
      ${ZONES.map(z => row(`${z.act}: ${z.gain}`, z.yields)).join('')}</tbody></table>
      <p>Then each “When worked” power in that zone runs, left to right. Young can go on any creature with room, anywhere on your shore.</p></section>
    <section><h4>When powers run</h4>
      <ul><li><b class="timing on-arrive">${WHEN.arrive}</b> once, when you settle it</li><li><b class="timing on-work">${WHEN.work}</b> each time you work its zone</li><li><b class="timing on-tide">${WHEN.tide}</b> each time the tide reaches its zone</li></ul>
      <p>The label on a creature’s picture says what its power deals in: ${Object.values(EFFECTS).join(', ')}. In play, point at or tap any card or settled creature to see it larger.</p></section>
    <section><h4>Moon goal points</h4>
      <table><thead><tr><th scope="col">Moon</th>${moons.map(m => `<th scope="col">${m + 1}</th>`).join('')}</tr></thead><tbody>
      ${row('Most', moons.map(m => goalPrize(m)[0]))}${row('Second', moons.map(m => goalPrize(m)[1]))}</tbody></table>
      <p>Tied players all take the higher prize. A tie for most leaves no second prize. A count of zero scores nothing.</p></section>
    <section><h4>Food and the driftline</h4><ul class="plain">${Object.entries(FOODS).map(([k, v]) => `<li>${foodIcon(k)} ${v}</li>`).join('')}</ul>
      <p>The driftline holds 6 food at most. When it is empty, 6 more wash in.</p></section>
    <section><h4>Cards and the deck</h4>
      <p>Tucked cards go under a creature. Cards flipped from the deck but not tucked are discarded. When the deck is empty, the next draw shuffles the discards into a new deck. If there are none, no more cards come from the deck.</p>
      <p>The deck has ${deckFor(2).length} cards for 2 players, ${deckFor(3).length} for 3 and ${deckFor(4).length} for 4.</p></section>
    <section><h4>Order and ties</h4>
      <p>A different player goes first each moon. If final totals tie, the player with more food left wins.</p></section>
    <section><h4>Secret notes</h4><ul>${NOTES.map(n => `<li><b>${n.name}</b>: ${n.text}</li>`).join('')}</ul></section>
  </div>
</div>`;
