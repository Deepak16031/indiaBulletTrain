// Policies. Each gets a player's own view and nothing else, like a person.
const has = (view, id) => view.actions.some((a) => a.id === id);
const choose = (view, ids, rng) => {
  const open = ids.filter((id) => has(view, id));
  return open.length ? { action: rng.pick(open) } : null;
};
const sideOf = (way) => (way < 0 ? 'left' : 'right');
const otherSide = (side) => (side === 'left' ? 'right' : 'left');

/** Any action, any argument. */
export function anything(view, memory, rng) {
  const { id, args = {} } = rng.pick(view.actions);
  return { action: id, args: Object.fromEntries(Object.entries(args).map(([key, allowed]) => [key, rng.pick(allowed)])) };
}

// ---------- the TT ----------

function randomTT(view, memory, rng) {
  if (has(view, 'check')) return { action: 'check', args: { name: rng.pick(view.facts.here) } };
  return choose(view, ['left', 'right', 'stay'], rng);
}

function watcherTT(view, memory, rng) {
  const { facts } = view;
  if (memory.round !== facts.round) {
    Object.assign(memory, { round: facts.round, hicAt: {}, watched: {}, proven: [], believed: null, goal: null, dir: rng.pick(['left', 'right']) });
  }
  watch(facts, memory, rng);

  if (facts.xray) return huntKnown(view, facts, rng);
  const suspects = facts.here.filter((n) => memory.hicAt[n] !== undefined || n === memory.believed?.name)
    .sort((a, b) => (memory.hicAt[b] ?? -1) - (memory.hicAt[a] ?? -1));
  if (suspects.length) {
    if (!has(view, 'check')) return { action: 'stay' };
    return { action: 'check', args: { name: suspects[0] } };
  }

  // Somewhere to go: the freshest news first.
  if (facts.hicsNextDoor.length) memory.goal = rng.pick(facts.hicsNextDoor);
  else if (memory.believed) memory.goal = memory.believed.coach;
  else if (facts.flashes.length && !facts.flashes.includes(facts.coach)) {
    const distance = (c) => Math.abs(c - facts.coach);
    memory.goal = [...facts.flashes].sort((a, b) => distance(a) - distance(b))[0];
  }
  if (memory.goal === facts.coach) {
    if (memory.believed?.coach === facts.coach) memory.believed = null; // came, and the person is gone
    memory.goal = null;
  }
  if (memory.goal !== null) return { action: sideOf(memory.goal - facts.coach) };

  if (facts.here.some((n) => !memory.proven.includes(n) && memory.watched[n] < 2)) return { action: 'stay' };
  const busiest = [...facts.next].sort((a, b) => b.count - a.count)[0];
  if (busiest?.count) return { action: busiest.side };
  if (!has(view, memory.dir)) memory.dir = otherSide(memory.dir);
  return { action: memory.dir };
}

/** Takes the news of the last step into memory. */
function watch(facts, memory, rng) {
  for (const name of Object.keys(memory.watched)) if (!facts.here.includes(name)) delete memory.watched[name];
  for (const name of facts.here) memory.watched[name] = (memory.watched[name] ?? -1) + 1;
  for (const name of facts.hicsHere) {
    memory.hicAt[name] = facts.step;
    memory.watched[name] = 0;
  }
  // Two quiet steps, or a valid ticket, and a rider is no suspect any more.
  for (const [name, steps] of Object.entries(memory.watched)) if (steps >= 2) delete memory.hicAt[name];
  // Once shown a valid ticket, the TT does not ask again in this round (a pass
  // may have changed it since: that is the riders' chance).
  memory.proven.push(...facts.cleared);
  for (const name of memory.proven) delete memory.hicAt[name];
  if (memory.proven.includes(memory.believed?.name)) memory.believed = null;
  for (const tip of facts.tips) if (!memory.proven.includes(tip.name) && rng.chance(0.5)) memory.believed = tip;
}

function huntKnown(view, facts, rng) {
  const here = facts.xray.filter((p) => p.coach === facts.coach);
  if (here.length) return has(view, 'check') ? { action: 'check', args: { name: rng.pick(here).name } } : { action: 'stay' };
  const nearest = [...facts.xray].sort((a, b) => Math.abs(a.coach - facts.coach) - Math.abs(b.coach - facts.coach))[0];
  return { action: nearest ? sideOf(nearest.coach - facts.coach) : 'stay' };
}

// ---------- the riders ----------

function drifter(view, memory, rng) {
  return choose(view, ['excuse-1', 'excuse-2', 'excuse-3'], rng) ?? choose(view, ['left', 'right', 'stay', 'stamp'], rng);
}

