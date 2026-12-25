// Tags, metrics and intents: all that is measured from a log.
import { entries, playersOf } from '../../lib/log.mjs';
import { mean } from '../../lib/util.mjs';
import { suspicion } from './bots.mjs';
import { suspicion3 } from './bots3.mjs';
import { suspicion5 } from './bots5.mjs';
import { view } from './screens.mjs';
import { all, matesOf, playing, roleOf } from './state.mjs';

const ROLES = ['puller', 'passenger'];

export function tags(state) {
  return {
    round: state.round,
    rules: state.params.rules,
    phase: state.phase,
    role: Object.fromEntries(all(state).map((p) => [p.id, roleOf(state, p)])),
    // How many of the actions on the screen make sense just now; null between rounds.
    choice: playing(state) ? Object.fromEntries(state.humans.map((id) => [id, sensibleActions(state, state.people[id])])) : null,
  };
}

/** Counts what a sensible person would consider; naming two people counts as two. */
function sensibleActions(state, me) {
  const { actions, facts } = view(state, me.id);
  const has = (id) => actions.some((a) => a.id === id);
  const count = (...reasons) => reasons.filter(Boolean).length;
  const puller = facts.role === 'puller';
  if (actions.length === 1) return 1;
  if (facts.v3 && state.phase === 'ride') {
    const people = facts.here.length;
    const ways = ['left', 'right'].filter((side, i) => has(side) && (facts.next[i] > 0 || puller || !people)).length;
    return (has('share') ? people : 0) + ways + count(has('pull'), has('share') && !facts.v5); // or keep clean hands
  }
  if (state.phase === 'ride') {
    const company = matesOf(state, me).length;
    const ways = [['left', -1, 0], ['right', 1, 1]].filter(([side]) => has(side));
    const good = ways.filter(([, way, i]) => (facts.errand !== null && Math.sign(facts.errand - me.coach) === way) || facts.next[i] > 0 || puller).length;
    // When the exact coach is told, watching one single other tells nothing new.
    const watch = has('watch') && !puller && company > (state.params.vagueGuard ? 0 : 1) && me.guards === null;
    return good + count(company > 0, watch, has('pull'));
  }
  if (puller && facts.v3 && state.phase === 'ask') return facts.others.length + count(facts.mayLook, true); // to blame, to look at, or keep quiet
  if (puller) return facts.others.length;
  const suspects = Object.values((facts.v5 ? suspicion5 : facts.v3 ? suspicion3 : suspicion)(facts)).filter((p) => p > 0).length;
  if (facts.v5 && state.phase === 'ask') return (facts.ours ? facts.eaters : facts.mates).length + (facts.pointed ? 1 : 2) * suspects + 1; // to clear, to blame, to point at, or listen
  if (state.phase === 'vote') return facts.saw ? 1 : suspects + 1; // or nobody
  if (facts.v3) return (facts.ours ? [facts.sure ?? []].flat().length : facts.mates.length) + (facts.mayLook ? suspects : 0) + Math.max(1, suspects); // to vouch, to look at, to blame
  const friends = facts.places.includes(facts.myPlace) ? 0 : facts.mates.length;
  const looks = facts.saw ? 1 : suspects; // a look can also convince the others
  return friends + looks + count(suspects > 0);
}

// ---------- reading the log ----------

const roundsOf = (log) => entries(log, 'event').filter((e) => e.kind === 'round-end').map((e) => e.stats);
const percent = (part, whole) => (whole ? (100 * part) / whole : null);
const sum = (list, key) => list.reduce((total, item) => total + item[key], 0);

/** Every playing step of every human seat: {player, step, round, phase, role, choice}. */
function seatSteps(log) {
  return entries(log, 'tags').flatMap(({ step, tags: now }) => (now.choice
    ? playersOf(log).map(({ id }) => ({ player: id, step, round: now.round, phase: now.phase, role: now.role[id], choice: now.choice[id] })) : []));
}

