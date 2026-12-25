# Ticketless: sweep and findings

## Second pass

Question: can watching clearly beat guessing? `watcher2` weighs evidence; `blind` moves and checks at the same moments, but on anybody in its coach. 2000 games per cell.

### `v2`

| parameter | value | needed? |
| --- | --- | --- |
| `hicMode`, `hicP` | random, 0.6 | **yes**: with the clock the gap is 5 to 7 points. 0.5 is as good, but intent 2 drops to 85 to 90% |
| `fakes` | 1 | **yes**: with 2, 3 or no limit the gap is 12 to 16. With 1, two hiccups mean "guilty" |
| `whistle` | 2 | **yes**: without it the gap is 3 to 7 and 23 to 27% of TT steps are dead. 1 is nearly as good at 2 to 6 humans, weaker at 7 and 8 |
| `passes` | 0 | **removed**: even one pass cuts the gap to 7 to 10. `v2-pass` keeps one, with `base2`'s HERO rule |
| `wrongFreeze` | 0 | no difference; one rule less |
| `tts` | 1 | 2 is worse: gap 14 at 6 and 8 humans, against 31 and 27 |

Also changed, outside the six: `checks` 2 / 2 / 3 / 3 for 4 / 5 / 6 / 7 riders. With one more, `blind` rises by 5 to 7 points.

### Against the targets

| target | 2 humans | 3 | 4 | 6 | 8 |
| --- | --- | --- | --- | --- | --- |
| watcher2 50 to 65% | 60 | 58 | 56 | 56 | **49** |
| blind at most 35% | **42** | **39** | 35 | 25 | 22 |
| gap at least 20 | **17** | **19** | 20 | 31 | 27 |
| safe or survived 35 to 50% | 40 | 42 | 44 | 44 | **51** |
| intents 2 to 5 at least 90% | yes | yes | yes | yes | yes |
| TT steps with one sensible action, under 15% | 8 | 9 | 10 | 8 | 9 |
| the same for the caught | **18** | **17** | **15** | 14 | **19** |

Rounds last 84 to 95 s. Bold = missed. No setting reached everything at 2 and 3 humans. The nearest others there (watcher2 / blind): one whistle 57 / 40, 54 / 37; `hicP` 0.5 62 / 45, 62 / 42.

**Careless sims cause the misses.** At 2 humans, 3 of 4 riders are sims that act at random 35% of the time. With 0% (700 games) `v2` gets 56 / 32, 56 / 31, 54 / 31 at 2, 3, 4 humans and meets every target but one (the caught: 15% at 2 humans). I left the spec's 35%; lowering it is the cheapest next step.

### Still weak

- **Only part of the gap is hiccups.** In `v2-m-blind-tt` the same bot, without hiccups, flashes or tips, still catches 40 to 45%, against 49 to 60% in `v2`. The rest is not asking twice, and noticing who runs. Against a blind TT that asks nobody twice the gap is 14 to 18 at 2 to 4 humans.
- **Points**: a TT earns 22 to 27 a round, riders 7 to 10. A catch worth 10 would be nearer. Not changed.
- **1 human**: gap 8, partly because half the rounds have a simulated TT.
- `watcher2` was tuned by hand on these rules; people will read faces and voices instead.
- `v2-m-slow-hic` is again subtle: 54% at 2 to 4 humans.
- `v2-forehead`: gap 0 to 3. Bots cannot talk.
- The old `baseline` rows below use the new bots on both sides: `sly2` hardly ever gets caught there.

### Second-pass table

`watcher2+sly2` unless a column says otherwise. `v2-strangers` equals `v2` because bots do not speak.

