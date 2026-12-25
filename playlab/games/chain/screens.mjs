// What each player sees and may do. `facts` is the same knowledge in a form
// that bots can read: it never holds more than the screen does.
import { AWARD_WORDS, roleText } from './content.mjs';
import { laterTurns } from './ride3.mjs';
import { resultScreen3, view3 } from './screens3.mjs';
import { resultScreen4, view4 } from './screens4.mjs';
import { resultScreen5, view5 } from './screens5.mjs';
import { view6 } from './screens6.mjs';
import { all, coachesOfHalf, coachExists, guardsOf, halfOf, steps, humansOf, investigates, label, matesOf, mayPull, others, playing, roleOf } from './state.mjs';

const VIEWS = { share: view3, plates: view4, 'one plate': view5, 'free plates': view6 };
const RESULTS = { share: resultScreen3, plates: resultScreen4, 'one plate': resultScreen5, 'free plates': resultScreen5 };

export function view(state, id) {
  if (VIEWS[state.params.ride] && playing(state)) return VIEWS[state.params.ride](state, state.people[id]);
  const me = state.people[id];
  const over = state.phase === 'over';
  if (over || state.phase === 'result') {
    return { over, screen: (over && state.told.length && state.rounds.some((r) => VIEWS[r.ride]) ? resultScreen3 : RESULTS[state.params.ride] ?? resultScreen)(state, me, over), actions: over ? [] : resultActions(state, me), facts: { phase: 'result' } };
  }
  const actions = { ride: rideActions, ask: askActions, vote: voteActions }[state.phase](state, me);
  const clear = state.params.clear;
  const body = { ride: clear ? clearRideLines : rideLines, ask: clear ? clearStopLines : stopLines, vote: clear ? clearStopLines : stopLines }[state.phase](state, me);
  const lines = [...newsLines(state, me), headLine(state, me), ...roleText(roleOf(state, me), state.phase, state.params), ...body];
  const hint = hintFor(state, me);
  if (hint) lines.push(`Hint: ${hint}`);
  return { over: false, screen: lines.join('\n'), actions, facts: factsFor(state, me) };
}

// ---------- actions ----------

const WATCH_LABELS = {
  true: 'watch the chain in this coach: if it is pulled now, you see by whom',
  guard: 'stand at the chain: nobody can pull it in the NEXT step, and all in this coach see you there',
  all: 'watch all the chains: if one is pulled now, you see by whom',
};

function rideActions(state, me) {
  const actions = [{ id: 'stay', label: 'stay here', default: true }];
  if (state.params.errands) {
    for (const [id, way] of [['left', -1], ['right', 1]]) {
      const to = me.coach + way;
      const there = state.params.errands === 'person' ? state.people[me.errand]?.coach === to && ` (${label(state.people[me.errand])} is there now)` : me.errand === to && ' and deliver your plate';
      if (coachExists(state, to)) actions.push({ id, label: `walk to the ${state.coaches[to]}${there || ''}` });
    }
    if (state.params.watch) actions.push({ id: 'watch', label: WATCH_LABELS[state.params.watch] });
  }
  if (mayPull(state, me)) actions.push({ id: 'pull', label: 'PULL THE CHAIN here, now' });
  if (state.params.passLot && me.id === state.puller && state.step === 0 && !me.passed && (!state.order || laterTurns(state, me).length)) {
    actions.push({ id: 'pass', label: 'pass the secret lot on (once a game): stay here, and somebody else becomes the puller. Nobody is told' });
  }
  return actions;
}

const names = (state, me) => others(state, me).map((p) => p.name);

const askActions = (state, me) => [
  { id: 'quiet', label: 'say nothing', default: true },
  ...(investigates(state, me) ? [{ id: 'look', label: 'look at the hands of one person; everybody sees the answer', args: { name: names(state, me) } }] : []),
  { id: 'vouch', label: 'tell all: "This person was with me, far from the chain"', args: { name: names(state, me) } },
  { id: 'blame', label: 'tell all: "It was this person!"', args: { name: names(state, me) } },
];

