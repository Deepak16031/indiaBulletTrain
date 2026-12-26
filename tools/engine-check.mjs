// Checker for the party train's rules engine (src/party/engine.js). Plain node, no dependencies.
//   node tools/engine-check.mjs              everything: one line per check, exit code 1 on any failure
//   node tools/engine-check.mjs --fuzz 500   the number of fuzzed coaches (default 3000)
//   node tools/engine-check.mjs --only fuzz  only the checks whose name contains the word
//   node tools/engine-check.mjs --seed 77    replay one fuzzed coach and print where it fails
import { isMainThread, Worker, parentPort, workerData } from 'node:worker_threads';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import * as E from '../src/party/engine.js';
import * as C from '../src/party/content.js';
import { makeTimetable, clockText } from '../src/core/timetable.js';
import { ROUTE } from '../src/party/route.js';
import * as G from '../src/party/ticketless-shared.js';
import * as T from '../src/party/coaches.js';
import * as K from '../src/party/chain-shared.js';
import { suspicion, isCaught } from '../src/party/chain-rules.js';

const TABLE = makeTimetable(ROUTE.stations), IST = 19800, DAY = 86400, HALF = 10800;
const DAY0 = Math.floor(1798000000 / DAY) * DAY - IST;              // a midnight in India
const DEPS = [0, 1, 2, 3, 4, 5, 6, 7].map(k => DAY0 + k * HALF);     // the eight departures of that day: even = from Mumbai
const DEP_N = DEPS[4], DEP_S = DEPS[5];                               // 12:00 from Mumbai, 15:00 from Sabarmati
const mulberry = a => () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ a >>> 15, a | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const pidOf = x => 'Qz-rider-' + x;                                   // every test id carries 'Qz': nothing else in the game does
const CARD = Object.fromEntries(C.DRIVER.calls.map(k => [k.id, k.answer]));
const PRICE = Object.fromEntries([...C.MENU.staples, ...C.MENU.regional, ...C.MENU.specials].map(x => [x.id, x.price]));

// ------------------------------------------------------------------------------------------------ a host for the scenarios
class Coach {
  constructor({ seed = 1, dep = DEP_N, kind = 'pvt', cap, voice = true, at = -300 } = {}) {
    this.st = E.create({ seed, dep, kind, cap: cap || (kind === 'pvt' ? 8 : 6), voice }); this.dep = this.st.dep; this.tr = E.scheduleOf(this.dep);
    this.now = this.dep + at; this.on = new Set(); this.box = new Map(); this.all = []; this.ticks = 0; this.maxSteps = 0; this.auto = new Set();
  }
  T(x) { return this.dep + x; }
  apply(ev, now = this.now) {
    const out = E.apply(this.st, ev, now, this.pl && this.pl(now)); if (this.st.bug) throw Error('engine caught its own error: ' + this.st.bugText);
    if (Number.isFinite(now) && now > this.now) this.now = now;
    this.maxSteps = Math.max(this.maxSteps, this.st.steps);
    if (ev && ev.t === 'join' && out.some(o => o.to === ev.pid && o.m.t === 'welcome')) this.on.add(ev.pid);
    for (const o of out) { this.all.push({ at: this.now, to: o.to, m: o.m }); for (const pid of o.to === '*' ? this.on : Array.isArray(o.to) ? o.to : [o.to]) { if (!this.box.has(pid)) this.box.set(pid, []); this.box.get(pid).push(o.m); } }
    if (ev && ev.t === 'gone') this.on.delete(ev.pid);
    return out;
  }
  join(x, name, v = E.V) { return this.apply({ t: 'join', pid: pidOf(x), name: name || { title: 'chai-inspector', tag: String(x).slice(0, 3) }, v }); }
  gone(x) { return this.apply({ t: 'gone', pid: pidOf(x) }); }
  do(x, ev) { return this.apply({ ...ev, pid: pidOf(x) }).filter(o => o.to === pidOf(x) || o.to === '*' || (Array.isArray(o.to) && o.to.includes(pidOf(x)))).map(o => o.m); }
  // run the clock to time t (seconds after the departure), waking exactly when the engine asks
  go(x) { const t = this.dep + x; for (let d = E.due(this.st); d <= t; d = E.due(this.st)) { this.ticks++; this.apply({ t: 'tick' }, Math.max(d, this.now)); this.work(); } this.apply({ t: 'tick' }, t); this.work(); return this; }
  // the people in this.auto do their jobs properly: routine calls of their role are answered right at once (not the brake, not the horn lamp)
  work() { for (const k of this.st.calls.slice()) if (k.role && this.auto.has(k.pid) && k.k !== 'brake' && k.k !== 'hornreq' && !(k.human && this.manual)) this.apply({ t: 'answer', pid: k.pid, call: k.id, pick: k.k === 'card' ? k.ans : k.k === 'pour' ? k.m.c : k.k === 'ticket' ? (k.human ? 'wave' : k.f ? 'check' : 'wave') : 'horn', ms: 900 }); }
  busy(...xs) { for (const x of xs) this.auto.add(pidOf(x)); return this; }
  lazy(...xs) { for (const x of xs) this.auto.delete(pidOf(x)); return this; }
  wait(sec) { return this.go(this.now - this.dep + sec); }
  got(x, type, from = 0) { return (this.box.get(pidOf(x)) || []).slice(from).filter(m => m.t === type); }
  last(x, type) { const a = this.got(x, type); return a[a.length - 1]; }
  mark(x) { return (this.box.get(pidOf(x)) || []).length; }
  P(x) { return this.st.P.find(p => p.pid === pidOf(x)); }
  wallet(x) { return this.P(x).w; }
  seat(x) { return this.P(x).seat; }
  open(x, kind) { const p = pidOf(x); return this.st.calls.filter(k => (k.pid === p || (k.pids && k.pids.includes(p))) && (!kind || k.k === kind)); }
  // run until x has an open call of that kind (or until the limit, seconds after the departure); returns the call message
  until(x, kind, limit, test = () => true) { for (;;) { const k = this.open(x, kind).find(k => test(k)); if (k) return this.got(x, 'call').find(m => m.id === k.id); const d = E.due(this.st); if (!(d <= this.dep + limit)) return null; this.apply({ t: 'tick' }, Math.max(d, this.now)); this.work(); } }
  role(r) { const pid = this.st.R[r].pid; return pid ? pid.slice(9) : null; }
}
const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw Error(`${what}: expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`); };
const ok = (x, what) => { if (!x) throw Error(what); };
const ms3 = x => Math.round(x * 1000) / 1000;
const near = (a, b, tol, what) => { if (!(Math.abs(a - b) <= tol)) throw Error(`${what}: expected ${b} ± ${tol}, got ${a}`); };

// ------------------------------------------------------------------------------------------------ judging a ticket from what a TT can see
// The fault a careful TT would find on a simulated passenger's ticket, given the trip and the phase. null: wave on.
function judge(tk, dep, phase) {
  const tr = E.scheduleOf(dep), ids = tr.stops.map(s => s.id), from = ids.indexOf(tk.from), to = ids.indexOf(tk.to), i = phase.i, standing = phase.p === 'station';
  if (tk.kind !== 'ticket') return tk.kind;
  if (tk.cls !== 'seat') return 'berth';
  if (tk.seat > 50) return 'seat';
  if (tk.train !== dep) return 'train';
  if (to < 0) return 'off-line';
  if (from === to) return 'same';
  if (to < from) return 'wrong-way';
  if (to < i) return 'passed';
  if (from > (standing ? i : i - 1)) return 'not-yet';
  return null;
}

// ------------------------------------------------------------------------------------------------ Ticketless: what a message may carry
const BODY = 'at,block,bolts,by,id,in,legs,n,of,ph,riders,ring,shut,tt,until', LEG = 'at,to,v,x,x0,z,z0', YOU = { tt: 'checks,role,tips,whistles', rider: 'blockAt,bolt,caught,excuses,fakes,last,pass,role,safe,stamps,ticket,tip,wt' };
const EV = { open: 'tl', play: 'tl', sum: 'tl', in: 'in', over: '', left: 'seat', tt: 'tt', hic: 'seat', go: 'at,seat,to,v,x,x0,z,z0', ring: 'seat,until', off: 'seat,why', valid: 'seat', caught: 'line,seat', excuse: 'pick,seat', bolt: 'seat,until', whistle: 'coach,until', block: 'gate,seat,until', stamp: 'coach,seat', pass: 'coach', you: 'you', flash: 'coach', paid: 'n,seat', tipped: 'heard,seat', tipend: 'end,seat', blocked: 'gate,held,tt' };
const keysOf = (o, ...drop) => Object.keys(o).filter(k => !drop.includes(k)).sort().join();
function bodyFault(b) {
  if (keysOf(b, 'sum', 'you') !== BODY) return 'keys of the body: ' + keysOf(b); if (!!b.sum !== (b.ph === 'sum')) return 'a summary outside the summary';
  for (const r of b.riders) if (Object.keys(r).some(k => !['seat', 'sim', 'caught', 'out', 'excuse'].includes(k))) return 'keys of a rider: ' + keysOf(r);
  for (const l of Object.values(b.legs)) if (keysOf(l) !== LEG) return 'keys of a leg'; if (b.ring && keysOf(b.ring) !== 'seat,until' || b.shut && keysOf(b.shut) !== 'coach,until' || Object.values(b.block).some(x => keysOf(x) !== 'seat,until')) return 'keys of ring, shut or block';
  return null;
}
const youFault = (y, role) => y && (y.role !== role || keysOf(y) !== YOU[role] || role === 'tt' && y.tips.some(x => keysOf(x) !== 'coach,seat')) ? `the ${role} is told ${JSON.stringify(y)}` : null;
// role(pid): 'tt' | 'rider' | null, by the state. null when the message is all right
function tlFault(o, role) {
  const m = o.m; if (m.t === 'welcome') return m.tl === null ? null : !m.tl ? 'welcome without tl' : bodyFault(m.tl) || (m.tl.you ? youFault(m.tl.you, role(o.to) || 'nobody') : null);
  if (m.t !== 'tl') return null; if (EV[m.ev] === undefined || keysOf(m, 't', 'ev') !== EV[m.ev]) return 'keys of ' + JSON.stringify(m);
  if (m.tl) return o.to !== '*' ? 'a phase for some only' : bodyFault(m.tl);
  if (m.ev === 'you') return typeof o.to !== 'string' || o.to === '*' ? 'you for many' : youFault(m.you, role(o.to) || 'nobody');
  if (m.ev === 'flash') return role(o.to) === 'tt' ? null : 'a flash for somebody who is not the TT';
  if (m.ev === 'pass') return Array.isArray(o.to) ? null : 'a pass for everybody';
  if (m.ev === 'stamp') return Array.isArray(o.to) && o.to.every(p => role(p) === 'rider') ? null : 'a stamp for others than the riders';
  if (['paid', 'tipped', 'tipend', 'blocked'].includes(m.ev) || m.ev === 'block' && o.to !== '*') return typeof o.to === 'string' && role(o.to) === 'rider' ? null : `${m.ev} for others than one rider`;
  return o.to === '*' ? null : `${m.ev} for some only`;
}
const roleIn = (...states) => pid => { for (const L of states) { const y = L && L.Y.find(y => y.pid === pid && !y.out); if (y) return y.tt ? 'tt' : 'rider'; } return null; };

// ------------------------------------------------------------------------------------------------ Chain pulling: what a message may carry
const CP_BODY = 'at,by,hat,id,in,legs,n,of,ph,players,pointed,says,until', CP_EV = { open: 'cp', ride: 'cp', stop: 'cp', sum: 'cp', in: 'in', over: '', left: 'seat', go: 'at,seat,to,v,x,x0,z,z0', say: 'from,kind,to', pointed: 'seat', you: 'you' };
const cpBody = b => keysOf(b, 'sum', 'you') !== CP_BODY ? 'keys of the body: ' + keysOf(b) : !!b.sum !== (b.ph === 'sum') ? 'a summary outside the summary' : b.players.some(p => Object.keys(p).some(k => !['seat', 'sim', 'out'].includes(k))) ? 'keys of a player' : b.says.some(x => keysOf(x) !== 'from,kind,to') ? 'keys of a word' : null;
const cpYou = y => y && (keysOf(y) !== 'pass,point,role,says,seen' || y.seen && keysOf(y.seen) !== 'coach,here,mates') ? 'keys of you' : null;
function cpFault(o) { const m = o.m; if (m.t === 'welcome') return m.cp === null ? null : !m.cp ? 'welcome without cp' : cpBody(m.cp) || cpYou(m.cp.you); if (CP_EV[m.ev] === undefined || keysOf(m, 't', 'ev') !== CP_EV[m.ev]) return 'keys of ' + JSON.stringify(m); if (m.ev === 'you') return typeof o.to !== 'string' || o.to === '*' ? 'you for many' : cpYou(m.you); return o.to !== '*' ? `${m.ev} for some only` : m.cp ? m.cp.you ? 'somebody\'s you for all' : cpBody(m.cp) : null; }

// ------------------------------------------------------------------------------------------------ the fuzz: one coach, a whole trip
const JUNK = [undefined, null, NaN, -1, 0, 1.5, 1e308, -Infinity, Infinity, '', 'x'.repeat(5000), {}, [], [1, 2, 3], { a: { b: {} } }, true, false, '__proto__', 'constructor', 'toString', 'hasOwnProperty', -0, 2 ** 53, '\u0000\u0007', '😀'.repeat(10), 'driver', 'wave', 'horn', 7, '7', { t: 'tick' }, 'a\u202eb', 99999999];
function fuzzOne(seed, trace) {
  const R = mulberry(seed * 2654435761 >>> 0), int = n => Math.floor(R() * n), pick = a => a[int(a.length)], junk = () => pick(JUNK);
  const kind = R() < .5 ? 'pub' : 'pvt', cap = kind === 'pub' ? 6 : 8, voice = R() < .6, dep = pick(DEPS), tr = E.scheduleOf(dep);
  let st = E.create({ seed: seed * 7919 >>> 0, dep, kind, cap, voice });
  const sleepy = R() < .05, mean = pick([1.2, 4, 4, 12, 12, 40, 40, 120]), nPool = 2 + int(kind === 'pub' ? 9 : 12), pool = Array.from({ length: nPool }, (x, i) => pidOf(seed.toString(36) + '-' + i));
  const start = R(); let now = start < .45 ? dep - 60 - R() * 1100 : start < .9 ? dep + R() * tr.arr - R() * dep : tr.arr - 200 + R() * 500; if (!(now > dep - 1200)) now = dep + R() * (tr.arr - dep);
  const me = new Map(pool.map(p => [p, { on: false, w: null, credit: 0, cap: 0, calls: new Map(), done: new Set(), seen: new Set(), later: new Map() }]));
  const serial = new Map(), paid = new Set(), known = new Set(); // known: the ids that have been aboard this coach
  const places = {}, floor = () => { if (R() < .2) { const c = 3 + int(3); places[pick(pool)] = R() < .4 ? { x: G.STAMPS[c].x, z: G.STAMPS[c].z } : { x: R() * 4 - 2, z: 37 - R() * 74 }; } return R() < .3 ? undefined : R() < .03 ? junk() : places; }; let chains = 0, rounds = 0, playAt = null, tlPaid = new Map();
  let clock = 0, phase = null, events = 0, maxSize = 0, maxSteps = 0, wakes = 0, fail = null, lastSize = 0;
  const note = (...a) => { if (trace) console.log((now - dep).toFixed(2), ...a); };
  const bad = msg => { if (!fail) fail = `seed ${seed} at ${(now - dep).toFixed(2)} s, event ${events}: ${msg}`; };
  const entitle = (u, id, kind, m) => { if (u.seen.has(id)) return; u.seen.add(id); u.cap += kind === 'card' || kind === 'vigil' || kind === 'depart' || kind === 'ticket' ? 3 : kind === 'brake' ? 5 : kind === 'hornreq' ? 1 : kind === 'announce' ? 1 : kind === 'flag' ? 2 : kind === 'pour' ? (m.sim ? 2 : Math.min((PRICE[m.item] || 0) * m.n, Math.ceil((PRICE[m.item] || 0) * m.n / 2) + 2)) : 0; }; // a simulated order pays the tip only, a person's never more than it cost
  function step(ev, t) {
    events++; if (trace) note('>', String(JSON.stringify(ev)).slice(0, 160), t === now ? '' : t);
    let out; const L0 = st.tl && { ph: st.tl.ph, Y: st.tl.Y.map(y => ({ pid: y.pid, tt: y.tt, out: y.out, on: st.P.some(p => p.pid === y.pid && p.on) })) }, off0 = L0 && L0.ph === 'play' ? st.P.filter(p => !p.on).map(p => [p, p.w]) : []; tlPaid.clear(); const C0 = st.cp && st.cp.ph !== 'join' && st.cp.ph !== 'sum' ? { pids: st.cp.Y.map(y => y.pid), off: st.P.filter(p => !p.on).map(p => [p, p.w]) } : null;
    try { out = E.apply(st, ev, t, floor()); } catch (e) { return bad('apply threw: ' + e.message); }
    if (st.bug) return bad('engine caught its own error: ' + st.bugText);
    if (!Array.isArray(out)) return bad('apply did not return a list');
    if (off0.length && !(st.tl && st.tl.ph === 'play')) for (const [p, w] of off0) if (p.w > w && me.has(p.pid) && L0.Y.some(y => y.pid === p.pid)) me.get(p.pid).cap += p.w - w; // the round paid somebody who had gone
    if (C0 && !(st.cp && st.cp.ph !== 'sum')) for (const [p, w] of C0.off) if (p.w > w && me.has(p.pid) && C0.pids.includes(p.pid)) me.get(p.pid).cap += p.w - w;
    if (typeof t === 'number' && Number.isFinite(t) && t > clock) clock = t;
    if (typeof t === 'number' && Number.isFinite(t) && t > now) now = t;
    if (st.t !== 0 && st.t !== clock) bad(`engine clock ${st.t} is not the latest time it was given, ${clock}`);
    maxSteps = Math.max(maxSteps, st.steps);
    // ---- every message
    if (ev && ev.t === 'join' && typeof ev.pid === 'string' && me.has(ev.pid) && out.some(o => o.to === ev.pid && o.m && o.m.t === 'welcome')) { me.get(ev.pid).on = true; known.add(ev.pid); }
    for (const o of out) {
      if (!o || typeof o.m !== 'object' || typeof o.m.t !== 'string' || !(o.to === '*' || typeof o.to === 'string' || (Array.isArray(o.to) && o.to.every(x => typeof x === 'string')))) { bad('malformed output ' + JSON.stringify(o)); continue; }
      const m = o.m, js = JSON.stringify(m); if (trace) note('  <', typeof o.to === 'string' ? o.to.slice(9) : o.to === '*' ? '*' : '[' + o.to.map(x => x.slice(9)) + ']', js.slice(0, 200));
      if (js.includes('Qz')) for (const pid of known) if (js.includes(pid)) bad('a pid inside a message: ' + js.slice(0, 300));
      const nos = js.match(/T1\d{5,}/g);
      if (nos) { if (m.t === 'ticket' && typeof o.to === 'string' && m.no) serial.set(m.no, o.to); for (const no of nos) if (typeof o.to !== 'string' || (serial.has(no) && serial.get(no) !== o.to) || !serial.has(no) && m.t !== 'welcome') bad(`hidden ticket ${no} in a message to somebody else: ${js.slice(0, 200)}`); else if (!serial.has(no)) serial.set(no, o.to); }
      if (m.t === 'ticket' && typeof o.to !== 'string') bad('a ticket sent to more than one player');
      if (m.t === 'phase') phase = m.phase;
      if (m.t === 'tl' || m.t === 'welcome') { const f = tlFault(o, roleIn(st.tl, L0)); if (f) bad('Ticketless: ' + f); }
      if (m.t === 'cp' || m.t === 'welcome') { const f = cpFault(o); if (f) bad('Chain pulling: ' + f); } if (m.t === 'cp' && m.ev === 'sum') chains++; if (st.tl && st.cp) bad('two games at once');
      if (m.t === 'tl' && m.ev === 'play') playAt = now; if (m.t === 'tl' && m.ev === 'over') playAt = null; if (m.t === 'welcome') playAt = null;
      if (m.t === 'tl' && m.ev === 'sum') { rounds++; if (playAt !== null && now - playAt > G.ROUND + G.RING + G.RING_LAG + G.EXCUSE + .5) bad(`a round of ${now - playAt} s`); playAt = null; for (const p of st.P) if (p.on && !sleepy) { const x = m.tl.sum.pay.find(x => x.seat === p.seat && !m.tl.riders.some(r => r.sim && r.seat === x.seat)), got = tlPaid.get(p.pid) || 0; if (x && L0 && L0.Y.some(y => y.pid === p.pid && !y.out && y.on) && x.total !== got) bad(`the summary says ${x.total}, the wallet moved by ${got}`); } }
      if (m.t === 'call' && m.kind === 'ticket' && m.seat !== undefined && Object.keys(m).sort().join() !== 'at,id,kind,name,react,seat,t,ttl') bad('the TT card of a human passenger carries more than seat, name and reaction: ' + js);
      const tos = o.to === '*' ? [...me].filter(([, u]) => u.on).map(([p]) => p) : Array.isArray(o.to) ? o.to : [o.to];
      for (const pid of tos) {
        const u = me.get(pid); if (!u) continue;
        if (m.t === 'welcome') {
          phase = m.phase; if (!m.you) { bad('welcome without you'); continue; }
          if (u.w === null) { if (m.you.wallet > 50) bad('first wallet above 50'); u.cap += 50; u.credit += m.you.wallet; } else if (m.you.wallet > u.w) u.credit += m.you.wallet - u.w; // paid while away or during a resync
          u.w = m.you.wallet; u.seat = m.you.seat;
          for (const k of m.you.calls) { entitle(u, k.id, k.kind, k); if (!u.done.has(k.id)) u.calls.set(k.id, { m: k, phase }); }
          if (m.you.ticket && !u.seen.has(m.you.ticket.no)) { u.seen.add(m.you.ticket.no); u.cap += 4; }
          if (m.you.stamps.length > 12) bad('more than 12 stamps');
        } else if (m.t === 'wallet') {
          if (!Number.isInteger(m.v) || m.v < 0 || !Number.isInteger(m.d) || m.d === 0) bad('wallet message not whole or negative: ' + js);
          if (u.w !== null && !sleepy && m.v !== u.w + m.d) bad(`wallet jumped: had ${u.w}, message says ${js}`);
          u.w = m.v; if (m.d > 0) u.credit += m.d; if (m.why === 'ticketless') { tlPaid.set(pid, m.d); if (m.d > 0) u.cap += m.d; if (m.d > 200) bad('a round that pays ' + m.d); } if (m.why === 'chain') { if (m.d > 0) u.cap += m.d; if (m.d > K.PAY.away) bad('a round of Chain pulling that pays ' + m.d); }
        } else if (m.t === 'call') { entitle(u, m.id, m.kind, m); u.calls.set(m.id, { m, phase }); }
        else if (m.t === 'ticket' && m.no) { if (!u.seen.has(m.no)) { u.seen.add(m.no); u.cap += 4; } }
        else if (m.t === 'stamp') u.cap += m.pay + 2;
        else if (m.t === 'result' && m.call !== undefined) {
          const k = u.calls.get(m.call);
          const later = u.later.get(m.call);                       // a human passenger was waved on: the truth follows in a second result
          if (later !== undefined) { u.later.delete(m.call); if (typeof m.ok !== 'boolean' || m.why === 'later') bad('the second result of a wave must carry the truth: ' + js); if (now > later + .5 && !sleepy) bad(`the truth about a wave came ${(now - later).toFixed(2)} s after the promised time`); if (m.pay > 0) { if (paid.has(m.call)) bad(`call ${m.call} was paid twice`); paid.add(m.call); } continue; }
          if (u.done.has(m.call)) bad(`two results for call ${m.call} to one player`);
          u.done.add(m.call); u.calls.delete(m.call);
          if (m.why === 'later') { if (m.ok !== null || m.pay !== 0 || !(m.until > now) || m.until - now > 25.001) bad('a wave must be answered with ok null, no pay and the time of the truth: ' + js); u.later.set(m.call, m.until); }
          if (m.pay > 0) { if (paid.has(m.call)) bad(`call ${m.call} was paid twice`); paid.add(m.call); }
          if (k && k.judged !== undefined && m.void !== true && m.why !== 'missed' && m.ok !== (k.judged === k.picked)) bad(`ticket not checkable: a careful TT ${k.judged ? 'checks' : 'waves'} ${JSON.stringify(k.m.tk)} in ${JSON.stringify(k.phase)}, the engine says fault=${m.fault}`);
          if (k && k.m.kind === 'ticket' && k.m.seat !== undefined && k.picked === false && m.void !== true && m.ok !== null) bad('the TT learnt the truth about a human passenger on waving: ' + js);
        }
      }
    }
    if (ev && ev.t === 'gone' && me.has(ev.pid)) me.get(ev.pid).on = false;
    // ---- the state
    const seats = new Set();
    for (const p of st.P) {
      if (!Number.isInteger(p.w) || p.w < 0) bad(`wallet of ${p.pid} is ${p.w}`);
      if (p.seat) { if (seats.has(p.seat) || p.seat > cap || p.seat < 1 || !Number.isInteger(p.seat)) bad(`seat ${p.seat} twice or out of range`); seats.add(p.seat); } else if (p.on) bad('connected without a seat');
      const u = me.get(p.pid); if (u && u.on !== p.on) bad(`${p.pid}: host says connected=${u.on}, engine says ${p.on}`);
      if (u && u.on && !sleepy && u.w !== p.w) bad(`${p.pid}: wallet by messages ${u.w}, in state ${p.w}`);
      if (u && !sleepy && u.credit > u.cap) bad(`${p.pid} was paid ${u.credit} in all, more than the ${u.cap} its calls, tickets and stamps allow`);
      if (u && u.credit > (134 + .7 * Math.max(0, now - dep + 1200)) * nPool) bad(`${p.pid} was paid ${u.credit}: no rule allows that much`);
    }
    const holders = new Set(), waiting = new Set();
    for (const r of ['driver', 'tt', 'pantry']) {
      const X = st.R[r]; if (X.pid) { if (holders.has(X.pid)) bad(`${X.pid} holds two roles`); holders.add(X.pid); if (!st.P.some(p => p.pid === X.pid)) bad('a role held by nobody we know'); }
      for (const e of X.q) { if (e.pid === X.pid) bad(`${e.pid} holds ${r} and queues for it`); if (waiting.has(e.pid)) bad(`${e.pid} waits in two queues`); waiting.add(e.pid); }
      if (X.offer && !X.q.some(e => e.pid === X.offer.pid)) bad('an offer to somebody who is not waiting');
    }
    if (st.R.driver.pid && st.R.driver.offer && (st.ph.p === 'approach' || st.ph.p === 'station')) bad(`the cab is on offer in the ${st.ph.p} phase with a driver in it`);
    if (st.log.length > 30) bad('log longer than 30');
    if (st.tl) { const L = st.tl; if (L.Y.filter(y => y.tt && !y.out).length > 1) bad('two TTs'); for (const y of L.Y) if (!y.out) { const p = y.pid && st.P.find(p => p.pid === y.pid); if (y.pid && (!p || L.ph === 'play' && p.seat !== y.seat)) bad('a player without the seat'); if (!y.pid && L.ph === 'play' && st.P.some(p => p.on && p.seat === y.seat)) bad('a person and a simulated player in one seat'); } for (const h of L.hold) for (const r of ['driver', 'tt', 'pantry']) if (st.R[r].pid === h.pid || st.R[r].offer && st.R[r].offer.pid === h.pid) bad('somebody plays and has a role or an offer'); }
    const d = E.due(st); if (!(d > st.t)) bad(`due ${d} is not after now ${st.t}`);
    if (events - lastSize >= 97) { lastSize = events; const n = JSON.stringify(st).length; maxSize = Math.max(maxSize, n); if (n > 65536) bad(`state is ${n} bytes`); const on = pool.filter(p => me.get(p).on); if (on.length) { const p = pick(on), v = JSON.stringify(E.view(st, p, now)); if (v.includes('Qz')) for (const q of known) if (v.includes(q)) bad('a pid inside view()'); for (const no of v.match(/T1\d{5,}/g) || []) if (serial.get(no) !== p) bad('view() shows somebody else\'s ticket'); } }
    return out;
  }
  // ---- what a player might do
  function cpAct(pid) { const L = st.cp, y = L && L.Y.find(y => y.pid === pid && !y.out), q = R(), seat = R() < .9 ? int(cap + 1) : junk(), ev = o => ({ t: 'cp', pid, ...o }); if (!L) return ev({ do: 'start' }); if (q < .06) return ev({ do: pick(['quit', 'pass', 'start', 'pull', 'x']) }); if (L.ph === 'join' || L.ph === 'sum') return ev({ do: L.ph === 'sum' && y ? 'again' : 'join', on: R() < .8 ? true : R() < .7 ? false : junk() }); if (L.ph === 'ride') { const p = L.Y.find(y => y.pu); if (p.pid && R() < .5) return { t: 'cp', pid: p.pid, do: 'pull', coach: 3 + int(3) }; return ev({ do: 'pull', coach: R() < .9 ? 3 + int(3) : junk() }); } return R() < .5 ? ev({ do: 'say', seat, kind: pick(['vouch', 'blame', 'x']) }) : ev({ do: 'point', seat }); }
  function tlAct(pid) {
    const L = st.tl, y = L && L.Y.find(y => y.pid === pid && !y.out), seat = R() < .9 ? 1 + int(cap) : junk(), coach = R() < .95 ? 3 + int(3) : junk(), on = R() < .8 ? true : R() < .7 ? false : junk(), ev = o => ({ t: 'tl', pid, ...o });
    if (R() < .04) return ev({ do: R() < .5 ? junk() : pick(['call', 'pass', 'hic', 'check']), seat: junk(), coach: junk(), gate: junk(), on: junk(), pick: junk(), line: junk() });
    if (!L) return ev({ do: 'start' }); if (L.ph !== 'play') return ev({ do: y ? pick(['again', 'join', 'again', 'quit']) : 'join', on }); if (R() < .01) return ev({ do: 'quit' });
    if (y && y.tt) return ev(L.ring && R() < .3 ? { do: 'off' } : R() < .7 ? { do: 'check', seat } : { do: 'whistle', coach });
    if (y && y.ex) return ev({ do: 'excuse', pick: R() < .8 ? pick(y.ex.ids) : junk() });
    return ev(pick([{ do: 'hic' }, { do: 'stamp', coach }, { do: 'stamp', coach }, { do: 'stamp', coach }, { do: 'tip', seat }, { do: 'bolt' }, { do: 'pass', seat }, { do: 'pass', seat: L.Y.find(q => !q.tt && !q.tk)?.seat, d: R() * 4 }, { do: 'block', gate: R() < .9 ? 3 + int(2) : junk() }, { do: 'off' }]));
  }
  function act() {
    const pid = pick(pool), u = me.get(pid), x = R();
    if (!u.on) { if (R() < .6) return { t: 'join', pid, name: R() < .7 ? { title: pick(C.TITLES).id, tag: pick(['dm', 'ZZ', 'a', '', 'ASS', 'ab1', 'abcd']), text: pick(['Asha', '  spaced   out  ', 'x'.repeat(40), pid, 'a\u0000b\u202ec', undefined, 7]) } : junk(), v: R() < .97 ? E.V : junk() }; return { t: pick(['hand', 'order', 'say', 'answer', 'ping']), pid, role: 'driver', item: 'samosa', line: 'chai', call: 1 }; }
    if (R() < (st.tl ? .5 : .06)) return tlAct(pid); if (R() < (st.cp ? .5 : .04)) return cpAct(pid);
    const open = [...u.calls.values()];
    if (open.length && x < .45) { // answer something
      const k = pick(open), m = k.m, y = R(); let p, msx;
      const right = m.kind === 'card' ? CARD[m.card] : m.kind === 'vigil' || m.kind === 'hornreq' ? 'horn' : m.kind === 'ticket' ? (m.tk ? (judge(m.tk, dep, k.phase) ? 'check' : 'wave') : pick(['wave', 'check'])) : m.kind === 'pour' ? m.c + (R() - .5) * .3 : m.kind === 'react' ? pick(m.reactions) : m.kind === 'announce' ? pick(m.lines) : 'power';
      if (y < .7) p = right; else if (y < .85) p = pick(['horn', 'power', 'coast', 'brake', 'wipers', 'wave', 'check', .5, 'calm']); else p = junk();
      if (m.kind === 'ticket' && (p === 'wave' || p === 'check')) { k.picked = p === 'check'; if (m.tk) k.judged = !!judge(m.tk, dep, k.phase); }
      msx = m.kind === 'brake' ? (R() < .8 ? (now - m.target) * 1000 + (R() - .5) * 400 : junk()) : R() < .7 ? R() * 3000 : junk();
      if (m.kind === 'brake' && R() < .7) return null; // wait for the ring
      return { t: 'answer', pid, call: m.id, pick: p, ms: msx };
    }
    if (x < .50) return { t: 'answer', pid, call: R() < .5 ? int(st.n + 3) : junk(), pick: pick(['horn', 'wave', 'check', .8, 'calm']), ms: R() * 2000 }; // other people's calls, old calls, no calls
    if (x < .58) return { t: 'hand', pid, role: R() < .85 ? pick(['driver', 'tt', 'pantry']) : R() < .5 ? null : junk() };
    if (x < .62) return { t: R() < .6 ? 'accept' : 'drop', pid };
    if (x < .72) return { t: 'order', pid, item: R() < .85 ? pick(Object.keys(PRICE)) : junk(), treat: R() < .15 ? true : R() < .1 ? junk() : false };
    if (x < .76) return { t: 'horn', pid };
    if (x < .82) return { t: 'say', pid, line: R() < .85 ? pick(C.SAY).id : junk() };
    if (x < .85) return { t: 'voice', pid, on: R() < .7 ? true : R() < .5 ? false : junk() };
    if (x < .88) return { t: 'mute', pid, seat: R() < .8 ? 1 + int(cap) : junk(), on: R() < .8 ? true : R() < .5 ? false : junk() };
    if (x < .91) return { t: 'rtc', pid, to: R() < .85 ? 1 + int(cap) : junk(), data: pick([{ s: 1, r: 0, hi: 1 }, { d: { type: 'offer', sdp: 'v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n' } }, { d: { sdp: 'v=0\r\nm=video 9\r\n' } }, { c: ['x'.repeat(9000)] }, { who: pid }, { who: pick(pool) }, junk(), { c: 'é'.repeat(4500) }]) };
    if (x < .93) return { t: 'name', pid, name: R() < .6 ? { title: pick(C.TITLES).id, tag: pick(['q', 'KKK', 'xyz', 'A1']), text: pick(['Ravi', pid, pick(pool).slice(0, 16), '\u200b\u200b', 'नमस्ते दोस्तों चलो चलें']) } : junk() };
    if (x < .95) return { t: 'gone', pid };
    if (x < .96) return { t: 'join', pid, name: junk(), v: E.V }; // a second tab
    if (x < .97) return { t: 'ping', pid };
    if (x < .985) return { t: junk(), pid, call: junk(), pick: junk(), item: junk(), role: junk(), seat: junk(), line: junk(), to: junk(), data: junk(), name: junk(), on: junk(), treat: junk(), ms: junk(), v: junk() };
    if (x < .992) return { t: pick(['answer', 'order', 'hand', 'join', 'gone', 'rtc', 'say', 'mute', 'tick']), pid: junk(), call: junk(), name: junk(), v: junk() };
    return junk();
  }
  for (let guard = 0; guard < 400000 && !fail && now < tr.close + 20; guard++) {
    const d = E.due(st), anyOn = pool.some(p => me.get(p).on), gap = anyOn ? -Math.log(1 - R()) * mean : 5 + R() * (R() < .2 ? 1500 : 120);
    if (d <= now + gap) {
      if (sleepy && R() < .03) { step({ t: 'tick' }, now + 30 + R() * (R() < .3 ? 2400 : 90)); for (const [, u] of me) { u.calls.clear(); } continue; } // the host overslept
      wakes++; step({ t: 'tick' }, R() < .9 ? d : d + R() * .4); continue;
    }
    const ev = act(); if (ev === null) { now += Math.min(gap, .3); continue; }
    const y = R(), t = now + gap;
    step(ev, y < .03 ? t - R() * .8 : y < .035 ? NaN : y < .04 ? undefined : t);       // now and then the clock of a second socket is behind, or missing
    if (!(now >= t)) now = Math.max(now, t - 1);
    if (R() < .03) st = JSON.parse(JSON.stringify(st));                              // the server was restarted
  }
  if (!fail) step({ t: 'tick' }, now);
  if (!fail) { const n = JSON.stringify(st).length; maxSize = Math.max(maxSize, n); if (n > 65536) bad(`state is ${n} bytes at the end`); if (st.ph.p !== 'closed' && now >= tr.close + 20 && pool.some(p => me.get(p).on)) bad('the coach did not close'); }
  return { events, wakes, maxSize, maxSteps, fail, rounds, chains, records: st.P.length + st.old.length };
}

