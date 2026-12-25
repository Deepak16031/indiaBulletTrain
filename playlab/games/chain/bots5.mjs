// Policies for v5: reach for the plate, remember who was eating, point as soon as you are sure.
const at = (action, name) => ({ action, args: { name } });
const has = (view, id) => view.actions.some((a) => a.id === id);
const names = (facts) => facts.others.map((o) => o.name);
const SURE = 0.9;

/** Humans want the alibi, and rather with a friend. Sims reach for the plate less often: they leave it to people. */
export function roam5(view, rng) {
  const { facts } = view;
  const friends = facts.here.filter((p) => !p.sim);
  const sims = facts.here.filter((p) => p.sim);
  if (facts.sim) {
    if (has(view, 'share') && rng.chance(facts.grab)) return at('share', rng.pick(sims.length ? sims : facts.here).name);
    const side = ['left', 'right'].find((s) => has(view, s));
    return { action: side && rng.chance(0.15) ? side : 'stay' };
  }
  const options = [{ move: { action: 'stay' }, score: 0.3 }];
  if (friends.length && has(view, 'share')) options.push({ move: at('share', rng.pick(friends).name), score: 1.5 });
  if (sims.length && has(view, 'share')) options.push({ move: at('share', rng.pick(sims).name), score: 1.1 });
  for (const [i, side] of ['left', 'right'].entries()) if (has(view, side)) options.push({ move: { action: side }, score: 0.5 + 0.25 * Math.min((facts.next[i] ?? 0) - friends.length, 2) });
  for (const o of options) o.score += rng() * 0.9;
  return options.sort((a, b) => b.score - a.score)[0].move;
}

/** name -> probability. `shared` are the stories of all friends on the call; the puller's cannot differ from what others saw. */
export function suspicion5(facts) {
  const list = names(facts);
  const weight = Object.fromEntries(facts.others.map((o) => [o.name, o.lot]));
  const clear = (n) => { if (n in weight) weight[n] = 0; };
  const stories = [{ from: facts.me, ours: facts.ours, mates: facts.mates, eaters: facts.eaters }, ...(facts.shared ?? []).filter((r) => r.from !== facts.me)];
  for (const r of stories) {
    r.eaters.forEach(clear);
    if (r.ours) list.filter((n) => !r.mates.includes(n) && n !== r.from).forEach(clear);
    else r.mates.forEach(clear);
  }
  const heard = new Set();
  for (const s of facts.says) {
    const key = `${s.kind}:${s.from}:${s.to}`;
    if (s.from === facts.me || heard.has(key)) continue;
    heard.add(key);
    if (s.kind === 'vouch' && s.to in weight) weight[s.to] *= 0.3;
    if (s.kind === 'blame') {
      if (s.to === facts.me && s.from in weight) weight[s.from] *= 2;
      else if (s.to in weight) weight[s.to] *= 1.8;
    }
  }
  const total = Object.values(weight).reduce((a, b) => a + b, 0);
  if (!total) return Object.fromEntries(list.map((n) => [n, 1 / list.length]));
  return Object.fromEntries(list.map((n) => [n, weight[n] / total]));
}

function top(odds, rng) {
  const best = Math.max(...Object.values(odds));
  return { name: rng.pick(Object.keys(odds).filter((n) => odds[n] > best - 1e-9)), odds: best };
}

const worthIt = ({ name, odds }, { right, wrong }) => (odds * right + (1 - odds) * wrong > 0 ? at('point', name) : { action: 'nobody' });
/** Points when sure, or when the time is over; talks before that. */
const pointOr = (facts, rng, odds, talk) => {
  if (facts.pointed) return { action: 'quiet' };
  const first = top(odds, rng);
  if (facts.last) return worthIt(first, facts.points);
  return first.odds > SURE && facts.asked > 0 && !facts.sim ? at('point', first.name) : talk(first);
};