function longestWait(log) {
  const run = {};
  let longest = 0;
  for (const { player, round, choice } of seatSteps(log)) {
    const key = `${player}:${round}`;
    run[key] = choice > 1 ? 0 : (run[key] ?? 0) + 1;
    longest = Math.max(longest, run[key]);
  }
  return longest;
}

/** null when it cannot be told; else whether somebody caught as the puller beat, or tied with, every human who never was. */
function winnerWasCaught(log) {
  const rounds = roundsOf(log);
  const caught = new Set(rounds.filter((r) => r.end === 'caught' && r.humanPuller).map((r) => r.puller));
  const total = (id) => rounds.reduce((sum, r) => sum + r.humanChillar[id], 0);
  const ids = playersOf(log).map((p) => p.id);
  const clean = ids.filter((id) => !caught.has(id));
  if (!caught.size || !clean.length) return null;
  return 100 * (Math.max(...[...caught].map(total)) >= Math.max(...clean.map(total)));
}

/** Of the rounds in which a human got away: how often nobody else earned as much. */
function awayIsBest(rounds) {
  const away = rounds.filter((r) => r.end === 'away' && r.humanPuller);
  return percent(away.filter((r) => Object.entries(r.humanChillar).every(([id, n]) => id === r.puller || n < r.humanChillar[r.puller])).length, away.length);
}

export function metrics(log) {
  const rounds = roundsOf(log);
  if (!rounds.length) return {};
  const stopped = rounds.filter((r) => r.end !== 'on time');
  const steps = seatSteps(log);
  const each = (key) => sum(rounds, key) / rounds.length;
  const crowd = (test) => percent(stopped.filter((r) => test(r.mates)).length, stopped.length);
  const awayWhen = (test) => { const some = stopped.filter((r) => test(r.mates)); return percent(some.filter((r) => r.end === 'away').length, some.length); };
  const ownFingers = sum(stopped, 'fingers');
  const out = {
    'puller away %': percent(stopped.filter((r) => r.end === 'away').length, stopped.length),
    'never pulled %': percent(rounds.length - stopped.length, rounds.length),
    'right fingers %': percent(sum(stopped, 'right'), ownFingers),
    'pointed at nobody %': percent(sum(stopped, 'nobody'), ownFingers),
    'round s': each('length'),
    'pull in step': mean(stopped.map((r) => r.pullStep)),
    'pulled alone %': crowd((n) => n === 0),
    'pulled with one %': crowd((n) => n === 1),
    'pulled with more %': crowd((n) => n > 1),
    'away % alone': awayWhen((n) => n === 0),
    'away % with one': awayWhen((n) => n === 1),
    'away % with more': awayWhen((n) => n > 1),
    'seen by a watcher %': percent(stopped.filter((r) => r.seen).length, stopped.length),
    'oily %': percent(sum(stopped, 'oily'), sum(stopped, 'travellers')),
    'delivered/round': each('delivered'),
    'watches/round': each('watches'),
    'vouches/round': each('vouches'),
    'looks/round': each('looks'),
    'blames/round': each('blames'),
    'innocent friends oily %': mean(stopped.map((r) => r.friendsOily)),
    'friends at the pull': mean(stopped.map((r) => r.friends)),
    'human puller %': percent(rounds.filter((r) => r.humanPuller).length, rounds.length),
    'chillar puller': each('pullerChillar'),
    'chillar passenger': each('passengerChillar'),
    'winner was caught %': winnerWasCaught(log),
    'got away = best of the round %': awayIsBest(rounds),
    'longest wait steps': longestWait(log),
  };
  for (const role of ROLES) {
    const mine = steps.filter((s) => s.role === role);
    out[`one sensible action %, ${role}`] = percent(mine.filter((s) => s.choice < 2).length, mine.length);
  }
  return out;
}

// ---------- intents ----------

function diaryIntent(log, findBad) {
  const diaries = entries(log, 'diary').filter((d) => !d.late);
  if (!diaries.length) return { pass: null, detail: 'no diaries in this game' };
  const tagsAt = new Map(entries(log, 'tags').map((e) => [e.step, e.tags]));
  const nameOf = (id) => playersOf(log).find((p) => p.id === id).name;
  const bad = findBad(diaries.map((d) => ({ ...d, tags: tagsAt.get(d.step), role: tagsAt.get(d.step).role[d.player] })));
  return { pass: !bad.length, detail: bad.map((d) => `${nameOf(d.player)} ${d.mood} at ${d.t} s`).join(', ') || 'never' };
}