// ------------------------------------------------------------------------------------------------ a scripted full coach (speed, size, laziness)
// n people who play properly: they take roles, answer most calls right, order, talk. Returns the host's counters.
function playTrip({ seed = 5, n = 8, dep = DEP_N, from = -400, to = null, working = true, chatter = true, idle = false, tap = null } = {}) {
  const R = mulberry(seed), kind = n > 6 ? 'pvt' : 'pub', st = E.create({ seed, dep, kind, cap: kind === 'pvt' ? 8 : 6, voice: true }), tr = E.scheduleOf(dep), pids = Array.from({ length: n }, (x, i) => pidOf('p' + i));
  let now = dep + from, wakes = 0, events = 0, msgs = 0, phase = null; const calls = new Map(), end = to === null ? tr.close + 1 : dep + to, t0 = now, wallets = {};
  const feed = (ev, t) => { now = t; events++; const out = E.apply(st, ev, t); if (st.bug) throw Error(st.bugText); msgs += out.length; for (const o of out) { const m = o.m; if (tap) tap(m, st); if (m.t === 'phase') phase = m.phase; if (m.t === 'welcome') phase = m.phase; if (m.t === 'call' && !idle) for (const pid of Array.isArray(o.to) ? o.to : [o.to]) calls.set(pid + m.id, { pid, m, phase, at: now + .4 + R() * 1.6 }); if (m.t === 'offer' && !idle) calls.set(o.to + 'offer', { pid: o.to, offer: true, at: now + 1 + R() * 3 }); if (m.t === 'result' && m.call) calls.delete(o.to + m.call); } };
  for (const pid of pids) feed({ t: 'join', pid, name: { title: 'chai-inspector', tag: 'ab' }, v: E.V }, now);
  if (working && !idle) pids.forEach((pid, i) => feed({ t: 'hand', pid, role: ['driver', 'tt', 'pantry'][i % 3] }, now + i * .01));
  let nextChat = now + 5;
  while (now < end) {
    let t = E.due(st), what = 'tick', k = null;
    for (const c of calls.values()) { const at = c.m && c.m.kind === 'brake' ? c.m.target + (R() - .5) * .5 : c.at; if (at < t) { t = at; what = 'call'; k = c; } }
    if (!idle && chatter && nextChat < t) { t = nextChat; what = 'chat'; }
    if (!(t < end)) break;
    t = Math.max(t, now);
    if (what === 'tick') { wakes++; feed({ t: 'tick' }, t); }
    else if (what === 'call') {
      calls.delete(k.pid + (k.offer ? 'offer' : k.m.id));
      if (k.offer) feed({ t: 'accept', pid: k.pid }, t);
      else { const m = k.m, pick = m.kind === 'card' ? (R() < .85 ? CARD[m.card] : 'wipers') : m.kind === 'ticket' ? (m.tk ? (judge(m.tk, dep, k.phase) ? 'check' : 'wave') : R() < .4 ? 'check' : 'wave') : m.kind === 'pour' ? m.c + (R() - .5) * .16 : m.kind === 'react' ? m.reactions[Math.floor(R() * 3)] : m.kind === 'announce' ? m.lines[0] : 'horn'; feed({ t: 'answer', pid: k.pid, call: m.id, pick, ms: m.kind === 'brake' ? (t - m.target) * 1000 : 900 }, t); }
    } else {
      nextChat = t + 3 + R() * 9; const pid = pids[Math.floor(R() * n)], x = R();
      feed(x < .3 ? { t: 'order', pid, item: st.menu.ids[Math.floor(R() * 4)], treat: R() < .1 } : x < .6 ? { t: 'say', pid, line: C.SAY[Math.floor(R() * C.SAY.length)].id } : x < .75 ? { t: 'horn', pid } : x < .9 ? { t: 'hand', pid, role: ['driver', 'tt', 'pantry'][Math.floor(R() * 3)] } : { t: 'ping', pid }, t);
    }
  }
  for (const p of st.P) wallets[p.pid] = p.w;
  return { st, wakes, events, msgs, hours: (Math.min(now, end) - t0) / 3600, wallets };
}

// ------------------------------------------------------------------------------------------------ the checks
const checks = [];
const check = (name, fn) => checks.push({ name, fn });

check('determinism: same seed and events give the same bytes, also through JSON between every two events', () => {
  let n = 0;
  for (const seed of [11, 12, 13, 14, 15, 16]) {
    // record one fuzzed coach's events by wrapping apply, then replay them twice
    const tape = [], real = E.apply; let st0 = null;
    const R = mulberry(seed), dep = DEPS[seed % 8], pids = ['a', 'b', 'c', 'd', 'e'].map(pidOf), tr = E.scheduleOf(dep);
    let now = dep - 200; const st = E.create({ seed, dep, kind: 'pvt', cap: 8, voice: true }); st0 = JSON.stringify(st);
    const open = new Map(), put = (ev, t) => { tape.push([ev, t]); for (const o of real(st, ev, t)) { if (o.m.t === 'call') open.set(o.m.id, { pid: Array.isArray(o.to) ? o.to[0] : o.to, m: o.m }); if (o.m.t === 'result') open.delete(o.m.call); } };
    for (const pid of pids) put({ t: 'join', pid, name: { title: 'bridge-counter', tag: 'x' }, v: E.V }, now);
    while (now < tr.arr + 300 && tape.length < 6000) {
      const d = E.due(st), g = 2 + R() * 6;
      if (d <= now + g) { now = Math.max(now, d); put({ t: 'tick' }, now); continue; }
      now += g; const pid = pids[Math.floor(R() * 5)], x = R(), k = [...open.values()][0];
      put(k && x < .5 ? { t: 'answer', pid: k.pid, call: k.m.id, pick: k.m.kind === 'card' ? CARD[k.m.card] : k.m.kind === 'pour' ? .8 : k.m.kind === 'react' ? 'asleep' : k.m.kind === 'announce' ? k.m.lines[1] : R() < .5 ? 'wave' : 'check', ms: 300 } : x < .6 ? { t: 'hand', pid, role: ['driver', 'tt', 'pantry'][Math.floor(R() * 3)] } : x < .7 ? { t: 'order', pid, item: 'cutting-chai', treat: x < .62 } : x < .75 ? { t: 'accept', pid } : x < .8 ? { t: 'gone', pid } : x < .88 ? { t: 'join', pid, v: E.V } : x < .94 ? { t: 'horn', pid } : { t: 'say', pid, line: 'chai' }, now);
    }
    const replay = viaJson => { let s = JSON.parse(st0); const outs = []; for (const [ev, t] of tape) { outs.push(E.apply(s, ev, t)); if (viaJson) s = JSON.parse(JSON.stringify(s)); } return JSON.stringify(outs) + '\n' + JSON.stringify(s); };
    const a = replay(false), b = replay(false), c = replay(true);
    ok(a === b, `seed ${seed}: two straight runs differ`); ok(a === c, `seed ${seed}: the run through JSON differs`); ok(a.endsWith(JSON.stringify(st)), `seed ${seed}: the replay differs from the recording`);
    n += tape.length;
  }
  return `${n} events over 6 trips, 3 runs each`;
});

check('timetable: stop times, dwell and the start of braking come from the timetable itself', () => {
  for (const dep of [DEP_N, DEP_S]) {
    const tr = E.scheduleOf(dep), a = TABLE.at(dep); eq(tr.dir, a.dir, 'direction'); near(tr.arr, a.arr, .002, 'arrival');
    eq(tr.stops.length, 12, 'stops');
    for (const s of tr.stops.slice(1)) {
      ok(TABLE.at(s.arr - .05).v > 0 && TABLE.at(s.arr + .05).v === 0 && TABLE.at(s.arr + .05).stand === s.id, `${s.id}: the train does not stop at ${s.arr}`);
      ok(TABLE.at(s.brake - .05).acc >= 0 && TABLE.at(s.brake + .05).acc < 0, `${s.id}: braking does not start at ${s.brake}`);
      if (s.dep !== null) ok(TABLE.at(s.dep - .05).v === 0 && TABLE.at(s.dep + .05).v > 0, `${s.id}: the train does not leave at ${s.dep}`);
    }
    const short = tr.stops.find(s => s.id === (tr.dir > 0 ? 'sabarmati' : 'ahmedabad')), long = tr.stops.find(s => s.id === 'surat');
    near(long.arr - long.brake, 125.76, .05, 'braking for Surat'); ok(short.arr - short.brake < 100, 'the short leg between Ahmedabad and Sabarmati brakes for less than 100 s: no constant was assumed');
  }
  return 'both directions, 11 stops each; braking 125.8 s, 98.8 s on the short leg';
});

check('boarding: a coach made in the turn-round; platform chai; chart prepared at 60 s before the departure', () => {
  const k = new Coach({ at: -900 });
  k.join('A'); k.join('B'); k.join('C'); k.join('D');
  const w = k.last('A', 'welcome'); eq(w.phase.p, 'boarding', 'phase'); eq(w.you.wallet, 50, 'wallet'); eq(w.you.stamps, ['bkc'], 'boarding at the platform stamps the origin'); eq(w.phase.chart, k.T(-60), 'chart time');
  eq(k.do('A', { t: 'hand', role: 'pantry' }).find(m => m.t === 'shift').ev, 'up', 'the pantry works before the departure'); eq(k.role('pantry'), 'A', 'pantry holder');
  k.wait(2); eq(k.do('B', { t: 'hand', role: 'driver' }).find(m => m.t === 'shift').ev, 'queued', 'driver before the chart: queued');
  k.wait(2); k.do('C', { t: 'hand', role: 'driver' }); k.wait(2); k.do('D', { t: 'hand', role: 'tt' });
  eq(k.role('driver'), null, 'no driver before the chart'); eq(k.last('A', 'roles').roles.driver.queue, [k.seat('B'), k.seat('C')], 'queue in order of waiting');
  ok(k.until('A', 'pour', -61), 'simulated passengers order platform chai from a human pantry');
  k.go(-60.001); eq(k.role('driver'), null, 'still no driver a moment before the chart');
  k.go(-60); eq(k.role('driver'), 'B', 'the first hand drives'); eq(k.role('tt'), 'D', 'TT drawn'); eq(k.st.R.driver.ends, k.T(180), 'the first shift is counted from the departure');
  ok(k.all.some(o => o.m.t === 'fx' && o.m.kind === 'chart'), 'fx chart'); eq(k.last('C', 'roles').roles.driver.queue, [k.seat('C')], 'C still waits');
  ok(!k.got('D', 'ticket').length && !k.open('D').length, 'no tickets and no TT cards before the departure');
  const dc = k.until('B', 'depart', 0); ok(dc && dc.at === k.T(-3) && dc.ttl === 3, 'the depart call comes 3 s before the departure');
  k.go(0); eq(k.last('A', 'phase').phase.p, 'running', 'running at the departure'); ok(k.got('C', 'ticket').length === 1, 'tickets are dealt at the departure');
  return 'pantry at once, driver and TT drawn at T-60, first shift ends at T+180';
});

check('chart: fewest shifts first, then longest wait; a holder cannot keep the role by raising a hand again', () => {
  const k = new Coach({ at: 100 }); for (const x of 'ABCD') k.join(x); k.busy('A', 'B', 'C', 'D');
  k.do('A', { t: 'hand', role: 'pantry' }); eq(k.role('pantry'), 'A', 'vacant: granted at once'); eq(k.st.R.pantry.ends, k.T(280), 'shift of 180 s');
  k.wait(2); eq(k.do('A', { t: 'hand', role: 'pantry' })[0], { t: 'err', code: 'holding', role: 'pantry' }, 'the holder cannot queue for the own role');
  k.wait(3); k.do('B', { t: 'hand', role: 'pantry' }); k.wait(5); k.do('C', { t: 'hand', role: 'pantry' });
  k.wait(1); k.do('B', { t: 'hand', role: 'pantry' }); eq(k.st.R.pantry.q.find(e => e.pid === pidOf('B')).at, k.T(105), 'raising a raised hand does not restart or improve the wait');
  k.go(280); eq(k.last('B', 'offer'), { t: 'offer', role: 'pantry', ttl: 20, until: k.T(300) }, 'B waited longest: B gets the offer, with 20 s to take it'); eq(k.role('pantry'), 'A', 'A works on while the offer is open');
  k.wait(2); k.do('B', { t: 'accept' }); eq(k.role('pantry'), 'B', 'B has the pantry'); eq(k.last('A', 'shift').ev, 'over', 'A is told'); eq(k.P('A').sh, 1, 'A served one shift');
  k.wait(1); k.do('A', { t: 'hand', role: 'pantry' }); k.wait(20); k.do('D', { t: 'hand', role: 'pantry' });        // A waits longer than D but has a shift behind
  eq(k.last('A', 'roles').roles.pantry.queue, [k.seat('C'), k.seat('D'), k.seat('A')], 'the chart: C (0 shifts, first), D (0 shifts), A (1 shift)');
  eq(k.st.R.pantry.ends, k.T(282 + 180), 'B\'s shift'); k.go(462);
  eq(k.last('C', 'offer').role, 'pantry', 'C next'); k.do('C', { t: 'accept' }); k.wait(1); k.do('B', { t: 'hand', role: 'pantry' });
  k.go(k.st.R.pantry.ends - k.dep); ok(k.got('D', 'offer').length === 1 && !k.got('A', 'offer').length, 'D (no shift yet) before A, who waited longer'); k.do('D', { t: 'accept' });
  k.go(k.st.R.pantry.ends - k.dep); ok(k.got('A', 'offer').length === 1 && k.got('B', 'offer').length === 1, 'A and B both have one shift: A waited longer'); k.do('A', { t: 'accept' });
  eq([k.P('A').sh, k.P('B').sh, k.P('C').sh, k.P('D').sh], [2, 1, 1, 1], 'shifts served');
  // dropping and raising again does not jump the queue either
  k.wait(11); k.do('A', { t: 'drop' }); eq(k.last('B', 'offer').until, k.now + 20, 'A dropped: B (waiting) is offered the role'); k.wait(1.1); eq(k.do('A', { t: 'hand', role: 'pantry' }).find(m => m.t === 'shift').ev, 'queued', 'A is queued behind'); k.do('B', { t: 'accept' }); eq(k.role('pantry'), 'B', 'B has it again');
  return 'A B C D served in the order A, B, C, D, A; re-raising and drop-and-raise gain nothing';
});

check('chart: a long trip with people coming and going stays fair (no one two shifts ahead while somebody waits)', () => {
  let worst = 0;
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
    const R = mulberry(seed), k = new Coach({ seed, at: 30 }), names = 'ABCDEFG'.split(''); for (const x of names) k.join(x);
    const want = new Set(names);                                             // everybody wants to drive, all trip long
    for (const x of names) k.do(x, { t: 'hand', role: 'driver' });
    while (k.now < k.T(9000)) {
      const d = Math.min(E.due(k.st), k.now + 1 + R() * 3); k.apply({ t: 'tick' }, d);
      for (const x of names) if (k.on.has(pidOf(x))) {
        for (const c of k.open(x)) if (c.k !== 'react' && R() < .9) k.do(x, { t: 'answer', call: c.id, pick: c.k === 'card' ? c.ans : c.k === 'announce' ? c.m.lines[0] : 'horn', ms: c.k === 'brake' ? (k.now - c.m.target) * 1000 : 500 });
        if (k.st.R.driver.offer && k.st.R.driver.offer.pid === pidOf(x)) k.do(x, { t: 'accept' });
        else if (k.role('driver') !== x && !k.st.R.driver.q.some(e => e.pid === pidOf(x)) && R() < .5) k.do(x, { t: 'hand', role: 'driver' }); // re-raise all the time
        if (R() < .002) k.gone(x);
      } else if (R() < .02) { k.join(x); }
      // the invariant: among people connected with a hand up or holding, nobody is two shifts ahead of somebody who has waited a whole shift
      const waiters = k.st.R.driver.q.filter(e => k.on.has(e.pid) && k.now - e.at > 400).map(e => k.st.P.find(p => p.pid === e.pid)), h = k.st.R.driver.pid && k.st.P.find(p => p.pid === k.st.R.driver.pid);
      if (h && waiters.length) { const gap = h.sh - Math.min(...waiters.map(p => p.sh)); worst = Math.max(worst, gap); ok(gap <= 2, `seed ${seed}: the driver is on shift ${h.sh} while a rider with ${h.sh - gap} has waited over 400 s`); }
    }
    const sh = names.map(x => k.P(x).sh); ok(Math.max(...sh) - Math.min(...sh) <= 4, `seed ${seed}: shifts ${sh} are too uneven`);
  }
  return `8 trips of 7 riders who all want to drive, leave and return; largest lead of a holder over a waiter: ${worst} shift(s)`;
});

check('chart: renewal when nobody waits; 120 s shifts when three wait; the offer times out after 20 s, twice lowers the hand', () => {
  const k = new Coach({ at: 700 }); for (const x of 'ABCDE') k.join(x); k.busy('A', 'B', 'C', 'D', 'E');   // from +700 s: well clear of a station (Thane is left at +603, Virar brakes at +1150)
  k.do('A', { t: 'hand', role: 'pantry' }); k.go(880.5); eq(k.role('pantry'), 'A', 'A carries on'); eq(k.last('A', 'shift'), { t: 'shift', role: 'pantry', ev: 'renewed', ends: k.T(1060) }, 'renewed for 180 s'); eq(k.P('A').sh, 2, 'a renewal is a shift');
  k.do('B', { t: 'hand', role: 'pantry' }); k.wait(1); k.do('C', { t: 'hand', role: 'pantry' }); k.wait(1); k.do('D', { t: 'hand', role: 'pantry' });
  k.go(1060); eq(k.last('B', 'offer'), { t: 'offer', role: 'pantry', ttl: 20, until: k.T(1080) }, 'B offered, 20 s to accept'); eq(k.st.R.pantry.ends, null, 'no end time while the offer is open'); eq(k.last('A', 'roles').roles.pantry.offer, k.seat('B'), 'the coach sees whose turn it is');
  k.go(1079.9); eq(k.do('C', { t: 'accept' })[0].code, 'nooffer', 'only the one who was offered can accept'); eq(k.role('pantry'), 'A', 'the holder works on while the offer is open');
  k.go(1080); eq(k.last('B', 'shift').ev, 'passed', 'B let it pass'); eq(k.last('C', 'offer').until, k.T(1100), 'C offered next'); eq(k.last('A', 'roles').roles.pantry.queue, [k.seat('C'), k.seat('D'), k.seat('B')], 'B is at the back'); eq(k.do('B', { t: 'accept' })[0].code, 'nooffer', 'too late for B');
  k.wait(3); k.do('C', { t: 'accept' }); eq(k.role('pantry'), 'C', 'C took it'); eq(k.st.R.pantry.ends, k.T(1083 + 180), 'two wait: 180 s');
  k.do('A', { t: 'hand', role: 'pantry' }); k.wait(1.5); k.do('E', { t: 'hand', role: 'pantry' });
  k.go(1263); eq(k.last('D', 'offer').until, k.T(1283), 'D offered'); k.do('D', { t: 'accept' }); eq(k.st.R.pantry.ends, k.T(1263 + 120), 'three wait when the shift starts: 120 s');
  k.go(1383); eq(k.last('B', 'offer').until, k.T(1403), 'B (no shift yet, waiting since the missed offer) is offered again'); k.go(1403);
  eq(k.last('B', 'shift').ev, 'lapsed', 'second miss in a row: the hand comes down'); ok(!k.st.R.pantry.q.some(e => e.pid === pidOf('B')), 'B is off the chart'); eq(k.last('E', 'offer').until, k.T(1423), 'E next'); k.do('E', { t: 'accept' });
  // everybody passes: the holder carries on
  k.go(k.st.R.pantry.ends - k.dep + 20); eq(k.last('A', 'shift').ev, 'passed', 'A (two shifts) is offered last and lets it pass'); eq(k.role('pantry'), 'E', 'E carries on'); eq(k.last('E', 'shift').ev, 'renewed', 'renewed');
  ok(E.textOf('WELCOME.shift', 'lapsed', {}) && E.textOf('WELCOME.shift', 'passed', {}), 'content has words for both');
  return 'renewed at +180, 120 s with three waiting, passed at +20 s, lapsed on the second miss';
});

check('chart: a holder who disconnects keeps the role for 10 s, loses it after, and gets nothing extra on return', () => {
  const k = new Coach({ at: 100 }); for (const x of 'AB') k.join(x);
  k.do('A', { t: 'hand', role: 'tt' }); const ends = k.st.R.tt.ends, w0 = k.wallet('A');
  k.wait(20); k.gone('A'); eq(k.last('B', 'leave').hold, 'tt', 'the coach is told the role is held'); k.wait(9.9); eq(k.role('tt'), 'A', 'still the TT inside the grace');
  k.join('A'); eq(k.role('tt'), 'A', 'back in time'); eq(k.st.R.tt.ends, ends, 'the shift is not extended'); eq(k.last('A', 'welcome').you.role, 'tt', 'snapshot says TT');
  k.wait(5); k.gone('A'); const w1 = k.wallet('A'); k.wait(10); eq(k.role('tt'), null, 'gone for 10 s: the role passes on'); eq(k.last('B', 'roles').roles.tt.seat, null, 'simulated staff took over');
  k.wait(30); k.join('A'); const w = k.last('A', 'welcome'); eq(w.you.role, null, 'no role on return'); eq(w.you.wallet, w1, 'no money on return'); eq(k.P('A').sh, 1, 'one shift on the record');
  ok(w0 === 50 && w.you.wallet <= 50 + 3 * 4, 'wallet is the 50 plus what the few cards paid');
  // somebody waiting takes over at once
  k.do('B', { t: 'hand', role: 'driver' }); k.do('A', { t: 'hand', role: 'driver' }); k.wait(2); k.gone('B'); k.wait(10.01);
  eq(k.last('A', 'offer').role, 'driver', 'the next in line is offered the role when the grace runs out'); eq(k.role('driver'), null, 'B lost it');
  return 'kept for 10 s, same shift end, no extra pay, next in line offered';
});

check('chart: three missed calls in a row relieve the holder; the lockout lasts 60 s', () => {
  const k = new Coach({ at: 100 }); for (const x of 'AB') k.join(x);
  const miss = () => { const c = k.until('A', 'card', 900); k.go(c.at + 4 - k.dep); return c; };
  k.do('A', { t: 'hand', role: 'driver' }); const c1 = k.until('A', 'card', 400); ok(c1 && c1.ttl === 4, 'a card with 4 s'); k.go(c1.at + 4 - k.dep);
  eq(k.last('A', 'result').why, 'missed', 'first miss'); eq(k.role('driver'), 'A', 'one miss is forgiven');
  const c2 = k.until('A', 'card', 400); ok(c2.at - c1.at >= 15 && c2.at - c1.at <= 22, 'the next card 15 to 22 s later'); ok(c2.card !== c1.card, 'never the same card twice in a row');
  k.go(c2.at + 4 - k.dep); eq(k.role('driver'), 'A', 'two misses in a row are forgiven too'); eq(k.st.R.driver.miss, 2, 'two counted');
  const c3 = k.until('A', 'card', 400); k.do('A', { t: 'answer', call: c3.id, pick: CARD[c3.card], ms: 800 }); eq(k.last('A', 'result').pay, 3, 'right and fast: 2 + 1'); eq(k.st.R.driver.miss, 0, 'an answer clears the count');
  miss(); miss(); eq(k.role('driver'), 'A', 'still in the cab after two'); const n = k.all.length, c6 = miss();
  eq(k.role('driver'), null, 'relieved after three in a row'); const sh = k.last('A', 'shift'); eq([sh.ev, sh.until], ['relieved', c6.at + 4 + 60], 'told, with the end of the lockout');
  const logs = k.all.slice(n).filter(o => o.m.t === 'log' && o.m.src === 'LOG').map(o => [o.m.id, o.m.v.seat, o.m.v.role]); eq(logs, [['relieved', k.seat('A'), 'driver'], ['roleSim', undefined, 'driver']], 'the coach log says who was relieved, then that simulated staff took over');
  ok(/three calls/i.test(E.textOf('LOG', 'relieved', { seat: 1, name: k.P('A').nm, role: 'driver' })) && /Three calls.*a minute/.test(E.textOf('WELCOME.shift', 'relieved', {})), 'the words match the numbers');
  eq(k.do('A', { t: 'hand', role: 'driver' })[0].code, 'locked', 'locked out'); eq(k.do('A', { t: 'hand', role: 'tt' }).find(m => m.t === 'shift').ev, 'up', 'other roles are open'); k.do('A', { t: 'drop' });
  k.go(c6.at + 4 + 59.9 - k.dep); eq(k.do('A', { t: 'hand', role: 'driver' })[0].code, 'locked', 'still locked at 59.9 s');
  k.go(c6.at + 4 + 60.1 - k.dep); eq(k.do('A', { t: 'hand', role: 'driver' }).find(m => m.t === 'shift').ev, 'up', 'free again after 60 s');
  return 'missed twice, answered, missed three times: relieved; hand refused for 60 s';
});

