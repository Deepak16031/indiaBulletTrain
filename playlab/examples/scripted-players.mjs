#!/usr/bin/env node
// A smoke test of the whole chain, NOT a feel test: three scripted "players"
// use play.mjs exactly as an AI agent would, and write canned feelings. They
// are bored by construction whenever they can only wait.
//
// Usage: node examples/scripted-players.mjs [--variant baseline] [--port 8801] [--seed 1] [--runs runs]
import { execFile, spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { promisify } from 'node:util';
import { makeRng } from '../lib/index.mjs';
import { parseArgs, runMain } from '../lib/util.mjs';

const root = join(import.meta.dirname, '..');
const run = promisify(execFile);

async function playOne(name, url, dir, rng) {
  const cli = async (...args) => (await run(process.execPath, [join(root, 'bin/play.mjs'), ...args, '--name', name, '--dir', dir])).stdout;
  let screen = await cli('join', '--url', url);
  if (name === 'Ana') console.log(`--- Ana's first screen ---\n${screen}--- end ---`);
  let idle = 0;
  while (!screen.includes('Now run: play.mjs survey')) {
    const actions = [...screen.split('You can:')[1].matchAll(/^ {2}([\w-]+): /gm)].map((m) => m[1]).slice(0, -2);
    idle = actions.length === 1 ? idle + 1 : 0;
    const diary = idle
      ? ['--feel', 'I can only wait and watch.', '--fun', String(Math.max(1, 3 - idle)), '--mood', 'bored', '--wish', 'Do something while I wait']
      : ['--feel', 'I wonder where to go next.', '--fun', '4', '--mood', screen.includes('NEXT DOOR') ? 'tense' : 'curious'];
    screen = await cli('act', idle >= 4 ? 'quit' : rng.pick(actions), ...diary);
  }
  const bored = idle >= 4;
  await cli(
    'survey', '--again', bored ? 'no' : 'yes', '--tell-friend', bored ? 'no' : 'yes', '--overall', bored ? '2' : '4',
    '--best', 'Hearing steps next door', '--worst', bored ? 'Waiting' : 'Nothing', '--confusing', 'Nothing',
  );
}

runMain(async () => {
  const { options } = parseArgs(process.argv.slice(2), { allowed: ['variant', 'port', 'seed', 'runs'] });
  const { variant = 'baseline', port = '8801', seed = '1', runs = 'runs' } = options;
  const server = spawn(process.execPath, [
    join(root, 'bin/lab-serve.mjs'), join(root, 'examples/corridor-tag/rules.mjs'),
    '--players', '3', '--seed', seed, '--variant', variant, '--port', port, '--wait', '20', '--runs', runs,
  ], { stdio: ['ignore', 'pipe', 'inherit'] });
  const exited = new Promise((resolve) => { server.once('exit', resolve); });
  const dir = mkdtempSync(join(tmpdir(), 'playlab-'));
  try {
    const ready = new Promise((resolve) => {
      createInterface({ input: server.stdout }).on('line', (line) => {
        console.log(line);
        if (line.startsWith('READY ')) resolve(line.slice(6));
      });
    });
    const url = await Promise.race([ready, exited]);
    if (typeof url !== 'string') throw new Error('The server did not start');
    await Promise.all(['Ana', 'Ben', 'Cleo'].map((name) => playOne(name, url, dir, makeRng(`${seed}:${name}`))));
    await exited;
  } finally {
    server.kill();
    rmSync(dir, { recursive: true, force: true });
  }
});
