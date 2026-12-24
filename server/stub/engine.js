// A STAND-IN for src/party/engine.js with the same API, so that the host and its tests run before the real rules exist.
// It seats people, gives a seat back to whoever returns while it is free, relays voice signalling and canned lines, ticks, and ends
// at the arrival. The host's tests run on it (wrangler --alias), because its ticks can be paced; the site runs the real one.
// Like the real one it is pure: no clock, no chance, no timers of its own; the state is plain JSON; a pid never leaves it.
// Only for the tests: `pace { every }` sets the seconds between two ticks, so that wake-ups can be measured at any rhythm.
import { makeTimetable } from '../../src/core/timetable.js';
import { ROUTE } from '../../src/party/route.js';

export const V = 1;
const TICK = 60, RATE = [10, 5] /* burst, per second */, RTC_MAX = 8192, LINE = /^[a-z0-9_]{1,24}$/, table = makeTimetable(ROUTE.stations);
const next = st => { let t = st.rnd = (st.rnd + 0x6D2B79F5) >>> 0; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

export function create({ seed, dep, kind, cap, voice }) {
  const q = table.at(dep);
  return { v: V, rnd: seed >>> 0, dep, arr: q.dep === dep ? q.arr : dep + 9438, kind: kind === 'pvt' ? 'pvt' : 'pub', cap: cap | 0, voice: !!voice, every: TICK, at: null, ticks: 0, ended: false, who: {} };
}
const humans = st => Object.keys(st.who).filter(p => st.who[p].on);
const seatOf = (st, pid) => Object.hasOwn(st.who, pid) ? st.who[pid] : null;
const nameOf = n => { const o = n && typeof n === 'object' ? n : {}, s = x => typeof x === 'string' ? x.replace(/[\u0000-\u001f\u007f]/g, '').trim() : ''; return { title: s(o.title).slice(0, 24), tag: /^[A-Za-z]{0,3}$/.test(s(o.tag)) ? s(o.tag).toUpperCase() : '', text: s(o.text).slice(0, 16) }; };

export function view(st, pid, now) {
  const me = seatOf(st, pid);
  return { v: V, kind: st.kind, cap: st.cap, dep: st.dep, now, phase: st.ended ? 'ended' : now < st.dep ? 'boarding' : 'running', you: me && me.on ? { seat: me.seat } : null,
    seats: Object.values(st.who).filter(w => w.on).map(w => ({ seat: w.seat, name: w.name, voice: w.voice })).sort((a, b) => a.seat - b.seat) };
}
export const count = st => ({ humans: humans(st).length, seats: st.cap });
export const due = st => st.ended || st.at === null || !humans(st).length ? Infinity : Math.min(st.at, st.arr);

export function apply(st, ev, now) {
  const out = [];
  try {
    if (!ev || typeof ev !== 'object' || typeof ev.t !== 'string' || typeof now !== 'number' || !(now >= 0)) return out;
    const pid = ev.pid, me = typeof pid === 'string' ? seatOf(st, pid) : null, mine = m => out.push({ to: pid, m });
    if (ev.t === 'tick') {
      if (st.ended || !humans(st).length) return out;
      if (now >= st.arr) { st.ended = true; st.at = null; out.push({ to: '*', m: { t: 'end', summary: { ticks: st.ticks } } }); return out; }
      if (st.at !== null && now >= st.at) { st.ticks++; st.at = now + st.every; out.push({ to: '*', m: { t: 'fx', kind: 'tick', n: st.ticks, roll: Math.floor(next(st) * 6) + 1 } }); }
      return out;
    }
    if (typeof pid !== 'string') return out;
    if (ev.t === 'join') {
      let seen = false; // already here on another socket: the others have nothing new to hear
      const taken = new Set(Object.values(st.who).filter(w => w.on).map(w => w.seat)); let seat = 1; while (taken.has(seat)) seat++; // the seat of somebody who left is free
      if (me && me.on) { seen = true; mine({ t: 'moved' }); me.name = nameOf(ev.name); }
      else {
        if (seat > st.cap) { mine({ t: 'full' }); return out; }
        if (me) { if (taken.has(me.seat)) me.seat = seat; me.on = true; me.name = nameOf(ev.name); }
        else st.who[pid] = { seat, name: nameOf(ev.name), on: true, voice: false, n: RATE[0], at: now };
      }
      const w = st.who[pid]; if (st.at === null && !st.ended) st.at = now + st.every;
      mine({ t: 'welcome', ...view(st, pid, now) });
      const others = seen ? [] : humans(st).filter(p => p !== pid); if (others.length) out.push({ to: others, m: { t: 'join', seat: w.seat, name: w.name } });
      return out;
    }
    if (ev.t === 'gone') { if (me && me.on) { me.on = false; me.voice = false; out.push({ to: '*', m: { t: 'leave', seat: me.seat } }); if (!humans(st).length) st.at = null; } return out; }
    if (!me || !me.on) return out;
    if (ev.t === 'ping') { mine({ t: 'pong', now }); return out; }
    if (st.ended) return out;
    me.n = Math.min(RATE[0], me.n + Math.max(0, now - me.at) * RATE[1]); me.at = now; // every player event passes a bucket
    if (ev.t !== 'rtc') { if (me.n < 1) { mine({ t: 'err', code: 'rate' }); return out; } me.n -= 1; }
    if (ev.t === 'name') { me.name = nameOf(ev.name); out.push({ to: '*', m: { t: 'rename', seat: me.seat, name: me.name } }); }
    else if (ev.t === 'say') { if (typeof ev.line === 'string' && LINE.test(ev.line)) out.push({ to: '*', m: { t: 'said', seat: me.seat, line: ev.line } }); else mine({ t: 'err', code: 'line' }); }
    else if (ev.t === 'voice') { if (!st.voice) mine({ t: 'err', code: 'voice' }); else if (typeof ev.on === 'boolean' && ev.on !== me.voice) { me.voice = ev.on; out.push({ to: '*', m: { t: 'voice', seat: me.seat, on: ev.on } }); } }
    else if (ev.t === 'rtc') {
      const to = Object.keys(st.who).find(p => st.who[p].seat === ev.to && st.who[p].on); let size = Infinity, text = '';
      try { text = JSON.stringify(ev.data); size = text === undefined ? Infinity : text.length; } catch { /* not JSON: refused */ }
      if (!st.voice || !me.voice || !to || to === pid || !st.who[to].voice || size > RTC_MAX || text.includes('m=video') || text.includes('m=application')) mine({ t: 'err', code: 'rtc' });
      else out.push({ to, m: { t: 'rtc', from: me.seat, data: ev.data } });
    }
    else if (ev.t === 'pace') { if (typeof ev.every === 'number' && ev.every >= 1 && ev.every <= 3600) { st.every = ev.every; st.at = now + ev.every; } }
    else mine({ t: 'err', code: 'unknown' });
  } catch { /* the engine never throws */ }
  return out;
}
