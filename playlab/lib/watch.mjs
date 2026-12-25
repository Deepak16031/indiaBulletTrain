// What the spectator page gets, from a running game or from a finished log.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { valenceOf } from './diary.mjs';
import { lengthOf, playersOf, readLog, sourceOf } from './log.mjs';
import { clock, UserError } from './util.mjs';

const STALE_MS = 6 * 60 * 1000; // no step and no survey takes longer: nobody is writing this log any more

export function sendJson(response, status, body) {
  response.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store', connection: 'close' });
  response.end(JSON.stringify(body));
}

export function sendPage(response, html) {
  response.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', connection: 'close' });
  response.end(html);
}

/**
 * The log from entry `from` on, without what a spectator does not need. The
 * variant stays hidden unless asked for: who watches may also have to judge.
 * Returns {entries, next, live}; ask again with from = next.
 */
export function watchState(log, { from = 0, live = false, reveal = false } = {}) {
  const start = Number.isInteger(from) && from > 0 ? from : 0;
  const entries = [];
  for (const entry of log.slice(start)) {
    if (entry.type === 'start') entries.push(startEntry(entry, reveal));
    else if (entry.type === 'end') entries.push({ type: 'end', step: entry.step, t: entry.t, reason: entry.reason, result: entry.result });
    else if (entry.type === 'diary') entries.push({ ...entry, valence: valenceOf(entry.mood) });
    else if (entry.type !== 'screen' && entry.type !== 'tags') entries.push(entry);
  }
  return { entries, next: log.length, live };
}

function startEntry({ type, run, rules, tick, players, variant }, reveal) {
  return {
    type, run, rules, tick,
    players: players.map((p) => ({ id: p.id, name: p.name, source: sourceOf(p) })),
    ...(reveal ? { variant } : {}),
  };
}

function isLive(log, folder) {
  if (existsSync(join(folder, 'done')) || log.some((e) => e.type === 'end' && e.reason === 'stopped')) return false;
  return Date.now() - statSync(join(folder, 'log.jsonl')).mtimeMs < STALE_MS;
}

function startTime(id, folder) {
  const stamp = id.match(/-(\d{14})-/)?.[1];
  if (!stamp) return statSync(join(folder, 'log.jsonl')).mtimeMs;
  return Date.parse(stamp.replace(/(....)(..)(..)(..)(..)(..)/, '$1-$2-$3T$4:$5:$6Z'));
}

/** The runs in a folder, newest first. Folders without a readable log are left out. */
export function listRuns(runsDir) {
  const runs = [];
  for (const { name: id } of readdirSync(runsDir, { withFileTypes: true }).filter((d) => d.isDirectory())) {
    const folder = join(runsDir, id);
    try {
      const log = readLog(folder);
      runs.push({ id, log, started: startTime(id, folder), live: isLive(log, folder) });
    } catch {
      // Not a run, or its game never started.
    }
  }
  return runs.sort((a, b) => b.started - a.started);
}

const escapeHtml = (text) => String(text).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function renderIndex(runs, { reveal = false } = {}) {
  const items = runs.map(({ id, log, started, live }) => {
    const [{ rules, variant, seed }] = log;
    const names = playersOf(log).map((p) => `${p.name} (${sourceOf(p)})`).join(', ');
    return `<li><a href="/run/${encodeURIComponent(id)}">
<strong>${escapeHtml(rules)}${reveal ? `: ${escapeHtml(variant)}, seed ${escapeHtml(seed)}` : ''}</strong>${live ? ' <em>LIVE</em>' : ''}
<span>${escapeHtml(new Date(started).toLocaleString('en-GB'))}, ${clock(lengthOf(log))} of play</span>
<span>${escapeHtml(names)}</span></a></li>`;
  });
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="refresh" content="15"><title>playlab runs</title><style>
:root { color-scheme: light dark; }
body { font: 1.25rem/1.5 system-ui, sans-serif; max-width: 48rem; margin: 2rem auto; padding: 0 1rem; }
ul { list-style: none; padding: 0; }
a { display: block; padding: 1rem; margin: .75rem 0; border: 1px solid #8886; border-radius: .75rem; color: inherit; text-decoration: none; }
a:hover, a:focus-visible { border-color: currentColor; }
span { display: block; opacity: .75; font-size: 1rem; }
em { font-style: normal; font-weight: 700; color: light-dark(#b3261e, #ff8a80); }
</style></head><body><h1>Runs</h1>${items.length ? `<ul>${items.join('\n')}</ul>` : '<p>No runs yet.</p>'}</body></html>`;
}

/**
 * Serves one run (folder) or all runs of a folder (all: true) on 127.0.0.1.
 * Logs are read again at each request, so a running game can be followed too.
 */
export async function startWatch({ folder, all = false, port = 0, reveal = false }) {
  if (!existsSync(folder)) throw new UserError(`No folder ${folder}`);
  if (!all) readLog(folder); // fail now rather than in the browser
  const page = readFileSync(join(import.meta.dirname, '..', 'web', 'watch.html'));

  /** The run folder an address means, and whether it asks for the state; null if there is none. */
  function find(pathname) {
    if (!all) return ['/', '/state'].includes(pathname) ? { run: folder, state: pathname === '/state' } : null;
    const [, id, state] = pathname.match(/^\/run\/([^/]+)(\/state)?$/) ?? [];
    // Only names that are really in the folder: no way out of it through "..".
    const name = readdirSync(folder).find((n) => encodeURIComponent(n) === id);
    return name ? { run: join(folder, name), state: Boolean(state) } : null;
  }

  const server = createServer((request, response) => {
    try {
      const { pathname, searchParams } = new URL(request.url, 'http://localhost');
      if (all && pathname === '/') return sendPage(response, renderIndex(listRuns(folder), { reveal }));
      const found = find(pathname);
      if (!found) return sendJson(response, 404, { error: 'No such page' });
      if (!found.state) return sendPage(response, page);
      const log = readLog(found.run);
      const from = Number(searchParams.get('from'));
      return sendJson(response, 200, watchState(log, { from, live: isLive(log, found.run), reveal }));
    } catch (error) {
      return sendJson(response, 500, { error: error.message });
    }
  });
  await new Promise((resolve, reject) => {
    server.once('error', (error) => reject(error.code === 'EADDRINUSE' ? new UserError(`Port ${port} is taken`) : error));
    server.listen(port, '127.0.0.1', resolve);
  });
  return { url: `http://127.0.0.1:${server.address().port}/`, stop: () => server.close() };
}
