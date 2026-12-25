// Small questions about the state, shared by the rules, the screens and the measures.
export const LEFT = -1;
export const RIGHT = 1;

export const isTT = (state, person) => state.tts.includes(person.id);
export const ttsOf = (state) => state.tts.map((id) => state.people[id]);
export const ridersOf = (state) => Object.values(state.people).filter((p) => !isTT(state, p));
export const humansOf = (state) => state.humans.map((id) => state.people[id]);
export const freeRiders = (state) => ridersOf(state).filter((p) => !p.caught);
export const ticketless = (state) => freeRiders(state).filter((p) => !p.ticket);
export const label = (person) => (person.sim ? `${person.name} (sim)` : person.name);
export const coachExists = (state, coach) => coach >= 0 && coach < state.coaches.length;

const mayHiccup = (state, person) => state.params.hiccups && !person.ticket && !person.caught;
/** By the clock: will this rider hiccup at the end of the step that is now being chosen? */
export const isDue = (state, person) => mayHiccup(state, person) && state.params.hicMode === 'clock' && person.nextHic === state.step;
/** By chance: can it happen in this step? Nobody is told ahead whether it will. */
export const isAtRisk = (state, person) => mayHiccup(state, person) && state.params.hicMode === 'random' && person.nextHic <= state.step;

/** tt | wt | pakka | caught: the truth, for the log. */
export function roleOf(state, person) {
  if (isTT(state, person)) return 'tt';
  if (person.caught) return 'caught';
  return person.ticket ? 'pakka' : 'wt';
}

/** Where the nearest TT is, seen from a rider: -1, 0, 1, or null when out of sight. */
export function ttGap(state, person) {
  const gaps = ttsOf(state).map((tt) => tt.coach - person.coach).sort((a, b) => Math.abs(a) - Math.abs(b));
  return Math.abs(gaps[0]) <= 1 ? gaps[0] : null;
}

/** Every second step, never the first: the rules of the round decide. */
export const inTunnel = (state) => state.params.tunnels && state.step % 2 === 1;

export const canStamp = (person) => person.lastStamp !== person.coach;
export const mayCheck = (state, tt) => state.step > 0 && tt.checksLeft > 0 && state.step > tt.frozenUntil;
export const mayFake = (person) => person.fakesLeft === null || person.fakesLeft > 0;

/** The debug list for tests: who must not be given away to whom at this moment. */
export function secrets(state) {
  return {
    ticketless: ticketless(state).map((p) => p.name),
    ownTicketHidden: state.params.ownTicket ? [] : freeRiders(state).map((p) => p.name),
  };
}
