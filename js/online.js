// Online play. The host's browser runs the game; friends connect straight to it.
// Messages are plain JSON. Nothing that arrives is trusted: see checks on both sides.
import { CARDS, FOODS, GOALS, NOTES, MAX_PLAYERS } from './data.js';
import { peerOptions } from './config.js';

const PREFIX = 'slack-water-', LETTERS = 'abcdefghjkmnpqrstuvwxyz23456789';
const PING = 4000, SILENT = 20000, RETRY = 3000;
const code = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => LETTERS[b % LETTERS.length]).join('');
export const newRoom = () => code(8);
export const cleanRoom = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 12);
export const cleanName = s => String(s || '').replace(/\s+/g, ' ').trim().slice(0, 14);

let loading;
function loadPeer() {
  return loading ||= new Promise((ok, no) => {
    const s = document.createElement('script'); s.src = 'vendor/peerjs.min.js';
    s.onload = () => ok(window.Peer); s.onerror = () => { loading = null; no(new Error('Online play could not load')); };
    document.head.append(s);
  });
}
const post = (c, m) => { try { if (c?.open) c.send(m); } catch { /* closing: the reconnect path takes over */ } };

/* ---------- host ---------- */
// seats: Map of seat number -> { name, token }. Tokens let a friend reclaim a seat after a reload.
// Until begin(), people with the link can look at the table before sitting down. table(seat) gives what to show them,
// with seat null for someone only looking. resuming: the seats belong to people from a saved game, so leaving keeps them.
export function hostRoom({ room, seats, resuming = false, table, onChange, onStatus }) {
  let peer, closed = false, serial = 0, gathering = true;
  const lookers = new Map(); // connection -> when it was last heard
  const fresh = s => ({ name: '', token: null, ...s, conn: null, heard: 0, pending: null });
  for (const [i, s] of seats) seats.set(i, fresh(s));
  const drop = s => { const c = s.conn; s.conn = null; try { c?.close(); } catch { /* already gone */ } };
  const free = () => [...seats].find(([, s]) => !s.token);

  function receive(c, m) {
    if (!m || typeof m !== 'object') return;
    let hit = [...seats].find(([, s]) => s.conn === c);
    if (lookers.has(c)) lookers.set(c, Date.now());
    if ((m.t === 'hello' || m.t === 'look') && !hit) {
      const token = typeof m.token === 'string' && m.token.length >= 16 ? m.token.slice(0, 40) : null;
      if (!token) return;
      hit = [...seats].find(([, s]) => s.token === token);
      if (!hit && m.t === 'look' && gathering && (lookers.has(c) || lookers.size < 20)) { lookers.set(c, Date.now()); post(c, { t: 'table', ...table(null) }); return; }
      hit ||= m.t === 'hello' && free();
      if (!hit) { lookers.delete(c); post(c, { t: 'full' }); return; }
      lookers.delete(c);
      const [seat, s] = hit;
      if (s.conn) { post(s.conn, { t: 'elsewhere' }); const old = s.conn; s.conn = null; setTimeout(() => old.close(), 500); }
      if (!s.token) { s.token = token; s.name = cleanName(m.name) || `Player ${seat + 1}`; }
      s.conn = c; s.heard = Date.now();
      post(c, { t: 'welcome' }); onChange(seat);
      if (s.pending) post(c, s.pending.msg);
      return;
    }
    if (!hit) return;
    const s = hit[1]; s.heard = Date.now();
    if (m.t === 'bye' && gathering) { s.conn = null; if (!resuming) { s.token = null; s.name = ''; } onChange(hit[0]); return; }
    if (m.t === 'answer' && s.pending && m.n === s.pending.msg.n) {
      if (s.pending.check(m.v)) { const p = s.pending; s.pending = null; p.resolve(m.v); }
      else post(c, s.pending.msg); // not a legal choice: ask again
    }
  }
  loadPeer().then(Peer => {
    const open = () => {
      if (closed) return;
      peer = new Peer(PREFIX + room, peerOptions);
      peer.on('open', () => onStatus('open'));
      peer.on('connection', c => { c.on('data', m => receive(c, m)); c.on('close', () => lost(c)); c.on('error', () => lost(c)); });
      peer.on('disconnected', () => { if (!closed) { onStatus('offline'); setTimeout(() => { if (!closed && !peer.destroyed && peer.disconnected) peer.reconnect(); }, RETRY); } });
      // After a reload the old room name can stay taken for a little while, so keep trying.
      peer.on('error', e => { if (!closed && !peer.open && e.type !== 'peer-unavailable') { onStatus('offline'); const old = peer; setTimeout(() => { if (closed || old !== peer || peer.open) return; old.destroy(); open(); }, RETRY); } });
    };
    open();
  }).catch(e => onStatus('failed', e.message));
  const lost = c => { lookers.delete(c); for (const [seat, s] of seats) if (s.conn === c) { s.conn = null; onChange(seat); } };
  const beat = setInterval(() => { for (const [seat, s] of seats) if (s.conn) { if (Date.now() - s.heard > SILENT) { drop(s); onChange(seat); } else post(s.conn, { t: 'ping' }); }
    for (const [c, heard] of lookers) { if (Date.now() - heard > SILENT) { lookers.delete(c); c.close(); } else post(c, { t: 'ping' }); } }, PING);
  return {
    room, seats,
    add(seat) { seats.set(seat, fresh()); },
    showTable() { for (const [seat, s] of seats) post(s.conn, { t: 'table', ...table(seat) }); for (const c of lookers.keys()) post(c, { t: 'table', ...table(null) }); },
    // Closes the table. order: the old seat numbers in playing order, since empty seats are left out of the game.
    begin(order) {
      gathering = false;
      for (const c of lookers.keys()) { post(c, { t: 'full' }); setTimeout(() => c.close(), 500); }
      lookers.clear();
      if (order) { const was = new Map(seats); seats.clear(); order.forEach((old, i) => { if (was.has(old)) seats.set(i, was.get(old)); }); }
    },
    here: seat => !!seats.get(seat)?.conn,
    send: (seat, m) => post(seats.get(seat)?.conn, m),
    request: (seat, m, check) => new Promise(resolve => { const s = seats.get(seat), msg = { ...m, n: ++serial }; s.pending = { msg, check, resolve }; post(s.conn, msg); }),
    // Gives a seat to the computer. A waiting request resolves to undefined.
    release(seat) { const s = seats.get(seat); if (!s) return; seats.delete(seat); post(s.conn, { t: 'replaced' }); const c = s.conn; setTimeout(() => c?.close(), 500); s.pending?.resolve(undefined); },
    close() { closed = true; clearInterval(beat); for (const c of [...[...seats.values()].map(s => s.conn), ...lookers.keys()]) post(c, { t: 'ended' }); setTimeout(() => peer?.destroy(), 300); },
  };
}