const blind = (facts, rng) => (facts.pointed ? { action: 'quiet' } : facts.last ? at('point', rng.pick(names(facts))) : { action: 'quiet' });
export const seekers5 = {
  clue: (facts, rng) => pointOr(facts, rng, suspicion5(facts), (first) => {
    const vouched = facts.says.filter((s) => s.kind === 'vouch').map((s) => s.to);
    const cleared = (facts.ours ? facts.eaters : facts.mates).filter((n) => n !== facts.me && names(facts).includes(n) && !vouched.includes(n));
    if (first.odds > 0.7) return at('blame', first.name);
    if (cleared.length) return at('vouch', rng.pick(cleared));
    return first.odds > 0.45 ? at('blame', first.name) : { action: 'quiet' };
  }),
  blind,
};

/** Friends who tell each other everything. */
export const group5 = (facts, rng) => pointOr(facts, rng, suspicion5(facts), (first) => (first.odds > 0.6 ? at('blame', first.name) : { action: 'quiet' }));

/** People of the pilots: shout a name at once; point at the first accused who is still possible. */
export function persona5(facts, rng) {
  const odds = suspicion5({ ...facts, says: [] });
  const could = Object.keys(odds).filter((n) => odds[n] > 0);
  const accused = facts.says.find((s) => s.kind === 'blame' && could.includes(s.to));
  if (facts.pointed) return { action: 'quiet' };
  if (could.length === 1 && (facts.last || facts.asked)) return at('point', could[0]);
  if (facts.last || (facts.asked > 1 && accused)) return at('point', accused?.to ?? rng.pick(could));
  return accused ? { action: 'quiet' } : at('blame', rng.pick(could));
}

// ---------- pulling ----------

const friendsHere = (facts) => facts.here.filter((p) => !facts.friendly || !p.sim).length;
/** v6: with a plate for somebody in the other hand, if there is anybody. */
function pullNow(view, rng) {
  const friends = view.facts.here.filter((p) => !p.sim);
  return has(view, 'pull-share') && friends.length ? at('pull-share', rng.pick(friends).name) : { action: 'pull' };
}

/** Among few people the plate soon lands in your own hands: go where more are. */
const crowded = (view) => view.facts.here.length > 2;
export const pullWhen5 = (chance) => ({
  ride(view, rng) {
    const side = ['left', 'right'].find((s) => has(view, s));
    if (view.facts.stepsLeft > 1 && !crowded(view) && side && rng.chance(0.7)) return { action: side };
    return has(view, 'pull') && (view.facts.stepsLeft <= 1 || rng.chance(chance(view.facts))) ? pullNow(view, rng) : roam5(view, rng);
  },
  /** Blames who was in the coach and not eating; points where the others look. */
  stop(facts, rng) {
    if (facts.pointed) return { action: 'quiet' };
    const possible = facts.mates.filter((n) => !facts.eaters.includes(n));
    const pool = possible.length ? possible : facts.mates.length ? facts.mates : names(facts);
    const heat = Object.fromEntries(pool.map((n) => [n, 1 + facts.says.filter((s) => s.to === n && s.kind === 'blame').length]));
    const victim = top(heat, rng).name;
    if (facts.last || facts.asked > 1) return at('point', victim);
    return at('blame', victim);
  },
});
export const pullers5 = {
  // Two friends as company; when there are fewer in the game, one will do.
  careful: pullWhen5((facts) => (facts.friendly && facts.others.length === 1 ? (friendsHere(facts) ? 0.9 : 0.1) : [0.05, 0.25, 0.9][Math.min(friendsHere(facts), 2)])),
  careless: pullWhen5(() => 0.6),
};

export function play5(view, rng, seeker, puller) {
  const { facts } = view;
  if (facts.phase === 'ride') return facts.role === 'puller' ? puller.ride(view, rng) : roam5(view, rng);
  if (facts.sim && facts.friendly && facts.phase === 'ask') return { action: 'quiet' };
  return facts.role === 'puller' ? puller.stop(facts, rng) : seeker(facts, rng);
}
