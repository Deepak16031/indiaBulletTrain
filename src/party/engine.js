// Party train: the rules of ONE coach. Pure and deterministic: no DOM, no Date, no Math.random, no timers, no network.
// Time comes in as an argument, randomness from a seeded generator whose state lives in the coach state.
// The same file runs in the room server (the authority for a shared coach) and in the browser (the solo coach).
//
//   import { V, create, apply, due, view, count } from './engine.js';
//   const st = create({ seed, dep, kind: 'pub' | 'pvt', cap, voice });   // dep: the trip's departure, epoch seconds (a time inside a trip is taken
//                                                                        // as that trip). cap: seats, 1..16 (default 6 pub, 8 pvt).
//                                                                        // voice: false = no voice here (`voice` and `rtc` are refused). A public
//                                                                        // coach has voice only with voice: true; a private one unless false.
//   const out = apply(st, { t: 'join', pid, name, v: V }, now, pl);      // out: [{ to, m }] in order. The host only delivers
//                                                                        // pl (optional, while st.tl or st.cp): { [pid]: { x, z } }, where riders are on the floor
//   const wake = due(st);                                                // call apply(st, { t: 'tick' }, now) at that time (Infinity: never)
//   const snap = view(st, pid, now);                                     // the `welcome` body for one player
//   const { humans, seats } = count(st);                                 // connected people, seats in the coach
// Also exported, both pure helpers for the people who draw: textOf(src, id, values) and scheduleOf(dep).
//
// `st` is plain data and survives JSON.parse(JSON.stringify(st)) exactly, between any two calls.
// `to` is a pid, an array of pids, or '*' (everyone connected). No message ever contains a pid: people are seat numbers.
// apply never throws. If it ever catches an error of its own it counts it in st.bug (the checker fails on that).
//
// ===================================================================================================== time
// `now` is epoch seconds and may be a fraction. A `now` behind the engine's clock (two sockets, a jittery host) is
// clamped to the clock; a `now` that is not a finite number means "no news about the time". Everything that is
// scheduled is kept as a time in the state. At the start of every apply the engine settles all that fell due, in order.
// A host that slept (its wake-up came more than RESYNC s late) gets one `welcome` per connected player instead of the
// stale messages. A coach with nobody connected asks for no wake-ups and catches up when somebody joins.
// `due` is as late as the rules allow: things with slack (a simulated passenger's line, the simulated TT's turn) ride
// along with the next wake-up and only force one when their slack runs out.
//
// ===================================================================================================== events in
// From the host:
//   { t: 'join', pid, name, v }   a socket said hello. pid: a string of 8 to 64 characters (anything else is ignored).
//                                 name: { title, tag } (+ { text } in a private coach). v must be V.
//                                 Already connected (a second tab): the FIRST message of the answer is `moved`, meant for
//                                 the OLD connection; the host delivers it there, closes it, and gives the rest to the new one.
//   { t: 'gone', pid }            the socket closed
//   { t: 'tick' }                 nothing happened, time passed
// From a player (the host adds pid):
//   { t: 'name', name }                    change the name (once per NAME_GAP s)
//   { t: 'hand', role }                    role 'driver' | 'tt' | 'pantry': raise a hand. role null: lower it (and decline an offer)
//   { t: 'accept' }                        take the role that was offered
//   { t: 'drop' }                          give up the role held now (or the offer, or the place in the queue)
//   { t: 'answer', call, pick, ms }        answer an open call. pick and ms by kind, see `call` below
//   { t: 'order', item, treat }            buy from the menu. treat: one for everybody in the bay
//   { t: 'horn' }                          driver: sound the horn. Anybody else: "Horn please", costs HORN_COST
//   { t: 'say', line }                     a canned line (content SAY id)
//   { t: 'voice', on }                     voice presence flag
//   { t: 'mute', seat, on }                vote to mute a seat (the local mute is the client's own business)
//   { t: 'rtc', to: seat, data }           voice signalling for one other seat
//   { t: 'ping' }                          answered with `pong`
//   { t: 'tl', do, ... }                   Ticketless, a game of the whole coach: everything about it is in ticketless-shared.js
//
// ===================================================================================================== messages out
// Lines of text never travel. A line is { src, id }: `src` is a path into content.js ('DRIVER.fail', 'TICKETS.results.catch',
// 'LOG', 'BOTS', 'SAY', 'ANNOUNCE', 'PANTRY.pours.perfect' ...) and `id` the entry there; textOf(src, id, values) resolves it.
// A person in `v` (values) is `seat` plus `name` ({ title, tag, text? }) or `bot` (content BOTS id); a station is its id
// (content STATION_NAMES has the name to show; textOf fills it in).
//
// ---- to one player
//   welcome   the snapshot, = view(). Always the first thing a `join` is answered with (after `moved`); what the arrival
//             sets off (a hidden ticket, an offer, `roles`) follows as ordinary messages. Sent again to everybody after the host slept.
//             { t, v, kind, cap, dep, dir, arr, voice, now,
//               you: null | { seat, name, wallet, role, queue, offer: null | { role, until }, ticket: null | <ticket body>,
//                             stamps: [station id], tasted: [item id], voice, muted, mutes: [seat], lock: { role: until },
//                             calls: [<call body>] },
//               seats:  [{ seat, name, role, voice, muted }  |  { seat, sim: true, bot }],      people connected now, and the simulated bay
//               roles:  { driver, tt, pantry: { seat: n | null (simulated staff), ends: sec | null, queue: [seat], offer: seat | null, away: true? } },
//               menu:   { at: station id, items: [{ id, price, stock? }] },                      stock only on the station special
//               orders: [{ id, seat, sim?, item, n, treat?, at }],                               open orders, oldest first. seat 0: somebody further down the coach
//               log:    [{ at, src, id, v }],                                                    the last LOG_MAX lines
//               phase:  see `phase`,
//               tl:     null | the round of Ticketless, with your own `you` in it (ticketless-shared.js),
//               cp:     null | the round of Chain pulling, the same way (chain-shared.js). Never both }
//   call      { t, id, kind, at, ttl, ... }  answer before at + ttl with { t: 'answer', call: id, pick, ms }. One result follows (two for a human
//             passenger the TT waves on: see `result`). Kinds:
//               card      driver   { card, v: { station?, bridge? } }   content DRIVER.calls id. pick: a control id. ms: your reaction time (optional)
//               vigil     driver   {}                                   pick: any control id
//               brake     driver   { station, target }                  tap when the ring closes at `target` (epoch s). ms: signed error, minus = early
//               depart    driver   { station }                          pick: anything, within ttl
//               hornreq   driver   { seat }                             pick: 'horn' (or send { t: 'horn' })
//               ticket    tt       { tk: <ticket fields> }  or  { seat, name, react }   pick: 'wave' | 'check'
//               pour      pantry   { order, item, n, seat, sim?, c, hw }  pick: fill level 0..1, the band is c ± hw. Pay: the tip (TIP: 2 in the band,
//                                  1 within BAND_NEAR, else 0) for a simulated order (sim); for a person's order half of what they paid, rounded up,
//                                  plus the tip, and never more than they paid
//               react     anybody  { reactions: [id], tt: seat | null }  pick: a content TICKETS.reactions id (default: the first)
//               announce  anybody  { station, lines: [ANNOUNCE id] }     pick: one of the lines
//               flag      many     { station }                           pick: anything. The first answer in the coach wins
//   result    { t, call, ok, pay, line, v?, why?, until?, void?, fault?, fv?, tk?, m?, sign?, grade? }   the end of a call you were sent.
//               line: { src, id } or null, with v = its values. why: 'missed' (time ran out) | 'late' (flag: somebody was faster) | 'later'.
//               void: the call was withdrawn (the shift ended, the train arrived), nothing counted; line is then content LOG.withdrawn.
//               brake: m = metres from the mark, sign -1 short / +1 past. pour: grade 'perfect' | 'short' | 'over' | 'off'.
//               ticket: fault = content TICKETS.faults id or null (the truth), fv = the values of the fault's `tell` text,
//               tk = the ticket fields of a human passenger, once the truth is out.
//               ok null + why 'later' + until: a human passenger was waved on. Nothing moves and nobody is told anything yet. The truth
//               comes REVEAL s later (at `until`), or sooner if the TT's round ends first, as a SECOND result with the same `call`:
//               ok true (the ticket was good: pay PAY_WAVE) or false (a bluff: pay 0), with line, v, fault, fv and tk. It is also logged.
//             { t, order, item, n, by: seat | null, grade, line, treat?: seat }   your order (or somebody's treat) was served: add item to the thali
//             { t, ticket: n, how: 'caught' | 'sorry' | 'waved' | 'bluff', pay, until? }  what happened to your hidden ticket. 'waved' carries
//               `until`, the moment the TT is told; a faulty ticket that was waved on earns 'bluff' (+PAY_BLUFF) at that moment
//   wallet    { t, v, d, why }             your wallet is now v (changed by d). why: 'stamp' 'stop' 'call' 'fine' 'sorry' 'bluff' 'wave' 'order' 'horn' 'flag' 'announce' 'pour' 'ticketless' 'chain'
//   offer     { t, role, ttl, until }      your turn: { t: 'accept' } before `until` (OFFER_TTL s). ttl 0: the offer is withdrawn
//   shift     { t, role, ev, ends?, until? }  news about YOUR place on the chart. ev (the keys of content WELCOME.shift where one exists):
//               'up' you hold the role now · 'renewed' nobody waited · 'over' the shift ended or you dropped it · 'queued' your hand is up
//               'passed' offer missed, back of the queue · 'lapsed' hand lowered: the second offer missed in a row, or one missed while
//               the role stood empty (simulated staff carry on; raise the hand again and the role is yours at once)
//               'relieved' MISSES calls missed in a row, locked out of that role until `until` (LOCKOUT s)
//             The cab does not change hands between the approach mark and the next departure: a driver's shift that would end in that
//             time (or less than OFFER_TTL s before it) is stretched to the departure, and the offer goes out then. There is no `shift`
//             message for it: `roles.driver.ends` carries the new end. Dropping the role, leaving or missing calls still ends it at once.
//   ticket    { t, n, no, ok, fault, tk, v }   your hidden ticket for TT shift n. fault: content TICKETS.faults id or null. { t, tk: null }: no ticket now
//             tk (ticket fields): { kind: 'ticket' | 'platform' | 'souvenir', from, to, train: epoch s of the departure printed on it, seat, cls: 'seat' | 'berth' }
//   rtc       { t, from: seat, data }
//   pong      { t, now }
//   full      { t }                        no seat
//   moved     { t }                        this id joined from another connection
//   err       { t, code, role?, until? }   codes: version closed pid nojoin slow what ended role holding locked cool norole nooffer nocall pick
//                                          item stock broke orders staff busy wait line novoice muted seat rtc
//                                          and those of Ticketless: playing (no hand, no role while you play) few late far early spent phase shared
//   end       { t, summary: { stamps: [id], chillar, shifts, best: null | { m, station }, caught, bluffs, tasted: [id], served, record: null | { m, station, at } } }
//
// ---- to the coach
//   join      { t, seat, name }            (to the others; the newcomer gets `welcome`)
//   leave     { t, seat, bot, hold }       bot: the simulated passenger who takes the seat again, or null. hold: the role kept for GRACE s, or null
//   rename    { t, seat, name }
//   roles     { t, roles }                 same object as welcome.roles
//   orders    { t, orders }                same as welcome.orders
//   menu      { t, menu }                  same as welcome.menu
//   phase     { t, phase }                 same as welcome.phase:
//               { p: 'boarding', i: 0, station, dep, chart }      before the departure; chart = the moment the first crew is drawn
//               { p: 'running', i, last, next, brake, arr }       i: the stop ahead (1..11 in running order); brake: when braking starts
//               { p: 'approach', i, last, next, arr }             braking for `next`
//               { p: 'station', i, station, dep, next }           standing for the dwell
//               { p: 'ended', i, station, closes }                arrived. Only `ping` is accepted from here on
//               { p: 'closed' }                                   the room is over: move to the next trip
//   fx        { t, kind, seat?, req?, sim? }   'horn' (seat: who sounded it, null = computer; req: the seat that paid) · 'chime' · 'flag' (seat or sim) · 'chart'
//   said      { t, seat, line, src, sim?, bot?, pa? }   a canned line. pa: over the speakers (the announcer). sim + bot: a simulated passenger
//   voice     { t, seat, on }
//   muted     { t, seat }                  the coach muted this seat's voice for the trip
//   log       { t, at, src, id, v }        one line for the coach log: textOf(src, id, v). Besides the pools, content LOG: roleTaken, roleSim,
//                                          relieved (holder lost the job), guard / guardSim (the flag), stopBonus ({ station, n }), stationPay,
//                                          treat, announcer, horn, arrived. v by line: { seat, name } the person it is about
//                                          (sim: true and no name: a simulated passenger, seat = the seat printed on the ticket; no seat: the
//                                          computer) · station · role · item, n · m (metres, one decimal, text), time (epoch s), bonus ·
//                                          km0, km1 (where the ticket was dealt, where we are now), fault
//   stamp     { t, station, pay }          the train stopped: everybody aboard has this stamp and `pay` chillar
//   tl        { t, ev, ... }               Ticketless: ticketless-shared.js. Some go to one player or to the riders only
//
// ===================================================================================================== state
// { v, seed, rng, dep, dir, kind, cap, voice,       as created; rng is the generator's state (uint32)
//   t,            the engine's clock: the latest `now` it has seen (0 before the first event)
//   mk, ph,       the next mark of the trip's schedule, and the phase { p, i }
//   n,            the last id issued (calls, orders and ticket numbers share one counter)
//   P: [player],  one record per id seen, connected or not, at most MAX_REC; older ones are folded into `old`
//   old: [[pid, wallet, shifts, stamps]],           at most MAX_OLD: enough to give a returning id its money back and no second grant
//   R: { driver, tt, pantry: { pid, since, ends, q: [{ pid, at, r }], offer: { pid, until } | null, pass: [pid], next, miss, lc, last, wait } },
//   calls: [{ id, k, pid | pids, at, until, role?, m: {public part}, ...private }],   open calls
//   orders: [{ id, pid | null, seat, sim, item, n, paid, at, due, treat }],            open orders
//   menu: { at, ids: [4 item ids], stock }, log: [...], bot: { perm, t, last }, ann, hr, stop, rec, fin, ttn,
//   tl, tln: the round of Ticketless (ticketless-rules.js) and how many there were, cp, cpn: the same of Chain pulling (chain-rules.js); older states have none,
//   steps (timers fired by the last apply), bug? (errors caught: must stay absent) }
// player: { pid, seat, nm, on, at, off, gr (grace ends), w (wallet), sh (shifts), st (stamps, bit per station), ta (tasted),
//           bk, bt, rk, rt (token buckets), g (last say / horn / name / hand / err), vo, cm, mv (pids who muted me), lk (lockouts),
//           tk (hidden ticket), ps (offers missed in a row), cool, best, bestAt, ca, bl, sv }

