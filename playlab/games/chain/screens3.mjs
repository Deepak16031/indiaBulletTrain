// The screens of v3: at most 12 lines, and nothing that does not matter in this step.
import { AWARD_WORDS } from './content.mjs';
import { laterTurns } from './ride3.mjs';
import { all, coachesOfHalf, coachExists, halfOf, humansOf, investigates, jury, label, matesOf, mayPull, others, roleOf, suspectsOf } from './state.mjs';

export const listed = (people) => people.map(label).join(', ');
const either = (people) => people.map(label).join(' or ');
export const signed = (n) => (n > 0 ? `+${n}` : String(n));
export const friendsOnly = (state) => state.humans.length > 1;
/** Who could still be the puller, as everybody can work out: who was caught has had the turn. */
const candidates = (state, me) => suspectsOf(state).filter((p) => p !== me && !p.caught);

export function view3(state, me) {
  const body = { ride: rideLines, ask: stopLines, vote: stopLines }[state.phase](state, me);
  const news = me.news.length ? [me.news.join(' ')] : [];
  if (me.away) news[0] = `While you looked away: ${news[0] ?? 'people talked, see below.'}`;
  const hint = hintFor(state, me);
  const lines = [...news, headLine(state, me), ...roleLines(state, me), ...body, ...(hint ? [`Hint: ${hint}`] : [])];
  return { over: false, screen: lines.join('\n'), actions: { ride: rideActions, ask: askActions, vote: voteActions }[state.phase](state, me), facts: factsFor(state, me) };
}

// ---------- actions ----------

function rideActions(state, me) {
  const { points, idle, passLot } = state.params;
  const actions = [{ id: 'stay', label: idle ? 'wait' : me.oily ? 'look out of the window: no plate' : 'look out of the window: no plate, your hands stay clean', default: true }];
  if (!idle) {
    const mates = matesOf(state, me).sort((a, b) => a.sim - b.sim);
    const deal = friendsOnly(state) ? `a friend must pick you too: +${points.friend} each, the same friend again +${points.sim}; a sim always says yes: +${points.sim}` : `+${points.sim}`;
    if (mates.length) actions.push({ id: 'share', label: `share a plate of pakoras with one person here (${deal})${state.params.oilTells ? '' : '. Both have oily hands until the stop'}`, args: { name: mates.map((p) => p.name) } });
    for (const [id, way] of [['left', -1], ['right', 1]]) {
      const to = me.coach + way;
      if (coachExists(state, to)) actions.push({ id, label: `walk to the ${state.coaches[to]} (${crowd(state, to)})` });
    }
  }
  if (mayPull(state, me)) actions.push({ id: 'pull', label: 'PULL THE CHAIN here, now' });
  if (passLot && me.id === state.puller && state.step === 0 && !me.passed && laterTurns(state, me).length) {
    actions.push({ id: 'pass', label: 'not now: swap your turn as the puller with a later one (once a game; nobody is told)' });
  }
  return actions;
}

const names = (people) => people.map((p) => p.name);

export const askActions = (state, me) => [
  { id: 'quiet', label: 'press nothing, just talk', default: true },
  ...(investigates(state, me) && !me.sim && !me.looked ? [{ id: 'look', label: 'look at the hands of one person (once per stop); everybody sees the answer', args: { name: names(suspectsOf(state).filter((p) => p !== me)) } }] : []),
  { id: 'vouch', label: 'tell all: "This person was with me: innocent!"', args: { name: names(others(state, me)) } },
  { id: 'blame', label: 'tell all: "It was this person!"', args: { name: names(others(state, me)) } },
];

export const voteActions = (state, me) => [
  { id: 'nobody', label: 'point at nobody', default: true },
  { id: 'point', label: 'point at one person; nobody sees it before the end', args: { name: names(suspectsOf(state).filter((p) => p !== me)) } },
];

// ---------- words ----------

function headLine(state, me) {
  const { params } = state;
  const wait = params.pullFrom - state.step;
  const left = params.askSteps - state.asked;
  const what = {
    ride: `Step ${state.step + 1} of at most ${params.rideSteps}. ${wait > 0 ? `The chains work from step ${params.pullFrom + 1}.` : 'The chains work now.'}${mayPull(state, me) ? ' You can PULL now.' : ''}`,
    ask: `The train stands. ${left * params.tick} s left to find out who did it: talk!`,
    vote: 'Last step: everybody points at the same time.',
  }[state.phase];
  return `Round ${state.round} of ${params.rounds}. ${what}`;
}

