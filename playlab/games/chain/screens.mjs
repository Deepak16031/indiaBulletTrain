// What each player sees and may do. `facts` is the same knowledge in a form
// that bots can read: it never holds more than the screen does.
import { AWARD_WORDS, roleText } from './content.mjs';
import { all, coachesOfHalf, coachExists, halfOf, humansOf, investigates, label, matesOf, mayPull, others, roleOf } from './state.mjs';

export function view(state, id) {
  const me = state.people[id];
  const over = state.phase === 'over';
  if (over || state.phase === 'result') {
    return { over, screen: resultScreen(state, me, over), actions: over ? [] : resultActions(state, me), facts: { phase: 'result' } };
  }
  const actions = { ride: rideActions, ask: askActions, vote: voteActions }[state.phase](state, me);
  const body = { ride: rideLines, ask: stopLines, vote: stopLines }[state.phase](state, me);
  const lines = [...newsLines(state, me), headLine(state), ...roleText(roleOf(state, me), state.phase, state.params), ...body];
  const hint = hintFor(state, me);
  if (hint) lines.push(`Hint: ${hint}`);
  return { over: false, screen: lines.join('\n'), actions, facts: factsFor(state, me) };
}

// ---------- actions ----------

function rideActions(state, me) {
  const actions = [{ id: 'stay', label: 'stay here', default: true }];
  if (state.params.errands) {
    for (const [id, way] of [['left', -1], ['right', 1]]) {
      const to = me.coach + way;
      if (coachExists(state, to)) actions.push({ id, label: `walk to the ${state.coaches[to]}${me.errand === to ? ' and deliver your plate' : ''}` });
    }
    if (state.params.watch) actions.push({ id: 'watch', label: 'watch the chain in this coach: if it is pulled now, you see by whom' });
  }
  if (mayPull(state, me)) actions.push({ id: 'pull', label: 'PULL THE CHAIN here, now' });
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

function headLine(state) {
  const { params } = state;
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

const purse = (me) => `Your hands are ${me.oily ? 'oily' : 'clean'}. You have ${me.total + me.chillar} chillar (points).`;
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

/** The knowledge of the screens above, for bots. */
function factsFor(state, me) {
  const { stop, params } = state;
  const everybody = others(state, me);
  const facts = {
    phase: state.phase, role: roleOf(state, me), round: state.round, step: state.step, stepsLeft: params.rideSteps - state.step,
    me: me.name, coach: me.coach, coaches: state.coaches.length, errand: params.errands ? me.errand : null, oily: me.oily,
    others: everybody.map((p) => ({ name: p.name, lot: p.lot })), // the lots follow from the rounds before
    here: matesOf(state, me).map((p) => p.name), watchedHere: matesOf(state, me).filter((p) => p.watched).length,
    next: [-1, 1].map((way) => (coachExists(state, me.coach + way) ? all(state).filter((p) => p.coach === me.coach + way).length : null)),
    sawDeliver: me.sawDeliver, oilSteps: state.params.oilSteps, points: params.points, ownLot: me.lot,
  };
  if (stop) {
    Object.assign(facts, {
      asked: state.asked, mayLook: investigates(state, me), askSteps: params.askSteps, places: stop.places, myPlace: stop.at[me.id],
      mates: everybody.filter((p) => stop.at[p.id] === stop.at[me.id]).map((p) => p.name),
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
