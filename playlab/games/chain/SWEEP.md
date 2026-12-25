# Chain pulling: sweep and findings

# v3

2,000 bot games per cell. **All shared**: friends tell each other everything they saw; the puller tells a story too, and lies when alone. **Persona**: what the people of the pilots did (hands of the non-eaters first; else whoever was accused first and is not clean), also with everything shared.

| intent (2 / 3 / 4 / 5 / 6 / 8 humans) | v3 | |
| --- | --- | --- |
| right fingers, clue minus blind, at least 20 | +4 / 24 / 45 / 49 / 47 / 47 | not with 2 |
| away 40 to 60%, clue | 66 / 36 / 37 / 32 / 40 / 44 | too low with 3 to 5 |
| away 30 to 50%, all shared | 66 / 30 / 39 / 31 / 41 / 40 | not with 2 |
| away 40 to 50%, persona | 31 / 47 / 52 / 52 / 58 / 58 | near |
| real choice in 80% of steps, every player | 97 to 100% of games | holds |
| nobody waits more than 2 steps | 96 to 98% | holds |
| round 60 to 120 s | mean 67 to 76 s | holds |
| a caught puller beats all who were not caught | 0% | holds |
| getting away is the best result of the round | 100% | holds |

## What the sweeps changed

1. **"Everybody pulls once" can be solved by counting.** With every puller named after the round, the last one is known. So who got away stays secret until the end. A caught friend is still out: with 4 humans and all shared, 52 / 44 / 36 / 22% get away in rounds 1 to 4.
2. **Two friends who picked each other can swear.** Without it (`swear: false`, 400 games) big groups cannot find the puller: 76% away with 8 humans, against 44%.
3. **Oil until the stop**, not for one step: simpler, and a few points better for the puller.
4. **A tie is not enough** to be caught: 4 humans, 30 against 16% away.
5. **Two humans**: the other one is always the puller, so the sims judge.

## How to pull

- Speaking matters most: a puller who says nothing gets away in 0 to 8% (persona 0 to 28%). The screen says: blame at once.
- When to pull matters less: 4 humans, all shared, 29% (first chance) to 43% (last step).
- Eating first helps against the persona: 52 against 40% with 4 humans.

## Still weak in v3

- **The last rounds** are the easiest, by counting. A sure cure would be one extra round in which somebody pulls a second time; not built, as it breaks "exactly once".
- **Two humans** play for the votes of sims. Clues hardly change those (gap 4).
- **The persona bot does not explain 5 of 5 caught** in the pilots: even a careless puller escapes it in 32 to 40%. A nervous voice is not modelled.
- With friends around, sharing nearly always beats the window: 80 to 95% of the innocent are oily, so a look seldom clears anybody.

## Mutants of v3

`v3-m-idle`: 46 to 50% of passenger steps without a choice. `v3-m-oil`: the puller gets away in 0% with 2 or more humans.

## Table: v3

