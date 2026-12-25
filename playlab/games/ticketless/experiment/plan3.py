#!/usr/bin/env python3
# plan3.py <work-folder> <seat-folder> -> games3.json (the 52 games of the third experiment) here, and startall3.sh in the work folder
import json, pathlib, sys
T = pathlib.Path(__file__).resolve().parent; LAB = T.parents[2]; W = pathlib.Path(sys.argv[1]).resolve(); seat = pathlib.Path(sys.argv[2]).resolve()
faults = {'jolt': 'm3-jolt', 'idle': 'm3-idle', 'hopeless': 'm3-hopeless', 'sealed': 'm3-sealed', 'options': 'm3-options', 'pass2': 'pass2'}
panels = {'P': ['riya', 'arjun', 'meera', 'kabir'], 'Q': ['sana', 'dev', 'sunil', 'zoya']}
first = {'riya', 'meera', 'sana', 'zoya'}   # on Opus in order-1 games (and the first control game), swapped in order 2
games = []; port = 8861
def add(gid, variant, seed, pn, swap):
    global port
    players = [{'key': k, 'model': 'opus' if (k in first) != swap else 'sonnet'} for k in panels[pn]]
    games.append({'id': gid, 'variant': variant, 'port': port, 'seed': seed, 'panel': pn, 'players': players}); port += 1
for si, tag in enumerate('ab'):
    for order in (1, 2):
        for pn in panels:
            for name, v in faults.items(): add(f'{name}{order}-{pn}{tag}', f'f-{v}-{order}', 500 + 10 * si + order, pn, order == 2)
    for pn in panels: add(f'same0-{pn}{tag}', 'f-same', 600 + si, pn, si == 1)
(T/'games3.json').write_text(json.dumps(games, indent=1))
lines = ['#!/bin/sh', f'cd {LAB}', f'mkdir -p {W}/games3']
for g in games:
    keys = ' '.join(p['key'] for p in g['players'])
    lines.append(f"mkdir -p {seat}/g/{g['id']}; (node bin/lab-serve.mjs games/ticketless/rules.mjs --players 4 --seed {g['seed']} --variant {g['variant']} --port {g['port']} --watch --wait 150 --join-wait 7200 --runs games/ticketless/experiment/runs3 > {W}/games3/{g['id']}.log 2>&1 & echo $! > {W}/games3/{g['id']}.pid)")
    lines.append(f"for k in {keys}; do python3 {T}/brief.py $k http://127.0.0.1:{g['port']} {g['id']} {seat} pair > {seat}/g/{g['id']}/brief-$k.txt; done")
lines.append(f'sleep 3; grep -l READY {W}/games3/*.log | wc -l')
(W/'startall3.sh').write_text('\n'.join(lines) + '\n')
print(len(games), 'games; ports', games[0]['port'], 'to', games[-1]['port'])
