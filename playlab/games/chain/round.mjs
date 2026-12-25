// Dealing a round, playing one step of it, and settling it.
import { makeRng } from '../../lib/rng.mjs';
import { ANNOUNCEMENTS, COACH_NAMES, SIM_NAMES } from './content.mjs';
import { bots } from './bots.mjs';
import { view } from './screens.mjs';
import { drawTurns, rideShare, swapTurns } from './ride3.mjs';
import { rideTogether, seatTogether, servePlates } from './ride4.mjs';
import { rideOnePlate, seatFriends } from './ride5.mjs';
import { award, log, tell, tellAll } from './turn.mjs';
import { roundsOf } from './variants.mjs';
import { all, byName, coachesOfHalf, guardsOf, halfOf, humansOf, steps, investigates, label, matesOf } from './state.mjs';

const ANNOUNCEMENT_CHOICES = 3;

// ---------- dealing ----------

export function setup({ players, seed, params }) {
  const taken = new Set(players.map((p) => p.name.toLowerCase()));
  const rounds = roundsOf(params, players.length);
  const state = { rounds, params: rounds[0], seed, round: 0, step: 0, phase: 'ride', humans: players.map((p) => p.id), people: {}, puller: null, speaker: null, order: null, told: [], hidden: false };
  const add = (id, name, sim) => { state.people[id] = { id, name, sim, total: 0, turns: 0, passed: false, memory: {} }; };
  for (const { id, name } of players) add(id, name, false);
  for (let i = 0; Object.keys(state.people).length < state.params.travellers; i++) {
    add(`sim-${i + 1}`, taken.has(SIM_NAMES[i].toLowerCase()) ? `${SIM_NAMES[i]} ji` : SIM_NAMES[i], true);
  }
  // One round of v3 is enough: then the whole game has fixed turns.
  if (rounds.some((r) => r.turns === 'once')) state.order = drawTurns(state, makeRng(`${seed}:turns`), rounds.length);
  startRound(state);
  return state;
}

/** The lots everybody can work out: humans count more, and less after each turn. */
export const lotOf = (params, person) => (person.sim ? params.simLot : params.humanLot) / 2 ** person.turns;

/** v5: whoever pulled in the last round has no lot, whoever pulled before a smaller one. Of three friends the last puller stays in, else a passenger could be certain. */
function lotNow(state, person) {
  const { params, humans, told } = state;
  if (!params.lotAfter || person.sim) return lotOf(params, person);
  if (humans.length !== 3 && told.at(-1)?.puller === person.id) return 0;
  return params.humanLot * (person.turns ? params.lotAfter[humans.length] ?? params.lotAfter.more : 1);
}

function drawPuller(state, rng) {
  if (state.order) return state.order[state.round - 1];
  if (state.humans.length === 1) { // alone there is nobody to keep the secret from: take turns
    const sims = all(state).filter((p) => p.sim).map((p) => p.id);
    return state.round % 2 ? rng.pick(sims) : state.humans[0];
  }
  const people = all(state);
  let left = rng() * people.reduce((sum, p) => sum + lotNow(state, p), 0);
  return (people.find((p) => (left -= lotNow(state, p)) < 0) ?? people.at(-1)).id;
}

/** A coach, or with plates for people the id of somebody who is not here. */
function newErrand(state, person, rng) {
  if (state.params.errands === 'person') {
    const away = all(state).filter((p) => p.coach !== person.coach);
    return away.length ? rng.pick(away).id : null; // all in one coach: ask again next step
  }
  return rng.pick(state.coaches.map((_, i) => i).filter((i) => Math.abs(i - person.coach) >= state.params.errandMin));
}

