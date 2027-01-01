// How a shore looks. Shared by the game and the rules card, so the card always shows the real board.
import { CARDS, ZONES, FAMILIES, WHEN, EFFECTS, effectOf, CROWDING, POOLS, powerText } from './data.js';
import { art } from './art.js';

export const timing = p => `<b class="timing on-${p.when}">${WHEN[p.when]}</b>`;
export const effect = p => `<b class="effect"><span class="sr">Effect: </span>${EFFECTS[effectOf(p)]}</b>`;

// c: { id, young, shoal }
export function creatureHTML(c, { tag = 'div', cls = '', attrs = '', extra = '' } = {}) {
  const d = CARDS[c.id];
  return `<${tag} class="creature ${cls}" ${attrs}>
    <span class="pic">${art(d)}<b class="pts">${d.pts}</b>${effect(d.power)}${extra}</span>
    <span class="body"><span class="name">${d.name}</span><span class="sr">${FAMILIES[d.fam]}.</span>
    <span class="pow">${timing(d.power)} ${powerText(d.power)}</span>
    <span class="brood" aria-label="${c.young} of ${d.room} young${c.shoal ? `, ${c.shoal} tucked` : ''}">${'<i class="full"></i>'.repeat(c.young)}${'<i></i>'.repeat(d.room - c.young)}${c.shoal ? `<em>${c.shoal} tucked</em>` : ''}</span></span></${tag}>`;
}

// tide: zone it is in. next: zone it goes to, or null once the game is over.
// work: attributes for the zone's button, or null to draw it without one. move: replaces the tide label.
// creature(c) draws a settled creature; pool(n) may draw an empty pool its own way, or give a note for it.
export function zoneHTML(zi, here, { tide, next, attrs = '', work = null, move = '', creature = creatureHTML, pool = () => ({}) }) {
  const z = ZONES[zi], on = tide === zi, over = next === null, y = z.yields[here.length] + (on ? 1 : 0);
  const act = `${z.act}<small>${y} ${z.gain === 'cards' && y === 1 ? 'card' : z.gain}${on ? ' with tide' : ''}</small>`;
  return `<section class="zone ${on ? 'tidal' : ''}" aria-label="${z.name}" ${attrs}>
      <div class="zhead"><h3>${z.name}</h3>
        ${work === null ? `<span class="btn work">${act}</span>` : `<button class="btn work" ${work}>${act}</button>`}
        ${move || (on ? '<span class="tag">Tide is here</span>' : next === zi ? '<span class="tag next">Tide next turn</span>' : '')}</div>
      ${on && !over ? `<span class="flow">Tide ${next > tide ? 'going out' : 'coming in'}</span>` : ''}
      ${Array.from({ length: POOLS }, (_, n) => {
        if (here[n]) return creature(here[n]);
        const first = n === here.length, { html, poor } = first ? pool(n) : {};
        return html || `<div class="pool">${poor ? 'Not enough food' : CROWDING[n] ? `${CROWDING[n]} extra food` : ''}${first && on && !poor ? '<span class="less">Tide: 1 less food</span>' : ''}</div>`;
      }).join('')}
    </section>`;
}
