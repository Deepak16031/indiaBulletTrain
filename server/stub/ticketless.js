// A STAND-IN for the rules of Ticketless (src/party/ticketless-rules.js), laid over any engine, for the tests of the hosts only: the messages have the shapes of
// ticketless-shared.js, the rules are the simplest that reach every one of them. The site never loads it.
//   export const { V, create, apply, due, view, count } = wrap(engine);      server/test.mjs puts it over stub/engine.js, tools/ticketless-*.mjs --stand-in over the real one
// Besides the game: { t: 'tl', do: 'probe' } is answered { ev: 'probe', pl, seen }: the places the host gave with this very event, by seat (null: none given), and how often
// any coach of this isolate was given places: seen = { on: [with, without] while a round was open, off: [with, without] otherwise }.
import * as T from '../../src/party/ticketless-shared.js';
const seen = { on: [0, 0], off: [0, 0] };
export function wrap(B) {
  const pids = st => st.who ? Object.keys(st.who).filter(p => st.who[p].on) : st.P.filter(p => p.on).map(p => p.pid), seatOf = (st, pid, now) => B.view(st, pid, now)?.you?.seat || 0;
  const view = (st, pid, now) => { const v = B.view(st, pid, now); v.tl = st.tl ? { ...st.tl, you: st.tlx.you[seatOf(st, pid, now)] || null } : null; return v; };
  const next = st => !st.tl ? Infinity : Math.min(st.tl.until, st.tl.ring ? st.tl.ring.until + T.RING_LAG : Infinity, st.tl.ph === 'play' ? st.tlx.hic : Infinity);
  function apply(st, ev, now, pl) {
    seen[st.tl ? 'on' : 'off'][pl === undefined ? 1 : 0]++;
    const own = ev?.t === 'tl', out = B.apply(st, own ? { t: 'tick' } : ev, now), bySeat = () => Object.fromEntries(pids(st).map(p => [seatOf(st, p, now), p]));
    for (const o of out) if (o.m.t === 'welcome') o.m = view(st, o.to, now), o.m.t = 'welcome';
    let X = st.tlx;
    const all = (e, m) => out.push({ to: '*', m: { t: 'tl', ev: e, ...m } }), to = (seat, e, m) => { const p = bySeat()[seat]; if (p) out.push({ to: p, m: { t: 'tl', ev: e, ...m } }); };
    const you = seat => to(seat, 'you', { you: X.you[seat] }), riders = () => st.tl.riders.filter(r => !r.sim && !r.out).map(r => r.seat), copy = () => JSON.parse(JSON.stringify(st.tl));
    const left = () => st.tl.riders.filter(r => X.wt.includes(r.seat) && !r.caught && !r.out).map(r => r.seat);
    function play() {
      const tl = st.tl, me = tl.in.find(s => s) || 0, sims = (B.view(st, pids(st)[0], now).seats || []).filter(s => s.sim).map(s => s.seat); tl.n = tl.ph === 'sum' && !tl.sum.last ? tl.n + 1 : 1; tl.of = Math.max(2, tl.in.length);
      tl.tt = tl.in.length < 2 ? (tl.n === 1 ? sims.pop() ?? null : me) : tl.ph === 'join' ? tl.by : tl.in[(tl.in.indexOf(tl.tt) + 1) % tl.in.length]; delete tl.sum;
      tl.riders = tl.in.filter(s => s !== tl.tt).map(seat => ({ seat })); while (tl.riders.length < T.MIN_RIDERS && sims.length) tl.riders.push({ seat: sims.shift(), sim: true });
      Object.assign(tl, { ph: 'play', at: now, until: now + T.ROUND, ring: null, shut: null, block: {}, bolts: {}, legs: {} }); X.wt = tl.riders.slice(-T.wtOf(tl.riders.length)).map(r => r.seat); X.you = {}; X.hic = now + 3; X.pay = {};
      tl.riders.forEach((r, i) => { if (r.sim) { const q = T.SPOTS[3 + i % 3][0]; tl.legs[r.seat] = { x0: q.x, z0: q.z, x: q.x, z: q.z, v: T.WALK, at: now, to: now }; } else X.you[r.seat] = { role: 'rider', ticket: !X.wt.includes(r.seat), safe: false, wt: X.wt.slice(), fakes: 1, stamps: [], last: null, tip: true, bolt: true, caught: false, blockAt: null, excuses: null }; });
      if (tl.in.includes(tl.tt)) X.you[tl.tt] = { role: 'tt', checks: T.checksOf(tl.riders.length), whistles: T.WHISTLES, tips: [] }; X.checks = T.checksOf(tl.riders.length); all('play', { tl: copy() }); for (const s in X.you) you(+s);
    }
    function sum(why) {
      const tl = st.tl, last = tl.n >= tl.of; Object.assign(tl, { ph: 'sum', at: now, until: now + T.SUM, ring: null, sum: { why, fates: X.wt.map(seat => ({ seat, fate: left().includes(seat) ? 'free' : 'caught', stamps: 0, bolt: false })), tips: [], excuses: [], pay: [], totals: [], next: null, last, stats: { secs: now - tl.at } } });
      X.said = []; X.was = tl.in; tl.in = []; all('sum', { tl: copy() });
    }
    const over = () => { st.tl = null; st.tlx = null; all('over'); }, answered = () => { const hs = Object.keys(bySeat()).map(Number), need = st.tl.ph === 'join' ? hs : X.was; if (need.every(s => X.said.includes(s))) st.tl.in.length ? play() : over(); };
    if (own) {
      const me = seatOf(st, ev.pid, now), tl = st.tl, err = code => out.push({ to: ev.pid, m: { t: 'err', code } }), Y = X?.you[me], in_ = tl?.ph === 'play'; if (!me) return out;
      if (ev.do === 'probe') out.push({ to: ev.pid, m: { t: 'tl', ev: 'probe', pl: pl ? Object.fromEntries(Object.entries(pl).map(([p, q]) => [seatOf(st, p, now), q])) : null, seen } });
      else if (ev.do === 'start') { if (tl) return err('playing'), out; st.tl = { id: (st.tls = (st.tls || 0) + 1), ph: 'join', n: 1, of: 2, by: me, in: [me], at: now, until: now + T.JOIN, tt: null, riders: [], legs: {}, ring: null, shut: null, block: {}, bolts: {} }; X = st.tlx = { you: {}, wt: [], said: [me], hic: 0, was: [] }; all('open', { tl: copy() }); answered(); }
      else if (!tl) err('phase');
      else if (ev.do === 'join' || ev.do === 'again') { if (in_) return err('phase'), out; tl.in = tl.in.filter(s => s !== me).concat(ev.on ? me : []); X.said.push(me); all('in', { in: tl.in }); answered(); }
      else if (ev.do === 'quit') { tl.in = tl.in.filter(s => s !== me); for (const r of tl.riders) if (r.seat === me) r.out = true; delete X.you[me]; to(me, 'you', { you: null }); all('left', { seat: me }); if (!tl.in.length) over(); }
      else if (!in_ || !Y) err('phase');
      else if (ev.do === 'hic') { if (!Y.fakes) err('spent'); else { Y.fakes = 0; all('hic', { seat: me }); you(me); } }
      else if (ev.do === 'stamp') { const at = pl?.[ev.pid], m = T.STAMPS[ev.coach]; if (!m || Y.last === ev.coach) err('spent'); else if (at && Math.hypot(at.x - m.x, at.z - m.z) > T.STAMP_FAR) err('far'); else { Y.last = ev.coach; Y.stamps.push(ev.coach); out.push({ to: riders().map(s => bySeat()[s]).filter(Boolean), m: { t: 'tl', ev: 'stamp', seat: me, coach: ev.coach } }); to(tl.tt, 'flash', { coach: ev.coach }); you(me); } }
      else if (ev.do === 'tip') { if (!Y.tip) err('spent'); else { Y.tip = false; X.you[tl.tt]?.tips.push({ coach: 4, seat: ev.seat }); you(me); you(tl.tt); } }
      else if (ev.do === 'bolt') { if (!Y.bolt) err('spent'); else { Y.bolt = false; tl.bolts[me] = now + T.BOLT; all('bolt', { seat: me, until: now + T.BOLT }); you(me); } }
      else if (ev.do === 'whistle') { if (!Y.whistles) err('spent'); else { Y.whistles--; tl.shut = { coach: ev.coach, until: now + T.SHUT }; all('whistle', tl.shut); you(me); } }
      else if (ev.do === 'off') { if (tl.ring) { const s = tl.ring.seat; tl.ring = null; all('off', { seat: s, why: 'ran' }); } }
      else if (ev.do === 'check') {
        const q = tl.legs[ev.seat] ? T.legAt(tl.legs[ev.seat], now) : pl?.[bySeat()[ev.seat]], p = pl?.[ev.pid];
        if (now < tl.at + T.HOLD) err('early'); else if (tl.ring) err('busy'); else if (!X.checks) err('spent'); else if (p && q && Math.hypot(p.x - q.x, p.z - q.z) > T.CHECK_FAR) err('far'); else { tl.ring = { seat: ev.seat, until: now + T.RING }; all('ring', tl.ring); }
      } else err('what');
      return out;
    }
    later(); return out;
    function later() {
      for (let i = 0; st.tl && next(st) <= now && i < 9; i++) {
        const tl = st.tl;
        if (tl.ring && tl.ring.until + T.RING_LAG <= now) { const seat = tl.ring.seat; tl.ring = null; X.checks--; if (X.you[tl.tt]) X.you[tl.tt].checks--; if (left().includes(seat)) { tl.riders.find(r => r.seat === seat).caught = true; if (X.you[seat]) X.you[seat].caught = true; for (const s of riders()) { X.you[s].wt = left(); you(s); } all('caught', { seat, line: 'story' }); } else all('valid', { seat }); you(tl.tt); if (!left().length) sum('none'); else if (!X.checks) sum('checks'); }
        else if (tl.ph === 'join') play(); else if (tl.until <= now) tl.ph === 'play' ? sum('time') : tl.in.length ? play() : over();
        else if (tl.ph === 'play' && X.hic <= now) { const l = left(); X.hic = now + 6; if (l.length) all('hic', { seat: l[Math.floor(now) % l.length] }); }
        else break;
      }
    }
  }
  return { V: B.V, create: B.create, count: B.count, view, apply, due: st => Math.min(B.due(st), pids(st).length ? next(st) : Infinity) };
}
