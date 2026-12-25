import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkRules, paramsOf } from '../../lib/rules.mjs';
import { createGame, MAX_SCREEN_LINES, playBotGame } from '../../lib/engine.mjs';
import { makeRng } from '../../lib/rng.mjs';
import * as rules from './rules.mjs';
import { anything, bots } from './bots.mjs';
import { roleText } from './content.mjs';
import { hintsFor } from './screens.mjs';
import { ridersOf } from './state.mjs';

const VARIANTS = Object.keys(rules.variants);
const seatsOf = (n) => Array.from({ length: n }, (_, i) => ({ id: `p${i + 1}`, name: `Guest${i + 1}` }));

/** Plays a game with the rules alone; onState sees every state, moves come from a mix of policies. */
function fuzz({ variant, players, seed, onState, more = {} }) {
  const seats = seatsOf(players);
  const params = { ...paramsOf(rules, variant), ...more };
  let state = rules.setup({ players: seats, seed, params });
  const rng = makeRng(`fuzz:${seed}`);
  const memory = Object.fromEntries(seats.map((s) => [s.id, {}]));
  for (let n = 0; ; n++) {
    onState(state);
    if (rules.over(state)) return state;
    assert.ok(n < 40, 'the game must end');
    const moves = {};
    for (const { id } of seats) {
      const name = rng.pick(['anything', 'watcher+sly', 'watcher2+sly2']);
      moves[id] = (bots[name] ?? anything)(rules.view(state, id), memory[id][name] ??= {}, rng);
    }
    state = rules.step(state, moves, makeRng(`${seed}:step:${n}`)).state;
  }
}

/** A hand-made situation: p1 is the TT, p2 to p5 ride, nobody is simulated. */
function scene({ variant = 'baseline', more = {}, bare = ['p2', 'p3'], step = 3, coach = 1, setup = () => {} } = {}) {
  const state = rules.setup({ players: seatsOf(5), seed: 'scene', params: { ...paramsOf(rules, variant), ...more } });
  state.step = step;
  ridersOf(state).forEach((p) => Object.assign(p, { ticket: !bare.includes(p.id), slot: null, nextHic: null, coach }));
  bare.forEach((id, i) => Object.assign(state.people[id], { slot: i, nextHic: step + 1 }));
  state.slots = bare.map((id) => ({ dealtTo: id, met: false, fate: null }));
  state.people.p1.coach = coach;
  setup(state);
  return state;
}

function act(state, wanted) {
  const moves = {};
  for (const id of state.humans) {
    const [action = 'stay', name] = (wanted[id] ?? 'stay').split(':');
    const offered = rules.view(state, id).actions.find((a) => a.id === action);
    assert.ok(offered, `${id} is not offered ${action}`);
    if (name) assert.ok(offered.args.name.includes(name));
    moves[id] = { action, args: name ? { name } : {} };
  }
  return rules.step(state, moves, makeRng('scene'));
}

test('the lab accepts the module', () => assert.ok(checkRules(rules)));

test('the same seed gives the same game, another seed another one', () => {
  for (const variant of VARIANTS) {
    const play = (seed) => JSON.stringify(playBotGame({ rules, variant, seed, players: 4, policy: 'watcher+sly' }).slice(1));
    assert.equal(play(7), play(7));
    assert.notEqual(play(7), play(8));
  }
});

test('400 games: nothing on the TT\'s screen tells who has no ticket', () => {
  for (let seed = 0; seed < 400; seed++) {
    fuzz({
      variant: VARIANTS[seed % VARIANTS.length], players: 1 + (seed % 8), seed, more: seed % 3 ? {} : { tts: 2, whistle: 1 },
      onState(state) {
        if (state.params.xray || state.phase !== 'play' || state.tts.some((id) => state.people[id].sim)) return;
        for (const tt of state.tts) {
        const { screen, actions } = rules.view(state, tt);
        const { ticketless } = rules.secrets(state);
        // The role text explains the rules, and a caught rider is public.
        const told = screen.split('\n').filter((line) => !roleText('tt', state.params, state.people[tt]).includes(line) && !line.includes('CAUGHT!')).join('\n');
        assert.doesNotMatch(told, /sweat|no ticket|bach gaye|secretly|gave|earned|faked/i);
        // Stronger than words: another deal among the same riders looks the same.
        const other = structuredClone(state);
        for (const p of ridersOf(other)) if (!p.caught) p.ticket = !p.ticket;
        assert.ok(ticketless.length || state.params.sitOut);
        const same = rules.view(other, tt);
        assert.deepEqual([same.screen, same.actions], [screen, actions]);
        // The hint is made before the screen, so it is compared by itself.
        assert.deepEqual(hintsFor(other, other.people[tt]), hintsFor(state, state.people[tt]));
        }
      },
    });
  }
});

