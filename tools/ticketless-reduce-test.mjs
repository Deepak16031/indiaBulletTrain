// The browser's copy of a round of Ticketless: node tools/ticketless-reduce-test.mjs
import assert from 'node:assert/strict';
import * as T from '../src/party/ticketless-shared.js';
import { makeRules } from '../src/party/ticketless-rules.js';
import { makeTicketless } from '../src/party/ticketless.js';
const freeze = o => { if (o && typeof o === 'object') { Object.values(o).forEach(freeze); Object.freeze(o); } return o; };
const body = (ph, more) => ({ id: 7, ph, n: 1, of: 2, by: 1, in: [1, 2], at: 100, until: 200, tt: 1, riders: [{ seat: 2 }, { seat: 3, sim: true }], legs: {}, ring: null, shut: null, block: {}, bolts: {}, ...more });
let tl = null; const say = (ev, more) => (tl = T.reduce(tl, freeze({ t: 'tl', ev, ...more })), freeze(tl)); // frozen: reduce must not write into what it was given
const same = (ev, more) => { const was = tl; assert.equal(say(ev, more), was, ev); };
same('hic', { seat: 2 }); same('ring', { seat: 2, until: 1 });                          // no round: nothing
assert.equal(T.reduce(null, { t: 'wallet' }), null);
say('open', { tl: body('join', { tt: null, riders: [], in: [1] }) }); assert.equal(tl.you, null); say('in', { in: [1, 2] }); assert.deepEqual(tl.in, [1, 2]);
say('play', { tl: body('play') }); assert.equal(tl.ph, 'play'); say('you', { you: { role: 'tt', checks: 2, whistles: 2, tips: [] } }); assert.equal(tl.you.checks, 2);
same('hic', { seat: 3 }); same('stamp', { seat: 3, coach: 4 }); same('flash', { coach: 4 }); same('something-new', {});
say('go', { seat: 3, x0: 0, z0: 0, x: 0, z: 10, v: 1, at: 100, to: 110 }); assert.deepEqual(tl.legs[3], { x0: 0, z0: 0, x: 0, z: 10, v: 1, at: 100, to: 110 }); assert.deepEqual(T.legAt(tl.legs[3], 105), { x: 0, z: 5 }); assert.equal(T.legAt(tl.legs[3], 999).z, 10); assert.equal(T.legAt(tl.legs[3], 0).z, 0);
say('ring', { seat: 2, until: 111 }); assert.deepEqual(tl.ring, { seat: 2, until: 111 }); say('off', { seat: 2, why: 'ran' }); assert.equal(tl.ring, null);
say('ring', { seat: 3, until: 112 }); say('valid', { seat: 3 }); assert.equal(tl.ring, null);
say('ring', { seat: 2, until: 113 }); say('caught', { seat: 2, line: 'story' }); assert.equal(tl.ring, null); assert.deepEqual(tl.riders[0], { seat: 2, caught: true }); say('excuse', { seat: 2, pick: 'goat' }); assert.equal(tl.riders[0].excuse, 'goat');
say('bolt', { seat: 3, until: 120 }); say('whistle', { coach: 4, until: 121 }); say('block', { seat: 2, gate: 3, until: 122 }); assert.deepEqual([tl.bolts, tl.shut, tl.block], [{ 3: 120 }, { coach: 4, until: 121 }, { 3: { seat: 2, until: 122 } }]);
say('ring', { seat: 3, until: 130 }); say('left', { seat: 3 }); assert.deepEqual([tl.riders[1].out, tl.ring, tl.legs, tl.bolts], [true, null, {}, {}]); say('tt', { tt: 5 }); assert.equal(tl.tt, 5);
say('sum', { tl: body('sum', { sum: { why: 'none' } }) }); assert.equal(tl.you.role, 'tt'); assert.equal(tl.sum.why, 'none'); say('over'); assert.equal(tl, null);
// the shared numbers
for (const i of [3, 4, 5]) for (const p of [T.STAMPS[i], ...T.SPOTS[i]]) { assert.equal(p.coach, i); assert.equal(T.playCoach(p.z), i); assert.ok(Math.abs(p.lz) < 11.5 && Math.abs(p.x) < 2.1); }
assert.deepEqual(['3', '4', '5'].map(i => +T.STAMPS[i].z.toFixed(2)), [28.9, 8.15, -26.7]); assert.deepEqual([T.gateZ(2), T.gateZ(3), T.gateZ(4), T.gateZ(5)], [37.5, 12.5, -12.5, -37.5]);
assert.deepEqual([2, 3, 4, 5, 6, 7].map(n => [T.wtOf(n), T.checksOf(n)]), [[1, 1], [1, 2], [2, 2], [2, 2], [3, 3], [3, 3]]);
assert.deepEqual(Object.keys(makeRules({})), ['timers', 'fire', 'event', 'view', 'gone', 'back', 'stop', 'playing', 'sim']); assert.deepEqual(Object.keys(makeTicketless({})), ['banner', 'pad', 'tags', 'play', 'panel', 'busy', 'tap', 'update']);
console.log('ticketless reduce: ok');
