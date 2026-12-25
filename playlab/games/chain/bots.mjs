import { pullers3, roam, seekers3 } from './bots3.mjs';
import { play5, pullers5, seekers5 } from './bots5.mjs';

// Policies. Each gets a player's own view and nothing else, like a person.
// A policy is two halves: how one looks for the puller, and how one pulls.
const has = (view, id) => view.actions.some((a) => a.id === id);
const sideOf = (way) => (way < 0 ? 'left' : 'right');
const at = (action, name) => ({ action, args: { name } });
const namesOf = (facts) => facts.others.map((o) => o.name);

/** Any action, any argument. */
export function anything(view, memory, rng) {
  const { id, args = {} } = rng.pick(view.actions);
  return { action: id, args: Object.fromEntries(Object.entries(args).map(([key, allowed]) => [key, rng.pick(allowed)])) };
}

// ---------- the ride ----------

/** Pakoras first, company second, sometimes an eye on the chain. The same for everybody, so that it betrays nobody. */
function busy(view, rng, { watches = true } = {}) {
  const { facts } = view;
  const options = [{ action: 'stay', score: 0.6 * Math.min(facts.here.length, 2) }];
  for (const [i, way] of [-1, 1].entries()) {
    if (!has(view, sideOf(way))) continue;
    const towards = facts.errand !== null && Math.sign(facts.errand - facts.coach) === way;
    options.push({ action: sideOf(way), score: (towards ? 1.4 : 0) + 0.4 * Math.min(facts.next[i], 2) });
  }
  // A guard blocks this chain and gives everybody here an alibi; twice in a row it is only standing around.
  if (watches && has(view, 'watch') && facts.here.length) options.push({ action: 'watch', score: facts.here.length > 1 ? 1.2 : 0.6 });
  if (facts.watchAll && facts.stepsLeft <= 4) options.push({ action: 'watch', score: 2 }); // who would not?
  for (const o of options) o.score += rng() * 1.2;
  return { action: options.sort((a, b) => b.score - a.score)[0].action };
}

// ---------- who did it? ----------

/** The share of passengers with oily hands, as a person learns it after some rounds (measured). */
const oilyGuess = (facts) => (facts.fed ? 0.53 : facts.oilSteps ? [0.3, 0.55][facts.oilSteps - 1] ?? 0.75 : 0.02);
const SELF = 0.5; // "I was alone, far away"
const NOT_WITH = 0.35; // a vouch may be a lie

/** name -> probability, from what this player saw and what everybody heard. */
export function suspicion(facts) {
  const list = namesOf(facts);
  const weight = Object.fromEntries(facts.others.map((o) => [o.name, o.lot]));
  if (facts.saw) return Object.fromEntries(list.map((n) => [n, Number(n === facts.saw)]));
  const atChain = facts.places.includes(facts.myPlace);
  const exact = facts.places.length === 1;
  if (exact) for (const n of list) if (facts.mates.includes(n) !== atChain) weight[n] = 0;
  if (!exact && !atChain) for (const n of facts.mates) weight[n] = 0;
  const near = (c) => facts.places.includes(c);
  if (facts.guarded) for (const n of facts.mates) weight[n] = 0; // it was not our chain
  for (const k of facts.known) if (!near(k.coach)) weight[k.name] = 0;
  const oilyKnown = new Set(facts.sawDeliver);
  for (const r of facts.shared ?? []) {
    if (r.saw) return Object.fromEntries(list.map((n) => [n, Number(n === r.saw)]));
    if (!near(r.coach) || r.guarded) {
      for (const n of r.mates) if (n !== facts.me) weight[n] = 0;
      if (r.from !== facts.me) weight[r.from] *= SELF; // only their own word, if nobody else was there
    }
    for (const k of r.known) if (k.name !== facts.me && !near(k.coach)) weight[k.name] = 0;
    for (const n of r.sawDeliver) oilyKnown.add(n);
  }
  const vouched = new Set();
  for (const s of facts.says) {
    if (s.kind === 'look' && s.to !== facts.me) {
      if (!s.oily) weight[s.to] = 0;
      // Two people looking at the same hands learn it only once.
      else if (!oilyKnown.has(s.to)) { weight[s.to] /= oilyGuess(facts); oilyKnown.add(s.to); }
    }
    if (s.from === facts.me) continue;
    if (s.kind === 'vouch') {
      const together = (n) => n === facts.me || facts.mates.includes(n);
      // "With me, far from the chain": I know better if I was with one of them only, or near the chain with them.
      if (together(s.from) !== together(s.to) || (atChain && together(s.from))) weight[s.from] *= 8;
      else if (!vouched.has(s.to)) { weight[s.to] *= NOT_WITH; weight[s.from] *= 0.6; vouched.add(s.to); }
    }
    if (s.kind === 'blame') {
      if (s.to === facts.me) weight[s.from] *= 3;
      else { weight[s.to] *= 2.5; weight[s.from] *= 1.2; }
    }
  }
  delete weight[facts.me];
  const total = Object.values(weight).reduce((a, b) => a + b, 0);
  // Everything contradicts itself: start again from nothing.
  if (!total) return Object.fromEntries(list.map((n) => [n, 1 / list.length]));
  return Object.fromEntries(list.map((n) => [n, weight[n] / total]));
}

