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
| 10 | The rider's round is now too easy and then empty: "just mash Go and stamp: three stamps in under a minute and you are safe", "after I had my stamps there was nothing to do for about a minute" | Riya, Meera, Kabir, Sana, Dev | Changed before the third run: the simulated TT goes where a stamp machine flashes, a stamp takes 3 s. Third run: nobody called it too easy; "nothing to do once safe" stays (row 21) |
| 11 | The TT's round ends too soon: "over in like 20 seconds because I had only two checks" | Kabir, Sana | Changed: only a wrong check is spent. Third run: still short for 3 of 8 (row 19) |
| 12 | "Two hiccups = no ticket, and then the person with two hiccups had a valid ticket" (a ticket had changed hands) | Arjun, Sana | Measured: 3 of 3,207 checks after the change (was 30 of 3,358); the sentence stays |
| 13 | Where is the TT? "I did not know who the TT was for the first half minute" | Kabir, Sana, Sunil, Riya | Fixed: the banner names the TT's coach. Not named in the third run |
| 14 | The catch is only a line of text: "I did not get to see it" | Zoya, Sana, Riya | Fixed: a CAUGHT card with the excuse for everybody. Best part for 6 of 8 in the third run; it also covers the chase (row 23) |
| 15 | Picking whom to check by touching them is unreliable | Sunil, Dev, Kabir | Fixed: a tap picks the nearest name or figure. One of 8 still could not (Sana) |
| 16 | The camera "turns suddenly and I cannot see my own man" | Sunil, Riya | Rebuilt: the view stays behind the walker. Third run: nobody lost their own figure; it looks at a window while one stamps (row 24) |
| 17 | "What chillar is for" | Arjun, Sana, Sunil | Fixed: a line under every payout. One of 8 still asked |

Being the TT was the best part for seven of eight in this run (whistle, the second hiccup, the catch, the excuses). In the first run most had fought the camera and the checks instead. The method's own lesson: the first run's fixes removed a bug that had made stamping slow (a button that walked between two coaches), and that exposed that stamping was never a decision. A broken thing was hiding a dull one.

## Third run, after the second round (same night)

Rows 10 to 17 were worked on (rules, interface, and a rebuilt camera) and put live, and the same eight personas played once more, again each a fresh first-time player. The same caution holds: one run, many changes at once, and personas' fun is not evidence.

| Player | Actions | Mean fun | Overall | Negative moods | Second run: fun, overall, negative |
| --- | --- | --- | --- | --- | --- |
| Riya | 61 | 4.03 | 4 | 11% | 3.58, 4, 27% |
| Arjun | 37 | 3.49 | 4 | 8% | 3.68, 4, 4% |
| Meera | 33 | 3.30 | 4 | 3% | 2.81, 3, 26% |
| Kabir | 59 | 3.85 | 4 | 20% | 3.27, 3, 32% |
| Sana | 75 | 3.57 | 4 | 24% | 3.03, 3, 27% |
| Dev | 44 | 2.84 | 2 | 14% | 2.74, 2, 19% |
| Sunil | 40 | 4.22 | 4 | 12% | 4.21, 4, 6% |
| Zoya | 51 | 3.49 | 4 | 12% | 3.42, 4, 15% |

400 actions, mean fun 3.63 (3.24, then 3.35). Overall marks by run: 4,3,3,3,3,3,3,2, then 4,4,3,3,3,2,4,4, then 4,4,4,4,4,2,4,4. All eight finished; seven would play again, all seven "with real friends"; the eighth (Dev, the strategist) said the same thing in all three runs: against the simulated crew the game is solved.

