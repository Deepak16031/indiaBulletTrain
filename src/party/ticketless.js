// Ticketless: what a player sees and presses. The rules and the messages are in ticketless-shared.js, the words in content.js (TICKETLESS), the styles in party.css (tl-).
//   const tl = makeTicketless({ session, coach: () => coach, host, stage, nameOf })
//   tl.banner, tl.pad, tl.tags, tl.play: party.js puts them in place     tl.panel: its sheet (summary, tip, help)     tl.wire({ open, close, floor, inside, note, quiet, gain, labelAt, labelTop, dare, pair }): what the shell lends     tl.owed: chillar of this round's stamps, not paid yet
//   tl.start(from): the Play button, also for a dare (party.js)     tl.busy: you are in the game     tl.card: a card with a clock is open     tl.tap(seat): true when the tap was for the game     tl.nameTag(seat): the name over a head, or null     tl.above(seat): px over that name     tl.error(code): words, or ''
//   tl.update(dt): every frame. It only moves labels; words are written eight times a second at most
//
// Everything that lasts (caps, shut doors, where simulated players walk) is read from S.state.tl again and again, so a reload or a coach that comes late needs no special care.
// Messages only make what happens once: a hiccup, a sound, a line. The TT's page never knows a ticket: it gets none, see `you` in the contract.
import { h, s, setText } from '../ui/dom.js';
import { coachOf, COACHES, HOME, PITCH, zOf } from './coaches.js';
import { TICKETLESS as W, fill, find, nameOf as titleOf } from './content.js';
import { rider } from './id.js';
import { cardFile } from './sharecard.js';
import { LO, HI, GATES, HOLD, RING, STAMP_SEC, STAMP_GAP, STAMP_R, STAMPS, FLASH, BLOCK, CHECK_D, BREAK_D, PASS_D, STAMPS_SAFE, BOLT, EXCUSE, PAY, legAt, gateZ } from './ticketless-shared.js';

