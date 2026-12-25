#!/usr/bin/env node
// The players' command line: plain text in, plain text out.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { join } from 'node:path';
import { describeArg, LAB_ACTIONS, MOODS } from '../lib/diary.mjs';
import { numberOption, parseArgs, runMain, UserError } from '../lib/util.mjs';

const USAGE = `play.mjs join --url U --name N            take a seat, see the first screen
play.mjs act <action> --name N [--arg k=v] [--say "words everybody hears"]
    --feel "one sentence, first person" --fun 1..5 --mood M [--wish "what I wanted to do but could not"]
play.mjs look --name N                    see the screen again, or go on waiting
play.mjs survey --name N --again yes|no --tell-friend yes|no --overall 1..5
    --best "..." --worst "..." --confusing "..." [--nearly-quit "when and why"]
    [--prefer first|second|same --prefer-why "..."]   when the rounds differed: which round was better
Moods: ${MOODS.join(' ')}
All take --dir D, the folder that remembers who you are (.playlab), and
--patience S, the seconds to wait for the others before coming back (110).`;

const NEWS_LINES = 6;

function post(url, path, body) {
  return new Promise((resolve, reject) => {
    const failed = () => reject(new UserError('The game does not answer. It is probably over.'));
    const call = request(new URL(path, url), { method: 'POST' }, async (response) => {
      try {
        let text = '';
        for await (const chunk of response.setEncoding('utf8')) text += chunk;
        const answer = JSON.parse(text);
        if (answer.error) reject(new UserError(`Not accepted: ${answer.error}`));
        else resolve(answer);
      } catch {
        failed();
      }
    });
    call.on('error', failed);
    call.end(JSON.stringify(body));
  });
}

/** The small file that holds a player's address, token and last seen step. */
function seatFile({ dir = '.playlab', name }) {
  if (!name) {
    const files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.json')) : [];
    if (files.length !== 1) throw new UserError('Say who you are: --name N');
    return join(dir, files[0]);
  }
  if (!/^[\p{L}\p{N}_-]{1,20}$/u.test(name)) throw new UserError('A name is 1 to 20 letters, digits, - or _');
  return join(dir, `${name}.json`);
}

function readSeat(options) {
  const file = seatFile(options);
  if (!existsSync(file)) throw new UserError('You have not joined yet: play.mjs join --url U --name N');
  return { file, ...JSON.parse(readFileSync(file, 'utf8')) };
}

const saveSeat = ({ file, ...seat }) => writeFileSync(file, JSON.stringify(seat));

function actionLine({ id, label, args = {} }) {
  const needs = Object.entries(args).map(([key, allowed]) => ` [--arg ${key}=..., ${describeArg(allowed)}]`).join('');
  return `  ${id}: ${label}${needs}`;
}

function surveyHint(seat) {
  return `Now run: play.mjs survey --name ${seat.name} --again yes|no --tell-friend yes|no --overall 1..5 --best "..." --worst "..." --confusing "..." [--nearly-quit "when and why"]`;
}

/** Waits for the next screen, prints it and remembers its step. */
async function showTurn(seat, patience) {
  const until = Date.now() + patience * 1000;
  let turn;
  do {
    turn = await post(seat.url, '/turn', { token: seat.token });
  } while (turn.waiting && Date.now() < until);

  if (turn.waiting) {
    console.log(`${turn.started ? 'The others are still thinking' : 'Not everybody is here yet'}. To go on waiting: play.mjs look --name ${seat.name}`);
    return;
  }
  if (turn.left) {
    console.log(turn.surveyed ? 'You closed the tab. Nothing more to do.' : `You closed the tab.\n${surveyHint(seat)}`);
    return;
  }
  const lines = [`[${turn.time}]`];
  if (turn.news.length) {
    const hidden = turn.news.length - NEWS_LINES;
    lines.push('What happened:');
    if (hidden > 0) lines.push(`  (${hidden} earlier)`);
    lines.push(...turn.news.slice(-NEWS_LINES).map((line) => `  ${line}`));
  }
  lines.push('Your screen:', ...turn.screen.split('\n').map((line) => `  ${line}`));
  if (turn.over) lines.push('The game is over.', turn.surveyed ? 'Thank you, nothing more to do.' : surveyHint(seat));
  else lines.push('You can:', ...turn.actions.map(actionLine), ...LAB_ACTIONS.map(actionLine));
  console.log(lines.join('\n'));
  saveSeat({ ...seat, step: turn.step });
}

const commands = {
  async join(words, options, patience) {
    if (!options.url || !options.name) throw new UserError('join needs --url U and --name N');
    const file = seatFile(options);
    const known = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null;
    if (known?.url === options.url) {
      // Joining again after an interrupted join must not lose the seat; a new
      // game on the same port does not know the old token.
      const again = await showTurn({ file, ...known }, patience).then(() => true, () => false);
      if (again) return;
    }
    const { token } = await post(options.url, '/join', { name: options.name });
    mkdirSync(options.dir ?? '.playlab', { recursive: true });
    const seat = { file, name: options.name, url: options.url, token };
    saveSeat(seat);
    await showTurn(seat, patience);
  },

  async act([action], options, patience) {
    if (!action) throw new UserError('Which action? play.mjs act <action> ...');
    const seat = readSeat(options);
    const args = Object.fromEntries(options.arg.map((pair) => {
      const equals = pair.indexOf('=');
      if (equals < 1) throw new UserError('--arg looks like key=value');
      return [pair.slice(0, equals), pair.slice(equals + 1)];
    }));
    const { feel, fun, mood, wish, say } = options;
    const answer = await post(seat.url, '/act', { token: seat.token, step: seat.step, action, args, say, feel, fun, mood, wish });
    if (answer.late) console.log('Too late: the game went on before this move. Your words are kept, the move is not.');
    if (answer.quit) console.log(`You closed the tab.\n${surveyHint(seat)}`);
    else await showTurn(seat, patience);
  },

  look: (words, options, patience) => showTurn(readSeat(options), patience),

  async survey(words, options) {
    const seat = readSeat(options);
    const { again, overall, best, worst, confusing } = options;
    await post(seat.url, '/survey', {
      token: seat.token, again, overall, best, worst, confusing,
      tellFriend: options['tell-friend'], nearlyQuit: options['nearly-quit'],
      prefer: options.prefer, preferWhy: options['prefer-why'],
    });
    console.log('Thank you. You are done.');
  },
};

runMain(async () => {
  const { words: [command, ...words], options } = parseArgs(process.argv.slice(2), {
    allowed: ['url', 'name', 'dir', 'patience', 'say', 'feel', 'fun', 'mood', 'wish',
      'again', 'tell-friend', 'overall', 'best', 'worst', 'confusing', 'nearly-quit', 'prefer', 'prefer-why'],
    lists: ['arg'],
  });
  if (!Object.hasOwn(commands, command ?? '')) throw new UserError(USAGE);
  await commands[command](words, options, numberOption(options, 'patience', 110, { min: 0 }));
});
