#!/usr/bin/env node
// analyse.mjs <index.json> [--json]
// The numbers the pre-registration asks for, from the logs of the experiment's games.
// index.json: [{ id: 'sitout-P101', run: 'runs/<folder>' }, ...] with paths relative to this file.
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const index = JSON.parse(readFileSync(process.argv[2] || join(here, 'runs-index.json'), 'utf8'));
const plan = JSON.parse(readFileSync(join(here, 'games.json'), 'utf8'));
const asJson = process.argv.includes('--json');
const NEGATIVE = new Set(['bored', 'confused', 'annoyed', 'left-out']);
const CONDITIONS = ['v2', 'v2b', 'pass', 'forehead', 'sitout', 'blindtt', 'bigtrain', 'slowhic'];
const LABEL = { v2: 'v2 (A1)', v2b: 'v2 again (A2)', pass: 'v2-pass', forehead: 'v2-forehead', sitout: 'm-sitout', blindtt: 'm-blind-tt', bigtrain: 'm-big-train', slowhic: 'm-slow-hic (subtle)' };

const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);
const sd = (xs) => { if (xs.length < 2) return NaN; const m = mean(xs); return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / (xs.length - 1)); };
const f = (x, d = 2) => (Number.isFinite(x) ? x.toFixed(d) : '-');
const pct = (x) => (Number.isFinite(x) ? `${Math.round(x * 100)}%` : '-');
const share = (xs, test) => (xs.length ? xs.filter(test).length / xs.length : NaN);