function worst(odds, rng) {
  const top = Math.max(...Object.values(odds));
  return { name: rng.pick(Object.keys(odds).filter((n) => odds[n] > top - 1e-9)), odds: top };
}

const looked = (facts) => facts.says.filter((s) => s.kind === 'look').map((s) => s.to);

/** An honest passenger who thinks: say what you are sure of, else look, else help a friend. */
function askWithClues(facts, rng) {
  const odds = suspicion(facts);
  const top = worst(odds, rng);
  if (top.odds > 0.75) return at('blame', top.name);
  const atChain = facts.places.includes(facts.myPlace);
  const vouchedFor = facts.says.filter((s) => s.kind === 'vouch').map((s) => s.to);
  const friends = atChain ? [] : facts.mates.filter((n) => !vouchedFor.includes(n));
  const unknown = Object.fromEntries(Object.entries(odds).filter(([n, p]) => p > 0 && !looked(facts).includes(n) && !facts.sawDeliver.includes(n)));
  if (friends.length && (facts.asked === 0 ? rng.chance(0.6) : !facts.mayLook || !Object.keys(unknown).length)) return at('vouch', rng.pick(friends));
  if (facts.mayLook && Object.keys(unknown).length) return at('look', facts.asked ? worst(unknown, rng).name : rng.pick(Object.keys(unknown)));
  if (friends.length) return at('vouch', rng.pick(friends));
  return { action: 'quiet' };
}

/** Points when the chai it may cost is worth the risk. */
function pointWithClues(facts, rng) {
  const top = worst(suspicion(facts), rng);
  const { right, wrong } = facts.points;
  return top.odds * right + (1 - top.odds) * wrong > 0 ? at('point', top.name) : { action: 'nobody' };
}

export const seekers = {
  clue: { ask: askWithClues, point: pointWithClues },
  // Half a mind each, to see which clues carry the game.
  hands: { ask: askWithClues, point: (facts, rng) => pointWithClues({ ...facts, saw: null, guarded: false, known: [], myPlace: null, places: [], mates: [], says: facts.says.filter((s) => s.kind === 'look') }, rng) },
  alibi: { ask: askWithClues, point: (facts, rng) => pointWithClues({ ...facts, says: facts.says.filter((s) => s.kind !== 'look') }, rng) },
  // Says and looks at anything true, but does not think about it.
  blind: {
    ask: (facts, rng) => (facts.mates.length && rng.chance(0.5) ? at('vouch', rng.pick(facts.mates)) : at('look', rng.pick(namesOf(facts)))),
    point: (facts, rng) => at('point', rng.pick(namesOf(facts))),
  },
};

// ---------- pulling ----------

