#!/usr/bin/env node
// Prints a persona for an AI twin, built only from one player's record.
import { readLog } from '../lib/log.mjs';
import { personaFrom } from '../lib/persona.mjs';
import { parseArgs, parseRunName, runMain, UserError } from '../lib/util.mjs';

runMain(async () => {
  const { words } = parseArgs(process.argv.slice(2), {});
  if (words.length !== 1) throw new UserError('Usage: persona-from-run.mjs <run>:<name>');
  const { run, name } = parseRunName(words[0]);
  console.log(personaFrom(readLog(run), name));
});
