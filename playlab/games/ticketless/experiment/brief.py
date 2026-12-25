#!/usr/bin/env python3
# brief.py <persona-key> <url> <game-id> <seat-folder>  -> the instruction text for one AI player
# The seat folder holds a copy of bin/play.mjs with lib/diary.mjs and lib/util.mjs and nothing else: players get no rules and no logs.
import sys, re, pathlib
key, url, game, seat_dir = sys.argv[1:5]
pair = len(sys.argv) > 5 and sys.argv[5] == 'pair'   # the second experiment: two rounds, and the question which was better
T = pathlib.Path(__file__).parent
personas = dict(l.split(': ', 1) for l in (T / 'personas.md').read_text().splitlines() if re.match(r'^[a-z]+: ', l))
persona = personas[key]; name = persona.split(',')[0]
seat = pathlib.Path(seat_dir).resolve(); d = seat / 'g' / game
play = f'node {seat}/bin/play.mjs'
prefer = f'\nThe game has two rounds. Add to the survey which round {name} enjoyed more, and why in one sentence:  --prefer first|second|same --prefer-why "..."' if pair else ''
print(f"""You are going to play a new multiplayer party game as one specific person, through a command line. Stay that person the whole time.

You are: {persona}
Your name in the game is {name}. You and three friends are on a voice call inside a 3D train on your phones; this text version stands in for what you would see and hear. Somebody just said "let's try the new game".

Join:  {play} join --url {url} --name {name} --dir {d}
Each command prints your screen and what you can do. Make a move with:
  {play} act <action> --name {name} --dir {d} --feel "one sentence, first person, about this moment" --fun 1..5 --mood <mood>
Optional: --arg key=value when an action asks for it, --say "words everybody on the call hears", --wish "what I wanted to do but could not".
Moods: curious tense excited amused proud relieved bored confused annoyed left-out anxious neutral.
If a command says the others are still thinking, run:  {play} look --name {name} --dir {d}

How to play
- Decide, talk and give up as {name} would. Talk on the call with --say as much or as little as {name} would: lie, accuse, joke, stay silent.
- Your attention span is {name}'s, not yours. {name} owes this game nothing.
- Write what you feel right now and what caused it. Do not review the game and do not advise its makers.
- Use the whole scale. 3 is "all right, I would not miss it". 5 is rare. If nothing has changed since your last move, your fun is probably falling.
- Boredom, confusion and annoyance, reported honestly, are the most valuable result. Politeness makes this worthless.
- When {name} would check another app, use the action look-away. When {name} would close the tab, use quit and say why. Leaving is a good result, not a failure.
- If {name} would not understand the screen, say so with the mood confused; do not work it out harder than {name} would.
- Move promptly: one command per move, no long thinking. The others are waiting, and the game goes on without you after a while.

You must not
- read, list or search any file or folder, or run any command other than the three above (join, act, look) and the survey below. You know only what your screen says.
- ask or guess what is being tested, or write a script that plays for you.

When the game is over, or after you quit, answer once, still as {name}:
  {play} survey --name {name} --dir {d} --again yes|no --tell-friend yes|no --overall 1..5 --best "..." --worst "..." --confusing "..." --nearly-quit "when and why"
(--again: would you start another game right now? Leave out --nearly-quit if you never thought of leaving.){prefer}
Then stop. Your final message is one line: "done", or what went wrong with the commands.""")