function sly(view, memory, rng) {
  const { facts } = view;
  if (facts.role === 'caught') return slyHelper(view, facts, rng);
  if (facts.role === 'wt') return slyTicketless(view, facts, rng);
  if (facts.role === 'pakka') return slyPakka(view, facts, rng);
  // Does not know the own ticket: keeps some distance, collects stamps.
  if (facts.gap === 0 && rng.chance(0.5)) return choose(view, ['left', 'right'], rng);
  return stampOrWalk(view, facts, rng);
}

const awayFrom = (gap) => (gap === 0 ? ['left', 'right'] : [otherSide(sideOf(gap))]);

/** Stamp; when this coach's stamp is taken, walk on, but not into the TT. */
function stampOrWalk(view, facts, rng) {
  if (has(view, 'stamp')) return { action: 'stamp' };
  return choose(view, facts.gap === null ? ['left', 'right'] : awayFrom(facts.gap), rng) ?? { action: 'stay' };
}

function slyTicketless(view, facts, rng) {
  if (facts.due && facts.gap !== null) {
    const bolt = facts.gap === 0 && facts.step > 0 && choose(view, ['bolt-left', 'bolt-right'], rng);
    return bolt || choose(view, awayFrom(facts.gap), rng) || { action: 'stay' };
  }
  return stampOrWalk(view, facts, rng);
}

function slyPakka(view, facts, rng) {
  const bare = facts.mates.filter((m) => m.bare);
  if (facts.gap === 0 && bare.length && has(view, 'pass') && rng.chance(0.3)) {
    return { action: 'pass', args: { name: rng.pick(bare).name } };
  }
  if (has(view, 'tip') && rng.chance(0.15)) {
    return { action: 'tip', args: { name: rng.pick(view.actions.find((a) => a.id === 'tip').args.name) } };
  }
  const move = stampOrWalk(view, facts, rng);
  const fake = `hic-${move.action}`;
  return facts.gap !== null && has(view, fake) && rng.chance(0.5) ? { action: fake } : move;
}

function slyHelper(view, facts, rng) {
  const excuse = choose(view, ['excuse-1', 'excuse-2', 'excuse-3'], rng);
  if (excuse) return excuse;
  const block = facts.gap === 0 ? choose(view, ['block-left', 'block-right'], rng)
    : facts.gap && choose(view, [`block-${sideOf(facts.gap)}`], rng);
  return block || stampOrWalk(view, { ...facts, gap: null }, rng);
}

// ---------- the second pass: players who think ----------

// Log odds, found by sweeping: an expert's habits, not rules of the game.
const HUNT = {
  threshold: 1.5, // ask when this sure
  fakeRate: 0.5, // how often a rider with a ticket and fakes left is thought to bluff
  ran: 0.7, tipped: 0.5, slippedOut: 0.4,
  afterSwap: 0.3, // how much of the old evidence still counts
  impatientFrom: 4, // the step from which the first check is made on the best guess
};
const CLEARED = -4;

/**
 * Keeps, per rider, the evidence for "no ticket" as a log likelihood ratio. A
 * bluff can explain a hiccup only while the rider may still have fakes left.
 */
function watcher2TT(view, memory, rng) {
  const { facts } = view;
  if (memory.round !== facts.round) Object.assign(memory, { round: facts.round, evidence: {}, spent: {}, quiet: {}, before: [], coach: null, arrived: false, asked: false });
  if (facts.xray) return huntKnown(view, facts, rng);
  weigh(facts, memory);

  const scoreOf = (name) => (memory.evidence[name] ?? 0) + prior(facts, memory);
  const ranked = rng.shuffle(facts.here).sort((a, b) => scoreOf(b) - scoreOf(a));
  const open = ranked.filter((n) => (memory.evidence[n] ?? 0) > CLEARED / 2);
  const stepsLeft = facts.public.steps - facts.step;
  const hurry = stepsLeft <= facts.checksLeft + 1;
  // A TT who has asked nobody by the middle of the round gets impatient.
  const threshold = !memory.asked && facts.step >= HUNT.impatientFrom ? -Infinity : HUNT.threshold;
  if (open.length && has(view, 'check') && (scoreOf(open[0]) >= threshold || hurry)) {
    memory.asked = true;
    return { action: 'check', args: { name: open[0] } };
  }
  if (open.length > 1 && facts.step > 0 && has(view, 'whistle')) return { action: 'whistle' };
  return { action: bestCoach(facts, memory, open, rng) };
}

/** The chance, as log odds, that a rider nobody knows anything about has no ticket. */
function prior({ public: known, caught }, memory) {
  const cleared = Object.values(memory.evidence).filter((e) => e <= CLEARED / 2).length;
  const bare = Math.max(0.3, known.wt - caught.length);
  const others = Math.max(0.3, known.riders - caught.length - cleared - bare);
  return Math.log(bare / others);
}

