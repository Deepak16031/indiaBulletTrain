// node server/test.mjs            (needs dist/: run `node tools/pack.mjs` first; takes about five minutes)
// Starts `wrangler dev` on a free port a few times, talks to it like browsers do, prints one line per check, and stops
// every process it started. Nothing is deployed and no Cloudflare account is touched. The runs:
//   1 the host with the stand-in engine (server/stub/engine.js, swapped in with --alias: its ticks can be paced), a stand-in for the rules of Ticketless laid over it
//     (server/stub/ticketless.js), and test hooks
//   2 the host with the real engine (src/party/engine.js), as bundled for the site, and test hooks
//   3 the same bundle without hooks, as deployed, beside the plain static site the project was before
//   4 with TURN keys and PUBLIC_VOICE on    5 with PARTY off
//   --quick     leave out the two-minute measurements of wake-ups and storage rows
//   --only=2,3  only these runs (0: the dry runs and the replayed trips)
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import net from 'node:net'; import http from 'node:http'; import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import * as L from './logic.js';
import * as R from '../src/party/engine.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), quick = process.argv.includes('--quick');
const only = (process.argv.find(a => a.startsWith('--only=')) || '').slice(7).split(',').filter(Boolean), want = n => !only.length || only.includes(String(n));
const wrangler = path.join(root, 'node_modules', '.bin', 'wrangler'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'line508-'));
const sleep = ms => new Promise(r => setTimeout(r, ms)), started = [];
let bad = 0, done = 0; const ok = (name, cond, more = '') => { done++; if (!cond) bad++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${more && !cond ? '\n      ' + String(more).slice(0, 600) : ''}`); return cond; };
const note = t => console.log(`      ${t}`);
const check = async (name, fn) => { try { const r = await fn(); ok(name, r === true || r === undefined, typeof r === 'string' ? r : JSON.stringify(r)); } catch (e) { ok(name, false, e?.stack || e); } };

// ---- processes ---------------------------------------------------------------------------------------------------
const freePort = from => new Promise(res => { const s = net.createServer(); s.once('error', () => res(freePort(from + 1))); s.listen(from, '127.0.0.1', () => s.close(() => res(from))); });
async function serve(label, { vars = {}, cwd = root, args = [], persist = path.join(tmp, label) } = {}) {
  const port = await freePort(+process.env.PORT || 8787), log = path.join(tmp, label + '.log'), out = fs.openSync(log, 'a');
  const a = ['dev', '--port', String(port), '--ip', '127.0.0.1', '--persist-to', persist, '--show-interactive-dev-session=false', ...args, ...Object.entries(vars).flatMap(([k, v]) => ['--var', `${k}:${v}`])];
  const child = spawn(wrangler, a, { cwd, detached: true, stdio: ['ignore', out, out], env: { ...process.env, WRANGLER_SEND_METRICS: 'false', WRANGLER_HIDE_BANNER: 'true', CI: '1' } });
  const me = { label, port, pid: child.pid, base: `http://127.0.0.1:${port}`, log, persist, stop: async () => { try { process.kill(-child.pid, 'SIGTERM'); } catch { /* gone */ } for (let i = 0; i < 50 && !(await portFree(port)); i++) await sleep(100); if (!(await portFree(port))) { try { process.kill(-child.pid, 'SIGKILL'); } catch { /* gone */ } await sleep(300); } me.stopped = true; } };
  started.push(me);
  for (let i = 0; i < 150; i++) { try { const r = await fetch(me.base + '/', { signal: AbortSignal.timeout(1000) }); if (r.status < 500) return me; } catch { /* not yet */ } await sleep(200); }
  throw new Error(`${label}: wrangler dev did not start; see ${log}\n${fs.readFileSync(log, 'utf8').slice(-1500)}`);
}
const portFree = port => new Promise(res => { const c = net.connect(port, '127.0.0.1'); c.once('connect', () => { c.destroy(); res(false); }); c.once('error', () => res(true)); });
// Runs 1, 2 and 4 take a while, and `wrangler dev` restarts the Worker whenever a source file changes. So they run on a copy of
// the sources made at the start, with the site's own config in which only the paths differ (and, for run 1, the engine module is
// the stand-in: wrangler's `alias`, which `wrangler dev` takes only from a config file). Runs 3 and 5 use wrangler.jsonc itself.
let snap = null;
function config({ stub = false } = {}) {
  if (!snap) { snap = path.join(tmp, 'snap'); for (const d of ['server', 'src/core', 'src/party']) fs.cpSync(path.join(root, d), path.join(snap, d), { recursive: true }); }
  const text = fs.readFileSync(path.join(root, 'wrangler.jsonc'), 'utf8'); let json = '', str = false;
  for (let i = 0; i < text.length; i++) { const c = text[i]; if (str) { json += c; if (c === '\\') json += text[++i]; else if (c === '"') str = false; } else if (c === '"') { str = true; json += c; } else if (c === '/' && text[i + 1] === '/') { while (i < text.length && text[i] !== '\n') i++; json += '\n'; } else json += c; }
  const cfg = JSON.parse(json.replace(/,(\s*[}\]])/g, '$1')); delete cfg.$schema;
  cfg.main = path.join(snap, cfg.main); cfg.assets.directory = path.join(root, cfg.assets.directory); if (stub) {
    const both = path.join(snap, 'server', 'both.js'); cfg.alias = { './engine.js': both };
    fs.writeFileSync(both, "import * as B from './stub/engine.js'; import { wrap } from './stub/ticketless.js'; export const { V, create, apply, due, view, count } = wrap(B);\n");
  }
  const file = path.join(snap, stub ? 'wrangler.stub.json' : 'wrangler.json'); fs.writeFileSync(file, JSON.stringify(cfg, null, 2)); return ['-c', file];
}
const reloaded = S => { let n = 0; try { n = (fs.readFileSync(S.log, 'utf8').match(/Reloading local server/g) || []).length; } catch { /* no log */ } if (n) note(`NOTE: a source file changed while this run was going (somebody edited it): wrangler dev restarted the Worker ${n} time(s), which can fail checks here that have nothing to do with the code. Run it again.`); };
async function stopAll() { for (const s of started) if (!s.stopped) await s.stop(); }
process.on('SIGINT', async () => { await stopAll(); process.exit(130); });

// ---- a browser, as far as the server can tell --------------------------------------------------------------------
const key = () => crypto.randomBytes(16).toString('hex');
class Client {
  constructor(base, pathAndQuery) {
    this.got = []; this.waiters = []; this.code = null; this.raw = [];
    this.ws = new WebSocket(base.replace('http', 'ws') + pathAndQuery);
    this.opened = new Promise((res, rej) => { this.ws.onopen = () => res(this); this.ws.onerror = () => rej(new Error('socket refused: ' + pathAndQuery)); });
    this.closed = new Promise(res => { this.ws.onclose = e => { this.code = e.code; res(e.code); for (const w of this.waiters.splice(0)) w.rej(new Error(`closed (${e.code}) while waiting for ${w.what}`)); }; });
    this.ws.onmessage = e => { this.raw.push(e.data); let m; try { m = JSON.parse(e.data); } catch { m = { t: '?', raw: e.data }; } this.hook?.(m); const i = this.waiters.findIndex(w => w.pred(m)); if (i >= 0) this.waiters.splice(i, 1)[0].res(m); else this.got.push(m); };
  }
  send(m) { this.ws.send(typeof m === 'string' || m instanceof Uint8Array ? m : JSON.stringify(m)); }
  // the next message of this kind (also one that has arrived already)
  next(what, ms = 4000) {
    const pred = typeof what === 'function' ? what : m => m.t === what, i = this.got.findIndex(pred); if (i >= 0) return Promise.resolve(this.got.splice(i, 1)[0]);
    return new Promise((res, rej) => { const w = { pred, res: m => { clearTimeout(timer); res(m); }, rej: e => { clearTimeout(timer); rej(e); }, what: String(what) }; const timer = setTimeout(() => { this.waiters.splice(this.waiters.indexOf(w), 1); rej(new Error(`nothing like ${what} within ${ms} ms; got ${JSON.stringify(this.got).slice(0, 300)}`)); }, ms); this.waiters.push(w); });
  }
  async none(what, ms = 700) { const pred = typeof what === 'function' ? what : m => m.t === what; await sleep(ms); return !this.got.some(pred); }
  async hello(k = key(), name = { title: 'chai_inspector', tag: 'dm' }, v = 1) { this.key = k; await this.opened; this.send({ t: 'hello', key: k, name, v }); return this.next('welcome'); }
  close() { try { this.ws.close(); } catch { /* closed */ } return this.closed; }
}
const join = async (S, at, k, name) => { const c = new Client(S.base, at); c.welcome = await c.hello(k, name); return c; };
// what a refused socket says: a browser cannot see it, a test can
const status = (S, at, headers = {}) => new Promise((res, rej) => { const r = http.request(S.base + at, { headers: { connection: 'Upgrade', upgrade: 'websocket', 'sec-websocket-version': '13', 'sec-websocket-key': crypto.randomBytes(16).toString('base64'), ...headers } }); r.on('response', x => { x.resume(); res(x.statusCode); }); r.on('upgrade', (x, sock) => { sock.destroy(); res(101); }); r.on('error', rej); r.end(); });
const get = async (S, at, init) => { const r = await fetch(S.base + at, { redirect: 'manual', ...init }); const body = Buffer.from(await r.arrayBuffer()); let json = null; try { json = JSON.parse(body); } catch { /* not JSON */ } return { status: r.status, headers: r.headers, body, json }; };
// Every test rides its own train, months away, with the clock of that train moved to where the test needs it.
const now = () => Date.now() / 1000, first = L.tripAt(now()) + 1000 * L.HALF; let trains = 0;
function train(offset = 600, more = '') { const dep = first + (trains++) * L.HALF, skew = Math.round((dep + offset - now()) * 1000), q = `skew=${skew}${more ? '&' + more : ''}`; return { dep, q, coach: c => `/api/coach/${dep}/${c}?${q}`, debug: async (S, c) => (await get(S, `/api/coach/${dep}/${c}?debug&${q}`)).json, seat: async S => (await get(S, `/api/seat?train=${dep}&${q}`)).json, list: async S => (await get(S, `/api/debug/train?train=${dep}`)).json, trip: L.tripOf(dep) }; }
const stats = async (S, name) => ((await get(S, '/api/debug/stats')).json || {})[name] || {};
const party = () => 'p' + crypto.randomBytes(16).toString('hex');