const voteActions = (state, me) => [
  { id: 'nobody', label: 'point at nobody', default: true },
  { id: 'point', label: 'point at one person; nobody sees it before the end', args: { name: names(state, me) } },
];

const resultActions = (state, me) => (me.choices
  ? me.choices.map((text, i) => ({ id: `announce-${i + 1}`, label: `announce to the whole train: "${text}"`, default: i === 0 }))
  : [{ id: 'ok', label: 'go on', default: true }]);

// ---------- hints: at most one, 12 words, only in the first round of a role ----------

function hintFor(state, me) {
  if (state.params.clear) return clearHint(state, me);
  if (state.phase === 'ride') {
    if (mayPull(state, me)) return state.step === state.params.pullFrom && 'Alone: no witness. In company: they look guilty too.';
    if (me.id === state.puller) return state.step === 0 && 'Look busy with your plate. Pull when it suits you.';
    return state.step === 0 && state.params.errands && 'In company you have an alibi. Alone you have none.';
  }
  if (state.phase === 'ask' && state.asked === 0) return me.id === state.puller ? 'Look at somebody with oily hands, or blame somebody.' : 'Clean hands prove that somebody did not do it.';
  if (state.phase === 'vote') return me.id === state.puller ? null : 'Not sure at all? Point at nobody.';
  return null;
}

// ---------- screens ----------

function newsLines(state, me) {
  const news = me.news.length || state.phase === 'ride' ? [me.news.join(' ') || 'Nothing happened around you.'] : [];
  if (state.speaker && state.phase === 'ride' && state.step < state.params.speakerSteps) {
    const p = state.people[state.speaker.id];
    news.push(`Loudspeaker (penalty): "${label(p)} is now in the ${state.coaches[p.coach]}!"`);
  }
  if (me.away) news[0] = `While you looked away: ${news[0] ?? 'people talked, see below.'}`;
  return news;
}

function headLine(state, me) {
  const { params } = state;
  if (params.clear && state.phase === 'ride') return clock(state, me);
  const what = {
    ride: `The train runs, at most ${(params.rideSteps - state.step) * params.tick} s more.${state.step < params.pullFrom ? ' No chain works yet.' : ''}`,
    ask: `The train stands. ${(params.askSteps - state.asked) * params.tick} s to find out who did it: talk!`,
    vote: 'Last step: everybody points at the same time.',
  }[state.phase];
  return `Round ${state.round} of ${params.rounds}. ${what}`;
}

const listed = (people) => people.map(label).join(', ');

function rideLines(state, me) {
  const mates = matesOf(state, me);
  const next = [-1, 1].filter((way) => coachExists(state, me.coach + way))
    .map((way) => `${all(state).filter((p) => p.coach === me.coach + way).length} in the ${state.coaches[me.coach + way]}`);
  const plate = state.params.errands ? `Your pakoras go to the ${state.coaches[me.errand]} (+${state.params.points.deliver}). ` : '';
  return [
    `Train: ${['front', 'rear'].map((half) => `${half} half: ${coachesOfHalf(state, half).map((i) => (i === me.coach ? `[${state.coaches[i]}, YOU]` : state.coaches[i])).join(' - ')}`).join(' | ')}`,
    `Here with you: ${mates.length ? listed(mates) : 'nobody'}. Next door: ${next.join(', ')}.`,
    `${plate}${purse(me)}`,
  ];
}

const purse = (me) => `Your hands are ${me.oily ? 'oily' : 'clean'}. You have ${me.total - (me.secret ?? 0) + me.chillar} chillar (points).`;
/** Everything said and seen since the stop, sorted by kind: eight people talk twice, and nobody reads a wall. */
function spoken(state) {
  const gather = (kind, text) => [...new Set(state.says.filter((s) => s.kind === kind).map(text))].join(', ');
  const hands = gather('look', (s) => `${s.to} ${s.oily ? 'OILY' : 'clean'}`);
  const vouched = gather('vouch', (s) => `${s.from} for ${s.to}`);
  const blamed = gather('blame', (s) => `${s.from} blames ${s.to}`);
  return [hands && `Hands, for all to see: ${hands}.`, vouched && `"With me, far from the chain": ${vouched}.`, blamed && `"It was you!": ${blamed}.`].filter(Boolean);
}

