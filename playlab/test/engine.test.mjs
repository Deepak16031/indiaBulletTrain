import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as tag from '../examples/corridor-tag/rules.mjs';
import { createGame, playBotGame } from '../lib/engine.mjs';
import { readDiary, readMove, readSurvey } from '../lib/diary.mjs';
import { deadTime, entries, evenness, tagAt } from '../lib/log.mjs';
import { makeRng } from '../lib/rng.mjs';
import { checkRules } from '../lib/rules.mjs';
import { renderSweep, sweep } from '../lib/sweep.mjs';

const botSeats = (n, policy = 'careful') => Array.from({ length: n }, (_, i) => ({ id: `p${i + 1}`, name: `N${i + 1}`, kind: 'bot', policy }));

function deepFreeze(value) {
  if (value && typeof value === 'object') Object.values(Object.freeze(value)).forEach(deepFreeze);
  return value;
}

test('the same seed gives the same game, another seed another one', () => {
  for (const variant of Object.keys(tag.variants)) {
    const play = (seed) => JSON.stringify(playBotGame({ rules: tag, variant, seed, players: 4, policy: 'random' }));
    assert.equal(play(7), play(7));
    assert.notEqual(play(7).replace('"seed":7', ''), play(8).replace('"seed":8', ''));
  }
});

test('step does not change the state it is given', () => {
  const people = [{ id: 'p1', name: 'A' }, { id: 'p2', name: 'B' }];
  const state = deepFreeze(tag.setup({ players: people, seed: 1, params: tag.variants.baseline.params }));
  const moves = { p1: { action: 'right' }, p2: { action: 'right' } };
  assert.deepEqual(tag.step(state, moves, makeRng(1)), tag.step(state, moves, makeRng(1)));
});

test('no screen shows the name of a mutant or that it is one', () => {
  for (const variant of ['sit-out', 'slow-tagger']) {
    for (const { screen } of entries(playBotGame({ rules: tag, variant, seed: 2, players: 4, policy: 'careful' }), 'screen')) {
      assert.doesNotMatch(screen, /sit-out|slow-tagger|mutant|variant|baseline/i);
    }
  }
});

test('events belong to the time after the move, and tags are per step', () => {
  const log = playBotGame({ rules: tag, variant: 'baseline', seed: 3, players: 3, policy: 'careful' });
  assert.ok(entries(log, 'event').every((e) => e.t === e.step * tag.tick && e.step >= 1));
  const roles = ['p1', 'p2', 'p3'].map((id) => tagAt(log, 'role', 0, id)).sort();
  assert.deepEqual(roles, ['runner', 'runner', 'tagger']);
  assert.equal(tagAt(log, 'nothing', 0, 'p1'), undefined);
});

test('dead time counts single-action screens and their longest stretch', () => {
  const screen = (step, count) => ({ type: 'screen', step, player: 'p1', actions: Array(count).fill({}) });
  const log = [
    { type: 'start', tick: 10, players: [{ id: 'p1' }] },
    ...[1, 1, 2, 1, 0].map((count, step) => screen(step, count)),
    { type: 'end', step: 4 },
  ];
  assert.deepEqual(deadTime(log).p1, { steps: 4, dead: 3, longest: 20, current: 10 });
});

test('evenness runs from 0 to 1', () => {
  assert.equal(evenness([3, 3, 3]), 1);
  assert.ok(Math.abs(evenness([6, 0, 0])) < 1e-9);
  assert.equal(evenness([0, 0]), null);
});

test('a diary needs feel, fun and mood', () => {
  const good = { feel: 'I like it', fun: '4', mood: 'curious' };
  assert.deepEqual(readDiary(good).diary, { feel: 'I like it', fun: 4, mood: 'curious' });
  for (const bad of [{ feel: ' ' }, { fun: undefined }, { fun: '6' }, { fun: '3.5' }, { mood: 'happy' }]) {
    assert.ok(readDiary({ ...good, ...bad }).error, JSON.stringify(bad));
  }
});

test('a survey needs all but nearly-quit', () => {
  const good = { again: 'yes', tellFriend: 'no', overall: '4', best: 'a', worst: 'b', confusing: 'c' };
  assert.equal(readSurvey(good).survey.tellFriend, false);
  for (const key of Object.keys(good)) assert.ok(readSurvey({ ...good, [key]: undefined }).error, key);
});

test('a move must be on the screen, with the right arguments', () => {
  const actions = [{ id: 'rattle', label: '', args: { room: ['1', '2'] } }];
  assert.ok(readMove({ action: 'rattle', args: { room: '2' } }, actions).move);
  assert.match(readMove({ action: 'fly' }, actions).error, /You can: rattle, look-away, quit/);
  assert.match(readMove({ action: 'rattle' }, actions).error, /needs --arg room/);
  assert.match(readMove({ action: 'rattle', args: { room: '9' } }, actions).error, /one of 1, 2/);
  assert.match(readMove({ action: 'quit', args: { room: '1' } }, actions).error, /takes no/);
});

test('incomplete rules are refused with a list of what is missing', () => {
  assert.throws(() => checkRules({ name: 'x', tick: 0 }), /tick must be[\s\S]*setup must be[\s\S]*baseline/);
});

test('a game may not take the name of a lab action', () => {
  const clash = { ...tag, view: () => ({ screen: '', actions: [{ id: 'quit' }], over: false }) };
  assert.throws(() => createGame({ rules: clash, seats: botSeats(2) }), /action of the lab/);
});

test('the sweep shows what the mutants break', () => {
  const variants = ['baseline', 'rattle', 'sit-out', 'slow-tagger'];
  const rows = sweep({ rules: tag, games: 60, players: [4], variants, policy: 'careful' });
  const [baseline, rattle, sitOut, slow] = rows;
  assert.ok(sitOut.metrics['dead time %'] > 1.5 * baseline.metrics['dead time %']);
  assert.equal(rattle.metrics['dead time %'], 0);
  assert.ok(slow.metrics['first catch s'] > baseline.metrics['first catch s']);
  assert.ok(sitOut.intents['short-waits'] < baseline.intents['short-waits']);
  assert.equal(baseline.intents.thrill, null);
  assert.match(renderSweep(rows, tag), /\| sit-out \(mutant\) +\| 4 /);
});