// ---- the checks --------------------------------------------------------------------------------------------------
async function api(S) {
  await check('health answers', async () => { const r = await get(S, '/api/health'); return r.status === 200 && r.json.ok === true && r.json.v === 1 && Math.abs(r.json.now - now()) < 5 || r.json; });
  await check('flags: party and voice on, public voice off (no TURN keys)', async () => { const r = await get(S, '/api/flags'); const { now, ...f } = r.json; return JSON.stringify(f) === '{"party":true,"voice":true,"publicVoice":false,"v":1}' && Math.abs(now - Date.now() / 1000) < 5 || r.json; });
  await check('trains: three, three hours apart, the first not over, counts are numbers', async () => { const t = (await get(S, '/api/trains')).json.trains; return t.length === 3 && t[1].dep - t[0].dep === 10800 && t[0].arr + 600 > now() && t.every(x => L.tripOf(x.dep) && Number.isInteger(x.aboard) && typeof x.open === 'boolean') || t; });
  await check('other addresses under /api/ are a 404 in JSON, POST is refused', async () => { const a = await get(S, '/api/nothing'), b = await get(S, '/api/health', { method: 'POST' }); return a.status === 404 && a.json.error === 'not found' && b.status === 405 || [a.status, b.status]; });
  await check('a coach address without a WebSocket: 426; no such train: 404; too early: 425; over: 410', async () => {
    const T = train(), early = train(-1801), over = train(L.tripOf(first).arr - first + 601);
    const r = [(await get(S, T.coach('c1'))).status, await status(S, `/api/coach/${T.dep + 1}/c1?${T.q}`), await status(S, early.coach('c1')), await status(S, over.coach('c1')), await status(S, T.coach('c41')), await status(S, T.coach('c1'))];
    return r.join() === '426,404,425,410,404,101' || r; });
  await check('a page of another site may not open a coach (Origin)', async () => { const T = train(); const r = [await status(S, T.coach('c1'), { origin: 'https://evil.example' }), await status(S, T.coach('c1'), { origin: S.base }), await status(S, T.coach('c1'), { origin: 'null' })]; return r.join() === '403,101,403' || r; });
}

async function hello(S) {
  const T = train(), k = key(), pid = await L.pidOf(k);
  await check('hello: flags, then welcome with seat 1; the key and the rider id are in no message', async () => {
    const a = new Client(S.base, T.coach('c1')); await a.opened; a.send({ t: 'hello', key: k, name: { title: 'chai_inspector', tag: 'dm' }, v: 1, pid: 'ffffffffffffffff' });
    const f = await a.next('flags'), w = await a.next('welcome'), b = await join(S, T.coach('c1')), j = await a.next('join'); a.send({ t: 'say', line: 'namaste' }); await b.next('said');
    const all = a.raw.join() + b.raw.join(); await a.close(); await b.close();
    return f.party === true && w.you.seat === 1 && w.seats.length === 1 && j.seat === 2 && !all.includes(k) && !all.includes(pid) && !all.includes('ffffffffffffffff') || { f, w, j }; });
  await check('before hello nothing else is taken; a wrong version or a bad key closes the socket', async () => {
    const a = new Client(S.base, T.coach('c2')); await a.opened; a.send({ t: 'say', line: 'x' }); const e1 = await a.next('err'); await a.close();
    const b = new Client(S.base, T.coach('c2')); await b.opened; b.send({ t: 'hello', key: key(), name: {}, v: 2 }); const e2 = await b.next('err'), c2 = await b.closed;
    const c = new Client(S.base, T.coach('c2')); await c.opened; c.send({ t: 'hello', key: 'short', name: {}, v: 1 }); const e3 = await c.next('err'), c3 = await c.closed;
    return e1.code === 'hello' && e2.code === 'version' && e2.v === 1 && c2 === 4002 && e3.code === 'key' && c3 === 4006 || { e1, e2, c2, e3, c3 }; });
  await check('rejoin: the same key gets its seat back, the others hear leave and join', async () => {
    const k1 = key(), a = await join(S, T.coach('c3'), k1), b = await join(S, T.coach('c3')); await a.close(); const l = await b.next('leave');
    const a2 = await join(S, T.coach('c3'), k1), j = await b.next('join'); await a2.close(); await b.close();
    return a.welcome.you.seat === 1 && b.welcome.you.seat === 2 && l.seat === 1 && a2.welcome.you.seat === 1 && j.seat === 1 || { l, w: a2.welcome, j }; });
  await check('second tab: the first socket hears `moved` and is closed (4001), nobody else notices, the seat stays', async () => {
    const k1 = key(), a = await join(S, T.coach('c4'), k1), b = await join(S, T.coach('c4')); await a.next('join');
    const a2 = await join(S, T.coach('c4'), k1), m = await a.next('moved'), code = await a.closed, quiet = await b.none(x => x.t === 'leave' || x.t === 'join');
    a2.send({ t: 'say', line: 'still_here' }); const s = await b.next('said'), d = await T.debug(S, 'c4'); await a2.close(); await b.close();
    return m.t === 'moved' && code === 4001 && quiet && a2.welcome.you.seat === 1 && s.seat === 1 && d.seated === 2 && d.count.humans === 2 || { code, quiet, d }; });
  await check('keepalive {"t":"ka"} is answered without waking the coach', async () => {
    const a = await join(S, T.coach('c5')), name = `coach ${T.dep}/c5`, before = await stats(S, name); for (let i = 0; i < 5; i++) a.send('{"t":"ka"}'); await sleep(400);
    const n = a.raw.filter(x => x === '{"t":"ka"}').length, after = await stats(S, name); await a.close(); return n === 5 && after.messages === before.messages || { n, before, after }; });
}

async function relay(S) {
  const T = train(), p = party();
  await check('relay: voice signalling goes to the one seat it names, from the true seat; a third rider hears nothing', async () => {
    const a = await join(S, T.coach(p)), b = await join(S, T.coach(p)), c = await join(S, T.coach(p));
    for (const x of [a, b, c]) x.send({ t: 'voice', on: true }); await c.next(m => m.t === 'voice' && m.seat === 3);
    a.send({ t: 'rtc', to: 2, from: 3, pid: await L.pidOf(c.key), data: { s: 1, d: { type: 'offer', sdp: 'v=0 m=audio' } } }); const r = await b.next('rtc'), quiet = await c.none('rtc', 500);
    b.send({ t: 'rtc', to: 1, data: { s: 2, c: ['candidate'] } }); const r2 = await a.next('rtc');
    a.send({ t: 'rtc', to: 2, data: { d: { sdp: 'm=video' } } }); const e = await a.next('err');
    a.send({ t: 'say', line: 'spoof', pid: await L.pidOf(b.key), seat: 2 }); const s = await c.next('said');
    for (const x of [a, b, c]) await x.close();
    return a.welcome.kind === 'pvt' && a.welcome.cap === 8 && r.from === 1 && r.data.d.sdp === 'v=0 m=audio' && quiet && r2.from === 2 && e.code === 'rtc' && s.seat === 1 || { r, quiet, r2, e, s }; });
  await check('a browser cannot send what only the host may say (join, gone, tick, a second hello)', async () => {
    const a = await join(S, T.coach('c1')), b = await join(S, T.coach('c1')), errs = [];
    for (const t of ['join', 'gone', 'tick', 'hello']) { a.send({ t, pid: await L.pidOf(b.key), key: b.key, v: 1 }); errs.push((await a.next('err')).code); }
    const quiet = await b.none(m => m.t === 'leave' || m.t === 'moved' || m.t === 'fx'), d = await T.debug(S, 'c1'); await a.close(); await b.close();
    return errs.join() === 'bad,bad,bad,bad' && quiet && d.seated === 2 || { errs, quiet, d }; });
  await check('a public coach has no voice while PUBLIC_VOICE is off: the host refuses voice and rtc', async () => {
    const a = await join(S, T.coach('c2')), b = await join(S, T.coach('c2')); a.send({ t: 'voice', on: true }); const e1 = await a.next('err'); a.send({ t: 'rtc', to: 2, data: { d: 1 } }); const e2 = await a.next('err'), quiet = await b.none(m => m.t === 'rtc' || m.t === 'voice', 400);
    await a.close(); await b.close(); return e1.code === 'voice' && e2.code === 'voice' && quiet || { e1, e2 }; });
  await check('ice without TURN keys: STUN for a private party, nothing for a public coach', async () => {
    const a = (await get(S, `/api/ice?train=${T.dep}&coach=${p}`)).json, b = (await get(S, `/api/ice?train=${T.dep}&coach=c1`)).json, c = (await get(S, '/api/ice')).json;
    return a.ice[0].urls[0].startsWith('stun:') && !a.turn && !a.relayOnly && b.ice.length === 0 && c.ice.length === 0 || { a, b, c }; });
}

async function limits(S) {
  const T = train();
  await check('full: the 7th rider of a public coach hears `full` (4003), the 9th of a private party too', async () => {
    const six = []; for (let i = 0; i < 6; i++) six.push(await join(S, T.coach('c1'))); const x = new Client(S.base, T.coach('c1')); await x.opened; x.send({ t: 'hello', key: key(), name: {}, v: 1 }); const f = await x.next('full'), code = await x.closed;
    const p = party(), eight = []; for (let i = 0; i < 8; i++) eight.push(await join(S, T.coach(p))); const y = new Client(S.base, T.coach(p)); await y.opened; y.send({ t: 'hello', key: key(), name: {}, v: 1 }); const f2 = await y.next('full'), code2 = await y.closed;
    const seats = six.map(c => c.welcome.you.seat).join(), d = await T.debug(S, 'c1'); for (const c of [...six, ...eight]) await c.close();
    return f.t === 'full' && code === 4003 && f2.t === 'full' && code2 === 4003 && seats === '1,2,3,4,5,6' && eight[7].welcome.you.seat === 8 && d.seated === 6 || { code, code2, seats, d }; });
  await check('sockets that never say hello cannot keep people out: with all 10 places held by silent ones a newcomer still gets a seat, a silent one leaves', async () => {
    const idle = []; for (let i = 0; i < 10; i++) { const c = new Client(S.base, T.coach('c2') + '&hello=2'); await c.opened; idle.push(c); }
    const a = await join(S, T.coach('c2') + '&hello=2'), first = await sleep(300).then(() => idle.filter(c => c.got.some(m => m.t === 'err' && m.code === 'hello')).length); await sleep(2300);
    const b = await join(S, T.coach('c2') + '&hello=2'), codes = await Promise.all(idle.map(c => c.closed)); await a.close(); await b.close();
    return a.welcome.you.seat === 1 && first === 1 && b.welcome.you.seat === 2 && codes.every(c => c === 4000) || { first, codes }; });
  await check('garbage: each bad message gets `err bad`, the fifth closes the socket (1008)', async () => {
    const a = await join(S, T.coach('c3')), b = await join(S, T.coach('c3')); const codes = [];
    for (const g of ['not json', '[1,2]', '{"x":1}', new Uint8Array([1, 2, 3]), '{"t":5}']) { a.send(g); codes.push((await a.next('err')).code); }
    const code = await a.closed, l = await b.next('leave'); await b.close(); return codes.join() === 'bad,bad,bad,bad,garbage' && code === 1008 && l.seat === 1 || { codes, code }; });
  await check('oversized: 20 KB is refused (`err big`) and the socket lives; 70 KB closes it (1009)', async () => {
    const a = await join(S, T.coach('c4')); a.send({ t: 'say', line: 'x'.repeat(20000) }); const e = await a.next('err'); a.send({ t: 'say', line: 'ok' }); const s = await a.next('said');
    a.send({ t: 'say', line: 'x'.repeat(70000) }); const e2 = await a.next('err'), code = await a.closed; return e.code === 'big' && s.line === 'ok' && e2.code === 'big' && code === 1009 || { e, s, e2, code }; });
  await check('a 15 KB message is taken (the limit is 16 KB): an 8 KB signalling blob passes', async () => {
    const p = party(), a = await join(S, T.coach(p)), b = await join(S, T.coach(p)); a.send({ t: 'voice', on: true }); b.send({ t: 'voice', on: true }); await a.next(m => m.t === 'voice' && m.seat === 2);
    a.send({ t: 'rtc', to: 2, data: { d: 'x'.repeat(8000) } }); const r = await b.next('rtc'); await a.close(); await b.close(); return r.data.d.length === 8000 || r; });
  await check('the engine\'s own rate limit answers `err rate`; a flood of 3,000 messages closes the socket (1008)', async () => {
    const a = await join(S, T.coach('c5')); for (let i = 0; i < 40; i++) a.send({ t: 'say', line: 'x' }); const e = await a.next(m => m.t === 'err' && m.code === 'rate'); await sleep(300);
    for (let i = 0; i < 3000; i++) a.send('{"t":"say","line":"x"}'); const code = await Promise.race([a.closed, sleep(8000).then(() => 'still open')]); return e.code === 'rate' && code === 1008 || { e, code }; });
}

