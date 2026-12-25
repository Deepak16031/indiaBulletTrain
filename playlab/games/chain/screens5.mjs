// The screens of v5: few words. No hands, no oil. A plate is an alibi for two.
import { eatersAt } from './ride5.mjs';
import { crowd, factsFor, friendsOnly, listed, signed } from './screens3.mjs';
import { all, coachExists, humansOf, jury, label, matesOf, mayPull, others, suspectsOf } from './state.mjs';

export const isFirst = (state) => state.phase === 'ride' && state.round === 1 && state.step === 0;
const and = (people) => people.map(label).join(' and ');
/** The only sentence of v6 about who can be the puller. */
export const ANYBODY = 'Anybody can be the puller, also twice.';
const names = (people) => people.map((p) => p.name);

export function view5(state, me) {
  const news = me.news.length && !isFirst(state) ? [me.news.join(' ')] : [];
  if (me.away) news[0] = `While you looked away: ${news[0] ?? 'people talked, see below.'}`;
  const body = isFirst(state) ? firstLines(state, me) : [headLine(state), roleLine(state, me), ...(state.phase === 'ride' ? rideLines : stopLines)(state, me)];
  return {
    over: false, screen: [...news, ...body].join('\n'), facts: facts5(state, me),
    actions: { ride: rideActions, ask: askActions, vote: voteActions }[state.phase](state, me),
  };
}

// ---------- actions ----------

function rideActions(state, me) {
  const { points, idle, passLot, onePlate } = state.params;
  const actions = [{ id: 'stay', label: idle ? 'wait' : 'just look around', default: true }];
  if (!idle) {
    const mates = matesOf(state, me).sort((a, b) => a.sim - b.sim);
    const what = isFirst(state) ? `share the plate of pakoras here with one person: +${points.plate} each` : `share the plate here: +${points.plate} each, an alibi for both of you`;
    if (mates.length) actions.push({ id: 'share', label: `${what}${onePlate ? ' (one plate per coach; the first hand gets it)' : ''}`, args: { name: names(mates) } });
    for (const [id, way] of [['left', -1], ['right', 1]]) {
      const to = me.coach + way;
      if (coachExists(state, to)) actions.push({ id, label: `walk to the ${state.coaches[to]} (${crowd(state, to)})` });
    }
  }
  if (mayPull(state, me)) actions.push({ id: 'pull', label: 'PULL THE CHAIN here, now' });
  if (passLot && me.id === state.puller && state.step === 0 && !me.passed && state.humans.length > 2) {
    actions.push({ id: 'pass', label: 'not me: secretly make somebody else the puller (once a game)' });
  }
  return actions;
}

const pointAt = (state, me, text) => ({ id: 'point', label: text, args: { name: names(suspectsOf(state).filter((p) => p !== me)) } });

export const askActions = (state, me) => [
  { id: 'quiet', label: 'press nothing, just talk', default: true },
  { id: 'vouch', label: 'tell all: "This person is innocent!"', args: { name: names(others(state, me)) } },
  { id: 'blame', label: 'tell all: "It was this person!"', args: { name: names(others(state, me)) } },
  ...(me.finger || me.sim ? [] : [pointAt(state, me, 'POINT now, in secret. Final! When all have pointed, the truth comes')]),
];

export const voteActions = (state, me) => (me.finger ? [{ id: 'quiet', label: 'wait for the others', default: true }]
  : [{ id: 'nobody', label: 'point at nobody', default: true }, pointAt(state, me, 'point at one person, in secret')]);

// ---------- words ----------

function firstLines(state, me) {
  const { idle, pullFrom, tick } = state.params;
  const mates = matesOf(state, me);
  const secret = friendsOnly(state) ? 'One of your friends' : 'Somebody in this train';
  return [
    `You are in a train, in the ${state.coaches[me.coach]}, with ${listed(mates)}.${mates.some((p) => p.sim) ? ' A sim is played by the computer.' : ''}`,
    `Every ${tick} seconds you do one thing: ${idle ? 'for now, just wait' : 'share pakoras with somebody here, or walk next door'}.`,
    me.id === state.puller
      ? `YOU have a secret: you want to stop this train. From step ${pullFrom + 1} you get a button for it${idle ? '' : ', but nobody can eat and stop the train in the same step'}. Let nobody find out!`
      : `${secret} secretly wants to stop this train. ${idle ? '' : 'Who is eating just then did not do it. '}Find out who did!`,
  ];
}

function headLine(state) {
  const { params, step, asked } = state;
  const what = {
    ride: `Step ${step + 1} of at most ${params.rideSteps}. The train can${step < params.pullFrom ? 'not be stopped yet' : ' be stopped now'}.`,
    ask: `The train stands. ${(params.askSteps + 1 - asked) * params.tick} s left: talk!`,
    vote: 'Last chance to point.',
  }[state.phase];
  return `Round ${state.round} of ${params.rounds}. ${what}`;
}

function roleLine(state, me) {
  const { points, idle } = state.params;
  if (me.id === state.puller) {
    return `YOU are the secret PULLER. ${{
      ride: `Get away: +${points.away}. Caught: ${points.caught}.${idle ? '' : ' To pull you must skip a plate that step.'}`,
      ask: 'Look innocent. You may lie: blame somebody!',
      vote: 'You are caught if you get more fingers than anybody else.',
    }[state.phase]}`;
  }
  const who = friendsOnly(state) ? 'The puller is one of your friends.' : 'The puller is one of the other 7.';
  return `You are a PASSENGER. ${who}${{
    ride: '',
    ask: jury(state) ? ' The sims point too: convince them!' : state.params.idle ? '' : ' Who was not eating?',
    vote: ` Right finger: +${points.right}. Wrong finger: ${points.wrong}.`,
  }[state.phase]}`;
}

