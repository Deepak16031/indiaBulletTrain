// The whole chain through the real command line. Tests here run one after another.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import * as tag from '../examples/corridor-tag/rules.mjs';
import { startHost } from '../lib/host.mjs';
import { entries, readLog } from '../lib/log.mjs';

const PORT = Number(process.env.PLAYLAB_TEST_PORT ?? 8809);
const root = join(import.meta.dirname, '..');
const temp = mkdtempSync(join(tmpdir(), 'playlab-test-'));
after(() => rmSync(temp, { recursive: true, force: true }));

const DIARY = ['--feel', 'I wonder what comes', '--fun', '3', '--mood', 'curious'];
const SURVEY = ['survey', '--again', 'yes', '--tell-friend', 'no', '--overall', '4', '--best', 'a', '--worst', 'b', '--confusing', 'c'];

let games = 0;

/** Starts a short game and gives a function that runs play.mjs for a player. */
async function open(t, options) {
  const dir = join(temp, `game${++games}`);
  const rules = { ...tag, variants: { ...tag.variants, baseline: { ...tag.variants.baseline, params: { ...tag.variants.baseline.params, steps: 3 } } } };
  const host = await startHost({ rules, players: 2, port: PORT, runsDir: join(dir, 'runs'), waitMs: 20_000, ...options });
  t.after(host.stop);
  const play = (name, ...args) => new Promise((resolve) => {
    execFile(process.execPath, [join(root, 'bin/play.mjs'), ...args, '--name', name, '--dir', dir], (error, stdout, stderr) => {
      resolve({ code: error?.code ?? 0, out: stdout, err: stderr });
    });
  });
  const join_ = (...names) => Promise.all(names.map((name) => play(name, 'join', '--url', host.url)));
  return { host, play, join: join_, log: () => readLog(host.runDir) };
}

test('a full game: diary, speech, survey, done file, exit', async (t) => {
  const { host, play, join, log } = await open(t);
  const [first] = await join('Ana', 'Ben');
  assert.match(first.out, /^\[0:00\]\nYour screen:/);
  assert.match(first.out, /look-away: .*\n {2}quit: /);

  const refused = await play('Ana', 'act', 'search', '--feel', 'I am in', '--fun', '3');
  assert.equal(refused.code, 1);
  assert.match(refused.err, /--mood is required/);
  assert.match((await play('Ana', 'act', 'fly', ...DIARY)).err, /cannot do "fly"/);
  assert.match((await play('Ana', ...SURVEY)).err, /when the game is over/);

  let turns;
  for (let i = 0; i < 3; i++) {
    const actionOf = (name) => (log().find((e) => e.type === 'tags').tags.role[name] === 'tagger' ? 'search' : 'hide');
    turns = await Promise.all([
      play('Ana', 'act', i ? 'look-away' : actionOf('p1'), '--say', 'hello there', ...DIARY),
      play('Ben', 'act', i ? 'look-away' : actionOf('p2'), ...DIARY),
    ]);
    if (i === 0) assert.match(turns[1].out, /Ana says: "hello there"/);
    if (i === 1) assert.match(turns[1].out, /You looked away for a moment/);
    for (const { out } of turns) assert.ok(out.split('\n').length <= 28);
  }
  assert.match(turns[0].out, /The game is over\.\nNow run: play\.mjs survey/);
  assert.match((await play('Ana', ...SURVEY)).out, /Thank you/);
  assert.match((await play('Ana', ...SURVEY)).err, /already answered/);
  assert.ok(!existsSync(`${host.runDir}/done`));
  await play('Ben', ...SURVEY);
  await host.done;
  assert.ok(existsSync(`${host.runDir}/done`));
  assert.equal(entries(log(), 'diary').length, 6);
  assert.equal(entries(log(), 'survey').length, 2);
  assert.match((await play('Ben', 'look')).err, /does not answer/);
});

test('a late player gets the default action, hears about it, and keeps the words', async (t) => {
  const { play, join, log } = await open(t, { waitMs: 1500 });
  await join('Ana', 'Ben');
  const ana = await play('Ana', 'act', 'look-away', ...DIARY);
  assert.match(ana.out, /\[0:10\]/);
  const late = entries(log(), 'move').find((m) => m.by === 'timeout');
  assert.equal(late.action, 'late');
  assert.ok(['stay', 'search'].includes(late.did));
  const ben = await play('Ben', 'act', 'look-away', ...DIARY);
  assert.match(ben.out, /Too late/);
  assert.match(ben.out, /You looked away: no move came from you in time/);
  assert.ok(entries(log(), 'diary').some((d) => d.late && d.step === 0));
});

test('who quits is asked why, and the game goes on without them', async (t) => {
  const { host, play, join, log } = await open(t);
  await join('Ana', 'Ben');
  assert.match((await play('Ben', 'act', 'quit')).err, /--feel is required/);
  const quit = await play('Ben', 'act', 'quit', '--feel', 'I am bored', '--fun', '1', '--mood', 'bored');
  assert.match(quit.out, /You closed the tab\.\nNow run: play\.mjs survey/);
  assert.match((await play('Ben', ...SURVEY)).out, /Thank you/);
  assert.match((await play('Ana', 'act', 'look-away', ...DIARY)).out, /\[0:10\]/);
  assert.match((await play('Ben', 'act', 'look-away', ...DIARY)).err, /closed the tab/);
  await play('Ana', 'act', 'quit', ...DIARY);
  assert.equal(log().find((e) => e.type === 'end').reason, 'everybody left');
  await play('Ana', ...SURVEY);
  await host.done;
});

test('bots fill seats, joining twice keeps the seat, and missing surveys do not hold the server', async (t) => {
  const { host, play, join, log } = await open(t, { players: 3, bots: ['careful', 'random'], surveyMs: 300 });
  await join('Ana');
  assert.match((await play('Ana', 'join', '--url', host.url)).out, /\[0:00\]/);
  assert.match((await play('Zed', 'join', '--url', host.url)).err, /full/);
  for (let i = 0; i < 3; i++) await play('Ana', 'act', 'look-away', ...DIARY);
  await host.done;
  assert.ok(existsSync(`${host.runDir}/done`));
  assert.deepEqual(log()[0].players.map((p) => p.kind), ['player', 'bot', 'bot']);
});

test('roles follow the seed and the names, not the order of arrival', async (t) => {
  const seats = [];
  for (const names of [['Ana', 'Ben'], ['Ben', 'Ana']]) {
    const { host, play, log } = await open(t);
    const first = play(names[0], 'join', '--url', host.url, '--patience', '5');
    await new Promise((resolve) => { setTimeout(resolve, 300); });
    await Promise.all([first, play(names[1], 'join', '--url', host.url)]);
    seats.push(log()[0].players.map((p) => p.name));
    host.stop();
    await host.done;
    await new Promise((resolve) => { setTimeout(resolve, 400); });
  }
  assert.deepEqual(seats[0], seats[1]);
});