| variant | humans | caught %: watcher2 | blind | gap | blind, asks nobody twice | watcher2 against drifter | safe + survived % | round s | end: none left/checks/time % | checks (wrong) | first check | fakes, whistles, passes | TT alone % | one sensible action %: tt/wt/pakka/caught | caught to free, steps | intents 1-5 met, % of games |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| v2 | 1 | 50 | 42 | 8 | 45 | 54 | 50 | 83 | 42/48/10 | 1.7 (0.7) | 4.1 | 1.8, 1.8, 0.0 | 15 | 7/0/0/13 | 2.0 | 91 86 88 99 99 |
| v2 | 2 | 60 | 42 | 17 | 46 | 65 | 40 | 84 | 53/40/8 | 1.7 (0.5) | 4.2 | 1.8, 2.0, 0.0 | 15 | 8/0/0/18 | 2.0 | 83 93 99 99 100 |
| v2 | 3 | 58 | 39 | 19 | 43 | 67 | 42 | 84 | 55/37/7 | 1.7 (0.5) | 4.3 | 1.9, 2.0, 0.0 | 17 | 9/0/0/17 | 2.0 | 73 96 100 98 100 |
| v2 | 4 | 56 | 35 | 20 | 38 | 72 | 44 | 84 | 59/34/7 | 1.6 (0.5) | 4.4 | 1.9, 2.0, 0.0 | 19 | 10/0/0/15 | 2.0 | 68 97 100 97 100 |
| v2 | 6 | 56 | 25 | 31 | 28 | 73 | 44 | 87 | 59/39/2 | 1.6 (0.5) | 4.8 | 2.8, 2.0, 0.0 | 22 | 8/0/0/14 | 2.0 | 65 97 100 100 100 |
| v2 | 8 | 49 | 22 | 27 | 26 | 73 | 51 | 95 | 57/33/10 | 2.7 (1.2) | 4.7 | 3.9, 2.0, 0.0 | 23 | 9/0/0/19 | 2.0 | 53 97 100 100 100 |
| v2-pass | 1 | 41 | 37 | 4 | 38 | 44 | 60 | 84 | 23/65/12 | 1.8 (1.0) | 4.1 | 1.9, 1.8, 0.8 | 14 | 6/0/0/12 | 2.0 | 93 84 87 100 99 |
| v2-pass | 2 | 46 | 38 | 8 | 40 | 52 | 54 | 85 | 28/64/8 | 1.8 (0.9) | 4.2 | 1.9, 2.0, 0.9 | 13 | 7/0/0/15 | 2.0 | 89 92 99 99 100 |
| v2-pass | 3 | 44 | 37 | 7 | 39 | 59 | 56 | 86 | 27/63/10 | 1.8 (0.9) | 4.3 | 1.8, 2.0, 1.0 | 15 | 7/0/0/14 | 2.0 | 83 94 99 98 100 |
| v2-pass | 4 | 46 | 36 | 10 | 37 | 66 | 54 | 87 | 31/58/11 | 1.8 (0.9) | 4.4 | 1.7, 2.0, 1.0 | 17 | 8/0/0/15 | 2.0 | 72 95 99 98 100 |
| v2-pass | 6 | 37 | 27 | 10 | 29 | 73 | 63 | 92 | 20/67/13 | 1.8 (1.1) | 4.6 | 2.4, 2.0, 1.3 | 18 | 7/0/0/17 | 2.0 | 64 97 100 100 100 |
| v2-pass | 8 | 31 | 24 | 8 | 26 | 73 | 69 | 97 | 9/54/37 | 2.5 (1.6) | 4.5 | 3.3, 2.0, 1.9 | 16 | 6/0/0/16 | 2.0 | 62 96 100 99 100 |
| v2-forehead | 1 | 44 | 42 | 1 | 43 | 45 | 56 | 86 | 29/61/10 | 1.8 (0.9) | 4.2 | 0.0, 1.8, 0.0 | 19 | 9/0/0/10 | 2.0 | 88 - 87 100 99 |
| v2-forehead | 2 | 44 | 41 | 3 | 43 | 47 | 56 | 90 | 31/64/5 | 1.8 (1.0) | 4.3 | 0.0, 2.0, 0.0 | 19 | 10/0/0/23 | 2.0 | 84 - 100 99 100 |
| v2-forehead | 3 | 43 | 41 | 2 | 42 | 47 | 57 | 91 | 33/62/5 | 1.8 (1.0) | 4.4 | 0.0, 2.0, 0.0 | 21 | 12/0/0/25 | 2.0 | 69 - 100 99 100 |
| v2-forehead | 4 | 40 | 39 | 1 | 40 | 48 | 60 | 93 | 37/57/5 | 1.7 (0.9) | 4.5 | 0.0, 2.0, 0.0 | 25 | 13/0/0/26 | 2.0 | 46 - 100 99 100 |
| v2-forehead | 6 | 29 | 30 | -1 | 30 | 40 | 71 | 95 | 42/57/1 | 1.7 (1.1) | 4.7 | 0.0, 2.0, 0.0 | 28 | 12/0/0/28 | 2.0 | 38 - 100 100 100 |
| v2-forehead | 8 | 33 | 31 | 1 | 33 | 42 | 67 | 97 | 31/55/14 | 2.6 (1.6) | 4.7 | 0.0, 2.0, 0.0 | 28 | 11/0/0/16 | 2.0 | 66 - 100 100 100 |
| v2-strangers | 1 | 50 | 42 | 8 | 45 | 54 | 50 | 83 | 42/48/10 | 1.7 (0.7) | 4.1 | 1.8, 1.8, 0.0 | 15 | 7/0/0/13 | 2.0 | 91 86 88 99 99 |
| v2-strangers | 2 | 60 | 42 | 17 | 46 | 65 | 40 | 84 | 53/40/8 | 1.7 (0.5) | 4.2 | 1.8, 2.0, 0.0 | 15 | 8/0/0/18 | 2.0 | 83 93 99 99 100 |
| v2-strangers | 3 | 58 | 39 | 19 | 43 | 67 | 42 | 84 | 55/37/7 | 1.7 (0.5) | 4.3 | 1.9, 2.0, 0.0 | 17 | 9/0/0/17 | 2.0 | 73 96 100 98 100 |
| v2-strangers | 4 | 56 | 35 | 20 | 38 | 72 | 44 | 84 | 59/34/7 | 1.6 (0.5) | 4.4 | 1.9, 2.0, 0.0 | 19 | 10/0/0/15 | 2.0 | 68 97 100 97 100 |
| v2-strangers | 6 | 56 | 25 | 31 | 28 | 73 | 44 | 87 | 59/39/2 | 1.6 (0.5) | 4.8 | 2.8, 2.0, 0.0 | 22 | 8/0/0/14 | 2.0 | 65 97 100 100 100 |
| v2-strangers | 8 | 49 | 22 | 27 | 26 | 73 | 51 | 95 | 57/33/10 | 2.7 (1.2) | 4.7 | 3.9, 2.0, 0.0 | 23 | 9/0/0/19 | 2.0 | 53 97 100 100 100 |
| v2-m-sitout | 1 | 52 | 43 | 9 | 45 | 55 | 48 | 100 | 51/40/9 | 1.9 (0.8) | 4.1 | 2.0, 1.8, 0.0 | 18 | 11/0/0/100 | 5.4 | 81 89 87 88 100 |
| v2-m-sitout | 2 | 61 | 43 | 18 | 47 | 65 | 39 | 100 | 61/34/5 | 1.9 (0.7) | 4.1 | 2.0, 2.0, 0.0 | 16 | 11/0/0/100 | 5.0 | 57 95 100 62 100 |
| v2-m-sitout | 3 | 59 | 40 | 20 | 43 | 68 | 41 | 100 | 65/31/4 | 1.9 (0.8) | 4.3 | 2.1, 2.0, 0.0 | 18 | 11/0/0/100 | 5.0 | 28 96 100 33 100 |
| v2-m-sitout | 4 | 57 | 36 | 22 | 39 | 72 | 43 | 100 | 70/26/3 | 1.9 (0.8) | 4.4 | 2.1, 2.0, 0.0 | 21 | 12/0/0/100 | 5.0 | 12 97 100 14 100 |
| v2-m-sitout | 6 | 56 | 25 | 31 | 28 | 72 | 44 | 100 | 68/30/2 | 2.0 (0.9) | 4.8 | 3.0, 2.0, 0.0 | 24 | 10/0/0/100 | 4.8 | 2 97 100 4 100 |
| v2-m-sitout | 8 | 49 | 22 | 27 | 26 | 73 | 51 | 100 | 58/34/9 | 2.9 (1.4) | 4.7 | 4.0, 2.0, 0.0 | 24 | 8/0/0/100 | 4.7 | 0 98 100 2 100 |
| v2-m-blind-tt | 1 | 39 | 34 | 5 | 35 | 41 | 61 | 88 | 33/57/10 | 1.8 (1.0) | 4.3 | 1.9, 1.8, 0.0 | 16 | 8/0/0/14 | 2.0 | 92 87 86 100 99 |
| v2-m-blind-tt | 2 | 44 | 33 | 11 | 35 | 44 | 56 | 91 | 44/50/7 | 1.8 (0.9) | 4.4 | 1.9, 2.0, 0.0 | 16 | 9/0/0/25 | 2.0 | 83 94 100 99 100 |
| v2-m-blind-tt | 3 | 43 | 30 | 13 | 32 | 46 | 57 | 91 | 52/43/5 | 1.7 (0.8) | 4.5 | 1.9, 2.0, 0.0 | 19 | 10/0/0/20 | 2.0 | 72 96 100 98 100 |
| v2-m-blind-tt | 4 | 44 | 28 | 16 | 30 | 47 | 56 | 90 | 59/37/4 | 1.6 (0.7) | 4.6 | 1.9, 2.0, 0.0 | 22 | 11/0/0/18 | 2.0 | 64 96 100 98 100 |
| v2-m-blind-tt | 6 | 45 | 20 | 26 | 22 | 39 | 55 | 90 | 58/41/0 | 1.6 (0.7) | 4.8 | 2.8, 2.0, 0.0 | 23 | 10/0/0/15 | 2.0 | 67 97 100 100 100 |
| v2-m-blind-tt | 8 | 40 | 17 | 22 | 21 | 42 | 60 | 93 | 39/52/9 | 2.6 (1.4) | 4.7 | 3.9, 2.0, 0.0 | 22 | 8/0/0/18 | 2.0 | 53 98 100 100 100 |
| v2-m-big-train | 1 | 26 | 25 | 2 | 25 | 29 | 74 | 86 | 45/29/26 | 1.3 (0.8) | 4.5 | 1.7, 0.7, 0.0 | 44 | 28/0/0/2 | 2.0 | 41 12 63 85 100 |
| v2-m-big-train | 2 | 28 | 25 | 3 | 26 | 37 | 72 | 86 | 49/30/21 | 1.4 (0.8) | 4.4 | 1.7, 0.6, 0.0 | 41 | 28/0/0/1 | 2.0 | 30 14 84 74 100 |
| v2-m-big-train | 3 | 24 | 21 | 2 | 22 | 41 | 76 | 86 | 47/32/21 | 1.4 (0.9) | 4.4 | 1.5, 0.6, 0.0 | 40 | 28/0/0/2 | 2.0 | 29 15 86 73 100 |
| v2-m-big-train | 4 | 21 | 18 | 2 | 19 | 46 | 80 | 86 | 46/34/20 | 1.4 (1.0) | 4.4 | 1.3, 0.6, 0.0 | 39 | 28/0/0/2 | 2.0 | 28 13 87 74 100 |
| v2-m-big-train | 6 | 13 | 11 | 2 | 12 | 46 | 87 | 86 | 40/44/16 | 1.5 (1.2) | 4.3 | 1.6, 1.0, 0.0 | 32 | 21/0/0/2 | 2.0 | 50 9 92 86 100 |
| v2-m-big-train | 8 | 11 | 9 | 2 | 10 | 44 | 89 | 93 | 25/31/44 | 2.1 (1.8) | 4.3 | 2.1, 1.3, 0.0 | 26 | 14/0/0/3 | 2.0 | 76 3 96 94 100 |
| v2-m-xray | 1 | 81 | 63 | 18 | 63 | 87 | 19 | 60 | 88/7/6 | 1.7 (0.1) | 1.5 | 1.4, 0.3, 0.0 | 19 | 7/0/0/5 | 2.0 | 86 4 96 100 41 |
| v2-m-xray | 2 | 89 | 53 | 36 | 53 | 96 | 11 | 53 | 99/0/1 | 1.8 (0.0) | 1.0 | 1.3, 0.0, 0.0 | 18 | 8/0/0/1 | 2.0 | 93 0 100 99 26 |
| v2-m-xray | 3 | 83 | 48 | 35 | 48 | 97 | 17 | 52 | 99/0/1 | 1.7 (0.0) | 1.0 | 1.2, 0.0, 0.0 | 20 | 8/0/0/1 | 2.0 | 94 0 100 100 29 |
| v2-m-xray | 4 | 78 | 43 | 35 | 43 | 99 | 22 | 52 | 100/0/0 | 1.6 (0.0) | 1.0 | 1.1, 0.0, 0.0 | 21 | 8/0/0/0 | 2.0 | 96 0 100 100 30 |
| v2-m-xray | 6 | 71 | 31 | 40 | 31 | 100 | 30 | 52 | 100/0/0 | 1.4 (0.0) | 1.0 | 1.7, 0.0, 0.0 | 22 | 5/0/0/0 | 2.0 | 100 0 100 100 35 |
| v2-m-xray | 8 | 53 | 24 | 29 | 24 | 99 | 47 | 73 | 100/0/0 | 1.6 (0.0) | 1.0 | 3.4, 0.0, 0.0 | 17 | 3/0/0/6 | 2.0 | 100 0 100 100 100 |
| v2-m-slow-hic | 1 | 47 | 41 | 5 | 43 | 48 | 53 | 82 | 27/65/8 | 1.8 (0.9) | 4.1 | 1.7, 1.8, 0.0 | 15 | 6/0/0/13 | 2.0 | 91 38 88 99 98 |
| v2-m-slow-hic | 2 | 54 | 42 | 12 | 46 | 52 | 46 | 84 | 31/64/5 | 1.9 (0.8) | 4.3 | 1.7, 2.0, 0.0 | 15 | 7/0/0/20 | 2.0 | 86 43 99 99 100 |
| v2-m-slow-hic | 3 | 54 | 40 | 13 | 44 | 51 | 46 | 84 | 29/67/4 | 1.9 (0.8) | 4.4 | 1.7, 2.0, 0.0 | 16 | 8/0/0/22 | 2.0 | 74 46 100 99 100 |
| v2-m-slow-hic | 4 | 54 | 38 | 16 | 42 | 49 | 46 | 86 | 31/65/4 | 1.9 (0.8) | 4.5 | 1.7, 2.0, 0.0 | 19 | 9/0/0/23 | 2.0 | 60 47 100 98 100 |
| v2-m-slow-hic | 6 | 51 | 25 | 26 | 28 | 39 | 49 | 89 | 28/68/4 | 1.9 (0.9) | 4.7 | 2.7, 2.0, 0.0 | 21 | 8/0/0/25 | 2.0 | 45 51 100 100 100 |
| v2-m-slow-hic | 8 | 52 | 23 | 29 | 27 | 43 | 48 | 96 | 19/53/28 | 2.6 (1.1) | 4.6 | 3.7, 2.0, 0.0 | 23 | 8/0/0/14 | 2.0 | 81 41 100 100 100 |
| baseline | 1 | 27 | 28 | -1 | 28 | 33 | 73 | 94 | 18/17/65 | 1.5 (1.0) | 2.8 | 6.2, 0.0, 1.5 | 16 | 19/10/0/6 | 2.0 | 69 96 51 99 99 |
| baseline | 2 | 13 | 15 | -2 | 15 | 20 | 87 | 98 | 10/0/90 | 0.6 (0.4) | 2.6 | 6.2, 0.0, 1.4 | 12 | 19/11/0/5 | 2.0 | 60 100 22 98 100 |
| baseline | 3 | 9 | 10 | -2 | 10 | 26 | 91 | 98 | 14/0/86 | 0.4 (0.2) | 2.4 | 5.2, 0.0, 1.1 | 14 | 19/13/0/6 | 2.0 | 54 100 11 98 100 |
| baseline | 4 | 5 | 6 | -1 | 5 | 35 | 95 | 96 | 22/0/78 | 0.2 (0.1) | 2.2 | 4.6, 0.0, 0.7 | 17 | 20/13/0/0 | 2.0 | 50 100 4 97 100 |
| baseline | 6 | 0 | 0 | 0 | 0 | 45 | 100 | 93 | 41/0/59 | 0.0 (0.0) | - | 5.5, 0.0, 0.5 | 17 | 19/13/0/- | - | 60 100 0 98 100 |
| baseline | 8 | 0 | 0 | 0 | 0 | 44 | 100 | 97 | 23/0/77 | 0.0 (0.0) | - | 8.0, 0.0, 0.8 | 12 | 15/12/0/- | - | 83 100 0 100 100 |