// Riders on the floor: the host passes `mv` and `em` on by itself
const MV = { t: 'mv', x: 1, z: 2, r: .5, a: 'walk', s: -1 };
const floor = m => ['mv', 'em', 'err'].includes(m.t);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
async function walking(S) {
  const T = train(), p = party();
  for (const [what, coach] of [['a public coach', 'c1'], ['a private party', p]]) await check(`walking about in ${what}: the others see each other move and gesture, under the true seat; the sender hears nothing back; nobody outside the coach hears`, async () => {
    const a = await join(S, T.coach(coach)), aAt = await a.next('at'), b = await join(S, T.coach(coach)), bAt = await b.next('at'), c = await join(S, T.coach(coach)), other = await join(S, T.coach('c2'));
    a.send({ ...MV, seat: 7, pid: await L.pidOf(b.key), junk: 'x' }); const m1 = await b.next('mv'), m2 = await c.next('mv');
    b.send({ ...MV, x: -1.5, a: 'sit', s: 12 }); const m3 = await a.next('mv'); a.send({ t: 'em', k: 'wave', seat: 3 }); const e = await b.next('em'), quiet = await a.none(floor, 300), out = await other.none(floor, 100);
    for (const x of [a, b, c, other]) await x.close();
    return aAt.list.length === 0 && bAt.list.length === 0 && same(m1, { t: 'mv', seat: 1, x: 1, z: 2, r: .5, a: 'walk', s: -1 }) && same(m1, m2) && same(m3, { t: 'mv', seat: 2, x: -1.5, z: 2, r: .5, a: 'sit', s: 12 }) && same(e, { t: 'em', seat: 1, k: 'wave' }) && quiet && out || { aAt, bAt, m1, m3, e, quiet, out }; });
  await check('walking about: a late joiner gets `at` after `welcome` with the last place of those who moved; leaving forgets it; a second tab keeps it', async () => {
    const U = train(), ka = key(), a = await join(S, U.coach('c1'), ka), b = await join(S, U.coach('c1'));
    a.send(MV); a.send({ ...MV, x: -2, z: 3, a: 'stand' }); await b.next(m => m.t === 'mv' && m.x === -2);
    const c = await join(S, U.coach('c1')), at1 = await c.next('at'), order = c.raw.map(x => JSON.parse(x).t).filter(t => t === 'welcome' || t === 'at').join();
    const a2 = await join(S, U.coach('c1'), ka), own = await a2.next('at'); await a.closed; const d = await join(S, U.coach('c1')), at2 = await d.next('at'); await d.close();
    await a2.close(); await b.next(m => m.t === 'leave' && m.seat === 1); const a3 = await join(S, U.coach('c1'), ka), at3 = await a3.next('at'), e = await join(S, U.coach('c1')), at4 = await e.next('at');
    for (const x of [a3, b, c, e]) await x.close();
    const place = { seat: 1, x: -2, z: 3, r: .5, a: 'stand', s: -1 };
    return same(at1.list, [place]) && order === 'welcome,at' && own.list.length === 0 && same(at2.list, [place]) && at3.list.length === 0 && at4.list.length === 0 || { at1, order, own, at2, at3, at4 }; });
  await check('walking about: bad values are dropped, odd ones cut to the floor, with no `err` and no strike; before `hello` too', async () => {
    const U = train(), a = await join(S, U.coach('c1')), b = await join(S, U.coach('c1'));
    for (const x of [{ x: '1' }, { a: 'fly' }, { s: 900 }, { z: null }]) a.send({ ...MV, ...x });
    a.send('{"t":"mv","x":1e999,"z":0,"r":0,"a":"walk","s":0}'); a.send({ t: 'em', k: 'kick' }); a.send({ t: 'em' }); await sleep(300);
    a.send({ ...MV, x: 50, z: -500, r: 7, s: 812 }); const m = await b.next('mv'), quiet = await b.none(floor, 300), mine = await a.none(floor, 0);
    const n = new Client(S.base, U.coach('c1')); await n.opened; for (let i = 0; i < 7; i++) n.send(MV); n.send({ t: 'em', k: 'wave' }); const silent = await n.none('err', 400), unseen = await b.none(floor, 0); await n.hello(); for (const x of [a, b, n]) await x.close();
    return same(m, { t: 'mv', seat: 1, x: 2.4, z: -87.2, r: .72, a: 'walk', s: 812 }) && quiet && mine && silent && unseen || { m, quiet, mine, silent, unseen, got: b.got }; });
  await check('walking about: 30 `mv` at once pass as 8 (then 5 a second), 10 `em` as 3; the rest are dropped without `err`, and the rider stays', async () => {
    const U = train(), a = await join(S, U.coach('c1')), b = await join(S, U.coach('c1'));
    for (let i = 0; i < 30; i++) a.send({ ...MV, z: i / 10 }); for (let i = 0; i < 10; i++) a.send({ t: 'em', k: 'clap' }); await sleep(600);
    const mv = b.got.filter(m => m.t === 'mv').length, em = b.got.filter(m => m.t === 'em').length; await sleep(1200); b.got.length = 0; a.send({ ...MV, z: 9 }); a.send({ t: 'em', k: 'yes' }); const m = await b.next('mv'), e = await b.next('em'), errs = a.got.filter(x => x.t === 'err').length;
    const c = await join(S, U.coach('c1')), at = await c.next('at'); for (const x of [a, b, c]) await x.close();
    return mv >= 8 && mv <= 11 && em >= 3 && em <= 4 && m.z === 9 && e.k === 'yes' && errs === 0 && at.list[0].z === 9 || { mv, em, m, e, errs, at }; });
  await check('walking about costs no engine turn, no storage row and no alarm, and the state does not change', async () => {
    const U = train(), a = await join(S, U.coach('c1')), b = await join(S, U.coach('c1')), name = `coach ${U.dep}/c1`; await sleep(500); const d0 = await U.debug(S, 'c1'), s0 = await stats(S, name);
    for (let i = 0; i < 6; i++) a.send(MV); a.send({ t: 'em', k: 'dance' }); await b.next('em'); await sleep(300); const d1 = await U.debug(S, 'c1'), s1 = await stats(S, name); await a.close(); await b.close();
    const f = s => ['rows', 'coldWrites', 'hotWrites', 'alarmsSet', 'trainCalls'].map(k => s[k] || 0);
    return d1.rev === d0.rev && d1.alarm === d0.alarm && same(f(s0), f(s1)) && s1.messages === s0.messages + 7 || { d0, d1, s0, s1 }; });
  await check('walking about and hibernation: after 13 quiet seconds the places are still there, for a late joiner and for a step', async () => {
    const U = train(), a = await join(S, U.coach('c1')), b = await join(S, U.coach('c1')); a.send({ t: 'pace', every: 900 }); a.send(MV); await b.next('mv'); const d0 = await U.debug(S, 'c1'); await sleep(13000 + Math.max(0, Math.min(5000, d0.alarm - Date.now()))); // the alarm of the start still rings, 3 s in: quiet from then on
    const c = await join(S, U.coach('c1')), at = await c.next('at'), d1 = await U.debug(S, 'c1'); await sleep(13000); b.send({ ...MV, x: -1 }); const m = await a.next('mv'), d2 = await U.debug(S, 'c1'); for (const x of [a, b, c]) await x.close();
    return d1.born !== d0.born && d2.born !== d1.born && same(at.list, [{ seat: 1, x: 1, z: 2, r: .5, a: 'walk', s: -1 }]) && m.seat === 2 && m.x === -1 || { d0, d1, d2, at, m }; });
  await check('walking about and a forced restart: the sockets are gone and the places with them; a step said again is seen again', async () => {
    const U = train(600, 'save=0'), ka = key(), kb = key(), a = await join(S, U.coach('c1'), ka), b = await join(S, U.coach('c1'), kb); a.send(MV); await b.next('mv');
    await get(S, `/api/coach/${U.dep}/c1?abort&${U.q}`).catch(() => 0); await Promise.race([Promise.all([a.closed, b.closed]), sleep(5000)]);
    const a2 = await join(S, U.coach('c1'), ka), b2 = await join(S, U.coach('c1'), kb), at = await b2.next('at'); a2.send(MV); const m = await b2.next('mv'); await a2.close(); await b2.close();
    return at.list.length === 0 && m.seat === 1 || { at, m }; });
}

