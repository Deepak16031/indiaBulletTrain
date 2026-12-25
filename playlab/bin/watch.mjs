#!/usr/bin/env node
// Replays a finished run in the browser, or lists all runs of a folder.
import { startWatch } from '../lib/watch.mjs';
import { numberOption, parseArgs, runMain, UserError } from '../lib/util.mjs';

runMain(async () => {
  const { words, options } = parseArgs(process.argv.slice(2), { allowed: ['port'], flags: ['all', 'reveal'] });
  if (words.length !== 1) throw new UserError('Usage: watch.mjs <run folder> | --all <runs folder>   [--port 8802] [--reveal]');
  const port = numberOption(options, 'port', 8802, { min: 0, integer: true });
  const { url } = await startWatch({ folder: words[0], all: options.all, reveal: options.reveal, port });
  console.log(`WATCH ${url}\nStop with Ctrl-C.`);
});