import { makeTimetable, VMAX, clockText } from '../core/timetable.js';
import { ROUTE } from './route.js';
import * as CONTENT from './content.js';
import { makeRules } from './ticketless-rules.js';
import { makeChain } from './chain-rules.js';

export const V = 1;

// ----------------------------------------------------------------------------------------------------- numbers to tune
const START = 50;                       // chillar on boarding, once per id and trip
const STAMP_PAY = 5;                    // to everyone aboard at each stop
const RATE = 5, BURST = 10;             // player events per second, and the burst
const RTC_RATE = 40, RTC_MAX = 8192;    // signalling blobs per second per sender; bytes of JSON in one
const ID_MIN = 8, ID_MAX = 64;          // length of a pid
const MAX_REC = 32, MAX_OLD = 160;      // player records kept in full, and folded
const BAY = 6;                          // seats in the bay that simulated passengers fill
const LOG_MAX = 30;
const RESYNC = 20;                      // s a wake-up may be late before the coach is re-sent as snapshots
const MAX_STEPS = 4000;                 // safety net: timers fired in one apply
const CLOSE_AFTER = 240;                // s after the arrival at which the room closes
// the chart
const SHIFT = 180, SHIFT_BUSY = 120, BUSY_Q = 3; // s; the short shift when BUSY_Q or more wait at its start
const OFFER_TTL = 20, OFFER_MISSES = 2; // s to accept; offers missed in a row before the hand is lowered
const GRACE = 10;                       // s a role waits for a holder whose socket closed
const MISSES = 3, LOCKOUT = 60;         // calls missed in a row that relieve a holder; s locked out of that role
const CHART_LEAD = 60;                  // s before the departure at which the first crew is drawn
const MIN_REST = 30;                    // s of its shift that a role still has after a round of Ticketless, at least
const ROLE_COOL = 10;                   // s after `drop` before the same person is granted a vacant role at once
const HAND_GAP = 1, NAME_GAP = 3;       // s between two hand events / two renames of one player
// driver
const CARD_GAP = [15, 22], CARD_TTL = 4, FIRST_CARD = [3, 6];
const VIGIL = 30, VIGIL_CLEAR = 10;     // s without a call before the vigilance lamp; not within this many s before a brake or depart call
const PAY_CALL = 2, PAY_FAST = 1, FAST = 1.5, LAG = 1; // LAG: s of network delay granted when the client reports its own reaction time
const BRAKE_LEAD = 12, BRAKE_LATE = 2.5; // the brake call opens this long before the stop and closes this long after
const BRAKE_M_PER_MS = .004, BRAKE_CAP = 9.9, BRAKE_PAY = 5, BRAKE_TRUST = 1500; // ms the client's error may differ from the server's own measure
const DEPART_TTL = 3;
const HORN_GAP = 8;                     // the driver's own horn
const HORN_COST = 1, HORNREQ_TTL = 6, HORNREQ_GAP = 20, HORN_SIM = [1, 3], HORN_PAY = 1;
const LOG_OK_P = .25;                   // share of the driver's right answers that reach the coach log (wrong ones always do)
// tt
const TT_GAP = [10, 12], TT_TTL = 8, TT_FIRST = [4, 7], FAULT_P = .3, REACT_TTL = 8, HUMAN_TURN_P = .45;
const PAY_WAVE = 1, PAY_CATCH = 3, PAY_FALSE = -2, FINE = -5, PAY_SORRY = 3, PAY_BLUFF = 4;
const REVEAL = 25;                      // s after a human passenger was waved on at which both sides learn whether that was right
const SIM_CHECK = { calm: .15 }, SIM_CHECK_OTHER = .5; // how often a simulated TT checks, by reaction
const SIM_TURN = [15, 150], TURN_SLACK = 20;       // when in its shift a simulated TT reaches a human; s the turn may wait for another wake-up
// pantry
const POUR_TTL = 20, BAND = [.70, .90], BAND_HW = .05, BAND_NEAR = .10, BAND_OFF = .25, TIP = [2, 1, 0];
const SIM_ORDER = [12, 18], SIM_ORDER_FIRST = [3, 6], SIM_OPEN_MAX = 4, OPEN_MAX = 3, STOCK = 6, SIM_SERVE = [12, 20], SIM_TAKEOVER = [3, 8];
// one-shots
const ANNOUNCE_TTL = 10, PAY_ANNOUNCE = 1, FLAG_TTL = 5, PAY_FLAG = 2;
// talk
const SAY_GAP = 3, BOT_SAY = [45, 90], BOT_SLACK = 15, BOT_HUMANS = 2;
const ERR_GAP = 1;                      // s between two `err slow` to one flooding player
const IST = 19800, DAY = 86400, NIGHT_FROM = 19, NIGHT_TO = 6;
const ROLE_IDS = ['driver', 'tt', 'pantry'];
// Tags that would read badly next to any title. Small on purpose: three letters cannot say much.
const DENY = new Set(['ASS', 'FUK', 'FUC', 'FCK', 'FUQ', 'FKU', 'SEX', 'XXX', 'CUM', 'JIZ', 'DIK', 'DIC', 'COK', 'TIT', 'PUS', 'VAG', 'FAG', 'NIG', 'NGR', 'KKK', 'KYS', 'DIE', 'RAP', 'HIV', 'WTF', 'STF', 'HOE', 'SLT', 'BCH', 'BC', 'MC', 'BKL', 'BSD', 'MKC', 'MKB', 'MKL', 'TMK', 'LND', 'LUN', 'GND', 'CHU', 'CHT', 'RND', 'KUT', 'NAZ']);
const OFF_LINE = ['Pune', 'Nashik', 'Rajkot', 'Indore', 'Udaipur', 'Goa']; // destinations for the "not one of the 12 stations" fault: names, since they are no station ids (content has none)

// ----------------------------------------------------------------------------------------------------- content, read defensively
const arr = x => Array.isArray(x) ? x : [];
const TITLES = arr(CONTENT.TITLES), SAY = arr(CONTENT.SAY), BOTS = arr(CONTENT.BOTS), DRIVER = CONTENT.DRIVER || {}, TICKETS = CONTENT.TICKETS || {}, PANTRY = CONTENT.PANTRY || {}, MENU = CONTENT.MENU || {};
const CONTROLS = arr(DRIVER.controls).map(x => x.id), CARDS = arr(DRIVER.calls), FAULTS = arr(TICKETS.faults).map(x => x.id), REACTIONS = arr(TICKETS.reactions).map(x => x.id);
const ITEMS = [...arr(MENU.staples), ...arr(MENU.regional), ...arr(MENU.specials)];
const itemOf = id => ITEMS.find(x => x.id === id) || null;
const SPECIAL = new Set(arr(MENU.specials).map(x => x.id));
const walk = src => { let o = CONTENT; for (const k of String(src).split('.')) o = o == null ? o : o[k]; return o; };
// Values as they travel (the `v` of a log line, a call or a result) turned into words for a text:
// name { title, tag, text? } -> "Chai Inspector · DM" (or the private text); no name -> the simulated passenger's name, or "Seat N";
// station id -> its name; item id -> its name; role id -> its label; time (epoch s) -> the clock in India. Anything else passes through.
function words(values) {
  const v = { ...values }, str = x => typeof x === 'string';
  try {
    if (v.name && typeof v.name === 'object') v.name = str(v.name.text) && v.name.text ? v.name.text : CONTENT.nameOf(v.name.title, v.name.tag);
    else if (v.name === undefined) { const b = str(v.bot) ? BOTS.find(x => x.id === v.bot) : null; if (b) v.name = b.name; else if (v.seat !== undefined) v.name = 'Seat ' + v.seat; }
    if (str(v.station) && ROUTE.stations.some(x => x.id === v.station)) v.station = (typeof CONTENT.stationName === 'function' && CONTENT.stationName(v.station)) || v.station[0].toUpperCase() + v.station.slice(1);
    if (str(v.item) && itemOf(v.item)) v.item = itemOf(v.item).name;
    if (str(v.role)) { const r = arr(CONTENT.ROLES).find(x => x.id === v.role); if (r) v.role = r.label; }
    if (typeof v.time === 'number') v.time = clockText(v.time);
  } catch { }
  return v;
}
// The text of a line: textOf('DRIVER.stop.past', 'past-1', { m: '0.8', station: 'surat' }) or, for a log message, textOf(m.src, m.id, m.v).
// '' when content does not have the line. An entry's own text is its `text`, else `label`, else `name`; a path may end in the field
// wanted: textOf('TICKETS.faults.tell', 'passed', v), textOf('TICKETS.reactions.tt', 'calm', v).
export function textOf(src, id, values) {
  let o = walk(src), text = '', field = null;
  if (o === undefined) { const k = String(src).lastIndexOf('.'); if (k > 0) { o = walk(String(src).slice(0, k)); field = String(src).slice(k + 1); } }
  if (src === 'BOTS') { for (const b of BOTS) { const l = arr(b.lines).find(x => x.id === id); if (l) text = l.text; } }
  else if (Array.isArray(o)) { const e = o.find(x => x && x.id === id); text = e ? (field ? e[field] : e.text || e.label || e.name) || '' : ''; }
  else if (o && typeof o === 'object') text = typeof o[id] === 'string' ? o[id] : '';
  if (typeof text !== 'string') return '';
  try { return typeof CONTENT.fill === 'function' ? CONTENT.fill(text, words(values)) : text; } catch { return text; }
}

// ----------------------------------------------------------------------------------------------------- the trip, from the timetable
const TABLE = makeTimetable(ROUTE.stations);
const ms = x => Math.round(x * 1000) / 1000;
let memo = null; // the last schedule worked out: a pure function of dep, kept only to save work
// Everything the game needs to know about the trip that leaves at `dep`:
// { dep, dir, arr, close, stops: [{ id, s, brake, arr, dep }] in running order (brake: the moment braking starts), marks: [{ t, k, i }] }
export function scheduleOf(dep) {
  if (memo && memo.dep === dep) return memo;
  const a = TABLE.at(dep), dir = a.dir, order = [...ROUTE.stations].sort((x, y) => dir * (x.s - y.s)), last = order.length - 1;
  const stops = [{ id: order[0].id, s: order[0].s, brake: null, arr: null, dep }], marks = [{ t: dep - CHART_LEAD, k: 'chart', i: 0 }, { t: dep - FLAG_TTL, k: 'flag', i: 0 }, { t: dep - DEPART_TTL, k: 'departcall', i: 0 }, { t: dep, k: 'depart', i: 0 }];
  let t = dep;
  for (let i = 1; i <= last; i++) {
    const A = i === last ? a.arr : t + .5 + TABLE.at(t + .5).eta; // the stop, by the timetable
    let lo = t, hi = A; for (let k = 0; k < 44; k++) { const mid = (lo + hi) / 2; if (TABLE.at(mid).acc < 0) hi = mid; else lo = mid; } // braking starts where the timetable's acceleration turns negative
    const D = i === last ? null : A + .5 + TABLE.at(A + .5).dwell;
    stops.push({ id: order[i].id, s: order[i].s, brake: ms(hi), arr: ms(A), dep: D === null ? null : ms(D) });
    marks.push({ t: ms(hi), k: 'approach', i }, { t: ms(A - BRAKE_LEAD), k: 'brakecall', i }, { t: ms(A), k: 'arrive', i });
    if (D !== null) marks.push({ t: ms(D - FLAG_TTL), k: 'flag', i }, { t: ms(D - DEPART_TTL), k: 'departcall', i }, { t: ms(D), k: 'depart', i });
    t = D;
  }
  const end = stops[last].arr;
  marks.push({ t: end + CLOSE_AFTER, k: 'close', i: last });
  return memo = { dep, dir, arr: end, close: end + CLOSE_AFTER, stops, marks };
}
function phaseAt(tr, t) {
  const st = tr.stops, last = st.length - 1;
  if (t >= tr.close) return { p: 'closed', i: last };
  if (t >= tr.arr) return { p: 'ended', i: last };
  if (t < tr.dep) return { p: 'boarding', i: 0 };
  for (let i = 1; i <= last; i++) { if (t < st[i].brake) return { p: 'running', i }; if (t < st[i].arr) return { p: 'approach', i }; if (i < last && t < st[i].dep) return { p: 'station', i }; }
  return { p: 'ended', i: last };
}
// The civil date in India, without Date: { y, m (1..12), d }
function dateIST(sec) { let z = Math.floor((sec + IST) / DAY) + 719468; const era = Math.floor(z / 146097), doe = z - era * 146097, yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365), doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100)), mp = Math.floor((5 * doy + 2) / 153), d = doy - Math.floor((153 * mp + 2) / 5) + 1, m = mp < 10 ? mp + 3 : mp - 9; return { y: yoe + era * 400 + (m <= 2 ? 1 : 0), m, d }; }
const hourIST = sec => Math.floor((((sec + IST) % DAY) + DAY) % DAY / 3600);

