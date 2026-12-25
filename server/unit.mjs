// node server/unit.mjs: the plain functions of the server (logic.js) and the stand-in engine, without Cloudflare.
import fs from 'node:fs';
import * as L from './logic.js';
import * as E from './stub/engine.js';
import * as R from './engine.js'; // the real one, as the Worker bundles it
import { makeTimetable } from '../src/core/timetable.js';

let bad = 0; const ok = (name, cond, more = '') => { console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${cond || !more ? '' : '  ' + more}`); if (!cond) bad++; };
const root = new URL('..', import.meta.url);

// --- the timetable the server uses is the page's ---
const line = JSON.parse(fs.readFileSync(new URL('public/data/line.json', root), 'utf8')), page = makeTimetable(line.stations);
const now = Math.floor(Date.now() / 1000), dep = L.tripAt(now), q = page.at(dep);
ok('a departure is a trip with the page\'s arrival time', L.tripOf(dep) && Math.abs(L.tripOf(dep).arr - q.arr) < .001 && L.tripOf(dep).dir === q.dir);
ok('the example departure 1766579400 is one', !!L.tripOf(1766579400));
ok('one second off is no departure', L.tripOf(dep + 1) === null && L.tripOf(dep - 1) === null && L.tripOf(1.5) === null && L.tripOf(NaN) === null && L.tripOf('x') === null);
ok('trains leave every three hours in turn', L.tripOf(dep + L.HALF).dir === -L.tripOf(dep).dir && L.tripOf(dep + L.HALF).from === L.tripOf(dep).to);
const T = L.tripOf(dep);
ok('a coach opens 30 min before and shuts 4 min after the trip', L.windowOf(T, T.dep - 1801) === 'early' && L.windowOf(T, T.dep - 1800) === 'open' && L.windowOf(T, T.arr + 239) === 'open' && L.windowOf(T, T.arr + 240) === 'gone');
ok('the coach is deleted after the Worker stops letting people in', T.dep + L.HARD_STOP > T.arr + L.CLOSE_AFTER + L.END_LINGER);
{ let fine = true; for (let t = dep; t < dep + 86400; t += 97) { const n = L.nextTrips(t, 3); if (n.length !== 3 || n.some(x => L.windowOf(x, t) === 'gone') || n[1].dep - n[0].dep !== L.HALF || n[0].dep > t + L.HALF) fine = false; } ok('the next trains at any moment of a day: three, in order, none over', fine); }

// --- who and where ---
ok('a rider id is 16 hex of SHA-256 of the key', await L.pidOf('abc') === 'ba7816bf8f01cfea');
ok('the page\'s 32 hex keys pass, short or odd ones do not', L.KEY.test('0123456789abcdef0123456789abcdef') && !L.KEY.test('short') && !L.KEY.test('x'.repeat(129)) && !L.KEY.test('0123456789abcdef 123456789abcdef'));
const P = L.parseCoach;
ok('coach addresses', P('/api/coach/1766579400/c1')?.kind === 'pub' && P('/api/coach/1766579400/c40')?.n === 40 && P('/api/coach/1766579400/c1').cap === 6 && P('/api/coach/1766579400/p' + 'a'.repeat(32))?.kind === 'pvt' && P('/api/coach/1766579400/p' + 'a'.repeat(32)).cap === 8);
ok('bad coach addresses', [`c0`, `c41`, `c01`, `c`, `p${'a'.repeat(31)}`, `p${'A'.repeat(32)}`, `p${'g'.repeat(32)}`, `x1`, `c1/`, `c1?x`].every(c => P('/api/coach/1766579400/' + c) === null) && P('/api/coach/abc/c1') === null && P('/api/coach//c1') === null);
ok('a private coach is listed under a mark, not its name', (await L.markOf(P('/api/coach/1766579400/p' + 'a'.repeat(32)))).length === 11 && !(await L.markOf(P('/api/coach/1766579400/p' + 'a'.repeat(32)))).includes('aaaa') && await L.markOf(P('/api/coach/1766579400/c7')) === 'c7');
ok('addresses: IPv4 whole, IPv6 by its first 64 bits', L.addrKey('203.0.113.9') === '203.0.113.9' && L.addrKey('2401:4900:1c5a:21f:aaaa:bbbb:cccc:dddd') === L.addrKey('2401:4900:1c5a:021f::1') && L.addrKey('2401:4900:1c5a:21f::1') !== L.addrKey('2401:4900:1c5a:220::1') && L.addrKey('::1') === '0:0:0:0::/64' && L.addrKey(undefined) === 'none');
ok('an address mark differs from train to train and does not show the address', await L.addrMark('203.0.113.9', 1) !== await L.addrMark('203.0.113.9', 2) && !(await L.addrMark('203.0.113.9', 1)).includes('203'));

// --- the dispatcher's pick ---
const pick = L.pickCoach;
ok('pick: an empty train starts with coach 1', pick([]) === 1);
ok('pick: the fullest coach with a free seat', pick([{ n: 1, humans: 2, seats: 2 }, { n: 2, humans: 5, seats: 5 }, { n: 3, humans: 6, seats: 6 }]) === 2);
ok('pick: the lowest number wins a tie', pick([{ n: 4, humans: 3, seats: 3 }, { n: 2, humans: 3, seats: 3 }]) === 2);
ok('pick: all full, the next number', pick([{ n: 1, humans: 6, seats: 6 }, { n: 2, humans: 6, seats: 6 }]) === 3);
ok('pick: seats held for people who are away count as taken', pick([{ n: 1, humans: 2, seats: 6 }]) === 2);
ok('pick: a coach everybody left is used again before a new one', pick([{ n: 1, humans: 6, seats: 6 }, { n: 2, humans: 0, seats: 2 }]) === 2);
ok('pick: none when every coach is full', pick(Array.from({ length: 40 }, (_, i) => ({ n: i + 1, humans: 6, seats: 6 }))) === 0);

// --- limits and switches ---
{ const b = {}; let n = 0; for (let i = 0; i < 500; i++) if (L.take(b, 1000, [150, 50])) n++; const first = n; for (let i = 0; i < 500; i++) if (L.take(b, 2000, [150, 50])) n++; ok('token bucket: a burst of 150, then 50 a second', first === 150 && n === 200); }
ok('UTF-8 size', L.bytes('abc') === 3 && L.bytes('नमस्ते') === 18 && L.bytes('é') === 2);
const F = L.flagsOf;
ok('flags: the defaults in wrangler.jsonc', JSON.stringify(F({ PARTY: 'on', VOICE: 'on', PUBLIC_VOICE: 'off' })) === '{"party":true,"voice":true,"publicVoice":false,"turn":false}');
ok('flags: public voice needs the switch AND both TURN secrets', !F({ PARTY: 'on', VOICE: 'on', PUBLIC_VOICE: 'on' }).publicVoice && !F({ PARTY: 'on', VOICE: 'on', PUBLIC_VOICE: 'on', TURN_KEY_ID: 'x' }).publicVoice && F({ PARTY: 'on', VOICE: 'on', PUBLIC_VOICE: 'on', TURN_KEY_ID: 'x', TURN_KEY_TOKEN: 'y' }).publicVoice && !F({ PARTY: 'on', VOICE: 'on', PUBLIC_VOICE: 'off', TURN_KEY_ID: 'x', TURN_KEY_TOKEN: 'y' }).publicVoice);
ok('flags: PARTY off switches voice off too; nothing set is off', !F({ PARTY: 'off', VOICE: 'on' }).voice && !F({}).party && !F(undefined).party && !F({ PARTY: 'on', VOICE: 'off', PUBLIC_VOICE: 'on', TURN_KEY_ID: 'x', TURN_KEY_TOKEN: 'y' }).publicVoice);
const H = (env, u) => L.hooksOn(env, new URL(u));
ok('test hooks need the variable AND this computer', H({ TEST_HOOKS: '1' }, 'http://127.0.0.1:8787/x') && H({ TEST_HOOKS: '1' }, 'http://localhost:8787/x') && !H({ TEST_HOOKS: '1' }, 'https://indiabullettrain.deepak16031.workers.dev/x') && !H({}, 'http://127.0.0.1:8787/x') && !H({ TEST_HOOKS: 'on' }, 'http://localhost/x') && !H({ TEST_HOOKS: '1' }, 'http://localhost.evil.example/x'));
ok('test options are numbers within bounds', JSON.stringify(L.testOpts(new URLSearchParams('skew=5000&save=2&cap=3&addr=a.b&linger=x&hello=-1&boards='))) === '{"skew":5000,"save":2,"cap":3,"addr":"a.b"}');

// --- riders on the floor ---
{
  const mv = L.moveOf, good = { t: 'mv', x: 1.234, z: -7.891, r: 1, a: 'walk', s: -1 }, J = JSON.stringify;
  ok('mv: a good one is rounded to 2 decimals and carries nothing else', J(mv({ ...good, seat: 5, pid: 'x', extra: 'y' })) === '{"x":1.23,"z":-7.89,"r":1,"a":"walk","s":-1}');
  ok('mv: a point off the floor is brought back to its edge', J([mv({ ...good, x: 99, z: -99 }), mv({ ...good, x: -1e308, z: 1e308 })].map(p => [p.x, p.z])) === '[[2.4,-87.2],[-2.4,112.2]]');
  ok('mv: every coach of the train can be walked in, from the front window to the rear one', [111.9, 87.5, 25, 0, -62.5, -86.9].every(z => mv({ ...good, z }).z === z));
  ok('mv: the facing is wrapped into -PI..PI', [7, -7, 100, 1e300, -Math.PI, Math.PI, 3 * Math.PI].every(r => Math.abs(mv({ ...good, r }).r) <= Math.PI) && mv({ ...good, r: 2 * Math.PI + .5 }).r === .5 && mv({ ...good, r: -4 }).r === 2.28);
  ok('mv: values that are no use drop the message', [{ x: '1' }, { x: NaN }, { z: Infinity }, { z: null }, { r: undefined }, { r: {} }, { a: 'fly' }, { a: 1 }, { a: ['walk'] }, { s: 900 }, { s: -2 }, { s: 1.5 }, { s: '3' }, { s: undefined }].every(x => mv({ ...good, ...x }) === null) && mv(null) === null && mv({}) === null);
  ok('mv: every way of going and every seat number passes', ['walk', 'stand', 'sit', 'run'].every(a => mv({ ...good, a })) && [-1, 0, 31, 63, 100, 417, 899].every(s => mv({ ...good, s })?.s === s));
  ok('em: the eight gestures and nothing else', ['wave', 'yes', 'no', 'jump', 'dance', 'clap', 'cheers', 'sit'].every(k => L.gestureOf({ k }) === k) && ['', 'kick', 'constructor', 1, null, undefined, ['wave']].every(k => L.gestureOf({ k }) === null) && L.gestureOf(null) === null);
  const count = lim => { const b = {}; let n = 0; for (let i = 0; i < 50; i++) if (L.take(b, 1000, lim)) n++; const burst = n; for (let i = 0; i < 50; i++) if (L.take(b, 2000, lim)) n++; return [burst, n - burst].join(); };
  ok('mv: a burst of 8 then 5 a second; em: 3 then 1', count(L.MOVES) === '8,5' && count(L.EMOTES) === '3,1');
}

// --- the stand-in engine keeps the real one's promises that the host relies on ---
{
  const run = seed => { const st = E.create({ seed, dep, kind: 'pvt', cap: 3, voice: true }), log = []; let s2 = st, t = dep + 10; const ev = e => { log.push(JSON.stringify(E.apply(s2, e, t))); s2 = JSON.parse(JSON.stringify(s2)); t += 1.5; };
    ev({ t: 'join', pid: 'aaaa', name: { title: 'x', tag: 'dm' }, v: 1 }); ev({ t: 'join', pid: 'bbbb', name: { text: ' hi\u0007 ' }, v: 1 }); ev({ t: 'voice', pid: 'aaaa', on: true }); ev({ t: 'voice', pid: 'bbbb', on: true });
    ev({ t: 'rtc', pid: 'aaaa', to: 2, data: { d: 1 } }); ev({ t: 'say', pid: 'bbbb', line: 'chai' }); ev({ t: 'gone', pid: 'aaaa' }); t += 100; ev({ t: 'tick' }); ev({ t: 'join', pid: 'aaaa', v: 1 }); ev({ t: 'join', pid: 'cccc', v: 1 }); ev({ t: 'join', pid: 'dddd', v: 1 });
    return { log, st: JSON.stringify(s2) }; };
  const a = run(7), b = run(7);
  ok('engine: the same seed and events give the same state and messages, through JSON', a.st === b.st && a.log.join() === b.log.join());
  ok('engine: no pid in any message', !/aaaa|bbbb|cccc|dddd/.test(a.log.map(l => JSON.stringify(JSON.parse(l).map(o => o.m))).join()));
  ok('engine: a returning rider gets the seat back, a full coach says full', a.log[8].includes('"you":{"seat":1}') && a.log[10].includes('"t":"full"'));
  const st = E.create({ seed: 1, dep, kind: 'pub', cap: 6, voice: false }); let threw = false;
  for (const e of [null, 1, 'x', {}, { t: 1 }, { t: 'join' }, { t: 'join', pid: 5 }, { t: 'rtc', pid: 'a', to: {}, data: 1n }, { t: 'tick' }, { t: 'say', pid: 'zz', line: {} }, { t: 'pace', pid: 'zz', every: NaN }]) for (const t of [dep, NaN, -1, 'x', Infinity]) try { if (!Array.isArray(E.apply(st, e, t))) threw = true; } catch { threw = true; }
  ok('engine: never throws, always answers a list', !threw);
  ok('engine: an empty coach asks for no tick', E.due(E.create({ seed: 1, dep, kind: 'pub', cap: 6, voice: false })) === Infinity && E.count(st).humans === 0);
}
// --- what the host takes for granted about the real engine (src/party/engine.js) ---
{
  const pid = i => 'abcdef012345678' + i, st = R.create({ seed: 9, dep, kind: 'pub', cap: 6, voice: false }), S = R.scheduleOf(dep), all = [];
  const ev = (e, t) => { const out = R.apply(st, e, t); all.push(...out); return out; }, kinds = out => out.map(o => o.m.t).join();
  ok('real engine: version 1, the same trip as the server\'s timetable, the room closes when the Worker stops letting people in', R.V === 1 && st.dep === dep && S.arr === T.arr && S.close === T.arr + L.CLOSE_AFTER);
  const j1 = ev({ t: 'join', pid: pid(1), name: { title: 'x', tag: 'dm' }, v: R.V }, dep - 100);
  ok('real engine: a join is answered with `welcome`, and view() then shows a seat', j1.some(o => o.to === pid(1) && o.m.t === 'welcome') && R.view(st, pid(1), dep - 99).you?.seat >= 1 && R.view(st, pid(2), dep - 99).you === null);
  const j2 = ev({ t: 'join', pid: pid(1), name: { title: 'x', tag: 'dm' }, v: R.V }, dep - 98);
  ok('real engine: the same id again: the first message is `moved`, for the old connection', j2[0].to === pid(1) && j2[0].m.t === 'moved' && j2.some(o => o.m.t === 'welcome') && R.count(st).humans === 1);
  for (let i = 2; i <= 6; i++) ev({ t: 'join', pid: pid(i), name: {}, v: R.V }, dep - 97 + i);
  const j7 = ev({ t: 'join', pid: pid(7), name: {}, v: R.V }, dep - 80);
  ok('real engine: the 7th is told `full` and has no seat; count() counts the people connected', kinds(j7) === 'full' && R.view(st, pid(7), dep - 80).you === null && R.count(st).humans === 6);
  ev({ t: 'gone', pid: pid(2) }, dep - 70);
  ok('real engine: somebody who left has no seat in view() and is not counted', R.view(st, pid(2), dep - 69).you === null && R.count(st).humans === 5);
  ok('real engine: a wrong version is refused with an err', ev({ t: 'join', pid: pid(8), name: {}, v: 2 }, dep - 60).some(o => o.to === pid(8) && o.m.t === 'err' && o.m.code === 'version') && R.view(st, pid(8), dep - 60).you === null);
  let ticks = 0, end = 0, closed = 0, t = dep - 60, copy = st;
  for (;;) { const d = R.due(st); if (!(d < Infinity) || ticks > 5000) break; t = Math.max(t, d); for (const o of ev({ t: 'tick' }, t)) { if (o.m.t === 'end' && !end) end = t; if (o.m.t === 'phase' && o.m.phase.p === 'closed') closed = t; } ticks++; }
  ok('real engine: driven only by due() and tick it says `end` at the arrival and `phase closed` 240 s later, then asks for nothing', Math.abs(end - T.arr) < 1 && Math.abs(closed - T.arr - 240) < 1 && R.due(st) === Infinity && !st.bug, `end ${end - T.arr} closed ${closed - T.arr} ticks ${ticks} bug ${st.bugText}`);
  ok('real engine: a join after that is refused with `err closed`', ev({ t: 'join', pid: pid(1), name: {}, v: R.V }, closed + 5).some(o => o.m.t === 'err' && o.m.code === 'closed'));
  ok('real engine: no id in any message; the state is plain JSON', !all.some(o => JSON.stringify(o.m).includes('abcdef0123')) && JSON.stringify(JSON.parse(JSON.stringify(st))) === JSON.stringify(st));
  ok('real engine: an empty coach asks for no tick', R.due(R.create({ seed: 1, dep, kind: 'pub', cap: 6, voice: false })) === Infinity);
}
console.log(bad ? `\n${bad} FAILED` : '\nall passed'); process.exit(bad ? 1 : 0);