const HISTORY = 'line508-ticketless', KEEP = 50, BOLT_NEAR = 4 /* m */, CARD = 2.5 /* s that the card of a catch stays, and again after the excuse */, LONG = 10; // s that the whole role line stays
const { hypot, abs, max, min, ceil, round } = Math, clock = n => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`, signed = n => n > 0 ? `+${n}` : n < 0 ? `\u2212${-n}` : '0';
const PICT = { // 20 x 20, the weight of the dock's icons
  play: '<path d="M3 6.200h14v2.600a1.500 1.500 0 000 2.900v2.600H3v-2.600a1.500 1.500 0 000-2.900zM12.500 6.600v1M12.500 9.700v1M12.500 12.800v1"/>',
  check: '<path d="M3 5.500h10v2a1.300 1.300 0 000 2.500v2H3zM12.500 14.500l1.900 1.900L18 12.500"/>', fake: '<path d="M4 17c0-3.200 1.700-4.700 4-4.700s4 1.500 4 4.700M8 9.700a2.700 2.700 0 100-5.400 2.700 2.700 0 000 5.400zM14 5.500l3-1.700M14.300 8.500h3.200M14 11.300l2.700 1.500"/>',
  stamp: '<path d="M8 3.500h4c1.500 2-.8 4-.3 6.500H15a1.500 1.500 0 011.500 1.500V14h-13v-2.500A1.500 1.500 0 015 10h3.300C8.800 7.500 6.500 5.500 8 3.500zM4 17h12"/>', block: '<path d="M5 17V3.500h10V17M3 17h14M7.500 7.500l5 5M12.500 7.500l-5 5"/>',
  whistle: '<path d="M9 7.500h8.500v3h-4.200a4.600 4.600 0 11-4.300-3zM9 7.500V5.300M5 4.500L3.800 3M12.500 4.700l1-1.700"/><circle cx="8.700" cy="12" r="1.300"/>', bolt: '<path d="M11.500 2.800L5 11h4.300l-.8 6.200L15 9h-4.300z"/>', tip: '<path d="M3 9h7.500M3 9v5.500h6.300c1.500 0 2.200-.9 2.200-2.300V9M10.500 9h5.300a1.200 1.200 0 000-2.500H8.500L6 4.500 3 6.500"/>',
};
PICT.chef = '<path d="M6 9.500a2.800 2.800 0 01.6-5.500 3.600 3.600 0 016.800 0 2.800 2.800 0 01.6 5.500V12H6zM6 12v3.500c0 1.200 1.800 2 4 2s4-.8 4-2V12"/>';
PICT.near = '<path d="M11 4.300a1.300 1.300 0 100-2.600 1.300 1.300 0 000 2.600zM10.500 6.500L7 8.500v3M10.500 6.500l-1 5 3 2.500 1 4M9.500 11.500L8 14.500l-3 3M11 8l1.500 2H15"/>'; PICT.off = PICT.bolt;
PICT.pass = '<path d="M3 5h9v2.500a1.500 1.500 0 000 3V13H3v-2.500a1.500 1.500 0 000-3zM10 16.500h7M14.500 14l2.500 2.500-2.500 2.500"/>';
const pict = n => { const e = s('svg', { viewBox: '0 0 20 20', class: 'icon', 'aria-hidden': 'true' }); e.innerHTML = PICT[n] || ''; return e; };
const show = (e, on) => { if (e.hidden === !!on) e.hidden = !on; }, btn = (text, on, cls = '') => h('button', { type: 'button', class: `btn ${cls}`, onclick: on }, h('span', { text }));

export function makeTicketless({ session: S, coach, host = {}, stage = null, nameOf, choose = null /* the Play tool asks first which game: (button) => {} */ }) {
  const st = S.state, still = matchMedia('(prefers-reduced-motion:reduce)'), now = () => S.now(), seat = () => st.you?.seat || 0;
  let shell = {}; const told = new Set(rider.get('tlHints') || []) /* what this device has been told once */, note = (t, rank, go) => { if (!t) return; const n = go ? rider.get('tlGo') || 0 : 9; if (n < 3) { rider.set('tlGo', n + 1); t = `${t} ${W.events.goThere}`; } (shell.note || host.toast)?.(t, rank, go); }, say = o => { asked = performance.now(); return S.send({ t: 'tl', ...o }); };
  let asked = -1e4, declined = 0, gone = 0; // when we last asked for something; the round whose card was refused; the round we have left at its summary

  // ================================================================ who and where
  const T = () => st.tl || null, you = () => T()?.you || null, isTT = () => you()?.role === 'tt', riderOf = n => T()?.riders.find(r => r.seat === n) || null, active = n => { const r = riderOf(n); return !!r && !r.caught && !r.out; };
  const joined = () => { const t = T(), me = seat(); return !!t && !!me && (t.ph === 'play' ? !!t.you : t.ph === 'join' ? t.in.includes(me) : gone !== t.id && (!!t.you || t.in.includes(me))); };
  const playing = () => T()?.ph === 'play' && !!you(), person = n => { const p = coach()?.people?.[n]; return p?.on ? p : null; }, coachAt = n => { const p = person(n); return p ? coachOf(p.z) : null; }, coachName = i => W.coaches[COACHES[i]?.id] || COACHES[i]?.name || '';
  const called = n => { const p = st.seats.find(q => q.seat === n); return p?.sim ? W.names[p.bot] || nameOf(n) : p?.name?.text || nameOf(n); }, who = n => n === seat() ? W.you : called(n), apart = (a, b) => a && b ? hypot(a.x - b.x, a.z - b.z) : Infinity;
  const near = (a, b) => a !== null && b !== null && abs(a - b) < 2, loud = n => { const a = coachAt(n), b = coachAt(seat()); return a === null || b === null || a === b ? 1 : abs(a - b) === 1 ? .25 : 0; }, sound = (k, n) => { const v = n ? loud(n) : 1; if (v) host.sound?.(k, v); };

  // ================================================================ the parts
  const here = () => stage?.drawn ? stage.drawn() : true; // the coach is on the screen: not from outside, and not while it still loads
  // ---- the banner: the clock on the colour of your role, who you are, and what to do
  const bClock = h('b', { class: 'tl-clock' }), bTitle = h('b'), bLine = h('span'), bWhere = h('em', { class: 'tl-where', hidden: true }), banner = h('button', { type: 'button', class: 'tl-banner', hidden: true, onclick: e => playing() && !here() ? shell.inside?.(true) : openPanel(T()?.ph === 'sum' && T().sum ? 'sum' : 'help', e.currentTarget) }, bClock, h('span', { class: 'tl-role' }, bTitle, bLine, bWhere));
  // ---- the dock's tool
  const play = h('button', { type: 'button', class: 'pt-tool tl-play', 'aria-label': W.tool.long, hidden: true, onclick: e => { if (st.tl || st.cp) return; if (shared()) return note(W.errors.shared); if (choose) return choose(e.currentTarget); start(e.currentTarget); } }, pict('play'), h('span', { class: 'pt-tl', text: W.tool.play }));
  function start(from) { if (st.tl || st.cp) return; if (shared()) return note(W.errors.shared); if (!told.has('start')) return openPanel('start', from); say({ do: 'start' }); }
  // ---- cards with a clock: join, and the excuse
  const bar = () => { const i = h('i'); return { i, el: h('div', { class: 'pt-time', 'aria-hidden': true }, i) }; }, run = (b, until, all) => { const left = max(.1, until - now()); b.i.getAnimations?.().forEach(a => a.cancel()); b.i.animate?.([{ transform: `scaleX(${min(1, left / all)})` }, { transform: 'scaleX(0)' }], { duration: left * 1000, fill: 'forwards', easing: still.matches ? 'steps(8)' : 'linear' }); };
  const jBar = bar(), jText = h('p'), join = h('div', { class: 'pt-offer tl-join', role: 'group', 'aria-label': W.join.title, hidden: true }, jBar.el, h('b', { text: W.join.title }), jText, h('div', { class: 'pt-two' }, btn(W.join.no, () => { declined = T()?.id || 0; say({ do: 'join', on: false }); paint(); }), btn(W.join.yes, () => { say({ do: 'join', on: true }); }, 'main')));
  const xBar = bar(), xList = h('div', { class: 'tl-picks' }), excuse = h('div', { class: 'pt-offer tl-excuse', role: 'group', 'aria-label': W.excuseCard.title, hidden: true }, xBar.el, h('b', { text: W.excuseCard.title }), h('p', { class: 'pt-small', text: W.excuseCard.note }), xList);
  // ---- one big button, small ones above it, and a hint above those
  const arc = s('circle', { cx: 20, cy: 20, r: 16, pathLength: 100, class: 'tl-arc' }), mIcon = h('span', { class: 'tl-ico' }), mTitle = h('b'), mSub = h('small'), dial = s('svg', { viewBox: '0 0 40 40', class: 'tl-dial', 'aria-hidden': 'true' }, s('circle', { cx: 20, cy: 20, r: 16 }), arc);
  const main = h('button', { type: 'button', class: 'tl-main', 'aria-keyshortcuts': 'Space', onclick: () => { if (panelMode() === 'tip') shell.close?.(); press(cur.main); } }, h('span', { class: 'tl-face', 'aria-hidden': true }, mIcon, dial), h('span', { class: 'tl-words' }, mTitle, mSub)), side = h('div', { class: 'tl-side' }), gText = h('b'), gWho = h('small'), give = h('button', { type: 'button', class: 'tl-give', hidden: true, onclick: () => handOver(friend) }, pict('pass'), h('span', {}, gText, gWho)), hint = h('p', { class: 'tl-hint', hidden: true });
  const keysEl = h('div', { class: 'tl-keys', role: 'group', 'aria-label': W.name, hidden: true }, give, side, main), pad = h('div', { class: 'tl-pad' }, join, excuse, hint, keysEl), tags = h('div', { class: 'tl-tags', 'aria-hidden': true });

  // ================================================================ what can be done now: one main thing, and the rest
  let cur = { main: null, side: [] }, target = 0, stand = null, sentStamp = 0, stampAt = -1e4, off = -1e4; const lock = {}; // lock: just pressed, the answer is on its way
  const free = k => !(lock[k] > performance.now()), take = (k, o) => { lock[k] = performance.now() + 900; say(o); paint(); };
  let friendAt = 0, friend = 0, gaveTo = ''; // the nearest rider who could have my ticket
  function bareNear(d0 = PASS_D) { const y = you(), me = person(seat()); let best = 0; if (y?.pass && me) for (const n of y.wt) { const d = active(n) && n !== seat() && T().ring?.seat !== n ? apart(me, person(n)) : Infinity; if (d <= d0) { d0 = d; best = n; } } return best; }
  const measure = n => { const a = person(seat()), b = person(n); return a && b ? { d: Math.round(apart(a, b) * 10) / 10 } : {}; };
  function handOver(q) { if (!q || !free('pass')) return; gaveTo = called(q); take('pass', { do: 'pass', seat: q, ...measure(q) }); }
  let held = -1e4, heldGate = 0; // my last door, by the engine's clock
  let hicced = false; // somebody has hiccuped this round: now there is something to tell the TT
  const tellable = () => hicced || now() > T().at + 25; // after a reload nothing has been heard yet
  function press(o) { if (!o?.on) return; o.run(); paint(); }
  // a ticket has gone over in that coach: what was heard and shown there counts no more, and "twice = no ticket" stays true from now on
  function forget(i) { cleared.clear(); for (const n of [...tally.keys()]) { const p = person(n); if (!p || abs(p.z - zOf(i)) < PITCH / 2 + PASS_D) tally.delete(n); } if (isTT() && soft && pick && !tally.get(pick) && !T().ring) { pick = 0; coach()?.follow?.(0); } /* the button sent you after them for their hiccups */ }
  const cleared = new Set(); // who has shown a valid ticket this round: a second check of them would only be thrown away
  const doorTo = n => { const a = person(seat()), b = person(n); return a && b ? GATES.find(g => (a.z - gateZ(g)) * (b.z - gateZ(g)) < 0 && reason(g)) || 0 : 0; }; // the shut door between us, or 0: nobody is checked through one
  let soft = false; /* the button chose the picked rider, not a tap */ let pick = 0; // the rider the TT has tapped: the button names that one while they are near or walked to
  const following = () => coach()?.following || 0, bolting = n => (T().bolts[n] || 0) > now(), catchable = n => active(n) && !bolting(n) && !doorTo(n) && apart(person(seat()), person(n)) <= CHECK_D;
  function pursue(n, byButton = false) { pick = n; soft = byButton; const c = coach(); shell.inside?.(); if (c?.follow) c.follow(n); else c?.goPerson?.(n); }
  // the button names only who has hiccuped, the one with most hiccups first: a check of anybody else is a guess, and three of them end the round. Whom the TT taps is their own choice
  function toWalkTo() { const me = person(seat()); let best = 0, d0 = Infinity; for (const r of T().riders) { if (!active(r.seat) || r.seat === seat() || cleared.has(r.seat) || bolting(r.seat) || !tally.get(r.seat)) continue; const d = apart(me, person(r.seat)) - 100 * tally.get(r.seat); if (d < d0) { d0 = d; best = r.seat; } } return best; }
  // nobody is known to have hiccuped: to where the last hiccup or stamp came from, else up and down the three coaches
  let lead = { c: 0, at: -1e4, hic: false }, sweep = 1, headed = 0; const hint_ = (c, hic) => { if (c >= LO && c <= HI) { lead = { c, at: now(), hic }; headed = 0; } };
  function listen(n) {
    const B = W.buttons, c = coachAt(seat()) ?? LO, co = coach(), way = headed && headed !== c && !co?.steering && person(seat())?.path?.length ? headed : 0; if (!way) headed = 0;
    if (way) return { id: 'near', b: B.listenWay, sub: fill(B.listenTo, { coach: coachName(way) }), on: false, walks: true }; if (lead.c === c && lead.hic && n - lead.at < 8) return { id: 'near', b: B.listenHere, sub: B.listenHereWhy, on: false, walks: true }; // whoever it was is here, and hiccups again
    if (c <= LO) sweep = 1; else if (c >= HI) sweep = -1; const led = lead.c && lead.c !== c && n - lead.at < 15, to = led ? lead.c : max(LO, min(HI, c + sweep)); return { id: 'near', b: B.listen, sub: fill(led ? lead.hic ? B.listenHic : B.listenStamp : B.listenTo, { coach: coachName(to) }), on: true, run: goTo(to) };
  }
  const roomTo = (a, d) => { let z = d > 0 ? zOf(LO) + 11 : zOf(HI) - 11; for (const g of GATES) { const e = gateZ(g) - d * 1.3; if ((gateZ(g) - a.z) * d > 0 && reason(g) && (z - e) * d > 0) z = e; } return max(0, (z - a.z) * d); }; // metres of free aisle that way
  // away from the TT along the aisle; past them when there is no room the other way
  function runOff(far, need) { const c = coach(), a = person(seat()), b = person(T()?.tt); if (!c?.walkTo || !a || c.steering) return; const room = d => roomTo(a, d); let d = b ? a.z >= b.z ? 1 : -1 : room(1) > room(-1) ? 1 : -1; if (room(d) < need && room(-d) > room(d)) d = -d; c.walkTo(0, a.z + d * min(far, room(d))); }
  // a bolt goes on the way you were going or looking, also past the TT; only when the TT is close that way it turns round
  function boltOff(far, need) {
    const c = coach(), a = person(seat()), b = person(T()?.tt); if (!c?.walkTo || !a || c.steering) return; const end = a.path?.length ? a.path.at(-1)[1] - a.z : 0, look = Math.cos(a.face ?? a.r ?? 0), d = abs(end) > .6 ? Math.sign(end) : abs(look) > .3 ? Math.sign(look) : 0;
    if (!d || b && (b.z - a.z) * d > 0 && apart(a, b) < BOLT_NEAR || roomTo(a, d) < need) return runOff(far, need); if (abs(end) > need) return; /* on a long way already: the same way, faster */ c.walkTo(0, a.z + d * min(far, roomTo(a, d)));
  }
  function nearest() { if (pick && soft) { const q = T().riders.map(r => r.seat).filter(n => n !== pick && (tally.get(n) || 0) > max(1, tally.get(pick) || 0) && catchable(n)).sort((a, b) => tally.get(b) - tally.get(a))[0]; if (q) return q; } /* two hiccups beside you count for more than whom the button walked you to */ if (pick && catchable(pick)) return pick; if (pick && active(pick) && (!soft || following() === pick)) return 0; /* whom you have tapped, or are on the way to: the button names nobody else */ const me = person(seat()); let best = 0, d0 = CHECK_D; for (const r of T().riders) { if (r.caught || r.out || r.seat === seat() || cleared.has(r.seat) || !tally.get(r.seat) || bolting(r.seat)) continue; const d = apart(me, person(r.seat)); if (d <= d0 && !doorTo(r.seat)) { d0 = d; best = r.seat; } } return best; }
  const machine = () => { const c = coach(); if (c?.onMachine) return c.onMachine() || 0; const p = person(seat()); if (!p || p.sit >= 0) return 0; for (let c = LO; c <= HI; c++) if (hypot(p.x - STAMPS[c].x, p.z - STAMPS[c].z) < STAMP_R) return c; return 0; };
  const used = c => { const y = you(); return !!y && (y.stamps?.includes(c) || y.last === c); }, stampsNow = more => new Set([...(you()?.stamps || []), ...(more || [])]).size;
  // the nearest machine that still counts; for a rider without a ticket first one without the TT, and if it can be, not past them
  const risky = c => { const y = you(); return !!c && !y?.ticket && !y?.safe && !y?.caught && coachAt(T()?.tt) === c; };
  function nextStamp() { const p = person(seat()), z = p ? p.z : 0, q = person(T()?.tt), y = you(), wary = q && !y?.ticket && !y?.safe && !y?.caught; let best = 0, d0 = 1e9; for (let c = LO; c <= HI; c++) { if (used(c)) continue; const to = STAMPS[c].z - z, d = abs(to) + (!wary ? 0 : risky(c) ? 1000 : (q.z - z) * to > 0 && abs(q.z - z) < abs(to) ? 100 : 0); if (d < d0) { d0 = d; best = c; } } return best; }
  function gateNear() { const p = person(seat()), c = p ? coachOf(p.z) : 0, l = GATES.filter(g => g === c || g + 1 === c); const q = coachAt(T()?.tt), to = q !== null && q !== c ? l.find(g => q > c ? g === c : g + 1 === c) : 0; /* the door between you and the TT, else the nearest */ return to || l.sort((a, b) => abs(gateZ(a) - p.z) - abs(gateZ(b) - p.z))[0] || 0; }
  // one press goes all the way onto the machine, through every door. bound: the coach we walk to for a stamp, until the stick, a tap elsewhere or the machine itself ends it; dared: the player knows that the TT is there
  let bound = 0, dared = 0, tries = 0; const walkToStamp = c => { bound = c; dared = risky(c) ? c : 0; tries = 0; shell.inside?.(); coach()?.walkTo?.(STAMPS[c].x, STAMPS[c].z, true); };
  function going() {
    if (!bound) return 0; const c = coach(), p = person(seat()), m = STAMPS[bound], e = p?.path?.at(-1), end = () => { bound = dared = 0; return 0; }; if (!playing() || !p || c.steering || used(bound) || you().excuses) return end();
    if (e) return hypot(e[0] - m.x, e[1] - m.z) < STAMP_R ? bound : end(); if (hypot(p.x - m.x, p.z - m.z) < STAMP_R || tries++ > 2) return end(); c.walkTo?.(m.x, m.z, true); return bound; // stopped on the way by something that nobody has pressed: on again
  }
  function stay() { bound = dared = 0; const p = person(seat()); if (p) coach()?.walkTo?.(p.x, p.z, true); }
  const shutTo = z => { const a = person(seat()); return a && GATES.some(g => (a.z - gateZ(g)) * (z - gateZ(g)) < 0 && reason(g) === 'shut') ? max(1, ceil(T().shut.until - now())) : 0; };
  const goTo = i => () => { if (isTT()) { pick = 0; headed = i; } shell.inside?.(); coach()?.goCoach?.(i); }, goSee = n => () => { if (isTT()) pursue(n); else { shell.inside?.(); coach()?.goPerson?.(n); } };
  function options() {
    const t = T(), y = you(), has = !!(y?.ticket || y?.safe), n = now(), B = W.buttons, out = { main: null, side: [] }; if (!t || !seat()) return out;
    if (t.ph === 'sum') { if (panelMode() !== 'sum' && !cardLeft() && !t.in.includes(seat()) && t.until > n && !(gone === t.id && y)) out.main = { id: 'play', b: !y ? W.join.late : t.sum?.last ? W.sum.more : W.sum.again, on: free('again'), run: () => again(true) }; return out; } // the summary is closed, or it was not yours: the way on is still there
    if (t.ph !== 'play' || !y) return out;
    if (y.role === 'tt') {
      const wait = ceil(t.at + HOLD - n), ring = t.ring; target = ring ? 0 : nearest(); const best = toWalkTo(), on_ = following(), more = n => best && best !== n && (tally.get(best) || 0) > (tally.get(n) || 0); if (target && !(pick === target && !soft) && more(target)) target = catchable(best) ? best : 0; const after = soft && more(on_) ? 0 : on_ /* somebody else has hiccuped meanwhile: the button names them */, walk = ring || target || !y.checks ? 0 : pick && !soft && active(pick) ? pick : best, left = fill(B.checksLeft, { checks: count('check', y.checks) }), inC = n => { const c = coachAt(n); return c === null ? '' : fill(B.nearIn, { coach: coachName(c) }); };
      out.main = ring ? { id: 'check', b: fill(B.checking, { who: called(ring.seat) }), sub: after ? B.checkingWhy : '', on: false, live: true } : !y.checks ? { id: 'check', b: B.none, on: false } : wait > 0 && target ? { id: 'check', b: fill(B.check, { who: called(target) }), sub: fill(B.early, { sec: wait }), on: false } : target ? { id: 'check', b: fill(B.check, { who: called(target) }), sub: cleared.has(target) ? B.shown : left, on: free('check') && n < t.until /* after 0:00, while somebody still picks an excuse, the engine takes no check */, run: () => check(target) } : after && active(after) ? { id: 'near', b: fill(B.coming, { who: called(after) }), sub: wait > 0 ? fill(B.early, { sec: wait }) : inC(after), on: false } : walk ? { id: 'near', b: fill(B.near, { who: called(walk) }), sub: inC(walk), on: true, run: () => { pursue(walk, walk !== pick || soft); paint(); } } : listen(n);
      const c = coachAt(seat()); if (y.whistles) out.side.push({ id: 'whistle', b: B.whistle, sub: B.whistleWhy, n: y.whistles, on: free('whistle') && c >= LO && c <= HI && !(t.shut?.until > n), run: () => take('whistle', { do: 'whistle', coach: c }) }); return out;
    }
    const mine = t.ring?.seat === seat() && !has /* with a ticket you let them check */, way = going(), c = way || nextStamp(), shutFor = c ? shutTo(STAMPS[c].z) : 0, runWhy = fill(B.runWhy, { sec: BOLT }), fake = { id: 'fake', b: B.fake, sub: B.fakeWhy, on: free('fake') && !y.caught, run: () => take('fake', { do: 'hic' }) }, bolt = { id: 'bolt', b: B.bolt, sub: runWhy, on: free('bolt'), run: () => take('bolt', { do: 'bolt' }) }, tip = { id: 'tip', b: B.tip, sub: fill(has ? B.tipSell : B.tipWhy, { samosa: PAY.samosa }), on: free('tip'), run: () => openPanel('tip') }, ttc = coachAt(t.tt), hereC = coachAt(seat());
    const other = way && way !== hereC && risky(way) && dared !== way ? nextStamp() : 0; // the TT has come to where we are going
    const go = stand ? { id: 'stamp', b: B.stand, sub: B.standing, on: false, live: true } : other && !risky(other) ? { id: 'stamp', b: fill(B.stampTurn, { coach: coachName(other) }), sub: fill(B.stampThere, { coach: coachName(way) }), on: true, run: () => walkToStamp(other) } : other ? { id: 'stamp', b: B.stampStop, sub: fill(B.stampThere, { coach: coachName(way) }), on: true, run: stay } : way ? { id: 'stamp', b: B.stampWalk, sub: fill(shutFor ? B.stampShut : B.nearIn, { coach: coachName(c), sec: shutFor }), on: false, walks: true } : risky(c) && !shutFor ? { id: 'stamp', b: B.stampRisk, sub: fill(B.stampRiskIn, { coach: coachName(c) }), on: true, run: () => walkToStamp(c) } : !c ? { id: 'stamp', b: fill(B.stamped, { n: STAMPS_SAFE }), on: false } : { id: 'stamp', b: B.stamp, sub: fill(shutFor ? B.stampShut : used(machine()) ? B.stampNext : B.stampIn, { coach: coachName(c), pay: PAY.stamp, sec: shutFor }), on: true, run: () => walkToStamp(c) };
    const holds = y.blockAt !== null && y.blockAt !== undefined /* null: may not */, g = gateNear(), w = ceil((y.blockAt || 0) - n), to = g && (g === coachAt(seat()) ? g + 1 : g), block = { id: 'block', b: w > 0 ? fill(B.blockSoon, { sec: w }) : B.block, sub: w > 0 ? '' : to ? fill(B.blockTo, { coach: coachName(to) }) : '', on: w <= 0 && !!g && free('block'), run: () => take('block', { do: 'block', gate: g }) };
    if (y.caught) { if (stand) { out.main = go; out.side = [block]; } else { out.main = block; out.side = [c && go]; } out.side = out.side.filter(Boolean); return out; }
    if (has) { // the job is to help: the door, or your ticket when somebody without one stands beside you. Stamps are small change
      const f = y.pass ? friend : 0, ready = performance.now() - friendAt > 700; /* it has just taken the place of the door: not for a tap that was meant for that */ out.main = stand ? go : f ? { id: 'pass', b: B.give, sub: fill(B.giveTo, { who: called(f) }), on: ready && free('pass'), run: () => handOver(f) } : holds ? block : go;
      // two small ones at most, and each when it can do something: a fake when the TT can hear it, a tip once somebody has hiccuped, a bolt when the TT is here
      out.side = [f && !stand && holds && block, y.bolt && t.ring?.seat === seat() && bolt, !f && y.fakes > 0 && near(ttc, hereC) && fake, !f && y.tip && tellable() && tip, !f && !stand && c && { ...go, b: way ? B.stampWalk : B.stampSmall, sub: shutFor || way ? go.sub : fill(B.stampIn, { coach: coachName(c), pay: PAY.stamp }) }, !f && y.bolt && ttc === hereC && bolt].filter(o => o && o.id !== out.main.id).slice(0, f && out.main.id !== 'pass' ? 1 : 2); return out;
    }
    if (mine) out.main = y.bolt ? { ...bolt, b: B.run, hot: true } : { id: 'off', b: B.off, sub: B.offWhy, on: true, hot: true, run: () => { bound = 0; runOff(9, 3); } }; else out.main = go;
    out.side = [c && go, y.bolt && bolt, y.tip && tellable() && tip].filter(o => o && o.id !== out.main.id).slice(0, 2); return out;
  }
  function check(n) { if (!n || !active(n)) return; pick = n; soft = false; coach()?.follow?.(n); take('check', { do: 'check', seat: n, ...measure(n) }); }

  // ---- drawn into the same nodes, so that a repaint never takes the finger or the focus away
  const small = new Map();
  function paintKeys() {
    const f = playing() ? bareNear() : 0; if (f !== friend) { friend = f; friendAt = performance.now(); } cur = options(); const o = cur.main; show(keysEl, o && !you()?.excuses && (!playing() || here())); if (keysEl.hidden) return;
    setText(mTitle, o.b); setText(mSub, o.sub || ''); show(mSub, o.sub); if (main._i !== o.id) { main._i = o.id; mIcon.replaceChildren(pict(o.id)); } main.disabled = !o.on; main.classList.toggle('go', !!o.on); main.classList.toggle('hot', !!o.hot); main.classList.toggle('live', !!o.live);
    const seen = new Set(); cur.side.forEach((q, i) => { seen.add(q.id); let e = small.get(q.id); if (!e) { e = h('button', { type: 'button', class: 'tl-key', onclick: () => press(cur.side.find(z => z.id === q.id)) }, pict(q.id), h('span', {}, h('b'), h('small')), h('i')); small.set(q.id, e); } setText(e.children[1].firstChild, q.b); setText(e.children[1].lastChild, q.sub || ''); show(e.children[1].lastChild, q.sub); setText(e.children[2], q.n > 1 ? String(q.n) : ''); e.setAttribute('aria-label', q.n ? `${q.b}, ${q.n}` : q.sub ? `${q.b}, ${q.sub}` : q.b); e.disabled = !q.on; if (side.children[i] !== e) side.insertBefore(e, side.children[i] || null); });
    for (const [k, e] of small) if (!seen.has(k)) e.remove(), small.delete(k); show(side, cur.side.length);
    show(give, friend && o.id !== 'pass'); if (friend) { setText(gText, W.buttons.give); setText(gWho, fill(W.buttons.giveTo, { who: called(friend) })); give.disabled = !free('pass'); }
  }
  function dialRun(sec, from = 0) { arc.getAnimations?.().forEach(a => a.cancel()); if (sec) arc.animate?.([{ strokeDashoffset: 100 - from * 100 }, { strokeDashoffset: 0 }], { duration: sec * 1000, fill: 'forwards' }); }
  const space = e => { if (e.code !== 'Space' || e.repeat || !playing() || keysEl.hidden || document.activeElement?.closest?.('button,input,a,.pt-sheet')) return; e.preventDefault(); press(cur.main); }; addEventListener('keydown', space);

  // ================================================================ the banner, the cards
  let bKey = '', jKey = '', xKey = '', since = 0, roleWas = '';
  const roleNow = () => { const y = you(); return !y ? 'watch' : y.role === 'tt' ? 'tt' : y.caught ? 'caught' : y.safe ? 'safe' : y.ticket ? 'pakka' : 'wt'; };
  const count = (k, n) => fill(W.count[n === 1 ? k : `${k}s`], { n });
  // a rider always reads who the TT is and where, and sees it on the small train at the top
  function paintWhere() {
    const t = T(), y = you(), c = playing() && y.role === 'rider' ? coachAt(t.tt) : null, on = c !== null && here(), d = coachAt(seat()); show(bWhere, on); if (on) { setText(bWhere, fill(c === d ? W.where.here : abs(c - d) === 1 ? W.where.next : W.where.far, { who: called(t.tt), coach: coachName(c) })); bWhere.classList.toggle('near', c === d); }
    const cells = host.plan?.strip?.children; if (cells) for (let i = 0; i < cells.length; i++) if ((i === c) !== ('tt' in cells[i].dataset)) i === c ? cells[i].dataset.tt = 'TT' : delete cells[i].dataset.tt;
  }
  function paintBanner() {
    paintWhere();
    const t = T(), me = seat(), on = !!t && !!me && (t.ph === 'play' || joined()) && !(t.ph === 'play' && !st.seats.some(p => p.seat === me)); show(banner, on); if (!on) { bKey = ''; return; }
    const left = max(0, ceil(t.until - now())); setText(bClock, clock(left)); banner.classList.toggle('last', t.ph === 'play' && left <= 15);
    let k, title, line; if (t.ph === 'join') { k = 'wait'; title = W.name; line = t.in.length > 1 ? fill(W.join.with, { n: t.in.length - 1, sec: left }) : fill(W.join.wait, { sec: left }); }
    else if (t.ph === 'sum') { k = 'wait'; title = fill(t.sum?.last ? W.sum.last : W.sum.title, { n: t.n, of: t.of }); line = fill(t.in.includes(me) ? W.sum.in : t.sum?.last ? W.sum.waitLast : alone() ? !panelMode() && !cur.main ? W.sum.soon : W.sum.alone /* the word Again only while the button is there */ : W.sum.wait, { sec: left }); }
    else { const y = you(), R = W.roles[k = roleNow()]; if (roleWas !== k) { roleWas = k; since = now(); } const long = now() - since < LONG; title = fill(R.title, { n: t.n });
      line = fill(long ? R.line : R.now, { n: STAMPS_SAFE, team: PAY.team, pay: PAY.stamp, have: stampsNow(), checks: count('check', y?.checks || 0), whistles: count('whistle', y?.whistles || 0) }); 
      if (t.ring?.seat === me) { k = 'ring'; title = W.events.ask; line = y.ticket || y.safe ? W.events.ringTicket : y.bolt ? `${W.buttons.run}. ${fill(W.buttons.runWhy, { sec: BOLT })}.` : `${W.buttons.offWhy}.`; } }
    if (t.ph === 'play' && !here()) line = shell.seated?.() === false ? W.away.out : W.away.loading; // no buttons then, the banner says why
    setText(bTitle, title); setText(bLine, line); if (bKey !== k) banner.dataset.k = bKey = k;
  }
  // the two of a dare have both said yes already: when one presses Play, the other is in
  let pairIn = 0; const paired = t => { if (pairIn === t.id) return true; if (!shell.pair?.(t.by)) return false; pairIn = t.id; say({ do: 'join', on: true }); return true; };
  function paintCards() {
    const t = T(), me = seat(), ask = t?.ph === 'join' && me && !t.in.includes(me) && declined !== t.id && t.until > now() && st.status === 'aboard' && !paired(t), j = ask ? `${t.id}` : ''; show(join, ask);
    if (j !== jKey) { jKey = j; if (j) { setText(jText, fill(W.join.text, { who: called(t.by) })); run(jBar, t.until, max(1, t.until - t.at)); shell.floor?.(); } }
    const x = t?.ph === 'play' && you()?.excuses, k = x && x.until > now() - .5 && !picked(x) ? `${t.id} ${x.until}` : ''; show(excuse, k); if (k !== xKey) { xKey = k; if (k) { xList.replaceChildren(...x.ids.map(id => h('button', { type: 'button', text: find(W.excuses, id)?.text || id, onclick: () => { chosen = `${x.until}`; say({ do: 'excuse', pick: id }); paint(); } }))); run(xBar, x.until, max(1, x.until - now())); shell.floor?.(); } }
  }
  let chosen = ''; const picked = x => chosen === `${x.until}`;
  function shared() { return st.mode === 'coach' && st.kind === 'pub' && st.seats.filter(p => !p.sim).length > 1; } // strangers share this coach: the tool stays, and says where the game can be played
  function paintPlay() { const here = coach()?.here?.().coach; show(play, st.tl === null && !st.cp && st.status === 'aboard' && here === HOME); play.classList.toggle('grey', shared()); }
  function paint() { paintPlay(); paintBanner(); paintCards(); paintKeys(); paintHint(); if (panel.mode && shell.isOpen?.(panel)) panel.paint(); }

  // ================================================================ hints: one line, once in this browser
  let hintUntil = 0, hintNext = 0, hintId = '';
  function tell(id) { const n = performance.now(); if (told.has(id) || n < hintNext) return; told.add(id); rider.set('tlHints', [...told]); setText(hint, find(W.hints, hintId = id).text); hintUntil = n + 7000; hintNext = n + 11000; }
  function paintHint() { const y = you(); if (y && (y.excuses || T().ring || y.role === 'rider' && y.caught !== (hintId === 'block') || hintId === 'bolt' && (!y.bolt || coachAt(T().tt) !== coachAt(seat())) || hintId === 'fake' && !(y.fakes > 0 && near(coachAt(T().tt), coachAt(seat()))) || hintId === 'pass' && !y.pass || hintId === 'block' && y.blockAt > now())) hintUntil = 0; /* no longer true */ show(hint, performance.now() < hintUntil && playing() && here()); }
  function lookForHints() {
    const t = T(), y = you(), n = now(); if (n < t.at + 4 || t.ring || !here()) return; const c = coachAt(seat());
    if (y.role === 'tt') { if (y.whistles && n > t.at + HOLD && t.riders.filter(r => active(r.seat) && coachAt(r.seat) === c).length > 1) tell('whistle'); return; }
    const d = coachAt(t.tt); if (y.caught) { if (near(c, d) && !(y.blockAt > n) && !y.excuses) tell('block'); return; }
    if (!y.ticket && !y.safe && y.bolt && d === c && c !== null && n > t.at + HOLD) tell('bolt'); if (y.pass && y.wt.some(q => q !== seat() && active(q) && coachAt(q) === c)) tell('pass'); if (y.fakes > 0 && near(c, d)) tell('fake'); if (n > t.at + 12) tell('stamp');
  }

  // ================================================================ over the heads: HIC!, the sweat drop, the TT's tally, what somebody says, the ring of a check, dust
  const over = new Map(), tally = new Map(), heard = new Map() /* the same, but a changed ticket does not take it back */, spot = { x: 0, y: 0, d: 0, visible: false };
  function tagOf(n) { let e = over.get(n); if (e) return e; const drop = s('svg', { viewBox: '0 0 14 18', class: 'tl-drop' }); drop.innerHTML = '<path d="M7 1.500C9.500 5.500 12.500 8.500 12.500 11.700a5.500 5.500 0 01-11 0C1.500 8.500 4.500 5.500 7 1.500z"/><path d="M4.300 11.800a2.800 2.800 0 002.300 2.700"/>'; const bubble = h('p', { class: 'tl-bubble' }), pop = h('b', { class: 'tl-pop' }), sum = h('span', { class: 'tl-count' }), box = h('div', { class: 'tl-tag' }, bubble, pop, h('div', { class: 'tl-marks' }, drop, sum)), ring = h('i', { class: 'tl-ring' }, h('i')), dust = h('i', { class: 'tl-dust' }, h('i'), h('i'), h('i')); tags.append(dust, ring, box); over.set(n, e = { box, bubble, pop, drop, sum, ring, dust, on: null, ringOn: null, dustOn: null, need: false, ringTill: 0 }); return e; }
  const flag = (e, k, on, el, cls = 'on') => { if (e[k] !== on) { e[k] = on; el.classList.toggle(cls, on); } };
  function popup(n, text, cls = '') { const e = tagOf(n); setText(e.pop, text); e.pop.className = `tl-pop ${cls}`; e.pop.getAnimations?.().forEach(a => a.cancel()); e.pop.animate?.(still.matches ? [{ opacity: 1 }, { opacity: 1, offset: .85 }, { opacity: 0 }] : [{ opacity: 0, transform: 'translateY(10px) scale(.6) rotate(-6deg)' }, { opacity: 1, transform: 'translateY(-5px) scale(1.12) rotate(-6deg)', offset: .12 }, { opacity: 1, transform: 'rotate(-6deg)', offset: .22 }, { opacity: 1, transform: 'rotate(-6deg)', offset: .85 }, { opacity: 0, transform: 'translateY(-8px) rotate(-6deg)' }], { duration: 2200, easing: 'cubic-bezier(.23,1,.32,1)' }); e.popTill = performance.now() + 2200; }
  function bubble(n, text, sec = 4) { const e = tagOf(n); setText(e.bubble, text); e.bubble.classList.add('on'); clearTimeout(e.t); e.till = performance.now() + sec * 1000 + 200; e.t = setTimeout(() => e.bubble.classList.remove('on'), sec * 1000); }
  function closeIn(n, until) { const e = tagOf(n), left = max(.1, until - now()), i = e.ring.firstChild; e.ringTill = until; i.getAnimations?.().forEach(a => a.cancel()); i.animate?.(still.matches ? [{ opacity: .35 }, { opacity: 1 }] : [{ transform: 'scale(1.7)', opacity: .5 }, { transform: 'scale(.55)', opacity: 1 }], { duration: left * 1000, fill: 'forwards' }); }
  // nothing over a head may slip under the banner or the log: what is solid up there, and how large a label is, are measured with the slow beat
  let solid = [], wide = 0, sized = 0;
  function solids() { const o = tags.getBoundingClientRect(); wide = o.width; sized++; solid = [banner, ...(tags.closest('.pt-hud') || document).querySelectorAll('.pt-top,.pt-log.on')].filter(q => q && !q.hidden).map(q => q.getBoundingClientRect()).filter(r => r.width).map(r => ({ l: r.left - o.left, r: r.right - o.left, b: r.bottom - o.top + 9 })); }
  function sizeOf(e, pn) { const k = `${sized} ${e.till > pn} ${e.popTill > pn}`; if (e.sizeKey === k) return; e.sizeKey = k; const top = e.till > pn ? e.bubble : e.popTill > pn ? e.pop : e.drop.parentNode; e.h = e.box.offsetHeight - top.offsetTop; e.w = max(e.till > pn ? e.bubble.offsetWidth : 0, e.popTill > pn ? e.pop.offsetWidth + 10 : 0, e.drop.parentNode.offsetWidth) / 2; }
  function moveTags() {
    const t = T(), wt = you()?.wt, me = seat(), n = now(), pn = performance.now(), live = !!t && t.ph !== 'join'; if (!live && !over.size) return;
    if (live) { if (wt) for (const q of wt) tagOf(q); for (const r of t.riders) if (tally.has(r.seat) || t.ring?.seat === r.seat) tagOf(r.seat); }
    for (const [q, e] of over) {
      const r = live && riderOf(q), sweat = !!(t?.ph === 'play' && wt?.includes(q)), k = isTT() && r && !r.caught && tally.get(q) || 0, ring = !!(live && t.ring?.seat === q), dust = !!(live && (t.bolts[q] || 0) > n), need = sweat || k > 0 || ring || dust || e.popTill > pn || e.till > pn;
      flag(e, 'sweat', sweat, e.drop); flag(e, 'counted', k > 0, e.sum); if (k) { setText(e.sum, fill(W.labels.times, { n: k })); flag(e, 'twice', k > 1, e.sum, 'twice'); }
      let v = false; if (need && stage) { stage.tag(q, spot); v = spot.visible; } flag(e, 'on', v, e.box); flag(e, 'ringOn', v && ring, e.ring); flag(e, 'dustOn', v && dust, e.dust); if (!v) continue;
      const m = innerHeight / (innerWidth < innerHeight ? 1.4 : 1.06) / max(1.2, spot.d || 4); /* pixels in a metre, there */ flag(e, 'says', e.till > pn, e.box, 'says'); sizeOf(e, pn); const bx = max(e.w + 6, min(wide - e.w - 6, spot.x)); let by = q === me ? spot.y - 2 : min(spot.y - 24, shell.labelTop?.(q) ?? Infinity); for (const r of solid) if (bx + e.w > r.l && bx - e.w < r.r && by - e.h < r.b) by = r.b + e.h; e.box.style.transform = `translate(${bx.toFixed(1)}px,${by.toFixed(1)}px) translate(-50%,-100%)`; if (ring) e.ring.style.transform = `translate(${spot.x.toFixed(1)}px,${(spot.y + m * .55).toFixed(1)}px) scale(${min(2.2, m / 90).toFixed(3)})`; if (dust) e.dust.style.transform = `translate(${spot.x.toFixed(1)}px,${(spot.y + m * 1.08).toFixed(1)}px) scale(${min(1.6, m / 90).toFixed(3)})`;
    }
  }

  // ---- the card of a catch: everybody sees it. Large for the one who is caught; for all others a strip under the banner, clear of the scene. A tap closes it, and it goes by itself
  const cWho = h('b', { class: 'tl-cwho' }), cSays = h('p', { class: 'tl-csays' }), cPay = h('p', { class: 'tl-cpay', hidden: true }), cEl = h('div', { class: 'tl-caught', hidden: true, onpointerdown: e => { e.stopPropagation(); }, onclick: e => { e.stopPropagation(); shutCard = cardOf; cardOff(); } }, h('strong', { text: W.labels.caught }), h('div', { class: 'tl-crow' }, pict('chef'), h('div', {}, cWho, h('span', { text: W.card.job }))), cSays, cPay); tags.append(cEl);
  let shutCard = 0 /* whose card was tapped away */, cardOf = 0, cardTill = 0, cardT = 0, sold = 0; const cardLeft = () => max(0, cardTill - performance.now());
  const placeCard = () => { const b = banner.getBoundingClientRect(), o = tags.getBoundingClientRect(); if (b.height) cEl.style.setProperty('--under', `${round(b.bottom - o.top + 8)}px`); }; // the banner has one line, two or three
  function cardFor(sec) { cardTill = max(cardTill, performance.now() + sec * 1000); clearTimeout(cardT); cardT = setTimeout(cardOff, cardLeft()); if (cEl.hidden) show(cEl, true); }
  let sumDue = 0; /* the round whose summary waits for the card */ function cardOff() { clearTimeout(cardT); show(cEl, false); cardOf = cardTill = 0; const id = sumDue; sumDue = 0; if (id) setTimeout(() => { if (T()?.id === id && T().ph === 'sum' && !panelMode()) openPanel('sum'); }, 30); }
  function caughtCard(n, line) { cardOff(); cardOf = n; cEl.classList.toggle('mine', n === seat()); placeCard(); setText(cWho, who(n)); setText(cSays, line ? `TT: “${line}”` : W.card.wait); cSays.classList.add('wait'); show(cPay, sold); if (sold) setText(cPay, fill(W.card.paid, { n: sold })); cardFor(n !== seat() ? CARD : EXCUSE + 1); /* the caught one is choosing the excuse meanwhile */ }
  function excuseCard(n, text) { if (shutCard === n) return n !== seat() && note(fill(W.events.excuse, { who: called(n), text })); if (cardOf !== n) caughtCard(n); setText(cSays, `“${text}”`); cSays.classList.remove('wait'); cardTill = 0; cardFor(CARD); }
  function paidCard(n) { setText(cPay, fill(W.card.paid, { n })); show(cPay, true); if (cardOf) cardFor(CARD); }

  // ================================================================ the figures: caps, who is in the game, where the simulated ones go, which doors are shut
  let dressed = false, limited = null, hushed = false; const legs = new Map(), mended = new Map();
  const reason = g => { const t = T(), n = now(); if (!GATES.includes(g)) return 'staff'; if (t?.shut?.until > n && (g === t.shut.coach || g + 1 === t.shut.coach)) return 'shut'; return isTT() && t?.block[g]?.until > n ? 'blocked' : ''; };
  const holder = n => n ? called(n) : W.somebody; // a door held by somebody with a ticket: nobody is told who
  // what stands across a door in the scene, for everybody who can see it: held against the TT, shut by the whistle, or the way out of the game
  const barsNow = t => { if (t?.ph !== 'play') return []; const n = now(), l = playing() ? [LO - 1, HI].map(gate => ({ gate, text: W.labels.staff, kind: 'staff' })) : []; for (const gate of GATES) { const b = t.block[gate], w = t.shut?.until > n && (gate === t.shut.coach || gate + 1 === t.shut.coach) ? t.shut.until : 0, u = max(w, b?.until > n ? b.until : 0); if (u) l.push({ gate, text: fill(w ? W.labels.shut : W.labels.blocked, { sec: max(1, ceil(u - n)) }), kind: 'no' }); } return l; };
  let barsKey = ''; function paintBars(c, t) { const l = barsNow(t), k = JSON.stringify(l); if (k !== barsKey) { barsKey = k; c.bars?.(l); } }
  // where you look while you stand: at the TT, or down the aisle to the door they would come through, during a stamp; at the door you hold
  function gaze() { const c = coach(), t = T(), p = person(seat()); if (!c || !('gaze' in c)) return; let z = null; if (playing() && p) { const q = person(t.tt), i = coachOf(p.z), l = GATES.filter(g => g === i || g + 1 === i); if (heldGate && now() - held < BLOCK) z = { x: 0, z: gateZ(heldGate) }; else if (stand && !isTT()) z = q && coachOf(q.z) === i ? { x: q.x, z: q.z } : { x: 0, z: gateZ(l.length > 1 && q ? q.z > p.z ? min(...l) : max(...l) : l[0]) }; } if (z) z.x = p.x + max(-1, min(1, (z.x - p.x) / (.12 * abs(z.z - p.z) || 1))) * .12 * abs(z.z - p.z); /* nearly along the aisle: across it the wall is right behind you, and the camera in your neck */ c.gaze = z; }
  let refusedAt = 0; const limit = { lo: LO, hi: HI, shut: g => !!reason(g), refuse(g) { const n = performance.now(), k = reason(g) || 'staff'; if (n - refusedAt < 2500) return; refusedAt = n; note(fill(W.events[k], { who: holder(T()?.block[g]?.seat), sec: max(1, ceil((T()?.shut?.until || 0) - now())) })); } };
  function figures() {
    const c = coach(), t = T(); if (!c?.people) return; const live = !!t && t.ph !== 'join' && !!seat();
    const lim = playing() ? limit : null; if (limited !== lim || c.limit !== lim) { if (lim && limited !== lim) { c.report?.(); /* the engine must know where you are before you can press anything */ const i = c.here?.().coach; if (i < LO || i > HI) c.arrive ? c.arrive() : c.goCoach?.(HOME); } c.limit = limited = lim; c.labelAt = lim ? shell.labelAt : null; } c.machines?.(!!lim, lim && !isTT() ? COACHES.map(q => q.i).filter(used) : []); // whoever stands outside is put into the Adda first
    paintBars(c, t); if (hushed !== playing()) { hushed = playing(); host.plan?.hush?.(hushed); }
    if (!live) { if (dressed) { dressed = false; legs.clear(); for (const p of c.people) { if (p?._served) { p._served = false; p.chai = 0; } if (!p?.tl) continue; p.tl = false; p.hat?.(p.role || null); if (p.sim) p.slot = -1; } } return; }
    dressed = true; for (const p of c.people) { if (!p?.on) continue; const r = riderOf(p.seat), inn = p.seat === t.tt || !!r && !r.out; if (!inn) { if (p.tl) { p.tl = false; p.hat?.(p.role || null); if (p.sim) p.slot = -1; } continue; } if (!p.tl) { p.tl = true; p.hired = p.frozen = false; if (p.gest === 'dance') p.gt = 0; } p.hat?.(p.seat === t.tt ? 'tt' : r.caught ? 'pantry' : null); if (r?.caught && t.ph === 'play' && !(p.chai > 1)) { p.chai = 30; p._served = true; } /* paper hat and a glass of chai: they serve now */ }
    if (t.ph !== 'play') return; const n = now();
    for (const k in t.legs) { const q = +k, l = t.legs[k], p = person(q), had = legs.get(q); if (!p) continue; if (had !== l) { legs.set(q, l); const a = legAt(l, n); if (!had && l.at < n - 1 && apart(p, a) > 6) p.put?.(a.x, a.z, p.r || 0); if (n < l.to || apart(p, l) > .5) c.send?.(q, l.x, l.z, l.v, l.x0 === l.x && l.z0 === l.z ? undefined : max(.1, l.to - n)); /* at the start of a round nobody knows where they come from */ } else if (n > l.to && apart(p, l) > 6) p.put?.(l.x, l.z, p.r || 0); else if (n > l.to + 1 && !p.path?.length && apart(p, l) > 1.7 /* they may stand beside somebody */) { if (mended.get(q) === l) p.put?.(l.x, l.z, p.r || 0); else { mended.set(q, l); c.send?.(q, l.x, l.z, l.v); } } /* they stopped somewhere else (after a reload the coach was not there yet): the TT could stand beside them and be told to walk up */ }
  }

  // ================================================================ standing on a machine, walking out of a ring
  function stamping(dt) {
    const y = you(), p = person(seat()), c = playing() && y.role === 'rider' && !y.excuses ? machine() : 0, still_ = p && !p.path?.length && !(p.push > .1), ok = c && still_ && !used(c) && now() - stampAt > STAMP_GAP;
    if (!ok) { if (stand) { stand = null; dialRun(0); paint(); } return; }
    if (!stand || stand.c !== c) { stand = { c, t: 0, sent: false }; dialRun(STAMP_SEC); paint(); return; } stand.t += dt; if (stand.t >= STAMP_SEC && !stand.sent) { stand.sent = true; sentStamp = performance.now(); say({ do: 'stamp', coach: c }); paint(); } else if (stand.sent && performance.now() - sentStamp > 2500) { stand = null; dialRun(0); } // no answer: try again
  }
  function ringWatch() { const t = T(), r = t?.ring; if (r && isTT() && playing() && !following()) coach()?.follow?.(r.seat); /* again as soon as the thumb is off the stick */ if (!r || !playing() || performance.now() - off < 350) return; const tt = isTT(), me = r.seat === seat(); if (!tt && !me) return; const a = person(t.tt), b = person(r.seat); if (a && b && apart(a, b) > BREAK_D) { off = performance.now(); S.send({ t: 'tl', do: 'off' }); } /* again until the ring is gone: the engine may still think them nearer. Nobody has pressed anything, so no words if it says no */ }

  // ================================================================ the sheet: the summary, whom to point at, how it goes
  const panel = { id: 'ticketless', free: true, get high() { return playing() && this.mode !== 'sum'; } /* above the stick and the buttons: the clock runs */, mode: '', title: W.name, el: h('div', { class: 'tl-sheet' }), key: '', only: 0,
    paint() { const t = T(); if (this.mode === 'sum') return paintSum(); if (this.mode === 'start') return t ? shell.close?.() : paintStart(); if (!playing() && this.mode === 'tip') return shell.close?.(); if (this.mode === 'tip') paintTip(); else paintHelp(t); } };
  const panelMode = () => shell.isOpen?.(panel) ? panel.mode : '';
  function openPanel(mode, from, only = 0) { if (shell.typing?.()) return; panel.mode = mode; panel.key = ''; panel.only = only; panel.title = mode === 'tip' ? W.tip.title : mode === 'sum' ? sumTitle() : W.name; shell.open?.(from); }
  const fresh = (k, make) => { if (panel.key === k) return; panel.key = k; const top = panel.el.parentNode?.scrollTop; panel.el.replaceChildren(...make().filter(Boolean)); if (top && panel.el.parentNode) panel.el.parentNode.scrollTop = top; };
  function paintStart() { fresh('start', () => [h('ul', { class: 'pt-lines tl-start' }, W.start.lines.map(x => h('li', { text: fill(x, { n: STAMPS_SAFE }) }))), btn(W.start.go, () => { told.add('start'); rider.set('tlHints', [...told]); shell.close?.(); say({ do: 'start' }); }, 'main')]); }
  function paintTip() {
    const l = T().riders.filter(r => r.seat !== seat() && active(r.seat) && (!panel.only || r.seat === panel.only)), wt = you().wt || []; if (!you().tip || you().caught) return shell.close?.();
    fresh(`tip ${l.map(r => r.seat)} ${wt}`, () => [h('p', { class: 'pt-hint', text: l.length ? fill(W.tip.text, { samosa: PAY.samosa, team: PAY.team }) : W.tip.none }), h('div', { class: 'tl-people' }, l.map(r => { const b = h('button', { type: 'button', onclick: () => { take('tip', { do: 'tip', seat: r.seat }); shell.close?.(); } }, h('b', { text: called(r.seat) }), wt.includes(r.seat) ? h('span', { text: W.labels.bare }) : null); return b; })), btn(W.tip.no, () => shell.close?.())]);
  }
  function paintHelp(t) { const p = playing(), k = `help ${p ? roleNow() : ''}`; if (!t) return shell.close?.(); fresh(k, () => [p && h('p', { class: 'tl-goal' }, h('b', { text: W.roles[roleNow()].title }), h('span', { text: fill(W.roles[roleNow()].line, { n: STAMPS_SAFE, team: PAY.team }) })), h('ul', { class: 'pt-lines' }, W.help.lines.map(x => h('li', { text: fill(x, { n: STAMPS_SAFE, pay: PAY.stamp, team: PAY.team }) }))), h('div', { class: 'tl-acts' }, h('div', { class: 'pt-two' }, p && btn(W.help.leave, () => { remember({ quit: true }); say({ do: 'quit' }); shell.close?.(); }), btn(p ? W.help.back : W.help.close, () => shell.close?.(), p ? 'main' : '')))]); }

  // why it is over, in plain words. The last one who gave the ticket away and was safe at once would wonder most
  const whyText = (z, me) => { const E = W.sum, l = z.fates.filter(f => f.fate !== 'given' && f.fate !== 'left'), k = z.why === 'none' && l.length ? l.every(f => f.fate === 'caught') ? 'caught' : l.every(f => f.fate === 'safe') ? 'safe' : 'none' : z.why, by = z.by; last = by?.how === 'pass' ? by.seat === me ? E.whyGave : E.whyPass : by ? by.seat === me ? E.byYou[by.how] : E.by[by.how] : ''; const q = z.check, line = q && `${fill(isTT() ? E.checkYours : E.checkLast, { who: who(q.seat) })} ${E[`how_${q.result}`]}`; return [fill([E.why[k] || E.why.none, q?.result === 'caught' && by?.how === 'caught' && by.seat === q.seat ? '' : last].filter(Boolean).join(' '), { n: STAMPS_SAFE, who: by ? called(by.seat) : '' }), line].filter(Boolean).join(' '); };
  // the best of the match, simulated players too: added up here, round by round; not after a reload in between
  let sums = new Map(), sumsN = 0; function addUp(t) { if (t.n === 1) { sums = new Map(); sumsN = 0; } sumsN++; for (const p of t.sum.pay) sums.set(p.seat, (sums.get(p.seat) || 0) + p.total); }
  const best = () => { if (sumsN !== T().n) return ''; const l = [...sums].sort((a, b) => b[1] - a[1]), top = l.filter(q => q[1] === l[0][1]); return l[0]?.[1] > 0 ? fill(W.sum.best, { who: top.map(q => who(q[0])).join(', '), n: signed(l[0][1]) }) : ''; };
  const sumTitle = () => { const t = T(); return t?.sum?.last ? W.sum.last : fill(W.sum.title, { n: t?.n, of: t?.of }); };
  function again(on) { const t = T(); lock.again = performance.now() + 900; say({ do: t?.you ? 'again' : 'join', on }); if (!on) { gone = t?.id || 0; shell.close?.(); } else mark({ again: true }); paint(); }
  const aName = h('span'), aBtn = h('button', { type: 'button', class: 'btn main', onclick: () => again(true) }, aName), aText = h('p', { class: 'tl-next' }), aRow = h('div', { class: 'tl-acts' }, h('div', { class: 'tl-nextrow' }, aText, h('button', { type: 'button', class: 'pt-link', text: W.sum.leave, onclick: () => again(false) })), h('div', { class: 'pt-two' }, btn(W.dare.button, () => shell.dare?.(dareNow()), 'tl-dare'), aBtn));
  // ---- a dare for a friend: what has just happened, and a picture of it. The picture is drawn ahead: a phone shares only inside the tap. No other player is named, and the name on it is a title from the site's list, without initials or anything somebody has typed
  function resultOf(t) {
    const z = t.sum, me = seat(), pay = z.pay.find(p => p.seat === me), all = z.fates.filter(f => /^(caught|safe|free)$/.test(f.fate)), got = all.filter(f => f.fate === 'caught').length, f = z.fates.find(q => q.seat === me), by = titleOf(st.seats.find(p => p.seat === me)?.name?.title); if (!pay || f?.fate === 'left' || !all.length) return { k: 'watch' };
    if (isTT()) { const n = round((pay.parts.catch || 0) / PAY.catch); return { k: n ? 'tt' : 'ttNone', n, of: all.length, by }; } if (f?.fate === 'caught') { const text = find(W.excuses, z.excuses.find(x => x.seat === me)?.pick)?.text; return { k: text ? 'caught' : 'caughtPlain', text, by }; }
    if (f?.fate === 'safe' || f?.fate === 'free') return { k: f.fate === 'safe' && f.stamps ? 'safe' : 'free', n: f.stamps, by }; const n = all.length - got; return { k: n ? 'away' : 'none', n: n || got, of: all.length, by };
  }
  let picture = null; /* { id, file } */ function drawAhead(t) { if (picture?.id === t.id) return; const o = resultOf(t), p = picture = { id: t.id, file: null }; if (o.k !== 'watch') setTimeout(() => cardFile(o).then(f => { p.file = f; }).catch(e => console.warn('card', e.message)), 250); /* after the sheet has come up */ }
  const dareNow = () => { const t = T(), o = resultOf(t); return { text: fill(W.dare[o.k], o), file: picture?.id === t.id ? picture.file : null }; };
  function paintSum() {
    const t = T(), z = t?.sum; if (!z || t.ph !== 'sum') return shell.close?.(); const me = seat(), mine = z.pay.find(p => p.seat === me), inn = t.in.includes(me), left = max(0, ceil(t.until - now())), E = W.sum, human = n => !st.seats.find(p => p.seat === n)?.sim, solo = alone(); drawAhead(t);
    fresh(`sum ${t.id}`, () => [
      h('div', { class: 'pt-ticket tl-result' }, h('p', { class: 'tl-why', text: whyText(z, me) }), mine && h('b', { class: 'tl-got', text: fill(E.got, { n: signed(mine.total) }) }), mine && h('ul', {}, Object.keys(PAY).filter(k => mine.parts[k]).map(k => h('li', {}, h('span', { text: k === 'stamp' ? fill(E.stamps, { n: round(mine.parts.stamp / PAY.stamp), pay: PAY.stamp }) : E.parts[k] }), h('b', { text: signed(mine.parts[k]) }))), Object.values(mine.parts).some(Boolean) ? null : h('li', {}, h('span', { text: E.nothing }))), mine && h('p', { class: 'tl-buys', text: E.buys })),
      z.last && best() && h('p', { class: 'tl-goal' }, h('b', { text: best() })),
      z.stats.held > 0 && h('p', { class: 'tl-tale', text: fill(E.held, { n: z.stats.held }) }),
      h('h3', { text: E.bare }), h('ul', { class: 'tl-fates' }, z.fates.map(f => h('li', { 'data-f': f.fate }, h('b', { text: who(f.seat) }), h('span', { text: E.fate[f.fate] })))),
      z.passes?.length > 0 && h('h3', { text: E.passes }), ...(z.passes || []).map(x => h('p', { class: 'tl-tale', text: fill(E.pass, { who: who(x.from), whom: x.to === me ? W.you.toLowerCase() : called(x.to) }) })),
      z.tips.length > 0 && h('h3', { text: E.tips }), ...z.tips.map(x => h('p', { class: 'tl-tale', text: fill(E[x.kind] || E.none, { who: who(x.from), whom: x.to === me ? W.you.toLowerCase() : called(x.to) }) })),
      z.excuses.length > 0 && h('h3', { text: E.excuses }), ...z.excuses.map(x => h('p', { class: 'tl-tale' }, h('b', { text: `${who(x.seat)}: ` }), `“${find(W.excuses, x.pick)?.text || ''}”`)),
      z.pay.filter(p => human(p.seat)).length > 1 && h('h3', { text: E.pay }), z.pay.filter(p => human(p.seat)).length > 1 && table(z.pay.filter(p => human(p.seat)).sort((a, b) => b.total - a.total)), z.totals.length > 1 && t.n > 1 && h('h3', { text: E.total }), z.totals.length > 1 && t.n > 1 && table(z.totals), aRow]);
    const next = z.last ? '' : z.next ? fill(E.next, { who: who(z.next) }) : E.nextSim; setText(aText, [next && `${next}.`, inn ? fill(E.in, { sec: left }) : `${fill(z.last ? E.waitLast : solo ? E.alone : E.wait, { sec: left })}.`].filter(Boolean).join(' ')); setText(aName, z.last ? E.more : E.again); show(aBtn, !inn); aBtn.disabled = !free('again');
  }
  const table = l => h('ul', { class: 'tl-table' }, l.map(p => h('li', {}, h('span', { text: who(p.seat) }), h('b', { text: signed(p.total) }))));

  // ================================================================ this browser's own history: the last 50 rounds, no names
  let part = '', idle = 0; const read = () => { try { const l = JSON.parse(localStorage.getItem(HISTORY) || '[]'); return Array.isArray(l) ? l : []; } catch { return []; } }, write = l => { try { localStorage.setItem(HISTORY, JSON.stringify(l.slice(-KEEP))); } catch { } };
  function remember(more) { const t = T(); if (!t || !part) return; write([...read(), { at: round(now()), n: t.n, of: t.of, role: part, idle: round(idle), again: false, ...more }]); part = ''; }
  function mark(more) { const l = read(), e = l.at(-1); if (e && now() - e.at < 120) { Object.assign(e, more); write(l); } }

  // ================================================================ what happens
  let passes = 0, flashes = 0; /* what the TT has heard of */ let myTally = 0; /* my hiccups that a TT in my coach has heard */ let tips = 0, mine = 0; // mine: the stamps I have heard this round
  const alone = () => { const t = T(); return !!t && st.seats.filter(p => !p.sim && (p.seat === t.tt || riderOf(p.seat) && !riderOf(p.seat).out)).length < 2; }, owed = () => playing() && !isTT() ? max(mine, you().stamps?.length || 0) * PAY.stamp + sold : 0;
  let tipOn = 0; // whom I have told on, until it is known what came of it
  function tipEnd(how) { if (!tipOn) return; const n = tipOn; tipOn = 0; note(fill(W.events[how], { who: called(n), samosa: PAY.samosa }), 5); }
  S.on('tl', m => {
    const t = T(), me = seat(), E = W.events, inn = playing(), y = you(); if (!me) return;
    switch (m.ev) {
      case 'open': tally.clear(); sound('whistle'); if (!t?.in.includes(me) && !shell.pair?.(t?.by)) note(W.join.title); break;
      case 'play': tally.clear(); cleared.clear(); legs.clear(); tips = mine = pick = sold = passes = flashes = myTally = 0; held = -1e4; headed = 0; lead = { c: 0, at: -1e4, hic: false }; heard.clear(); cardOff(); shutCard = bound = dared = heldGate = tipOn = 0; hicced = false; part = ''; idle = 0; stand = null; roleWas = ''; chosen = ''; stampAt = -1e4; hintUntil = 0; hintNext = performance.now() + 6000; for (const k in lock) delete lock[k]; shell.quiet?.(); shell.floor?.(); break;
      case 'you': if (!m.you) { if (part) note(E.out); part = ''; break; } if (!part) { part = m.you.role === 'tt' ? 'tt' : m.you.ticket ? 'pakka' : 'wt'; since = now(); shell.inside?.(); const R = W.roles[roleNow()]; shell.speak?.(`${R.title}. ${fill(R.line, { n: STAMPS_SAFE, team: PAY.team })}`); }
        if (m.you.role === 'tt') { for (const x of m.you.tips.slice(tips)) { const c = coachAt(x.seat); note(fill(c === null ? E.tipFar : E.tip, { coach: coachName(c), who: called(x.seat) }), 5, goSee(x.seat)); } tips = m.you.tips.length; } else if (m.you.safe && roleWas && roleWas !== 'safe' && roleWas !== 'caught') { note(fill(E.safe, { n: STAMPS_SAFE }), 5); sound('chime'); } else if (roleWas === 'pakka' && !m.you.ticket && !m.you.caught) { note(fill(E.gave, { who: gaveTo }), 5); shell.speak?.(fill(E.gave, { who: gaveTo })); } else if (roleWas === 'wt' && m.you.ticket) { note(E.got, 5); shell.speak?.(E.got); sound('chime'); } break;
      case 'hic': hicced = true; popup(m.seat, W.labels.hic); coach()?.act?.('hic', m.seat); sound('hiccup', m.seat); { const c = coachAt(m.seat), d = coachAt(me); if (!inn || c === null || d === null) break; if (m.seat === me) { const q = coachAt(t.tt); if (q === d) myTally++; note(q === null ? E.hicFar : q === d ? fill(E.hicYou, { n: myTally }) : abs(q - d) < 2 ? E.hicBeside : E.hicFar, 5); break; } if (!isTT() || abs(c - d) > 1) break; /* in your own coach you hear who it was; next door you only hear where, unless you see them */
        const known = c === d || stage?.tag(m.seat, spot).visible; if (known) for (const l of [tally, heard]) l.set(m.seat, (l.get(m.seat) || 0) + 1); hint_(c, !known || c !== d); note(fill(known ? E.hicWho : E.hicNext, { who: called(m.seat), coach: coachName(c) }), 3, known ? goSee(m.seat) : goTo(c)); } break;
      case 'ring': closeIn(m.seat, m.until); bubble(t.tt, E.ask, RING); if (m.seat === me) { shell.floor?.(); shell.speak?.(E.ringYou); navigator.vibrate?.(60); } else if (!isTT()) note(fill(E.ring, { who: called(m.seat) })); if (isTT()) { dialRun(max(.1, m.until - now())); pick = m.seat; coach()?.follow?.(m.seat); } break;
      case 'off': dialRun(0); if (isTT() && m.why !== 'ran') { pick = 0; coach()?.follow?.(0); } if (m.why === 'left') break; note(m.seat === me ? m.why === 'ran' ? E.ranYou : '' : isTT() ? fill({ bolt: E.whyBolt, ran: E.whyRan, far: E.whyRan, shut: E.whyShut, door: E.whyShut }[m.why] || E.ranTT, { who: called(m.seat) }) : m.why === 'ran' ? fill(E.ran, { who: called(m.seat) }) : '', isTT() || m.seat === me ? 5 : 3); break;
      case 'valid': dialRun(0); if (isTT()) { lock.check = performance.now() + 1500; /* the button names somebody else now: not for a second tap */ pick = 0; coach()?.follow?.(0); } cleared.add(m.seat); bubble(t.tt, E.valid); note(m.seat === me ? E.validYou : isTT() ? fill(heard.get(m.seat) > 1 ? !passes ? E.validStamps : flashes < STAMPS_SAFE ? E.validPass : E.validEither : E.validTT, { who: called(m.seat), n: STAMPS_SAFE }) : `${called(m.seat)}: ${E.valid}`, isTT() ? 5 : 4); if (m.seat === tipOn && m.seat !== me) tipEnd('tipHad'); if (isTT() && y?.checks > 0 && !(heard.get(m.seat) > 1)) { hintNext = 0; tell('wrong'); } break;
      case 'caught': dialRun(0); if (isTT()) { lock.check = performance.now() + 1500; pick = 0; coach()?.follow?.(0); } sound('caught'); popup(m.seat, W.labels.caught, 'bad'); caughtCard(m.seat, find(W.caughtLines, m.line)?.text); shell.speak?.(m.seat !== me ? fill(E.caught, { who: called(m.seat) }) : E.caughtYou); /* the cards say it */ if (m.seat === me) navigator.vibrate?.([80, 60, 160]); break;
      case 'excuse': { const x = find(W.excuses, m.pick)?.text; if (x) { excuseCard(m.seat, x); shell.speak?.(fill(E.excuse, { who: who(m.seat), text: x })); } break; }
      case 'paid': sold = m.n; paidCard(sold); tipOn = m.seat; tipEnd('tipPaid'); shell.gain?.(sold); sound('chime'); break;
      case 'tipped': tipOn = m.seat; note(fill(E.tipped, { who: called(m.seat) }), 5); break;
      case 'tipend': tipOn = m.seat; tipEnd(m.end === 'left' ? 'tipLeft' : 'tipSafe'); break;
      case 'blocked': note(m.held ? m.tt ? E.blockHeld : E.blockSome : E.blockNone, 5); break;
      case 'pass': passes++; if (m.coach === coachAt(me)) myTally = 0; forget(m.coach); note(fill(E.pass, { coach: coachName(m.coach) }), 5, m.coach !== coachAt(me) ? goTo(m.coach) : null); break;
      case 'bolt': coach()?.fast?.(m.seat, max(.1, m.until - now())); popup(m.seat, W.labels.bolt, 'run'); note(m.seat === me ? fill(E.boltYou, { sec: BOLT }) : fill(E.bolted, { who: called(m.seat) }), m.seat === me ? 5 : 3); if (m.seat === me && !going() /* faster to the stamp */) boltOff(17, 7); break;
      case 'whistle': sound('whistle'); bubble(t.tt, W.labels.whistle, 2); note(fill(E.whistle, { coach: coachName(m.coach) }), 4); break;
      case 'block': if (m.seat === me) { held = now(); heldGate = m.gate; } note(m.seat === me ? fill(abs((person(me)?.z ?? gateZ(m.gate)) - gateZ(m.gate)) > 4 ? E.blockFar /* it works from the whole coach */ : E.blockYou, { sec: BLOCK, coach: coachName(coachAt(me) === m.gate ? m.gate + 1 : m.gate) }) : fill(E.block, { who: holder(m.seat) }), m.seat === me ? 5 : 2); break;
      case 'stamp': sound('thunk', m.seat); popup(m.seat, W.labels.thunk, 'ink'); coach()?.act?.('stamp', m.seat); if (m.seat === me) { stampAt = now(); stand = null; dialRun(0); mine++; shell.gain?.(PAY.stamp); note(fill(E.stampYou, { pay: PAY.stamp, n: STAMPS_SAFE, have: stampsNow([m.coach]) }), 5); } break;
      case 'flash': flashes++; hint_(m.coach, false); host.plan?.flash?.(m.coach, FLASH * 1000); note(fill(E.flash, { coach: coachName(m.coach) }), 3, m.coach !== coachAt(me) ? goTo(m.coach) : null); if (m.coach !== coachAt(me)) tell('flash'); break;
      case 'tt': note(fill(E.tt, { who: called(m.tt) })); break;
      case 'left': if (m.seat !== me) note(fill(E.left, { who: called(m.seat) })); break;
      case 'sum': dialRun(0); stand = null; hintUntil = 0; sound('chime'); coach()?.follow?.(0); if (t?.you) { shell.quiet?.(); remember({ why: t.sum.why, ...t.sum.stats }); addUp(t); if (cardOf) { cardTill = 0; cardFor(CARD); } if (cardOf) sumDue = t.id; /* the last catch is seen first */ else openPanel('sum'); } break;
      case 'over': cardOff(); if (panelMode()) shell.close?.(); dialRun(0); stand = null; break;
    }
    figures(); paint();
  });

  // ================================================================
  let last = 0;
  return {
    start, banner, pad, tags, play, panel, wire(o) { shell = o || {}; }, get busy() { return joined(); }, get playing() { return playing(); }, get owed() { return owed(); }, get card() { return !join.hidden || !excuse.hidden; },
    above(n) { return isTT() && tally.get(n) ? 32 : playing() && you().wt?.includes(n) ? 27 : 0; }, // what stands over a name, in pixels
    nameTag(n) { const t = T(); return t && t.ph !== 'join' && (n === t.tt || riderOf(n)) ? { text: n === t.tt ? `TT, ${called(n)}` : called(n), tt: n === t.tt, face: !!st.seats.find(p => p.seat === n)?.sim } : null; },
    error(code) { if (code === 'far' && isTT() && pick && performance.now() - asked < 1500 && off < asked) return fill(W.events.farTT, { who: called(pick) }); if (code === 'far' && performance.now() - off < 1500 && off > asked) return ''; return W.errors[code] && code !== 'busy' ? W.errors[code] : performance.now() - asked < 1500 ? W.errors.phase : ''; },
    tap(n) { const t = T(); if (!playing() || n === seat()) return false; const up = () => { shell.inside?.(); coach()?.goPerson?.(n); return true; }; /* never a card over the stick while the clock runs */ if (n !== t.tt && !riderOf(n)) note(fill(W.events.notIn, { who: called(n) }), 4); if (!active(n)) return up(); if (isTT()) { if (!t.ring) { pursue(n); paint(); } return true; } /* it walks you up to them and never spends a check: that is the button's */ if (coachAt(n) !== coachAt(seat())) return up(); if (you().tip && !you().caught) { openPanel('tip', null, n); return true; } return up(); },
    update(dt) {
      if (st.cp) { if (!play.hidden) paint(); return; } // Chain pulling has the figures now
      if (!st.you) { if (dressed || limited || hushed) { const c = coach(); if (c) { c.limit = c.labelAt = null; c.machines?.(false); } limited = null; for (const p of c?.people || []) if (p?.tl) { p.tl = false; p.hat?.(p.role || null); } dressed = false; if (hushed) host.plan?.hush?.(false); hushed = false; } if (!banner.hidden || !play.hidden || !pad.firstChild.hidden) paint(); return; }
      const n = performance.now(); stamping(dt || 0); going(); gaze(); ringWatch(); if (panel.high && panelMode() && coach()?.steering) shell.close?.(); /* they walk on: the sheet is out of the way */ moveTags(); if (playing() && cur.main && !cur.main.on && !cur.main.live && !cur.main.walks && !cur.side.some(o => o.on)) idle += dt || 0; if (n - last < 125) return; last = n; figures(); paint(); if (over.size) solids(); if (cardOf) placeCard(); if (playing()) { part ||= isTT() ? 'tt' : you().ticket ? 'pakka' : 'wt'; /* back after a reload */ lookForHints(); }
    },
  };
}
