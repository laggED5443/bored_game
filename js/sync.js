// A signed-in person's finished games: a copy on this device that works offline, kept level with their account.
import { gameHistory } from './history.js';

export function accountHistory(game, uid, remote, onChange = () => {}) {
  const local = gameHistory(game, uid), key = local.key + '-sync'; let running = null, again = false, closed = false;
  const read = () => { let s; try { s = JSON.parse(localStorage.getItem(key)); } catch { /* start afresh */ } return { after: s?.after ?? null, put: s?.put ?? [], del: s?.del ?? [] }; };
  const edit = f => { const s = read(); f(s); try { localStorage.setItem(key, JSON.stringify(s)); } catch { /* the next sync fetches more than it needs */ } };
  async function pass() {
    const { put, del } = read(), items = [...put.map(id => ({ id, record: local.get(id) })).filter(x => x.record), ...del.map(id => ({ id, record: null }))];
    if (items.length) await remote.send(items);
    if (closed) return;
    // Anything queued while that was sending stays queued.
    edit(s => { s.put = s.put.filter(x => !put.includes(x)); s.del = s.del.filter(x => !del.includes(x)); });
    const { after } = read(), news = await remote.since(after && [Math.max(0, after[0] - 60), 0]); // overlap, in case writes landed out of order
    if (closed) return;
    const s = read(), before = local.list().map(r => r.id).join();
    for (const { id, record } of news) if (!s.put.includes(id) && !s.del.includes(id)) record ? local.add(record) : local.remove(id);
    if (news.length) edit(x => { x.after = news.at(-1).saved; });
    if (before !== local.list().map(r => r.id).join() || items.length) onChange();
  }
  const sync = () => { // true once everything is sent and fetched
    if (running) { again = true; return running; }
    return running = (async () => { try { do { again = false; await pass(); } while (again && !closed); return true; } catch (e) { console.warn('Past games could not sync', e); return false; } finally { running = null; } })();
  };
  return {
    uid, sync, list: local.list,
    waiting: () => read().put.length + read().del.length,
    add(r) { if (local.get(r.id)) return true; if (!local.add(r)) return false; edit(s => { s.put.push(r.id); s.del = s.del.filter(x => x !== r.id); }); sync(); return true; },
    remove(id) { if (!local.remove(id)) return false; edit(s => { s.put = s.put.filter(x => x !== id); s.del.push(id); }); sync(); return true; },
    // Moves games kept without an account into it. They leave the device list only once the account has them.
    async adopt(device) { const all = device.list(); await remote.send(all.map(record => ({ id: record.id, record }))); all.forEach(r => { local.add(r); device.remove(r.id); }); onChange(); },
    clear() { closed = true; local.clear(); try { localStorage.removeItem(key); } catch { /* storage blocked */ } },
  };
}