| variant | humans | away %: clue, careful | clue, careless | blind, careful | away %, all shared | persona: careful/careless puller | away % by round, all shared | right fingers %: clue | blind | gap | nobody % | never pulled % | round s | pull in step | pulled alone/one/more % | away % alone/one/more | seen % | oily % | innocent friends oily % | delivered, watches | vouches, looks, blames | chillar puller/passenger | one sensible action %: puller/passenger | winner was caught % | away is best of the round % | intents 1-4 met % |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| v3 | 1 | 46 | 46 | 83 | 52 | 49/50 | 35 80 40 | 42 | 30 | 12 | 3 | 0 | 73 | 3.3 | 10/26/64 | 11/36/57 | 0 | 34 | 24 | 1.7, 0.0 | 5.5, 0.9, 8.1 | 4.1/0.8 | 1/2 | - | 100 | 100 100 100 100 |
| v3 | 2 | 66 | 69 | 66 | 66 | 31/32 | 66 66 | 52 | 48 | 4 | 0 | 0 | 76 | 3.6 | 1/29/70 | 70/75/62 | 0 | 49 | 95 | 4.6, 0.0 | 0.0, 1.0, 5.0 | 8.8/2.3 | 14/1 | 0 | 100 | 97 98 100 100 |
| v3 | 3 | 36 | 39 | 74 | 30 | 47/38 | 32 22 37 | 74 | 49 | 24 | 0 | 0 | 73 | 3.3 | 1/25/74 | 17/31/38 | 0 | 60 | 90 | 5.8, 0.0 | 0.0, 1.4, 6.1 | 2.3/2.3 | 1/2 | 0 | 100 | 99 96 100 100 |
| v3 | 4 | 37 | 37 | 82 | 39 | 52/40 | 52 44 36 22 | 78 | 33 | 45 | 0 | 0 | 71 | 3.1 | 1/22/76 | 6/23/41 | 0 | 67 | 87 | 6.7, 0.0 | 0.6, 2.3, 7.4 | 2.6/3.0 | 1/2 | 0 | 100 | 100 96 100 100 |
| v3 | 5 | 32 | 26 | 86 | 31 | 52/39 | 48 39 33 22 14 | 74 | 25 | 49 | 0 | 0 | 69 | 2.9 | 1/20/78 | 12/17/36 | 0 | 73 | 85 | 7.4, 0.0 | 1.5, 3.1, 8.6 | 1.6/3.5 | 1/2 | 0 | 100 | 100 96 100 100 |
| v3 | 6 | 40 | 30 | 91 | 41 | 58/40 | 53 47 43 35 29 | 67 | 20 | 47 | 0 | 0 | 68 | 2.8 | 2/18/80 | 4/31/43 | 0 | 78 | 84 | 8.1, 0.0 | 2.9, 4.3, 8.7 | 3.2/3.8 | 1/2 | 0 | 100 | 100 97 100 100 |
| v3 | 8 | 44 | 27 | 93 | 40 | 58/36 | 50 44 42 35 31 | 61 | 14 | 47 | 0 | 0 | 67 | 2.7 | 2/13/85 | 2/43/45 | 0 | 83 | 80 | 9.4, 0.0 | 5.7, 6.5, 8.9 | 4.0/4.8 | 1/2 | 0 | 100 | 100 98 100 100 |
| v3-m-idle | 1 | 59 | 58 | 82 | 59 | 65/64 | 53 72 53 | 43 | 35 | 7 | 2 | 0 | 73 | 3.3 | 13/31/56 | 24/48/72 | 0 | 66 | 61 | 0.0, 0.0 | 5.7, 0.9, 7.6 | 6.2/0.7 | 44/46 | - | 100 | 0 2 100 100 |
| v3-m-idle | 2 | 52 | 36 | 52 | 52 | 19/13 | 52 51 | 64 | 63 | 1 | 0 | 0 | 78 | 3.8 | 13/30/57 | 59/58/47 | 0 | 73 | 70 | 0.0, 0.0 | 0.0, 1.0, 5.0 | 4.3/2.8 | 61/48 | 0 | 100 | 0 1 100 100 |
| v3-m-idle | 3 | 30 | 21 | 75 | 22 | 27/16 | 18 16 33 | 78 | 49 | 29 | 0 | 0 | 77 | 3.7 | 13/31/55 | 28/31/30 | 0 | 72 | 67 | 0.0, 0.0 | 0.0, 1.6, 5.9 | 0.4/1.8 | 48/50 | 0 | 100 | 0 0 100 100 |
| v3-m-idle | 4 | 23 | 15 | 82 | 21 | 31/16 | 35 25 16 8 | 85 | 33 | 52 | 0 | 0 | 76 | 3.6 | 13/31/56 | 13/21/27 | 0 | 70 | 66 | 0.0, 0.0 | 0.5, 2.5, 7.2 | -0.8/2.3 | 47/49 | 0 | 100 | 0 0 100 100 |
| v3-m-idle | 5 | 23 | 14 | 87 | 17 | 32/17 | 31 23 15 10 4 | 82 | 25 | 58 | 0 | 0 | 75 | 3.5 | 14/31/56 | 12/20/27 | 0 | 69 | 65 | 0.0, 0.0 | 1.2, 3.4, 8.4 | -0.9/2.6 | 47/48 | 0 | 100 | 0 0 100 100 |
| v3-m-idle | 6 | 29 | 19 | 90 | 25 | 36/20 | 38 32 25 19 13 | 78 | 20 | 57 | 0 | 0 | 75 | 3.5 | 13/31/56 | 13/23/35 | 0 | 68 | 64 | 0.0, 0.0 | 2.4, 4.6, 8.6 | 0.2/2.8 | 46/48 | 0 | 100 | 0 0 100 100 |
| v3-m-idle | 8 | 39 | 27 | 93 | 34 | 43/26 | 41 39 34 31 25 | 68 | 14 | 53 | 0 | 0 | 73 | 3.3 | 13/31/55 | 11/33/48 | 0 | 66 | 61 | 0.0, 0.0 | 4.9, 6.8, 9.2 | 1.9/3.0 | 45/47 | 0 | 100 | 0 0 100 100 |
| v3-m-oil | 1 | 40 | 42 | 80 | 45 | 46/48 | 28 72 34 | 49 | 36 | 12 | 3 | 0 | 66 | 2.6 | 10/25/65 | 10/35/47 | 0 | 13 | 0 | 1.2, 0.0 | 5.3, 0.8, 9.0 | 2.8/0.9 | 1/4 | - | 100 | 100 100 100 100 |
| v3-m-oil | 2 | 0 | 0 | 0 | 0 | 0/0 | 0 0 | 100 | 100 | 0 | 0 | 0 | 76 | 3.6 | 1/29/70 | 0/0/0 | 0 | 13 | 0 | 4.6, 0.0 | 0.0, 1.0, 5.0 | -5.0/5.7 | 14/1 | - | - | 97 98 100 100 |
| v3-m-oil | 3 | 0 | 0 | 73 | 0 | 13/11 | 0 0 0 | 100 | 51 | 49 | 0 | 0 | 73 | 3.3 | 1/25/74 | 0/0/0 | 0 | 13 | 0 | 5.7, 0.0 | 0.0, 1.3, 6.6 | -5.0/3.6 | 1/6 | - | - | 98 96 100 100 |
| v3-m-oil | 4 | 0 | 0 | 82 | 0 | 5/5 | 0 0 0 0 | 100 | 33 | 67 | 0 | 0 | 70 | 3.0 | 1/22/76 | 1/0/0 | 0 | 13 | 0 | 6.4, 0.0 | 0.2, 1.8, 8.8 | -5.0/4.1 | 1/6 | 0 | 100 | 98 97 100 100 |
| v3-m-oil | 5 | 0 | 0 | 86 | 0 | 3/3 | 0 0 0 0 0 | 100 | 25 | 75 | 0 | 0 | 68 | 2.8 | 1/20/79 | 0/0/0 | 0 | 13 | 0 | 6.9, 0.0 | 0.6, 2.3, 10.9 | -5.0/4.8 | 1/5 | 0 | 100 | 99 97 100 100 |
| v3-m-oil | 6 | 0 | 0 | 91 | 0 | 3/2 | 0 0 0 0 0 | 100 | 20 | 80 | 0 | 0 | 66 | 2.6 | 2/17/81 | 0/0/0 | 0 | 13 | 0 | 7.3, 0.0 | 1.2, 3.2, 12.1 | -5.0/5.3 | 1/5 | 0 | 100 | 98 98 100 100 |
| v3-m-oil | 8 | 0 | 0 | 94 | 0 | 1/1 | 0 0 0 0 0 | 100 | 14 | 86 | 0 | 0 | 64 | 2.4 | 2/12/87 | 0/0/0 | 0 | 13 | 0 | 7.9, 0.0 | 2.6, 4.8, 15.2 | -5.0/7.1 | 1/4 | 0 | 100 | 99 99 100 100 |

