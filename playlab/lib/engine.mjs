// One game from start to end, for bots and for people alike. Everything that
// happens becomes an entry in the log; the log is the only thing the report,
// the intents and the metrics ever look at.
import { makeRng } from './rng.mjs';
import { botOf, checkPlayerCount, paramsOf, variantOf } from './rules.mjs';
import { LAB_ACTIONS } from './diary.mjs';

export const MAX_SCREEN_LINES = 20;
const MAX_STEPS = 10_000;
const NAMES = ['Mika', 'Rio', 'Sasha', 'Noor', 'Kim', 'Alex', 'Jo', 'Robin', 'Charlie', 'Yuki', 'Toni', 'Lou'];

/** Names for bots, avoiding the ones taken. */
export function botNames(count, taken = []) {
  const used = new Set(taken.map((n) => n.toLowerCase()));
  const free = NAMES.filter((n) => !used.has(n.toLowerCase()));
  for (let i = 1; free.length < count; i++) {
    if (!used.has(`guest${i}`)) free.push(`Guest${i}`);
  }
  return free.slice(0, count);
}

/**
 * seats: [{id, name, kind: 'player' | 'bot', policy?}]
 * A player's seat may say source: 'human' (default 'agent').
 * onEntry: called with every log entry as it is made.
 * spectate: also log what a spectator sees, if the rules export it.
 */
export function createGame({ rules, variant = 'baseline', seed = 1, seats, onEntry = () => {}, run, spectate = false }) {
  checkPlayerCount(rules, seats.length);
  const { mutant, expect } = variantOf(rules, variant);
  const params = paramsOf(rules, variant);
  const log = [];
  const gone = new Set();
  const sourceOf = (seat) => (seat.kind === 'bot' ? 'bot' : seat.source ?? 'agent');
  const sources = new Map(seats.map((seat) => [seat.id, sourceOf(seat)]));
  const bots = new Map(seats.filter((s) => s.kind === 'bot').map((s) => [
    s.id,
    { choose: botOf(rules, s.policy), memory: {}, rng: makeRng(`${seed}:bot:${s.id}`) },
  ]));

  let step = 0;
  let ended = false;
  let views = {};
  let state = rules.setup({ players: seats.map(({ id, name }) => ({ id, name })), seed, params });

  function record(entry) {
    log.push(entry);
    onEntry(entry);
  }

  function showScreens() {
    const t = step * rules.tick;
    if (rules.tags) record({ type: 'tags', step, t, tags: rules.tags(state) });
    if (spectate && rules.spectate) record({ type: 'spectate', step, t, spectate: rules.spectate(state) });
    views = {};
    for (const { id } of seats) {
      const view = rules.view(state, id);
      checkView(view);
      views[id] = view;
      if (gone.has(id)) continue;
      record({ type: 'screen', step, t, player: id, screen: view.screen, actions: view.actions, over: view.over });
    }
  }

  function finish(reason) {
    if (ended) return;
    ended = true;
    record({
      type: 'end', step, t: step * rules.tick, reason,
      result: rules.result(state), intents: checkIntents(rules, log), metrics: rules.metrics(log),
    });
  }

  function defaultMove(id) {
    const { actions } = views[id];
    const action = actions.find((a) => a.default) ?? actions[0];
    const args = {};
    for (const [key, allowed] of Object.entries(action?.args ?? {})) {
      if (Array.isArray(allowed)) args[key] = String(allowed[0]);
    }
    return { action: action?.id, args };
  }

  /** The move a player makes this step, and the log entry about it. */
  function moveOf(id, submitted) {
    const bot = bots.get(id);
    const asked = bot ? bot.choose(views[id], bot.memory, bot.rng) : submitted.get(id);
    if (bot && !views[id].actions.some((a) => a.id === asked?.action)) {
      throw new Error(`The bot of ${id} chose "${asked?.action}", which is not on its screen`);
    }
    const absent = !asked || LAB_ACTIONS.some((a) => a.id === asked.action);
    const move = absent ? { ...defaultMove(id), away: true } : asked;
    const entry = {
      type: 'move', step, t: step * rules.tick, player: id, source: sources.get(id),
      action: asked?.action ?? 'late', by: bot ? 'bot' : asked ? 'player' : 'timeout',
    };
    if (absent) entry.did = move.action;
    if (Object.keys(move.args ?? {}).length) entry.args = move.args;
    if (asked?.say) {
      entry.say = asked.say;
      entry.heard = rules.hear ? rules.hear(state, id, asked.say) ?? null : asked.say;
    }
    if (asked?.closed) entry.closed = true;
    return { move, entry };
  }

  /**
   * Plays one step. submitted: Map id -> {action, args, say}. A present player
   * without an entry is late: they get the default action.
   * Returns {events, says, moves}; the text of a say is null if nobody heard it.
   */
  function play(submitted = new Map()) {
    if (ended) throw new Error('The game is over');
    if (step >= MAX_STEPS) throw new Error(`No end after ${MAX_STEPS} steps: over(state) never becomes true`);
    const moves = {};
    const says = [];
    for (const { id } of seats) {
      if (gone.has(id)) {
        moves[id] = { ...defaultMove(id), away: true, gone: true };
        continue;
      }
      const { move, entry } = moveOf(id, submitted);
      moves[id] = move;
      record(entry);
      if (entry.say) says.push({ player: id, text: entry.heard });
      if (entry.action === 'quit') gone.add(id);
    }

    const outcome = rules.step(state, moves, makeRng(`${seed}:step:${step}`));
    state = outcome.state;
    step += 1;
    const events = outcome.events ?? [];
    for (const event of events) record({ ...event, type: 'event', step, t: step * rules.tick });
    showScreens();

    const people = seats.filter((s) => s.kind === 'player');
    if (rules.over(state)) finish('played to the end');
    else if (people.length && people.every((s) => gone.has(s.id))) finish('everybody left');
    return { events, says, moves };
  }

  record({
    type: 'start', run, rules: rules.name, tick: rules.tick, variant, mutant, expect, params, seed,
    players: seats.map((seat) => ({ id: seat.id, name: seat.name, kind: seat.kind, source: sourceOf(seat), policy: seat.policy })),
  });
  showScreens();
  if (rules.over(state)) finish('played to the end');

  return {
    log, record, play, finish,
    viewOf: (id) => views[id],
    isGone: (id) => gone.has(id),
    get step() { return step; },
    get over() { return ended; },
  };
}

