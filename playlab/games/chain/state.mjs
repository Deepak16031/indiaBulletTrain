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
export const investigates = (state, p) => !p.sim || !humansOf(state).some((h) => h.id !== state.puller) || jury(state);
/** v3, v4: with friends in the train the puller is one of them, never a simulated passenger. */
const friendsPull = (state) => ['once', 'lot'].includes(state.params.turns);
export const suspectsOf = (state) => (friendsPull(state) && state.humans.length > 1 ? humansOf(state) : all(state));
/** v3: the friends can count who is left (two friends, or in v3 all others caught), so the simulated passengers point too. */
export const jury = (state) => friendsPull(state) && state.humans.length > 1
  && (state.humans.length === 2 || (state.params.turns === 'once' && humansOf(state).filter((p) => !p.caught).length < 2));
export const steps = (n) => `${n} step${n === 1 ? '' : 's'}`;
export const playing = (state) => ['ride', 'ask', 'vote'].includes(state.phase);
/** 'front' or 'rear' half, for the guard who does not know better. */
export const halfOf = (state, coach) => (coach < state.coaches.length / 2 ? 'front' : 'rear');
export const coachesOfHalf = (state, half) => state.coaches.map((_, i) => i).filter((i) => halfOf(state, i) === half);
