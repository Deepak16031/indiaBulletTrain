// One rider's place on the party train, whichever way it is reached:
//   'coach'  a shared coach on the room server (server/PROTOCOL.md), over one WebSocket;
//   'solo'   the very same rules (engine.js) running in this page, when the server cannot be reached, is switched off,
//            or the rider asked for it. One human, simulated crew.
// The interface only talks to this object and never to a socket or the engine.
//
//   const S = makeSession({ table });            // table: the timetable (ctx.timetable)
//   S.on('change', fn)  S.on('status', fn)  S.on('<message type>', m => ...)  S.on('*', m => ...)   -> each returns an unsubscribe function
//   await S.join({ kind: 'pub' | 'pvt' | 'solo', code, name })   // nothing connects before this is called
//   S.send({ t: 'hand', role: 'tt' })             // any player event of the engine
//   S.send({ t: 'mv', x, z, r, a, s })  S.send({ t: 'em', k })   // walking about and gestures (server/PROTOCOL.md); in 'solo' only a round of a game hears of them
//                                                 // heard as 'mv', 'em', 'at': no 'change', nothing kept in the state
//   S.leave()   S.next()                          // next(): the same kind of coach on the next train
//   S.now()                                       // seconds since 1970 by the server's clock (the device's may be wrong)
//   S.skew                                        // seconds to add to Date.now() / 1000
//   S.state = { status, mode, kind, code, why,    // status: idle | connecting | aboard | reconnecting | ended | moved | version | off
//               flags: { party, voice, publicVoice },
//               v, cap, dep, dir, arr, voice,      // from the engine's `welcome`; voice: this coach may have voice
//               you: { seat, name, wallet, role, queue, offer, ticket, stamps, tasted, voice, muted, mutes, lock },
//               seats: [{ seat, name, role, voice, muted } | { seat, sim, bot }], roles, menu, orders, log, phase,
//               calls: Map(id -> call),            // open calls for you, removed by their `result`
//               summary,                           // after `end`
//               tl }                               // the round of Ticketless with your own part in `tl.you` (ticketless-shared.js); null: none; undefined: this coach does not know the game
//               cp                                // the same for Chain pulling (chain-shared.js), and S.on('cp', m => ...)
//   S.on('tl', m => ...)                          // every message of the game, `S.state.tl` already up to date; then `change`, as after any other message
// The store is kept up to date from the messages before listeners hear them. Listeners must not keep references into
// arrays of the state across messages: `welcome` replaces them.
import { rider, roomOf } from './id.js';
import { reduce } from './ticketless-shared.js';
import { reduce as reduceCp } from './chain-shared.js';
import { track, placeAt } from './coaches.js';
const API = '/api', KA = '{"t":"ka"}', HALF = 10800, LOG_MAX = 30, RETRY = [1, 2, 4, 8, 15, 30];
const FLOOR = new Set(['mv', 'em']), QUIET = new Set(['pong', 'rtc', 'mv', 'em', 'at']); // FLOOR: riders walking about, only the room server passes it on; QUIET: changes nothing in the state
const nowLocal = () => Date.now() / 1000;
export function makeSession({ table, api = API, wsBase } = {}) {
  const L = new Map(), st = { status: 'idle', mode: null, kind: null, code: null, why: null, flags: { party: true, voice: false, publicVoice: false }, you: null, seats: [], roles: null, menu: null, orders: [], log: [], phase: null, calls: new Map(), summary: null, tl: undefined, cp: undefined };
  const S = { state: st, skew: 0, now: () => nowLocal() + S.skew, on(t, f) { (L.get(t) || L.set(t, new Set()).get(t)).add(f); return () => L.get(t)?.delete(f); }, join, leave, next, send, tripOf, get room() { return want?.room || null; }, get dep() { return want?.dep || st.dep || null; }, api };
  const emit = (t, m) => { for (const f of [...(L.get(t) || [])]) try { f(m); } catch (e) { console.error('party', t, e); } };
  const status = (s, why = st.why) => { if (st.status === s && st.why === why) return; st.status = s; st.why = why; emit('status', s); emit('change'); };
  let ws = null, tries = 0, timer = 0, ka = 0, want = null /* { kind, code, name, room, dep } while the rider wants to be aboard */, solo = null, gen = 0, best = Infinity;
  // which train: the one on the line, or the next one once this one has arrived
  function tripOf(sec = S.now()) { const q = table.at(sec); return q.ended ? q.dep + HALF : q.dep; }
  // ---- the store
  const who = () => st.you && st.seats.find(p => p.seat === st.you.seat);
  function roles(r) { st.roles = r; for (const p of st.seats) if (!p.sim) p.role = null; if (st.you) { st.you.role = null; st.you.queue = null; }
    for (const k in r) { const R = r[k], p = R.seat && st.seats.find(q => q.seat === R.seat); if (p) p.role = k; if (!st.you) continue; if (R.seat === st.you.seat) st.you.role = k; if (R.queue?.includes(st.you.seat)) st.you.queue = k; if (R.offer !== st.you.seat && st.you.offer?.role === k) st.you.offer = null; } }
  function take(m) {
    const y = st.you;
    switch (m.t) {
      case 'welcome': { for (const k of ['v', 'kind', 'cap', 'dep', 'dir', 'arr', 'voice', 'you', 'seats', 'menu', 'orders', 'log', 'phase', 'tl', 'cp']) st[k] = m[k]; st.calls = new Map((m.you?.calls || []).map(c => [c.id, c])); st.summary = null; roles(m.roles); clock(m.now, 0); status(m.phase?.p === 'ended' ? 'ended' : 'aboard'); break; }
      case 'join': st.seats = st.seats.filter(p => p.seat !== m.seat).concat({ seat: m.seat, name: m.name, role: null, voice: false, muted: false }).sort((a, b) => a.seat - b.seat); break;
      case 'leave': st.seats = st.seats.filter(p => p.seat !== m.seat); if (m.bot) st.seats = st.seats.concat({ seat: m.seat, sim: true, bot: m.bot }).sort((a, b) => a.seat - b.seat); break;
      case 'rename': { const p = st.seats.find(q => q.seat === m.seat); if (p) p.name = m.name; if (y?.seat === m.seat) y.name = m.name; break; }
      case 'roles': roles(m.roles); break;
      case 'orders': st.orders = m.orders; break;
      case 'menu': st.menu = m.menu; break;
      case 'phase': st.phase = m.phase; if (m.phase.p === 'ended') status('ended'); break;
      case 'voice': { const p = st.seats.find(q => q.seat === m.seat); if (p) p.voice = m.on; if (y?.seat === m.seat) y.voice = m.on; break; }
      case 'muted': { const p = st.seats.find(q => q.seat === m.seat); if (p) { p.muted = true; p.voice = false; } if (y?.seat === m.seat) { y.muted = true; y.voice = false; } break; }
      case 'log': st.log.push({ at: m.at, src: m.src, id: m.id, v: m.v }); if (st.log.length > LOG_MAX) st.log.shift(); break;
      case 'stamp': if (y && !y.stamps.includes(m.station)) y.stamps.push(m.station); break;
      case 'wallet': if (y) y.wallet = m.v; break;
      case 'call': st.calls.set(m.id, m); break;
      case 'result': if (m.call) st.calls.delete(m.call); if (m.order && y && m.item && !y.tasted.includes(m.item)) y.tasted.push(m.item); break;
      case 'offer': if (y) y.offer = { role: m.role, until: m.until }; break;
      case 'shift': if (y) { if (m.ev === 'up' || m.ev === 'renewed') { y.role = m.role; y.offer = null; y.queue = null; } else if (m.ev === 'queued') y.queue = m.role; else { if (y.role === m.role) y.role = null; if (m.ev !== 'over') { y.offer = null; if (m.ev !== 'passed') y.queue = null; } if (m.ev === 'relieved') (y.lock ||= {})[m.role] = m.until; } const p = who(); if (p) p.role = y.role; } break;
      case 'ticket': if (y) y.ticket = m.tk ? m : null; break;
      case 'pong': clock(m.now, pinged ? nowLocal() - pinged : 0); pinged = 0; break;
      case 'flags': st.flags = { party: !!m.party, voice: !!m.voice, publicVoice: !!m.publicVoice }; if (!m.party && st.mode === 'coach') toSolo('off'); break;
      case 'tl': st.tl = reduce(st.tl, m); break;
      case 'cp': st.cp = reduceCp(st.cp, m); break;
      case 'end': st.summary = m.summary; status('ended'); break;
    }
  }
  // the server's clock: the sample with the shortest round trip wins
  let pinged = 0; function clock(serverNow, rtt) { if (st.mode !== 'coach' || !(serverNow > 0)) return; if (rtt <= best + .05) { best = Math.min(best, rtt); S.skew = serverNow + rtt / 2 - nowLocal(); } }
  function hear(m) { if (!m || typeof m.t !== 'string') return; take(m); emit(m.t, m); emit('*', m); if (!QUIET.has(m.t)) emit('change'); }
  // ---- a shared coach
  const wsUrl = (dep, room) => `${/^http/.test(api) ? api.replace(/^http/, 'ws') : (wsBase || location.origin.replace(/^http/, 'ws')) + api}/coach/${dep}/${room}`;
  async function getJSON(path, ms = 6000) { const c = new AbortController(), t = setTimeout(() => c.abort(), ms); try { const r = await fetch(api + path, { signal: c.signal, cache: 'no-store' }); if (!r.ok) return { error: r.status }; return await r.json(); } catch { return { error: 'net' }; } finally { clearTimeout(t); } }
  async function connect(first) {
    const me = gen, w = want; if (!w) return;
    const t0 = nowLocal(), f = await getJSON('/flags'); if (me !== gen) return; if (!f.error && !f.party) return toSolo('off'); if (f.error) { if (first || tries >= RETRY.length + 2) return toSolo('unreachable'); return retry(); }
    st.flags = { party: true, voice: !!f.voice, publicVoice: !!f.publicVoice }; if (f.v && w.engineV && f.v !== w.engineV) { want = null; return status('version'); }
    if (first && f.now > 0) S.skew = f.now + (nowLocal() - t0) / 2 - nowLocal(); // a device with a wrong clock still finds the right train
    if (tripOf() !== w.dep) { w.dep = tripOf(); w.reseat = true; } // the train has gone on while the page was asleep
    if (w.kind === 'pub' && (first || w.reseat)) { const s = await getJSON(`/seat?train=${w.dep}`); if (me !== gen) return; if (s.error === 410 || s.error === 425) { if ((w.late = (w.late || 0) + 1) > 3) return toSolo('unreachable'); w.dep = tripOf(); w.reseat = true; return retry(); } if (s.error || s.full || !s.coach) return toSolo(s.full ? 'full' : 'unreachable'); w.room = s.coach; w.reseat = false; }
    let sock; try { sock = new WebSocket(wsUrl(w.dep, w.room)); } catch { return retry(); }
    ws = sock; let open = false;
    sock.onopen = () => { if (ws !== sock) return; open = true; sock.send(JSON.stringify({ t: 'hello', key: rider.key, name: w.name, v: w.engineV })); clearInterval(ka); ka = setInterval(() => { if (sock.readyState === 1) { if (sock.kaSent && nowLocal() - sock.kaSent > 70) return sock.close(); /* nothing came back twice: dead */ sock.kaSent ||= nowLocal(); sock.send(KA); } }, 27000); };
    sock.onmessage = e => { if (ws !== sock || typeof e.data !== 'string') return; sock.kaSent = 0; if (e.data === KA) return; let m; try { m = JSON.parse(e.data); } catch { return; } if (m.t === 'welcome') { tries = 0; pinged = nowLocal(); sock.send('{"t":"ping"}'); /* only once seated: before that the room has nobody to answer */ } hear(m); };
    sock.onclose = e => { if (ws !== sock) return; ws = null; clearInterval(ka); const c = e.code;
      if (!want) return; if (c === 4001) { want = null; return status('moved'); } if (c === 4002) { want = null; return status('version'); } if (st.status === 'ended') return; /* the summary stays until the rider moves on */ if (c === 4005) return toSolo('off'); if (c === 4009) return toSolo('busy');
      if (c === 4003) { if (w.kind === 'pub' && (w.fulls = (w.fulls || 0) + 1) < 4) { w.reseat = true; return retry(0); } return toSolo('full'); }
      if (c === 4004) { w.dep = tripOf(); w.reseat = true; return retry(0); }
      if (c === 4000 || c === 4006 || c === 4008 || c === 1008 || c === 1009) { return toSolo('refused'); }
      if (!open && st.status === 'connecting' && tries >= 2) return toSolo('unreachable'); // never got in: do not keep the rider waiting
      if (tries >= RETRY.length + 2) return toSolo('unreachable'); retry(); };
    sock.onerror = () => { };
  }
  function retry(sec) { if (!want) return; const me = gen; if (st.status === 'aboard') status('reconnecting'); clearTimeout(timer); timer = setTimeout(() => { if (me === gen) connect(false); }, 1000 * (sec ?? RETRY[Math.min(tries++, RETRY.length - 1)])); }
  // ---- the solo coach: the same engine, here
  async function toSolo(why) {
    const me = ++gen, w = want; closeSocket(); if (!w) return; let E; try { E = await import('./engine.js'); } catch (e) { console.error('party engine', e); want = null; return status('off', 'broken'); } if (me !== gen) return;
    const pid = 'solo' + rider.key.slice(0, 20), dep = tripOf(nowLocal()); S.skew = 0; best = Infinity; st.mode = 'solo'; st.why = why; st.kind = 'solo';
    const state = E.create({ seed: crypto.getRandomValues(new Uint32Array(1))[0], dep, kind: 'pub', cap: 6, voice: false });
    let tr = null; const apply = ev => { const now = nowLocal(), play = state.tl || state.cp, at = play && placeAt(tr, now); return E.apply(state, ev, now, play ? at ? { [pid]: at } : {} : undefined); }; // as server/coach.js does it
    const deliver = out => { for (const o of out) if (o.to === '*' || o.to === pid || Array.isArray(o.to) && o.to.includes(pid)) hear(JSON.parse(JSON.stringify(o.m))); plan(); };
    const plan = () => { clearTimeout(timer); if (!solo || me !== gen) return; const d = E.due(state); if (d !== Infinity) timer = setTimeout(() => { if (me === gen) deliver(apply({ t: 'tick' })); }, Math.min(2 ** 31 - 1, Math.max(0, (d - nowLocal()) * 1000 + 5))); };
    solo = { send: ev => deliver(apply({ ...ev, pid })), walk(mv) { tr = track(tr, mv, nowLocal()); }, stop() { solo = null; } };
    deliver(apply({ t: 'join', pid, name: w.name, v: E.V }));
  }
  function closeSocket() { clearTimeout(timer); clearInterval(ka); const s = ws; ws = null; if (s) { s.onclose = s.onmessage = s.onerror = s.onopen = null; try { s.close(1000); } catch { } } if (solo) solo.stop(); }
  // ---- the rider's side
  async function join({ kind = 'pub', code = null, name }) {
    const me = ++gen; want = null; closeSocket(); tries = 0; best = Infinity; st.kind = kind; st.code = kind === 'pvt' ? code : null; st.summary = null; st.you = null; st.seats = []; st.calls = new Map(); st.log = []; st.orders = []; st.roles = st.menu = st.phase = null; st.tl = st.cp = undefined; st.mode = kind === 'solo' ? 'solo' : 'coach'; st.why = null; status('connecting');
    let V = 0; try { V = (await import('./engine.js')).V; } catch { } // also warms the engine for the solo coach
    const room = kind === 'pvt' ? await roomOf(code) : null; if (me !== gen) return; // the rider has changed their mind
    want = { kind, code, name, engineV: V, dep: tripOf(nowLocal()), room };
    if (kind === 'solo') return toSolo('asked'); return connect(true);
  }
  function leave() { ++gen; want = null; closeSocket(); st.mode = null; st.you = null; st.seats = []; st.calls = new Map(); st.summary = null; st.tl = st.cp = undefined; S.skew = 0; st.why = null; status('idle'); }
  function next() { const w = want || { kind: st.kind || 'pub', code: st.code, name: rider.name }; return join({ kind: st.mode === 'solo' && st.why === 'asked' ? 'solo' : w.kind === 'solo' ? 'pub' : w.kind, code: w.code, name: w.name }); }
  function send(ev) { if (!ev || typeof ev.t !== 'string') return false; if (solo) { if (FLOOR.has(ev.t)) { if (ev.t === 'mv') solo.walk(ev); return false; } /* nobody else there to see it */ solo.send(ev); return true; } if (ws && ws.readyState === 1 && st.status !== 'connecting') { if (ev.t === 'ping') pinged = nowLocal(); ws.send(JSON.stringify(ev)); return true; } return false; }
  // the page comes back from the background: phones cut sockets silently, so ask right away
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (!document.hidden && ws && ws.readyState === 1) { ws.kaSent ||= nowLocal() - 45; ws.send(KA); } else if (!document.hidden && want && !ws && !solo && st.status === 'reconnecting') { clearTimeout(timer); connect(false); } });
  return S;
}
