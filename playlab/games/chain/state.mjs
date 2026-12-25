// Questions about the state, used by the rules, the screens and the measuring.
export const all = (state) => Object.values(state.people);
export const humansOf = (state) => state.humans.map((id) => state.people[id]);
export const byName = (state, name) => all(state).find((p) => p.name === name);
export const label = (p) => (p.sim ? `${p.name} (sim)` : p.name);
export const roleOf = (state, p) => (p.id === state.puller ? 'puller' : 'passenger');
export const others = (state, me) => all(state).filter((p) => p !== me);
export const matesOf = (state, me) => others(state, me).filter((p) => p.coach === me.coach);
export const coachExists = (state, c) => c >= 0 && c < state.coaches.length;
export const mayPull = (state, p) => p.id === state.puller && state.step >= state.params.pullFrom && !(state.params.watch === 'guard' && guardsOf(state, p.coach).length);
/** Who guards the chain of a coach in this step: they stood there in the last one. */
export const guardsOf = (state, coach) => all(state).filter((p) => p.guards === coach);
/** Simulated passengers search and point only when no human passenger could: otherwise friends do it themselves. */
export const investigates = (state, p) => !p.sim || !humansOf(state).some((h) => h.id !== state.puller);
export const steps = (n) => `${n} step${n === 1 ? '' : 's'}`;
export const playing = (state) => ['ride', 'ask', 'vote'].includes(state.phase);
/** 'front' or 'rear' half, for the guard who does not know better. */
export const halfOf = (state, coach) => (coach < state.coaches.length / 2 ? 'front' : 'rear');
export const coachesOfHalf = (state, half) => state.coaches.map((_, i) => i).filter((i) => halfOf(state, i) === half);