function weigh(facts, memory) {
  const { evidence, spent, quiet } = memory;
  const add = (name, amount) => { evidence[name] = (evidence[name] ?? 0) + amount; };
  // A ticket changed hands: what was known about the riders of that coach is worth less now.
  const swapHere = facts.swaps.includes(memory.coach);
  if (facts.swaps.length) {
    for (const name of Object.keys(evidence)) {
      const near = memory.before.includes(name);
      if (near ? swapHere : facts.swaps.some((c) => c !== memory.coach)) evidence[name] *= HUNT.afterSwap;
    }
  }
  const { hicMode, hicP, hicEvery, fakes } = facts.public;
  for (const name of facts.here) {
    const loud = facts.hicsHere.includes(name);
    const bluff = fakes === null ? HUNT.fakeRate : Math.max(0.01, Math.min(HUNT.fakeRate, (fakes - (spent[name] ?? 0)) / 2));
    if (loud && facts.step === 1) add(name, CLEARED); // nobody's real hiccup comes that early
    else if (hicMode === 'random' && facts.step > 1) add(name, loud ? Math.log(hicP / bluff) : Math.log((1 - hicP) / (1 - bluff)));
    else if (hicMode === 'clock') {
      quiet[name] = loud ? 0 : (quiet[name] ?? 0) + 1;
      if (loud) add(name, memory.lastLoud?.includes(name) && hicEvery > 1 ? CLEARED : Math.log(1 / hicEvery / bluff));
      else if (quiet[name] === hicEvery) add(name, CLEARED);
    }
    if (loud) spent[name] = (spent[name] ?? 0) + 1;
  }
  for (const name of Object.keys(quiet)) if (!facts.here.includes(name)) delete quiet[name];
  for (const name of facts.ran) add(name, HUNT.ran);
  for (const tip of facts.tips) add(tip.name, HUNT.tipped);
  if (memory.arrived) for (const name of memory.before) if (!facts.here.includes(name) && !facts.ran.includes(name)) add(name, HUNT.slippedOut);
  for (const name of facts.cleared) {
    // A strong suspect with a valid ticket: did somebody here pass it?
    if (swapHere || (evidence[name] ?? 0) > 1) for (const other of memory.before) if (other !== name) add(other, HUNT.tipped);
    evidence[name] = CLEARED;
  }
  for (const name of facts.caught) delete evidence[name];
  Object.assign(memory, { arrived: memory.coach !== null && memory.coach !== facts.coach, coach: facts.coach, before: [...facts.here], lastLoud: [...facts.hicsHere] });
}

/** Stay or go where the most riders are that are not cleared. */
function bestCoach(facts, memory, open, rng) {
  const cleared = Object.entries(memory.evidence).filter(([n, e]) => e <= CLEARED / 2 && !facts.here.includes(n)).length;
  const away = facts.public.riders - facts.caught.length - facts.here.length;
  const doubt = away > 0 ? Math.max(0, away - cleared) / away : 0;
  const crowded = (coach) => (facts.otherTTs.includes(coach) ? 0.4 : 1);
  const worth = [['stay', (open.length + 0.3) * crowded(facts.coach)]];
  for (const { side, coach, count } of facts.next) {
    const news = (facts.hicsNextDoor.includes(coach) ? 0.6 : 0) + (facts.flashes.includes(coach) ? 0.2 : 0);
    worth.push([side, (count * doubt + (count ? news : 0)) * crowded(coach)]);
  }
  const best = Math.max(...worth.map(([, w]) => w));
  if (best <= 0.3) { // nobody in sight worth a visit: patrol
    if (!facts.next.some((n) => n.side === memory.dir)) memory.dir = rng.pick(facts.next).side;
    return memory.dir;
  }
  return worth.find(([, w]) => w === best)[0];
}

/** watcher2 in everything, but the check falls on anybody in the coach. */
function blindTT(view, memory, rng) {
  const move = watcher2TT(view, memory, rng);
  return move.action === 'check' ? { action: 'check', args: { name: rng.pick(view.facts.here) } } : move;
}

/** As blind, but does not ask the same person twice. */
function blindMemoryTT(view, memory, rng) {
  const move = watcher2TT(view, memory, rng);
  if (move.action !== 'check') return move;
  const fresh = view.facts.here.filter((n) => (memory.evidence[n] ?? 0) > CLEARED);
  return { action: 'check', args: { name: rng.pick(fresh.length ? fresh : view.facts.here) } };
}