// A round of Ticketless as the host sees it: events like any other, plus the places of the riders for the engine. The rules here are the stand-in's.
const tl = (c, d, more) => c.send({ t: 'tl', do: d, ...more }), ev = e => m => m.t === 'tl' && m.ev === e;
const probe = async c => { tl(c, 'probe'); return c.next(ev('probe')); };
async function ticketless(S) {
  await check('Ticketless: the engine is given the riders\' places while a round is open and never otherwise', async () => {
    const T = train(), p = party(), a = await join(S, T.coach(p)), b = await join(S, T.coach(p)), c = await join(S, T.coach(p)); a.send({ ...MV, x: 0, z: 0, a: 'stand' }); b.send({ ...MV, x: 1, z: -5, a: 'sit', s: 3 }); await c.next(m => m.t === 'mv' && m.seat === 2);
    const p0 = await probe(a); tl(a, 'start'); await b.next(ev('open')); const p1 = await probe(a);
    a.send({ ...MV, x: 0, z: 20, a: 'run' }); await b.next(m => m.t === 'mv' && m.z === 20); await sleep(1500); const p2 = await probe(b); a.send({ ...MV, x: 0, z: 7, a: 'stand' }); await b.next(m => m.t === 'mv' && m.z === 7); const p3 = await probe(b);
    const b2 = await join(S, T.coach(p), b.key), p4 = await probe(b2); await b2.close(); await a.next('leave'); const p5 = await probe(a); // a second tab takes the place over, whoever leaves has none
    tl(a, 'quit'); await a.next(ev('over')); const p6 = await probe(a); await a.close(); await c.close(); const z = p2.pl?.[1]?.z;
    const aged = [p1, p2, p3, p4, p5].flatMap(p => Object.values(p.pl || {})).every(q => { const a = q.age; delete q.age; return a >= 0 && a < 60; }); // it is never twice the same
    return aged && p0.pl === null && p0.seen.off[0] === 0 && same(p1.pl, { 1: { x: 0, z: 0, slack: 0, tx: 0, tz: 0, sure: true }, 2: { x: 1, z: -5, slack: 0, tx: 1, tz: -5, sure: true } }) && z > 3.5 && z < 9 && p2.pl[1].slack > 3 && p2.pl[1].sure === false && p3.pl[1].z === 7 && same(p4.pl[2], { x: 1, z: -5, slack: 0, tx: 1, tz: -5, sure: true }) && same(p5.pl, { 1: { x: 0, z: 7, slack: 0, tx: 0, tz: 7, sure: true } }) && p6.pl === null && p6.seen.off[0] === 0 && p6.seen.on[1] === 0 && p6.seen.on[0] > 0 || { p0, p1, p2, p3, p4, p5, p6 }; });
  await check('Ticketless: what is for one rider, for the riders and for all arrives there and nowhere else; a joiner finds the round in `welcome.tl`', async () => {
    const T = train(), p = party(), [a, b, c, d] = [await join(S, T.coach(p)), await join(S, T.coach(p)), await join(S, T.coach(p)), await join(S, T.coach(p))]; tl(a, 'start'); for (const x of [b, c]) { await x.next(ev('open')); tl(x, 'join', { on: true }); } await d.next(ev('open')); tl(d, 'join', { on: false });
    const plays = await Promise.all([a, b, c, d].map(x => x.next(ev('play')))), ys = await Promise.all([a, b, c].map(x => x.next(ev('you')))); tl(b, 'stamp', { coach: 4 }); const s1 = await b.next(ev('stamp')), s2 = await c.next(ev('stamp')), f = await a.next(ev('flash')); tl(c, 'hic'); const h = await Promise.all([a, b, c, d].map(x => x.next(ev('hic')))), quiet = await a.none(ev('stamp'), 300) && await d.none(m => ['stamp', 'flash', 'you'].includes(m.ev), 0);
    const e = await join(S, T.coach(p)), b2 = await join(S, T.coach(p), b.key); for (const x of [a, b2, c, d, e]) await x.close();
    return plays.every(m => same(m, plays[0])) && ys.map(m => m.you.role).join() === 'tt,rider,rider' && same(s1, { t: 'tl', ev: 'stamp', seat: 2, coach: 4 }) && same(s1, s2) && same(f, { t: 'tl', ev: 'flash', coach: 4 }) && h.every(m => same(m, { t: 'tl', ev: 'hic', seat: 3 })) && quiet && a.welcome.tl === null && e.welcome.tl.ph === 'play' && e.welcome.tl.you === null && b2.welcome.tl.you.role === 'rider' && b2.welcome.tl.you.last === 4 || { ys, s1, s2, f, h, quiet, e: e.welcome.tl, b2: b2.welcome.tl }; });
  await check('Ticketless: `mv`, `em` and `at` are what they were, also in a round: the same bytes, no engine turn, no row, no alarm of their own', async () => {
    const T = train(), p = party(), a = await join(S, T.coach(p)), b = await join(S, T.coach(p)), name = `coach ${T.dep}/p`; tl(a, 'start'); await b.next(ev('open')); await sleep(300); const d0 = await T.debug(S, p), s0 = await stats(S, name), n0 = (await probe(b)).seen;
    for (let i = 0; i < 6; i++) a.send({ ...MV, z: i, a: 'run', junk: 1, seat: 5 }); a.send({ t: 'em', k: 'wave' }); await b.next('em'); const got = b.got.filter(m => m.t === 'mv').map(m => JSON.stringify(m)), d1 = await T.debug(S, p), s1 = await stats(S, name), n1 = (await probe(b)).seen, c = await join(S, T.coach(p)), at = await c.next('at'); for (const x of [a, b, c]) await x.close();
    const f = s => ['rows', 'coldWrites', 'alarmsSet'].map(k => s[k] || 0);
    return got.join() === [0, 1, 2, 3, 4, 5].map(z => `{"t":"mv","seat":1,"x":1,"z":${z},"r":0.5,"a":"run","s":-1}`).join() && same(at.list, [{ seat: 1, x: 1, z: 5, r: .5, a: 'run', s: -1 }]) && d1.rev === d0.rev && same(f(s0), f(s1)) && n1.on[0] + n1.on[1] - n0.on[0] - n0.on[1] === 1 || { got, at, d0, d1, s0, s1, n0, n1 }; });
  await check('Ticketless: the busiest second passes: eight players with the stick held down and everything pressed at once; nothing is dropped, no `err`', async () => {
    const T = train(), p = party(), P = []; for (let i = 0; i < 8; i++) P.push(await join(S, T.coach(p))); for (let i = 0; i < 8; i++) P[i].send({ ...MV, x: 0, z: 0, a: 'stand' }); tl(P[0], 'start'); for (const x of P.slice(1)) { await x.next(ev('open')); tl(x, 'join', { on: true }); } await Promise.all(P.map(x => x.next(ev('play')))); await sleep(10200); // the first check is allowed after 10 s
    const from = P.map(x => x.raw.length), t0 = Date.now(), most = [0, 0]; let sent = 0; const say = (c, m) => { c.send(m); sent++; };
    for (let i = 0; i < 4; i++) { P.forEach(c => say(c, { ...MV, x: 0, z: i / 2, a: 'run' })); if (i === 0) { say(P[0], { t: 'tl', do: 'whistle', coach: 4 }); say(P[0], { t: 'tl', do: 'check', seat: 8 }); for (const c of P.slice(1)) for (const m of [{ do: 'bolt' }, { do: 'tip', seat: 2 }, { do: 'hic' }]) say(c, { t: 'tl', ...m }); } await sleep(250); }
    await sleep(150); const took = Date.now() - t0, got = P.map((x, i) => x.raw.slice(from[i])), mvs = got.map(l => l.filter(q => q.includes('"mv"')).length), errs = got.flat().filter(q => q.includes('"err"')); got.forEach((l, i) => { most[0] = Math.max(most[0], l.length); most[1] = Math.max(most[1], l.reduce((n, q) => n + q.length, 0)); }); for (const x of P) await x.close();
    note(`eight players in ${took} ms: ${sent} messages to the coach, at most 7 from one page (limits: 50 a second and a burst of 150 to the host, 5 and 10 to the engine, 5 and 8 of \`mv\`); at most ${most[0]} to one page, ${(most[1] / 1024).toFixed(1)} KB`);
    return mvs.every(n => n === 28) && !errs.length && got.every(l => l.some(q => q.includes('"ring"')) && l.some(q => q.includes('"whistle"')) && l.filter(q => q.includes('"ev":"bolt"')).length === 7) || { mvs, errs: errs.slice(0, 3), got: got[0].slice(0, 9) }; });
}

async function ticks(S) {
  const T = train();
  await check('alarm-driven ticks: the coach wakes by itself when the engine asks, and stops asking when it is empty', async () => {
    const a = await join(S, T.coach('c1')), name = `coach ${T.dep}/c1`; a.send({ t: 'pace', every: 2 }); const t0 = Date.now(), got = [];
    for (let i = 0; i < 3; i++) got.push((await a.next(m => m.t === 'fx' && m.kind === 'tick', 5000)).n); const took = Date.now() - t0, s1 = await stats(S, name), d1 = await T.debug(S, 'c1');
    await a.close(); await sleep(300); const d2 = await T.debug(S, 'c1'); await sleep(4500); const s2 = await stats(S, name), d3 = await T.debug(S, 'c1');
    note(`3 ticks in ${took} ms at a pace of 2 s; alarms rung ${s1.alarms}; empty coach: alarm set for ${new Date(d2.alarm).toISOString()} (its end), no alarm rang in 4.5 s`);
    return got.join() === '1,2,3' && took > 5000 && took < 8500 && s1.alarms >= 3 && d1.seated === 1 && d2.seated === 0 && d2.due === null && s2.alarms === s1.alarms && d3.kept === 1 || { got, took, s1, s2, d1, d2 }; });
  await check('an empty coach rings no alarm and keeps its state for whoever comes back', async () => {
    const d = await T.debug(S, 'c1'), a = (await stats(S, `coach ${T.dep}/c1`)).alarms; await sleep(3000); const b = (await stats(S, `coach ${T.dep}/c1`)).alarms;
    return d.seated === 0 && d.kept === 1 && d.count.humans === 0 && Math.abs(d.alarm / 1000 - (now() + T.trip.arr - T.dep + L.CLOSE_AFTER + 60 - 600)) < 30 && a === b || { d, a, b }; });
}

async function sleepAndWake(S) {
  const T = train();
  await check('hibernation: after 13 quiet seconds the object was rebuilt, from the copy kept with the sockets, with no storage write', async () => {
    const a = await join(S, T.coach('c1')), b = await join(S, T.coach('c1')); a.send({ t: 'pace', every: 900 }); a.send({ t: 'say', line: 'before' }); await b.next('said');
    const name = `coach ${T.dep}/c1`, d0 = await T.debug(S, 'c1'), s0 = await stats(S, name); await sleep(13000);
    b.send({ t: 'say', line: 'after' }); const s = await a.next(m => m.t === 'said' && m.line === 'after'), d1 = await T.debug(S, 'c1'), s1 = await stats(S, name);
    note(`object born ${d0.born} → ${d1.born}; state from "${d1.from}"; revision ${d0.rev} → ${d1.rev} (cold copy at ${d1.coldRev}); storage rows written meanwhile: ${s1.rows - s0.rows}`);
    a.T = T; sleepAndWake.pair = [a, b, T];
    return d1.born !== d0.born && d1.from === 'hot' && s.seat === 2 && d1.seated === 2 && d1.rev >= d0.rev && s1.rows === s0.rows && d1.coldRev < d1.rev || { d0, d1, s0, s1 }; });
  await check('a socket that closes while the coach sleeps is still known: the other hears `leave`, and the seat waits', async () => {
    const [a, b] = sleepAndWake.pair; await sleep(12500); const d0 = await T.debug(S, 'c1'); await sleep(12500); await a.close(); const l = await b.next('leave'), d1 = await T.debug(S, 'c1'); await b.close();
    return l.seat === 1 && d1.born !== d0.born && d1.seated === 1 && d1.count.humans === 1 || { l, d0, d1 }; });
  await check('the last rider leaves a sleeping coach: the state goes to storage in that moment', async () => {
    const a = await join(S, T.coach('c2')); a.send({ t: 'pace', every: 900 }); a.send({ t: 'say', line: 'x' }); await a.next('said'); const d0 = await T.debug(S, 'c2'); await sleep(13000); await a.close(); await sleep(400);
    const d1 = await T.debug(S, 'c2'); return d1.born !== d0.born && d1.from === 'hot' && d1.seated === 0 && d1.count.humans === 0 && d1.coldRev === d1.rev && d1.rev > d0.coldRev || { d0, d1 }; });
}