// The cab does not change hands between the approach mark and the next departure.
check('chart: a driver\'s shift never ends between the approach and the next departure; the offer is made at that departure', () => {
  const run = (takeAt) => { const k = new Coach({ at: takeAt - 10, seed: 9 }); for (const x of 'AB') k.join(x); k.busy('A', 'B'); k.go(takeAt); k.do('A', { t: 'hand', role: 'driver' }); k.wait(5); k.do('B', { t: 'hand', role: 'driver' }); return k; };
  const th = E.scheduleOf(DEP_N).stops[1], brake = th.brake - DEP_N, arr = th.arr - DEP_N, dep = th.dep - DEP_N;   // Thane: braking from +417.3, stop at +543.1, away at +603.1
  // the shift would end at +430, in the middle of the braking
  let k = run(250); eq(k.st.R.driver.ends, k.T(430), 'A\'s 180 s'); k.go(431);
  eq(k.got('B', 'offer').length, 0, 'no offer while the train brakes'); eq(k.role('driver'), 'A', 'A drives on'); eq(k.last('B', 'roles').roles.driver, { seat: k.seat('A'), ends: th.dep, queue: [k.seat('B')], offer: null }, 'the coach sees the shift stretched to the departure from Thane');
  const bc = k.until('A', 'brake', arr); ok(bc && bc.target === th.arr, 'the brake call for Thane goes to A'); k.go(arr - .2); k.do('A', { t: 'answer', call: bc.id, ms: -200 }); eq(k.last('A', 'result').m, .8, 'A makes the stop');
  k.go(dep - 1); const dc = k.got('A', 'call').find(m => m.kind === 'depart'); ok(dc && dc.station === 'thane' && k.got('A', 'result').some(r => r.call === dc.id && r.ok), 'and A gets the right-away'); eq(k.got('B', 'offer').length, 0, 'still no offer at the platform');
  k.go(dep); eq(k.last('B', 'offer'), { t: 'offer', role: 'driver', ttl: 20, until: ms3(th.dep + 20) }, 'the offer comes with the departure'); eq(k.role('driver'), 'A', 'A works on until B takes it'); k.wait(2); k.do('B', { t: 'accept' });
  eq([k.role('driver'), k.last('A', 'shift').ev, k.P('A').sh, k.P('B').sh], ['B', 'over', 1, 1], 'B drives the next leg; the stretch was not a second shift for A');
  // an offer round of 20 s must fit in before the approach: a shift ending 17 s before it is stretched, one ending 22 s before it is not
  k = run(brake - 17 - 180); k.go(brake - 16); eq(k.got('B', 'offer').length, 0, '17 s before the braking: held'); eq(k.st.R.driver.ends, th.dep, 'till the departure');
  k = run(brake - 22 - 180); k.go(brake - 21); eq(k.got('B', 'offer').length, 1, '22 s before the braking: offered'); ok(k.last('B', 'offer').until < th.brake, 'and the offer runs out before the braking starts');
  k.go(brake + 1); eq(k.last('B', 'shift').ev, 'passed', 'B let it pass'); eq(k.role('driver'), 'A', 'A carries on'); eq(k.last('A', 'shift').ev, 'renewed', 'with a new shift');
  // while the train stands: the same
  k = run(arr + 10 - 180); k.go(arr + 11); eq([k.got('B', 'offer').length, k.st.R.driver.ends], [0, th.dep], 'a shift that would end at the platform lasts till the departure');
  // nobody waits: nothing to hold, the shift renews as ever
  k = new Coach({ at: 240, seed: 9 }); k.join('A'); k.busy('A'); k.go(250); k.do('A', { t: 'hand', role: 'driver' }); k.go(431); eq(k.last('A', 'shift'), { t: 'shift', role: 'driver', ev: 'renewed', ends: k.T(610) }, 'alone: renewed at +430');
  // the last stop: the driver of the last leg makes the last stop
  const tr = E.scheduleOf(DEP_N), end = tr.stops[11], e0 = end.arr - DEP_N; k = run(e0 - 60 - 180); k.go(e0 - 59); eq(k.got('B', 'offer').length, 0, 'no offer on the last approach');
  const lb = k.until('A', 'brake', e0); ok(lb && lb.station === 'sabarmati', 'A gets the last brake call'); k.go(e0 + .1); k.do('A', { t: 'answer', call: lb.id, ms: 100 }); eq(k.last('A', 'end').summary.best, { m: .4, station: 'sabarmati' }, 'and the stop is A\'s');
  // dropping the cab, leaving or missing calls still ends a shift at any time
  k = run(250); k.go(brake + 30); k.do('A', { t: 'drop' }); eq(k.last('B', 'offer').until, k.now + 20, 'a driver who steps down during the braking is replaced at once');
  return `held from 20 s before the braking (+${(brake - 20).toFixed(0)} s) to the departure (+${dep.toFixed(0)} s) at Thane; offered at the departure; last stop; drop still works`;
});

check('driver: card pay, wrong control, vigilance at a station, horn and "Horn please"', () => {
  const k = new Coach({ at: 100 }); for (const x of 'AB') k.join(x);
  k.do('A', { t: 'hand', role: 'driver' });
  let c = k.until('A', 'card', 400); k.wait(2); let w = k.wallet('A'); k.do('A', { t: 'answer', call: c.id, pick: CARD[c.card], ms: 2000 }); eq(k.wallet('A') - w, 2, 'right but slow: 2');
  c = k.until('A', 'card', 400); w = k.wallet('A'); const wrong = ['horn', 'power', 'coast'].find(x => x !== CARD[c.card]); const r = k.do('A', { t: 'answer', call: c.id, pick: wrong, ms: 300 }).find(m => m.t === 'result'); eq([r.ok, r.pay, r.line.src], [false, 0, 'DRIVER.fail'], 'wrong control: nothing'); eq(k.wallet('A'), w, 'no pay');
  eq(k.do('A', { t: 'answer', call: c.id, pick: CARD[c.card] })[0].code, 'nocall', 'a second answer to the same call is refused');
  // horn
  eq(k.do('A', { t: 'horn' }).find(m => m.t === 'fx'), { t: 'fx', kind: 'horn', seat: k.seat('A') }, 'the driver\'s horn'); eq(k.do('A', { t: 'horn' })[0].code, 'wait', 'once per 8 s');
  w = k.wallet('B'); k.do('B', { t: 'horn' }); eq(k.wallet('B'), w - 1, 'Horn please costs 1'); const hr = k.last('A', 'call'); eq([hr.kind, hr.ttl, hr.seat], ['hornreq', 6, k.seat('B')], 'the lamp in the cab');
  eq(k.do('B', { t: 'horn' })[0].code, 'busy', 'one request at a time'); w = k.wallet('A'); k.wait(1); const fx = k.do('A', { t: 'answer', call: hr.id, pick: 'horn' }).find(m => m.t === 'fx'); eq(fx, { t: 'fx', kind: 'horn', seat: k.seat('A'), req: k.seat('B') }, 'the horn sounds for B'); eq(k.wallet('A'), w + 1, 'the driver gets 1');
  k.wait(5); eq(k.do('B', { t: 'horn' })[0].code, 'wait', 'once per 20 s per passenger');
  // a simulated driver obliges after 1 to 3 s
  k.do('A', { t: 'drop' }); k.wait(16); const n = k.all.length; k.do('B', { t: 'horn' }); k.wait(3.01); const h = k.all.slice(n).find(o => o.m.t === 'fx'); eq(h.m, { t: 'fx', kind: 'horn', seat: null, req: k.seat('B') }, 'the computer honks'); ok(h.at - k.now >= -2.02 && h.at - k.now <= -.01, 'after 1 to 3 s');
  // vigilance: no card while standing, so the lamp comes 30 s after the brake call
  k.wait(10); k.do('A', { t: 'hand', role: 'driver' }); const s1 = k.tr.stops[1], auto = () => { for (const q of k.open('A')) if (q.k !== 'vigil') k.do('A', { t: 'answer', call: q.id, pick: q.k === 'card' ? q.ans : 'horn', ms: q.k === 'brake' ? (k.now - q.m.target) * 1000 : 500 }); };
  let v = null; while (!v && k.now < s1.dep) { k.apply({ t: 'tick' }, Math.min(E.due(k.st), s1.dep)); v = k.open('A', 'vigil')[0]; auto(); }
  ok(v, 'a vigilance call during the dwell'); near(v.at, s1.arr - 12 + 30, .01, '30 s after the last call (the brake call)'); w = k.wallet('A'); k.wait(1); k.do('A', { t: 'answer', call: v.id, pick: 'wipers', ms: 900 }); eq(k.wallet('A'), w + 3, 'any control answers it');
  const cards = k.got('A', 'call').filter(m => m.kind === 'card'); ok(!cards.some(m => m.at > s1.arr - 17 && m.at < s1.dep), 'no routine card from just before the brake call to the departure');
  return 'pay 2 / 3 / 0, replay refused, horn limits, request lamp, vigilance 30 s after the brake call';
});

check('driver: cards fit the place (tunnel portal ahead, named bridge, braking, leaving, full speed)', () => {
  const seen = {}; let n = 0;
  for (const dep of [DEP_N, DEP_S]) {
    const k = new Coach({ dep, at: -100, seed: 3 }); k.join('A'); k.do('A', { t: 'hand', role: 'driver' });
    while (k.now < k.tr.arr) {
      k.apply({ t: 'tick' }, Math.min(E.due(k.st), k.tr.arr));
      for (const q of k.open('A')) {
        if (q.k === 'card') {
          const card = C.DRIVER.calls.find(x => x.id === q.m.card), a = TABLE.at(q.at), b = TABLE.at(q.at + 15), lo = Math.min(a.s, b.s), hi = Math.max(a.s, b.s); n++; seen[card.when] = (seen[card.when] || 0) + 1;
          if (card.when === 'tunnel-ahead') ok(ROUTE.tunnels.some(x => { const m = k.tr.dir > 0 ? x.s0 : x.s1; return m > lo && m <= hi; }), `${card.id} at ${a.s | 0} m: no portal within 15 s`);
          if (card.when === 'bridge') { const br = ROUTE.bridges.find(x => x.name === q.m.v.bridge); ok(br && br.s + br.len / 2 >= lo && br.s - br.len / 2 <= hi, `${card.id}: not at the ${q.m.v.bridge} bridge`); }
          if (card.when === 'station-ahead') ok(a.acc < 0 && q.m.v.station === a.next, `${card.id}: not braking for ${q.m.v.station}`);
          if (card.when === 'leaving-station') ok(a.acc > 0 && q.m.v.station === a.last, `${card.id}: not leaving ${q.m.v.station}`);
          if (card.when === 'full-speed') ok(a.v > 68.5, `${card.id}: at ${a.v} m/s`);
          if (card.when === 'in-tunnel') ok(ROUTE.tunnels.some(x => a.s >= x.s0 && a.s <= x.s1), `${card.id}: not in a tunnel`);
          if (card.when === 'night') { const h = Math.floor((q.at + IST) % DAY / 3600); ok(h >= 19 || h < 6, `${card.id} at ${h} h`); }
          if (/\{station\}/.test(card.text)) ok(q.m.v.station, `${card.id} needs a station`); if (/\{bridge\}/.test(card.text)) ok(q.m.v.bridge, `${card.id} needs a bridge`);
        }
        k.do('A', { t: 'answer', call: q.id, pick: q.k === 'card' ? q.ans : 'horn', ms: q.k === 'brake' ? (k.now - q.m.target) * 1000 : 500 });
      }
    }
    eq(k.role('driver'), null, 'the shift ends with the trip');
  }
  for (const w of ['any', 'tunnel-ahead', 'in-tunnel', 'bridge', 'station-ahead', 'leaving-station', 'full-speed']) ok(seen[w] > 0, `no ${w} card in two trips`);
  return `${n} cards in two trips: ` + Object.entries(seen).map(([a, b]) => `${a} ${b}`).join(', ');
});

check('brake call: opens 12 s before the timetable\'s stop, metres = |ms| x 0.004 capped at 9.9, pay 5 - round(m), coach bonus', () => {
  const cases = [[0, 0, 5, 2, 'mark'], [200, .8, 4, 2, 'past'], [-200, .8, 4, 2, 'short'], [-600, 2.4, 3, 1, 'short'], [700, 2.8, 2, 1, 'past'], [1300, 5.2, 0, 0, 'past'], [-2400, 9.6, 0, 0, 'short'], [-9000, 9.9, 0, 0, 'short'], [2499, 9.9, 0, 0, 'past']];
  let i = 0;
  for (const dep of [DEP_N, DEP_S]) for (const stop of [1, 5, 11]) {
    const [msErr, m, pay, bonus, how] = cases[i++ % cases.length], k = new Coach({ dep, seed: 20 + i }), s = k.tr.stops[stop];
    k.now = s.arr - 100; k.join('A'); k.join('B'); k.do('A', { t: 'hand', role: 'driver' }); k.busy('A');
    k.go(s.arr - 12.001 - dep); ok(!k.open('A', 'brake').length, 'not before 12 s'); k.go(s.arr - 12 - dep);
    const c = k.last('A', 'call'); eq([c.kind, c.at, c.target, c.station], ['brake', E.scheduleOf(dep).stops[stop].arr - 12, s.arr, s.id], 'the brake call'); near(c.target, TABLE.at(s.arr - 30).eta + s.arr - 30, .002, 'the target is the timetable\'s stop time');
    const wA = k.wallet('A'), wB = k.wallet('B'), n = k.all.length;
    k.go(s.arr + msErr / 1000 - dep); const r = k.do('A', { t: 'answer', call: c.id, ms: msErr }).find(x => x.t === 'result');
    eq([r.m, r.pay, r.sign], [m, pay, msErr < 0 ? -1 : 1], `ms ${msErr}`); eq(k.wallet('A') - wA, pay + (msErr >= 0 ? 5 : 0), 'the driver\'s pay (plus the stamp if the train had stopped)');
    k.go(s.arr + 3 - dep); const line = k.all.slice(n).find(o => o.m.t === 'log' && o.m.src.startsWith('DRIVER.stop')); eq([line.m.src, line.m.v.m, line.m.v.station, line.m.v.seat], ['DRIVER.stop.' + (m < .5 ? 'mark' : how), m.toFixed(1), s.id, k.seat('A')], 'the coach log');
    ok(line.at >= s.arr, 'the stop is announced when the train has stopped'); eq(k.wallet('B') - wB, 5 + bonus, 'the coach: stamp 5 plus the bonus');
  }
  // a lying client: ms far from the server's own measure is replaced by it
  const k = new Coach({ seed: 9 }), s = k.tr.stops[1]; k.now = s.arr - 50; k.join('A'); k.do('A', { t: 'hand', role: 'driver' }); k.busy('A'); k.go(s.arr - 8 - k.dep);
  const r = k.do('A', { t: 'answer', call: k.open('A', 'brake')[0].id, ms: 0 }).find(x => x.t === 'result'); eq([r.m, r.pay], [9.9, 0], 'tapping 8 s early and claiming 0 ms');
  // missed: autopilot, a miss, no bonus
  const k2 = new Coach({ seed: 9 }), s2 = k2.tr.stops[1]; k2.now = s2.arr - 50; k2.join('A'); k2.join('B'); k2.do('A', { t: 'hand', role: 'driver' }); k2.busy('A'); k2.go(s2.arr + 2.4 - k2.dep); ok(k2.open('A', 'brake').length, 'open until 2.5 s after the stop'); k2.go(s2.arr + 2.5 - k2.dep);
  eq(k2.last('A', 'result').why, 'missed', 'missed'); eq(k2.wallet('B'), 55, 'no bonus'); ok(k2.all.some(o => o.m.t === 'log' && o.m.src === 'DRIVER.fail'), 'autopilot in the log');
  return `${i} stops in both directions incl. the short leg; early, late, capped, lying and missed`;
});

check('TT: each outcome for simulated and human passengers; the truth about a wave comes 25 s later, to both sides', () => {
  // simulated passengers: +1 right wave, +3 right catch, -2 false catch, 0 missed fault
  const k = new Coach({ at: 400, seed: 31 }); for (const x of 'TP') k.join(x);
  k.do('T', { t: 'hand', role: 'tt' }); const seen = {};
  for (let i = 0; i < 400 && Object.keys(seen).length < 4; i++) {
    const c = k.until('T', 'ticket', 9000, q => !q.human); const f = judge(c.tk, k.dep, k.last('T', 'phase')?.phase || k.last('T', 'welcome').phase), want = Object.keys(seen).length % 2 ? 'check' : 'wave', w = k.wallet('T');
    const key = want + (f ? '+fault' : '+valid'); if (seen[key]) { k.do('T', { t: 'answer', call: c.id, pick: f ? 'check' : 'wave' }); continue; }
    k.P('T').w = w + 10; const r = k.do('T', { t: 'answer', call: c.id, pick: want }).find(m => m.t === 'result'); seen[key] = k.wallet('T') - w - 10;
    eq(r.ok, (want === 'check') === !!f, key); eq(!!r.fault, !!f, 'the engine and a careful reader agree on ' + JSON.stringify(c.tk)); k.P('T').w = w + seen[key];
  }
  eq(seen, { 'wave+valid': 1, 'check+valid': -2, 'wave+fault': 0, 'check+fault': 3 }, 'pay per outcome (simulated passengers)');
  // human passengers: the four outcomes. The ticket is set by hand right after the deal.
  const outcome = (fault, pick, how = 'wait') => {
    const k = new Coach({ at: 400, seed: 40 }); for (const x of 'TP') k.join(x); k.manual = true; k.busy('T');
    k.do('T', { t: 'hand', role: 'tt' }); const deal = k.last('P', 'ticket'); ok(deal && deal.no && typeof deal.ok === 'boolean', 'P is dealt a ticket when the TT\'s shift starts'); ok(k.P('T').tk === null && k.last('T', 'ticket').tk === null, 'the TT holds no ticket');
    k.P('P').tk.f = fault;
    const rc = k.until('P', 'react', 580); ok(rc && rc.ttl === 8 && rc.reactions.length === 3 && rc.tt === k.seat('T'), 'P is asked for a reaction, once in the shift');
    k.wait(2); k.do('P', { t: 'answer', call: rc.id, pick: 'pockets' }); const card = k.last('T', 'call');
    eq(card, { t: 'call', id: card.id, kind: 'ticket', at: k.now, ttl: 8, seat: k.seat('P'), name: k.P('P').nm, react: 'pockets' }, 'the TT sees seat, name and reaction, nothing else');
    const n = k.all.length; k.wait(1); k.P('T').w = 20; k.P('P').w = 20; const r = pick ? k.do('T', { t: 'answer', call: card.id, pick }).find(m => m.t === 'result') : (k.wait(7), k.last('T', 'result')), tw = k.now;
    const aboutP = o => (o.m.t === 'log' && /TICKETS/.test(o.m.src) && o.m.v.seat === k.seat('P') && !o.m.v.sim) || (o.m.t === 'result' && o.m.call === card.id) || JSON.stringify(o.m).includes(deal.no);
    const o = { tt: k.wallet('T') - 20, p: k.wallet('P') - 20, r: [r.ok, r.pay], why: r.why, wait: r.until === undefined ? null : ms3(r.until - tw), pWait: ms3(((k.last('P', 'result') || {}).until || NaN) - tw), log: k.all.slice(n).filter(o => o.m.t === 'log' && /TICKETS/.test(o.m.src) && !o.m.v.sim).map(o => o.m.src.split('.')[2]) };
    if (pick === 'check') return o;
    // the wave: what happens before the truth is due, and at the moment it is
    const m0 = k.all.length, got = () => [k.all.slice(m0).filter(x => x.to === pidOf('T') && x.m.t === 'wallet' && x.m.why === 'wave').reduce((a, x) => a + x.m.d, 0), k.all.slice(m0).filter(x => x.to === pidOf('P') && x.m.t === 'wallet' && x.m.why === 'bluff').reduce((a, x) => a + x.m.d, 0)]; // what the wave paid: the TT, the passenger
    if (how === 'drop') { k.wait(5); k.do('T', { t: 'drop' }); } else if (how === 'job') { k.wait(5); k.do('P', { t: 'hand', role: 'pantry' }); } else { k.go(tw + 24.99 - k.dep); o.before = k.all.slice(m0).filter(x => x.to !== pidOf('P') && aboutP(x)).length; o.moved = got(); k.go(tw + 25 - k.dep); }
    const after = k.all.slice(m0).filter(aboutP);
    return { ...o, at: after.length ? ms3(after[0].at - tw) : null, tt2: after.filter(x => x.to === pidOf('T') && x.m.t === 'result').map(x => [x.m.call === card.id, x.m.ok, x.m.pay, x.m.line.src.split('.')[2], x.m.fault])[0] || null, p2: k.got('P', 'result').filter(m => m.how === 'bluff').map(m => m.pay), wallets: got(), log2: after.filter(x => x.m.t === 'log').map(x => x.m.src.split('.')[2]) };
  };
  let o = outcome('yesterday', 'check'); eq([o.tt, o.p, o.r], [3, -5, [true, 3]], 'caught: TT +3, passenger -5, at once'); eq(o.log[0], 'catch', 'log');
  o = outcome(null, 'check'); eq([o.tt, o.p, o.r], [-2, 3, [false, -2]], 'honest passenger checked: TT -2, passenger +3, at once'); eq(o.log[0], 'falseCatch', 'log');
  o = outcome('souvenir', 'wave'); eq([o.tt, o.p, o.r, o.why, o.wait, o.pWait, o.log], [0, 0, [null, 0], 'later', 25, 25, []], 'waved: nothing moves, both sides are told the truth comes in 25 s');
  eq([o.before, o.moved], [0, [0, 0]], 'for 24.99 s nothing about the ticket reaches the TT or the coach, no wallet moves'); eq([o.at, o.tt2, o.p2, o.wallets, o.log2], [25, [true, false, 0, 'bluff', 'souvenir'], [4], [0, 4], ['bluff']], 'at 25 s: the TT hears it was a bluff, the passenger gets +4, the coach log says so');
  o = outcome(null, 'wave'); eq([o.r, o.why, o.before, o.moved], [[null, 0], 'later', 0, [0, 0]], 'valid and waved: nothing yet'); eq([o.at, o.tt2, o.p2, o.wallets, o.log2], [25, [true, true, 1, 'wave', null], [], [1, 0], ['wave']], 'at 25 s: the TT\'s +1 and the word that the nod was right');
  o = outcome('seat', null); eq([o.r, o.why, o.pWait], [[null, 0], 'missed', 25], 'the TT did not answer: the passenger walks'); eq([o.at, o.tt2, o.p2, o.wallets], [25, null, [4], [0, 4]], '+4 for the bluff 25 s later, nothing more for the TT');
  o = outcome('seat', 'wave', 'drop'); eq([o.at, o.tt2, o.p2, o.wallets, o.log2], [5, [true, false, 0, 'bluff', 'seat'], [4], [0, 4], ['bluff']], 'the TT\'s round ends 5 s after the wave: the truth comes then, not later');
  o = outcome(null, 'wave', 'drop'); eq([o.at, o.tt2, o.wallets], [5, [true, true, 1, 'wave', null], [1, 0]], 'and an honest wave is paid when the round ends early');
  o = outcome(null, 'wave', 'job'); eq([o.at, o.tt2, o.wallets], [5, [true, true, 1, 'wave', null], [1, 0]], 'the passenger takes a job 5 s after the wave and hands the ticket in: the TT is told and paid then');
  o = outcome('berth', 'wave', 'job'); eq([o.at, o.tt2, o.p2, o.wallets], [5, [true, false, 0, 'bluff', 'berth'], [4], [0, 4]], 'and a bluffer who takes a job keeps the +4');
  // floors: a fine never takes a wallet below zero
  const k3 = new Coach({ at: 400, seed: 40 }); for (const x of 'TP') k3.join(x); k3.manual = true; k3.busy('T'); k3.do('T', { t: 'hand', role: 'tt' }); k3.P('P').tk.f = 'berth'; k3.P('P').w = 3;
  const rc = k3.until('P', 'react', 580); k3.do('P', { t: 'answer', call: rc.id, pick: 'calm' }); k3.do('T', { t: 'answer', call: k3.last('T', 'call').id, pick: 'check' }); eq(k3.wallet('P'), 0, 'fined 5 with 3 in the wallet: 0'); eq(k3.last('P', 'wallet'), { t: 'wallet', v: 0, d: -3, why: 'fine' }, 'the wallet message says what really moved');
  // a simulated TT and a human passenger: asked once per shift, decides by the reaction
  let checked = { calm: 0, asleep: 0 }, total = { calm: 0, asleep: 0 };
  for (let seed = 1; seed <= 60; seed++) for (const react of ['calm', 'asleep']) { const k = new Coach({ at: 400, seed }); k.join('P'); const c = k.until('P', 'react', 400 + 180); ok(c && c.tt === null, 'the simulated TT reaches a lone passenger within its shift'); k.do('P', { t: 'answer', call: c.id, pick: react }); const r = k.last('P', 'result'); total[react]++; if (r.how !== 'waved') checked[react]++; ok(['waved', 'caught', 'sorry'].includes(r.how), 'outcome ' + r.how); }
  ok(checked.calm / total.calm < .35 && checked.asleep / total.asleep > .3, `a simulated TT checks the sleepers more often (${checked.calm}/${total.calm} calm, ${checked.asleep}/${total.asleep} asleep)`);
  return 'sim: +1 / +3 / -2 / 0; human: caught, falsely checked, bluff and honest wave revealed after 25 s (or when the round ends), unanswered';
});

