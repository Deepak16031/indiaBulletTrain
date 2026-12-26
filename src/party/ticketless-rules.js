// Ticketless: the rules. engine.js makes them with its own tools (random numbers, pay, send ...), so that this file imports nothing from it. The contract is in ticketless-shared.js.
//   const T = makeRules(tools)
//   T.timers(s, f)       every pending thing as (t, w, 'tl', ref), as in the engine        T.fire(c, ref, t)      one of them happens
//   T.event(c, p, ev)    a player's { t: 'tl', do }        T.view(s, p)   the `tl` of a welcome
//   T.gone(c, p, taken)  the socket closed; taken: the seat is given away        T.back(c, p)   p sits down: a simulated player in that seat leaves the round
//   T.sim(s, seat)       does a simulated player sit there        T.playing(s, pid)   that person's shifts, calls and tickets are paused        T.stop(c)   the trip is over
// Tickets and hiccup times are here and in the riders' own `you`, nowhere else. Whatever goes to everybody or to the TT must be the same whoever has the tickets.
//
// st.tl = null | { v, id, ph, n, of, by: pid, inn: [pid], no: [pid] (declined), at, until, ring, shut, block, sum,
//   Y: [player],                              the TT and the riders, also those who have left
//   who: [{ pid, cap, tot }],                 people: how often they wore the cap, the match so far
//   hold: [{ pid, r, left }],                 people whose work is paused: the role they had, the rest of its shift
//   passes: [{ from, to }], tips: [{ from, to, at, wt (they had no ticket then), paid, secs, over }], ex: [{ seat, pick }], holds: [{ gate, seat, until, tt }] (doors that people hold now; tt: the TT has stood before it), check: { seat, result, at } | null (the last one), end: { seat, how } (the last rider who stopped being hunted), st: the numbers for the browsers' history }
// player: { pid | null (simulated), seat, tt, out, off (gone since), c (catches), w (wrong checks)
//   rider: tk (has a ticket), wt (was dealt none), safe, caught, hic (the next one), fakes, stamps, last, ns, sat, tip, bolt, pass (still there), had (was without a ticket at some time; wt goes on to the giver), heard (their last hiccup), gives (simulated: would give), bu (runs until), bk (last block), ex: { ids, until } | null, pick
//   TT: checks, whistles, tips        simulated: leg, act (the next decision), goal, shy (has just been heard); a simulated TT: mem }
import { CAUGHT_LINES, AWAY, AWAY_PLAY, BLOCK, BLOCK_GAP, BLOCK_GAP_TICKET, BOLT, BOLT_X, BREAK_D, CHECK_D, CHECK_FAR, DETOUR, EXCUSE, EXCUSES, EXCUSE_CHOICES, FAKES, FEWEST, FOREHEAD, GATES, HI, HIC_FIRST, HIC_HUSH, HIC_MAX, HIC_MEAN, HIC_MIN, HOLD, JOIN, LATE, LO, MIN_RIDERS, OFF_NEAR, PASS, PASS_D, GIVER_HIC, PAY, RING, RING_LAG, ROUND, RUN, SHUT, SPOTS, STAMPS, STAMPS_SAFE, STAMP_FAR, STAMP_GAP, STAMP_SEC, START, SUM, TEAM_BONUS, WALK, WHISTLES, checksOf, gateZ, legAt, playCoach, wtOf } from './ticketless-shared.js';
import { HOME, PITCH, zOf } from './coaches.js';
const TV = 4;                                       // the shape of st.tl: a round of another shape is dropped, the coach goes on
const JITTER = .25;                                 // s a press may come early: the page's clock is not exactly the engine's
const SLACK = 2;                                    // s a simulated player's decision may wait for another wake-up
const SIM_EVERY = [4, 7], WARY = [1.2, 2.6], WARY_MAN = [.6, 1.4], TT_EVERY = [2.4, 3.6], TT_V = 3, TT_FROM = 10, TT_LAST = 30, FRESH = 20, CLOSE = 5, TRAIL = 24, CHASE = .6; // between decisions; the simulated TT's pace; its first check; so close to the end it takes whoever hiccuped last. WARY_MAN: riders before a person who wears the cap, they run then
const GIVERS = .42, HEARD = 10;                      // share of the simulated riders who would give their ticket away, to somebody who has hiccuped so shortly before: a ticket changes hands in about one round in three
const LAG = 5;                                      // m a figure on a page may be behind a simulated player who walks: furniture
const BOLTS = .2, RUNS = .25, SHY = .8, MOVE = .8, JOG = 2.8, STAMPERS = .8;              // what a simulated rider does: bolts out of a ring, walks out of it; keeps away from a TT who is near. Never by ticket
const EYE = 14;                                     // m: a simulated TT sees who stands on a machine that flashes
const AT_DOOR = 1.6;                                 // m from a door: a person who wears the cap and stands so near is held by it
const NEAR = 12;                                     // m at which a simulated rider minds the TT

