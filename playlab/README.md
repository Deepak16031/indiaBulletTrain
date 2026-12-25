# playlab

What we found when we tested the lab on itself, three times, with the plans written down first: [PAPER.md](PAPER.md). Short version: the panel of AI players failed its trust check all three times, in the same way each time, and that pattern is the finding.

Feel tests for multiplayer game rules, before any graphics exist.

- A game's rules are one pure module: no pictures, no network, only what each player sees as text.
- **Bots** play thousands of games in seconds. That shows balance, pace and dead time.
- **AI agents** play a persona through a command line. With every move they must write a diary line: what I feel, fun from 1 to 5, a mood. At the end they fill in an exit survey.
- You state the **intended feelings** as checks on the finished game.
- **Mutants** test the instrument itself. They are variants you broke on purpose: boring, unfair or confusing. The same personas play them blind. If they do not rate the mutants worse than the baseline, their praise means nothing.

Node 22 or later. No dependencies. MIT licence.

A second game, *Chain pulling*, was designed in the lab from pilots alone: six versions in 15 games, with the remark that caused each change, in [games/chain/SPEC.md](games/chain/SPEC.md). To seat real people on their phones, see [HUMANS.md](HUMANS.md).

The same personas also use the finished thing: three runs inside the real 3D game, with what each found and what was fixed between runs, in [games/ticketless/3d-pilot](games/ticketless/3d-pilot/README.md), and a first visit to the whole site in [pilots/first-visit](pilots/first-visit/README.md). There they are not asked whether they like it, only what they could not find, and every answer is checked by hand.

## Quick start

```sh
npm test                                                  # about 10 seconds
node bin/sweep.mjs examples/corridor-tag/rules.mjs        # bots: a table per variant and player count

# The whole chain with three scripted players (canned feelings: a smoke test, not a feel test)
node examples/scripted-players.mjs --variant baseline --seed 3
node examples/scripted-players.mjs --variant sit-out --seed 3
node bin/report.mjs runs/* --by role
```

A real session is one server and one agent per seat:

```sh
node bin/lab-serve.mjs examples/corridor-tag/rules.mjs --players 3 --seed 3 --variant sit-out --port 8801
```

The server prints `READY http://127.0.0.1:8801` when players can join. It never prints the variant, so its output is safe to pass on. Everything goes to `runs/<id>/log.jsonl`. When the game is over and all surveys are in, or 120 s after the end (300 s when a person has joined), it writes `runs/<id>/done` and exits.

| option | meaning |
| --- | --- |
| `--players N` | seats, bots included |
| `--bots k:policy` | k of the seats are bots; may be repeated. They get ordinary names, so players cannot tell |
| `--wait` | seconds a step waits: 90, or 180 when a person has joined. A late player gets the default action and is told that they looked away |
| `--join-wait 600` | seconds to wait for all players |
| `--lan` | let phones on the same Wi-Fi join; prints the address. Anybody on that network can join while it runs |
| `--watch` | print the secret address of the spectator page |
| `--seed`, `--variant`, `--port`, `--runs` | default to 1, baseline, 8801, `runs` |

## How an AI agent plays

Give each agent [PERSONA.md](PERSONA.md), a persona, a name and the URL. Use the same names and the same seed for every variant: seats go by name, so everybody gets the same role each time. Use fresh agents for each game, so that nobody compares or remembers.

```sh
node bin/play.mjs join --url http://127.0.0.1:8801 --name Ana
node bin/play.mjs act hide --name Ana --feel "I hear steps and hold my breath." --fun 4 --mood tense \
  --say "words everybody hears" --wish "what I wanted to do but could not"
node bin/play.mjs act look-away --name Ana --feel "Nothing happens, I check my messages." --fun 2 --mood bored
node bin/play.mjs act quit --name Ana --feel "I have waited a minute and see no reason to stay." --fun 1 --mood bored
node bin/play.mjs look --name Ana       # see the screen again, or go on waiting
node bin/play.mjs survey --name Ana --again no --tell-friend no --overall 2 \
  --best "the first chase" --worst "waiting" --confusing "nothing" --nearly-quit "at 0:50, when I was out"
```

- `--feel`, `--fun` and `--mood` are required with every action, `quit` included. `--say` and `--wish` are optional.
- Moods: curious tense excited amused proud relieved bored confused annoyed left-out anxious neutral.
- An action with arguments takes `--arg key=value`.
- `act` waits until the step is played. After 110 s (`--patience`) it comes back and asks for `look`, because many agents' shells cut off after two minutes.
- `--dir` is the folder that remembers who is who (default `.playlab`).

## A person at the table

The server's address is also a page: open `http://127.0.0.1:8801/` in a browser, type a name and play next to the agents. With `--lan`, friends can use their phones. People tap fun and mood; the sentence is optional. A refresh keeps the seat.

The log marks everybody as `human`, `agent` or `bot`, and for people it also holds what they really did:

- the time from the screen appearing to Send;
- every time the page was hidden for a second or more, and for how long. This costs no step;
- closing the page for more than 60 s, which counts as quitting. A phone freezes a hidden page, so somebody who hides it and never returns counts as gone after two missed steps.

## Anchoring to people

