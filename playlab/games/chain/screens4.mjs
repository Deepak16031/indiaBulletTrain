// The screens of v4: the first one is three plain sentences, the rest comes when it matters.
// No screen says or narrows down who the puller is before the end of the round.
import { AWARD_WORDS } from './content.mjs';
import { laterTurns } from './ride3.mjs';
import { askActions, crowd, factsFor, friendsOnly, listed, said, signed, voteActions } from './screens3.mjs';
import { all, coachExists, humansOf, jury, label, matesOf, mayPull, others } from './state.mjs';

const isFirst = (state) => state.phase === 'ride' && state.round === 1 && state.step === 0;

export function view4(state, me) {
  const news = me.news.length && !isFirst(state) ? [me.news.join(' ')] : [];
  if (me.away) news[0] = `While you looked away: ${news[0] ?? 'people talked, see below.'}`;
  const hint = hintFor(state, me);
  const body = isFirst(state) ? firstLines(state, me) : [headLine(state), ...roleLines(state, me), ...(state.phase === 'ride' ? rideLines : stopLines)(state, me), ...(hint ? [`Hint: ${hint}`] : [])];
  return {
    over: false, screen: [...news, ...body].join('\n'), facts: facts4(state, me),
    actions: { ride: rideActions, ask: askActions, vote: voteActions }[state.phase](state, me),
  };
}

function rideActions(state, me) {
  const { points, idle, passLot, oilTells } = state.params;
  const actions = [{ id: 'stay', label: idle ? 'wait' : 'just look out of the window', default: true }];
  if (!idle) {
    const mates = matesOf(state, me).sort((a, b) => a.sim - b.sim);
    const pay = friendsOnly(state) ? `+${points.friend} with a friend, +${points.sim} with the same one again or with a sim` : `+${points.sim}`;
    if (mates.length) actions.push({ id: 'share', label: `share a plate of pakoras with one person here (${pay})${isFirst(state) || oilTells ? '' : '. You both get oily hands'}`, args: { name: mates.map((p) => p.name) } });
    for (const [id, way] of [['left', -1], ['right', 1]]) {
      const to = me.coach + way;
      if (coachExists(state, to)) actions.push({ id, label: `walk to the ${state.coaches[to]} (${crowd(state, to)})` });
    }
  }
  if (mayPull(state, me)) actions.push({ id: 'pull', label: 'PULL THE CHAIN here, now' });
  if (passLot && me.id === state.puller && state.step === 0 && !me.passed && friendsOnly(state) && (!state.order || laterTurns(state, me).length)) {
    actions.push({ id: 'pass', label: 'not me: somebody else shall be the puller of this round (once a game; nobody is told)' });
  }
  return actions;
}

// ---------- words ----------

function firstLines(state, me) {
  const { idle, pullFrom } = state.params;
  const mates = matesOf(state, me);
  const sims = mates.some((p) => p.sim) ? ' A sim is played by the computer.' : '';
  const secret = friendsOnly(state) ? 'One of your friends' : 'Somebody in this train';
  return [
    `You are in a train, in the ${state.coaches[me.coach]}, with ${listed(mates)}.${sims}`,
    `Every ${state.params.tick} seconds you do one thing: ${idle ? 'for now, just wait' : 'share pakoras with somebody here for points, or walk to the next coach'}.`,
    me.id === state.puller
      ? `YOU have a secret: you want to stop this train. From step ${pullFrom + 1} you get a button for it. Do it, and let nobody find out!`
      : `${secret} secretly wants to stop this train. When it stops, talk, and find out who did it.`,
  ];
}

function headLine(state) {
  const { params } = state;
  const what = {
    ride: `Step ${state.step + 1} of at most ${params.rideSteps}. ${state.step < params.pullFrom ? 'The train cannot be stopped yet.' : 'The train can be stopped now.'}`,
    ask: `The train stands. ${(params.askSteps - state.asked) * params.tick} s left to find out who did it: talk!`,
    vote: 'Last step: everybody points at the same time.',
  }[state.phase];
  return `Round ${state.round} of ${params.rounds}. ${what}`;
}

function roleLines(state, me) {
  const { points, idle, oilTells } = state.params;
  if (me.id === state.puller) {
    return ['YOU are the secret CHAIN PULLER of this round.', {
      ride: `Goal: pull the chain and get away (+${points.away}). Caught: you lose this round's points and ${-points.caught} more.`,
      ask: `Goal: look innocent. You may lie. Your hands are oily from the chain${oilTells ? '.' : ': say with whom you ate!'}`,
      vote: 'Goal: you are caught only if you get more fingers than anybody else.',
    }[state.phase]];
  }
  return [`You are a PASSENGER. ${friendsOnly(state) ? 'The puller is one of your friends, never a sim. Anybody can be it again.' : 'The puller is one of the other 7.'}`, {
    ride: idle ? 'Goal: see who is with you, until somebody stops the train.' : 'Goal: collect points, and know who is with you when the train stops.',
    ask: jury(state) ? 'Goal: the sims point too. Convince them who did it!' : 'Goal: find out who pulled the chain. The puller may lie.',
    vote: `Goal: point at the puller. Right finger: +${points.right}. Wrong finger: ${points.wrong}, and that person gets a chai.`,
  }[state.phase]];
}

