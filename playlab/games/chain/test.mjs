import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkRules, paramsOf } from '../../lib/rules.mjs';
import { createGame, playBotGame } from '../../lib/engine.mjs';
import { makeRng } from '../../lib/rng.mjs';
import * as rules from './rules.mjs';
import { anything, bots } from './bots.mjs';
import { playShared } from './sharing.mjs';

const VARIANTS = Object.keys(rules.variants);
const FIRST = VARIANTS.filter((v) => !v.startsWith('v2') && !v.startsWith('p-'));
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
          assert.ok(lines.length <= 16, e.screen);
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
  for (const v of VARIANTS) assert.equal(deal(v)[0], deal('baseline')[0], 'the same puller everywhere');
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
  assert.equal(pairs.length, 6);
  for (const v of pairs) {
    const seen = [];
    const { rounds } = rules.variants[v].params;
    assert.ok(VARIANTS.includes(`p-${v.split('-')[2]}-${v.split('-')[1]}`), 'both orders');
    fuzz({ variant: v, players: 4, seed: 3, onState: (s) => {
      seen[s.round - 1] = rules.tags(s).rules;
      if (s.phase === 'ride') assert.match(rules.view(s, 'p1').screen, new RegExp(`Round ${s.round} of 2`));
    } });
    assert.deepEqual(seen, rounds);
  }
});

test('full sharing uses the screens of passengers only, and is played to the end', () => {
  const { stops, away } = playShared({ rules, variant: 'v2', players: 4, games: 30 });
  assert.ok(stops > 80 && away > 10 && away < 70, `${away} of ${stops}`);
});