check('hidden tickets: changing one passenger\'s ticket changes nothing anybody else receives before the reveal, the 25 s after a wave included', () => {
  let n = 0, cmp = 0, waves = 0, inDelay = 0, onTime = 0, early = 0, never = 0;
  for (let seed = 1; seed <= 120; seed++) {
    const base = new Coach({ at: 300, seed, kind: seed % 2 ? 'pvt' : 'pub' }); for (const x of 'TPQR') base.join(x);
    if (seed % 3) base.do('T', { t: 'hand', role: 'tt' }); else base.wait(181);                // a human TT, or the simulated one's next round
    const P = base.P('P'); if (!P.tk) continue;
    const twin = st => { const k = new Coach({ at: 300, seed, kind: seed % 2 ? 'pvt' : 'pub' }); k.st = JSON.parse(JSON.stringify(st)); k.now = base.now; k.on = new Set(base.on); return k; };
    const a = twin(base.st), b = twin(base.st); b.P('P').tk.f = a.P('P').tk.f ? null : 'platform'; b.P('P').tk.d = { ...b.P('P').tk.d, kind: a.P('P').tk.f ? 'ticket' : 'platform' };
    const R = mulberry(seed), end = base.now + 178; let revealed = false, waveAt = null, due = null, byHuman = false;
    while ((a.now < end || (waveAt !== null && a.now < due + 1)) && !revealed) {   // a wave near the end is followed to its truth
      const t = Math.min(E.due(a.st), a.now + 1 + R() * 4), x = R(); let ev = { t: 'tick' };
      const open = a.st.calls[0];
      if (open && x < .6) ev = { t: 'answer', pid: open.pid || open.pids[0], call: open.id, pick: open.k === 'react' ? ['calm', 'pockets', 'asleep'][Math.floor(R() * 3)] : open.k === 'ticket' ? (R() < .6 ? 'wave' : 'check') : open.k === 'announce' ? open.m.lines[0] : 'x' };
      else if (x < .7) ev = { t: 'say', pid: pidOf('Q'), line: 'tt-coming' }; else if (x < .75) ev = { t: 'order', pid: pidOf('R'), item: 'samosa' };
      const oa = a.apply(ev, t), ob = b.apply(ev, t);
      const others = o => JSON.stringify(o.filter(m => m.to !== pidOf('P')));
      const shown = o => o.some(m => m.to !== pidOf('P') && m.m.t === 'log' && /TICKETS\.results\.(catch|falseCatch|bluff|wave)/.test(m.m.src) && m.m.v.seat === a.seat('P') && !m.m.v.sim);
      if (shown(oa) || shown(ob)) {                                          // the truth is out: from here on the two coaches may differ
        revealed = true;
        if (waveAt !== null) {                                               // it follows a wave: 25 s after it to the millisecond, or sooner because the TT's round ended
          if (a.now > due + 1e-6) throw Error(`seed ${seed}: the truth about a wave came ${(a.now - due).toFixed(3)} s late`);
          if (Math.abs(a.now - due) < 1e-6) onTime++; else early++;
          if (byHuman && !(shown(oa) && shown(ob))) throw Error(`seed ${seed}: with a human TT both coaches must show the truth in the same moment`);
          const told = o => o.filter(m => m.to === pidOf('T') && m.m.t === 'result' && typeof m.m.ok === 'boolean' && m.m.tk && m.m.v.seat === a.seat('P')).length;
          if (byHuman && (told(oa) !== 1 || told(ob) !== 1)) throw Error(`seed ${seed}: the TT gets the truth once, in both coaches`);
        }
        break;
      }
      cmp++; if (others(oa) !== others(ob)) throw Error(`seed ${seed} at ${(a.now - a.dep).toFixed(1)}: others received different messages before the reveal:\n  ${others(oa).slice(0, 400)}\n  ${others(ob).slice(0, 400)}`);
      for (const x of 'TQR') { const va = JSON.stringify(E.view(a.st, pidOf(x), t)), vb = JSON.stringify(E.view(b.st, pidOf(x), t)); if (va !== vb) throw Error(`seed ${seed}: view() of ${x} depends on P's hidden ticket`); }
      if (E.due(a.st) !== E.due(b.st)) throw Error(`seed ${seed}: the next wake-up depends on P's hidden ticket`);   // not even the timing of what follows
      if (a.st.rng !== b.st.rng) throw Error(`seed ${seed}: the generator moved differently, so later draws would tell`);
      const ta = a.P('P').tk, tb = b.P('P').tk;
      if (waveAt !== null) inDelay++;                                        // this event fell between the wave and the truth, and told nobody anything
      else if (ta && ta.st === 3) {
        waveAt = a.now; due = ta.rev; byHuman = !!ta.by; waves++;
        if (!tb || tb.st !== 3 || tb.rev !== due || !!tb.by !== byHuman) throw Error(`seed ${seed}: the twin was not waved on in the same way`);
        if (Math.abs(due - waveAt - 25) > .001) throw Error(`seed ${seed}: the truth is due ${(due - waveAt).toFixed(3)} s after the wave, not 25`);
      }
    }
    if (waveAt !== null && !revealed) never++;                               // cannot be: one of the twins always carries a faulty ticket, and that one is told on
    n++;
  }
  ok(n >= 90, 'too few coaches with a dealt ticket'); eq(never, 0, 'every wave was followed by the truth'); ok(waves >= 30 && onTime >= 15 && inDelay >= 100, `too few waves to speak of the delay (${waves} waves, ${onTime} on time, ${inDelay} events in between)`);
  return `${n} pairs of coaches that differ only in one hidden ticket, ${cmp} event outputs, 3 views, the next wake-up and the generator compared each time; ${waves} waves: ${inDelay} events between wave and truth told nobody anything, the truth came at 25.000 s in ${onTime} and with the end of the round in ${early}`;
});
check('pantry: pour pay and tips (the tip only for simulated orders, never more than a person paid), the order book, treat pricing, stock', () => {
  const k = new Coach({ at: 100, seed: 5 }); for (const x of 'ABC') k.join(x);
  eq(k.last('A', 'welcome').menu.items.map(i => [i.id, i.price, i.stock]), [['cutting-chai', 2, undefined], ['samosa', 4, undefined], ['vada-pav', 5, undefined], ['tomato-soup', 8, 6]], 'the menu after Mumbai');
  // simulated pantry: served 12 to 20 s after the order
  let n = k.all.length; k.do('B', { t: 'order', item: 'samosa' }); eq(k.wallet('B'), 46, 'debited at once'); const t0 = k.now; k.wait(20.01);
  const res = k.last('B', 'result'); eq([res.item, res.n, res.by, typeof res.grade], ['samosa', 1, null, 'string'], 'served by the simulated pantry'); const at = k.all.slice(n).find(o => o.m.t === 'result').at; ok(at - t0 >= 12 && at - t0 <= 20, '12 to 20 s after'); eq(k.P('B').ta, ['samosa'], 'tasted');
  // human pantry
  k.do('A', { t: 'hand', role: 'pantry' }); eq(k.do('A', { t: 'order', item: 'samosa' })[0].code, 'staff', 'the pantry cannot order');
  const pour = (item, d, treat) => { k.wait(.5); k.do('B', { t: 'order', item, treat }); const c = k.got('A', 'call').filter(m => m.kind === 'pour' && !m.sim).pop(); ok(c.c >= .7 && c.c <= .9 && c.hw === .05 && c.ttl === 20, 'band'); const w = k.wallet('A'); const r = k.do('A', { t: 'answer', call: c.id, pick: c.c + d }).find(m => m.t === 'result' && m.call === c.id); return [k.wallet('A') - w, r.grade, k.last('B', 'result').by]; };
  eq(pour('samosa', .04), [4, 'perfect', k.seat('A')], 'in the band: half of 4 plus tip 2'); eq(pour('vada-pav', -.08), [4, 'short', k.seat('A')], 'within .10: ceil(5/2) plus tip 1'); eq(pour('cutting-chai', .15), [1, 'over', k.seat('A')], 'outside: half of 2, no tip'); eq(pour('cutting-chai', -.5), [1, 'off', k.seat('A')], 'far off');
  // treat: price x everybody in the bay (3 people + 3 simulated)
  k.P('B').w = 30; const wB = k.wallet('B'); eq(pour('samosa', 0, true)[0], 12 + 2, 'treat: the pantry gets half of 6 x 4, plus the tip'); eq(wB - k.wallet('B'), 24, 'treat costs 6 x 4');
  ok(k.P('C').ta.includes('samosa') && k.last('C', 'result').treat === k.seat('B'), 'everybody tastes the treat');
  k.P('B').w = 11; eq(k.do('B', { t: 'order', item: 'cutting-chai', treat: true })[0].code, 'broke', 'treating with 11 when it costs 12'); eq(k.wallet('B'), 11, 'nothing debited');
  k.P('B').w = 0; eq(k.do('B', { t: 'order', item: 'cutting-chai' })[0].code, 'broke', 'an empty wallet buys nothing');
  // three open orders per player
  k.P('C').w = 50; k.do('A', { t: 'drop' }); k.wait(.3); for (let i = 0; i < 3; i++) { k.wait(.3); k.do('C', { t: 'order', item: 'cutting-chai' }); } k.wait(.3); eq(k.do('C', { t: 'order', item: 'cutting-chai' })[0].code, 'orders', 'three open orders at most'); eq(k.wallet('C'), 44, 'the fourth is not charged');
  // stock of the station special: 6, then sold out until the next stop
  k.wait(25); k.P('C').w = 100; for (let i = 0; i < 6; i++) { k.wait(21); eq(k.do('C', { t: 'order', item: 'tomato-soup' }).find(m => m.t === 'menu').menu.items[3].stock, 5 - i, 'stock counts down'); }
  k.wait(21); eq(k.do('C', { t: 'order', item: 'tomato-soup' })[0].code, 'stock', 'sold out'); eq(k.wallet('C'), 100 - 48, 'not charged for the seventh');
  eq(k.do('C', { t: 'order', item: 'thepla' })[0].code, 'item', 'not on this leg\'s menu');
  k.go(k.tr.stops[1].arr - k.dep); const menu = k.last('C', 'menu').menu; eq([menu.at, menu.items[3].id, menu.items[3].stock], ['thane', 'misal-pav', 6], 'the next station\'s special, restocked');
  // ordering and leaving: the money is gone, nothing comes back, nothing is minted
  const k2 = new Coach({ at: 100 }); k2.join('A'); k2.join('B'); k2.do('B', { t: 'order', item: 'samosa' }); k2.gone('B'); k2.wait(60); k2.join('B'); eq(k2.last('B', 'welcome').you.wallet, 46, 'ordered, left, came back: 46'); eq(k2.last('B', 'welcome').you.tasted, ['samosa'], 'the samosa was served meanwhile');
  // a friend who orders the cheapest item cannot make the pantry rich: the pay is never more than the order cost (a coach of its own, so the stock above is not touched)
  { const k = new Coach({ at: 100, seed: 6 }); for (const x of 'AB') k.join(x); k.do('A', { t: 'hand', role: 'pantry' });
    const pour = (item, d) => { k.wait(.5); k.do('B', { t: 'order', item }); const c = k.got('A', 'call').filter(m => m.kind === 'pour' && !m.sim).pop(), w = k.wallet('A'); k.do('A', { t: 'answer', call: c.id, pick: c.c + d }); return k.wallet('A') - w; };
    { const both = k.wallet('A') + k.wallet('B'); eq(pour('cutting-chai', 0), 2, 'a 2-chillar chai, poured perfectly: half of 2 plus tip 2 would be 3, capped at the 2 it cost'); eq(k.wallet('A') + k.wallet('B'), both, 'buyer and pantry together are no richer'); }
    for (const it of k.last('A', 'welcome').menu.items) { k.P('B').w = 50; const both = k.wallet('A') + k.wallet('B'), got = pour(it.id, 0); eq(got, Math.min(it.price, Math.ceil(it.price / 2) + 2), `${it.id}: half the price rounded up plus the tip, at most the price`); ok(got <= it.price && k.wallet('A') + k.wallet('B') <= both, `${it.id}: the pair gains nothing`); }
    for (const it of [...C.MENU.staples, ...C.MENU.regional, ...C.MENU.specials]) ok(Number.isInteger(it.price) && it.price >= 1 && Math.min(it.price, Math.ceil(it.price / 2) + 2) <= it.price, `${it.id}: the rule holds for every price on the menu`);
    // simulated passengers pay from thin air, so their orders pay the tip only: 2 in the band, 1 within .10, 0 otherwise, whatever the item costs
    const seenSim = new Set(), simPour = d => { const c = k.until('A', 'pour', 900, q => q.m.sim && !seenSim.has(q.id)); seenSim.add(c.id); const w = k.wallet('A'), r = k.do('A', { t: 'answer', call: c.id, pick: c.c + d }).find(m => m.t === 'result' && m.call === c.id); return [k.wallet('A') - w, r.pay, r.grade]; };
    eq(simPour(.03), [2, 2, 'perfect'], 'simulated order, in the band: tip 2 and nothing else'); eq(simPour(.08), [1, 1, 'over'], 'within .10: tip 1'); eq(simPour(-.2), [0, 0, 'short'], 'further off: nothing'); }
  return 'tips 2 / 1 / 0, a person\'s order pays half its price plus the tip and never more than the price, a simulated order the tip only; treat 6 heads, three open orders, stock 6 and restock, no refund';
});

check('money: no path mints chillar (replays, other people\'s calls, two tabs, rejoining, folded records)', () => {
  const k = new Coach({ at: 100 }); for (const x of 'AB') k.join(x);
  k.do('A', { t: 'hand', role: 'driver' }); const c = k.until('A', 'card', 400);
  eq(k.do('B', { t: 'answer', call: c.id, pick: CARD[c.card] })[0], { t: 'err', code: 'nocall' }, 'answering somebody else\'s call'); eq(k.wallet('B'), 50, 'B unpaid');
  k.do('A', { t: 'answer', call: c.id, pick: CARD[c.card], ms: 100 }); const w = k.wallet('A'); for (let i = 0; i < 5; i++) k.do('A', { t: 'answer', call: c.id, pick: CARD[c.card], ms: 100 }); eq(k.wallet('A'), w, 'five replays pay nothing'); k.do('A', { t: 'drop' });
  // two tabs
  const out = k.join('A'); eq([out[0].to, out[0].m], [pidOf('A'), { t: 'moved' }], 'the first message of a second join is `moved`'); eq(out.find(o => o.m.t === 'welcome').m.you.wallet, w, 'the second tab has the same wallet'); eq(E.count(k.st), { humans: 2, seats: 8 }, 'still two people'); eq(k.last('A', 'welcome').you.seat, 1, 'and the same seat');
  // rejoin
  k.gone('B'); k.wait(100); k.join('B'); eq(k.last('B', 'welcome').you.wallet, 50, 'no second 50'); k.P('B').w = 7; k.gone('B');
  // many strangers pass through: B's record is folded away, B still gets 7 back
  for (let i = 0; i < 60; i++) { k.join('s' + i); k.wait(.2); k.gone('s' + i); }
  ok(!k.P('B') && k.st.old.some(o => o[0] === pidOf('B')), 'B is folded'); k.join('B'); eq(k.last('B', 'welcome').you.wallet, 7, 'a folded record keeps its wallet'); ok(k.st.P.length <= 32, 'records capped');
  // whole numbers only, whatever the client sends
  k.wait(11); k.do('A', { t: 'hand', role: 'driver' });
  for (const ms of [NaN, 1e308, -1e308, '5', null, {}, 0.1]) { const c = k.until('A', null, 9000, q => q.role === 'driver'); k.do('A', { t: 'answer', call: c.id, pick: c.kind === 'card' ? CARD[c.card] : 'horn', ms }); ok(Number.isInteger(k.wallet('A')), 'wallet stays whole'); }
  return 'nocall for strangers and replays, moved for the second tab, wallet survives leaving and folding';
});

check('seats and names: lowest free seat, the same seat on return, full, tags and the deny list, private names cleaned', () => {
  const k = new Coach({ kind: 'pub', at: 100 }); for (const x of 'ABCDEF') k.join(x); eq('ABCDEF'.split('').map(x => k.seat(x)), [1, 2, 3, 4, 5, 6], 'seats in order');
  eq(k.join('G').map(o => o.m), [{ t: 'full' }], 'the seventh is told the coach is full'); ok(!k.P('G'), 'and leaves no record (no 50 to come back for)'); eq(E.count(k.st), { humans: 6, seats: 6 }, 'count');
  k.gone('C'); eq(k.last('A', 'leave'), { t: 'leave', seat: 3, bot: k.last('A', 'leave').bot, hold: null }, 'leave'); ok(C.BOTS.some(b => b.id === k.last('A', 'leave').bot), 'a simulated passenger takes the seat');
  k.join('C'); eq(k.seat('C'), 3, 'the same seat on return'); k.gone('C'); k.gone('E'); k.join('G'); eq(k.seat('G'), 3, 'a full coach gives away the seat of whoever left first'); k.join('C'); eq(k.seat('C'), 5, 'C gets the next one'); eq(k.join('E').map(o => o.m), [{ t: 'full' }], 'and then it is full');
  const nm = (name, kind = 'pub') => { const k = new Coach({ kind }); k.join('A', name); return k.P('A').nm; };
  eq(nm({ title: 'samosa-auditor', tag: 'dm' }), { title: 'samosa-auditor', tag: 'DM' }, 'tag upper-cased'); eq(nm({ title: 'nope', tag: 'abcd' }), { title: C.TITLES[0].id, tag: '' }, 'unknown title, long tag');
  eq(nm({ title: 'samosa-auditor', tag: 'a1' }).tag, '', 'letters only'); eq(nm({ title: 'samosa-auditor', tag: 'Kkk' }).tag, '', 'the deny list'); eq(nm({ title: 'samosa-auditor', tag: 'x', text: 'Asha' }).text, undefined, 'no free text in a public coach');
  eq(nm({ title: 'samosa-auditor', text: '  A\u0000sha \u202e  of   the\nnight train' }, 'pvt').text, 'A sha of the nig', 'private: control characters out, spaces collapsed, 16 characters'); eq(nm({ text: pidOf('A') + '' }, 'pvt').text, undefined, 'a name that carries an id is dropped');
  eq(nm(null).title, C.TITLES[0].id, 'no name at all'); const kv = new Coach({}); eq(kv.join('A', undefined, 2).map(o => o.m), [{ t: 'err', code: 'version' }], 'another protocol version is refused');
  eq(new Coach({}).apply({ t: 'join', pid: 'short', v: E.V }), [], 'an id under 8 characters is ignored');
  return 'seats 1..6, full, reclaimed seat, tags, deny list, private text';
});

check('mute: the coach mutes a seat at max(2, half the people) votes: 2, 3, 6 and 8 people', () => {
  for (const [n, need] of [[2, 2], [3, 2], [6, 3], [8, 4]]) {
    const k = new Coach({ at: 100 }), names = 'ABCDEFGH'.slice(0, n).split(''); for (const x of names) k.join(x);
    k.do('A', { t: 'voice', on: true }); eq(k.last('B', 'voice'), { t: 'voice', seat: 1, on: true }, 'voice flag');
    const voters = names.slice(1); let votes = 0;
    for (const x of voters) { if (votes >= need) break; k.do(x, { t: 'mute', seat: 1, on: true }); votes++; k.do(x, { t: 'mute', seat: 1, on: true }); eq(!!k.P('A').cm, votes >= need, `${n} people, ${votes} vote(s)`); }
    if (n === 2) { ok(!k.P('A').cm, 'with two people one cannot mute the other for the coach'); continue; }
    eq(k.last('B', 'muted'), { t: 'muted', seat: 1 }, 'the coach is told'); eq(k.last('B', 'voice'), { t: 'voice', seat: 1, on: false }, 'voice forced off'); eq(k.do('A', { t: 'voice', on: true })[0].code, 'muted', 'and stays off');
    eq(k.do('A', { t: 'rtc', to: 2, data: { hi: 1 } })[0].code, 'rtc', 'signalling is no longer relayed'); eq(k.do('A', { t: 'mute', seat: 1 })[0].code, 'seat', 'nobody votes on the own seat');
    k.gone('A'); k.join('A'); ok(k.last('A', 'welcome').you.muted, 'for the rest of the trip'); eq(E.view(k.st, pidOf('B'), k.now).you.mutes, [1], 'the snapshot remembers whom you muted');
  }
  return 'needs 2 of 2 (impossible alone), 2 of 3, 3 of 6, 4 of 8';
});

check('voice signalling: only between two seats with voice on, under 8 KB, no video or data channels, 40 a second, off in a quiet coach', () => {
  const k = new Coach({ at: 100 }); for (const x of 'ABC') k.join(x);
  eq(k.do('A', { t: 'rtc', to: 2, data: { hi: 1 } })[0].code, 'rtc', 'both must have voice on'); k.do('A', { t: 'voice', on: true }); eq(k.do('A', { t: 'rtc', to: 2, data: { hi: 1 } })[0].code, 'rtc', 'the other too'); k.do('B', { t: 'voice', on: true });
  const out = k.apply({ t: 'rtc', pid: pidOf('A'), to: 2, data: { s: 1, d: { type: 'offer', sdp: 'v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n' } } }); eq(out, [{ to: pidOf('B'), m: { t: 'rtc', from: 1, data: { s: 1, d: { type: 'offer', sdp: 'v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n' } } } }], 'relayed to that seat only, with the sender\'s seat');
  eq(k.do('A', { t: 'rtc', to: 2, data: { d: { sdp: 'v=0\r\nm=video 9 UDP\r\n' } } })[0].code, 'rtc', 'm=video'); eq(k.do('A', { t: 'rtc', to: 2, data: { d: { sdp: 'm=application 9 DTLS/SCTP' } } })[0].code, 'rtc', 'm=application');
  eq(k.do('A', { t: 'rtc', to: 2, data: 'x'.repeat(8191) })[0].code, 'rtc', 'over 8 KB as JSON'); eq(k.apply({ t: 'rtc', pid: pidOf('A'), to: 2, data: 'x'.repeat(8190) })[0].m.t, 'rtc', '8 KB exactly passes'); eq(k.do('A', { t: 'rtc', to: 2, data: 'é'.repeat(4096) })[0].code, 'rtc', 'bytes, not characters');
  eq(k.do('A', { t: 'rtc', to: 2, data: { who: pidOf('C') } })[0].code, 'rtc', 'a blob that carries somebody\'s id'); eq(k.do('A', { t: 'rtc', to: 1, data: 1 })[0].code, 'rtc', 'not to oneself'); eq(k.do('A', { t: 'rtc', to: 7, data: 1 })[0].code, 'rtc', 'an empty seat');
  k.wait(2); let passed = 0; for (let i = 0; i < 100; i++) passed += k.apply({ t: 'rtc', pid: pidOf('A'), to: 2, data: i }).filter(o => o.m.t === 'rtc').length; eq(passed, 40, '40 in one instant, the rest dropped'); k.wait(1); passed = 0; for (let i = 0; i < 100; i++) passed += k.apply({ t: 'rtc', pid: pidOf('A'), to: 2, data: i }).filter(o => o.m.t === 'rtc').length; eq(passed, 40, '40 more a second later');
  const q = new Coach({ kind: 'pub', voice: false, at: 100 }); q.join('A'); q.join('B'); eq(q.do('A', { t: 'voice', on: true })[0].code, 'novoice', 'voice refused in a quiet coach'); eq(q.do('A', { t: 'rtc', to: 2, data: 1 })[0].code, 'novoice', 'and signalling'); eq(q.last('A', 'welcome').voice, false, 'the snapshot says so');
  // the default is the careful one: strangers do not get voice unless the host says so
  eq([E.create({ seed: 1, dep: DEP_N, kind: 'pub' }).voice, E.create({ seed: 1, dep: DEP_N, kind: 'pub', voice: true }).voice, E.create({ seed: 1, dep: DEP_N, kind: 'pvt' }).voice, E.create({ seed: 1, dep: DEP_N, kind: 'pvt', voice: false }).voice], [false, true, true, false], 'voice by default: off in a public coach, on in a private one');
  return 'voice on both sides, 8 KB, m=video, m=application, ids, rate, quiet coach';
});

