#!/usr/bin/env node
// Bots play thousands of games: balance and dead time in seconds.
import { loadRules, checkPlayerCount, variantOf, botOf } from '../lib/rules.mjs';
import { sweep, renderSweep } from '../lib/sweep.mjs';
import { numberOption, parseArgs, runMain, UserError } from '../lib/util.mjs';

const USAGE = 'Usage: sweep.mjs <rules.mjs> [--games 2000] [--players 2,3,4,8] [--variants a,b] [--policy name]';

runMain(async () => {
  const { words, options } = parseArgs(process.argv.slice(2), { allowed: ['games', 'players', 'variants', 'policy'] });
  if (words.length !== 1) throw new UserError(USAGE);
  const rules = await loadRules(words[0]);
  const games = numberOption(options, 'games', 2000, { min: 1, integer: true });
  const players = options.players
    ? options.players.split(',').map(Number)
    : [2, 3, 4, 8].filter((n) => n >= rules.players.min && n <= rules.players.max);
  if (!players.length) players.push(rules.players.min);
  const variants = options.variants?.split(',') ?? Object.keys(rules.variants);
  const policy = options.policy ?? Object.keys(rules.bots)[0];
  players.forEach((n) => checkPlayerCount(rules, n));
  variants.forEach((v) => variantOf(rules, v));
  botOf(rules, policy);

  const started = Date.now();
  const rows = sweep({ rules, games, players, variants, policy });
  const seconds = ((Date.now() - started) / 1000).toFixed(1);
  console.log(`${rules.name}: ${games} games per row, all players are "${policy}" bots, ${seconds} s\n`);
  console.log(renderSweep(rows, rules));
});