# v2

2,000 bot games per cell (`node table.mjs`). `clue` weighs alibis and hands; `blind` points at anybody. **All shared**: every human passenger knows what all the others saw, believes it, and they search and point together (`sharing.mjs`).

## v2 against the intents (2 / 3 / 4 / 6 / 8 humans)

| intent | v2 | |
| --- | --- | --- |
| clue beats blind by 20 points of right fingers | +32 / 36 / 37 / 36 / 32 | holds |
| puller away 40 to 60% | 38 / 44 / 42 / 42 / 41 | just missed with 2 |
| away 30 to 50%, all shared | 39 / 47 / 46 / 42 / 44 | holds |
| real choice in 80% of steps, every player | 94 to 99% of games | holds |
| nobody waits more than 2 steps | 96 to 99% | holds |
| round 60 to 120 s | mean 66 s | holds |
| somebody caught still wins the game | 0 to 2% (`baseline` 2 to 12%) | holds |
| getting away is the best result of the round | 100% (`baseline` 64 to 100%) | holds |

## Why the pilot caught 3 of 3

Read from the log: one puller had said on the call that they were alone in the coach; one was placed by their own words, and a watcher elsewhere ruled out the other coach; one was seen by a watcher. Sharing facts alone is not the reason: with all shared, `baseline` still lets 40 to 43% away. Watching, and pullers announcing where they are, seem to have done it (only three rounds). v2 removes the first. **No bot models the second**, nor a nervous voice.

## Changed on the way to v2

1. Oil for one step on the eater: 53% of the innocent are oily (59% with the puller), so a look clears about half. With plates handed over only inside a coach it was 13%, and the puller got away in 11 to 26%. With oil for 2 steps it is 75%, and looks say little (gap 9 with 8 humans).
2. Meeting in the door counts; else two people chasing each other swap coaches for ever.
3. The fine is 10: with 5, a caught puller still won 7% of the games with 2 or 3 humans.

## Still weak in v2

- **The best moment to pull hardly matters**: with 4 humans, 41 to 43% for nearly every timing tried. The exception is waiting until somebody has fed you: 47%, and 59% with 8 humans, above the target. 90% of pulls happen with two or more others near.
- **Standing at the chain is rarely worth it**: bots do it 0.8 times a round, and without it the results hardly change. It is there for people.
- **Being the puller pays less** than being a passenger with 2 to 8 humans (0.2 to 1.8 against 2.4 to 4.0 a round). It is a gamble of +15 or -10.
- **A careless puller** gets away in 19% with 8 humans.
- **Passing the lot** is not used by any bot; only its secrecy is tested.