check('words: every line the engine sends exists in content.js and every placeholder in it has a value', () => {
  const used = new Map(), bad = [], calls = new Map(), seenLog = new Set(); let seenVoid = 0;
  const say = (src, id, v, what) => { const text = E.textOf(src, id, v); used.set(src, (used.get(src) || 0) + 1); if (!text || /[{}]|undefined|NaN|\[object/.test(text)) bad.push(`${what} ${src} ${id} ${JSON.stringify(v)} -> ${JSON.stringify(text)}`); return text; };
  const tap = m => {
    if (m.t === 'log') { say(m.src, m.id, m.v, 'log'); if (m.src === 'LOG') seenLog.add(m.id); }
    if (m.t === 'result' && m.void) { if (!m.line || m.line.id !== 'withdrawn') bad.push('a withdrawn call without its line: ' + JSON.stringify(m)); else seenVoid++; }
    if (m.t === 'said') say(m.src, m.line, {}, 'said');
    if (m.t === 'welcome') for (const e of m.log) say(e.src, e.id, e.v, 'welcome.log');
    if (m.t === 'call') { calls.set(m.id, m); if (m.kind === 'card') say('DRIVER.calls', m.card, m.v, 'card'); if (m.kind === 'pour' && m.line) say('PANTRY.orders', m.line, m, 'pour'); if (m.kind === 'announce') for (const l of m.lines) say('ANNOUNCE', l, m, 'announce'); if (m.kind === 'ticket' && m.react) say('TICKETS.reactions.tt', m.react, m, 'reaction'); if (m.kind === 'react') for (const r of m.reactions) say('TICKETS.reactions', r, {}, 'reaction label'); }
    if (m.t === 'result' && m.line) say(m.line.src, m.line.id, m.v || {}, 'result');
    if (m.t === 'result' && m.fault) say('TICKETS.faults.tell', m.fault, m.fv, 'fault told');
    if (m.t === 'ticket' && m.fault) say('TICKETS.faults.deal', m.fault, m.v, 'fault dealt');
    if (m.t === 'ticket' && m.tk) for (const id of [m.tk.from, m.tk.to]) ok(typeof id === 'string' && id, 'a ticket names two places');
  };
  for (const [seed, n, dep] of [[11, 8, DEP_N], [12, 3, DEP_S], [13, 1, DEPS[1]], [14, 6, DEPS[6]]]) playTrip({ seed, n, dep, tap });
  { const k = new Coach({ kind: 'pub', seed: 15, at: -400 }); k.join('A'); k.go(k.tr.close - k.dep + 1); for (const m of k.box.get(pidOf('A'))) tap(m); }   // the solo coach: simulated crew and passengers
  if (bad.length) throw Error(`${bad.length} line(s) do not resolve, first:\n          ` + bad.slice(0, 4).join('\n          '));
  for (const src of ['LOG', 'BOTS', 'SAY', 'ANNOUNCE', 'DRIVER', 'DRIVER.calls', 'DRIVER.fail', 'DRIVER.success', 'DRIVER.stop.mark', 'DRIVER.stop.short', 'DRIVER.stop.past', 'TICKETS.results.wave', 'TICKETS.results.catch', 'TICKETS.results.falseCatch', 'TICKETS.results.bluff', 'TICKETS.faults.tell', 'TICKETS.faults.deal', 'PANTRY.orders', 'PANTRY.pours.perfect', 'PANTRY.pours.short', 'PANTRY.pours.over', 'WELCOME.platform']) ok(used.get(src) > 0, 'no line was ever taken from ' + src);
  // and every entry of every pool, with the values the engine gives for a person and for a simulated passenger
  const person = { seat: 3, name: { title: C.TITLES[0].id, tag: 'DM' }, km0: 101, km1: 140, station: 'surat', fault: 'passed', m: '0.8', time: DEP_N, role: 'tt', item: C.MENU.staples[0].id, n: 2 }, sim = { ...person, sim: true, seat: 37 }; delete sim.name;
  for (const pool of ['wave', 'catch', 'falseCatch', 'bluff', 'missed']) for (const e of C.TICKETS.results[pool]) { say('TICKETS.results.' + pool, e.id, person, 'pool'); say('TICKETS.results.' + pool, e.id, sim, 'pool (simulated)'); }
  for (const pool of ['fail', 'success']) for (const e of C.DRIVER[pool]) say('DRIVER.' + pool, e.id, person, 'pool');
  for (const pool of ['mark', 'short', 'past']) for (const e of C.DRIVER.stop[pool]) say('DRIVER.stop.' + pool, e.id, { ...sim, seat: undefined }, 'pool');
  for (const id of Object.keys(C.LOG)) say('LOG', id, person, 'pool');
  if (bad.length) throw Error(`${bad.length} line(s) do not resolve, first:\n          ` + bad.slice(0, 4).join('\n          '));
  eq(E.textOf('LOG', 'roleTaken', person), `${C.nameOf(C.TITLES[0].id, 'DM')} is now TT`, 'a person and a role in words'); eq(E.textOf('DRIVER', 'record', person), `Best stop at Surat today: 0.8 m, ${clockText(DEP_N)}`, 'a station and a time in words');
  eq(ROUTE.stations.map(x => E.textOf('LOG', 'arrived', { station: x.id }).split('.')[0]), ROUTE.stations.map(x => 'Arrived at ' + C.STATION_NAMES[x.id]), 'every station is shown by its name from content'); eq(C.stationName('bkc'), 'Mumbai', 'Mumbai for bkc');
  for (const id of ['guardSim', 'stopBonus']) ok(used.get('LOG') && seenLog.has(id), `the coach log line ${id} was never sent in five trips`); ok(seenVoid > 0, 'no withdrawn call carried the line for it');
  eq(E.textOf('LOG', 'no-such-line', {}), '', 'a line content does not have is an empty text, not a crash'); eq(E.textOf('NO.SUCH.PLACE', 'x'), '', 'nor is an unknown pool');
  return `${[...used.values()].reduce((a, b) => a + b, 0)} lines from ${used.size} pools, five trips`;
});

check('limits: 5 events a second with a burst of 10, one line per 3 s, garbage answered with err or nothing', () => {
  const k = new Coach({ at: 100 }); k.join('A'); k.join('B');
  let pong = 0, slow = 0; for (let i = 0; i < 30; i++) for (const m of k.do('A', { t: 'ping' })) { if (m.t === 'pong') pong++; if (m.code === 'slow') slow++; } eq([pong, slow], [10, 1], 'ten pass, then one `slow`');
  k.wait(1); pong = 0; for (let i = 0; i < 30; i++) pong += k.do('A', { t: 'ping' }).filter(m => m.t === 'pong').length; eq(pong, 5, 'five more a second later'); eq(k.do('B', { t: 'ping' })[0], { t: 'pong', now: k.now }, 'B is not affected');
  k.wait(5); eq(k.do('A', { t: 'say', line: 'chai' })[0], { t: 'said', seat: 1, line: 'chai', src: 'SAY' }, 'a canned line'); eq(k.do('A', { t: 'say', line: 'namaste' })[0].code, 'wait', 'one per 3 s'); k.wait(3); eq(k.do('A', { t: 'say', line: 'namaste' })[0].t, 'said', 'after 3 s');
  eq(k.do('A', { t: 'say', line: '<b>free text</b>' })[0].code, 'line', 'only content ids'); eq(k.do('A', { t: 'dance' })[0].code, 'what', 'unknown event'); eq(k.apply({ t: 'say', pid: pidOf('nobody'), line: 'chai' })[0].m.code, 'nojoin', 'not aboard');
  for (const ev of [null, undefined, 7, 'tick', [], { t: 'answer' }, { pid: pidOf('A') }, { t: 'gone' }, { t: 'join' }, { t: 'join', pid: 7 }]) ok(Array.isArray(k.apply(ev)), 'nonsense is survived');
  return 'burst 10, 5/s, say 3 s, err codes';
});

check('one-shots: the announcer goes round the seats, the first green flag wins', () => {
  const k = new Coach({ at: 300 }); for (const x of 'ABC') k.join(x); k.do('A', { t: 'hand', role: 'tt' }); k.busy('A');
  const s = k.tr.stops, who = [];
  for (let i = 1; i <= 4; i++) {
    k.go(s[i].brake - k.dep); const x = ['B', 'C'].find(x => k.open(x, 'announce').length), c = k.last(x, 'call'); who.push(x); eq([c.kind, c.ttl, c.station, c.lines.length], ['announce', 10, s[i].id, 3], 'three lines for the station ahead'); ok(c.lines.every(id => C.approachLines(s[i].id).some(a => a.id === id)), 'lines of that station');
    if (i === 1) { const w = k.wallet(x), n = k.all.length; k.do(x, { t: 'answer', call: c.id, pick: c.lines[2] }); eq(k.wallet(x), w + 1, '+1'); const said = k.all.slice(n).find(o => o.m.t === 'said'); eq(said.m, { t: 'said', seat: k.seat(x), line: c.lines[2], src: 'ANNOUNCE', pa: true }, 'the coach hears it'); ok(k.all.slice(n).some(o => o.m.t === 'fx' && o.m.kind === 'chime'), 'with a chime'); }
    if (i === 2) { const w = k.wallet(x), n = k.all.length; k.wait(10); eq(k.wallet(x), w, 'no pay for silence'); eq(k.all.slice(n).find(o => o.m.t === 'said').m, { t: 'said', seat: 0, line: c.lines[0], src: 'ANNOUNCE', pa: true, sim: true }, 'the default line goes out'); }
    // the flag at the departure
    k.go(s[i].dep - 5 - k.dep); const fb = k.open('B', 'flag')[0], fc = k.open('C', 'flag')[0]; ok(fb && fb === fc && !k.open('A', 'flag').length, 'everybody without a role gets the same flag call'); eq(k.last('B', 'call').ttl, 5, '5 s');
    if (i < 3) { const w = k.wallet('C'), wb = k.wallet('B'); k.wait(1); k.do('C', { t: 'answer', call: fb.id }); eq(k.wallet('C'), w + 2, 'first tap: +2'); eq(k.do('B', { t: 'answer', call: fb.id })[0].code, 'nocall', 'the second tap is too late'); eq(k.wallet('B'), wb, 'and unpaid'); eq(k.last('B', 'result').why, 'late', 'and B was told'); }
    else { k.go(s[i].dep - k.dep); ok(k.all.some(o => o.m.t === 'fx' && o.m.kind === 'flag' && o.m.sim), 'nobody waved: the simulated guard does'); }
  }
  eq(who.join(''), 'BCBC', 'round robin among the people without a role');
  return 'announcer B C B C, default line on silence, flag +2 once';
});

check('late joiner: the snapshot of a coach in full swing; joining at a platform stamps it', () => {
  const k = new Coach({ at: -100 }); for (const x of 'ABC') k.join(x); k.do('A', { t: 'hand', role: 'driver' }); k.busy('A', 'B', 'C');
  const s = k.tr.stops; k.go(s[2].arr - 400 - k.dep); k.do('C', { t: 'order', item: 'cutting-chai' }); k.join('L');
  const w = k.last('L', 'welcome'); eq([w.t, w.v, w.kind, w.cap, w.dep, w.dir, w.now], ['welcome', 1, 'pvt', 8, k.dep, 1, k.now], 'header'); eq(w.you, { seat: 4, name: { title: 'chai-inspector', tag: 'L' }, wallet: 50, role: null, queue: null, offer: null, ticket: null, stamps: [], tasted: [], voice: false, muted: false, mutes: [], lock: {}, calls: [] }, 'you: 50, no stamp for boarding a moving train, no ticket until the next round');
  eq(w.phase, { p: 'running', i: 2, last: 'thane', next: 'virar', brake: s[2].brake, arr: s[2].arr }, 'phase'); eq(w.seats.map(x => x.sim ? 'sim' : x.seat), [1, 2, 3, 4, 'sim', 'sim'], 'seats: four people and two simulated in the bay');
  ok(w.roles.driver.seat && w.roles.driver.ends > k.now && w.roles.tt.seat === null, 'roles'); eq(w.menu.at, 'thane', 'menu'); eq(w.orders.map(o => [o.seat, o.item, o.n]), [[3, 'cutting-chai', 1]], 'open orders'); ok(w.log.length > 3 && w.log.length <= 30, 'the log so far');
  ok(!JSON.stringify(w).includes('Qz'), 'no ids'); eq(k.last('A', 'join'), { t: 'join', seat: 4, name: { title: 'chai-inspector', tag: 'L' } }, 'the others are told'); ok(!k.got('L', 'join').length, 'the newcomer is not told about itself');
  k.go(s[2].arr + 20 - k.dep); k.join('M'); eq(k.last('M', 'welcome').you.stamps, ['virar'], 'joining at a platform: its stamp'); eq(k.last('M', 'welcome').you.wallet, 50, 'but not the 5'); ok(k.got('L', 'wallet').some(m => m.why === 'stamp' && m.d === 5) && k.got('L', 'stamp').length === 1 && !k.got('M', 'stamp').length, 'L was aboard at the stop: +5');
  const v = E.view(k.st, pidOf('zzzzzz'), k.now); eq(v.you, null, 'view() for a stranger has no `you`');
  return 'welcome carries phase, seats, roles, menu, orders, log; stamp without pay at a platform';
});

check('mid-trip and afterwards: coaches made while running, at a station, after the arrival and after the close', () => {
  const s = E.scheduleOf(DEP_S).stops;
  let k = new Coach({ dep: DEP_S, at: 5000 }); k.join('A'); const p = k.last('A', 'welcome').phase; eq(p.p, 'running', 'made mid-trip'); eq(p.next, TABLE.at(k.now).next, 'the stop ahead by the timetable'); eq(k.last('A', 'welcome').menu.at, TABLE.at(k.now).last, 'the menu of the last stop');
  k.go(s[11].arr - DEP_S - 1); ok(k.P('A').st, 'it rides on normally');
  k = new Coach({ dep: DEP_S }); k.now = s[4].arr + 10; k.join('A'); eq(k.last('A', 'welcome').phase, { p: 'station', i: 4, station: s[4].id, dep: s[4].dep, next: s[5].id }, 'made during a dwell'); k.go(s[4].dep - DEP_S); eq(k.last('A', 'phase').phase.p, 'running', 'and departs');
  k = new Coach({ dep: DEP_S }); k.now = k.tr.arr + 30; k.join('A'); eq(k.last('A', 'welcome').phase.p, 'ended', 'made after the arrival'); ok(k.last('A', 'end'), 'the newcomer gets an (empty) summary'); eq(k.do('A', { t: 'hand', role: 'driver' })[0].code, 'ended', 'nothing to play'); eq(E.due(k.st), k.tr.close, 'one wake-up left: the close');
  k = new Coach({ dep: DEP_S }); k.now = k.tr.close + 30; eq(k.join('A').map(o => o.m), [{ t: 'err', code: 'closed' }], 'made after the close: refused politely'); eq(E.due(k.st), Infinity, 'and asks for nothing');
  k = new Coach({ dep: DEP_S, at: -5000 }); k.join('A'); eq(k.last('A', 'welcome').phase.p, 'boarding', 'made too early: boarding');
  const odd = E.create({ seed: 1, dep: DEP_S + 777, kind: 'pub', cap: 6 }); eq(odd.dep, DEP_S, 'a time that is not a departure snaps to the trip it falls in'); ok(E.create().dep > 0 || E.create().dep <= 0, 'create() without arguments does not throw');
  return 'running, standing, ended, closed, early';
});

check('end of the trip: stamps, summary per player, only ping afterwards, closed 240 s later', () => {
  const k = new Coach({ at: -30 }); for (const x of 'AB') k.join(x); k.do('A', { t: 'hand', role: 'driver' }); k.do('B', { t: 'hand', role: 'tt' }); k.busy('A', 'B');
  const s = k.tr.stops, last = s[11];
  k.go(last.arr - 20 - k.dep); const br = k.until('A', 'brake', last.arr - k.dep); k.go(last.arr - 1 - k.dep); k.do('B', { t: 'order', item: 'samosa' }); const n = k.all.length;
  k.go(last.arr + .3 - k.dep); eq(k.last('A', 'phase').phase, { p: 'ended', i: 11, station: 'sabarmati', closes: last.arr + 240 }, 'ended at the timetable\'s arrival'); ok(!k.got('A', 'end').length, 'the summary waits for the driver\'s last tap');
  const r = k.do('A', { t: 'answer', call: br.id, ms: 300 }).find(m => m.t === 'result'); eq([r.m, r.pay], [1.2, 4], 'the last stop still counts');
  const sum = k.last('A', 'end').summary, sb = k.last('B', 'end').summary; eq(sum.stamps.length, 12, 'A boarded at the platform and rode to the end: 12 stamps'); eq(sum.stamps[0], 'bkc', 'in line order'); eq(sum.chillar, k.wallet('A'), 'chillar'); ok(sum.shifts >= 1 && sum.best && sum.best.m === 1.2 && sum.best.station === 'sabarmati', 'shifts and best stop'); eq(sb.tasted, ['samosa'], 'B\'s open order was served at the arrival'); eq(Object.keys(sum).sort().join(), 'best,bluffs,caught,chillar,record,served,shifts,stamps,tasted', 'summary fields');
  ok(k.all.slice(n).some(o => o.m.t === 'log' && o.m.id === 'arrived'), 'log: arrived'); eq(k.last('A', 'roles').roles.driver.seat, null, 'the crew is stood down');
  for (const ev of [{ t: 'hand', role: 'tt' }, { t: 'order', item: 'samosa' }, { t: 'say', line: 'chai' }, { t: 'horn' }]) eq(k.do('A', ev)[0].code, 'ended', ev.t + ' refused after the arrival'); eq(k.do('A', { t: 'ping' })[0].t, 'pong', 'ping still answered');
  eq(E.due(k.st), last.arr + 240, 'next wake-up: the close'); k.go(last.arr + 240 - k.dep); eq(k.last('A', 'phase').phase, { p: 'closed' }, 'closed'); eq(E.due(k.st), Infinity, 'no more wake-ups'); eq(k.join('C').map(o => o.m), [{ t: 'err', code: 'closed' }], 'nobody boards a closed coach');
  return '12 stamps, summary after the last brake tap, ended then closed';
});

check('time: now going backwards is clamped; a host asleep for 40 minutes catches up in bounded work and re-sends snapshots', () => {
  const k = new Coach({ at: 500, seed: 3 }); for (const x of 'ABCDEF') k.join(x); k.do('A', { t: 'hand', role: 'driver' }); k.do('B', { t: 'hand', role: 'tt' }); k.do('C', { t: 'hand', role: 'pantry' }); k.do('D', { t: 'hand', role: 'driver' }); k.do('E', { t: 'hand', role: 'driver' });
  k.wait(30); const t = k.now, before = JSON.stringify(k.st.P.map(p => p.w));
  const out = E.apply(k.st, { t: 'ping', pid: pidOf('F') }, t - 5); eq(out[0].m, { t: 'pong', now: t }, 'an event from 5 s ago is handled now'); eq(k.st.t, t, 'the clock did not go back');
  E.apply(k.st, { t: 'tick' }, NaN); E.apply(k.st, { t: 'tick' }, -1); E.apply(k.st, { t: 'tick' }, undefined); E.apply(k.st, { t: 'tick' }, '7'); eq(k.st.t, t, 'nonsense clocks are ignored'); eq(JSON.stringify(k.st.P.map(p => p.w)), before, 'and nothing was paid');
  ok(E.due(k.st) > t, 'due is in the future');
  // asleep for 40 minutes with six people connected and three of them on duty
  const t0 = process.hrtime.bigint(), o2 = k.apply({ t: 'tick' }, t + 2400), usec = Number(process.hrtime.bigint() - t0) / 1000;
  ok(k.st.steps < 400, `one tick after 40 min fired ${k.st.steps} timers`); eq(o2.map(o => o.m.t).sort().join(), 'welcome,welcome,welcome,welcome,welcome,welcome', 'six snapshots instead of 40 minutes of stale messages');
  eq([k.role('driver'), k.role('tt'), k.role('pantry')], [null, null, null], 'the crew that could not answer is relieved'); ok(E.due(k.st) > k.now, 'due is in the future again'); eq(k.last('A', 'welcome').phase.next, TABLE.at(k.now).next, 'the coach is where the train is');
  ok(k.st.R.driver.q.length === 0, 'offers nobody could accept lapsed'); const steps40 = k.st.steps;
  // asleep for the whole trip, nobody aboard: one event, bounded
  const z = new Coach({ at: -600 }); z.join('A'); z.gone('A'); eq(E.due(z.st), Infinity, 'an empty coach asks for nothing'); z.now = z.tr.arr - 100; z.join('A'); ok(z.st.steps < 150, `catching up a whole empty trip fired ${z.st.steps} timers`); eq(z.last('A', 'welcome').phase.i, 11, 'and lands in the last leg'); eq(z.last('A', 'welcome').you.wallet, 50, 'no stamps for a ride not taken');
  return `40 min asleep with 6 aboard: ${steps40} timers, ${Math.round(usec)} µs, 6 snapshots; a whole empty trip: ${z.st.steps} timers`;
});

check('solo: one human who does nothing still sees a living coach', () => {
  const k = new Coach({ kind: 'pub', at: -400, seed: 77 }); k.join('A'); k.go(k.tr.close - k.dep + 1);
  const box = k.box.get(pidOf('A')), n = t => box.filter(m => m.t === t).length, hours = (k.tr.close + 400 - k.dep) / 3600;
  eq(n('stamp'), 11, 'eleven stops stamped'); eq(k.last('A', 'end').summary.stamps.length, 12, 'twelve with the origin'); ok(n('log') >= 40, `the log fills (${n('log')} lines)`); ok(box.filter(m => m.t === 'said' && m.sim && !m.pa).length >= 80, 'simulated passengers talk');
  ok(box.filter(m => m.t === 'log' && /DRIVER\.stop/.test(m.src)).length === 11, 'the simulated driver stops at every station'); ok(n('ticket') >= 40 && box.filter(m => m.t === 'call' && m.kind === 'react').length >= 30, 'the simulated TT comes round'); ok(box.filter(m => m.t === 'said' && m.pa).length === 11, 'every approach is announced'); eq(box.filter(m => m.t === 'fx' && m.kind === 'flag').length, 11, 'a flag at every departure');
  eq(k.wallet('A'), 50 + 55 + 4 * k.P('A').bl + 3 * box.filter(m => m.t === 'result' && m.how === 'sorry').length - box.filter(m => m.t === 'wallet' && m.why === 'fine').reduce((a, m) => a - m.d, 0), 'wallet = 50 + stamps + what the hidden tickets did');
  const per = (k.tr.close + 400 - k.dep) / k.ticks; ok(per >= 5, `a tick every ${per.toFixed(1)} s on average`);
  return `${k.ticks} ticks in ${hours.toFixed(2)} h = one per ${per.toFixed(1)} s; ${box.length} messages, ${n('log')} log lines, wallet ${k.wallet('A')}`;
});

// Three people hold the three jobs for a whole trip and play them well: what does a minute of each pay?
// Well = 92 % of the cards and tickets right, a reaction of 0.7 to 2.1 s, the brake within 0.35 s, the pour within .07 of the line.
// ------------------------------------------------------------------------------------------------ Ticketless
// People for the scenarios: they walk about at the pace of the page, and the host's estimate of where they are goes into every apply.
class Game extends Coach {
  constructor({ people = 'A', play = true, ...o } = {}) {
    super({ at: 700, ...o }); this.legs = new Map(); this.pl = t => Object.fromEntries([...this.legs].map(([x, l]) => [pidOf(x), G.legAt(l, t)])); this.names = people;
    for (const x of people) { this.put(x, 0, 2); this.join(x); }
    if (play) { this.tl(people[0], 'start'); for (const x of people.slice(1)) this.tl(x, 'join', { on: true }); }
  }
  get L() { return this.st.tl; }
  tl(x, what, more) { return this.do(x, { t: 'tl', do: what, ...more }); }
  put(x, px, z) { this.legs.set(x, { x0: px, z0: z, x: px, z, v: 1, at: 0, to: 0 }); return this; }
  walk(x, to, v = G.RUN) { const a = G.legAt(this.legs.get(x), this.now); this.legs.set(x, { x0: a.x, z0: a.z, x: to.x, z: to.z, v, at: this.now, to: this.now + Math.hypot(to.x - a.x, to.z - a.z) / v }); }
  y(x) { return this.L.Y.find(y => y.pid === pidOf(x) && !y.out); }
  by(seat) { return this.L.Y.find(y => y.seat === seat && !y.out); }
  where(y) { return y.pid ? G.legAt(this.legs.get(y.pid.slice(9)), this.now) : G.legAt(y.leg, this.now); }
  get tt() { return this.L.Y.find(y => y.tt && !y.out); }
  get riders() { return this.L.Y.filter(y => !y.tt && !y.out); }
  evs(ev) { return this.all.filter(o => o.m.t === 'tl' && (!ev || o.m.ev === ev)); }
  err(x, what, more) { const e = this.tl(x, what, more).find(m => m.t === 'err'); return e ? e.code : null; }
  deal(...bare) { const L = this.L; for (const y of this.riders) { const wt = bare.includes(y.seat); y.tk = !wt; y.wt = y.had = wt; y.hic = wt ? ms3(this.now + 6 + y.seat) : null; } return this; } // who has no ticket, for scenarios
}
const errs = (k, x) => k.got(x, 'err').map(m => m.code);
// A whole match with people who play sensibly from what their page shows them. Every message is judged on the way. json: the state goes through JSON between every two events
function playMatch({ people, seed, json, kind }) {
  const k = new Game({ people, seed, kind: kind || (people.length === 1 && seed % 2 ? 'pub' : 'pvt') }), R = mulberry(seed * 77), res = { rounds: [], wakes: [], size: 0, rate: 0 }, pick = a => a[Math.floor(R() * a.length)];
  const real = k.apply.bind(k); let L0 = null, ticks = k.ticks, last = 0; k.apply = (ev, now) => { if (json) k.st = JSON.parse(JSON.stringify(k.st)); L0 = k.st.tl && JSON.parse(JSON.stringify(k.st.tl)); const out = real(ev, now); for (const o of out) { const f = tlFault(o, roleIn(k.st.tl, L0)); if (f) throw Error(`seed ${seed}: ${f}`); } return out; };
  const tally = new Map(), hics = new Map(); let seen = k.all.length, plays = 1, begun = k.now, next = new Map([...people].map(x => [x, k.now + 1 + R()]));
  while (k.L && k.now < k.dep + 1700) {
    const at = Math.min(...next.values()), d = E.due(k.st), before = k.ticks;
    if (d <= at) { k.ticks++; k.apply({ t: 'tick' }, Math.max(d, k.now)); } else k.now = Math.max(at, k.now);
    res.size = Math.max(res.size, JSON.stringify(k.st.tl).length);
    for (; seen < k.all.length; seen++) { const { m, at } = k.all[seen]; if (m.t !== 'tl') continue;
      if (m.ev === 'hic') { tally.set(m.seat, (tally.get(m.seat) || 0) + 1); const y = k.L && k.L.ph === 'play' && k.by(m.seat); if (y && !y.tk && !y.caught) { const was = hics.get(m.seat); if (was) { ok(at - was > 6 - 1e-6, `seed ${seed}: seat ${m.seat} hiccups after ${at - was} s`); (res.gaps ||= []).push(at - was); } hics.set(m.seat, at); } }
      if (m.ev === 'sum') { res.rounds.push({ ...m.tl.sum, human: !m.tl.riders.some(r => r.seat === m.tl.tt) && [...people].some(x => k.seat(x) === m.tl.tt), secs: at - begun }); res.wakes.push(k.ticks - ticks); for (const x of people) k.tl(x, 'again', { on: plays < k.L?.of }); plays++; }
      if (m.ev === 'play') { ticks = k.ticks; begun = at; tally.clear(); hics.clear(); } }
    for (const x of people) { if (!k.L || k.L.ph !== 'play' || next.get(x) > k.now) { if (!k.L || k.L.ph !== 'play') next.set(x, k.now + 1); continue; }
      next.set(x, k.now + .5 + R() * .8); const y = k.y(x); if (!y) continue; const me = k.where(y), D = q => Math.hypot(k.where(q).x - me.x, k.where(q).z - me.z);
      if (y.tt) { const L = k.L, t = k.now - L.at, c = k.riders.filter(q => !q.caught), sure = c.filter(q => tally.get(q.seat) >= 2).sort((a, b) => D(a) - D(b))[0], goal = sure || c.filter(q => tally.get(q.seat)).sort((a, b) => D(a) - D(b))[0]; if (L.ring) { const q = k.by(L.ring.seat); k.walk(x, k.where(q)); if (D(q) > G.BREAK_D) k.tl(x, 'off'); continue; } if (goal) { k.walk(x, k.where(goal)); if (D(goal) < G.CHECK_D && t > G.HOLD && (sure || t > 75)) k.tl(x, 'check', { seat: goal.seat }); } else if (R() < .1) k.walk(x, pick(G.SPOTS[3 + Math.floor(R() * 3)])); continue; }
      if (y.ex) { k.tl(x, 'excuse', { pick: pick(y.ex.ids) }); continue; }
      const L = k.L, foe = D(k.tt); if (L.ring && L.ring.seat === y.seat) { if (R() < .6) { k.walk(x, pick(G.SPOTS[3 + Math.floor(R() * 3)])); if (y.bolt && !y.tk && R() < .5) k.tl(x, 'bolt'); else if (foe > G.BREAK_D) k.tl(x, 'off'); } continue; }
      const m = [3, 4, 5].find(c => Math.hypot(G.STAMPS[c].x - me.x, G.STAMPS[c].z - me.z) < .5); if (m && !y.stamps.includes(m) && k.now >= y.sat + 4) { k.tl(x, 'stamp', { coach: m }); continue; }
      { const q = y.tk && y.pass && !y.safe && R() < .1 && k.riders.find(q => !q.tk && !q.caught && D(q) < G.PASS_D); if (q) k.tl(x, 'pass', { seat: q.seat, d: D(q) }); }
      if (y.tk && y.fakes && foe < 12 && R() < .1) k.tl(x, 'hic'); if (y.caught && R() < .1) k.tl(x, 'block', { gate: 3 + Math.floor(R() * 2) });
      if (k.now > k.legs.get(x).to + 2 && R() < .35) k.walk(x, R() < .6 && y.stamps.length < 3 ? G.STAMPS[pick([3, 4, 5].filter(c => !y.stamps.includes(c)))] : pick(G.SPOTS[3 + Math.floor(R() * 3)])); }
  }
  ok(!k.L, `seed ${seed}: the match does not end`); res.k = k; return res;
}
check('Ticketless: whole matches with 1 to 8 people: every round ends, who sees what, gaps, pay, wake-ups, size', () => {
  const why = {}, tt = { sim: [0, 0, 0, 0], human: [0, 0, 0, 0] }, wakes = [], gaps = []; let rounds = 0, size = 0, longest = 0, secs = 0;
  for (let seed = 1; seed <= 320; seed++) {
    const people = 'ABCDEFGH'.slice(0, seed % 2 ? 1 : 1 + seed / 2 % 8), r = playMatch({ people, seed, json: seed % 4 < 2 }); eq(r.rounds.length, Math.max(2, people.length), `seed ${seed}: rounds of a match of ${people.length}`);
    for (const x of r.rounds) { rounds++; why[x.why] = (why[x.why] || 0) + 1; const T = tt[x.human ? 'human' : 'sim']; T[0]++; T[1] += x.stats.catches; T[2] += x.stats.wt; T[3] += x.stats.wrong; longest = Math.max(longest, x.secs); secs += x.secs; }
    wakes.push(...r.wakes); gaps.push(...(r.gaps || [])); size = Math.max(size, r.size);
    // pay: what the summaries say is what the wallets got
    for (const x of people) { const said = r.rounds.map(q => (q.pay.find(p => p.seat === r.k.seat(x)) || { total: 0 }).total).reduce((a, b) => a + b, 0), got = r.k.got(x, 'wallet').filter(m => m.why === 'ticketless').reduce((a, m) => a + m.d, 0); eq(got, said, `seed ${seed}: the wallet of ${x}`); eq((r.rounds.at(-1).totals.find(t => t.seat === r.k.seat(x)) || {}).total, said, `seed ${seed}: the total of ${x}`); }
    const d = []; for (let i = 0; i < 3; i++) { const t = E.due(r.k.st); if (t < Infinity) { d.push(t); r.k.apply({ t: 'tick' }, t); } } ok(!r.k.L && !r.k.all.slice(-3).some(o => o.m.t === 'tl' && o.m.ev !== 'over'), 'nothing more after the end');
  }
  ok(longest <= G.ROUND + G.RING + G.RING_LAG + G.EXCUSE + .01, `the longest round took ${longest} s`); const avg = a => a.reduce((x, y) => x + y, 0) / a.length; near(avg(gaps), 12, 3, 'the mean gap between two hiccups of one rider'); ok(size < 6000, `a round of ${size} bytes`); ok(Math.max(...wakes) <= 160, `${Math.max(...wakes)} wake-ups in a round`);
  const pc = ([n, c, w, x]) => `${n} rounds, ${Math.round(100 * c / w)}% of the W.T. caught, ${(x / n).toFixed(1)} wrong checks`;
  return `${rounds} rounds of ${Math.round(secs / rounds)} s, longest ${longest.toFixed(1)} s; ends ${JSON.stringify(why)}; simulated TT: ${pc(tt.sim)}; scripted people as TT: ${pc(tt.human)}; ${gaps.length} gaps, shortest ${Math.min(...gaps).toFixed(2)} s; wake-ups a round ${Math.round(avg(wakes))}, most ${Math.max(...wakes)}; st.tl at most ${size} bytes`;
});
check('Ticketless: a lone player who only stands there: wake-ups a round, the same bytes through JSON, with and without places', () => {
  const wakes = [], ends = {}; let secs = 0, caught = 0, wt = 0;
  for (let seed = 1; seed <= 200; seed++) {
    const run = (json, seen) => { const k = new Game({ seed, kind: 'pub' }); if (!seen) k.pl = null; let n = 0; const t0 = k.now; while (k.L.ph === 'play') { n++; if (json) k.st = JSON.parse(JSON.stringify(k.st)); k.apply({ t: 'tick' }, Math.max(k.now, E.due(k.st))); } return { k, n, secs: k.now - t0, all: JSON.stringify(k.all) + JSON.stringify(k.st) }; };
    const seen = seed % 4 > 0, a = run(false, seen), b = run(true, seen); ok(a.all === b.all, `seed ${seed}: the run through JSON differs`); wakes.push(a.n); secs += a.secs; const s = a.k.L.sum, me = s.fates.find(f => f.seat === 1); ends[s.why] = (ends[s.why] || 0) + 1; if (me) { wt++; if (me.fate === 'caught') caught++; }
    const n = a.k.all.length; a.k.tl('A', 'again', { on: true }); eq([a.k.L.ph, a.k.L.n, a.k.tt.pid], ['play', 2, pidOf('A')], 'the second round: the player hunts'); for (let i = 0; i < 105 && a.k.L.ph === 'play'; i++) a.k.wait(1); eq(a.k.L.ph, 'sum', `seed ${seed}: an idle TT, the round ends`); eq([a.k.L.sum.last, a.k.L.sum.next], [true, null], 'the match is over'); a.k.wait(31); ok(!a.k.L && a.k.all.length > n, 'and nobody said again');
  }
  const most = Math.max(...wakes), avg = Math.round(wakes.reduce((a, b) => a + b, 0) / wakes.length); ok(most <= 110, `${most} wake-ups in a round`);
  return `200 matches; rounds of ${Math.round(secs / 200)} s with ${avg} wake-ups, most ${most}; ends ${JSON.stringify(ends)}; standing still without a ticket: caught in ${caught} of ${wt}`;
});
check('Ticketless: swapping the tickets of two riders changes nothing for the TT and the spectators but the seat that hiccups', () => {
  let n = 0, passes = 0, ours = 0;
  for (let seed = 1; seed <= 60; seed++) {
    const k = new Game({ people: 'ABCDEFG', seed, play: false }); k.tl('A', 'start'); for (const x of 'BCDEF') k.tl(x, 'join', { on: true }); k.tl('G', 'join', { on: false }); const p = k.riders.find(y => y.tk), q = k.riders.find(y => !y.tk), names = [pidOf('A'), pidOf('G')]; eq(k.tt.pid, names[0], 'the starter hunts first');
    const st = JSON.parse(JSON.stringify(k.st)), a = st.tl.Y.find(y => y.seat === p.seat), b = st.tl.Y.find(y => y.seat === q.seat); for (const f of ['tk', 'wt', 'had', 'hic']) [a[f], b[f]] = [b[f], a[f]];
    const twin = new Game({ people: 'ABCDEFG', seed, play: false }); twin.st = st; twin.now = k.now; const swap = s => s === p.seat ? q.seat : s === q.seat ? p.seat : s, R = mulberry(seed), others = k.riders.filter(y => y !== p && y !== q).map(y => y.pid);
    for (const v of names) eq(E.view(k.st, v, k.now), E.view(st, v, k.now), `seed ${seed}: the snapshot at the start`);
    const end = k.now + 60; while (k.now < end) {
      const t = Math.min(E.due(k.st), k.now + 1 + R() * 3), x = R(), pid = others[Math.floor(R() * others.length)]; eq(E.due(k.st), E.due(st), 'the next wake-up');
      const ev = x < .35 ? { t: 'tick' } : x < .5 ? { t: 'tl', pid: k.riders[Math.floor(R() * k.riders.length)].pid, do: 'pass', seat: k.riders[Math.floor(R() * k.riders.length)].seat } : x < .7 ? { t: 'tl', pid, do: 'stamp', coach: 3 + Math.floor(R() * 3) } : x < .75 ? { t: 'tl', pid, do: 'bolt' } : x < .8 ? { t: 'tl', pid: names[0], do: 'whistle', coach: 4 } : x < .85 ? { t: 'tl', pid: names[0], do: 'off' } : { t: 'tl', pid, do: 'tip', seat: k.seat('G') };
      const [oa, ob] = [k.st, st].map((s, i) => E.apply(s, i && ev.do === 'pass' ? { ...ev, seat: swap(ev.seat), pid: ev.pid === p.pid ? q.pid : ev.pid === q.pid ? p.pid : ev.pid } : ev, t)); k.now = t; ok(!k.st.bug && !st.bug, 'bug'); const seen = (o, f) => JSON.stringify(o.filter(o => o.to === '*' || names.includes(o.to) || Array.isArray(o.to) && o.to.some(p => names.includes(p))).map(o => [o.to, o.m.ev === 'hic' ? { ...o.m, seat: f(o.m.seat) } : o.m]));
      if (!k.L || k.L.ph !== 'play' || st.tl.ph !== 'play') break; eq(seen(ob, swap), seen(oa, s => s), `seed ${seed}: what the TT and the spectator get`); for (const v of names) eq(E.view(st, v, t), E.view(k.st, v, t), 'their snapshot'); n++; if (oa.some(o => o.m.ev === 'pass')) { passes++; if ([p.pid, q.pid].includes(ev.pid) || [p.seat, q.seat].includes(ev.seat)) ours++; }
    }
  }
  ok(n > 500 && ours > 20, `too few events compared: ${n}, ${ours}`); return `60 pairs of rounds, ${passes} tickets given away (${ours} by or to the two), ${n} events, the snapshots and the next wake-up compared each time`;
});
check('Ticketless: a ticket given away: the TT and the coach read where, only the riders see who; the swap, the ring, the pay, once', () => {
  const k = new Game({ people: 'ABCDEFG', play: false }); k.tl('A', 'start'); for (const x of 'BCDEF') k.tl(x, 'join', { on: true }); k.tl('G', 'join', { on: false }); k.deal(2, 3); k.wait(10.1); const stats = () => k.L.st.passes, near_ = (x, z) => k.put(x, 0, z);
  near_('A', -25); near_('B', 25.5); near_('D', 25); near_('E', 25); near_('C', 0); near_('F', 0); near_('G', 25);
  eq([k.err('A', 'pass', { seat: 2 }), k.err('G', 'pass', { seat: 2 }), k.err('B', 'pass', { seat: 3 }), k.err('D', 'pass', { seat: 5 }), k.err('D', 'pass', { seat: 4 }), k.err('D', 'pass', { seat: 1 }), k.err('D', 'pass', { seat: 'x' }), k.err('D', 'pass'), k.err('D', 'pass', { seat: 3 })], ['phase', 'phase', 'phase', 'seat', 'seat', 'seat', 'seat', 'seat', 'far'], 'who may not'); eq(stats(), 0, 'nothing has happened');
  const you = x => E.view(k.st, pidOf(x), k.now).tl.you; eq([k.y('D').tk, you('D').pass, you('B').pass], [true, true, false], 'the button is for ticket holders'); k.y('D').stamps = [3, 4]; const n = k.all.length, t = k.now; k.tl('D', 'pass', { seat: 2, d: .5 }); const got = k.all.slice(n), to = x => got.filter(o => o.to === '*' || o.to === pidOf(x) || Array.isArray(o.to) && o.to.includes(pidOf(x))).map(o => o.m);
  for (const x of 'AG') eq(to(x), [{ t: 'tl', ev: 'pass', coach: 3 }], `${x} reads the coach and nothing else`); ok(!to('C').some(m => m.ev === 'pass') && !to('F').some(m => m.ev === 'pass'), 'the next coach reads no line'); ok('BDE'.split('').every(x => to(x)[0].ev === 'pass'), 'that coach does');
  const d = k.y('D'), b = k.y('B'); eq([d.tk, b.tk, b.hic, d.stamps, k.last('B', 'tl').you.ticket, k.last('D', 'tl').you.ticket, k.last('D', 'tl').you.pass, k.last('C', 'tl').you.wt], [false, true, null, [3, 4], true, false, false, [3, 4]], 'both at once, and the giver keeps the stamps'); ok(d.hic - t >= 6 && d.hic - t <= 14, `the giver hiccups after ${d.hic - t} s`); eq(E.view(k.st, pidOf('A'), k.now).tl.riders.every(r => Object.keys(r).join() === 'seat'), true, 'the round says nothing');
  eq(k.err('D', 'pass', { seat: 3 }), 'phase', 'has none'); k.tl('B', 'pass', { seat: 4 }); eq([k.y('D').tk, k.y('B').tk], [true, false], 'back again'); eq(k.err('D', 'pass', { seat: 2 }), 'spent', 'once'); eq(k.L.Y.filter(y => y.wt).map(y => y.seat), [2, 3], 'as many ticketless riders as before');
  // a check closes on somebody who gets the ticket meanwhile, and one on somebody who gives it away
  const q = new Game({ people: 'ABCDE' }); q.deal(2, 3); q.wait(10.1); q.tl('A', 'check', { seat: 2 }); eq(q.err('D', 'pass', { seat: 2 }), 'busy', 'too late in the ring'); q.tl('B', 'bolt'); q.tl('D', 'pass', { seat: 2 }); q.wait(3.1); q.tl('A', 'check', { seat: 2 }); q.wait(1.5); eq([q.evs('valid').length, q.evs('caught').length, q.tt.checks], [1, 0, 1], 'saved after a bolt'); q.tl('A', 'check', { seat: 5 }); q.tl('E', 'pass', { seat: 3 }); q.wait(1.5); eq(q.evs('caught').map(o => o.m.seat), [5], 'caught without it'); q.wait(6); eq(q.tt.checks, 1, 'a catch is not spent'); q.tl('A', 'check', { seat: 2 }); q.wait(1.5);
  const s = q.L.sum; eq(s.why, 'checks', 'the end'); eq(s.passes, [{ from: 4, to: 2 }, { from: 5, to: 3 }], 'the summary names both'); eq(s.fates.map(f => [f.seat, f.fate]), [[2, 'given'], [3, 'given'], [4, 'free'], [5, 'caught']], 'fates'); eq(s.pay.map(p => [p.seat, p.parts]), [[1, { catch: 10, wrong: -4 }], [2, { team: 10 }], [3, { team: 10 }], [4, { team: 10 }], [5, { team: 10 }]], 'chillar as ever');
  // both caught: a ticket handed on does not count as a rider who got away
  const c = new Game({ people: 'ABCDE' }); c.deal(2, 3); c.wait(10.1); c.tl('D', 'pass', { seat: 2 }); for (const seat of [4, 3]) { c.tl('A', 'check', { seat }); c.wait(6); } eq([c.L.sum.why, c.L.sum.pay[0].parts, c.L.sum.pay[1].parts], ['caught', { catch: 20, all: 5 }, {}], 'all caught');
  // earned with stamps: that one stays with you
  const e = new Game({ people: 'ABCDE' }); e.deal(2, 3); for (const m of [4, 3, 5]) { e.put('B', G.STAMPS[m].x, G.STAMPS[m].z); e.wait(4.1); e.tl('B', 'stamp', { coach: m }); } eq([e.y('B').safe, e.last('B', 'tl').you.pass, e.err('B', 'pass', { seat: 3 })], [true, false, 'phase'], 'safe'); return `the giver hiccups after ${(d.hic || t) && 6}..14 s; ${JSON.stringify(to('A'))} to the TT`;
});
check('Ticketless: simulated riders give their ticket away in about one round in three; what the simulated TT makes of it', () => {
  let rounds = 0, gave = 0, n = 0, c = 0, wt = 0; for (let seed = 1; seed <= 600; seed++) { const k = new Game({ seed, kind: 'pub' }); while (k.L.ph === 'play') k.apply({ t: 'tick' }, Math.max(k.now, E.due(k.st))); const s = k.L.sum; rounds++; n += s.passes.length; gave += s.passes.length > 0; c += s.stats.catches; wt += s.stats.wt; eq(s.stats.passes, s.passes.length, 'counted'); }
  ok(gave / rounds > .25 && gave / rounds < .42, `in ${gave} of ${rounds} rounds`); return `${gave} of ${rounds} rounds, ${n} tickets; ${Math.round(100 * c / wt)}% of the W.T. caught by the simulated TT`;
});
const stampAll = (k, x, ...coaches) => { for (const c of coaches) { k.put(x, G.STAMPS[c].x, G.STAMPS[c].z); k.wait(4.1); eq(k.err(x, 'stamp', { coach: c }), null, `${x} stamps in coach ${c}`); } };
check('Ticketless: one stamp a coach and round: a second one is refused and pays nothing, also for ticket holders and the caught', () => {
  const k = new Game({ people: 'ABCDE' }); k.deal(2, 3); k.put('A', 0, -30); stampAll(k, 'B', 4, 3); k.put('B', G.STAMPS[4].x, G.STAMPS[4].z); k.wait(4.1); eq([k.err('B', 'stamp', { coach: 4 }), k.y('B').stamps, k.y('B').ns, k.y('B').safe], ['spent', [4, 3], 2, false], 'back at the first machine'); stampAll(k, 'D', 4, 3, 5); k.wait(4.1); eq([k.err('D', 'stamp', { coach: 5 }), k.y('D').safe], ['spent', false], 'a ticket holder too'); k.y('C').caught = true; stampAll(k, 'C', 4); k.wait(4.1); eq(k.err('C', 'stamp', { coach: 4 }), 'spent', 'and the caught'); stampAll(k, 'B', 5); const s = k.L.sum; ok(s, 'the round is over'); eq([2, 3, 4].map(n => s.pay.find(p => p.seat === n).parts.stamp), [6, 2, 6], 'the pay');
  let rounds = 0, stamps = 0, safe = 0, riders = 0; for (let seed = 1; seed <= 300; seed++) { const k = new Game({ seed, kind: 'pub' }); while (k.L.ph === 'play') k.apply({ t: 'tick' }, Math.max(k.now, E.due(k.st))); const s = k.L.sum; rounds++; stamps += s.stats.stamps; safe += s.stats.safe; riders += s.stats.riders - 1; for (const y of k.L.Y) if (!y.tt) { ok(new Set(y.stamps).size === y.stamps.length && y.ns === y.stamps.length && y.ns <= 3, `seed ${seed}: ${y.stamps}`); eq(s.pay.find(p => p.seat === y.seat).parts.stamp || 0, 2 * y.ns, `seed ${seed}: the pay`); } }
  ok(stamps / riders > .6 && safe > 5, `simulated riders stamp ${stamps} times in ${rounds} rounds, ${safe} safe`); return `simulated riders: ${(stamps / riders).toFixed(1)} stamps a round each, ${safe} safe in ${rounds} rounds`;
});
check('Ticketless: stamps stay with the person when a ticket goes there and back; three and no ticket: safe; no simulated rider gives one to a person with two stamps', () => {
  const k = new Game({ people: 'ABCDE' }); k.deal(2, 3); k.put('A', 0, -30); stampAll(k, 'B', 4, 3); k.put('D', G.STAMPS[3].x, G.STAMPS[3].z); k.tl('D', 'pass', { seat: 2, d: 0 }); eq([k.y('B').tk, k.last('B', 'tl').you.stamps], [true, [4, 3]], 'given a ticket'); k.tl('B', 'pass', { seat: 4, d: 0 }); eq([k.y('B').tk, k.y('B').safe, k.last('B', 'tl').you.stamps], [false, false, [4, 3]], 'and back'); k.wait(1); stampAll(k, 'B', 5); eq([k.y('B').tk, k.y('B').safe], [true, true], 'the third counts');
  const g = new Game({ people: 'ABCDE' }); g.deal(2, 3); g.put('A', 0, -30); stampAll(g, 'D', 4, 3, 5); g.put('C', G.STAMPS[5].x, G.STAMPS[5].z); g.tl('D', 'pass', { seat: 3, d: 0 }); eq([g.y('D').safe, g.y('D').hic, g.y('C').tk, g.last('D', 'tl').you.safe, g.err('D', 'pass', { seat: 2 })], [true, null, true, true, 'phase'], 'a giver with all three is safe at once');
  let got = [0, 0], tries = [0, 0]; for (let seed = 1; seed <= 400; seed++) for (const n of [0, 1]) { const k = new Game({ seed, kind: 'pub' }), me = k.y('A'), q = k.riders.find(y => !y.pid && y.tk && !y.caught); if (!q) continue; if (me.tk) { const o = k.riders.find(y => !y.tk); for (const f of ['tk', 'wt', 'had', 'hic']) [me[f], o[f]] = [o[f], me[f]]; } q.gives = true; me.hic = null; me.stamps = n ? [3, 4] : []; for (let i = 0; i < 25 && k.L.ph === 'play' && !me.caught; i++) { me.heard = k.now; k.put('A', G.legAt(q.leg, k.now).x, G.legAt(q.leg, k.now).z); k.wait(1); if (me.tk) { got[n]++; break; } } tries[n]++; }
  ok(got[0] > 100 && got[1] === 0, `tickets given to a person with no stamp ${got[0]}, with two ${got[1]}`); return `given to a person with no stamp in ${got[0]} of ${tries[0]} rounds, with two stamps in ${got[1]} of ${tries[1]}`;
});
check('Ticketless: a tip counts when that rider is caught later in the round, however late; the summary says what became of them', () => {
  const go = f => { const k = new Game({ people: 'ABCDE' }); k.deal(2, 3); k.wait(10.1); f(k); for (let i = 0; i < 250 && k.L.ph === 'play'; i++) k.wait(.5); const s = k.L.sum; return [s.tips.map(({ kind, end, secs }) => [kind, end, secs]), s.pay.find(p => p.seat === 4).parts]; }, far = k => { for (const x of 'BCDE') k.put(x, 0, -20); }, near_ = k => { for (const x of 'ABCDE') k.put(x, 0, 0); };
  eq(go(k => { k.tl('D', 'tip', { seat: 2 }); k.wait(50); k.tl('A', 'check', { seat: 2 }); k.wait(6); }), [[['informer', 'caught', 51]], { samosa: 5 }], 'caught 51 s later'); eq(go(k => { k.tl('D', 'tip', { seat: 2 }); }), [[['none', 'free', null]], { team: 10 }], 'never caught'); eq(go(k => { k.tl('D', 'tip', { seat: 5 }); }), [[['decoy', 'ticket', null]], { team: 10 }], 'has a ticket');
  eq(go(k => { k.tl('D', 'tip', { seat: 2 }); k.tl('E', 'pass', { seat: 2 }); }), [[['none', 'given', null]], { team: 10 }], 'was given one'); eq(go(k => { k.tl('D', 'tip', { seat: 5 }); k.tl('E', 'pass', { seat: 2 }); k.wait(1); k.tl('A', 'check', { seat: 5 }); k.wait(6); }), [[['informer', 'caught', 2]], { samosa: 5 }], 'gave theirs away, then was caught'); eq(go(k => { k.tl('A', 'check', { seat: 2 }); k.wait(6); k.err('D', 'tip', { seat: 2 }); }), [[], { team: 10 }], 'nobody points at the caught'); return 'informer, decoy, none, with the end and the seconds';
});
check('Ticketless: why a check failed: bolt, ran, door, left; the same bytes with a ticket and without; simulated riders do each as often', () => {
  const z = G.gateZ(3), why = (seat, how) => { const x = 'ABCDE'[seat - 1], k = new Game({ people: 'ABCDE' }); k.deal(2, 3); k.wait(10.1); k.put('A', 0, z - 1).put(x, 0, z - .5); k.y('C').caught = true; k.put('C', 0, z); k.tl('A', 'check', { seat, d: .5 }); const n = k.all.length; if (how === 'bolt') k.tl(x, 'bolt'); else if (how === 'left') k.tl(x, 'quit'); else { k.put(x, 0, how === 'door' ? z + 4 : z - 6); if (how === 'door') k.tl('C', 'block', { gate: 3 }); k.tl('A', 'off'); } return k.all.slice(n).find(o => o.m.ev === 'off')?.m; };
  for (const how of ['bolt', 'ran', 'door', 'left']) for (const seat of [2, 4]) eq(why(seat, how), { t: 'tl', ev: 'off', seat, why: how }, `${how}, seat ${seat}`);
  // a person as the TT stands within 2 m of a simulated rider who stands, checks and stays there
  const N = { true: { n: 0 }, false: { n: 0 } }; for (let seed = 1; seed <= 3000; seed++) { const k = new Game({ people: 'AB', seed }), at = k.now + 11 + seed % 40; k.put('B', 0, -30); while (k.now < at && k.L.ph === 'play') k.wait(.5); let q = null; for (let i = 0; i < 60 && k.L.ph === 'play' && !q; i++) { k.wait(.2); q = k.riders.find(y => !y.pid && !y.caught && !(y.bu > k.now) && y.leg.to < k.now); } if (!q || k.L.ph !== 'play') continue; const p = G.legAt(q.leg, k.now), r = 1 + seed % 11 / 10; k.put('A', p.x, p.z + (seed % 2 ? r : -r)); const n = k.all.length, tk = q.tk; k.tl('A', 'check', { seat: q.seat, d: r }); while (k.L.ring) { k.wait(.05); if (k.L.ring && Math.hypot(k.where(q).x - p.x, k.where(q).z - k.where(k.tt).z) > G.BREAK_D) k.tl('A', 'off'); } const e = k.all.slice(n).map(o => o.m).find(m => ['off', 'valid', 'caught'].includes(m.ev)), w = e.ev === 'off' ? e.why : 'done'; N[tk][w] = (N[tk][w] || 0) + 1; N[tk].n++; }
  const pc = (t, w) => (N[t][w] || 0) / N[t].n; for (const w of ['bolt', 'ran', 'done']) near(pc(true, w), pc(false, w), .06, `${w}, with a ticket and without`); ok(pc(true, 'done') >= .6 && pc(false, 'done') >= .6, 'six checks in ten come to their end'); return ['true', 'false'].map(t => `${t === 'true' ? 'ticket' : 'no ticket'}: ${['done', 'bolt', 'ran', 'door'].map(w => `${w} ${Math.round(100 * pc(t, w))}%`).join(', ')} of ${N[t].n}`).join('; ');
});
check('Ticketless: a simulated TT begins in a coach where no person is', () => {
  let n = 0; for (let seed = 1; seed <= 300; seed++) { const k = new Game({ seed, kind: 'pub', play: false }), z = [0, 25, -25][seed % 3]; k.put('A', 0, z); k.tl('A', 'start'); ok(G.playCoach(k.where(k.tt).z) !== G.playCoach(z), `seed ${seed}: in coach ${G.playCoach(z)} too`); n++; } return `${n} rounds`;
});
// a person without a ticket who does nothing but "Go and stamp": the nearest machine that is left, 1 to 5 s until the next press, whatever happens; doors that are shut hold them up
function stampOnly(seed) {
  const k = new Game({ seed, kind: 'pub' }), y = k.y('A'), R = mulberry(seed * 31), t0 = k.now; if (y.tk) { const o = k.riders.find(q => !q.tk); for (const f of ['tk', 'wt', 'had', 'hic']) [y[f], o[f]] = [o[f], y[f]]; }
  let goal = 0, next = t0 + 1.5; while (k.L.ph === 'play' && y.stamps.length < 3 && !y.caught) { const l = k.legs.get('A'), h = k.L.shut, a = k.where(y), b = G.legAt(l, k.now + .2); if (h && h.until > k.now && [h.coach, h.coach - 1].some(g => (a.z - G.gateZ(g)) * (b.z - G.gateZ(g)) <= 0)) { k.put('A', a.x, a.z); if (goal) next = Math.max(next, k.now + .2); k.wait(.1); if (goal) k.walk('A', G.STAMPS[goal]); continue; }
    k.wait(.1); if (k.L.ph !== 'play') break; if (k.L.ring?.seat === y.seat && Math.hypot(k.where(y).x - k.where(k.tt).x, k.where(y).z - k.where(k.tt).z) > G.BREAK_D) k.tl('A', 'off'); if (goal) next = Math.max(next, k.legs.get('A').to + G.STAMP_SEC); if (k.now < next) continue;
    if (goal) { k.tl('A', 'stamp', { coach: goal }); goal = 0; next = k.now + 1 + 4 * R(); } else { const z = k.where(y).z; goal = [3, 4, 5].filter(c => !y.stamps.includes(c)).sort((a, b) => Math.abs(G.STAMPS[a].z - z) - Math.abs(G.STAMPS[b].z - z))[0]; k.walk('A', G.STAMPS[goal], Math.abs(G.STAMPS[goal].z - z) > 26 ? 4.4 : G.RUN); next = Math.max(k.legs.get('A').to + G.STAMP_SEC, y.sat + G.STAMP_GAP + .1); } }
  return { safe: y.stamps.length > 2 && !y.caught, caught: y.caught, secs: k.now - t0 };
}
check('Ticketless: the third stamp is a risk: the simulated TT goes where machines flash; who only stamps is safe in about half of the rounds; it catches six in ten at most', () => {
  const N = 600; let safe = 0, caught = 0; const T = []; for (let seed = 1; seed <= N; seed++) { const r = stampOnly(seed); safe += r.safe; caught += r.caught; if (r.safe) T.push(r.secs); } T.sort((a, b) => a - b); ok(safe / N > .4 && safe / N < .6, `three stamps in ${safe} of ${N} rounds`);
  let c = 0, wt = 0, secs = 0, wrong = 0; for (let seed = 1; seed <= N; seed++) { const k = new Game({ seed, kind: 'pub' }), y = k.y('A'); if (!y.tk) { const o = k.riders.find(q => q.tk); for (const f of ['tk', 'wt', 'had', 'hic']) [y[f], o[f]] = [o[f], y[f]]; } while (k.L.ph === 'play') k.apply({ t: 'tick' }, Math.max(k.now, E.due(k.st))); const s = k.L.sum; c += s.stats.catches; wt += s.stats.wt; secs += s.stats.secs; wrong += s.stats.wrong; } ok(c / wt < .62 && c / wt > .4, `caught ${c} of ${wt}`);
  return `three stamps in ${Math.round(100 * safe / N)}% of the rounds, after ${T[T.length >> 1].toFixed(0)} s (${T[0].toFixed(0)}..${T.at(-1).toFixed(0)}), caught in ${Math.round(100 * caught / N)}%; simulated riders: ${Math.round(100 * c / wt)}% caught, rounds of ${Math.round(secs / N)} s, ${(wrong / N).toFixed(1)} wrong checks`;
});
// A person as the TT who does what the yellow button says: it names the rider with the most hiccups that this page has heard (the nearest one while there is none), they walk there and press.
// style 1: checks after one hiccup, 2: only after two (after one when the clock runs out), 0: whoever is offered. Solo, the second round of a match
function capRound(seed, style, z = [0, 0, 24, -24][seed % 4]) {
  const k = new Game({ seed, kind: 'pub' }), R = mulberry(seed * 53); while (k.L.ph === 'play') k.apply({ t: 'tick' }, Math.max(k.now, E.due(k.st))); k.put('A', 0, z); k.tl('A', 'again', { on: true });
  const t0 = k.now, tally = new Map(), clear = new Set(), y = k.y('A'), D = q => Math.hypot(k.where(q).x - k.where(y).x, k.where(q).z - k.where(y).z), room = q => G.playCoach(k.where(q).z), bare = k.riders.filter(q => !q.tk), res = { near: bare.filter(q => D(q) < 12).length, rooms: bare.map(q => Math.abs(room(q) - room(y))), heard: [], wt: bare.length, two: 0, twoTicket: 0 };
  let seen = k.all.length, pick = 0, next = t0 + 1.5 + R(), steer = 0;
  while (k.L.ph === 'play') {
    const l = k.legs.get('A'), a = k.where(y), b = G.legAt(l, k.now + .1), shut = g => k.L.shut?.until > k.now && (g === k.L.shut.coach || g === k.L.shut.coach - 1) || k.L.block[g]?.until > k.now; if ([3, 4].some(g => shut(g) && (a.z - G.gateZ(g)) * (b.z - G.gateZ(g)) <= 0)) { k.put('A', a.x, a.z); steer = k.now + .3; }
    k.wait(.1);
    for (; seen < k.all.length; seen++) { const m = k.all[seen].m; if (m.t !== 'tl') continue; if (m.ev === 'hic') { const q = k.L.ph === 'play' && k.by(m.seat); if (q && (room(q) === room(y) || D(q) < 14)) { tally.set(m.seat, (tally.get(m.seat) || 0) + 1); if (tally.get(m.seat) === 2) { res.two++; res.twoTicket += q.tk; } res.heard.push(k.now - t0); } } if (m.ev === 'pass') for (const q of k.riders) if (room(q) === m.coach) { tally.delete(q.seat); clear.delete(q.seat); } if (m.ev === 'valid') { clear.add(m.seat); tally.delete(m.seat); next = k.now + 1.5 + R(); } if (m.ev === 'caught') next = k.now + 2.5 + R(); }
    if (k.L.ph !== 'play') break; const q0 = k.by(k.L.ring ? k.L.ring.seat : pick), t = k.now - t0; if (k.L.ring && D(q0) > G.BREAK_D) { k.tl('A', 'off'); next = k.now + 1; }
    if (q0 && k.now >= steer) { steer = k.now + .25; const p = k.where(q0), d = D(q0), me = k.where(y), f = (d - .8) / d; if (d > 1.15) k.walk('A', { x: me.x + (p.x - me.x) * f, z: me.z + (p.z - me.z) * f }, d > 2 ? G.RUN : 2.2); else k.put('A', me.x, me.z); }
    if (k.L.ring || k.now < next) continue; next = k.now + .7 + .8 * R();
    const c = k.riders.filter(q => !q.caught && !clear.has(q.seat) && !(q.bu > k.now)).sort((a, b) => (tally.get(b.seat) || 0) - (tally.get(a.seat) || 0) || D(a) - D(b)), q = c[0], n = q ? tally.get(q.seat) || 0 : 0; if (!q) continue;
    if (q.seat !== pick) { pick = q.seat; steer = 0; continue; } if (D(q) > G.CHECK_D || t < G.HOLD || n < (style === 2 && t > 75 ? 1 : style)) continue;
    k.tl('A', 'check', { seat: q.seat, d: D(q) });
  }
  const s = k.L.sum; return { ...res, why: s.why, secs: s.stats.secs, catches: s.stats.catches, wrong: s.stats.wrong, first: res.heard[0] ?? 100, quiet: Math.max(...[0, ...res.heard, s.stats.secs].map((v, i, l) => i ? v - l[i - 1] : 0)) };
}
// A person who is safe or has a ticket and has nothing to do but hold doors. sharp: only when the TT is within 7 m of a door of their coach; else whenever the button is there, the door towards the TT
function holdDoors(seed, sharp) {
  const k = new Game({ seed, kind: 'pub' }), y = k.y('A'), R = mulberry(seed * 17), t0 = k.now; if (!y.tk) { const o = k.riders.find(q => q.tk); for (const f of ['tk', 'wt', 'had', 'hic']) [y[f], o[f]] = [o[f], y[f]]; } y.pass = false; let tries = 0, wait = 0, waits = 0, since = null;
  while (k.L.ph === 'play') { k.wait(.25); if (k.L.ph !== 'play' || y.caught) break; const free = y.bk === null || k.now >= E.view(k.st, pidOf('A'), k.now).tl.you.blockAt, z = k.where(k.tt).z, g = z > 0 ? 3 : 4; if (!free) wait += .25; else if (since === null) since = k.now + .4 + R() * .8; if (!free || k.now < since || sharp && Math.abs(z - G.gateZ(g)) > 7) continue; k.tl('A', 'block', { gate: g }); since = null; }
  const b = k.evs('blocked').filter(o => o.to === pidOf('A')).map(o => o.m), s = k.all.findLast(o => o.m.ev === 'sum').m.tl.sum; return { n: b.length, held: b.filter(m => m.tt).length, secs: s.stats.secs, wait, caught: s.stats.catches, wt: s.stats.wt };
}
const mid = (a, q = .5) => a.slice().sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * q))];
check('Ticketless: a door every 5 s for whoever is safe or has a ticket: how often, whether it holds the TT up, and what it does to the hunt', () => {
  return [false, true].map(sharp => { const r = []; for (let seed = 1; seed <= 400; seed++) r.push(holdDoors(seed, sharp)); const sum = f => r.reduce((n, x) => n + f(x), 0), often = sum(x => x.secs) / sum(x => x.n), up = sum(x => x.held) / sum(x => x.n); ok(often < 11 && up > .25, `a door every ${often} s, ${up} hold the TT up`); return `${sharp ? 'when the TT comes' : 'whenever they can'}: ${(sum(x => x.n) / r.length).toFixed(1)} doors a round, one every ${(sum(x => x.secs) / sum(x => x.n)).toFixed(0)} s, the TT held up by ${Math.round(100 * sum(x => x.held) / sum(x => x.n))}%, ${Math.round(100 * sum(x => x.caught) / sum(x => x.wt))}% caught, rounds of ${Math.round(sum(x => x.secs) / r.length)} s, waiting ${Math.round(100 * sum(x => x.wait) / sum(x => x.secs))}% of the time`; }).join('; ');
});
check('Ticketless: who held a door reads whether the TT stood before it; nobody else does; also when the round ends first', () => {
  const k = new Game({ people: 'ABCDE' }); k.deal(2, 3); k.put('D', 0, 0); k.put('A', 0, 13.5); const got = f => { const n = k.all.length; f(); return k.all.slice(n).filter(o => o.m.ev === 'blocked').map(o => [o.to, o.m]); }, m = (gate, tt) => [[pidOf('D'), { t: 'tl', ev: 'blocked', gate, held: tt ? 1 : 0, tt }]];
  eq(got(() => { k.tl('D', 'block', { gate: 3 }); k.wait(3.1); }), m(3, true), 'a person before the door'); eq(k.err('D', 'block', { gate: 3 }), 'early', '3 s are not 5'); k.wait(2); k.put('A', 0, 25); eq(got(() => { eq(k.err('D', 'block', { gate: 3 }), null, 'after 5 s'); k.wait(3.1); }), m(3, false), 'nobody came'); k.wait(2); eq(k.L.st.held, 1, 'counted');
  k.y('E').caught = true; k.put('E', 0, 0); eq(k.err('E', 'block', { gate: 4 }), null, 'the caught'); k.wait(5.1); eq(k.err('E', 'block', { gate: 4 }), 'early', 'they wait 10 s'); const n = k.all.length; k.tl('D', 'block', { gate: 3 }); k.tl('B', 'quit'); k.tl('C', 'quit'); const l = k.all.slice(n).map(o => o.m.ev); ok(l.includes('blocked') && l.indexOf('blocked') < l.indexOf('sum'), 'before the summary');
  let sim = 0; for (let seed = 1; seed <= 60; seed++) sim += holdDoors(seed, true).held; ok(sim > 50, `a simulated TT held up ${sim} times`); return `a simulated TT held up ${sim} times in 60 rounds`;
});
check('Ticketless: the last check is told before the summary, and is in it', () => {
  const go = f => { const k = new Game({ people: 'ABCDE' }); k.deal(2, 3); k.put('A', 0, 0); k.wait(10.1); f(k, seat => { k.put('ABCDE'[seat - 1], 0, 0); k.tl('A', 'check', { seat }); k.wait(6); }); while (k.L.ph === 'play') k.wait(1); return [k.all.filter(o => ['valid', 'caught', 'excuse', 'off', 'sum'].includes(o.m.ev)).map(o => o.m.ev).slice(-3), k.L.sum.check]; };
  eq(go((k, c) => { c(2); c(3); }), [['caught', 'excuse', 'sum'], { seat: 3, result: 'caught', ago: 4 }], 'a catch'); eq(go((k, c) => { c(4); c(5); }), [['valid', 'valid', 'sum'], { seat: 5, result: 'valid', ago: 0 }], 'a wrong one'); eq(go(() => {})[1], null, 'none');
  const late = go(k => { k.wait(k.L.until - k.now - .5); k.put('B', 0, 0); k.tl('A', 'check', { seat: 2 }); }); eq(late, [['caught', 'excuse', 'sum'], { seat: 2, result: 'caught', ago: 4 }], 'asked in the last second'); const ran = go(k => { k.put('B', 0, 0); k.tl('A', 'check', { seat: 2 }); k.put('B', 0, 9); k.tl('B', 'off'); }); eq([ran[1].seat, ran[1].result, ran[1].ago > 80], [2, 'off', true], 'they ran');
  let n = 0; for (let seed = 1; seed <= 200; seed++) { const k = new Game({ seed, kind: 'pub' }); while (k.L.ph === 'play') k.apply({ t: 'tick' }, Math.max(k.now, E.due(k.st))); const l = k.all.map(o => o.m).filter(m => ['valid', 'caught', 'off'].includes(m.ev)).at(-1), c = k.L.sum.check; eq(c && [c.seat, c.result], l ? [l.seat, l.ev] : null, `seed ${seed}`); n += !!l; const p = k.L.sum.excuses.map(x => x.pick); eq(new Set(p).size, p.length, `seed ${seed}: an excuse twice`); } return `${n} rounds with a check; no excuse twice in a round`;
});
check('Ticketless: who tipped reads at once that the TT has it, and when that rider gets away', () => {
  const k = new Game({ people: 'ABCDEFG' }); k.deal(2, 3, 6); k.put('A', 0, -30); const told = () => k.all.filter(o => ['tipped', 'tipend'].includes(o.m.ev)).map(o => [o.to.slice(-1), o.m.ev, o.m.seat, o.m.end ?? o.m.heard]); k.tl('D', 'tip', { seat: 2 }); k.tl('E', 'tip', { seat: 3 }); k.tl('G', 'tip', { seat: 6 }); k.tl('B', 'tip', { seat: 5 });
  eq(told(), [['D', 'tipped', 2, true], ['E', 'tipped', 3, true], ['G', 'tipped', 6, true], ['B', 'tipped', 5, true]], 'at once'); stampAll(k, 'B', 4, 3, 5); k.put('C', 0, 0); k.put('D', 0, 0); k.tl('D', 'pass', { seat: 3, d: 0 }); k.tl('E', 'quit'); k.tl('F', 'quit'); eq(told().slice(4), [['D', 'tipend', 2, 'safe'], ['E', 'tipend', 3, 'given'], ['G', 'tipend', 6, 'left']], 'nothing about somebody who had a ticket'); return JSON.stringify(told().slice(4));
});
check('Ticketless: a person who wears the cap begins alone: no simulated rider in their coach, no hiccup in the first 10 s, none for 14 s after a catch', () => {
  let n = 0, gap = Infinity; for (let seed = 1; seed <= 150; seed++) { const k = new Game({ seed, kind: 'pub' }); while (k.L.ph === 'play') k.apply({ t: 'tick' }, Math.max(k.now, E.due(k.st))); const z = [0, 24, -24][seed % 3]; k.put('A', 0, z); k.tl('A', 'again', { on: true }); ok(k.riders.every(q => G.playCoach(k.where(q).z) !== G.playCoach(z)), `seed ${seed}`); const t0 = k.now, a = k.all.length; k.wait(14); const h = k.all.slice(a).find(o => o.m.ev === 'hic' && !k.by(o.m.seat).tk); if (h) ok(h.at >= t0 + G.HIC_FIRST - .01, 'too soon'); const q = k.riders.find(q => !q.tk); if (!q || k.L.ring) continue; const p = k.where(q); k.put('A', p.x, p.z); if (k.err('A', 'check', { seat: q.seat, d: 0 })) continue; k.wait(1.5); if (!q.caught) continue; const c = k.evs('caught').at(-1).at, m = k.all.length, given = k.L.st?.passes; k.wait(20); const next = k.all.slice(m).find(o => o.m.ev === 'hic' && k.L.ph === 'play' && k.by(o.m.seat) && !k.by(o.m.seat).tk); if (next && k.L.st.passes === given /* who gives a ticket away has their own time */) { n++; gap = Math.min(gap, next.at - c); } }
  ok(gap >= G.HIC_HUSH[0] - .01, `a hiccup ${gap} s after a catch`); return `${n} hiccups after a catch, the soonest after ${gap.toFixed(1)} s`;
});
check('Ticketless: how long a round is for a person who wears the cap and follows the yellow button', () => {
  const N = 600, out = [0, 1, 2].map(style => { const r = []; for (let seed = 1; seed <= N; seed++) r.push(capRound(seed, style)); const S = r.map(x => x.secs), sum = f => r.reduce((n, x) => n + f(x), 0), why = {}; for (const x of r) why[x.why] = (why[x.why] || 0) + 1; return { style, median: mid(S), p10: mid(S, .1), p90: mid(S, .9), short: sum(x => x.secs < 25) / N, near: sum(x => x.near) / sum(x => x.wt), caught: sum(x => x.catches) / sum(x => x.wt), wrong: sum(x => x.wrong) / N, first: mid(r.map(x => x.first)), quiet: mid(r.map(x => x.quiet)), quiet90: mid(r.map(x => x.quiet), .9), two: sum(x => x.twoTicket) / sum(x => x.two), why }; });
  ok(out[1].median >= 45 && out[2].median <= 75 && out[1].short < .04 && out[2].short < .01, `${out.map(o => `${o.median} s, ${o.short} under 25 s`)}`); ok(out.every(o => o.near === 0 && o.first < 16 && o.two < .05), 'near, first or two'); /* two hiccups = no ticket: the interface says so */
  return out.map(o => `after ${o.style} hiccups: ${o.median.toFixed(0)} s (${o.p10.toFixed(0)}..${o.p90.toFixed(0)}), under 25 s ${(100 * o.short).toFixed(1)}%, ${Math.round(100 * o.near)}% of the ticketless begin within 12 m, first hiccup heard after ${o.first.toFixed(0)} s, longest quiet ${o.quiet.toFixed(0)} s (90%: ${o.quiet90.toFixed(0)}), ${Math.round(100 * o.caught)}% caught, ${o.wrong.toFixed(1)} wrong, a ticket after two hiccups in ${(100 * o.two).toFixed(1)}%, ${JSON.stringify(o.why)}`).join('; ');
});
check('Ticketless: whoever is safe or has a ticket holds a door as the caught do; nobody but they themselves is told who it was', () => {
  const k = new Game({ people: 'ABCDEFG', play: false }); k.tl('A', 'start'); for (const x of 'BCDE') k.tl(x, 'join', { on: true }); for (const x of 'FG') k.tl(x, 'join', { on: false }); k.deal(2, 3); k.put('A', 0, -30); stampAll(k, 'B', 4, 3, 5); const you = x => E.view(k.st, pidOf(x), k.now).tl.you; ok(k.y('B').safe, 'safe'); k.y('C').hic = null;
  eq([k.err('C', 'block', { gate: 3 }), you('C').blockAt, typeof you('B').blockAt, typeof you('D').blockAt], ['phase', null, 'number', 'number'], 'not without a ticket');
  const to = (a, x) => a.filter(o => o.to === '*' || o.to === pidOf(x) || Array.isArray(o.to) && o.to.includes(pidOf(x))).map(o => o.m).filter(m => m.ev !== 'you'), hold = (x, gate) => { const n = k.all.length; eq(k.err(x, 'block', { gate }), null, `${x} holds a door`); return k.all.slice(n); }; for (const x of 'BD') k.put(x, 0, 0);
  const b = hold('B', 3), bv = E.view(k.st, pidOf('A'), k.now).tl.block; eq(k.err('B', 'block', { gate: 3 }), 'early', 'every 10 s'); k.wait(10); const d = hold('D', 3), dv = E.view(k.st, pidOf('A'), k.now).tl.block, T = a => JSON.stringify(a).replace(/"until":[\d.]+/g, '"until":0'); for (const x of 'AFCE') { eq(to(b, x).map(m => [m.ev, m.seat, m.gate]), [['block', null, 3]], `${x} reads no name`); eq(T(to(b, x)), T(to(d, x)), 'the same bytes for a safe rider and a ticket holder'); } eq([T(bv), bv[3].seat], [T(dv), null], 'nor in the snapshot'); eq(to(b, 'B').at(-1).seat, 2, 'they know it themselves'); near(to(b, 'A')[0].until - b[0].at, G.BLOCK, .01, 'as long as ever');
  k.put('C', 0, 0); k.put('A', 0, 1); k.wait(1); k.tl('A', 'check', { seat: 3 }); k.wait(6); if (k.L.ph === 'play') { const c = hold('C', 4); eq(to(c, 'A').map(m => m.seat), [3], 'the caught are named, as before'); }
  let n = 0, named = 0; for (let seed = 1; seed <= 200; seed++) { const k = new Game({ seed, kind: 'pub' }), was = new Set(); while (k.L.ph === 'play') { const at = k.all.length; k.apply({ t: 'tick' }, Math.max(k.now, E.due(k.st))); for (const { m } of k.all.slice(at)) { if (m.ev === 'caught') was.add(m.seat); if (m.ev === 'block') { n++; if (m.seat !== null) { named++; ok(was.has(m.seat), `seed ${seed}: named, not caught`); } } } } } ok(n - named > 20, 'simulated riders do it too, else a door without a name would mean a person'); return `simulated riders: ${n} doors in 200 rounds, ${n - named} without a name`;
});
check('Ticketless: who tipped is told when that rider is caught, and nobody else', () => {
  const k = new Game({ people: 'ABCDE' }); k.deal(2, 3); k.wait(10.1); k.tl('D', 'tip', { seat: 2 }); k.tl('E', 'tip', { seat: 3 }); k.wait(20); const n = k.all.length; k.tl('A', 'check', { seat: 2 }); k.wait(1.5); eq(k.all.slice(n).filter(o => o.m.ev === 'paid').map(o => [o.to, o.m]), [[pidOf('D'), { t: 'tl', ev: 'paid', seat: 2, n: 5 }]], 'told at once'); return 'paid { seat, n: 5 }';
});
check('Ticketless: the summary says why the round is over and who ended it', () => {
  const go = f => { const k = new Game({ people: 'ABCDE' }); k.deal(2, 3); k.put('A', 0, 0); k.wait(10.1); f(k, (...seats) => { for (const seat of seats) { k.put('ABCDE'[seat - 1], 0, 0); k.tl('A', 'check', { seat }); k.wait(6); } }); for (let i = 0; i < 100 && k.L.ph === 'play'; i++) k.wait(1); return [k.L.sum.why, k.L.sum.by]; }, all3 = (k, x) => stampAll(k, x, 4, 3, 5);
  eq(go((k, c) => c(2, 3)), ['caught', { seat: 3, how: 'caught' }], 'all caught'); eq(go((k, c) => c(4, 5)), ['checks', null], 'two wrong checks'); eq(go(() => {}), ['time', null], 'time'); eq(go(k => { all3(k, 'B'); all3(k, 'C'); }), ['safe', { seat: 3, how: 'stamps' }], 'all safe'); eq(go((k, c) => { c(2); all3(k, 'C'); }), ['none', { seat: 3, how: 'stamps' }], 'one caught, one safe');
  eq(go((k, c) => { all3(k, 'D'); c(2); k.put('D', 0, 0); k.put('C', 0, 0); k.tl('D', 'pass', { seat: 3, d: 0 }); }), ['none', { seat: 4, how: 'pass' }], 'a ticket given away by somebody with three stamps: both are safe, nobody is left'); eq(go(k => { k.tl('B', 'quit'); k.tl('C', 'quit'); }), ['left', { seat: 3, how: 'left' }], 'they have gone'); return 'caught, safe, none, checks, time, left; by: caught, stamps, pass, left';
});
check('Ticketless: a simulated TT never goes through a door while somebody holds it', () => {
  let n = 0, held = 0, ahead = 0; for (let seed = 1; seed <= 500; seed++) { const k = new Game({ seed, kind: 'pub' }), y = k.y('A'); k.wait(5); if (k.L.ph !== 'play') continue; y.caught = true; y.hic = null; y.goal = null;
    while (k.L.ph === 'play') { const z = k.where(k.tt).z, l = k.tt.leg, g = [3, 4].find(g => (G.gateZ(g) - z) * (G.gateZ(g) - l.z) < 0 && Math.abs(G.gateZ(g) - z) < 6); if (!g || y.bk !== null && k.now < y.bk + 10) { k.wait(.1); continue; } const side = Math.sign(z - G.gateZ(g)), d = Math.hypot(l.x - l.x0, l.z - l.z0), w = Math.min(1, l.v * (k.now - l.at) / d); if (Math.sign(l.z0 + (l.z - l.z0) * w - G.gateZ(g)) !== side) ahead++; k.put('A', 0, G.gateZ(g) - side * 2); eq(k.err('A', 'block', { gate: g }), null, 'held'); n++; const until = k.L.block[g].until; while (k.L.ph === 'play' && k.now < until - .06) { k.wait(.05); if (k.L.ph !== 'play') break; ok(Math.sign(k.where(k.tt).z - G.gateZ(g)) === side, `seed ${seed}: through door ${g}, ${(until - k.now).toFixed(1)} s before it opens`); } held++; } }
  ok(n > 200, `${n} doors`); return `${n} doors held before a TT on the way through, none passed; in ${ahead} the figure on a page without furniture in the way is already through`;
});
check('Ticketless: a real and a fake hiccup are the same bytes for everybody else', () => {
  const k = new Game({ people: 'ABCDE' }); k.deal(2, 3); const n = k.all.length; k.tl('D', 'hic'); const fake = k.all.slice(n); eq(k.err('D', 'hic'), 'spent', 'only one'); eq(k.err('B', 'hic'), 'phase', 'none for a W.T.');
  k.y('B').hic = ms3(k.now + 1); const m = k.all.length; k.wait(1.001); const real = k.all.slice(m), pub = (a, x) => JSON.stringify(a.filter(o => o.to !== pidOf(x)).map(o => [o.to, o.m])).replaceAll(`"seat":${k.seat(x)}`, '"seat":0');
  eq(real.map(o => o.m), [{ t: 'tl', ev: 'hic', seat: 2 }], 'the real one'); eq(pub(fake, 'D'), pub(real, 'B'), 'bytes'); return pub(real, 'B');
});
check('Ticketless: what the TT\'s page says it sees counts; without that word the estimate does', () => {
  const st = (slack, d, z = 14) => { const k = new Game({ people: 'ABCDE' }); k.deal(2, 3); k.wait(10.1); const at = { [k.tt.pid]: { x: 0, z: 0, slack: 0 }, [k.y('B').pid]: { x: 0, z, slack } }; return E.apply(k.st, { t: 'tl', pid: k.tt.pid, do: 'check', seat: 2, ...d === undefined ? {} : { d } }, k.now, at).some(o => o.m.ev === 'ring'); };
  eq([st(9.6, 2), st(9.6, undefined), st(9.6, 5), st(9.6, 'x'), st(9.6, -1), st(9.6, NaN), st(5, 2), st(0, 2), st(99, 2, 30), st(-5, 2, 5), st('x', 2)], [true, false, false, false, false, false, true, true, true, true, true], 'distance 14 m by the estimate');
});
check('Ticketless: the check: distance, ring, off, bolt, valid, caught with an excuse, tips, blocked and shut doors, stamps', () => {
  const k = new Game({ people: 'ABCDE' }); k.deal(2, 3); eq([k.tt.checks, k.tt.whistles], [2, 2], 'four riders'); eq(k.err('A', 'check', { seat: 4 }), 'early', 'the first 10 s'); eq(k.err('B', 'start'), 'playing', 'one round at a time'); eq(k.err('A', 'stamp', { coach: 4 }), 'phase', 'the TT stamps nothing');
  k.put('B', 0, 30); k.wait(10.1); eq(k.err('A', 'check', { seat: 2 }), 'far', 'far away'); eq(k.err('A', 'check', { seat: 1 }), 'seat', 'itself'); eq(k.err('A', 'check', { seat: 'x' }), 'seat', 'junk');
  k.put('B', 0, 3); k.tl('A', 'check', { seat: 2 }); eq(k.err('A', 'check', { seat: 3 }), 'busy', 'one ring'); eq(k.err('B', 'off'), 'far', 'still beside the TT'); k.put('B', 0, 7); k.tl('B', 'off'); eq(k.last('A', 'tl'), { t: 'tl', ev: 'off', seat: 2, why: 'ran' }, 'ran'); eq(k.tt.checks, 2, 'no check spent');
  k.put('B', 0, 3); k.tl('A', 'check', { seat: 2 }); k.tl('B', 'bolt'); ok(k.evs('off').at(-1).m.why === 'bolt', 'a bolt breaks it'); eq(k.err('A', 'check', { seat: 2 }), 'early', 'no check on a bolt'); eq(k.err('B', 'bolt'), 'spent', 'once'); k.wait(3.1);
  k.tl('D', 'tip', { seat: 2 }); eq(k.last('A', 'tl').you.tips, [{ coach: 4, seat: 2 }], 'the TT hears where from'); eq(k.err('D', 'tip', { seat: 3 }), 'spent', 'one tip');
  k.tl('A', 'check', { seat: 2 }); const t = k.now; k.wait(1.5); near(k.evs('caught')[0].at - t, 1.45, .001, 'the ring'); ok(k.y('B').ex && k.last('B', 'tl').you.excuses.ids.length === 3, 'three excuses'); eq(k.last('C', 'tl').you.wt, [3], 'the riders see who is left'); eq(k.err('B', 'excuse', { pick: 'x' }), 'pick', 'one of them'); const id = k.y('B').ex.ids[1]; k.tl('B', 'excuse', { pick: id }); eq(k.evs('excuse')[0].m, { t: 'tl', ev: 'excuse', seat: 2, pick: id }, 'for all');
  k.tl('B', 'block', { gate: 3 }); eq(k.evs('block')[0].m.gate, 3, 'blocked'); eq(k.err('B', 'block', { gate: 4 }), 'early', 'every 10 s'); k.tl('A', 'whistle', { coach: 4 }); eq(k.err('A', 'whistle', { coach: 4 }), 'busy', 'one at a time');
  k.put('E', G.STAMPS[4].x, G.STAMPS[4].z); eq(k.err('E', 'stamp', { coach: 3 }), 'far', 'the wrong machine'); k.tl('E', 'stamp', { coach: 4 }); eq(k.last('A', 'tl'), { t: 'tl', ev: 'flash', coach: 4 }, 'the TT sees the coach only'); eq(k.err('E', 'stamp', { coach: 4 }), 'spent', 'not twice');
  for (const c of [4, 3, 5]) { k.put('C', G.STAMPS[c].x, G.STAMPS[c].z); k.wait(4); k.tl('C', 'stamp', { coach: c }); } const s = k.L.sum; eq(s.why, 'none', 'nobody is left'); eq(s.fates, [{ seat: 2, fate: 'caught', stamps: 0, bolt: true }, { seat: 3, fate: 'safe', stamps: 3, bolt: false }], 'fates'); eq(s.tips, [{ from: 4, to: 2, kind: 'informer', end: 'caught', secs: 1 }], 'the tip');
  eq(s.pay.map(p => [p.seat, p.parts, p.total]), [[1, { catch: 10 }, 10], [2, { team: 10 }, 10], [3, { stamp: 6, team: 10 }, 16], [4, { samosa: 5 }, 5], [5, { stamp: 2, team: 10 }, 12]], 'pay'); eq([s.next, s.last, k.L.of], [2, false, 5], 'the cap goes on');
  // a wrong check on an empty wallet
  const q = new Game({ people: 'ABCDE', seed: 3 }); q.deal(2, 3); q.P('A').w = 1; q.wait(10.5); for (const seat of [4, 5]) { q.tl('A', 'check', { seat }); q.wait(1.5); } eq([q.L.ph, q.L.sum.why, q.L.sum.pay[0].parts, q.L.sum.pay[0].total, q.wallet('A')], ['sum', 'checks', { wrong: -4 }, -1, 0], 'never below zero');
  return 'all as the rules say';
});
check('Ticketless: who may start, join, and the numbers for 2 and 3 riders', () => {
  const pub = new Game({ people: 'AB', kind: 'pub', play: false }); eq(pub.err('A', 'start'), 'shared', 'not in company in a public coach'); const solo = new Game({ kind: 'pub' }); eq([solo.L.ph, solo.tt.pid, solo.riders.length, solo.L.of], ['play', null, 4, 2], 'alone: at once, a simulated TT hunts'); solo.join('B'); eq(solo.err('B', 'join', { on: true }), 'phase', 'later'); solo.tl('A', 'quit'); eq([solo.L, errs(solo, 'A')], [null, []], 'the only player leaves');
  const late = new Game({ play: false, at: E.scheduleOf(DEP_N).arr - DEP_N - 129 }); eq(late.err('A', 'start'), 'late', 'too close to the arrival');
  const k = new Game({ people: 'ABCDEFGH', play: false }); k.tl('A', 'start'); eq(k.L.ph, 'join', 'asks'); k.tl('B', 'join', { on: true }); k.wait(8.01); eq([k.L, errs(k, 'A')], [null, ['few']], 'one rider and no simulated ones');
  k.tl('A', 'start'); for (const x of 'BC') k.tl(x, 'join', { on: true }); k.wait(8.01); eq([k.riders.length, k.tt.checks, k.riders.filter(y => !y.tk).length], [2, 1, 1], '2 riders'); eq(E.view(k.st, pidOf('H'), k.now).tl.you, null, 'a spectator'); k.tl('A', 'quit'); eq([k.L.ph, k.L.sum.why], ['sum', 'left'], 'no other TT'); k.wait(31); eq(k.L, null, 'nobody said again');
  k.tl('A', 'start'); for (const x of 'BCD') k.tl(x, 'join', { on: true }); k.wait(8.01); eq([k.riders.length, k.tt.checks, k.riders.filter(y => !y.tk).length], [3, 2, 1], '3 riders'); eq(k.err('B', 'call', { line: 'help' }), 'what', 'kept for later');
  return 'shared, late, few, spectators, 2 and 3 riders';
});
// The same with the estimate the hosts keep (coaches.js): people say where they go (`mv`), as the page does, and nothing else is known about them
class Floor extends Game {
  constructor({ quiet = '', ...o } = {}) { super({ ...o, play: false }); this.tr = new Map(); this.pl = t => Object.fromEntries([...this.tr].map(([x, r]) => [pidOf(x), T.placeAt(r, t)])); for (const x of this.names) if (!quiet.includes(x)) this.mv(x, 0, 0); this.tl(this.names[0], 'start'); for (const x of this.names.slice(1)) this.tl(x, 'join', { on: true }); }
  mv(x, px, z, a = 'stand') { this.tr.set(x, T.track(this.tr.get(x) || null, { x: px, z, a }, this.now)); return this; }
  z(x) { return T.spotAt(this.tr.get(x), this.now).z; }
}
check('Ticketless: an honest page is never too far away: a door whose coach still loads, taps at a shut door, a bolt, a new round, a reload, a figure that is behind', () => {
  // the TT taps at the next coach and stands before the door (after a reload its model is still on its way): the page says nothing more, the estimate walks on to 28 m
  for (const wait of [1, 3, 6, 9, 20]) { const k = new Floor({ people: 'ABCDE' }); k.deal(2, 3); k.wait(9); k.mv('A', 0, 9); k.mv('B', 0, 10); k.wait(2); k.mv('A', 0, 28, 'run'); k.wait(wait); eq(k.err('A', 'check', { seat: 2, d: 2 }), null, `at a door for ${wait} s, the estimate at ${k.z('A')} m`); k.wait(1.5); ok(k.y('B').caught, 'and nobody gets away by the estimate'); }
  // the thumb leaves the stick and taps "Go and stamp" before the next picture: the page says `run` to the machine and, a frame later, `stand` for the stick. The figure goes on
  for (const z of [-15, -4, 6, 11]) for (const late of [.016, .1, .2, .4]) { const k = new Floor({ people: 'ABCDE' }), m = G.STAMPS[5]; k.deal(2, 3); k.mv('B', 0, z + .6, 'run'); k.wait(.28); k.mv('B', 0, z, 'run'); k.wait(.1); k.mv('B', m.x, m.z, 'run'); k.wait(late); k.mv('B', 0, z); if (late < .25) ok(Math.abs(k.z('B') - z) < 2.7 && k.tr.get('B').tz === m.z, 'the way stays'); k.wait(Math.hypot(m.x, m.z - z) / 3.2 + 3); eq(k.err('B', 'stamp', { coach: 5 }), null, `from ${z}, stand ${late} s after the tap`); }
  { const k = new Floor({ people: 'ABCDE' }); k.deal(2, 3); k.mv('B', 0, 13.8, 'run'); k.wait(.02); k.mv('B', 0, 13.8); ok(k.tr.get('B').v === 0, 'who stands before a door stands'); k.mv('C', 0, 10); k.wait(4.5); eq(k.err('C', 'stamp', { coach: 5 }), 'far', '37 m in the time are too far'); }
  // the whistle has shut the door before the TT, who taps on and on at a place behind it: a check on this side is not one through the door
  { const k = new Floor({ people: 'ABCDE' }); k.deal(2, 3); k.wait(10.1); k.mv('A', 0, 11).mv('B', 0, 9); k.tl('A', 'whistle', { coach: 4 }); for (let i = 0; i < 8; i++) { k.mv('A', 0, 28, 'run'); k.wait(.5); } eq(k.err('A', 'check', { seat: 2, d: 2 }), null, `tapping at a shut door, the estimate at ${k.z('A')} m`); }
  // the TT breaks the ring when their page sees them apart, wherever the estimate is; the runner too
  for (const x of 'AB') { const k = new Floor({ people: 'ABCDE' }); k.deal(2, 3); k.wait(10.1); k.mv('A', 0, 2, 'run').mv('B', 0, 3, 'run'); k.tl('A', 'check', { seat: 2, d: 1 }); k.wait(.8); eq([k.err(x, 'off'), k.L.ring], [null, null], `${x} says that they are apart`); }
  // a tap at a far place, then a bolt all the way: the page stands at the machine long before the estimate, and says so
  for (const v of [3.2, 4.4]) { const q = new Floor({ people: 'ABCDE' }), m = G.STAMPS[3], far = v > 4 ? -8 : 5; q.wait(4); q.mv('B', 0, far); q.wait(4); q.mv('B', m.x, m.z, 'run'); q.tl('B', 'bolt'); const d = Math.hypot(m.x, m.z - far), run = Math.min(d / (v * 2), G.BOLT); q.wait(run + (d - run * v * 2) / v); eq(q.err('B', 'stamp', { coach: 3 }), null, `a stamp after ${d.toFixed(0)} m at ${v} m/s with a bolt`); }
  // the round begins while you are at the other end of the train: the page puts you at the door of the Adda; a page that is loaded again does the same
  const r = new Floor({ people: 'ABCDE', quiet: 'B' }); r.tr.set('B', T.track(null, { x: 0, z: 104, a: 'stand' }, r.now)); r.wait(.4); r.mv('B', 0, 9); eq(r.z('B'), 9, 'put into the Adda at once'); r.mv('B', -1.9, 8.15, 'walk'); r.wait(G.STAMP_SEC); eq(r.err('B', 'stamp', { coach: 4 }), null, 'and the machine there takes them');
  const g = new Floor({ people: 'ABCDE' }); g.wait(10.1); g.mv('A', 0, 35); g.wait(1); g.gone('A'); g.tr.delete('A'); g.wait(3); g.join('A'); eq(g.err('A', 'check', { seat: 2, d: 1 }), 'far', 'not a word yet'); g.mv('A', 0, 1); eq([g.z('A'), g.err('A', 'check', { seat: 2, d: 1 })], [1, null], 'after a reload'); return 'never far';
});
check('Ticketless: nobody does anything from a place that nobody knows, but others can still find them', () => {
  const k = new Floor({ people: 'ABCDE', quiet: 'AB' }); k.deal(2, 3); k.wait(10.1); eq([k.err('A', 'check', { seat: 3 }), k.err('B', 'stamp', { coach: 4 })], ['far', 'far'], 'check, stamp'); k.deal(3, 4); eq(k.err('B', 'pass', { seat: 3, d: 1 }), 'far', 'pass'); k.deal(2, 3); k.mv('A', 0, 0); eq([k.err('A', 'check', { seat: 2 }), k.err('B', 'off')], [null, 'far'], 'B can be checked, and does not run by saying so'); k.wait(1.5); ok(k.y('B').caught, 'caught');
  k.mv('B', 0, 1); const m = G.STAMPS[4]; k.mv('B', m.x, m.z); eq(k.err('B', 'stamp', { coach: 4 }), null, 'one word is enough'); return 'far, until the page has said a word';
});
check('Ticketless: no check through a door that is shut for the TT; who may be on either side gets the benefit of the doubt', () => {
  const z = G.gateZ(3), go = how => { const k = new Floor({ people: 'ABCDE' }); k.deal(2, 3); k.wait(10.1); k.mv('A', 0, z - 1.2).mv('B', 0, z + 1.2).mv('C', 0, z + 1.2); if (how === 'whistle') k.tl('A', 'whistle', { coach: 4 }); else if (how === 'block') { k.y('C').caught = true; eq(k.err('C', 'block', { gate: 3 }), null, 'C holds the door'); } return k; };
  eq(go('open').err('A', 'check', { seat: 2, d: 2.4 }), null, 'an open door'); for (const how of ['whistle', 'block']) { const k = go(how); eq(k.err('A', 'check', { seat: 2, d: 2.4 }), 'shut', how); k.wait(how === 'block' ? 3.1 : 6.1); eq(k.err('A', 'check', { seat: 2, d: 2.4 }), null, 'open again'); }
  const s = go('whistle'); s.mv('B', 0, z - .4); eq(s.err('A', 'check', { seat: 2 }), null, 'this side'); const b = go('whistle'); b.mv('B', 0, z + .4); eq(b.err('A', 'check', { seat: 2 }), null, 'in the doorway'); return 'whistle and block';
});
check('Ticketless: the TT cannot take a check back while standing beside the rider; whoever is really apart can', () => {
  const k = new Floor({ people: 'ABCDE' }); k.deal(2, 3); k.wait(10.1); k.tl('A', 'check', { seat: 2 }); eq(k.err('A', 'off'), 'far', 'beside them'); ok(k.L.ring, 'the ring goes on'); k.mv('B', 0, 4); k.tl('A', 'off'); eq([k.L.ring, k.tt.checks], [null, 2], 'ran'); return 'far';
});
check('Ticketless: a page loaded again during the summary finds it there, with the answer and the job; 10 s', () => {
  const go = (people, inn) => { const k = new Game({ people, play: false }); k.do('A', { t: 'hand', role: 'driver' }); k.tl('A', 'start'); for (const x of people.slice(1)) k.tl(x, 'join', { on: inn.includes(x) }); for (let i = 0; i < 300 && k.L.ph === 'play'; i++) k.wait(.5); eq(k.L.ph, 'sum', 'the summary'); return k; };
  const k = go('AB', ''); k.gone('A'); k.wait(1.5); k.join('A'); eq([k.L && k.L.ph, !!(k.last('A', 'welcome').tl || {}).sum], ['sum', true], 'still there with a spectator aboard'); k.tl('A', 'again', { on: false }); eq([k.L, k.role('driver')], [null, 'A'], 'and the job comes back');
  const g = go('AB', ''); g.gone('A'); g.wait(9.9); ok(g.L, 'waits'); g.wait(.2); eq(g.L, null, 'and no longer');
  const t = go('ABC', 'BC'); t.tl('B', 'again', { on: true }); t.gone('B'); for (const x of 'AC') t.tl(x, 'again', { on: true }); eq(t.L.ph, 'sum', 'they wait for B'); t.wait(1); t.join('B'); eq([t.L.ph, !!t.y('B')], ['play', true], 'B had said yes');
  const e = new Game({ people: 'AB', play: false }); e.tl('A', 'start'); e.tl('B', 'join', { on: false }); while (e.L.ph === 'play' && e.L.until - e.now > 1) e.wait(.5); if (e.L.ph === 'play') { e.gone('A'); e.wait(2); e.join('A'); eq(e.L && e.L.ph, 'sum', 'also when the round ends in the meantime'); } return `${G.AWAY} s`;
});
check('Ticketless: people come and go: 20 s away, the TT leaves, a newcomer and a simulated player\'s seat', () => {
  const k = new Game({ people: 'AB' }); eq([k.tt.pid, k.riders.length], [pidOf('A'), 4], 'A hunts B and three simulated'); k.gone('B'); k.wait(19); ok(k.y('B'), 'waits'); k.join('B'); const w = k.last('B', 'welcome').tl; eq([w.ph, w.you.role, w.you.ticket], ['play', 'rider', k.y('B').tk], 'back in the round'); k.wait(3); ok(k.y('B'), 'still in');
  const sims = k.riders.filter(y => !y.pid).map(y => y.seat); for (const x of 'CDE') { k.join(x); } ok(['C', 'D', 'E'].every(x => !sims.includes(k.seat(x))), 'newcomers take other seats first'); eq(k.last('C', 'welcome').tl.you, null, 'and watch');
  k.join('F'); ok(sims.includes(k.seat('F')) && k.evs('left').at(-1).m.seat === k.seat('F'), 'the last seats: that simulated rider leaves the round'); eq(k.L.Y.find(y => y.seat === k.seat('F')).out, true, 'out');
  k.gone('C'); const seatA = k.seat('A'); k.gone('A'); k.wait(20.01); ok(k.L && k.L.ph === 'play' && !k.tt.pid && k.tt.seat === seatA, 'a simulated TT in the empty seat'); eq(k.evs('tt').at(-1).m.tt, seatA, 'told'); k.join('A'); ok(k.seat('A') !== seatA || !k.L || k.tt.seat !== seatA, 'the way back does not meet it'); eq(k.last('A', 'welcome').tl.you, null, 'A watches');
  let sum = 0; while (k.L && k.L.ph === 'play' && sum++ < 500) k.apply({ t: 'tick' }, E.due(k.st)); ok(k.L.ph === 'sum', 'and the round reaches its end');
  // nobody aboard for a while: caught up in one go
  const z = new Game({ people: 'AB' }); z.gone('A'); z.gone('B'); eq(E.due(z.st), Infinity, 'no wake-ups'); z.now += 600; z.join('A'); eq([z.L, z.last('A', 'welcome').tl], [null, null], 'over'); return 'reconnect, newcomers, eviction, a new TT, an empty coach';
});
check('Ticketless: shifts, offers, calls and hidden tickets wait, and the role comes back', () => {
  for (const role of ['driver', 'tt', 'pantry']) {
    const k = new Game({ people: 'ABCDE', play: false, at: 100 }); k.busy('A', 'B'); k.do('A', { t: 'hand', role }); eq(k.role(role), 'A', role); k.wait(20); const left = k.st.R[role].ends - k.now, sh = k.P('A').sh; k.tl('A', 'start'); for (const x of 'BCDE') k.tl(x, 'join', { on: true });
    eq(k.role(role), null, 'simulated staff'); eq(k.st.calls.filter(c => c.pid).length, 0, 'no open calls'); ok(k.st.P.every(p => !p.tk), 'no hidden tickets'); eq(k.do('A', { t: 'hand', role: 'driver' })[0].code, 'playing', 'no hand'); eq(k.do('B', { t: 'accept' })[0].code, 'playing', 'no role');
    let n = 0; while (k.L && n++ < 900) k.apply({ t: 'tick' }, E.due(k.st)); ok(!k.L, 'over'); eq(k.role(role), 'A', 'the role is back'); near(k.st.R[role].ends - k.now, Math.max(30, left), .01, 'with the rest of the shift'); eq(k.P('A').sh, sh, 'no new shift');
    ok(k.st.P.some(p => p.tk) || role !== 'tt', 'a TT has passengers again');
  }
  // somebody who does not play takes it over meanwhile: then the first in line
  const k = new Game({ people: 'ABCDEF', play: false, at: 100 }); k.busy('F'); k.do('A', { t: 'hand', role: 'pantry' }); k.do('F', { t: 'hand', role: 'pantry' }); k.tl('A', 'start'); for (const x of 'BCDE') k.tl(x, 'join', { on: true }); k.tl('F', 'join', { on: false }); eq(k.st.R.pantry.offer.pid, pidOf('F'), 'offered to the next'); k.do('F', { t: 'accept' });
  let n = 0; while (k.L && n++ < 900) { k.apply({ t: 'tick' }, E.due(k.st)); k.work(); } eq([k.role('pantry'), k.st.R.pantry.q[0].pid], ['F', pidOf('A')], 'A is first in line');
  // a whole round over an arrival, and the end of the trip in the summary
  const tr = E.scheduleOf(DEP_N), v = new Game({ people: 'ABCDE', at: tr.stops[1].arr - DEP_N - 40 }), seen = v.all.length; v.wait(60); ok(v.all.slice(seen).some(o => o.m.t === 'stamp') && v.L.id === 1, 'the train stops, the round goes on'); ok(!v.all.slice(seen).some(o => o.m.t === 'call'), 'no calls for players');
  const e = new Game({ people: 'ABCDE', at: tr.arr - DEP_N - 131 }); e.wait(110); eq(e.L.ph, 'sum', 'in the summary'); for (const x of 'ABCDE') e.tl(x, 'again', { on: true }); eq([e.L, errs(e, 'A').at(-1)], [null, 'late'], 'no time for another'); e.wait(30); ok(e.got('A', 'end').length === 1 && !e.st.tl, 'the trip ends as ever');
  return 'all three roles, a role taken over, an arrival in the middle, the end of the trip';
});
// ------------------------------------------------------------------------------------------------ Chain pulling
class Chain extends Game {
  constructor(o = {}) { super({ ...o, play: false }); if (o.play === false) return; const l = this.names; this.cp(l[0], 'start'); for (const x of l.slice(1)) this.cp(x, 'join', { on: true }); }
  get C() { return this.st.cp; }
  cp(x, what, more) { return this.do(x, { t: 'cp', do: what, ...more }); }
  no(x, what, more) { const e = this.cp(x, what, more).find(m => m.t === 'err'); return e ? e.code : null; }
  you(x) { return E.view(this.st, pidOf(x), this.now).cp?.you; }
  who(x) { return this.C.Y.find(y => y.pid === pidOf(x)); }
  get pu() { return this.C.Y.find(y => y.pu); }
  make(x) { for (const y of this.C.Y) y.pu = y.pid === pidOf(x); return this; } // who pulls, for scenarios
  pull(x, coach = 4) { this.put(x, K.CHAINS[coach].sx, K.CHAINS[coach].sz); if (this.now < this.C.at + K.CALM) this.go(this.C.at + K.CALM - this.dep); this.cp(x, 'pull', { coach }); return this; }
  ask() { this.go(this.C.at + K.HUSH - this.dep); return this; }
  told(type) { return this.all.filter(o => o.m.t === 'cp' && (!type || o.m.ev === type)); }
}
check('Chain pulling: what one can conclude, and who is caught', () => {
  const o = { me: 1, others: [2, 3, 4, 5], mates: [2, 3], says: [] };
  eq(suspicion({ ...o, ours: true }), { 2: .5, 3: .5, 4: 0, 5: 0 }, 'pulled here: one of those who were here'); eq(suspicion({ ...o, ours: false }), { 2: 0, 3: 0, 4: .5, 5: .5 }, 'not here: none of them'); eq(suspicion({ ...o, ours: true, mates: [] }), { 2: .25, 3: .25, 4: .25, 5: .25 }, 'nothing fits: everybody');
  const w = suspicion({ ...o, ours: false, says: [{ from: 2, to: 4, kind: 'vouch' }, { from: 2, to: 4, kind: 'vouch' }] }); near(w[4], .3 / 1.3, 1e-9, 'a word counts once'); ok(suspicion({ ...o, ours: false, says: [{ from: 5, to: 1, kind: 'blame' }] })[5] > .6, 'whoever blames me looks bad');
  eq([[], [[2, 1]], [[2, 1], [3, 2]], [[2, 1], [3, 1], [4, 2]], [[2, 0]]].map(l => isCaught(1, l.map(([from, to]) => ({ from, to })))), [false, true, false, true, false], 'more fingers than anybody else; a tie lets them go');
});
check('Chain pulling: the secret: only the holder reads it, the stop does not say where, each knows who was with them', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const k = new Chain({ people: 'ABCD', seed }); eq([k.C.ph, k.C.n, k.C.of, k.C.Y.length], ['ride', 1, 5, 6], 'the first round'); eq('ABCD'.split('').filter(x => k.you(x).role === 'puller').length, 1, 'one of the people pulls'); const x = 'ABCD'.split('').find(x => k.you(x).role === 'puller');
    for (const [q, z] of [['A', 0], ['B', 0], ['C', 25], ['D', -25]]) k.put(q, 0, z); const coach = 3 + seed % 3; k.pull(x, coach); eq(k.C.ph, 'stop', 'the train stops');
    const pub = k.told('stop').at(-1).m, js = JSON.stringify(pub); ok(!/coach|pu\b|puller|pull|seen/.test(js), 'the stop tells everybody ' + js); for (const q of 'ABCD') if (q !== x) { const s = k.you(q).seen, c = T.coachOf(k.where(k.who(q)).z); eq([s.coach, s.here], [c, c === coach], 'where I was'); ok(s.mates.every(n => { const y = k.C.Y.find(y => y.seat === n); return y.co === c; }), 'who was with me'); }
  }
});
check('Chain pulling: swapping the roles of two friends changes nothing for anybody else before the pull', () => {
  let n = 0; for (let seed = 1; seed <= 40; seed++) {
    const k = new Chain({ people: 'ABCDE', seed }), st = JSON.parse(JSON.stringify(k.st)), a = k.pu, b = k.C.Y.find(y => y.pid && !y.pu), third = 'ABCDE'.split('').map(pidOf).filter(p => p !== a.pid && p !== b.pid); st.cp.Y.find(y => y.pid === a.pid).pu = false; st.cp.Y.find(y => y.pid === b.pid).pu = true;
    for (let t = k.now; t < k.C.until - .1 && k.C.ph === 'ride'; t += .5) { const f = l => l.filter(o => o.to === '*' || third.includes(o.to)); eq(f(E.apply(st, { t: 'tick' }, t)), f(E.apply(k.st, { t: 'tick' }, t)), `seed ${seed}`); for (const p of third) eq(E.view(st, p, t).cp, E.view(k.st, p, t).cp, 'their snapshot'); n++; }
  } return `${n} moments`;
});
check('Chain pulling: the pull: only the puller, not too soon, only at a handle; the pass, once and among friends', () => {
  const k = new Chain({ people: 'ABC' }).make('B'); eq([k.no('A', 'pull', { coach: 4 }), k.no('B', 'pull', { coach: 4 }), k.no('B', 'pull', { coach: 7 }), k.no('B', 'point', { seat: 1 }), k.no('B', 'dance')], ['phase', 'early', 'pick', 'phase', 'what'], 'refused'); k.wait(6.5); k.put('B', 0, 12); eq(k.no('B', 'pull', { coach: 4 }), 'far', 'too far');
  eq(k.you('B').pass, true, 'may pass'); const n = k.all.length; k.cp('B', 'pass'); eq([k.you('B').role, k.pu.pid !== pidOf('B'), k.all.slice(n).every(o => o.to !== '*')], ['rider', true, true], 'passed, and nobody else reads it'); const x = k.pu.pid.slice(9); eq([k.you(x).pass, k.no(x, 'pass')], [false, 'spent'], 'once a match'); k.pull(x, 4); eq(k.C.ph, 'stop', 'pulled');
  eq(k.no('A', 'point', { seat: 2 }), 'early', 'nobody speaks in the hush'); k.ask(); eq([k.no('A', 'point', { seat: 1 }), k.no('A', 'say', { seat: 2, kind: 'x' }), k.no('A', 'say', { seat: 2, kind: 'vouch' })], ['seat', 'pick', null], 'the questions'); k.cp('A', 'say', { seat: 3, kind: 'blame' }); k.cp('A', 'say', { seat: 3, kind: 'blame' }); eq(k.no('A', 'say', { seat: 3, kind: 'blame' }), 'spent', 'three words');
  const s = new Chain({ people: 'A', kind: 'pub' }); eq([s.you('A').role, s.you('A').pass], ['rider', false], 'alone: the first round is not yours');
});
check('Chain pulling: the pay: +5, -2, +15 and nothing else; the hat; the lot', () => {
  const run = (...to) => { const k = new Chain({ people: 'ABCDE' }).make('A'), w = [...'ABCDE'].map(x => k.wallet(x)); k.pull('A', 4).ask(); [...'ABCDE'].forEach((x, i) => k.cp(x, 'point', { seat: to[i] })); eq(k.C.ph, 'sum', 'over as soon as all people have pointed'); return [k.C.sum.why, [...'ABCDE'].map((x, i) => k.wallet(x) - w[i]), E.view(k.st, pidOf('B'), k.now).cp.hat, !!k.C.sum.line]; };
  eq(run(2, 1, 1, 1, 0), ['caught', [0, 5, 5, 5, 0], 1, true], 'caught'); eq(run(2, 1, 2, 2, 1), ['away', [15, 5, -2, -2, 5], null, false], 'more fingers at somebody else'); eq(run(2, 1, 0, 0, 0), ['away', [15, 5, 0, 0, 0], null, false], 'a tie');
  const k = new Chain({ people: 'AB' }).make('A'); eq(k.C.of, 3, 'people and one'); k.go(k.C.until - k.dep); eq([k.C.sum.why, k.C.sum.puller, k.C.sum.pay.map(p => p.total)], ['ontime', 1, [0, 0]], 'nobody pulled'); eq(k.C.who.map(w => w.lot).sort(), [.5, 1], 'the lot is halved');
});
check('Chain pulling: who may start, never two games, never late, jobs rest, no strangers', () => {
  const k = new Chain({ people: 'AB' }); eq(k.err('A', 'start'), 'playing', 'no Ticketless meanwhile'); const g = new Game({ people: 'AB' }); eq(g.do('A', { t: 'cp', do: 'start' })[0].code, 'playing', 'and the other way round'); eq(k.do('A', { t: 'hand', role: 'tt' })[0].code, 'playing', 'no jobs');
  const late = new Chain({ people: 'A', play: false }); late.now = late.dep + late.tr.arr - late.dep - 100; eq(late.no('A', 'start'), 'late', 'not in the last 130 s'); const pub = new Chain({ people: 'AB', kind: 'pub', play: false }); eq(pub.no('A', 'start'), 'shared', 'not among strangers');
  const old = new Coach({ at: 700 }); old.join('A'); delete old.st.cp; delete old.st.cpn; old.wait(5); eq(E.view(old.st, pidOf('A'), old.now).cp, null, 'a coach from before the game'); eq(old.do('A', { t: 'cp', do: 'start' }).some(m => m.ev === 'open'), true, 'can play');
});
check('Chain pulling: a page that loads again, people who leave, a seat that a simulated player has', () => {
  const k = new Chain({ people: 'ABC' }).make('A'); k.gone('A'); k.wait(4); k.join('A'); eq(k.last('A', 'welcome').cp.you.role, 'puller', 'back within 20 s: still the puller'); k.gone('A'); k.wait(21); eq([k.C.ph, k.C.sum.why], ['sum', 'left'], 'the puller has gone');
  const q = new Chain({ people: 'ABCD' }).make('A'); q.pull('A', 4).ask(); q.cp('D', 'point', { seat: 0 }); q.cp('B', 'point', { seat: 1 }); q.cp('A', 'point', { seat: 2 }); eq(q.C.ph, 'stop', 'one is missing'); q.cp('C', 'quit'); eq([q.C.ph, q.C.sum.why], ['sum', 'away'], 'and has left: a tie'); const last = new Chain({ people: 'A', kind: 'pub' }); last.cp('A', 'quit'); eq(last.C, null, 'nobody is left');
});
// Alone: rounds 1 and 3 as a rider who thinks, round 2 as the puller
function lone(seed, { json = false, silent = false } = {}) {
  const k = new Chain({ seed, kind: 'pub' }), R = mulberry(seed * 77), out = []; const real = k.apply.bind(k); if (json) k.apply = (ev, now) => { k.st = JSON.parse(JSON.stringify(k.st)); return real(ev, now); };
  for (let n = 1; n <= 3; n++) {
    const L = () => k.C, me = k.who('A'), ticks = k.ticks, t0 = k.now; eq([L().n, L().of, me.pu], [n, 3, n === 2], `seed ${seed}: round ${n}`); if (n !== 2) ok(!k.pu.pid, 'a simulated puller');
    const go = 3 + Math.floor(R() * 3); if (me.pu) { k.wait(8 + R() * 8); k.pull('A', go); } else { k.put('A', 0, T.zOf(go)); while (L().ph === 'ride') k.wait(.5); } eq(L().ph, 'stop', `seed ${seed}: the chain is always pulled`); const rode = k.now - t0; k.ask(); k.wait(24);
    const y = k.who('A'), f = { me: y.seat, others: L().Y.filter(q => q !== y).map(q => q.seat), ours: y.co === L().pull.coach, mates: L().Y.filter(q => q !== y && q.co === y.co).map(q => q.seat), says: L().says }, w = suspicion(f), best = +Object.keys(w).sort((a, b) => w[b] - w[a])[0], said = L().says.length;
    if (me.pu && !silent) k.cp('A', 'say', { seat: f.mates[0] || f.others[0], kind: 'blame' }); if (L().ph === 'stop') k.cp('A', 'point', { seat: best }); while (L().ph === 'stop') k.wait(.5); out.push({ n, why: L().sum.why, right: L().sum.puller === best, p: w[best], left: Object.values(w).filter(x => x > .02).length, rode, said, secs: k.now - t0, wakes: k.ticks - ticks, hat: L().hat?.seat || 0 }); k.cp('A', 'again', { on: true });
  } return { out, k };
}
check('Chain pulling: alone: three rounds, you pull in the second; clues to think about, and a fair chance on both sides', () => {
  const all = []; for (let seed = 1; seed <= 400; seed++) all.push(...lone(seed).out); const seek = all.filter(r => r.n !== 2), hide = all.filter(r => r.n === 2), pc = (l, f) => Math.round(100 * l.filter(f).length / l.length), avg = (l, f) => (l.reduce((a, r) => a + f(r), 0) / l.length).toFixed(1);
  const a = JSON.stringify(lone(7).k.st), b = JSON.stringify(lone(7, { json: true }).k.st); eq(a, b, 'the same bytes through JSON');
  const right = pc(seek, r => r.right), away = pc(hide, r => r.why === 'away'); ok(right > 35 && right < 80, `a thinking rider is right in ${right}%`); ok(away > 30 && away < 75, `a person gets away in ${away}%`); return `right in ${right}% of the rounds (${avg(seek, r => r.left)} possible at the end, ${avg(seek, r => r.said)} words said), you get away in ${away}%; pulled after ${avg(seek, r => r.rode)} s; ${avg(all, r => r.wakes)} wake-ups a round`;
});



