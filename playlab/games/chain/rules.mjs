// Chain pulling: one traveller secretly stops the train for a samosa, the
// others find out who it was by who was where, and by whose hands are oily.
//
//   content.mjs  words          state.mjs    questions about the state
//   round.mjs    the rules      screens.mjs  what each player sees
//   bots.mjs     policies       measure.mjs  tags, metrics, intents
import { humansOf } from './state.mjs';

export { setup, step } from './round.mjs';
export { view, spectate } from './screens.mjs';
export { bots } from './bots.mjs';
export { tags, metrics, intents } from './measure.mjs';

export const name = 'chain';
export const tick = 10;
export const players = { min: 1, max: 8 };

const base = {
  tick,
  rounds: 3,
  travellers: 8, // simulated passengers fill up
  coaches: 5,
  rideSteps: 6,
  pullFrom: 2, // the first step (counted from 0) in which the chain can be pulled
  askSteps: 2,
  speakerSteps: 2,
  oilSteps: 2, // so long are hands oily after a delivery; the puller's stay oily
  humanLot: 2,
  simLot: 1,
  points: { deliver: 2, right: 5, wrong: -2, away: 10, onTime: 2 },
  simPolicy: 'clue+careful',
  // Switches of the variants.
  watch: true,
  errands: true,
  errandMin: 2, // a plate goes at least this many coaches away
  snackP: 0.33, // only without errands: as often as people deliver in the baseline
  vagueGuard: true, // told is only the front or rear half of the train
  fog: false,
};

const candidate = (expect, params) => ({ mutant: false, expect, params });
const mutant = (expect, params) => ({ mutant: true, expect, params });

export const variants = {
  baseline: candidate('the puller sweats, the others argue about who was where, nobody waits', base),
  'no-watch': candidate('simpler; the puller feels safer in company', { watch: false }),
  'exact-guard': candidate('sharper alibis, but the puller is found too easily', { vagueGuard: false }),
  'm-no-errand': mutant('passengers are bored until the train stops', { errands: false, watch: false }),
  'm-red-hands': mutant('the puller feels doomed: one look at the hands settles it', { oilSteps: 0 }),
  'm-fog': mutant('confusion: the clues contradict what people saw themselves', { fog: true }),
  'm-free-finger': mutant('pointing means less; nobody hesitates', { points: { ...base.points, wrong: 0 } }),
};

export const over = (state) => state.phase === 'over';

export function result(state) {
  const points = Object.fromEntries(humansOf(state).map((p) => [p.name, p.total]));
  const best = Math.max(...Object.values(points));
  return { points, winners: Object.keys(points).filter((n) => points[n] === best) };
}
