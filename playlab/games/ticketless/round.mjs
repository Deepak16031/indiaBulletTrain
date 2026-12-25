// Dealing a round, playing one step of it, and settling it.
import { makeRng } from '../../lib/rng.mjs';
import { ASK_LINE, CALLS, CAUGHT_LINES, COACH_NAMES, EXCUSES, SIM_RIDERS, SIM_TT, SPARE_COACH_NAMES, VALID_LINE } from './content.mjs';
import { sims } from './bots.mjs';
import { callsRule, hintsFor, view } from './screens.mjs';
import { roundsOf } from './variants.mjs';
import { canStamp, freeRiders, humansOf, inTunnel, isAtRisk, isDue, isTT, label, LEFT, RIGHT, ridersOf, ticketless, ttGap, ttsOf } from './state.mjs';

const TWO_CAPS_FROM = 6; // humans; smaller groups always have one TT
const SAMOSA_STEPS = 2; // a tip pays when the catch comes within this many steps

// ---------- dealing ----------

export function setup({ players, seed, params }) {
  const taken = new Set(players.map((p) => p.name.toLowerCase()));
  const spare = [...SIM_RIDERS, SIM_TT].map((n) => (taken.has(n.toLowerCase()) ? `${n} ji` : n));
  const rounds = roundsOf(params);
  const state = {
    rounds, params: rounds[0], seed, round: 0, phase: 'play', humans: players.map((p) => p.id),
    simNames: spare.slice(0, -1), simTT: spare.at(-1), people: {},
  };
  for (const { id, name } of players) state.people[id] = { id, name, sim: false, total: 0, hintsSeen: [] };
  startRound(state);
  return state;
}

/** Who wears the caps: the humans in boarding order; a lone human rides first. */
function ttsOfRound(state, number) {
  const { humans, params } = state;
  const round = params.sameTT ? 1 : number;
  if (humans.length === 1) return [round % 2 ? 'sim-tt' : humans[0]];
  const caps = humans.length >= TWO_CAPS_FROM ? params.tts : 1;
  return Array.from({ length: caps }, (_, i) => humans[((round - 1) * caps + i) % humans.length]);
}

function startRound(state) {
  state.round += 1;
  state.params = state.rounds[state.round - 1];
  const { params } = state;
  // Seeded by round and not by step, so that every variant gets the same deal.
  const rng = makeRng(`${state.seed}:round:${state.round}`);
  state.tts = ttsOfRound(state, state.round);
  state.people = Object.fromEntries(humansOf(state).map((p) => [p.id, p]));
  const addSim = (id, name) => { state.people[id] = { id, name, sim: true, total: 0, hintsSeen: [], memory: {} }; };
  if (state.tts.includes('sim-tt')) addSim('sim-tt', state.simTT);
  for (let i = 0; ridersOf(state).length < params.minRiders; i++) addSim(`sim-${i + 1}`, state.simNames[i]);

  const riders = ridersOf(state);
  const count = params.coaches[riders.length];
  const names = [...rng.shuffle(COACH_NAMES), ...SPARE_COACH_NAMES].slice(0, count);
  const dealt = rng.shuffle(riders.map((p) => p.id)).slice(0, params.wt[riders.length]);
  const again = params.sameTickets && state.firstDeal?.every((id) => riders.some((p) => p.id === id));
  const bare = again ? state.firstDeal : dealt;
  state.firstDeal ??= bare;
  Object.assign(state, {
    phase: 'play', step: 0, coaches: names, recent: [], afterTunnel: false,
    flashes: [], tipsForTT: [], swaps: [],
    passes: [], tips: [], excuses: [], summary: null,
    slots: bare.map((id) => ({ dealtTo: id, met: false, fate: null })),
    stats: { firstCheck: null, checks: 0, wrong: 0, bolts: 0, fakes: 0, blocks: 0, whistles: 0, ttAlone: 0, wtSteps: 0, wtNear: 0 },
  });
  const middle = Math.floor(count / 2);
  for (const person of Object.values(state.people)) {
    const slot = bare.indexOf(person.id);
    const [firstHic, start] = [1 + rng.int(2), rng.int(count)];
    Object.assign(person, {
      coach: params.randomStart ? start : middle, chillar: 0, pending: 0, awards: {}, away: false, news: [], hint: null, hintsBefore: [],
      ticket: slot === -1, slot: slot === -1 ? null : slot, caught: false, excuses: null,
      nextHic: slot === -1 ? null : firstHic, stamps: [], lastStamp: null, bolted: false, tipped: false, blockedAt: null,
      fakesLeft: params.fakes, passesMade: 0, heard: [], held: false, caughtBy: null, sealedBy: null,
    });
    award(person, 'gift', params.startChillar);
    if (slot !== -1 && params.hicMode === 'random') person.nextHic = 1; // from here on it can happen
    if (isTT(state, person)) {
      Object.assign(person, {
        checksLeft: Math.ceil(params.checks[riders.length] / state.tts.length), whistlesLeft: params.whistle, frozenUntil: -1,
        notes: {}, ...noImpressions(),
      });
    }
  }
  for (const person of Object.values(state.people)) tell(person, 'train', 'start', welcome(state, person));
  setHints(state);
}

