// Every number and switch of the game, and the variants made of them.

export const tick = 10;

/** The spec's `base`. The lab insists on the name "baseline". Tables go by number of riders. */
const base = {
  tick,
  rounds: 2, // or a list of variants, one per round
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
  tunnels: false, // every second step is one: nobody can do anything
  cryptic: false, // codes instead of words
  sameTT: false, // the TT of round 1 stays the TT
  sameTickets: false, // every rider is dealt the same as in round 1
  passSign: false, // a pass is announced in its coach and to the TT, without names
  bolts: true,
  excuses: 3, // how many a caught rider can choose from
  // Faults with a source: see experiment/design/mutants-3.md.
  jolt: 0, // the chance, per person and step, to lose the move and land in another coach
  holdersSit: false, // ticket holders can only walk
  sealed: false, // what a check finds is told when the round ends
  startChillar: 0,
  loseAll: false, // the caught lose the chillar of the round
  designs: false, // a stamp needs a choice among 24 designs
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

/**
 * Two rules in one game, for a comparison by the same players from the same
 * side: -1 has the other rules in round 1, -2 has them in round 2.
 */
const pair = (rounds, mutant, expect) => ({ mutant, expect, params: { rounds, sameTT: true, sameTickets: true } });
const bothOrders = (name, other, mutant, expect) => ({
  [`p-${name}-1`]: pair([other, 'v2'], mutant, `round 2 is better: ${expect}`),
  [`p-${name}-2`]: pair(['v2', other], mutant, `round 1 is better: ${expect}`),
});

/** A documented fault, met by one seat. subtle: only some players should mind. */
const fault = (name, seat, expect, params, subtle = false) => ({ name, seat, expect, subtle, params });
const FAULTS = [
  fault('jolt', 'all', 'everybody feels that their choices do not count', { jolt: 0.5 }),
  fault('idle', 'ticket holders', 'ticket holders are bored: nothing they do matters', { holdersSit: true, fakes: 0 }),
  fault('hopeless', 'ticketless riders', 'the ticketless feel doomed from the start', {
    hicP: 1, stampsToSafe: 0, bolts: false, checks: { 4: 8, 5: 8, 6: 9, 7: 9 },
  }),
  fault('sealed', 'TT', 'the TT is unsatisfied: a check has no visible result', { sealed: true }),
  fault('fine', 'the caught', 'some of the caught are annoyed: what they had is taken away', { startChillar: 20, loseAll: true }, true),
  fault('options', 'riders', 'some riders are slowed down by choices that make no difference', { designs: true, excuses: 12 }, true),
];
const faultVariants = () => Object.fromEntries(FAULTS.flatMap(({ name, seat, expect, subtle, params }) => {
  const rules = `v2-m3-${name}`;
  const pairs = bothOrders(`m3-${name}`, rules, true, `in the other one ${expect}`);
  return [
    [rules, { ...mutant(expect, { ...v2, ...params }), seat, subtle }],
    ...Object.entries(pairs).map(([key, value]) => [key, { ...value, seat, subtle }]),
  ];
}));

const candidate = (expect, params) => ({ mutant: false, expect, params });
const mutant = (expect, params) => ({ mutant: true, expect, params });

const all = {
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
  'v2-pass2': candidate('ticket holders have something that matters, and the TT is not cheated', { ...v2, passes: 1, passSign: true }),
  'v2-forehead': candidate('riders talk more, because only the others know their ticket', { ...v2, ownTicket: false, hiccups: false }),
  'v2-strangers': candidate('still fun without free speech', { ...v2, freeSpeech: false }),
  'v2-m-sitout': mutant('the caught are bored and left out until the round ends', { ...v2, sitOut: true }),
  'v2-m-blind-tt': mutant('the TT is bored and confused: nothing to go by', { ...v2, ttBlind: true }),
  'v2-m-big-train': mutant('empty coaches, few meetings, boredom', { ...v2, coaches: { 4: 8, 5: 8, 6: 8, 7: 8 }, randomStart: true }),
  'v2-m-xray': mutant('no doubt and no bluff: the TT simply collects people', { ...v2, xray: true }),
  'v2-m-slow-hic': mutant("the TT's evidence is thinner; TT guesses more", { ...v2, hicP: v2.hicP / 2 }),
  'v2-m-wait': mutant('everybody is bored: half of the round is waiting', { ...v2, tunnels: true }),
  'v2-m-cryptic': mutant('everybody is confused: the screens explain nothing', { ...v2, cryptic: true }),

  'p-same': pair(['v2', 'v2'], false, 'no clear preference: both rounds have the same rules'),
  ...bothOrders('sitout', 'v2-m-sitout', true, 'in the other one the caught only wait'),
  ...bothOrders('wait', 'v2-m-wait', true, 'in the other one half of the time nobody can do anything'),
  ...bothOrders('cryptic', 'v2-m-cryptic', true, 'in the other one the screens explain nothing'),
  ...bothOrders('xray', 'v2-m-xray', true, 'in the other one the TT knows everybody without a ticket'),
  'p-pass-1': pair(['v2-pass', 'v2'], false, 'open: is round 1 warmer, because a ticket can be given away?'),
  'p-pass-2': pair(['v2', 'v2-pass'], false, 'open: is round 2 warmer, because a ticket can be given away?'),
  'p-pass2-1': pair(['v2-pass2', 'v2'], false, 'ticket holders prefer round 1, where they can give the ticket away'),
  'p-pass2-2': pair(['v2', 'v2-pass2'], false, 'ticket holders prefer round 2, where they can give the ticket away'),
  'p-forehead-1': pair(['v2-forehead', 'v2'], false, 'open: do riders talk more in round 1, where only the others see their ticket?'),
  'p-forehead-2': pair(['v2', 'v2-forehead'], false, 'open: do riders talk more in round 2, where only the others see their ticket?'),

  ...faultVariants(),
};

/** f-<name>: the pair p-<name> with the tickets dealt afresh in round 2, as in a real game. With the same tickets a TT who remembers round 1 knows round 2. */
for (const [name, variant] of Object.entries(all)) {
  if (name.startsWith('p-')) all[`f-${name.slice(2)}`] = { ...variant, params: { ...variant.params, sameTickets: false } };
}

/** Every variant's parameters say whose they are: `rules` is for the log only, never for a screen. */
export const variants = Object.fromEntries(Object.entries(all).map(([rules, variant]) => [rules, { ...variant, params: { ...variant.params, rules } }]));

/** The parameters of every round of a game. */
export function roundsOf(params) {
  if (!Array.isArray(params.rounds)) return Array.from({ length: params.rounds }, () => params);
  return params.rounds.map((name) => ({ ...base, ...variants[name].params, rounds: params.rounds.length, sameTT: params.sameTT, sameTickets: params.sameTickets }));
}