What worked, in their words: "the CAUGHT stamp with the stupid excuses" (6 of 8 name the card or an excuse as the best part), "I sold a guy called Tiffin for a samosa and then shut the door in his face", "blocking the door to help after I was safe" (the careful persona's best part: a job without snitching), "getting my third stamp right in front of the TT and then showing him a ticket".

| # | Found | Who | Checked by hand | State |
| --- | --- | --- | --- | --- |
| 18 | A stamp refused while standing on the machine: "circle was full, then it said too far away, walk closer"; "my stamp once did not happen" | Riya, Arjun | Riya's log, steps 31 to 34: "Stamping your card" and "Too far away. Walk closer." on the same screen, twice | Fixed. A real bug: when the stick was let go and the button tapped within one frame, the page sent a late "I stand here" and the stamp was refused. In the real page 17 of 78 stamps were refused; after the fix 0 of 66, and 10 of 10 by a script that does exactly that |
| 19 | The TT's round is still short: "over in about fifteen seconds, both were standing right next to me", "it said two hiccups but one was enough" | Kabir, Sunil, Riya | | Changed: riders without a ticket never start within 12 m of the TT (before: half the rounds), and the TT's button offers a check only after a hiccup. A scripted TT who follows the button: median 47 s, 2.3% of rounds under 25 s (when the button offered anybody: 33 s and 17%) |
| 20 | "Go and stamp" stops on the way and has to be pressed again; it walks into the coach where the TT is | Riya, Kabir; Sana, Dev | | Fixed: one press walks onto the machine; it picks a coach without the TT, and says "Risk it" when only the TT's coach is left. The stopping itself could not be reproduced |
| 21 | Nothing to do once safe: "half a minute of nothing", "almost a minute except wait for Block the door" | Kabir, Zoya, Dev | | Changed: with a ticket one may block a door every 5 s (was 10). A fake hiccup that comes back was tried and rejected: about 30% of riders with two hiccups would then hold a ticket, and the TT's one rule would be false |
| 22 | Blocking a door shows nothing: "I could not see whether it helped anyone" | Meera, Kabir, Dev, Sunil, Zoya | | Fixed: the door shows "Blocked" with its seconds, and the blocker is told "The TT was held up" or "Nobody came this time"; in scripted rounds 36% of blocks hold the TT |
| 23 | The summary and the CAUGHT card get in the way: "it said press Again but there was no Again button", the card "sat in the middle of the screen while I was chasing", "the match just ended and I do not know if my last check happened" | Arjun, Kabir, Riya, Zoya | | Fixed: a small strip at the top for those not caught, closed by a tap or after 2.5 s; "Again" is named only when it is there; the summary begins with the last check |
| 24 | While stamping the view looks at a window: "I miss the whole chase" | Riya, Kabir | | Fixed: while stamping the view turns along the aisle, to the TT when the TT is in the coach |
| 25 | Words: "tally" (of what?), "hide" (there is no hiding place), "the team" (what team?), why stamp or play at all with a ticket | Riya, Sana, Sunil, Dev | | Fixed: "hiccups heard", "keep away from the TT till the end", and a ticket holder's card that says whose side they are on |
| 26 | A snitch's result is not seen: "I snitched and saw nothing happen" | Zoya, Sana | | Fixed: "The TT heard you", then what came of it |
| 27 | The Stage is in the coach list but shut: "Staff only during Ticketless", a dead end beside the dining car | Sana, Dev | Both logs show the line | Fixed: the Stage is not in the list during a round and its door says "Staff only" |
| 28 | The big yellow button plays for you: "I mostly just pressed the yellow button without knowing why it worked"; "too little to decide" | Arjun, Dev | | Open: it is what made the game playable for the others |
| 29 | No winner: "it only gives chillar, no ranking, nothing to rub in" | Riya | | Open |

The states of rows 18 to 27 are what two engineers changed and measured the same night; the personas have not played this build yet.

Two things about the method. The list still changes kind from run to run: thrown out of the game, then rules that did not work, then a round that was empty, and now mostly things that happen where the player is not looking. And one persona's complaint has not moved in three runs, which is either the truest finding here or a property of that persona; only people can say.

## Fourth run, after the third round (morning of 26 December)

| Player | Actions | Mean fun | Overall | Negative moods |
| --- | --- | --- | --- | --- |
| Riya | 38 | 3.68 | 4 | 11% |
| Arjun | 56 | 4.00 | 4 | 4% |
| Meera | 60 | 3.53 | 4 | 15% |
| Kabir | 50 | 3.50 | 4 | 16% |
| Sana | 56 | 3.21 | 3 | 18% |
| Dev | 51 | 3.61 | 3 | 14% |
| Sunil | 40 | 3.67 | 4 | 15% |
| Zoya | 64 | 3.56 | 4 | 22% |

415 actions, mean fun 3.59 (3.63 in the third run): no change. Gone from the surveys: a stamp refused, the missing Again button, "tally", the summary hiding the last check. Still there, and now the whole list:

- **Waiting.** Once safe or caught there is nothing at stake: "I pressed block the door four times and three times it said nobody came" (Zoya); "one minute of blocking doors" (Dev, Kabir, Arjun, Sunil). Telling the blocker the truth made the emptiness visible. The same when the TT sits in the one coach a rider still needs (Arjun, Meera, Sunil).
- **The yellow button plays the game.** "The game walks for me and lights up the right button, so I decide very little" (Dev, Sana, Kabir, Riya).
- **Snitching does not pay.** "+5 against losing +10, so nobody who can count takes it" (Dev); "Tiffin got a ticket, no samosa. Felt robbed" (Kabir).
- **Things one cannot know.** How many riders have no ticket, what a wrong check costs, that the last wrong check ends the round (Dev, Zoya); that a ticket can be given at all (Kabir).

This is where the method stops paying on this game. Four runs took the list from "thrown out of the train" to "there is not enough to decide", and the last two runs did not move the marks. What is left is design, not repair, and the players said in all four runs what they want instead: real friends on a call.

## Files

- `SURVEYS.md`, `SURVEYS-2.md`, `SURVEYS-3.md`, `SURVEYS-4.md`: the eight end surveys of each run, whole.
- `logs/<name>.jsonl`, `logs-2/<name>.jsonl`, `logs-3/<name>.jsonl`, `logs-4/<name>.jsonl`: every look and action with the screen's texts, the feeling, fun and mood. Pictures are not kept here.
- `brief3d.py`: the instruction given to each player.