export const pullers = {
  // At the first good moment that is not obviously bad.
  careless: {
    ride: (view, rng) => (has(view, 'pull') && rng.chance(0.6) ? { action: 'pull' } : busy(view, rng)),
    ask: (facts, rng) => at(rng.pick(['vouch', 'look', 'blame']), rng.pick(namesOf(facts))),
    point: (facts, rng) => at('point', rng.pick(namesOf(facts))),
  },
  careful: {
    ride(view, rng) {
      const { facts } = view;
      if (has(view, 'pull')) {
        const crowd = facts.here.length;
        const last = facts.stepsLeft <= 1;
        if (last) return { action: 'pull' };
        if (!facts.watchedHere && rng.chance([0.15, 0.3, 0.75][Math.min(crowd, 2)])) return { action: 'pull' };
      }
      return busy(view, rng);
    },
    ask(facts, rng) {
      // The other one here knows it was me: word against word, so be the first to say it.
      if (facts.places.length === 1 && facts.mates.length === 1 && facts.asked === 0) return at('blame', facts.mates[0]);
      if (!facts.mayLook) return { action: 'quiet' };
      const oily = facts.sawDeliver.filter((n) => !looked(facts).includes(n));
      if (oily.length) return at('look', rng.pick(oily));
      const fresh = namesOf(facts).filter((n) => !looked(facts).includes(n));
      return fresh.length && rng.chance(0.6) ? at('look', rng.pick(fresh)) : { action: 'quiet' };
    },
    /** Joins the crowd: whoever looks guilty to the others. */
    point(facts, rng) {
      const heat = Object.fromEntries(namesOf(facts).map((n) => [n, 1]));
      for (const n of facts.mates) heat[n] *= 2;
      for (const s of facts.says) {
        if (!(s.to in heat)) continue;
        if (s.kind === 'look') heat[s.to] *= s.oily ? 2 : 0;
        if (s.kind === 'vouch') heat[s.to] *= 0.4;
        if (s.kind === 'blame') heat[s.to] *= 2.5;
      }
      return at('point', worst(heat, rng).name);
    },
  },
};

/** A passenger who knows what all the others know: they search in turn and point at the same person. */
export function group(view, rng) {
  const { facts } = view;
  if (facts.phase === 'vote') {
    const odds = suspicion(facts);
    const top = Math.max(...Object.values(odds));
    const name = Object.keys(odds).filter((n) => odds[n] > top - 1e-9).sort()[0];
    return odds[name] * facts.points.right + (1 - odds[name]) * facts.points.wrong > 0 ? at('point', name) : { action: 'nobody' };
  }
  const odds = suspicion(facts);
  // Hands that somebody saw getting oily need no look.
  const fed = new Set([facts, ...facts.shared].flatMap((r) => r.sawDeliver));
  const open = Object.keys(odds).filter((n) => odds[n] > 0 && !looked(facts).includes(n) && !fed.has(n)).sort((a, b) => odds[b] - odds[a] || (a < b ? -1 : 1));
  return open.length ? at('look', open[facts.rank % open.length]) : { action: 'quiet' };
}

export function policy(seeker, puller, three, five) {
  return (view, memory, rng) => {
    const { facts } = view;
    if (facts.phase === 'result') return { action: rng.pick(view.actions).id };
    if (facts.v5) return play5(view, rng, ...five);
    if (facts.v3) return play3(view, rng, ...three);
    if (facts.phase === 'ride') return facts.role === 'puller' ? puller.ride(view, rng) : busy(view, rng);
    const mind = facts.role === 'puller' ? puller : seeker;
    return facts.phase === 'ask' ? mind.ask(facts, rng) : mind.point(facts, rng);
  };
}

/** The same two halves, for the rules of v3. */
export function play3(view, rng, seeker, puller) {
  const { facts } = view;
  if (facts.phase === 'ride') return facts.role === 'puller' ? puller.ride(view, rng) : roam(view, rng);
  if (facts.sim && facts.friendly && facts.phase === 'ask') return { action: 'quiet' }; // friends argue, not sims
  const mind = facts.role === 'puller' ? puller : seeker;
  return facts.phase === 'ask' ? mind.ask(facts, rng) : mind.point(facts, rng);
}

export const bots = {
  'clue+careful': policy(seekers.clue, pullers.careful, [seekers3.clue, pullers3.careful], [seekers5.clue, pullers5.careful]),
  'blind+careful': policy(seekers.blind, pullers.careful, [seekers3.blind, pullers3.careful], [seekers5.blind, pullers5.careful]),
  'clue+careless': policy(seekers.clue, pullers.careless, [seekers3.clue, pullers3.careless], [seekers5.clue, pullers5.careless]),
  'blind+careless': policy(seekers.blind, pullers.careless, [seekers3.blind, pullers3.careless], [seekers5.blind, pullers5.careless]),
  'hands+careful': policy(seekers.hands, pullers.careful, [seekers3.hands, pullers3.careful], [seekers5.clue, pullers5.careful]),
  'alibi+careful': policy(seekers.alibi, pullers.careful, [seekers3.alibi, pullers3.careful], [seekers5.clue, pullers5.careful]),
  anything,
};