## First pass

2000 bot games per cell. `baseline` is the spec's `base`. Bots do not talk.

### Tuned

| number | spec | now | why |
| --- | --- | --- | --- |
| `stampsToSafe` | 2 | 3 | 58 to 86% of W.T. got free; many rounds under 50 s |
| `coaches`, 5 to 7 riders | 5 | 3 | more meetings |
| `checks`, 5 / 6 / 7 riders | 3 / 4 / 4 | 4 / 5 / 5 | the TT ran dry |
| points: catch, wrong, hero | 10, -3, 10 | 20, -2, 5 | a TT earned about 4 a round, riders 12 to 20 |

The rest is unchanged. `hicEvery` 1 lifts the watcher to about 50% but fails intent 4 in up to 70% of games.

### Intents, baseline, 2 to 8 humans

- 2, 3, 4, 5 hold in 93 to 100% of games.
- **1 fails**: met in 33 to 66% of games. Mostly the TT: 19 to 23% of TT steps have one sensible action (sorry step, or nobody near). "Sensible" is my own count.
- **9 fails**: the watcher catches 46% (2 humans) down to 24% (8), not 50 to 75%. Random is 41 to 21%: within the 40% limit except at 2 humans.

### What looks broken

1. **Hiccups hardly inform.** Against `sly`, watching beats blind checking by only 3 to 5 points; against `drifter` by 11 to 28. A W.T. knows when the hiccup comes and leaves; Pakkas fake in front of the TT for free. Smallest change to try: do not announce the hiccup. Not tested.
2. **Passing blurs the evidence.** `no-pass` has the same numbers and the watcher gets 59 / 55 / 51% at 2 / 3 / 4 humans, random 44 / 38 / 34%. Random passes by sims inflate this.
3. **Passing dominates for a Pakka.** Passing at once earns 16 to 23 chillar a round, never passing 9 to 11: HERO is nearly automatic and the giver can also survive for +10. `base2` pays HERO only if the friend was being checked in that step: 10 to 14 against 9 to 11. Recommended. Bots ignore points, so its rows equal baseline.
4. **At 7 riders rounds run to the clock** (86%), whatever the checks.

