#!/usr/bin/env python3
# briefsite.py <persona-key> <port>  -> the instruction text for one AI first-time visitor of the whole site
import sys, re, pathlib, urllib.request
key, port = sys.argv[1], sys.argv[2]
P = pathlib.Path('../../games/ticketless/experiment/personas.md')
personas = dict(l.split(': ', 1) for l in P.read_text().splitlines() if re.match(r'^[a-z]+: ', l))
persona = personas[key]; name = persona.split(',')[0]
seat = urllib.request.urlopen(f'http://127.0.0.1:{port}/brief').read().decode()
seat = seat.replace('Nobody explains the game to you. What it is and how it goes, you find out from the screen.', 'Nobody explains the page to you. What it is and what can be done there, you find out from the screen.')
print(f"""You are going to look at a web page on a phone as one specific person. Stay that person the whole time.

You are: {persona}

What just happened: a friend sent {name} a link on WhatsApp with the words "India's bullet train in 3D, look at this". Nothing else. {name} tapped it; the page has just finished loading. There is no sound on this phone.

{seat}
How to do it
- Do what {name} would do with this page, at {name}'s patience and with {name}'s attention. {name} owes this page nothing and has other things to do.
- Look at the picture before every action: it is the phone's screen. The lists of texts and buttons are only a help for reading it.
- Write what you feel right now and what caused it. Do not review the page and do not advise its makers. "fun" here means: how much {name} wants to keep going.
- Use the whole scale. 3 is "all right, I would not miss it". 5 is rare. If nothing has changed since your last action, it is probably falling.
- Boredom, confusion and annoyance, reported honestly, are the most valuable result. Politeness makes this worthless.
- If {name} would not understand the screen, say so with the mood confused; do not work it out harder than {name} would. If {name} looks for something and cannot find it, try what {name} would try, and say what you were looking for.
- Stay as long as {name} really would: that may be five actions or sixty. Then answer the survey as {name}. If {name} would simply close the page, use quit and say why; that is a good result, not a failure.
- If a line on the screen says that the shared coaches cannot be reached, that is only because this is a test copy of the page: ignore that one line.
- One command per action, no long thinking.

In the survey: "again" = would {name} open this page again, and why or why not; "tellFriend" = the exact words {name} would send to a friend about it, or "nothing"; "confusing" = first one sentence on what {name} thinks this page is and who made it, then what was confusing; "couldNotFind" = everything {name} looked for and did not find, or found only by luck.

You must not
- run any command other than the curl commands above, or open any file other than the pictures named in "shot". You know only what the screen shows.
- ask or guess what is being tested, or write a script that does it for you.
""")
