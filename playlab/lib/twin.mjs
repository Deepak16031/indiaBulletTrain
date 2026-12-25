// How far is an AI twin from the person it plays?
import { NEGATIVE_MOODS, valenceOf } from './diary.mjs';
import { entries, playersOf, sourceOf } from './log.mjs';
import { mean, table, UserError } from './util.mjs';

const ENOUGH_STEPS = 6; // below this a correlation says nothing at all

export function findPlayer(log, name) {
  const player = playersOf(log).find((p) => p.name.toLowerCase() === name.toLowerCase());
  if (!player) throw new UserError(`No player "${name}" in that run. There are: ${playersOf(log).map((p) => p.name).join(', ')}`);
  return player;
}

/** One player's side of a log. */
export function recordOf(log, name) {
  const player = findPlayer(log, name);
  const mine = (type) => entries(log, type).filter((e) => e.player === player.id);
  const diaries = mine('diary');
  const moves = mine('move');
  return {
    player, diaries, moves,
    away: mine('away'),
    source: sourceOf(player),
    survey: mine('survey')[0] ?? null,
    fun: mean(diaries.map((d) => d.fun)),
    negative: diaries.length ? (100 * diaries.filter((d) => NEGATIVE_MOODS.includes(d.mood)).length) / diaries.length : null,
    lookAways: mine('away').length + moves.filter((m) => m.action === 'look-away').length,
    quit: moves.find((m) => m.action === 'quit') ?? null,
  };
}

/** Pearson's correlation, or null when one side never changes. */
export function correlation(pairs) {
  const [mx, my] = [0, 1].map((side) => mean(pairs.map((p) => p[side])));
  let xy = 0;
  let xx = 0;
  let yy = 0;
  for (const [x, y] of pairs) {
    xy += (x - mx) * (y - my);
    xx += (x - mx) ** 2;
    yy += (y - my) ** 2;
  }
  return xx && yy ? xy / Math.sqrt(xx * yy) : null;
}

/** a is the person, b the twin: each {log, name}. */
export function compareTwins(a, b) {
  const [person, twin] = [recordOf(a.log, a.name), recordOf(b.log, b.name)];
  const byStep = new Map(twin.diaries.map((d) => [d.step, d]));
  const matched = person.diaries.filter((d) => byStep.has(d.step)).map((d) => [d, byStep.get(d.step)]);
  const warnings = ['rules', 'variant', 'seed']
    .filter((key) => String(a.log[0][key]) !== String(b.log[0][key]))
    .map((key) => `The two runs differ in ${key}.`);
  if (person.player.id !== twin.player.id) warnings.push('The two sat in different seats, so their roles may differ.');
  return {
    person, twin, warnings,
    steps: matched.length,
    sameMood: matched.filter(([x, y]) => x.mood === y.mood).length,
    sameValence: matched.filter(([x, y]) => valenceOf(x.mood) === valenceOf(y.mood)).length,
    funDifference: person.fun === null || twin.fun === null ? null : twin.fun - person.fun,
    correlation: matched.length < ENOUGH_STEPS ? 'too few' : correlation(matched.map(([x, y]) => [x.fun, y.fun])) ?? 'fun never changed',
  };
}

const number = (n) => (n === null ? '-' : n.toFixed(1));
const signed = (n) => (n === null ? '-' : `${n >= 0 ? '+' : ''}${n.toFixed(1)}`);
const percent = (n) => (n === null ? '-' : `${Math.round(n)}%`);
const yesNo = (value) => (value ? 'yes' : 'no');

function renderSurvey(person, twin) {
  if (!person || !twin) return `Survey: ${person || twin ? 'only one of them' : 'neither of them'} answered.`;
  const rows = [['again', 'play again'], ['tellFriend', 'tell a friend']]
    .map(([key, title]) => [title, yesNo(person[key]), yesNo(twin[key]), person[key] === twin[key] ? 'same' : 'different']);
  rows.push(['overall', person.overall, twin.overall, person.overall === twin.overall ? 'same' : signed(twin.overall - person.overall)]);
  for (const key of ['best', 'worst', 'confusing', 'nearlyQuit']) {
    rows.push([key === 'nearlyQuit' ? 'nearly quit' : key, person[key] || '-', twin[key] || '-', 'read them']);
  }
  return table(['survey', 'person', 'twin', ''], rows);
}

const renderQuit = ({ quit }) => (quit ? `at ${quit.t} s` : 'no');

export function renderTwins(pairs) {
  const parts = pairs.map((pair) => {
    const { person, twin } = pair;
    return [
      `## ${person.player.name} (${person.source}) and ${twin.player.name} (${twin.source})`,
      ...(pair.warnings.length ? [pair.warnings.join('\n')] : []),
      table(['', 'person', 'twin', 'difference'], [
        ['mean fun', number(person.fun), number(twin.fun), signed(pair.funDifference)],
        ['negative moods', percent(person.negative), percent(twin.negative), ''],
        ['look-aways', person.lookAways, twin.lookAways, signed(twin.lookAways - person.lookAways)],
        ['quit', renderQuit(person), renderQuit(twin), Boolean(person.quit) === Boolean(twin.quit) ? 'same' : 'different'],
      ]),
      `Same mood in ${pair.sameMood} of ${pair.steps} matched steps. Correlation of fun: ${typeof pair.correlation === 'number' ? pair.correlation.toFixed(2) : pair.correlation} (n = ${pair.steps}).`,
      renderSurvey(person.survey, twin.survey),
      summaryLine(pair),
    ].join('\n\n');
  });
  if (pairs.length > 1) parts.push(renderTotals(pairs));
  return `${parts.join('\n\n')}\n`;
}

function summaryLine({ funDifference, sameValence, steps }) {
  const fun = funDifference === null ? 'could not be compared with the person on fun' : `was within ${Math.abs(funDifference).toFixed(1)} of the person on fun`;
  return `**The twin ${fun}, and agreed on the mood's valence in ${sameValence} of ${steps} steps.**`;
}

function renderTotals(pairs) {
  const sum = (key) => pairs.reduce((total, p) => total + p[key], 0);
  const answered = pairs.filter((p) => p.person.survey && p.twin.survey);
  const agree = (key) => answered.filter((p) => p.person.survey[key] === p.twin.survey[key]).length;
  const sameQuit = pairs.filter((p) => Boolean(p.person.quit) === Boolean(p.twin.quit)).length;
  return [
    `## All ${pairs.length} pairs`,
    [
      `- Mean distance on fun: ${number(mean(pairs.map((p) => p.funDifference).filter((d) => d !== null).map(Math.abs)))}`,
      `- Same mood in ${sum('sameMood')}, same valence in ${sum('sameValence')} of ${sum('steps')} matched steps`,
      `- Same decision to stay or quit in ${sameQuit} of ${pairs.length}`,
      `- Survey, of ${answered.length} answered by both: play again same in ${agree('again')}, tell a friend same in ${agree('tellFriend')}, overall same in ${agree('overall')}`,
    ].join('\n'),
  ].join('\n\n');
}