function earnings(seed, dep) {
  const k = new Coach({ at: -100, seed, dep, kind: 'pub' }), R = mulberry(seed * 31 + 7), plan = new Map(), wrong = ans => C.DRIVER.controls.map(x => x.id).find(x => x !== ans);
  for (const x of 'DTPX') k.join(x); k.do('D', { t: 'hand', role: 'driver' }); k.do('T', { t: 'hand', role: 'tt' }); k.do('P', { t: 'hand', role: 'pantry' });
  const decide = c => {
    const pid = c.pid || c.pids[0], d = .7 + R() * 1.4, ans = (pick, delay = d, ms) => ({ id: c.id, at: c.at + delay, ev: { t: 'answer', pid, call: c.id, pick, ...(ms === undefined ? {} : { ms }) } });
    if (c.k === 'card') return ans(R() < .92 ? c.ans : wrong(c.ans), d, d * 1000);
    if (c.k === 'vigil' || c.k === 'depart' || c.k === 'hornreq') return ans(c.k === 'hornreq' ? 'horn' : 'power');
    if (c.k === 'brake') { const e = (R() - .5) * .7; return { id: c.id, at: c.m.target + e, ev: { t: 'answer', pid, call: c.id, ms: e * 1000 } }; }
    if (c.k === 'ticket') return ans(c.human ? (c.m.react === 'calm' || R() < .5 ? 'wave' : 'check') : (!!c.f === (R() < .92) ? 'check' : 'wave'), 2 + R() * 3);
    if (c.k === 'pour') return ans(c.m.c + (R() * 2 - 1) * .07, 2 + R() * 4);
    if (c.k === 'react') return ans(c.m.reactions[Math.floor(R() * c.m.reactions.length)], 1 + R() * 3);
    return ans(c.k === 'announce' ? c.m.lines[0] : 'x', 1 + R() * 2);
  };
  for (;;) {
    for (const c of k.st.calls) if (!plan.has(c.id)) plan.set(c.id, decide(c));
    for (const id of [...plan.keys()]) if (!k.st.calls.some(c => c.id === id)) plan.delete(id);
    let first = null; for (const x of plan.values()) if (!x.sent && (!first || x.at < first.at)) first = x;
    const d = E.due(k.st), t = Math.min(d, first ? first.at : Infinity);
    if (!(t < k.tr.arr + 5)) break;
    if (first && first.at <= d) { first.sent = true; k.apply(first.ev, Math.max(first.at, k.now)); } else k.apply({ t: 'tick' }, Math.max(d, k.now));
  }
  const min = (k.tr.arr - k.dep) / 60, sum = (x, whys) => k.all.filter(o => o.to === pidOf(x) && o.m.t === 'wallet' && whys.includes(o.m.why) && o.at >= k.dep).reduce((a, o) => a + o.m.d, 0) / min;
  for (const x of 'DTP') { const sh = k.got(x, 'shift'); if (sh.filter(m => m.ev === 'up').length !== 1 || sh.some(m => m.ev === 'relieved' || m.ev === 'over')) throw Error(`${x} did not hold the job for the whole trip: ${sh.map(m => m.ev).join(' ')}`); }
  return { driver: sum('D', ['call']), tt: sum('T', ['call', 'wave']), pantry: sum('P', ['pour']), min };
}
check('earnings: a minute of each job pays about the same when it is played well (6 to 9 chillar)', () => {
  const runs = [[3, DEP_N], [4, DEP_S], [5, DEPS[2]], [6, DEPS[7]]].map(([seed, dep]) => earnings(seed, dep)), avg = j => runs.reduce((a, r) => a + r[j], 0) / runs.length, jobs = ['driver', 'tt', 'pantry'], rate = jobs.map(avg);
  for (const r of runs) for (const j of jobs) ok(r[j] >= 5.5 && r[j] <= 9.5, `${j} earned ${r[j].toFixed(1)} a minute in one of the trips`);
  jobs.forEach((j, i) => ok(rate[i] >= 6 && rate[i] <= 9, `${j}: ${rate[i].toFixed(2)} chillar a minute, outside 6 to 9`));
  ok(Math.max(...rate) / Math.min(...rate) <= 1.3, `the best job pays ${(Math.max(...rate) / Math.min(...rate)).toFixed(2)} times the worst`);
  return `chillar a minute, played well, over ${runs.length} whole trips: driver ${rate[0].toFixed(1)} · TT ${rate[1].toFixed(1)} · pantry ${rate[2].toFixed(1)}  (single trips: ${runs.map(r => jobs.map(j => r[j].toFixed(1)).join('/')).join(', ')})`;
});