/** The first line of a round: what changed for you. */
function welcome(state, person) {
  const { params } = state;
  const start = state.round === 1 ? 'The first round.' : 'New round. This time';
  const again = params.sameTT && state.round > 1 ? ' again' : '';
  const others = ttsOf(state).filter((p) => p !== person).map(label).join(' and ');
  const rest = params.freeSpeech ? '' : ` ${callsRule}`;
  if (isTT(state, person)) return `${again ? 'New round.' : start} YOU are the TT${again}, the ticket checker${others ? `, together with ${others}` : ''}.${rest}`;
  const ticket = !params.ownTicket ? 'cannot see your own ticket' : person.ticket ? 'have a ticket' : 'have NO ticket';
  return `${start} ${state.round === 1 ? 'You' : 'you'} ${ticket}. ${others} ${state.tts.length > 1 ? 'are the TTs, the ticket checkers' : `is the TT${again}, the ticket checker`}.${rest}`;
}

/** What a TT noticed in the last step, for the bots. */
const noImpressions = () => ({ hicsHere: [], hicsNextDoor: [], proven: [], sawRun: [] });

/**
 * where: train (everybody was told), coach (seen here) or next (heard through
 * the door). names: whom or which place it is about, for screens without words.
 */
const tell = (person, where, kind, text, names = []) => person.news.push({ where, kind, text, names });

function setHints(state) {
  for (const person of humansOf(state)) {
    person.hint = null;
    if (inTunnel(state) || state.params.cryptic) continue;
    const now = hintsFor(state, person).filter(([, applies]) => applies);
    // Only what is new on this screen, and each hint once a game.
    const [id, , text] = now.find(([hint]) => !person.hintsBefore.includes(hint) && !person.hintsSeen.includes(hint)) ?? [];
    person.hint = text ?? null;
    person.hintsBefore = now.map(([hint]) => hint);
    if (id) person.hintsSeen.push(id);
  }
}

// ---------- one step ----------

export function step(previous, moves, rng) {
  const state = structuredClone(previous);
  if (state.phase === 'summary') {
    startRound(state);
    return { state, events: [] };
  }
  if (inTunnel(state)) return tunnel(state);
  const all = { ...moves };
  for (const person of Object.values(state.people)) {
    if (person.sim) all[person.id] = sims[state.params.simPolicy](view(state, person.id), person.memory, rng);
  }
  const thrown = jolts(state, all, rng);
  const turn = { state, moves: all, rng, events: [], start: {}, checked: new Set(), shut: new Set() };
  for (const person of Object.values(state.people)) {
    turn.start[person.id] = person.coach;
    person.news = [];
    person.held = false;
    person.away = Boolean(all[person.id].away);
  }
  Object.assign(state, { flashes: [], tipsForTT: [], swaps: [], recent: [], afterTunnel: false });
  for (const tt of ttsOf(state)) Object.assign(tt, noImpressions());
  measure(state);

  listen(turn);
  excuses(turn);
  whistles(turn);
  checks(turn);
  passes(turn);
  tips(turn);
  stamps(turn);
  const blocked = blocks(turn);
  walk(turn, blocked);
  land(turn, thrown);
  hiccups(turn);
  return endOfStep(turn);
}

function endOfStep(turn) {
  const { state } = turn;
  state.step += 1;
  const why = endOfRound(state);
  if (why) settle(turn, why);
  else setHints(state);
  return { state, events: turn.events };
}

/**
 * A step in which nothing can happen. What was seen before it (hiccups, flashes,
 * tips) was on its screen already; the bots find it in the facts after it.
 */
