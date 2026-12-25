// The ride of v3: whom to share a plate with, or where to go. And whose turn it is to pull.
import { all, label, matesOf } from './state.mjs';
import { award, log, tell } from './turn.mjs';

/** A secret order in which every human pulls once; with many humans some are not drawn. Alone: the second round. */
export function drawTurns(state, rng, rounds) {
  const sims = all(state).filter((p) => p.sim).map((p) => p.id);
  if (state.humans.length === 1) return Array.from({ length: rounds }, (_, i) => (i % 2 ? state.humans[0] : rng.pick(sims)));
  const order = rng.shuffle(state.humans);
  return Array.from({ length: rounds }, (_, i) => order[i % order.length]);
}

/** The later rounds in which another human pulls. */
export const laterTurns = (state, puller) => state.order.map((_, i) => i).filter((i) => i >= state.round && state.order[i] !== puller.id && !state.people[state.order[i]].sim);

/** The puller swaps with somebody whose turn is later. Only the two of them ever know. */
export function swapTurns(turn, puller) {
  const { state, rng } = turn;
  const now = state.round - 1;
  const then = rng.pick(laterTurns(state, puller));
  [state.order[now], state.order[then]] = [state.order[then], state.order[now]];
  state.puller = state.order[now];
  puller.passed = true;
  state.stats.passed = 1;
  const next = state.people[state.puller];
  tell(puller, 'You swapped your turn: somebody else is the chain puller now. Yours comes in a later round.');
  tell(next, 'Somebody swapped turns with you, secretly: YOU are the chain puller now.');
  log(turn, 'pass-lot', [puller.id], `${label(puller)} swapped turns with ${label(next)}.`);
}

/** One step in which the chain is not pulled: first the plates, for who stays, then the walking. */
export function rideShare(turn) {
  const { state, moves } = turn;
  const { points } = state.params;
  const wish = {};
  for (const p of all(state)) {
    const { action, args } = moves[p.id];
    if (action === 'share') wish[p.id] = all(state).find((q) => q.name === args.name).id;
  }
  // A simulated passenger who is asked by a human stays and says yes.
  const asked = new Set(state.humans.map((id) => wish[id]).filter((id) => id && state.people[id].sim));
  const before = Object.fromEntries(all(state).map((p) => [p.id, p.coach]));
  const partners = {};
  const eat = (p, q) => { (partners[p.id] ??= new Set()).add(q.id); (partners[q.id] ??= new Set()).add(p.id); };
  for (const p of all(state)) {
    const q = state.people[wish[p.id]];
    if (q && !(p.sim && asked.has(p.id)) && (wish[q.id] === p.id || (!p.sim && q.sim))) eat(p, q);
  }
  for (const p of all(state)) {
    if (!asked.has(p.id)) p.coach += { left: -1, right: 1 }[moves[p.id].action] ?? 0;
    p.ate = Boolean(partners[p.id]) || turn.rng.chance(state.params.snackP);
    p.oily = (p.ate || (state.params.oilStays && p.oily)) && !state.params.oilTells;
  }
  for (const p of all(state)) {
    const q = state.people[wish[p.id]];
    const shared = q && partners[p.id]?.has(q.id);
    if (shared) {
      const pay = q.sim || p.shared.includes(q.id) ? points.sim : points.friend; // new company pays more
      if (!p.shared.includes(q.id)) p.shared.push(q.id);
      award(p, q.sim ? 'withSim' : 'withFriend', pay);
      state.stats.delivered += 1;
      tell(p, `You and ${label(q)} shared a plate: +${pay}${state.params.oilTells ? '.' : ', and oily hands for you both.'}`);
      if (!p.sim) log(turn, 'share', [p.id, q.id], `${label(p)} shared a plate with ${label(q)}.`);
    } else if (q) tell(p, `${label(q)} did not share with you just now.`);
    else if (state.params.snackP && p.oily) tell(p, 'Somebody passed you a pakora: your hands are oily.');
    p.sawDeliver = [...new Set([...(state.params.oilStays ? p.sawDeliver : []), ...matesOf(state, p).filter((m) => m.ate).map((m) => m.name)])];
    seePeople(state, p, before);
  }
  state.step += 1;
}

/** At most one sentence each about eating, coming and going. */
export function seePeople(state, me, before, { eating = true } = {}) {
  const rest = all(state).filter((p) => p !== me);
  const [was, is] = [before[me.id], me.coach];
  const names = (list) => list.map(label).join(', ');
  const ate = eating ? matesOf(state, me).filter((m) => m.ate) : [];
  if (ate.length) tell(me, `Eating here: ${names(ate)}.`);
  const came = was === is ? rest.filter((p) => p.coach === is && before[p.id] !== is) : [];
  if (came.length) tell(me, `Came in: ${names(came)}.`);
  const left = was === is ? rest.filter((p) => before[p.id] === is && p.coach !== is) : [];
  if (left.length) tell(me, `Left: ${left.map((p) => `${label(p)} to the ${state.coaches[p.coach]}`).join(', ')}.`);
}