test('300 games of forehead: no rider\'s screen tells their own ticket', () => {
  for (let seed = 0; seed < 300; seed++) {
    fuzz({
      variant: ['forehead', 'v2-forehead', 'p-forehead-1', 'p-forehead-2'][seed % 4], players: 1 + (seed % 8), seed,
      onState(state) {
        if (state.phase !== 'play' || state.params.ownTicket) return;
        for (const id of state.humans) {
          const me = state.people[id];
          if (state.tts.includes(id) || me.caught) continue;
          const mine = rules.view(state, id);
          assert.ok(rules.secrets(state).ownTicketHidden.includes(me.name));
          assert.ok(roleText('rider', state.params).every((line) => mine.screen.includes(line)));
          assert.doesNotMatch(mine.screen, /bach gaye|you have none|hiccup|you earned/i);
          const other = structuredClone(state);
          other.people[id].ticket = !me.ticket;
          const same = rules.view(other, id);
          assert.deepEqual([same.screen, same.actions, same.facts], [mine.screen, mine.actions, mine.facts]);
          assert.deepEqual(hintsFor(other, other.people[id]), hintsFor(state, me));
        }
      },
    });
  }
});

test('events in the log are addressed to nobody, and screens fit, in every variant', () => {
  for (const variant of VARIANTS) {
    for (let players = 1; players <= 8; players++) {
      const log = playBotGame({ rules, variant, seed: players, players, policy: 'watcher+sly' });
      for (const e of log) {
        if (e.type === 'event') assert.deepEqual(e.to, []);
        if (e.type !== 'screen') continue;
        assert.ok(e.screen.split('\n').length <= Math.min(MAX_SCREEN_LINES, 16));
        assert.ok(!e.screen.includes('undefined') && !e.screen.includes('null'), e.screen);
        for (const v of VARIANTS) assert.ok(['strangers'].includes(v) || !e.screen.includes(v), v);
      }
    }
  }
});

test('hints have at most 12 words', () => {
  const words = (text) => text.split(/\s+/).filter((w) => /[a-z0-9]/i.test(w)).length;
  for (const variant of VARIANTS) {
    fuzz({ variant, players: 4, seed: 1, onState(state) {
      if (state.phase !== 'play') return;
      for (const id of state.humans) for (const [, , text] of hintsFor(state, state.people[id])) assert.ok(words(text) <= 12, text);
    } });
  }
});

test('a check catches a W.T. who walks away in the same step', () => {
  const { state, events } = act(scene(), { p1: 'check:Guest2', p2: 'left' });
  assert.ok(state.people.p2.caught);
  assert.equal(state.people.p2.coach, 1, 'the caught do not get through the door');
  assert.equal(state.people.p1.chillar, state.params.points.catch);
  assert.ok(events.some((e) => e.kind === 'caught'));
});

test('a bolt beats a check, and the check is not used up', () => {
  const before = scene();
  const { state } = act(before, { p1: 'check:Guest2', p2: 'bolt-left' });
  assert.ok(!state.people.p2.caught);
  assert.equal(state.people.p2.coach, 0);
  assert.equal(state.people.p1.checksLeft, before.people.p1.checksLeft);
  assert.ok(rules.view(state, 'p1').actions.some((a) => a.id === 'check'), 'the TT may check again at once');
  assert.ok(!rules.view(state, 'p2').actions.some((a) => a.id.startsWith('bolt')), 'once a round');
});

test('a pass beats a check: the target is valid, the giver has the trouble', () => {
  const { state } = act(scene(), { p1: 'check:Guest2', p4: 'pass:Guest2' });
  assert.ok(state.people.p2.ticket && !state.people.p2.caught);
  assert.ok(!state.people.p4.ticket);
  assert.equal(state.people.p4.nextHic, 5, 'first hiccup two steps later');
  assert.equal(state.people.p1.chillar, state.params.points.wrong);
  assert.ok(!rules.view(state, 'p1').actions.some((a) => a.id === 'check'), 'no check after a wrong guess');
  assert.ok(state.passes[0].checked);
});

test('a pass to somebody with a ticket changes nothing', () => {
  const { state } = act(scene(), { p4: 'pass:Guest5' });
  assert.ok(state.people.p4.ticket && state.people.p5.ticket);
  assert.match(rules.view(state, 'p4').screen, /already has a ticket/);
  assert.doesNotMatch(rules.view(state, 'p5').screen, /already has a ticket/);
});

test('a tip reaches the TT on the next screen and pays when the catch follows', () => {
  const tipped = act(scene(), { p4: 'tip:Guest2' }).state;
  assert.match(rules.view(tipped, 'p1').screen, /somebody points at Guest2/);
  assert.doesNotMatch(rules.view(tipped, 'p1').screen, /Guest4 pointed/);
  const { state } = act(tipped, { p1: 'check:Guest2' });
  assert.equal(state.people.p4.pending, state.params.points.samosa);
});

test('the last stamp comes too late against a check, and saves otherwise', () => {
  const ready = (state) => { Object.assign(state.people.p2, { stamps: [0, 2].slice(0, state.params.stampsToSafe - 1), lastStamp: 0 }); };
  assert.ok(act(scene({ setup: ready }), { p1: 'check:Guest2', p2: 'stamp' }).state.people.p2.caught);
  const { state } = act(scene({ setup: ready }), { p2: 'stamp' });
  assert.ok(state.people.p2.ticket);
  assert.match(rules.view(state, 'p2').screen, /Bach gaye/);
});