### Variants

- `forehead`: the watcher has almost nothing to act on: 0 to 13% is a bot limit, not a verdict. Judge it with people.
- `strangers`: equals baseline, because bots do not speak.
- `m-sitout`: 5.6 to 5.9 steps from catch to free action (baseline 2); intent 4 falls to 26 to 81%.
- `m-blind-tt`: the watcher never checks with 2 or more humans; intent 3 is 0%. Same bot limit.
- `m-big-train`: TT alone in 33 to 48% of steps; intent 2 in 4 to 22% of games.
- `m-xray`: 66 to 92% caught.
- `m-slow-hic`: 18 to 34% caught, below random checking.

### Readings of the spec

A given ticket takes the giver's stamps along. Three coach names were added for 8 coaches. With 1 human, half the rounds have a simulated TT.

### Table

Unless a column says otherwise: `watcher+sly` in every human seat.

| variant | humans | caught %: watcher/sly | random/sly | watcher/drifter | random/drifter | safe by stamps % | survived % | round s | end: none left/checks/time % | checks (wrong) | first check | passes, tips | TT alone % | W.T. near TT % | one sensible action %: tt/wt/pakka/caught | caught to free, steps | intents 1-5 met, % of games |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| baseline | 1 | 44 | 43 | 48 | 46 | 9 | 48 | 85 | 24/45/31 | 2.5 (1.6) | 2.3 | 1.6, 2.1 | 17 | 89 | 22/13/1/6 | 2.0 | 42 92 90 100 99 |
| baseline | 2 | 46 | 41 | 58 | 47 | 7 | 47 | 82 | 24/53/22 | 2.6 (1.7) | 2.0 | 1.6, 2.0 | 14 | 89 | 22/13/1/5 | 2.0 | 33 94 96 99 99 |
| baseline | 3 | 42 | 37 | 67 | 50 | 8 | 50 | 83 | 22/54/24 | 2.6 (1.8) | 2.0 | 1.9, 1.8 | 15 | 89 | 22/14/1/5 | 2.0 | 35 93 96 99 99 |
| baseline | 4 | 38 | 33 | 77 | 55 | 9 | 53 | 83 | 19/57/24 | 2.6 (1.8) | 2.0 | 2.1, 1.7 | 15 | 89 | 23/14/1/6 | 2.0 | 34 95 96 99 100 |
| baseline | 6 | 30 | 26 | 85 | 60 | 10 | 60 | 94 | 13/37/50 | 3.3 (2.7) | 1.6 | 3.3, 2.5 | 15 | 87 | 20/13/1/8 | 2.0 | 53 94 98 99 100 |
| baseline | 8 | 24 | 21 | 83 | 55 | 15 | 62 | 99 | 5/9/86 | 3.7 (3.0) | 1.3 | 4.5, 3.5 | 16 | 87 | 19/15/1/10 | 2.0 | 66 94 100 94 100 |
| base2 | 1 | 44 | 43 | 48 | 46 | 9 | 48 | 85 | 24/45/31 | 2.5 (1.6) | 2.3 | 1.6, 2.1 | 17 | 89 | 22/13/1/6 | 2.0 | 42 92 90 100 99 |
| base2 | 2 | 46 | 41 | 58 | 47 | 7 | 47 | 82 | 24/53/22 | 2.6 (1.7) | 2.0 | 1.6, 2.0 | 14 | 89 | 22/13/1/5 | 2.0 | 33 94 96 99 99 |
| base2 | 3 | 42 | 37 | 67 | 50 | 8 | 50 | 83 | 22/54/24 | 2.6 (1.8) | 2.0 | 1.9, 1.8 | 15 | 89 | 22/14/1/5 | 2.0 | 35 93 96 99 99 |
| base2 | 4 | 38 | 33 | 77 | 55 | 9 | 53 | 83 | 19/57/24 | 2.6 (1.8) | 2.0 | 2.1, 1.7 | 15 | 89 | 23/14/1/6 | 2.0 | 34 95 96 99 100 |
| base2 | 6 | 30 | 26 | 85 | 60 | 10 | 60 | 94 | 13/37/50 | 3.3 (2.7) | 1.6 | 3.3, 2.5 | 15 | 87 | 20/13/1/8 | 2.0 | 53 94 98 99 100 |
| base2 | 8 | 24 | 21 | 83 | 55 | 15 | 62 | 99 | 5/9/86 | 3.7 (3.0) | 1.3 | 4.5, 3.5 | 16 | 87 | 19/15/1/10 | 2.0 | 66 94 100 94 100 |
| forehead | 1 | 13 | 37 | 15 | 38 | 37 | 50 | 96 | 25/1/75 | 0.6 (0.3) | 4.5 | 0.0, 1.8 | 24 | 90 | 23/0/0/9 | 2.0 | 56 - 11 100 100 |
| forehead | 2 | 8 | 57 | 8 | 58 | 40 | 52 | 96 | 22/0/78 | 0.3 (0.2) | 4.7 | 0.0, 1.6 | 25 | 91 | 24/0/0/9 | 2.0 | 34 - 4 100 100 |
| forehead | 3 | 5 | 56 | 5 | 59 | 45 | 49 | 95 | 25/0/75 | 0.2 (0.1) | 4.7 | 0.0, 1.0 | 28 | 91 | 26/0/0/10 | 2.0 | 25 - 2 100 100 |
| forehead | 4 | 3 | 53 | 3 | 60 | 50 | 48 | 94 | 27/0/73 | 0.1 (0.1) | 4.9 | 0.0, 0.5 | 32 | 92 | 28/0/0/9 | 2.0 | 14 - 1 100 100 |
| forehead | 6 | 0 | 45 | 0 | 60 | 52 | 48 | 93 | 28/0/72 | 0.0 (0.0) | - | 0.0, 0.0 | 37 | 93 | 29/0/0/- | - | 10 - 0 100 100 |
| forehead | 8 | 0 | 36 | 0 | 55 | 52 | 48 | 96 | 13/0/87 | 0.0 (0.0) | - | 0.0, 0.0 | 38 | 92 | 29/0/0/- | - | 9 - 0 100 100 |
| no-pass | 1 | 54 | 47 | 58 | 51 | 14 | 31 | 81 | 44/36/20 | 2.5 (1.4) | 2.1 | 0.0, 2.2 | 21 | 89 | 23/19/3/6 | 2.0 | 38 94 93 100 98 |
| no-pass | 2 | 59 | 44 | 67 | 51 | 13 | 28 | 77 | 45/43/12 | 2.7 (1.5) | 1.6 | 0.0, 2.0 | 19 | 91 | 24/18/3/4 | 2.0 | 23 95 98 99 99 |
| no-pass | 3 | 55 | 38 | 75 | 55 | 15 | 29 | 76 | 44/43/13 | 2.7 (1.5) | 1.6 | 0.0, 1.8 | 21 | 91 | 25/18/3/4 | 2.0 | 18 96 98 99 99 |
| no-pass | 4 | 51 | 34 | 81 | 57 | 19 | 30 | 76 | 43/43/13 | 2.6 (1.6) | 1.6 | 0.0, 1.6 | 22 | 91 | 26/18/3/3 | 2.0 | 17 96 98 99 99 |
| no-pass | 6 | 43 | 23 | 85 | 60 | 33 | 23 | 84 | 57/19/23 | 3.1 (2.3) | 1.3 | 0.0, 2.3 | 26 | 91 | 25/18/4/7 | 2.0 | 20 97 100 99 100 |
| no-pass | 8 | 31 | 17 | 83 | 55 | 39 | 30 | 93 | 33/5/62 | 3.6 (2.7) | 1.1 | 0.0, 3.3 | 30 | 90 | 25/18/4/10 | 2.0 | 21 98 100 98 100 |
| strangers | 1 | 44 | 43 | 48 | 46 | 9 | 48 | 85 | 24/45/31 | 2.5 (1.6) | 2.3 | 1.6, 2.1 | 17 | 89 | 22/13/1/6 | 2.0 | 42 92 90 100 99 |
| strangers | 2 | 46 | 41 | 58 | 47 | 7 | 47 | 82 | 24/53/22 | 2.6 (1.7) | 2.0 | 1.6, 2.0 | 14 | 89 | 22/13/1/5 | 2.0 | 33 94 96 99 99 |
| strangers | 3 | 42 | 37 | 67 | 50 | 8 | 50 | 83 | 22/54/24 | 2.6 (1.8) | 2.0 | 1.9, 1.8 | 15 | 89 | 22/14/1/5 | 2.0 | 35 93 96 99 99 |
| strangers | 4 | 38 | 33 | 77 | 55 | 9 | 53 | 83 | 19/57/24 | 2.6 (1.8) | 2.0 | 2.1, 1.7 | 15 | 89 | 23/14/1/6 | 2.0 | 34 95 96 99 100 |
| strangers | 6 | 30 | 26 | 85 | 60 | 10 | 60 | 94 | 13/37/50 | 3.3 (2.7) | 1.6 | 3.3, 2.5 | 15 | 87 | 20/13/1/8 | 2.0 | 53 94 98 99 100 |
| strangers | 8 | 24 | 21 | 83 | 55 | 15 | 62 | 99 | 5/9/86 | 3.7 (3.0) | 1.3 | 4.5, 3.5 | 16 | 87 | 19/15/1/10 | 2.0 | 66 94 100 94 100 |
| m-sitout | 1 | 45 | 43 | 49 | 47 | 10 | 45 | 100 | 28/43/29 | 2.6 (1.7) | 2.3 | 1.7, 2.4 | 19 | 89 | 23/13/1/100 | 5.7 | 37 93 90 81 100 |
| m-sitout | 2 | 46 | 41 | 58 | 47 | 8 | 45 | 100 | 28/52/21 | 2.7 (1.8) | 2.0 | 1.8, 2.3 | 16 | 89 | 24/13/1/100 | 5.9 | 19 94 95 55 100 |
| m-sitout | 3 | 43 | 38 | 67 | 50 | 10 | 47 | 100 | 26/53/21 | 2.7 (1.9) | 2.0 | 2.0, 2.1 | 16 | 89 | 24/14/2/100 | 5.8 | 15 95 96 38 100 |
| m-sitout | 4 | 40 | 34 | 76 | 55 | 11 | 49 | 100 | 24/54/22 | 2.7 (1.9) | 2.0 | 2.2, 1.9 | 17 | 88 | 25/14/2/100 | 5.8 | 11 96 96 26 100 |
| m-sitout | 6 | 31 | 26 | 84 | 60 | 10 | 59 | 100 | 14/39/47 | 3.4 (2.8) | 1.6 | 3.4, 2.6 | 14 | 87 | 20/13/2/100 | 5.7 | 21 94 98 36 100 |
| m-sitout | 8 | 25 | 21 | 83 | 55 | 14 | 61 | 100 | 5/14/81 | 3.9 (3.1) | 1.3 | 4.6, 3.5 | 13 | 87 | 17/14/1/100 | 5.6 | 18 93 100 30 100 |
| m-blind-tt | 1 | 5 | 27 | 6 | 28 | 21 | 75 | 99 | 7/0/93 | 0.3 (0.2) | 4.4 | 1.8, 2.5 | 19 | 89 | 19/15/1/8 | 2.0 | 58 98 0 100 100 |
| m-blind-tt | 2 | 0 | 41 | 0 | 47 | 22 | 78 | 99 | 4/0/96 | 0.0 (0.0) | - | 1.9, 2.4 | 16 | 90 | 20/16/1/- | - | 48 100 0 100 100 |
| m-blind-tt | 3 | 0 | 37 | 0 | 50 | 24 | 76 | 99 | 6/0/94 | 0.0 (0.0) | - | 2.1, 2.2 | 17 | 89 | 20/16/2/- | - | 52 100 0 100 100 |
| m-blind-tt | 4 | 0 | 33 | 0 | 55 | 24 | 76 | 99 | 5/0/95 | 0.0 (0.0) | - | 2.3, 2.0 | 18 | 89 | 21/15/2/- | - | 50 100 0 100 100 |
| m-blind-tt | 6 | 0 | 26 | 0 | 60 | 17 | 83 | 100 | 3/0/97 | 0.0 (0.0) | - | 3.5, 2.6 | 15 | 88 | 19/14/2/- | - | 72 100 0 100 100 |
| m-blind-tt | 8 | 0 | 21 | 0 | 55 | 18 | 82 | 100 | 1/0/99 | 0.0 (0.0) | - | 4.8, 3.6 | 12 | 88 | 16/15/1/- | - | 89 100 0 100 100 |
| m-big-train | 1 | 25 | 23 | 28 | 26 | 46 | 29 | 89 | 49/5/46 | 1.3 (0.8) | 3.5 | 0.3, 2.3 | 48 | 40 | 29/6/2/3 | 2.0 | 35 20 49 85 100 |
| m-big-train | 2 | 25 | 22 | 33 | 28 | 47 | 28 | 87 | 52/5/44 | 1.4 (0.9) | 3.4 | 0.3, 2.2 | 45 | 42 | 30/5/2/3 | 2.0 | 21 22 55 72 100 |
| m-big-train | 3 | 22 | 19 | 38 | 32 | 52 | 26 | 86 | 54/5/41 | 1.4 (0.9) | 3.4 | 0.3, 2.0 | 44 | 42 | 30/5/2/3 | 2.0 | 23 20 55 73 99 |
| m-big-train | 4 | 18 | 17 | 44 | 36 | 59 | 23 | 83 | 58/4/38 | 1.3 (0.9) | 3.4 | 0.3, 1.9 | 45 | 41 | 30/5/2/3 | 2.0 | 22 19 50 76 100 |
| m-big-train | 6 | 15 | 14 | 50 | 38 | 62 | 23 | 83 | 59/1/40 | 1.5 (1.2) | 3.0 | 0.3, 2.4 | 39 | 39 | 23/5/2/2 | 2.0 | 46 14 63 86 100 |
| m-big-train | 8 | 12 | 11 | 46 | 36 | 63 | 25 | 90 | 43/0/57 | 1.9 (1.6) | 2.8 | 0.5, 3.6 | 33 | 37 | 15/5/2/3 | 2.0 | 74 4 75 93 100 |
| m-xray | 1 | 83 | 58 | 86 | 62 | 5 | 12 | 70 | 78/7/16 | 2.1 (0.5) | 1.5 | 1.3, 1.8 | 20 | 94 | 26/13/1/6 | 2.0 | 26 37 98 99 61 |
| m-xray | 2 | 92 | 41 | 96 | 47 | 2 | 6 | 61 | 88/7/5 | 2.2 (0.4) | 1.0 | 1.3, 1.5 | 16 | 97 | 26/13/1/4 | 2.0 | 17 24 100 98 46 |
| m-xray | 3 | 89 | 37 | 97 | 50 | 3 | 8 | 63 | 84/9/7 | 2.3 (0.5) | 1.0 | 1.4, 1.4 | 17 | 97 | 26/14/2/4 | 2.0 | 16 22 100 96 48 |
| m-xray | 4 | 87 | 33 | 99 | 55 | 4 | 9 | 63 | 83/10/7 | 2.3 (0.5) | 1.0 | 1.6, 1.3 | 19 | 97 | 27/14/2/4 | 2.0 | 16 22 100 94 48 |
| m-xray | 6 | 83 | 26 | 100 | 60 | 4 | 13 | 68 | 76/1/22 | 2.5 (0.8) | 1.0 | 2.4, 1.9 | 20 | 97 | 25/14/2/5 | 2.0 | 25 21 100 89 54 |
| m-xray | 8 | 66 | 21 | 99 | 55 | 11 | 23 | 89 | 47/0/53 | 3.0 (1.0) | 1.0 | 3.5, 3.2 | 29 | 94 | 26/17/2/9 | 2.0 | 28 19 100 73 98 |
| m-slow-hic | 1 | 33 | 39 | 36 | 41 | 13 | 53 | 88 | 20/40/41 | 2.3 (1.6) | 2.4 | 1.6, 2.2 | 17 | 89 | 21/8/1/8 | 2.0 | 52 87 85 100 99 |
| m-slow-hic | 2 | 34 | 44 | 42 | 48 | 13 | 53 | 86 | 19/47/34 | 2.5 (1.8) | 2.0 | 1.7, 2.1 | 14 | 89 | 21/7/1/6 | 2.0 | 47 88 91 99 99 |
| m-slow-hic | 3 | 30 | 42 | 46 | 51 | 14 | 55 | 87 | 18/46/36 | 2.4 (1.8) | 2.0 | 2.0, 1.9 | 14 | 89 | 21/8/1/7 | 2.0 | 46 87 93 99 100 |
| m-slow-hic | 4 | 28 | 38 | 53 | 56 | 15 | 57 | 86 | 16/49/35 | 2.5 (1.9) | 2.0 | 2.1, 1.7 | 15 | 88 | 22/8/1/7 | 2.0 | 43 86 93 99 99 |
| m-slow-hic | 6 | 22 | 29 | 60 | 60 | 15 | 63 | 96 | 12/28/60 | 3.1 (2.7) | 1.6 | 3.3, 2.5 | 14 | 87 | 20/7/1/9 | 2.0 | 60 83 97 99 100 |
| m-slow-hic | 8 | 18 | 24 | 58 | 55 | 19 | 64 | 99 | 4/6/90 | 3.6 (3.0) | 1.3 | 4.6, 3.5 | 15 | 87 | 19/8/1/11 | 2.0 | 73 83 100 94 100 |

