// The screens of v6: v4 without hands. A plate proves nothing, and the screen says so.
import { crowd, factsFor, friendsOnly, listed } from './screens3.mjs';
import { ANYBODY, askActions, isFirst, voteActions } from './screens5.mjs';
import { coachExists, humansOf, jury, label, matesOf, mayPull, others } from './state.mjs';

const NO_PROOF = 'Eating together proves nothing: a puller can pull with one hand.';
const and = (people) => people.map(label).join(' and ');

export function view6(state, me) {
  const news = me.news.length && !isFirst(state) ? [me.news.join(' ')] : [];
  if (me.away) news[0] = `While you looked away: ${news[0] ?? 'people talked, see below.'}`;
  const body = isFirst(state) ? firstLines(state, me) : [headLine(state), roleLine(state, me), ...(state.phase === 'ride' ? rideLines : stopLines)(state, me)];
  return {
    over: false, screen: [...news, ...body].join('\n'), facts: facts6(state, me),
    actions: { ride: rideActions, ask: askActions, vote: voteActions }[state.phase](state, me),
  };
}

function rideActions(state, me) {
  const { points, passLot } = state.params;
  const actions = [{ id: 'stay', label: 'just look around', default: true }];
  const mates = matesOf(state, me).sort((a, b) => a.sim - b.sim).map((p) => p.name);
  const pay = friendsOnly(state) ? `+${points.friend} for a new friend, else +${points.sim}` : `+${points.sim}`;
  if (mates.length) actions.push({ id: 'share', label: `share a plate of pakoras with one person here (${pay})`, args: { name: mates } });
  for (const [id, way] of [['left', -1], ['right', 1]]) {
    const to = me.coach + way;
    if (coachExists(state, to)) actions.push({ id, label: `walk to the ${state.coaches[to]} (${crowd(state, to)})` });
  }
  if (mayPull(state, me)) {
    actions.push({ id: 'pull', label: 'PULL THE CHAIN here, now' });
    if (mates.length) actions.push({ id: 'pull-share', label: 'PULL THE CHAIN with one hand, and share a plate with this person with the other', args: { name: mates } });
  }
  if (passLot && me.id === state.puller && state.step === 0 && !me.passed && friendsOnly(state)) {
    actions.push({ id: 'pass', label: 'not me: secretly make somebody else the puller (once a game)' });
  }
  return actions;
}

function firstLines(state, me) {
  const { rideSteps, tick } = state.params;
  const mates = matesOf(state, me);
  return [
    `You are in a train, in the ${state.coaches[me.coach]}, with ${listed(mates)}.${mates.some((p) => p.sim) ? ' A sim is played by the computer.' : ''}`,
    `Every ${tick} seconds you do one thing: share pakoras with somebody here for points, or walk to the next coach.`,
    me.id === state.puller
      ? `YOU have a secret: you want to stop this train, and have ${rideSteps} steps for it. Do it, and let nobody find out!`
      : 'Somebody secretly wants to stop this train. When it stops, talk, and find out who did it.',
  ];
}

function headLine(state) {
  const { params, step, asked } = state;
  const what = {
    ride: `Step ${step + 1} of at most ${params.rideSteps}. The train can be stopped at any moment.`,
    ask: `The train stands. ${(params.askSteps + 1 - asked) * params.tick} s left: talk!`,
    vote: 'Last chance to point.',
  }[state.phase];
  return `Round ${state.round} of ${params.rounds}. ${what}`;
}

function roleLine(state, me) {
  const { points } = state.params;
  if (me.id === state.puller) {
    return `YOU are the secret PULLER. ${{
      ride: `Pull the chain and get away: +${points.away}. Caught: ${points.caught}, and the round's points are lost.`,
      ask: 'Look innocent. You may lie: blame somebody!',
      vote: 'You are caught only if you get more fingers than anybody else.',
    }[state.phase]}`;
  }
  return `You are a PASSENGER. ${ANYBODY} ${{
    ride: 'Collect points, and know who is with you.',
    ask: jury(state) ? 'The sims point too: convince them!' : 'Find out who did it.',
    vote: `Right finger: +${points.right}. Wrong finger: ${points.wrong}.`,
  }[state.phase]}`;
}

function rideLines(state, me) {
  const mates = matesOf(state, me);
  const row = state.coaches.map((name, i) => (i === me.coach ? `[${name}: YOU${mates.length ? `, ${listed(mates)}` : ' alone'}]` : `${name} (${crowd(state, i)})`));
  return [`Train: ${row.join(' - ')}`, `Points this round: ${me.chillar}.`];
}

function stopLines(state, me) {
  const { stop } = state;
  const here = state.coaches[stop.at[me.id]];
  const mates = others(state, me).filter((p) => stop.at[p.id] === stop.at[me.id]);
  const lines = [stop.at[me.id] === stop.coach
    ? `The chain was pulled HERE, in the ${here}. ${mates.length ? `With you: ${listed(mates)}` : 'You were alone'}. The others know only that it was not in their coach.`
    : `The chain was pulled in ANOTHER coach. You were in the ${here}, ${mates.length ? `with ${listed(mates)}: innocent` : 'alone: nobody can say where you were'}.`];
  const partners = [...new Set(Object.entries(stop.gave).filter((pair) => pair.includes(me.id)).map(([from, to]) => state.people[from === me.id ? to : from]))];
  if (partners.length) lines.push(`At that moment you shared a plate with ${and(partners)}. ${NO_PROOF}`);
  const gather = (kind, text) => [...new Set(state.says.filter((s) => s.kind === kind).map(text))].join(', ');
  const vouched = gather('vouch', (s) => `${s.from} for ${s.to}`);
  const blamed = gather('blame', (s) => `${s.from} blames ${s.to}`);
  if (vouched) lines.push(`"Innocent!": ${vouched}.`);
  if (blamed) lines.push(`"It was you!": ${blamed}.`);
  const pointed = humansOf(state).filter((p) => p.finger);
  if (pointed.length) lines.push(`Have pointed: ${pointed.map((p) => p.name).join(', ')}.`);
  return lines;
}

/** The bots of v5 play this too: here nobody is cleared by eating. */
function facts6(state, me) {
  const facts = factsFor(state, me);
  Object.assign(facts, { v5: true, grab: 0.5 });
  if (!me.sim && friendsOnly(state)) facts.others = facts.others.map((o) => ({ ...o, lot: humansOf(state).find((p) => p.name === o.name).lot }));
  if (state.stop) Object.assign(facts, { mayLook: false, eaters: [], pointed: Boolean(me.finger), last: state.phase === 'vote' });
  return facts;
}
