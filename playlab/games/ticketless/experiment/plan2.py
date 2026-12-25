#!/usr/bin/env python3
# plan2.py <work-folder> <seat-folder> -> games2.json (the 28 games of the second experiment) here, and startall2.sh in the work folder
import json, pathlib, sys
T = pathlib.Path(__file__).resolve().parent; LAB = T.parents[2]; W = pathlib.Path(sys.argv[1]).resolve(); seat = pathlib.Path(sys.argv[2]).resolve()
pairs = ['sitout', 'wait', 'cryptic', 'xray', 'pass', 'forehead']
panels = {'P': ['riya', 'arjun', 'meera', 'kabir'], 'Q': ['sana', 'dev', 'sunil', 'zoya']}
first = {'riya', 'meera', 'sana', 'zoya'}   # on the larger model in order-1 games and seed 401; swapped in order-2 games and seed 402
games = []; port = 8861
def add(gid, variant, seed, pn, swap):
    global port
    players = [{'key': k, 'model': 'opus' if (k in first) != swap else 'sonnet'} for k in panels[pn]]
    games.append({'id': gid, 'variant': variant, 'port': port, 'seed': seed, 'panel': pn, 'players': players}); port += 1
for order in (1, 2):
    for pn in panels:
        for x in pairs: add(f'{x}{order}-{pn}', f'p-{x}-{order}', 300 + order, pn, order == 2)
        add(f'same{order}-{pn}', 'p-same', 400 + order, pn, order == 2)
(T/'games2.json').write_text(json.dumps(games, indent=1))
lines = ['#!/bin/sh', f'cd {LAB}', f'mkdir -p {W}/games2']
for g in games:
    keys = ' '.join(p['key'] for p in g['players'])
    lines.append(f"mkdir -p {seat}/g/{g['id']}; (node bin/lab-serve.mjs games/ticketless/rules.mjs --players 4 --seed {g['seed']} --variant {g['variant']} --port {g['port']} --watch --wait 150 --join-wait 5400 --runs games/ticketless/experiment/runs2 > {W}/games2/{g['id']}.log 2>&1 & echo $! > {W}/games2/{g['id']}.pid)")
    lines.append(f"for k in {keys}; do python3 {T}/brief.py $k http://127.0.0.1:{g['port']} {g['id']} {seat} pair > {seat}/g/{g['id']}/brief-$k.txt; done")
lines.append(f'sleep 2; grep -l READY {W}/games2/*.log | wc -l')
(W/'startall2.sh').write_text('\n'.join(lines) + '\n')
print(len(games), 'games; ports', games[0]['port'], 'to', games[-1]['port'])
