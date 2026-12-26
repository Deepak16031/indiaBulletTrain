// Ticketless, the hiccup game of the party train: everything that its parts agree on. Pure, no DOM: the engine, the server, the browser and node read it.
//   ticketless-rules.js   the rules, run by engine.js (server or solo coach)          ticketless.js   what a player sees and presses
//   import { reduce, legAt, STAMPS, ... } from './ticketless-shared.js';
//
// One TT hunts the riders without a ticket ("W.T.") through three coaches. The W.T. hiccup; a ticket holder can fake it ONCE. Stamps in all three coaches save a W.T.
// Seats are the engine's (1..8), coaches those of coaches.js (3 Games room, 4 Adda, 5 Dining car), times epoch seconds by the engine's clock (S.now()).
// Gate g is the door between coach g and g + 1: 2 and 5 are the outer doors of the play area, 3 and 4 the inner ones. x, z are metres of the whole train, as in `mv`.
//
// ===================================================================================================== browser -> engine      { t: 'tl', do, ... }
//   start                    anybody, when no round is open (`tl` null). Private and solo coaches only
//   join     on: bool        anybody, in 'join' (the card "Ticketless starts. Join?") or 'sum' (into the next round). No answer = not playing
//   again    on: bool        players, in 'sum'. The same as `join`; no answer until the end of 'sum' = leaves
//   quit                     players: out of the round and the match
//   hic                      ticket holder, uncaught: the one fake hiccup
//   stamp    coach: 3..5     rider, the caught too: has stood STAMP_SEC on that coach's machine. Once a coach and round, else `spent`. `far` only when they cannot have walked there since their page last said where they are
//   tip      seat            uncaught rider, once: point the TT at that rider
//   bolt                     uncaught rider, once
//   check    seat, d         TT: that rider is within CHECK_D on the TT's screen; d = the metres there. They count; without them the engine's estimate does. `early` while that rider bolts
//   off                      TT or the rider in the ring: they are more than BREAK_D apart. `far` while the engine is sure that they are not: the page asks again
//   whistle  coach: 3..5     TT, WHISTLES times: the coach the TT stands in
//   block    gate: 3 | 4     a rider who is caught (every BLOCK_GAP s) or has a ticket, the safe ones too (every BLOCK_GAP_TICKET s: their job): `you.blockAt` says when. A door of the coach they stand in
//   excuse   pick: id        caught rider: one of you.excuses.ids, before you.excuses.until (else the first one is taken)
//   pass     seat, d         uncaught ticket holder (not one who earned it with stamps), once: that rider without a ticket, within PASS_D, gets the ticket; d as in `check`. `busy` while the TT checks that rider: too late
//   Kept for later, answered `what` now: call { line } (the one-tap lines)
//
// ===================================================================================================== the public body      welcome.tl, open.tl, play.tl, sum.tl
// null: no round. Else the same for everybody aboard, spectators and TT included:
//   { id,                    counts the rounds of this coach
//     ph,                    'join' | 'play' | 'sum'
//     n, of,                 round n of a match of `of`. `of` may still change when people come or go
//     by,                    seat of the starter
//     in: [seat],            people: in 'join' who has joined, in 'play' the players, in 'sum' who is in for the next round
//     at, until,             this phase. 'play': no check before at + HOLD. 'join' and 'sum' end sooner when everybody has answered
//     tt,                    seat of the TT; null in 'join'. Find out whether it is simulated in the coach's seats
//     riders: [{ seat, sim?: true, caught?: true, out?: true, excuse?: id }],   [] in 'join'. out: left the round
//     legs: { [seat]: leg }, where simulated players go. leg = { x0, z0, x, z, v, at, to }: from, target, m/s, start, arrival (with 10% for the furniture); legAt() below.
//                            At the start of 'play' from = target: walk the figure there from wherever it is
//     ring: null | { seat, until },          a check is closing on that rider
//     shut: null | { coach, until },         the whistle: both doors of that coach are shut for every player, bolting or not
//     block: { [gate]: { seat | null, until } },    doors that are shut for the TT only, and who holds them. null: somebody who is not caught. They have a ticket, so nobody is told who it is
//     bolts: { [seat]: until },              who runs at double speed
//     sum?: summary }        only in 'sum'
// shut, block and bolts may be over: compare `until` with the clock.
//   summary = { why: 'caught' | 'safe' | 'none' | 'checks' | 'time' | 'left',      nobody is left to hunt: all caught | all safe with three stamps | some caught, the others safe. Or: the TT has no wrong check left | time is up | too few are left
//     by: null | { seat, how: 'caught' | 'stamps' | 'pass' | 'left' },      for 'caught', 'safe', 'none' (and 'left'): the last one, and how: caught | the third stamp | gave the ticket away with three stamps, and was safe at once | went
//     check: null | { seat, result: 'caught' | 'valid' | 'off', ago },      the last check of the round, and how many seconds before its end it was decided. Its own event (caught and excuse, valid, off) always comes before `sum`
//     fates: [{ seat, fate: 'caught' | 'safe' | 'free' | 'left' | 'given', stamps: n, bolt: bool }],     whoever was without a ticket. safe: 3 stamps. free: never caught. given: got one from a friend
//     passes: [{ from, to }],                tickets that changed hands
//     tips: [{ from, to, kind: 'informer' | 'decoy' | 'none', end, secs }],    informer: `to` was caught after it, however long that took. decoy: `to` had a ticket then, and was not caught. none: `to` had no ticket then, and was not caught
//                            end, what became of `to`: 'caught' (secs after the tip, else null) | 'safe' (three stamps) | 'given' (a friend gave them a ticket after the tip) | 'ticket' (had one) | 'free' (never caught) | 'left'
//     excuses: [{ seat, pick }],
//     pay: [{ seat, parts: { stamp?, team?, samosa?, catch?, all?, wrong? }, total }],         everybody, simulated ones too. total: what the wallet really changed by
//     totals: [{ seat, total }],             people only: the match so far, best first
//     next: seat | null,                     who should wear the cap next; null: a simulated TT, or nobody (last)
//     last: bool,                            the match is over; `again` starts another
//     stats: { secs, riders, sims, wt, catches, wrong, checks, off, far, hics, fakes, stamps, safe, bolts, whistles, blocks, held (doors of people that held the TT up), tips, passes, left } }   numbers, for the browser's own history
//
// ===================================================================================================== engine -> browsers      { t: 'tl', ev, ... }
// ---- to everybody
//   open | play | sum  { tl: public body }         a phase begins; `play` is followed by each player's `you`
//   in       { in: [seat] }                        somebody has joined, is in again, or not
//   over     {}                                    no round any more (after 'sum', or nobody is left)
//   left     { seat }                              that player is out of the round
//   tt       { tt: seat }                          the TT has left: a simulated passenger wears the cap now
//   hic      { seat }                              exactly these keys, real or fake
//   go       { seat, x0, z0, x, z, v, at, to }     a simulated player walks: a leg
//   ring     { seat, until }                       "Ticket dikhaiye!"      then one of:
//     off    { seat, why: 'ran' | 'bolt' | 'door' | 'left' }     no check was spent. ran: out of reach. door: out of reach, and a door between them is shut for the TT. Says nothing about tickets: simulated riders do each of them as often with one as without
//     valid  { seat }                              one check spent. "Valid ticket. Happy journey."
//     caught { seat, line }                        line: a caught line id
//   excuse   { seat, pick }
//   bolt     { seat, until }
//   whistle  { coach, until }
//   block    { seat | null, gate, until }          null: a rider who is not caught (see above). They themselves get the same once more with their own seat
// ---- to the riders of the round, never to the TT or to spectators
//   stamp    { seat, coach }                       THUNK
// ---- to everybody who is in that coach, and to the TT wherever they are
//   pass     { coach }                             a ticket changed hands there. Who gave and who got it: only the riders can see it in their `you`, all others in the summary
// ---- to one player
//   you      { you }                               always whole, replaces the old one. null: not a player any more
//     rider: { role: 'rider', ticket: bool | null (FOREHEAD), safe: bool, wt: [seat], fakes: n, stamps: [coach], last: coach | null, tip: bool, bolt: bool, pass: bool, caught: bool,
//              blockAt: sec | null, excuses: null | { ids: [id, id, id], until } }
//            safe: earned the ticket with stamps ("Bach gaye!"), no fake then. wt: who has no ticket now and is not caught, yourself included. stamps: the coaches stamped this round; they stay with the person when a ticket changes hands. last: the latest of them.
//            tip, bolt, pass: still to be used. blockAt: riders who are caught or have a ticket, the next block is possible from then on; null: may not block
//     tt:    { role: 'tt', checks: n (only a check that finds a ticket is spent), whistles: n, tips: [{ coach: 3..5 | null, seat }] }      what is left; tips never say from whom
//   paid     { seat, n }                           to who tipped: that rider has been caught. n chillar, paid at 'sum'
//   tipped   { seat, heard: true }             to who tipped, at once: the TT has it
//   tipend   { seat, end }                     to who tipped somebody without a ticket: that rider got away in the meantime. end: 'safe' (three stamps) | 'given' (a friend's ticket) | 'left'. A catch is `paid`; whoever is neither by the end is in sum.tips[]
//   blocked  { gate, held: 0 | 1, tt: bool }   to who held that door, when it opens again (or right before `sum`): the TT was held up there, or nobody came. held: how many were, only the TT can be
//   flash    { coach }                             to the TT: somebody stamped in that coach. Flash it for FLASH s
// ---- other messages
//   wallet   why 'ticketless': once a round, at 'sum'. The +2 of a stamp is a promise until then
//   err      { t: 'err', code }: the codes of ERRORS below
//
// ===================================================================================================== names the other parts give (they are made in their own files)
// lounge.js, cars.js    coach.limit = null | { lo: 3, hi: 5, shut: gate => bool, refuse(gate) {} }     your own figure stays inside; refuse(): it has met a shut door
//                       coach.act('hic', seat)        a hop of 0.55 s, also seated or walking
//                       coach.fast(seat, sec)         double speed for so long
//                       coach.send(seat, x, z, v)     that figure walks to x, z at v m/s, round the furniture. More than 6 m late at leg.to: put it there
// trainplan.js          plan.hush(on)                 no friends and no simulated passengers on the plan          plan.flash(i, ms)   data-flash on the cell of coach i
// audio.js              play(kind, vol = 1)           new kinds: 'hiccup' 'whistle' 'thunk' 'caught'
// coaches.js            track(prev | null, mv, now) -> track      spotAt(track, now) -> { x, z }     where a rider probably is: moves towards the last target of `mv` at walk or run speed
// the hosts             apply(state, ev, now, pl)     pl = { [pid]: { x, z, slack, tx, tz, sure } } (coaches.js placeAt()) while state.tl is there; no pl: distances are not checked; a pid without a place is too far for a check, a stamp, a pass and an `off` of its own, but others may still check it. The page's word goes before the estimate: a `d` within reach is enough for a check or a pass
// session.js            S.state.tl = the public body plus `you`, kept with reduce(); the messages are heard as S.on('tl', m => ...)
// ticketless.js         makeTicketless({ session, coach: () => coach, host, stage, nameOf }) -> { banner, pad, tags, play, panel, busy, tap(seat) -> bool, update(dt) }
//
// ===================================================================================================== TICKETLESS: the ids that content.js has words for
//   excuses     chai pant mummy drop phone platform asleep waitlist goat yesterday cousin bas
//   caughtLines story face
//   calls       notme thatone help ttaagaya                                                        (kept for later)
//   hints       tt: wrong whistle nextdoor flash          rider: bolt fake stamp pass          caught: block
//   errors      playing few late far early spent phase shared
// The words are those of playlab/games/ticketless/content.mjs and screens.mjs, in the same order.