function startRound(state) {
  state.round += 1;
  state.params = state.rounds[state.round - 1];
  const { params } = state;
  // Seeded by round and not by step, so that every variant gets the same deal.
  const rng = makeRng(`${state.seed}:round:${state.round}`);
  const people = all(state);
  Object.assign(state, {
    phase: 'ride', step: 0, puller: drawPuller(state, rng), stop: null, asked: 0, says: [], summary: null, recent: [],
    coaches: (params.stableRow ? COACH_NAMES : rng.shuffle(COACH_NAMES)).slice(0, params.coaches),
    stats: { delivered: 0, watches: 0, vouches: 0, lies: 0, blames: 0, looks: 0 },
  });
  for (const person of people) {
    Object.assign(person, {
      lot: lotNow(state, person), why: [], finger: null, coach: rng.int(state.coaches.length), oilUntil: -1, oily: false, watching: false, watched: false, guards: null, met: {},
      chillar: 0, awards: {}, news: [], saw: {}, sawDeliver: [], away: false, choices: null, looked: false, shared: [],
    });
    if (params.errands !== 'person') person.errand = newErrand(state, person, rng);
  }
  if (params.errands === 'person') for (const person of people) person.errand = newErrand(state, person, rng); // now everybody has a place
  if (params.startTogether) (params.oneGroup ? seatFriends : seatTogether)(state, rng);
  meet(state);
  // Only now, so that the lots on the screens are those of this draw.
  state.people[state.puller].turns += 1;
  for (const person of people) tell(person, `Round ${state.round}. The train leaves${state.round > 1 ? ', and there is a new secret chain puller' : ''}.`);
  if (state.speaker) for (const person of people) tell(person, `Loudspeaker, ${label(state.people[state.speaker.id])}: "${state.speaker.text}"`);
}

/** Remembers, for the argument, who was with whom in how many steps. */
function meet(state) {
  for (const p of all(state)) for (const mate of matesOf(state, p)) p.met[mate.name] = (p.met[mate.name] ?? 0) + 1;
}

// ---------- one step ----------

export function step(previous, moves, rng) {
  const state = structuredClone(previous);
  const turn = { state, moves: { ...moves }, rng, events: [] };
  for (const person of all(state)) {
    if (person.sim) turn.moves[person.id] = bots[state.params.simPolicy](view(state, person.id), person.memory, rng);
  }
  state.recent = [];
  for (const person of all(state)) {
    person.news = [];
    person.away = Boolean(turn.moves[person.id].away);
  }
  ({ ride, ask, vote, result: afterResult })[state.phase](turn);
  return { state, events: turn.events };
}

function ride(turn) {
  const { state, moves } = turn;
  const actionOf = (p) => moves[p.id].action;
  for (const p of all(state)) {
    p.watching = actionOf(p) === 'watch';
    if (p.watching) state.stats.watches += 1;
  }
  const puller = state.people[state.puller];
  if (actionOf(puller) === 'pass') (state.order ? swapTurns : passLot)(turn, puller);
  if (state.params.ride === 'one plate') {
    if (rideOnePlate(turn, puller)) return pull(turn, puller);
    meet(state);
    if (state.step >= state.params.rideSteps) onTime(turn);
    return;
  }
  if (['pull', 'pull-share'].includes(actionOf(puller))) {
    // v6: one hand at the chain, the other one gives a plate.
    if (actionOf(puller) === 'pull-share') moves[puller.id] = { ...moves[puller.id], action: 'share' };
    if (['plates', 'free plates'].includes(state.params.ride)) servePlates(turn, true);
    return pull(turn, puller);
  }
  if (['share', 'plates', 'free plates'].includes(state.params.ride)) {
    (state.params.ride === 'share' ? rideShare : rideTogether)(turn);
    meet(state);
    if (state.step >= state.params.rideSteps) onTime(turn);
    return;
  }

  const before = Object.fromEntries(all(state).map((p) => [p.id, p.coach]));
  for (const p of all(state)) p.coach += { left: -1, right: 1 }[actionOf(p)] ?? 0;
  for (const p of all(state)) {
    p.watched = p.watching;
    if (state.params.clear) seeOthersWalk(state, p, before);
    p.guards = p.watching && state.params.watch === 'guard' ? p.coach : null;
    if (p.watching && state.params.watch !== 'guard') for (const mate of matesOf(state, p)) if (!['left', 'right'].includes(actionOf(mate))) tell(mate, `${label(p)} kept an eye on the chain here.`);
  }
  if (state.params.errands === 'person') serveAll(turn, before);
  else for (const p of all(state)) if (state.params.errands && p.coach === p.errand) deliver(turn, p);
  if (!state.params.errands) for (const p of all(state)) if (turn.rng.chance(state.params.snackP)) snack(turn, p);
  state.step += 1;
  for (const p of all(state)) {
    p.oily = p.oilUntil >= state.step;
    p.sawDeliver = Object.keys(p.saw).filter((name) => p.saw[name] >= state.step);
  }
  meet(state);
  if (state.step >= state.params.rideSteps) onTime(turn);
}

