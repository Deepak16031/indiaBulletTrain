// Chain pulling: the rules, ported from playlab/games/chain (version 6: rules.mjs, ride5.mjs, bots5.mjs). engine.js makes them with its own tools, as it makes those of Ticketless, and the functions have the same names and meaning:
//   const C = makeChain(tools)      C.timers  C.fire  C.event  C.view  C.gone  C.back  C.stop  C.sim  C.playing          The contract is in chain-shared.js.
// Who pulls, and where it was pulled, are here and in the players' own `you`, nowhere else before the summary.
//
// st.cp = null | { v, id, ph, n, of, by: pid, bys, inn: [pid], no: [pid], at, until, sum,
//   Y: [player], who: [{ pid, lot, tot }],      lot: the weight in the draw, halved each time it falls on them: the same one may pull twice running, and nobody is ever ruled out
//   hold: [{ pid, r, left }],                   people whose work is paused
//   pull: { at, coach } | null, says: [{ from, to, kind }], hat: { pid | null, seat } | null, passed }
// player: { pid | null (simulated), seat, pu (pulls this round), out, off (gone since), co (coach at the pull), pt (null | seat | 0), said, asked, leg, act, goal }
import { ANNOUNCEMENTS, AWAY, AWAY_PLAY, CALM, CHAINS, CHAIN_FAR, CREW, DETOUR, FEWEST, HI, HUSH, JOIN, LATE, LO, PAY, RIDE, RUN, SAYS, SPOTS, SUM, TALK, WALK, isCoach, legAt, playCoach, roundsOf } from './chain-shared.js';
import { HOME } from './coaches.js';
const CV = 1, JITTER = .25, SLACK = 1.5;            // the shape of st.cp; s a press may come early; s a simulated decision may wait for another wake-up
const EVERY = [3.5, 6], LAST = 11, FEW = .7, PULLS = [.05, .25, .9], NEXT_DOOR = .3, STROLL = .55; // the ride: between two decisions; so close to the end a simulated puller goes to the handle; leaves a coach with too few others; the chance to pull by how many others are there; what the rest do
const SURE = .9, SAW = .5, FIRST = [1.5, 9], GAP = [6, 10], CLOSING = 11;                                    // the questions: points before the end only when so sure; how many of those who were there have seen who it was; the first word, the next, the last chance

// ----------------------------------------------------------------------------------------------------- what somebody can conclude, from what they know: pure, for the simulated players and the checks
// facts: { me, others: [seat], ours: bool, mates: [seat], says: [{ from, to, kind }] } -> { [seat]: probability }
export function suspicion({ me, others, ours, mates, says }) {
  const w = Object.fromEntries(others.map(n => [n, 1])), heard = new Set();
  for (const n of others) if (ours !== mates.includes(n)) w[n] = 0;         // pulled here: one of those who were here. Not here: none of them
  for (const { from, to, kind } of says) {
    const k = `${kind} ${from} ${to}`; if (from === me || heard.has(k)) continue; heard.add(k);
    if (kind === 'vouch') { if (to in w) w[to] *= .3; } else if (to === me) { if (from in w) w[from] *= 2; } else if (to in w) w[to] *= 1.8;
  }
  const all = Object.values(w).reduce((a, b) => a + b, 0); for (const n of others) w[n] = all ? w[n] / all : 1 / others.length;
  return w;
}
// Caught: a finger at the puller, and more than at anybody else. A tie lets them go
export function isCaught(puller, fingers) { const n = {}; for (const { to } of fingers) if (to) n[to] = (n[to] || 0) + 1; return (n[puller] || 0) > 0 && Object.keys(n).every(k => +k === puller || n[k] < n[puller]); }

