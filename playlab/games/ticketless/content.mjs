// The words of the game.
export const COACH_NAMES = ['Games room', 'Adda', 'Dining car', 'Stage', 'Window seats'];
// Only used when a train has more than five coaches.
export const SPARE_COACH_NAMES = ['Pantry', 'Luggage van', 'Sleeper'];

export const SIM_RIDERS = ['Chintu', 'Pinky Aunty', 'Bunty', 'Mrs Batliwala'];
export const SIM_TT = 'Tiwari ji';

export const EXCUSES = [
  'Ticket chai mein gir gaya. It fell in the chai!',
  'My ticket is in the other pant.',
  'Mummy has the ticket. Mummy is at home.',
  'I am only here to drop my friend.',
  'Phone is at 1%. Ticket is at 0%.',
  'This is not the platform?',
  'I was asleep when I boarded.',
  'The ticket is waitlisted. So am I, emotionally.',
  'A goat ate it. A very fast goat.',
  'Sir, you checked me yesterday!',
  "I am the window seat's cousin.",
  'Bas next station, sir. Just one stop!',
];

export const CAUGHT_LINES = ['Very nice story. Now the ticket.', 'Your face says ticket. Your pocket says no.'];
export const ASK_LINE = 'Ticket dikhaiye! Ticket, please!';
export const VALID_LINE = 'Sorry ji, valid ticket. Happy journey.';

export const CALLS = ['Not me!', 'That one!', 'Help!', 'Phew!', 'TT aa gaya!'];

// 24 of them, all worth the same.
export const DESIGNS = ['red', 'blue', 'green', 'gold', 'pink', 'black'].flatMap((ink) => ['lion', 'mango', 'kite', 'engine'].map((picture) => `${ink}-${picture}`));

const plural = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;

/** The rules that only some rounds have, for every role alike. */
function roundRules({ jolt, stampsToSafe, bolts, sealed, startChillar, loseAll, designs }) {
  const lines = [];
  if (jolt) lines.push(`The train jolts: in every step each person has a ${Math.round(100 * jolt)}% chance to lose the move and land in another coach.`);
  if (!stampsToSafe && !bolts) lines.push('In this train stamps never become a ticket, and nobody can run from a check.');
  if (sealed) lines.push('What a check finds stays in an envelope until the round ends. After a check, stamps no longer help that rider.');
  if (startChillar && loseAll) lines.push(`Everybody starts the round with ${startChillar} chillar. A rider who is caught loses all chillar of the round.`);
  if (designs) lines.push(`The stamp machine has ${DESIGNS.length} designs. Choose one for every stamp; they all count the same.`);
  return lines;
}

/**
 * Goal and danger of a role, two lines, on every screen of the round; then the
 * special rules of the round, if it has any.
 * role: what the player may know of it; "rider" does not know the own ticket.
 */
export function roleText(role, params, person = {}) {
  const lines = [...goalText(role, params, person), ...roundRules(params)];
  if (role === 'tt' && params.passSign) lines.push('A ticket holder can give the ticket to somebody in the same coach. You read in which coach, not who.');
  return lines;
}

function goalText(role, params, { checksLeft, choosesExcuse }) {
  const { points, stampsToSafe, fakes, hicMode, hicP, hicEvery } = params;
  const together = points.team
    ? `If a ticketless rider gets away, every rider gets +${points.team}.`
    : `If no ticketless rider is caught, you get +${points.nobodyCaught}.`;
  const stamps = `${stampsToSafe} stamps in different coaches`;
  const teamWork = points.team ? ' Riders are one team.' : '';
  switch (role) {
    case 'tt': {
      const wasted = `You have ${plural(checksLeft, 'check')}${checksLeft ? '; a wrong one is wasted' : ' left'}.`;
      if (!params.hiccups) return ['Find the riders with no ticket. Nobody hiccups: listen to what they say.', `They do not know it themselves, but the others see it. ${wasted}`];
      if (fakes === 0) return ['Find the riders with no ticket. They hiccup, and ticket holders cannot fake it:', `whoever hiccups has no ticket. ${wasted}`];
      if (fakes === 1) return ['Find the riders with no ticket. They hiccup. A ticket holder can fake only ONE hiccup:', `the same person hiccuping twice has no ticket. ${wasted}`];
      return ['Find the riders with no ticket. They hiccup.', `Ticket holders can fake a hiccup${fakes ? `, ${fakes} times each` : ' to fool you'}. ${wasted}`];
    }
    case 'wt': return [
      `You have NO ticket. You hiccup by yourself, ${hicMode === 'random' ? (hicP === 1 ? 'in every step after the first' : 'any moment') : `every ${hicEvery} steps`}; friends with tickets see a sweat drop on you.`,
      `Get away: last until the round ends${stampsToSafe ? `, or collect ${stamps}` : ''}. The TT catches you by checking you.`,
    ];
    case 'pakka': return params.holdersSit ? [
      `You have a ticket: the TT cannot catch you.${teamWork} You can walk and look around.`,
      `${together} Ticket holders do not stamp, fake hiccups or send tips.`,
    ] : [
      `You have a ticket: the TT cannot catch you.${teamWork} Stamps: +${points.stamp} chillar each.`,
      `${together} Help with your ${fakes === 1 ? 'ONE fake hiccup' : 'fake hiccups'}${params.pass && params.passes !== 0 ? ', or give your ticket away' : ''}. `
        + `Or sell one out by a secret tip for a samosa (+${points.samosa}).`,
    ];
    case 'rider': return [
      `You cannot see if you have a ticket. The others see it above you, and you see theirs.${teamWork}`,
      `${together} ${stampsToSafe ? `${stamps} are as good as a ticket.` : ''}`.trim(),
    ];
    default: // caught
      if (params.sitOut) return ['You are caught.', 'You wait here until the round ends.'];
      if (choosesExcuse) return ['You are caught. Now choose an excuse: the whole train hears it.', 'After that you serve chai and can block doors against the TT.'];
      return [
        'You are caught and serve chai now. You can walk, stamp, and block a door against the TT.',
        points.team ? `If another ticketless rider gets away, you still get +${points.team}.` : 'Help the others to get away.',
      ];
  }
}

const NUMBERS = ['no', 'a', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const times = (n, one, many = `${one}s`) => `${NUMBERS[n] ?? n} ${n === 1 ? one : many}`;

/** What each award is for, in words. */
export const AWARD_WORDS = {
  catch: (n) => times(n, 'catch', 'catches'),
  wrong: (n) => times(n, 'wrong check'),
  allCaught: () => 'caught every ticketless rider',
  stamp: (n) => times(n, 'stamp'),
  safe: () => 'earned a ticket with stamps',
  survive: () => 'never caught',
  team: () => 'a ticketless rider got away',
  nobodyCaught: () => 'nobody was caught',
  hero: (n) => (n === 1 ? 'saved a friend' : `saved ${NUMBERS[n] ?? n} friends`),
  samosa: () => 'samosa for a tip',
  gift: () => 'given at the start',
  lost: () => 'lost when caught',
};