function tunnel(state) {
  measure(state);
  Object.assign(state, { recent: ['The train is in a tunnel.'], afterTunnel: true });
  for (const person of Object.values(state.people)) {
    Object.assign(person, { news: [], away: false });
    tell(person, 'train', 'tunnel', 'The tunnel is over. Nothing happened in it.');
  }
  return endOfStep({ state, events: [] });
}

/** Everything is on the screens already, so the log's events are addressed to nobody. */
function log(turn, kind, who, text, more = {}) {
  turn.events.push({ kind, who, text, to: [], round: turn.state.round, ...more });
  turn.state.recent.push(text);
}

/** Chillar with its reason, so that the summary can explain every point. Later = shown only when the round ends. */
function award(person, kind, points, { later = false } = {}) {
  if (!points) return;
  person.awards[kind] ??= { times: 0, points: 0 };
  person.awards[kind].times += 1;
  person.awards[kind].points += points;
  if (later) person.pending += points;
  else person.chillar += points;
}

const actors = ({ state, moves }, action) => Object.values(state.people).filter((p) => moves[p.id].action === action);
const byName = (state, name) => Object.values(state.people).find((p) => p.name === name);
const witnesses = ({ state, start }, coach) => Object.values(state.people).filter((p) => start[p.id] === coach);
const tellTrain = (state, kind, text, names) => Object.values(state.people).forEach((p) => tell(p, 'train', kind, text, names));

/** Who loses the move of this step to a jolt. Choosing an excuse is spared. */
function jolts({ params, people }, all, rng) {
  if (!params.jolt) return [];
  const thrown = Object.values(people).filter((p) => !p.excuses && rng.chance(params.jolt));
  for (const { id } of thrown) all[id] = { ...all[id], action: 'stay', args: {} };
  return thrown.map((p) => p.id);
}

function land(turn, thrown) {
  const { state, rng, start } = turn;
  for (const id of thrown) {
    const person = state.people[id];
    if (person.excuses) continue; // caught in this very step
    person.coach = rng.pick(state.coaches.map((_, i) => i).filter((c) => c !== person.coach));
    const place = state.coaches[person.coach];
    for (const p of witnesses(turn, start[id])) {
      tell(p, 'coach', 'jolt', p === person
        ? `The train jolts! You are thrown into the ${place}, and the move you chose is lost.`
        : `The jolt throws ${label(person)} into the ${place}.`, [label(person), place]);
    }
    log(turn, 'jolt', [id], `${label(person)} was thrown into the ${place}.`);
  }
}

function measure(state) {
  const { stats } = state;
  const caps = ttsOf(state);
  stats.ttAlone += caps.filter((tt) => !freeRiders(state).some((p) => p.coach === tt.coach)).length / caps.length;
  for (const person of ticketless(state)) {
    const near = ttGap(state, person) !== null;
    stats.wtSteps += 1;
    if (near) stats.wtNear += 1;
    if (near && isDue(state, person)) state.slots[person.slot].met = true;
  }
}

/** Without free speech only the five calls are allowed. */
function listen(turn) {
  const { state, moves } = turn;
  if (state.params.freeSpeech) return;
  for (const person of humansOf(state)) {
    const { say } = moves[person.id];
    if (!say || CALLS.includes(say)) continue;
    tell(person, 'train', 'say-dropped', `That is not one of the five calls: it does not count. ${callsRule}`);
    log(turn, 'say-dropped', [person.id], `${person.name} said something that is not one of the calls.`);
  }
}

function excuses(turn) {
  const { state, moves } = turn;
  for (const person of ridersOf(state)) {
    const [, n] = moves[person.id].action.match(/^excuse-(\d+)$/) ?? [];
    if (!n) continue;
    const text = EXCUSES[person.excuses[n - 1]];
    person.excuses = null;
    state.excuses.push({ id: person.id, text });
    tellTrain(state, 'excuse', `${label(person)} to the TT: "${text}"`, [label(person)]);
    log(turn, 'excuse', [person.id], `${label(person)}: "${text}"`);
  }
}

const isBolting = ({ moves }, person) => /^bolt-/.test(moves[person.id].action);

