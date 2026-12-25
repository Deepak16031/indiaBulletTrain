// A persona text for an AI twin, filled in from one player's record. No AI.
import { NEGATIVE_MOODS } from './diary.mjs';
import { entries } from './log.mjs';
import { recordOf } from './twin.mjs';
import { clock, mean, median } from './util.mjs';

const MAX_WORDS = 150;
const QUOTE_WORDS = 12;

const wordCount = (text) => text.split(/\s+/).filter(Boolean).length;

function quote(text) {
  const words = text.replaceAll('"', "'").replace(/\.$/, '').split(/\s+/);
  return `"${words.slice(0, QUOTE_WORDS).join(' ')}${words.length > QUOTE_WORDS ? '…' : ''}"`;
}

/** The situation a player was in when they wrote a diary line. */
function situationOf(log, playerId, step) {
  if (entries(log, 'event').some((e) => e.step === step && e.who?.includes(playerId))) return 'just after something happened to you';
  const screen = entries(log, 'screen').find((s) => s.step === step && s.player === playerId);
  return screen?.actions.length < 2 ? 'when you could only wait' : 'when nothing special had happened to you';
}

function mostCommon(list) {
  const counts = new Map();
  for (const item of list) counts.set(item, (counts.get(item) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1])[0][0];
}

function moodsBySituation(log, { player, diaries }) {
  const groups = Map.groupBy(diaries, (d) => situationOf(log, player.id, d.step));
  return [...groups].map(([situation, list]) => (
    `${situation}, you were mostly ${mostCommon(list.map((d) => d.mood))} (fun ${mean(list.map((d) => d.fun)).toFixed(1)})`
  ));
}

function surveySentences({ survey }) {
  if (!survey) return [];
  const verdict = `Afterwards you gave it ${survey.overall} of 5 and would ${survey.again ? '' : 'not '}play again.`;
  const words = [['worst', survey.worst], ['best', survey.best]].filter(([, text]) => text).map(([key, text]) => `The ${key} thing was ${quote(text)}.`);
  return [verdict, ...words, ...(survey.nearlyQuit ? [`You nearly left: ${quote(survey.nearlyQuit)}.`] : [])];
}

/** Their own words, the most telling first: the least fun, the most fun, then the rest. */
function quotes(diaries) {
  const spoken = diaries.filter((d) => d.feel).sort((a, b) => a.fun - b.fun);
  const chosen = [...new Set([spoken[0], spoken.at(-1), ...spoken.filter((d) => NEGATIVE_MOODS.includes(d.mood)), ...spoken])];
  const seen = new Set();
  const fresh = chosen.filter((d) => d && !seen.has(d.feel) && seen.add(d.feel));
  return fresh.slice(0, 5).map((d) => `At fun ${d.fun} you wrote: ${quote(d.feel)}.`);
}

/** Fits the {PERSONA} slot of PERSONA.md, after "You are". At most 150 words. */
export function personaFrom(log, name) {
  const record = recordOf(log, name);
  const { diaries, moves, away, quit, fun } = record;
  const sentences = ['somebody who has played one game like this before, and behaved as follows; react the same way.'];
  if (diaries.length) {
    const scores = diaries.map((d) => d.fun);
    sentences.push(`Your fun went from ${Math.min(...scores)} to ${Math.max(...scores)} of 5, ${fun.toFixed(1)} on average.`);
    const [first, ...rest] = moodsBySituation(log, record);
    sentences.push(`${[first[0].toUpperCase() + first.slice(1), ...rest].join('; ')}.`);
  }
  if (quit) sentences.push(`You left for good at ${clock(quit.t)}.`);
  const lookedAway = [
    ...away.map((a) => `at ${clock(a.t)} for ${Math.round(a.ms / 1000)} s`),
    ...moves.filter((m) => m.action === 'look-away').map((m) => `at ${clock(m.t)}`),
  ];
  sentences.push(lookedAway.length
    ? `You looked away ${lookedAway.length} time${lookedAway.length > 1 ? 's' : ''}: ${lookedAway.slice(0, 3).join(', ')}.`
    : 'You never looked away.');
  const [verdict, ...survey] = surveySentences(record);
  const [low, high, ...more] = quotes(diaries);
  sentences.push(verdict, low, high, ...survey);
  const pace = median(diaries.filter((d) => d.thinkMs !== undefined).map((d) => d.thinkMs));
  if (pace !== null) sentences.push(`You decide in about ${Math.max(1, Math.round(pace / 1000))} s.`);
  sentences.push(...more);

  let text = '';
  for (const sentence of sentences.filter(Boolean)) {
    if (wordCount(`${text} ${sentence}`) <= MAX_WORDS) text = `${text} ${sentence}`.trim();
  }
  return text;
}