## Mutants of v2

`v2-m-idle`: 58% of passenger steps have no choice. `v2-m-eye`: the puller gets away in 1 to 2%.

## Table: v2

| variant | humans | away %: clue, careful | clue, careless | blind, careful | away %, all shared | right fingers %: clue | blind | gap | nobody % | never pulled % | round s | pull in step | pulled alone/one/more % | away % alone/one/more | seen % | oily % | delivered, watches | vouches, looks, blames | chillar puller/passenger | one sensible action %: puller/passenger | winner was caught % | away is best of the round % | intents 1-4 met % |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| baseline | 2 | 40 | 42 | 78 | 40 | 48 | 14 | 34 | 18 | 0 | 70 | 4.0 | 8/19/72 | 35/47/39 | 14 | 61 | 5.8, 1.5 | 2.3, 3.4, 0.4 | 4.7/2.1 | 1/6 | 12 | 100 | 99 100 100 100 |
| baseline | 3 | 43 | 39 | 71 | 42 | 53 | 15 | 38 | 11 | 0 | 70 | 4.0 | 8/20/72 | 44/51/42 | 15 | 61 | 5.8, 1.6 | 2.2, 5.2, 0.4 | 4.7/2.5 | 1/6 | 12 | 65 | 99 100 100 100 |
| baseline | 4 | 43 | 37 | 72 | 43 | 52 | 14 | 37 | 12 | 0 | 70 | 4.0 | 8/21/71 | 39/49/42 | 15 | 61 | 5.8, 1.5 | 2.0, 6.9, 0.4 | 4.4/2.8 | 1/6 | 8 | 64 | 98 100 100 100 |
| baseline | 6 | 47 | 28 | 79 | 42 | 46 | 14 | 31 | 24 | 0 | 70 | 4.0 | 8/20/72 | 41/56/45 | 15 | 61 | 5.9, 1.6 | 1.6, 10.3, 0.4 | 4.4/3.4 | 1/6 | 4 | 65 | 97 99 100 100 |
| baseline | 8 | 54 | 23 | 79 | 42 | 37 | 14 | 23 | 39 | 0 | 70 | 4.0 | 9/20/71 | 52/64/52 | 15 | 61 | 5.8, 1.6 | 1.3, 13.7, 0.4 | 4.9/3.6 | 1/6 | 2 | 71 | 96 99 100 100 |
| v2 | 2 | 38 | 37 | 77 | 39 | 46 | 15 | 32 | 21 | 1 | 66 | 3.7 | 2/7/91 | 18/30/39 | 0 | 59 | 14.5, 0.8 | 2.3, 3.6, 0.0 | 0.2/2.4 | 2/5 | 1 | 100 | 99 99 100 98 |
| v2 | 3 | 44 | 40 | 72 | 47 | 50 | 14 | 36 | 12 | 1 | 66 | 3.6 | 2/7/91 | 23/35/46 | 0 | 59 | 14.4, 0.8 | 2.2, 5.2, 0.1 | 1.8/2.7 | 2/5 | 2 | 100 | 98 99 100 98 |
| v2 | 4 | 42 | 38 | 73 | 46 | 51 | 14 | 37 | 10 | 0 | 67 | 3.7 | 2/7/90 | 27/31/43 | 0 | 59 | 14.6, 0.8 | 2.0, 6.8, 0.1 | 1.0/3.0 | 2/5 | 1 | 100 | 97 99 100 99 |
| v2 | 6 | 42 | 28 | 80 | 42 | 50 | 14 | 36 | 15 | 1 | 66 | 3.7 | 2/8/90 | 14/34/43 | 0 | 59 | 14.5, 0.8 | 1.8, 9.6, 0.1 | 0.7/3.5 | 2/5 | 0 | 100 | 96 98 100 98 |
| v2 | 8 | 41 | 19 | 79 | 44 | 47 | 14 | 32 | 24 | 1 | 66 | 3.6 | 2/7/91 | 22/23/43 | 0 | 59 | 14.5, 0.8 | 1.6, 12.0, 0.1 | 0.2/4.0 | 2/5 | 1 | 100 | 94 96 100 98 |
| v2-m-idle | 2 | 40 | 43 | 78 | 39 | 46 | 14 | 32 | 6 | 0 | 72 | 4.2 | 21/37/43 | 33/38/45 | 0 | 59 | 0.0, 0.0 | 2.8, 3.3, 0.0 | -0.1/0.6 | 37/58 | 6 | 100 | 0 0 100 100 |
| v2-m-idle | 3 | 48 | 44 | 73 | 39 | 50 | 14 | 36 | 3 | 0 | 72 | 4.2 | 21/36/42 | 43/46/52 | 0 | 58 | 0.0, 0.0 | 2.6, 5.0, 0.0 | 1.8/0.9 | 37/58 | 4 | 100 | 0 0 100 100 |
| v2-m-idle | 4 | 46 | 42 | 73 | 42 | 50 | 14 | 35 | 4 | 0 | 72 | 4.2 | 21/37/42 | 43/44/48 | 0 | 59 | 0.0, 0.0 | 2.4, 6.7, 0.0 | 1.1/1.1 | 37/58 | 2 | 100 | 0 0 100 100 |
| v2-m-idle | 6 | 52 | 35 | 80 | 52 | 41 | 14 | 27 | 17 | 0 | 72 | 4.2 | 21/37/43 | 45/50/57 | 0 | 59 | 0.0, 0.0 | 1.9, 10.2, 0.1 | 2.2/1.3 | 37/58 | 1 | 100 | 0 0 100 100 |
| v2-m-idle | 8 | 60 | 28 | 79 | 58 | 31 | 14 | 17 | 37 | 0 | 71 | 4.1 | 21/37/43 | 49/56/68 | 0 | 59 | 0.0, 0.0 | 1.5, 13.6, 0.1 | 3.7/1.4 | 37/58 | 1 | 100 | 0 0 100 100 |
| v2-m-eye | 2 | 1 | 1 | 78 | 2 | 98 | 14 | 84 | 1 | 0 | 71 | 4.1 | 3/8/89 | 1/1/1 | 96 | 57 | 16.0, 6.7 | 1.2, 2.1, 7.0 | -9.7/3.2 | 2/11 | 0 | 100 | 91 98 100 100 |
| v2-m-eye | 3 | 2 | 1 | 73 | 2 | 98 | 14 | 85 | 1 | 0 | 71 | 4.1 | 3/8/89 | 1/1/2 | 96 | 56 | 16.0, 6.7 | 1.1, 3.1, 7.1 | -9.5/3.9 | 2/10 | 0 | 100 | 85 97 100 100 |
| v2-m-eye | 4 | 2 | 2 | 73 | 2 | 98 | 14 | 84 | 0 | 0 | 71 | 4.1 | 4/8/88 | 0/2/2 | 96 | 56 | 16.0, 6.7 | 1.0, 4.1, 7.1 | -9.6/4.5 | 2/10 | 0 | 100 | 81 96 100 100 |
| v2-m-eye | 6 | 1 | 1 | 79 | 2 | 98 | 14 | 84 | 0 | 0 | 71 | 4.1 | 3/9/88 | 0/1/1 | 96 | 56 | 16.1, 6.7 | 0.9, 5.8, 7.3 | -9.7/5.9 | 2/10 | 0 | 100 | 70 93 100 100 |
| v2-m-eye | 8 | 1 | 1 | 79 | 2 | 98 | 14 | 84 | 1 | 0 | 71 | 4.1 | 3/9/88 | 0/1/2 | 96 | 56 | 16.1, 6.7 | 0.7, 7.4, 7.4 | -9.6/7.2 | 2/10 | 0 | 100 | 63 90 100 100 |