## After the pilot

- Texts: goal and danger of the role on every screen, "Stamped here already", "While you looked away", why you were caught, and a summary that names every point; the old variants share the texts.
- Points in `v2` and its family: +10 for every rider if a ticketless rider gets away (not for an informer whose tip led to a catch), instead of the personal points for getting away and for "nobody caught"; TT +10 a catch, +5 more for all. With bots (4 players) riders now earn 13 to 14 a round and the TT 11 (before: 7 to 10 and 22 to 27).
- Mechanics untouched: the re-run of the second-pass table gives exactly the same numbers in every row (bots do not read texts or points).

## Two rules in one game

The `p-*` variants play round 1 and round 2 under different rules, with the same TT. 500 games each, 4 humans, `watcher2+sly2`; every game was played to the end. Per round: length, share of ticketless riders caught.

| variant | rules of round 1, round 2 | round 1 | round 2 | games ended |
|---|---|---|---|---|
| p-same | v2, v2 | 84 s, 57% | 85 s, 56% | 500 |
| p-sitout-1 | v2-m-sitout, v2 | 100 s, 59% | 84 s, 57% | 500 |
| p-sitout-2 | v2, v2-m-sitout | 84 s, 57% | 100 s, 58% | 500 |
| p-wait-1 | v2-m-wait, v2 | 98 s, 28% | 84 s, 57% | 500 |
| p-wait-2 | v2, v2-m-wait | 84 s, 57% | 98 s, 29% | 500 |
| p-cryptic-1 | v2-m-cryptic, v2 | 84 s, 57% | 85 s, 56% | 500 |
| p-cryptic-2 | v2, v2-m-cryptic | 84 s, 57% | 85 s, 56% | 500 |
| p-xray-1 | v2-m-xray, v2 | 52 s, 75% | 85 s, 55% | 500 |
| p-xray-2 | v2, v2-m-xray | 84 s, 57% | 52 s, 78% | 500 |
| p-pass-1 | v2-pass, v2 | 87 s, 48% | 84 s, 58% | 500 |
| p-pass-2 | v2, v2-pass | 84 s, 57% | 87 s, 45% | 500 |
| p-forehead-1 | v2-forehead, v2 | 93 s, 40% | 85 s, 57% | 500 |
| p-forehead-2 | v2, v2-forehead | 84 s, 57% | 92 s, 38% | 500 |

