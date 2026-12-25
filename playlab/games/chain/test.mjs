import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkRules, paramsOf } from '../../lib/rules.mjs';
import { createGame, playBotGame } from '../../lib/engine.mjs';
import { makeRng } from '../../lib/rng.mjs';
import * as rules from './rules.mjs';
import { anything, bots } from './bots.mjs';
import { playShared } from './sharing.mjs';

const VARIANTS = Object.keys(rules.variants);
const FIRST = VARIANTS.filter((v) => !/^v[23456]/.test(v) && !v.startsWith('p-'));
const NAMES = Array.from({ length: 8 }, (_, i) => `Guest${i + 1}`);
const seatsOf = (n) => NAMES.slice(0, n).map((name, i) => ({ id: `p${i + 1}`, name }));

/** Plays a game with the rules alone; onState sees every state, moves come from a mix of policies. */
function fuzz({ variant = 'baseline', players, seed, onState }) {
  const seats = seatsOf(players);
  let state = rules.setup({ players: seats, seed, params: paramsOf(rules, variant) });
  const rng = makeRng(`fuzz:${seed}`);
  for (let n = 0; ; n++) {
    onState(state);
    if (rules.over(state)) return state;
    assert.ok(n < 60, 'the game must end');
    const moves = Object.fromEntries(seats.map(({ id }) => [id, (rng.chance(0.4) ? anything : bots['clue+careful'])(rules.view(state, id), {}, rng)]));
    state = rules.step(state, moves, makeRng(`${seed}:step:${n}`)).state;
  }
}

/** Eight humans, nobody simulated; p1 is the puller. Coaches 0 to 2 are the front half. */
function scene({ variant = 'baseline', coaches = [0, 0, 0, 2, 3, 4, 4, 4], step = 2, setup = () => {} } = {}) {
  const state = rules.setup({ players: seatsOf(8), seed: 1, params: paramsOf(rules, variant) });
  Object.assign(state, { puller: 'p1', step });
  // No plates next door, so that nobody delivers by accident.
  coaches.forEach((coach, i) => Object.assign(state.people[`p${i + 1}`], { coach, errand: coach < 2 ? 4 : 0 }));
  setup(state);
  return state;
}

function act(state, wanted = {}) {
  const moves = {};
  for (const id of state.humans) {
    const { actions } = rules.view(state, id);
    const [action, name] = (wanted[id] ?? actions.find((a) => a.default).id).split(':');
    const offered = actions.find((a) => a.id === action);
    assert.ok(offered, `${id} is not offered ${action}`);
    if (name) assert.ok(offered.args.name.includes(name));
    moves[id] = { action, args: name ? { name } : {} };
  }
  return rules.step(state, moves, makeRng('scene'));
}
const run = (state, ...steps) => steps.reduce((s, wanted) => act(s, wanted).state, state);
const ids = (state, id) => rules.view(state, id).actions.map((a) => a.id);

test('the lab accepts the module', () => assert.ok(checkRules(rules)));

test('the same seed gives the same game, another seed another one; step does not change its input', () => {
  for (const variant of VARIANTS) {
    const play = (seed) => JSON.stringify(playBotGame({ rules, variant, seed, players: 4, policy: 'clue+careful' }).slice(1));
    assert.equal(play(7), play(7));
    assert.notEqual(play(7), play(8));
  }
  const state = scene();
  const before = JSON.stringify(state);
  act(state, { p1: 'pull' });
  assert.equal(JSON.stringify(state), before);
});

test('400 games: no screen tells the others who the puller is, before the truth is out', () => {
  let compared = 0;
  for (let seed = 0; seed < 400; seed++) {
    fuzz({
      variant: VARIANTS[seed % VARIANTS.length], players: 1 + (seed % 8), seed,
      onState(state) {
        if (!['ride', 'ask', 'vote'].includes(state.phase)) return;
        for (const id of state.humans) {
          if (id === state.puller || state.stop?.seenBy.includes(id)) continue;
          // Somebody else as the puller, everything else the same: the same view, facts included.
          for (const other of Object.keys(state.people)) {
            if (other === id || other === state.puller) continue;
            assert.deepEqual(rules.view({ ...state, puller: other }, id), rules.view(state, id));
            compared += 1;
          }
        }
      },
    });
  }
  assert.ok(compared > 10_000);
});

test('the news of a round never names the puller, except to a watcher', () => {
  for (let seed = 0; seed < 100; seed++) {
    fuzz({ players: 4, seed, onState(state) {
      if (!['ride', 'ask', 'vote'].includes(state.phase)) return;
      for (const p of Object.values(state.people)) {
        const saw = state.stop?.seenBy.includes(p.id);
        for (const text of p.news) if (!saw && !text.startsWith('Loudspeaker')) assert.doesNotMatch(text, /it was |chain puller (is|was)/i);
      }
    } });
  }
});