test('the caught choose an excuse, then help with the chai', () => {
  const caught = act(scene(), { p1: 'check:Guest2' }).state;
  const ids = (state) => rules.view(state, 'p2').actions.map((a) => a.id);
  assert.deepEqual(ids(caught), ['excuse-1', 'excuse-2', 'excuse-3']);
  const helper = act(caught, { p2: 'excuse-2' }).state;
  for (const id of ['p1', 'p3', 'p4', 'p5']) assert.match(rules.view(helper, id).screen, /Guest2 to the TT: "/);
  assert.deepEqual(ids(helper), ['stay', 'left', 'right', 'stamp', 'block-left', 'block-right']);
  const blocked = act(helper, { p1: 'left', p2: 'block-left' }).state;
  assert.equal(blocked.people.p1.coach, 1, 'the TT is stopped');
  assert.ok(!ids(blocked).some((id) => id.startsWith('block')), 'not twice in a row');
});

test('words that are not one of the five calls are heard in strangers by nobody', () => {
  for (const [variant, expected] of [['strangers', 1], ['baseline', 0]]) {
    const state = scene({ variant });
    const moves = Object.fromEntries(state.humans.map((id) => [id, { action: 'stay', args: {} }]));
    moves.p2.say = 'It is Guest3!';
    moves.p3.say = 'Not me!';
    const { events } = rules.step(state, moves, makeRng('x'));
    assert.equal(events.filter((e) => e.kind === 'say-dropped').length, expected);
    assert.equal(rules.hear(state, 'p2', moves.p2.say), expected ? null : moves.p2.say);
    assert.equal(rules.hear(state, 'p3', moves.p3.say), moves.p3.say);
  }
});

test('variants of the first pass differ from the baseline only in what the spec says', () => {
  const base = rules.variants.baseline.params;
  const first = VARIANTS.filter((v) => !/^(v2|p-|f-)/.test(v));
  const differences = Object.fromEntries(first.map((v) => [v, Object.fromEntries(
    Object.entries(paramsOf(rules, v)).filter(([key, value]) => key !== 'rules' && JSON.stringify(value) !== JSON.stringify(base[key])),
  )]));
  assert.deepEqual(differences, {
    baseline: {},
    forehead: { ownTicket: false, hiccups: false, pass: false },
    'no-pass': { pass: false },
    strangers: { freeSpeech: false },
    base2: { heroNeedsCheck: true },
    'm-sitout': { sitOut: true },
    'm-blind-tt': { ttBlind: true },
    'm-big-train': { coaches: { 4: 8, 5: 8, 6: 8, 7: 8 }, randomStart: true },
    'm-xray': { xray: true },
    'm-slow-hic': { hicEvery: 2 * base.hicEvery },
  });
  // The same seed deals the same tickets in all of them.
  const dealt = (v) => rules.secrets(rules.setup({ players: seatsOf(4), seed: 3, params: paramsOf(rules, v) })).ticketless;
  for (const v of VARIANTS) assert.deepEqual(dealt(v), dealt('baseline'));
});

test('a caught rider of m-sitout can only stay, for all ten steps', () => {
  let state = act(scene({ variant: 'm-sitout' }), { p1: 'check:Guest2' }).state;
  while (state.phase === 'play') {
    assert.deepEqual(rules.view(state, 'p2').actions.map((a) => a.id), ['stay']);
    state = act(state, {}).state;
  }
  assert.equal(state.step, 10);
});

test('a blind TT gets no hiccups, flashes or tips; an x-ray TT gets everything', () => {
  fuzz({ variant: 'm-blind-tt', players: 4, seed: 5, onState(state) {
    if (state.phase === 'play') assert.doesNotMatch(rules.view(state, state.tts[0]).screen, /HIC!|next door, in|A tip|plan flashes/);
  } });
  assert.match(rules.view(scene({ variant: 'm-xray' }), 'p1').screen, /No ticket: Guest2 in the/);
});

test('the cap passes on, a lone human rides first and then hunts', () => {
  const caps = (players) => {
    const seen = [];
    fuzz({ variant: 'baseline', players, seed: 2, onState: (s) => { [seen[s.round - 1]] = s.tts; } });
    return seen;
  };
  assert.deepEqual(caps(3), ['p1', 'p2']);
  assert.deepEqual(caps(1), ['sim-tt', 'p1']);
});

test('between rounds there is a summary with one action, also for who does not answer', () => {
  const seats = seatsOf(2).map((s) => ({ ...s, kind: 'player' }));
  const game = createGame({ rules, seed: 1, seats });
  let summaries = 0;
  while (!game.over) {
    if (game.viewOf('p1').actions[0].id === 'ok') {
      summaries += 1;
      assert.match(game.viewOf('p2').screen, /ROUND 1 IS OVER/);
    }
    game.play();
  }
  assert.equal(summaries, 1);
});

test('the intents about the diary pass when there is none', () => {
  const end = playBotGame({ rules, variant: 'baseline', seed: 1, players: 3, policy: 'watcher+sly' }).at(-1);
  assert.equal(end.intents.length, 9);
  for (const n of [5, 6, 7]) assert.equal(end.intents[n].pass, true);
  assert.ok(!end.intents.some((i) => i.detail.startsWith('the check itself failed')));
});

test('the variants of v2 differ from v2 only in the same things', () => {
  const v2 = paramsOf(rules, 'v2');
  const changes = (v) => Object.fromEntries(Object.entries(paramsOf(rules, v)).filter(([key, value]) => key !== 'rules' && JSON.stringify(value) !== JSON.stringify(v2[key])));
  assert.deepEqual(Object.fromEntries(VARIANTS.filter((v) => v.startsWith('v2-')).map((v) => [v, changes(v)])), {
    'v2-pass': { passes: 1 },
    'v2-forehead': { ownTicket: false, hiccups: false },
    'v2-strangers': { freeSpeech: false },
    'v2-m-sitout': { sitOut: true },
    'v2-m-blind-tt': { ttBlind: true },
    'v2-m-big-train': { coaches: { 4: 8, 5: 8, 6: 8, 7: 8 }, randomStart: true },
    'v2-m-xray': { xray: true },
    'v2-m-slow-hic': { hicP: v2.hicP / 2 },
    'v2-m-wait': { tunnels: true },
    'v2-m-cryptic': { cryptic: true },
    'v2-pass2': { passes: 1, passSign: true },
    'v2-m3-jolt': { jolt: 0.5 },
    'v2-m3-idle': { holdersSit: true, fakes: 0 },
    'v2-m3-hopeless': { hicP: 1, stampsToSafe: 0, bolts: false, checks: { 4: 8, 5: 8, 6: 9, 7: 9 } },
    'v2-m3-sealed': { sealed: true },
    'v2-m3-fine': { startChillar: 20, loseAll: true },
    'v2-m3-options': { designs: true, excuses: 12 },
  });
});

test('random hiccups: the share is hicP, never before step 1, and nobody is told ahead', () => {
  let chances = 0;
  let heard = 0;
  for (let seed = 1; seed <= 200; seed++) {
    let last = null;
    fuzz({ variant: 'v2', players: 4, seed, onState(state) {
      if (state.phase === 'play') {
        for (const id of state.humans) assert.doesNotMatch(rules.view(state, id).screen, /Hiccup next step/);
      }
      if (last?.phase === 'play' && state.round === last.round) {
        const hics = state.recent.filter((text) => text.endsWith(' hiccuped.'));
        if (last.step === 0) assert.equal(hics.length, 0);
        else {
          heard += hics.length;
          chances += ridersOf(last).filter((p) => !p.ticket && !p.caught && !state.people[p.id].caught && !state.people[p.id].ticket).length;
        }
      }
      last = state;
    } });
  }
  assert.ok(Math.abs(heard / chances - 0.6) < 0.03, `${heard} of ${chances}`);
});

test('a limited fake is counted down, shown, and then gone', () => {
  const ids = (state) => rules.view(state, 'p4').actions.map((a) => a.id);
  const before = scene({ variant: 'v2' });
  assert.match(rules.view(before, 'p4').screen, /Fake hiccups left: 1/);
  assert.doesNotMatch(rules.view(before, 'p2').screen, /Fake hiccups left/);
  const { state } = act(before, { p4: 'hic-stay' });
  assert.match(rules.view(state, 'p4').screen, /Fake hiccups left: 0/);
  assert.ok(!ids(state).some((id) => id.startsWith('hic-')));
  assert.match(rules.view(state, 'p1').screen, /Guest4 \(1 hiccup\)/, 'the TT keeps count');
});

test('the whistle holds walkers, not bolters, and everybody hears it', () => {
  const { state } = act(scene({ variant: 'v2' }), { p1: 'whistle', p2: 'left', p3: 'bolt-left', p4: 'hic-right' });
  assert.deepEqual(['p2', 'p3', 'p4'].map((id) => state.people[id].coach), [1, 0, 1]);
  assert.equal(state.people.p1.whistlesLeft, state.params.whistle - 1);
  for (const id of state.humans) assert.match(rules.view(state, id).screen, /SEETI! Guest1 blows the whistle in the/);
  // Somebody in another coach walks as usual.
  const far = act(scene({ variant: 'v2', setup: (s) => { s.people.p2.coach = 0; } }), { p1: 'whistle', p2: 'right' }).state;
  assert.equal(far.people.p2.coach, 1);
});

test('one pass per round in v2-pass, none in v2, HERO only for a rescue', () => {
  const offers = (state) => rules.view(state, 'p4').actions.some((a) => a.id === 'pass');
  assert.ok(!offers(scene({ variant: 'v2' })));
  const { state } = act(scene({ variant: 'v2-pass' }), { p4: 'pass:Guest2' });
  assert.equal(state.people.p4.passesMade, 1);
  state.people.p4.ticket = true;
  assert.ok(!offers(state), 'not a second time');
});

test('two TTs share the checks, see each other, and do not waste a check on the same rider', () => {
  const state = rules.setup({ players: seatsOf(6), seed: 1, params: { ...paramsOf(rules, 'v2'), tts: 2 } });
  assert.deepEqual(state.tts, ['p1', 'p2']);
  assert.deepEqual(state.tts.map((id) => state.people[id].checksLeft), [1, 1]);
  assert.match(rules.view(state, 'p1').screen, /YOU \(TT Guest2\)/);
  state.step = 2;
  const prey = ridersOf(state).find((p) => !p.ticket);
  const moves = Object.fromEntries(state.humans.map((id) => [id, { action: 'stay', args: {} }]));
  for (const id of state.tts) moves[id] = { action: 'check', args: { name: prey.name } };
  const after = rules.step(state, moves, makeRng('x')).state;
  assert.ok(after.people[prey.id].caught);
  assert.deepEqual(state.tts.map((id) => after.people[id].checksLeft), [0, 1]);
  assert.deepEqual(rules.setup({ players: seatsOf(5), seed: 1, params: { ...paramsOf(rules, 'v2'), tts: 2 } }).tts, ['p1']);
});

test('spectate has the agreed shape and shows every secret, in every phase', () => {
  for (const variant of ['baseline', 'v2', 'v2-forehead', 'm-big-train']) {
    fuzz({ variant, players: 2, seed: 4, onState(state) {
      const seen = rules.spectate(state);
      assert.deepEqual(Object.keys(seen), ['title', 'clock', 'places', 'people', 'lines']);
      const places = seen.places.map((p) => p.id);
      for (const p of seen.people) {
        assert.deepEqual(Object.keys(p), ['name', 'place', 'role', 'badges', 'kind']);
        assert.ok(places.includes(p.place) && ['human', 'sim'].includes(p.kind));
      }
      assert.deepEqual(seen.people.filter((p) => p.role === 'wt').map((p) => p.name).sort(), rules.secrets(state).ticketless.sort());
      assert.ok(seen.lines.every((l) => typeof l === 'string'));
    } });
  }
});

const linesOf = (state, id) => rules.view(state, id).screen.split('\n');

test('every screen of a round has the two role lines, with the numbers of the rules', () => {
  const state = scene({ variant: 'v2' });
  for (const [id, role] of [['p1', 'tt'], ['p2', 'wt'], ['p4', 'pakka']]) {
    const text = roleText(role, state.params, state.people[id]);
    assert.equal(text.length, 2);
    for (const line of text) assert.ok(linesOf(state, id).includes(line), line);
  }
  assert.match(rules.view(state, 'p4').screen, /every rider gets \+10\. Help with your ONE fake hiccup/);
  assert.match(rules.view(state, 'p2').screen, /collect 3 stamps in different coaches/);
  assert.match(rules.view(state, 'p1').screen, /You have 2 checks; a wrong one is wasted/);
});

test('the first line of a round says who you are now', () => {
  const state = rules.setup({ players: seatsOf(5), seed: 1, params: paramsOf(rules, 'v2') });
  assert.match(linesOf(state, 'p1')[0], /^The first round\. YOU are the TT/);
  const next = rules.step({ ...state, phase: 'summary' }, {}, makeRng('x')).state;
  for (const id of next.humans) {
    const expected = next.tts.includes(id) ? 'YOU are the TT' : next.people[id].ticket ? 'you have a ticket' : 'you have NO ticket';
    assert.ok(linesOf(next, id)[0].startsWith(`New round. This time ${expected}`), linesOf(next, id)[0]);
  }
});

test('the caught are told why, and a stamped coach is explained', () => {
  const state = act(scene({ variant: 'v2' }), { p1: 'check:Guest2', p4: 'stamp' }).state;
  assert.match(linesOf(state, 'p2')[0], /The TT checked you and you had no ticket\./);
  assert.match(rules.view(state, 'p4').screen, /Stamped here already\. Next stamp: another coach\./);
  assert.doesNotMatch(rules.view(state, 'p3').screen, /Stamped here already/);
});

test('who looked away is told what happened meanwhile', () => {
  const state = scene({ variant: 'v2' });
  const moves = Object.fromEntries(state.humans.map((id) => [id, { action: 'stay', args: {} }]));
  moves.p1 = { action: 'whistle', args: {} };
  moves.p4.away = true;
  const { state: after } = rules.step(state, moves, makeRng('x'));
  assert.match(linesOf(after, 'p4')[0], /^While you looked away: SEETI!/);
  assert.match(linesOf(after, 'p5')[0], /^SEETI!/);
});

test('team bonus for every rider but the informer; the TT is paid for a clean sweep', () => {
  const last = (state) => { state.people.p1.checksLeft = 1; };
  const tipped = act(scene({ variant: 'v2', setup: last }), { p4: 'tip:Guest2' }).state;
  const { state } = act(tipped, { p1: 'check:Guest2' }); // Guest3 gets away
  assert.deepEqual(state.humans.map((id) => state.people[id].awards.team?.points ?? 0), [0, 10, 10, 0, 10]);
  assert.equal(state.people.p4.chillar, 5);
  assert.equal(state.people.p1.chillar, 10);
  const text = rules.view(state, 'p5').screen;
  assert.match(text, /The TT has no checks left\./);
  assert.match(text, /Guest4 sold out Guest2 with a secret tip \(Informer\)/);
  assert.match(text, /Guest4 \+5: samosa for a tip \(\+5\)/);

  const one = act(scene({ variant: 'v2' }), { p1: 'check:Guest2' }).state;
  const both = act(one, { p1: 'check:Guest3', p2: 'excuse-1' }).state;
  assert.equal(both.people.p1.chillar, 25);
  assert.match(rules.view(both, 'p1').screen, /Both ticketless riders were caught\./);
  assert.match(rules.view(both, 'p1').screen, /Guest1 \+25: two catches \(\+20\), caught every ticketless rider \(\+5\)/);
  assert.ok(both.humans.every((id) => !both.people[id].awards.team));
});

test('the parts of the chillar add up, and hints name only what can be done now', () => {
  for (const variant of ['baseline', 'v2', 'v2-pass', 'v2-forehead']) {
    for (let seed = 0; seed < 30; seed++) {
      fuzz({ variant, players: 1 + (seed % 8), seed, onState(state) {
        for (const id of state.humans) {
          const me = state.people[id];
          if (state.phase !== 'play') {
            assert.equal(Object.values(me.awards).reduce((sum, a) => sum + a.points, 0), me.chillar);
          } else if (me.hint) {
            const ids = rules.view(state, id).actions.map((a) => a.id).join(' ');
            for (const [word, action] of [['Whistle =', 'whistle'], ['olt', 'bolt-'], ['Pass', 'pass'], ['fake.', 'hic-'], ['stamp, the', 'stamp'], ['block', 'block-']]) {
              if (me.hint.includes(word)) assert.ok(ids.includes(action), `${me.hint} / ${ids}`);
            }
          }
        }
      } });
    }
  }
});

// ---------- two rules in one game ----------

const PAIRS = VARIANTS.filter((v) => v.startsWith('p-'));

test('the pairs: v2 against each other rule set, in both orders', () => {
  assert.equal(PAIRS.length, 27);
  for (const name of PAIRS) {
    const { mutant, params } = rules.variants[name];
    assert.equal(params.sameTT, true);
    assert.equal(params.sameTickets, true);
    assert.equal(params.rounds.length, 2);
    assert.equal(mutant, params.rounds.some((r) => rules.variants[r].mutant));
    if (name.endsWith('-1')) assert.deepEqual([...params.rounds].reverse(), rules.variants[name.replace(/1$/, '2')].params.rounds);
  }
});

test('a pair plays each round under its own rules, with the same TT and the same tickets', () => {
  for (const variant of PAIRS) {
    for (let seed = 0; seed < 12; seed++) {
      const players = 1 + (seed % 8);
      const caps = [];
      const deals = [];
      fuzz({ variant, players, seed, onState(state) {
        const own = rules.variants[variant].params.rounds[state.round - 1];
        const { rounds, sameTT, sameTickets, ...now } = state.params;
        const { rounds: _, sameTT: __, sameTickets: ___, ...expected } = paramsOf(rules, own);
        assert.deepEqual(now, expected);
        assert.equal(rules.tags(state).rules, own);
        caps.push(String(state.tts));
        if (state.phase !== 'play') return;
        if (state.step === 0) deals.push(String(state.slots.map((s) => s.dealtTo).sort()));
        const dark = own === 'v2-m-wait' && state.step % 2 === 1;
        for (const id of state.humans) {
          const { screen, actions } = rules.view(state, id);
          const me = state.people[id];
          assert.equal(actions.some((a) => a.id === 'wait'), dark);
          assert.equal(/Tunnel\. The lights are out\. Nobody can do anything\./.test(screen), dark);
          if (dark) assert.equal(actions.length, 1);
          if (own === 'v2-m-sitout' && me.caught) assert.deepEqual(actions.map((a) => a.id), ['stay']);
          if (own !== 'v2-m-sitout' && !dark) assert.ok(actions.length > 1);
          assert.equal(/^Round \d\.$/m.test(screen), own === 'v2-m-cryptic');
          assert.doesNotMatch(screen, /mutant|variant|rules/i);
        }
      } });
      assert.equal(new Set(caps).size, 1);
      assert.equal(deals.length, 2);
      assert.equal(deals[0], deals[1], variant);
    }
  }
});

test('a tunnel step changes nothing but the time, and what happened before it is told', () => {
  let state = act(scene({ variant: 'v2-m-wait', step: 2 }), { p1: 'check:Guest2', p4: 'stamp' }).state;
  assert.match(rules.view(state, 'p2').screen, /The TT checked you and you had no ticket/);
  assert.match(rules.view(state, 'p1').screen, /plan flashes/);
  const before = structuredClone(state);
  const { state: after, events } = act(state, { p1: 'wait', p2: 'wait', p3: 'wait', p4: 'wait', p5: 'wait' });
  assert.deepEqual(events, []);
  assert.equal(after.step, 4);
  for (const p of Object.values(after.people)) {
    const was = before.people[p.id];
    for (const key of ['coach', 'chillar', 'checksLeft', 'ticket', 'caught', 'notes', 'fakesLeft']) assert.deepEqual(p[key], was[key], key);
  }
  assert.doesNotMatch(rules.view(after, 'p1').screen, /plan flashes|HIC|CAUGHT/);
  assert.ok(rules.view(after, 'p2').actions[0].id.startsWith('excuse-'));
});

test('cryptic: no role line, no hint, no words; codes are stable; same game as v2', () => {
  const labels = new Map();
  for (let seed = 0; seed < 60; seed++) {
    fuzz({ variant: 'v2-m-cryptic', players: 1 + (seed % 8), seed, onState(state) {
      for (const id of state.humans) {
        const { screen, actions } = rules.view(state, id);
        assert.doesNotMatch(screen, /ticket|hiccup|hint:|catch|caught|stamp|chillar|checks|whistle|team|left/i);
        for (const role of ['tt', 'wt', 'pakka', 'caught']) {
          for (const line of roleText(role, state.params, state.people[id])) assert.ok(!screen.includes(line));
        }
        for (const a of actions) {
          assert.match(a.label, /^A\d+$/);
          assert.equal(labels.get(a.id) ?? a.label, a.label);
          labels.set(a.id, a.label);
        }
      }
    } });
  }
  assert.equal(new Set(labels.values()).size, labels.size);
  const moves = (variant) => playBotGame({ rules, variant, seed: 4, players: 5, policy: 'watcher2+sly2' }).filter((e) => e.type === 'move').map((e) => [e.action, e.args]);
  assert.deepEqual(moves('v2-m-cryptic'), moves('v2'));
});

test('cryptic: a real and a faked hiccup have the same code', () => {
  const fake = act(scene({ variant: 'v2-m-cryptic', bare: ['p2'], more: { hicP: 0 } }), { p4: 'hic-stay' }).state;
  const real = act(scene({ variant: 'v2-m-cryptic', bare: ['p4'], more: { hicP: 1 }, setup: (s) => { s.people.p4.nextHic = 1; } }), {}).state;
  const line = (state) => linesOf(state, 'p1').find((l) => l.startsWith('E'));
  assert.match(line(real), /^E\d+: Guest4$/);
  assert.equal(line(fake), line(real));
  assert.deepEqual(linesOf(fake, 'p1'), linesOf(real, 'p1'));
});

test('the x-ray TT reads every rider without a ticket, in plain words', () => {
  for (const variant of ['v2-m-xray', 'p-xray-1', 'p-xray-2']) {
    fuzz({ variant, players: 5, seed: 3, onState(state) {
      if (!state.params.xray || state.phase !== 'play') return;
      const line = rules.view(state, state.tts[0]).screen.match(/No ticket: (.*)\./)[1];
      for (const name of rules.secrets(state).ticketless) assert.ok(line.includes(`${name} in the`) || line.includes(`${name} (sim) in the`), line);
    } });
  }
});

test('without sameTickets the second round is dealt afresh', () => {
  let fresh = 0;
  for (let seed = 0; seed < 30; seed++) {
    const deals = {};
    fuzz({ variant: 'p-same', players: 5, seed, more: { sameTickets: false }, onState: (s) => { deals[s.round] ??= String(s.slots.map((x) => x.dealtTo).sort()); } });
    fresh += deals[1] !== deals[2];
  }
  assert.ok(fresh > 15, `${fresh}`);
});

test('nobody is told that the tickets are the same again', () => {
  for (const variant of PAIRS) {
    let state = rules.setup({ players: seatsOf(5), seed: 1, params: paramsOf(rules, variant) });
    state = rules.step({ ...state, phase: 'summary' }, {}, makeRng('x')).state;
    for (const id of state.humans) assert.doesNotMatch(rules.view(state, id).screen, /same ticket|ticket again|as before/i);
  }
});

// ---------- the faults with a source ----------

const FAULTS = VARIANTS.filter((v) => v.startsWith('v2-m3-'));

test('six faults, each with a seat; two are subtle', () => {
  assert.equal(FAULTS.length, 6);
  assert.equal(FAULTS.filter((v) => rules.variants[v].subtle).length, 2);
  assert.equal(new Set(FAULTS.map((v) => rules.variants[v].seat)).size, 6);
  for (const v of FAULTS) {
    for (const order of [1, 2]) {
      const { seat, subtle } = rules.variants[`p-${v.slice(3)}-${order}`];
      assert.deepEqual({ seat, subtle }, { seat: rules.variants[v].seat, subtle: rules.variants[v].subtle });
    }
  }
});

test('jolt: half of the moves are lost, and who loses one is told', () => {
  let lost = 0;
  let moves = 0;
  for (let seed = 0; seed < 60; seed++) {
    const state = scene({ variant: 'v2-m3-jolt' });
    const wanted = Object.fromEntries(state.humans.map((id) => [id, { action: 'stamp', args: {} }]));
    wanted.p1 = { action: 'check', args: { name: 'Guest4' } };
    const { state: after } = rules.step(state, wanted, makeRng(seed));
    for (const id of state.humans) {
      const thrown = /You are thrown into the .*, and the move you chose is lost/.test(rules.view(after, id).screen);
      moves += 1;
      lost += thrown;
      assert.equal(after.people[id].coach !== 1, thrown);
      if (id === 'p1') assert.equal(after.people.p1.checksLeft, thrown ? 2 : 1);
      else assert.equal(after.people[id].lastStamp === null, thrown);
    }
  }
  assert.ok(Math.abs(lost / moves - 0.5) < 0.08, `${lost / moves}`);
});

test('idle: ticket holders can only walk; the others play on', () => {
  fuzz({ variant: 'v2-m3-idle', players: 6, seed: 2, onState(state) {
    if (state.phase !== 'play') return;
    for (const id of state.humans.filter((h) => !state.tts.includes(h) && !state.people[h].caught)) {
      const ids = rules.view(state, id).actions.map((a) => a.id);
      if (state.people[id].ticket) assert.ok(ids.every((a) => ['stay', 'left', 'right'].includes(a)), `${ids}`);
      else assert.ok(ids.includes('tip') || state.people[id].tipped);
    }
  } });
});

test('hopeless: no stamp saves, nobody bolts, the hiccup comes in every step', () => {
  const start = scene({ variant: 'v2-m3-hopeless', setup: (s) => { for (const id of ['p2', 'p3']) Object.assign(s.people[id], { nextHic: 1, stamps: [0, 2], lastStamp: 0 }); } });
  const { state, events } = act(start, { p2: 'stamp', p3: 'stamp' });
  assert.equal(events.filter((e) => e.kind === 'hiccup').length, 2);
  assert.equal(state.people.p2.ticket, false);
  assert.ok(!rules.view(state, 'p2').actions.some((a) => a.id.startsWith('bolt-')));
  assert.match(rules.view(state, 'p2').screen, /You hiccup by yourself, in every step after the first/);
});

test('sealed: a catch and a wrong check look the same to everybody until the round ends', () => {
  const after = (bare) => act(scene({ variant: 'v2-m3-sealed', bare }), { p1: 'check:Guest2' }).state;
  const [caught, valid] = [after(['p2', 'p3']), after(['p3', 'p4'])];
  assert.deepEqual(linesOf(caught, 'p1'), linesOf(valid, 'p1'));
  assert.deepEqual(rules.view(caught, 'p1').actions, rules.view(valid, 'p1').actions);
  assert.equal(caught.people.p2.caught, false);
  assert.ok(!rules.view(caught, 'p1').actions.find((a) => a.id === 'check').args.name.includes('Guest2'));
  const end = act(caught, { p1: 'check:Guest4' }).state;
  assert.notEqual(end.phase, 'play');
  assert.equal(end.people.p1.chillar, 8);
  assert.match(rules.view(end, 'p1').screen, /Guest2 \(was caught by Guest1\)/);
});

test('fine: the caught lose what they had in this round, and only that', () => {
  const state = act(scene({ variant: 'v2-m3-fine', setup: (s) => { s.people.p2.total = 7; } }), { p2: 'stamp' }).state;
  assert.equal(state.people.p2.chillar, 22);
  const after = act(state, { p1: 'check:Guest2' }).state;
  assert.equal(after.people.p2.chillar, 0);
  assert.match(linesOf(after, 'p2')[0], /You lose your 22 chillar of this round/);
  assert.match(rules.view(after, 'p2').screen, /You have 7 chillar/);
});

test('options: 24 designs for a stamp and 12 excuses, all worth the same', () => {
  const state = scene({ variant: 'v2-m3-options' });
  const { design } = rules.view(state, 'p4').actions.find((a) => a.id === 'stamp').args;
  assert.equal(new Set(design).size, 24);
  assert.deepEqual(rules.view(state, 'p4').actions.find((a) => a.id === 'hic-stamp').args, { design });
  const moves = Object.fromEntries(state.humans.map((id) => [id, { action: 'stay', args: {} }]));
  moves.p4 = { action: 'stamp', args: { design: design[5] } };
  moves.p1 = { action: 'check', args: { name: 'Guest2' } };
  const { state: after } = rules.step(state, moves, makeRng('x'));
  assert.match(rules.view(after, 'p4').screen, new RegExp(`You stamped a ${design[5]}`));
  assert.equal(after.people.p4.chillar, 2);
  assert.equal(rules.view(after, 'p2').actions.length, 12);
  const chosen = act(after, { p2: 'excuse-12' }).state;
  assert.equal(chosen.excuses.length, 1);
});

test('pass2: the coach and the TT read that a ticket changed hands, not whose', () => {
  const setup = (s) => { s.people.p1.coach = 0; s.people.p5.coach = 2; };
  const sign = /A ticket changed hands in the ([^.]+)\./;
  const { state } = act(scene({ variant: 'v2-pass2', setup }), { p4: 'pass:Guest2' });
  for (const id of ['p1', 'p2', 'p3', 'p4']) assert.equal(rules.view(state, id).screen.match(sign)[1], state.coaches[1]);
  assert.doesNotMatch(rules.view(state, 'p5').screen, sign);
  assert.doesNotMatch(rules.view(state, 'p3').screen, /gave/);
  // Whoever gave it, the TT reads the same.
  const other = act(scene({ variant: 'v2-pass2', setup, bare: ['p4', 'p3'], more: { hicP: 0 } }), { p2: 'pass:Guest4' }).state;
  const quiet = act(scene({ variant: 'v2-pass2', setup, more: { hicP: 0 } }), { p4: 'pass:Guest2' }).state;
  assert.deepEqual(linesOf(other, 'p1'), linesOf(quiet, 'p1'));
  assert.doesNotMatch(rules.view(act(scene({ variant: 'v2-pass', setup }), { p4: 'pass:Guest2' }).state, 'p1').screen, sign);
});