/* ---------- guest ---------- */
// sit: whether to take a seat at once, or only look at the table until sit() is called.
export function joinRoom({ room, name, sit = true, onMessage, onStatus }) {
  const key = 'slack-water-seat-' + room;
  let token; try { token = localStorage.getItem(key); } catch { /* storage blocked */ }
  if (!token) { token = code(24); try { localStorage.setItem(key, token); } catch { /* a reload will lose the seat */ } }
  let peer, conn, closed = false, heard = 0, timer;
  const greet = () => post(conn, { t: sit ? 'hello' : 'look', name: sit ? name : '', token });
  const again = () => { if (closed) return; clearTimeout(timer); timer = setTimeout(dial, RETRY); };
  const shut = () => { closed = true; clearInterval(beat); clearTimeout(timer); setTimeout(() => peer?.destroy(), 300); };
  async function dial() {
    if (closed) return;
    let Peer; try { Peer = await loadPeer(); } catch (e) { onStatus('failed', e.message); return again(); }
    if (closed) return;
    peer?.destroy(); conn = null; heard = Date.now();
    const p = peer = new Peer(peerOptions);
    const fail = status => { if (p === peer && !closed) { conn = null; onStatus(status); again(); } };
    p.on('error', e => fail(e.type === 'peer-unavailable' ? 'noroom' : 'lost'));
    p.on('open', () => {
      if (p !== peer || conn) return;
      const c = conn = p.connect(PREFIX + room, { reliable: true, serialization: 'json' });
      c.on('open', () => { heard = Date.now(); greet(); });
      c.on('data', m => {
        if (c !== conn || closed || !m || typeof m !== 'object') return;
        heard = Date.now();
        if (m.t === 'ping') return post(c, { t: 'pong' });
        if (['full', 'elsewhere', 'replaced'].includes(m.t)) shut();
        onMessage(m);
      });
      c.on('close', () => { if (c === conn) fail('lost'); });
    });
  }
  const beat = setInterval(() => { if (!closed && Date.now() - heard > SILENT) { onStatus('lost'); clearTimeout(timer); dial(); } }, PING);
  dial();
  return { answer: (n, v) => post(conn, { t: 'answer', n, v }), close: shut,
    sit() { sit = true; greet(); },
    leave() { post(conn, { t: 'bye' }); shut(); } }; // gives the seat back, where close() keeps it for a reload
}

