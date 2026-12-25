// The human seat and the spectator page, over HTTP as the pages use it.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, existsSync, writeFileSync, mkdirSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import * as tag from '../examples/corridor-tag/rules.mjs';
import { startHost } from '../lib/host.mjs';
import { entries, readLog } from '../lib/log.mjs';
import { renderReport } from '../lib/report.mjs';
import { startWatch } from '../lib/watch.mjs';

const PORT = Number(process.env.PLAYLAB_TEST_PORT ?? 8809) - 1; // host.test.mjs runs at the same time
const temp = mkdtempSync(join(tmpdir(), 'playlab-people-'));
after(() => rmSync(temp, { recursive: true, force: true }));
const sleep = (ms) => new Promise((done) => { setTimeout(done, ms); });

function call(url, body) {
  return new Promise((resolve, reject) => {
    const sent = request(url, { method: body ? 'POST' : 'GET' }, async (response) => {
      let text = '';
      for await (const chunk of response.setEncoding('utf8')) text += chunk;
      const isJson = response.headers['content-type'].includes('json');
      resolve({ status: response.statusCode, text, json: isJson ? JSON.parse(text) : null });
    });
    sent.on('error', reject);
    sent.end(body && JSON.stringify(body));
  });
}

async function open(t, options = {}) {
  const rules = { ...tag, ...options.rules };
  const host = await startHost({ players: 2, port: PORT, runsDir: join(temp, 'runs'), waitMs: 20_000, ...options, rules });
  t.after(async () => { host.stop(); await sleep(350); });
  const seat = async (name, source) => {
    const { json: { token } } = await call(`${host.url}/join`, { name, source });
    return async (path, body = {}) => (await call(host.url + path, { token, ...body })).json;
  };
  return { host, seat, log: () => readLog(host.runDir) };
}

const FEEL = { fun: 3, mood: 'curious', feel: 'I look around' };
const act = (step, more) => ({ step, action: 'look-away', ...FEEL, ...more });

test('a person needs no words, agents do; response time and source are logged', async (t) => {
  const { host, seat, log } = await open(t);
  assert.match((await call(`${host.url}/`)).text, /<title>playlab<\/title>/);
  const ann = await seat('Ann', 'human');
  assert.deepEqual(await ann('/turn', { hold: 0 }), { waiting: true, started: false, waitingFor: 1 });
  const bob = await seat('Bob');
  const { step } = await ann('/turn');
  assert.match((await bob('/act', act(step, { feel: '' }))).error, /--feel is required/);
  assert.match((await ann('/act', act(step, { fun: undefined }))).error, /--fun is required/);
  assert.deepEqual(await ann('/act', act(step, { feel: '', thinkMs: 4200 })), { quit: false });
  assert.deepEqual(await ann('/turn', { hold: 0 }), { waiting: true, started: true, waitingFor: 1 });
  await bob('/act', act(step, { thinkMs: 5 }));
  assert.deepEqual(log()[0].players.map((p) => p.source), ['human', 'agent']);
  const [first, second] = entries(log(), 'diary');
  assert.deepEqual([first.source, first.thinkMs, first.feel], ['human', 4200, '']);
  assert.deepEqual([second.source, second.thinkMs], ['agent', undefined]);
  assert.match((await bob('/presence', { state: 'hidden' })).error, /Only the page/);
});

test('hiding the page is a look-away that costs no step; a refresh is nothing', async (t) => {
  const { seat, log } = await open(t, { closeMs: 5000 });
  const ann = await seat('Ann', 'human');
  await seat('Bob');
  await ann('/presence', { state: 'closed' });
  await ann('/presence', { state: 'visible' });
  assert.equal(entries(log(), 'away').length, 0);
  await ann('/presence', { state: 'hidden' });
  await sleep(1100);
  assert.deepEqual(await ann('/presence', { state: 'visible' }), { step: 0, over: false });
  const [away] = entries(log(), 'away');
  assert.equal(away.source, 'human');
  assert.ok(away.ms >= 1100 && away.ms < 3000);
  assert.equal(entries(log(), 'move').length, 0);
  assert.match(renderReport([log()]), /Ann +\| - +\| 1 times +\| 1 s/);
});