How much is an AI player's diary worth? Compare it with a person's.

1. A person plays one game.
2. `node bin/persona-from-run.mjs runs/<id>:Ann` turns that record into a persona of at most 150 words. Put it into the `{PERSONA}` slot of [PERSONA.md](PERSONA.md): this is Ann's twin.
3. The twin plays a second, **different** variant first, under the name Ann, with the same other names and seed as in step 4.
4. Then the person plays that variant, without having seen the twin's game.
5. `node bin/twin.mjs runs/<person's id>:Ann runs/<twin's id>:Ann` gives the distance: fun, moods step by step, look-aways, quitting and the survey. Give several pairs to get totals.

One person is an anecdote. A twin close to one person in one game shows that it can happen, not that twins can be trusted. The two games also drift apart as soon as somebody moves differently, so the same step need not be the same situation. For moods, curious, excited, amused, proud and relieved count as positive; bored, confused, annoyed and left-out as negative; tense, anxious and neutral as neutral.

## Watching

```sh
node bin/lab-serve.mjs examples/corridor-tag/rules.mjs --players 3 --watch   # prints WATCH <url>
node bin/watch.mjs runs/<id>                                                 # replay a finished game
node bin/watch.mjs --all runs                                                # all runs, newest first, live ones marked
```

The spectator sees every secret: where everybody is, what they say, and each diary line as a thought. Without the key in the WATCH address the page is a 404, so keep that line away from the players. `bin/watch.mjs` has no key and serves this computer only (port 8802, or `--port P`): do not run it while agents play on the same machine. It hides the variant unless you add `--reveal`.

## How to write rules

A rules module exports:

| export | what it is |
| --- | --- |
| `name`, `tick` | the name, and the seconds of game time per step |
| `players` | `{min, max}` |
| `variants` | name -> `{params, mutant, expect}`. `baseline` must exist; the others override its `params`. `expect` is one line, such as "more boredom for the caught" |
| `setup({players, seed, params})` | the first state. `players` is a list of `{id, name}` |
| `view(state, id)` | `{screen, actions: [{id, label, args?, default?}], over}` |
| `step(state, moves, rng)` | `{state, events}`. Pure: do not change the state you are given |
| `over(state)`, `result(state)` | whether it is over, and how it ended |
| `bots` | name -> `function(view, memory, rng)` giving `{action, args?, say?}` |
| `intents` | list of `{id, text, check(log) -> {pass, detail}}`. `pass: null` means this log cannot tell |
| `metrics(log)` | an object of numbers for the sweep |
| `tags(state)` | optional: labels for each step, such as `{round: 2, role: {p1: 'tagger'}}`. `report.mjs --by role` splits fun and moods by them |
| `hear(state, speakerId, text)` | optional: the text the others hear, or `null` if nobody does (the speaker is told). Without it, speech arrives as spoken. The log keeps both: `say` and `heard` |
| `spectate(state)` | optional, for the spectator page: `{title, clock, places: [{id, name}], people: [{name, place, role, badges, kind?}], lines}`. `kind` is filled in for players; anybody else is a `sim` |

- **`view`** holds only what this player would see and hear, in at most 20 lines (over 12 or so, agents and phones get a wall of text). Newcomers know nothing else, so it must also explain the goal. It may carry `facts`, the same information in a form bots can read; players never see it.
- **`actions`**: always offer at least one. A screen with a single action counts as dead time. `args` maps a name to its allowed values or to a hint. `default: true` marks what happens when no move comes; otherwise it is the first action.
- **`moves`** maps every player id to `{action, args, say}`. `away: true` is added when the player looked away or was late, and `gone: true` after they quit.
- **`events`** are `{kind, text, who, to?}`. `who` lists the players it concerns; `to` lists who notices it (everybody if absent).
- **Randomness** comes only from `rng` (`rng()`, `rng.int(n)`, `rng.pick(list)`, `rng.chance(p)`, `rng.shuffle(list)`), or from `makeRng(seed)` in `setup`.
- **Rounds and changing roles** need nothing special: keep them in the state, show them on the screen and tag them.

[examples/corridor-tag/rules.mjs](examples/corridor-tag/rules.mjs) is a complete game. The log has one JSON object per line, of type `start`, `tags`, `screen`, `diary`, `move`, `event`, `away`, `spectate`, `end` or `survey`.

## What this can and cannot tell

It can find dead time, unfair roles, screens nobody understands, wishes the rules do not allow, and the moment at which somebody leaves.

It cannot prove that a game is fun. Simulated players are known to be too polite and too much alike. They like most things, and ten of them are not ten opinions. So:

- Trust quits, look-aways and complaints more than praise.
- Play the mutants first. If the report says "not noticed", change the personas or the screens before you believe anything else.
- "Noticed" is a rule of thumb on a few games, printed with its numbers. It is not a significance test.
- Read whether the complaints match what you broke. A panel can dislike a mutant for the wrong reason.
- If players leave a game, its mean fun covers only those who stayed.
- Agents with a shell could read the rules or the log. PERSONA.md forbids it, but nothing enforces it: run them where they can reach only `play.mjs` if that matters.
- Text says nothing about controls, animation, sound or the company of friends. In the end, test with people.