async function restart(S) {
  const T = train(600, 'save=2');
  await check('forced restart of the object (ctx.abort): sockets drop, the coach goes on from storage, riders get their seats back', async () => {
    const ka = key(), kb = key(), a = await join(S, T.coach('c1'), ka), b = await join(S, T.coach('c1'), kb); a.send({ t: 'pace', every: 900 }); await sleep(2200); a.send({ t: 'say', line: 'saved' }); await b.next('said'); await sleep(200);
    const d0 = await T.debug(S, 'c1'); const r = await get(S, `/api/coach/${T.dep}/c1?abort&${T.q}`).catch(e => ({ status: 'threw ' + e.message })); const codes = await Promise.race([Promise.all([a.closed, b.closed]), sleep(5000).then(() => 'still open')]);
    const b2 = await join(S, T.coach('c1'), kb), a2 = await join(S, T.coach('c1'), ka), d1 = await T.debug(S, 'c1'); a2.send({ t: 'say', line: 'back' }); const s = await b2.next('said'); await a2.close(); await b2.close();
    note(`abort answered ${r.status}; the sockets closed with ${JSON.stringify(codes)}; object born ${d0.born} → ${d1.born}; state from "${d1.from}"; revision before ${d0.rev}, kept ${d0.coldRev}`);
    return Array.isArray(codes) && d1.born !== d0.born && d0.coldRev === d0.rev && a2.welcome.you.seat === 1 && b2.welcome.you.seat === 2 && s.seat === 1 && d1.count.humans === 2 || { codes, d0, d1, a: a2.welcome.you, b: b2.welcome.you }; });
  const U = train(600); // the default: a write at most every SAVE s
  await check('what a restart can lose: only what happened since the last write (here: that the second rider had joined, who joins again as new), never the coach', async () => {
    const ka = key(), kb = key(), a = await join(S, T2coach(U, 'c1'), ka); a.send({ t: 'pace', every: 900 }); const b = await join(S, T2coach(U, 'c1'), kb); await a.next('join'); const d0 = await U.debug(S, 'c1');
    await get(S, `/api/coach/${U.dep}/c1?abort&${U.q}`).catch(() => 0); await Promise.race([Promise.all([a.closed, b.closed]), sleep(5000)]);
    const a2 = await join(S, T2coach(U, 'c1'), ka), b2 = await join(S, T2coach(U, 'c1'), kb), d1 = await U.debug(S, 'c1'); await a2.close(); await b2.close();
    note(`before: revision ${d0.rev}, kept ${d0.coldRev}; after the restart the first rider has seat ${a2.welcome.you.seat}, the second seat ${b2.welcome.you.seat}`);
    return d0.coldRev < d0.rev && a2.welcome.you.seat === 1 && b2.welcome.you.seat === 2 && d1.count.humans === 2 || { d0, d1 }; });
}
const T2coach = (T, c) => T.coach(c);

async function ending(S) {
  await check('end of the trip: the engine says `end` on an alarm, the sockets are closed (4004), the storage is deleted, the dispatcher counts nobody', async () => {
    const arr = L.tripOf(first).arr - first, T = train(arr - 4, 'linger=2'), a = await join(S, T.coach('c1')), b = await join(S, T.coach('c1')), t0 = Date.now(), before = await T.list(S);
    const e = await a.next('end', 8000), t1 = Date.now() - t0, d0 = await T.debug(S, 'c1'), codes = await Promise.all([a.closed, b.closed]), t2 = Date.now() - t0; await sleep(500); const d1 = await T.debug(S, 'c1'), after = await T.list(S);
    note(`\`end\` after ${t1} ms (the arrival was 4 s away), sockets closed after ${t2} ms (2 s later, by the test's setting); kept rows ${d0.kept} → ${d1.kept}, alarm ${d1.alarm}`);
    return e.t === 'end' && t1 > 2500 && t1 < 7000 && codes.join() === '4004,4004' && d0.kept === 1 && d0.ended > 0 && d1.kept === null && d1.alarm === null && d1.seated === 0 && before.coaches.c1.humans === 2 && after.coaches.c1.humans === 0 || { e, t1, codes, d0, d1, before, after }; });
  await check('everybody leaves after `end`: the coach waits for whoever comes back to read the result, and is deleted when its time is up', async () => {
    const arr = L.tripOf(first).arr - first, T = train(arr - 3, 'linger=4'), k = key(), a = await join(S, T.coach('c1'), k); await a.next('end', 8000); await a.close(); await sleep(400); const d0 = await T.debug(S, 'c1');
    const a2 = await join(S, T.coach('c1'), k), code = await Promise.race([a2.closed, sleep(6000).then(() => 'still open')]); await sleep(400); const d = await T.debug(S, 'c1');
    return d0.kept === 1 && d0.seated === 0 && a2.welcome.phase === 'ended' && code === 4004 && d.kept === null && d.alarm === null || { d0, w: a2.welcome, code, d }; });
  await check('a coach nobody boarded keeps nothing at all (a socket came and went without hello)', async () => {
    const T = train(), a = new Client(S.base, T.coach('c9')); await a.opened; await a.close(); await sleep(300); const d = await T.debug(S, 'c9'), l = await T.list(S); return d.kept === null && d.alarm === null && l.armed === false || { d, l }; });
}

async function dispatcher(S) {
  await check('seat: an empty train starts at c1; six people sent to it fill it; the seventh is sent to c2; a seat that comes free is offered again; a private party is counted but never offered', async () => {
    const T = train(), picks = [], riders = [], p = party(); for (let i = 0; i < 7; i++) { const s = await T.seat(S); picks.push(s.coach); riders.push(await join(S, T.coach(s.coach))); }
    riders.push(await join(S, T.coach(p))); await sleep(300); const l = await T.list(S), list = (await get(S, `/api/trains?${T.q}`)).json.trains.find(x => x.dep === T.dep), marks = Object.keys(l.coaches).sort();
    await riders[0].close(); await sleep(300); const s2 = await T.seat(S), l2 = await T.list(S); for (const r of riders) await r.close(); await sleep(300); const l3 = await T.list(S);
    note(`picks ${picks.join(' ')}; the dispatcher knows ${JSON.stringify(l.coaches)}; after one of c1 left it offers ${s2.coach} again`);
    return picks.join() === 'c1,c1,c1,c1,c1,c1,c2' && list.aboard === 8 && list.coaches === 3 && marks.length === 3 && marks[2].length === 11 && !JSON.stringify(l).includes(p.slice(1, 12)) && s2.coach === 'c1' && l2.coaches.c1.humans === 5 && Object.values(l3.coaches).every(c => c.humans === 0) || { picks, l, list, s2, l2, l3 }; });
  await check('a group arriving at the same moment is spread right: 8 seat requests at once give six c1 and two c2', async () => {
    const T = train(), r = (await Promise.all(Array.from({ length: 8 }, () => T.seat(S)))).map(x => x.coach).sort(); return r.join() === 'c1,c1,c1,c1,c1,c1,c2,c2' || r; });
  await check('the train\'s cap (3 in this test): the 4th rider hears `err busy` (4009) and the seat request says full', async () => {
    const T = train(600, 'cap=3'), r = []; for (let i = 0; i < 3; i++) r.push(await join(S, T.coach('c1'))); const x = new Client(S.base, T.coach('c2')); await x.opened; x.send({ t: 'hello', key: key(), name: {}, v: 1 });
    const e = await x.next('err'), code = await x.closed, s = await T.seat(S), tab = await join(S, T.coach('c1'), r[0].key);
    await r[1].close(); await sleep(300); const fresh = await join(S, T.coach('c2')), back = await join(S, T.coach('c1'), r[1].key), l = await T.list(S), dx = await T.debug(S, 'c2'); for (const c of [...r, tab, fresh, back]) await c.close();
    note(`a rider who left and comes back to a full train still gets seat ${back.welcome.you.seat} back; aboard then ${Object.values(l.coaches).reduce((n, c) => n + c.humans, 0)} of 3`);
    return e.code === 'busy' && e.why === 'train' && code === 4009 && s.full === true && tab.welcome.you.seat === 1 && fresh.welcome.you.seat === 1 && back.welcome.you.seat === 2 && dx.kept === 1 || { e, code, s, l, dx }; });
  await check('a rider refused at the door of an empty coach leaves nothing behind in storage', async () => {
    const T = train(600, 'cap=0'), x = new Client(S.base, T.coach('c1')); await x.opened; x.send({ t: 'hello', key: key(), name: {}, v: 1 }); const e = await x.next('err'); await x.closed; await sleep(300); const d = await T.debug(S, 'c1'), l = await T.list(S);
    return e.code === 'busy' && d.kept === null && d.alarm === null && l.armed === false || { e, d, l }; });
  await check('one address holds at most 16 seats on a train at a time; another address still boards; when one leaves, one more may board', async () => {
    const T = train(600), at = n => T.coach('c' + (1 + Math.floor(n / 6))) + '&addr=10.7.7.7', in_ = []; for (let i = 0; i < 16; i++) in_.push(await join(S, at(i)));
    const try_ = async () => { const x = new Client(S.base, at(16)); await x.opened; x.send({ t: 'hello', key: key(), name: {}, v: 1 }); const r = await Promise.race([x.closed, x.next('welcome').then(() => 'in')]); return [r, x]; };
    const [no] = await try_(), other = await join(S, T.coach('c4') + '&addr=10.7.7.8'); await in_[0].close(); await sleep(600); const [yes, x] = await try_(); for (const c of [...in_.slice(1), other, x]) await c.close();
    return no === 4009 && other.welcome.you.seat === 1 && yes === 'in' || { no, yes }; });
  await check('one address in a burst (limit 2 in this test): its third boarding is refused, another address still boards', async () => {
    const T = train(600, 'boards=2'), a = await join(S, T.coach('c1') + '&addr=10.0.0.1'), b = await join(S, T.coach('c1') + '&addr=10.0.0.1'), x = new Client(S.base, T.coach('c1') + '&addr=10.0.0.1'); await x.opened; x.send({ t: 'hello', key: key(), name: {}, v: 1 });
    const e = await x.next('err'), code = await x.closed, c = await join(S, T.coach('c1') + '&addr=10.0.0.2'), l = JSON.stringify(await T.list(S)); for (const y of [a, b, c]) await y.close();
    return e.code === 'busy' && e.why === 'addr' && code === 4009 && c.welcome.you.seat === 3 && !l.includes('10.0.0') || { e, code, l }; });
  await check('one address asking 200 times in a row is slowed down by the Worker (429), another is not', async () => {
    const T = train(), r = await Promise.all(Array.from({ length: 200 }, () => get(S, `/api/seat?train=${T.dep}&${T.q}&addr=10.9.9.9`).then(x => x.status))), other = (await get(S, `/api/seat?train=${T.dep}&${T.q}&addr=10.9.9.8`)).status, n = r.filter(x => x === 429).length;
    note(`${r.filter(x => x === 200).length} of 200 answered, ${n} slowed down`); return n >= 40 && n <= 80 && other === 200 || { n, other }; });
}