// ----------------------------------------------------------------------------------------------------- small tools
const rnd = s => { const a = s.rng = (s.rng + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ a >>> 15, a | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; // mulberry32
const span = (s, [a, b]) => ms(a + rnd(s) * (b - a));
const any = (s, list) => list.length ? list[Math.floor(rnd(s) * list.length)] : undefined;
const find = (s, pid) => { for (const p of s.P) if (p.pid === pid) return p; return null; };
const humans = s => s.P.filter(p => p.on);
const roleOf = (s, pid) => ROLE_IDS.find(r => s.R[r].pid === pid) || null;
const who = p => ({ seat: p.seat, name: { ...p.nm } });
const line = (s, src) => { const e = any(s, arr(walk(src))); return e ? { src, id: e.id } : null; }; // a random line of a pool (always one draw)
const send = (c, to, m) => { if (!c.quiet) c.out.push({ to, m }); };
const tell = (c, p, m) => { if (p && p.on) send(c, p.pid, m); };
const all = (c, m) => send(c, '*', m);
const fail = (c, pid, code, more) => send(c, pid, { t: 'err', code, ...more });
function log(c, t, src, id, v) { const e = { at: ms(t), src, id, v: v || {} }; c.s.log.push(e); if (c.s.log.length > LOG_MAX) c.s.log.splice(0, c.s.log.length - LOG_MAX); all(c, { t: 'log', ...e }); }
const logLine = (c, t, l, v) => { if (l) log(c, t, l.src, l.id, v); };
const hasLog = id => typeof (CONTENT.LOG || {})[id] === 'string';
const logIf = (c, t, id, v) => { if (hasLog(id)) log(c, t, 'LOG', id, v); };   // a line content may not have yet
const withdrawn = () => hasLog('withdrawn') ? { src: 'LOG', id: 'withdrawn' } : null; // what a player is told when a call is taken back
// The only door through which chillar moves. Whole numbers, never below zero. Returns what really changed.
function pay(c, p, d, why) {
  if (!p || !Number.isInteger(d) || !d) return 0;
  const w = Math.max(0, p.w + d), real = w - p.w;
  if (!real) return 0;
  p.w = w; tell(c, p, { t: 'wallet', v: w, d: real, why }); return real;
}
const stationsOf = p => ROUTE.stations.filter((x, i) => p.st >> i & 1).map(x => x.id);
function simSeats(s) { if (!BOTS.length) return []; const out = []; for (let k = 1; k <= Math.min(BAY, s.cap); k++) if (!s.P.some(p => p.on && p.seat === k)) out.push(k); return out; }
const botAt = (s, seat) => seat >= 1 && seat <= BAY && BOTS.length ? BOTS[s.bot.perm[seat - 1] % BOTS.length] : null;
const active = s => s.ph.p === 'running' || s.ph.p === 'approach' || s.ph.p === 'station';

const GAME = { rnd, span, any, pay, tell, all, send, fail, find, humans, simSeats, ms, pause: (...a) => pause(...a), resume: (...a) => resume(...a), arrival: s => scheduleOf(s.dep).arr }, TL = makeRules({ ...GAME, other: s => !!s.cp }), CP = makeChain({ ...GAME, other: s => !!s.tl });
const playing = (s, pid) => TL.playing(s, pid) || CP.playing(s, pid), simPlays = (s, seat) => TL.sim(s, seat) || CP.sim(s, seat), away_ = (c, p, taken) => { TL.gone(c, p, taken); CP.gone(c, p, taken); };
const idle = (s, p) => !roleOf(s, p.pid) && !playing(s, p.pid);          // neither at work nor in a round of a game

// ----------------------------------------------------------------------------------------------------- the public face
export function create({ seed, dep, kind, cap, voice } = {}) {
  // voice: a public coach has it only when the host says so, a private one unless the host says no
  const s = { v: V, seed: seed >>> 0, rng: seed >>> 0, dep: 0, dir: 1, kind: kind === 'pvt' ? 'pvt' : 'pub', cap: 6, voice: kind === 'pvt' ? voice !== false : voice === true, t: 0, mk: 0, ph: { p: 'boarding', i: 0 }, n: 0, P: [], old: [], R: {}, calls: [], orders: [], menu: { at: null, ids: [], stock: STOCK }, log: [], bot: { perm: [], t: null, last: null }, ann: 0, hr: null, stop: null, rec: null, fin: 0, ttn: 0, tl: null, tln: 0, cp: null, cpn: 0, steps: 0 };
  s.cap = Number.isInteger(cap) && cap >= 1 && cap <= 16 ? cap : s.kind === 'pvt' ? 8 : 6;
  const a = TABLE.at(Number.isFinite(dep) ? dep : 0); s.dep = a.dep; s.dir = a.dir; // a time that is not a departure becomes the departure of the trip it falls in
  for (const r of ROLE_IDS) s.R[r] = { pid: null, since: 0, ends: null, q: [], offer: null, pass: [], next: null, miss: 0, lc: 0, last: null, wait: null };
  const perm = BOTS.map((b, i) => i); for (let i = perm.length - 1; i > 0; i--) { const j = Math.floor(rnd(s) * (i + 1)); [perm[i], perm[j]] = [perm[j], perm[i]]; }
  for (let k = 0; k < BAY; k++) s.bot.perm.push(perm.length ? perm[k % perm.length] : 0);
  return s;
}

export function apply(state, ev, now, pl) {
  const out = [];
  try { run(state, ev, now, out, pl); } catch (e) { try { state.bug = (state.bug || 0) + 1; state.bugText = String(e && e.message).slice(0, 200); } catch { } }
  return out;
}

export function due(state) {
  try {
    const s = state; if (!s || !s.t || s.ph.p === 'closed' || !s.P.some(p => p.on)) return Infinity;
    let d = Infinity; timers(s, (t, w) => { if (w < d) d = w; }); return d;
  } catch { return Infinity; }
}

export function count(state) { try { return { humans: state.P.filter(p => p.on).length, seats: state.cap }; } catch { return { humans: 0, seats: 0 }; } }

export function view(state, pid, now) {
  const s = state, p = find(s, pid), t = Number.isFinite(now) ? Math.max(now, s.t) : s.t;
  return {
    t: 'welcome', v: V, kind: s.kind, cap: s.cap, dep: s.dep, dir: s.dir, arr: scheduleOf(s.dep).arr, voice: s.voice, now: t,
    you: !p || !p.on ? null : {
      seat: p.seat, name: p.nm, wallet: p.w, role: roleOf(s, p.pid), queue: ROLE_IDS.find(r => s.R[r].q.some(e => e.pid === p.pid)) || null,
      offer: ROLE_IDS.map(r => s.R[r].offer && s.R[r].offer.pid === p.pid ? { role: r, until: s.R[r].offer.until } : null).find(Boolean) || null,
      ticket: p.tk ? ticketBody(p.tk) : null, stamps: stationsOf(p), tasted: p.ta.slice(), voice: p.vo, muted: p.cm,
      mutes: s.P.filter(q => q.seat && q.mv.includes(p.pid)).map(q => q.seat), lock: Object.fromEntries(Object.entries(p.lk).filter(([, u]) => u > t)),
      calls: s.calls.filter(k => k.pid === p.pid || (k.pids && k.pids.includes(p.pid))).map(callBody),
    },
    seats: seatsBody(s), roles: rolesBody(s), menu: menuBody(s), orders: ordersBody(s), log: s.log.slice(), phase: phaseBody(s), tl: TL.view(s, p), cp: CP.view(s, p),
  };
}

// ----------------------------------------------------------------------------------------------------- bodies shared by welcome and the broadcasts
function seatsBody(s) {
  const out = [];
  for (let k = 1; k <= s.cap; k++) { const p = s.P.find(q => q.on && q.seat === k), b = p ? null : botAt(s, k); if (p) out.push({ seat: k, name: p.nm, role: roleOf(s, p.pid), voice: p.vo, muted: p.cm }); else if (b) out.push({ seat: k, sim: true, bot: b.id }); }
  return out;
}
const order = (s, r) => s.R[r].q.map(e => ({ e, p: find(s, e.pid) })).filter(x => x.p).sort((a, b) => a.p.sh - b.p.sh || a.e.at - b.e.at || a.e.r - b.e.r); // the chart: fewest shifts, then longest wait, then the draw
function rolesBody(s) {
  const o = {};
  for (const r of ROLE_IDS) { const R = s.R[r], h = R.pid && find(s, R.pid), f = R.offer && find(s, R.offer.pid); o[r] = { seat: h ? h.seat : null, ends: h ? R.ends : null, queue: order(s, r).map(x => x.p.seat), offer: f ? f.seat : null }; if (h && !h.on) o[r].away = true; }
  return o;
}
function menuBody(s) { return { at: s.menu.at, items: s.menu.ids.map(id => { const it = itemOf(id), o = { id, price: it ? it.price : 0 }; if (SPECIAL.has(id)) o.stock = s.menu.stock; return o; }) }; }
function ordersBody(s) { return s.orders.map(o => { const b = { id: o.id, seat: o.seat, item: o.item, n: o.n, at: o.at }; if (o.sim) b.sim = true; if (o.treat) b.treat = true; return b; }); }
function phaseBody(s) {
  const tr = scheduleOf(s.dep), st = tr.stops, { p, i } = s.ph;
  if (p === 'boarding') return { p, i, station: st[0].id, dep: tr.dep, chart: tr.dep - CHART_LEAD };
  if (p === 'running') return { p, i, last: st[i - 1].id, next: st[i].id, brake: st[i].brake, arr: st[i].arr };
  if (p === 'approach') return { p, i, last: st[i - 1].id, next: st[i].id, arr: st[i].arr };
  if (p === 'station') return { p, i, station: st[i].id, dep: st[i].dep, next: st[i + 1].id };
  if (p === 'ended') return { p, i, station: st[st.length - 1].id, closes: tr.close };
  return { p: 'closed' };
}
const callBody = k => ({ t: 'call', id: k.id, kind: k.k, at: k.at, ttl: ms(k.until - k.at), ...k.m });
const ticketBody = tk => ({ t: 'ticket', n: tk.n, no: tk.no, ok: !tk.f, fault: tk.f, tk: tk.d, v: tk.v });
function summary(s, p) { return { stamps: stationsOf(p), chillar: p.w, shifts: p.sh, best: p.best === null ? null : { m: p.best, station: p.bestAt }, caught: p.ca, bluffs: p.bl, tasted: p.ta.slice(), served: p.sv, record: s.rec }; }

// ----------------------------------------------------------------------------------------------------- one event
function run(s, ev, now, out, pl) {
  if (!s || typeof s !== 'object' || !Array.isArray(s.P)) return;
  now = typeof now === 'number' && Number.isFinite(now) ? now : s.t;
  if (!(now > 0)) return;                      // no clock yet
  if (now < s.t) now = s.t;                    // never backwards
  const c = { s, now, out, quiet: false, pl: pl && typeof pl === 'object' ? pl : null };
  s.steps = 0;                                 // timers fired by this apply: a measure of the work, for the checker
  if (!s.t) boot(c);
  else {
    const late = now - due(s), fin = s.fin;    // how late this wake-up is (minus infinity when nobody was here)
    c.quiet = late > RESYNC || !s.P.some(p => p.on);
    advance(c);
    if (c.quiet && late > RESYNC) { c.quiet = false; for (const p of humans(s)) send(c, p.pid, view(s, p.pid, now)); if (s.fin === 2 && fin !== 2) for (const p of humans(s)) send(c, p.pid, { t: 'end', summary: summary(s, p) }); }
    c.quiet = false;
  }
  s.t = now;
  if (!ev || typeof ev !== 'object') return;
  if (ev.t === 'join') join(c, ev); else if (ev.t === 'gone') gone(c, ev); else if (ev.t !== 'tick') player(c, ev);
  advance(c);                                  // whatever the event made due at once
}

function boot(c) {
  const s = c.s, tr = scheduleOf(s.dep);
  s.t = c.now; s.ph = phaseAt(tr, c.now);
  s.mk = tr.marks.findIndex(m => m.t > c.now); if (s.mk < 0) s.mk = tr.marks.length;
  setMenu(s, s.ph.p === 'boarding' ? 0 : s.ph.p === 'station' || s.ph.p === 'ended' || s.ph.p === 'closed' ? s.ph.i : s.ph.i - 1);
  if (s.ph.p === 'ended' || s.ph.p === 'closed') s.fin = 2;
}
function setMenu(s, i) {
  const tr = scheduleOf(s.dep), id = tr.stops[i].id; let items = [];
  try { items = arr(CONTENT.menuAt(id, s.dir, dateIST(s.dep).m)); } catch { }
  s.menu = { at: id, ids: items.filter(Boolean).map(x => x.id), stock: STOCK };
}

// ----------------------------------------------------------------------------------------------------- timers
// Every pending thing as (t, w, kind, ref): t = when it happens, w = when the host must be awake for it (>= t; Infinity: whenever).
function timers(s, f) {
  for (const k of s.calls) f(k.until, k.until, 'call', k);
  const tr = scheduleOf(s.dep), M = tr.marks;
  if (s.mk < M.length) {
    let w = Infinity; // the first mark that somebody will see
    for (let j = s.mk; j < M.length; j++) { const k = M[j].k; if (k === 'flag' ? s.P.some(p => p.on && idle(s, p)) : k === 'brakecall' || k === 'departcall' ? s.P.some(p => p.on && s.R.driver.pid === p.pid) : true) { w = M[j].t; break; } }
    f(M[s.mk].t, w, 'mark', M[s.mk]);
  }
  for (const r of ROLE_IDS) { const R = s.R[r]; if (R.ends !== null) f(R.ends, R.ends, 'ends', r); if (R.offer) f(R.offer.until, R.offer.until, 'offer', r); if (R.next !== null) f(R.next, R.next, 'next', r); }
  for (const p of s.P) { if (p.gr !== null) f(p.gr, p.gr, 'grace', p); if (p.tk && p.tk.turn !== null) f(p.tk.turn, p.tk.turn + TURN_SLACK, 'turn', p); if (p.tk && p.tk.rev != null) f(p.tk.rev, p.tk.rev, 'reveal', p); }
  for (const o of s.orders) if (o.due !== null) { const b = o.pid && find(s, o.pid); f(o.due, b && b.on ? o.due : Infinity, 'serve', o); }
  if (s.bot.t !== null) f(s.bot.t, s.bot.t + BOT_SLACK, 'bot', null);
  if (s.hr && s.hr.until != null) f(s.hr.until, s.hr.until, 'honk', null);
  if (s.tl) TL.timers(s, f); if (s.cp) CP.timers(s, f);
}
function advance(c) {
  const s = c.s;
  for (let n = 0; n < MAX_STEPS; n++) {
    let bt = Infinity, bk = null, br = null;
    timers(s, (t, w, k, r) => { if (t < bt) { bt = t; bk = k; br = r; } });
    if (!(bt <= c.now)) return;
    s.steps++;
    if (bk === 'call') { s.calls.splice(s.calls.indexOf(br), 1); expire(c, br, bt); }
    else if (bk === 'mark') { s.mk++; mark(c, br, bt); }
    else if (bk === 'ends') shiftEnd(c, br, bt);
    else if (bk === 'offer') offerMissed(c, br, bt);
    else if (bk === 'next') { s.R[br].next = null; if (br === 'driver') driverCard(c, bt); else if (br === 'tt') ttCard(c, bt); else simOrder(c, bt); }
    else if (bk === 'grace') { br.gr = null; if (!br.on) { leaveChart(c, br, bt); all(c, { t: 'roles', roles: rolesBody(s) }); } }
    else if (bk === 'turn') { br.tk.turn = null; simTurn(c, br, c.now); }   // a thing with slack happens when the host is awake for it, not when it first could
    else if (bk === 'serve') serveSim(c, br, bt);
    else if (bk === 'reveal') reveal(c, br, bt);
    else if (bk === 'bot') botLine(c, c.now);
    else if (bk === 'honk') { const q = find(s, s.hr.pid); s.hr = null; honk(c, bt, null, q); }
    else if (bk === 'tl') TL.fire(c, br, bt); else if (bk === 'cp') CP.fire(c, br, bt);
  }
  s.bug = (s.bug || 0) + 1; s.bugText = 'advance: too many steps';
}

// ----------------------------------------------------------------------------------------------------- the trip's marks
function mark(c, m, t) {
  const s = c.s, tr = scheduleOf(s.dep), st = tr.stops, last = st.length - 1, R = s.R;
  if (m.k === 'chart') {
    for (const r of ['driver', 'tt']) if (!R[r].pid && !R[r].offer) { const x = eligible(s, r, t)[0]; if (x) grant(c, r, x.p, t); }
    all(c, { t: 'fx', kind: 'chart' }); log(c, t, 'WELCOME.platform', 'chart', {}); all(c, { t: 'roles', roles: rolesBody(s) });
  } else if (m.k === 'flag') {
    const pids = s.P.filter(p => p.on && idle(s, p)).map(p => p.pid);
    if (pids.length) { const k = { id: ++s.n, k: 'flag', pids, at: t, until: ms(t + FLAG_TTL), m: { station: st[m.i].id } }; s.calls.push(k); for (const pid of pids) send(c, pid, callBody(k)); }
  } else if (m.k === 'departcall') {
    const p = R.driver.pid && find(s, R.driver.pid);
    if (p && p.on) { issue(c, p, { k: 'depart', role: 'driver', at: t, until: ms(t + DEPART_TTL), m: { station: st[m.i].id } }); R.driver.lc = t; }
  } else if (m.k === 'depart') {
    s.ph = { p: 'running', i: m.i + 1 }; all(c, { t: 'phase', phase: phaseBody(s) });
    if (R.driver.pid && R.driver.next === null) R.driver.next = t + span(s, FIRST_CARD);
    if (m.i === 0) { if (R.tt.pid) ttStart(c, t); else ttIdle(c, t); }
    botClock(c, t);
  } else if (m.k === 'approach') {
    s.ph = { p: 'approach', i: m.i }; all(c, { t: 'phase', phase: phaseBody(s) }); announce(c, m.i, t);
  } else if (m.k === 'brakecall') {
    const p = R.driver.pid && find(s, R.driver.pid);
    if (p && p.on) { issue(c, p, { k: 'brake', role: 'driver', at: t, until: ms(st[m.i].arr + BRAKE_LATE), i: m.i, m: { station: st[m.i].id, target: st[m.i].arr } }); R.driver.lc = t; }
  } else if (m.k === 'arrive') {
    const id = st[m.i].id, bit = 1 << ROUTE.stations.findIndex(x => x.id === id);
    s.ph = { p: m.i === last ? 'ended' : 'station', i: m.i }; all(c, { t: 'phase', phase: phaseBody(s) });
    for (const p of humans(s)) { p.st |= bit; pay(c, p, STAMP_PAY, 'stamp'); }
    all(c, { t: 'stamp', station: id, pay: STAMP_PAY }); log(c, t, 'LOG', 'stationPay', { station: id, n: STAMP_PAY });
    setMenu(s, m.i); all(c, { t: 'menu', menu: menuBody(s) });
    const open = s.calls.find(k => k.k === 'brake');
    if (open) s.stop = { i: m.i, wait: true };                             // the driver has not tapped yet: the result follows the tap
    else if (s.stop && s.stop.i === m.i) { const x = s.stop; s.stop = null; stopResult(c, t, m.i, x.m, x.sg, find(s, x.pid)); }
    else { s.stop = null; if (humans(s).length) stopResult(c, t, m.i, Math.round((.1 + rnd(s) * 2.3) * 10) / 10, rnd(s) < .5 ? -1 : 1, null); }
    if (m.i === last) finish(c, t);
  } else if (m.k === 'close') {
    s.ph = { p: 'closed', i: last }; s.calls = []; s.orders = []; s.tl = s.cp = null; s.bot.t = null; s.hr = null; for (const r of ROLE_IDS) { R[r].ends = R[r].next = R[r].offer = null; } for (const p of s.P) { p.gr = null; if (p.tk) p.tk.turn = null; }
    all(c, { t: 'phase', phase: phaseBody(s) });
  }
}
// The stop at station i: m metres from the mark, sg -1 short / +1 past, by player p (null: the computer drove). m null: autopilot after a missed call.
function stopResult(c, t, i, m, sg, p) {
  const s = c.s, id = scheduleOf(s.dep).stops[i].id;
  if (m === null) { logLine(c, t, line(s, 'DRIVER.fail'), p ? who(p) : {}); return; }
  const bonus = !p ? 0 : m < 1 ? 2 : m < 3 ? 1 : 0, v = { m: m.toFixed(1), station: id, ...(p ? who(p) : { sim: true }) }; if (bonus) v.bonus = bonus;
  logLine(c, t, line(s, m < .5 ? 'DRIVER.stop.mark' : sg < 0 ? 'DRIVER.stop.short' : 'DRIVER.stop.past'), v);
  const rest = humans(s).filter(q => q !== p);
  if (bonus && rest.length) { for (const q of rest) pay(c, q, bonus, 'stop'); logIf(c, t, 'stopBonus', { station: id, n: bonus }); }
  if (p && (p.best === null || m < p.best)) { p.best = m; p.bestAt = id; }
  if (!s.rec || m < s.rec.m) { s.rec = { m, station: id, at: ms(t) }; if (!p) s.rec.sim = true; log(c, t, 'DRIVER', 'record', { m: m.toFixed(1), station: id, time: ms(t), ...(p ? who(p) : { sim: true }) }); }
}
function finish(c, t) {
  const s = c.s; TL.stop(c); CP.stop(c);
  for (const r of ROLE_IDS) { const R = s.R[r]; if (R.offer) { tell(c, find(s, R.offer.pid), { t: 'offer', role: r, ttl: 0, until: t }); R.offer = null; } }
  ttSettle(c, t);
  for (const k of s.calls.filter(k => k.k !== 'brake')) voidCall(c, k);
  for (const o of s.orders.slice()) served(c, o, null, simGrade(s), t);
  for (const r of ROLE_IDS) { const R = s.R[r]; R.pid = null; R.ends = R.next = R.wait = null; R.q = []; R.pass = []; }
  for (const p of s.P) p.gr = null;
  s.bot.t = null; s.hr = null;
  all(c, { t: 'roles', roles: rolesBody(s) }); log(c, t, 'LOG', 'arrived', { station: scheduleOf(s.dep).stops[s.ph.i].id });
  s.fin = 1; if (!s.calls.length) summaries(c);
}
function summaries(c) { const s = c.s; s.fin = 2; for (const p of humans(s)) tell(c, p, { t: 'end', summary: summary(s, p) }); }

// ----------------------------------------------------------------------------------------------------- people come and go
function cleanName(s, raw, prev, pid) {
  const o = raw && typeof raw === 'object' ? raw : {}, nm = { title: TITLES.some(x => x.id === o.title) ? o.title : prev ? prev.title : TITLES.length ? TITLES[0].id : '', tag: '' };
  if (typeof o.tag === 'string' && /^[A-Za-z]{0,3}$/.test(o.tag) && !DENY.has(o.tag.toUpperCase())) nm.tag = o.tag.toUpperCase();
  if (s.kind === 'pvt' && typeof o.text === 'string') {
    const text = Array.from(o.text.slice(0, 200).replace(/[\u0000-\u001f\u007f-\u009f\u00ad\u200b-\u200f\u2028-\u202f\u2060-\u206f\ufeff\ufff9-\ufffb]/g, ' ').replace(/\s+/g, ' ').trim()).slice(0, 16).join('').trim();
    if (text && text.isWellFormed?.() !== false && !text.includes(pid) && !s.P.some(p => text.includes(p.pid)) && !s.old.some(o => text.includes(o[0]))) nm.text = text; // a name never carries an id
  }
  return nm;
}
function takeSeat(c, t) { // the lowest free seat, if possible not one where a simulated passenger plays Ticketless; when none is free, the seat of whoever has been away longest
  const s = c.s;
  for (const any of [false, true]) for (let k = 1; k <= s.cap; k++) if (!s.P.some(p => p.seat === k) && (any || !simPlays(s, k))) return k;
  const away = s.P.filter(p => !p.on && p.seat).sort((a, b) => (roleOf(s, a.pid) ? 1 : 0) - (roleOf(s, b.pid) ? 1 : 0) || a.off - b.off)[0];
  if (!away) return 0;
  const k = away.seat; away.gr = null; away_(c, away, true); leaveChart(c, away, t); away.seat = 0; all(c, { t: 'roles', roles: rolesBody(s) }); return k;
}
function join(c, ev) {
  const s = c.s, pid = ev.pid, t = c.now;
  if (typeof pid !== 'string' || pid.length < ID_MIN || pid.length > ID_MAX) return;
  if (ev.v !== V) return fail(c, pid, 'version');
  if (s.ph.p === 'closed') return fail(c, pid, 'closed');
  let p = find(s, pid);
  const again = !!(p && p.on), before = p && JSON.stringify(p.nm);
  if (again) { send(c, pid, { t: 'moved' }); if (p.vo) { p.vo = false; all(c, { t: 'voice', seat: p.seat, on: false }); } } // the old connection steps off; the record carries on, with the microphone off
  else {
    const fresh = !p;
    if (fresh) {
      const o = s.old.find(x => x[0] === pid);                             // somebody who was here long ago: the same money, no second grant
      p = { pid, seat: 0, nm: null, on: false, at: t, off: null, gr: null, w: o ? o[1] : START, sh: o ? o[2] : 0, st: o ? o[3] : 0, ta: [], bk: BURST, bt: t, rk: RTC_RATE, rt: t, g: {}, vo: false, cm: false, mv: [], lk: {}, tk: null, ps: 0, cool: 0, best: null, bestAt: null, ca: 0, bl: 0, sv: 0 };
    }
    if (p.seat && simPlays(s, p.seat)) p.seat = 0;                           // a simulated passenger plays there by now
    if (!p.seat) { if (humans(s).length >= s.cap) return send(c, pid, { t: 'full' }); p.seat = takeSeat(c, t); if (!p.seat) return send(c, pid, { t: 'full' }); }
    if (fresh) { const k = s.old.findIndex(x => x[0] === pid); if (k >= 0) s.old.splice(k, 1); s.P.push(p); }
    if (fresh) { // nobody's name may carry the newcomer's id (somebody typed it before it was an id here)
      const bare = nm => nm && typeof nm.text === 'string' && nm.text.includes(pid) ? { title: nm.title, tag: nm.tag } : nm;
      for (const q of s.P) if (bare(q.nm) !== q.nm) { q.nm = bare(q.nm); if (q.on) all(c, { t: 'rename', seat: q.seat, name: q.nm }); }
      for (const e of s.log) if (e.v.name) e.v.name = bare(e.v.name);
      for (const k of s.calls) if (k.m.name) k.m.name = bare(k.m.name);
    }
    p.on = true; p.off = null; p.gr = null; TL.back(c, p); CP.back(c, p);
    if (fresh) fold(s);
  }
  if (ev.name !== undefined || !p.nm) p.nm = cleanName(s, ev.name, p.nm, pid);
  const tr = scheduleOf(s.dep), here = s.ph.p === 'boarding' ? tr.stops[0].id : s.ph.p === 'station' ? tr.stops[s.ph.i].id : null;
  if (here) p.st |= 1 << ROUTE.stations.findIndex(x => x.id === here);   // boarding at a platform: its stamp, no pay
  const r = roleOf(s, pid); if (r && s.R[r].next === null && s.R[r].wait === null) s.R[r].next = t + span(s, FIRST_CARD); // back within the grace: the work goes on
  const others = humans(s).filter(q => q !== p).map(q => q.pid);
  if (others.length && !again) send(c, others, { t: 'join', seat: p.seat, name: p.nm });
  if (again && JSON.stringify(p.nm) !== before) all(c, { t: 'rename', seat: p.seat, name: p.nm });
  send(c, pid, view(s, pid, t));               // the snapshot first; whatever the arrival sets off follows as ordinary messages
  let stir = false; for (const x of ROLE_IDS) if (!s.R[x].pid && !s.R[x].offer && s.R[x].q.some(e => e.pid === pid) && offerNext(c, x, t)) stir = true; // a hand that was waiting for an empty role
  if (stir) all(c, { t: 'roles', roles: rolesBody(s) });
  ttIdle(c, t); botClock(c, t);
  if (s.fin === 2) send(c, pid, { t: 'end', summary: summary(s, p) });
}
// More records than MAX_REC: the one that has been away longest keeps only its wallet, shifts and stamps.
function fold(s) {
  while (s.P.length > MAX_REC) {
    const p = s.P.filter(q => !q.on && !q.seat && q.gr === null && !roleOf(s, q.pid)).sort((a, b) => a.off - b.off)[0] || s.P.filter(q => !q.on && q.gr === null && !roleOf(s, q.pid)).sort((a, b) => a.off - b.off)[0];
    if (!p) return;
    for (const r of ROLE_IDS) dequeue(s, r, p.pid);
    for (const q of s.P) { const k = q.mv.indexOf(p.pid); if (k >= 0) q.mv.splice(k, 1); }
    for (const o of s.orders) if (o.pid === p.pid) o.pid = null;
    s.P.splice(s.P.indexOf(p), 1); s.old.push([p.pid, p.w, p.sh, p.st]); if (s.old.length > MAX_OLD) s.old.splice(0, s.old.length - MAX_OLD);
  }
}
function gone(c, ev) {
  const s = c.s, p = typeof ev.pid === 'string' ? find(s, ev.pid) : null, t = c.now;
  if (!p || !p.on) return;
  p.on = false; p.off = t;
  const r = roleOf(s, p.pid), b = botAt(s, p.seat), waiting = ROLE_IDS.some(x => s.R[x].q.some(e => e.pid === p.pid));
  if (p.vo) { p.vo = false; all(c, { t: 'voice', seat: p.seat, on: false }); }
  all(c, { t: 'leave', seat: p.seat, bot: b ? b.id : null, hold: r });
  let changed = false;
  for (const x of ROLE_IDS) if (s.R[x].offer && s.R[x].offer.pid === p.pid) { s.R[x].offer = null; offerNext(c, x, t); changed = true; } // an offer does not wait for somebody who left
  if (r || waiting) p.gr = ms(t + GRACE);
  if (changed || r) all(c, { t: 'roles', roles: rolesBody(s) });
  away_(c, p);
  muteCheck(c); botClock(c, t);
}
// Out of the chart for good (grace over, or the seat was needed): the role passes on, the hand comes down.
function leaveChart(c, p, t) {
  const s = c.s, r = roleOf(s, p.pid);
  if (r) { stepDown(c, r, t); passOn(c, r, t); }
  for (const x of ROLE_IDS) { dequeue(s, x, p.pid); if (s.R[x].offer && s.R[x].offer.pid === p.pid) { s.R[x].offer = null; offerNext(c, x, t); } }
}

// ----------------------------------------------------------------------------------------------------- player events
function player(c, ev) {
  const s = c.s, t = c.now, pid = ev.pid;
  if (typeof pid !== 'string' || pid.length < ID_MIN || pid.length > ID_MAX) return;
  const p = find(s, pid);
  if (!p || !p.on) return fail(c, pid, 'nojoin');
  if (ev.t === 'rtc') return rtc(c, p, ev);
  p.bk = Math.min(BURST, p.bk + (t - p.bt) * RATE); p.bt = t;
  if (p.bk < 1) { if (!(t - p.g.err < ERR_GAP)) { p.g.err = t; fail(c, pid, 'slow'); } return; }
  p.bk = ms(p.bk - 1);
  if (ev.t === 'ping') return send(c, pid, { t: 'pong', now: t });
  if (s.ph.p === 'ended' || s.ph.p === 'closed') { if (ev.t === 'answer' && s.calls.length) return answer(c, p, ev); return fail(c, pid, 'ended'); }
  switch (ev.t) {
    case 'name': if (t - p.g.name < NAME_GAP) return fail(c, pid, 'wait'); p.g.name = t; p.nm = cleanName(s, ev.name, p.nm, pid); return all(c, { t: 'rename', seat: p.seat, name: p.nm });
    case 'hand': return hand(c, p, ev);
    case 'tl': return TL.event(c, p, ev);
    case 'cp': return CP.event(c, p, ev);
    case 'accept': { if (playing(s, pid)) return fail(c, pid, 'playing'); const r = ROLE_IDS.find(x => s.R[x].offer && s.R[x].offer.pid === pid); if (!r) return fail(c, pid, 'nooffer'); grant(c, r, p, t); return all(c, { t: 'roles', roles: rolesBody(s) }); }
    case 'drop': return drop(c, p);
    case 'answer': return answer(c, p, ev);
    case 'order': return orderEv(c, p, ev);
    case 'horn': return horn(c, p);
    case 'say': if (typeof ev.line !== 'string' || !SAY.some(x => x.id === ev.line)) return fail(c, pid, 'line'); if (t - p.g.say < SAY_GAP) return fail(c, pid, 'wait'); p.g.say = t; return all(c, { t: 'said', seat: p.seat, line: ev.line, src: 'SAY' });
    case 'voice': { if (!s.voice) return fail(c, pid, 'novoice'); if (p.cm) return fail(c, pid, 'muted'); const on = ev.on === true; if (on !== p.vo) { p.vo = on; all(c, { t: 'voice', seat: p.seat, on }); } return; }
    case 'mute': { const q = Number.isInteger(ev.seat) ? s.P.find(x => x.seat === ev.seat && x.on) : null; if (!q || q === p) return fail(c, pid, 'seat'); const k = q.mv.indexOf(pid); if (ev.on === false) { if (k >= 0) q.mv.splice(k, 1); } else if (k < 0) q.mv.push(pid); return muteCheck(c); }
    default: return fail(c, pid, 'what');
  }
}
// The coach mutes a seat when max(2, half the people aboard, rounded up) of the people aboard have muted it.
function muteCheck(c) {
  const s = c.s, hs = humans(s), need = Math.max(2, Math.ceil(hs.length / 2));
  for (const q of hs) if (!q.cm && q.mv.filter(v => { const x = find(s, v); return x && x.on; }).length >= need) { q.cm = true; if (q.vo) { q.vo = false; all(c, { t: 'voice', seat: q.seat, on: false }); } all(c, { t: 'muted', seat: q.seat }); }
}
function rtc(c, p, ev) {
  const s = c.s, t = c.now;
  p.rk = Math.min(RTC_RATE, p.rk + (t - p.rt) * RTC_RATE); p.rt = t;
  if (p.rk < 1) return; p.rk = ms(p.rk - 1);
  if (!s.voice) return fail(c, p.pid, 'novoice');
  const q = Number.isInteger(ev.to) ? s.P.find(x => x.seat === ev.to && x.on) : null;
  if (!q || q === p || !p.vo || !q.vo || p.cm || q.cm) return fail(c, p.pid, 'rtc');
  let j; try { j = JSON.stringify(ev.data); } catch { j = undefined; }
  if (typeof j !== 'string' || j.length > RTC_MAX || /m=(video|application)/.test(j)) return fail(c, p.pid, 'rtc');
  let bytes = j.length; for (let i = 0; i < j.length && bytes <= RTC_MAX; i++) { const u = j.charCodeAt(i); if (u > 127) bytes += u > 2047 ? 2 : 1; }
  if (bytes > RTC_MAX || s.P.some(x => j.includes(x.pid))) return fail(c, p.pid, 'rtc'); // too big, or it would carry somebody's id
  send(c, q.pid, { t: 'rtc', from: p.seat, data: JSON.parse(j) });
}

// ----------------------------------------------------------------------------------------------------- the chart
const dequeue = (s, r, pid) => { const q = s.R[r].q, k = q.findIndex(e => e.pid === pid); if (k >= 0) q.splice(k, 1); return k >= 0; };
const eligible = (s, r, t) => order(s, r).filter(x => x.p.on && !playing(s, x.p.pid) && !(x.p.lk[r] > t) && !s.R[r].pass.includes(x.p.pid)); // who could be offered the role now, best first
function hand(c, p, ev) {
  const s = c.s, t = c.now, r = ev.role;
  if (t - p.g.hand < HAND_GAP) return fail(c, p.pid, 'wait');
  if (r === null || r === undefined) {
    p.g.hand = t; let changed = false;
    for (const x of ROLE_IDS) { if (dequeue(s, x, p.pid)) changed = true; if (s.R[x].offer && s.R[x].offer.pid === p.pid) { s.R[x].offer = null; offerNext(c, x, t); changed = true; } }
    if (changed) all(c, { t: 'roles', roles: rolesBody(s) });
    return;
  }
  if (!ROLE_IDS.includes(r)) return fail(c, p.pid, 'role');
  if (playing(s, p.pid)) return fail(c, p.pid, 'playing');
  const R = s.R[r];
  if (R.pid === p.pid) return fail(c, p.pid, 'holding', { role: r });
  if (p.lk[r] > t) return fail(c, p.pid, 'locked', { role: r, until: p.lk[r] });
  if (R.q.some(e => e.pid === p.pid)) return;                     // raising a raised hand changes nothing: the wait counts from the first time
  p.g.hand = t;
  for (const x of ROLE_IDS) if (x !== r) { dequeue(s, x, p.pid); if (s.R[x].offer && s.R[x].offer.pid === p.pid) { s.R[x].offer = null; offerNext(c, x, t); } } // one queue at a time
  const open = !R.pid && !R.offer && !eligible(s, r, t).length && (r === 'pantry' || t >= s.dep - CHART_LEAD); // before "chart prepared" only the pantry is worked
  if (open && p.cool > t) return fail(c, p.pid, 'cool', { role: r, until: p.cool });
  if (open) grant(c, r, p, t);
  else { R.q.push({ pid: p.pid, at: t, r: Math.floor(rnd(s) * 1e6) }); tell(c, p, { t: 'shift', role: r, ev: 'queued' }); }
  all(c, { t: 'roles', roles: rolesBody(s) });
}
function drop(c, p) {
  const s = c.s, t = c.now, r = roleOf(s, p.pid);
  if (r) { stepDown(c, r, t); p.cool = ms(t + ROLE_COOL); tell(c, p, { t: 'shift', role: r, ev: 'over' }); passOn(c, r, t); return all(c, { t: 'roles', roles: rolesBody(s) }); }
  let changed = false;
  for (const x of ROLE_IDS) { if (dequeue(s, x, p.pid)) changed = true; if (s.R[x].offer && s.R[x].offer.pid === p.pid) { s.R[x].offer = null; offerNext(c, x, t); changed = true; } }
  if (!changed) return fail(c, p.pid, 'norole');
  all(c, { t: 'roles', roles: rolesBody(s) });
}
// p takes the role now. Whatever else p held or waited for is let go; whoever held this role steps down.
// left: p had this shift before a round of Ticketless and works the rest of it, so many seconds: no new shift, no log line.
function grant(c, r, p, t, left) {
  const s = c.s, R = s.R[r];
  for (const x of ROLE_IDS) { dequeue(s, x, p.pid); if (x !== r && s.R[x].offer && s.R[x].offer.pid === p.pid) { s.R[x].offer = null; offerNext(c, x, t); } if (x !== r && s.R[x].pid === p.pid) { stepDown(c, x, t); passOn(c, x, t); } }
  if (R.pid) { const h = find(s, R.pid); stepDown(c, r, t); tell(c, h, { t: 'shift', role: r, ev: 'over' }); }
  else if (r === 'tt') { ttSettle(c, t); R.ends = null; }            // the simulated TT's round ends here
  R.pid = p.pid; R.since = t; R.offer = null; R.pass = []; R.miss = 0; R.wait = null; R.lc = t; p.ps = 0; if (left === undefined) p.sh++;
  R.ends = left !== undefined ? ms(t + left) : ms(Math.max(t, r === 'pantry' ? t : s.dep) + (R.q.length >= BUSY_Q ? SHIFT_BUSY : SHIFT)); // a crew drawn before the departure serves its shift from the departure
  if (p.tk) { reveal(c, p, t); p.tk = null; tell(c, p, { t: 'ticket', tk: null }); }  // the crew carries no ticket
  s.calls.filter(k => k.pid === p.pid && k.k === 'react').forEach(k => voidCall(c, k));
  tell(c, p, { t: 'shift', role: r, ev: 'up', ends: R.ends });
  if (left === undefined) log(c, t, 'LOG', 'roleTaken', { ...who(p), role: r });
  if (r === 'driver') R.next = t + span(s, FIRST_CARD);
  else if (r === 'tt') { if (active(s)) ttStart(c, t); }
  else { R.next = t + span(s, SIM_ORDER_FIRST); for (const o of s.orders) { o.due = null; pourCall(c, p, o, t); } }
}
// The human holder stops working: open calls of the job are withdrawn, the job's round is settled. The role is empty afterwards.
function stepDown(c, r, t) {
  const s = c.s, R = s.R[r];
  for (const k of s.calls.filter(k => k.role === r)) { voidCall(c, k); if (k.k === 'hornreq' && s.hr) s.hr = { pid: s.hr.pid, until: ms(t + 1) }; if (k.k === 'brake') { const at = s.stop && s.stop.wait; s.stop = null; if (at) stopResult(c, t, k.i, null, 0, find(s, R.pid)); } }
  if (r === 'tt') ttSettle(c, t);
  if (r === 'pantry') for (const o of s.orders) o.due = ms(t + span(s, SIM_TAKEOVER));
  R.pid = null; R.ends = null; R.next = null; R.miss = 0; R.wait = null;
}
// Ticketless begins for p: open calls are taken back, the hidden ticket is settled, a role goes to simulated staff or to the next in line. What resume() needs to know.
function pause(c, p, t) {
  const s = c.s, r = roleOf(s, p.pid), o = { r, left: r ? ms(Math.max(MIN_REST, (s.R[r].ends === null ? t : s.R[r].ends) - t)) : 0 };
  if (r) { stepDown(c, r, t); passOn(c, r, t); }
  for (const x of ROLE_IDS) if (s.R[x].offer && s.R[x].offer.pid === p.pid) { s.R[x].offer = null; tell(c, p, { t: 'offer', role: x, ttl: 0, until: t }); offerNext(c, x, t); }
  for (const k of s.calls.filter(k => k.pid === p.pid)) { voidCall(c, k); if (s.R.tt.wait === k.id) { s.R.tt.wait = null; s.R.tt.next = ms(t + 1); } }
  for (const k of s.calls.filter(k => k.pids && k.pids.includes(p.pid))) { k.pids.splice(k.pids.indexOf(p.pid), 1); tell(c, p, { t: 'result', call: k.id, ok: false, pay: 0, line: withdrawn(), void: true }); if (!k.pids.length) { close(c, k); all(c, { t: 'fx', kind: 'flag', seat: null, sim: true }); } }
  if (p.tk) { reveal(c, p, t); p.tk = null; tell(c, p, { t: 'ticket', tk: null }); }
  all(c, { t: 'roles', roles: rolesBody(s) }); return o;
}
// It is over for these people: whoever had a role gets the rest of the shift, or is the first in line when somebody else has it by now.
function resume(c, list, t) {
  const s = c.s; if (s.ph.p === 'ended' || s.ph.p === 'closed') return;
  for (const { pid, r, left } of list) {
    const p = find(s, pid), R = r && s.R[r]; if (!R || !p || !p.on || roleOf(s, pid)) continue;
    if (!R.pid && !R.offer) { grant(c, r, p, t, left); continue; }
    for (const x of ROLE_IDS) dequeue(s, x, pid);
    R.q.push({ pid, at: 0, r: 0 }); tell(c, p, { t: 'shift', role: r, ev: 'queued' });
  }
  for (const r of ROLE_IDS) if (!s.R[r].pid && !s.R[r].offer && (r === 'pantry' || t >= s.dep - CHART_LEAD)) offerNext(c, r, t);
  ttIdle(c, t); all(c, { t: 'roles', roles: rolesBody(s) });
}
// The role is empty: the best of those waiting gets the offer; simulated staff work it until somebody accepts.
function passOn(c, r, t) {
  const s = c.s; s.R[r].pass = [];
  if (!offerNext(c, r, t)) log(c, t, 'LOG', 'roleSim', { role: r });
  if (r === 'tt') ttIdle(c, t);
}
// The cab does not change hands between the approach mark and the next departure: the brake call and the depart call belong to
// whoever drove the leg. null when it may change hands now, else the moment from which it may. A round of offers must fit in
// before the approach, so the hold begins OFFER_TTL s ahead of it.
function cabHold(s, t) {
  const tr = scheduleOf(s.dep), st = tr.stops, { p, i } = s.ph, last = st.length - 1;
  if (p === 'approach' || p === 'station' || (p === 'running' && st[i].brake - t < OFFER_TTL)) return i < last ? st[i].dep : tr.close;
  return null;
}
function offerNext(c, r, t) {
  const s = c.s, R = s.R[r], x = eligible(s, r, t)[0];
  if (x && r === 'driver' && R.pid) { const hold = cabHold(s, t); if (hold !== null) { R.offer = null; R.ends = ms(hold); return true; } } // the driver's shift is stretched to that departure
  if (x) { R.offer = { pid: x.p.pid, until: ms(t + OFFER_TTL) }; tell(c, x.p, { t: 'offer', role: r, ttl: OFFER_TTL, until: R.offer.until }); return true; }
  R.offer = null; R.pass = [];
  if (R.pid) renew(c, r, t);                                          // everybody passed: the holder carries on
  return false;
}
function renew(c, r, t) {
  const s = c.s, R = s.R[r], p = find(s, R.pid);
  R.since = t; R.ends = ms(t + (R.q.length >= BUSY_Q ? SHIFT_BUSY : SHIFT)); if (p) { p.sh++; tell(c, p, { t: 'shift', role: r, ev: 'renewed', ends: R.ends }); }
  if (r === 'tt') { ttSettle(c, t); ttStart(c, t); }
}
function shiftEnd(c, r, t) {
  const s = c.s, R = s.R[r];
  R.ends = null;
  if (!R.pid) return ttSettle(c, t), ttIdle(c, c.now - t > SHIFT ? c.now : t); // the simulated TT's round; after a long sleep the next one starts now
  R.pass = []; offerNext(c, r, t);                                    // the holder works on until the offer is taken
  all(c, { t: 'roles', roles: rolesBody(s) });
}
function offerMissed(c, r, t) {
  const s = c.s, R = s.R[r], p = find(s, R.offer.pid), e = R.q.find(x => x.pid === R.offer.pid);
  R.offer = null;
  // Missed while somebody holds the role: to the back of the queue, and the second time the hand comes down.
  // Missed while the role is empty: the hand comes down at once (simulated staff work on; any raised hand gets the role at once).
  if (p && e) { e.at = t; p.ps++; if (!R.pid || p.ps >= OFFER_MISSES) { dequeue(s, r, p.pid); p.ps = 0; tell(c, p, { t: 'shift', role: r, ev: 'lapsed' }); } else { R.pass.push(p.pid); tell(c, p, { t: 'shift', role: r, ev: 'passed' }); } }
  const had = !!R.pid;
  if (!offerNext(c, r, t) && !had) { log(c, t, 'LOG', 'roleSim', { role: r }); if (r === 'tt') ttIdle(c, t); }
  all(c, { t: 'roles', roles: rolesBody(s) });
}
// A call of the job ran out unanswered.
function missed(c, r, t) {
  const s = c.s, R = s.R[r], p = R.pid && find(s, R.pid);
  if (!p) return;
  if (++R.miss < MISSES) return;
  p.lk[r] = ms(t + LOCKOUT); stepDown(c, r, t); tell(c, p, { t: 'shift', role: r, ev: 'relieved', until: p.lk[r] }); logIf(c, t, 'relieved', { ...who(p), role: r }); passOn(c, r, t);
  all(c, { t: 'roles', roles: rolesBody(s) });
}

// ----------------------------------------------------------------------------------------------------- calls
function issue(c, p, k) { k.id = ++c.s.n; k.pid = p.pid; k.at = ms(k.at); c.s.calls.push(k); tell(c, p, callBody(k)); return k; }
function close(c, k) { const i = c.s.calls.indexOf(k); if (i >= 0) c.s.calls.splice(i, 1); }
function voidCall(c, k) { close(c, k); const m = { t: 'result', call: k.id, ok: false, pay: 0, line: withdrawn(), void: true }; if (k.pids) for (const pid of k.pids) tell(c, find(c.s, pid), m); else tell(c, find(c.s, k.pid), m); }
const result = (c, p, k, ok, paid, l, more) => tell(c, p, { t: 'result', call: k.id, ok, pay: paid, line: l, ...more });
function answer(c, p, ev) {
  const s = c.s, t = c.now, k = Number.isInteger(ev.call) ? s.calls.find(x => x.id === ev.call) : null;
  if (!k || !(k.pid === p.pid || (k.pids && k.pids.includes(p.pid)))) return fail(c, p.pid, 'nocall'); // unknown, closed, or somebody else's
  const pick = ev.pick, took = Math.max(0, t - k.at), own = typeof ev.ms === 'number' && ev.ms >= 0 ? Math.max(ev.ms / 1000, took - LAG) : took; // the reaction time we believe
  if (k.role && s.R[k.role].pid === p.pid) s.R[k.role].miss = 0;
  switch (k.k) {
    case 'card': case 'vigil': case 'depart': {
      if (k.k !== 'depart' && !CONTROLS.includes(pick)) return fail(c, p.pid, 'pick');
      close(c, k); const ok = k.k !== 'card' || pick === k.ans, l = line(s, ok ? 'DRIVER.success' : 'DRIVER.fail'), paid = ok ? pay(c, p, PAY_CALL + (own < FAST ? PAY_FAST : 0), 'call') : 0, show = rnd(s) < LOG_OK_P;
      result(c, p, k, ok, paid, l); if (!ok || show) logLine(c, t, l, who(p)); return;
    }
    case 'brake': {
      close(c, k); const mine = (t - k.m.target) * 1000, e = typeof ev.ms === 'number' && Number.isFinite(ev.ms) && Math.abs(ev.ms - mine) <= BRAKE_TRUST ? ev.ms : mine;
      const m = Math.round(Math.min(BRAKE_CAP, Math.abs(e) * BRAKE_M_PER_MS) * 10) / 10, sg = e < 0 ? -1 : 1, paid = pay(c, p, Math.max(0, BRAKE_PAY - Math.round(m)), 'call');
      result(c, p, k, true, paid, null, { m, sign: sg });
      if (s.stop && s.stop.wait && s.stop.i === k.i) { s.stop = null; stopResult(c, t, k.i, m, sg, p); } else s.stop = { i: k.i, m, sg, pid: p.pid };
      if (s.fin === 1) summaries(c); return;
    }
    case 'hornreq': if (pick !== 'horn') return fail(c, p.pid, 'pick'); return hornDone(c, p, k, t);
    case 'ticket': {
      if (pick !== 'wave' && pick !== 'check') return fail(c, p.pid, 'pick');
      close(c, k);
      if (k.human) { const q = find(s, k.human); if (q && q.tk && q.tk.n === k.n && q.tk.st === 2) verdict(c, q, pick === 'check', p, k, t); else result(c, p, k, false, 0, withdrawn(), { void: true }); return; }
      const f = k.f, check = pick === 'check', ok = check === !!f, paid = pay(c, p, check ? (f ? PAY_CATCH : PAY_FALSE) : f ? 0 : PAY_WAVE, 'call'), src = 'TICKETS.results.' + (check ? (f ? 'catch' : 'falseCatch') : f ? 'bluff' : 'wave'), l = line(s, src);
      if (check && f) p.ca++;
      const v = { seat: k.m.tk.seat, sim: true, ...kms(s, t, k.km) };
      result(c, p, k, ok, paid, l, { fault: f, fv: k.fv, v }); if (check || f) logLine(c, t, l, v); return;
    }
    case 'pour': {
      if (typeof pick !== 'number' || !Number.isFinite(pick)) return fail(c, p.pid, 'pick');
      close(c, k); const o = s.orders.find(x => x.id === k.order); if (!o) return result(c, p, k, false, 0, withdrawn(), { void: true });
      const d = Math.min(1, Math.max(0, pick)) - k.m.c, a = Math.abs(d), grade = a <= k.m.hw ? 'perfect' : a > BAND_OFF ? 'off' : d < 0 ? 'short' : 'over', tip = a <= k.m.hw ? TIP[0] : a <= BAND_NEAR ? TIP[1] : TIP[2], l = line(s, 'PANTRY.pours.' + grade);
      // a simulated order pays the tip only; a person's order half of what they paid plus the tip, and never more than they paid
      const paid = pay(c, p, o.sim ? tip : Math.min(o.paid, Math.ceil(o.paid / 2) + tip), 'pour'); p.sv++;
      result(c, p, k, grade === 'perfect', paid, l, { grade }); served(c, o, p, grade, t, l); return;
    }
    case 'react': {
      const r = REACTIONS.includes(pick) ? pick : null; if (!r) return fail(c, p.pid, 'pick');
      close(c, k); result(c, p, k, true, 0, null); reacted(c, p, r, t, k); return;
    }
    case 'announce': {
      if (!k.m.lines.includes(pick)) return fail(c, p.pid, 'pick');
      close(c, k); const paid = pay(c, p, PAY_ANNOUNCE, 'announce'); result(c, p, k, true, paid, null);
      all(c, { t: 'fx', kind: 'chime' }); all(c, { t: 'said', seat: p.seat, line: pick, src: 'ANNOUNCE', pa: true }); log(c, t, 'LOG', 'announcer', who(p)); return;
    }
    case 'flag': {
      close(c, k); const paid = pay(c, p, PAY_FLAG, 'flag'); result(c, p, k, true, paid, null);
      for (const pid of k.pids) if (pid !== p.pid) tell(c, find(s, pid), { t: 'result', call: k.id, ok: false, pay: 0, line: null, why: 'late' });
      all(c, { t: 'fx', kind: 'flag', seat: p.seat }); log(c, t, 'LOG', 'guard', who(p)); return;
    }
  }
}
// A call ran out (it is already off the list).
function expire(c, k, t) {
  const s = c.s, p = k.pid ? find(s, k.pid) : null;
  switch (k.k) {
    case 'card': case 'vigil': case 'depart': { const l = line(s, 'DRIVER.fail'); result(c, p, k, false, 0, l, { why: 'missed' }); if (p) logLine(c, t, l, who(p)); missed(c, 'driver', t); return; }
    case 'brake': {
      result(c, p, k, false, 0, null, { why: 'missed' }); s.stop = null; stopResult(c, t, k.i, null, 0, p); // the ring closed BRAKE_LATE s ago: autopilot stopped the train
      missed(c, 'driver', t); if (s.fin === 1) summaries(c); return;
    }
    case 'hornreq': { result(c, p, k, false, 0, null, { why: 'missed' }); const q = s.hr && find(s, s.hr.pid); s.hr = null; honk(c, t, null, q); return; } // the computer obliges; not counted against the driver
    case 'ticket': {
      if (k.human) { const q = find(s, k.human); result(c, p, k, null, 0, null, { why: 'missed' }); if (q && q.tk && q.tk.n === k.n && q.tk.st === 2) { q.tk.st = 3; q.tk.by = null; q.tk.rev = ms(t + REVEAL); tell(c, q, { t: 'result', ticket: q.tk.n, how: 'waved', pay: 0, until: q.tk.rev }); logLine(c, t, line(s, 'TICKETS.results.missed'), who(q)); } }
      else { const l = line(s, 'TICKETS.results.missed'), v = { seat: k.m.tk.seat, sim: true }; result(c, p, k, false, 0, l, { why: 'missed', fault: k.f, fv: k.fv, v }); logLine(c, t, l, v); }
      missed(c, 'tt', t); return;
    }
    case 'pour': { result(c, p, k, false, 0, null, { why: 'missed' }); const o = s.orders.find(x => x.id === k.order); if (o) served(c, o, null, simGrade(s), t); missed(c, 'pantry', t); return; }
    case 'react': result(c, p, k, false, 0, null, { why: 'missed' }); reacted(c, p, REACTIONS[0] || 'calm', t, k); return;
    case 'announce': { result(c, p, k, false, 0, null, { why: 'missed' }); if (k.m.lines.length) { all(c, { t: 'fx', kind: 'chime' }); all(c, { t: 'said', seat: 0, line: k.m.lines[0], src: 'ANNOUNCE', pa: true, sim: true }); } return; }
    case 'flag': for (const pid of k.pids) tell(c, find(s, pid), { t: 'result', call: k.id, ok: false, pay: 0, line: null, why: 'missed' }); all(c, { t: 'fx', kind: 'flag', seat: null, sim: true }); logIf(c, t, 'guardSim', {}); return;
  }
}

// ----------------------------------------------------------------------------------------------------- driver
// What the cab sees at time t, most particular first.
function cabContext(s, t) {
  const a = TABLE.at(t), b = TABLE.at(t + 15), lo = Math.min(a.s, b.s), hi = Math.max(a.s, b.s), tr = scheduleOf(s.dep), out = [], v = {};
  const portal = ROUTE.tunnels.find(x => { const m = s.dir > 0 ? x.s0 : x.s1; return m > lo && m <= hi && !(a.s >= x.s0 && a.s <= x.s1); }); if (portal) out.push('tunnel-ahead');
  const bridge = ROUTE.bridges.find(x => x.s + x.len / 2 >= lo && x.s - x.len / 2 <= hi); if (bridge) { out.push('bridge'); v.bridge = bridge.name; }
  if (s.ph.p === 'approach') { out.push('station-ahead'); v.station = tr.stops[s.ph.i].id; }
  else if (a.acc > 0 && s.ph.p === 'running') { out.push('leaving-station'); v.station = tr.stops[s.ph.i - 1].id; }
  if (ROUTE.tunnels.some(x => a.s >= x.s0 && a.s <= x.s1)) out.push('in-tunnel');
  if (a.v >= VMAX - .5) out.push('full-speed');
  const h = hourIST(t); if (h >= NIGHT_FROM || h < NIGHT_TO) out.push('night');
  return { ctx: out, v };
}
function driverCard(c, t) {
  const s = c.s, R = s.R.driver, p = R.pid && find(s, R.pid), tr = scheduleOf(s.dep), st = tr.stops, { p: ph, i } = s.ph;
  if (!p || !p.on || !(ph === 'boarding' || active(s))) return;         // nobody in the cab (the schedule resumes when the driver is back)
  const quietFrom = ph === 'approach' ? st[i].arr - BRAKE_LEAD - CARD_TTL - 1 : null, last = st.length - 1;
  const special = ph === 'boarding' ? s.dep - DEPART_TTL : ph === 'station' ? st[i].dep - DEPART_TTL : st[i].arr - BRAKE_LEAD; // the next brake or depart call
  const free = ph === 'boarding' ? s.dep : ph === 'station' ? st[i].dep : ph === 'approach' && t >= quietFrom ? (i < last ? st[i].dep : null) : t;
  if (free === t && !s.calls.some(k => k.role === 'driver' && k.k !== 'hornreq')) {
    const { ctx, v } = cabContext(s, t), x = rnd(s), want = !ctx.length || x >= .8 ? 'any' : x < .65 || ctx.length < 2 ? ctx[0] : ctx[1 + Math.floor(rnd(s) * (ctx.length - 1))];
    let deck = CARDS.filter(k => k.when === want && k.id !== R.last); if (!deck.length) deck = CARDS.filter(k => k.when === 'any' && k.id !== R.last);
    const card = any(s, deck);
    if (card) { R.last = card.id; issue(c, p, { k: 'card', role: 'driver', at: t, until: ms(t + CARD_TTL), ans: card.answer, m: { card: card.id, v } }); }
    else issue(c, p, { k: 'vigil', role: 'driver', at: t, until: ms(t + CARD_TTL), m: {} });
    R.lc = t; R.next = t + span(s, CARD_GAP); return;
  }
  if (free === t) { R.next = ms(t + 2); return; }                       // a call is still open: look again in a moment
  if (t >= R.lc + VIGIL - 1e-6 && special - t > VIGIL_CLEAR && t + CARD_TTL < (ph === 'approach' ? st[i].arr - BRAKE_LEAD : Infinity)) { issue(c, p, { k: 'vigil', role: 'driver', at: t, until: ms(t + CARD_TTL), m: {} }); R.lc = t; }
  const again = Math.max(R.lc + VIGIL, t + VIGIL_CLEAR + .5), next = Math.min(free === null ? Infinity : free + span(s, FIRST_CARD), again);
  R.next = Number.isFinite(next) && free !== null ? ms(Math.max(next, t + 1)) : free === null ? null : ms(again);
}
function horn(c, p) {
  const s = c.s, t = c.now;
  if (s.R.driver.pid === p.pid) {
    const k = s.calls.find(x => x.k === 'hornreq' && x.pid === p.pid);
    if (k) return hornDone(c, p, k, t);
    if (t - p.g.horn < HORN_GAP) return fail(c, p.pid, 'wait');
    p.g.horn = t; return all(c, { t: 'fx', kind: 'horn', seat: p.seat });
  }
  if (s.hr) return fail(c, p.pid, 'busy');
  if (t - p.g.horn < HORNREQ_GAP) return fail(c, p.pid, 'wait');
  if (p.w < HORN_COST) return fail(c, p.pid, 'broke');
  p.g.horn = t; pay(c, p, -HORN_COST, 'horn'); log(c, t, 'DRIVER', 'hornPlease', who(p));
  const d = s.R.driver.pid && find(s, s.R.driver.pid);
  if (d && d.on) { const k = issue(c, d, { k: 'hornreq', role: 'driver', at: t, until: ms(t + HORNREQ_TTL), m: { seat: p.seat } }); s.hr = { pid: p.pid, call: k.id }; }
  else s.hr = { pid: p.pid, until: ms(t + span(s, HORN_SIM)) };
}
function hornDone(c, p, k, t) { const s = c.s, q = s.hr && find(s, s.hr.pid); close(c, k); s.hr = null; p.g.horn = t; const paid = pay(c, p, HORN_PAY, 'call'); result(c, p, k, true, paid, null); honk(c, t, p, q); }
function honk(c, t, by, req) { const m = { t: 'fx', kind: 'horn', seat: by ? by.seat : null }; if (req) m.req = req.seat; all(c, m); if (req) log(c, t, 'LOG', 'horn', who(req)); }

// ----------------------------------------------------------------------------------------------------- TT and the hidden tickets
const kms = (s, t, km0) => { const a = TABLE.at(t), o = { km1: Math.round(a.s / 1000), station: a.next || a.last }; o.km0 = km0 === undefined ? o.km1 : km0; return o; };
// One ticket, checkable against the trip as it stands: { f: fault id | null, d: the fields printed on it, v: values for the fault's text }
function makeTicket(s, faulty) {
  const tr = scheduleOf(s.dep), st = tr.stops, n = st.length, i = Math.min(s.ph.i, n - 1), standing = s.ph.p === 'station', fmax = Math.max(0, standing ? i : i - 1);
  const int = (a, b) => a + Math.floor(rnd(s) * (b - a + 1));                 // a..b
  let from = int(0, fmax), to = int(Math.max(i, from + 1), n - 1), f = null;
  const d = { kind: 'ticket', from: st[from].id, to: st[Math.min(to, n - 1)].id, train: s.dep, seat: int(1, 50), cls: 'seat' }, v = {};
  if (faulty && FAULTS.length) {
    const can = FAULTS.filter(x => x === 'passed' ? i >= 2 : x === 'wrong-way' ? fmax >= 1 : x === 'not-yet' ? (standing ? i + 1 : i) <= n - 2 : true);
    f = any(s, can) || null;
    if (f === 'passed') { to = int(1, i - 1); from = int(0, to - 1); d.from = st[from].id; d.to = st[to].id; v.station = d.to; }
    else if (f === 'wrong-way') { from = int(1, fmax); to = int(0, from - 1); d.from = st[from].id; d.to = st[to].id; v.station = d.to; }
    else if (f === 'not-yet') { from = int(standing ? i + 1 : i, n - 2); to = int(from + 1, n - 1); d.from = st[from].id; d.to = st[to].id; v.station = d.from; }
    else if (f === 'same') { d.to = d.from; v.station = d.from; }
    else if (f === 'off-line') d.to = any(s, OFF_LINE);
    else if (f === 'yesterday') d.train = s.dep - DAY;
    else if (f === 'tomorrow') d.train = s.dep + DAY;
    else if (f === 'other-train') { const day = Math.floor((s.dep + IST) / DAY), opts = [-43200, -21600, 21600, 43200].filter(o => Math.floor((s.dep + o + IST) / DAY) === day); d.train = s.dep + any(s, opts); v.time = d.train; } // another real departure from the same end, the same day
    else if (f === 'no-train') { const day = Math.floor((s.dep + IST) / DAY), opts = [-9000, -5400, -2700, 2700, 4500, 5400, 8100].filter(o => Math.floor((s.dep + o + IST) / DAY) === day); d.train = s.dep + any(s, opts); v.time = d.train; }
    else if (f === 'seat') { d.seat = int(51, 99); v.n = d.seat; }
    else if (f === 'berth') d.cls = 'berth';
    else if (f !== null) d.kind = f;                                          // platform, souvenir, and any kind content adds later
  }
  return { f, d, v };
}
// A TT's round begins (human or simulated): every passenger without a job is dealt a hidden ticket.
function ttStart(c, t) {
  const s = c.s, R = s.R.tt, n = ++s.ttn, km = Math.round(TABLE.at(t).s / 1000); let dealt = 0;
  for (const p of s.P) {
    if (!p.on || !idle(s, p)) { if (p.tk) { p.tk = null; tell(c, p, { t: 'ticket', tk: null }); } continue; }
    const x = makeTicket(s, rnd(s) < FAULT_P);
    p.tk = { n, no: 'T' + (100000 + (++s.n) * 7 + Math.floor(rnd(s) * 7)), f: x.f, d: x.d, v: x.v, st: 0, km, turn: null, by: null, r: null, rev: null, call: null }; dealt++;
    if (!R.pid) p.tk.turn = ms(t + span(s, SIM_TURN));
    tell(c, p, ticketBody(p.tk));
  }
  if (R.pid) { R.wait = null; R.next = t + span(s, TT_FIRST); }
  else R.ends = dealt ? ms(t + SHIFT) : null;
}
// The simulated TT works only while somebody is there to be examined.
function ttIdle(c, t) { const s = c.s, R = s.R.tt; if (active(s) && !R.pid && R.ends === null && s.P.some(p => p.on && idle(s, p))) ttStart(c, t); }
// The round is over: the truth about everybody who was waved on and has not heard yet, and the tickets are gone.
function ttSettle(c, t) {
  const s = c.s, R = s.R.tt;
  for (const k of s.calls.filter(k => k.k === 'react' || (k.k === 'ticket' && k.human))) voidCall(c, k);
  R.wait = null;
  for (const p of s.P) { if (!p.tk) continue; reveal(c, p, t); p.tk = null; tell(c, p, { t: 'ticket', tk: null }); }
}
// The truth about a passenger who was waved on, to both sides and the coach: REVEAL s after the wave, or when the round ends if that
// comes first. Until then nothing that anybody else receives depends on the ticket.
function reveal(c, p, t) {
  const s = c.s, tk = p.tk;
  if (!tk || tk.st !== 3) { if (tk) tk.rev = null; return; }
  const by = tk.by ? find(s, tk.by) : null, l = line(s, 'TICKETS.results.' + (tk.f ? 'bluff' : 'wave')), v = { ...who(p), fault: tk.f, ...kms(s, t, tk.km) };
  tk.st = 5; tk.rev = null;
  let paid = 0;
  if (tk.f) { p.bl++; const got = pay(c, p, PAY_BLUFF, 'bluff'); tell(c, p, { t: 'result', ticket: tk.n, how: 'bluff', pay: got }); }
  else if (by) paid = pay(c, by, PAY_WAVE, 'wave');
  if (by && tk.call) tell(c, by, { t: 'result', call: tk.call, ok: !tk.f, pay: paid, line: l, v, fault: tk.f, fv: tk.v, tk: tk.d });
  if (tk.f || by) logLine(c, t, l, v);
}
// The human TT's next card: a simulated passenger's ticket, or a human passenger's turn.
function ttCard(c, t) {
  const s = c.s, R = s.R.tt, p = R.pid && find(s, R.pid);
  if (!p || !p.on || !active(s) || R.wait !== null) return;
  const cand = s.P.filter(q => q.on && q.tk && q.tk.n === s.ttn && q.tk.st === 0 && !roleOf(s, q.pid)), slots = Math.max(1, Math.floor(((R.ends === null ? t + 30 : R.ends) - t) / 11));
  const x = rnd(s);
  if (cand.length && (cand.length >= slots || x < HUMAN_TURN_P)) { const q = any(s, cand); R.wait = askReaction(c, q, t, p.seat).id; return; }
  const tk = makeTicket(s, rnd(s) < FAULT_P);
  issue(c, p, { k: 'ticket', role: 'tt', at: t, until: ms(t + TT_TTL), f: tk.f, fv: tk.v, km: Math.round(TABLE.at(t).s / 1000), m: { tk: tk.d } });
  R.next = t + span(s, TT_GAP);
}
function askReaction(c, q, t, ttSeat) { q.tk.st = 1; return issue(c, q, { k: 'react', at: t, until: ms(t + REACT_TTL), m: { reactions: REACTIONS.slice(), tt: ttSeat } }); }
function simTurn(c, p, t) { const s = c.s; if (p.on && !roleOf(s, p.pid) && p.tk.n === s.ttn && p.tk.st === 0 && !s.R.tt.pid && active(s)) askReaction(c, p, t, null); }
// The passenger has reacted (or let the time run out): the TT decides.
function reacted(c, q, r, t, k) {
  const s = c.s, R = s.R.tt, tt = R.pid && find(s, R.pid), tk = q && q.tk;
  if (!tk || tk.st !== 1) { if (R.wait === k.id) { R.wait = null; R.next = ms(t + 1); } return; } // the passenger is gone: the round moves on
  tk.r = r;
  if (tt) { tk.st = 2; R.wait = null; issue(c, tt, { k: 'ticket', role: 'tt', at: t, until: ms(t + TT_TTL), human: q.pid, n: tk.n, m: { seat: q.seat, name: { ...q.nm }, react: r } }); R.next = t + span(s, TT_GAP); }
  else verdict(c, q, rnd(s) < (SIM_CHECK[r] === undefined ? SIM_CHECK_OTHER : SIM_CHECK[r]), null, null, t);
}
// check: the ticket is examined and the truth is out at once. Wave: nobody learns anything until the round ends.
function verdict(c, q, check, tt, k, t) {
  const s = c.s, tk = q.tk;
  if (!check) { tk.st = 3; tk.by = tt ? tt.pid : null; tk.call = k ? k.id : null; tk.rev = ms(t + REVEAL); if (tt) result(c, tt, k, null, 0, null, { why: 'later', until: tk.rev }); tell(c, q, { t: 'result', ticket: tk.n, how: 'waved', pay: 0, until: tk.rev }); return; }
  tk.st = 4; const l = line(s, 'TICKETS.results.' + (tk.f ? 'catch' : 'falseCatch')), v = { ...who(q), fault: tk.f, ...kms(s, t, tk.km) };
  if (tk.f) { const fine = pay(c, q, FINE, 'fine'), paid = tt ? pay(c, tt, PAY_CATCH, 'call') : 0; if (tt) { tt.ca++; result(c, tt, k, true, paid, l, { fault: tk.f, fv: tk.v, tk: tk.d, v }); } tell(c, q, { t: 'result', ticket: tk.n, how: 'caught', pay: fine }); }
  else { const paid = tt ? pay(c, tt, PAY_FALSE, 'call') : 0, sorry = pay(c, q, PAY_SORRY, 'sorry'); if (tt) result(c, tt, k, false, paid, l, { fault: null, tk: tk.d, v }); tell(c, q, { t: 'result', ticket: tk.n, how: 'sorry', pay: sorry }); }
  logLine(c, t, l, v);
}

// ----------------------------------------------------------------------------------------------------- pantry
function orderEv(c, p, ev) {
  const s = c.s, t = c.now, it = typeof ev.item === 'string' && s.menu.ids.includes(ev.item) ? itemOf(ev.item) : null;
  if (!it) return fail(c, p.pid, 'item');
  if (s.R.pantry.pid === p.pid) return fail(c, p.pid, 'staff');
  if (s.orders.filter(o => o.pid === p.pid).length >= OPEN_MAX) return fail(c, p.pid, 'orders');
  const treat = ev.treat === true, n = treat ? humans(s).length + simSeats(s).length : 1, cost = it.price * n;
  if (SPECIAL.has(it.id) && s.menu.stock < n) return fail(c, p.pid, 'stock');
  if (!Number.isInteger(cost) || cost < 0 || p.w < cost) return fail(c, p.pid, 'broke');
  pay(c, p, -cost, 'order');
  placeOrder(c, { id: ++s.n, pid: p.pid, seat: p.seat, sim: false, item: it.id, n, paid: cost, at: ms(t), due: null, treat }, t);
}
function placeOrder(c, o, t) {
  const s = c.s, h = s.R.pantry.pid && find(s, s.R.pantry.pid);
  if (SPECIAL.has(o.item)) { s.menu.stock = Math.max(0, s.menu.stock - o.n); all(c, { t: 'menu', menu: menuBody(s) }); }
  s.orders.push(o);
  if (h && h.on) pourCall(c, h, o, t); else o.due = ms(t + span(s, SIM_SERVE));
  all(c, { t: 'orders', orders: ordersBody(s) });
}
function pourCall(c, h, o, t) { const s = c.s, m = { order: o.id, item: o.item, n: o.n, seat: o.seat, c: Math.round((BAND[0] + rnd(s) * (BAND[1] - BAND[0])) * 100) / 100, hw: BAND_HW }; if (o.sim) m.sim = true; if (o.line) m.line = o.line; issue(c, h, { k: 'pour', role: 'pantry', at: t, until: ms(t + POUR_TTL), order: o.id, m }); }
const simGrade = s => { const x = rnd(s); return x < .5 ? 'perfect' : x < .75 ? 'short' : 'over'; }; // a fair pour
function serveSim(c, o, t) { const s = c.s, h = s.R.pantry.pid && find(s, s.R.pantry.pid); if (h && h.on) { o.due = null; pourCall(c, h, o, t); } else served(c, o, null, simGrade(s), t); }
// The order leaves the list: the buyer (and for a treat everybody aboard) has the item.
function served(c, o, by, grade, t, l) {
  const s = c.s, k = s.orders.indexOf(o); if (k < 0) return; s.orders.splice(k, 1);
  l = l || line(s, 'PANTRY.pours.' + grade);
  const b = o.pid && find(s, o.pid), m = { t: 'result', order: o.id, item: o.item, n: o.n, by: by ? by.seat : null, grade, line: l };
  const taste = p => { if (!p.ta.includes(o.item) && p.ta.length < 40) p.ta.push(o.item); };
  if (o.treat) { m.treat = o.seat; for (const p of humans(s)) { taste(p); tell(c, p, m); } if (b) { taste(b); log(c, t, 'LOG', 'treat', { ...who(b), item: o.item, n: o.n }); } }
  else if (b) { taste(b); tell(c, b, m); }
  all(c, { t: 'orders', orders: ordersBody(s) });
}
// While a person runs the pantry, simulated passengers keep the trolley busy. They pay from thin air.
function simOrder(c, t) {
  const s = c.s, R = s.R.pantry, h = R.pid && find(s, R.pid);
  if (!h || !h.on || s.ph.p === 'ended') return;
  R.next = t + span(s, SIM_ORDER);
  const can = s.menu.ids.filter(id => itemOf(id) && (!SPECIAL.has(id) || s.menu.stock > 0));
  if (s.orders.filter(o => o.sim).length >= SIM_OPEN_MAX || !can.length) return;
  const it = itemOf(any(s, can)), seat = any(s, simSeats(s)) || 0, l = line(s, 'PANTRY.orders');
  placeOrder(c, { id: ++s.n, pid: null, seat, sim: true, item: it.id, n: 1, paid: it.price, at: ms(t), due: null, treat: false, line: l ? l.id : null }, t);
}

// ----------------------------------------------------------------------------------------------------- announcer and simulated passengers
function announce(c, i, t) {
  const s = c.s, id = scheduleOf(s.dep).stops[i].id; let lines = [];
  try { lines = arr(CONTENT.approachLines(id)).map(x => x.id).slice(0, 3); } catch { }
  if (!lines.length || !humans(s).length) return;
  const can = s.P.filter(p => p.on && idle(s, p)).sort((a, b) => a.seat - b.seat), p = can.find(x => x.seat > s.ann) || can[0];
  if (p) { s.ann = p.seat; issue(c, p, { k: 'announce', at: t, until: ms(t + ANNOUNCE_TTL), m: { station: id, lines } }); }
  else { all(c, { t: 'fx', kind: 'chime' }); all(c, { t: 'said', seat: 0, line: any(s, lines), src: 'ANNOUNCE', pa: true, sim: true }); }
}
// They talk while the coach is nearly empty, and keep quiet in company.
function botClock(c, t) { const s = c.s, n = humans(s).length, on = n >= 1 && n <= BOT_HUMANS && BOTS.length > 0 && (s.ph.p === 'boarding' || active(s)); if (!on) s.bot.t = null; else if (s.bot.t === null) s.bot.t = ms(t + span(s, BOT_SAY)); }
function botLine(c, t) {
  const s = c.s, seats = simSeats(s); s.bot.t = null;
  if (seats.length) { const seat = any(s, seats), b = botAt(s, seat), l = any(s, arr(b.lines).filter(x => x.id !== s.bot.last)); if (l) { s.bot.last = l.id; all(c, { t: 'said', seat, line: l.id, src: 'BOTS', sim: true, bot: b.id }); } }
  botClock(c, t);                                                        // after a sleep: one line, not one per missed minute
}
