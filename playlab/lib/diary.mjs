// What players must write: the diary line of every move and the exit survey.

export const MOODS = [
  'curious', 'tense', 'excited', 'amused', 'proud', 'relieved',
  'bored', 'confused', 'annoyed', 'left-out', 'anxious', 'neutral',
];

/** Moods counted as a bad sign. "anxious" is not one: many games want it. */
export const NEGATIVE_MOODS = ['bored', 'confused', 'annoyed', 'left-out'];
const NEUTRAL_MOODS = ['neutral', 'tense', 'anxious'];

/** Tension is neutral here: whether it is pleasant depends on the game. */
export function valenceOf(mood) {
  if (NEGATIVE_MOODS.includes(mood)) return 'negative';
  return NEUTRAL_MOODS.includes(mood) ? 'neutral' : 'positive';
}

/** Always there, besides the actions of the rules. */
export const LAB_ACTIONS = [
  { id: 'look-away', label: 'check another app for a moment (costs this step)' },
  { id: 'quit', label: 'close the tab for good (say why in --feel)' },
];

const oneLine = (text, max) => String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const isScore = (value) => /^[1-5]$/.test(String(value ?? ''));

/** Returns {diary} or {error}. People may leave the sentence out, agents may not. */
export function readDiary({ feel, fun, mood, wish }, { wordless = false } = {}) {
  const sentence = oneLine(feel, 500);
  if (!sentence && !wordless) return { error: '--feel is required: one sentence, first person, about what you feel right now' };
  if (!isScore(fun)) return { error: '--fun is required: a whole number from 1 (no fun) to 5 (great fun)' };
  if (!MOODS.includes(mood)) return { error: `--mood is required: one of ${MOODS.join(' ')}` };
  const diary = { feel: sentence, fun: Number(fun), mood };
  if (oneLine(wish, 500)) diary.wish = oneLine(wish, 500);
  return { diary };
}

/** Returns {survey} or {error}. People may leave the sentences out, agents may not. */
export function readSurvey(answers, { wordless = false } = {}) {
  const survey = {};
  for (const [key, option] of [['again', 'again'], ['tellFriend', 'tell-friend']]) {
    if (!['yes', 'no'].includes(answers[key])) return { error: `--${option} is required: yes or no` };
    survey[key] = answers[key] === 'yes';
  }
  if (!isScore(answers.overall)) return { error: '--overall is required: a whole number from 1 to 5' };
  survey.overall = Number(answers.overall);
  for (const key of ['best', 'worst', 'confusing']) {
    survey[key] = oneLine(answers[key], 500);
    if (!survey[key] && !wordless) return { error: `--${key} is required: one sentence ("nothing" is an answer)` };
  }
  if (oneLine(answers.nearlyQuit, 500)) survey.nearlyQuit = oneLine(answers.nearlyQuit, 500);
  // Optional, for games whose rounds differ: which round was better. A comparison is easier to give than a rating.
  if (answers.prefer !== undefined && answers.prefer !== '') {
    if (!['first', 'second', 'same'].includes(answers.prefer)) return { error: '--prefer is first, second or same' };
    survey.prefer = answers.prefer;
    if (oneLine(answers.preferWhy, 500)) survey.preferWhy = oneLine(answers.preferWhy, 500);
  }
  return { survey };
}

/** Checks a move against the actions on the player's screen. Returns {move} or {error}. */
export function readMove({ action, args = {}, say }, actions) {
  const all = [...actions, ...LAB_ACTIONS];
  const known = all.find((a) => a.id === action);
  if (!known) return { error: `You cannot do "${action ?? ''}" now. You can: ${all.map((a) => a.id).join(', ')}` };
  const wanted = known.args ?? {};
  for (const [key, allowed] of Object.entries(wanted)) {
    if (!Object.hasOwn(args, key)) return { error: `"${action}" needs --arg ${key}=... (${describeArg(allowed)})` };
    if (Array.isArray(allowed) && !allowed.map(String).includes(String(args[key]))) {
      return { error: `--arg ${key} must be ${describeArg(allowed)}` };
    }
  }
  for (const key of Object.keys(args)) {
    if (!Object.hasOwn(wanted, key)) return { error: `"${action}" takes no --arg ${key}` };
  }
  const move = { action, args };
  if (oneLine(say, 200)) move.say = oneLine(say, 200);
  return { move };
}

export function describeArg(allowed) {
  return Array.isArray(allowed) ? `one of ${allowed.join(', ')}` : String(allowed);
}
