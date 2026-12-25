// Corridor tag: one tagger, some runners, six rooms in a row, two minutes.
import { deadTime, entries, makeRng, playersOf } from '../../lib/index.mjs';

export const name = 'corridor-tag';
export const tick = 10;
export const players = { min: 2, max: 8 };

const ROOMS = 6;
const CATCH_POINTS = 3;

export const variants = {
  baseline: {
    mutant: false,
    expect: 'short waits, close calls, everybody back in the game quickly',
    params: { steps: 12, outSteps: 2, taggerRests: false, rattle: false },
  },
  rattle: {
    mutant: false,
    expect: 'less boredom for the caught: they rattle doors to mislead the tagger',
    params: { rattle: true },
  },
  'sit-out': {
    mutant: true,
    expect: 'more boredom for the caught: they wait until the end',
    params: { outSteps: 99 },
  },
  'slow-tagger': {
    mutant: true,
    expect: 'no threat: annoyed tagger, bored runners',
    params: { taggerRests: true },
  },
};

export function setup({ players: seats, seed, params }) {
  const rng = makeRng(`${seed}:setup`);
  const tagger = rng.pick(seats).id;
  const people = {};
  for (const { id, name: called } of seats) {
    people[id] = {
      name: called, points: 0, out: 0, hidden: false,
      room: id === tagger ? 1 : 3 + rng.int(ROOMS - 2),
    };
  }
  return { params, turn: 0, tagger, people, noises: [], lastEvents: [] };
}

const isOut = (person) => person.out > 0;
const side = (from, to) => (to < from ? 'left' : 'right');
const runnersOf = (state) => Object.keys(state.people).filter((id) => id !== state.tagger);
const isResting = (state) => state.params.taggerRests && state.turn % 2 === 1;

export function over(state) {
  return state.turn >= state.params.steps;
}

export function result(state) {
  const points = Object.fromEntries(Object.values(state.people).map((p) => [p.name, p.points]));
  const best = Math.max(...Object.values(points));
  return { points, winners: Object.keys(points).filter((n) => points[n] === best), tagger: state.people[state.tagger].name };
}

export function tags(state) {
  return { role: Object.fromEntries(Object.keys(state.people).map((id) => [id, id === state.tagger ? 'tagger' : 'runner'])) };
}

/** What a spectator sees: everything. */
export function spectate(state) {
  const people = Object.entries(state.people).map(([id, p]) => ({
    name: p.name,
    place: isOut(p) ? 'outside' : `room${p.room}`,
    role: id === state.tagger ? 'tagger' : 'runner',
    badges: [isOut(p) && 'caught', p.hidden && 'hidden', id === state.tagger && isResting(state) && 'resting', `${p.points} points`].filter(Boolean),
  }));
  return {
    title: 'Corridor tag',
    clock: `${(state.params.steps - state.turn) * tick} s left`,
    places: [...Array.from({ length: ROOMS }, (_, i) => ({ id: `room${i + 1}`, name: `Room ${i + 1}` })), { id: 'outside', name: 'Outside' }],
    people,
    lines: state.lastEvents,
  };
}

export function view(state, id) {
  const me = state.people[id];
  if (over(state)) {
    const { points, winners } = result(state);
    const scores = Object.entries(points).map(([n, p]) => `${n} ${p}`).join(', ');
    return { over: true, actions: [], screen: `TIME IS UP. Points: ${scores}.\nWinner: ${winners.join(' and ')}.` };
  }
  const left = `${(state.params.steps - state.turn) * tick} s left. You have ${me.points} points.`;
  const view = id === state.tagger ? taggerView(state, me) : isOut(me) ? outView(state, me) : runnerView(state, id);
  return { over: false, ...view, screen: `${view.screen}\n${left}` };
}

function walkActions(room) {
  const actions = [];
  if (room > 1) actions.push({ id: 'left', label: `run to room ${room - 1}` });
  if (room < ROOMS) actions.push({ id: 'right', label: `run to room ${room + 1}` });
  return actions;
}

