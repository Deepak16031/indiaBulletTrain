#!/usr/bin/env node
// analyse2.mjs [index.json]   The numbers PREREGISTRATION-2.md asks for.
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const index = JSON.parse(readFileSync(process.argv[2] || join(here, 'runs2-index.json'), 'utf8'));
const plan = JSON.parse(readFileSync(join(here, 'games2.json'), 'utf8'));
const NEGATIVE = new Set(['bored', 'confused', 'annoyed', 'left-out']);
const PAIRS = ['same', 'wait', 'cryptic', 'xray', 'sitout', 'pass', 'forehead'];
const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);
const f = (x, d = 2) => (Number.isFinite(x) ? (x > 0 && d === 2 ? '+' : '') + x.toFixed(d) : '-');
const g2 = (x) => (Number.isFinite(x) ? x.toFixed(2) : '-');
const pct = (x) => (Number.isFinite(x) ? `${Math.round(x * 100)}%` : '-');
const share = (xs, test) => (xs.length ? xs.filter(test).length / xs.length : NaN);

const records = []; const roundsBy = {}; const games = [];
for (const entry of index) {
  const file = join(here, entry.run, 'log.jsonl');
  if (!existsSync(file)) continue;
  const log = readFileSync(file, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  const start = log.find((e) => e.type === 'start'); const end = log.find((e) => e.type === 'end');
  const game = plan.find((x) => x.id === entry.id); const m = /^([a-z]+)([12])-/.exec(entry.id); const pair = m[1]; const order = Number(m[2]);
  const tags = log.filter((e) => e.type === 'tags');
  const rulesOf = {}; const roleOf = {}; const roundOfStep = new Map();
  for (const t of tags) { roundOfStep.set(t.step, t.tags.round); if (t.tags.rules && !rulesOf[t.tags.round]) rulesOf[t.tags.round] = t.tags.rules; if (!roleOf[t.tags.round] && t.tags.phase === 'play') roleOf[t.tags.round] = { ...t.tags.role }; }
  const normalRound = pair === 'same' ? 0 : (rulesOf[1] === 'v2' ? 1 : 2); const otherRound = normalRound ? 3 - normalRound : 0;
  const caught = log.filter((e) => e.type === 'event' && e.kind === 'caught').map((e) => ({ seat: e.who[1], round: e.round }));
  for (const r of [1, 2]) {
    const key = rulesOf[r] || '?'; const o = roundsBy[key] || (roundsBy[key] = { rounds: 0, valid: 0, caught: 0, moves: 0, says: 0, len: [] }); o.rounds++;
    for (const e of log) { if (e.type === 'event' && e.round === r) { if (e.kind === 'valid') o.valid++; if (e.kind === 'caught') o.caught++; } if (e.type === 'move' && roundOfStep.get(e.step) === r) { o.moves++; if (e.say) o.says++; } }
    const steps = tags.filter((t) => t.tags.round === r && t.tags.phase === 'play').length; o.len.push(steps * 10);
  }
  games.push({ id: entry.id, ended: end?.reason, rules: `${rulesOf[1]} | ${rulesOf[2]}`, answered: log.filter((e) => e.type === 'survey').length });
  for (const seat of start.players) {
    const key = seat.name.toLowerCase(); const model = game?.players.find((p) => p.key === key)?.model || '?';
    const diary = log.filter((e) => e.type === 'diary' && e.player === seat.id).map((e) => ({ ...e, round: roundOfStep.get(e.step) }));
    const per = (r) => { const ds = diary.filter((d) => d.round === r); return { n: ds.length, fun: mean(ds.map((d) => d.fun)), negative: share(ds, (d) => NEGATIVE.has(d.mood)), confused: share(ds, (d) => d.mood === 'confused'), lookAways: ds.filter((d) => d.action === 'look-away').length, quit: ds.some((d) => d.action === 'quit') }; };
    const survey = log.find((e) => e.type === 'survey' && e.player === seat.id);
    const prefer = survey?.prefer || null;
    const prefers = !prefer ? null : prefer === 'same' ? 'same' : pair === 'same' ? prefer : ((prefer === 'first' ? 1 : 2) === normalRound ? 'normal' : 'other');
    const cls = (roleOf[1] || {})[seat.id] === 'tt' ? 'tt' : 'rider';
    const ticketInOther = otherRound ? (roleOf[otherRound] || {})[seat.id] : null;
    records.push({ game: entry.id, pair, order, key, model, cls, prefer, prefers, why: survey?.preferWhy || '', normal: normalRound ? per(normalRound) : per(1), other: otherRound ? per(otherRound) : per(2),
      caughtInOther: caught.some((c) => c.seat === seat.id && c.round === otherRound), roleInOther: ticketInOther, again: survey ? !!survey.again : null, overall: survey?.overall ?? null });
  }
}

const out = []; const table = (head, rows) => { out.push(`| ${head.join(' | ')} |`, `| ${head.map(() => '---').join(' | ')} |`, ...rows.map((r) => `| ${r.join(' | ')} |`), ''); };
const targeted = (pair, r) => (pair === 'xray' ? r.cls === 'rider' : pair === 'sitout' ? r.cls === 'rider' && r.caughtInOther : pair === 'pass' ? true : true);
out.push('# Ticketless feel test, second experiment: results', '', `${games.length} games, ${records.length} players, ${records.filter((r) => r.prefer).length} preferences given.`, '');
out.push('## Which round was better', '');
table(['pair', 'targeted players', 'prefer normal', 'prefer the other', 'same', 'no answer', 'prefer normal: normal first / normal second', 'Opus: normal / other / same', 'Sonnet: normal / other / same', 'all 16: normal / other / same'],
  PAIRS.filter((p) => p !== 'same').map((p) => { const all = records.filter((r) => r.pair === p); const t = all.filter((r) => targeted(p, r)); const c = (xs, v) => xs.filter((r) => r.prefers === v).length; const by = (xs) => `${c(xs, 'normal')} / ${c(xs, 'other')} / ${c(xs, 'same')}`;
    return [p, t.length, c(t, 'normal'), c(t, 'other'), c(t, 'same'), t.filter((r) => !r.prefers).length, `${c(t.filter((r) => r.order === 2), 'normal')} of ${t.filter((r) => r.order === 2).length} / ${c(t.filter((r) => r.order === 1), 'normal')} of ${t.filter((r) => r.order === 1).length}`, by(t.filter((r) => r.model === 'opus')), by(t.filter((r) => r.model === 'sonnet')), by(all)]; }));
const same = records.filter((r) => r.pair === 'same');
out.push('## Control: the same rules in both rounds', '', `First ${same.filter((r) => r.prefer === 'first').length}, second ${same.filter((r) => r.prefer === 'second').length}, same ${same.filter((r) => r.prefer === 'same').length}, no answer ${same.filter((r) => !r.prefer).length} of ${same.length}. Fun in round 2 minus round 1: ${f(mean(same.map((r) => r.other.fun - r.normal.fun).filter(Number.isFinite)))}.`, '');
out.push('## Feelings per round (other round against the normal round, same player)', '');
table(['pair', 'players', 'fun: normal', 'fun: other', 'difference', 'lower / higher', 'negative moods: normal', 'other', 'confused: normal', 'other', 'look-aways: normal', 'other', 'quits in: normal', 'other'],
  PAIRS.filter((p) => p !== 'same').map((p) => { const rs = records.filter((r) => r.pair === p); const d = rs.map((r) => r.other.fun - r.normal.fun).filter(Number.isFinite);
    return [p, rs.length, g2(mean(rs.map((r) => r.normal.fun).filter(Number.isFinite))), g2(mean(rs.map((r) => r.other.fun).filter(Number.isFinite))), f(mean(d)), `${d.filter((x) => x < 0).length} / ${d.filter((x) => x > 0).length}`, pct(mean(rs.map((r) => r.normal.negative).filter(Number.isFinite))), pct(mean(rs.map((r) => r.other.negative).filter(Number.isFinite))), pct(mean(rs.map((r) => r.normal.confused).filter(Number.isFinite))), pct(mean(rs.map((r) => r.other.confused).filter(Number.isFinite))), rs.reduce((a, r) => a + r.normal.lookAways, 0), rs.reduce((a, r) => a + r.other.lookAways, 0), rs.filter((r) => r.normal.quit).length, rs.filter((r) => r.other.quit).length]; }));
out.push('## What players did, per rule set', '');
table(['rule set', 'rounds', 'catches', 'wrong checks', 'share wrong', 'seconds a round', 'moves with talk'], Object.entries(roundsBy).map(([k, o]) => [k, o.rounds, o.caught, o.valid, pct(o.valid / ((o.valid + o.caught) || NaN)), Math.round(mean(o.len)), pct(o.says / (o.moves || NaN))]));
out.push('## By model', '');
table(['model', 'players', 'fun', 'negative moods', 'quits', 'would play again', 'gave a preference'], [...new Set(records.map((r) => r.model))].map((m) => { const rs = records.filter((r) => r.model === m); return [m, rs.length, g2(mean(rs.flatMap((r) => [r.normal.fun, r.other.fun]).filter(Number.isFinite))), pct(mean(rs.flatMap((r) => [r.normal.negative, r.other.negative]).filter(Number.isFinite))), rs.filter((r) => r.normal.quit || r.other.quit).length, pct(share(rs.filter((r) => r.again !== null), (r) => r.again)), rs.filter((r) => r.prefer).length]; }));
out.push('## Reasons given', '');
for (const p of PAIRS) { out.push(`### ${p}`, ''); for (const r of records.filter((x) => x.pair === p && x.why)) out.push(`- ${r.key} (${r.model}, ${r.cls}${targeted(p, r) ? '' : ', not targeted'}; ${r.prefers}): ${r.why}`); out.push(''); }
out.push('## Games', ''); table(['game', 'rules: round 1 | round 2', 'ended', 'surveys'], games.map((g) => [g.id, g.rules, g.ended || 'NOT FINISHED', g.answered]));
console.log(out.join('\n'));
