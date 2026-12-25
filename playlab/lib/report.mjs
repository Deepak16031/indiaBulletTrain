// From logs to a markdown report. Reads nothing but the logs.
import { MOODS, NEGATIVE_MOODS } from './diary.mjs';
import { deadTime, entries, lengthOf, playersOf, sourceOf, tagAt } from './log.mjs';
import { clock, mean, median, table, UserError } from './util.mjs';

// From which difference on a panel is said to have noticed something. Rules of
// thumb, not statistics.
const FUN_STEP = 0.5;
const NEGATIVE_STEP = 15; // percentage points
const QUIT_STEP = 1; // per game

const number = (n, digits = 1) => (n === null || n === undefined ? '-' : n.toFixed(digits));
const signed = (n, digits = 1) => (n === null ? '-' : `${n >= 0 ? '+' : ''}${n.toFixed(digits)}`);
const percent = (n) => (n === null ? '-' : `${Math.round(n)}%`);
const share = (list, test) => (list.length ? (100 * list.filter(test).length) / list.length : null);
const meanFun = (diaries) => mean(diaries.map((d) => d.fun));
const isNegative = (d) => NEGATIVE_MOODS.includes(d.mood);
const bullets = (lines) => (lines.length ? lines.map((l) => `- ${l}`).join('\n') : 'None.');

export function renderReport(logs, { by } = {}) {
  const games = [...new Set(logs.map((log) => log[0].rules))];
  if (games.length > 1) throw new UserError(`These runs are of different games: ${games.join(', ')}`);
  const parts = [`# Feel report: ${games[0]}`];
  if (logs.length > 1) parts.push(renderComparison(logs));
  parts.push(...logs.map((log) => renderRun(log, by)));
  return `${parts.join('\n\n')}\n`;
}

function renderRun(log, by) {
  const [start] = log;
  const people = playersOf(log).filter((p) => p.kind === 'player');
  const bots = playersOf(log).filter((p) => p.kind === 'bot');
  const diaries = entries(log, 'diary');
  const end = log.find((e) => e.type === 'end');
  const nameOf = (id) => playersOf(log).find((p) => p.id === id).name;
  const quote = (d) => `${clock(d.t)} ${nameOf(d.player)} (${d.mood}, fun ${d.fun}): ${d.feel || '(no words)'}`;
  const diaryOf = (move) => diaries.find((d) => d.player === move.player && d.step === move.step && !d.late);
  const moves = entries(log, 'move');
  const quits = moves.filter((m) => m.action === 'quit');
  const lookedAway = (e) => e.type === 'away' || (e.type === 'move' && (e.action === 'look-away' || e.by === 'timeout'));
  const why = (move) => (move.closed ? 'closed the page' : diaryOf(move)?.feel || '(no words)');
  const describeAway = (e) => {
    if (e.type === 'away') return `left the page for ${Math.round(e.ms / 1000)} s`;
    return e.by === 'timeout' ? 'no move in time' : why(e);
  };

  const sections = [
    `## ${start.variant}${start.mutant ? ' (mutant)' : ''}, seed ${start.seed}`,
    [
      `Run ${start.run ?? '-'}. Expected: ${start.expect}.`,
      `Players: ${people.map((p) => `${p.name} (${sourceOf(p)})`).join(', ') || 'none'}${bots.length ? `; bots: ${bots.map((p) => `${p.name} (${p.policy})`).join(', ')}` : ''}.`,
      end ? `Ended at ${clock(end.t)}: ${end.reason}. Result: ${JSON.stringify(end.result)}` : `UNFINISHED: the log stops at ${clock(lengthOf(log))}.`,
    ].join('\n'),
    `### Fun over time\n\n${funCurve(diaries, people)}`,
  ];
  const humans = people.filter((p) => sourceOf(p) === 'human');
  if (humans.length) sections.push(`### People\n\n${renderHumans(log, humans)}`);
  if (by) sections.push(`### By ${by}\n\n${renderByTag(log, diaries, by)}`);
  sections.push(
    `### Moods\n\n${moodCounts(diaries)}`,
    `### Bored, confused, annoyed, left out\n\n${bullets(diaries.filter(isNegative).map(quote))}`,
    `### Wishes\n\n${bullets(diaries.filter((d) => d.wish).map((d) => `${clock(d.t)} ${nameOf(d.player)}: ${d.wish}`))}`,
    `### Looked away\n\n${bullets(log.filter(lookedAway).map((e) => `${clock(e.t)} ${nameOf(e.player)}: ${describeAway(e)}`))}`,
    `### Quit\n\n${bullets(quits.map((m) => `${clock(m.t)} ${nameOf(m.player)}: ${why(m)}`))}`,
    `### Dead time\n\n${renderDeadTime(log)}`,
    `### Intents\n\n${end ? bullets(end.intents.map((i) => `${{ true: 'PASSED', false: 'FAILED' }[i.pass] ?? 'NOT KNOWN'}: ${i.text} (${i.detail})`)) : 'Not checked: the game did not end.'}`,
    `### Exit survey\n\n${renderSurveys(entries(log, 'survey'), people, nameOf)}`,
  );
  return sections.join('\n\n');
}

