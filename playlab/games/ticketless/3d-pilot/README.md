# Eight AI personas play the real 3D game (26 December 2026)

The experiments in `../experiment/` used a text version of Ticketless. This is the first run on the real thing: the game as it is live in the 3D party train, on a phone-sized screen, played by the same eight personas, each alone with simulated passengers, first time, nothing explained ("a friend sent a link, there is a new game in it called Ticketless, try it").

**It is a usability pilot, not a feel test.** By the lab's own rule (see `../../../PAPER.md`), what personas say about fun is not evidence that people will like something. What they could not find, misread or broke is cheap to check by hand, and that is how this run is used.

## How

`tools/tl-seat.mjs` (in the site's repository, guide in `tools/TL-SEAT.md`) opens the game in a muted, phone-sized Chrome and serves it to an agent step by step. The page's clock stands still while the agent thinks and runs only during its action (a tap 1.5 s, a tap on the scene 2.5 s, the joystick or a wait as long as it says), so a slow thinker plays the same 100 s round as a person. A look is a picture of the screen plus the texts and buttons on it. Every action carries a sentence on how it feels, fun from 1 to 5 and a mood. `brief3d.py` makes a player's instruction from a persona and the seat's own brief.

Limits: one finger (no walking while pressing), no sound, a look only between actions (a label that lasts 1.5 s can be missed), solo only.

## Numbers

| Player | Model | Actions | Mean fun | Overall | Negative moods | Ended |
| --- | --- | --- | --- | --- | --- | --- |
| Riya | Opus | 65 | 3.51 | 4 | 29% | both rounds |
| Arjun | Sonnet | 43 | 2.70 | 3 | 30% | thrown out in round 2 |
| Meera | Sonnet | 53 | 3.11 | 3 | 11% | both rounds |
| Kabir | Opus | 75 | 3.60 | 3 | 23% | thrown out in round 2 |
| Sana | Opus | 86 | 3.27 | 3 | 31% | both rounds |
| Dev | Sonnet | 44 | 3.18 | 3 | 14% | thrown out in round 2 |
| Sunil | Opus | 35 | 3.63 | 3 | 26% | thrown out in round 2 |
| Zoya | Sonnet | 52 | 2.71 | 2 | 46% | both rounds |

453 actions, mean fun 3.24. Negative moods: confused, bored, annoyed, left-out. All eight said some form of "with friends, yes; alone, no". Nobody quit.

## What it found

| # | Found | Who | Checked by hand | State |
| --- | --- | --- | --- | --- |
| 1 | A tap on a passenger opened a station's page and left the train; the round and the chillar were gone | Arjun, Kabir, Dev, Sunil | Yes: the map's station names were only made transparent while riding and still took taps. It affected every rider of the train, not only this game. See `before-the-tap.png`, `after-the-tap.png` | Fixed the same night |
| 2 | "Stamps stayed 2 of 3 after another THUNK +2": the yellow button walks between the same two coaches, the count needs three different ones | Arjun, Kabir, Sana, Sunil (7 of 8 were puzzled by stamps in some way) | Yes, as the rules were | Fixed |
| 3 | As the TT, "every single check said got away": the ring closes in 1.2 s, a walking rider leaves it, and one thumb cannot walk and press | Kabir, Meera, Zoya, Riya | Yes, from the numbers in the rules | Fixed: the TT follows by itself while the ring closes, and a failed check says why |
| 4 | A check that the screen offers is then refused as too far | Zoya, Sana | Yes, seen again in a two-browser run | Fixed |
| 5 | "It said my tip led to no catch, but Tiffin was caught right after" | Riya, Kabir | Yes: only a catch within 20 s counted | Fixed |
| 6 | Stamps gone after a ticket was given, with no word | Riya, Dev | Yes: the giver lost them | Fixed: stamps stay with the person |
| 7 | The first ten seconds: "it started the second I pressed Play, with five buttons and a paragraph" | Riya, Sana | It does | Fixed: a start card for the first game |
| 8 | Words: "Tip sounded like paying the man", "Bolt could be a lock", "a hiccup next door, which door??" | Sana, Sunil, Zoya, Meera | They say that | Fixed |
| 9 | As the TT the camera shows walls, sofas and the player's own hat | Riya, Sana, Zoya, Arjun | Partly the seat's one finger | Being rebuilt |

What they liked, for the record and with the caution above: the ring with "Ticket dikhaiye!" and the run, picking an excuse when caught, snitching for a samosa, getting the TT's cap and the whistle.

## Second run, after the fixes (same night)

Rows 1 to 8 were fixed and put live, and the same eight personas played again, each a fresh first-time player with no memory of the first run. This is not a controlled comparison (one run each, the build changed in many ways at once, and personas' fun is not evidence), so read the numbers as "nothing got worse" and the remarks as the next list.

| Player | Actions | Mean fun | Overall | Negative moods | First run: fun, overall, negative |
| --- | --- | --- | --- | --- | --- |
| Riya | 48 | 3.58 | 4 | 27% | 3.51, 4, 29% |
| Arjun | 28 | 3.68 | 4 | 4% | 2.70, 3, 30% |
| Meera | 47 | 2.81 | 3 | 26% | 3.11, 3, 11% |
| Kabir | 40 | 3.27 | 3 | 32% | 3.60, 3, 23% |
| Sana | 37 | 3.03 | 3 | 27% | 3.27, 3, 31% |
| Dev | 47 | 2.74 | 2 | 19% | 3.18, 3, 14% |
| Sunil | 52 | 4.21 | 4 | 6% | 3.63, 3, 26% |
| Zoya | 33 | 3.42 | 4 | 15% | 2.71, 2, 46% |

332 actions, mean fun 3.35 (first run 3.24). Nobody was thrown out; all eight finished both rounds. Nobody mentioned a stamp count that did not move, a check refused as too far, or a start with no explanation.

What they named instead:

| # | Found | Who | State |
| --- | --- | --- | --- |
| 10 | The rider's round is now too easy and then empty: "just mash Go and stamp: three stamps in under a minute and you are safe", "after I had my stamps there was nothing to do for about a minute" | Riya, Meera, Kabir, Sana, Dev | Being changed: the simulated TT goes where a stamp was, and a safe rider gets a job (block a door for the others) |
| 11 | The TT's round ends too soon: "over in like 20 seconds because I had only two checks" | Kabir, Sana | Being changed: only a wrong check is spent |
| 12 | "Two hiccups = no ticket, and then the person with two hiccups had a valid ticket" (a ticket had changed hands) | Arjun, Sana | Being looked at |
| 13 | Where is the TT? "I did not know who the TT was for the first half minute" | Kabir, Sana, Sunil, Riya | Being changed |
| 14 | The catch is only a line of text: "I did not get to see it" | Zoya, Sana, Riya | Being changed: a card for everybody |
| 15 | Picking whom to check by touching them is unreliable | Sunil, Dev, Kabir | Being fixed |
| 16 | The camera "turns suddenly and I cannot see my own man" | Sunil, Riya | Being rebuilt |
| 17 | "What chillar is for" | Arjun, Sana, Sunil | Being fixed |

Being the TT was the best part for seven of eight in this run (whistle, the second hiccup, the catch, the excuses). In the first run most had fought the camera and the checks instead. The method's own lesson: the first run's fixes removed a bug that had made stamping slow (a button that walked between two coaches), and that exposed that stamping was never a decision. A broken thing was hiding a dull one.

## Files

- `SURVEYS.md`, `SURVEYS-2.md`: the eight end surveys of each run, whole.
- `logs/<name>.jsonl`, `logs-2/<name>.jsonl`: every look and action with the screen's texts, the feeling, fun and mood. Pictures are not kept here.
- `brief3d.py`: the instruction given to each player.
