#!/usr/bin/env node
// roles2.mjs  Exploratory, not in the plan: does a rider prefer the round in which they had no ticket?
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));
const index = JSON.parse(readFileSync(join(here, 'runs2-index.json'), 'utf8'));
const rows = [];
for (const entry of index) {
  const log = readFileSync(join(here, entry.run, 'log.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  const start = log.find((e) => e.type === 'start'); const pair = /^([a-z]+)/.exec(entry.id)[1];
  const first = {}; const rules = {};
  for (const t of log.filter((e) => e.type === 'tags' && e.tags.phase === 'play')) { if (!first[t.tags.round]) { first[t.tags.round] = t.tags.role; rules[t.tags.round] = t.tags.rules; } }
  const caught = log.filter((e) => e.type === 'event' && e.kind === 'caught').map((e) => `${e.who[1]}:${e.round}`);
  const fun = (p, r, steps) => { const d = log.filter((e) => e.type === 'diary' && e.player === p && steps.has(e.step)); return d.length ? d.reduce((a, e) => a + e.fun, 0) / d.length : NaN; };
  const stepsOf = (r) => new Set(log.filter((e) => e.type === 'tags' && e.tags.round === r).map((e) => e.step));
  for (const seat of start.players) {
    const s = log.find((e) => e.type === 'survey' && e.player === seat.id); if (!s || !first[1] || !first[2]) continue;
    const r1 = first[1][seat.id], r2 = first[2][seat.id]; if (r1 === 'tt') continue;
    rows.push({ pair, name: seat.name, r1, r2, prefer: s.prefer, rules1: rules[1], rules2: rules[2], f1: fun(seat.id, 1, stepsOf(1)), f2: fun(seat.id, 2, stepsOf(2)), c1: caught.includes(`${seat.id}:1`), c2: caught.includes(`${seat.id}:2`) });
  }
}
const mean = (xs) => (xs.length ? (xs.reduce((a, b) => a + b, 0) / xs.length).toFixed(2) : '-');
const diff = rows.filter((r) => r.r1 !== r.r2 && r.prefer !== 'same');
const wtRound = (r) => (r.r1 === 'wt' ? 'first' : 'second');
console.log(`Riders whose ticket differed between the rounds and who chose a round: ${diff.length}. Chose the round WITHOUT a ticket: ${diff.filter((r) => r.prefer === wtRound(r)).length}.`);
for (const p of ['same', 'wait', 'xray', 'sitout', 'pass', 'forehead']) { const d = diff.filter((r) => r.pair === p); console.log(`  ${p}: ${d.filter((r) => r.prefer === wtRound(r)).length} of ${d.length}`); }
const all = rows.flatMap((r) => [{ role: r.r1, fun: r.f1, rules: r.rules1 }, { role: r.r2, fun: r.f2, rules: r.rules2 }]).filter((x) => Number.isFinite(x.fun));
for (const rules of ['v2', 'v2-pass', 'v2-forehead']) for (const role of ['wt', 'pakka']) { const xs = all.filter((x) => x.rules === rules && x.role === role); console.log(`fun as ${role} under ${rules}: ${mean(xs.map((x) => x.fun))} (${xs.length} player-rounds)`); }
const pass = rows.filter((r) => r.pair === 'pass'); const passRound = (r) => (r.rules1 === 'v2-pass' ? 1 : 2);
const holders = pass.filter((r) => (passRound(r) === 1 ? r.r1 : r.r2) === 'pakka');
console.log(`pass: riders who held a ticket at the start of the passing round: ${holders.length}; preferred the passing round: ${holders.filter((r) => r.prefer === (passRound(r) === 1 ? 'first' : 'second')).length}`);
const same = rows.filter((r) => r.pair === 'same'); console.log(`control riders with the same ticket state in both rounds: ${same.filter((r) => r.r1 === r.r2).length}, of them second ${same.filter((r) => r.r1 === r.r2 && r.prefer === 'second').length}`);
