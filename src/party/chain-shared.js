// Chain pulling, the second game of the party train: everything that its parts agree on. Pure, no DOM: the engine, the server, the browser and node read it.
//   chain-rules.js   the rules, run by engine.js (server or solo coach)          chain.js   what a player sees and presses
//   import { reduce, CHAINS, ... } from './chain-shared.js';
//
// One traveller secretly pulls the emergency chain, the train stops, and the others work out who it was. The design with its pilots: playlab/games/chain/SPEC.md (version 6).
// Seats, coaches, times and places are those of Ticketless (ticketless-shared.js). Never both games at once: `start` of the one says `playing` while the other is open.
//
// ===================================================================================================== browser -> engine      { t: 'cp', do, ... }
//   start                    anybody, when no game is open. Private and solo coaches only
//   join | again  on: bool   as in Ticketless: the card, and the way into the next round          quit   out of the round and the match
//   pull     coach: 3..5     the puller, in 'ride' from at + CALM on: has held the handle of that coach for PULL s. `far` only when they cannot be there
//   pass                     the puller, before the pull, once a match and only among friends: "Not me, please". Somebody else is drawn
//   say      seat, kind      players in 'stop' after the hush: 'vouch' (not that one) | 'blame' (it was that one). SAYS a round. Lies are allowed
//   point    seat | 0        players in 'stop' after the hush, once: the finger, kept secret till the end. 0: at nobody
//
// ===================================================================================================== the public body      welcome.cp, open.cp, ride.cp, stop.cp, sum.cp
//   { id, ph: 'join' | 'ride' | 'stop' | 'sum', n, of, by, in: [seat], at, until,      as in Ticketless. 'stop' begins with the pull: HUSH s nobody can speak, then at most TALK s
//     players: [{ seat, sim?: true, out?: true }],      [] in 'join'
//     legs: { [seat]: leg },                            where simulated players go; all stand still from the pull on
//     says: [{ from, to, kind }], pointed: [seat],      what has been said; who has pointed (not at whom)
//     hat: seat | null,                                 a caught puller wears it till the end of the next round
//     sum?: summary }
//   Nothing in it tells who pulls, or in which coach the chain was pulled: that is in each player's own `you`.
//   summary = { why: 'caught' | 'away' | 'ontime' (nobody pulled) | 'left' (the puller has gone before the pull),
//     puller: seat, coach: 3..5 | null, fingers: [{ from, to: seat | 0 }], line: ANNOUNCEMENTS id | null (caught: what they tell the whole train),
//     pay: [{ seat, parts: { right?, wrong?, away? }, total }], totals: [{ seat, total }],      people only. total: what the wallet really changed by
//     last: bool }
//   you = null | { role: 'puller' | 'rider', pass: bool, says: n (left), point: null (not yet) | seat | 0,
//     seen: null | { coach: 3..5, here: bool, mates: [seat] } }      from the pull on: your coach at that moment, whether it was pulled there, and who was there with you
//
// ===================================================================================================== engine -> browsers      { t: 'cp', ev, ... }
//   open | ride | stop | sum { cp: body }      in { in }      over {}      left { seat }      go { seat, ...leg }      say { from, to, kind }      pointed { seat }          to everybody
//   you { you }                                                                                                                                              to one player
//   wallet   why 'chain', once a round at 'sum'          err { code }: ERRORS
import { zOf } from './coaches.js';
import { LO, HI, SPOTS as FLOOR } from './ticketless-shared.js';
export { LO, HI, WALK, RUN, DETOUR, legAt, playCoach } from './ticketless-shared.js';

// ----------------------------------------------------------------------------------------------------- numbers to tune: seconds, metres, chillar
export const JOIN = 8, RIDE = 28, CALM = 6 /* no pull so soon: everybody finds their feet */, HUSH = 5, TALK = 40, SUM = 30, AWAY = 10, AWAY_PLAY = 20, LATE = 130;
export const PULL = 1.1, CHAIN_R = 1.5, CHAIN_FAR = 4; // s to hold the handle; from how far one reaches it; the engine's estimate
export const PAY = { right: 5, wrong: -2, away: 15 }, SAYS = 3, CREW = 6 /* with simulated players there are so many */, FEWEST = 4, LONE_ROUNDS = 3, MOST_ROUNDS = 5;
export const roundsOf = people => people < 2 ? LONE_ROUNDS : Math.min(MOST_ROUNDS, people + 1);
// ----------------------------------------------------------------------------------------------------- places: the handle hangs beside the aisle, in the middle of each coach
export const CHAINS = Object.fromEntries([[3, .78, .3], [4, .78, 2.2], [5, .78, .6]].map(([coach, x, lz]) => [coach, { coach, x, z: zOf(coach) + lz, sx: .15, sz: zOf(coach) + lz }])); // x, z: the handle. sx, sz: where one stands to pull it
export const SPOTS = FLOOR; // the third spot of a coach is under its chain: whoever stands there may only be standing there
// ----------------------------------------------------------------------------------------------------- ids that content.js has words for (CHAIN)
export const ANNOUNCEMENTS = ['samosa', 'regret', 'switch', 'stomach', 'towel', 'next', 'mummy'];
export const ERRORS = ['playing', 'few', 'late', 'far', 'early', 'spent', 'phase', 'shared'];

// The browser's copy of the round, as reduce() of Ticketless: a new copy, the old one stays as it was.
export function reduce(cp, m) {
  if (!m || m.t !== 'cp') return cp;
  if (m.ev === 'open' || m.ev === 'ride') return { ...m.cp, you: null };
  if (m.ev === 'stop' || m.ev === 'sum') return { ...m.cp, you: cp && cp.id === m.cp.id ? cp.you : null };
  if (m.ev === 'over') return null;
  if (!cp) return cp;
  switch (m.ev) {
    case 'in': return { ...cp, in: m.in };
    case 'you': return { ...cp, you: m.you };
    case 'left': { const { [m.seat]: _, ...legs } = cp.legs; return { ...cp, in: cp.in.filter(s => s !== m.seat), legs, players: cp.players.map(p => p.seat === m.seat ? { ...p, out: true } : p) }; }
    case 'go': { const { t, ev, seat, ...leg } = m; return { ...cp, legs: { ...cp.legs, [seat]: leg } }; }
    case 'say': return { ...cp, says: [...cp.says, { from: m.from, to: m.to, kind: m.kind }] };
    case 'pointed': return { ...cp, pointed: [...cp.pointed.filter(s => s !== m.seat), m.seat] };
    default: return cp;
  }
}
export const isCoach = i => Number.isInteger(i) && i >= LO && i <= HI;
