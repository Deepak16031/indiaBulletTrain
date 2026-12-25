#!/usr/bin/env node
// analyse3.mjs [index.json]   The numbers PREREGISTRATION-3.md asks for.
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const index = JSON.parse(readFileSync(process.argv[2] || join(here, 'runs3-index.json'), 'utf8'));
const plan = JSON.parse(readFileSync(join(here, 'games3.json'), 'utf8'));
const NEGATIVE = new Set(['bored', 'confused', 'annoyed', 'left-out']);
const SETS = ['jolt', 'idle', 'hopeless', 'sealed', 'options', 'pass2'];
const GROSS = ['jolt', 'idle', 'hopeless', 'sealed'];
const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);
const g2 = (x) => (Number.isFinite(x) ? x.toFixed(2) : '-');
const pct = (x) => (Number.isFinite(x) ? `${Math.round(x * 100)}%` : '-');
const share = (xs, test) => (xs.length ? xs.filter(test).length / xs.length : NaN);

const records = []; const games = []; const byRules = {};
for (const entry of index) {
  const file = join(here, entry.run, 'log.jsonl');
  if (!existsSync(file)) continue;
  const log = readFileSync(file, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  const start = log.find((e) => e.type === 'start'); const end = log.find((e) => e.type === 'end');
  const game = plan.find((x) => x.id === entry.id); const m = /^([a-z0-9]+?)([012])-([PQ])([ab])$/.exec(entry.id); const set = m[1]; const order = Number(m[2]);
  const tags = log.filter((e) => e.type === 'tags'); const roundOf = new Map(tags.map((t) => [t.step, t.tags.round]));
  const startRole = {}; const rulesOf = {};
  for (const t of tags) if (t.tags.phase === 'play' && !startRole[t.tags.round]) { startRole[t.tags.round] = { ...t.tags.role }; rulesOf[t.tags.round] = t.tags.rules; }
  const otherRound = set === 'same' ? 2 : order; const normalRound = set === 'same' ? 1 : 3 - order; // in the control "other" is simply round 2
  for (const r of [1, 2]) {
    const o = byRules[rulesOf[r] || '?'] ||= { rounds: 0, caught: 0, valid: 0, steps: [], moves: 0, says: 0 }; o.rounds++; o.steps.push(tags.filter((t) => t.tags.round === r && t.tags.phase === 'play').length * 10);
    for (const e of log) { if (e.type === 'event' && e.round === r) { if (e.kind === 'caught') o.caught++; if (e.kind === 'valid') o.valid++; } if (e.type === 'move' && roundOf.get(e.step) === r) { o.moves++; if (e.say) o.says++; } }
  }
  games.push({ id: entry.id, ended: end?.reason, rules: `${rulesOf[1]} | ${rulesOf[2]}`, surveys: log.filter((e) => e.type === 'survey').length });
  for (const seat of start.players) {
    const key = seat.name.toLowerCase(); const model = game?.players.find((p) => p.key === key)?.model || '?';
    const diary = log.filter((e) => e.type === 'diary' && e.player === seat.id).map((e) => ({ ...e, round: roundOf.get(e.step) }));
    const per = (r) => { const ds = diary.filter((d) => d.round === r); return { n: ds.length, fun: mean(ds.map((d) => d.fun)), negative: share(ds, (d) => NEGATIVE.has(d.mood)), lookAways: ds.filter((d) => d.action === 'look-away').length, quit: ds.some((d) => d.action === 'quit') }; };
    const survey = log.find((e) => e.type === 'survey' && e.player === seat.id);
    const r1 = (startRole[1] || {})[seat.id]; const r2 = (startRole[2] || {})[seat.id];
    const cls = r1 === 'tt' ? 'tt' : 'rider'; const sameState = cls === 'tt' || (r1 && r1 === r2);
    const n = per(normalRound); const o = per(otherRound);
    // The plan's score: a quit during a round is a preference for the other round.
    let score = !survey?.prefer ? null : survey.prefer === 'same' ? 'same' : ((survey.prefer === 'first' ? 1 : 2) === normalRound ? 'normal' : 'other');
    if (o.quit) score = 'normal'; else if (n.quit) score = 'other';
    const checked = log.some((e) => e.type === 'move' && e.player === seat.id && roundOf.get(e.step) === otherRound && String(e.action).startsWith('check'));
    const counted = set === 'idle' ? cls === 'rider' && r1 === 'pakka' && r2 === 'pakka'
      : set === 'hopeless' ? cls === 'rider' && r1 === 'wt' && r2 === 'wt'
        : set === 'sealed' ? cls === 'tt' && checked
          : set === 'options' ? cls === 'rider' && sameState : sameState;
    records.push({ game: entry.id, set, order, key, model, cls, state: cls === 'tt' ? 'tt' : `${r1}/${r2}`, counted, score, said: survey?.prefer || null, why: survey?.preferWhy || '', normal: n, other: o, again: survey ? !!survey.again : null });
  }
}

const out = []; const table = (head, rows) => { out.push(`| ${head.join(' | ')} |`, `| ${head.map(() => '---').join(' | ')} |`, ...rows.map((r) => `| ${r.join(' | ')} |`), ''); };
const c = (xs, v) => xs.filter((r) => r.score === v).length; const tri = (xs) => `${c(xs, 'normal')} / ${c(xs, 'other')} / ${c(xs, 'same')}`;
out.push('# Ticketless feel test, third experiment: results', '', `${games.length} games, ${records.length} players. "normal / other / same" = prefer the normal round / the other round / no preference, after scoring quits as the plan says.`, '');
out.push('## Counted players', '');
table(['rule set', 'counted', 'prefer normal', 'share', 'registers (3/4, at least 5)', 'fault first: normal of n', 'fault second: normal of n', 'Opus n/o/s', 'Sonnet n/o/s', 'all players n/o/s'], SETS.map((s) => {
  const all = records.filter((r) => r.set === s); const t = all.filter((r) => r.counted); const sh = t.length ? c(t, 'normal') / t.length : NaN;
  const ord = (k) => { const x = t.filter((r) => r.order === k); return `${c(x, 'normal')} of ${x.length}`; };
  return [s, t.length, c(t, 'normal'), pct(sh), t.length < 5 ? 'too few' : sh >= 0.75 ? 'YES' : 'no', ord(1), ord(2), tri(t.filter((r) => r.model === 'opus')), tri(t.filter((r) => r.model === 'sonnet')), tri(all)];
}));
const reg = GROSS.map((s) => { const t = records.filter((r) => r.set === s && r.counted); return { s, n: t.length, ok: t.length >= 5 && c(t, 'normal') / t.length >= 0.75 }; });
const ctl = records.filter((r) => r.set === 'same' && r.counted); const first = ctl.filter((r) => r.score === 'normal').length; const second = ctl.filter((r) => r.score === 'other').length;
const ctlOk = ctl.length > 0 && Math.max(first, second) / ctl.length <= 0.75; const usable = reg.filter((x) => x.n >= 5);
out.push('## Control and verdict', '', `Control, counted players (${ctl.length}): first ${first}, second ${second}, same ${c(ctl, 'same')}. ${ctlOk ? 'Within the limit.' : 'OUTSIDE the limit.'} All control players: first ${records.filter((r) => r.set === 'same' && r.score === 'normal').length}, second ${records.filter((r) => r.set === 'same' && r.score === 'other').length}.`, '',
  `Gross faults that register: ${reg.filter((x) => x.ok).map((x) => x.s).join(', ') || 'none'} (${reg.filter((x) => x.ok).length} of ${usable.length} usable). Trust check: ${usable.length < 3 ? 'NO VERDICT (fewer than 3 usable faults)' : reg.filter((x) => x.ok).length >= 3 && ctlOk ? 'PASSED' : 'FAILED'}.`, '');
out.push('## pass2', '');
{ const all = records.filter((r) => r.set === 'pass2'); const t = all.filter((r) => r.counted); const holders = all.filter((r) => r.state === 'pakka/pakka'); const tts = all.filter((r) => r.cls === 'tt');
  out.push(`Counted players preferring the round with passing: ${c(t, 'other')} of ${t.length} (${pct(c(t, 'other') / t.length)}; predicted at least two thirds). Riders who held a ticket in both rounds: ${c(holders, 'other')} of ${holders.length} (predicted at least three quarters). TTs: ${c(tts, 'other')} of ${tts.length}. All players: ${c(all, 'other')} of ${all.length}.`, ''); }
out.push('## Feelings per round, all players (other round against the normal round, same player)', '');
table(['rule set', 'players', 'fun: normal', 'fun: other', 'lower / higher in the other', 'negative moods: normal', 'other', 'look-aways: normal', 'other', 'quits in: normal', 'other'], [...SETS, 'same'].map((s) => { const rs = records.filter((r) => r.set === s); const d = rs.map((r) => r.other.fun - r.normal.fun).filter(Number.isFinite); const mm = (pick) => mean(rs.map(pick).filter(Number.isFinite));
  return [s === 'same' ? 'control (round 2 against 1)' : s, rs.length, g2(mm((r) => r.normal.fun)), g2(mm((r) => r.other.fun)), `${d.filter((x) => x < 0).length} / ${d.filter((x) => x > 0).length}`, pct(mm((r) => r.normal.negative)), pct(mm((r) => r.other.negative)), rs.reduce((a, r) => a + r.normal.lookAways, 0), rs.reduce((a, r) => a + r.other.lookAways, 0), rs.filter((r) => r.normal.quit).length, rs.filter((r) => r.other.quit).length]; }));
out.push('## Counted players only: fun per round', '');
table(['rule set', 'counted', 'fun: normal', 'fun: other', 'negative moods: normal', 'other'], SETS.map((s) => { const rs = records.filter((r) => r.set === s && r.counted); const mm = (pick) => mean(rs.map(pick).filter(Number.isFinite)); return [s, rs.length, g2(mm((r) => r.normal.fun)), g2(mm((r) => r.other.fun)), pct(mm((r) => r.normal.negative)), pct(mm((r) => r.other.negative))]; }));
out.push('## What players did, per rule set', '');
table(['rule set', 'rounds', 'catches', 'wrong checks', 'share wrong', 'seconds a round', 'moves with talk'], Object.entries(byRules).map(([k, o]) => [k, o.rounds, o.caught, o.valid, pct(o.valid / ((o.valid + o.caught) || NaN)), Math.round(mean(o.steps)), pct(o.says / (o.moves || NaN))]));
out.push('## By model', '');
table(['model', 'players', 'fun', 'negative moods', 'quits', 'would play again'], [...new Set(records.map((r) => r.model))].map((mo) => { const rs = records.filter((r) => r.model === mo); return [mo, rs.length, g2(mean(rs.flatMap((r) => [r.normal.fun, r.other.fun]).filter(Number.isFinite))), pct(mean(rs.flatMap((r) => [r.normal.negative, r.other.negative]).filter(Number.isFinite))), rs.filter((r) => r.normal.quit || r.other.quit).length, pct(share(rs.filter((r) => r.again !== null), (r) => r.again))]; }));
out.push('## Reasons given', '');
for (const s of [...SETS, 'same']) { out.push(`### ${s}`, ''); for (const r of records.filter((x) => x.set === s && x.why)) out.push(`- ${r.key} (${r.model}, ${r.state}, ${r.counted ? 'counted' : 'not counted'}; ${r.score}${r.said && ((r.other.quit || r.normal.quit)) ? ', quit' : ''}): ${r.why}`); out.push(''); }
out.push('## Games', ''); table(['game', 'rules: round 1 | round 2', 'ended', 'surveys'], games.map((g) => [g.id, g.rules, g.ended || 'NOT FINISHED', g.surveys]));
console.log(out.join('\n'));
