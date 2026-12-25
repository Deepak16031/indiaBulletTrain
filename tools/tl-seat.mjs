// A seat in the real 3D game for a player who thinks slowly: one step at a time over HTTP, while the page's time stands still in between. How to use it: TL-SEAT.md
//   node tools/serve.mjs 5086 &      node tools/tl-seat.mjs --url http://localhost:5086 --port 8960 --name Riya --log <folder> [--speed 1]
// The player gets what a phone shows: a picture, the words and the buttons on it. The game's state is read once, to know that the coach is ready, and never told.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { chromium } from 'playwright';
const av = process.argv.slice(2), val = (k, d) => { const i = av.indexOf(`--${k}`); return i < 0 ? d : av[i + 1]; }, AT = val('at', ''), FROM = val('from', 'train'), /* --from start: the site's first screen instead of a seat in the train: a first-time visitor */ /* --at 2026-12-26T09:55:00Z: the page's clock starts there, e.g. early in a trip, so that the train does not arrive during the match */ url = val('url', 'http://localhost:5086').replace(/\/$/, ''), port = +val('port', 8960), name = val('name', 'Player'), speed = +val('speed', 1) || 1, dir = path.resolve(val('log', `tl-seat-${port}`));
const W = 390, H = 844, STEP = 32, MOST = 6000, AFTER = { tap: 1500, hold: 500, tapAt: 2500, drag: 500 }, MOODS = ['happy', 'excited', 'tense', 'curious', 'neutral', 'confused', 'bored', 'annoyed', 'left-out'], KINDS = ['tap', 'hold', 'tapAt', 'stick', 'drag', 'wait'];
fs.mkdirSync(`${dir}/shots`, { recursive: true }); const LOG = `${dir}/log.jsonl`; if (fs.existsSync(LOG)) { console.error(`${LOG} is there already: give each player a new folder`); process.exit(1); }
const real0 = Date.now(), nap = ms => new Promise(r => setTimeout(r, ms)), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), num = v => typeof v === 'number' && Number.isFinite(v), pair = v => Array.isArray(v) && v.length === 2 && v.every(num);
const refuse = (text, more) => { throw Object.assign(new Error(text), { refused: true, more }); };

// ================================================================ the page, and its time
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio'] }), ctx = await browser.newContext({ viewport: { width: W, height: H }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }), p = await ctx.newPage(), cdp = await ctx.newCDPSession(p);
let page0 = 0, step = 0, closing = false; const errors = []; p.on('pageerror', e => errors.push(e.message));
const log = o => fs.appendFileSync(LOG, `${JSON.stringify({ name, ...o, realTime: Date.now() - real0 })}\n`), pageTime = async () => await p.evaluate(() => Date.now()) - page0, frames = () => p.evaluate(() => window.LINE?.frames ?? 0);
// Playwright's clock holds Date, performance.now, timers and requestAnimationFrame. CSS and Web Animations go by the browser's own time: they are held here, and moved by the same amount
const animate = dt => p.evaluate(dt => { const held = window.__seatHeld ||= new WeakSet(); for (const a of document.getAnimations()) { try { if (a.playState === 'finished' || a.playState === 'idle') continue; const isNew = !held.has(a); if (isNew) { held.add(a); a.pause(); if (window.__seatOn) a.currentTime = 0; } const end = a.effect?.getComputedTiming().endTime ?? Infinity, t = (+a.currentTime || 0) + (isNew && window.__seatOn ? 0 : dt * (a.playbackRate || 1)); if (t >= end) a.finish(); else a.currentTime = t; } catch { } } window.__seatOn = true; }, dt);
// not faster than --speed times real time: what the page loads or works out beside the game would come too late otherwise
async function run(ms) { const t0 = Date.now(); let gone = 0; while (gone < Math.round(ms)) { const d = Math.min(STEP, Math.round(ms) - gone); await p.clock.runFor(d); await animate(d); gone += d; const early = gone / speed - (Date.now() - t0); if (early > 1) await nap(early); } }

