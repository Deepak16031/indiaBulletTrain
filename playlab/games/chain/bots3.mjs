// Policies for v3: whom to share with, when to pull, and who it was.
import { makeRng } from '../../lib/rng.mjs';

const at = (action, name) => ({ action, args: { name } });
const has = (view, id) => view.actions.some((a) => a.id === id);
const names = (facts) => facts.others.map((o) => o.name);
const NEVER_ATE = 0.03; // oily, but nobody saw them eat
const UNSEEN = 0.5; // the share of oily hands among people I was not with
const ALONE = 1.6; // nobody can swear for them

// ---------- the ride ----------

/** Friends on a call agree who eats with whom: as if the pairs had been talked over, most of the time. */
function agreed(facts, friends) {
  let free = [facts.me, ...friends].sort();
  while (free.length > 1) {
    const pairs = free.flatMap((a, i) => free.slice(i + 1).map((b) => ({ a, b, wish: makeRng(`${a}+${b}:${facts.round}:${facts.step}`)() })));
    const { a, b } = pairs.sort((x, y) => y.wish - x.wish)[0];
    if (a === facts.me || b === facts.me) return a === facts.me ? b : a;
    free = free.filter((n) => n !== a && n !== b);
  }
  return null;
}

export function roam(view, rng, { eats = view.facts.sim ? 0 : 0.6 } = {}) {
  const { facts } = view;
  const friends = facts.here.filter((p) => !p.sim);
  const sims = facts.here.filter((p) => p.sim);
  const options = [{ move: { action: 'stay' }, score: facts.sim ? 1.6 : 0.4 }];
  if (has(view, 'share')) {
    const partner = facts.friendly && !facts.sim && agreed(facts, friends.map((p) => p.name));
    if (partner) options.push({ move: at('share', partner), score: (facts.eatenWith.includes(partner) ? 1 : 1.5) + eats });
    if (sims.length) options.push({ move: at('share', rng.pick(sims).name), score: (facts.sim ? 0.9 : 0.9 + eats) });
  }
  for (const [i, side] of ['left', 'right'].entries()) if (has(view, side)) options.push({ move: { action: side }, score: facts.sim ? 0.6 : 0.4 + 0.5 * Math.min(facts.next[i], 2) });
  for (const o of options) o.score += rng() * 0.9;
  return options.sort((a, b) => b.score - a.score)[0].move;
}

// ---------- who did it? ----------