// Wake-ups and storage rows of one coach, measured and scaled to an hour
async function measure(S) {
  const secs = 125, T = train();
  await check(`measured over ${secs} s: an idle coach and a busy one`, async () => {
    const idle = await join(S, T.coach('c1')), busy = []; for (let i = 0; i < 4; i++) busy.push(await join(S, T.coach('c2'))); busy[0].send({ t: 'pace', every: 5 }); await sleep(500);
    const n1 = `coach ${T.dep}/c1`, n2 = `coach ${T.dep}/c2`, a1 = await stats(S, n1), a2 = await stats(S, n2), t0 = Date.now(); let sent = 0;
    const ka = setInterval(() => idle.send('{"t":"ka"}'), 5000), talk = busy.map((c, i) => setTimeout(() => { c.timer = setInterval(() => { c.send({ t: 'say', line: 'chai' }); sent++; }, 3000); }, i * 750));
    await sleep(secs * 1000); clearInterval(ka); for (const c of busy) clearInterval(c.timer); for (const t of talk) clearTimeout(t);
    const b1 = await stats(S, n1), b2 = await stats(S, n2), took = (Date.now() - t0) / 1000, k = 3600 / took, d = (a, b, f) => Math.round(((b[f] || 0) - (a[f] || 0)) * k), d1 = await T.debug(S, 'c1'), d2 = await T.debug(S, 'c2');
    const row = (label, a, b) => note(`${label}: per hour ${d(a, b, 'wakes')} wake-ups from sleep, ${d(a, b, 'alarms')} alarms, ${d(a, b, 'messages')} messages in, ${d(a, b, 'rows')} storage rows (${d(a, b, 'alarmsSet')} alarms set + ${d(a, b, 'coldWrites')} state writes), ${d(a, b, 'trainCalls')} calls to the dispatcher`);
    row('idle coach  (1 rider, the engine ticks every 60 s, the page sends only keepalives)', a1, b1); row(`busy coach  (4 riders, the engine ticks every 5 s, ${sent} canned lines sent = one every 0.75 s)`, a2, b2);
    note(`state size ${d1.stateBytes} and ${d2.stateBytes} bytes (the stand-in engine; the real one will be larger); every state was kept with the sockets: ${d1.hotOk && d2.hotOk}`);
    idle.close(); for (const c of busy) c.close();
    return d(a1, b1, 'alarms') >= 30 && d(a1, b1, 'alarms') <= 90 && d(a1, b1, 'rows') <= 200 && d(a2, b2, 'coldWrites') <= 160 && d(a2, b2, 'alarms') >= 600 || { a1, b1, a2, b2 }; });
}

async function processRestart(S, vars, args) {
  const T = train(), k = key(), name = `coach ${T.dep}/c1`; let S2 = S;
  await check('the whole server stops and starts again: the coach is read from disk, the rider has the old seat, the tick count goes on', async () => {
    const other = await join(S, T.coach('c1')), a = await join(S, T.coach('c1'), k); a.send({ t: 'pace', every: 1 }); const n1 = (await a.next(m => m.t === 'fx' && m.n >= 2, 6000)).n; await other.close(); await a.close(); await sleep(300);
    await S.stop(); S2 = await serve('stub2', { vars, args, persist: S.persist });
    const a2 = await join(S2, T.coach('c1'), k), d = await T.debug(S2, 'c1'), n2 = (await a2.next(m => m.t === 'fx', 6000)).n; await a2.close();
    note(`before the stop the tick count was ${n1}; after the start the rider has seat ${a2.welcome.you.seat} and the next tick is number ${n2}; state from "${d.from}"`);
    return a2.welcome.you.seat === 2 && n2 > n1 && d.from === 'cold' && d.count.humans === 1 || { n1, n2, w: a2.welcome, d }; });
  return S2;
}

async function asInProduction(S, plain) {
  await check('without TEST_HOOKS (as deployed) every test hook is dead: no debug, no stats, no clock change, no abort', async () => {
    const T = train(), dep = L.tripAt(now()) + L.HALF, w = L.windowOf(L.tripOf(dep), now()), open = w === 'open' ? dep : L.tripAt(now());
    const r = [await status(S, T.coach('c1')), (await get(S, `/api/coach/${open}/c1?debug`)).status, (await get(S, `/api/coach/${open}/c1?abort`)).status, (await get(S, '/api/debug/stats')).status, (await get(S, `/api/debug/train?train=${open}`)).status];
    const far = (await get(S, `/api/seat?train=${T.dep}&${T.q}`)).status, a = new Client(S.base, `/api/coach/${open}/c9?skew=99999999&cap=0&boards=0&addr=1.2.3.4`), wl = await a.hello(); await a.close();
    return r.join() === '425,426,426,404,404' && far === 425 && Math.abs(wl.now - now()) < 5 && wl.you.seat >= 1 && !!wl.phase || { r, far, wl }; });
  const urls = ['/', '/index.html', '/public/data/progress.json', '/s/surat/', '/s/surat', '/s/surat/index.html', '/src/main.js', '/vendor/', '/nope', '/nope/', '/s/nowhere/', '/public/models/nope.glb', '/apiary', '/api'];
  const shape = async (X, u, init) => { const r = await get(X, u, init); return { status: r.status, type: r.headers.get('content-type'), location: r.headers.get('location'), cache: r.headers.get('cache-control'), etag: r.headers.get('etag'), bytes: r.body.length, sha: crypto.createHash('sha256').update(r.body).digest('hex').slice(0, 16) }; };
  await check('the static site through the Worker: home page, a file under /public/, a share page, a redirect, a 404', async () => {
    const a = await shape(S, '/'), b = await shape(S, '/public/data/progress.json'), c = await shape(S, '/s/surat/'), d = await shape(S, '/s/surat'), e = await shape(S, '/nope');
    note(`/ ${a.status} ${a.type} ${a.bytes} B · /public/data/progress.json ${b.status} ${b.bytes} B · /s/surat/ ${c.status} ${c.bytes} B · /s/surat ${d.status} → ${d.location} · /nope ${e.status} ${e.bytes} B`);
    return a.status === 200 && /text\/html/.test(a.type) && a.bytes > 3000 && b.status === 200 && /json/.test(b.type) && c.status === 200 && /text\/html/.test(c.type) && d.status === 307 && d.location === '/s/surat/' && e.status === 404 || { a, b, c, d, e }; });
  await check(`the same ${urls.length} addresses answer exactly as the plain static site did (status, type, redirect, caching, ETag, every byte), also HEAD and a conditional GET`, async () => {
    const diff = [];
    for (const u of urls) { const x = await shape(S, u), y = await shape(plain, u); if (JSON.stringify(x) !== JSON.stringify(y)) diff.push({ u, worker: x, plain: y }); }
    for (const u of ['/', '/nope']) { const x = await shape(S, u, { method: 'HEAD' }), y = await shape(plain, u, { method: 'HEAD' }); if (JSON.stringify(x) !== JSON.stringify(y)) diff.push({ u, head: true, worker: x, plain: y }); }
    const tag = (await shape(plain, '/')).etag; if (tag) { const x = await shape(S, '/', { headers: { 'if-none-match': tag } }), y = await shape(plain, '/', { headers: { 'if-none-match': tag } }); if (x.status !== 304 || JSON.stringify(x) !== JSON.stringify(y)) diff.push({ conditional: true, worker: x, plain: y }); }
    const post = [(await get(S, '/nope', { method: 'POST' })).status, (await get(plain, '/nope', { method: 'POST' })).status]; if (post[0] !== post[1]) diff.push({ post });
    return diff.length === 0 || diff; });
}

async function withTurn(S, mock) {
  const T = train(), p = party();
  await check('with TURN keys and PUBLIC_VOICE on: the flags say public voice', async () => { const f = (await get(S, '/api/flags')).json; return f.publicVoice === true && f.voice === true || f; });
  await check('TURN credentials only for a rider who sits in that coach; made with the owner\'s key; not twice a minute', async () => {
    const a = await join(S, T.coach('c1')), auth = k => ({ headers: { authorization: 'Bearer ' + k } }), q = c => `/api/ice?train=${T.dep}&coach=${c}`;
    const none = (await get(S, q('c1'))).json, stranger = (await get(S, q('c1'), auth(key()))).json, wrongCoach = (await get(S, q('c2'), auth(a.key))).json, calls0 = mock.calls.length;
    const mine = (await get(S, q('c1'), auth(a.key))).json, again = (await get(S, q('c1'), auth(a.key))).json, call = mock.calls[calls0];
    const b = await join(S, T.coach(p)), pvt = (await get(S, q(p), auth(b.key))).json; a.send({ t: 'voice', on: true }); const v = await a.next('voice'); await a.close(); await b.close();
    return !none.turn && none.relayOnly && none.ice[0].urls[0].startsWith('stun:') && !stranger.turn && !wrongCoach.turn && calls0 === 0 && mine.turn && mine.relayOnly && mine.ttl === 3600 && mine.ice[0].username === 'mock-user' && !again.turn && mock.calls.length === 2
      && call.url === '/test-key-id/credentials/generate-ice-servers' && call.auth === 'Bearer test-key-token' && call.body.ttl === 3600 && pvt.turn && !pvt.relayOnly && v.on === true && !JSON.stringify(mine).includes('test-key-token') || { none, stranger, wrongCoach, mine, again, pvt, calls: mock.calls }; });
}

async function switchedOff(S) {
  await check('PARTY off: the flags say so, no seat, no coach, the train list shows nothing to board; the static site is untouched', async () => {
    const f = (await get(S, '/api/flags')).json, dep = L.tripAt(now()) + L.HALF, s = (await get(S, `/api/seat?train=${dep}`)).status, c = await status(S, `/api/coach/${dep}/c1`), t = (await get(S, '/api/trains')).json.trains, i = (await get(S, `/api/ice?train=${dep}&coach=${party()}`)).json, home = (await get(S, '/')).status;
    delete f.now; return JSON.stringify(f) === '{"party":false,"voice":false,"publicVoice":false,"v":1}' && s === 503 && c === 503 && t.every(x => !x.open && x.aboard === 0) && i.ice.length === 0 && home === 200 || { f, s, c, t, i, home }; });
}

function dryRuns() {
  const run = (label, args) => { const out = path.join(tmp, label), r = spawnSync(wrangler, [...args, '--dry-run', '--outdir', out], { cwd: root, encoding: 'utf8', env: { ...process.env, WRANGLER_SEND_METRICS: 'false', WRANGLER_HIDE_BANNER: 'true', CI: '1' } }); return { text: (r.stdout || '') + (r.stderr || ''), code: r.status, out }; };
  const d = run('dry-deploy', ['deploy', '--assets', 'dist', '--name', 'indiabullettrain', '--compatibility-date', '2026-12-01']);
  const lines = d.text.split('\n').filter(l => /^env\.|Read \d+ files|Total Upload/.test(l.trim())).map(l => l.trim().replace(/\s+/g, ' '));
  for (const l of lines) note(l);
  ok('dry run of the exact deploy command: the config is read, both Durable Objects, the assets binding and the three switches are there, no test hook', d.code === 0 && /env\.COACH \(Coach\)\s+Durable Object/.test(d.text) && /env\.TRAIN \(Train\)\s+Durable Object/.test(d.text) && /env\.ASSETS\s+Assets/.test(d.text) && /env\.PARTY \("on"\)/.test(d.text) && /env\.VOICE \("on"\)/.test(d.text) && /env\.PUBLIC_VOICE \("off"\)/.test(d.text) && /Read \d+ files from the assets directory .*dist/.test(d.text) && !/TEST_HOOKS|TURN/.test(d.text), d.text.slice(-900));
  const bundle = fs.existsSync(path.join(d.out, 'worker.js')) ? fs.readFileSync(path.join(d.out, 'worker.js'), 'utf8') : '';
  const mods = [...bundle.matchAll(/^\/\/ ((?:server|src)\/\S+\.js)$/gm)].map(m => m[1]); note(`modules in the bundle: ${mods.join(', ')}`);
  ok('the bundle holds the Worker, both classes, the page\'s timetable, route and real engine (shared modules, bundled by wrangler), and not the stand-in', /Coach = class extends DurableObject/.test(bundle) && /Train = class extends DurableObject/.test(bundle) && bundle.includes('function makeTimetable') && bundle.includes('"sabarmati"') && bundle.includes('function scheduleOf') && !bundle.includes('"pace"') && ['src/party/engine.js', 'src/party/content.js', 'src/party/route.js', 'src/core/timetable.js', 'server/coach.js', 'server/train.js', 'server/worker.js'].every(m => mods.includes(m)) && !mods.some(m => m.includes('stub')), `bundle ${bundle.length} bytes`);
  const v = run('dry-versions', ['versions', 'upload', '--assets', 'dist', '--name', 'indiabullettrain', '--compatibility-date', '2026-12-01']);
  ok('dry run of the preview command (versions upload) reads the same config', v.code === 0 && /env\.COACH \(Coach\)/.test(v.text) && /env\.ASSETS/.test(v.text), v.text.slice(-900));
}