function whistles(turn) {
  const { state } = turn;
  for (const tt of actors(turn, 'whistle')) {
    tt.whistlesLeft -= 1;
    state.stats.whistles += 1;
    turn.shut.add(tt.coach);
    const text = `SEETI! ${label(tt)} blows the whistle in the ${state.coaches[tt.coach]}. Nobody walks out!`;
    tellTrain(state, 'whistle', text, [label(tt), state.coaches[tt.coach]]);
    log(turn, 'whistle', [tt.id], text);
  }
}

const checks = (turn) => actors(turn, 'check').forEach((tt) => check(turn, tt));

function check(turn, tt) {
  const { state, moves, rng, start } = turn;
  const { points, wrongFreeze } = state.params;
  const target = byName(state, moves[tt.id].args.name);
  const who = [tt.id, target.id];
  const names = [label(tt), label(target)];
  const { stats } = state;
  stats.firstCheck ??= state.step;
  if (target.caught) { // the other TT was faster
    tell(tt, 'coach', 'caught-before', `${label(target)} is caught already. You keep the check.`, names);
    return;
  }
  if (isBolting(turn, target)) {
    tell(tt, 'coach', 'check-bolted', `${label(target)} ran before you could check. You keep the check.`, names);
    log(turn, 'check-bolted', who, `${label(target)} bolted from the check.`);
    return;
  }
  turn.checked.add(target.id);
  tt.checksLeft -= 1;
  stats.checks += 1;
  if (state.params.sealed) {
    seal(turn, tt, target);
    return;
  }
  const savedNow = ridersOf(state).some((p) => p.ticket && !p.caught && moves[p.id].action === 'pass' && moves[p.id].args.name === target.name);
  if (target.ticket || savedNow) {
    stats.wrong += 1;
    award(tt, 'wrong', points.wrong);
    tt.frozenUntil = state.step + wrongFreeze;
    tt.proven.push(target.name);
    for (const p of witnesses(turn, start[tt.id])) tell(p, 'coach', 'valid', `${label(tt)} to ${label(target)}: "${ASK_LINE}" ... "${VALID_LINE}"`, names);
    log(turn, 'valid', who, `${label(tt)} checked ${label(target)}: valid ticket.`);
    return;
  }
  markCaught(state, tt, target);
  const lost = state.params.loseAll ? target.chillar : 0;
  award(target, 'lost', -lost);
  if (!state.params.sitOut) target.excuses = rng.shuffle(EXCUSES.map((_, i) => i)).slice(0, state.params.excuses);
  const line = rng.pick(CAUGHT_LINES);
  for (const p of Object.values(state.people)) {
    tell(p, 'train', 'caught', p === target
      ? `CAUGHT! The TT checked you and you had no ticket. ${label(tt)}: "${line}"${lost ? ` You lose your ${lost} chillar of this round.` : ''}`
      : `CAUGHT! ${label(tt)} checked ${label(target)}, who had no ticket: "${line}"`, names);
  }
  log(turn, 'caught', who, `${label(tt)} caught ${label(target)}.`);
  payTips(state, target);
}

function markCaught(state, tt, target) {
  Object.assign(target, { caught: true, nextHic: null, caughtBy: tt.id });
  state.slots[target.slot].fate = 'caught';
  award(tt, 'catch', state.params.points.catch);
}

function payTips(state, target) {
  for (const tip of state.tips) {
    if (tip.to !== target.id || state.step - tip.step > SAMOSA_STEPS) continue;
    tip.paid = true;
    award(state.people[tip.from], 'samosa', state.params.points.samosa, { later: true });
  }
}

/** The check counts now, but everybody (the TT too) learns the result when the round ends. */
function seal(turn, tt, target) {
  const { state, start } = turn;
  target.sealedBy = tt.id;
  if (target.ticket) {
    state.stats.wrong += 1;
    award(tt, 'wrong', state.params.points.wrong, { later: true });
  } else payTips(state, target);
  const text = `${label(tt)} to ${label(target)}: "${ASK_LINE}" The answer goes into an envelope until the round ends.`;
  for (const p of witnesses(turn, start[tt.id])) tell(p, 'coach', 'sealed', text, [label(tt), label(target)]);
  log(turn, 'sealed', [tt.id, target.id], `${label(tt)} checked ${label(target)} (${target.ticket ? 'valid' : 'no ticket'}), sealed.`);
}

function openEnvelopes(turn) {
  const { state } = turn;
  for (const person of ticketless(state).filter((p) => p.sealedBy)) {
    const tt = state.people[person.sealedBy];
    markCaught(state, tt, person);
    log(turn, 'caught', [tt.id, person.id], `${label(tt)} caught ${label(person)}: the envelope is opened.`);
  }
}