- `v2-m-wait` is not only boring: the TT hears half as many hiccups, so it also catches half as many riders.
- `v2-m-cryptic` is the same game as `v2` for bots. For people the action ids (`stamp`, `check`) stay readable; only the labels are codes.
- The x-ray round is much shorter (52 s), so a preference there may also be about length.

## Third experiment: balanced tickets, faults with a source, a pass with a sign

All `p-*` variants now deal round 2 the same tickets as round 1 (`sameTickets`), so the second rounds in the table above moved by a point or two; the first rounds are unchanged. Nobody is told. The six faults, their sources and the seats that meet them: `experiment/design/mutants-3.md`. 500 games per pair, 4 humans, `watcher2+sly2`; length and share of ticketless riders caught:

| variant | rules of round 1, round 2 | round 1 | round 2 | games ended |
|---|---|---|---|---|
| p-pass2-1 | v2-pass2, v2 | 87 s, 47% | 84 s, 54% | 500 |
| p-pass2-2 | v2, v2-pass2 | 84 s, 57% | 88 s, 46% | 500 |
| p-m3-jolt-1 | v2-m3-jolt, v2 | 94 s, 41% | 85 s, 57% | 500 |
| p-m3-jolt-2 | v2, v2-m3-jolt | 84 s, 57% | 93 s, 38% | 500 |
| p-m3-idle-1 | v2-m3-idle, v2 | 84 s, 60% | 85 s, 55% | 500 |
| p-m3-idle-2 | v2, v2-m3-idle | 84 s, 57% | 84 s, 60% | 500 |
| p-m3-hopeless-1 | v2-m3-hopeless, v2 | 69 s, 99% | 84 s, 55% | 500 |
| p-m3-hopeless-2 | v2, v2-m3-hopeless | 84 s, 57% | 69 s, 100% | 500 |
| p-m3-sealed-1 | v2-m3-sealed, v2 | 87 s, 62% | 84 s, 56% | 500 |
| p-m3-sealed-2 | v2, v2-m3-sealed | 84 s, 57% | 88 s, 61% | 500 |
| p-m3-fine-1 | v2-m3-fine, v2 | 84 s, 57% | 85 s, 56% | 500 |
| p-m3-fine-2 | v2, v2-m3-fine | 84 s, 57% | 85 s, 56% | 500 |
| p-m3-options-1 | v2-m3-options, v2 | 84 s, 57% | 85 s, 56% | 500 |
| p-m3-options-2 | v2, v2-m3-options | 84 s, 57% | 85 s, 56% | 500 |

