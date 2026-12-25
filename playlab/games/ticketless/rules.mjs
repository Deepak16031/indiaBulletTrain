// Ticketless: one TT hunts the riders without a ticket ("W.T.") through a train.
// Hiccups give them away, stamps save them, friends can pass them a ticket.
//
//   content.mjs  words          state.mjs    questions about the state
//   round.mjs    the rules      screens.mjs  what each player sees
//   bots.mjs     policies       measure.mjs  tags, metrics, intents
import { humansOf } from './state.mjs';

export { setup, step } from './round.mjs';
export { view } from './screens.mjs';
export { bots } from './bots.mjs';
export { tags, metrics, intents } from './measure.mjs';
export { secrets } from './state.mjs';
export { hear, spectate } from './screens.mjs';

export const name = 'ticketless';
export const tick = 10;
export const players = { min: 1, max: 8 };

/** The spec's `base`. The lab insists on the name "baseline". Tables go by number of riders. */
const base = {
  tick,
  rounds: 2,
  steps: 10,
  minRiders: 4,
  coaches: { 4: 3, 5: 3, 6: 3, 7: 3 },
  wt: { 4: 2, 5: 2, 6: 3, 7: 3 },
  checks: { 4: 3, 5: 4, 6: 5, 7: 5 },
  hicEvery: 2,
  stampsToSafe: 3,
  wrongFreeze: 1,
  points: { catch: 20, wrong: -2, stamp: 2, safe: 10, survive: 10, hero: 5, nobodyCaught: 5, samosa: 5, team: 0, allCaught: 0 },
  // The second pass: who hiccups when, and what limits a bluff.
  hicMode: 'clock', // 'clock': every hicEvery steps, told ahead; 'random': with chance hicP each step, not told
  hicP: null,
  fakes: null, // fake hiccups per Pakka and round; null = no limit
  passes: null, // tickets a rider may give away per round; null = no limit
  whistle: 0, // whistles per TT and round
  tts: 1, // caps when 6 or more humans play
  simPolicy: 'watcher+sly',
  // Switches of the variants.
  hiccups: true,
  pass: true,
  ownTicket: true, // riders are told whether they have a ticket
  freeSpeech: true,
  sitOut: false,
  ttBlind: false,
  randomStart: false,
  xray: false,
  heroNeedsCheck: false,
};

/** The second pass: watching beats guessing. See SWEEP.md. */
const v2 = {
  hicMode: 'random',
  hicP: 0.6,
  fakes: 1,
  whistle: 2,
  passes: 0,
  wrongFreeze: 0,
  checks: { 4: 2, 5: 2, 6: 3, 7: 3 },
  heroNeedsCheck: true, // matters only in v2-pass
  // team: for every rider when somebody without a ticket gets away. It replaces the
  // personal points for getting away. allCaught: for the TT.
  points: { ...base.points, catch: 10, allCaught: 5, team: 10, safe: 0, survive: 0, nobodyCaught: 0 },
  simPolicy: 'watcher2+sly2',
};

const candidate = (expect, params) => ({ mutant: false, expect, params });
const mutant = (expect, params) => ({ mutant: true, expect, params });

export const variants = {
  baseline: candidate('close shaves, laughs at excuses, nobody waits', base),
  forehead: candidate('riders talk more, because only the others know their ticket', { ownTicket: false, hiccups: false, pass: false }),
  'no-pass': candidate('simpler, but less warmth between riders', { pass: false }),
  strangers: candidate('still fun without free speech', { freeSpeech: false }),
  base2: candidate('passing a ticket is a rescue, not a way to earn', { heroNeedsCheck: true }),
  'm-sitout': mutant('the caught are bored and left out until the round ends', { sitOut: true }),
  'm-blind-tt': mutant('the TT is bored and confused: nothing to go by', { ttBlind: true }),
  'm-big-train': mutant('empty coaches, few meetings, boredom', { coaches: { 4: 8, 5: 8, 6: 8, 7: 8 }, randomStart: true }),
  'm-xray': mutant('no doubt and no bluff: the TT simply collects people', { xray: true }),
  'm-slow-hic': mutant("the TT's evidence is thinner; TT guesses more", { hicEvery: 2 * base.hicEvery }),

  v2: candidate('the TT feels clever, the ticketless feel hunted but not doomed', v2),
  'v2-pass': candidate('more warmth between riders, less certainty for the TT', { ...v2, passes: 1 }),
  'v2-forehead': candidate('riders talk more, because only the others know their ticket', { ...v2, ownTicket: false, hiccups: false }),
  'v2-strangers': candidate('still fun without free speech', { ...v2, freeSpeech: false }),
  'v2-m-sitout': mutant('the caught are bored and left out until the round ends', { ...v2, sitOut: true }),
  'v2-m-blind-tt': mutant('the TT is bored and confused: nothing to go by', { ...v2, ttBlind: true }),
  'v2-m-big-train': mutant('empty coaches, few meetings, boredom', { ...v2, coaches: { 4: 8, 5: 8, 6: 8, 7: 8 }, randomStart: true }),
  'v2-m-xray': mutant('no doubt and no bluff: the TT simply collects people', { ...v2, xray: true }),
  'v2-m-slow-hic': mutant("the TT's evidence is thinner; TT guesses more", { ...v2, hicP: v2.hicP / 2 }),
};

export const over = (state) => state.phase === 'over';

export function result(state) {
  const points = Object.fromEntries(humansOf(state).map((p) => [p.name, p.total]));
  const best = Math.max(...Object.values(points));
  return { points, winners: Object.keys(points).filter((n) => points[n] === best) };
}