test('events are addressed to nobody; screens have at most 16 lines and one hint of at most 12 words; the variant is not named', () => {
  for (const variant of VARIANTS) {
    for (let players = 1; players <= 8; players++) {
      for (let seed = 1; seed <= 5; seed++) {
        for (const e of playBotGame({ rules, variant, seed, players, policy: 'clue+careless' })) {
          if (e.type === 'event') assert.deepEqual(e.to, []);
          if (e.type !== 'screen') continue;
          const lines = e.screen.split('\n');
          assert.ok(lines.length <= (/^v[3456]/.test(variant) ? 12 : 16), e.screen);
          assert.doesNotMatch(e.screen, /undefined|null|NaN|\[object/);
          const hints = lines.filter((l) => l.startsWith('Hint: '));
          assert.ok(hints.length <= 1);
          for (const h of hints) assert.ok(h.slice(6).split(/\s+/).length <= 12, h);
          for (const v of VARIANTS) assert.ok(!e.screen.includes(v));
        }
      }
    }
  }
});

test('role and goal are on every screen of a round', () => {
  fuzz({ players: 3, seed: 4, onState(state) {
    if (!['ride', 'ask', 'vote'].includes(state.phase)) return;
    for (const id of state.humans) {
      const { screen } = rules.view(state, id);
      assert.match(screen, id === state.puller ? /YOU are the secret CHAIN PULLER/ : /You are a PASSENGER/);
      assert.match(screen, /^Goal: /m);
    }
  } });
});

test('only the puller can pull, and not in the first two steps', () => {
  assert.ok(!ids(scene({ step: 1 }), 'p1').includes('pull'));
  const state = scene();
  assert.ok(ids(state, 'p1').includes('pull'));
  for (const id of ['p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8']) assert.ok(!ids(state, id).includes('pull'));
});

test('pulling comes before walking: nobody moves or delivers in that step, and the half is told, not the coach', () => {
  const start = scene({ setup: (s) => { s.people.p5.errand = 2; } });
  const { state } = act(start, { p1: 'pull', p5: 'left' });
  assert.equal(state.phase, 'ask');
  assert.equal(state.people.p5.coach, 3);
  assert.equal(state.people.p5.chillar, 0);
  const { screen } = rules.view(state, 'p6');
  assert.match(screen, /pulled in the front half/);
  assert.ok(!screen.split('\n').some((l) => l.includes('pulled') && l.includes(`in the ${state.coaches[0]}`)));
});

test('who watches the chain in that coach and that step sees the puller; who watches elsewhere does not', () => {
  const { state } = act(scene(), { p1: 'pull', p2: 'watch', p4: 'watch' });
  assert.match(rules.view(state, 'p2').screen, /You SAW Guest1 pull it/);
  for (const id of ['p3', 'p4']) assert.doesNotMatch(rules.view(state, id).screen, /SAW|Guest1!/);
  const early = run(scene(), { p2: 'watch' }, { p1: 'pull' });
  assert.deepEqual(early.stop.seenBy, []);
});

test('pakoras leave oil for exactly the steps of the rules; the chain leaves it for good; looks are true', () => {
  const start = scene({ setup: (s) => { s.people.p4.errand = 3; } });
  let state = act(start, { p4: 'right' }).state;
  assert.equal(state.people.p4.chillar, 2);
  assert.ok(state.people.p4.oily);
  assert.match(rules.view(state, 'p5').screen, /Guest4 delivered pakoras here/);
  state = act(state).state;
  assert.ok(state.people.p4.oily, 'the second step');
  state = act(state).state;
  assert.ok(!state.people.p4.oily, 'wiped');
  state = act(state, { p1: 'pull' }).state;
  state = act(state, { p2: 'look:Guest1', p3: 'look:Guest4' }).state;
  for (const id of state.humans) assert.match(rules.view(state, id).screen, /Hands, for all to see: (Guest1 OILY, Guest4 clean|Guest4 clean, Guest1 OILY)/);
});

test('nobody pulls: the ride ends on time and the others are paid', () => {
  const { state, events } = act(scene({ step: 5 }));
  assert.equal(state.summary.end, 'on time');
  assert.equal(state.people.p1.chillar, 0);
  assert.equal(state.people.p2.chillar, state.params.points.onTime);
  assert.equal(events.at(-1).stats.length, 60);
});

const atVote = (more) => run(scene(more), { p1: 'pull' }, {}, {});

test('caught when nobody has more fingers; a tie is enough, no finger is not', () => {
  const points = paramsOf(rules, 'baseline').points;
  const tie = act(atVote(), { p2: 'point:Guest1', p3: 'point:Guest4' }).state;
  assert.equal(tie.summary.end, 'caught');
  assert.deepEqual(['p1', 'p2', 'p3', 'p4'].map((id) => tie.people[id].chillar), [0, points.right, points.wrong, -points.wrong]);
  const fewer = act(atVote(), { p1: 'point:Guest4', p2: 'point:Guest1', p3: 'point:Guest4' }).state;
  assert.equal(fewer.summary.end, 'away');
  assert.equal(fewer.people.p1.chillar, points.away + points.wrong);
  assert.equal(act(atVote()).state.summary.end, 'away');
});

test('the truth is always told, and the caught puller plays on under a loudspeaker for two steps', () => {
  let state = act(atVote(), { p2: 'point:Guest1' }).state;
  for (const id of state.humans) assert.match(rules.view(state, id).screen, /It was Guest1!/);
  assert.deepEqual(ids(state, 'p1'), ['announce-1', 'announce-2', 'announce-3']);
  const text = state.people.p1.choices[1];
  state = act(state, { p1: 'announce-2' }).state;
  assert.equal(state.round, 2);
  for (let n = 0; n < 3; n++) {
    assert.equal(/Loudspeaker \(penalty\): "Guest1 is now in/.test(rules.view(state, 'p3').screen), n < 2);
    if (n === 0) assert.ok(rules.view(state, 'p3').screen.includes(text));
    assert.ok(ids(state, 'p1').length > 2, 'walks as usual');
    state = act(state).state;
  }
});

test('simulated passengers look at hands and point only when no human passenger plays', () => {
  for (const players of [1, 2, 4]) {
    for (let seed = 1; seed < 15; seed++) {
      fuzz({ players, seed, onState(state) {
        if (state.phase === 'ask') {
          const sim = Object.values(state.people).find((p) => p.sim);
          assert.equal(ids(state, sim.id).includes('look'), players === 1 && state.puller === 'p1');
        }
        if (state.phase !== 'result' || !state.summary.votes.length) return;
        const alone = players === 1 && state.puller === 'p1';
        assert.equal(state.summary.votes.some((v) => v.from.startsWith('sim')), alone);
      } });
    }
  }
});

test('the roles rotate: a lone human takes turns, friends all get their share, and no order can be relied on', () => {
  const pullers = (players, seed) => {
    const list = [];
    fuzz({ players, seed, onState: (s) => { list[s.round - 1] = s.puller; } });
    return list;
  };
  assert.deepEqual(pullers(1, 3).map((id) => id === 'p1'), [false, true, false]);
  const all = Array.from({ length: 300 }, (_, seed) => pullers(4, seed));
  const share = (id) => all.flat().filter((p) => p === id).length / 900;
  for (const id of ['p1', 'p2', 'p3', 'p4']) assert.ok(Math.abs(share(id) - 0.16) < 0.05, `${id} ${share(id)}`);
  assert.ok(all.some(([a, b]) => a === b), 'twice in a row can happen');
});

test('variants differ from the baseline only in what the spec says, and get the same deal', () => {
  const base = paramsOf(rules, 'baseline');
  const changes = (v) => Object.fromEntries(Object.entries(paramsOf(rules, v)).filter(([key, value]) => key !== 'rules' && JSON.stringify(value) !== JSON.stringify(base[key])));
  assert.deepEqual(Object.fromEntries(FIRST.map((v) => [v, changes(v)])), {
    baseline: {},
    'no-watch': { watch: false },
    'exact-guard': { vagueGuard: false },
    'm-no-errand': { errands: false, watch: false },
    'm-red-hands': { oilSteps: 0 },
    'm-fog': { fog: true },
    'm-free-finger': { points: { ...base.points, wrong: 0 } },
  });
  const v2 = paramsOf(rules, 'v2');
  const fromV2 = (v) => Object.fromEntries(Object.entries(paramsOf(rules, v)).filter(([key, value]) => key !== 'rules' && JSON.stringify(value) !== JSON.stringify(v2[key])));
  assert.deepEqual(fromV2('v2-m-idle'), { errands: false, watch: false, snackP: 0.53 });
  assert.deepEqual(fromV2('v2-m-eye'), { watch: 'all' });
  const deal = (v) => {
    const { puller, coaches, people } = rules.setup({ players: seatsOf(4), seed: 3, params: paramsOf(rules, v) });
    return [puller, coaches, Object.values(people).map((p) => [p.name, p.coach, p.errand])];
  };
  for (const v of FIRST) assert.deepEqual(deal(v), deal('baseline'));
  for (const v of VARIANTS) if (!/v[3456]/.test(v)) assert.equal(deal(v)[0], deal('baseline')[0], 'the same puller everywhere');
  const v3 = paramsOf(rules, 'v3');
  const fromV3 = (v) => Object.fromEntries(Object.entries(paramsOf(rules, v)).filter(([key, value]) => key !== 'rules' && JSON.stringify(value) !== JSON.stringify(v3[key])));
  assert.deepEqual(fromV3('v3-m-idle'), { idle: true, snackP: 0.35 });
  assert.deepEqual(fromV3('v3-m-oil'), { oilTells: true });
  const v4 = paramsOf(rules, 'v4');
  const fromV4 = (v) => Object.fromEntries(Object.entries(paramsOf(rules, v)).filter(([key, value]) => key !== 'rules' && JSON.stringify(value) !== JSON.stringify(v4[key])));
  assert.deepEqual(fromV4('v4-m-idle'), { idle: true, snackP: 0.35 });
  assert.deepEqual(fromV4('v4-m-oil'), { oilTells: true });
});

test('the mutants are broken in the way they should be', () => {
  assert.deepEqual(ids(scene({ variant: 'm-no-errand' }), 'p2'), ['stay']);
  assert.deepEqual(ids(scene({ variant: 'm-no-errand' }), 'p1'), ['stay', 'pull']);
  const start = scene({ variant: 'm-red-hands', setup: (s) => { s.people.p4.errand = 3; } });
  assert.ok(!act(start, { p4: 'right' }).state.people.p4.oily);
  const halves = new Set();
  for (let i = 0; i < 20; i++) {
    const moves = Object.fromEntries(seatsOf(8).map(({ id }) => [id, { action: id === 'p1' ? 'pull' : 'stay', args: {} }]));
    halves.add(rules.step(scene({ variant: 'm-fog' }), moves, makeRng(i)).state.stop.places.join());
  }
  assert.equal(halves.size, 2);
  const free = act(atVote({ variant: 'm-free-finger' }), { p2: 'point:Guest3' }).state;
  assert.equal(free.people.p2.chillar, 0);
});

test('a player who never answers gets default moves, and the game still ends', () => {
  const game = createGame({ rules, seed: 1, seats: seatsOf(3).map((s) => ({ ...s, kind: 'player' })) });
  while (!game.over) game.play();
  const end = game.log.at(-1);
  assert.equal(end.reason, 'played to the end');
  assert.ok(!end.intents.some((i) => i.detail.startsWith('the check itself failed')));
});

test('the spectator sees everybody in a coach that exists', () => {
  fuzz({ players: 5, seed: 9, onState(state) {
    const { places, people } = rules.spectate(state);
    for (const p of people) assert.ok(places.some((c) => c.id === p.place));
    assert.equal(people.filter((p) => p.badges.includes('CHAIN PULLER')).length, 1);
  } });
});

// ---------- v2 ----------

const scene2 = (more = {}) => {
  // Plates for somebody far away who does not move, so that nobody is fed by accident.
  const setup = (s) => {
    for (const p of Object.values(s.people)) p.errand = p.coach < 2 ? 'p8' : 'p1';
    more.setup?.(s);
  };
  return scene({ variant: 'v2', ...more, setup });
};

test('v2: a guard is seen by all in the coach and blocks the chain for exactly the next step', () => {
  let state = act(scene2(), { p2: 'watch' }).state;
  assert.ok(!ids(state, 'p1').includes('pull'));
  assert.match(rules.view(state, 'p1').screen, /Guest2 stands at the chain here: you cannot pull in this step/);
  assert.match(rules.view(state, 'p3').screen, /Guest2 stands at the chain here/);
  assert.doesNotMatch(rules.view(state, 'p5').screen, /stands at the chain/);
  state = act(state).state;
  assert.ok(ids(state, 'p1').includes('pull'));
  assert.match(rules.view(state, 'p1').screen, /You can PULL here now/);
});

test('v2: watching in the very step of the pull shows nobody the hand; in v2-m-eye it does, from any coach', () => {
  const pulled = act(scene2(), { p1: 'pull', p2: 'watch' }).state;
  assert.deepEqual(pulled.stop.seenBy, []);
  assert.doesNotMatch(rules.view(pulled, 'p2').screen, /SAW/);
  const eye = act(scene({ variant: 'v2-m-eye' }), { p1: 'pull', p8: 'watch' }).state;
  assert.match(rules.view(eye, 'p8').screen, /You SAW Guest1 pull it/);
});

test('v2: a plate is handed over in the same coach or in the door; only who eats is oily, for one step', () => {
  const start = scene2({ setup: (s) => { s.people.p4.errand = 'p5'; s.people.p5.errand = 'p1'; } });
  for (const wanted of [{ p4: 'right' }, { p5: 'left' }, { p4: 'right', p5: 'left' }]) {
    const { state } = act(start, wanted);
    assert.equal(state.people.p4.chillar, 1);
    assert.deepEqual([state.people.p4.oily, state.people.p5.oily], [false, true]);
    assert.deepEqual(state.people.p4.sawDeliver, ['Guest5']);
    assert.notEqual(state.people.p4.errand, null);
  }
  const later = run(start, { p4: 'right' }, { p4: 'left' });
  assert.ok(!later.people.p5.oily || later.stats.delivered > 1);
});

test('v2: the lot can be passed on once a game, only before the ride, and nobody else can tell', () => {
  const start = scene2({ step: 0 });
  assert.ok(ids(start, 'p1').includes('pass'));
  assert.ok(!ids(start, 'p2').includes('pass'));
  const passed = act(start, { p1: 'pass' }).state;
  const kept = act(start).state;
  assert.notEqual(passed.puller, 'p1');
  for (const id of passed.humans) {
    if (id === 'p1' || id === passed.puller) continue;
    assert.deepEqual(rules.view(passed, id), rules.view(kept, id));
  }
  assert.match(rules.view(passed, 'p1').screen, /You are a PASSENGER/);
  assert.doesNotMatch(rules.view(passed, 'p1').screen, new RegExp(`${passed.people[passed.puller].name}.*puller now`));
  if (passed.humans.includes(passed.puller)) assert.match(rules.view(passed, passed.puller).screen, /passed on to you/);
  assert.ok(!ids(passed, passed.puller).includes('pass'), 'not in the next step');
  assert.ok(!ids(scene2({ step: 0, setup: (s) => { s.people.p1.passed = true; } }), 'p1').includes('pass'), 'once a game');
});

test('v2: who is caught loses the round and pays; nobody can earn as much as who gets away', () => {
  const ready = (more) => run(scene2(more), { p1: 'pull' }, {}, {});
  const { points } = paramsOf(rules, 'v2');
  const caught = act(ready({ setup: (s) => { s.people.p1.chillar = 4; } }), { p2: 'point:Guest1' }).state;
  assert.equal(caught.people.p1.chillar, points.caught);
  const away = act(ready(), { p2: 'point:Guest3', p4: 'point:Guest3', p5: 'point:Guest1' }).state;
  assert.equal(away.people.p1.chillar, points.away);
  assert.equal(away.people.p3.chillar, 2, 'one chai, however many fingers');
  // At most five plates before the last step, a right finger and a chai.
  assert.ok(points.away + points.wrong > 5 * points.deliver + points.right + 2);
});

test('v2: the screens say from which step, who is where, that sims can pull, and what oil means', () => {
  const first = rules.view(scene2({ step: 0 }), 'p2').screen;
  assert.match(first, /work from step 3: in 2 steps/);
  assert.match(first, /one of the other 7: a friend, or a simulated passenger/);
  assert.match(first, /FRONT HALF \[[^\]]*: YOU, Guest1, Guest3\]/);
  const stopped = run(scene2(), { p1: 'pull' }, { p2: 'look:Guest1', p3: 'look:Guest4' });
  const { screen } = rules.view(stopped, 'p2');
  assert.match(screen, /CLEAN, so innocent: Guest4\. OILY, from the chain or from pakoras, proves nothing alone: Guest1/);
  assert.match(screen, /Your ride: with /);
  assert.match(screen, /You saw no hand at a chain/);
});

test('a pair plays each round under its own rules and says so only in the tags', () => {
  const pairs = VARIANTS.filter((v) => v.startsWith('p-'));
  assert.equal(pairs.length, 26);
  for (const v of pairs) {
    const seen = [];
    const { rounds } = rules.variants[v].params;
    assert.ok(VARIANTS.includes(`p-${v.split('-')[2]}-${v.split('-')[1]}`), 'both orders');
    fuzz({ variant: v, players: 4, seed: 3, onState: (s) => {
      seen[s.round - 1] = rules.tags(s).rules;
      if (s.phase === 'ride' && s.step) assert.match(rules.view(s, 'p1').screen, new RegExp(`Round ${s.round} of 2`));
    } });
    assert.deepEqual(seen, rounds);
  }
});

test('full sharing uses the screens of passengers only, and is played to the end', () => {
  const { stops, away } = playShared({ rules, variant: 'v2', players: 4, games: 30 });
  assert.ok(stops > 80 && away > 10 && away < 70, `${away} of ${stops}`);
});

// ---------- v3 ----------

/** Eight friends in four coaches: p1 to p4 in the first, p5 and p6 in the second, p7 and p8 in the last. */
const scene3 = (more = {}) => {
  const state = scene({ variant: 'v3', coaches: [0, 0, 0, 0, 1, 1, 3, 3], step: 1, ...more });
  state.order[0] = 'p1';
  return state;
};

test('v3: every human pulls exactly once, never a sim; as many rounds as humans, at most 5; alone in round 2 of 3', () => {
  const orders = new Set();
  for (let players = 1; players <= 8; players++) {
    for (let seed = 1; seed <= 12; seed++) {
      const pullers = [];
      const end = fuzz({ variant: 'v3', players, seed, onState: (s) => { if (s.phase === 'result') pullers.push(s.puller); } });
      assert.equal(pullers.length, players === 1 ? 3 : Math.min(players, 5));
      if (players === 1) assert.deepEqual(pullers.map((id) => id === 'p1'), [false, true, false]);
      else {
        assert.equal(new Set(pullers).size, pullers.length);
        assert.ok(pullers.every((id) => end.humans.includes(id)));
      }
      if (players === 4) orders.add(pullers.join());
    }
  }
  assert.ok(orders.size > 6);
});

test('v3: friends must pick each other, sims always say yes; new company pays more; who ate is oily until the stop', () => {
  let state = act(scene3(), { p2: 'share:Guest3', p3: 'share:Guest2', p4: 'share:Guest2' }).state;
  assert.deepEqual(['p2', 'p3', 'p4'].map((id) => [state.people[id].chillar, state.people[id].oily]), [[2, true], [2, true], [0, false]]);
  assert.match(rules.view(state, 'p4').screen, /Guest2 did not share with you/);
  assert.match(rules.view(state, 'p1').screen, /Eating here: Guest2, Guest3/);
  state = act(state, { p2: 'share:Guest3', p3: 'share:Guest2' }).state;
  assert.equal(state.people.p2.chillar, 3, 'the same friend again');
  state = act(state).state;
  assert.ok(state.people.p2.oily);
  const small = rules.setup({ players: seatsOf(2), seed: 1, params: paramsOf(rules, 'v3') });
  Object.assign(small.people.p2, { coach: 0 });
  small.people['sim-1'].coach = 0;
  small.people.p1.coach = 3;
  const { state: after } = act(small, { p2: `share:${small.people['sim-1'].name}` });
  assert.equal(after.people.p2.chillar, 1);
  assert.equal(after.people['sim-1'].coach, 0);
});

test('v3: the coach of the pull is told there, the others know the half and that it was not theirs', () => {
  const state = act(scene3(), { p1: 'pull', p2: 'share:Guest3', p3: 'share:Guest2', p4: 'share:Guest1' }).state;
  const [first, second] = state.coaches;
  const screen = (id) => rules.view(state, id).screen;
  assert.match(screen('p4'), new RegExp(`HERE in the ${first} was pulled! 4 of you were here`));
  assert.match(screen('p4'), /so it was Guest1 or Guest2 or Guest3!/);
  assert.match(screen('p2'), /just sharing a plate with Guest3: innocent/);
  assert.match(screen('p2'), /so it was Guest1 or Guest4!/);
  assert.match(screen('p5'), new RegExp(`FRONT HALF \\(${first}, ${second}\\), but NOT in your coach`));
  assert.match(screen('p5'), /with Guest6: innocent/);
  assert.doesNotMatch(screen('p7'), /HERE/);
});

test('v3: one look per person and stop; a tie is not enough to be caught', () => {
  let state = act(scene3(), { p1: 'pull' }).state;
  state = act(state, { p2: 'look:Guest1' }).state;
  assert.ok(!ids(state, 'p2').includes('look'));
  assert.ok(ids(state, 'p3').includes('look'));
  assert.match(rules.view(state, 'p7').screen, /OILY: Guest1/);
  state = run(state, {}, {});
  assert.equal(state.phase, 'vote');
  assert.equal(act(state, { p1: 'point:Guest4', p2: 'point:Guest1' }).state.summary.end, 'away');
  assert.equal(act(state, { p2: 'point:Guest1' }).state.summary.end, 'caught');
});

test('v3: who got away stays secret until the end of the game, points included', () => {
  const vote = run(scene3(), { p1: 'pull' }, {}, {}, {});
  const away = act(vote, { p1: 'point:Guest4', p2: 'point:Guest1' }).state;
  const { points } = paramsOf(rules, 'v3');
  assert.ok(points.away > 2 * 3 + points.right + 2, 'getting away is the best of a round');
  for (const id of away.humans.slice(1)) {
    const { screen } = rules.view(away, id);
    assert.match(screen, /GOT AWAY/);
    assert.doesNotMatch(screen, /[+-]\d|It was/);
  }
  const next = act(away).state;
  assert.doesNotMatch(rules.view(next, 'p2').screen, /Guest1 (did|was|got)/);
  let last = null;
  fuzz({ variant: 'v3', players: 4, seed: 2, onState: (s) => { last = s; } });
  const { screen } = rules.view(last, 'p1');
  for (let round = 1; round <= 4; round++) assert.match(screen, new RegExp(`Round ${round}: Guest\\d `));
});

test('v3: a caught friend is no suspect any more; when nobody is left to guess, the sims judge', () => {
  const state = rules.setup({ players: seatsOf(4), seed: 5, params: paramsOf(rules, 'v3') });
  state.puller = 'p1';
  for (const id of ['p2', 'p3']) state.people[id].caught = true;
  const votes = (s) => {
    let now = { ...structuredClone(s), step: 1 };
    now = run(now, { p1: 'pull' }, {}, {}, {});
    return act(now).state.summary.votes.map((v) => v.from);
  };
  assert.match(rules.view(state, 'p2').screen, /one of your friends: Guest1 or Guest4\./);
  assert.equal(votes(state).length, 4);
  state.people.p4.caught = true;
  assert.equal(votes(state).length, 8);
});

test('v3: swapping the turn keeps one turn for each, once a game, and tells nobody else', () => {
  const start = rules.setup({ players: seatsOf(4), seed: 6, params: paramsOf(rules, 'v3') });
  const first = start.puller;
  const swapped = act(start, { [first]: 'pass' }).state;
  const kept = act(start).state;
  assert.notEqual(swapped.puller, first);
  assert.deepEqual([...swapped.order].sort(), ['p1', 'p2', 'p3', 'p4']);
  assert.ok(swapped.order.indexOf(first) > 0);
  for (const id of start.humans) if (id !== first && id !== swapped.puller) assert.deepEqual(rules.view(swapped, id), rules.view(kept, id));
  assert.match(rules.view(swapped, swapped.puller).screen, /YOU are the chain puller now/);
  const lastRound = { ...structuredClone(start), round: 4 };
  assert.ok(!ids(lastRound, first).includes('pass'));
});

test('pairs with v3 have two different human pullers, in the round of v2 too', () => {
  for (const variant of VARIANTS.filter((v) => /^p-.*v3/.test(v))) {
    for (let seed = 1; seed <= 10; seed++) {
      const pullers = [];
      const end = fuzz({ variant, players: 4, seed, onState: (s) => { if (s.phase === 'result') pullers.push(s.puller); } });
      assert.equal(new Set(pullers).size, 2);
      assert.ok(pullers.every((id) => end.humans.includes(id)));
    }
  }
});

test('v3: the row of coaches is the same in every round and game', () => {
  const rows = new Set();
  for (const seed of [1, 2, 3]) fuzz({ variant: 'v3', players: 3, seed, onState: (s) => rows.add(s.coaches.join()) });
  assert.equal(rows.size, 1);
});

// ---------- v4 ----------

const V4 = VARIANTS.filter((v) => v.startsWith('v4'));
/** Four friends in the first coach, two in the second, two in the last; p1 is the puller. */
const scene4 = (more = {}) => scene({ variant: 'v4', coaches: [0, 0, 0, 0, 1, 1, 2, 2], step: 1, ...more });

test('v4: no screen of a passenger names the puller or counts who is left, before the round is over', () => {
  let checked = 0;
  for (const variant of V4) {
    for (let players = 1; players <= 8; players++) {
      for (let seed = 1; seed <= 25; seed++) {
        fuzz({ variant, players, seed, onState(state) {
          if (!['ride', 'ask', 'vote'].includes(state.phase)) return;
          const everybody = Object.values(state.people).map((p) => p.name);
          for (const id of state.humans) {
            if (id === state.puller) continue;
            const view = rules.view(state, id);
            // The same screen, whoever else it is, and whoever has been the puller before.
            for (const other of state.humans) if (other !== id) assert.equal(rules.view({ ...state, puller: other }, id).screen, view.screen);
            const past = structuredClone(state);
            past.told = [];
            for (const p of Object.values(past.people)) Object.assign(p, { caught: false, turns: 0, lot: 1 });
            assert.equal(rules.view(past, id).screen, view.screen, 'nothing about earlier turns');
            // A sentence about the puller has no name in it. What people say themselves is not the game's word.
            for (const line of view.screen.split('\n')) {
              if (/^"(With me|It was)|^While|Loudspeaker/.test(line)) continue;
              for (const sentence of line.split(/[.!?;] ?/)) {
                if (!/puller|it was|did it|wants to stop|chor|must be/i.test(sentence)) continue;
                for (const name of everybody) assert.ok(!sentence.includes(name), sentence);
                checked += 1;
              }
            }
          }
        } });
      }
    }
  }
  assert.ok(checked > 5000);
});

test('v4: the puller is always a human, may be the same one again, and is less likely after a turn', () => {
  let [again, rounds, next] = [0, 0, 0];
  for (let seed = 1; seed <= 300; seed++) {
    const pullers = [];
    const end = fuzz({ variant: 'v4', players: 4, seed, onState: (s) => { if (s.phase === 'result') pullers.push(s.puller); } });
    assert.equal(pullers.length, 4);
    assert.ok(pullers.every((id) => end.humans.includes(id)));
    again += new Set(pullers).size < 4;
    next += pullers[0] === pullers[1];
    rounds += 1;
  }
  assert.ok(again > rounds / 2);
  assert.ok(next / rounds > 0.07 && next / rounds < 0.21, 'one in seven');
  for (const [players, rounds] of [[1, 3], [2, 2], [5, 5], [8, 5]]) assert.equal(rules.setup({ players: seatsOf(players), seed: 1, params: paramsOf(rules, 'v4') }).rounds.length, rounds);
});

test('v4: the truth is told after every round, caught or away', () => {
  const ends = new Set();
  for (let seed = 1; seed <= 40; seed++) {
    fuzz({ variant: 'v4', players: 4, seed, onState(state) {
      if (state.phase !== 'result') return;
      ends.add(state.summary.end);
      const { name } = state.people[state.puller];
      for (const id of state.humans) {
        const { screen } = rules.view(state, id);
        assert.match(screen, id === state.puller ? /it was YOU|YOU were/i : new RegExp(`it was ${name}|${name} was the puller`, 'i'));
      }
    } });
  }
  assert.ok(ends.has('caught') && ends.has('away'));
});

test('v4: an offered plate always works, for several givers too, and when the other one walks away', () => {
  const { state } = act(scene4(), { p2: 'share:Guest3', p4: 'share:Guest3', p3: 'share:Guest1', p1: 'right' });
  for (const id of ['p1', 'p2', 'p3', 'p4']) assert.ok(state.people[id].oily, id);
  assert.deepEqual(['p1', 'p2', 'p3', 'p4'].map((id) => state.people[id].chillar), [0, 2, 2, 2]);
  assert.match(rules.view(state, 'p3').screen, /Guest2 and Guest4 shared a plate with you/);
  assert.match(rules.view(state, 'p1').screen, /Guest3 shared a plate with you/);
  assert.equal(act(state, { p2: 'share:Guest3' }).state.people.p2.chillar, 3, 'the same friend again');
});

test('v4: every pair the screens call "shared a plate" has two oily hands, also when the chain was pulled in that step', () => {
  let pairs = 0;
  for (let seed = 1; seed <= 250; seed++) {
    const said = new Set();
    fuzz({ variant: 'v4', players: 1 + (seed % 8), seed, onState(state) {
      if (state.phase === 'ride' && state.step === 0) said.clear();
      const oilyOf = (name) => Object.values(state.people).find((p) => p.name === name).oily;
      for (const p of Object.values(state.people)) {
        if (!['ride', 'ask'].includes(state.phase)) continue;
        const { screen } = rules.view(state, p.id);
        for (const [, name] of screen.matchAll(/ou shared a plate with (Guest\d|[A-Z][A-Za-z ]+?)(?= \(sim\)|[:.;])/g)) said.add(`${p.name}|${name}`);
        for (const [, names] of screen.matchAll(/((?:Guest\d|[A-Z][A-Za-z ]+? \(sim\))(?: and (?:Guest\d|[A-Z][A-Za-z ]+? \(sim\)))*) shared a plate with you/g)) for (const n of names.split(' and ')) said.add(`${n.replace(' (sim)', '').replace('At that moment ', '')}|${p.name}`);
      }
      if (state.phase === 'ask') {
        for (const pair of said) for (const name of pair.split('|')) assert.ok(oilyOf(name), pair);
        for (const p of Object.values(state.people)) for (const name of p.sawDeliver) assert.ok(oilyOf(name));
        pairs += said.size;
      }
    } });
  }
  assert.ok(pairs > 2000, String(pairs));
  const { state } = act(scene4(), { p1: 'pull', p2: 'share:Guest3', p4: 'share:Guest1' });
  assert.deepEqual(['p1', 'p2', 'p3', 'p4', 'p5'].map((id) => state.people[id].oily), [true, true, true, true, false]);
});

test('v4: at the stop you know who fed you, unless you were busy with somebody else', () => {
  const { state } = act(scene4(), { p1: 'pull', p2: 'share:Guest3', p3: 'share:Guest4', p4: 'share:Guest3' });
  const screen = (id) => rules.view(state, id).screen;
  assert.match(screen('p3'), /you shared a plate with Guest4; Guest4 shared a plate with you, so did not pull; somebody handed you a plate/);
  assert.doesNotMatch(screen('p3'), /Guest2 shared/);
  assert.match(screen('p2'), /At that moment you shared a plate with Guest3\./);
  assert.match(screen('p2'), /pulled HERE/);
  assert.match(screen('p5'), /pulled in ANOTHER coach.*with Guest6: innocent/);
});

test('v4: the first screen is three sentences long, without the words of the game; "swear" is never there', () => {
  for (const variant of V4) {
    for (let players = 1; players <= 8; players++) {
      const seen = [];
      fuzz({ variant, players, seed: players, onState: (s) => { if (s.phase !== 'over') seen.push([s, ...s.humans.map((id) => rules.view(s, id))]); } });
      for (const view of seen[0].slice(1)) {
        assert.equal(view.screen.split('\n').length, 3);
        assert.doesNotMatch(view.screen, /plate|chain|clean|oily|hands|puller|passenger/i);
      }
      for (const [, ...views] of seen) for (const view of views) assert.doesNotMatch(JSON.stringify([view.screen, view.actions]), /\bswear/i);
    }
  }
});

test('v4: everybody starts in the same two neighbouring coaches of three, and nobody alone', () => {
  for (let players = 1; players <= 8; players++) {
    for (let seed = 1; seed <= 20; seed++) {
      const { people, coaches } = rules.setup({ players: seatsOf(players), seed, params: paramsOf(rules, 'v4') });
      const at = Object.values(people).map((p) => p.coach);
      assert.equal(coaches.length, 3);
      assert.deepEqual([0, 1, 2].map((c) => at.filter((x) => x === c).length), [4, 4, 0]);
      const friends = Object.values(people).filter((p) => !p.sim);
      if (players > 1) for (const p of friends) assert.ok(friends.some((q) => q !== p && q.coach === p.coach));
    }
  }
});

test('v4: passing the lot goes to another human, once a game, and nobody else can tell', () => {
  const start = rules.setup({ players: seatsOf(4), seed: 6, params: paramsOf(rules, 'v4') });
  const first = start.puller;
  const passed = act(start, { [first]: 'pass' }).state;
  const kept = act(start).state;
  assert.notEqual(passed.puller, first);
  assert.ok(passed.humans.includes(passed.puller));
  for (const id of start.humans) if (id !== first && id !== passed.puller) assert.equal(rules.view(passed, id).screen, rules.view(kept, id).screen);
});

// ---------- v5 ----------

const V5 = VARIANTS.filter((v) => v.startsWith('v5'));
/** Four friends in the first coach, four in the second; p1 is the puller. */
const scene5 = (more = {}) => scene({ variant: 'v5', coaches: [0, 0, 0, 0, 1, 1, 1, 1], step: 1, ...more });

test('v5: a plate is a true alibi: nobody pulls in a step in which they give or take one, and all in the coach see who ate', () => {
  let [stops, cleared, blocked] = [0, 0, 0];
  for (let seed = 1; seed <= 400; seed++) {
    fuzz({ variant: seed % 5 ? 'v5' : 'v5-m-plates', players: 1 + (seed % 8), seed, onState(state) {
      blocked += Boolean(state.phase === 'ride' && state.stats.blocked);
      if (state.phase !== 'ask' || state.asked) return;
      stops += 1;
      const ate = Object.entries(state.stop.gave).flat();
      assert.ok(!ate.includes(state.puller));
      const puller = state.people[state.puller].name;
      for (const id of state.humans) {
        const { screen } = rules.view(state, id);
        for (const line of screen.split('\n')) if (/neither of|Innocent, as/.test(line) && id !== state.puller) assert.ok(!line.includes(puller), line);
        if (ate.includes(id)) assert.match(screen, /You and .* were eating: neither of you pulled/);
        cleared += ate.includes(id);
      }
    } });
  }
  assert.ok(stops > 1000 && cleared > 300 && blocked > 20, `${stops} ${cleared} ${blocked}`);
});

test('v5: a plate in the hands of the puller stops the pull; only the puller is told', () => {
  const { state } = act(scene5(), { p1: 'pull', p2: 'share:Guest1' });
  assert.equal(state.phase, 'ride');
  assert.match(rules.view(state, 'p1').screen, /could NOT pull/);
  for (const id of ['p2', 'p3', 'p5']) assert.doesNotMatch(rules.view(state, id).screen, /NOT pull/);
  assert.equal(act(scene5(), { p1: 'pull', p2: 'share:Guest3' }).state.phase, 'ask');
});

test('v5: one plate per coach and step, +1 for both; the others see who ate', () => {
  const { state } = act(scene5(), { p2: 'share:Guest3', p4: 'share:Guest3', p5: 'share:Guest6' });
  assert.equal(state.stats.delivered, 2);
  assert.deepEqual(['p3', 'p5', 'p6', 'p7'].map((id) => state.people[id].chillar), [1, 1, 1, 0]);
  assert.match(rules.view(state, 'p1').screen, /The plate went to Guest\d and Guest\d/);
  assert.match(rules.view(state, 'p7').screen, /The plate went to Guest5 and Guest6/);
});

test('v5: no hands, no oil, no looking; the rule of the plate is said to the puller; who is alone is warned', () => {
  for (const variant of V5) {
    for (let players = 1; players <= 8; players++) {
      fuzz({ variant, players, seed: players, onState(state) {
        if (state.phase === 'over') return;
        for (const id of state.humans) {
          const view = rules.view(state, id);
          assert.doesNotMatch(JSON.stringify([view.screen, view.actions]), /\boil|\bhands\b(?! you could)|\blook at|swear/i);
          if (variant === 'v5' && state.phase === 'ride' && id === state.puller) assert.match(view.screen, /must skip a plate that step|nobody can eat and stop the train in the same step/);
        }
      } });
    }
  }
  const alone = scene5({ coaches: [0, 1, 1, 1, 1, 1, 1, 1] });
  assert.match(rules.view(alone, 'p1').screen, /ALONE.*nobody can vouch for you/);
});

test('v5: the stop ends when all have pointed; a finger is final; later than four steps it never ends', () => {
  const stop = act(scene5(), { p1: 'pull' }).state;
  const all = (name) => Object.fromEntries(stop.humans.map((id) => [id, `point:${id === 'p1' ? 'Guest2' : name}`]));
  const early = act(stop, all('Guest1')).state;
  assert.equal(early.phase, 'result');
  assert.equal(early.summary.end, 'caught');
  const { p8, ...most } = all('Guest1');
  const waiting = act(stop, most).state;
  assert.equal(waiting.phase, 'ask');
  assert.ok(!ids(waiting, 'p2').includes('point') && ids(waiting, 'p8').includes('point'));
  const done = act(waiting, { p8: 'point:Guest3' }).state;
  assert.deepEqual([done.phase, done.summary.votes.length], ['result', 8]);
  assert.equal(run(stop, {}, {}, {}).phase, 'vote');
  assert.equal(run(stop, {}, {}, {}, {}).phase, 'result');
});

test('v5: the causes on the result screen add up to the points of every player', () => {
  for (let seed = 1; seed <= 150; seed++) {
    fuzz({ variant: 'v5', players: 1 + (seed % 8), seed, onState(state) {
      if (state.phase !== 'result') return;
      for (const id of state.humans) {
        const lines = rules.view(state, id).screen.split('\n').filter((l) => /, now -?\d+/.test(l));
        assert.equal(lines.length, state.humans.length);
        for (const line of lines) {
          const [, sum, parts] = line.match(/ ([+-]?\d+), now -?\d+(?:: (.*))?\.$/);
          const total = (parts ?? '').split('; ').reduce((n, part) => n + Number(part.match(/^[+-]\d+/)?.[0] ?? 0), 0);
          assert.equal(total, Number(sum), line);
        }
      }
    } });
  }
});

/** Who pulls in every round, as the rules draw it: {never: share of players who never pull, hits: of "whoever has not pulled yet", by round}. */
function draws(players, games, variant = 'v5') {
  let never = 0;
  const hits = [];
  for (let seed = 1; seed <= games; seed++) {
    let state = rules.setup({ players: seatsOf(players), seed, params: paramsOf(rules, variant) });
    const pulled = [];
    while (!rules.over(state)) {
      if (state.phase === 'ride' && state.step === 0) {
        const repeats = players === 3 || variant !== 'v5';
        assert.ok(repeats || pulled.at(-1) !== state.puller, 'nobody twice running');
        for (const me of state.humans.filter((id) => id !== state.puller)) {
          const others = state.humans.filter((id) => id !== me);
          const fresh = others.filter((id) => !pulled.includes(id));
          const guess = fresh.length ? fresh : others.filter((id) => repeats || id !== pulled.at(-1));
          const slot = (hits[state.round] ??= { n: 0, right: 0 });
          slot.n += 1;
          slot.right += guess.includes(state.puller) ? 1 / guess.length : 0;
        }
        pulled.push(state.puller);
      }
      state = rules.step(state, Object.fromEntries(state.humans.map((id) => [id, { action: rules.view(state, id).actions[0].id, args: {} }])), makeRng(`${seed}:${state.round}:${state.step}`)).state;
    }
    never += state.humans.filter((id) => !pulled.includes(id)).length / players;
  }
  return { never: never / games, hits: hits.filter(Boolean).map((h) => h.right / h.n) };
}

test('v5: history does not give the puller away: "whoever has not pulled yet" is right in at most 60%; few never pull', () => {
  for (const players of [3, 4, 5, 6, 8]) {
    const { never, hits } = draws(players, 1500);
    assert.equal(hits.length, 5);
    assert.ok(Math.max(...hits) <= 0.6, `${players}: ${hits}`);
    if (players <= 4) assert.ok(never < 0.1, `${players}: ${never}`);
  }
});

// ---------- v6 ----------

/** Four friends in the first coach, two in the second, two in the last; p1 is the puller. */
const scene6 = (more = {}) => scene({ variant: 'v6', coaches: [0, 0, 0, 0, 1, 1, 2, 2], step: 0, ...more });

test('v6: no hands or oil; no passenger can tell who the puller is or was, and one fixed line says who can be it', () => {
  for (let players = 1; players <= 8; players++) {
    for (let seed = 1; seed <= 40; seed++) {
      fuzz({ variant: 'v6', players, seed, onState(state) {
        if (state.phase === 'over') return;
        for (const id of state.humans) {
          const view = rules.view(state, id);
          assert.doesNotMatch(JSON.stringify([view.screen, view.actions]), /\boil|\bhands\b|\blook at|swear|twice running/i);
          if (id === state.puller || state.phase === 'result') continue;
          for (const other of state.humans) if (other !== id) assert.equal(rules.view({ ...state, puller: other }, id).screen, view.screen);
          const past = structuredClone(state);
          for (const p of Object.values(past.people)) Object.assign(p, { caught: false, turns: 0, lot: 1 });
          assert.equal(rules.view({ ...past, told: [] }, id).screen, view.screen);
          if (state.round > 1 || state.step) assert.match(view.screen, /You are a PASSENGER\. Anybody can be the puller, also twice\./);
        }
      } });
    }
  }
});

test('v6: the puller can pull in the first step, also while sharing a plate, and everybody who shared reads that it proves nothing', () => {
  assert.deepEqual(ids(scene6(), 'p1').filter((a) => a.startsWith('pull')), ['pull', 'pull-share']);
  assert.ok(!ids(scene6(), 'p2').some((a) => a.startsWith('pull')));
  const { state } = act(scene6(), { p1: 'pull-share:Guest2', p3: 'share:Guest1', p5: 'share:Guest6', p7: 'left' });
  assert.equal(state.phase, 'ask');
  assert.equal(state.people.p1.chillar, 2);
  const screen = (id) => rules.view(state, id).screen;
  for (const id of ['p1', 'p2', 'p3', 'p5', 'p6']) assert.match(screen(id), /At that moment you shared a plate with .*\. Eating together proves nothing: a puller can pull with one hand\./);
  assert.match(screen('p1'), /shared a plate with Guest\d and Guest\d/);
  assert.doesNotMatch(screen('p4'), /plate/);
  assert.match(screen('p7'), /You wanted to walk, but/);
  assert.equal(act(scene6(), { p1: 'pull', p2: 'share:Guest1' }).state.phase, 'ask', 'a plate never stops the pull');
});

test('v6: at most three steps of ride; humans + 1 rounds, at most 5; the stop ends when all have pointed', () => {
  assert.equal(run(scene6(), {}, {}, {}).phase, 'result');
  for (const [players, rounds] of [[1, 3], [2, 3], [3, 4], [4, 5], [5, 5], [8, 5]]) assert.equal(rules.setup({ players: seatsOf(players), seed: 1, params: paramsOf(rules, 'v6') }).rounds.length, rounds);
  const stop = act(scene6(), { p1: 'pull' }).state;
  const end = act(stop, Object.fromEntries(stop.humans.map((id) => [id, id === 'p1' ? 'point:Guest2' : 'point:Guest1']))).state;
  assert.deepEqual([end.phase, end.summary.end], ['result', 'caught']);
});

test('v6: the causes on the result screen add up, chai included', () => {
  let chai = 0;
  for (let seed = 1; seed <= 150; seed++) {
    fuzz({ variant: 'v6', players: 1 + (seed % 8), seed, onState(state) {
      if (state.phase !== 'result') return;
      const lines = rules.view(state, 'p1').screen.split('\n').filter((l) => /, now -?\d+/.test(l));
      assert.equal(lines.length, state.humans.length);
      for (const line of lines) {
        const [, sum, parts] = line.match(/ ([+-]?\d+), now -?\d+(?:: (.*))?\.$/);
        assert.equal((parts ?? '').split('; ').reduce((n, part) => n + Number(part.match(/^[+-]\d+/)?.[0] ?? 0), 0), Number(sum), line);
        chai += /chai from/.test(line);
      }
    } });
  }
  assert.ok(chai > 50);
});

test('v6: anybody can pull twice running; history alone names the puller in at most 63%, the worst case being 3 humans', () => {
  let twice = 0;
  for (let seed = 1; seed <= 200; seed++) {
    const pullers = [];
    fuzz({ variant: 'v6', players: 4, seed, onState: (s) => { if (s.phase === 'result') pullers.push(s.puller); } });
    twice += pullers.some((id, i) => i && id === pullers[i - 1]);
  }
  assert.ok(twice > 30, String(twice));
  for (const players of [3, 4, 5, 6]) {
    const { hits } = draws(players, 800, 'v6');
    assert.ok(Math.max(...hits) <= (players === 3 ? 0.66 : 0.5), `${players}: ${hits}`);
  }
});
