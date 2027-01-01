// Rules engine. No DOM: it asks an agent (person or computer) for each choice.
import { CARDS, deckFor, ZONES, FOODS, TIDE_PATH, POOLS, MOONS, ROUNDS, CROWDING, GOALS, NOTES, goalPrize } from './data.js';

export const card = c => CARDS[typeof c === 'number' ? c : c.id];
export const tideZone = (S, ahead = 0) => TIDE_PATH[(S.tide + ahead) % TIDE_PATH.length];
export const current = S => (S.seat + S.moon) % S.players.length;
export const turnsLeft = S => (MOONS - S.moon) * ROUNDS - S.round;
// Points each player gets for a moon goal, given everyone's counts.
export function goalPoints(n, moon) {
  const [first, second] = goalPrize(moon), best = Math.max(...n), next = Math.max(0, ...n.filter(x => x < best));
  const solo = n.filter(x => x === best).length === 1; // a tie for first uses up second place
  return n.map(x => x === 0 ? 0 : x === best ? first : solo && x === next ? second : 0);
}
export const places = n => n.map(x => 1 + n.filter(y => y > x).length);
export const owner = name => name === 'You' ? 'Your' : `${name}’s`;
export const totalFood = p => p.food.p + p.food.a + p.food.s;

function rand(S) { // mulberry32; state lives in S so saves replay identically
  S.rng = (S.rng + 0x6D2B79F5) | 0;
  let t = Math.imul(S.rng ^ (S.rng >>> 15), 1 | S.rng);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function shuffle(S, a) {
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand(S) * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
function top(S) {
  if (!S.deck.length) { S.deck = shuffle(S, S.discard); S.discard = []; }
  return S.deck.pop();
}
function refillOpen(S) {
  while (S.open.length < 3) { const c = top(S); if (c === undefined) break; S.open.push(c); }
}
function washIn(S) { S.drift = Array.from({ length: 6 }, () => 'pas'[Math.floor(rand(S) * 3)]); }

export function newGame(seats, { seed = Date.now() | 0, hands, goals, tutorial = false } = {}) {
  const S = { v: 1, rng: seed, moon: 0, round: 0, seat: 0, tide: 0, tally: [], ready: false, over: false, tutorial, log: [], discard: [], open: [], drift: [] };
  S.deck = shuffle(S, deckFor(seats.length).map(c => c.id));
  if (hands) S.deck = S.deck.filter(id => !hands.flat().includes(id));
  S.players = seats.map((s, i) => ({
    name: s.name, bot: !!s.bot, level: s.level || 'medium', remote: !!s.remote, food: { p: 1, a: 1, s: 1 }, shore: [[], [], []], goals: [], note: null,
    hand: hands?.[i] ? [...hands[i]] : Array.from({ length: 4 }, () => top(S)),
  }));
  S.goals = goals || shuffle(S, GOALS.map((_, i) => i)).slice(0, MOONS);
  const notes = shuffle(S, NOTES.map((_, i) => i));
  S.players.forEach(p => { p.offer = notes.splice(0, 2); });
  refillOpen(S); washIn(S);
  return S;
}

// What settling costs, and how it would be paid. Any 2 food stand in for 1 you lack.
export function quote(S, p, id, zone) {
  const c = CARDS[id];
  if (!c.zones.includes(zone) || p.shore[zone].length >= POOLS) return null;
  const need = { p: 0, a: 0, s: 0 };
  for (const k of c.cost) need[k]++;
  let any = CROWDING[p.shore[zone].length];
  const have = { ...p.food }, pay = { p: 0, a: 0, s: 0 };
  let short = 0;
  for (const k in need) { const m = Math.min(have[k], need[k]); have[k] -= m; pay[k] += m; short += need[k] - m; }
  if (tideZone(S) === zone) { // the tide carries 1 food of the cost
    if (short) short--; else if (any) any--;
    else { const k = 'pas'.split('').filter(k => pay[k]).sort((x, y) => p.food[x] - p.food[y])[0]; if (k) { pay[k]--; have[k]++; } }
  }
  for (let i = any + short * 2; i > 0; i--) {
    const k = 'pas'.split('').sort((x, y) => have[y] - have[x])[0];
    if (!have[k]) return { ok: false, zone };
    have[k]--; pay[k]++;
  }
  return { ok: true, zone, pay };
}

// Is this a move the player could really make? Used to check moves that arrive over the network.
export function legal(S, p, a) {
  if (!a || ![0, 1, 2].includes(a.zone)) return false;
  return a.do === 'work' || (a.do === 'settle' && p.hand.includes(a.id) && !!quote(S, p, a.id, a.zone)?.ok);
}

export function score(p) {
  const cs = p.shore.flat(), s = {
    creatures: cs.reduce((n, c) => n + card(c).pts, 0),
    young: cs.reduce((n, c) => n + c.young, 0),
    tucked: cs.reduce((n, c) => n + c.shoal, 0),
    goals: p.goals.reduce((a, b) => a + b, 0),
    note: p.note === null ? 0 : NOTES[p.note].score(p),
  };
  s.total = s.creatures + s.young + s.tucked + s.goals + s.note;
  return s;
}

// agents[i].turn(S,i) -> {do:'work',zone} | {do:'settle',id,zone}
// agents[i].ask(S,i,req) -> an option key, or null when req.optional
export function createGame(S, agents, hooks = {}) {
  const say = async (text, ev = {}) => { S.log.push(text); await hooks.event?.({ text, ...ev }); };
  const ask = async (i, req) => {
    if (!req.options.length) return null;
    if (req.options.length === 1 && !req.optional) return req.options[0].key;
    const key = await agents[i].ask(S, i, req);
    if (key === null && req.optional) return null;
    if (!req.options.some(o => o.key === key)) throw new Error(`Illegal choice ${key}`);
    return key;
  };

  async function takeDrift(i, n) {
    const p = S.players[i], got = [];
    for (let j = 0; j < n; j++) {
      if (!S.drift.length) washIn(S);
      const kinds = [...new Set(S.drift)];
      const key = await ask(i, { type: 'food', prompt: `Take food from the driftline (${n - j} left)`, options: kinds.map(k => ({ key: 'drift-' + k, label: FOODS[k] })) });
      const k = key.slice(6);
      S.drift.splice(S.drift.indexOf(k), 1); p.food[k]++; got.push(FOODS[k]);
    }
    if (!S.drift.length) washIn(S);
    await say(`${p.name} took ${got.join(', ')} from the driftline.`, { i });
  }
  async function raise(i, n, list) {
    const p = S.players[i]; let done = 0;
    for (; done < n; done++) {
      const opts = list().filter(c => c.young < card(c).room);
      if (!opts.length) break;
      const key = await ask(i, { type: 'young', prompt: `Choose who raises young (${n - done} left)`, options: opts.map(c => ({ key: 'c-' + c.id, label: `${card(c).name} ${c.young}/${card(c).room}` })) });
      opts.find(c => 'c-' + c.id === key).young++;
    }
    await say(done ? `${p.name} raised ${done} young.` : `${p.name} had no room for more young.`, { i });
  }
  async function survey(i, n) {
    const p = S.players[i]; let got = 0;
    for (; got < n; got++) {
      const options = S.open.map(id => ({ key: 'open-' + id, label: CARDS[id].name }));
      if (S.deck.length + S.discard.length) options.push({ key: 'deck', label: 'Top of the deck' });
      if (!options.length) break;
      const key = await ask(i, { type: 'card', prompt: `Take a card (${n - got} left)`, options });
      if (key === 'deck') p.hand.push(top(S));
      else { const id = +key.slice(5); S.open.splice(S.open.indexOf(id), 1); p.hand.push(id); }
    }
    refillOpen(S);
    await say(`${p.name} drew ${got} card${got === 1 ? '' : 's'}.`, { i });
  }
  function draw(p, n) { let d = 0; for (; d < n; d++) { const c = top(S); if (c === undefined) break; p.hand.push(c); } return d; }

  async function power(i, me) {
    const c = card(me), w = c.power, p = S.players[i], from = `${owner(p.name)} ${c.name}`;
    const zone = p.shore.findIndex(z => z.includes(me)), ev = { i, creature: me.id };
    switch (w.op) {
      case 'food': p.food[w.k] += w.n; return say(`${from} found ${w.n} ${FOODS[w.k]}.`, ev);
      case 'drift': return takeDrift(i, w.n);
      case 'draw': return say(`${from} drew ${draw(p, w.n)}.`, ev);
      case 'young':
        if (w.where !== 'self') return raise(i, w.n, () => w.where === 'zone' ? p.shore[zone] : p.shore.flat());
        if (me.young >= c.room) return;
        me.young++; return say(`${from} raised 1 young.`, ev);
      case 'kin': {
        const kin = p.shore.flat().filter(x => card(x).fam === w.fam && x.young < card(x).room);
        kin.forEach(x => x.young++); return say(`${from} raised young on ${kin.length} creature${kin.length === 1 ? '' : 's'}.`, ev);
      }
      case 'shoal': {
        const key = await ask(i, { type: 'tuck', optional: true, prompt: `${c.name}: tuck a card from your hand?`, options: p.hand.map(id => ({ key: 'hand-' + id, label: CARDS[id].name })) });
        if (key === null) return;
        p.hand.splice(p.hand.indexOf(+key.slice(5)), 1); me.shoal++; draw(p, 1);
        return say(`${from} tucked a card.`, ev);
      }
      case 'shoalDeck': if (top(S) === undefined) return; me.shoal++; return say(`${from} tucked a card.`, ev);
      case 'hunt': {
        const id = top(S); if (id === undefined) return;
        const hit = CARDS[id].pts <= w.max;
        if (hit) me.shoal++; else S.discard.push(id);
        return say(`${from} flipped ${CARDS[id].name} (${CARDS[id].pts}) and ${hit ? 'caught it' : 'missed'}.`, ev);
      }
      case 'trade': {
        if (!p.food[w.k]) return;
        if (w.gain === 'young' && !p.shore.flat().some(x => x.young < card(x).room)) return;
        const key = await ask(i, { type: 'trade', gain: w.gain, optional: true, prompt: `${c.name}: pay 1 ${FOODS[w.k]} to ${w.gain === 'young' ? 'raise 2 young' : 'draw 2 cards'}?`, options: [{ key: 'pay', label: `Pay 1 ${FOODS[w.k]}` }] });
        if (key === null) return;
        p.food[w.k]--;
        if (w.gain === 'young') return raise(i, 2, () => p.shore.flat());
        return say(`${from} drew ${draw(p, 2)}.`, ev);
      }
      case 'share': S.players.forEach(q => q.food[w.k]++); p.food[w.k]++; return say(`${from} shared ${FOODS[w.k]} with everyone.`, ev);
      case 'wander': {
        const options = c.zones.filter(z => z !== zone && p.shore[z].length < POOLS).map(z => ({ key: 'zone-' + z, label: ZONES[z].name }));
        const key = await ask(i, { type: 'wander', optional: true, zone, prompt: `Move ${c.name}?`, options });
        if (key === null) return;
        const z = +key.slice(5);
        p.shore[zone].splice(p.shore[zone].indexOf(me), 1); p.shore[z].push(me);
        return say(`${from} moved to the ${ZONES[z].name}.`, ev);
      }
    }
  }

  async function takeTurn(i) {
    const p = S.players[i], a = await agents[i].turn(S, i);
    if (a.do === 'settle') {
      const q = p.hand.includes(a.id) && quote(S, p, a.id, a.zone);
      if (!q || !q.ok) throw new Error('Illegal settle');
      for (const k in q.pay) p.food[k] -= q.pay[k];
      p.hand.splice(p.hand.indexOf(a.id), 1);
      const me = { id: a.id, young: 0, shoal: 0 };
      p.shore[a.zone].push(me);
      await say(`${p.name} settled ${card(me).name} in the ${ZONES[a.zone].name}.`, { i, creature: a.id, did: a });
      if (card(me).power.when === 'arrive') await power(i, me);
    } else {
      const Z = ZONES[a.zone], here = [...p.shore[a.zone]], tide = tideZone(S) === a.zone;
      const n = Z.yields[here.length] + (tide ? 1 : 0);
      await say(`${p.name} worked the ${Z.name}${tide ? ' with the tide' : ''}.`, { i, zone: a.zone, did: a });
      if (Z.gain === 'food') await takeDrift(i, n);
      else if (Z.gain === 'young') await raise(i, n, () => p.shore.flat());
      else await survey(i, n);
      for (const me of here) if (card(me).power.when === 'work') await power(i, me);
    }
    await hooks.turnDone?.(i, a);
  }

  function scoreGoal() {
    const g = GOALS[S.goals[S.moon]], n = S.players.map(p => g.count(p)), prizes = goalPoints(n, S.moon);
    S.players.forEach((p, i) => p.goals.push(prizes[i]));
    (S.tally ||= [])[S.moon] = n; // kept so the page can show how each moon finished
    return { goal: g.name, counts: n, prizes };
  }

  return async function run() {
    if (!S.ready) {
      for (let i = 0; i < S.players.length; i++) {
        const p = S.players[i];
        if (p.note !== null) continue; // resumed: this player has already chosen
        hooks.save?.(S); // before the food is added, so resuming here cannot add it twice
        const f = await ask(i, { type: 'start', prompt: 'Choose 1 extra food to start with', options: Object.keys(FOODS).map(k => ({ key: 'food-' + k, label: FOODS[k] })) });
        p.food[f.slice(5)]++;
        const n = await ask(i, { type: 'note', prompt: 'Choose a secret note to score at the end', options: p.offer.map(x => ({ key: 'note-' + x, label: NOTES[x].name, detail: NOTES[x].text })) });
        p.note = +n.slice(5);
      }
      S.ready = true;
    }
    while (S.moon < MOONS) {
      while (S.round < ROUNDS) {
        while (S.seat < S.players.length) {
          hooks.save?.(S);
          await takeTurn(current(S));
          S.seat++;
        }
        S.seat = 0; S.tide++;
        const z = tideZone(S);
        await say(`The tide moved to the ${ZONES[z].name}.`, { tide: z });
        for (let j = 0; j < S.players.length; j++) {
          const i = (j + S.moon) % S.players.length;
          for (const me of [...S.players[i].shore[z]]) if (card(me).power.when === 'tide') await power(i, me);
        }
        S.round++;
      }
      const result = scoreGoal();
      await say(`Moon ${S.moon + 1} ended. Goal scored: ${result.goal}.`, { moonEnd: result });
      S.moon++; S.round = 0;
    }
    S.over = true;
    hooks.save?.(S);
    return S;
  };
}
