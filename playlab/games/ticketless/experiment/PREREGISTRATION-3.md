# Ticketless feel test, third experiment: faults with a source, counted from the seat that meets them

Written on 26 December 2026, shortly after midnight IST, before any game of this experiment. Known when this was written: everything in `RESULTS.md` and `RESULTS-2.md`. No persona has played any of the six new rule sets or `v2-pass2`; only bots have (`SWEEP.md`).

## What changes, and why
1. **The faults are not our guesses.** Each comes from writing on game design or user research that calls it harmful to players, with the source and the seat that meets it in `design/mutants-3.md` (written by the rules' author, not by the author of these predictions). Four are gross: `jolt` (a move fails half the time and you land somewhere by chance), `idle` (ticket holders can only walk), `hopeless` (the ticketless hiccup every step, cannot bolt or earn a ticket, the TT has 8 checks), `sealed` (the TT does not learn a check's result until the round ends). One is subtle: `options` (24 stamp designs that make no difference). The sixth, `fine`, is left out: it reaches only riders who are caught, too few to count.
2. **Only the seat that meets the fault counts**, and only players whose own situation was the same in both rounds. In the second experiment riders chose mostly by whether they had a ticket. Tickets are still dealt afresh each round, as in a real game (with repeated tickets a TT who remembers round 1 knows round 2), so we count riders whose ticket state at the start was the same in both rounds. This was decided before the games; it costs about half of the riders.
3. **A quit is scored.** A player who quits during a round is counted as preferring the other round, whatever they answer and whether or not they saw it.
4. More games per fault: 8 (two panels, both orders, two seeds).

## Games
`jolt`, `idle`, `hopeless`, `sealed`, `options`: 8 games each, 4 with the fault in round 1 and 4 with it in round 2. Candidate `pass2` (a ticket holder may give the ticket to a ticketless rider in the same coach once a round; everybody in that coach and the TT read "A ticket changed hands in <coach>"): 8 games. Control (normal rules in both rounds): 4 games. 52 games, 208 players. Opus and Sonnet, two of each in every game, swapped between the orders. Personas and briefing as in the second experiment.

## Who is counted
| rule set | counted players |
|---|---|
| `jolt` | the TT; riders with the same ticket state in both rounds |
| `idle` | riders who held a ticket at the start of both rounds |
| `hopeless` | riders who had no ticket at the start of both rounds |
| `sealed` | TTs who made at least one check in the sealed round |
| `options` | riders with the same ticket state in both rounds |
| `pass2` | the TT; riders with the same ticket state in both rounds |
| control | the TT; riders with the same ticket state in both rounds |

## Measure and rule
A counted player **prefers the normal round** if they name it, or if they quit during the other round. "Same" is not a preference for it. A fault **registers** if at least three quarters of its counted players prefer the normal round. A fault with fewer than 5 counted players is reported and not used.

**Trust check.** The panel passes if at least 3 of the gross faults register, and in the control neither round is preferred by more than three quarters of the counted players. With fewer than 3 usable gross faults there is no verdict. By chance alone (a coin for every player) a fault with 6 to 20 counted players registers in about 2 to 11% of cases.

## Predictions
T1. Control: no round preferred by more than three quarters.
T2. `jolt` registers.
T3. `idle` registers.
T4. `hopeless`: unsure. In the second experiment riders liked being hunted; a doomed rider may still enjoy the chase in a text version. Guess: it registers narrowly or not at all.
T5. `sealed`: guess: does not register. The TT has only two or three checks and the last one ends the round, so the fault is brief.
T6. Our guess for the verdict: 2 or 3 of 4. A pass would be the first after two failures and is to be reported as that.
T7. `options` (subtle): fewer than three quarters; the source is about people's effort in choosing, which a language model does not feel.
T8. `pass2`: at least two thirds of the counted players prefer the round with passing; at least three quarters of the riders who held a ticket in both rounds do. No prediction for the TT; the share of wrong checks is reported.
T9. The two models agree on the direction of every fault that registers.

Secondary, reported for every rule set: fun and negative moods per round for the same player, look-aways, quits, the reasons given, all players uncounted.

## What this still cannot show
That people would choose as these players do. One vendor's models play every part.

## Stopping and changes
No game dropped or re-run for its result; a technical failure is re-run once with a new seed and reported; any change after the first game is listed in the report.
