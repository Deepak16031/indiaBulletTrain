// Hosts one game over HTTP. Players join, from the command line or from the page
// at /, then every step waits until all present players have moved, or until the
// wait is over.
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { join } from 'node:path';
import { botNames, createGame } from './engine.mjs';
import { readDiary, readMove, readSurvey } from './diary.mjs';
import { botOf, checkPlayerCount, paramsOf, variantOf } from './rules.mjs';
import { clock, UserError } from './util.mjs';
import { sendJson, sendPage, watchState } from './watch.mjs';

const HOLD_MS = 20_000; // how long one request for the next turn stays open
const MAX_BODY = 64 * 1024;
const MIN_AWAY_MS = 1000; // shorter than this is a page refresh, not a look-away
const MISSED_STEPS = 2; // hidden, silent and late this often in a row: the page is gone
const WATCH_LINGER_MS = 3000; // lets the spectator page fetch the last survey
const DAY_MS = 24 * 3600 * 1000;

const webPage = (name) => readFileSync(join(import.meta.dirname, '..', 'web', name));

/** This computer's address on the local network. */
function lanAddress() {
  // Wi-Fi and cable before VPN tunnels and virtual machines, which phones cannot reach.
  const isPhysical = (name) => /^(en|eth|wl)/.test(name);
  const isHome = ({ address }) => /^(192\.168|10|172\.(1[6-9]|2\d|3[01]))\./.test(address);
  const rank = ([name, a]) => (isPhysical(name) ? 2 : 0) + (isHome(a) ? 1 : 0);
  const [found] = Object.entries(networkInterfaces())
    .flatMap(([name, list]) => list.map((a) => [name, a]))
    .filter(([, a]) => a.family === 'IPv4' && !a.internal)
    .sort((a, b) => rank(b) - rank(a))
    .map(([, a]) => a);
  if (!found) throw new UserError('--lan: this computer has no network address');
  return found.address;
}

/**
 * bots: list of policy names, one per bot.
 * lan: let others on the same network in. watch: serve the spectator page.
 * waitMs and surveyMs are longer when a person has joined, unless given.
 * closeMs: how long a person's page may be closed before that is a quit.
 * Resolves, once listening, to {url, lanUrl, watchUrl, runDir, done, stop}. `done`
 * resolves when the game is over and all surveys are in, or surveyMs after the end.
 */