function stopLines(state, me) {
  const { stop } = state;
  const mates = others(state, me).filter((p) => stop.at[p.id] === stop.at[me.id]);
  const where = state.params.vagueGuard ? `${halfOf(state, stop.places[0])} half of the train` : state.coaches[stop.places[0]];
  const lines = [
    `The chain was pulled in the ${where}. You were in the ${state.coaches[stop.at[me.id]]}${state.params.vagueGuard ? ` (${halfOf(state, stop.at[me.id])} half)` : ''}, with ${mates.length ? listed(mates) : 'nobody'}.`,
    `Elsewhere or unseen: ${listed(others(state, me).filter((p) => !mates.includes(p))) || 'nobody'}.`,
  ];
  if (stop.seenBy.includes(me.id)) lines.push(`You SAW ${label(state.people[state.puller])} pull it.`);
  if (me.sawDeliver.length) lines.push(`Oily from pakoras, you saw it: ${me.sawDeliver.join(', ')}.`);
  if (state.params.oilSteps) lines.push(`Hands are oily from the chain, or from pakoras ${state.params.errands ? 'delivered' : 'eaten'} in the ${state.params.oilSteps * state.params.tick} s before the stop. Clean = innocent.`);
  lines.push(...spoken(state), purse(me));
  return lines;
}

// ---------- the screens of v2 ----------

function clearHint(state, me) {
  const puller = me.id === state.puller;
  if (state.phase === 'ride' && state.step === 0) {
    if (puller) return state.params.passLot && !me.passed ? 'No fun in lying? Pass the lot on now, secretly.' : 'Look busy with your plate, like everybody.';
    return 'Say on the call who is with you. You will need it.';
  }
  if (state.phase === 'ask' && state.asked === 0) return puller ? 'Blame somebody who was in that half too.' : 'Look at people from that half of the train first.';
  if (state.phase === 'vote' && !puller) return 'Not sure at all? Point at nobody.';
  return null;
}

/** Where we are in the ride, and for the puller whether the chain can be pulled just now, and why not. */
function clock(state, me) {
  const { rideSteps, pullFrom, rounds } = state.params;
  const wait = pullFrom - state.step;
  const from = wait > 0 ? ` The chains work from step ${pullFrom + 1}: in ${steps(wait)}.` : ' The chains work now.';
  let mine = '';
  if (me.id === state.puller && wait <= 0) {
    const guards = guardsOf(state, me.coach);
    mine = mayPull(state, me)
      ? ' You can PULL here now, and nobody will see your hand.'
      : ` But ${listed(guards)} stand${guards.length === 1 ? 's' : ''} at the chain here: you cannot pull in this step.`;
    if (state.params.watch === 'all') mine = ' You can PULL here now.';
  }
  return `Round ${state.round} of ${rounds}. Step ${state.step + 1} of at most ${rideSteps}.${from}${mine}`;
}

/** The row of coaches with everybody the player can see: names here, numbers next door. */
function trainRow(state, me) {
  const mates = matesOf(state, me);
  const coach = (i) => {
    const name = state.coaches[i];
    if (i === me.coach) return `[${name}: YOU${mates.length ? `, ${listed(mates)}` : ' alone'}]`;
    return Math.abs(i - me.coach) === 1 ? `${name} (${all(state).filter((p) => p.coach === i).length} there)` : name;
  };
  return `Train, left to right: ${['front', 'rear'].map((half) => `${half.toUpperCase()} HALF ${coachesOfHalf(state, half).map(coach).join(' - ')}`).join(' | ')}`;
}

function clearRideLines(state, me) {
  const lines = [trainRow(state, me)];
  const guards = guardsOf(state, me.coach).filter((p) => p !== me);
  if (me.id !== state.puller || !state.step) { if (guards.length) lines.push(`${listed(guards)} stand${guards.length === 1 ? 's' : ''} at the chain here: nobody can pull it in this step.`); }
  if (me.guards !== null) lines.push('You stand at the chain: nobody can pull it here in this step.');
  const eater = state.people[me.errand];
  const plate = !state.params.errands ? '' : eater ? `Your pakoras are for ${label(eater)}, now in the ${state.coaches[eater.coach]} (+${state.params.points.deliver}). ` : 'Everybody is here: no plate to carry. ';
  lines.push(`${plate}${purse(me)}`);
  return lines;
}