function deliver(turn, person) {
  const { state, rng } = turn;
  const { params } = state;
  award(person, 'deliver', params.points.deliver);
  person.oilUntil = state.step + state.params.oilSteps;
  state.stats.delivered += 1;
  person.errand = newErrand(state, person, rng);
  tell(person, `Plate delivered: +${params.points.deliver}.${state.params.oilSteps ? ' Your hands are oily for a while.' : ''}`);
  for (const mate of matesOf(state, person)) {
    tell(mate, `${label(person)} delivered pakoras here.`);
    if (state.params.oilSteps) mate.saw[person.name] = person.oilUntil;
  }
  log(turn, 'deliver', [person.id], `${label(person)} delivered in the ${state.coaches[person.coach]}.`);
}

/** Who left, who came and who walked along: something to notice in every step, and to remember. */
function seeOthersWalk(state, me, before) {
  const rest = all(state).filter((p) => p !== me);
  const [was, is] = [before[me.id], me.coach];
  const left = rest.filter((p) => before[p.id] === was && p.coach !== was && p.coach !== is);
  if (left.length) tell(me, `${left.map(label).join(' and ')} walked off.`);
  const came = was === is ? rest.filter((p) => p.coach === is && before[p.id] !== is) : [];
  if (came.length) tell(me, `${came.map(label).join(' and ')} came in.`);
  const along = was !== is ? rest.filter((p) => p.coach === is && before[p.id] === was) : [];
  if (along.length) tell(me, `${along.map(label).join(' and ')} walked with you.`);
}

/** Two who walk towards each other meet in the door. */
const meetNow = (p, q, before) => p.coach === q.coach || (p.coach === before[q.id] && q.coach === before[p.id]);

/** Everybody who meets the one their plate is for hands it over. */
function serveAll(turn, before) {
  const { state, rng } = turn;
  const { points, oilSteps } = state.params;
  for (const p of all(state)) {
    const eater = state.people[p.errand];
    if (eater && !meetNow(p, eater, before)) continue;
    if (eater) {
      award(p, 'deliver', points.deliver);
      state.stats.delivered += 1;
      eater.oilUntil = state.step + oilSteps;
      tell(p, `${label(eater)} eats your pakoras: +${points.deliver}.`);
      tell(eater, `${label(p)} feeds you pakoras: your hands are oily for ${steps(oilSteps)}.`);
      for (const mate of new Set([eater, p, ...matesOf(state, eater), ...matesOf(state, p)])) {
        if (mate !== eater) mate.saw[eater.name] = eater.oilUntil;
        if (mate !== p && mate !== eater) tell(mate, `${label(p)} feeds ${label(eater)} pakoras.`);
      }
      log(turn, 'deliver', [p.id, eater.id], `${label(p)} fed ${label(eater)} in the ${state.coaches[p.coach]}.`);
    }
    p.errand = newErrand(state, p, rng);
  }
}

/** The lot goes to somebody else by the usual draw. Only the two of them ever know. */
function passLot(turn, puller) {
  const { state, rng } = turn;
  const rest = all(state).filter((p) => p !== puller);
  let left = rng() * rest.reduce((sum, p) => sum + p.lot, 0);
  const next = rest.find((p) => (left -= p.lot) < 0) ?? rest.at(-1);
  puller.turns -= 1;
  puller.passed = true;
  next.turns += 1;
  state.puller = next.id;
  state.stats.passed = 1;
  tell(puller, 'You passed the lot on. Somebody else is the chain puller now, and you do not know who.');
  tell(next, 'The secret lot was passed on to you: YOU are the chain puller now.');
  log(turn, 'pass-lot', [puller.id], `${label(puller)} passed the lot on to ${label(next)}.`);
}

/** Without errands the pakoras come by themselves, so that the hands tell as little as ever. */
function snack({ state }, person) {
  person.oilUntil = state.step + state.params.oilSteps;
  tell(person, 'Somebody passes you a pakora. Your hands are oily for a while.');
}