function rideLines(state, me) {
  const mates = matesOf(state, me);
  const rest = state.coaches.map((name, i) => (i === me.coach ? null : `${name}: ${crowd(state, i)}`)).filter(Boolean);
  return [mates.length ? `With you in the ${state.coaches[me.coach]}: ${listed(mates)}.` : `ALONE in the ${state.coaches[me.coach]}: nobody can vouch for you!`, `Next door, ${rest.join(', ')}.`];
}

function stopLines(state, me) {
  const { stop } = state;
  const coach = stop.at[me.id];
  const mates = others(state, me).filter((p) => stop.at[p.id] === coach);
  const eaters = eatersAt(state, coach);
  const lines = [];
  if (coach === stop.coach) lines.push(`The chain was pulled HERE, in the ${state.coaches[coach]}. ${mates.length ? `With you: ${listed(mates)}` : 'You were alone'}.`);
  else lines.push(`The chain was pulled in the ${state.coaches[stop.coach]}, not here in the ${state.coaches[coach]}. ${mates.length ? `Innocent, as they were with you: ${listed(mates)}` : 'You were ALONE: nobody can vouch for you'}.`);
  const partners = [...new Set(Object.entries(stop.gave).filter((pair) => pair.includes(me.id)).map(([a, b]) => state.people[a === me.id ? b : a]))];
  if (partners.length) lines.push(`You and ${and(partners)} were eating: neither of you pulled.`);
  else if (coach === stop.coach && !state.params.idle) lines.push(eaters.length ? `${and(eaters)} were eating: neither of them pulled.` : 'Nobody was eating.');
  const gather = (kind, text) => [...new Set(state.says.filter((s) => s.kind === kind).map(text))].join(', ');
  const vouched = gather('vouch', (s) => `${s.from} for ${s.to}`);
  const blamed = gather('blame', (s) => `${s.from} blames ${s.to}`);
  if (vouched) lines.push(`"Innocent!": ${vouched}.`);
  if (blamed) lines.push(`"It was you!": ${blamed}.`);
  const pointed = humansOf(state).filter((p) => p.finger);
  if (pointed.length) lines.push(`Have pointed: ${pointed.map((p) => p.name).join(', ')}.`);
  return lines;
}

/** The knowledge of the screens above, for bots. */
function facts5(state, me) {
  const facts = factsFor(state, me);
  Object.assign(facts, { v5: true, grab: state.params.simGrab });
  if (!me.sim && friendsOnly(state)) facts.others = facts.others.map((o) => ({ ...o, lot: humansOf(state).find((p) => p.name === o.name).lot }));
  if (state.stop) Object.assign(facts, { mayLook: false, eaters: names(eatersAt(state, state.stop.at[me.id])), pointed: Boolean(me.finger), last: state.phase === 'vote' });
  return facts;
}

// ---------- the end of a round: the truth, and one cause for every point ----------

export function resultScreen5(state, me) {
  const { summary, stop, params } = state;
  const puller = state.people[state.puller];
  const you = me === puller;
  const lines = [];
  if (summary.end === 'on time') lines.push(`Nobody stopped the train. ${you ? 'YOU were' : `${label(puller)} was`} the puller and ran out of time.`);
  else {
    const count = {};
    for (const { to } of summary.votes) if (to) count[to] = (count[to] ?? 0) + 1;
    const fingers = Object.entries(count).sort((a, b) => b[1] - a[1]).map(([id, n]) => `${state.people[id].name} ${n}`).join(', ') || 'none';
    lines.push(`${summary.end === 'caught' ? 'CAUGHT! It' : 'GOT AWAY with it! It'} was ${you ? 'YOU' : label(puller)}, in the ${state.coaches[stop.coach]}. Fingers: ${fingers}.`);
    if (summary.end === 'caught') lines.push(you ? 'Penalty: pick your announcement.' : `${label(puller)} is choosing an announcement for the whole train.`);
  }
  for (const p of [me, ...humansOf(state).filter((q) => q !== me)]) {
    lines.push(`${p === me ? 'You' : p.name} ${signed(p.chillar)}, now ${p.total}${causes(state, p, me)}`);
  }
  if (state.round < params.rounds) lines.push(`Next: a new secret puller.${params.lotAfter ? (state.humans.length > 3 ? ' Nobody pulls twice running.' : '') : ` ${ANYBODY}`}`);
  return lines.join('\n');
}

function causes(state, p, me) {
  const plates = ['plate', 'withFriend', 'withSim'].reduce((sum, kind) => sum + (p.awards[kind]?.points ?? 0), 0);
  const times = ['plate', 'withFriend', 'withSim'].reduce((sum, kind) => sum + (p.awards[kind]?.times ?? 0), 0);
  const parts = [...p.why];
  if (plates && !p.awards.caught) parts.push({ points: plates, text: times > 1 ? 'plates' : 'plate' });
  if (!parts.length) return '.';
  const you = (text) => (p === me ? text.replace(' them ', ' you ') : text);
  return `: ${parts.map((c) => `${signed(c.points)} ${you(c.text)}`).join('; ')}.`;
}
