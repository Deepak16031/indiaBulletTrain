#!/usr/bin/env node
// Hosts one game for people, AI agents and bots.
import { loadRules } from '../lib/rules.mjs';
import { startHost } from '../lib/host.mjs';
import { numberOption, parseArgs, runMain, UserError } from '../lib/util.mjs';

const USAGE = `Usage: lab-serve.mjs <rules.mjs> --players N [--seed S] [--variant V] [--port P]
  [--bots k:policy]   k of the N seats are bots (may be repeated)
  [--wait 90]         seconds a step waits for a player (180 when a person has joined)
  [--join-wait 600]   seconds to wait for all players to join
  [--runs runs]       folder for the logs
  [--lan]             let phones on the same network join
  [--watch]           print the secret address of the spectator page`;

runMain(async () => {
  const { words, options } = parseArgs(process.argv.slice(2), {
    allowed: ['players', 'seed', 'variant', 'port', 'wait', 'join-wait', 'runs'], lists: ['bots'], flags: ['lan', 'watch'],
  });
  if (words.length !== 1 || !options.players) throw new UserError(USAGE);
  const bots = options.bots.flatMap((text) => {
    const [, count, policy] = text.match(/^(\d+):(.+)$/) ?? [];
    if (!policy) throw new UserError('--bots looks like 2:careful');
    return Array(Number(count)).fill(policy);
  });
  const host = await startHost({
    rules: await loadRules(words[0]),
    players: numberOption(options, 'players', undefined, { min: 1, integer: true }),
    bots,
    seed: options.seed ?? '1',
    variant: options.variant,
    port: numberOption(options, 'port', 8801, { min: 0, integer: true }),
    waitMs: options.wait && 1000 * numberOption(options, 'wait', undefined, { min: 0.05 }),
    joinMs: 1000 * numberOption(options, 'join-wait', 600, { min: 1 }),
    runsDir: options.runs,
    lan: options.lan,
    watch: options.watch,
  });
  console.log(`READY ${host.url}`);
  if (host.watchUrl) console.log(`WATCH ${host.watchUrl}`);
  if (host.lanUrl) console.log(`LAN ${host.lanUrl}\nWarning: anybody on this network can join while this runs.`);
  console.log(`Log: ${host.runDir}/log.jsonl`);
  for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, host.stop);
  const { stopped } = await host.done;
  console.log(stopped ? 'Stopped early.' : `Done. Now run: report.mjs ${host.runDir}`);
});