/** Who had just picked each other when the chain was pulled: they can swear for each other. */
function pairsOf({ state, moves }) {
  const wish = (id) => (moves[id].action === 'share' ? byName(state, moves[id].args.name).id : null);
  return Object.fromEntries(state.humans.filter((id) => wish(id) && !state.people[wish(id)].sim && wish(wish(id)) === id).map((id) => [id, wish(id)]));
}

function pull(turn, puller) {
  const { state, rng } = turn;
  const { params } = state;
  const mates = matesOf(state, puller);
  const seenBy = { true: mates, all: all(state).filter((p) => p !== puller) }[params.watch]?.filter((p) => p.watching) ?? [];
  puller.oily = true;
  const told = params.fog ? rng.int(state.coaches.length) : puller.coach;
  state.stop = {
    step: state.step, coach: puller.coach, guarded: Object.fromEntries(state.coaches.map((_, i) => [i, params.watch === 'guard' && guardsOf(state, i).length > 0])), places: params.vagueGuard ? coachesOfHalf(state, halfOf(state, told)) : [told],
    at: Object.fromEntries(all(state).map((p) => [p.id, p.coach])), seenBy: seenBy.map((p) => p.id), mates: mates.length,
  };
  state.phase = 'ask';
  if (params.tellCoach) {
    state.stop.pairs = params.swear ? pairsOf(turn) : {};
    state.stop.gave = turn.gave ?? {};
    for (const p of all(state)) {
      p.news = [];
      tell(p, 'SCREECH! Somebody pulled the chain! The train stops.');
      if (params.ride === 'free plates' && ['left', 'right'].includes(turn.moves[p.id].action)) tell(p, 'You wanted to walk, but you did not get away in time.');
    }
    log(turn, 'pull', [puller.id], `${label(puller)} pulled the chain in the ${state.coaches[puller.coach]}, ${mates.length} others there.`);
    return;
  }
  const where = params.vagueGuard ? `in the ${halfOf(state, told)} half of the train` : `in the ${state.coaches[told]}`;
  tellAll(state, `SCREECH! Somebody pulled the chain ${where}! The train stops. All meet at the chai stall.`);
  for (const p of seenBy) tell(p, `You were watching the chain: it was ${label(puller)}!`);
  log(turn, 'pull', [puller.id], `${label(puller)} pulled the chain in the ${state.coaches[puller.coach]}, ${mates.length} others there, seen by ${seenBy.length}.`);
}

function ask(turn) {
  const { state, moves, rng } = turn;
  for (const p of rng.shuffle(all(state))) {
    const { action, args } = moves[p.id];
    const target = args?.name && byName(state, args.name);
    if (!target) continue;
    if (action === 'point') {
      p.finger = target.id;
      log(turn, 'point', [p.id], `${label(p)} has pointed.`);
      continue;
    }
    if (action === 'look') p.looked = true;
    const said = { kind: action, from: p.name, to: target.name, step: state.asked };
    const who = [p.id, target.id];
    let text;
    if (action === 'vouch') {
      text = `${label(p)}: "${label(target)} was with me, far from the chain."`;
      state.stats.vouches += 1;
      if (state.stop.at[p.id] !== state.stop.at[target.id]) state.stats.lies += 1;
    } else if (action === 'blame') {
      text = `${label(p)}: "It was ${label(target)}!"`;
      state.stats.blames += 1;
    } else {
      said.oily = state.params.fog ? rng.chance(0.5) : target.oily;
      text = `${label(p)} looks at the hands of ${label(target)}: ${said.oily ? 'OILY!' : 'clean.'}`;
      state.stats.looks += 1;
    }
    said.text = text;
    state.says.push(said);
    log(turn, action, who, text);
  }
  state.asked += 1;
  const allPointed = state.params.pointEarly && humansOf(state).every((p) => p.finger);
  // Where the sims judge too, they need one more step for it.
  if (allPointed && !all(state).some((p) => p.sim && investigates(state, p))) return vote(turn);
  if (allPointed || state.asked >= state.params.askSteps) state.phase = 'vote';
}

/** Nobody else has more fingers; when strict, nobody has as many either. */
function isCaught({ params, puller }, fingers) {
  const mine = fingers[puller] ?? 0;
  const most = Math.max(0, ...Object.entries(fingers).filter(([id]) => id !== puller).map(([, n]) => n));
  return mine > 0 && (params.net === 'strict' ? mine > most : mine >= most);
}

