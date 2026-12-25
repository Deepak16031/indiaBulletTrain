#!/usr/bin/env node
// Markdown report of one run, or of several with a comparison.
import { readLog } from '../lib/log.mjs';
import { renderReport } from '../lib/report.mjs';
import { parseArgs, runMain, UserError } from '../lib/util.mjs';

runMain(async () => {
  const { words, options } = parseArgs(process.argv.slice(2), { allowed: ['by'] });
  if (!words.length) throw new UserError('Usage: report.mjs runs/<id> [more runs] [--by tag]');
  process.stdout.write(renderReport(words.map(readLog), { by: options.by }));
});
