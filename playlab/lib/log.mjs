// Reading logs, and the numbers that can be computed from any game's log.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { mean, UserError } from './util.mjs';

/** Accepts a run folder or a log.jsonl file. */
export function readLog(path) {
  if (!existsSync(path)) throw new UserError(`No run at ${path}`);
  const file = statSync(path).isDirectory() ? join(path, 'log.jsonl') : path;
  if (!existsSync(file)) throw new UserError(`No log.jsonl in ${path}: did the game start?`);
  const lines = readFileSync(file, 'utf8').split('\n');
  lines.pop(); // empty, or a line that a running game is still writing
  const log = lines.filter(Boolean).map((line) => JSON.parse(line));
  if (log[0]?.type !== 'start') throw new UserError(`${file} holds no started game`);
  return log;
}

export const entries = (log, type) => log.filter((e) => e.type === type);
export const playersOf = (log) => log[0].players;

/** 'human', 'agent' or 'bot'. */
export const sourceOf = (player) => player.source ?? (player.kind === 'bot' ? 'bot' : 'agent');

/** The game time, in seconds, at which the log stops. */
export const lengthOf = (log) => log.reduce((last, e) => Math.max(last, e.t ?? 0), 0);

/** The value of a tag for a player at a step; a tag may be one value or one per player. */
export function tagAt(log, key, step, player) {
  const value = log.find((e) => e.type === 'tags' && e.step === step)?.tags?.[key];
  return value !== null && typeof value === 'object' ? value[player] : value;
}

/**
 * Per player: steps seen, steps without a choice (fewer than two actions of the
 * rules on the screen) and the longest unbroken stretch of those, in seconds.
 */
export function deadTime(log) {
  const { tick } = log[0];
  const perPlayer = Object.fromEntries(
    playersOf(log).map((p) => [p.id, { steps: 0, dead: 0, longest: 0, current: 0 }]),
  );
  const endStep = log.find((e) => e.type === 'end')?.step;
  for (const screen of entries(log, 'screen')) {
    // The final screen asks for no move, so it is no waiting either.
    if (screen.over || screen.step === endStep) continue;
    const p = perPlayer[screen.player];
    p.steps += 1;
    if (screen.actions.length < 2) {
      p.dead += 1;
      p.current += tick;
      p.longest = Math.max(p.longest, p.current);
    } else {
      p.current = 0;
    }
  }
  return perPlayer;
}

/** 1 = everybody had the same number of events, 0 = one player had them all. */
export function evenness(counts) {
  const total = counts.reduce((a, b) => a + b, 0);
  if (!total || counts.length < 2) return null;
  let differences = 0;
  for (const a of counts) for (const b of counts) differences += Math.abs(a - b);
  const gini = differences / (2 * counts.length * total);
  // The largest possible Gini is (n - 1) / n; scale so that 0 is reachable.
  return 1 - gini * (counts.length / (counts.length - 1));
}

export function genericMetrics(log) {
  const ids = playersOf(log).map((p) => p.id);
  const events = entries(log, 'event');
  const dead = Object.values(deadTime(log));
  const steps = dead.reduce((sum, p) => sum + p.steps, 0);
  const firsts = ids.map((id) => events.find((e) => e.who?.includes(id))?.t ?? null);
  return {
    'dead time %': steps ? (100 * dead.reduce((sum, p) => sum + p.dead, 0)) / steps : null,
    'longest wait s (mean)': mean(dead.map((p) => p.longest)),
    'longest wait s (worst)': Math.max(...dead.map((p) => p.longest)),
    'first own event s': mean(firsts),
    'no own event %': (100 * firsts.filter((t) => t === null).length) / ids.length,
    'event evenness': evenness(ids.map((id) => events.filter((e) => e.who?.includes(id)).length)),
  };
}