function passes(turn) {
  const { state, moves } = turn;
  // Who had a ticket when the step began: two passes in one step cannot chain.
  const bare = new Set(ticketless(state).map((p) => p.id));
  for (const giver of actors(turn, 'pass')) {
    const target = byName(state, moves[giver.id].args.name);
    const who = [giver.id, target.id];
    const names = [label(giver), label(target)];
    if (!bare.has(target.id) || target.ticket) {
      tell(giver, 'coach', 'pass-useless', `${label(target)} already has a ticket. You keep yours.`, names);
      log(turn, 'pass-useless', [giver.id], `${label(giver)} offered a ticket to ${label(target)}, who has one.`);
      continue;
    }
    // The card goes with the ticket: the giver starts again without stamps.
    giver.passesMade += 1;
    Object.assign(giver, { ticket: false, slot: target.slot, nextHic: state.step + 2, stamps: [] });
    Object.assign(target, { ticket: true, slot: null, nextHic: null });
    state.passes.push({ from: giver.id, to: target.id, checked: turn.checked.has(target.id) });
    tell(giver, 'coach', 'pass', `You gave your ticket to ${label(target)}. Now YOU have none.`, names);
    tell(target, 'coach', 'pass', `${label(giver)} secretly gave you a ticket!`, names);
    log(turn, 'pass', who, `${label(giver)} gave a ticket to ${label(target)}.`);
    if (!state.params.passSign) continue;
    const place = state.coaches[giver.coach];
    state.swaps.push(giver.coach);
    for (const p of Object.values(state.people)) {
      if (p.coach === giver.coach || isTT(state, p)) tell(p, 'train', 'pass-sign', `A ticket changed hands in the ${place}.`, [place]);
    }
  }
}

function tips(turn) {
  const { state, moves, start } = turn;
  for (const person of actors(turn, 'tip')) {
    const target = byName(state, moves[person.id].args.name);
    person.tipped = true;
    state.tips.push({ from: person.id, to: target.id, step: state.step, wasBare: !target.ticket, paid: false });
    state.tipsForTT.push({ coach: start[person.id], name: target.name, shown: label(target) });
    tell(person, 'coach', 'tip', `You pointed at ${label(target)}. The TT hears it now.`, [label(target)]);
    log(turn, 'tip', [person.id], `${label(person)} pointed the TT at ${label(target)}.`, { target: target.id });
  }
}

const isStamping = (move) => move.action === 'stamp' || move.action === 'hic-stamp';

function stamps(turn) {
  const { state, moves, start } = turn;
  const { points, stampsToSafe, ownTicket } = state.params;
  for (const person of ridersOf(state)) {
    // Somebody caught in this very step does not get to the machine.
    if (!isStamping(moves[person.id]) || !canStamp(person) || person.excuses || (turn.checked.has(person.id) && person.caught)) continue;
    const { coach } = person;
    const design = moves[person.id].args?.design;
    person.lastStamp = coach;
    award(person, 'stamp', points.stamp);
    if (!person.stamps.includes(coach)) person.stamps.push(coach);
    if (!state.flashes.includes(coach)) state.flashes.push(coach);
    for (const p of witnesses(turn, coach)) tell(p, 'coach', 'stamp', p === person ? `THUNK! You stamped ${design ? `a ${design} on ` : ''}your card.` : `THUNK! ${label(person)} stamped.`, [label(person)]);
    log(turn, 'stamp', [person.id], `${label(person)} stamped.`);
    if (person.ticket || person.caught || person.sealedBy || !stampsToSafe || person.stamps.length < stampsToSafe) continue;
    state.slots[person.slot].fate = 'safe';
    Object.assign(person, { ticket: true, slot: null, nextHic: null, earned: state.round });
    // Silent when riders may not know their own ticket.
    award(person, 'safe', points.safe, { later: !ownTicket });
    if (ownTicket) tell(person, 'train', 'safe', `Bach gaye! You are saved: ${stampsToSafe} stamps earned you a ticket. ${points.team ? `Every rider gets +${points.team} when the round ends.` : `+${points.safe}.`}`, [label(person)]);
    log(turn, 'safe', [person.id], `${label(person)} earned a ticket.`);
  }
}

