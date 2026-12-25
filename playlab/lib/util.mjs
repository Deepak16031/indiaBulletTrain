/** The mean of the numbers in a list, ignoring null; null when there are none. */
export function mean(numbers) {
  const known = numbers.filter((n) => typeof n === 'number' && Number.isFinite(n));
  return known.length ? known.reduce((a, b) => a + b, 0) / known.length : null;
}

export function median(numbers) {
  if (!numbers.length) return null;
  const sorted = [...numbers].sort((a, b) => a - b);
  const middle = sorted.length >> 1;
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

/** 75 -> "1:15" */
export function clock(seconds) {
  const s = Math.round(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** An error whose message is meant for the person at the terminal, without a stack. */
export class UserError extends Error {}

/** Runs a command line's main function and prints UserErrors plainly. */
export async function runMain(main) {
  try {
    await main();
  } catch (error) {
    console.error(error instanceof UserError ? error.message : error);
    process.exitCode = 1;
  }
}

/**
 * Parses "word --key value --key=value". Every option takes a value, except
 * those named in `flags`. Options in `lists` may be repeated and give an array.
 */
export function parseArgs(argv, { allowed = [], lists = [], flags = [] }) {
  const words = [];
  const options = Object.fromEntries(lists.map((key) => [key, []]));
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (!token.startsWith('--')) {
      words.push(token);
      continue;
    }
    const equals = token.indexOf('=');
    const key = token.slice(2, equals === -1 ? undefined : equals);
    if (flags.includes(key) && equals === -1) {
      options[key] = true;
      continue;
    }
    if (!allowed.includes(key) && !lists.includes(key)) throw new UserError(`Unknown option --${key}`);
    const value = equals === -1 ? argv[++i] : token.slice(equals + 1);
    if (value === undefined) throw new UserError(`--${key} needs a value`);
    if (lists.includes(key)) options[key].push(value);
    else options[key] = value;
  }
  return { words, options };
}

/** "runs/x:Ana" -> {run: "runs/x", name: "Ana"} */
export function parseRunName(text) {
  const colon = text.lastIndexOf(':');
  if (colon < 1 || colon === text.length - 1) throw new UserError(`"${text}" should look like runs/<id>:<name>`);
  return { run: text.slice(0, colon), name: text.slice(colon + 1) };
}

/** Reads a numeric option, or gives the fallback when it is absent. */
export function numberOption(options, key, fallback, { min = -Infinity, integer = false } = {}) {
  if (options[key] === undefined) return fallback;
  const value = Number(options[key]);
  if (options[key].trim() === '' || !Number.isFinite(value) || value < min || (integer && !Number.isInteger(value))) {
    throw new UserError(`--${key} must be ${integer ? 'a whole number' : 'a number'}${min > -Infinity ? ` of at least ${min}` : ''}`);
  }
  return value;
}

/** A markdown table that is also aligned for a terminal. */
export function table(head, rows) {
  const all = [head, ...rows].map((row) => row.map((cell) => String(cell).replaceAll('|', '\\|')));
  const widths = head.map((_, i) => Math.max(3, ...all.map((row) => row[i].length)));
  const line = (cells) => `| ${cells.map((c, i) => c.padEnd(widths[i])).join(' | ')} |`;
  return [line(all[0]), line(widths.map((w) => '-'.repeat(w))), ...all.slice(1).map(line)].join('\n');
}