/** What people really did at the page, next to what they say. */
function renderHumans(log, humans) {
  return table(['person', 'median response', 'left the page', 'away in all'], humans.map(({ id, name }) => {
    const pace = median(entries(log, 'diary').filter((d) => d.player === id && d.thinkMs !== undefined).map((d) => d.thinkMs));
    const away = entries(log, 'away').filter((e) => e.player === id);
    const seconds = away.reduce((sum, e) => sum + e.ms, 0) / 1000;
    return [name, pace === null ? '-' : `${(pace / 1000).toFixed(1)} s`, `${away.length} times`, `${Math.round(seconds)} s`];
  }));
}

function funCurve(diaries, people) {
  if (!diaries.length) return 'No diaries.';
  const times = [...new Set(diaries.map((d) => d.t))].sort((a, b) => a - b);
  const rows = times.map((t) => {
    const now = diaries.filter((d) => d.t === t);
    const average = meanFun(now);
    const each = people.map((p) => number(meanFun(now.filter((d) => d.player === p.id)), 0));
    return [clock(t), number(average), '#'.repeat(Math.round(average * 2)), ...each];
  });
  rows.push(['all', number(meanFun(diaries)), '', ...people.map((p) => number(meanFun(diaries.filter((d) => d.player === p.id))))]);
  return `${table(['time', 'mean', '', ...people.map((p) => p.name)], rows)}\n\nThe mean covers only who still plays: it can rise because a bored player left.`;
}

function moodCounts(diaries) {
  const counts = MOODS.map((mood) => [mood, diaries.filter((d) => d.mood === mood).length]).filter(([, n]) => n);
  counts.sort((a, b) => b[1] - a[1]);
  return counts.map(([mood, n]) => `${mood} ${n}`).join(', ') || 'No diaries.';
}

function renderByTag(log, diaries, by) {
  const tagged = diaries.map((d) => ({ ...d, tag: tagAt(log, by, d.step, d.player) })).filter((d) => d.tag !== undefined);
  if (!tagged.length) return `No diary entry has a tag "${by}".`;
  const values = [...new Set(tagged.map((d) => d.tag))];
  const times = [...new Set(tagged.map((d) => d.t))].sort((a, b) => a - b);
  const funOf = (value, list) => number(meanFun(list.filter((d) => d.tag === value)));
  const curve = table(['time', ...values.map((v) => `${by} ${v}`)], [
    ...times.map((t) => [clock(t), ...values.map((v) => funOf(v, tagged.filter((d) => d.t === t)))]),
    ['all', ...values.map((v) => funOf(v, tagged))],
  ]);
  return `${curve}\n\n${bullets(values.map((v) => `${by} ${v}: ${moodCounts(tagged.filter((d) => d.tag === v))}`))}`;
}

function renderDeadTime(log) {
  const dead = deadTime(log);
  return table(['player', 'steps without a choice', 'longest stretch'], playersOf(log).map(({ id, name }) => {
    const { steps, dead: count, longest } = dead[id];
    return [name, `${count} of ${steps}`, `${longest} s`];
  }));
}

function renderSurveys(surveys, people, nameOf) {
  if (!surveys.length) return 'Nobody answered.';
  const said = (key) => bullets(surveys.filter((s) => s[key]).map((s) => `${nameOf(s.player)}: ${s[key]}`));
  const yes = (key) => surveys.filter((s) => s[key]).length;
  return [
    `${surveys.length} of ${people.length} answered. Play again: ${yes('again')} yes, ${surveys.length - yes('again')} no. `
      + `Tell a friend: ${yes('tellFriend')} yes, ${surveys.length - yes('tellFriend')} no. Overall ${number(mean(surveys.map((s) => s.overall)))} of 5.`,
    `Best:\n\n${said('best')}`,
    `Worst:\n\n${said('worst')}`,
    `Confusing:\n\n${said('confusing')}`,
    `Nearly quit:\n\n${said('nearlyQuit')}`,
  ].join('\n\n');
}

/** All runs of one variant taken together. */
export function summarise(logs) {
  const diaries = logs.flatMap((log) => entries(log, 'diary').map((d) => ({ ...d, name: playersOf(log).find((p) => p.id === d.player).name })));
  const surveys = logs.flatMap((log) => entries(log, 'survey'));
  const moves = logs.flatMap((log) => entries(log, 'move'));
  const names = [...new Set(diaries.map((d) => d.name))];
  return {
    variant: logs[0][0].variant,
    mutant: logs[0][0].mutant,
    expect: logs[0][0].expect,
    games: logs.length,
    entries: diaries.length,
    fun: meanFun(diaries),
    funByName: Object.fromEntries(names.map((name) => [name, meanFun(diaries.filter((d) => d.name === name))])),
    negative: share(diaries, isNegative),
    quits: moves.filter((m) => m.action === 'quit').length / logs.length,
    again: share(surveys, (s) => s.again),
    tellFriend: share(surveys, (s) => s.tellFriend),
  };
}