/** Doors closed to the TT, each named by the coach on its left. */
function blocks(turn) {
  const { state, moves } = turn;
  const closed = new Map();
  for (const person of ridersOf(state)) {
    const [, side] = moves[person.id].action.match(/^block-(left|right)$/) ?? [];
    if (!side) continue;
    person.blockedAt = state.step;
    state.stats.blocks += 1;
    closed.set(side === 'left' ? person.coach + LEFT : person.coach, person);
    log(turn, 'block', [person.id], `${label(person)} blocked a door.`);
  }
  return closed;
}

function walk(turn, closed) {
  const { state, moves, start } = turn;
  for (const person of Object.values(state.people)) {
    const { action } = moves[person.id];
    const way = action.endsWith('left') ? LEFT : action.endsWith('right') ? RIGHT : 0;
    if (!way || action.startsWith('block-') || (turn.checked.has(person.id) && person.caught)) continue;
    if (turn.shut.has(person.coach) && !isTT(state, person) && !action.startsWith('bolt-')) {
      person.held = true;
      tell(person, 'coach', 'stopped', 'You could not walk out because of the whistle.', [label(person)]);
      log(turn, 'stopped', [person.id], `${label(person)} had to stay.`);
      continue;
    }
    const blocker = isTT(state, person) && closed.get(way === LEFT ? person.coach + LEFT : person.coach);
    if (blocker) {
      const who = [person.id, blocker.id];
      const names = [label(person), label(blocker)];
      tell(person, 'coach', 'blocked', `${label(blocker)} blocks the door with a chai tray. You cannot get through!`, names);
      tell(blocker, 'coach', 'blocked', `You held the door. ${label(person)} is stuck!`, names);
      log(turn, 'blocked', who, `${label(blocker)} stopped ${label(person)}.`);
      continue;
    }
    person.coach += way;
    if (!action.startsWith('bolt-')) continue;
    person.bolted = true;
    state.stats.bolts += 1;
    for (const tt of ttsOf(state)) if (start[tt.id] === start[person.id]) tt.sawRun.push(person.name);
    for (const p of witnesses(turn, start[person.id])) tell(p, 'coach', 'bolt', p === person ? 'You bolted: you ran, and nobody could catch you.' : `${label(person)} bolted (ran away)!`, [label(person)]);
    log(turn, 'bolt', [person.id], `${label(person)} bolted.`);
  }
}

function hiccups(turn) {
  const { state, moves, rng } = turn;
  const { params } = state;
  const loud = [];
  for (const person of freeRiders(state)) {
    const real = isDue(state, person) || (isAtRisk(state, person) && rng.chance(params.hicP));
    const fake = person.ticket && moves[person.id].action.startsWith('hic-');
    if (real && params.hicMode === 'clock') person.nextHic += params.hicEvery;
    if (real && params.hicMode === 'random' && ttGap(state, person) !== null) state.slots[person.slot].met = true;
    if (!real && !fake) continue;
    if (fake) {
      state.stats.fakes += 1;
      if (person.fakesLeft !== null) person.fakesLeft -= 1;
    }
    loud.push(person);
    log(turn, real ? 'hiccup' : 'fake-hiccup', [person.id], `${label(person)} ${real ? 'hiccuped' : 'faked a hiccup'}.`);
  }
  for (const listener of Object.values(state.people)) {
    const cap = isTT(state, listener);
    if (cap && params.ttBlind) continue;
    const here = loud.filter((p) => p.coach === listener.coach);
    const nextDoor = [...new Set(loud.map((p) => p.coach))].filter((c) => Math.abs(c - listener.coach) === 1);
    for (const p of here) tell(listener, 'coach', 'hiccup', p === listener ? 'HIC! You hiccuped and jumped.' : `HIC! ${label(p)} hiccuped.`, [label(p)]);
    for (const c of nextDoor) tell(listener, 'next', 'hiccup-next-door', `A hiccup next door, in the ${state.coaches[c]}.`, [state.coaches[c]]);
    if (cap) for (const p of here) listener.notes[p.name] = (listener.notes[p.name] ?? 0) + 1;
    if (cap) Object.assign(listener, { hicsHere: here.map((p) => p.name), hicsNextDoor: nextDoor });
    else listener.heard = here.map((p) => p.name);
  }
}

// ---------- the end of a round ----------