export function makeChain({ rnd, span, any, pay, tell, all, send, fail, find, humans, simSeats, pause, resume, arrival, ms, other }) {
  const on = (s, y) => { if (!y.pid) return true; const p = find(s, y.pid); return !!(p && p.on); }, round = s => s.cp && s.cp.v === CV ? s.cp : null, playing = (s, pid) => !!round(s) && s.cp.hold.some(h => h.pid === pid), seatOf = (s, pid) => { const p = find(s, pid); return p && p.on ? p.seat : 0; };
  const live = L => L.Y.filter(y => !y.out), people = L => live(L).filter(y => y.pid), mine = (L, pid) => L.Y.find(y => !y.out && y.pid === pid), at = (L, seat) => L.Y.find(y => !y.out && y.seat === seat), puller = L => L.Y.find(y => y.pu), going = L => L.ph === 'ride' || L.ph === 'stop';
  const news = (c, ev, m) => all(c, { t: 'cp', ev, ...m }), you = (c, y) => { if (y.pid) tell(c, find(c.s, y.pid), { t: 'cp', ev: 'you', you: y.out ? null : youBody(c.s.cp, y) }); };
  const shuffle = (s, a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd(s) * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  // ----------------------------------------------------------------------------------------------------- bodies
  const hatSeat = (s, h) => h ? h.pid ? seatOf(s, h.pid) || null : h.seat : null;
  function body(s) {
    const L = s.cp, o = { id: L.id, ph: L.ph, n: L.n, of: L.of, by: L.bys, in: (going(L) ? people(L).map(y => y.pid) : L.inn).map(pid => seatOf(s, pid)).filter(Boolean).sort((a, b) => a - b), at: L.at, until: L.until, players: L.Y.map(y => ({ seat: y.seat, ...(y.pid ? {} : { sim: true }), ...(y.out ? { out: true } : {}) })), legs: {}, says: L.says.map(x => ({ ...x })), pointed: live(L).filter(y => y.pt !== null).map(y => y.seat), hat: hatSeat(s, L.hat) };
    for (const y of live(L)) if (y.leg) o.legs[y.seat] = { ...y.leg }; if (L.sum) o.sum = L.sum; return o;
  }
  const canPass = (L, y) => y.pu && L.ph === 'ride' && !L.passed && people(L).length > 1;
  const youBody = (L, y) => ({ role: y.pu ? 'puller' : 'rider', pass: canPass(L, y), says: SAYS - y.said, point: y.pt, seen: L.pull ? seen(L, y) : null });
  const seen = (L, y) => ({ coach: y.co, here: y.co === L.pull.coach, mates: live(L).filter(q => q !== y && q.co === y.co).map(q => q.seat) });
  function view(s, p) { const L = round(s); if (!L) return null; const y = p && p.on ? mine(L, p.pid) : null; return JSON.parse(JSON.stringify({ ...body(s), you: y ? youBody(L, y) : null })); }

  // ----------------------------------------------------------------------------------------------------- where they are
  function pos(c, y, t) { if (y.leg) return legAt(y.leg, t); const q = c.pl && Object.hasOwn(c.pl, y.pid) ? c.pl[y.pid] : null; return q && Number.isFinite(q.x) && Number.isFinite(q.z) ? q : null; }
  const coachAt = (c, y, t) => { const q = pos(c, y, t); return q ? playCoach(q.z) : HOME; };
  function go(c, y, x, z, v, t) { const a = legAt(y.leg, t), d = Math.hypot(x - a.x, z - a.z); if (d < .05) return; y.leg = { x0: ms(a.x), z0: ms(a.z), x: ms(x), z: ms(z), v, at: ms(t), to: ms(t + d / v * DETOUR) }; news(c, 'go', { seat: y.seat, ...y.leg }); }

  // ----------------------------------------------------------------------------------------------------- timers
  function timers(s, f) {
    const L = round(s); if (!L) return; f(L.until, L.until, 'cp', { k: 'phase' }); if (L.ph === 'join') return;
    for (const y of L.Y) { if (y.out) continue; if (y.off !== null) { const t = ms(y.off + (L.ph === 'sum' ? AWAY : AWAY_PLAY)); f(t, t, 'cp', { k: 'away', y }); } if (y.act && going(L)) f(y.act, Math.min(y.act + SLACK, Math.max(y.act, L.until)), 'cp', { k: 'act', y }); }
  }
  function fire(c, { k, y }, t) {
    const L = c.s.cp;
    if (k === 'away') return L.ph === 'sum' ? missed(c, y) : leave(c, y, t);
    if (k === 'act') { y.act = ms(c.now + span(c.s, L.ph === 'ride' ? EVERY : GAP)); return L.ph === 'ride' ? y.pu ? pullSim(c, y, c.now) : roamSim(c, y, c.now) : askSim(c, y, c.now); }
    if (L.ph === 'ride') { const p = puller(L); return p.pid ? settle(c, 'ontime', t) : pulled(c, p, coachAt(c, p, t), t); }
    if (L.ph === 'stop') return settle(c, null, t);
    return L.inn.length ? begin(c, t) : over(c, t);
  }

  // ----------------------------------------------------------------------------------------------------- a match
  function event(c, p, ev) {
    const s = c.s, L = round(s), t = c.now, no = code => fail(c, p.pid, code), y = L && going(L) ? mine(L, p.pid) : null;
    if (ev.do === 'start') {
      if (L || other(s)) return no('playing'); if (s.kind === 'pub' && humans(s).length > 1) return no('shared'); if (arrival(s) - t < LATE) return no('late'); if (humans(s).length + simSeats(s).length < FEWEST) return no('few');
      s.cpn = (s.cpn || 0) + 1;
      s.cp = { v: CV, id: s.cpn, ph: 'join', n: 1, of: 2, by: p.pid, bys: p.seat, inn: [p.pid], no: [], at: ms(t), until: ms(t + JOIN), sum: null, Y: [], who: [], hold: [], pull: null, says: [], hat: null, passed: false };
      news(c, 'open', { cp: body(s) }); return answered(c, t);
    }
    if (ev.do === 'join' || ev.do === 'again' || ev.do === 'quit') {
      if (ev.do === 'quit' && y) return leave(c, y, t);
      if (!L || going(L)) return no('phase'); const q = mine(L, p.pid), yes = ev.do === 'quit' ? false : ev.on;
      if (typeof yes !== 'boolean') return no('pick'); if (ev.do === 'again' && !q) return no('phase'); if (yes && s.kind === 'pub' && !q && L.by !== p.pid) return no('shared');
      const was = L.inn.includes(p.pid); L.inn = L.inn.filter(x => x !== p.pid); L.no = L.no.filter(x => x !== p.pid); (yes ? L.inn : L.no).push(p.pid);
      if (was !== yes) news(c, 'in', { in: body(s).in }); if (!yes && q) { q.out = true; you(c, q); release(c, [p.pid], t); }
      return answered(c, t);
    }
    if (!['pull', 'pass', 'say', 'point'].includes(ev.do)) return no('what'); if (!y) return no('phase');
    if (ev.do === 'pull' || ev.do === 'pass') {
      if (!y.pu || L.ph !== 'ride') return no('phase');
      if (ev.do === 'pass') { if (!canPass(L, y)) return no('spent'); return passLot(c, y); }
      if (!isCoach(ev.coach)) return no('pick'); if (t < L.at + CALM - JITTER) return no('early');
      const q = pos(c, y, t), h = CHAINS[ev.coach], reach = CHAIN_FAR + (+q?.slack || 0) + Math.max(0, +q?.age || 0) * RUN * (q?.sure === false ? 1 : 0); if (c.pl && !q || q && Math.hypot(q.x - h.x, q.z - h.z) > reach) return no('far');
      return pulled(c, y, ev.coach, t);
    }
    if (L.ph !== 'stop') return no('phase'); if (t < L.at + HUSH - JITTER) return no('early');
    const q = Number.isInteger(ev.seat) ? at(L, ev.seat) : null;
    if (ev.do === 'say') { if (!q || q === y) return no('seat'); if (ev.kind !== 'vouch' && ev.kind !== 'blame') return no('pick'); if (y.said >= SAYS) return no('spent'); return say(c, y, q.seat, ev.kind); }
    if (y.pt !== null) return no('spent'); if (ev.seat !== 0 && (!q || q === y)) return no('seat'); return point(c, y, ev.seat, t);
  }
  function answered(c, t) {
    const s = c.s, L = s.cp, asked = L.ph === 'join' ? humans(s).map(p => p.pid) : people(L).filter(y => on(s, y)).map(y => y.pid); if (L.ph === 'sum' && live(L).some(y => y.off !== null)) return;
    if (asked.every(pid => L.inn.includes(pid) || L.no.includes(pid))) return L.inn.length ? begin(c, t) : over(c, t);
  }
  const draw = (s, l) => { let k = rnd(s) * l.reduce((n, w) => n + w.lot, 0); for (const w of l) if ((k -= w.lot) < 0) return w; return l[l.length - 1]; };
  function begin(c, t) {
    const s = c.s, L = s.cp, pids = L.inn.filter(pid => seatOf(s, pid)), n = L.ph === 'join' || L.sum.last ? 1 : L.n + 1, sims = shuffle(s, simSeats(s)).sort((a, b) => (b === L.hat?.seat) - (a === L.hat?.seat) || s.P.some(p => p.seat === a) - s.P.some(p => p.seat === b)).slice(0, Math.max(0, CREW - pids.length)), few = pids.length + sims.length < FEWEST;
    if (!pids.length || few || arrival(s) - t < LATE) { for (const pid of pids) fail(c, pid, few ? 'few' : 'late'); return over(c, t); }
    if (n === 1) { for (const w of L.who) w.tot = 0; L.passed = false; if (L.ph === 'join') L.hat = null; }
    for (const pid of pids) if (!L.who.some(w => w.pid === pid)) L.who.push({ pid, lot: 1, tot: 0 });
    let who; if (pids.length < 2) who = n === 2 ? pids[0] : null; else { const w = draw(s, L.who.filter(w => pids.includes(w.pid))); w.lot /= 2; who = w.pid; } // among friends always one of them; alone you pull in the second round
    const seat = who ? 0 : any(s, sims), base = { pu: false, out: false, off: null, co: null, pt: null, said: 0, asked: 0 }, two = shuffle(s, [HOME, any(s, [LO, HI])]), spots = two.map(k => shuffle(s, SPOTS[k])); // simulated players begin in two neighbouring coaches
    const Y = [...pids.map(pid => ({ pid, seat: seatOf(s, pid), ...base, pu: pid === who })), ...sims.map((k, i) => { const p = spots[i % 2].pop(); return { pid: null, seat: k, ...base, pu: k === seat, leg: { x0: p.x, z0: p.z, x: p.x, z: p.z, v: WALK, at: ms(t), to: ms(t) }, act: ms(t + span(s, [3, 7])), goal: null }; })].sort((a, b) => a.seat - b.seat);
    if (L.ph === 'sum') s.cpn = (s.cpn || 0) + 1;
    Object.assign(L, { id: s.cpn, ph: 'ride', n, of: Math.max(n, roundsOf(pids.length)), inn: [], no: [], at: ms(t), until: ms(t + RIDE), sum: null, Y, pull: null, says: [] });
    news(c, 'ride', { cp: body(s) }); for (const y of Y) you(c, y);
    release(c, L.hold.map(h => h.pid).filter(pid => !pids.includes(pid)), t);
    const fresh = pids.filter(pid => !playing(s, pid)); for (const pid of fresh) L.hold.push({ pid, r: null, left: 0 }); for (const pid of fresh) Object.assign(L.hold.find(h => h.pid === pid), pause(c, find(s, pid), t));
  }
  function release(c, pids, t) { const L = c.s.cp, back = L ? L.hold.filter(h => pids.includes(h.pid)) : []; if (!back.length) return; L.hold = L.hold.filter(h => !back.includes(h)); resume(c, back, t); }
  function over(c, t) { const s = c.s, back = s.cp.hold; s.cp = null; news(c, 'over', {}); if (back.length) resume(c, back, t); }
  function stop(c) { if (!c.s.cp) return; c.s.cp = null; news(c, 'over', {}); }

  // ----------------------------------------------------------------------------------------------------- people come and go
  function leave(c, y, t) {
    const L = c.s.cp; y.out = true; news(c, 'left', { seat: y.seat }); you(c, y); if (!L.Y.some(q => q.pid && !q.out)) return over(c, t);
    if (y.pu && L.ph === 'ride') settle(c, 'left', t); else if (L.ph === 'stop') enough(c, t); else { const p = puller(L); if (p.pid) you(c, p); /* perhaps nobody is left to pass it to */ }
    if (y.pid) release(c, [y.pid], t);
  }
  function gone(c, p, taken) {
    const s = c.s, L = round(s), t = c.now; if (!L) return; const y = mine(L, p.pid);
    if (going(L)) { if (y && taken) leave(c, y, t); else if (y && y.off === null) y.off = ms(t); return; }
    if (L.ph === 'sum' && y && !taken) { if (y.off === null) y.off = ms(t); if (L.inn.includes(p.pid)) news(c, 'in', { in: body(s).in }); return; }
    const was = L.inn.length; L.inn = L.inn.filter(x => x !== p.pid); if (y) y.off = null; if (L.inn.length !== was) news(c, 'in', { in: body(s).in }); if (humans(s).length) answered(c, t);
  }
  function missed(c, y) { const L = c.s.cp; y.off = null; L.inn = L.inn.filter(x => x !== y.pid); if (humans(c.s).length) answered(c, c.now); }
  const sim = (s, seat) => { const L = round(s); return !!(L && going(L) && L.Y.some(y => !y.out && !y.pid && y.seat === seat)); };
  function back(c, p) {
    const L = round(c.s); if (!L || L.ph === 'join') return; const y = mine(L, p.pid); if (y) y.off = null;
    if (L.ph === 'sum') { if (y && L.inn.includes(p.pid)) news(c, 'in', { in: body(c.s).in }); if (y) answered(c, c.now); return; }
    const q = L.Y.find(y => !y.out && !y.pid && y.seat === p.seat); if (q) leave(c, q, c.now);
  }

  // ----------------------------------------------------------------------------------------------------- the ride and the pull
  function passLot(c, y) { const s = c.s, L = s.cp, l = L.who.filter(w => w.pid !== y.pid && people(L).some(q => q.pid === w.pid)), w = draw(s, l), q = mine(L, w.pid); L.who.find(w => w.pid === y.pid).lot *= 2; w.lot /= 2; L.passed = true; y.pu = false; q.pu = true; you(c, y); you(c, q); }
  function pulled(c, y, coach, t) {
    const s = c.s, L = s.cp; for (const q of live(L)) { q.co = coachAt(c, q, t); if (q.leg) { const a = legAt(q.leg, t); q.leg = { x0: ms(a.x), z0: ms(a.z), x: ms(a.x), z: ms(a.z), v: q.leg.v, at: ms(t), to: ms(t) }; q.act = ms(t + HUSH + span(s, FIRST)); q.goal = null; } }
    y.co = coach; Object.assign(L, { ph: 'stop', at: ms(t), until: ms(t + HUSH + TALK), pull: { at: ms(t), coach } }); news(c, 'stop', { cp: body(s) }); for (const q of live(L)) you(c, q);
  }
  const others = (c, y, k, t) => live(c.s.cp).filter(q => q !== y && coachAt(c, q, t) === k).length;
  const nextTo = (s, k) => k === HOME ? any(s, [LO, HI]) : HOME;
  function roamSim(c, y, t) { const s = c.s, k = coachAt(c, y, t); if (y.leg.to > t) return; const r = rnd(s); if (r < NEXT_DOOR + STROLL) { const p = any(s, SPOTS[r < NEXT_DOOR ? nextTo(s, k) : k]); go(c, y, p.x, p.z, WALK, t); } }
  // A simulated puller likes company: with others around it can be any of them
  function pullSim(c, y, t) {
    const s = c.s, L = s.cp, k = coachAt(c, y, t), n = others(c, y, k, t), last = L.until - t < LAST; if (y.goal) return y.leg.to <= t + .01 ? pulled(c, y, k, t) : void (y.act = ms(y.leg.to + .3)); if (y.leg.to > t && !last) return;
    if (!last && n < 2 && rnd(s) < FEW) { const p = any(s, SPOTS[nextTo(s, k)]); return go(c, y, p.x, p.z, WALK, t); }
    if (last || t >= L.at + CALM && rnd(s) < PULLS[Math.min(n, 2)]) { const h = CHAINS[k]; y.goal = 'pull'; go(c, y, h.sx, h.sz, WALK, t); y.act = ms(Math.max(L.at + CALM, y.leg.to) + span(s, [.6, 1.8])); return; }
    roamSim(c, y, t);
  }

  // ----------------------------------------------------------------------------------------------------- the questions
  const lone = L => people(L).length < 2, judges = (L, y) => !!y.pid || !people(L).some(q => !q.pu) || people(L).length === 2; // simulated players point when no person is there to do it, and as a jury between two people
  function say(c, y, to, kind) { const L = c.s.cp; y.said++; L.says.push({ from: y.seat, to, kind }); news(c, 'say', { from: y.seat, to, kind }); you(c, y); }
  function point(c, y, to, t) { y.pt = to; news(c, 'pointed', { seat: y.seat }); you(c, y); enough(c, t); }
  function enough(c, t) { // all people have pointed: the simulated ones who still have to are quick now, then the round is over
    const s = c.s, L = s.cp; if (people(L).some(y => y.pt === null)) return; const wait = live(L).filter(y => !y.pid && y.pt === null && judges(L, y)); if (!wait.length) return settle(c, null, t);
    for (const y of wait) y.act = ms(Math.min(y.act, t + span(s, [.6, 2.6])));
  }
  const factsOf = (L, y) => ({ me: y.seat, others: live(L).filter(q => q !== y).map(q => q.seat), ours: y.co === L.pull.coach, mates: live(L).filter(q => q !== y && q.co === y.co).map(q => q.seat), says: L.says });
  const top = (s, w) => { const m = Math.max(...Object.values(w)); return { seat: +any(s, Object.keys(w).filter(k => w[k] > m - 1e-9)), p: m }; };
  function askSim(c, y, t) {
    const s = c.s, L = s.cp; if (y.pt !== null) return void (y.act = 0); const f = factsOf(L, y), may = judges(L, y), closing = L.until - t < CLOSING || people(L).every(q => q.pt !== null), talks = lone(L) && y.said < 2; y.asked++;
    if (y.pu) { // blames somebody who could have done it, whoever is under fire already
      const l = f.mates.length ? f.mates : f.others, w = Object.fromEntries(l.map(k => [k, 1 + L.says.filter(x => x.kind === 'blame' && x.to === k).length])), v = top(s, w).seat; if (may && (closing || y.asked > 2)) return point(c, y, v, t); if (talks) { const kind = !y.said && f.mates.length && rnd(s) < .4 ? 'vouch' : 'blame'; say(c, y, kind === 'vouch' ? any(s, f.mates) : v, kind); } return; /* one friendly word now and then, as the honest ones have: or blaming alone would give them away */
    }
    const w = suspicion(f), a = top(s, w); if (may && (closing || a.p > SURE && y.asked > 1)) return point(c, y, a.p * PAY.right + (1 - a.p) * PAY.wrong > 0 ? a.seat : 0, t); if (!talks) return;
    const clear = (f.ours ? [] : f.mates).filter(k => !L.says.some(x => x.kind === 'vouch' && x.to === k)); // only what they have seen themselves
    if (a.p > .7) say(c, y, a.seat, 'blame'); else if (clear.length) say(c, y, any(s, clear), 'vouch'); else if (a.p > .45) say(c, y, a.seat, 'blame');
    else if (f.ours && f.mates.length && !y.said && (y.asked > 1 || rnd(s) < .5)) { const p = puller(L); say(c, y, !p.pid && !p.out && rnd(s) < SAW ? p.seat : any(s, f.mates), 'blame'); } // was there and cannot know: a guess, better than a blind one, for some do see who stands at the handle. Or a lone rider with three around them would hear nothing at all
  }

  // ----------------------------------------------------------------------------------------------------- the end of a round
  function settle(c, why, t) {
    const s = c.s, L = s.cp, p = puller(L); if (!why) for (const y of live(L)) if (!y.pid && y.pt === null && judges(L, y)) { const w = suspicion(factsOf(L, y)), a = top(s, w); y.pt = y.pu ? 0 : a.p * PAY.right + (1 - a.p) * PAY.wrong > 0 ? a.seat : 0; }
    const fingers = L.Y.filter(y => y.pt !== null).map(y => ({ from: y.seat, to: y.pt })), end = why || (isCaught(p.seat, fingers) ? 'caught' : 'away'), rows = [];
    if (!why) L.hat = end === 'caught' ? { pid: p.pid, seat: p.seat } : null; else L.hat = null;
    for (const y of people(L)) {
      const parts = {}; if (!why) { if (y.pu) { if (end === 'away') parts.away = PAY.away; } else if (y.pt) parts[y.pt === p.seat ? 'right' : 'wrong'] = y.pt === p.seat ? PAY.right : PAY.wrong; }
      const q = find(s, y.pid), total = q ? pay(c, q, Object.values(parts).reduce((a, b) => a + b, 0), 'chain') : 0; L.who.find(w => w.pid === y.pid).tot += total; rows.push({ seat: y.seat, parts, total });
    }
    const totals = people(L).map(y => ({ seat: y.seat, total: L.who.find(w => w.pid === y.pid).tot })).sort((a, b) => b.total - a.total || a.seat - b.seat);
    L.sum = { why: end, puller: p.seat, coach: L.pull ? L.pull.coach : null, fingers, line: end === 'caught' ? any(s, ANNOUNCEMENTS) : null, pay: rows, totals, last: L.n >= L.of }; Object.assign(L, { ph: 'sum', at: ms(t), until: ms(t + SUM), inn: [], no: [] });
    news(c, 'sum', { cp: body(s) });
  }
  return { timers, fire, event, view, gone, back, stop, playing, sim };
}