/* ---------- what each side may see ---------- */
// The host's view of the game with other people's hands, notes and the deck order removed.
export function hideFrom(S, seat) {
  const { online, ...open } = S;
  return {
    ...open, you: seat, rng: 0, deck: Array(S.deck.length).fill(-1), log: S.log.slice(-12),
    players: S.players.map((p, i) => i === seat || S.over ? p : { ...p, hand: p.hand.map(() => -1), note: null, offer: [] }),
  };
}
// Rebuilds a received game from checked numbers and strings only.
const int = (x, lo, hi) => { if (!Number.isInteger(x) || x < lo || x > hi) throw new Error('Bad message from host'); return x; };
const list = (a, max, f) => { if (!Array.isArray(a) || a.length > max) throw new Error('Bad message from host'); return a.map(f); };
const id = x => int(x, 0, CARDS.length - 1), str = (s, n) => String(s).slice(0, n);
const food = k => { if (!Object.hasOwn(FOODS, k)) throw new Error('Bad message from host'); return k; };
export function checkState(m) {
  const n = m.players?.length; int(n, 2, MAX_PLAYERS);
  const maybe = (x, hi) => x === null || x === undefined ? null : int(x, 0, hi);
  return {
    moon: int(m.moon, 0, 4), round: int(m.round, 0, 6), seat: int(m.seat, 0, n), tide: int(m.tide, 0, 99), over: !!m.over, ready: !!m.ready,
    deck: Array(int(m.deck?.length, 0, CARDS.length)).fill(-1), discard: list(m.discard, CARDS.length, id), open: list(m.open, 3, id), drift: list(m.drift, 6, food),
    goals: list(m.goals, 4, g => int(g, 0, GOALS.length - 1)), tally: list(m.tally ?? [], 4, c => { const a = list(c, n, x => int(x, 0, 999)); int(a.length, n, n); return a; }), log: list(m.log, 12, l => str(l, 200)),
    players: list(m.players, n, p => ({
      name: str(p.name, 20), bot: !!p.bot, remote: !!p.remote, note: maybe(p.note, NOTES.length - 1),
      food: { p: int(p.food?.p, 0, 999), a: int(p.food?.a, 0, 999), s: int(p.food?.s, 0, 999) },
      hand: list(p.hand, CARDS.length, c => int(c, -1, CARDS.length - 1)), goals: list(p.goals, 4, g => int(g, 0, 99)),
      shore: list(p.shore, 3, z => list(z, 4, c => ({ id: id(c.id), young: int(c.young, 0, CARDS[id(c.id)].room), shoal: int(c.shoal, 0, CARDS.length) }))),
    })),
  };
}
// The table before a game: who sits where. null is a seat nobody was asked to fill.
const SEATS = ['host', 'friend', 'away', 'open', 'bot'], LEVELS = ['easy', 'medium', 'hard'];
export function checkTable(m) {
  const pick = (x, from) => { if (!from.includes(x)) throw new Error('Bad message from host'); return x; };
  const seats = list(m.seats, MAX_PLAYERS, s => s === null ? null : { kind: pick(s.kind, SEATS), name: str(s.name ?? '', 20), level: s.kind === 'bot' ? pick(s.level, LEVELS) : null });
  return { seats, you: m.you === null || m.you === undefined ? null : int(m.you, 0, seats.length - 1) };
}
export function checkRequest(r) {
  return {
    type: str(r.type, 10), prompt: str(r.prompt, 120), optional: !!r.optional,
    options: list(r.options, CARDS.length, o => { const key = str(o.key, 20); if (!/^[a-z]+(-[a-z0-9]+)?$/.test(key)) throw new Error('Bad message from host'); return { key, label: str(o.label, 60), detail: o.detail ? str(o.detail, 120) : '' }; }),
  };
}
export function checkMoon(m, n) {
  return { goal: str(m.goal, 60), counts: list(m.counts, n, x => int(x, 0, 999)), prizes: list(m.prizes, n, x => int(x, 0, 99)) };
}
