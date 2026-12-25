// Every number and switch of the game, and the variants made of them.

export const tick = 10;
const MOST_ROUNDS = 5;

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

/** After the second pilot: every friend pulls once, the ride is short and about people, and the coach of the pull is known there. */
const v3 = {
  ride: 'share', // share plates with people, or walk; no errands, no chain duty
  turns: 'once', // every human pulls once, no sim does
  oilStays: true, // who ate has oily hands until the stop
  secretAway: true, // who got away is told only at the end of the game, else the last rounds would be known by counting
  tellCoach: true, // people in the coach of the pull learn that it was there; the others only the half
  stableRow: true,
  coaches: 4,
  rideSteps: 4,
  pullFrom: 1,
  askSteps: 3,
  speakerSteps: 0,
  errands: false,
  watch: false,
  snackP: 0,
  clear: true,
  swear: true, // two who had just picked each other when the chain was pulled know that it was neither
  net: 'strict', // caught only with more fingers than anybody else
  passLot: true, // swaps the turn with a later one
  points: { friend: 2, sim: 1, right: 5, wrong: -2, away: 15, onTime: 2, caught: -5, oneChai: true },
};

/** After the third pilot: anybody can be the puller again, the truth comes after every round, and a plate always works. */
const v4 = {
  ...v3,
  ride: 'plates', // who offers a plate eats it with the other one, whatever that one does
  turns: 'lot', // a human, drawn afresh in every round; the lot is halved for who has pulled
  simLot: 0,
  secretAway: false,
  startTogether: true, // in the first two coaches
  coaches: 3,
  swear: false,
};

/** After the fourth pilot: no hands and no oil. The one plate of a coach is an alibi for two; point when you are sure. */
const v5 = {
  ...v4,
  ride: 'one plate',
  onePlate: true, // per coach and step; false: any number, which leaves the puller no other suspect
  coaches: 2,
  oneGroup: 4, // so many friends at most start in the same coach
  firstCoach: 5, // sims fill that coach up to so many people
  simGrab: 1, // how often a sim reaches for the plate: always
  oilStays: false,
  rideSteps: 5,
  pointEarly: true,
  minRounds: 5,
  lotAfter: { 3: 2 / 3, 4: 1 / 2, more: 1 / 4 }, // of whoever has pulled; and never twice running, except among three
  points: { plate: 1, right: 5, wrong: -2, away: 15, onTime: 2, caught: -5, oneChai: true },
};

/** The last one: v4 without hands, a plate that proves nothing, a short ride, and the end of v5. */
const v6 = {
  ...v4,
  ride: 'free plates',
  oilStays: false,
  rideSteps: 3,
  pullFrom: 0,
  pointEarly: true,
  oneMore: true, // as many rounds as humans and one more, at most 5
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

  v3: candidate('friends eat together, one of them pulls the chain, and everybody shouts at a friend', v3),
  'v3-m-idle': mutant('everybody is bored on the ride: there is only waiting', { ...v3, idle: true, snackP: 0.35 }),
  'v3-m-oil': mutant('the puller feels doomed: one look at the hands settles it', { ...v3, oilTells: true }),

  v4: candidate('everybody eats together, anybody can be the puller again, and the truth is told after the shouting', v4),
  'v4-m-idle': mutant('everybody is bored on the ride: there is only waiting', { ...v4, idle: true, snackP: 0.35 }),
  'v4-m-oil': mutant('the puller feels doomed: one look at the hands settles it', { ...v4, oilTells: true }),

  v6: candidate('a short ride, the puller always has a lie, and everybody shouts until all have pointed', v6),
  'p-v6-v4': pair(['v6', 'v4'], false, 'round 1 is better: shorter, no hands, a plate that promises nothing'),
  'p-v4-v6': pair(['v4', 'v6'], false, 'round 2 is better: shorter, no hands, a plate that promises nothing'),

  v5: candidate('everybody fights for the plate, a solved round is over at once, and points explain themselves', v5),
  'v5-m-idle': mutant('everybody is bored on the ride: there is only waiting', { ...v5, idle: true }),
  'v5-m-plates': mutant('the puller feels doomed: everybody else has an alibi', { ...v5, onePlate: false }),
  'p-v5-idle': pair(['v5', 'v5-m-idle'], true, 'round 1 is better: in the other one the ride is only waiting'),
  'p-idle-v5': pair(['v5-m-idle', 'v5'], true, 'round 2 is better: in the other one the ride is only waiting'),
  'p-v5-plates': pair(['v5', 'v5-m-plates'], true, 'round 1 is better: in the other one all but the puller have an alibi'),
  'p-plates-v5': pair(['v5-m-plates', 'v5'], true, 'round 2 is better: in the other one all but the puller have an alibi'),
  'p-v5-v4': pair(['v5', 'v4'], false, 'round 1 is better: a plate is an alibi, fewer words, no waiting'),
  'p-v4-v5': pair(['v4', 'v5'], false, 'round 2 is better: a plate is an alibi, fewer words, no waiting'),

  'p-v4-v3': pair(['v4', 'v3'], false, 'round 1 is better: sharing works, and the truth comes at once'),
  'p-v3-v4': pair(['v3', 'v4'], false, 'round 2 is better: sharing works, and the truth comes at once'),
  'p-v4-idle': pair(['v4', 'v4-m-idle'], true, 'round 1 is better: in the other one the ride is only waiting'),
  'p-idle-v4': pair(['v4-m-idle', 'v4'], true, 'round 2 is better: in the other one the ride is only waiting'),
  'p-v4-oil': pair(['v4', 'v4-m-oil'], true, 'round 1 is better: in the other one the hands give the puller away'),
  'p-oil-v4': pair(['v4-m-oil', 'v4'], true, 'round 2 is better: in the other one the hands give the puller away'),
  'p-v3-v2': pair(['v3', 'v2'], false, 'round 1 is better: a choice of people on the ride, clues to argue with'),
  'p-v2-v3': pair(['v2', 'v3'], false, 'round 2 is better: a choice of people on the ride, clues to argue with'),
  'p-v3-idle': pair(['v3', 'v3-m-idle'], true, 'round 1 is better: in the other one the ride is only waiting'),
  'p-idle-v3': pair(['v3-m-idle', 'v3'], true, 'round 2 is better: in the other one the ride is only waiting'),
  'p-v3-oil': pair(['v3', 'v3-m-oil'], true, 'round 1 is better: in the other one the hands give the puller away'),
  'p-oil-v3': pair(['v3-m-oil', 'v3'], true, 'round 2 is better: in the other one the hands give the puller away'),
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
export function roundsOf(params, humans) {
  // v3: as many rounds as humans, so that everybody pulls once.
  if (params.turns) {
    const rounds = humans === 1 ? 3 : params.minRounds ? Math.min(humans * 2, params.minRounds) : Math.min(humans + (params.oneMore ? 1 : 0), MOST_ROUNDS);
    return Array.from({ length: rounds }, () => ({ ...params, rounds }));
  }
  if (!Array.isArray(params.rounds)) return Array.from({ length: params.rounds }, () => params);
  // Next to a round of v3 the other one has a human puller too, and says so.
  const friends = humans > 1 && params.rounds.some((name) => variants[name].params.turns) ? { friendsPull: true, simLot: 0 } : {};
  return params.rounds.map((name) => ({ ...base, ...variants[name].params, rounds: params.rounds.length, ...friends }));
}