function roleLines(state, me) {
  const { points, idle } = state.params;
  if (me.id === state.puller) {
    return ['YOU are the secret CHAIN PULLER. You want a samosa from a field with no station.', {
      ride: `Goal: pull the chain in time and get away (+${points.away}). Caught: you lose this round's points and ${-points.caught} more.`,
      ask: `Goal: look innocent. You may lie. Your hands are oily${state.params.oilTells ? '.' : ': say with whom you ate!'}`,
      vote: 'Goal: you are caught only if you get more fingers than anybody else.',
    }[state.phase]];
  }
  const who = candidates(state, me);
  const secret = friendsOnly(state) ? `The secret chain puller is ${who.length > 1 ? 'one of your friends' : 'your friend'}: ${either(who)}.` : 'The secret chain puller is one of the other 7.';
  const deal = `Right finger: +${points.right}. Wrong finger: ${points.wrong}, and that person gets a chai.`;
  return [`You are a PASSENGER. ${secret}`, {
    ride: idle ? 'Goal: see who is with you. Soon somebody stops the train: find out who.' : 'Goal: share plates for points, with somebody who can swear for you. Soon somebody stops the train.',
    ask: jury(state) ? 'Goal: the simulated passengers point too. Convince them who did it!' : 'Goal: find out who pulled the chain. The puller may lie.',
    vote: `Goal: point at the puller. ${deal}`,
  }[state.phase]];
}

function hintFor(state, me) {
  const puller = me.id === state.puller;
  if (state.phase === 'ride') {
    if (state.params.idle) return null;
    if (puller) {
      if (state.params.oilTells) return state.step === 0 && 'Pull where many friends are.';
      if (!me.oily) return 'Pull right after you eat: then oily hands prove nothing.';
      return mayPull(state, me) && 'You ate, people saw it: oily hands prove nothing now.';
    }
    return state.step === 0 && friendsOnly(state) && 'Ask a friend on the call: "Share with me!"';
  }
  if (state.phase === 'ask' && state.asked === 0 && (puller || friendsOnly(state))) return puller ? state.params.oilTells ? 'Blame somebody at once.' : 'Blame somebody who ate too, at once.' : 'Ask first: in whose coach was the chain pulled?';
  return null;
}

/** "2 friends, 1 sim": enough to choose where to go. */
export function crowd(state, coach) {
  const there = all(state).filter((p) => p.coach === coach);
  const [friends, sims] = [there.filter((p) => !p.sim).length, there.filter((p) => p.sim).length];
  return [friends && `${friends} friend${friends === 1 ? '' : 's'}`, sims && `${sims} sim${sims === 1 ? '' : 's'}`].filter(Boolean).join(', ') || 'empty';
}

function rideLines(state, me) {
  const mates = matesOf(state, me);
  const coach = (i) => (i === me.coach ? `[${state.coaches[i]}: YOU${mates.length ? `, ${listed(mates)}` : ' alone'}]`
    : Math.abs(i - me.coach) === 1 ? `${state.coaches[i]} (${crowd(state, i)})` : state.coaches[i]);
  return [`Train: ${['front', 'rear'].map((half) => `${half.toUpperCase()} HALF ${coachesOfHalf(state, half).map(coach).join(' - ')}`).join(' | ')}`,
    `Your hands are ${me.oily ? 'oily' : 'clean'}. Points this round: ${me.chillar}.`];
}

function stopLines(state, me) {
  const { stop, params } = state;
  const here = state.coaches[stop.at[me.id]];
  const mates = others(state, me).filter((p) => stop.at[p.id] === stop.at[me.id]);
  const ours = stop.at[me.id] === stop.coach;
  const lines = [];
  if (ours && !mates.length) lines.push(`The chain was pulled HERE, in the ${here}, and you were alone. The others know only: ${halfOf(state, stop.coach)} half.`);
  else if (ours) {
    const pool = mates.filter((p) => suspectsOf(state).includes(p) && !p.caught && p.id !== stop.pairs[me.id]);
    lines.push(`The chain HERE in the ${here} was pulled! ${mates.length + 1} of you were here: you, ${listed(mates)}.`);
    if (me.id === state.puller) lines.push(`The others know only: ${halfOf(state, stop.coach)} half. They will soon hear it was here.`);
    else lines.push(`You did not do it, so it was ${either(pool)}! Tell the others: they know only the ${halfOf(state, stop.coach)} half.`);
  }
  else {
    lines.push(`The chain was pulled in the ${halfOf(state, stop.coach).toUpperCase()} HALF (${coachesOfHalf(state, halfOf(state, stop.coach)).map((i) => state.coaches[i]).join(', ')}), but NOT in your coach.`);
    lines.push(`You were in the ${here} with ${mates.length ? `${listed(mates)}: innocent, you can swear` : 'nobody: no one can swear for you'}.`);
  }
  const partner = state.people[stop.pairs[me.id]];
  if (partner && ours) lines.push(`You were just sharing a plate with ${label(partner)}: innocent, you can swear.`);
  if (!params.oilTells) lines.push(`You saw eat on this ride: ${me.sawDeliver.join(', ') || 'nobody'}.`);
  return [...lines, ...said(state)];
}