check('laziness: wake-ups per hour', () => {
  const empty = new Coach({ at: -400 }); empty.join('A'); empty.gone('A'); const e = E.due(empty.st) === Infinity ? 0 : 1;
  const idle = playTrip({ n: 1, idle: true }), work = playTrip({ n: 1, chatter: false }), six = playTrip({ n: 6 });
  const r = x => Math.round(x.wakes / x.hours);
  eq(e, 0, 'an empty coach asks for no tick at all'); ok(r(idle) <= 150, `one idle human: ${r(idle)} per hour`); ok(r(work) <= 700, `one human working: ${r(work)} per hour`); ok(r(six) <= 1500, `six active humans: ${r(six)} per hour`);
  return `empty coach 0 · one idle human ${r(idle)} · one human working a role ${r(work)} · six active humans ${r(six)}  (events from players per hour, six active: ${Math.round((six.events - six.wakes) / six.hours)})`;
});

check('size: eight busy players for a whole trip stay far under 64 KB; the log is capped', () => {
  const a = playTrip({ n: 8, seed: 21 }), n = JSON.stringify(a.st).length; ok(n < 65536, `state is ${n} bytes`); ok(a.st.log.length <= 30, 'log'); eq(a.st.calls.length + a.st.orders.length, 0, 'nothing left open');
  // and with a crowd passing through
  const k = new Coach({ at: -300, kind: 'pub' }); for (let i = 0; i < 400; i++) { k.join('x' + i, { title: 'chai-inspector', tag: 'abc' }); k.do('x' + i, { t: 'hand', role: 'driver' }); k.do('x' + i, { t: 'order', item: 'samosa' }); k.wait(7); if (i % 6 > 1) k.gone('x' + (i - 2)); }
  const m = JSON.stringify(k.st).length; ok(m < 65536, `after 400 visitors the state is ${m} bytes`); ok(k.st.P.length <= 32 && k.st.old.length <= 160, 'records capped');
  return `${n} bytes after a full trip with 8 players (${a.events} events); ${m} bytes after 400 visitors`;
});