function taggerView(state, me) {
  const near = [];
  for (const id of runnersOf(state)) {
    const runner = state.people[id];
    const distance = Math.abs(runner.room - me.room);
    if (isOut(runner) || distance === 0 || distance > 2) continue;
    near.push({ dir: side(me.room, runner.room), distance });
  }
  near.push(...state.noises.map((room) => ({ dir: side(me.room, room), distance: Math.max(1, Math.abs(room - me.room)) })));
  near.sort((a, b) => a.distance - b.distance);
  const breathing = runnersOf(state).some((id) => !isOut(state.people[id]) && state.people[id].room === me.room);
  const resting = isResting(state);

  const lines = [
    `You are the TAGGER. Be in the same room as a runner to catch them: ${CATCH_POINTS} points each.`,
    `You are in room ${me.room} of ${ROOMS}, in one long corridor.`,
  ];
  if (breathing) lines.push('Somebody is breathing in this room, hidden. Search!');
  if (near.length) lines.push(`You hear steps: ${near.map((n) => `${n.distance === 1 ? 'close by' : 'further'} on the ${n.dir}`).join('; ')}.`);
  else if (!breathing) lines.push('It is quiet.');
  if (resting) lines.push('You are out of breath and cannot run just now.');
  return {
    screen: lines.join('\n'),
    actions: [
      { id: 'search', label: 'stay and search the hiding places of this room', default: true },
      ...(resting ? [] : walkActions(me.room)),
    ],
    facts: { role: 'tagger', room: me.room, near, breathing },
  };
}

function runnerView(state, id) {
  const me = state.people[id];
  const tagger = state.people[state.tagger];
  const distance = Math.abs(tagger.room - me.room);
  const threat = distance > 2 ? null : { dir: distance ? side(me.room, tagger.room) : null, distance };
  const company = runnersOf(state)
    .filter((other) => other !== id && !isOut(state.people[other]) && state.people[other].room === me.room)
    .map((other) => state.people[other].name);

  const lines = [
    `You are a RUNNER. ${tagger.name} is the tagger. Free runners get 1 point every ${tick} s.`,
    `You are in room ${me.room} of ${ROOMS}, in one long corridor.${me.hidden ? ' You are hidden in a cupboard.' : ''}`,
  ];
  if (!threat) lines.push('You do not hear the tagger.');
  else if (distance === 0) lines.push(`${tagger.name} is IN THIS ROOM, a step from your cupboard.`);
  else lines.push(`You hear the tagger ${distance === 1 ? 'NEXT DOOR' : 'two rooms away'}, on the ${threat.dir}.`);
  if (company.length) lines.push(`With you: ${company.join(', ')}.`);

  const actions = [{ id: 'stay', label: me.hidden ? 'come out and stay here' : 'stay here', default: true }, ...walkActions(me.room)];
  // The cupboard is stuffy: not twice in a row.
  if (!me.hidden) actions.push({ id: 'hide', label: 'hide in the cupboard (safe unless the tagger searches; not twice in a row)' });
  return { screen: lines.join('\n'), actions, facts: { role: 'runner', room: me.room, threat, hidden: me.hidden } };
}

function outView(state, me) {
  const back = me.out * tick;
  const forGood = me.out > state.params.steps - state.turn;
  const lines = ['You were CAUGHT and stand outside the corridor.', forGood ? 'You are out until the end of the game.' : `You are back in ${back} s.`];
  const actions = [{ id: 'wait', label: 'wait', default: true }];
  if (state.params.rattle) {
    lines.push('You can rattle a door from outside: the tagger will take it for steps.');
    actions.push({ id: 'rattle', label: 'rattle the door of a room', args: { room: Array.from({ length: ROOMS }, (_, i) => String(i + 1)) } });
  }
  return { screen: lines.join('\n'), actions, facts: { role: 'out' } };
}

