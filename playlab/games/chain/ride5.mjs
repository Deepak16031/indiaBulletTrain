// The ride of v5: one plate per coach and step. Whoever gives or takes it cannot pull in that step.
import { all, label } from './state.mjs';
import { seePeople } from './ride3.mjs';
import { award, log, tell } from './turn.mjs';

/** The first hand gets the plate of the coach; here: a draw among those who reached for it. Fills `turn.gave`: giver -> taker. */
function servePlate(turn) {
  const { state, moves, rng } = turn;
  const { points } = state.params;
  turn.gave = {};
  const wants = all(state).filter((p) => moves[p.id].action === 'share');
  for (const p of all(state)) p.ate = false;
  const lucky = state.params.onePlate ? state.coaches.map((_, i) => wants.filter((p) => p.coach === i)).filter((there) => there.length).map((there) => rng.pick(there)) : wants;
  for (const p of lucky) {
    const q = all(state).find((other) => other.name === moves[p.id].args.name);
    turn.gave[p.id] = q.id;
    for (const [one, other] of [[p, q], [q, p]]) {
      award(one, 'plate', points.plate);
      one.ate = true;
      tell(one, `You and ${label(other)} shared the plate: +${points.plate} each.`);
    }
    state.stats.delivered += 1;
    log(turn, 'share', [p.id, q.id], `${label(p)} shared a plate with ${label(q)}.`);
  }
  for (const p of wants) if (!p.ate) tell(p, 'Somebody was quicker: no plate for you.');
}

/** One step. True when the chain was pulled in it. */
export function rideOnePlate(turn, puller) {
  const { state, moves } = turn;
  servePlate(turn);
  if (moves[puller.id].action === 'pull') {
    if (!puller.ate) return true;
    tell(puller, 'With a plate in your hands you could NOT pull. Nobody noticed. Try a fuller coach.');
    state.stats.blocked = 1;
  }
  const before = Object.fromEntries(all(state).map((p) => [p.id, p.coach]));
  const eaters = state.coaches.map((_, i) => all(state).filter((p) => p.ate && p.coach === i));
  for (const p of all(state)) p.coach += { left: -1, right: 1 }[moves[p.id].action] ?? 0;
  for (const p of all(state)) {
    const seen = eaters[before[p.id]].filter((q) => q !== p);
    if (!p.ate && seen.length) tell(p, `The plate went to ${seen.map(label).join(' and ')}.`);
    seePeople(state, p, before, { eating: false });
  }
  state.step += 1;
  return false;
}

/** At most `oneGroup` friends start in the first coach, the others next door; sims fill the first one up to `firstCoach`. */
export function seatFriends(state, rng) {
  const { oneGroup, firstCoach } = state.params;
  const friends = rng.shuffle(all(state).filter((p) => !p.sim));
  const sims = all(state).filter((p) => p.sim);
  const first = rng.int(2);
  for (const p of [...friends, ...sims]) p.coach = first;
  for (const p of friends.slice(oneGroup)) p.coach = 1 - first;
  const free = Math.max(0, firstCoach - Math.min(oneGroup, friends.length));
  for (const p of sims.slice(free)) p.coach = 1 - first;
}

/** Who ate in a coach in the step of the pull. */
export const eatersAt = ({ stop, people }, coach) => [...new Set(Object.entries(stop.gave).flat())].filter((id) => stop.at[id] === coach).map((id) => people[id]);