/** name -> probability. `shared` are the stories of all friends on the call, the puller's too. */
export function suspicion3(facts) {
  const list = names(facts);
  const weight = Object.fromEntries(facts.others.map((o) => [o.name, o.lot]));
  const mine = { from: facts.me, ours: facts.ours, mates: facts.mates, ate: facts.ate, sure: facts.sure, gave: facts.gave };
  const stories = [mine, ...(facts.shared ?? []).filter((r) => r.from !== facts.me)];
  const scene = stories.find((r) => r.ours && r.mates.length + (r === mine ? 0 : 1) > 0 && (r === mine || r.mates.length));
  if (scene) for (const n of list) if (!scene.mates.includes(n) && n !== scene.from) weight[n] = 0;
  for (const r of stories) {
    for (const n of [r.sure ?? []].flat()) if (n in weight) weight[n] = 0;
    if (r.sure && !facts.v4 && r.from in weight) weight[r.from] = 0; // v3: the other one says so too
    if (r.ours) continue;
    for (const n of r.mates) if (n in weight) weight[n] = 0;
    if (r !== mine && !r.mates.length && r.from in weight) weight[r.from] *= ALONE;
  }
  const ate = new Set(stories.flatMap((r) => [...r.ate, ...(r.gave ? [r.gave] : []), ...(facts.v4 ? [r.sure ?? []].flat() : [])]));
  const seen = new Set(stories.flatMap((r) => [...r.mates, ...(r.mates.length && r !== mine ? [r.from] : [])]));
  const looked = new Set();
  const heard = new Set();
  for (const s of facts.says) {
    if (s.kind === 'look' && s.to in weight && !looked.has(s.to)) {
      looked.add(s.to);
      weight[s.to] *= !s.oily ? 0 : facts.oilTells ? 100 : ate.has(s.to) ? 1 : 1 / (seen.has(s.to) && !facts.v4 ? NEVER_ATE : UNSEEN);
    }
    // Saying it louder makes it no truer.
    const key = `${s.kind}:${s.from}:${s.to}`;
    if (s.from === facts.me || heard.has(key)) continue;
    heard.add(key);
    if (s.kind === 'vouch' && s.to in weight) weight[s.to] *= 0.3;
    if (s.kind === 'vouch' && facts.ours && facts.mates.includes(s.from) && s.from in weight && !facts.says.some((t) => t.kind === 'vouch' && t.from === s.to && t.to === s.from)) weight[s.from] *= 1.5; // or a liar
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
const lookedAt = (facts) => facts.says.filter((s) => s.kind === 'look').map((s) => s.to);

/** The sims judge: show them the hands of the other one too, once. */
const showsHands = (facts) => facts.jury && facts.mayLook && facts.asked === 1;

function ask(facts, rng) {
  const odds = suspicion3(facts);
  const first = top(odds, rng);
  if (showsHands(facts)) return at('look', first.name);
  if (first.odds > 0.7) return at('blame', first.name);
  const vouched = facts.says.filter((s) => s.kind === 'vouch').map((s) => s.to);
  const friends = (facts.ours ? [facts.sure ?? []].flat() : facts.mates).filter((n) => !vouched.includes(n));
  const open = Object.fromEntries(Object.entries(odds).filter(([n, p]) => p > 0 && !lookedAt(facts).includes(n)));
  if (friends.length && rng.chance(0.5)) return at('vouch', rng.pick(friends));
  if (facts.mayLook && Object.keys(open).length) return at('look', top(open, rng).name);
  if (friends.length) return at('vouch', rng.pick(friends));
  return first.odds > 0.45 ? at('blame', first.name) : { action: 'quiet' };
}

const worthIt = ({ name, odds }, { right, wrong }) => (odds * right + (1 - odds) * wrong > 0 ? at('point', name) : { action: 'nobody' });

export const seekers3 = {
  clue: { ask, point: (facts, rng) => worthIt(top(suspicion3(facts), rng), facts.points) },
  blind: { ask: (facts, rng) => (facts.mayLook ? at('look', rng.pick(names(facts))) : { action: 'quiet' }), point: (facts, rng) => at('point', rng.pick(names(facts))) },
  hands: { ask, point: (facts, rng) => worthIt(top(suspicion3({ ...facts, ours: false, mates: [], says: facts.says.filter((s) => s.kind === 'look') }), rng), facts.points) },
  alibi: { ask, point: (facts, rng) => worthIt(top(suspicion3({ ...facts, says: facts.says.filter((s) => s.kind !== 'look') }), rng), facts.points) },
};

/** Friends who tell each other everything: they do not look twice, and point where the sum of it leads. */
export function group3(facts, rng) {
  const odds = suspicion3(facts);
  if (facts.phase === 'vote') return worthIt(top(odds, rng), facts.points);
  const open = Object.keys(odds).filter((n) => odds[n] > 0 && !lookedAt(facts).includes(n)).sort((a, b) => odds[b] - odds[a] || (a < b ? -1 : 1));
  const sure = top(odds, rng);
  if (showsHands(facts)) return at('look', sure.name);
  if (facts.mayLook && open.length && sure.odds < 0.95) return at('look', open[facts.rank % open.length]);
  return sure.odds > 0.6 ? at('blame', sure.name) : { action: 'quiet' };
}

/** What the people of the pilots did: hands of the non-eaters first; else whoever was accused first and is not clean. */
export function persona3(facts, rng) {
  const odds = suspicion3({ ...facts, says: [] });
  const could = Object.keys(odds).filter((n) => odds[n] > 0);
  const ate = new Set([facts, ...facts.shared].flatMap((r) => r.ate));
  const hands = Object.fromEntries(facts.says.filter((s) => s.kind === 'look').map((s) => [s.to, s.oily]));
  const fasting = could.filter((n) => !ate.has(n));
  if (facts.phase === 'vote') {
    const guilty = fasting.filter((n) => hands[n]);
    if (guilty.length) return at('point', guilty[0]);
    const dirty = could.filter((n) => hands[n] !== false);
    const accused = facts.says.find((s) => s.kind === 'blame' && dirty.includes(s.to));
    if (accused) return at('point', accused.to);
    return dirty.length ? at('point', rng.pick(dirty)) : { action: 'nobody' };
  }
  if (showsHands(facts)) return at('look', rng.pick(could));
  const guilty = fasting.filter((n) => hands[n]);
  if (guilty.length) return at('blame', guilty[0]);
  const open = fasting.filter((n) => !(n in hands));
  if (facts.mayLook && open.length) return at('look', open[facts.rank % open.length]);
  // No hands left that could tell anything: shout a name, unless somebody already did.
  return facts.says.some((s) => s.kind === 'blame') ? { action: 'quiet' } : at('blame', rng.pick(could));
}

// ---------- pulling ----------

/** Pulls when `chance(facts)` says so, and at the latest in the last step. Until then like everybody, but hungry. */
export const pullWhen = (chance, eats = 1.2) => ({
  ride: (view, rng) => (has(view, 'pull') && (view.facts.stepsLeft <= 1 || rng.chance(chance(view.facts))) ? { action: 'pull' } : roam(view, rng, { eats })),
  ask(facts, rng) {
    // Before a jury there is only one other friend to blame, and their hands to show.
    if (facts.jury) return facts.mayLook && facts.asked === 1 ? at('look', names(facts)[0]) : at('blame', names(facts)[0]);
    const ate = facts.mates.filter((n) => facts.ate.includes(n));
    if (facts.asked === 0 && facts.ours && facts.mates.length) return at('blame', rng.pick(ate.length ? ate : facts.mates));
    const open = names(facts).filter((n) => !lookedAt(facts).includes(n) && !facts.mates.some((m) => m === n && !facts.ate.includes(n)));
    return facts.mayLook && open.length && rng.chance(0.4) ? at('look', rng.pick(open)) : { action: 'quiet' };
  },
  /** Joins the crowd. */
  point(facts, rng) {
    const heat = Object.fromEntries(facts.others.map((o) => [o.name, o.lot + 0.1]));
    for (const n of facts.mates) heat[n] *= 2;
    for (const s of facts.says) {
      if (!(s.to in heat)) continue;
      heat[s.to] *= { look: s.oily ? 2 : 0, vouch: 0.4, blame: 2.5 }[s.kind];
    }
    return at('point', top(heat, rng).name);
  },
});

const friendsHere = (facts) => facts.here.filter((p) => !facts.friendly || !p.sim).length;
export const pullers3 = {
  careful: pullWhen((facts) => {
    if (!facts.oily && !facts.oilTells) return 0.05;
    // Two friends as company; when there is only one in the game, that one will do.
    if (facts.friendly && facts.others.length === 1) return friendsHere(facts) ? 0.95 : 0.1;
    return [0.1, 0.2, 0.95][Math.min(friendsHere(facts), 2)];
  }),
  careless: pullWhen(() => 0.6, 0),
};