import { HOME, PITCH, zOf, coachOf } from './coaches.js';

// ----------------------------------------------------------------------------------------------------- switches
export const PASS = true, FOREHEAD = false, TEAM_BONUS = true;
// ----------------------------------------------------------------------------------------------------- numbers to tune: seconds
export const JOIN = 8, ROUND = 100, SUM = 30, HOLD = 10;            // the card; a round at most; the summary; no check so long at the start
export const HIC_MIN = 6, HIC_MEAN = 14, HIC_MAX = 34, HIC_FIRST = 10, HIC_HUSH = [14, 20]; // between two hiccups of a W.T.; none before that in a round; none so long after a catch
export const RING = 1.2, RING_LAG = .25;                            // a check closes; what the engine waits longer for an `off` on its way
export const STAMP_SEC = 3, STAMP_GAP = 4, FLASH = 3;               // to stand on the machine; between two stamps of one rider; on the TT's plan
export const BOLT = 3, SHUT = 6, BLOCK = 3, BLOCK_GAP = 10, BLOCK_GAP_TICKET = 5 /* the caught; who is safe or has a ticket */, EXCUSE = 4, AWAY = 10, AWAY_PLAY = 20 /* a page that is gone, in the summary and in a round: loading it again takes a phone more than ten seconds */, CALL_GAP = 3;
export const GIVER_HIC = [6, 14];                                   // who has given the ticket away starts to hiccup
export const LATE = 130;                                            // no start so shortly before the arrival
// ----------------------------------------------------------------------------------------------------- metres
export const CHECK_D = 2.5, BREAK_D = 3.5, CHECK_FAR = 6, OFF_NEAR = 2.5; // on the TT's screen; there the ring breaks; the engine's own estimate: no check beyond without a `d`, no `off` within while both places are sure
export const PASS_D = 2;                                            // on the giver's screen
export const STAMP_R = .7, STAMP_FAR = 4;                           // the ring on the floor; the engine's estimate
export const WALK = 1.75, RUN = 3.2, BOLT_X = 2, DETOUR = 1.1;      // m/s, as in lounge.js; a bolt; furniture in the way
// ----------------------------------------------------------------------------------------------------- counts and chillar
export const FAKES = 1, WHISTLES = 2, STAMPS_SAFE = 3, EXCUSE_CHOICES = 3, MIN_RIDERS = 4, FEWEST = 2;
const WTS = { 2: 1, 3: 1, 4: 2, 5: 2, 6: 3, 7: 3 }, CHECKS = { 2: 1, 3: 2, 4: 2, 5: 2, 6: 3, 7: 3 }, many = n => Math.max(FEWEST, Math.min(7, n));
export const wtOf = riders => WTS[many(riders)], checksOf = riders => CHECKS[many(riders)];
export const PAY = { stamp: 2, team: 10, samosa: 5, catch: 10, all: 5, wrong: -2 };
// ----------------------------------------------------------------------------------------------------- places
export const LO = 3, HI = 5, GATES = [3, 4], OUTER = [2, 5];
export const gateZ = g => zOf(g) - PITCH / 2;
const at = (coach, x, lz) => ({ coach, x, lz, z: zOf(coach) + lz }); // lz: from the middle of its own coach, z: of the whole train
export const STAMPS = { 3: at(3, -1.95, 3.9), 4: at(4, -1.9, 8.15), 5: at(5, -1.95, -1.7) }; // the stamping machines
export const SPOTS = { // where simulated players stand about: clear of the furniture
  3: [at(3, 0, 9.5), at(3, -.6, 4.7), at(3, .2, .3), at(3, -.4, -4.2), at(3, .3, -8.2)],
  4: [at(4, -.6, 9.8), at(4, 0, 5.2), at(4, -.2, 2.2), at(4, .5, -2.4), at(4, 0, -6.3), at(4, -.3, -10)],
  5: [at(5, 0, 9.8), at(5, -1.65, 5), at(5, .2, .6), at(5, -.5, -3), at(5, -.4, -8.8)],
};
export const START = SPOTS[HOME]; // everybody begins in the Adda
// ----------------------------------------------------------------------------------------------------- ids
export const EXCUSES = ['chai', 'pant', 'mummy', 'drop', 'phone', 'platform', 'asleep', 'waitlist', 'goat', 'yesterday', 'cousin', 'bas'];
export const CAUGHT_LINES = ['story', 'face'], CALLS = ['notme', 'thatone', 'help', 'ttaagaya'];
export const HINTS = { tt: ['wrong', 'whistle', 'nextdoor', 'flash'], rider: ['bolt', 'fake', 'stamp', 'pass'], caught: ['block'] };
// playing: not while you play (hand, accept) or a round is open (start) · few: under 2 riders · late: the train arrives soon · far: too far away · early: no check in the first HOLD s, no stamp or block so soon ·
// spent: used up, or a machine that has your stamp already · phase: not now, not in your role or state · shared: only in a private or solo coach · shut: a check through a door that is shut for the TT. The engine's own codes for the rest: busy (a ring is open) seat pick what slow ended
export const ERRORS = ['playing', 'few', 'late', 'far', 'early', 'spent', 'phase', 'shared', 'shut'];

