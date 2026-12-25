// The ride of v4: a plate you offer is always eaten, by both of you, also in the step of the pull.
import { all, humansOf, label, matesOf } from './state.mjs';
import { seePeople } from './ride3.mjs';
import { award, log, tell } from './turn.mjs';

/** Everybody starts in the first two coaches, and no friend without another one, if there are enough. */
export function seatTogether(state, rng) {
  const friends = rng.shuffle(humansOf(state));
  const sims = all(state).filter((p) => p.sim);
  const first = rng.int(2);
  const half = friends.length < 4 ? friends.length : Math.ceil(friends.length / 2);
  friends.forEach((p, i) => { p.coach = i < half ? first : 1 - first; });
  const here = (coach) => [...friends, ...sims].filter((p) => p.coach === coach && !p.unseated).length;
  for (const p of sims) p.unseated = true;
  for (const p of sims) {
    p.coach = here(0) <= here(1) ? 0 : 1;
    delete p.unseated;
  }
}

/** Plates come before everything else in a step. Leaves who gave to whom in `turn.gave`. */
export function servePlates(turn, atStop = false) {
  const { state, moves } = turn;
  const { points, oilTells, oilStays, snackP } = state.params;
  turn.gave = {};
  const got = {};
  for (const p of all(state)) {
    p.ate = turn.rng.chance(snackP);
    if (p.ate) tell(p, 'Somebody passed you a pakora.');
  }
  for (const p of all(state)) {
    const { action, args } = moves[p.id];
    if (action !== 'share') continue;
    const q = all(state).find((other) => other.name === args.name);
    const pay = q.sim || p.shared.includes(q.id) ? points.sim : points.friend; // new company pays more
    if (!p.shared.includes(q.id)) p.shared.push(q.id);
    award(p, q.sim ? 'withSim' : 'withFriend', pay);
    state.stats.delivered += 1;
    turn.gave[p.id] = q.id;
    (got[q.id] ??= []).push(p);
    p.ate = true;
    q.ate = true;
    tell(p, `You shared a plate with ${label(q)}: +${pay}.`);
    if (!p.sim) log(turn, 'share', [p.id, q.id], `${label(p)} shared a plate with ${label(q)}.`);
  }
  for (const [id, givers] of Object.entries(got)) tell(state.people[id], `${givers.map(label).join(' and ')} shared a plate with you.`);
  for (const p of all(state)) p.oily = !oilTells && (p.ate || ((atStop || oilStays) && p.oily));
}

/** One step without a pull: plates, then walking, then what everybody sees. */
export function rideTogether(turn) {
  const { state, moves } = turn;
  servePlates(turn);
  const before = Object.fromEntries(all(state).map((p) => [p.id, p.coach]));
  for (const p of all(state)) p.coach += { left: -1, right: 1 }[moves[p.id].action] ?? 0;
  for (const p of all(state)) {
    p.sawDeliver = [...new Set([...(state.params.oilStays ? p.sawDeliver : []), ...matesOf(state, p).filter((m) => m.ate).map((m) => m.name)])];
    seePeople(state, p, before, { eating: state.params.ride === 'plates' });
  }
  state.step += 1;
}
