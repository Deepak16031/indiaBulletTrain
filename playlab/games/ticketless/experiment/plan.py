#!/usr/bin/env python3
# plan.py <work-folder> <seat-folder> -> games.json (the 32 games of the experiment) here, and startall.sh in the work folder
import json, os, pathlib, sys
T = pathlib.Path(__file__).resolve().parent; LAB = T.parents[2]; W = pathlib.Path(sys.argv[1]).resolve(); seat = pathlib.Path(sys.argv[2]).resolve()
conds = [('v2','v2'),('v2b','v2'),('pass','v2-pass'),('forehead','v2-forehead'),('sitout','v2-m-sitout'),('blindtt','v2-m-blind-tt'),('bigtrain','v2-m-big-train'),('slowhic','v2-m-slow-hic')]
panels = {'P':['riya','arjun','meera','kabir'],'Q':['sana','dev','sunil','zoya']}
big = {'riya','meera','sana','zoya'}
games = []; port = 8811
# order: interleave conditions so that a stop midway still leaves every condition with games
for seed in (101, 202):
    for pn, keys in panels.items():
        for cid, variant in conds:
            players = [{'key': k, 'model': ('sonnet' if (k in big) == (seed == 101) else 'haiku')} for k in keys]
            games.append({'id': f'{cid}-{pn}{seed}', 'variant': variant, 'port': port, 'seed': seed, 'panel': pn, 'players': players}); port += 1
(T/'games.json').write_text(json.dumps(games, indent=1))
lines = ['#!/bin/sh', f'cd {LAB}', f'mkdir -p {W}/games']
for g in games:
    keys = ' '.join(p['key'] for p in g['players'])
    lines.append(f"mkdir -p {seat}/g/{g['id']}; (node bin/lab-serve.mjs games/ticketless/rules.mjs --players 4 --seed {g['seed']} --variant {g['variant']} --port {g['port']} --watch --wait 150 --join-wait 5400 --runs games/ticketless/experiment/runs > {W}/games/{g['id']}.log 2>&1 & echo $! > {W}/games/{g['id']}.pid)")
    lines.append(f"for k in {keys}; do python3 {T}/brief.py $k http://127.0.0.1:{g['port']} {g['id']} {seat} > {seat}/g/{g['id']}/brief-$k.txt; done")
lines.append('sleep 2; grep -l READY ' + str(W) + '/games/*.log | wc -l')
(W/'startall.sh').write_text('\n'.join(lines) + '\n')
print(len(games), 'games; ports', games[0]['port'], 'to', games[-1]['port'])