function checkView(view) {
  if (typeof view.screen !== 'string' || !Array.isArray(view.actions)) {
    throw new Error('view() must return {screen: string, actions: list, over: bool}');
  }
  const lines = view.screen.split('\n').length;
  if (lines > MAX_SCREEN_LINES) throw new Error(`A screen may have ${MAX_SCREEN_LINES} lines, this one has ${lines}`);
  if (!view.over && view.actions.length === 0) {
    throw new Error('view() must offer at least one action, even if it is only "wait"');
  }
  const clash = view.actions.find((a) => LAB_ACTIONS.some((l) => l.id === a.id));
  if (clash) throw new Error(`"${clash.id}" is an action of the lab: call yours something else`);
}

/** pass is true, false, or null when this log cannot tell (no diary in a bot game). */
export function checkIntents(rules, log) {
  return rules.intents.map(({ id, text, check }) => {
    try {
      const { pass, detail } = check(log);
      return { id, text, pass, detail };
    } catch (error) {
      return { id, text, pass: null, detail: `the check itself failed: ${error.message}` };
    }
  });
}

/** A whole game of bots. Returns its log. */
export function playBotGame({ rules, variant, seed, players, policy }) {
  const seats = botNames(players).map((name, i) => ({ id: `p${i + 1}`, name, kind: 'bot', policy }));
  const game = createGame({ rules, variant, seed, seats });
  while (!game.over) game.play();
  return game.log;
}
