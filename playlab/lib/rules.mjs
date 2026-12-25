// Loading and checking a rules module.
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { UserError } from './util.mjs';

const FUNCTIONS = ['setup', 'view', 'step', 'over', 'result', 'metrics'];

export async function loadRules(path) {
  if (!path) throw new UserError('Which rules? Give the path of a rules.mjs file.');
  const file = resolve(path);
  if (!existsSync(file)) throw new UserError(`No rules file at ${file}`);
  return checkRules(await import(pathToFileURL(file).href));
}

export function checkRules(rules) {
  const problems = [];
  if (typeof rules.name !== 'string') problems.push('name must be a string');
  if (!(rules.tick > 0)) problems.push('tick must be a number of seconds above 0');
  if (!(rules.players?.min >= 1 && rules.players.max >= rules.players.min)) {
    problems.push('players must be {min, max}');
  }
  for (const key of FUNCTIONS) {
    if (typeof rules[key] !== 'function') problems.push(`${key} must be a function`);
  }
  for (const key of ['tags', 'spectate', 'hear']) {
    if (rules[key] && typeof rules[key] !== 'function') problems.push(`${key}, if there, must be a function`);
  }
  if (!rules.variants?.baseline) problems.push('variants must contain "baseline"');
  for (const [name, variant] of Object.entries(rules.variants ?? {})) {
    if (typeof variant.mutant !== 'boolean') problems.push(`variant ${name} must say mutant: true or false`);
    if (typeof variant.expect !== 'string') problems.push(`variant ${name} must have a one-line expect`);
  }
  if (!Object.keys(rules.bots ?? {}).length) problems.push('bots must have at least one policy');
  if (!Array.isArray(rules.intents)) problems.push('intents must be a list');
  if (problems.length) throw new UserError(`The rules module is not complete:\n- ${problems.join('\n- ')}`);
  return rules;
}

export function variantOf(rules, name) {
  if (!Object.hasOwn(rules.variants, name)) {
    throw new UserError(`No variant "${name}". There are: ${Object.keys(rules.variants).join(', ')}`);
  }
  return rules.variants[name];
}

/** The baseline's parameters with the variant's overrides on top. */
export function paramsOf(rules, name) {
  return { ...rules.variants.baseline.params, ...variantOf(rules, name).params };
}

export function botOf(rules, policy) {
  if (!Object.hasOwn(rules.bots, policy)) {
    throw new UserError(`No bot policy "${policy}". There are: ${Object.keys(rules.bots).join(', ')}`);
  }
  return rules.bots[policy];
}

export function checkPlayerCount(rules, count) {
  const { min, max } = rules.players;
  if (!Number.isInteger(count) || count < min || count > max) {
    throw new UserError(`${rules.name} takes ${min} to ${max} players, not ${count}`);
  }
}
