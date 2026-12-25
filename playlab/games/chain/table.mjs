#!/usr/bin/env node
// The table of SWEEP.md: clue-users against blind ones, and against a careless puller.
//   node table.mjs [--games 2000] [--variants a,b] [--players 2,3] [--set 'key=json;key=json' (changes the first variant named)]
import { loadRules } from '../../lib/rules.mjs';
import { sweep } from '../../lib/sweep.mjs';
import { playShared } from './sharing.mjs';
import { fileURLToPath } from 'node:url';

const options = Object.fromEntries(process.argv.slice(2).join(' ').split('--').filter(Boolean).map((o) => o.trim().split(/\s+/)));
const loaded = await loadRules(fileURLToPath(new URL('./rules.mjs', import.meta.url)));
// --set tries other numbers in the first variant without editing the rules: a=1;b=true
const tried = Object.fromEntries((options.set ?? '').split(';').filter(Boolean).map((o) => o.split('=')).map(([key, value]) => [key, JSON.parse(value)]));
const first = options.variants?.split(',')[0] ?? 'baseline';
const variants = { ...loaded.variants, [first]: { ...loaded.variants[first], params: { ...loaded.variants[first].params, ...tried } } };
const rules = { ...loaded, variants };
const games = Number(options.games ?? 2000);
const players = (options.players ?? '2,3,4,6,8').split(',').map(Number);
const n = (x, digits = 0) => (x === null || x === undefined ? '-' : x.toFixed(digits));

console.log('| variant | humans | away %: clue, careful | clue, careless | blind, careful | away %, all shared | persona: careful/careless puller | away % by round, all shared | right fingers %: clue | blind | gap | nobody % | never pulled % | round s | pull in step | pulled alone/one/more % | away % alone/one/more | seen % | oily % | innocent friends oily % | delivered, watches | vouches, looks, blames | chillar puller/passenger | one sensible action %: puller/passenger | winner was caught % | away is best of the round % | intents 1-4 met % |');
console.log(`|${' --- |'.repeat(27)}`);
for (const variant of options.variants?.split(',') ?? Object.keys(variants)) {
  for (const count of players) {
    const run = (policy) => sweep({ rules, games, players: [count], variants: [variant], policy })[0];
    const [clue, careless, blind] = ['clue+careful', 'clue+careless', 'blind+careful'].map(run);
    const shared = playShared({ rules, variant, players: count, games });
    const three = variant.startsWith('v3');
    const share = (r) => n((100 * r.away) / r.stops);
    const persona = three ? ['clue+careful', 'clue+careless'].map((puller) => share(playShared({ rules, variant, players: count, games, accuser: 'persona', puller }))).join('/') : '-';
    const m = clue.metrics;
    const right = [clue, blind].map((r) => r.metrics['right fingers %']);
    console.log(`| ${[
      variant, count, n(m['puller away %']), n(careless.metrics['puller away %']), n(blind.metrics['puller away %']), share(shared), persona, three ? Object.values(shared.byRound).map(share).join(' ') : '-',
      n(right[0]), n(right[1]), n(right[0] - right[1]), n(m['pointed at nobody %']), n(m['never pulled %']), n(m['round s']), n(m['pull in step'], 1),
      [m['pulled alone %'], m['pulled with one %'], m['pulled with more %']].map((x) => n(x)).join('/'),
      [m['away % alone'], m['away % with one'], m['away % with more']].map((x) => n(x)).join('/'),
      n(m['seen by a watcher %']), n(m['oily %']), n(m['innocent friends oily %']), `${n(m['delivered/round'], 1)}, ${n(m['watches/round'], 1)}`,
      `${n(m['vouches/round'], 1)}, ${n(m['looks/round'], 1)}, ${n(m['blames/round'], 1)}`,
      `${n(m['chillar puller'], 1)}/${n(m['chillar passenger'], 1)}`,
      `${n(m['one sensible action %, puller'])}/${n(m['one sensible action %, passenger'])}`,
      n(m['winner was caught %']), n(m['got away = best of the round %']),
      ['1-real-choice', '2-short-waits', '3-round-length', '4-puller-dares'].map((id) => n(clue.intents[id])).join(' '),
    ].join(' | ')} |`);
  }
}
