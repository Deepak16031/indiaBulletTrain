// Tags, metrics and intents: all that is measured from a log.
import { entries, playersOf } from '../../lib/log.mjs';
import { mean } from '../../lib/util.mjs';
import { view } from './screens.mjs';
import { freeRiders, isDue, isTT, mayFake, roleOf, ticketless, ttGap } from './state.mjs';

const ROLES = ['tt', 'wt', 'pakka', 'caught'];

export function tags(state) {
  const playing = state.phase === 'play';
  const each = (of) => Object.fromEntries(Object.values(state.people).map((p) => [p.id, of(p)]));
  return {
    round: state.round,
    rules: state.params.rules,
    phase: playing ? 'play' : 'summary',
    role: each((p) => roleOf(state, p)),
    // How many of the actions on the screen make sense just now; null between rounds.
    choice: playing ? Object.fromEntries(state.humans.map((id) => [id, sensibleActions(state, state.people[id])])) : null,
  };
}

/**
 * Counts what a sensible person would consider. Generous: an action counts when
 * there is some reason for it, not only when it is the best.
 */
function sensibleActions(state, me) {
  const { actions } = view(state, me.id);
  const has = (id) => actions.some((a) => a.id === id);
  const count = (...reasons) => reasons.filter(Boolean).length;
  if (actions.length === 1) return 1;
  if (state.params.holdersSit && me.ticket && !isTT(state, me)) return 1; // walking about changes nothing
  const ways = [['left', -1], ['right', 1]].filter(([side]) => has(side)).map(([, way]) => way);

  if (isTT(state, me)) {
    const here = freeRiders(state).some((p) => p.coach === me.coach);
    const { ttBlind } = state.params;
    const lead = (way) => freeRiders(state).some((p) => p.coach === me.coach + way)
      || (!ttBlind && [...state.flashes, ...state.tipsForTT.map((t) => t.coach)].some((c) => Math.sign(c - me.coach) === way));
    const leads = ways.filter(lead).length;
    const trap = has('whistle') && freeRiders(state).filter((p) => p.coach === me.coach).length > 1;
    return count(has('check'), here, trap) + (leads || (here ? 0 : 1)); // with no lead at all, walking on is the one idea
  }
  if (me.excuses) return actions.length;
  const gap = ttGap(state, me);
  if (me.caught) {
    const usefulBlock = gap !== null && actions.some((a) => a.id.startsWith('block-'));
    return ways.length + count(has('stamp'), usefulBlock);
  }
  const knowsBare = state.params.ownTicket && !me.ticket;
  const danger = knowsBare && isDue(state, me);
  const bolt = gap === 0 && state.step > 0 && actions.some((a) => a.id.startsWith('bolt-'));
  if (knowsBare) {
    return ways.filter((way) => !(danger && gap === way)).length
      + count(!(danger && gap !== null), has('stamp') && !(danger && gap === 0), bolt, has('tip') && !(danger && gap !== null));
  }
  const friendInNeed = has('pass') && ticketless(state).some((p) => p.coach === me.coach);
  const fake = has('hic-stay') && mayFake(me) && gap !== null;
  return ways.length + count(has('stamp'), fake, friendInNeed, has('tip'), bolt && !state.params.ownTicket);
}

// ---------- reading the log ----------

const roundsOf = (log) => entries(log, 'event').filter((e) => e.kind === 'round-end').map((e) => e.stats);

/** Every step of every human seat: {player, step, round, role, choice, actions}. */
function seatSteps(log) {
  const tagsAt = new Map(entries(log, 'tags').map((e) => [e.step, e.tags]));
  return entries(log, 'screen').flatMap(({ player, step, actions }) => {
    const now = tagsAt.get(step);
    return now.phase === 'play' ? [{ player, step, round: now.round, role: now.role[player], choice: now.choice[player], actions }] : [];
  });
}

const percent = (part, whole) => (whole ? (100 * part) / whole : null);
const sum = (list, key) => list.reduce((total, item) => total + item[key], 0);

/** Steps from a catch to the first free action, or to the end of the round. */
function waitsAfterCatch(log) {
  const steps = seatSteps(log);
  const waits = [];
  for (const player of playersOf(log)) {
    for (const round of new Set(steps.map((s) => s.round))) {
      const caught = steps.filter((s) => s.player === player.id && s.round === round && s.role === 'caught');
      if (!caught.length) continue;
      const free = caught.findIndex((s) => s.choice > 1 && !s.actions[0].id.startsWith('excuse-'));
      if (free !== -1) waits.push(free + 1);
      else if (caught.length > 1) waits.push(caught.length + 1);
    }
  }
  return waits;
}

