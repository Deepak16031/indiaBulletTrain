# Ticketless feel test, third experiment: what happened

26 December 2026. 52 games, 208 players, all games finished, all 208 gave a preference, 1 quit. The plan is `PREREGISTRATION-3.md`, committed and pushed before the first game (`4f5604f`). Tables and every reason given: `RESULTS-3-tables.md` (`analyse3.mjs`, committed with the plan). Logs: `runs3/`.

## Verdict
**By the rule written down beforehand the panel failed its trust check a third time: 2 of the 4 gross faults registered; 3 were needed.** This was also our written guess ("2 or 3 of 4").

| | Prediction | Result |
|---|---|---|
| T1 | Control: no round preferred by more than three quarters of the counted players | **Held, at the limit:** 2 first, 6 second of 8 counted (all 16 players: 4 and 12). |
| T2 | `jolt` (a move fails half the time) registers | **No: 15 of 24 (63%).** |
| T3 | `idle` (ticket holders can only walk) registers | **Yes: 8 of 8.** Their fun 2.06 against 3.46; 75% of their moves negative against 14%. |
| T4 | `hopeless` (the ticketless cannot get away): unsure | **Yes: 7 of 8.** |
| T5 | `sealed` (the TT does not see a check's result): guess, no | **No: 2 of 8.** Six of the eight TTs preferred the sealed round. |
| T6 | Verdict: 2 or 3 of 4 | 2 of 4. |
| T7 | `options` (24 stamp designs; subtle): fewer than three quarters | **As guessed: 5 of 16.** Most preferred the round with more designs and excuses. |
| T8 | Passing with a sign: two thirds of counted players prefer it; three quarters of riders who held a ticket in both rounds | **Held, both exactly at the limit:** 16 of 24, and 6 of 8. TTs: 7 of 8. The 6 ticket holders all had passing in the second round (6 of 6; 0 of 2 when it came first), so that count cannot be told from the lean to the second round. |
| T9 | The models agree where a fault registers | **Held.** `idle`: 4 of 4 and 4 of 4. `hopeless`: Opus 4 of 4, Sonnet 3 of 4. |

## The second round is liked more
In the control 12 of 16 players preferred the second round (fun +0.20). "I knew what to do by then", and many chose by whether they were hunted. Every count above carries this lean, so here is each rule set split by where it came, for all 32 players:

| rule set | prefer the normal round when the other came first | when the other came second | both |
|---|---|---|---|
| control would give | 75% | 25% | 50% |
| `idle` | 12 of 16 | 12 of 16 | 24 of 32 |
| `hopeless` | 10 of 16 | 14 of 16 | 24 of 32 |
| `jolt` | 10 of 16 | 10 of 16 | 20 of 32 |
| `sealed` | 6 of 16 | 8 of 16 | 14 of 32 |
| `options` | 6 of 16 | 3 of 16 | 9 of 32 |
| passing with a sign | 9 of 16 | 1 of 16 | 10 of 32 |

Not in the plan, and read with the lean in mind: `idle` and `hopeless` are disliked in whichever round they sit; `jolt` somewhat; `sealed` not; `options` and passing are liked.

## What the three misses say
- **`jolt`: felt, and by many enjoyed.** Those who preferred the normal round said exactly what the source says: "when Dev cornered me it was Dev who beat me and not the train" (Sana); "a coin flip cancelled my moves" (Dev). Those who preferred the jolts said: "The train was throwing everybody here and there like a real general coach and I was laughing" (Sunil). Negative moods rose from 10% to 25%. The source is an essay about strategy games, and its own notes say that the claim is disputed. In a party game some chaos is a feature.
- **`sealed`: hidden results are suspense here.** "Not being told if the first check was right made the last check a real decision" (Dev). The source is a usability heuristic. In a bluffing game, not knowing is the game. (Riders, whom we did not count, missed the moment: "it shouted CAUGHT right there and everybody laughed, in the second one I checked and nothing happened".)
- **`options`:** twelve silly excuses and twenty-four stamp designs were more fun, not a burden.

**Over three experiments the pattern is the same.** Asked from the right seat, the panel registered every fault that takes away a player's part in the game: sitting out (twice), forced waiting, a seat with nothing to decide, a role that cannot win, screens that cannot be read (16 of 16 quit). It did not register changes to information and chance: no clues for the TT, a longer train, a TT who sees all (from the riders' seat), random jolts, sealed results. Whether those are faults at all in a talking, bluffing party game is not known: the first three were our own guesses, the jolts come from an essay about strategy games and the sealed results from a usability heuristic. **A trust check built from broken variants cannot be better than the evidence that each variant is worse for people in this kind of game.** We do not have that evidence, and only people can give it.

## What it says about the game
Weak evidence by our own rule; consistent over two experiments.
- **Let a ticket holder give the ticket away, and tell the TT that a ticket moved.** 22 of 32 players preferred that round; above the control's lean in both positions (7 of 16 chose it when it came first, where the control gives 4; 15 of 16 when it came second, where the control gives 12). Fun 3.97 against 3.61: higher for 24 players, lower for 6. And the TTs liked it: 7 of 8. With silent passing in the second experiment 2 of 4 TTs had preferred the passing round and one had objected that tickets moved "behind my back". "In the first round I was just counting to two hiccups, in the second the ticket moved so I had to listen to what people said and work out who gave it to whom" (Dev).
- **The TT's job gets solved.** "Counting to two hiccups was nearly solved"; "so clean that as TT I'd just do the same thing every time" (Dev). Wrong checks were 23% under the normal rules and 43% with passing: passing puts the doubt back.
- **The ticket holder is still the weak seat under the normal rules.** "Without ticket every step mattered and I had dhak dhak, with ticket I was only watching tamasha" (Sunil). `idle` shows how much worse it can be: that seat's fun fell to 2.06.
- **A little chaos would not hurt.** A rare jolt (not every second move) is worth a try in real rounds.

## Departures from the plan
- The split by position and its reading against the control are additions made after seeing the data.
- The plan says that by chance a fault registers in about 2 to 11% of cases. For 8 counted players that is wrong: it is about 14% (6 or more of 8 on a coin).
- No game was dropped or re-run.

## What this cannot show
That people would choose as these players did. One vendor's models played every part; 8 to 24 counted players a rule set; a text version without walking, faces or voices.