async function board() {
  await p.clock.install(AT ? { time: new Date(AT) } : undefined); await p.goto(FROM === 'start' ? url : `${url}/#party`); await p.waitForFunction(() => window.LINE?.ready, null, { timeout: 90000 }); if (FROM === 'start') { await nap(2500); await p.clock.pauseAt(await p.evaluate(() => Date.now()) + 50); await animate(0); page0 = await p.evaluate(() => Date.now()); await run(200); return; }
  const pt = p.locator('section.pt'); await nap(500); await pt.getByRole('button', { name: /^(Get on|Join)/ }).first().click({ timeout: 20000 }); await nap(400); const n = pt.getByRole('button', { name: /^Join the train/ }); if (await n.isVisible().catch(() => false)) await n.click(); /* older versions of the site ask once more */
  await p.waitForFunction(() => window.COACH?.session?.state.you && COACH.people[COACH.session.state.you.seat]?.on && COACH.cars.list[3].plan && COACH.cars.list[5].plan, null, { timeout: 60000 }); await nap(2500);
  await p.clock.pauseAt(await p.evaluate(() => Date.now()) + 50); await animate(0); page0 = await p.evaluate(() => Date.now()); await run(200);
}

// ================================================================ what is on the screen: only what can be seen there, nothing that is hidden, faded out or covered
const read = () => p.evaluate(() => {
  const all = document.createElement('style'); all.textContent = '*{pointer-events:auto!important}'; document.head.append(all); // labels let taps through: for the question "what lies on top here" they may not
  try {
    const alpha = c => { const m = /rgba?\(([^)]+)\)/.exec(c); return m ? +(m[1].split(/[ ,/]+/)[3] ?? 1) : 1; }, solid = e => { if (e.tagName === 'CANVAS' || e.tagName === 'IMG') return true; const s = getComputedStyle(e); return alpha(s.backgroundColor) > .6 && +s.opacity > .6; };
    const faded = e => { let o = 1; for (let x = e; x; x = x.parentElement) { const s = getComputedStyle(x); if (s.visibility === 'hidden' && x === e || s.display === 'none') return true; o *= +s.opacity; } return o < .25; };
    const onTop = (e, x, y) => { if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) return false; for (const q of document.elementsFromPoint(x, y)) { if (q === e || e.contains(q)) return true; if (q.contains(e)) return true; if (solid(q)) return false; } return false; };
    const inBox = (e, x, y) => { for (let q = e; q; q = q.parentElement) { const s = getComputedStyle(q); if (/(auto|scroll|hidden|clip)/.test(s.overflowX + s.overflowY)) { const b = q.getBoundingClientRect(); if (b.width && (x < b.left || x > b.right || y < b.top || y > b.bottom)) return false; } } return true; };
    const seen = (e, b) => { const x = b.left + b.width / 2, y = b.top + b.height / 2; return b.width > 2 && b.height > 2 && !faded(e) && inBox(e, x, y) && onTop(e, x, y); }, clean = t => t.replace(/\s+/g, ' ').trim();
    const written = root => { const out = [], w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); for (let n; n = w.nextNode();) { const t = clean(n.data), e = n.parentElement; if (!t || !e || e.closest('script,style,noscript,title')) continue; const r = document.createRange(); r.selectNodeContents(n); const b = r.getBoundingClientRect(); if (seen(e, b)) out.push({ text: t, e, b }); } return out; };
    const buttons = [], own = new Map(); for (const e of document.querySelectorAll('button,a[href],[role=button],input,select,textarea,summary')) { const b = e.getBoundingClientRect(); if (!seen(e, b)) continue; const words = written(e).map(q => q.text).join(' '), text = words || clean(e.value || e.placeholder || '') || '(icon)'; own.set(e, 1); buttons.push({ text, x: Math.round(b.left + b.width / 2), y: Math.round(b.top + b.height / 2), enabled: !e.disabled && e.getAttribute('aria-disabled') !== 'true' }); }
    // the pieces of one line or label belong together: they are joined under the nearest block that holds them
    const groups = new Map(); for (const q of written(document.body)) { let g = q.e; while (g.parentElement && getComputedStyle(g).display.startsWith('inline') && !own.has(g)) g = g.parentElement; const o = groups.get(g); if (o) { o.t.push(q.text); o.l = Math.min(o.l, q.b.left); o.r = Math.max(o.r, q.b.right); o.y = Math.min(o.y, q.b.top); o.d = Math.max(o.d, q.b.bottom); } else groups.set(g, { t: [q.text], l: q.b.left, r: q.b.right, y: q.b.top, d: q.b.bottom }); }
    const texts = [...groups.values()].map(o => ({ text: o.t.join(' '), x: Math.round((o.l + o.r) / 2), y: Math.round((o.y + o.d) / 2) })).sort((a, b) => a.y - b.y || a.x - b.x), c = document.querySelector('.tl-banner:not([hidden]) .tl-clock');
    return { texts, buttons: buttons.sort((a, b) => a.y - b.y || a.x - b.x), clock: c && seen(c, c.getBoundingClientRect()) ? clean(c.textContent) : null };
  } finally { all.remove(); }
});
async function look() { await animate(0); const s = await read(), n = step + 1, shot = `${dir}/shots/${String(n).padStart(3, '0')}.png`; await p.screenshot({ path: shot }); step = n; return { step: n, shot, clock: s.clock, texts: s.texts, buttons: s.buttons }; }