/** What changed from the baseline, and whether that amounts to worse or better. */
export function compare(baseline, other) {
  const minus = (a, b) => (a === null || b === null ? null : a - b);
  const fun = minus(other.fun, baseline.fun);
  const negative = minus(other.negative, baseline.negative);
  const quits = other.quits - baseline.quits;
  const shared = Object.keys(other.funByName).filter((name) => Object.hasOwn(baseline.funByName, name));
  const lower = shared.filter((name) => other.funByName[name] < baseline.funByName[name]);
  // Each sign: +1 worse, -1 better, 0 too small to say.
  const sign = (worseBy, enough) => (worseBy === null || Math.abs(worseBy) < enough ? 0 : Math.sign(worseBy));
  const score = sign(fun === null ? null : -fun, FUN_STEP) + sign(negative, NEGATIVE_STEP) + sign(quits, QUIT_STEP);
  return { fun, negative, quits, shared: shared.length, lower: lower.length, direction: score > 0 ? 'worse' : score < 0 ? 'better' : 'same' };
}

function renderComparison(logs) {
  const variants = [...new Set(logs.map((log) => log[0].variant))];
  const summaries = variants.map((v) => summarise(logs.filter((log) => log[0].variant === v)));
  const baseline = summaries.find((s) => s.variant === 'baseline');
  const others = summaries.filter((s) => s !== baseline);
  const ordered = baseline ? [baseline, ...others] : others;

  const rows = ordered.map((s) => {
    const change = baseline && s !== baseline ? compare(baseline, s) : null;
    const withChange = (value, difference) => (change ? `${value} (${difference})` : value);
    return [
      s.variant + (s.mutant ? ' (mutant)' : ''), s.games, s.entries,
      withChange(number(s.fun), change && signed(change.fun)),
      withChange(percent(s.negative), change && signed(change.negative, 0)),
      withChange(number(s.quits), change && signed(change.quits)),
      change ? `${change.lower} of ${change.shared}` : '-',
      percent(s.again), percent(s.tellFriend),
    ];
  });
  const parts = ['## Comparison', table(
    ['variant', 'games', 'diary lines', 'mean fun', 'negative moods', 'quits per game', 'players who rated it lower', 'play again', 'tell a friend'],
    rows,
  )];
  if (!baseline) return [...parts, 'No baseline run was given, so nothing can be compared.'].join('\n\n');
  if (others.length) {
    parts.push(bullets(others.map((s) => verdict(baseline, s))));
    const mutants = others.filter((s) => s.mutant);
    if (!mutants.length) parts.push('No mutant was played: nothing here shows that this panel can tell good rules from bad ones.');
    else if (mutants.some((s) => compare(baseline, s).direction !== 'worse')) parts.push('**The panel missed a mutant. Do not trust its praise of the other variants.**');
  }
  parts.push(caution(logs));
  return parts.join('\n\n');
}

function verdict(baseline, s) {
  const { fun, negative, quits, lower, shared, direction } = compare(baseline, s);
  const numbers = `fun ${signed(fun)}, negative moods ${signed(negative, 0)} points, quits ${signed(quits)} per game, ${lower} of ${shared} players rated it lower`;
  if (s.mutant) return `**${s.variant}: ${direction === 'worse' ? 'noticed' : 'not noticed'}** (${numbers}). Check that the complaints match what was broken: ${s.expect}.`;
  return `**${s.variant}: ${{ worse: 'worse', better: 'better', same: 'no clear difference' }[direction]}** (${numbers}).`;
}

function caution(logs) {
  const lines = [
    `Small sample: ${logs.length} games. The lines of one player are not independent of each other, so no significance is claimed. `
    + `"Noticed" means that more signs got worse than better, a sign being a change of at least ${FUN_STEP} in fun, ${NEGATIVE_STEP} points in negative moods or ${QUIT_STEP} quit per game.`,
  ];
  const casts = new Set(logs.map((log) => playersOf(log).map((p) => p.name).sort().join()));
  if (casts.size > 1) lines.push('The runs do not all have the same players: part of the difference may be theirs.');
  if (new Set(logs.map((log) => String(log[0].seed))).size > 1) lines.push('The runs do not all have the same seed: part of the difference may be luck or roles.');
  if (logs.some((log) => !log.some((e) => e.type === 'end'))) lines.push('At least one run did not finish.');
  return lines.join('\n');
}