# The first sweep (`baseline` and its variants)

## Against the intents (`baseline`, 2 / 3 / 4 / 6 / 8 humans)

| intent | result | |
| --- | --- | --- |
| clue beats blind by 20 points of right fingers | +34 / 38 / 37 / 31 / 23 | holds |
| puller away 40 to 60% | 40 / 43 / 43 / 47 / 54 | holds, at the edge with 2 |
| real choice in 80% of steps, every player | 96 to 99% of games | holds |
| nobody waits more than 2 steps | 99 to 100% | holds |
| round 60 to 120 s | always; mean 70 s | holds |

"Real choice" is my own count of sensible actions. A lone human: 44% away, gap only 4.

## Changed because of the sweeps

1. **Oily hands said nothing.** At first one delivery meant oily for the round: about 90% were. Now oil lasts 2 steps and plates go at least 2 coaches away: 61%.
2. **The exact coach told too much.** With it the puller gets away in 11 to 20% (`exact-guard`). Now only the half is told.
3. **Always 8 travellers and 5 coaches**: evens out small and large groups.
4. **Wrong finger 2, not 3.** With 3, up to half the fingers stayed down.
5. **Simulated passengers do not search or point** while a human passenger plays.

## Do the parts matter?

- **Both clues are needed.** Right fingers at 4 humans: both 51%, hands only 32%, alibis only 28%, blind 15%.
- **Watching the chain** matters: without it (`no-watch`) the gap falls by 8 to 10 points.
- **Lying hardly pays**: a puller who vouches at random gets away in 30% with 4 humans, 3% with 8.

## Still weak

- **When to pull** hardly matters with 2 to 4 humans (38 to 47% for all 12 timings tried). With 8, waiting for the last step gives 65%, above the target.
- **With 8 humans** 39% of clue-users point at nobody.
- Bots do not talk. Sharing all true alibis changes little (8 humans: 53 to 50%).