function sly2(view, memory, rng) {
  const { facts } = view;
  const justArrived = facts.gap === 0 && memory.gap !== 0;
  if (memory.round !== facts.round) Object.assign(memory, { round: facts.round, ttSeen: null });
  if (facts.gap !== null) memory.ttSeen = facts.coach + facts.gap;
  memory.gap = facts.gap;
  if (facts.role === 'wt') return sly2Ticketless(view, facts, memory, rng);
  if (facts.role === 'pakka') return sly2Pakka(view, facts, justArrived, rng);
  return sly(view, memory, rng);
}

/** How likely a TT stands in this coach after the step, as far as this rider knows. */
function ttChance(facts, memory, coach) {
  const hidden = Array.from({ length: facts.coaches }, (_, c) => c).filter((c) => Math.abs(c - facts.coach) > 1);
  const from = facts.gap !== null ? [facts.coach + facts.gap] : hidden.includes(memory.ttSeen) ? [memory.ttSeen] : hidden;
  if (!from.length) return 0;
  const chance = (tt) => {
    const doors = (tt > 0) + (tt < facts.coaches - 1);
    return tt === coach ? 0.5 : Math.abs(tt - coach) === 1 ? 0.5 / doors : 0;
  };
  return from.reduce((sum, tt) => sum + chance(tt), 0) / from.length;
}

/** Weighs being seen (or heard) by the TT against the next stamp. */
function sly2Ticketless(view, facts, memory, rng) {
  const loud = facts.public.hicMode === 'random' ? facts.public.hicP : Number(facts.due);
  const late = facts.public.steps - facts.step <= 3;
  const danger = (coach) => ttChance(facts, memory, coach) * (loud + 0.35);
  const checkRisk = facts.gap === 0 && facts.step > 0 ? (facts.hiccuped ? 0.6 : late ? 0.35 : 0.15) : 0;
  const goingOn = has(view, 'stamp') ? 0 : 0.12; // the next stamp is in another coach
  const options = [['stay', facts.coach, 0], ['stamp', facts.coach, 0.25 + 0.1 * facts.stamps], ['left', facts.coach - 1, goingOn], ['right', facts.coach + 1, goingOn],
    ['bolt-left', facts.coach - 1, checkRisk - 0.25], ['bolt-right', facts.coach + 1, checkRisk - 0.25]];
  const scored = rng.shuffle(options.filter(([id]) => has(view, id))).map(([id, coach, gain]) => [id, gain - danger(coach)]);
  return { action: scored.reduce((a, b) => (b[1] > a[1] ? b : a))[0] };
}

function sly2Pakka(view, facts, justArrived, rng) {
  const exposed = facts.mates.filter((m) => m.bare && facts.heard.includes(m.name));
  if (facts.gap === 0 && facts.step > 0) {
    if (exposed.length && has(view, 'pass') && rng.chance(0.35)) return { action: 'pass', args: { name: rng.pick(exposed).name } };
    // A bluff costs the step: no stamp and no walk meanwhile.
    const urge = exposed.length ? 0.8 : justArrived ? 0.6 : facts.public.fakes === null ? 0.3 : 0;
    if (has(view, 'hic-stay') && rng.chance(urge)) return { action: 'hic-stay' };
  }
  return stampOrWalk(view, { ...facts, gap: null }, rng); // has nothing to fear
}

// ---------- put together ----------

const seat = (tt, rider) => (view, memory, rng) => {
  if (view.facts.role === 'summary') return { action: 'ok' };
  if (view.facts.role === 'tunnel') return { action: 'wait' };
  return (view.facts.role === 'tt' ? tt : rider)(view, memory, rng);
};

// One policy sits in every seat of a sweep and the TT cap moves, so each policy
// is a pair: how it plays the TT, and how it plays a rider.
export const bots = {
  'watcher+sly': seat(watcherTT, sly),
  'random+sly': seat(randomTT, sly),
  'watcher+drifter': seat(watcherTT, drifter),
  'random+drifter': seat(randomTT, drifter),
  'watcher2+sly2': seat(watcher2TT, sly2),
  'blind+sly2': seat(blindTT, sly2),
  'blind-memory+sly2': seat(blindMemoryTT, sly2),
  'watcher2+drifter': seat(watcher2TT, drifter),
  'random+sly2': seat(randomTT, sly2),
};

const SIM_SLOPPINESS = 0.35;

/** Simulated riders and TTs: the good policies, but often not thinking. */
export const sims = Object.fromEntries(Object.entries(bots).map(([name, policy]) => [name, (view, memory, rng) => (
  rng.chance(SIM_SLOPPINESS) ? anything(view, memory, rng) : policy(view, memory, rng))]));