// A whole trip of the real engine with the host's rules for alarms and writes, without a server: what one coach costs per hour
function replay() {
  const dep = first + 500 * L.HALF, rows = [];
  for (const [n, kind] of [[1, 'pub'], [3, 'pub'], [6, 'pub'], [8, 'pvt']]) {
    const st = R.create({ seed: 508 + n, dep, kind, cap: kind === 'pub' ? 6 : 8, voice: kind === 'pvt' }); let t = dep - 600, ticks = 0, saves = 0, saved = -1e9, max = 0, out = 0;
    const after = alarm => { max = Math.max(max, L.bytes(JSON.stringify(st))); if (t - saved >= L.SAVE || (alarm && !(R.due(st) - t < L.FAR))) { saves++; saved = t; } };
    for (let i = 0; i < n; i++) { out += R.apply(st, { t: 'join', pid: 'feedfacecafe000' + i, name: { title: 'chai-inspector', tag: 'dm' }, v: R.V }, t += 1).length; after(false); }
    for (;;) { const d = R.due(st); if (!(d < Infinity) || ticks > 9999) break; t = Math.max(t, d); out += R.apply(st, { t: 'tick' }, t).length; ticks++; after(true); }
    const h = (t - (dep - 600)) / 3600; rows.push({ n, kind, ticks, saves, h, max, bug: st.bug, closed: st.ph?.p });
    note(`${kind === 'pub' ? 'public' : 'private'} coach, ${n} ${n > 1 ? 'riders who only watch' : 'rider who only watches'}, boarding 10 min before to closing (${h.toFixed(2)} h): ${ticks} wake-ups by alarm = ${Math.round(ticks / h)}/h, ${saves} state writes = ${Math.round(saves / h)}/h → ${Math.round((ticks + saves) / h)} storage rows per coach-hour; ${out} messages out; state at most ${max} bytes`);
  }
  ok('replayed: every coach ran to `closed` without an engine error, its state always fits one socket attachment (15,000 bytes), under 300 rows per coach-hour', rows.every(r => !r.bug && r.closed === 'closed' && r.max < 15000 && (r.ticks + r.saves) / r.h < 300), JSON.stringify(rows));
}

// The same host with the real engine: what the page will meet
async function real(S) {
  const nm = { title: 'chai-inspector', tag: 'dm' }, sched = R.scheduleOf(first), arr = sched.arr - first;
  await check('real engine: hello → flags, then its welcome (a seat, 50 chillar, the bay, boarding); the other rider hears `join`; the key and the rider id are in no message', async () => {
    const T = train(-600), k = key(), pid = await L.pidOf(k), a = new Client(S.base, T.coach('c1')); await a.opened; a.send({ t: 'hello', key: k, name: nm, v: 1, pid: 'ffffffffffffffff' });
    const f = await a.next('flags'), w = await a.next('welcome'), b = await join(S, T.coach('c1'), key(), nm), j = await a.next('join'); a.send({ t: 'ping' }); const pong = await a.next('pong');
    const all = a.raw.join() + b.raw.join(); await a.close(); await b.close();
    note(`welcome: seat ${w.you.seat}, wallet ${w.you.wallet}, ${w.seats.length} in the bay (${w.seats.filter(x => x.sim).length} simulated), phase ${w.phase.p}, ${L.bytes(JSON.stringify(w))} bytes`);
    return f.v === 1 && w.v === 1 && w.kind === 'pub' && w.cap === 6 && w.dep === T.dep && w.you.seat >= 1 && w.you.wallet === 50 && w.seats.some(x => x.seat === w.you.seat && !x.sim) && w.phase.p === 'boarding' && j.seat === b.welcome.you.seat && j.seat !== w.you.seat && Math.abs(pong.now - (T.dep - 600)) < 30 && !all.includes(k) && !all.includes(pid) && !all.includes('ffffffffffffffff') || { f, w, j, pong }; });
  await check('real engine: second tab (`moved`, 4001, nobody else notices), then leave and rejoin: the same wallet, the others hear leave and join', async () => {
    const T = train(-600), k = key(), a = await join(S, T.coach('c1'), k, nm), b = await join(S, T.coach('c1'), key(), nm); await a.next('join');
    const a2 = await join(S, T.coach('c1'), k, nm), m = await a.next('moved'), code = await a.closed, quiet = await b.none(x => x.t === 'leave' || x.t === 'join'), d = await T.debug(S, 'c1');
    await a2.close(); const l = await b.next('leave'), a3 = await join(S, T.coach('c1'), k, nm), j = await b.next('join'); await a3.close(); await b.close();
    return m.t === 'moved' && code === 4001 && quiet && a2.welcome.you.seat === a.welcome.you.seat && d.seated === 2 && d.count.humans === 2 && l.seat === a.welcome.you.seat && a3.welcome.you.wallet === 50 && j.seat === a3.welcome.you.seat || { code, quiet, d, l, j }; });
  await check('real engine: voice signalling in a private party goes to the one seat it names, from the true seat; video is refused; a public coach has no voice', async () => {
    const T = train(-600), p = party(), a = await join(S, T.coach(p), key(), nm), b = await join(S, T.coach(p), key(), nm), c = await join(S, T.coach(p), key(), nm), seat = x => x.welcome.you.seat;
    for (const x of [a, b, c]) x.send({ t: 'voice', on: true }); await c.next(m => m.t === 'voice' && m.seat === seat(c) && m.on);
    a.send({ t: 'rtc', to: seat(b), from: seat(c), pid: await L.pidOf(c.key), data: { s: 1, d: { type: 'offer', sdp: 'v=0 m=audio' } } }); const r = await b.next('rtc'), quiet = await c.none('rtc', 500);
    a.send({ t: 'rtc', to: seat(b), data: { d: { sdp: 'm=video' } } }); const e = await a.next('err');
    const x = await join(S, T.coach('c1'), key(), nm); x.send({ t: 'voice', on: true }); const e2 = await x.next('err'); for (const y of [a, b, c, x]) await y.close();
    return a.welcome.kind === 'pvt' && a.welcome.cap === 8 && a.welcome.voice === true && r.from === seat(a) && r.data.d.sdp === 'v=0 m=audio' && quiet && e.code === 'rtc' && x.welcome.voice === false && e2.code === 'voice' || { r, quiet, e, e2 }; });
  await check('real engine: the dispatcher fills c1 with six, sends the seventh to c2; a seventh who joins c1 anyway hears `full` (4003); a seat that comes free is offered again', async () => {
    const T = train(-600), picks = [], riders = []; for (let i = 0; i < 7; i++) { const s = await T.seat(S); picks.push(s.coach); riders.push(await join(S, T.coach(s.coach), key(), nm)); }
    const x = new Client(S.base, T.coach('c1')); await x.opened; x.send({ t: 'hello', key: key(), name: nm, v: 1 }); const f = await x.next('full'), code = await x.closed; await sleep(300); const l = await T.list(S);
    await riders[0].close(); await sleep(300); const s2 = await T.seat(S), seats = riders.slice(0, 6).map(r => r.welcome.you.seat).sort().join(); for (const r of riders) await r.close();
    return picks.join() === 'c1,c1,c1,c1,c1,c1,c2' && f.t === 'full' && code === 4003 && seats === '1,2,3,4,5,6' && l.coaches.c1.humans === 6 && l.coaches.c2.humans === 1 && s2.coach === 'c1' || { picks, code, seats, l, s2 }; });
  await check('real engine: the train departs by itself: the coach is woken by its alarm and says `phase running` to a rider who sends nothing', async () => {
    const T = train(-4), a = await join(S, T.coach('c1'), key(), nm), t0 = Date.now(), ph = await a.next(m => m.t === 'phase' && m.phase.p === 'running', 9000), took = Date.now() - t0, st = await stats(S, `coach ${T.dep}/c1`), kinds = [...new Set(a.raw.map(x => JSON.parse(x).t))].join(' '); await a.close();
    note(`joined 4 s before the departure; \`phase running\` came after ${took} ms; alarms rung ${st.alarms}; heard meanwhile: ${kinds}`);
    return a.welcome.phase.p === 'boarding' && took > 2000 && took < 7000 && st.alarms >= 1 && ph.phase.i === 1 || { took, st, ph }; });
  await check('real engine: the first stop pays a stamp; after a forced restart of the object the rider is back with the same seat, wallet and stamp', async () => {
    const dep = first + trains * L.HALF, stop = R.scheduleOf(dep).stops[1], T = train(stop.arr - dep - 4, 'save=2'), k = key(), a = await join(S, T.coach('c1'), k, nm), stamp = await a.next('stamp', 9000), w = await a.next(m => m.t === 'wallet' && m.why === 'stamp', 3000);
    await sleep(2300); a.send({ t: 'ping' }); await a.next('pong'); await sleep(200); const d0 = await T.debug(S, 'c1');
    await get(S, `/api/coach/${T.dep}/c1?abort&${T.q}`).catch(() => 0); const code = await Promise.race([a.closed, sleep(5000).then(() => 'still open')]);
    const a2 = await join(S, T.coach('c1'), k, nm), d1 = await T.debug(S, 'c1'), you = a2.welcome.you; await a2.close();
    note(`stamp ${stamp.station} paid ${stamp.pay}: wallet ${w.v}; socket closed with ${code}; object born ${d0.born} → ${d1.born}, state from "${d1.from}"; back with seat ${you.seat}, wallet ${you.wallet}, stamps ${you.stamps.join(' ')}`);
    return stamp.station === stop.id && w.v === 50 + stamp.pay && stamp.pay > 0 && d0.coldRev === d0.rev && d1.born !== d0.born && you.seat === a.welcome.you.seat && you.wallet === w.v && you.stamps.includes(stop.id) || { stamp, w, d0, d1, you }; });
  await check('real engine: hibernation between its ticks: after 13 quiet seconds the object was rebuilt from the copy kept with the socket and still knows the rider', async () => {
    const T = train(-1500), a = await join(S, T.coach('c1'), key(), nm), name = `coach ${T.dep}/c1`; await sleep(300); const d0 = await T.debug(S, 'c1'), s0 = await stats(S, name); await sleep(13000);
    a.send({ t: 'ping' }); const pong = await a.next('pong'), d1 = await T.debug(S, 'c1'), s1 = await stats(S, name); await a.close();
    note(`object born ${d0.born} → ${d1.born}; state from "${d1.from}" (${d1.stateBytes} bytes); alarms meanwhile ${(s1.alarms || 0) - (s0.alarms || 0)}, storage rows ${s1.rows - s0.rows}`);
    return d1.born !== d0.born && d1.from === 'hot' && pong.t === 'pong' && d1.seated === 1 && d1.hotOk === true || { d0, d1, s0, s1 }; });
  await check('real engine: the arrival: `end` with the rider\'s summary; the coach is deleted when its time is up (4 s here) and the sockets close with 4004', async () => {
    const T = train(arr - 4, 'linger=4'), a = await join(S, T.coach('c1'), key(), nm), e = await a.next('end', 9000), ph = await a.next(m => m.t === 'phase' && m.phase.p === 'ended', 3000).catch(() => null), d0 = await T.debug(S, 'c1'), code = await Promise.race([a.closed, sleep(7000).then(() => 'still open')]); await sleep(400); const d1 = await T.debug(S, 'c1');
    return Array.isArray(e.summary.stamps) && Math.abs(ph?.phase.closes - (T.dep + arr + 240)) < .01 && d0.ended > 0 && code === 4004 && d1.kept === null && d1.alarm === null || { e, ph, d0, code, d1 }; });
  await check('real engine: four minutes after the arrival it says `phase closed`: the host sends everybody off (4004) and deletes the coach at once; later sockets get 410', async () => {
    const T = train(arr + 235), a = await join(S, T.coach('c1'), key(), nm), t0 = Date.now(), ph = await a.next(m => m.t === 'phase' && m.phase.p === 'closed', 9000), code = await Promise.race([a.closed, sleep(3000).then(() => 'still open')]), took = Date.now() - t0; await sleep(400); const d1 = await T.debug(S, 'c1'), late = await status(S, T.coach('c1')), l = await T.list(S);
    note(`joined 5 s before the room closes (phase ${a.welcome.phase.p}); \`phase closed\` and close ${code} after ${took} ms; kept rows ${d1.kept}; a socket after that: ${late}`);
    return a.welcome.phase.p === 'ended' && ph.phase.p === 'closed' && code === 4004 && took < 8000 && d1.kept === null && d1.alarm === null && late === 410 && l.coaches.c1.humans === 0 || { w: a.welcome.phase, code, took, d1, late, l }; });
}