## Mutants

`m-no-errand`: 58% of passenger steps have no choice. `m-red-hands`: away 19% with 2 humans, 0% with 8. `m-fog`: clues worth 2 to 6 points. `m-free-finger`: only "nobody" disappears, so it is subtle.

## Table

| variant | humans | away %: clue, careful | clue, careless | blind, careful | right fingers %: clue | blind | gap | nobody % | never pulled % | round s | pull in step | pulled alone/one/more % | away % alone/one/more | seen % | oily % | delivered, watches | vouches, looks, blames | chillar puller/passenger | one sensible action %: puller/passenger | intents 1-4 met % |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| baseline | 1 | 44 | 46 | 57 | 81 | 77 | 4 | 13 | 0 | 70 | 4.0 | 8/19/72 | 38/48/44 | 15 | 61 | 5.8, 1.6 | 2.0, 5.7, 0.4 | 5.2/3.3 | 1/6 | 100 100 100 100 |
| baseline | 2 | 40 | 42 | 78 | 48 | 14 | 34 | 18 | 0 | 70 | 4.0 | 8/19/72 | 35/47/39 | 14 | 61 | 5.8, 1.5 | 2.3, 3.4, 0.4 | 4.7/2.1 | 1/6 | 99 100 100 100 |
| baseline | 3 | 43 | 39 | 71 | 53 | 15 | 38 | 11 | 0 | 70 | 4.0 | 8/20/72 | 44/51/42 | 15 | 61 | 5.8, 1.6 | 2.2, 5.2, 0.4 | 4.7/2.5 | 1/6 | 99 100 100 100 |
| baseline | 4 | 43 | 37 | 72 | 52 | 14 | 37 | 12 | 0 | 70 | 4.0 | 8/21/71 | 39/49/42 | 15 | 61 | 5.8, 1.5 | 2.0, 6.9, 0.4 | 4.4/2.8 | 1/6 | 98 100 100 100 |
| baseline | 6 | 47 | 28 | 79 | 46 | 14 | 31 | 24 | 0 | 70 | 4.0 | 8/20/72 | 41/56/45 | 15 | 61 | 5.9, 1.6 | 1.6, 10.3, 0.4 | 4.4/3.4 | 1/6 | 97 99 100 100 |
| baseline | 8 | 54 | 23 | 79 | 37 | 14 | 23 | 39 | 0 | 70 | 4.0 | 9/20/71 | 52/64/52 | 15 | 61 | 5.8, 1.6 | 1.3, 13.7, 0.4 | 4.9/3.6 | 1/6 | 96 99 100 100 |
| no-watch | 1 | 52 | 55 | 57 | 78 | 77 | 2 | 15 | 0 | 68 | 3.8 | 7/19/74 | 38/46/55 | 0 | 62 | 5.7, 0.0 | 2.0, 5.9, 0.0 | 5.9/3.2 | 1/5 | 100 100 100 100 |
| no-watch | 2 | 48 | 49 | 78 | 38 | 15 | 24 | 22 | 0 | 68 | 3.8 | 8/19/73 | 34/45/51 | 0 | 62 | 5.7, 0.0 | 2.3, 3.5, 0.0 | 5.5/2.0 | 2/5 | 99 100 100 100 |
| no-watch | 3 | 51 | 46 | 73 | 44 | 14 | 30 | 14 | 0 | 68 | 3.8 | 8/19/73 | 44/52/51 | 0 | 62 | 5.7, 0.0 | 2.1, 5.3, 0.0 | 5.4/2.3 | 1/5 | 99 100 100 100 |
| no-watch | 4 | 50 | 43 | 72 | 43 | 15 | 28 | 14 | 0 | 68 | 3.8 | 7/19/74 | 41/50/51 | 0 | 62 | 5.7, 0.0 | 1.9, 7.1, 0.0 | 5.1/2.6 | 1/5 | 98 100 100 100 |
| no-watch | 6 | 54 | 35 | 78 | 36 | 14 | 22 | 27 | 0 | 68 | 3.8 | 8/19/74 | 41/55/56 | 0 | 62 | 5.7, 0.0 | 1.6, 10.6, 0.0 | 5.1/3.0 | 1/5 | 97 100 100 100 |
| no-watch | 8 | 64 | 28 | 79 | 27 | 14 | 13 | 46 | 0 | 69 | 3.9 | 8/19/73 | 48/67/65 | 0 | 62 | 5.7, 0.0 | 1.2, 14.1, 0.0 | 5.8/3.1 | 2/5 | 95 99 100 100 |
| exact-guard | 1 | 22 | 22 | 57 | 93 | 81 | 12 | 2 | 0 | 70 | 4.0 | 8/19/72 | 20/2/28 | 15 | 61 | 5.8, 1.6 | 3.7, 4.3, 1.6 | 3.0/3.5 | 1/6 | 100 100 100 100 |
| exact-guard | 2 | 14 | 14 | 78 | 76 | 14 | 62 | 4 | 0 | 70 | 4.0 | 9/19/72 | 19/1/17 | 15 | 61 | 5.8, 1.6 | 4.2, 2.9, 1.2 | 2.0/2.4 | 1/6 | 99 100 100 100 |
| exact-guard | 3 | 20 | 18 | 71 | 79 | 15 | 64 | 2 | 0 | 70 | 4.0 | 8/19/72 | 24/8/23 | 15 | 61 | 5.8, 1.6 | 3.9, 4.2, 1.3 | 2.4/3.0 | 1/6 | 99 100 100 100 |
| exact-guard | 4 | 17 | 15 | 73 | 81 | 14 | 67 | 2 | 0 | 70 | 4.0 | 8/20/72 | 25/6/19 | 15 | 61 | 5.8, 1.6 | 3.6, 5.5, 1.5 | 1.8/3.6 | 1/6 | 98 100 100 100 |
| exact-guard | 6 | 14 | 9 | 79 | 81 | 14 | 67 | 5 | 0 | 70 | 4.0 | 8/20/72 | 28/4/15 | 15 | 61 | 5.8, 1.6 | 3.0, 8.1, 1.6 | 1.1/4.7 | 1/6 | 96 100 100 100 |
| exact-guard | 8 | 11 | 6 | 79 | 81 | 14 | 66 | 10 | 0 | 70 | 4.0 | 9/20/71 | 38/1/10 | 15 | 61 | 5.8, 1.6 | 2.3, 10.7, 1.7 | 0.5/5.8 | 1/6 | 96 99 100 100 |
| m-no-errand | 1 | 50 | 52 | 57 | 82 | 80 | 3 | 9 | 0 | 71 | 4.1 | 20/38/42 | 40/47/57 | 0 | 61 | 0.0, 0.0 | 2.4, 5.7, 0.0 | 4.3/1.9 | 37/57 | 0 0 100 100 |
| m-no-errand | 2 | 43 | 46 | 78 | 43 | 14 | 29 | 16 | 0 | 72 | 4.2 | 21/37/43 | 35/42/48 | 0 | 61 | 0.0, 0.0 | 2.8, 3.3, 0.0 | 3.5/0.6 | 37/58 | 0 0 100 100 |
| m-no-errand | 3 | 49 | 45 | 73 | 48 | 14 | 34 | 9 | 0 | 72 | 4.2 | 21/36/42 | 44/46/54 | 0 | 61 | 0.0, 0.0 | 2.6, 5.0, 0.0 | 3.8/1.0 | 37/58 | 0 0 100 100 |
| m-no-errand | 4 | 47 | 42 | 73 | 47 | 14 | 33 | 11 | 0 | 72 | 4.2 | 21/37/42 | 43/45/50 | 0 | 61 | 0.0, 0.0 | 2.4, 6.8, 0.0 | 3.4/1.3 | 37/58 | 0 0 100 100 |
| m-no-errand | 6 | 54 | 37 | 79 | 37 | 14 | 23 | 26 | 0 | 72 | 4.2 | 21/37/43 | 46/52/60 | 0 | 61 | 0.0, 0.0 | 1.9, 10.2, 0.0 | 3.7/1.6 | 37/58 | 0 0 100 100 |
| m-no-errand | 8 | 63 | 29 | 79 | 28 | 14 | 14 | 44 | 0 | 71 | 4.1 | 21/37/43 | 54/61/68 | 0 | 60 | 0.0, 0.0 | 1.5, 13.6, 0.0 | 4.3/1.7 | 37/58 | 0 0 100 100 |
| m-red-hands | 1 | 31 | 31 | 57 | 90 | 81 | 9 | 7 | 0 | 70 | 4.0 | 8/19/72 | 23/30/32 | 15 | 13 | 5.8, 1.6 | 1.9, 4.2, 2.4 | 3.8/3.5 | 1/6 | 100 100 100 100 |
| m-red-hands | 2 | 19 | 19 | 78 | 75 | 14 | 60 | 15 | 0 | 70 | 4.0 | 9/19/72 | 17/17/20 | 14 | 13 | 5.8, 1.6 | 2.2, 3.0, 1.7 | 2.6/2.4 | 1/6 | 99 100 100 100 |
| m-red-hands | 3 | 11 | 11 | 71 | 86 | 15 | 71 | 4 | 0 | 70 | 4.0 | 8/20/72 | 10/11/12 | 15 | 13 | 5.8, 1.6 | 2.0, 4.3, 2.2 | 1.5/3.1 | 1/6 | 99 100 100 100 |
| m-red-hands | 4 | 6 | 6 | 73 | 92 | 14 | 78 | 1 | 0 | 70 | 4.0 | 8/20/71 | 4/5/6 | 14 | 13 | 5.8, 1.5 | 1.9, 5.6, 2.8 | 0.7/3.8 | 1/6 | 98 100 100 100 |
| m-red-hands | 6 | 2 | 1 | 80 | 98 | 14 | 84 | 0 | 0 | 70 | 4.0 | 9/20/71 | 1/2/2 | 15 | 13 | 5.9, 1.6 | 1.5, 7.6, 3.8 | -0.1/5.3 | 1/6 | 97 99 100 100 |
| m-red-hands | 8 | 0 | 0 | 79 | 100 | 14 | 86 | 0 | 0 | 70 | 4.0 | 8/20/72 | 0/0/1 | 14 | 13 | 5.8, 1.6 | 1.2, 9.4, 4.6 | -0.5/6.7 | 1/6 | 96 99 100 100 |
| m-fog | 1 | 81 | 81 | 83 | 21 | 21 | 0 | 12 | 0 | 70 | 4.0 | 8/20/72 | 82/84/80 | 15 | 61 | 5.8, 1.6 | 2.8, 5.5, 0.5 | 8.9/2.0 | 1/6 | 100 100 100 100 |
| m-fog | 2 | 74 | 71 | 78 | 20 | 14 | 6 | 15 | 0 | 70 | 4.0 | 8/20/72 | 65/81/74 | 14 | 61 | 5.9, 1.5 | 3.3, 3.4, 0.4 | 8.1/1.8 | 1/6 | 99 100 100 100 |
| m-fog | 3 | 79 | 72 | 71 | 20 | 15 | 5 | 9 | 0 | 70 | 4.0 | 9/19/72 | 76/83/78 | 15 | 61 | 5.8, 1.6 | 3.0, 5.0, 0.4 | 8.2/1.9 | 1/6 | 99 100 100 100 |
| m-fog | 4 | 80 | 73 | 73 | 19 | 14 | 5 | 6 | 0 | 70 | 4.0 | 9/20/71 | 77/84/79 | 15 | 61 | 5.8, 1.6 | 2.8, 6.7, 0.5 | 8.1/2.1 | 1/6 | 98 100 100 100 |
| m-fog | 6 | 82 | 76 | 80 | 18 | 14 | 4 | 5 | 0 | 70 | 4.0 | 8/20/72 | 78/84/81 | 15 | 61 | 5.8, 1.6 | 2.1, 10.0, 0.5 | 7.9/2.4 | 1/6 | 97 100 100 100 |
| m-fog | 8 | 83 | 76 | 79 | 16 | 14 | 2 | 9 | 0 | 70 | 4.0 | 9/21/71 | 81/83/83 | 14 | 61 | 5.8, 1.6 | 1.6, 13.2, 0.6 | 7.7/2.6 | 1/6 | 95 99 100 100 |
| m-free-finger | 1 | 38 | 40 | 57 | 87 | 81 | 6 | 0 | 0 | 70 | 4.0 | 8/19/72 | 34/43/38 | 15 | 61 | 5.8, 1.6 | 2.0, 5.7, 0.4 | 5.3/3.3 | 1/6 | 100 100 100 100 |
| m-free-finger | 2 | 34 | 36 | 78 | 53 | 14 | 39 | 0 | 0 | 70 | 4.0 | 8/19/72 | 30/41/32 | 14 | 61 | 5.8, 1.5 | 2.3, 3.4, 0.4 | 4.8/2.1 | 1/6 | 99 100 100 100 |
| m-free-finger | 3 | 42 | 39 | 71 | 56 | 15 | 41 | 0 | 0 | 70 | 4.0 | 8/20/72 | 43/50/39 | 15 | 61 | 5.8, 1.6 | 2.2, 5.2, 0.4 | 5.6/2.4 | 1/6 | 99 100 100 100 |
| m-free-finger | 4 | 42 | 37 | 72 | 55 | 14 | 41 | 0 | 0 | 70 | 4.0 | 8/21/71 | 38/48/41 | 15 | 61 | 5.8, 1.5 | 2.0, 6.9, 0.4 | 5.7/2.7 | 1/6 | 98 100 100 100 |
| m-free-finger | 6 | 43 | 28 | 79 | 52 | 14 | 37 | 0 | 0 | 70 | 4.0 | 8/20/72 | 39/51/41 | 15 | 61 | 5.9, 1.6 | 1.6, 10.3, 0.4 | 5.8/3.4 | 1/6 | 97 99 100 100 |
| m-free-finger | 8 | 47 | 24 | 79 | 47 | 14 | 33 | 0 | 0 | 70 | 4.0 | 9/20/71 | 43/54/45 | 15 | 61 | 5.8, 1.6 | 1.3, 13.7, 0.4 | 6.1/3.8 | 1/6 | 96 99 100 100 |
