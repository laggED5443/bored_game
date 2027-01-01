// The page for choosing a game.
import { initSite, $, draw } from './site.js';
import { initPeople } from './people-ui.js';
import { watchWallet, claimed, money, DAILY } from './wallet.js';
import { cardHTML } from './cards.js';
import { art } from '../games/tideline/art.js';

$('#show-tideline').innerHTML = [['octopus', '#b5476b', '#f6c9b0'], ['crab', '#c2512f', '#ffd7a8'], ['seahorse', '#e08a1e', '#7a3f10']].map(([kind, c1, c2]) => art({ art: kind, c1, c2 })).join('');
$('#show-poker').innerHTML = [38, 37, 36, 35, 34].map(c => cardHTML(c)).join('');
$('#show-blackjack').innerHTML = [51, 24].map(c => cardHTML(c)).join('');
watchWallet(w => draw($('#daily'), !w ? '&nbsp;' : claimed(w) ? `You’ve collected today’s ${money(DAILY)} Quantabucks.` : `Finish any game today to collect ${money(DAILY)} Quantabucks.`));
initSite();
initPeople();
