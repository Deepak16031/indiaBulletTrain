#!/usr/bin/env node
// How far is an AI twin from its person? Compares two players' records.
import { readLog } from '../lib/log.mjs';
import { compareTwins, renderTwins } from '../lib/twin.mjs';
import { parseArgs, parseRunName, runMain, UserError } from '../lib/util.mjs';

runMain(async () => {
  const { words } = parseArgs(process.argv.slice(2), {});
  if (!words.length || words.length % 2) throw new UserError('Usage: twin.mjs <run>:<person> <run>:<twin>   [more pairs]');
  const sides = words.map(parseRunName).map(({ run, name }) => ({ log: readLog(run), name }));
  const pairs = [];
  for (let i = 0; i < sides.length; i += 2) pairs.push(compareTwins(sides[i], sides[i + 1]));
  process.stdout.write(renderTwins(pairs));
});