function vote(turn) {
  const { state, moves } = turn;
  const { points } = state.params;
  const puller = state.people[state.puller];
  const voters = all(state).filter((p) => investigates(state, p));
  const fingers = {};
  const votes = [];
  for (const p of voters) {
    const target = p.finger ? state.people[p.finger] : moves[p.id].action === 'point' ? byName(state, moves[p.id].args.name) : null;
    votes.push({ from: p.id, to: target?.id ?? null });
    if (!target) continue;
    fingers[target.id] = (fingers[target.id] ?? 0) + 1;
    if (target === puller) award(p, 'right', points.right, 'right finger');
    else {
      award(p, 'wrong', points.wrong, `chai for ${target.name}, wrong finger`);
      if (!points.oneChai || !target.awards.chai) award(target, 'chai', -points.wrong, `chai from ${label(p)}, who pointed at them wrongly`);
    }
  }
  const caught = isCaught(state, fingers);
  if (!caught) award(puller, 'away', points.away, 'got away');
  else if (points.caught) {
    award(puller, 'lost', -puller.chillar);
    puller.why = [];
    award(puller, 'caught', points.caught, 'caught, and the rest of the round is gone');
  }
  if (caught) puller.caught = true;
  settle(turn, caught ? 'caught' : 'away', votes);
}

function onTime(turn) {
  const { state } = turn;
  for (const p of all(state)) if (p.id !== state.puller) award(p, 'onTime', state.params.points.onTime, 'train on time');
  settle(turn, 'on time', []);
}

// ---------- the end of a round ----------

function settle(turn, end, votes) {
  const { state } = turn;
  const { params, stop } = state;
  const puller = state.people[state.puller];
  if (state.phase === 'vote') state.asked += 1;
  const steps = stop ? stop.step + 1 + (params.pointEarly ? state.asked : params.askSteps + 1) : state.step;
  state.speaker = null;
  if (end === 'caught') puller.choices = turn.rng.shuffle(ANNOUNCEMENTS).slice(0, ANNOUNCEMENT_CHOICES);
  state.summary = { end, votes };
  state.told.push({ round: state.round, puller: puller.id, end });
  for (const p of all(state)) p.total += p.chillar;
  state.hidden = Boolean(params.secretAway && end !== 'caught');
  if (state.hidden) for (const p of all(state)) p.secret = (p.secret ?? 0) + p.chillar;
  const fair = votes.filter((v) => v.from !== puller.id);
  log(turn, 'round-end', [], `Round ${state.round}: ${label(puller)} was the puller, ${end}.`, {
    stats: {
      ...state.stats, rules: params.rules, end, puller: puller.id, humanChillar: Object.fromEntries(humansOf(state).map((p) => [p.id, p.chillar])), length: steps * params.tick, pullStep: stop ? stop.step + 1 : null, mates: stop?.mates ?? null, seen: Boolean(stop?.seenBy.length),
      humanPuller: !puller.sim, friends: stop ? matesOf(state, puller).filter((p) => !p.sim).length : null, friendsOily: percentOily(state, puller), fingers: fair.length, right: fair.filter((v) => v.to === puller.id).length, nobody: fair.filter((v) => !v.to).length,
      oily: all(state).filter((p) => p.oily).length, travellers: all(state).length,
      pullerChillar: puller.chillar, passengerChillar: all(state).filter((p) => p !== puller).reduce((s, p) => s + p.chillar, 0) / (all(state).length - 1),
    },
  });
  state.phase = 'result';
}

/** Of the innocent humans, or alone of everybody else. */
function percentOily(state, puller) {
  const rest = (state.humans.length > 1 ? humansOf(state) : all(state)).filter((p) => p !== puller);
  return (100 * rest.filter((p) => p.oily).length) / rest.length;
}

function afterResult(turn) {
  const { state, moves } = turn;
  const puller = state.people[state.puller];
  if (state.summary.end === 'caught') {
    const n = Number(moves[puller.id].action.match(/^announce-(\d)$/)?.[1] ?? 1);
    state.speaker = { id: puller.id, text: puller.choices[n - 1] };
    log(turn, 'announce', [puller.id], `${label(puller)}: "${state.speaker.text}"`);
  }
  if (state.round < state.rounds.length) startRound(state);
  else state.phase = 'over';
}
