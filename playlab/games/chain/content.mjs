// The words of the game.
export const COACH_NAMES = ['Games room', 'Dining car', 'Stage', 'Window seats', 'Reading room', 'Garden lounge'];
export const SIM_NAMES = ['Chintu', 'Pinky Aunty', 'Bunty', 'Mrs Batliwala', 'Doctor sahab', 'Guddu', 'Lalita ji'];

/** What a caught puller may tell the whole train. */
export const ANNOUNCEMENTS = [
  'Yatrigan kripya dhyan dein: I stopped a bullet train for one samosa.',
  'The delay is regretted. The samosa is not.',
  'Attention please: I thought it was the light switch.',
  'This train was stopped by my stomach. Thank you.',
  'I only wanted to hang my towel there.',
  'The next stop is also my fault. Sorry in advance.',
  'Mummy, if you hear this: I did eat something.',
];

export const AWARD_WORDS = {
  deliver: (n) => (n === 1 ? 'one plate delivered' : `${n} plates delivered`),
  plate: (n) => (n === 1 ? 'a plate' : `${n} plates`),
  withFriend: (n) => (n === 1 ? 'a plate with a friend' : `${n} plates with friends`),
  withSim: (n) => (n === 1 ? 'a plate with a sim' : `${n} plates with sims`),
  right: () => 'pointed at the puller',
  wrong: () => 'bought a chai for a wrong finger',
  chai: (n) => (n === 1 ? 'got a sorry-chai' : `got ${n} sorry-chais`),
  lost: () => 'the money of this round is gone',
  caught: () => 'fine for a pulled chain',
  away: () => 'stopped the train and got away',
  onTime: () => 'the train was never stopped',
};

/** Role and goal, two lines, on every screen of a round. */
export function roleText(role, phase, params) {
  if (params.clear) return clearRoleText(role, phase, params);
  const { points, watch, errands } = params;
  const deal = `Right finger: +${points.right}. Wrong finger: ${points.wrong ? `you buy that person a chai (${points.wrong})` : 'costs nothing'}.`;
  if (role === 'puller') {
    return ['YOU are the secret CHAIN PULLER. You want a samosa from a field with no station.', {
      ride: `Goal: pull the chain before the ride ends, then do not be found out (+${points.away}).`,
      ask: 'Goal: look innocent. You may lie, but your hands are oily.',
      vote: `Goal: caught = nobody else gets more fingers than you. ${deal}`,
    }[phase]];
  }
  return ['You are a PASSENGER. One of the others is the secret chain puller.', {
    ride: `Goal: ${errands ? 'bring pakoras around for chillar, and ' : ''}remember who is with you${watch ? ', or watch the chain' : ''}. Soon somebody stops the train.`,
    ask: 'Goal: find out who pulled the chain. The puller has oily hands and may lie.',
    vote: `Goal: point at the puller. ${deal}`,
  }[phase]];
}

/** The words of v2. */
function clearRoleText(role, phase, { points, watch, errands, friendsPull }) {
  const deal = `Right finger: +${points.right}. Wrong finger: ${points.wrong}, and that person gets a chai.`;
  if (role === 'puller') {
    return ['YOU are the secret CHAIN PULLER. You want a samosa from a field with no station.', {
      ride: `Goal: pull the chain before the ride ends and get away (+${points.away}). Caught: you lose this round's chillar and ${-points.caught} more.`,
      ask: 'Goal: look innocent. You may lie. Your hands are oily: say who fed you!',
      vote: 'Goal: you are caught if nobody else gets more fingers than you.',
    }[phase]];
  }
  return [`You are a PASSENGER. The secret chain puller is one of ${friendsPull ? 'your friends, never a simulated passenger (sim)' : 'the other 7: a friend, or a simulated passenger (sim)'}.`, {
    ride: `Goal: ${errands ? 'take your pakoras to people, and ' : ''}know who is with you${watch === 'all' ? ', or watch for the hand' : ''}. Soon somebody stops the train: find out who.`,
    ask: 'Goal: find out who pulled the chain. The puller may lie.',
    vote: `Goal: point at the puller. ${deal}`,
  }[phase]];
}
