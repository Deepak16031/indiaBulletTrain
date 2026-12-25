// Thousands of bot games, averaged.
import { playBotGame } from './engine.mjs';
import { genericMetrics } from './log.mjs';
import { mean, table } from './util.mjs';

/** Returns one row per variant and player count: {variant, players, metrics, intents}. */
export function sweep({ rules, games, players, variants, policy }) {
  const rows = [];
  for (const variant of variants) {
    for (const count of players) rows.push(sweepRow({ rules, games, players: count, variant, policy }));
  }
  return rows;
}

function sweepRow({ rules, games, players, variant, policy }) {
  const metrics = {};
  const intents = {};
  for (let seed = 1; seed <= games; seed++) {
    const log = playBotGame({ rules, variant, seed, players, policy });
    const end = log.at(-1);
    for (const [key, value] of Object.entries({ ...end.metrics, ...genericMetrics(log) })) {
      (metrics[key] ??= []).push(value);
    }
    for (const { id, pass } of end.intents) (intents[id] ??= []).push(pass === null ? null : 100 * pass);
  }
  const average = (lists) => Object.fromEntries(Object.entries(lists).map(([key, list]) => [key, mean(list)]));
  return { variant, players, metrics: average(metrics), intents: average(intents) };
}

export function renderSweep(rows, rules) {
  const metricNames = [...new Set(rows.flatMap((r) => Object.keys(r.metrics)))];
  const head = (r) => [r.variant + (rules.variants[r.variant].mutant ? ' (mutant)' : ''), r.players];
  const lines = [table(
    ['variant', 'players', ...metricNames],
    rows.map((r) => [...head(r), ...metricNames.map((m) => format(r.metrics[m]))]),
  )];
  if (rules.intents.length) {
    lines.push('\nIntents met, % of games (- = needs a diary, so bots cannot tell)\n', table(
      ['variant', 'players', ...rules.intents.map((i) => i.id)],
      rows.map((r) => [...head(r), ...rules.intents.map((i) => format(r.intents[i.id]))]),
    ));
  }
  return lines.join('\n');
}

function format(n) {
  if (n === null || n === undefined) return '-';
  return Number.isInteger(n) ? String(n) : n.toFixed(Math.abs(n) < 10 ? 2 : 1);
}
