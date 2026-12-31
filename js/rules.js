import { ZONES, CROWDING, FOODS, NOTES, goalPrize, WHEN, EFFECTS, deckFor } from './data.js';
import { foodIcon } from './art.js';
const row = (h, cells) => `<tr><th scope="row">${h}</th>${cells.map(c => `<td>${c}</td>`).join('')}</tr>`;
export const rulesHTML = `
<div class="rules">
  <div class="rules-top"><h2 id="rules-h">Rules card</h2><span><button class="btn small" id="print">Print</button> <button class="btn small" data-close>Close</button></span></div>
  <p class="big">Four moons of six turns. On your turn, settle one creature or work one zone. Most points at the end wins.</p>
  <div class="rules-grid">
    <section><h3>Settle a creature</h3>
      <p>Pay the food on the card and place it in the next free pool of a zone it can live in. Each zone holds four.</p>
      <p>The third creature in a zone costs ${CROWDING[2]} extra food, and the fourth costs ${CROWDING[3]}. Extra food can be any kind.</p>
      <p>Missing a food? Any 2 others replace it. The game pays for you, using what you have most of.</p></section>
    <section><h3>Work a zone</h3>
      <table><thead><tr><th scope="col">Creatures there</th>${[0, 1, 2, 3, 4].map(n => `<th scope="col">${n}</th>`).join('')}</tr></thead><tbody>
      ${ZONES.map(z => row(`${z.act}: ${z.gain}`, z.yields)).join('')}</tbody></table>
      <p>Then every “When worked” power in that zone runs, left to right. Young can go on any creature with room, anywhere on your shore.</p></section>
    <section><h3>The tide</h3>
      <p>After every round the tide moves: Splash line, Kelp bed, Drop-off, Kelp bed, and around again.</p>
      <p>In the tide’s zone, settling costs 1 less food and working gives 1 extra. When it arrives, each “When the tide arrives” power there runs for its owner.</p></section>
    <section><h3>Power timing</h3>
      <ul><li><b class="timing on-arrive">${WHEN.arrive}</b>: once, when you settle it.</li><li><b class="timing on-work">${WHEN.work}</b>: each time you work its zone.</li><li><b class="timing on-tide">${WHEN.tide}</b>: each time the tide reaches its zone.</li></ul>
      <p>The label on a creature’s picture says what its power deals in: ${Object.values(EFFECTS).join(', ')}. Point at or tap any card or settled creature to see it larger.</p>
      <p>Tucked cards go under a creature and are worth a point each.</p>
      <p>Cards flipped from the deck but not tucked are discarded. When the deck is empty, the next draw shuffles the discards into a new deck. If there are none, no more cards come from the deck.</p>
      <p>The deck grows with the table: ${deckFor(2).length} cards for 2 players, ${deckFor(3).length} for 3 and ${deckFor(4).length} for 4.</p></section>
    <section><h3>Moon goals</h3>
      <table><thead><tr><th scope="col">Moon</th><th scope="col">1</th><th scope="col">2</th><th scope="col">3</th><th scope="col">4</th></tr></thead><tbody>
      ${row('Most', [0, 1, 2, 3].map(m => goalPrize(m)[0]))}${row('Second', [0, 1, 2, 3].map(m => goalPrize(m)[1]))}</tbody></table>
      <p>Tied players all take the higher prize. A tie for most leaves no second prize. A count of zero scores nothing.</p></section>
    <section><h3>Final score</h3>
      <ul><li>Points printed on your creatures</li><li>1 for each young</li><li>1 for each tucked card</li><li>Your moon goals</li><li>Your secret note</li></ul>
      <p>If totals tie, the player with more food left wins.</p></section>
    <section><h3>Food</h3><ul class="plain">${Object.entries(FOODS).map(([k, v]) => `<li>${foodIcon(k)} ${v}</li>`).join('')}</ul>
      <p>The driftline holds 6 food at most. When it is empty, 6 more wash in.</p></section>
    <section><h3>Secret notes</h3><ul>${NOTES.map(n => `<li><b>${n.name}</b>: ${n.text}</li>`).join('')}</ul></section>
  </div>
</div>`;