// ================================================================ the hand
const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] }), same = t => String(t).replace(/\s+/g, ' ').trim().toLowerCase();
function check(o) {
  if (!o || typeof o !== 'object' || Array.isArray(o)) refuse('send a JSON object'); const k = KINDS.filter(q => o[q] !== undefined); if (k.length !== 1) refuse(`exactly one of: ${KINDS.join(', ')}`);
  if (typeof o.feel !== 'string' || !o.feel.trim()) refuse('feel is missing: a sentence in your own words'); if (!Number.isInteger(o.fun) || o.fun < 1 || o.fun > 5) refuse('fun is a whole number, 1 to 5'); if (!MOODS.includes(o.mood)) refuse(`mood is one of: ${MOODS.join(', ')}`); if (o.say !== undefined && typeof o.say !== 'string') refuse('say is a text');
  const v = o[k[0]]; if ((k[0] === 'tap' || k[0] === 'hold') && (typeof v !== 'string' || !v.trim())) refuse(`${k[0]} is the text of a button`); if (k[0] === 'hold' && !(num(o.ms) && o.ms > 0)) refuse('hold needs ms: how long the finger stays down'); if (k[0] === 'tapAt' && !(pair(v) && v[0] >= 0 && v[0] < W && v[1] >= 0 && v[1] < H)) refuse(`tapAt is [x, y] on the screen, ${W} by ${H}`);
  if (k[0] === 'stick' && !(pair(v) && v.every(q => Math.abs(q) <= 1) && num(o.ms) && o.ms > 0)) refuse('stick is [dx, dy], each -1 to 1, with ms'); if (k[0] === 'drag' && !(pair(v) && (o.at === undefined || pair(o.at)))) refuse('drag is [dx, dy] in points of the screen'); if (k[0] === 'wait' && !(num(v) && v > 0)) refuse('wait is a time in ms'); return k[0];
}
async function act(o) {
  const k = check(o), v = o[k];
  if (k === 'tap' || k === 'hold') { const l = (await read()).buttons.filter(q => q.text !== '(icon)'), w = same(v), b = l.find(q => same(q.text) === w) || l.find(q => same(q.text).startsWith(w)); if (!b) refuse(`no button "${v}" on the screen`, { buttons: l.map(q => q.text) });
    if (k === 'hold') { const ms = clamp(o.ms, 1, MOST); await touch('touchStart', b.x, b.y); try { await run(ms); } finally { await touch('touchEnd'); } await run(AFTER.hold); return Math.round(ms) + AFTER.hold; } await p.touchscreen.tap(b.x, b.y); await run(AFTER.tap); return AFTER.tap; }
  if (k === 'tapAt') { await p.touchscreen.tap(v[0], v[1]); await run(AFTER.tapAt); return AFTER.tapAt; }
  if (k === 'wait') { const ms = clamp(v, 1, MOST); await run(ms); return Math.round(ms); }
  if (k === 'stick') {
    const c = await p.evaluate(() => { const e = document.querySelector('.pt-stick'), b = e?.getBoundingClientRect(); if (!b?.width) return null; const x = b.left + b.width / 2, y = b.top + b.height / 2; return e.contains(document.elementFromPoint(x, y)) ? [x, y] : null; }); if (!c) refuse('there is no joystick on the screen now');
    const ms = clamp(o.ms, 1, MOST); await touch('touchStart', ...c); await touch('touchMove', c[0] + v[0] * 44, c[1] - v[1] * 44); try { await run(ms); } finally { await touch('touchEnd'); } await animate(0); return Math.round(ms);
  }
  const n = 10, dx = clamp(v[0], -W, W), dy = clamp(v[1], -H, H), x0 = o.at ? o.at[0] : clamp(W / 2 - dx / 2, 12, W - 12), y0 = o.at ? o.at[1] : clamp(H * .45 - dy / 2, 130, H - 260); // the finger starts so that its way fits on the screen
  await touch('touchStart', x0, y0); try { for (let i = 1; i <= n; i++) { await touch('touchMove', clamp(x0 + dx * i / n, 1, W - 1), clamp(y0 + dy * i / n, 1, H - 1)); await run(STEP); } } finally { await touch('touchEnd'); } await run(AFTER.drag - n * STEP); return AFTER.drag;
}

