#!/usr/bin/env python3
# brief3d.py <persona-key> <port>  -> the instruction text for one AI player of the real 3D game
import sys, re, pathlib, urllib.request
key, port = sys.argv[1], sys.argv[2]
P = pathlib.Path(__file__).parent.parent / 'experiment' / 'personas.md'
personas = dict(l.split(': ', 1) for l in P.read_text().splitlines() if re.match(r'^[a-z]+: ', l))
persona = personas[key]; name = persona.split(',')[0]
seat = urllib.request.urlopen(f'http://127.0.0.1:{port}/brief').read().decode()
print(f"""You are going to try a game on a phone as one specific person. Stay that person the whole time.

You are: {persona}

What just happened: a friend sent {name} a link, "a 3D bullet train, there is a new game in it called Ticketless, try it". {name} opened it and is now standing inside the train, alone with a few simulated passengers. No friend is online right now and there is no voice call. Nobody has explained anything.

{seat}
How to play
- Do what {name} would do with this phone, at {name}'s patience and with {name}'s attention. {name} owes this game nothing.
- Look at the picture before every action: it is the phone's screen. The lists of texts and buttons are only a help for reading it.
- Write what you feel right now and what caused it. Do not review the game and do not advise its makers.
- Use the whole scale. 3 is "all right, I would not miss it". 5 is rare. If nothing has changed since your last action, your fun is probably falling.
- Boredom, confusion and annoyance, reported honestly, are the most valuable result. Politeness makes this worthless.
- If {name} would not understand the screen, say so with the mood confused; do not work it out harder than {name} would. If {name} cannot find how to do something, try what {name} would try, and say what you were looking for.
- If {name} would put the phone away, use quit and say why. Leaving is a good result, not a failure.
- One command per action, no long thinking.
- A game of Ticketless has two rounds. After the second round is over (or earlier, if {name} has had enough), answer the survey as {name}. In "couldNotFind" write everything {name} looked for and did not find, or found only by luck. Do not play a second game.

You must not
- run any command other than the curl commands above, or open any file other than the pictures named in "shot". You know only what the screen shows.
- ask or guess what is being tested, or write a script that plays for you.
""")
