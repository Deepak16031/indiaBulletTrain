// Every number and switch of the game, and the variants made of them.

export const tick = 10;

const base = {
  tick,
  rounds: 3, // or a list of variants, one per round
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
  watch: true, // true: a watcher sees the hand in the same coach and step; 'guard': blocks the chain in the next step; 'all': sees every hand in the train
  errands: true, // 'person': the plate is for somebody, who eats and gets oily hands
  errandMin: 2, // a plate goes at least this many coaches away
  snackP: 0.33, // only without errands: hands are oily as often as with them
  vagueGuard: true, // told is only the front or rear half of the train
  fog: false,
  clear: false, // the screens of v2: countdown, who is where, a memory of the ride
  passLot: false, // once a game the puller may pass the lot on, before the ride
};

/** After the pilot: nobody ends the argument alone, and the plates are for people. See SWEEP.md. */
const v2 = {
  watch: 'guard',
  errands: 'person',
  oilSteps: 1, // only who ate in the last step
  clear: true,
  passLot: true,
  // caught: the puller loses the chillar of the round and pays this. oneChai: at most one for the wrongly blamed.
  points: { deliver: 1, right: 5, wrong: -2, away: 15, onTime: 2, caught: -10, oneChai: true },
};

const candidate = (expect, params) => ({ mutant: false, expect, params });
const mutant = (expect, params) => ({ mutant: true, expect, params });
/** Two rules in one game: one round each, for a comparison by the same players. */
const pair = (rounds, isMutant, expect) => ({ mutant: isMutant, expect, params: { rounds } });

const all = {
  baseline: candidate('the puller sweats, the others argue about who was where, nobody waits', base),
  'no-watch': candidate('simpler; the puller feels safer in company', { watch: false }),
  'exact-guard': candidate('sharper alibis, but the puller is found too easily', { vagueGuard: false }),
  'm-no-errand': mutant('passengers are bored until the train stops', { errands: false, watch: false }),
  'm-red-hands': mutant('the puller feels doomed: one look at the hands settles it', { oilSteps: 0 }),
  'm-fog': mutant('confusion: the clues contradict what people saw themselves', { fog: true }),
  'm-free-finger': mutant('pointing means less; nobody hesitates', { points: { ...base.points, wrong: 0 } }),

  v2: candidate('the ride is a chase after people, and every stop is argued to the end', v2),
  'v2-m-idle': mutant('everybody is bored on the ride: there is nothing to choose', { ...v2, errands: false, watch: false, snackP: 0.53 }),
  'v2-m-eye': mutant('the puller feels doomed: one watcher anywhere sees everything', { ...v2, watch: 'all' }),

  'p-v2-base': pair(['v2', 'baseline'], false, 'round 1 is better: fairer to the puller, a livelier ride'),
  'p-base-v2': pair(['baseline', 'v2'], false, 'round 2 is better: fairer to the puller, a livelier ride'),
  'p-v2-idle': pair(['v2', 'v2-m-idle'], true, 'round 1 is better: in the other one the ride is only waiting'),
  'p-idle-v2': pair(['v2-m-idle', 'v2'], true, 'round 2 is better: in the other one the ride is only waiting'),
  'p-v2-eye': pair(['v2', 'v2-m-eye'], true, 'round 1 is better: in the other one a watcher sees everything'),
  'p-eye-v2': pair(['v2-m-eye', 'v2'], true, 'round 2 is better: in the other one a watcher sees everything'),
};

/** Every variant's parameters say whose they are: `rules` is for the log only, never for a screen. */
export const variants = Object.fromEntries(Object.entries(all).map(([rules, variant]) => [rules, { ...variant, params: { ...variant.params, rules } }]));

/** The parameters of every round of a game. */
export function roundsOf(params) {
  if (!Array.isArray(params.rounds)) return Array.from({ length: params.rounds }, () => params);
  return params.rounds.map((name) => ({ ...base, ...variants[name].params, rounds: params.rounds.length }));
}
