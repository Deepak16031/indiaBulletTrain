// One coach of the party train, played by a few scripted people, told as a story for one seat.
// Nothing is slept through: the trip is computed, not waited for. Same arguments, same story.
//
//   node tools/engine-play.mjs --seat 2 --from dep-90 --minutes 12
//
//   --seat N        whose messages to print (1..players; default 2). 0: every message, with the seat it went to
//   --from WHEN     where the story starts: dep-90, dep+600, thane-30 (30 s before the stop at Thane), end-120 (default dep-90)
//   --minutes M     how long it runs (default 12)
//   --players N     scripted people, 1 to 6 (default 4). They board in seat order
//   --dep HH        which departure of the day, hour in India: 0 3 6 ... 21 (default 12, from Mumbai)
//   --seed N        the coach's seed (default 508)
//   --kind pub|pvt  public (default) or private coach
//   --json          print the raw messages instead of sentences
//   --quiet         leave out the lines that are only state (roles, orders, menu, wallet)
//
// The cast (seat = the order they board):
//   1  drives: raises a hand for the cab at once, knows most cards, brakes within a few tenths of a second
//   2  rides, then examines: a passenger at first, raises a hand for TT twenty seconds after the departure, orders chai now and then
//   3  pantry: pours carefully; steps out of the door for half a minute in the fifth minute (the role waits 10 s, then moves on)
//   4  boards a minute late, wants to drive too (so the chart has a queue), asks for the horn, treats the bay once
//   5, 6  passengers who talk, order and wave the green flag
// Lines starting with `>` are what the watched seat itself does.
import * as E from '../src/party/engine.js';
import * as C from '../src/party/content.js';

const args = process.argv.slice(2), arg = (k, d) => { const i = args.indexOf(k); return i < 0 ? d : args[i + 1]; }, has = k => args.includes(k);
if (has('--help') || has('-h')) { console.log('node tools/engine-play.mjs [--seat 2] [--from dep-90] [--minutes 12] [--players 4] [--dep 12] [--seed 508] [--kind pub|pvt] [--json] [--quiet]'); process.exit(0); }
const die = text => { console.error(text); process.exit(2); };
const N = Math.round(+arg('--players', 4)), SEAT = Math.round(+arg('--seat', 2)), MINUTES = +arg('--minutes', 12), SEED = +arg('--seed', 508) >>> 0, KIND = arg('--kind', 'pub') === 'pvt' ? 'pvt' : 'pub';
if (!(N >= 1 && N <= 6)) die('--players: 1 to 6'); if (!(SEAT >= 0 && SEAT <= N)) die(`--seat: 0 (everybody) or 1 to ${N}`); if (!(MINUTES > 0 && MINUTES <= 400)) die('--minutes: more than 0, at most 400');
const JSON_OUT = has('--json'), QUIET = has('--quiet');

// ---------------------------------------------------------------- the trip
const IST = 19800, DAY = 86400, DAY0 = Math.floor(1798000000 / DAY) * DAY - IST;      // a fixed day (a midnight in India), so that a story can be repeated
const hour = +arg('--dep', 12); if (![0, 3, 6, 9, 12, 15, 18, 21].includes(hour)) die('--dep: 0, 3, 6, 9, 12, 15, 18 or 21');
const st = E.create({ seed: SEED, dep: DAY0 + hour * 3600, kind: KIND, cap: 6, voice: true }), DEP = st.dep, TR = E.scheduleOf(DEP);
function when(text) {
  const m = /^([a-z]+)([+-]\d+(?:\.\d+)?)?$/.exec(String(text)); if (!m) die('--from: dep-90, dep+600, thane-30, end-120');
  const stop = TR.stops.find(s => s.id === m[1]), base = m[1] === 'dep' ? DEP : m[1] === 'end' ? TR.arr : stop ? (stop.arr === null ? DEP : stop.arr) : null;
  if (base === null) die(`--from: "${m[1]}" is not dep, end or one of ${TR.stops.map(s => s.id).join(' ')}`);
  return base + (+m[2] || 0);
}
const T0 = when(arg('--from', 'dep-90')), T1 = T0 + MINUTES * 60;