/** The one the plate was for: the ride's screen said where, also when that was another coach. */
function knownPlaces(state, me) {
  const eater = state.params.errands === 'person' && state.people[me.errand];
  return eater && state.stop.at[eater.id] !== state.stop.at[me.id] ? [eater] : [];
}

/** What this player knows about the moment of the stop, so that nobody has to remember it. */
function clearStopLines(state, me) {
  const { stop } = state;
  const at = (p) => `${state.coaches[stop.at[p.id]]} (${halfOf(state, stop.at[p.id])} half)`;
  const mates = others(state, me).filter((p) => stop.at[p.id] === stop.at[me.id]);
  const ride = Object.entries(me.met).sort((a, b) => b[1] - a[1]).map(([name, n]) => `${name} (${steps(n)})`);
  const facts = [];
  if (stop.seenBy.includes(me.id)) facts.push(`You SAW ${label(state.people[state.puller])} pull it!`);
  if (stop.guarded[stop.at[me.id]]) facts.push('The chain in your coach was guarded: it was not that one.');
  for (const p of knownPlaces(state, me)) facts.push(`${label(p)} was in the ${at(p)}.`);
  if (me.sawDeliver.length) facts.push(`You saw ${me.sawDeliver.join(', ')} eat pakoras just before.`);
  if (!stop.seenBy.includes(me.id)) facts.push('You saw no hand at a chain.');
  return [
    `The chain was pulled in the ${halfOf(state, stop.places[0]).toUpperCase()} HALF: ${stop.places.map((i) => state.coaches[i]).join(', ')}.`,
    `When it stopped you were in the ${at(me)}, with ${mates.length ? listed(mates) : 'nobody'}. ${facts.join(' ')}`,
    `Your ride: ${ride.length ? `with ${ride.join(', ')}` : 'always alone'}.`,
    ...clearSpoken(state), purse(me),
  ];
}

function clearSpoken(state) {
  const [hands, ...rest] = state.says.some((s) => s.kind === 'look') ? spoken(state) : [null, ...spoken(state)];
  const known = (oily) => [...new Set(state.says.filter((s) => s.kind === 'look' && s.oily === oily).map((s) => s.to))].join(', ');
  const [clean, oily] = [known(false), known(true)];
  return [
    hands ? `Hands. ${clean && `CLEAN, so innocent: ${clean}. `}${oily && `OILY, from the chain or from pakoras, proves nothing alone: ${oily}.`}`.trim()
      : `Hands: the puller's are oily. So are those of whoever ate pakoras in the last ${state.params.oilSteps === 1 ? 'step' : steps(state.params.oilSteps)} of the ride. Clean = innocent.`,
    ...rest,
  ];
}

/** The knowledge of the screens above, for bots. */
function factsFor(state, me) {
  const { stop, params } = state;
  const everybody = others(state, me);
  const facts = {
    phase: state.phase, role: roleOf(state, me), round: state.round, step: state.step, stepsLeft: params.rideSteps - state.step,
    me: me.name, coach: me.coach, coaches: state.coaches.length, errand: params.errands === 'person' ? state.people[me.errand]?.coach ?? null : params.errands ? me.errand : null, oily: me.oily,
    others: everybody.map((p) => ({ name: p.name, lot: p.lot })), // the lots follow from the rounds before
    here: matesOf(state, me).map((p) => p.name), watchedHere: params.watch === 'guard' ? 0 : matesOf(state, me).filter((p) => p.watched).length,
    next: [-1, 1].map((way) => (coachExists(state, me.coach + way) ? all(state).filter((p) => p.coach === me.coach + way).length : null)),
    sawDeliver: me.sawDeliver, watchAll: params.watch === 'all', oilSteps: state.params.oilSteps, points: params.points, ownLot: me.lot,
  };
  if (stop) {
    Object.assign(facts, {
      asked: state.asked, mayLook: investigates(state, me), askSteps: params.askSteps, places: stop.places, myPlace: stop.at[me.id],
      mates: everybody.filter((p) => stop.at[p.id] === stop.at[me.id]).map((p) => p.name),
      fed: params.errands === 'person',
      guarded: stop.guarded[stop.at[me.id]],
      watchedInVain: params.watch === true && me.watching && !stop.seenBy.includes(me.id),
      known: knownPlaces(state, me).map((p) => ({ name: p.name, coach: stop.at[p.id] })),
      saw: stop.seenBy.includes(me.id) ? state.people[state.puller].name : null,
      says: state.says.map(({ kind, from, to, step, oily }) => ({ kind, from, to, step, oily })),
    });
  }
  return facts;
}