export function metrics(log) {
  const rounds = roundsOf(log);
  if (!rounds.length) return {};
  const steps = seatSteps(log);
  const wt = sum(rounds, 'wt');
  const played = sum(rounds, 'length') / log[0].tick;
  const each = (key) => sum(rounds, key) / rounds.length;
  const ended = (reason) => percent(rounds.filter((r) => r.reason === reason).length, rounds.length);
  const out = {
    'W.T. caught %': percent(sum(rounds, 'caught'), wt),
    'W.T. safe by stamps %': percent(sum(rounds, 'safe'), wt),
    'W.T. survived %': percent(sum(rounds, 'survived'), wt),
    'round s': each('length'),
    'ended: none left %': ended('none left'),
    'ended: no checks %': ended('checks'),
    'ended: time %': ended('time'),
    'checks/round': each('checks'),
    'wrong checks/round': each('wrong'),
    'first check step': mean(rounds.map((r) => r.firstCheck)),
    'passes/round': each('passes'),
    'tips/round': each('tips'),
    'bolts/round': each('bolts'),
    'fakes/round': each('fakes'),
    'whistles/round': each('whistles'),
    'TT alone %': percent(sum(rounds, 'ttAlone'), played),
    'W.T. near TT %': percent(sum(rounds, 'wtNear'), sum(rounds, 'wtSteps')),
    'W.T. met TT when due %': percent(sum(rounds, 'met'), wt),
    'steps from caught to free action': mean(waitsAfterCatch(log)),
  };
  for (const role of ROLES) {
    const mine = steps.filter((s) => s.role === role);
    out[`one sensible action %, ${role}`] = percent(mine.filter((s) => s.choice < 2).length, mine.length);
  }
  return out;
}

// ---------- intents ----------

const vacuous = { pass: true, detail: 'no diaries in this game' };

function diaryIntent(log, findBad) {
  const diaries = entries(log, 'diary').filter((d) => !d.late);
  if (!diaries.length) return vacuous;
  const tagsAt = new Map(entries(log, 'tags').map((e) => [e.step, e.tags]));
  const nameOf = (id) => playersOf(log).find((p) => p.id === id).name;
  const bad = findBad(diaries.map((d) => ({ ...d, role: tagsAt.get(d.step).role[d.player], tags: tagsAt.get(d.step) })));
  return { pass: !bad.length, detail: bad.length ? bad.map((d) => `${nameOf(d.player)} ${d.mood} at ${d.t} s`).join(', ') : 'never' };
}

export const intents = [
  {
    id: '1-real-choice',
    text: 'Each role has a real choice in at least 80% of its steps',
    check(log) {
      const steps = seatSteps(log);
      const shares = ROLES.map((role) => [role, steps.filter((s) => s.role === role)]).filter(([, list]) => list.length)
        .map(([role, list]) => [role, percent(list.filter((s) => s.choice > 1).length, list.length)]);
      return { pass: shares.every(([, share]) => share >= 80), detail: shares.map(([role, share]) => `${role} ${Math.round(share)}%`).join(', ') };
    },
  },
  {
    id: '2-close-shave',
    text: 'Every W.T. meets the TT (same or next coach) while a hiccup is due at least once a round',
    check(log) {
      const rounds = roundsOf(log).filter((r) => r.hiccups);
      if (!rounds.length) return { pass: null, detail: 'no round with hiccups' };
      return { pass: rounds.every((r) => r.met === r.wt), detail: rounds.map((r) => `${r.met} of ${r.wt}`).join(', ') };
    },
  },
  {
    id: '3-early-check',
    text: 'The TT makes the first check by step 5',
    check(log) {
      const firsts = roundsOf(log).map((r) => r.firstCheck);
      return { pass: firsts.length > 0 && firsts.every((s) => s !== null && s <= 5), detail: `first check in step ${firsts.map((s) => s ?? 'never').join(', ')}` };
    },
  },
  {
    id: '4-short-waits',
    text: 'Nobody is without a real action for more than 2 steps in a row',
    check(log) {
      let longest = 0;
      const run = {};
      for (const { player, round, choice } of seatSteps(log)) {
        const key = `${player}:${round}`;
        run[key] = choice > 1 ? 0 : (run[key] ?? 0) + 1;
        longest = Math.max(longest, run[key]);
      }
      return { pass: longest <= 2, detail: `longest wait ${longest} steps` };
    },
  },
  {
    id: '5-round-length',
    text: 'A round lasts 50 to 100 s',
    check(log) {
      const lengths = roundsOf(log).map((r) => r.length);
      return { pass: lengths.length > 0 && lengths.every((s) => s >= 50 && s <= 100), detail: `${lengths.join(' s, ')} s` };
    },
  },
  {
    id: '6-caught-mood',
    text: 'In the 2 steps after being caught the mood is not bored, annoyed or left-out',
    check(log) {
      const catches = entries(log, 'event').filter((e) => e.kind === 'caught');
      return diaryIntent(log, (diaries) => diaries.filter((d) => ['bored', 'annoyed', 'left-out'].includes(d.mood)
        && catches.some((c) => c.who[1] === d.player && d.step >= c.step && d.step < c.step + 2)));
    },
  },
  {
    id: '7-tt-mood',
    text: 'The TT is not bored or confused 2 steps in a row',
    check: (log) => diaryIntent(log, (diaries) => {
      const bad = diaries.filter((d) => d.role === 'tt' && d.tags.phase === 'play' && ['bored', 'confused'].includes(d.mood));
      return bad.filter((d) => bad.some((before) => before.player === d.player && before.step === d.step - 1));
    }),
  },
  {
    id: '8-no-confusion',
    text: 'Nobody is confused after step 2 of their first round',
    check: (log) => diaryIntent(log, (diaries) => diaries.filter((d) => d.mood === 'confused' && d.step > 2)),
  },
  {
    id: '9-fair-hunt',
    text: 'A blind TT catches at most 40% of W.T.; a watching one 50 to 75%',
    // One game has four to six W.T.: a share of them says nothing. Read the
    // metric "W.T. caught %" of a sweep instead.
    check(log) {
      const rounds = roundsOf(log);
      return { pass: null, detail: `caught ${sum(rounds, 'caught')} of ${sum(rounds, 'wt')}; only a sweep can judge this` };
    },
  },
];