// ---------------------------------------------------------------- randomness of the cast (not the engine's)
let seedA = (SEED ^ 0x9E3779B9) >>> 0;
const rnd = () => { seedA = (seedA + 0x6D2B79F5) >>> 0; let t = Math.imul(seedA ^ seedA >>> 15, seedA | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const between = (a, b) => a + rnd() * (b - a), one = list => list[Math.floor(rnd() * list.length)];

// ---------------------------------------------------------------- the cast
const TAGS = ['ASH', 'BEL', 'CHI', 'DEV', 'ESH', 'FAR'], TEXT = ['Asha', 'Bela', 'Chirag', 'Dev', 'Esha', 'Farid'];
const cast = Array.from({ length: N }, (x, i) => ({
  i, seat: i + 1, pid: `play-${SEED}-seat-${i + 1}`, on: false, role: null, phase: null, wallet: 0, menu: [],
  name: { title: C.TITLES[(SEED + i * 7) % C.TITLES.length].id, tag: TAGS[i], ...(KIND === 'pvt' ? { text: TEXT[i] } : {}) },
}));
const byPid = new Map(cast.map(p => [p.pid, p]));
const agenda = [];                                                    // [{ at, n, fn }]: what the cast will do, in time order
let serial = 0;
const plan = (at, fn) => agenda.push({ at, n: serial++, fn });
const CARD = Object.fromEntries(C.DRIVER.calls.map(k => [k.id, k.answer]));
// What a careful TT finds on a simulated passenger's ticket: true = check it.
function doubtful(tk, phase) {
  const ids = TR.stops.map(s => s.id), from = ids.indexOf(tk.from), to = ids.indexOf(tk.to), i = phase ? phase.i : 1, standing = phase && phase.p === 'station';
  return tk.kind !== 'ticket' || tk.cls !== 'seat' || tk.seat > 50 || tk.train !== DEP || to < 0 || from === to || to < from || to < i || from > (standing ? i : i - 1);
}

// ---------------------------------------------------------------- telling it
const clock = t => { const d = t - DEP, a = Math.abs(d), m = Math.floor(a / 60), s = a - m * 60; return `${d < 0 ? '-' : '+'}${String(m).padStart(2, '0')}:${s.toFixed(1).padStart(4, '0')}`; };
const rel = t => t === null || t === undefined ? '?' : clock(t).replace(/\.\d$/, '');
const station = id => E.textOf('LOG', 'arrived', { station: id }).replace(/^Arrived at (.*?)\. .*$/, '$1') || id;   // the name the engine's helper gives a station
const person = (seat, name) => seat === 0 ? 'somebody down the coach' : seat === null || seat === undefined ? 'the computer' : name ? `seat ${seat} (${E.textOf('LOG', 'boarded', { name }).replace(/ boarded$/, '')})` : `seat ${seat}`;
const item = id => { const x = [...C.MENU.staples, ...C.MENU.regional, ...C.MENU.specials].find(x => x.id === id); return x ? x.name : id; };
const roleName = r => (C.ROLES.find(x => x.id === r) || { label: r }).label;
const ticketText = tk => tk.kind !== 'ticket' ? `a ${tk.kind} ticket` : `${station(tk.from)} to ${station(tk.to)}, the ${E.textOf('DRIVER', 'record', { time: tk.train, m: '', station: '' }).replace(/^.*, /, '')} train, ${tk.cls} ${tk.seat}`;
const phaseText = ph => ph.p === 'boarding' ? `at the platform in ${station(ph.station)}, leaves at ${rel(ph.dep)}, chart at ${rel(ph.chart)}`
  : ph.p === 'running' ? `running from ${station(ph.last)} to ${station(ph.next)}: brakes at ${rel(ph.brake)}, stops at ${rel(ph.arr)}`
    : ph.p === 'approach' ? `braking for ${station(ph.next)}, stops at ${rel(ph.arr)}`
      : ph.p === 'station' ? `standing at ${station(ph.station)}, leaves at ${rel(ph.dep)} for ${station(ph.next)}`
        : ph.p === 'ended' ? `arrived at ${station(ph.station)}, the coach closes at ${rel(ph.closes)}` : 'the coach is closed';
const rolesText = R => ['driver', 'tt', 'pantry'].map(r => { const x = R[r]; return `${roleName(r)}: ${x.seat ? 'seat ' + x.seat + (x.away ? ' (away)' : '') + (x.ends ? ' till ' + rel(x.ends) : ' (working on)') : 'simulated'}${x.offer ? `, offered to seat ${x.offer}` : ''}${x.queue.length ? `, waiting: ${x.queue.join(' ')}` : ''}`; }).join(' · ');
const ordersText = O => O.length ? O.map(o => `#${o.id} ${item(o.item)}${o.n > 1 ? ' x' + o.n : ''} for ${o.seat ? 'seat ' + o.seat : 'down the coach'}${o.treat ? ' (treat)' : ''}`).join(', ') : 'none';
const menuText = M => `${station(M.at)}: ` + M.items.map(x => `${item(x.id)} ${x.price}${x.stock !== undefined ? ` (${x.stock} left)` : ''}`).join(', ');
const WHY = { stamp: 'stamp', stop: 'a good stop', call: 'the job', fine: 'fine', sorry: 'apology', bluff: 'bluff', wave: 'honest passengers waved on', order: 'order', horn: 'horn', flag: 'green flag', announce: 'announcement', pour: 'served' };
const STATE_ONLY = new Set(['roles', 'orders', 'menu', 'wallet']);
const open = new Map();                                               // the watched seat's open calls, to tell a result by its call

function sentence(m) {
  switch (m.t) {
    case 'welcome': return [
      m.you ? `welcome: seat ${m.you.seat}, ${person(m.you.seat, m.you.name).replace(/^seat \d+ \((.*)\)$/, '$1')}, ${m.you.wallet} chillar${m.you.role ? ', ' + roleName(m.you.role) : ''}${m.you.stamps.length ? ', stamps: ' + m.you.stamps.map(station).join(' ') : ''}` : 'welcome (not aboard)',
      `    the train: ${phaseText(m.phase)}`,
      `    the bay: ` + m.seats.map(x => x.sim ? `${x.seat} ${E.textOf('LOG', 'boarded', { bot: x.bot }).replace(/ boarded$/, '')} (simulated)` : `${x.seat} ${person(x.seat, x.name).replace(/^seat \d+ \((.*)\)$/, '$1')}`).join(' | '),
      `    the crew: ${rolesText(m.roles)}`,
      `    the menu at ${menuText(m.menu)}`,
      ...(m.log.length ? [`    the log so far: ${m.log.length} lines, the last: "${E.textOf(m.log[m.log.length - 1].src, m.log[m.log.length - 1].id, m.log[m.log.length - 1].v)}"`] : []),
    ].join('\n' + ' '.repeat(12));
    case 'join': return `${person(m.seat, m.name)} boards`;
    case 'leave': return `seat ${m.seat} is gone${m.hold ? ` (the ${roleName(m.hold)}'s place is kept for 10 s)` : ''}${m.bot ? `; ${E.textOf('LOG', 'boarded', { bot: m.bot }).replace(/ boarded$/, '')} sits down again` : ''}`;
    case 'rename': return `seat ${m.seat} is now called ${person(m.seat, m.name).replace(/^seat \d+ \((.*)\)$/, '$1')}`;
    case 'roles': return `crew  ${rolesText(m.roles)}`;
    case 'orders': return `orders  ${ordersText(m.orders)}`;
    case 'menu': return `menu  ${menuText(m.menu)}`;
    case 'phase': return `TRAIN  ${phaseText(m.phase)}`;
    case 'fx': return m.kind === 'horn' ? `HORN  by ${m.seat ? 'seat ' + m.seat : 'the computer'}${m.req ? `, for seat ${m.req}` : ''}` : m.kind === 'chime' ? 'chime' : m.kind === 'flag' ? `GREEN FLAG  waved by ${m.seat ? 'seat ' + m.seat : 'the simulated guard'}` : `(${m.kind})`;
    case 'said': return `${m.pa ? 'PA, ' + (m.seat ? 'seat ' + m.seat : 'the recording') : m.sim ? `seat ${m.seat}, ${E.textOf('LOG', 'boarded', { bot: m.bot }).replace(/ boarded$/, '')}` : 'seat ' + m.seat}: "${E.textOf(m.src, m.line, {})}"`;
    case 'voice': return `seat ${m.seat} turns the microphone ${m.on ? 'on' : 'off'}`;
    case 'muted': return `the coach has muted seat ${m.seat}`;
    case 'log': return `LOG  ${E.textOf(m.src, m.id, m.v)}`;
    case 'stamp': return `STAMP  ${station(m.station)} (+${m.pay} for everybody aboard)`;
    case 'wallet': return `wallet ${m.v} (${m.d > 0 ? '+' : ''}${m.d}, ${WHY[m.why] || m.why})`;
    case 'offer': return m.ttl ? `OFFER  your turn as ${roleName(m.role)}: accept before ${rel(m.until)}` : `the offer of ${roleName(m.role)} is withdrawn`;
    case 'shift': return `CHART  ${roleName(m.role)}: ` + ({ up: `you are up, till ${rel(m.ends)}`, renewed: `nobody waits, you carry on till ${rel(m.ends)}`, over: 'your shift is over', queued: 'your hand is up', passed: 'you missed your turn, back of the queue', lapsed: 'offer missed, your hand is lowered', relieved: `two calls missed: relieved, locked out till ${rel(m.until)}` }[m.ev] || m.ev);
    case 'ticket': return m.tk ? `TICKET  yours, hidden from the others: ${ticketText(m.tk)}. ${m.fault ? E.textOf('TICKETS.faults.deal', m.fault, m.v) : C.TICKETS.valid.deal}` : 'your ticket is collected';
    case 'call': {
      const head = `CALL #${m.id} (${m.ttl} s)  `;
      if (m.kind === 'card') return head + `cab: "${E.textOf('DRIVER.calls', m.card, m.v)}"`;
      if (m.kind === 'vigil') return head + `cab: ${C.DRIVER.vigilance}`;
      if (m.kind === 'brake') return head + `cab: brake for ${station(m.station)}, tap when the ring closes at ${clock(m.target)}`;
      if (m.kind === 'depart') return head + `cab: right away from ${station(m.station)}, tap to start`;
      if (m.kind === 'hornreq') return head + `cab: seat ${m.seat} asks for the horn`;
      if (m.kind === 'ticket') return head + (m.tk ? `ticket of a passenger down the coach: ${ticketText(m.tk)}` : `${person(m.seat, m.name)}: ${E.textOf('TICKETS.reactions.tt', m.react, m)} Wave on or check?`);
      if (m.kind === 'pour') return head + `pantry: ${item(m.item)}${m.n > 1 ? ' x' + m.n : ''} for ${m.seat ? 'seat ' + m.seat : 'down the coach'}${m.line ? ` ("${E.textOf('PANTRY.orders', m.line, m)}")` : ''}, pour to ${m.c.toFixed(2)} ± ${m.hw}`;
      if (m.kind === 'react') return head + `the ${m.tt ? 'TT (seat ' + m.tt + ')' : 'simulated TT'} is at your seat: ${m.reactions.map(r => E.textOf('TICKETS.reactions', r, {})).join(' / ')}`;
      if (m.kind === 'announce') return head + `the microphone is yours before ${station(m.station)}: ` + m.lines.map((l, k) => `(${k + 1}) "${E.textOf('ANNOUNCE', l, m)}"`).join(' ');
      if (m.kind === 'flag') return head + `green flag at ${station(m.station)}: the first tap sends the train off`;
      return head + m.kind;
    }
    case 'result': {
      if (m.order !== undefined) return `SERVED  ${item(m.item)}${m.n > 1 ? ' x' + m.n : ''}${m.treat ? ` (a treat from seat ${m.treat})` : ''} by ${m.by ? 'seat ' + m.by : 'the simulated pantry'}: ${m.grade}. "${m.line ? E.textOf(m.line.src, m.line.id, {}) : ''}"`;
      if (m.ticket !== undefined) return 'YOUR TICKET  ' + ({ caught: `checked and caught: ${m.pay}`, sorry: `checked, and it was good: +${m.pay} with apologies`, waved: 'waved on (the truth comes out when the TT\'s shift ends)', bluff: `the shift is over and nobody caught you: +${m.pay}` }[m.how] || m.how);
      const k = open.get(m.call), what = k ? k.kind : 'call';
      const tail = (m.pay ? ` ${m.pay > 0 ? '+' : ''}${m.pay}.` : '') + (m.line ? ` "${E.textOf(m.line.src, m.line.id, m.v || {})}"` : '') + (m.fault ? ` [${E.textOf('TICKETS.faults.tell', m.fault, m.fv)}]` : '');
      if (m.void) return `call #${m.call} (${what}) is withdrawn`;
      if (m.why === 'missed') return `MISSED  #${m.call} (${what}).` + tail;
      if (m.why === 'late') return `#${m.call}: somebody else waved the flag first`;
      if (m.why === 'later') return `#${m.call}: waved on. Whether that was right comes out at the end of the shift`;
      if (m.m !== undefined) return `STOP  ${m.m.toFixed(1)} m ${m.m < .5 ? 'on the mark' : m.sign < 0 ? 'short' : 'past'}.` + tail;
      if (m.grade) return `POURED  #${m.call}: ${m.grade}.` + tail;
      return `#${m.call} (${what}): ${m.ok ? 'right.' : 'wrong.'}` + tail;
    }
    case 'err': return `refused: ${m.code}${m.role ? ' (' + m.role + ')' : ''}${m.until ? ' till ' + rel(m.until) : ''}`;
    case 'end': return `END  ${m.summary.stamps.length} stamps, ${m.summary.chillar} chillar, ${m.summary.shifts} shift(s)${m.summary.best ? `, best stop ${m.summary.best.m} m at ${station(m.summary.best.station)}` : ''}, caught ${m.summary.caught}, bluffs ${m.summary.bluffs}, served ${m.summary.served}, tasted: ${m.summary.tasted.map(item).join(', ') || 'nothing'}`;
    case 'pong': return 'pong'; case 'full': return 'the coach is full'; case 'moved': return 'this id joined from another connection'; case 'rtc': return `voice signalling from seat ${m.from}`;
    default: return JSON.stringify(m);
  }
}
let printed = 0;
function print(t, to, m) {
  if (QUIET && STATE_ONLY.has(m.t)) return;
  printed++;
  if (JSON_OUT) return console.log(`${clock(t)} ${SEAT ? '' : (to === '*' ? '*' : to) + ' '}${JSON.stringify(m)}`);
  console.log(`${clock(t)}  ${SEAT ? '' : (to === '*' ? 'all   ' : 'seat ' + to) + '  '}${sentence(m)}`);
}
const ACTS = { hand: ev => ev.role ? `raise a hand for ${roleName(ev.role)}` : 'lower the hand', accept: () => 'accept the offer', drop: () => 'step down', order: ev => `order ${item(ev.item)}${ev.treat ? ' for the whole bay' : ''}`, horn: () => 'horn', say: ev => `say "${E.textOf('SAY', ev.line, {})}"`, answer: ev => `answer #${ev.call}: ${typeof ev.pick === 'number' ? 'pour to ' + ev.pick.toFixed(2) : ev.pick === undefined ? 'tap' : ev.pick}${ev.ms !== undefined && Math.abs(ev.ms) < 5000 ? ` (${ev.ms > 0 ? '+' : ''}${Math.round(ev.ms)} ms)` : ''}`, join: () => 'board', gone: () => 'the connection drops', voice: ev => `microphone ${ev.on ? 'on' : 'off'}` };

// ---------------------------------------------------------------- the host: deliver, and let the cast react
let now = T0;
function feed(ev) {
  const actor = ev.pid ? byPid.get(ev.pid) : null;
  if (actor && SEAT && actor.seat === SEAT && !JSON_OUT && ACTS[ev.t]) console.log(`${clock(now)}  > ${ACTS[ev.t](ev)}`);
  const out = E.apply(st, ev, now);
  if (st.bug) die('the engine caught an error of its own: ' + st.bugText);
  if (ev.t === 'gone' && actor) actor.on = false;
  for (const o of out) {
    const pids = o.to === '*' ? cast.filter(p => p.on || (ev.t === 'join' && p === actor)).map(p => p.pid) : Array.isArray(o.to) ? o.to : [o.to];
    if (o.m.t === 'welcome' && byPid.get(o.to)) byPid.get(o.to).on = true;
    for (const pid of pids) { const p = byPid.get(pid); if (p) hears(p, o.m); }
    if (SEAT) { const me = cast[SEAT - 1]; if (pids.includes(me.pid)) { if (o.m.t === 'call') open.set(o.m.id, o.m); print(now, SEAT, o.m); } }
    else print(now, o.to === '*' ? '*' : Array.isArray(o.to) ? o.to.map(x => byPid.get(x).seat).join(',') : byPid.get(o.to) ? byPid.get(o.to).seat : '?', o.m);
  }
}
const act = (p, ev) => { if (p.on || ev.t === 'join') feed({ ...ev, pid: p.pid }); };

// What each of the cast does when a message arrives. Skill differs by seat: see the top of the file.
function hears(p, m) {
  if (m.t === 'welcome') { p.phase = m.phase; p.menu = m.menu.items; p.wallet = m.you ? m.you.wallet : 0; p.role = m.you ? m.you.role : null; }
  if (m.t === 'phase') p.phase = m.phase;
  if (m.t === 'menu') p.menu = m.menu.items;
  if (m.t === 'wallet') p.wallet = m.v;
  if (m.t === 'shift') p.role = m.ev === 'up' || m.ev === 'renewed' ? m.role : m.ev === 'queued' ? p.role : m.ev === 'over' || m.ev === 'relieved' ? null : p.role;
  if (m.t === 'offer' && m.ttl) plan(now + between(1.5, 5), () => act(p, { t: 'accept' }));
  if (m.t !== 'call') return;
  const id = m.id, answer = (delay, pick, ms) => plan(now + delay, () => act(p, { t: 'answer', call: id, pick, ...(ms === undefined ? {} : { ms }) }));
  if (m.kind === 'card') { const d = between(.6, 2.4); if (rnd() < .06) return; answer(d, rnd() < (p.i === 0 ? .9 : .7) ? CARD[m.card] : one(['coast', 'power', 'wipers']), d * 1000); }
  else if (m.kind === 'vigil') answer(between(.8, 2.5), 'power');
  else if (m.kind === 'depart') answer(between(.5, 1.8), 'power');
  else if (m.kind === 'hornreq') answer(between(.8, 3), 'horn');
  else if (m.kind === 'brake') { const e = between(-1, 1) * (p.i === 0 ? 450 : 1200); plan(m.target + e / 1000, () => act(p, { t: 'answer', call: id, ms: e })); }
  else if (m.kind === 'ticket') answer(between(2, 5), m.tk ? (doubtful(m.tk, p.phase) === (rnd() < .85) ? 'check' : 'wave') : m.react === 'calm' ? (rnd() < .25 ? 'check' : 'wave') : rnd() < .6 ? 'check' : 'wave');
  else if (m.kind === 'pour') answer(between(3, 9), Math.round((m.c + between(-.09, .09)) * 100) / 100);
  else if (m.kind === 'react') answer(between(1.5, 5), one(m.reactions));
  else if (m.kind === 'announce') answer(between(2, 6), one(m.lines));
  else if (m.kind === 'flag') answer(between(.7, 4), undefined);
}

// ---------------------------------------------------------------- the script
const say = (p, t) => plan(t, () => { const standing = p.phase && (p.phase.p === 'station' || p.phase.p === 'boarding'); act(p, { t: 'say', line: one(C.SAY.filter(x => x.when === 'any' || (x.when === 'station' && standing))).id }); }); // the engine takes any line at any time; the cast keeps to the ones that fit
const order = (p, t, treat) => plan(t, () => { const can = p.menu.filter(x => x.price * (treat ? 6 : 1) <= p.wallet && (x.stock === undefined || x.stock >= (treat ? 6 : 1))); if (can.length && p.role !== 'pantry') act(p, { t: 'order', item: (treat ? can[0] : one(can)).id, ...(treat ? { treat: true } : {}) }); });
cast.forEach((p, i) => {
  const at = T0 + (i === 3 ? 60 : i * .4);                                                     // seat 4 boards a minute late
  plan(at, () => act(p, { t: 'join', name: p.name, v: E.V }));
  if (i === 0) plan(at + 2, () => act(p, { t: 'hand', role: 'driver' }));
  if (i === 1) { plan(Math.max(at + 5, DEP + 20), () => act(p, { t: 'hand', role: 'tt' })); order(p, at + 12); for (let t = at + 150; t < T1; t += between(140, 220)) order(p, t); say(p, at + 30); }
  if (i === 2) { plan(at + 3, () => act(p, { t: 'hand', role: 'pantry' })); plan(T0 + 270, () => act(p, { t: 'gone' })); plan(T0 + 300, () => { act(p, { t: 'join', name: p.name, v: E.V }); }); plan(T0 + 304, () => act(p, { t: 'hand', role: 'pantry' })); }
  if (i === 3) { plan(at + 4, () => act(p, { t: 'hand', role: 'driver' })); plan(at + 45, () => act(p, { t: 'horn' })); order(p, at + 110, true); for (let t = at + 20; t < T1; t += between(70, 130)) say(p, t); }
  if (i >= 4) { for (let t = at + between(10, 40); t < T1; t += between(60, 150)) (rnd() < .5 ? say : order)(p, t); }
});

if (!JSON_OUT) console.log(`# ${KIND === 'pvt' ? 'private' : 'public'} coach, seed ${SEED}, the ${E.textOf('DRIVER', 'record', { time: DEP, m: '', station: '' }).replace(/^.*, /, '')} from ${station(TR.stops[0].id)} to ${station(TR.stops[TR.stops.length - 1].id)}; ${N} scripted ${N === 1 ? 'person' : 'people'}; ${SEAT ? 'what seat ' + SEAT + ' receives' : 'every message'} from ${clock(T0)} for ${MINUTES} min (times are minutes:seconds from the departure)`);
let wakes = 0, events = 0;
for (;;) {
  agenda.sort((a, b) => a.at - b.at || a.n - b.n);
  const d = E.due(st), a = agenda.length ? agenda[0].at : Infinity, t = Math.min(d, a);
  if (!(t < T1)) break;
  now = Math.max(now, t);
  if (a <= d) { events++; agenda.shift().fn(); } else { wakes++; feed({ t: 'tick' }); }
}
now = T1; feed({ t: 'tick' });
if (!JSON_OUT) console.log(`# ${printed} messages; the host was woken ${wakes} times in ${MINUTES} min (${Math.round(wakes / MINUTES * 60)} an hour), the cast sent ${events} events; state ${JSON.stringify(st).length} bytes`);
