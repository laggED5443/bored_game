// All game content lives here. Card text is generated from the power spec,
// so what a card says and what it does cannot drift apart.
export const ZONES = [
  { id: 'S', name: 'Splash line', act: 'Forage', gain: 'food', yields: [1, 2, 2, 3, 3] },
  { id: 'K', name: 'Kelp bed', act: 'Nurture', gain: 'young', yields: [2, 2, 3, 3, 4] },
  { id: 'D', name: 'Drop-off', act: 'Survey', gain: 'cards', yields: [1, 2, 2, 3, 3] },
];
export const FOODS = { p: 'plankton', a: 'algae', s: 'scraps' };
export const TIDE_PATH = [0, 1, 2, 1];
export const POOLS = 4, MOONS = 4, ROUNDS = 6;
export const CROWDING = [0, 0, 1, 2]; // extra food, of any kind, for the 1st..4th pool

const w = (op, o = {}) => ({ when: 'work', op, n: 1, ...o });
const t = (op, o = {}) => ({ when: 'tide', op, n: 1, ...o });
const r = (op, o = {}) => ({ when: 'arrive', op, n: 1, ...o });

// name, zones, cost, points, room for young, family, power, art, colour, second colour, fewest players it is used with (2 if left out)
const rows = [
  ['Shore crab', 'S', 's', 2, 3, 'crustacean', w('food', { k: 's' }), 'crab', '#5f8a4c', '#c8d977'],
  ['Hermit crab', 'SK', 'a', 1, 2, 'crustacean', w('wander'), 'hermit', '#d9653b', '#b98f6b'],
  ['Edible crab', 'KD', 'ss', 4, 3, 'crustacean', w('hunt', { max: 3 }), 'crab', '#b5533c', '#f0b79a'],
  ['Spider crab', 'D', 'ssa', 5, 3, 'crustacean', r('draw', { n: 2 }), 'crab', '#c9743f', '#f3d1a0'],
  ['Velvet crab', 'SK', 'sa', 3, 3, 'crustacean', t('food', { k: 's' }), 'crab', '#3f5a8a', '#d94f4f'],
  ['Porcelain crab', 'S', 'p', 1, 4, 'crustacean', t('young', { where: 'self' }), 'crab', '#8f7f9c', '#e4d6ec'],
  ['Common prawn', 'SK', 'p', 1, 4, 'crustacean', w('share', { k: 'p' }), 'shrimp', '#e39a86', '#fbdccf'],
  ['Cleaner shrimp', 'KD', 'pp', 3, 3, 'crustacean', w('young', { where: 'zone' }), 'shrimp', '#d63a4a', '#ffffff'],
  ['Mantis shrimp', 'D', 'sss', 7, 2, 'crustacean', w('hunt', { max: 4 }), 'shrimp', '#2f9e78', '#f0a03c'],
  ['European lobster', 'D', 'ssp', 6, 3, 'crustacean', r('young', { n: 2, where: 'any' }), 'shrimp', '#2f4a7c', '#7fa3d8'],
  ['Sand hopper', 'S', 'a', 0, 5, 'crustacean', w('food', { k: 'a' }), 'shrimp', '#c2a56b', '#eedfb5'],
  ['Acorn barnacle', 'S', 'p', 2, 5, 'crustacean', t('shoalDeck'), 'barnacle', '#a7a3b5', '#ece9f3'],

  ['Common limpet', 'S', 'a', 2, 3, 'mollusc', w('trade', { k: 'a', gain: 'young' }), 'limpet', '#9b8d6e', '#e2d7b4'],
  ['Dog whelk', 'S', 's', 3, 2, 'mollusc', w('hunt', { max: 2 }), 'snail', '#d8cfb8', '#8a7452'],
  ['Flat periwinkle', 'SK', 'a', 1, 4, 'mollusc', w('food', { k: 'a' }), 'snail', '#e8bd32', '#a37a10'],
  ['Painted topshell', 'K', 'aa', 4, 3, 'mollusc', r('food', { k: 'p', n: 2 }), 'snail', '#d977a5', '#8b3b67'],
  ['Blue mussel', 'S', 'p', 1, 5, 'mollusc', w('shoal'), 'bivalve', '#34507d', '#8fb0dc'],
  ['King scallop', 'KD', 'pp', 4, 4, 'mollusc', w('wander'), 'bivalve', '#e08261', '#fbd7c1'],
  ['Native oyster', 'K', 'pp', 3, 5, 'mollusc', t('young', { where: 'self' }), 'bivalve', '#9aa39a', '#e3e8dd'],
  ['Sea hare', 'K', 'aa', 3, 4, 'mollusc', w('drift'), 'slug', '#7d4b5e', '#c98ba2'],
  ['Opal nudibranch', 'KD', 'sa', 4, 2, 'mollusc', w('trade', { k: 's', gain: 'cards' }), 'slug', '#4bb6c9', '#f08a2c'],
  ['Common octopus', 'D', 'ssa', 6, 2, 'mollusc', w('draw'), 'octopus', '#c0503f', '#f2a58c'],
  ['Curled octopus', 'KD', 'ss', 5, 2, 'mollusc', w('hunt', { max: 3 }), 'octopus', '#dd8a3e', '#fbd49a'],
  ['Cuttlefish', 'KD', 'sp', 4, 3, 'mollusc', t('draw'), 'octopus', '#8a6fb0', '#d9c8f0'],

  ['Common blenny', 'S', 's', 2, 3, 'fish', w('drift'), 'fish', '#7c8a4f', '#c9d08d'],
  ['Rock goby', 'S', 'p', 1, 3, 'fish', r('food', { k: 's', n: 2 }), 'fish', '#5b5668', '#e8a64a'],
  ['Corkwing wrasse', 'K', 'sa', 4, 4, 'fish', w('young', { where: 'self' }), 'fish', '#2f9b8d', '#e2703a'],
  ['Cuckoo wrasse', 'KD', 'sp', 5, 3, 'fish', r('young', { n: 2, where: 'any' }), 'fish', '#2b6fd0', '#f28b24'],
  ['Lumpsucker', 'SK', 'pp', 3, 5, 'fish', w('young', { where: 'self' }), 'fish', '#c9518a', '#f3b3cf'],
  ['Long-snouted seahorse', 'K', 'pp', 4, 3, 'fish', w('food', { k: 'p' }), 'seahorse', '#e0b13a', '#8f6a14'],
  ['Greater pipefish', 'K', 'pa', 3, 3, 'fish', w('young', { where: 'zone' }), 'eel', '#8c9b4a', '#d6dc9b'],
  ['Conger eel', 'D', 'sss', 7, 2, 'fish', w('hunt', { max: 5 }), 'eel', '#4c5a6e', '#a9b7ca'],
  ['Butterfish', 'SK', 'a', 2, 3, 'fish', t('drift'), 'eel', '#b98236', '#f1d18c'],
  ['John Dory', 'D', 'ssp', 6, 3, 'fish', w('trade', { k: 'p', gain: 'cards' }), 'fish', '#a8944a', '#eadb9c'],
  ['Sand eel', 'KD', 'p', 1, 4, 'fish', w('shoal'), 'eel', '#7fa9b8', '#e2f1f4'],
  ['Lesser weever', 'SD', 's', 3, 2, 'fish', r('drift', { n: 2 }), 'fish', '#c8a66a', '#6f5426'],

  ['Common starfish', 'SK', 's', 3, 2, 'spiny', w('hunt', { max: 2 }), 'star', '#e8793a', '#ffd0a6'],
  ['Spiny starfish', 'KD', 'ss', 5, 2, 'spiny', w('shoalDeck'), 'star', '#6f8fb8', '#e3ecf7'],
  ['Cushion star', 'S', 'a', 2, 3, 'spiny', w('share', { k: 'a' }), 'star', '#8aa05a', '#e7edc0'],
  ['Bloody Henry', 'KD', 'pa', 4, 3, 'spiny', r('kin', { fam: 'spiny' }), 'star', '#a92c4b', '#f0a5b6'],
  ['Brittle star', 'D', 'p', 1, 4, 'spiny', w('wander'), 'star', '#b0744f', '#f1d7b7'],
  ['Green urchin', 'S', 'a', 1, 4, 'spiny', w('trade', { k: 'a', gain: 'young' }), 'urchin', '#6f9a45', '#d3e59a'],
  ['Edible urchin', 'K', 'aa', 4, 3, 'spiny', w('food', { k: 'a' }), 'urchin', '#c06a9b', '#f6d3e5'],
  ['Sea potato', 'D', 'pa', 4, 3, 'spiny', t('food', { k: 'p' }), 'urchin', '#c9ab6d', '#f3e5bd'],
  ['Feather star', 'D', 'pp', 5, 3, 'spiny', w('draw'), 'star', '#d8a024', '#fff0b8'],

  ['Beadlet anemone', 'S', 's', 2, 4, 'soft', t('young', { where: 'self' }), 'anemone', '#b8283f', '#f38a94'],
  ['Snakelocks anemone', 'SK', 'pa', 3, 4, 'soft', w('share', { k: 's' }), 'anemone', '#6fae5c', '#b06cc7'],
  ['Strawberry anemone', 'SK', 'sp', 4, 3, 'soft', r('kin', { fam: 'soft' }), 'anemone', '#d13b5b', '#d9e36b'],
  ['Plumose anemone', 'D', 'pp', 4, 4, 'soft', w('trade', { k: 'p', gain: 'young' }), 'anemone', '#e6a06d', '#fff3e4'],
  ['Moon jelly', 'KD', 'p', 2, 3, 'soft', w('wander'), 'jelly', '#9db7e8', '#d8a5dc'],
  ['Compass jelly', 'D', 'ps', 5, 2, 'soft', t('hunt', { max: 4 }), 'jelly', '#e6b28a', '#8e4a2b'],
  ['Barrel jelly', 'D', 'ppp', 7, 2, 'soft', w('share', { k: 'p' }), 'jelly', '#a5cfd6', '#5a5fc0'],
  ["Dead man's fingers", 'KD', 'pp', 3, 5, 'soft', t('young', { where: 'zone' }), 'coral', '#f2dcc3', '#e09a6a'],
  ['Pink sea fan', 'D', 'ppa', 6, 4, 'soft', r('young', { n: 3, where: 'any' }), 'coral', '#e0568f', '#ffc3da'],

  // Only in games of 3 or more.
  ['Masked crab', 'SD', 's', 2, 3, 'crustacean', r('drift', { n: 2 }), 'crab', '#d9b48a', '#8c5a3a', 3],
  ['Squat lobster', 'KD', 'sp', 4, 3, 'crustacean', t('hunt', { max: 3 }), 'shrimp', '#c8452f', '#4a78c2', 3],
  ['Skeleton shrimp', 'K', 'a', 1, 4, 'crustacean', t('young', { where: 'self' }), 'shrimp', '#a8b06a', '#e6ebc0', 3],
  ['Goose barnacle', 'S', 'pp', 3, 5, 'crustacean', w('drift'), 'barnacle', '#8d98a8', '#f0e2c0', 3],
  ['Blue-rayed limpet', 'K', 'a', 2, 3, 'mollusc', w('food', { k: 'a' }), 'limpet', '#a8793f', '#3fa9e8', 3],
  ['Common whelk', 'KD', 'ss', 5, 2, 'mollusc', t('shoalDeck'), 'snail', '#d9c7a0', '#8f8468', 3],
  ['Common cockle', 'S', 'p', 1, 5, 'mollusc', t('food', { k: 'p' }), 'bivalve', '#ead9b0', '#b08a55', 3],
  ['Sea lemon', 'SK', 'sa', 3, 4, 'mollusc', r('young', { n: 2, where: 'any' }), 'slug', '#e6c53c', '#a86f2a', 3],
  ['Ballan wrasse', 'K', 'ssa', 6, 3, 'fish', w('hunt', { max: 3 }), 'fish', '#8a5a3c', '#d9b25f', 3],
  ['Shanny', 'SK', 'a', 1, 4, 'fish', w('wander'), 'fish', '#6f7a5a', '#b9c49a', 3],
  ['Red gurnard', 'D', 'sp', 5, 2, 'fish', w('food', { k: 's' }), 'fish', '#d8503a', '#f6b08c', 3],
  ['Sea stickleback', 'SK', 'p', 2, 3, 'fish', w('young', { where: 'self' }), 'fish', '#8f9a3e', '#dfe39a', 3],
  ['Common sunstar', 'KD', 'ssp', 6, 2, 'spiny', w('hunt', { max: 4 }), 'sunstar', '#e0553a', '#fbd08a', 3],
  ['Black brittle star', 'K', 'p', 1, 4, 'spiny', w('share', { k: 'p' }), 'star', '#3b3f52', '#8fa3c7', 3],
  ['Purple urchin', 'S', 'aa', 3, 4, 'spiny', t('food', { k: 'a' }), 'urchin', '#6a4a9b', '#c3addf', 3],
  ['Sand star', 'D', 'sa', 4, 3, 'spiny', r('draw', { n: 2 }), 'star', '#d9b777', '#8a6335', 3],
  ['Daisy anemone', 'SK', 'p', 2, 4, 'soft', w('trade', { k: 'p', gain: 'young' }), 'anemone', '#8a6f5a', '#e8d7b8', 3],
  ['Blue jellyfish', 'KD', 'pp', 4, 3, 'soft', w('food', { k: 'p' }), 'jelly', '#3f6fd0', '#a9c4f5', 3],
  ['Jewel anemone', 'D', 'sp', 4, 3, 'soft', w('young', { where: 'zone' }), 'anemone', '#3fb58a', '#f06fb0', 3],
  ['Red sea fingers', 'K', 'pa', 3, 5, 'soft', t('young', { where: 'zone' }), 'coral', '#c23a3a', '#f7c9b5', 3],

  // Only in games of 4.
  ['Furrowed crab', 'S', 's', 2, 3, 'crustacean', w('hunt', { max: 2 }), 'crab', '#7a4a35', '#d9a36b', 4],
  ['Langoustine', 'D', 'ssp', 6, 3, 'crustacean', t('draw'), 'shrimp', '#e8834f', '#ffe0c4', 4],
  ['Snapping prawn', 'K', 'sa', 4, 3, 'crustacean', r('kin', { fam: 'crustacean' }), 'shrimp', '#8fae4a', '#e05a4a', 4],
  ['Red hermit', 'KD', 'sp', 4, 3, 'crustacean', w('share', { k: 's' }), 'hermit', '#c9402f', '#a66fae', 4],
  ['Grey topshell', 'S', 'a', 2, 3, 'mollusc', w('trade', { k: 'a', gain: 'cards' }), 'snail', '#9a98a8', '#5f5570', 4],
  ['Queen scallop', 'D', 'pp', 4, 3, 'mollusc', r('kin', { fam: 'mollusc' }), 'bivalve', '#c65f6f', '#f8cfd0', 4],
  ['Bobtail squid', 'KD', 'sp', 4, 3, 'mollusc', t('hunt', { max: 3 }), 'octopus', '#b5687a', '#f3d3a8', 4],
  ['Violet sea slug', 'K', 's', 3, 2, 'mollusc', w('drift'), 'slug', '#8a5fd0', '#d9c8ff', 4],
  ['Tompot blenny', 'SK', 's', 3, 2, 'fish', r('draw'), 'fish', '#a8552f', '#f0c27a', 4],
  ['Leopard-spotted goby', 'K', 'sp', 4, 3, 'fish', r('kin', { fam: 'fish' }), 'fish', '#c9a27a', '#6a3f2a', 4],
  ['Worm pipefish', 'S', 'p', 1, 4, 'fish', t('young', { where: 'self' }), 'eel', '#5f5a35', '#b5ae72', 4],
  ['Anglerfish', 'D', 'sss', 7, 2, 'fish', w('shoalDeck'), 'fish', '#6a5a48', '#cbb894', 4],
  ['Long-spined urchin', 'D', 'aa', 4, 3, 'spiny', w('young', { where: 'zone' }), 'urchin', '#b0503f', '#f0dccb', 4],
  ['Purple sunstar', 'KD', 'ss', 5, 2, 'spiny', t('drift'), 'sunstar', '#8a3f8f', '#e6b3dc', 4],
  ['Mauve stinger', 'D', 'ps', 5, 2, 'soft', w('hunt', { max: 3 }), 'jelly', '#b56fc0', '#7a3f95', 4],
  ['Dahlia anemone', 'SK', 'ss', 4, 3, 'soft', t('food', { k: 's' }), 'anemone', '#e05a7a', '#f7c3d6', 4],
];
export const CARDS = rows.map((x, id) => ({
  id, name: x[0], zones: [...x[1]].map(z => 'SKD'.indexOf(z)), cost: x[2], pts: x[3], room: x[4],
  fam: x[5], power: x[6], art: x[7], c1: x[8], c2: x[9], players: x[10] ?? 2,
}));
export const MAX_PLAYERS = 4;
export const deckFor = players => CARDS.filter(c => c.players <= players); // bigger games get a bigger deck