const onlySweep = (detail) => ({ pass: null, detail: `${detail}; only a sweep can judge this` });

export const intents = [
  {
    id: '1-real-choice',
    text: 'Every player has a real choice in at least 80% of the steps',
    check(log) {
      const steps = seatSteps(log);
      const shares = playersOf(log).map((p) => {
        const mine = steps.filter((s) => s.player === p.id);
        return [p.name, percent(mine.filter((s) => s.choice > 1).length, mine.length)];
      });
      return { pass: shares.length > 0 && shares.every(([, share]) => share >= 80), detail: shares.map(([n, share]) => `${n} ${Math.round(share)}%`).join(', ') };
    },
  },
  {
    id: '2-short-waits',
    text: 'Nobody is without a real choice for more than 2 steps in a row',
    check: (log) => ({ pass: longestWait(log) <= 2, detail: `longest wait ${longestWait(log)} steps` }),
  },
  {
    id: '3-round-length',
    text: 'A round lasts 60 to 120 s',
    check(log) {
      const lengths = roundsOf(log).map((r) => r.length);
      return { pass: lengths.length > 0 && lengths.every((s) => s >= 60 && s <= 120), detail: `${lengths.join(' s, ')} s` };
    },
  },
  {
    id: '4-puller-dares',
    text: 'The train really stops in every round',
    check(log) {
      const ends = roundsOf(log).map((r) => r.end);
      return { pass: ends.length > 0 && ends.every((e) => e !== 'on time'), detail: ends.join(', ') };
    },
  },
  {
    id: '5-clues-pay',
    text: 'A clue-using accuser beats a blind one by at least 20 points of right fingers',
    check(log) {
      const rounds = roundsOf(log);
      return onlySweep(`${sum(rounds, 'right')} of ${sum(rounds, 'fingers')} fingers were right`);
    },
  },
  {
    id: '6-fair-hunt',
    text: 'The puller gets away in 40 to 60% of the stops against clue-users',
    check(log) {
      return onlySweep(`rounds ended: ${roundsOf(log).map((r) => r.end).join(', ')}`);
    },
  },
  {
    id: '6b-fair-when-shared',
    text: 'The puller gets away in 30 to 50% of the stops against passengers who share everything on the call',
    check: () => onlySweep('see sharing.mjs'),
  },
  {
    id: '6c-caught-costs',
    text: 'Nobody who was caught as the puller ends with the most chillar',
    check(log) {
      const share = winnerWasCaught(log);
      return { pass: share === null ? null : share === 0, detail: share === null ? 'no human was caught' : share ? 'a caught puller won' : 'no caught puller won' };
    },
  },
  {
    id: '7-penalty-is-fun',
    text: 'A caught puller is not annoyed, bored or left out in the 3 steps after it',
    check(log) {
      const caught = entries(log, 'event').filter((e) => e.kind === 'announce');
      return diaryIntent(log, (diaries) => diaries.filter((d) => ['bored', 'annoyed', 'left-out'].includes(d.mood)
        && caught.some((e) => e.who[0] === d.player && d.step >= e.step - 1 && d.step < e.step + 2)));
    },
  },
  {
    id: '8-ride-not-boring',
    text: 'No passenger is bored 2 steps in a row before the train stops',
    check: (log) => diaryIntent(log, (diaries) => {
      const bored = diaries.filter((d) => d.tags.phase === 'ride' && d.role === 'passenger' && d.mood === 'bored');
      return bored.filter((d) => bored.some((b) => b.player === d.player && b.step === d.step - 1));
    }),
  },
  {
    id: '9-no-confusion',
    text: 'Nobody is confused after the first round',
    check: (log) => diaryIntent(log, (diaries) => diaries.filter((d) => d.mood === 'confused' && d.tags.round > 1)),
  },
];