/** [short code for the log, sentence for the players], or null while it goes on. */
function endOfRound(state) {
  const timeUp = state.step >= state.params.steps;
  if (!timeUp && state.params.sitOut) return null;
  if (!ticketless(state).length) return ['none left', nobodyLeft(state)];
  if (ttsOf(state).every((tt) => tt.checksLeft === 0)) return ['checks', `The TT${state.tts.length > 1 ? 's have' : ' has'} no checks left.`];
  return timeUp ? ['time', 'Time is up.'] : null;
}

function nobodyLeft({ slots }) {
  const caught = slots.filter((s) => s.fate === 'caught').length;
  const all = slots.length === 2 ? 'Both' : `All ${slots.length}`;
  if (caught === slots.length) return `${all} ticketless riders were caught.`;
  if (!caught) return `${all} ticketless riders earned a ticket with stamps.`;
  return `No ticketless rider is left: ${caught} caught, ${slots.length - caught} earned a ticket with stamps.`;
}

function settle(turn, [reason, why]) {
  const { state } = turn;
  const { points, heroNeedsCheck } = state.params;
  const people = state.people;
  openEnvelopes(turn);
  for (const person of ticketless(state)) {
    state.slots[person.slot].fate = 'survived';
    award(person, 'survive', points.survive, { later: true });
  }
  const passed = state.passes.map((p) => ({ ...p, hero: p.checked || (!heroNeedsCheck && !people[p.to].caught) }));
  for (const { from, hero } of passed) if (hero) award(people[from], 'hero', points.hero, { later: true });
  if (!ridersOf(state).some((p) => p.caught)) {
    for (const person of ridersOf(state)) if (person.ticket) award(person, 'nobodyCaught', points.nobodyCaught, { later: true });
  }
  if (state.slots.some((slot) => slot.fate !== 'caught')) {
    // The team bonus is for all riders, the caught too, but not for who sold somebody out.
    const informers = state.tips.filter((t) => t.paid).map((t) => t.from);
    for (const person of ridersOf(state)) if (!informers.includes(person.id)) award(person, 'team', points.team, { later: true });
  } else {
    for (const tt of ttsOf(state)) award(tt, 'allCaught', points.allCaught, { later: true });
  }

  const everBare = [...new Set([...state.slots.map((s) => s.dealtTo), ...passed.map((p) => p.from)])];
  state.summary = {
    why, passes: passed, excuses: state.excuses,
    fates: everBare.map((id) => ({ id, text: fateOf(state, people[id]) })),
    tips: state.tips,
    nextTT: state.round < state.params.rounds && nextTTName(state),
  };
  for (const person of Object.values(people)) {
    person.chillar += person.pending;
    person.pending = 0;
    person.total += person.chillar;
  }
  const fates = state.slots.map((s) => s.fate);
  log(turn, 'round-end', [], `Round ${state.round} ended: ${why}`, {
    stats: {
      ...state.stats, rules: state.params.rules, hiccups: state.params.hiccups, reason, length: state.step * state.params.tick, wt: fates.length, met: state.slots.filter((s) => s.met).length,
      caught: fates.filter((f) => f === 'caught').length, safe: fates.filter((f) => f === 'safe').length,
      survived: fates.filter((f) => f === 'survived').length,
      passes: passed.length, heroes: passed.filter((p) => p.hero).length, tips: state.tips.length,
      informers: state.tips.filter((t) => t.paid).length,
      chillar: Object.fromEntries(Object.values(people).map((p) => [p.id, p.chillar])),
    },
  });
  state.phase = state.round < state.params.rounds ? 'summary' : 'over';
}

/** What a rider without a ticket did, in a few words. */
function fateOf(state, person) {
  const did = [];
  const stamped = person.awards.stamp?.times ?? 0;
  if (stamped) did.push(`stamped ${stamped === 1 ? 'once' : stamped === 2 ? 'twice' : `${stamped} times`}`);
  if (person.bolted) did.push('bolted once');
  if (person.caught) did.push(`was caught by ${label(state.people[person.caughtBy])}`);
  else if (!person.ticket) did.push('was never caught');
  else did.push(person.earned === state.round ? 'earned a ticket' : 'got a ticket from a friend');
  return did.length > 1 ? `${did.slice(0, -1).join(', ')} and ${did.at(-1)}` : did[0];
}

function nextTTName(state) {
  return ttsOfRound(state, state.round + 1).map((id) => (id === 'sim-tt' ? `${state.simTT} (sim)` : state.people[id].name)).join(' and ');
}
