import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compare, renderReport, summarise } from '../lib/report.mjs';

/** A hand-made log: two players, one diary line each per step. */
function makeLog({ variant, mutant = false, fun, mood = 'curious', quitter = false, seed = 1 }) {
  const log = [{
    type: 'start', run: `${variant}-run`, rules: 'toy', tick: 10, variant, mutant, expect: 'something', seed,
    players: [{ id: 'p1', name: 'Ana', kind: 'player' }, { id: 'p2', name: 'Ben', kind: 'player' }],
  }];
  for (let step = 0; step < 3; step++) {
    const t = step * 10;
    log.push({ type: 'tags', step, t, tags: { round: step < 2 ? 1 : 2, role: { p1: 'seeker', p2: 'hider' } } });
    for (const player of ['p1', 'p2']) {
      if (quitter && player === 'p2' && step === 2) continue;
      const action = quitter && player === 'p2' && step === 1 ? 'quit' : 'go';
      log.push({ type: 'screen', step, t, player, screen: 'x', actions: [{ id: 'go' }, { id: 'stay' }], over: false });
      log.push({ type: 'diary', step, t, player, action, feel: `${player} feels ${step}`, fun, mood, wish: step ? undefined : 'to fly' });
      log.push({ type: 'move', step, t, player, action, by: 'player' });
    }
  }
  log.push({ type: 'end', step: 3, t: 30, reason: 'played to the end', result: {}, metrics: {}, intents: [{ id: 'a', text: 'All good', pass: true, detail: 'yes' }] });
  log.push({ type: 'survey', player: 'p1', again: !mutant, tellFriend: false, overall: fun, best: 'the start', worst: 'the end', confusing: 'nothing', nearlyQuit: 'at 0:20' });
  return log;
}

const baseline = makeLog({ variant: 'baseline', fun: 4 });
const dull = makeLog({ variant: 'dull', mutant: true, fun: 2, mood: 'bored', quitter: true });

test('one run: curve, moods, quits with reasons, wishes, intents, survey', () => {
  const text = renderReport([dull]);
  assert.match(text, /bored 5/);
  assert.match(text, /- 0:10 Ben \(bored, fun 2\): p2 feels 1/);
  assert.match(text, /### Quit\n\n- 0:10 Ben: p2 feels 1/);
  assert.match(text, /- 0:00 Ana: to fly/);
  assert.match(text, /PASSED: All good/);
  assert.match(text, /1 of 2 answered\. Play again: 0 yes, 1 no\./);
  assert.match(text, /Nearly quit:\n\n- Ana: at 0:20/);
  assert.doesNotMatch(text, /## Comparison/);
});

test('a mutant rated worse is noticed, one rated alike is not', () => {
  assert.match(renderReport([baseline, dull]), /\*\*dull: noticed\*\* \(fun -2\.0, negative moods \+100 points, quits \+1\.0 per game, 2 of 2/);
  const missed = renderReport([baseline, makeLog({ variant: 'dull', mutant: true, fun: 4 })]);
  assert.match(missed, /\*\*dull: not noticed\*\*/);
  assert.match(missed, /The panel missed a mutant/);
  assert.match(missed, /Small sample: 2 games/);
});

test('an improvement is called better, and no mutant means a warning', () => {
  const better = makeLog({ variant: 'new', fun: 5 });
  assert.equal(compare(summarise([baseline]), summarise([better])).direction, 'better');
  assert.match(renderReport([baseline, better]), /No mutant was played/);
});

test('--by splits by a tag per player or per step', () => {
  assert.match(renderReport([baseline], { by: 'role' }), /role seeker \| role hider/);
  assert.match(renderReport([baseline], { by: 'round' }), /round 1: curious 4\n- round 2: curious 2/);
  assert.match(renderReport([baseline], { by: 'colour' }), /No diary entry has a tag "colour"/);
});

test('an unfinished run and a missing baseline are said plainly', () => {
  const cut = dull.filter((e) => e.type !== 'end');
  assert.match(renderReport([cut]), /UNFINISHED/);
  assert.match(renderReport([dull, dull]), /No baseline run was given/);
});