const signed = (n) => (n > 0 ? `+${n}` : String(n));

function resultScreen(state, me, over) {
  const { summary, stop } = state;
  const puller = state.people[state.puller];
  const lines = [];
  if (summary.end === 'on time') lines.push(`The train was never stopped. ${label(puller)} was the chain puller and did not dare.`);
  else {
    lines.push(`It was ${label(puller)}! The chain was pulled in the ${state.coaches[stop.coach]}, with ${stop.mates || 'no'} other${stop.mates === 1 ? '' : 's'} there.`);
    lines.push(summary.end === 'caught' ? `CAUGHT: nobody got more fingers than ${label(puller)}.` : `GOT AWAY, with a warm samosa: ${label(puller)} did not get the most fingers.`);
    lines.push(`Fingers: ${summary.votes.map((v) => `${label(state.people[v.from])} at ${v.to ? label(state.people[v.to]) : 'nobody'}`).join('; ')}.`);
  }
  if (over && state.speaker) lines.push(`Loudspeaker, ${label(puller)}: "${state.speaker.text}"`);
  if (!over && summary.end === 'caught') {
    lines.push(me === puller
      ? `Penalty: pick your announcement.${state.round < state.params.rounds ? ` Then a loudspeaker tells where you are for ${state.params.speakerSteps * state.params.tick} s. You play on.` : ''}`
      : `${label(puller)} is choosing an announcement for the whole train.`);
  }
  lines.push('Chillar (points) of this round:');
  lines.push(...humansOf(state).map((p) => `  ${p.name} ${signed(p.chillar)}: ${partsText(p)}`));
  const best = Math.max(...humansOf(state).map((p) => p.total));
  lines.push(over
    ? `THE END. All rounds: ${humansOf(state).map((p) => `${p.name} ${p.total}`).join(', ')}. Most: ${humansOf(state).filter((p) => p.total === best).map((p) => p.name).join(' and ')}.`
    : `Next: a new round, a new secret puller. It can be anybody.`);
  return lines.join('\n');
}

const partsText = (p) => Object.entries(p.awards).map(([kind, { times, points }]) => `${AWARD_WORDS[kind](times)} (${signed(points)})`).join(', ') || 'nothing this time';

// ---------- for spectators only: every secret is shown ----------

export function spectate(state) {
  const { params } = state;
  const stopped = state.stop && state.phase !== 'ride';
  const words = { ride: `${(params.rideSteps - state.step) * params.tick} s of ride left`, ask: 'the train stands', vote: 'pointing', result: 'the truth', over: 'over' };
  return {
    title: 'Chain pulling',
    clock: `Round ${state.round} of ${params.rounds}, ${words[state.phase]}`,
    places: state.coaches.map((name, i) => ({ id: String(i), name })),
    people: all(state).map((p) => ({
      name: p.name, place: String(p.coach), role: roleOf(state, p), kind: p.sim ? 'sim' : 'human',
      badges: [
        ...(p.id === state.puller ? ['CHAIN PULLER'] : []), p.oily ? 'oily' : 'clean', `${p.total + (['result', 'over'].includes(state.phase) ? 0 : p.chillar)} chillar`,
        ...(p.watching ? ['watched the chain'] : []), ...(state.speaker?.id === p.id ? ['loudspeaker'] : []),
      ],
    })),
    lines: [...state.recent, ...(stopped ? [`Pulled in the ${state.coaches[state.stop.coach]}.`] : [])],
  };
}