export const FAMILIES = { crustacean: 'Crustacean', mollusc: 'Mollusc', fish: 'Fish', spiny: 'Spiny-skinned', soft: 'Soft-bodied' };
export const WHEN = { arrive: 'On arrival', work: 'When worked', tide: 'When the tide arrives' };

// What a power gives, as a one-word label.
export const EFFECTS = { food: 'Food', young: 'Young', cards: 'Cards', tuck: 'Tuck', move: 'Move' };
const EFFECT_OF = { food: 'food', drift: 'food', share: 'food', young: 'young', kin: 'young', draw: 'cards', shoal: 'tuck', shoalDeck: 'tuck', hunt: 'tuck', wander: 'move' };
export const effectOf = p => p.op === 'trade' ? p.gain : EFFECT_OF[p.op];

export function powerText({ op, n, k, where, max, gain, fam }) {
  const food = FOODS[k];
  switch (op) {
    case 'food': return `Gain ${n} ${food}.`;
    case 'drift': return `Take ${n} food from the driftline.`;
    case 'draw': return `Draw ${n} card${n > 1 ? 's' : ''} from the deck.`;
    case 'young': return where === 'self' ? `Raise ${n} young here.`
      : where === 'zone' ? `Raise ${n} young on any creature in this zone.` : `Raise ${n} young anywhere on your shore.`;
    case 'kin': return `Raise 1 young on each of your ${FAMILIES[fam].toLowerCase()} creatures.`;
    case 'shoal': return 'You may tuck a card from your hand here. If you do, draw a card.';
    case 'shoalDeck': return 'Tuck the top card of the deck here.';
    case 'hunt': return `Flip the top card of the deck. If it is worth ${max} or less, tuck it here.`;
    case 'trade': return `You may pay 1 ${food} to ${gain === 'young' ? 'raise 2 young anywhere' : 'draw 2 cards'}.`;
    case 'share': return `Everyone gains 1 ${food}. You gain 1 more.`;
    case 'wander': return 'You may move to another zone this creature can live in.';
  }
}