// ----------------------------------------------------------------------------------------------------- helpers
export const playCoach = z => Math.max(LO, Math.min(HI, coachOf(z)));
// Where somebody on a leg is at time t.
export function legAt(l, t) { const k = l.to > l.at ? Math.max(0, Math.min(1, (t - l.at) / (l.to - l.at))) : 1; return { x: l.x0 + (l.x - l.x0) * k, z: l.z0 + (l.z - l.z0) * k }; }

// The browser's copy of the round: `tl` is welcome.tl (null, or the public body plus `you`), m a message { t: 'tl', ev, ... }. Returns the new copy and changes neither.
// Things that only happen (hic, stamp, flash, and whatever a newer engine may say) leave it as it is: listen for those.
export function reduce(tl, m) {
  if (!m || m.t !== 'tl') return tl;
  if (m.ev === 'open' || m.ev === 'play') return { ...m.tl, you: null };
  if (m.ev === 'sum') return { ...m.tl, you: tl && tl.id === m.tl.id ? tl.you : null };
  if (m.ev === 'over') return null;
  if (!tl) return tl;
  const rider = (seat, more) => tl.riders.map(r => r.seat === seat ? { ...r, ...more } : r), free = seat => tl.ring && tl.ring.seat === seat ? null : tl.ring, without = (o, k) => { const { [k]: _, ...rest } = o; return rest; };
  switch (m.ev) {
    case 'in': return { ...tl, in: m.in };
    case 'you': return { ...tl, you: m.you };
    case 'left': return { ...tl, in: tl.in.filter(s => s !== m.seat), riders: rider(m.seat, { out: true }), ring: free(m.seat), legs: without(tl.legs, m.seat), bolts: without(tl.bolts, m.seat) };
    case 'tt': return { ...tl, tt: m.tt, ring: null };
    case 'go': { const { t, ev, seat, ...leg } = m; return { ...tl, legs: { ...tl.legs, [seat]: leg } }; }
    case 'ring': return { ...tl, ring: { seat: m.seat, until: m.until } };
    case 'off': case 'valid': return { ...tl, ring: free(m.seat) };
    case 'caught': return { ...tl, ring: free(m.seat), riders: rider(m.seat, { caught: true }) };
    case 'excuse': return { ...tl, riders: rider(m.seat, { excuse: m.pick }) };
    case 'bolt': return { ...tl, bolts: { ...tl.bolts, [m.seat]: m.until } };
    case 'whistle': return { ...tl, shut: { coach: m.coach, until: m.until } };
    case 'block': return { ...tl, block: { ...tl.block, [m.gate]: { seat: m.seat, until: m.until } } };
    default: return tl;
  }
}