`v2-pass2` = `v2-pass`, and everybody in the coach and the TT read "A ticket changed hands in the ...". 2000 games per cell. "Matters": share of a ticket holder's steps with a move that can help or fool somebody (a pass to a ticketless rider in the coach, or a fake hiccup within the TT's hearing). By the lab's own measure (two or more sensible actions) all three stand at 100%, so it cannot tell them apart.

| variant | humans | caught %: watcher2 | blind | gap | matters % | passes | checks (wrong) | round s |
|---|---|---|---|---|---|---|---|---|
| v2 | 4 | 56 | 35 | 20 | 47 | 0.00 | 1.6 (0.5) | 84 |
| v2-pass | 4 | 46 | 36 | 10 | 83 | 0.96 | 1.8 (0.9) | 87 |
| v2-pass2 | 4 | 46 | 36 | 10 | 83 | 0.97 | 1.8 (0.8) | 88 |
| v2 | 6 | 56 | 25 | 31 | 45 | 0.00 | 1.6 (0.5) | 87 |
| v2-pass | 6 | 37 | 27 | 10 | 84 | 1.34 | 1.8 (1.1) | 92 |
| v2-pass2 | 6 | 36 | 27 | 9 | 83 | 1.34 | 1.8 (1.1) | 93 |

- Passing gives the ticket holder nearly twice as many steps that matter, and costs the watching TT half or more of the lead over a blind one.
- **The sign does not repair that for the bots.** `watcher2` discounts its old evidence about that coach after a sign; four strengths of the discount gave the same result. The sign may still make a wrong check feel fair, which bots cannot show. If the TT is to stay strong, passing needs a price or the TT another check.