const sum = (a, f) => a.reduce((s, x) => s + f(x), 0);
const all = p => p.shore.flat();
const card = c => CARDS[c.id];
const famCount = f => p => all(p).filter(c => card(c).fam === f).length;

export const GOALS = [
  { name: 'Young on the Splash line', count: p => sum(p.shore[0], c => c.young) },
  { name: 'Young in the Kelp bed', count: p => sum(p.shore[1], c => c.young) },
  { name: 'Young in the Drop-off', count: p => sum(p.shore[2], c => c.young) },
  { name: 'Creatures settled', count: p => all(p).length },
  { name: 'Creatures in the Drop-off', count: p => p.shore[2].length },
  { name: 'Tucked cards', count: p => sum(all(p), c => c.shoal) },
  { name: 'Different families', count: p => new Set(all(p).map(c => card(c).fam)).size },
  { name: 'Creatures with a full brood', count: p => all(p).filter(c => c.young >= card(c).room).length },
  { name: 'Crustaceans', count: famCount('crustacean') },
  { name: 'Molluscs', count: famCount('mollusc') },
  { name: 'Food in store', count: p => p.food.p + p.food.a + p.food.s },
];
export const goalPrize = moon => [4 + moon, 2 + moon]; // first, second

export const NOTES = [
  { name: 'Armoured company', text: '2 points for each crustacean', score: p => 2 * famCount('crustacean')(p) },
  { name: 'Shell seeker', text: '2 points for each mollusc', score: p => 2 * famCount('mollusc')(p) },
  { name: 'Fin watcher', text: '2 points for each fish', score: p => 2 * famCount('fish')(p) },
  { name: 'Small wonders', text: '2 points for each creature worth 2 or less', score: p => 2 * all(p).filter(c => card(c).pts <= 2).length },
  { name: 'Big characters', text: '3 points for each creature worth 5 or more', score: p => 3 * all(p).filter(c => card(c).pts >= 5).length },
  { name: 'Full nursery', text: '2 points for each creature with a full brood', score: p => 2 * all(p).filter(c => c.young >= card(c).room).length },
  { name: 'Deep diver', text: '2 points for each creature in the Drop-off', score: p => 2 * p.shore[2].length },
  { name: 'Whole shore', text: '3 points for each column filled in all three zones', score: p => 3 * Math.min(...p.shore.map(z => z.length)) },
];
