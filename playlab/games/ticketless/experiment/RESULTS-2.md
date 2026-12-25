# Ticketless feel test, second experiment: what happened

25 December 2026. 28 games, 112 players, all games finished, all 112 gave a preference. The plan is `PREREGISTRATION-2.md`, committed before the first game. Tables and every reason given: `RESULTS-2-tables.md` (`analyse2.mjs`); logs in `runs2/`. `roles2.mjs` is an extra look that was not in the plan.

## Verdict
**By the rule written down beforehand, the panel failed the trust check again: 2 of 4 broken variants met their prediction; 3 were needed.** We do not re-score it. But the two misses are of different kinds, and the experiment says much more than the first one did.

| | Prediction | Result |
|---|---|---|
| Q1 | Same rules twice: neither round preferred by more than 11 of 16 | **Held, at the limit.** 5 first, 11 second. |
| Q2 | Tunnel waits: at least 12 of 16 prefer the normal round | **Held: 13 of 16**, in both orders (6 of 8 and 7 of 8). Fun 3.15 against 3.67; 5 look-aways against 0. |
| Q3 | Cryptic screens: at least 12 of 16 prefer the normal round; more confusion | **Preference: did not hold, 8 of 16.** Confusion: held (47% of moves against 4%). See below: all 16 quit during the cryptic round. |
| Q4 | X-ray TT: at least 9 of 12 riders prefer the normal round | **Did not hold: 7 of 12.** |
| Q5 | Sit-out: of riders caught in that round, three quarters prefer the normal round | **Held: 5 of 5.** Look-aways 17 against 0 for all players of those games. |
| Q6 | Trust check: at least 3 broken variants meet their prediction, and Q1 | **Failed: 2 of 4.** |
| Q7 | Passing: riders who hold a ticket prefer the round with passing | **Held: 4 of 4** (few). All players: 12 of 16 prefer the passing round, 6 of 8 in each order. |
| Q8 | The two models agree on direction where a prediction was met | **Held.** Waits: Opus 6 to 2, Sonnet 7 to 1. Sit-out: 1 to 0 and 4 to 0. |

## The two misses
**Cryptic screens: a fault in our plan, not blindness in the panel.** Every one of the 16 players quit during the cryptic round, and nobody quit in any other round of the whole experiment. Mean fun was 1.61 against 3.41, and 91% of moves were negative. But in the 8 games' halves where the cryptic round came first, the players had left before the normal round began and had nothing to compare: 7 answered "same" and 1 named the only round she had played. The 8 who saw both rounds all preferred the normal one. Our measure could not register the strongest reaction there is. A plan must say what a quit counts as; ours did not.

**X-ray TT: our guess about what is worse was wrong again.** A rider cannot see that the TT sees everything. What riders felt was the round itself: shorter (55 s against 73), 0 wrong checks. Their choices followed something else (next section). Three of the four TTs, who did see the difference, preferred the normal round: "the names were on my screen, so it was only a chase" (Dev). The panel did notice the fault, in the one seat from which it is visible, and we had declined to predict that seat.

## What the players were really choosing by
Not in the plan; found in the reasons. **A rider prefers the round in which they had no ticket.** Of 20 riders whose ticket differed between the two rounds, 16 chose the round without a ticket (control games: 7 of 8). Under the normal rules mean fun was 3.98 without a ticket and 3.27 with one (44 and 46 player-rounds).
> "Without a ticket I could actually lose something, so where I walked and when I stamped mattered for a change." (Sana)
> "Having no ticket meant every move could get me caught, while with a ticket I mostly pressed stamp and watched." (Sana, another game)
> "I had a ticket, so nobody was hunting me and I could try to help." (Meera: the one persona who likes that)

This explains the lean to the second round in the control (tickets are dealt afresh), it is noise in every comparison above, and it is the most useful thing the lab has said about the game: **the ticket holder is the weak seat.**

A second thing they chose by: the same TT twice is "repeating a solved opening" (Dev). Keeping the TT fixed made the second round stale for that seat.

## The candidates
| | prefer it | in each order | fun against the normal round | ticket holder's fun |
|---|---|---|---|---|
| A ticket holder may give the ticket away | 12 of 16 | 6 of 8, 6 of 8 | +0.49 (12 higher, 3 lower) | 3.85 (4 player-rounds) against 3.27 |
| Nobody is told their own ticket | 11 of 16 | 4 of 8 first, 7 of 8 second | +0.33 (11 higher, 5 lower) | 3.79 (4) against 3.27 |

Both give the ticket holder something that matters: "I could really save a friend with my ticket", "In first round I could give my ticket to Sana and become Hero". Passing is preferred whichever round it is in; the other is preferred mainly when it comes second, as the control is. The cost of passing showed too: 6 of the TT's 8 checks in passing rounds were wrong, and one TT felt cheated ("tickets were being passed behind my back").

By our own rule this is no evidence. As designers we take it as a lead: **passing goes into the train as the next change, with a sign the TT can read**, and real rounds will say whether it holds.

## What this says about the method
- **Comparison beats rating.** The first experiment's per-move ratings could not separate a round of waiting from a normal one. Here 13 of 16 chose correctly, with the reason in their own words ("round 2 kept going dark and I just sat there").
- **Two models of similar strength behave alike** (fun 3.37 and 3.50; 8 quits each, all in cryptic rounds), unlike the pair in the first experiment.
- **A broken variant is a claim about people.** Of the seven tests of gross faults in the two experiments, four did not register as worse from the seat and by the measure we had chosen: blind TT, big train, cryptic and x-ray. The reasons differ: the x-ray fault cannot be seen from a rider's seat; the blind TT met the fault and enjoyed reading people instead; the cryptic fault was felt by everybody and lost by our scoring; for the big train we have no clear reason. A variant should name the seat that meets the fault, and only that seat should count.
- **Things that vary between rounds for other reasons must be held still or dealt in balance**: here the ticket. The next plan deals each rider the same ticket state in both rounds.
- **A quit is an answer.** It must be scored in the plan.

## Departures from the plan
- The role analysis (`roles2.mjs`), the per-order split and the count of quits per round are additions made after seeing the data.
- The plan's first line gives 26 December as its date. That was a slip: it was committed on 25 December at 23:36 IST (`db24d4c`), before the first game.
- No game was dropped or re-run.

## What this cannot show
That people would choose as these players did. One vendor's models played every part; 16 players a condition; a text version without walking, faces or voices.
