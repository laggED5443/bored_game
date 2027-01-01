// The page for choosing a game: a cupboard of boxes. The one you pull out stands beside it.
import { initSite, $, draw } from './site.js';
import { initPeople } from './people-ui.js';
import { watchWallet, wallet, claimed, money, DAILY } from './wallet.js';
import { cardHTML } from './cards.js';
import { art } from '../games/tideline/art.js';

const sea = (kind, c1, c2) => art({ art: kind, c1, c2 });
const octopus = sea('octopus', '#b5476b', '#f6c9b0');
// Each game is a folder in games/, and a class in games.css that gives its box its colours and lettering.
// small: the picture on the spine. big: the picture on the front.
const GAMES = [
  { id: 'tideline', name: 'Tideline', text: 'Build a shore of sea creatures around a moving tide.', players: '2 to 4 players, with friends or the computer',
    small: octopus, big: octopus + sea('crab', '#c2512f', '#ffd7a8') + sea('seahorse', '#e08a1e', '#7a3f10') },
  { id: 'poker', name: 'Rack Poker', text: 'Texas hold’em with a deck of server racks. Open a table and send your friends the link.', players: '2 to 6 players online, for Quantabucks',
    small: cardHTML(37), big: [38, 37, 36, 35, 34].map(c => cardHTML(c)).join('') },
  { id: 'blackjack', name: 'Blackjack', text: 'Get closer to 21 than a dealer who always holds on 17.', players: 'You against the computer, for Quantabucks',
    small: cardHTML(51), big: [51, 24].map(c => cardHTML(c)).join('') },
];

const CAT = `<svg viewBox="0 0 340 116" aria-hidden="true"><g fill="none" stroke-linecap="round"><path d="M285 92q34 4 30 50" stroke="#4b4a57" stroke-width="17"/></g>
  <path d="M58 116q0-60 84-64 150-14 160 40 4 24-22 24zM36 46l6-30 24 16h28l24-16 6 30q8 50-44 50T36 46z" fill="#4b4a57"/><path d="M52 107h56" stroke="#4b4a57" stroke-width="19" stroke-linecap="round"/>
  <g fill="none" stroke="#33323d" stroke-linecap="round"><path d="M188 52q8 20 2 34M218 50q10 18 4 36M248 54q10 14 6 32" stroke-width="10"/><path d="M80 32v14M68 33l3 10M92 33l-3 10" stroke-width="5"/><path d="M96 102v10M104 102v10" stroke-width="2.5"/></g>
  <path d="M50 58h20M90 58h20" stroke="#ffe08a" stroke-width="5" stroke-linecap="round"/><path d="M54 59a7 7 0 0 0 13 0M94 59a7 7 0 0 0 13 0" fill="#ffe08a"/><path d="M75 71h10l-5 6z" fill="#e0708f"/><path d="M70 85q10-7 20 0" fill="none" stroke="#ffe08a" stroke-width="3" stroke-linecap="round"/></svg>`;
const PIECES = '<svg viewBox="0 0 100 110" aria-hidden="true"><path d="M8 106q16-20 12-46h20q-4 26 12 46z" fill="#3f6fb5"/><circle cx="30" cy="46" r="17" fill="#3f6fb5"/><path d="M60 106q12-14 9-34h16q-3 20 9 34z" fill="#c9442f"/><circle cx="77" cy="62" r="13" fill="#c9442f"/></svg>';
// A coin for every 100,000 Quantabucks, until the jar is full.
const COINS = [[34, 160], [62, 163], [92, 160], [122, 162], [46, 140], [78, 142], [110, 139], [30, 120], [62, 119], [95, 120], [128, 122], [47, 99], [82, 98], [114, 100]];
function jarHTML(w) {
  const label = w ? money(w.balance) : '';
  return `<svg viewBox="0 0 160 180" aria-hidden="true"><path d="M34 8h92v20H34z" fill="#c9442f"/><path d="M28 28h104q18 14 18 40v94q0 18-18 18H28q-18 0-18-18V68q0-26 18-40z" fill="#fff" opacity=".45"/>
    ${COINS.slice(0, w ? Math.ceil(w.balance / 100_000) : 0).map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="17" ry="12" fill="#f0c43c" stroke="#9a6d00" stroke-width="3"/>`).join('')}<path d="M24 62v70" stroke="#fff" stroke-width="6" stroke-linecap="round"/>
    ${w ? `<path d="M14 56h132v32H14z" fill="#fff"/><text x="80" y="79" text-anchor="middle" font-size="${Math.min(23, 210 / label.length)}" font-weight="750" fill="#12303a">${label}</text>` : ''}</svg>${w ? `<span class="sr">You have ${label} Quantabucks</span>` : ''}`;
}

const spine = g => `<div class="slot"><button class="spine ${g.id}" data-game="${g.id}"><span class="name">${g.name}</span><span class="pic" aria-hidden="true">${g.small}</span></button></div>`;
$('#shelves').innerHTML = `${GAMES.map(spine).join('')}<div class="slot jar" id="jar"></div><div class="next-shelf"></div>
  <div class="slot"><button class="cat" id="cat"><span id="cat-says">Can’t decide? Ask me.</span>${CAT}</button></div><div class="slot pieces">${PIECES}</div>`;

let out;
function pull(g) {
  if (g === out) return;
  out = g;
  for (const b of document.querySelectorAll('.spine')) b.setAttribute('aria-pressed', b.dataset.game === g.id);
  $('#front').innerHTML = `<article class="front ${g.id}"><h2 class="name">${g.name}</h2><p>${g.text}</p><p class="players">${g.players}</p><div class="pic" aria-hidden="true">${g.big}</div><a class="btn" href="games/${g.id}/">Play ${g.name}</a></article>`;
}
function choose(g, says) { $('#cat-says').textContent = says; pull(g); $('#front').scrollIntoView({ block: 'nearest' }); } // on a phone the box is above the cupboard
$('#shelves').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.id !== 'cat') return choose(GAMES.find(g => g.id === b.dataset.game), 'Can’t decide? Ask me.');
  const others = GAMES.filter(g => g !== out);
  choose(others[Math.floor(Math.random() * others.length)], 'That one. Whatever.');
});
// The slot, because the first click lifts the box and the second can land just under it.
$('#shelves').addEventListener('dblclick', e => { const b = e.target.closest('.slot')?.querySelector('.spine'); if (b) location.href = `games/${b.dataset.game}/`; });
pull(GAMES[0]);

function paint(w) {
  draw($('#jar'), jarHTML(w));
  draw($('#daily'), !w ? '&nbsp;' : claimed(w) ? `You’ve collected today’s ${money(DAILY)} Quantabucks.` : `Finish any game today to add ${money(DAILY)} Quantabucks to the jar.`);
}
watchWallet(paint); paint(wallet.state);
initSite({ required: false }); // anyone may look at the shelf. Each game asks for an account itself
initPeople();