test('a closed page becomes a quit, an open one does not', async (t) => {
  const { seat, log } = await open(t, { closeMs: 400 });
  const ann = await seat('Ann', 'human');
  const bob = await seat('Bob');
  await bob('/act', act(0));
  for (let i = 0; i < 4; i++) {
    await sleep(150);
    await ann('/presence', { state: 'visible' });
  }
  assert.equal(entries(log(), 'move').length, 0);
  await ann('/presence', { state: 'closed' });
  await bob('/turn');
  const quit = entries(log(), 'move').find((m) => m.action === 'quit');
  assert.deepEqual([quit.player, quit.closed, quit.source], ['p1', true, 'human']);
  assert.match(renderReport([log()]), /### Quit\n\n- 0:00 Ann: closed the page/);
  assert.equal((await ann('/turn')).left, true);
  assert.deepEqual(await ann('/survey', { again: 'no', tellFriend: 'no', overall: 2 }), { ok: true });
});

test('hear can change speech or drop it, and both texts are logged', async (t) => {
  const hear = (state, id, text) => (text === 'secret' ? null : text.toUpperCase());
  const { seat, log } = await open(t, { rules: { hear } });
  const ann = await seat('Ann');
  const bob = await seat('Bob');
  await Promise.all([ann('/act', act(0, { say: 'secret' })), bob('/act', act(0, { action: 'look-away', say: 'hi' }))]);
  const says = entries(log(), 'move').map(({ say, heard }) => ({ say, heard }));
  assert.deepEqual(says, [{ say: 'secret', heard: null }, { say: 'hi', heard: 'HI' }]);
  assert.ok((await ann('/turn')).news.includes('Nobody heard what you said.'));
  const { news } = await bob('/turn');
  assert.ok(!news.join().includes('Nobody heard') && !news.join().includes('secret'));
});

test('the spectator page needs its key and hides the variant', async (t) => {
  const { host, seat } = await open(t, { watch: true, variant: 'sit-out' });
  assert.equal((await call(`${host.url}/watch`)).status, 404);
  assert.equal((await call(`${host.url}/watch/guess`)).status, 404);
  assert.equal((await call(`${host.url}/watch/guess/state`)).status, 404);
  assert.match((await call(host.watchUrl)).text, /playlab: watch/);
  assert.deepEqual((await call(`${host.watchUrl}/state`)).json, { entries: [], next: 0, live: true });

  const ann = await seat('Ann', 'human');
  const bob = await seat('Bob');
  await Promise.all([ann('/act', act(0, { say: 'hello', mood: 'bored' })), bob('/act', act(0))]);
  const { text, json } = (await call(`${host.watchUrl}/state?from=0`));
  assert.doesNotMatch(text, /sit-out|mutant|outSteps/);
  const boards = json.entries.filter((e) => e.type === 'spectate');
  assert.equal(boards.length, 2);
  assert.deepEqual(boards[0].spectate.people.map((p) => p.name), ['Ann', 'Bob']);
  assert.equal(json.entries.find((e) => e.type === 'diary' && e.player === 'p1').valence, 'negative');
  assert.deepEqual((await call(`${host.watchUrl}/state?from=${json.next}`)).json.entries, []);
});

test('without --watch there is no spectator address', async (t) => {
  const { host } = await open(t);
  assert.equal(host.watchUrl, null);
  assert.equal((await call(`${host.url}/watch/undefined`)).status, 404);
});

test('replay of one run, and the index of all', async (t) => {
  const { host, seat } = await open(t, { variant: 'sit-out', surveyMs: 100 });
  const [ann, bob] = [await seat('Ann'), await seat('Bob')];
  for (const player of [ann, bob]) await player('/act', act(0, { action: 'quit' }));
  await host.done;
  await sleep(350);
  assert.ok(existsSync(join(host.runDir, 'done')));
  // A run without `done` and end, just written to, counts as live.
  const running = join(temp, 'runs', 'corridor-tag-29991231235959-abcd');
  mkdirSync(running);
  writeFileSync(join(running, 'log.jsonl'), `${JSON.stringify(readLog(host.runDir)[0])}\n{"type":"scr`);

  const one = await startWatch({ folder: host.runDir, port: PORT });
  const state = (await call(`${one.url}state`)).json;
  assert.equal(state.live, false);
  assert.equal(state.entries.filter((e) => e.type === 'spectate').length, 2);
  assert.equal(state.entries[0].variant, undefined);
  one.stop();
  await sleep(100);

  const all = await startWatch({ folder: join(temp, 'runs'), all: true, port: PORT });
  t.after(all.stop);
  const { text } = await call(all.url);
  assert.ok(text.indexOf('29991231235959') < text.indexOf(host.runDir.split('/').at(-1)), 'newest first');
  assert.equal(text.match(/LIVE/g).length >= 1, true);
  assert.doesNotMatch(text, /sit-out/);
  assert.equal((await call(`${all.url}run/${host.runDir.split('/').at(-1)}/state`)).json.live, false);
  for (const path of ['run/nothing', 'run/..%2F..', 'run/%2e%2e/state']) assert.equal((await call(all.url + path)).status, 404);
  all.stop();
  await sleep(100);
  const revealed = await startWatch({ folder: join(temp, 'runs'), all: true, reveal: true, port: PORT });
  t.after(revealed.stop);
  assert.match((await call(revealed.url)).text, /sit-out/);
});
