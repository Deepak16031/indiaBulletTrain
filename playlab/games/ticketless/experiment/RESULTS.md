# Ticketless feel test: what happened

25 December 2026. 32 games, 128 player records, all games finished and all 128 surveys answered. The plan and the predictions are in `PREREGISTRATION.md`, committed before the first game. The full tables are in `RESULTS-tables.md` (made by `analyse.mjs`), the logs in `runs/`.

## Verdict
**By the rule written down beforehand, the panel failed the trust check.** It rated one of the three grossly broken variants worse than the normal game (caught players who must sit out), and did not rate the other two worse (a TT with no clues; a train of eight coaches). So its ratings cannot be used to choose between the candidate designs, and we do not use them for that.

Three things were learned that are worth more than a pass would have been:
1. **Which AI model plays matters far more than which game is played.** The smaller model's players quit 29 times in 64 games; the larger model's players quit twice. The spread between models (fun 2.55 against 3.54, a gap of 0.99) is about three and a half times the spread between the highest and lowest condition (3.19 and 2.91, a gap of 0.28).
2. **Feelings did not move, but behaviour did.** In the two variants the panel "did not notice", the TT's checks were wrong much more often (42% and 50%, against 27% and 31% in the two normal runs). What the players did carried the signal that what they said they felt did not.
3. **The two unnoticed variants may not be worse to play.** The diaries show why: a TT without hiccups read the people instead ("Meera ran the second I sat there", "Kabir talks way too much, so I'm using my last check on him") and enjoyed it. Nobody has shown that people would find these variants worse. Only the sit-out variant rests on a fault that is known from games played by people.

## Against each prediction
| | Prediction | Result |
|---|---|---|
| P1 | The same game twice: fun differs by under 0.5, negative moods by under 15 points | **Held.** 0.13 and 2 points. Per persona and seed the difference has sd 0.39. |
| P2 | Sit-out: caught players have lower fun after the catch; at least one is bored or left-out | **Held.** Fun after the catch 1.95 (normal runs: 2.54 and 3.22); negative moods 72% (36%, 33%); all 5 caught players wrote bored or left-out (2 of 3 and 1 of 3); look-aways 13 (6 and 5). Note that fun after the catch differs by 0.68 between the two normal runs (3 players each), so the mood and look-away numbers carry this, not the fun number. |
| P3 | Blind TT: the TT has lower fun and more negative moods; more wrong checks | **Feelings: did not hold.** TT fun 3.26 (3.13, 3.12), negative 27% (32%, 30%). **Behaviour: held.** Wrong checks 42% (27%, 31%). |
| P4 | Big train: lower fun, more negative moods, a look-away or quit, "nothing happening" in diaries | **Did not hold.** Fun 3.04 (2.96, 3.08), negative 31% (31%, 30%). Wrong checks 50%. |
| P5 | Slow hiccups (subtle): the panel will probably not notice | **As expected.** Fun 3.05, negative 35%. Wrong checks 56%, the highest of all. |
| P6 | At least 2 of 3 gross variants worse than normal by more than the gap between the two normal runs | **Failed: 1 of 3.** |
| P7 | Candidates, no winner predicted; ticket holders have more fun when they can pass the ticket | Reported only, since P6 failed. Ticket holders' fun 3.42 with passing (3.06, 3.10 without). "Can't see your own ticket": 12 of 16 players rated it higher than the normal game, 2 lower (the repeat of the normal game: 8 higher, 7 lower). |
| P8 | The smaller model's players report more confusion, whatever the persona | **Held, strongly.** Confused in 25% of moves against 1%. |

## The model effect
| | players | fun | negative moods | confused | quits | would play again |
|---|---|---|---|---|---|---|
| smaller model (Haiku) | 64 | 2.55 | 50% | 25% | 29 | 14% |
| larger model (Sonnet) | 64 | 3.54 | 14% | 1% | 2 | 83% |

The same persona behaves like two different people. "Arjun" (reads nothing, closes the tab on the third confusion) quit 8 of 8 games on the smaller model and 0 of 8 on the larger, where he said yes to "again" every time. "Zoya": 8 of 8 against 0 of 8. Only "Dev" (the strategist who is annoyed by luck) stayed himself on the larger model: 13% "again".
- The smaller model sits on the floor: about 2.5 fun and half its moves negative in every condition, the sit-out variant included. It cannot tell conditions apart.
- The larger model sits near the ceiling on "would play again" (88% in most conditions), but its fun and moods do move: sit-out 3.21 and 26% negative, against 3.40 and 3.64 fun, 14% and 7% negative in the normal runs. "Again" fell to 63% in both unnoticed variants (5 of 8 against 7 of 8): too few to count.

## What the players did, per condition (both rounds of four games)
Shares here are pooled over all checks of a condition; `RESULTS-tables.md` averages the four games' shares, which gives slightly different numbers (for example 38% where this table has 31%).

| condition | catches | wrong checks | share wrong | seconds a round | moves with talk |
|---|---|---|---|---|---|
| normal (first run) | 8 | 3 | 27% | 79 | 80% |
| normal (repeat) | 9 | 4 | 31% | 68 | 91% |
| can pass the ticket | 6 | 3 | 33% | 86 | 85% |
| can't see own ticket | 7 | 5 | 42% | 65 | 90% |
| sit-out | 10 | 2 | 17% | 100 | 71% |
| blind TT | 7 | 5 | 42% | 74 | 83% |
| big train | 5 | 5 | 50% | 75 | 82% |
| slow hiccups | 4 | 5 | 56% | 81 | 79% |

8 to 13 checks per condition is very few. The direction fits what each variant takes away from the TT; the sizes should not be trusted.

## What this says about the method
- A check by broken variants is only as good as the evidence that the variants are worse for people. Two of ours were guesses. The next round uses faults that each player meets in person and that are known from play with people: sitting out, forced waiting, cryptic screens, an opponent who sees everything.
- Asking a player for a number after each move is a weak instrument. The next round lets the same player play two rule sets back to back and say which round was better: a comparison instead of a rating.
- Behaviour should be measured beside feelings, and reported first where the two disagree.
- A panel should not mix models of very different ability without reporting each one alone. The smaller model is dropped from the next round.

## What this says about the game
Not much that can be trusted, by our own rule. With that warning:
- Caught players must have something to do at once. This is the one result the panel was shown to be able to see.
- Ticket holders reported more fun when they could give their ticket away (the bots had shown that this costs the TT evidence: the TT's edge from watching falls from about 20 points to 7 to 10).
- Nothing suggests that the TT needs perfect clues to enjoy the hunt: people-reading filled the gap.
- The explanation still loses the least patient players: on the smaller model a quarter of all moves were "confused".

## Departures from the plan
- The analysis script was written while the games were running, after the first six had finished; only its list of finished games had been looked at.
- Seats follow the order of joining, so the same persona had different roles in games that were meant to be compared pair by pair. This adds noise to the "vs v2" columns, not bias.
- The table of what players did was not in the plan. It was added after the feelings failed to separate two variants, and it is exploratory.
- No game was dropped or re-run.

## What this cannot show
Whether people find Ticketless fun. One vendor's models played every part; the personas are our own writing; four games a condition is a small sample; the text version has no walking time, no faces and no real voices.