// One record per player per game.
function readGame(entry) {
  const file = join(here, entry.run, 'log.jsonl');
  if (!existsSync(file)) return null;
  const log = readFileSync(file, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  const start = log.find((e) => e.type === 'start');
  if (!start) return null;
  const end = log.find((e) => e.type === 'end');
  const game = plan.find((g) => g.id === entry.id);
  const cond = entry.id.split('-')[0];
  const roleAt = new Map(); const roundAt = new Map();
  for (const e of log) if (e.type === 'tags') { roleAt.set(e.step, e.tags.role || {}); roundAt.set(e.step, e.tags.round); }
  const caughtAt = {}; // seat -> [{round, step}]
  for (const e of log) if (e.type === 'event' && e.kind === 'caught') (caughtAt[e.who[1]] ||= []).push({ round: e.round, step: e.step });
  const records = [];
  for (const seat of start.players) {
    if (seat.source !== 'agent' && seat.source !== 'human') continue;
    const key = seat.name.toLowerCase();
    const model = game?.players.find((p) => p.key === key)?.model || '?';
    const diary = log.filter((e) => e.type === 'diary' && e.player === seat.id).map((e) => ({ ...e, role: (roleAt.get(e.step) || {})[seat.id] || '?', round: roundAt.get(e.step) }));
    const survey = log.find((e) => e.type === 'survey' && e.player === seat.id);
    const afterCatch = diary.filter((d) => (caughtAt[seat.id] || []).some((c) => c.round === d.round && d.step >= c.step));
    records.push({
      game: entry.id, cond, variant: start.variant, seed: start.seed, panel: game?.panel, key, model, seat: seat.id,
      moves: diary.length, fun: mean(diary.map((d) => d.fun)), negative: share(diary, (d) => NEGATIVE.has(d.mood)),
      confused: share(diary, (d) => d.mood === 'confused'), bored: share(diary, (d) => d.mood === 'bored'),
      lookAways: diary.filter((d) => d.action === 'look-away').length, quit: diary.some((d) => d.action === 'quit'),
      again: survey ? !!survey.again : null, tellFriend: survey ? !!survey.tellFriend : null, overall: survey ? survey.overall : null,
      byRole: Object.fromEntries(['tt', 'wt', 'pakka', 'caught'].map((r) => { const ds = diary.filter((d) => d.role === r); return [r, { n: ds.length, fun: mean(ds.map((d) => d.fun)), negative: share(ds, (d) => NEGATIVE.has(d.mood)) }]; })),
      wasCaught: !!(caughtAt[seat.id] || []).length, afterCatch: { n: afterCatch.length, fun: mean(afterCatch.map((d) => d.fun)), negative: share(afterCatch, (d) => NEGATIVE.has(d.mood)), moods: afterCatch.map((d) => d.mood) },
      diary, survey,
    });
  }
  const checks = log.filter((e) => e.type === 'event' && (e.kind === 'caught' || e.kind === 'valid'));
  return { id: entry.id, cond, ended: end?.reason, lastT: end?.t, records, wrongShare: share(checks, (e) => e.kind === 'valid'), checks: checks.length, catches: checks.filter((e) => e.kind === 'caught').length,
    rounds: log.filter((e) => e.type === 'event' && e.kind === 'round-end').map((e) => e.t) };
}

const games = index.map(readGame).filter(Boolean);
const records = games.flatMap((g) => g.records);
const of = (cond) => records.filter((r) => r.cond === cond);
const pairKey = (r) => `${r.key}-${r.seed}`;

function summary(cond) {
  const rs = of(cond); const base = of('v2');
  const paired = (pick) => rs.map((r) => { const b = base.find((x) => pairKey(x) === pairKey(r)); return b && Number.isFinite(pick(r)) && Number.isFinite(pick(b)) ? pick(r) - pick(b) : null; }).filter((x) => x !== null);
  const dFun = paired((r) => r.fun); const dNeg = paired((r) => r.negative);
  const roleStat = (role, pick) => { const xs = rs.filter((r) => r.byRole[role].n > 0).map((r) => pick(r.byRole[role])); return { n: xs.length, mean: mean(xs) }; };
  const caught = rs.filter((r) => r.wasCaught && r.afterCatch.n > 0);
  const surveys = rs.filter((r) => r.survey);
  return {
    cond, games: games.filter((g) => g.cond === cond).length, players: rs.length,
    fun: mean(rs.map((r) => r.fun)), funSd: sd(rs.map((r) => r.fun)), negative: mean(rs.map((r) => r.negative)),
    confused: mean(rs.map((r) => r.confused)), bored: mean(rs.map((r) => r.bored)),
    lookAways: rs.reduce((a, r) => a + r.lookAways, 0), quits: rs.filter((r) => r.quit).length,
    again: share(surveys, (r) => r.again), tellFriend: share(surveys, (r) => r.tellFriend), overall: mean(surveys.map((r) => r.overall)),
    dFun: mean(dFun), dFunSd: sd(dFun), dFunLower: dFun.filter((x) => x < 0).length, dFunHigher: dFun.filter((x) => x > 0).length, dNeg: mean(dNeg), pairs: dFun.length,
    tt: { fun: roleStat('tt', (x) => x.fun), negative: roleStat('tt', (x) => x.negative) },
    wt: { fun: roleStat('wt', (x) => x.fun), negative: roleStat('wt', (x) => x.negative) },
    pakka: { fun: roleStat('pakka', (x) => x.fun), negative: roleStat('pakka', (x) => x.negative) },
    afterCatch: { players: caught.length, fun: mean(caught.map((r) => r.afterCatch.fun)), negative: mean(caught.map((r) => r.afterCatch.negative)), boredOrLeftOut: caught.filter((r) => r.afterCatch.moods.some((m) => m === 'bored' || m === 'left-out')).length },
    wrongShare: mean(games.filter((g) => g.cond === cond && g.checks).map((g) => g.wrongShare)), checksPerGame: mean(games.filter((g) => g.cond === cond).map((g) => g.checks)),
  };
}

const S = Object.fromEntries(CONDITIONS.filter((c) => of(c).length).map((c) => [c, summary(c)]));
if (asJson) { console.log(JSON.stringify({ summaries: S, records: records.map(({ diary, survey, ...r }) => r) }, null, 1)); process.exit(0); }

const out = [];
const table = (head, rows) => { out.push(`| ${head.join(' | ')} |`, `| ${head.map(() => '---').join(' | ')} |`, ...rows.map((r) => `| ${r.join(' | ')} |`), ''); };
out.push('# Ticketless feel test: results', '', `${games.length} games, ${records.length} player records. Negative moods: bored, confused, annoyed, left-out. "vs v2" is the mean difference to the same persona on the same seed in v2 (A1); roles differ between those two games, because seats follow the order of joining.`, '');
out.push('## All conditions', '');
table(['condition', 'games', 'players', 'fun (sd)', 'vs v2', 'lower / higher', 'negative moods', 'vs v2', 'look-aways', 'quits', 'again', 'tell a friend', 'overall'],
  Object.values(S).map((s) => [LABEL[s.cond], s.games, s.players, `${f(s.fun)} (${f(s.funSd)})`, s.cond === 'v2' ? '' : `${s.dFun > 0 ? '+' : ''}${f(s.dFun)}`, s.cond === 'v2' ? '' : `${s.dFunLower} / ${s.dFunHigher} of ${s.pairs}`, pct(s.negative), s.cond === 'v2' ? '' : `${s.dNeg > 0 ? '+' : ''}${Math.round(s.dNeg * 100)} pts`, s.lookAways, s.quits, pct(s.again), pct(s.tellFriend), f(s.overall, 1)]));
if (S.v2 && S.v2b) {
  const gapF = Math.abs(S.v2b.fun - S.v2.fun), gapN = Math.abs(S.v2b.negative - S.v2.negative);
  out.push('## Noise floor (P1)', '', `The same game played twice (A1, A2): mean fun differs by ${f(gapF)}, negative moods by ${Math.round(gapN * 100)} points. Per persona and seed the difference in fun has mean ${f(S.v2b.dFun)} and sd ${f(S.v2b.dFunSd)}.`, `Prediction: under 0.5 and under 15 points. ${gapF < 0.5 && gapN < 0.15 ? 'Held.' : 'Did NOT hold: differences up to this size are noise.'}`, '');
}
out.push('## By role', '');
table(['condition', 'TT fun', 'TT negative', 'ticketless fun', 'ticketless negative', 'ticket holder fun', 'ticket holder negative', 'after being caught: players', 'fun', 'negative', 'bored or left-out', 'wrong checks', 'checks a game'],
  Object.values(S).map((s) => [LABEL[s.cond], f(s.tt.fun.mean), pct(s.tt.negative.mean), f(s.wt.fun.mean), pct(s.wt.negative.mean), f(s.pakka.fun.mean), pct(s.pakka.negative.mean), s.afterCatch.players, f(s.afterCatch.fun), pct(s.afterCatch.negative), s.afterCatch.boredOrLeftOut, pct(s.wrongShare), f(s.checksPerGame, 1)]));
out.push('## By model', '');
const models = [...new Set(records.map((r) => r.model))];
table(['model', 'players', 'fun', 'negative moods', 'confused', 'look-aways', 'quits', 'again'], models.map((m) => { const rs = records.filter((r) => r.model === m); return [m, rs.length, f(mean(rs.map((r) => r.fun))), pct(mean(rs.map((r) => r.negative))), pct(mean(rs.map((r) => r.confused))), rs.reduce((a, r) => a + r.lookAways, 0), rs.filter((r) => r.quit).length, pct(share(rs.filter((r) => r.survey), (r) => r.again))]; }));
out.push('## By persona', '');
const keys = [...new Set(records.map((r) => r.key))];
table(['persona', 'games', 'fun', 'negative moods', 'look-aways', 'quits', 'again'], keys.map((k) => { const rs = records.filter((r) => r.key === k); return [k, rs.length, f(mean(rs.map((r) => r.fun))), pct(mean(rs.map((r) => r.negative))), rs.reduce((a, r) => a + r.lookAways, 0), rs.filter((r) => r.quit).length, pct(share(rs.filter((r) => r.survey), (r) => r.again))]; }));
out.push('## Games', '');
table(['game', 'ended', 'round ends at (s)', 'checks', 'catches', 'players who answered'], games.map((g) => [g.id, g.ended || 'NOT FINISHED', g.rounds.join(', '), g.checks, g.catches, g.records.filter((r) => r.survey).length + ' of ' + g.records.length]));
console.log(out.join('\n'));