check('speed: a whole trip for a full coach', () => {
  playTrip({ n: 8, seed: 1 }); let best = Infinity, ev = 0;
  for (let i = 0; i < 5; i++) { const t0 = process.hrtime.bigint(), a = playTrip({ n: 8, seed: 2 + i }); best = Math.min(best, Number(process.hrtime.bigint() - t0) / 1e6); ev = a.events; }
  ok(best < 200, `a trip took ${best.toFixed(1)} ms`);
  return `${best.toFixed(1)} ms for ${ev} events (${(best * 1000 / ev).toFixed(1)} µs each), best of 5`;
});

// ------------------------------------------------------------------------------------------------ run
const args = process.argv.slice(2), arg = (k, d) => { const i = args.indexOf(k); return i < 0 ? d : args[i + 1]; };
async function fuzzAll(n) {
  const threads = Math.max(1, Math.min(os.availableParallelism ? os.availableParallelism() : os.cpus().length, 12, Math.ceil(n / 50)));
  const parts = await Promise.all(Array.from({ length: threads }, (x, i) => new Promise((res, rej) => { const w = new Worker(fileURLToPath(import.meta.url), { workerData: { from: 1 + i, step: threads, n } }); w.once('message', res); w.once('error', rej); })));
  const sum = { coaches: 0, events: 0, wakes: 0, maxSize: 0, maxSteps: 0, fails: [], records: 0, rounds: 0, chains: 0 };
  for (const p of parts) { sum.coaches += p.coaches; sum.events += p.events; sum.wakes += p.wakes; sum.rounds += p.rounds; sum.chains += p.chains; sum.maxSize = Math.max(sum.maxSize, p.maxSize); sum.maxSteps = Math.max(sum.maxSteps, p.maxSteps); sum.records = Math.max(sum.records, p.records); sum.fails.push(...p.fails); }
  return { ...sum, threads };
}
if (!isMainThread) {
  const { from, step, n } = workerData, sum = { coaches: 0, events: 0, wakes: 0, maxSize: 0, maxSteps: 0, fails: [], records: 0, rounds: 0, chains: 0 };
  for (let seed = from; seed <= n; seed += step) { const r = fuzzOne(seed); sum.coaches++; sum.events += r.events; sum.wakes += r.wakes; sum.rounds += r.rounds; sum.chains += r.chains; sum.maxSize = Math.max(sum.maxSize, r.maxSize); sum.maxSteps = Math.max(sum.maxSteps, r.maxSteps); sum.records = Math.max(sum.records, r.records); if (r.fail && sum.fails.length < 5) sum.fails.push(r.fail); }
  parentPort.postMessage(sum);
} else if (arg('--seed')) {
  const r = fuzzOne(+arg('--seed'), args.includes('--trace')); console.log(r.fail || 'ok', JSON.stringify({ ...r, fail: undefined })); process.exit(r.fail ? 1 : 0);
} else {
  const N = +arg('--fuzz', 3000), only = arg('--only', ''), t0 = Date.now(); let failed = 0, ran = 0;
  check(`fuzz: ${N} coaches over whole trips, invariants after every event`, async () => {
    const f = await fuzzAll(N); if (f.fails.length) throw Error(`${f.fails.length} coach(es) failed, first:\n    ` + f.fails.slice(0, 5).join('\n    ') + '\n    replay one with: node tools/engine-check.mjs --seed N --trace');
    return `${f.coaches} coaches, ${f.events} events (${f.wakes} ticks), ${f.threads} threads; largest state ${f.maxSize} bytes, most timers in one apply ${f.maxSteps}, most records ${f.records}; ${f.rounds} rounds of Ticketless, ${f.chains} of Chain pulling`;
  });
  for (const c of checks) {
    if (only && !c.name.includes(only)) continue;
    const t = Date.now(); ran++;
    try { const note = await c.fn(); console.log(`ok    ${c.name}${note ? '  [' + note + ']' : ''}  (${Date.now() - t} ms)`); }
    catch (e) { failed++; console.log(`FAIL  ${c.name}\n      ${String(e && e.stack || e).split('\n').slice(0, 4).join('\n      ')}`); }
  }
  console.log(`${failed ? 'FAILED' : 'passed'}: ${ran - failed} of ${ran} checks in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  if (!ran) console.log(`no check is called "${only}"`);
  process.exit(failed || !ran ? 1 : 0);
}