export function makeRules({ rnd, span, any, pay, tell, all, send, fail, find, humans, simSeats, pause, resume, arrival, ms, other = () => false /* the coach plays something else */ }) {
  const on = (s, y) => { if (!y.pid) return true; const p = find(s, y.pid); return !!(p && p.on); };
  const live = L => L.Y.filter(y => !y.out), ttOf = L => L.Y.find(y => y.tt && !y.out), riders = L => L.Y.filter(y => !y.tt), at = (L, seat) => L.Y.find(y => !y.out && y.seat === seat), mine = (L, pid) => L.Y.find(y => !y.out && y.pid === pid);
  const bare = L => L.Y.filter(y => !y.tt && !y.out && !y.caught && !y.tk), round = s => s.tl && s.tl.v === TV ? s.tl : null, playing = (s, pid) => !!round(s) && s.tl.hold.some(h => h.pid === pid), seatOf = (s, pid) => { const p = find(s, pid); return p && p.on ? p.seat : 0; };
  const shuffle = (s, a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd(s) * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const news = (c, ev, m) => all(c, { t: 'tl', ev, ...m }), you = (c, y) => { if (y.pid) tell(c, find(c.s, y.pid), { t: 'tl', ev: 'you', you: y.out ? null : youBody(c.s.tl, y) }); }, team = c => { for (const y of riders(c.s.tl)) if (!y.out) you(c, y); };
  const gap = s => ms(Math.min(HIC_MAX, HIC_MIN - Math.log(1 - rnd(s)) * (HIC_MEAN - HIC_MIN)));

  // ----------------------------------------------------------------------------------------------------- bodies
  function body(s) {
    const L = s.tl, o = { id: L.id, ph: L.ph, n: L.n, of: L.of, by: L.bys, in: (L.ph === 'play' ? live(L).filter(y => y.pid).map(y => y.pid) : L.inn).map(pid => seatOf(s, pid)).filter(Boolean).sort((a, b) => a - b), at: L.at, until: L.until, tt: null, riders: [], legs: {}, ring: L.ring && { seat: L.ring.seat, until: L.ring.until }, shut: L.shut && { ...L.shut }, block: {}, bolts: {} };
    if (L.ph === 'join') return o;
    const tt = ttOf(L) || L.Y.find(y => y.tt); o.tt = tt ? tt.seat : null;
    for (const y of riders(L)) { const r = { seat: y.seat }; if (!y.pid) r.sim = true; if (y.caught) r.caught = true; if (y.out) r.out = true; if (y.pick) r.excuse = y.pick; o.riders.push(r); }
    for (const y of live(L)) { if (y.leg) o.legs[y.seat] = { ...y.leg }; if (y.bu) o.bolts[y.seat] = y.bu; }
    for (const g in L.block) o.block[g] = { ...L.block[g] };
    if (L.sum) o.sum = L.sum;
    return o;
  }
  const mayBlock = y => y.caught || y.tk, blockGap = y => y.caught ? BLOCK_GAP : BLOCK_GAP_TICKET; // whoever has nothing to fear holds doors for the others
  const canPass = y => PASS && y.pass && y.tk && !y.safe && !y.caught;
  function youBody(L, y) {
    if (y.tt) return { role: 'tt', checks: y.checks, whistles: y.whistles, tips: y.tips.map(x => ({ ...x })) };
    return { role: 'rider', ticket: FOREHEAD ? null : y.tk, safe: y.safe, wt: bare(L).filter(q => !FOREHEAD || q !== y).map(q => q.seat), fakes: y.tk && !y.caught ? y.fakes : 0, stamps: y.stamps.slice(), last: y.last, tip: y.tip && !y.caught, bolt: y.bolt && !y.caught, pass: canPass(y), caught: y.caught, blockAt: mayBlock(y) ? (y.bk === null ? L.at : ms(y.bk + blockGap(y))) : null, excuses: y.ex ? { ids: y.ex.ids.slice(), until: y.ex.until } : null };
  }
  function view(s, p) { const L = round(s); if (!L) return null; const y = p && p.on ? mine(L, p.pid) : null; return JSON.parse(JSON.stringify({ ...body(s), you: y ? youBody(L, y) : null })); }

  // ----------------------------------------------------------------------------------------------------- where they are
  const slack = (c, ...who) => who.reduce((n, y) => n + (y.leg ? 0 : Math.min(12, Math.max(0, +(c.pl && Object.hasOwn(c.pl, y.pid) && c.pl[y.pid]?.slack) || 0))), 0); // metres by which the hosts may be wrong about them: who has tapped a far place, and may have bolted there
  function pos(c, y, t) { if (y.leg) return legAt(y.leg, t); const q = c.pl && Object.hasOwn(c.pl, y.pid) ? c.pl[y.pid] : null; return q && Number.isFinite(q.x) && Number.isFinite(q.z) ? q : null; } // null: nobody knows, then distances do not count
  const dist = (a, b) => a && b ? Math.hypot(a.x - b.x, a.z - b.z) : null, apart = (c, a, b, t) => dist(pos(c, a, t), pos(c, b, t)), coachAt = (c, y, t) => { const q = pos(c, y, t); return q ? playCoach(q.z) : null; };
  const barred = (L, y, g, t) => !!(L.shut && L.shut.until > t && (g === L.shut.coach || g === L.shut.coach - 1)) || !!(y.tt && L.block[g] && L.block[g].until > t);
  const lost = (c, y, t) => !!c.pl && !pos(c, y, t); // the host knows where people are, but not this one: then it is too far for whatever they want to do. Every page says where it is before it can ask
  // What a page says it sees counts, as far as nothing is known for sure: `sure` is somebody whose page has just told where they are, not where they go; a simulated player's place is the engine's own, but their figure may be behind it
  const sure = (c, y, t) => { if (y.leg) return true; const q = pos(c, y, t); return !!q && q.sure !== false; }, seen = (ev, most) => Number.isFinite(ev.d) && ev.d >= 0 && ev.d <= most + 2, behind = (c, y, t) => y.leg ? t < y.leg.to + 3 && y.leg.v > 0 && y.leg.to > y.leg.at ? LAG : 0 : slack(c, y);
  // metres somebody can have walked, unseen, since their page has last said where they are, and still have stood on the machine: it lets them stamp only after STAMP_SEC on it, and it knows better than the estimate
  const unseen = (c, y, t) => { const q = pos(c, y, t); return Math.max(0, (+q?.age || 0) - STAMP_SEC + JITTER) * RUN; };
  // Surely a door between them that is shut for the TT. Whoever may be on either side of it (on the way, half a metre) gets the benefit of the doubt; a TT who has tapped may stand before the door still: their own page offers no check through it
  function cut(c, a, b, t) { const p = pos(c, a, t), q = pos(c, b, t); return !!p && !!q && sure(c, a, t) && GATES.some(g => { const u = p.z - gateZ(g), v = q.z - gateZ(g); return u * v < 0 && Math.abs(u) > slack(c, a) + .5 && Math.abs(v) > behind(c, b, t) + .5 && barred(c.s.tl, a, g, t); }); }
  // a simulated player sets off, as far as the doors allow
  function go(c, y, x, z, v, t) {
    const L = c.s.tl, a = legAt(y.leg, t), dir = Math.sign(z - a.z);
    for (const g of dir > 0 ? GATES.slice().reverse() : GATES) if ((gateZ(g) - a.z) * dir > 0 && (z - gateZ(g)) * dir > 0 && barred(L, y, g, t)) { const e = gateZ(g) - dir * 1.3; z = (e - a.z) * dir > 0 ? e : a.z; x = z === e ? 0 : a.x; if (y.tt) for (const h of L.holds) if (h.gate === g) h.tt = true; break; }
    const d = Math.hypot(x - a.x, z - a.z); if (d < .05 && legAt(y.leg, Infinity).z === a.z) return;
    y.leg = { x0: ms(a.x), z0: ms(a.z), x: ms(x), z: ms(z), v, at: ms(t), to: ms(t + d / v * DETOUR) }; news(c, 'go', { seat: y.seat, ...y.leg });
  }
  const halt = (c, t) => { for (const y of live(c.s.tl)) if (y.leg && y.leg.to > t) { const { x, z, v } = y.leg, a = legAt(y.leg, t), dir = Math.sign(z - a.z); if (GATES.some(g => (gateZ(g) - a.z) * dir > 0 && (z - gateZ(g)) * dir > 0 && barred(c.s.tl, y, g, t))) { go(c, y, x, z, v, t); y.goal = null; } } }; // a door has shut in front of them

  // ----------------------------------------------------------------------------------------------------- timers
  function timers(s, f) {
    const L = round(s); if (!L) return;
    if (L.ph === 'sum') for (const y of L.Y) if (!y.out && y.off !== null) f(ms(y.off + AWAY), ms(y.off + AWAY), 'tl', { k: 'away', y });
    if (L.ph !== 'play') return f(L.until, L.until, 'tl', { k: 'phase' });
    let end = L.until;
    if (L.ring) { const t = ms(L.ring.until + RING_LAG); end = Math.max(end, t); f(t, t, 'tl', { k: 'ring' }); }
    for (const y of L.Y) {
      if (y.out) continue;
      if (y.off !== null) f(ms(y.off + AWAY_PLAY), ms(y.off + AWAY_PLAY), 'tl', { k: 'away', y });
      if (y.hic) f(y.hic, y.hic, 'tl', { k: 'hic', y });
      if (y.ex) { end = Math.max(end, y.ex.until); f(y.ex.until, y.ex.until, 'tl', { k: 'ex', y }); }
      if (y.act) f(y.act, L.ring && L.ring.seat === y.seat || y.keen ? y.act : y.act + SLACK, 'tl', { k: 'act', y });
    }
    for (const h of L.holds) f(h.until, h.until, 'tl', { k: 'hold', y: h });
    f(end, end, 'tl', { k: 'phase' });
  }
  function fire(c, { k, y }, t) {
    const s = c.s, L = s.tl;
    if (k === 'phase') { if (L.ph === 'play') return settle(c, 'time', t); return L.inn.length ? begin(c, t) : over(c, t); }
    if (k === 'ring') return closeRing(c, t);
    if (k === 'hold') return letGo(c, y, t);
    if (k === 'away') return L.ph === 'sum' ? missed(c, y, t) : leave(c, y, t);
    if (k === 'hic') { y.hic = ms(t + gap(s)); if (y.off === null) { L.st.hics++; hiccup(c, y, t); } return; }
    if (k === 'ex') return excuse(c, y, y.ex.ids[0], t);
    if (k === 'act') { y.act = ms(c.now + span(s, y.tt ? TT_EVERY : SIM_EVERY)); return y.tt ? huntSim(c, y, c.now) : rideSim(c, y, c.now); }
  }
  function hiccup(c, y, t) {
    y.heard = ms(t); news(c, 'hic', { seat: y.seat }); if (!y.pid && !y.goal && rnd(c.s) < MOVE) { y.shy = true; y.act = Math.min(y.act, ms(t + span(c.s, [.8, 2.2]))); } // whoever has been heard, real or fake, leaves the place
    const tt = ttOf(c.s.tl); if (!tt || tt.pid) return;                      // the simulated TT hears its own coach and the next one
    const a = coachAt(c, tt, t), b = coachAt(c, y, t); if (b !== null && Math.abs(a - b) > 1) return;
    const m = tt.mem.find(x => x.seat === y.seat); if (m) { m.n++; m.at = t; } else tt.mem.push({ seat: y.seat, n: 1, at: t, ok: false });
    tt.act = Math.min(tt.act, ms(t + span(c.s, [.8, 1.8])));
  }

  // ----------------------------------------------------------------------------------------------------- a match
  function event(c, p, ev) {
    const s = c.s, L = round(s), t = c.now, no = code => fail(c, p.pid, code), y = L && L.ph === 'play' ? mine(L, p.pid) : null;
    if (ev.do === 'start') {
      if (L || other(s)) return no('playing'); if (s.kind === 'pub' && humans(s).length > 1) return no('shared'); if (arrival(s) - t < LATE) return no('late'); if (humans(s).length + simSeats(s).length < FEWEST + 1) return no('few');
      s.tln = (s.tln || 0) + 1;
      s.tl = { v: TV, id: s.tln, ph: 'join', n: 1, of: 2, by: p.pid, bys: p.seat, inn: [p.pid], no: [], at: ms(t), until: ms(t + JOIN), ring: null, shut: null, block: {}, sum: null, Y: [], who: [], hold: [], tips: [], passes: [], ex: [], holds: [], check: null, end: null, st: null };
      news(c, 'open', { tl: body(s) }); return answered(c, t);
    }
    if (ev.do === 'join' || ev.do === 'again' || ev.do === 'quit') {
      if (ev.do === 'quit' && y) return leave(c, y, t);
      if (!L || L.ph === 'play') return no('phase');
      const q = mine(L, p.pid), yes = ev.do === 'quit' ? false : ev.on;
      if (typeof yes !== 'boolean') return no('pick'); if (ev.do === 'again' && !q) return no('phase'); if (yes && s.kind === 'pub' && !q && L.by !== p.pid) return no('shared');
      const was = L.inn.includes(p.pid); L.inn = L.inn.filter(x => x !== p.pid); L.no = L.no.filter(x => x !== p.pid); (yes ? L.inn : L.no).push(p.pid);
      if (was !== yes) news(c, 'in', { in: body(s).in });
      if (!yes && q) { q.out = true; you(c, q); release(c, [p.pid], t); }
      return answered(c, t);
    }
    if (!['hic', 'stamp', 'tip', 'bolt', 'check', 'off', 'whistle', 'block', 'excuse', PASS && 'pass'].includes(ev.do)) return no('what');
    if (!y) return no('phase');
    const tt = ttOf(L), rider = !y.tt, free = rider && !y.caught, int = x => Number.isInteger(x), coach = int(ev.coach) && ev.coach >= LO && ev.coach <= HI;
    switch (ev.do) {
      case 'hic': if (!free || !y.tk) return no('phase'); if (y.fakes < 1) return no('spent'); return fake(c, y, t);
      case 'stamp': { if (!rider) return no('phase'); if (!coach) return no('pick'); if (y.stamps.includes(ev.coach)) return no('spent'); if (t < L.at + STAMP_SEC - JITTER || t < y.sat + STAMP_GAP - JITTER) return no('early'); const q = pos(c, y, t), d = dist(q, STAMPS[ev.coach]); if (lost(c, y, t) || d !== null && d - slack(c, y) - unseen(c, y, t) > STAMP_FAR && !(q.sure === false && dist({ x: q.tx, z: q.tz }, STAMPS[ev.coach]) <= STAMP_FAR)) return no('far'); return stamp(c, y, ev.coach, t); }
      case 'tip': { if (!free) return no('phase'); if (!y.tip) return no('spent'); const q = int(ev.seat) ? at(L, ev.seat) : null; if (!q || q === y || q.tt || q.caught) return no('seat'); return tip(c, y, q, t); }
      case 'pass': { if (!free || !y.tk || y.safe) return no('phase'); if (!y.pass) return no('spent'); const q = int(ev.seat) ? at(L, ev.seat) : null; if (!q || q === y || q.tt || q.caught || q.tk) return no('seat'); if (L.ring && L.ring.seat === q.seat) return no('busy'); /* too late: what counts is who had a ticket when the TT asked */ const d = apart(c, y, q, t); if (lost(c, y, t) || d !== null && d > CHECK_FAR && !seen(ev, PASS_D)) return no('far'); return pass(c, y, q, t); }
      case 'bolt': if (!free) return no('phase'); if (!y.bolt) return no('spent'); return bolt(c, y, t);
      case 'check': {
        if (rider || t >= L.until) return no('phase'); if (L.ring) return no('busy'); if (y.checks < 1) return no('spent'); if (t < L.at + HOLD - JITTER) return no('early');
        const q = int(ev.seat) ? at(L, ev.seat) : null; if (!q || q.tt || q.caught) return no('seat');
        if (q.bu > t + JITTER) return no('early'); const d = apart(c, y, q, t); if (lost(c, y, t) || d !== null && d > CHECK_FAR && !seen(ev, CHECK_D) /* what the TT sees counts */) { L.st.far++; return no('far'); }
        if (cut(c, y, q, t)) return no('shut');
        return check(c, q, t);
      }
      case 'off': { if (!L.ring || rider && L.ring.seat !== y.seat) return no('phase'); const d = apart(c, tt, at(L, L.ring.seat), t); if (lost(c, y, t) || d !== null && [tt, at(L, L.ring.seat)].every(q => sure(c, q, t) && !behind(c, q, t)) && d < OFF_NEAR) return no('far'); return broken(c, 'ran', t); }
      case 'whistle': { if (rider) return no('phase'); if (!coach) return no('pick'); if (y.whistles < 1) return no('spent'); if (L.shut && L.shut.until > t) return no('busy'); const k = coachAt(c, y, t); if (k !== null && sure(c, y, t) && Math.abs(k - ev.coach) > 1) return no('far'); return whistle(c, y, ev.coach, t); }
      case 'block': { if (!rider || !mayBlock(y)) return no('phase'); if (!GATES.includes(ev.gate)) return no('pick'); if (y.bk !== null && t < y.bk + blockGap(y) - JITTER) return no('early'); const q = pos(c, y, t); if (q && sure(c, y, t) && Math.abs(q.z - gateZ(ev.gate)) > PITCH + 2) return no('far'); return block(c, y, ev.gate, t); }
      case 'excuse': if (!y.ex) return no('phase'); if (!y.ex.ids.includes(ev.pick)) return no('pick'); return excuse(c, y, ev.pick, t);
    }
  }
  // Everybody has said yes or no: no need to wait for the clock.
  function answered(c, t) {
    const s = c.s, L = s.tl, asked = L.ph === 'join' ? humans(s).map(p => p.pid) : live(L).filter(y => y.pid && on(s, y)).map(y => y.pid);
    if (L.ph === 'sum' && live(L).some(y => y.off !== null)) return;          // their page may only be loading again: AWAY seconds
    if (asked.every(pid => L.inn.includes(pid) || L.no.includes(pid))) return L.inn.length ? begin(c, t) : over(c, t);
  }
  // Who wears the cap in round n: a lone player rides first and hunts second; among several whoever has had it least, the starter first.
  function capOf(s, L, pids, n) {
    if (pids.length < 2) return n % 2 ? null : pids[0] || null;
    const had = pid => (L.who.find(w => w.pid === pid) || { cap: 0 }).cap, last = L.Y.length ? (L.Y.find(y => y.tt) || {}).seat || 0 : 0, turn = pid => (seatOf(s, pid) - last + 63) % 64;
    return pids.slice().sort((a, b) => had(a) - had(b) || (b === L.by) - (a === L.by) || turn(a) - turn(b))[0];
  }
  const person = (pid, seat, tt) => ({ pid, seat, tt, out: false, off: null, c: 0, w: 0, ns: 0 });
  const newTT = (y, checks, whistles, tips) => Object.assign(y, { checks, whistles, tips }), newSim = (y, spot, t) => Object.assign(y, { leg: { x0: spot.x, z0: spot.z, x: spot.x, z: spot.z, v: WALK, at: ms(t), to: ms(t) }, act: 0, goal: null });
  function begin(c, t) {
    const s = c.s, L = s.tl, pids = L.inn.filter(pid => seatOf(s, pid)), n = L.ph === 'join' || L.sum.last ? 1 : L.n + 1;
    // simulated players sit where nobody is expected back, if possible
    const free = shuffle(s, simSeats(s)).sort((a, b) => s.P.some(p => p.seat === a) - s.P.some(p => p.seat === b)), cap = capOf(s, L, pids, n), people = pids.filter(pid => pid !== cap), sims = Math.max(0, Math.min(free.length - (cap ? 0 : 1), MIN_RIDERS - people.length)), count = people.length + sims;
    const few = count < FEWEST || !cap && !free.length;
    if (!pids.length || few || arrival(s) - t < LATE) { for (const pid of pids) fail(c, pid, few ? 'few' : 'late'); return over(c, t); }
    if (n === 1) for (const w of L.who) w.tot = 0;
    for (const pid of pids) if (!L.who.some(w => w.pid === pid)) L.who.push({ pid, cap: 0, tot: 0 });
    if (cap) L.who.find(w => w.pid === cap).cap++;
    const room = cap ? coachAt(c, { pid: cap }, t) ?? HOME : null, spots = cap ? shuffle(s, [3, 4, 5].filter(k => k !== room).flatMap(k => SPOTS[k])) /* never beside a person who wears the cap: all simulated riders alike, so it says nothing about tickets */ : shuffle(s, START), homes = people.map(pid => coachAt(c, { pid }, t) ?? HOME), empty = [3, 4, 5].filter(k => !homes.includes(k)), far = any(s, SPOTS[empty.length ? any(s, empty) : HOME]) /* a simulated TT begins in a coach without people, if there is one */, sim = (seat, tt) => newSim(person(null, seat, tt), tt ? far : spots.pop(), t), tt = newTT(cap ? person(cap, seatOf(s, cap), true) : sim(free.shift(), true), checksOf(count), WHISTLES, []);
    if (!tt.pid) { tt.mem = []; tt.act = ms(t + span(s, [6, 9])); }
    const Y = [...people.map(pid => person(pid, seatOf(s, pid), false)), ...free.slice(0, sims).map(seat => { const y = sim(seat, false); y.act = ms(t + span(s, [3, 8])); return y; })].sort((a, b) => a.seat - b.seat), none = shuffle(s, Y.map(y => y.seat)).slice(0, wtOf(count));
    for (const y of Y) { const wt = none.includes(y.seat); Object.assign(y, { tk: !wt, wt, safe: false, caught: false, hic: wt ? ms(t + Math.max(HIC_FIRST, gap(s))) : null, fakes: FAKES, stamps: [], last: null, sat: 0, tip: true, bolt: true, pass: true, had: wt, heard: 0, gives: !y.pid && rnd(s) < GIVERS, bu: 0, bk: null, ex: null, pick: null }); }
    s.tln = (s.tln || 0) + (L.ph === 'sum' ? 1 : 0);
    Object.assign(L, { id: s.tln, ph: 'play', n, of: Math.max(2, pids.length, n), inn: [], no: [], at: ms(t), until: ms(t + ROUND), ring: null, shut: null, block: {}, sum: null, Y: [tt, ...Y], tips: [], passes: [], ex: [], holds: [], check: null, end: null, st: { secs: 0, riders: count, sims, wt: none.length, catches: 0, wrong: 0, checks: 0, off: 0, far: 0, hics: 0, fakes: 0, stamps: 0, safe: 0, bolts: 0, whistles: 0, blocks: 0, held: 0, tips: 0, passes: 0, left: 0 } });
    news(c, 'play', { tl: body(s) }); for (const y of L.Y) you(c, y);
    release(c, L.hold.map(h => h.pid).filter(pid => !pids.includes(pid)), t);
    const fresh = pids.filter(pid => !playing(s, pid)); for (const pid of fresh) L.hold.push({ pid, r: null, left: 0 }); // all of them first: no role is offered to somebody who plays
    for (const pid of fresh) Object.assign(L.hold.find(h => h.pid === pid), pause(c, find(s, pid), t));
  }
  function release(c, pids, t) { const L = c.s.tl, back = L ? L.hold.filter(h => pids.includes(h.pid)) : []; if (!back.length) return; L.hold = L.hold.filter(h => !back.includes(h)); resume(c, back, t); }
  function over(c, t) { const s = c.s, back = s.tl.hold; s.tl = null; news(c, 'over', {}); if (back.length) resume(c, back, t); }
  function stop(c) { if (!c.s.tl) return; c.s.tl = null; news(c, 'over', {}); }

  // ----------------------------------------------------------------------------------------------------- people come and go
  function leave(c, y, t) {
    const s = c.s, L = s.tl, tt = y.tt; if (L.ring && (tt || L.ring.seat === y.seat)) { checked(L, L.ring.seat, 'off', t); news(c, 'off', { seat: L.ring.seat, why: 'left' }); L.ring = null; L.st.off++; }
    y.out = true; y.hic = null; y.ex = null; L.st.left++; news(c, 'left', { seat: y.seat }); you(c, y);
    if (!L.Y.some(q => q.pid && !q.out)) return over(c, t);                    // only simulated players are left: nobody to play for
    if (tt) {
      const free = simSeats(s).filter(k => !at(L, k)), seat = free.includes(y.seat) ? y.seat : any(s, free);
      if (seat) { const q = newSim(newTT(person(null, seat, true), y.checks, y.whistles, y.tips), y.leg ? legAt(y.leg, t) : pos(c, y, t) || START[0], t); q.mem = y.mem || []; q.act = ms(t + 2); L.Y.unshift(q); news(c, 'tt', { tt: seat }); news(c, 'go', { seat, ...q.leg }); }
      else settle(c, 'left', t);
    } else { L.end = { seat: y.seat, how: 'left' }; if (!y.tk && !y.caught) tipOver(c, y, 'left'); team(c); ending(c, t); }
    if (y.pid) release(c, [y.pid], t);
  }
  function gone(c, p, taken) {
    const s = c.s, L = round(s), t = c.now; if (!L) return; const y = mine(L, p.pid);
    if (L.ph === 'play') { if (y && taken) leave(c, y, t); else if (y && y.off === null) y.off = ms(t); return; }
    if (L.ph === 'sum' && y && !taken) { if (y.off === null) y.off = ms(t); if (L.inn.includes(p.pid)) news(c, 'in', { in: body(s).in }); return; } // what they have answered still counts when they come back
    const was = L.inn.length; L.inn = L.inn.filter(x => x !== p.pid); if (y) y.off = null; if (L.inn.length !== was) news(c, 'in', { in: body(s).in });
    if (humans(s).length) answered(c, t);
  }
  function missed(c, y, t) { const L = c.s.tl; y.off = null; L.inn = L.inn.filter(x => x !== y.pid); if (humans(c.s).length) answered(c, t); }
  const sim = (s, seat) => { const L = round(s); return !!(L && L.ph === 'play' && L.Y.some(y => !y.out && !y.pid && y.seat === seat)); };
  function back(c, p) {
    const L = round(c.s); if (!L || L.ph === 'join') return;
    const y = mine(L, p.pid); if (y) y.off = null; if (L.ph === 'sum') { if (y && L.inn.includes(p.pid)) news(c, 'in', { in: body(c.s).in }); if (y) answered(c, c.now); return; } const q = L.Y.find(y => !y.out && !y.pid && y.seat === p.seat); if (q) leave(c, q, c.now);
  }

  // ----------------------------------------------------------------------------------------------------- what players do; the simulated ones come through here too
  function fake(c, y, t) { y.fakes--; c.s.tl.st.fakes++; hiccup(c, y, t); you(c, y); }
  function stamp(c, y, coach, t) {
    const s = c.s, L = s.tl; y.last = coach; y.sat = ms(t); y.ns++; L.st.stamps++; y.stamps.push(coach); // one a coach and round
    const to = riders(L).filter(q => q.pid && !q.out && on(s, q)).map(q => q.pid); if (to.length) send(c, to, { t: 'tl', ev: 'stamp', seat: y.seat, coach });
    const tt = ttOf(L); if (tt.pid) tell(c, find(s, tt.pid), { t: 'tl', ev: 'flash', coach }); else flashSim(c, tt, coach, t);
    if (!y.tk && !y.caught && y.stamps.length >= STAMPS_SAFE) { earned(L, y, 'stamps'); tipOver(c, y, 'safe'); team(c); return ending(c, t); }
    you(c, y);
  }
  const earned = (L, y, how) => { L.end = { seat: y.seat, how }; y.tk = y.safe = true; y.fakes = 0; y.hic = null; L.st.safe++; };
  function tip(c, y, q, t) {
    const s = c.s, L = s.tl, tt = ttOf(L); y.tip = false; L.st.tips++; L.tips.push({ from: y.seat, to: q.seat, at: ms(t), wt: !q.tk, paid: false, secs: null, over: !!q.tk });
    tt.tips.push({ coach: coachAt(c, y, t), seat: q.seat }); if (!tt.pid && rnd(s) < .5) tt.hint = q.seat; if (y.pid) tell(c, find(s, y.pid), { t: 'tl', ev: 'tipped', seat: q.seat, heard: true }); you(c, y); you(c, tt);
  }
  // Whoever pointed at them reads at once that they got away: safe, given a ticket, gone. A catch is `paid`. Not about somebody who had a ticket: nothing ends there
  function tipOver(c, q, end) { const L = c.s.tl; for (const x of L.tips) if (x.to === q.seat && !x.over && !x.paid) { x.over = true; const y = at(L, x.from); if (y && y.pid && y !== q) tell(c, find(c.s, y.pid), { t: 'tl', ev: 'tipend', seat: q.seat, end }); } }
  // The ticket goes over, and with it the place among those without one: how many they are, and what the round pays, stays the same. Stamps belong to the person: both keep theirs, and a giver who has all three is safe at once.
  function pass(c, y, q, t) {
    const s = c.s, L = s.tl, coach = coachAt(c, y, t) ?? coachAt(c, q, t) ?? HOME, tt = ttOf(L); y.pass = false; L.st.passes++; L.passes.push({ from: y.seat, to: q.seat });
    Object.assign(y, { tk: false, wt: true, had: true, hic: ms(t + span(s, GIVER_HIC)) }); Object.assign(q, { tk: true, wt: false, hic: null });
    const to = humans(s).filter(p => p.pid === tt.pid || (coachAt(c, p, t) ?? coach) === coach).map(p => p.pid); if (to.length) send(c, to, { t: 'tl', ev: 'pass', coach });
    if (tt.mem) for (const m of tt.mem) { const r = at(L, m.seat), p = r && pos(c, r, t); if (!p || Math.abs(p.z - zOf(coach)) < PITCH / 2 + PASS_D) { m.n = 0; m.ok = false; } } // what it has heard there counts no more, for a person's page neither
    tipOver(c, q, 'given'); if (y.stamps.length >= STAMPS_SAFE) { earned(L, y, 'pass'); tipOver(c, y, 'safe'); } team(c); ending(c, t);
  }
  function bolt(c, y, t) { const L = c.s.tl; y.bolt = false; y.bu = ms(t + BOLT); L.st.bolts++; news(c, 'bolt', { seat: y.seat, until: y.bu }); if (L.ring && L.ring.seat === y.seat) broken(c, 'bolt', t); you(c, y); }
  function whistle(c, y, coach, t) { const L = c.s.tl; y.whistles--; L.st.whistles++; L.shut = { coach, until: ms(t + SHUT) }; news(c, 'whistle', { ...L.shut }); halt(c, t); you(c, y); }
  function block(c, y, gate, t) { const L = c.s.tl; y.bk = ms(t); L.st.blocks++; const m = { gate, until: ms(t + BLOCK) }, open = y.caught ? y.seat : null; L.block[gate] = { seat: open, until: m.until }; if (y.pid) L.holds.push({ gate, seat: y.seat, until: m.until, tt: false }); news(c, 'block', { seat: open, ...m }); if (!open && y.pid) tell(c, find(c.s, y.pid), { t: 'tl', ev: 'block', seat: y.seat, ...m }); halt(c, t); you(c, y); } // a name would tell the TT who has a ticket: only the caught are named, and you to yourself
  // The door is free again: who held it reads whether the TT stood before it. A simulated TT was on its way through (go()); of a person's one knows where they are
  function letGo(c, h, t) { const L = c.s.tl, tt = ttOf(L), y = at(L, h.seat), q = tt && tt.pid && pos(c, tt, t); L.holds = L.holds.filter(x => x !== h); if (q && Math.abs(q.z - gateZ(h.gate)) < AT_DOOR) h.tt = true; if (h.tt) L.st.held++; if (y && y.pid) tell(c, find(c.s, y.pid), { t: 'tl', ev: 'blocked', gate: h.gate, held: h.tt ? 1 : 0, tt: h.tt }); }
  function check(c, q, t) { const L = c.s.tl; L.ring = { seat: q.seat, until: ms(t + RING) }; news(c, 'ring', { ...L.ring }); if (!q.pid && q.act) q.act = Math.min(q.act, ms(t + span(c.s, [.4, 1.3]))); }
  const checked = (L, seat, result, t) => { L.check = { seat, result, at: ms(t) }; };
  function broken(c, why, t) { const L = c.s.tl, seat = L.ring.seat, p = pos(c, ttOf(L), t), q = pos(c, at(L, seat), t); if (why === 'ran' && p && q && GATES.some(g => (p.z - gateZ(g)) * (q.z - gateZ(g)) < 0 && barred(L, ttOf(L), g, t))) why = 'door'; L.ring = null; L.st.off++; checked(L, seat, 'off', t); news(c, 'off', { seat, why }); ending(c, t); }
  function closeRing(c, t) {
    const s = c.s, L = s.tl, tt = ttOf(L), y = at(L, L.ring.seat), d = apart(c, tt, y, t);
    if (d !== null && (tt.pid ? tt.off !== null && d > CHECK_FAR : d > BREAK_D)) return broken(c, 'ran', t); // a person's page tells when they are apart (`off`), and so does the runner's; a TT whose page is gone tells nothing
    L.ring = null; L.st.checks++; checked(L, y.seat, y.tk ? 'valid' : 'caught', t);
    if (y.tk) { tt.checks--; /* only a wrong check is spent */ tt.w++; L.st.wrong++; const m = tt.mem && tt.mem.find(x => x.seat === y.seat); if (m) m.ok = true; else if (tt.mem) tt.mem.push({ seat: y.seat, n: 0, at: t, ok: true }); news(c, 'valid', { seat: y.seat }); you(c, tt); return ending(c, t); }
    y.caught = true; y.hic = null; L.end = { seat: y.seat, how: 'caught' }; tt.c++; L.st.catches++;
    y.ex = { ids: shuffle(s, EXCUSES.filter(id => !L.ex.some(x => x.pick === id) && !L.Y.some(q => q.ex && q.ex.ids.includes(id)))).slice(0, EXCUSE_CHOICES) /* nobody says what has been said in this round */, until: ms(t + (y.pid ? EXCUSE : span(s, [1, 2.5]))) };
    for (const x of L.tips) if (x.to === y.seat) { x.paid = true; x.secs = Math.round(t - x.at); const q = at(L, x.from); if (q && q.pid) tell(c, find(s, q.pid), { t: 'tl', ev: 'paid', seat: y.seat, n: PAY.samosa }); } // however long it took, and whoever had the ticket then
    for (const q of bare(L)) q.hic = Math.max(q.hic, ms(t + span(s, HIC_HUSH))); /* the others hold their breath: a second hunt, not a second tap */ news(c, 'caught', { seat: y.seat, line: any(s, CAUGHT_LINES) }); you(c, tt); team(c);
  }
  function excuse(c, y, pick, t) { const L = c.s.tl; y.ex = null; y.pick = pick; L.ex.push({ seat: y.seat, pick }); news(c, 'excuse', { seat: y.seat, pick }); you(c, y); ending(c, t); }

  // ----------------------------------------------------------------------------------------------------- the end of a round
  // Not while a check closes or somebody looks for an excuse.
  function ending(c, t) {
    const L = c.s.tl; if (!L || L.ph !== 'play' || L.ring || L.Y.some(y => y.ex)) return;
    if (!bare(L).length) { const has = k => L.Y.some(y => y.wt && y[k]); return settle(c, has('caught') ? has('safe') ? 'none' : 'caught' : has('safe') ? 'safe' : 'left', t, L.end); }
    if (ttOf(L) && ttOf(L).checks < 1) return settle(c, 'checks', t);
    if (t >= L.until) settle(c, 'time', t);
  }
  function settle(c, why, t, by = null) {
    const s = c.s, L = s.tl, R = riders(L), fate = y => y.caught ? 'caught' : y.safe ? 'safe' : y.out ? 'left' : 'free', bareOnes = R.filter(y => y.wt).map(fate), fates = R.filter(y => y.wt || y.had).map(y => ({ seat: y.seat, fate: y.wt ? fate(y) : 'given', stamps: y.ns, bolt: !y.bolt }));
    const away = bareOnes.some(f => f === 'safe' || f === 'free'), left = bareOnes.filter(f => f === 'left').length, tt = ttOf(L), sold = L.tips.filter(x => x.paid).map(x => x.from), pays = [], last = L.n >= L.of;
    for (const y of L.Y) {
      if (!y.pid && y.out) continue;                                         // a simulated passenger whose seat somebody took
      const parts = {}, add = (k, d) => { if (d) parts[k] = d; };
      if (y.tt) { add('catch', y.c * PAY.catch); if (y === tt && !away && bareOnes.length > left) add('all', PAY.all); add('wrong', y.w * PAY.wrong); if (y.out && !Object.keys(parts).length) continue; }
      else { add('stamp', y.ns * PAY.stamp); if (!y.out) { if (sold.includes(y.seat)) add('samosa', PAY.samosa); else if (TEAM_BONUS && away) add('team', PAY.team); } }
      const sum = Object.values(parts).reduce((a, b) => a + b, 0), total = y.pid ? pay(c, find(s, y.pid), sum, 'ticketless') : sum, w = y.pid && L.who.find(w => w.pid === y.pid); if (w) w.tot += total;
      pays.push({ seat: y.seat, parts, total });
    }
    const st = { ...L.st, secs: Math.round((t - L.at) * 10) / 10 }, pids = live(L).filter(y => y.pid && on(s, y)).map(y => y.pid), next = last ? null : capOf(s, L, pids, L.n + 1);
    for (const h of L.holds.slice()) letGo(c, h, t);
    L.sum = { why, by, check: L.check && { seat: L.check.seat, result: L.check.result, ago: Math.round((t - L.check.at) * 10) / 10 }, fates, passes: L.passes.slice(), tips: L.tips.map(x => { const f = fate(R.find(y => y.seat === x.to)); return { from: x.from, to: x.to, kind: x.paid ? 'informer' : x.wt ? 'none' : 'decoy', end: f === 'free' && R.find(y => y.seat === x.to).tk ? x.wt ? 'given' : 'ticket' : f, secs: x.secs }; }), excuses: L.ex.slice(), pay: pays, totals: L.who.map(w => ({ seat: seatOf(s, w.pid), total: w.tot })).filter(w => w.seat).sort((a, b) => b.total - a.total || a.seat - b.seat), next: next ? seatOf(s, next) : null, last, stats: st };
    for (const y of L.Y) { y.hic = null; y.ex = null; y.act = 0; }
    Object.assign(L, { ph: 'sum', at: ms(t), until: ms(t + SUM), inn: [], no: [], ring: null, shut: null, block: {} });
    news(c, 'sum', { tl: body(s) }); for (const y of live(L)) you(c, y);
    if (!pids.length && !live(L).some(y => y.pid && y.off !== null)) over(c, t);                                            // everybody has gone in the meantime
  }

  // ----------------------------------------------------------------------------------------------------- simulated players
  const walkTo = (c, y, p, v, t) => { go(c, y, p.x, p.z, v, t); };
  function rideSim(c, y, t) {
    const s = c.s, L = s.tl, tt = ttOf(L), me = legAt(y.leg, t), coach = playCoach(me.z), foe = pos(c, tt, t), d = dist(me, foe), near = d !== null && d < NEAR, x = rnd(s); if (near && !y.caught) y.act = Math.min(y.act, ms(t + span(s, tt.pid ? WARY_MAN : WARY)));
    if (L.ring && L.ring.seat === y.seat) { if (x < BOLTS) { if (y.bolt) { bolt(c, y, t); if (L.ph === 'play') flee(c, y, foe, RUN * BOLT_X, t); } } else if (x < BOLTS + RUNS) flee(c, y, foe, RUN, t); return; } // the same with a ticket and without: the TT reads it
    if (y.ex) return;
    if (y.goal && t >= y.leg.to) { const k = y.goal; if (t < y.leg.to + STAMP_SEC) { y.act = ms(y.leg.to + STAMP_SEC); return; } y.goal = null; if (!y.stamps.includes(k) && t >= y.sat + STAMP_GAP && dist(me, STAMPS[k]) < .1) { stamp(c, y, k, t); if (s.tl !== L || L.ph !== 'play') return; y.act = ms(t + span(s, [1, 4])); return; } }
    if (y.goal && !near) { y.act = ms(Math.max(t + 1.5, y.leg.to + STAMP_SEC)); return; }                      // on the way to a machine
    if (y.caught || y.tk && x > .85) { const k = foe ? playCoach(foe.z) : null, g = k === null ? 0 : Math.min(coach, k); if (k !== null && Math.abs(k - coach) === 1 && (y.bk === null || t >= y.bk + blockGap(y)) && (y.tk || x < .4)) return block(c, y, g, t); }
    if (!y.caught) {
      const shy = y.shy; y.shy = false; if (shy || near && x < SHY) { y.goal = null; return flee(c, y, foe, tt.pid ? RUN : JOG, t); }
      if (y.tk && y.fakes > 0 && t > L.at + HOLD && (d === null || d < 20) && x < .22) return fake(c, y, t);
      if (y.tip && y.tk && x > .95) { const q = any(s, riders(L).filter(q => q !== y && !q.out && !q.caught)); if (q) return tip(c, y, q, t); }
    }
    if (canPass(y) && y.gives) { const q = riders(L).filter(q => !q.out && !q.caught && !q.tk && !(L.ring && L.ring.seat === q.seat) && q.heard && t - q.heard < HEARD && !(q.pid && q.stamps.length >= STAMPS_SAFE - 1) /* a person who is about to earn one wants to do it */ && coachAt(c, q, t) === coach).map(q => [dist(me, pos(c, q, t)) ?? 0, q]).sort((a, b) => a[0] - b[0])[0]; if (q) { if (q[0] <= PASS_D) return pass(c, y, q[1], t); const p = pos(c, q[1], t), k = (q[0] - 1) / q[0]; walkTo(c, y, { x: me.x + (p.x - me.x) * k, z: me.z + (p.z - me.z) * k }, WALK, t); y.act = ms(Math.max(t + .5, Math.min(y.act, y.leg.to + .3))); return; } } // up to them, then the ticket
    const machines = [3, 4, 5].filter(k => !y.stamps.includes(k) && !(foe && !y.caught && dist(foe, STAMPS[k]) < NEAR)), k = rnd(s) < STAMPERS ? machines.sort((a, b) => dist(me, STAMPS[a]) - dist(me, STAMPS[b]))[0] : 0;
    if (k) { y.goal = k; walkTo(c, y, STAMPS[k], JOG, t); if (y.goal) y.act = ms(Math.max(t + 1.5, y.leg.to + STAMP_SEC)); }
    else if (rnd(s) < .6) { walkTo(c, y, any(s, SPOTS[rnd(s) < .7 && !(foe && playCoach(foe.z) === coach) ? coach : any(s, [3, 4, 5].filter(k => !foe || k !== playCoach(foe.z)))]), WALK, t); y.act = ms(Math.max(y.act, Math.min(y.leg.to, t + 15))); }
  }
  // Away from the TT: the spot that is far from it and near to me.
  function flee(c, y, foe, v, t) { const me = legAt(y.leg, t), spots = [3, 4, 5].flatMap(k => SPOTS[k]).filter(p => dist(p, me) < 24 && dist(p, me) > 2); const best = foe ? spots.sort((a, b) => dist(b, foe) - dist(b, me) * .6 - dist(a, foe) + dist(a, me) * .6)[0] : any(c.s, spots); if (best) walkTo(c, y, best, v, t); }
  // A machine has flashed: it goes there. Whoever it sees standing on that machine (in its own coach, or within EYE) has stamped: that counts like a hiccup, with a ticket or without.
  function flashSim(c, tt, coach, t) {
    const me = legAt(tt.leg, t), was = tt.flash, rest = [3, 4, 5].find(k => k !== coach && k !== was?.from); if (!(was && was.last && t - was.at < FRESH)) tt.flash = was && was.from !== coach && t - was.at < TRAIL ? { coach: rest, from: coach, at: ms(t), last: true } : { coach, from: coach, at: ms(t), last: false }; tt.act = Math.min(tt.act, ms(t + span(c.s, [.5, 1.2])));
    for (const q of riders(c.s.tl)) { const p = !q.out && !q.caught && pos(c, q, t); if (!p || dist(p, STAMPS[coach]) > 1 || playCoach(me.z) !== coach && dist(me, p) > EYE) continue; const m = tt.mem.find(x => x.seat === q.seat); if (m) { m.n++; m.at = t; } else tt.mem.push({ seat: q.seat, n: 1, at: t, ok: false }); }
  }
  // It knows what a TT can know: hiccups near it, flashes, tips, where people are. Never the tickets.
  function huntSim(c, y, t) {
    const s = c.s, L = s.tl, me = legAt(y.leg, t), left = L.until - t, R = riders(L).filter(q => !q.out && !q.caught), sees = p => p && (playCoach(p.z) === playCoach(me.z) || dist(p, me) < EYE), stands = m => { const p = pos(c, at(L, m.seat), t); return !sees(p) ? 0 : y.flash && y.flash.last && t - y.flash.at < TRAIL && dist(p, STAMPS[y.flash.coach]) < 1 ? 2 : [3, 4, 5].some(k => dist(p, STAMPS[k]) < 1) ? 1 : 0; }, sure = m => !m.ok && m.n + (y.hint === m.seat) + stands(m) >= 2;
    y.keen = false; if (L.ring) return;
    for (const q of R) if (!y.mem.some(m => m.seat === q.seat) && stands({ seat: q.seat }) > 1) y.mem.push({ seat: q.seat, n: 0, at: t, ok: false });
    const seen = y.mem.filter(m => !m.ok && R.some(q => q.seat === m.seat) && (m.n > 0 || sure(m))).sort((a, b) => sure(b) - sure(a) || b.at - a.at)[0], q = seen && R.find(q => q.seat === seen.seat);
    const fresh = y.flash && t - y.flash.at < FRESH && !(seen && (sure(seen) && dist(me, pos(c, q, t)) < CLOSE || !y.flash.last && seen.at >= y.flash.at)); // a flash later than the last hiccup, and nobody close whom it is sure of
    if (q && !fresh) {
      const p = pos(c, q, t), d = dist(me, p), go4 = sure(seen) || left <= TT_LAST;
      if (go4 && left > 0 && t >= L.at + TT_FROM && y.checks > 0 && !(q.bu > t) && (d === null || d <= CHECK_D) && !cut(c, y, q, t)) { if (p) walkTo(c, y, p, TT_V, t); return check(c, q, t); }
      if (go4 && d !== null && y.whistles > 0 && playCoach(p.z) === playCoach(me.z) && d > 4 && !(L.shut && L.shut.until > t) && rnd(s) < .35) whistle(c, y, playCoach(me.z), t);
      if (p && d > 1.2) { const k = Math.max(0, d - .9) / d; walkTo(c, y, { x: me.x + (p.x - me.x) * k, z: me.z + (p.z - me.z) * k }, TT_V, t); y.act = ms(Math.min(y.act, Math.max(t + ((y.keen = go4) ? CHASE : 1.5), Math.min(y.leg.to + .2, go4 ? t + 1.2 : Infinity)))); }
      return;
    }
    if (fresh) { const f = STAMPS[y.flash.coach], p = { x: f.x + 1.4, z: f.z }; y.act = ms(Math.min(y.act, t + (y.leg.to > t + 1 ? 1.5 : .9))); y.keen = true; if (y.leg.to <= t && dist(me, p) > .5 || y.leg.to > t && Math.abs(y.leg.z - p.z) > .1) walkTo(c, y, p, TT_V, t); return; } // there, and waits beside the machine
    if (t >= y.leg.to && rnd(s) < .5) walkTo(c, y, any(s, SPOTS[3 + Math.floor(rnd(s) * 3)]), WALK, t);
  }
  return { timers, fire, event, view, gone, back, stop, playing, sim };
}