// ================================================================ HTTP: one request after the other
const base = `http://127.0.0.1:${port}`, BRIEF = `You are ${name}. ${FROM === 'start' ? 'You hold a phone with a web page open on it, and you use it as yourself.' : 'You hold a phone with a game on it, and you play it as yourself.'}

Time in the game stands still while you think. It only runs during your own action: a tap 1.5 s, a tap on the scene 2.5 s, a drag 0.5 s, the joystick, holding a button and waiting as long as you say (6000 ms at most).

LOOK (costs no time):
  curl -s ${base}/look
The answer has "shot", the path of a picture of the screen (${W} wide, ${H} high): open it and look, every time. "texts" is what is written on the screen with its place, "buttons" what can be pressed, "clock" the clock on the screen if there is one. A button called "(icon)" shows a picture and no words: touch it with tapAt.

ACT (the answer is a new look). One thing at a time:
  curl -s -X POST ${base}/act -d '{"tap":"<text of a button>","feel":"...","fun":3,"mood":"curious"}'
  curl -s -X POST ${base}/act -d '{"hold":"<text of a button>","ms":2500,"feel":"...","fun":3,"mood":"curious"}'   keep the button pressed that long, then let go
  curl -s -X POST ${base}/act -d '{"tapAt":[195,400],"feel":"...","fun":3,"mood":"curious"}'            touch the scene (or anything) at x,y
  curl -s -X POST ${base}/act -d '{"stick":[0,1],"ms":1500,"feel":"...","fun":3,"mood":"curious"}'      hold the joystick: [0,1] up, [0,-1] down, [1,0] right, [-1,0] left
  curl -s -X POST ${base}/act -d '{"drag":[120,0],"feel":"...","fun":3,"mood":"curious"}'               move a finger over the screen, in points: right and down are positive; "at":[x,y] says where it starts
  curl -s -X POST ${base}/act -d '{"wait":2000,"feel":"...","fun":3,"mood":"curious"}'
With every action, say honestly:
  feel   a sentence in your own words: how it is for you just now, and why you do this
  fun    1 (none) to 5 (a lot)
  mood   one of: ${MOODS.join(', ')}
  say    if you like: what you would say aloud
An apostrophe ends the text in the shell: write '\\'' for it.

END with the survey (it closes the game):
  curl -s -X POST ${base}/survey -d '{"again":"...","tellFriend":"...","overall":3,"best":"...","worst":"...","confusing":"...","couldNotFind":"..."}'
again: would you play again? tellFriend: what would you tell a friend? overall: 1 to 5.
If you would really put the phone away before the end:
  curl -s -X POST ${base}/quit -d '{"why":"..."}'

Nobody explains the game to you. What it is and how it goes, you find out from the screen.
`;
const SURVEY = ['again', 'tellFriend', 'overall', 'best', 'worst', 'confusing', 'couldNotFind'], body = async q => { let s = ''; for await (const c of q) { s += c; if (s.length > 2e5) refuse('too long'); } try { return JSON.parse(s); } catch { refuse('this is not JSON'); } };
async function answer(q, r) {
  const at = `${q.method} ${q.url.split('?')[0]}`, send = (code, o) => new Promise(done => r.writeHead(code, { 'content-type': 'application/json; charset=utf-8' }).end(`${JSON.stringify(o, null, 1)}\n`, done));
  try {
    if (at === 'GET /brief') return r.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' }).end(BRIEF);
    if (closing) return await send(410, { error: 'the game is closed' });
    if (at === 'GET /look') { const l = await look(); log({ kind: 'look', step: l.step, pageTime: await pageTime(), clock: l.clock, shot: l.shot, texts: l.texts.map(t => t.text) }); return await send(200, l); }
    if (at === 'POST /act') { const o = await body(q), from = await pageTime(), f0 = await frames(), t0 = Date.now(), ran = await act(o), took = Date.now() - t0, drawn = await frames() - f0, l = await look(); log({ kind: 'act', step: l.step, act: o, from, ran, took, drawn, pageTime: await pageTime(), clock: l.clock, shot: l.shot, texts: l.texts.map(t => t.text), ...(errors.length ? { errors: errors.splice(0) } : {}) }); return await send(200, l); }
    if (at === 'POST /survey' || at === 'POST /quit') {
      const o = await body(q), kind = at.slice(6), need = kind === 'quit' ? ['why'] : SURVEY, no = need.filter(k => o?.[k] === undefined || o[k] === ''); if (no.length) refuse(`still missing: ${no.join(', ')}`);
      const l = await look(); closing = true; log({ kind, step: l.step, ...Object.fromEntries(need.map(k => [k, o[k]])), pageTime: await pageTime(), clock: l.clock, shot: l.shot }); await send(200, { done: true }); return void end(0);
    }
    await send(404, { error: 'GET /brief, GET /look, POST /act, POST /survey, POST /quit' });
  } catch (e) { if (!e.refused) { console.error(e); log({ kind: 'error', text: e.message }); } if (!r.headersSent) await send(e.refused ? 400 : 500, { error: e.message, ...e.more }); }
}
let ended = false; async function end(code) { if (ended) return; ended = closing = true; server.close(); await browser.close().catch(() => { }); process.exit(code); }
let queue = Promise.resolve(); const server = http.createServer((q, r) => { queue = queue.then(() => answer(q, r)).catch(e => console.error(e)); });
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => end(0)); browser.on('disconnected', () => { if (!ended) { console.error('the browser is gone'); process.exit(1); } });
server.on('error', e => { console.error(e.message); end(1); });
try { await board(); } catch (e) { console.error('could not get aboard:', e.message); await p.screenshot({ path: `${dir}/shots/not-aboard.png` }).catch(() => { }); await browser.close(); process.exit(1); }
server.listen(port, '127.0.0.1', () => console.log(`${name} is aboard: ${base}/brief`));