export function said(state) {
  const gather = (kind, text) => [...new Set(state.says.filter((s) => s.kind === kind).map(text))].join(', ');
  const [clean, oily] = [false, true].map((x) => [...new Set(state.says.filter((s) => s.kind === 'look' && s.oily === x).map((s) => s.to))].join(', '));
  const vouched = gather('vouch', (s) => `${s.from} for ${s.to}`);
  const blamed = gather('blame', (s) => `${s.from} blames ${s.to}`);
  return [
    clean || oily ? `Hands: ${[clean && `CLEAN, so innocent: ${clean}.`, oily && `OILY: ${oily}.`].filter(Boolean).join(' ')}`
      : state.params.oilTells ? 'Only the chain makes hands oily.' : 'Oily hands: the puller, and everybody who ate. Clean hands = innocent.',
    vouched && `"With me, innocent": ${vouched}.`, blamed && `"It was you!": ${blamed}.`,
  ].filter(Boolean);
}

/** The knowledge of the screens above, for bots. */
export function factsFor(state, me) {
  const { stop, params } = state;
  const pool = suspectsOf(state).filter((p) => p !== me);
  const inPool = (people) => people.filter((p) => pool.includes(p)).map((p) => p.name);
  const facts = {
    v3: true, phase: state.phase, role: roleOf(state, me), round: state.round, step: state.step, stepsLeft: params.rideSteps - state.step, me: me.name, sim: me.sim, oily: me.oily,
    others: pool.map((p) => ({ name: p.name, lot: me.sim ? 1 : Number(!p.caught) })), points: params.points, oilTells: Boolean(params.oilTells), friendly: friendsOnly(state),
    here: matesOf(state, me).map((p) => ({ name: p.name, sim: p.sim })),
    next: [-1, 1].map((way) => (coachExists(state, me.coach + way) ? all(state).filter((p) => p.coach === me.coach + way && pool.includes(p)).length : null)),
    ate: me.sawDeliver, eatenWith: me.shared.map((id) => state.people[id].name),
  };
  if (stop) {
    const mates = others(state, me).filter((p) => stop.at[p.id] === stop.at[me.id]);
    Object.assign(facts, {
      asked: state.asked, askSteps: params.askSteps, mayLook: investigates(state, me) && !me.sim && !me.looked, jury: jury(state),
      ours: stop.at[me.id] === stop.coach, mates: inPool(mates), sure: stop.pairs[me.id] ? state.people[stop.pairs[me.id]].name : null, coach: stop.at[me.id], half: halfOf(state, stop.coach) === halfOf(state, stop.at[me.id]),
      says: state.says.map(({ kind, from, to, step, oily }) => ({ kind, from, to, step, oily })),
    });
  }
  return facts;
}

// ---------- the end of a round ----------

export function resultScreen3(state, me, over) {
  const { summary, stop, params } = state;
  const puller = state.people[state.puller];
  const lines = [];
  if (over) {
    lines.push('THE END. Now the whole truth:');
    for (const { round, puller: id, end } of state.told) lines.push(`Round ${round}: ${label(state.people[id])} ${{ caught: 'was caught', away: 'GOT AWAY', 'on time': 'did not dare' }[end]}.`);
    const best = Math.max(...humansOf(state).map((p) => p.total));
    lines.push(`Points: ${humansOf(state).map((p) => `${p.name} ${p.total}`).join(', ')}. Most: ${humansOf(state).filter((p) => p.total === best).map((p) => p.name).join(' and ')}.`);
    return lines.join('\n');
  }
  const fingers = `Fingers: ${summary.votes.map((v) => `${label(state.people[v.from])} at ${v.to ? label(state.people[v.to]) : 'nobody'}`).join('; ')}.`;
  if (summary.end === 'caught') {
    lines.push(`CAUGHT! It was ${label(puller)}, in the ${state.coaches[stop.coach]}.`, fingers);
    lines.push(me === puller ? 'Penalty: pick your announcement.' : `${label(puller)} is choosing an announcement for the whole train.`);
    lines.push(`Points of this round: ${humansOf(state).map((p) => `${p.name} ${signed(p.chillar)}`).join(', ')}.`);
  } else {
    lines.push(summary.end === 'away' ? 'GOT AWAY, with a warm samosa! The puller did not get the most fingers.' : 'Nobody pulled the chain: the puller did not dare.');
    if (summary.end === 'away') lines.push(fingers);
    lines.push(state.hidden ? (me === puller ? `It was YOU (${signed(me.chillar)}), and nobody knows. Keep a straight face until the game ends.` : 'Who was it? That and the points are told when the game ends.')
      : `It was ${label(puller)}.`);
  }
  if (me === puller || !state.hidden) lines.push(`You: ${partsText(me)}.`);
  lines.push(state.round < params.rounds ? `Next: a new round, a new secret puller.` : 'Next: the end of the game, and all the secrets.');
  return lines.join('\n');
}

const partsText = (p) => Object.entries(p.awards).map(([kind, { times, points }]) => `${AWARD_WORDS[kind](times)} (${signed(points)})`).join(', ') || 'nothing this time';