export function step(previous, moves, rng) {
  const state = structuredClone(previous);
  const events = [];
  const tagger = state.people[state.tagger];
  const before = Object.fromEntries(Object.entries(state.people).map(([id, p]) => [id, p.room]));
  state.noises = [];

  for (const [id, person] of Object.entries(state.people)) {
    const { action, args } = moves[id];
    if (action === 'left') person.room -= 1;
    if (action === 'right') person.room += 1;
    person.hidden = action === 'hide';
    if (action === 'rattle') state.noises.push(Number(args.room));
  }

  for (const id of runnersOf(state)) {
    const runner = state.people[id];
    if (isOut(runner)) {
      runner.out -= 1;
      if (!isOut(runner)) {
        runner.room = tagger.room > ROOMS / 2 ? 1 : ROOMS;
        events.push({ kind: 'back', who: [id], text: `${runner.name} is back in the corridor.` });
      }
      continue;
    }
    const crossed = runner.room === before[state.tagger] && tagger.room === before[id] && runner.room !== tagger.room;
    const together = runner.room === tagger.room;
    const found = together && (!runner.hidden || moves[state.tagger].action === 'search');
    if (found || (crossed && rng.chance(0.5))) {
      runner.out = state.params.outSteps;
      runner.hidden = false;
      tagger.points += CATCH_POINTS;
      events.push({ kind: 'caught', who: [state.tagger, id], text: `${tagger.name} caught ${runner.name} in room ${tagger.room}!` });
      continue;
    }
    runner.points += 1;
    if (crossed) {
      events.push({ kind: 'close', who: [state.tagger, id], text: `${runner.name} slipped past ${tagger.name} in the doorway!` });
    } else if (together) {
      events.push({ kind: 'close', who: [id], to: [id], text: `${tagger.name} walked into your room and did not see you.` });
    }
  }
  state.turn += 1;
  state.lastEvents = events.map((e) => e.text);
  return { state, events };
}

const has = (view, id) => view.actions.some((a) => a.id === id);
const opposite = { left: 'right', right: 'left' };

export const bots = {
  /** Runs from the steps, hides when cornered; as tagger follows the nearest steps. */
  careful({ facts, ...view }, memory, rng) {
    if (facts.role === 'out') {
      return has(view, 'rattle') ? { action: 'rattle', args: { room: String(1 + rng.int(ROOMS)) } } : { action: 'wait' };
    }
    if (facts.role === 'tagger') {
      if (facts.breathing) return { action: 'search' };
      if (facts.near.length && has(view, facts.near[0].dir)) return { action: facts.near[0].dir };
      // Nothing heard: patrol from one end to the other.
      memory.dir ??= 'right';
      if (!has(view, memory.dir) && has(view, opposite[memory.dir])) memory.dir = opposite[memory.dir];
      return { action: has(view, memory.dir) ? memory.dir : 'search' };
    }
    if (!facts.threat) return { action: 'stay' };
    const away = opposite[facts.threat.dir];
    if (away && has(view, away)) return { action: away };
    if (has(view, 'hide') && rng.chance(0.7)) return { action: 'hide' };
    const ways = ['left', 'right'].filter((dir) => has(view, dir));
    return { action: rng.pick(ways) };
  },

  random(view, memory, rng) {
    const { id, args = {} } = rng.pick(view.actions);
    return { action: id, args: Object.fromEntries(Object.entries(args).map(([key, allowed]) => [key, rng.pick(allowed)])) };
  },
};

const caught = (log) => entries(log, 'event').filter((e) => e.kind === 'caught');

export const intents = [
  {
    id: 'early-catch',
    text: 'Somebody is caught within the first minute',
    check(log) {
      const first = caught(log)[0]?.t;
      return { pass: first !== undefined && first <= 60, detail: first === undefined ? 'nobody was caught' : `first catch at ${first} s` };
    },
  },
  {
    id: 'short-waits',
    text: 'Nobody is without a choice for longer than 30 s at a time',
    check(log) {
      const longest = Math.max(...Object.values(deadTime(log)).map((p) => p.longest));
      return { pass: longest <= 30, detail: `longest wait ${longest} s` };
    },
  },
  {
    id: 'thrill',
    text: 'Every player is tense or excited at least once',
    check(log) {
      const diaries = entries(log, 'diary');
      if (!diaries.length) return { pass: null, detail: 'no diaries in this game' };
      const calm = playersOf(log)
        .filter((p) => p.kind === 'player' && !diaries.some((d) => d.player === p.id && ['tense', 'excited'].includes(d.mood)))
        .map((p) => p.name);
      return { pass: calm.length === 0, detail: calm.length ? `never: ${calm.join(', ')}` : 'everybody was' };
    },
  },
];

export function metrics(log) {
  const catches = caught(log);
  const last = log.findLast((e) => e.type === 'screen');
  const winners = last.over ? last.screen.match(/Winner: (.*)\.$/)[1].split(' and ') : null;
  const tagger = entries(log, 'tags')[0].tags.role;
  const taggerName = playersOf(log).find((p) => tagger[p.id] === 'tagger').name;
  return {
    catches: catches.length,
    'first catch s': catches[0]?.t ?? null,
    'close calls': entries(log, 'event').filter((e) => e.kind === 'close').length,
    'tagger wins %': winners && 100 * winners.includes(taggerName),
  };
}