function hintFor(state, me) {
  const { idle, oilTells } = state.params;
  const puller = me.id === state.puller;
  if (state.phase === 'ride' && puller && !idle) {
    if (oilTells) return state.step === 0 && 'Pull where many friends are.';
    return me.oily ? mayPull(state, me) && 'You ate, so oily hands prove nothing. Pull among friends.' : 'Eat first: the chain makes hands oily, pakoras too.';
  }
  if (state.phase !== 'ask' || state.asked) return null;
  if (puller) return 'Blame somebody at once: who is silent looks guilty.';
  return friendsOnly(state) ? 'Ask everybody: what were you doing when the train stopped?' : null;
}

function rideLines(state, me) {
  const mates = matesOf(state, me);
  const row = state.coaches.map((name, i) => (i === me.coach ? `[${name}: YOU${mates.length ? `, ${listed(mates)}` : ' alone'}]` : `${name} (${crowd(state, i)})`));
  return [`Train: ${row.join(' - ')}`, `${state.params.oilTells ? '' : `Your hands are ${me.oily ? 'oily' : 'clean'}. `}Points this round: ${me.chillar}.`];
}

function stopLines(state, me) {
  const { stop, params } = state;
  const here = state.coaches[stop.at[me.id]];
  const mates = others(state, me).filter((p) => stop.at[p.id] === stop.at[me.id]);
  const lines = [];
  if (stop.at[me.id] === stop.coach) lines.push(`The chain was pulled HERE, in the ${here}. ${mates.length ? `With you here: ${listed(mates)}` : 'You were alone here'}. The others know only that it was not in their coach.`);
  else lines.push(`The chain was pulled in ANOTHER coach. You were in the ${here}, ${mates.length ? `with ${listed(mates)}: innocent` : 'alone: nobody can say where you were'}.`);
  const to = state.people[stop.gave[me.id]];
  const from = seenGivers(state, me);
  const more = Object.values(stop.gave).filter((id) => id === me.id).length > from.length;
  const moment = [to && `you shared a plate with ${label(to)}`, from.length && `${from.map(label).join(' and ')} shared a plate with you, so did not pull`, more && 'somebody handed you a plate, but you were busy and did not see who'].filter(Boolean);
  if (moment.length) lines.push(`At that moment ${moment.join('; ')}.`);
  else if (me.id !== state.puller) lines.push('At that moment you shared no plate.');
  if (!params.oilTells) lines.push(`You saw eat before: ${me.sawDeliver.join(', ') || 'nobody'}.`);
  return [...lines, ...said(state)];
}

/** Whoever is busy with somebody else, or with the chain, does not see who hands them a plate in the noise. */
function seenGivers(state, me) {
  const { gave } = state.stop;
  const busy = me.id === state.puller || Boolean(gave[me.id]);
  return Object.keys(gave).filter((id) => gave[id] === me.id && (!busy || gave[me.id] === id)).map((id) => state.people[id]);
}

function facts4(state, me) {
  const facts = factsFor(state, me);
  facts.v4 = true;
  if (!me.sim && friendsOnly(state)) facts.others = facts.others.map((o) => ({ ...o, lot: humansOf(state).find((p) => p.name === o.name).lot }));
  if (state.stop) {
    const { gave } = state.stop;
    const inPool = (id) => facts.others.some((o) => o.name === state.people[id].name);
    facts.sure = seenGivers(state, me).filter((p) => inPool(p.id)).map((p) => p.name);
    facts.gave = gave[me.id] && inPool(gave[me.id]) ? state.people[gave[me.id]].name : null;
  }
  return facts;
}

// ---------- the end of a round: always the whole truth ----------

export function resultScreen4(state, me) {
  const { summary, stop, params } = state;
  const puller = state.people[state.puller];
  const you = me === puller;
  const lines = [];
  if (summary.end === 'on time') lines.push(`Nobody stopped the train. ${you ? 'YOU were' : `${label(puller)} was`} the puller and did not dare.`);
  else {
    const where = `in the ${state.coaches[stop.coach]}, with ${stop.mates || 'no'} other${stop.mates === 1 ? '' : 's'} there`;
    lines.push(summary.end === 'caught' ? `CAUGHT! It was ${you ? 'YOU' : label(puller)}, ${where}.` : `GOT AWAY with it: it was ${you ? 'YOU' : label(puller)}, ${where}!`);
    lines.push(`Fingers: ${summary.votes.map((v) => `${label(state.people[v.from])} at ${v.to ? label(state.people[v.to]) : 'nobody'}`).join('; ')}.`);
    if (summary.end === 'caught') lines.push(you ? 'Penalty: pick your announcement.' : `${label(puller)} is choosing an announcement for the whole train.`);
  }
  lines.push(`This round: ${humansOf(state).map((p) => `${p.name} ${signed(p.chillar)}`).join(', ')}.`);
  lines.push(`You: ${Object.entries(me.awards).map(([kind, { times, points }]) => `${AWARD_WORDS[kind](times)} (${signed(points)})`).join(', ') || 'nothing this time'}.`);
  lines.push(`All rounds: ${humansOf(state).map((p) => `${p.name} ${p.total}`).join(', ')}.`);
  if (state.round < params.rounds) lines.push(friendsOnly(state) ? 'Next: a new secret puller. It can be anybody, also the same one.' : 'Next: a new secret puller.');
  return lines.join('\n');
}
