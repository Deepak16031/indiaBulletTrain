import assert from 'node:assert/strict';
import { test } from 'node:test';
import { personaFrom } from '../lib/persona.mjs';
import { compareTwins, correlation, renderTwins } from '../lib/twin.mjs';
import { parseRunName } from '../lib/util.mjs';

function makeLog({ name, source, funs, moods, feel = 'I run from the steps', again = true, extra = [], seed = 1 }) {
  const log = [{ type: 'start', rules: 'toy', variant: 'baseline', tick: 10, seed, players: [{ id: 'p1', name, kind: 'player', source }] }];
  funs.forEach((fun, step) => {
    const at = { step, t: step * 10, player: 'p1' };
    log.push({ type: 'screen', ...at, screen: 'x', actions: step % 2 ? [{ id: 'wait' }] : [{ id: 'a' }, { id: 'b' }] });
    log.push({ type: 'diary', ...at, fun, mood: moods[step % moods.length], feel, thinkMs: 3000 });
    log.push({ type: 'move', ...at, action: 'a', by: 'player' });
  });
  log.push(...extra, { type: 'survey', player: 'p1', again, tellFriend: false, overall: 3, best: 'the chase', worst: 'the waiting', confusing: '' });
  return log;
}

const person = makeLog({ name: 'Ann', source: 'human', funs: [3, 2, 4, 1, 3, 2], moods: ['tense', 'bored'], extra: [{ type: 'away', step: 1, t: 10, player: 'p1', ms: 12_000 }] });
const twin = makeLog({ name: 'AnnAI', source: 'agent', funs: [4, 3, 5, 2, 4, 3], moods: ['neutral', 'excited'], again: false });

test('twins: distance, moods, correlation, survey', () => {
  const pair = compareTwins({ log: person, name: 'ann' }, { log: twin, name: 'AnnAI' });
  assert.equal(pair.steps, 6);
  assert.equal(pair.sameMood, 0);
  assert.equal(pair.sameValence, 3); // tense and neutral are both neutral
  assert.ok(Math.abs(pair.funDifference - 1) < 1e-9 && Math.abs(pair.correlation - 1) < 1e-9);
  const text = renderTwins([pair]);
  assert.match(text, /The twin was within 1\.0 of the person on fun, and agreed on the mood's valence in 3 of 6 steps\./);
  assert.match(text, /play again +\| yes +\| no +\| different/);
  assert.match(text, /look-aways +\| 1 +\| 0 +\| -1\.0/);
  assert.match(renderTwins([pair, pair]), /All 2 pairs[\s\S]*same valence in 6 of 12/);
});

test('twins: few steps, flat fun, other seed and unknown names are said', () => {
  const short = makeLog({ name: 'Ann', funs: [3, 2], moods: ['bored'], seed: 2 });
  const pair = compareTwins({ log: person, name: 'Ann' }, { log: short, name: 'Ann' });
  assert.equal(pair.correlation, 'too few');
  assert.match(renderTwins([pair]), /differ in seed/);
  assert.equal(correlation([[1, 2], [1, 3]]), null);
  assert.throws(() => compareTwins({ log: person, name: 'Zoe' }, { log: twin, name: 'AnnAI' }), /There are: Ann/);
});

test('a persona is built from the record and stays under 150 words', () => {
  const text = personaFrom(person, 'Ann');
  assert.match(text, /Your fun went from 1 to 4 of 5/);
  assert.match(text, /when you could only wait, you were mostly bored/);
  assert.match(text, /looked away 1 time: at 0:10 for 12 s/);
  assert.match(text, /The worst thing was "the waiting"/);
  const wordy = personaFrom(makeLog({ name: 'Ann', funs: [1, 2, 3, 4, 5, 1, 2], moods: ['bored', 'tense'], feel: 'word '.repeat(80) }), 'Ann');
  assert.ok(wordy.split(/\s+/).length <= 150);
  assert.match(personaFrom(makeLog({ name: 'Ann', funs: [], moods: ['bored'] }), 'Ann'), /never looked away/);
});

test('run:name splits at the last colon', () => {
  assert.deepEqual(parseRunName('C:/runs/x:Ann'), { run: 'C:/runs/x', name: 'Ann' });
  assert.throws(() => parseRunName('runs/x'), /should look like/);
});