// Wake-ups and storage rows of coaches that run the real engine, measured live and scaled to an hour.
// The riders of the busy coach play: three raise a hand for a role and take it, everybody answers every call, one orders chai, one talks, one asks for the horn.
async function measureReal(S) {
  const secs = 125, T = train(-65), nm = { title: 'chai-inspector', tag: 'dm' };
  const pick = c => c.kind === 'card' ? 'power' : c.kind === 'hornreq' ? 'horn' : c.kind === 'ticket' ? 'wave' : c.kind === 'pour' ? c.c ?? .5 : c.kind === 'react' ? c.reactions?.[0] : c.kind === 'announce' ? c.lines?.[0] : 'brake';
  await check(`real engine, measured over ${secs} s around a departure: a coach with one rider who watches, and a full coach that plays`, async () => {
    const one = [await join(S, T.coach('c1'), key(), nm)], six = []; for (let i = 0; i < 6; i++) six.push(await join(S, T.coach('c2'), key(), nm)); await sleep(300);
    const n1 = `coach ${T.dep}/c1`, n2 = `coach ${T.dep}/c2`, a1 = await stats(S, n1), a2 = await stats(S, n2), t0 = Date.now(), all = [...one, ...six], heard0 = all.map(c => c.raw.length), kinds = {}, timers = []; let sent = 0;
    const say = (c, m) => { if (c.code === null) { c.send(m); sent++; } };
    for (const c of six) c.hook = m => { kinds[m.t] = (kinds[m.t] || 0) + 1; if (m.t === 'offer') say(c, { t: 'accept' }); if (m.t === 'call') timers.push(setTimeout(() => say(c, { t: 'answer', call: m.id, pick: pick(m), ms: 600 }), 700)); };
    ['driver', 'tt', 'pantry'].forEach((role, i) => say(six[i], { t: 'hand', role }));
    timers.push(setInterval(() => { for (const c of all) c.send('{"t":"ka"}'); }, 25000), setInterval(() => say(six[3], { t: 'order', item: 'cutting-chai' }), 20000), setInterval(() => say(six[4], { t: 'say', line: 'chai' }), 15000), setInterval(() => say(six[5], { t: 'horn' }), 30000));
    await sleep(secs * 1000); for (const t of timers) { clearInterval(t); clearTimeout(t); }
    const b1 = await stats(S, n1), b2 = await stats(S, n2), took = (Date.now() - t0) / 1000, k = 3600 / took, d = (a, b, f) => Math.round(((b[f] || 0) - (a[f] || 0)) * k), d1 = await T.debug(S, 'c1'), d2 = await T.debug(S, 'c2'), roles = (await join(S, T.coach('c2'), six[5].key, nm)).welcome.roles;
    const heard = i => Math.round((all[i].raw.length - heard0[i]) * k);
    const row = (label, a, b) => note(`${label}: per hour ${d(a, b, 'alarms')} alarms rung, ${d(a, b, 'wakes')} wake-ups from sleep, ${d(a, b, 'messages')} messages in, ${d(a, b, 'rows')} storage rows (${d(a, b, 'alarmsSet')} alarms set + ${d(a, b, 'coldWrites')} state writes), ${d(a, b, 'trainCalls')} calls to the dispatcher`);
    row('one rider, watching', a1, b1); row(`six riders, playing (${sent} events sent)`, a2, b2);
    note(`the full coach heard ${Object.entries(kinds).map(([t, n]) => `${t} ${n}`).join(', ')}; roles held by seats ${['driver', 'tt', 'pantry'].map(r => roles[r].seat).join(', ')}`);
    note(`messages out per rider and hour: ${heard(0)} (alone), ${heard(1)} (in the full coach); state ${d1.stateBytes} and ${d2.stateBytes} bytes, kept with the sockets: ${d1.hotOk && d2.hotOk}`);
    for (const c of all) c.close();
    return d(a1, b1, 'alarms') > 0 && d(a1, b1, 'rows') < 600 && kinds.call > 0 && d(a2, b2, 'coldWrites') <= 160 && d(a2, b2, 'rows') < 2000 && d1.hotOk && d2.hotOk || { a1, b1, a2, b2, kinds }; });
}

// ---- the run -----------------------------------------------------------------------------------------------------
const t0 = Date.now();
try {
  if (!fs.existsSync(path.join(root, 'dist', 'index.html'))) throw new Error('dist/ is missing: run `node tools/pack.mjs` first');
  const eng = path.join(root, 'src', 'party', 'engine.js');
  console.log(`wrangler ${spawnSync(wrangler, ['--version'], { encoding: 'utf8' }).stdout.trim().split('\n').pop()} · node ${process.version} · engine V${R.V}, sha256 ${crypto.createHash('sha256').update(fs.readFileSync(eng)).digest('hex').slice(0, 12)}, changed ${fs.statSync(eng).mtime.toISOString()} · scratch ${tmp}\n`);
  if (want(0)) { console.log('— the deploy commands, dry —'); dryRuns(); console.log('\n— whole trips of the real engine, replayed without a server —'); replay(); }
  const hooks = { TEST_HOOKS: '1' };

  if (want(1)) {
    const stub = config({ stub: true }); let A = await serve('stub', { vars: hooks, args: stub });
    console.log(`\n— 1: the host with the stand-in engine and test hooks, on ${A.base} (pid ${A.pid}) —`);
    await check('this run really has the stand-in engine (its welcome is the stand-in\'s, it takes `pace`)', async () => { const T = train(), a = await join(A, T.coach('c1')); a.send({ t: 'pace', every: 900 }); const quiet = await a.none('err', 500); await a.close(); return typeof a.welcome.phase === 'string' && quiet || a.welcome; });
    await api(A);
    const slow = [sleepAndWake(A), quick ? null : measure(A)]; // these mostly wait: they run beside the others
    await hello(A); await relay(A); await walking(A); await ticketless(A); await limits(A); await ticks(A); await restart(A); await ending(A); await dispatcher(A);
    await Promise.all(slow);
    A = await processRestart(A, hooks, stub); await A.stop();
  }
  if (want(2)) {
    const E = await serve('real', { vars: hooks, args: config() });
    console.log(`\n— 2: the host with the real engine (the bundle of the site) and test hooks, on ${E.base} (pid ${E.pid}) —`);
    const slow = [quick ? null : measureReal(E)]; await real(E); await walking(E); await Promise.all(slow); await E.stop();
  }
  if (want(3)) {
    const B = await serve('production'), P = await serve('plain', { cwd: fs.mkdtempSync(path.join(tmp, 'nocfg-')), args: ['--assets', path.join(root, 'dist'), '--name', 'indiabullettrain', '--compatibility-date', '2026-12-01'] });
    console.log(`\n— 3: wrangler.jsonc as it is, as deployed (real engine, no hooks), on ${B.base} (pid ${B.pid}), beside the plain static site without any config on ${P.base} (pid ${P.pid}) —`);
    await asInProduction(B, P); reloaded(B); await B.stop(); await P.stop();
  }
  if (want(4)) {
    const mock = { calls: [] }, turn = http.createServer((q, r) => { let b = ''; q.on('data', d => b += d); q.on('end', () => { mock.calls.push({ url: q.url, auth: q.headers.authorization, body: JSON.parse(b || '{}') }); r.writeHead(201, { 'content-type': 'application/json' }).end(JSON.stringify({ iceServers: [{ urls: ['turn:turn.example:3478?transport=udp'], username: 'mock-user', credential: 'mock-pass' }] })); }); });
    await new Promise(res => turn.listen(0, '127.0.0.1', res));
    const C = await serve('turn', { vars: { TEST_HOOKS: '1', PUBLIC_VOICE: 'on', TURN_KEY_ID: 'test-key-id', TURN_KEY_TOKEN: 'test-key-token', TURN_API: `http://127.0.0.1:${turn.address().port}/` }, args: config() });
    console.log(`\n— 4: with TURN keys (a stand-in for Cloudflare's TURN service on port ${turn.address().port}) and PUBLIC_VOICE on, on ${C.base} (pid ${C.pid}) —`);
    await withTurn(C, mock); await C.stop(); await new Promise(res => turn.close(res));
  }
  if (want(5)) {
    const D = await serve('off', { vars: { PARTY: 'off' } });
    console.log(`\n— 5: wrangler.jsonc as it is, with PARTY off, on ${D.base} (pid ${D.pid}) —`);
    await switchedOff(D); reloaded(D); await D.stop();
  }
} catch (e) { ok('the test run itself', false, e?.stack || e); }
finally {
  await stopAll();
  const left = []; for (const s of started) if (!(await portFree(s.port))) left.push(s.port);
  ok(`every process started here is stopped (${started.map(s => `${s.label} pid ${s.pid}`).join(', ')})`, left.length === 0, `still listening: ${left}`);
  if (!bad) fs.rmSync(tmp, { recursive: true, force: true }); else console.log(`\nlogs kept in ${tmp}`);
}
console.log(`\n${done - bad} of ${done} checks passed in ${Math.round((Date.now() - t0) / 1000)} s${bad ? `, ${bad} FAILED` : ''}`);
process.exit(bad ? 1 : 0);
