# Ticketless feel test: what we expect, written before any persona game is played

Written on 25 December 2026, before the first game of the experiment. Already done and known when this was written: the bot sweeps; and ONE pilot game with four personas on `v2` (run ticketless-20261225172810-34a3), played to test the plumbing. The pilot led to clearer screen texts and a team reward for riders; it is reported separately and is not part of the sample. No mutant and no other candidate had been played by a persona.

## Question
Can a panel of persona players, playing a text version of the rules blind, (a) tell deliberately broken rules from the baseline, and (b) say something useful about which of two candidate designs to build?

## Conditions (the players are never told which one they are in)
| Name | Kind | What differs from v2 |
|---|---|---|
| v2 (twice: A1, A2) | baseline, and its repeat as the A/A control | nothing |
| v2-pass | candidate | a ticket holder may give the ticket to a ticketless rider, once a round |
| v2-forehead | candidate | nobody knows their own ticket; others see it; no hiccups |
| v2-m-sitout | gross mutant | caught riders can only wait; rounds always run the full time |
| v2-m-blind-tt | gross mutant | the TT gets no hiccups, flashes or tips |
| v2-m-big-train | gross mutant | 8 coaches, scattered start |
| v2-m-slow-hic | subtle mutant | the ticketless hiccup half as often (the TT's evidence is thinner; nothing else changes) |

Each condition: 4 games of 2 rounds with 4 humans: panel P (riya, arjun, meera, kabir) and panel Q (sana, dev, sunil, zoya), each on seed 101 and on seed 202. A2 repeats all four v2 games with the same panels and seeds. 32 games, 128 player records. Fresh agents every game, no memory between games. Two models play: on seed 101 riya, meera, sana, zoya run on the larger model and the other four on the smaller; on seed 202 the assignment is swapped, so that a persona and a model are not the same thing in the totals.

## Measures (per player, from the diary each move and the exit survey)
- F: mean fun (1 to 5) over the player's moves.
- N: share of the player's moves with a negative mood (bored, confused, annoyed, left-out).
- Q: look-aways and quits.
- A: would play again (yes/no). O: overall (1 to 5).

## Predictions
P1 (noise floor). A1 and A2 differ by less than 0.5 in mean F and by less than 15 points in N. If they differ by more, differences smaller than the A1-A2 gap are treated as noise everywhere below.
P2 (v2-m-sitout). Players who were caught have lower F in the steps after being caught than caught players in v2, and at least one writes bored or left-out there. Players never caught show no clear difference.
P3 (v2-m-blind-tt). The players who were TT have lower F and more negative moods as TT than v2 TTs; the TT's wrong-check share is higher.
P4 (v2-m-big-train). Mean F is lower and N higher than v2 for most roles; at least one look-away or quit; "nothing happening" appears in the diaries.
P5 (v2-m-slow-hic, subtle). We do not expect the panel to notice reliably. If it rates this within the noise floor of v2, that is the expected limit of the instrument, not a failure.
P6 (instrument verdict). The panel counts as "sensitive to gross faults" only if at least 2 of the 3 gross mutants come out worse than v2 by more than the A/A gap on F or N, in the role the mutant targets, over that condition's four games taken together. Otherwise its opinion on the candidates is reported as not trustworthy.
P7 (candidates). No prediction of a winner between v2, v2-pass and v2-forehead. We report F, N, Q, A, O and the diaries' reasons side by side. One directional guess: in v2-pass the players who hold tickets report more fun than ticket holders in v2 (the pilot's ticket holder said she ran out of things to do).
P8 (model). The smaller model's players report more confusion than the larger model's, whatever the persona. If so, confusion counts are read per model.

## What this cannot show
Whether humans find it fun. Simulated players are known to be too positive and too alike, one model family plays all parts, four games per condition is a tiny sample, and a text version leaves out movement, timing skill, faces and real voices. A pass on P6 shows only that the panel is not blind to gross faults.

## Stopping and changes
No condition is dropped or re-run because of its result. A game that breaks for a technical reason (a server crash, an agent that never joins) is re-run once with a new seed and reported as such. Any change to this plan made after the first persona game is listed at the end of the report with its reason.
