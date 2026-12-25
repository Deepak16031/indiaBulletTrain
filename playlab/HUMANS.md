# Playing with friends on their phones

You need this Mac with Node 22, and everybody on the same Wi-Fi.

## Host a game

In the `playlab` folder, for you and one friend:

```sh
node bin/lab-serve.mjs games/ticketless/rules.mjs --players 4 --bots 2:watcher2+sly2 --variant v2-pass2 --wait 90 --lan
```

- Three people: write `1:` instead of `2:`. Four: leave out `--bots 2:watcher2+sly2`.
- Passing in round 1 but not in round 2: use `--variant f-pass2-1`. Do not tell your friends.
- For another deal, add `--seed 2`.

Send friends the address after `LAN`, such as `http://192.168.0.12:8801`. If macOS asks about incoming connections for "node", click **Allow**. Page does not open? Check System Settings > Network > Firewall. Guest Wi-Fi often blocks phones from reaching laptops.

Keep the laptop awake. Stop early with Ctrl-C.

## On the phone

1. Open the address, type a first name, tap Join. The game starts when all seats are taken.
2. Read, tap what you do, tap your fun from 1 to 5. That sends it. Mood and words are optional.
3. Answer the questions at the end, within five minutes.

Reloading keeps your seat. Leaving the page is noted. Closing it for a minute counts as quitting.

## How long

Two rounds of 100 seconds of *game* time: up to 22 steps. The clock stands still while people think, so allow about 10 minutes (a guess). After 90 seconds without a move, the game moves on.

## What is recorded

The typed name, moves, chat, fun, moods, thinking time, time away and answers. No accounts. The lab sends nothing beyond your Wi-Fi; everything stays in `runs/` on the laptop. Delete a game's folder to forget it.

## Afterwards

The last line printed names the game's folder. Use it for `runs/ID`:

```sh
node bin/watch.mjs runs/ID                 # replay: open the address it prints
node bin/report.mjs runs/ID > report.md    # report
```

## The twin test

Can an AI react like Ann?

1. Ann plays a game with three bots (`--bots 3:watcher2+sly2`). Then:
   `node bin/persona-from-run.mjs runs/ID:Ann`
2. Start a different game, without `--lan`:
   `node bin/lab-serve.mjs games/ticketless/rules.mjs --players 4 --bots 3:watcher2+sly2 --variant f-pass2-1 --seed 2`
   Give an AI agent the text of `PERSONA.md`, filled in with that persona, the name Ann, the `READY` address and this folder's path. It plays.
3. Ann plays the same game, same command plus `--lan`, without seeing the twin's.
4. Compare, person first:
   `node bin/twin.mjs runs/ANN_ID:Ann runs/TWIN_ID:Ann`

An online AI service receives the persona, including Ann's quoted words. Ask Ann first.

## Checked, and not

Checked: whole games in a phone-sized Chrome on this Mac, two players at once, reloading, closing, and the Wi-Fi address opened from this Mac.

Not checked: real phones, iPhone Safari, old Android, the firewall question (the firewall was off), and an AI twin's game.