export async function startHost({
  rules, players, bots = [], variant = 'baseline', seed = 1, port = 0,
  waitMs, joinMs = 600_000, surveyMs, closeMs = 60_000, runsDir = 'runs', lan = false, watch = false,
}) {
  checkPlayerCount(rules, players);
  variantOf(rules, variant);
  bots.forEach((policy) => botOf(rules, policy));
  const address = lan ? lanAddress() : null;
  const openSeats = players - bots.length;
  if (openSeats < 1) throw new UserError('At least one seat must be left for a player. For bots alone, use sweep.mjs.');

  // The variant is not part of the run's name: players may see it in a path.
  const stamp = new Date().toISOString().replace(/\D/g, '').slice(0, 14);
  const run = `${rules.name}-${stamp}-${randomUUID().slice(0, 4)}`;
  const runDir = join(runsDir, run);

  const playPage = webPage('play.html');
  const watchPage = watch ? webPage('watch.html') : null;
  const watchPath = `/watch/${randomUUID()}`;
  const people = new Map(); // token -> person, see joinGame
  const waiting = new Set(); // requests to wake when something changes
  const { promise: done, resolve: finished, reject: failed } = Promise.withResolvers();
  let game = null;
  let submitted = new Map();
  let stepTimer = null;
  let stepEndsAt = 0;
  let endTimer = null;

  // Asked after every game of two rounds, so that the question does not give away that the rules differed.
  const { rounds } = paramsOf(rules, variant);
  const hasTwoRounds = (Array.isArray(rounds) ? rounds.length : rounds) === 2;

  const isHuman = (person) => person.source === 'human';
  const present = () => [...people.values()].filter((p) => !game.isGone(p.id));
  const withPeople = (longer, shorter) => ([...people.values()].some(isHuman) ? longer : shorter);

  function wakeAll() {
    for (const wake of waiting) wake();
    waiting.clear();
  }

  function start() {
    // Seats go by name and not by order of arrival, so that the same people
    // with the same seed get the same roles in every variant.
    const joined = [...people.values()].sort((a, b) => (a.name < b.name ? -1 : 1));
    const names = botNames(bots.length, joined.map((p) => p.name));
    const seats = [
      ...joined.map((p) => ({ name: p.name, kind: 'player', source: p.source })),
      ...bots.map((policy, i) => ({ name: names[i], kind: 'bot', policy })),
    ].map((seat, i) => ({ id: `p${i + 1}`, ...seat }));
    joined.forEach((p, i) => { p.id = seats[i].id; });
    mkdirSync(runDir, { recursive: true });
    const file = join(runDir, 'log.jsonl');
    game = createGame({
      rules, variant, seed, seats, run, spectate: true,
      onEntry: (entry) => appendFileSync(file, `${JSON.stringify(entry)}\n`),
    });
    openStep();
  }

  function openStep() {
    submitted = new Map();
    if (game.over) {
      clearInterval(presenceTimer);
      [...people.values()].forEach(endAway);
      endTimer = setTimeout(close, surveyMs ?? withPeople(300_000, 120_000));
    } else {
      const wait = waitMs ?? withPeople(180_000, 90_000);
      stepTimer = setTimeout(resolveStep, wait);
      stepEndsAt = Date.now() + wait;
    }
    wakeAll();
  }

  function resolveStep() {
    clearTimeout(stepTimer);
    try {
      const players = present();
      for (const person of players) if (!submitted.has(person.id)) person.missed += 1;
      const outcome = game.play(submitted);
      for (const person of players) person.news.push(...newsFor(person.id, outcome));
      openStep();
    } catch (error) {
      failed(error); // the rules are broken: better to stop than to hang
    }
  }

  function resolveIfReady() {
    if (present().every((p) => submitted.has(p.id))) resolveStep();
  }

  // --- People at the page: looking away and leaving, as they really happen ---

  /** Any sign of life from a person's page. */
  function touch(person) {
    person.lastSeen = Date.now();
    person.closedAt = null;
    person.missed = 0;
  }

  function startAway(person) {
    if (person.away || !game || game.over || game.isGone(person.id)) return;
    person.away = { since: Date.now(), step: game.step, t: game.step * rules.tick };
  }

  function endAway(person) {
    if (!person.away) return;
    const { since, step, t } = person.away;
    person.away = null;
    const ms = Date.now() - since;
    if (ms >= MIN_AWAY_MS) game.record({ type: 'away', step, t, player: person.id, source: person.source, ms });
  }

  /** The page says whether it is visible, hidden or closed; the answer tells it whether its screen is old. */
  function presence(person, { state }) {
    if (!isHuman(person)) return { error: 'Only the page reports this.' };
    if (state === 'closed') person.closedAt = Date.now();
    // A closing page reports "closed" and then "hidden": that must not reopen it.
    else if (state === 'visible' || !person.closedAt) touch(person);
    if (state === 'visible') endAway(person);
    else startAway(person);
    return { step: game?.step ?? null, over: Boolean(game?.over) };
  }

  /** Has this person closed the page, as far as one can tell from here? */
  function hasLeft(person) {
    const now = Date.now();
    if (person.closedAt) return now - person.closedAt > closeMs;
    // A phone freezes a hidden page, so silence alone proves nothing then.
    if (person.away) return person.missed >= MISSED_STEPS;
    return now - person.lastSeen > closeMs;
  }

  function checkPresence() {
    if (!game || game.over) return;
    const leaving = present().filter((p) => isHuman(p) && !submitted.has(p.id) && hasLeft(p));
    if (!leaving.length) return;
    for (const person of leaving) {
      endAway(person);
      submitted.set(person.id, { action: 'quit', closed: true });
    }
    resolveIfReady();
  }

  // --- The game as players see it ---

  const nameOf = (id) => game.log[0].players.find((p) => p.id === id).name;

  /** What a player notices of a step. Who looked away only notices what happened to them. */
  function newsFor(id, { events, says, moves }) {
    const seen = events.filter((e) => !e.to || e.to.includes(id));
    const heard = says.filter((s) => s.player !== id && s.text !== null).map((s) => `${nameOf(s.player)} says: "${s.text}"`);
    const unheard = says.some((s) => s.player === id && s.text === null) ? ['Nobody heard what you said.'] : [];
    if (!moves[id].away) return [...seen.map((e) => e.text), ...heard, ...unheard];
    const mine = seen.filter((e) => e.who?.includes(id)).map((e) => e.text);
    const missed = seen.length - mine.length + heard.length;
    const lines = [submitted.has(id)
      ? 'You looked away for a moment.'
      : `You looked away: no move came from you in time, so you did "${moves[id].action}".`];
    if (missed) lines.push(`You missed ${missed} other thing${missed > 1 ? 's' : ''}.`);
    return [...lines, ...mine, ...unheard];
  }

  /** What to print for a player now, or null when they have to wait. */
  function turnOf(person) {
    if (!game) return null;
    if (game.isGone(person.id)) return { left: true, over: game.over, surveyed: person.surveyed };
    if (!game.over && submitted.has(person.id)) return null;
    const view = game.viewOf(person.id);
    return {
      step: game.step, time: clock(game.step * rules.tick), news: person.news,
      screen: view.screen, actions: view.actions.map(({ id, label, args }) => ({ id, label, args })),
      over: game.over, surveyed: person.surveyed,
      ...(game.over ? { compareRounds: hasTwoRounds } : { leftMs: Math.max(0, stepEndsAt - Date.now()) }),
    };
  }

  /** How many the game is waiting for: to join, or to move. */
  function waitingFor() {
    return game ? present().filter((p) => !submitted.has(p.id)).length : openSeats - people.size;
  }

  async function nextTurn(person, { hold = HOLD_MS }) {
    const until = Date.now() + Math.min(HOLD_MS, Number(hold) || 0);
    for (;;) {
      const turn = turnOf(person);
      if (turn) return turn;
      const left = until - Date.now();
      if (left <= 0) return { waiting: true, started: Boolean(game), waitingFor: waitingFor() };
      await new Promise((wake) => {
        const timer = setTimeout(() => { waiting.delete(woken); wake(); }, left);
        const woken = () => { clearTimeout(timer); wake(); };
        waiting.add(woken);
      });
    }
  }

  function joinGame({ name, source }) {
    const called = String(name ?? '').trim();
    if (!/^[\p{L}\p{N}_-]{1,20}$/u.test(called)) return { error: 'A name is 1 to 20 letters, digits, - or _' };
    if (game || people.size >= openSeats) return { error: 'The game is full.' };
    if ([...people.values()].some((p) => p.name.toLowerCase() === called.toLowerCase())) return { error: `There is already a ${called}. Take another name.` };
    const token = randomUUID();
    people.set(token, {
      name: called, source: source === 'human' ? 'human' : 'agent', id: null, news: [], surveyed: false,
      lastSeen: Date.now(), closedAt: null, away: null, missed: 0,
    });
    if (people.size === openSeats) {
      clearTimeout(joinTimer);
      try {
        start();
      } catch (error) {
        failed(error);
      }
    }
    return { token };
  }

  function act(person, body) {
    if (!game) return { error: 'The game has not started yet.' };
    if (game.isGone(person.id)) return { error: 'You closed the tab: the game goes on without you.' };
    const { diary, error } = readDiary(body, { wordless: isHuman(person) });
    if (error) return { error };
    const about = { player: person.id, source: person.source, action: body.action, ...diary };
    if (isHuman(person) && body.thinkMs >= 0 && body.thinkMs < DAY_MS) about.thinkMs = Math.round(body.thinkMs);
    // The page sends "neutral" when a person chose no mood. The log keeps the two apart.
    if (isHuman(person) && body.moodSkipped === true) about.moodSkipped = true;
    if (game.over || body.step !== game.step) {
      // The step went by without this move. The feeling still counts.
      if (!Number.isInteger(body.step) || body.step < 0 || body.step > game.step) return { error: 'Look at your screen first: play.mjs look' };
      game.record({ type: 'diary', step: body.step, t: body.step * rules.tick, ...about, late: true });
      return { late: true };
    }
    if (submitted.has(person.id)) return { error: 'You have already moved. Use "look" to wait for what happens.' };
    const { move, error: refused } = readMove(body, game.viewOf(person.id).actions);
    if (refused) return { error: refused };
    game.record({ type: 'diary', step: game.step, t: game.step * rules.tick, ...about });
    submitted.set(person.id, move);
    person.news = [];
    if (move.action === 'quit') endAway(person);
    resolveIfReady();
    return { quit: move.action === 'quit' };
  }

  function takeSurvey(person, body) {
    const leaving = submitted.get(person.id)?.action === 'quit';
    if (!game || !(game.over || leaving || game.isGone(person.id))) return { error: 'The survey comes when the game is over, or after you quit.' };
    if (person.surveyed) return { error: 'You have already answered the survey.' };
    const { survey, error } = readSurvey(body, { wordless: isHuman(person) });
    if (error) return { error };
    person.surveyed = true;
    game.record({ type: 'survey', player: person.id, source: person.source, ...survey });
    closeIfComplete();
    return { ok: true };
  }

  function closeIfComplete() {
    if (game?.over && [...people.values()].every((p) => p.surveyed)) close();
  }

  const routes = {
    '/join': (person, body) => joinGame(body),
    '/turn': nextTurn,
    '/presence': presence,
    '/act': act,
    '/survey': takeSurvey,
  };

  /** The pages. Everything unknown, a wrong spectator key included, is a plain 404. */
  function answerGet(url, response) {
    const { pathname, searchParams } = new URL(url, 'http://localhost');
    if (pathname === '/') return sendPage(response, playPage);
    if (watch && pathname === watchPath) return sendPage(response, watchPage);
    if (watch && pathname === `${watchPath}/state`) {
      // Live to the last survey: the page then finds the server gone.
      return sendJson(response, 200, watchState(game?.log ?? [], { from: Number(searchParams.get('from')), live: true }));
    }
    return sendJson(response, 404, { error: 'No such page' });
  }

  const server = createServer(async (request, response) => {
    const send = (status, body) => sendJson(response, status, body);
    try {
      if (request.method === 'GET') return answerGet(request.url, response);
      const route = Object.hasOwn(routes, request.url) ? routes[request.url] : null;
      if (request.method !== 'POST' || !route) return send(404, { error: 'No such page' });
      const body = await readBody(request);
      const person = people.get(body.token);
      if (!person && request.url !== '/join') return send(403, { error: 'This game does not know you. Join first.' });
      if (person && request.url !== '/presence') touch(person);
      const answer = await route(person, body);
      return send(answer.error ? 400 : 200, answer);
    } catch (error) {
      return send(400, { error: `Bad request: ${error.message}` });
    }
  });

  let closed = false;
  function shutDown() {
    closed = true;
    [joinTimer, stepTimer, endTimer].forEach(clearTimeout);
    clearInterval(presenceTimer);
    wakeAll();
    server.close();
    // Let the last answers get out before cutting what is left.
    setTimeout(() => server.closeAllConnections(), 300).unref();
  }

  function close() {
    if (closed) return;
    closed = true;
    writeFileSync(join(runDir, 'done'), `${game.log.find((e) => e.type === 'end').reason}\n`);
    setTimeout(() => {
      shutDown();
      finished({ runDir });
    }, watch ? WATCH_LINGER_MS : 0);
  }

  /** Ends early, from outside. The log then says so, and there is no `done` file. */
  function stop() {
    if (closed) return;
    game?.finish('stopped');
    shutDown();
    finished({ runDir, stopped: true });
  }

  const joinTimer = setTimeout(() => {
    failed(new UserError(`Only ${people.size} of ${openSeats} players joined in time. Giving up.`));
  }, joinMs);
  const presenceTimer = setInterval(checkPresence, Math.min(5000, closeMs / 4));
  // Nobody may be listening yet when the game breaks.
  done.catch(shutDown);

  await new Promise((listening, refused) => {
    server.once('error', (error) => {
      clearTimeout(joinTimer);
      clearInterval(presenceTimer);
      refused(error.code === 'EADDRINUSE' ? new UserError(`Port ${port} is taken`) : error);
    });
    server.listen(port, lan ? '0.0.0.0' : '127.0.0.1', listening);
  });
  const urlOn = (host) => `http://${host}:${server.address().port}`;
  const url = urlOn('127.0.0.1');
  const lanUrl = lan ? urlOn(address) : null;
  return { url, lanUrl, watchUrl: watch ? (lanUrl ?? url) + watchPath : null, runDir, done, stop };
}

async function readBody(request) {
  let text = '';
  for await (const chunk of request.setEncoding('utf8')) {
    text += chunk;
    if (text.length > MAX_BODY) throw new Error('too long');
  }
  return JSON.parse(text || '{}');
}
