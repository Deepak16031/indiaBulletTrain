# Chain pulling: spec

## v6, final: the whole game

**To learn:** "Eat with people. One friend stops the train. Shout until you know who."

**Train.** 8 travellers; sims fill up. 3 coaches in a row. All start in two neighbouring ones, the left two, 4 in each: up to 3 friends together, more friends in two halves. Rounds: friends + 1, at most 5 (alone: 3).

**Puller.** Each round one friend, drawn secretly, never a sim. Each time somebody has pulled, their lot is halved. The same one can pull twice running. Before the first step the puller may pass the role on, once a game. Alone, you pull in round 2 only.

**Ride, at most 3 steps of 10 s.** Do one:
- **Share a plate** with anybody in your coach; it always works. The giver gets +2 for a friend new this round, else +1.
- **Walk** next door, after the plates.
- **Pull** (puller, from step 1), with or without sharing a plate. Nobody walks in that step.

No pull: +2 for all others.

**Stop, at most 4 steps.** People in that coach learn it was there; the others, that it was not theirs. Everybody sees who was with them. Who shared a plate just then reads: "Eating together proves nothing: a puller can pull with one hand." Talk, press "innocent!" or "it was this person!" (lies allowed), or **point**: secret and final. When all have pointed, it ends. Step 4: point, or point at nobody.

**Caught** = more fingers than anybody else; a tie escapes.

| | points |
| --- | --- |
| right finger | +5 |
| wrong finger | -2 |
| wrongly pointed at (once a round) | +2, a chai |
| got away | +15 |
| caught | -5, and the round's points are lost |

**Result.** Who it was, the fingers, every player's points with causes. Who is caught picks one of three silly announcements for the next departure.

**Sims** never talk in the stop. They point only with 2 friends, or when you play alone and pull.

**Screens:** at most 12 lines. About who it can be, only: "Anybody can be the puller, also twice."

## History

| version | what the pilots of the one before showed |
| --- | --- |
| v1 (`baseline`) | the first idea: errands, a watcher, oily hands |
| v2 | one watcher settled the round: pullers caught 3 of 3, "talking could not save it". So: guards block the chain, nobody sees the hand |
| v3 | a simulated puller is no fun: "you can't shout at a bot". So: friends pull, a short ride about people |
| v4 | "each friend pulls once" turns the end into counting: "the screen told us who". So: a fresh draw, the truth after every round |
| v5 | hands told nothing: "everybody was oily every single time". So: no hands; one plate per coach as a true alibi |
| v6 | proof kills the argument: "one name left and nobody to read", and the plate was a tapping race. So: v4 without hands, a plate proves nothing |

*Lab only.* Pairs: `p-v6-v4`, `p-v4-v6`. The older specs follow.

## v5 (after the fourth pilot)

**To learn:** "One friend stops the train. Who was eating did not do it. Find out who did."

**Train.** 8 travellers; sims fill up. 2 coaches. Up to 4 friends start in one coach, any others in the other; sims fill the first coach to 5. 5 rounds (2 friends: 4, alone: 3).

**Puller.** Each round one friend, drawn secretly, never a sim. Nobody twice running, except among 3 friends. Whoever has pulled has a smaller lot: 2/3 (3 friends), 1/2 (4), 1/4 (more). Before the ride the puller may pass the role on, once a game. Alone, you pull in round 2 only.

**Ride, at most 5 steps of 10 s.** Do one:
- **Share the plate** with somebody in your coach. One plate per coach and step; the first hand gets it. +1 each. Sims always reach. All in the coach see who ate.
- **Walk** next door, after the plates.
- **Pull** (puller, from step 2). Impossible while giving or taking a plate: only the puller is told. Otherwise the train stops and nobody walks.

No pull in 5 steps: +2 for all others.

**Stop, at most 4 steps.** All learn the coach. You see who was in yours and who ate there (innocent). Talk, press "innocent!" or "it was this person!" (lies allowed), or **point**: secret and final. When all have pointed, it ends. In the 4th step: point, or point at nobody.

**Caught** = more fingers than anybody else; a tie escapes.

| | points |
| --- | --- |
| right finger | +5 |
| wrong finger | -2 |
| wrongly pointed at (once) | +2, a chai |
| got away | +15 |
| caught | -5, and the round's points are lost |

**Result.** Who it was, fingers, every player's points with causes. Who is caught picks one of three silly announcements for the next departure.

**Sims** never talk in the stop. They point only with 2 friends, or when you play alone and pull.

Alone in a coach, you are warned: "nobody can vouch for you".

*Lab only.* Mutants: `v5-m-idle` (boring: only waiting), `v5-m-plates` (unfair: any number of plates, so only the puller has no alibi). Pairs, in both orders: `p-v5-v4`, `p-v5-idle`, `p-v5-plates`. The older versions below are history.

## v4 (after the third pilot): what differs from v3

**To learn:** "Eat with people. One friend stops the train. Shout until you know who. Then you are told."

1. **Anybody can be the puller, every round.** A human, drawn afresh among all humans; the lot is halved for whoever has pulled. As many rounds as humans, at most 5 (alone: 3, you pull in the second). Before the ride the puller may pass the lot on, once a game, secretly.
2. **The truth after every round**, caught or away, with all points.
3. **No screen narrows it down.** Never a name in a sentence about the puller, and nothing about who had a turn. (Tested on every passenger's screen.)
4. **A plate always works.** Offer one to anybody in your coach: both eat, both have oily hands until the stop, and the other one is told who it was. +2 for the giver, +1 with the same friend again or with a sim. Several plates at once are fine. Plates come before walking and before the pull, so hands always agree with the screens.
5. **At the stop** the screen says what you were doing at that moment. Who was busy with somebody else, or with the chain, was handed a plate without seeing by whom.
6. **Three coaches**, no halves. All start in the first two, no friend without another one. In the coach of the pull all are told it was there, the others that it was not theirs.
7. **The first screen** is three plain sentences. Plates, hands and the chain are explained when they matter.

Two humans: the other one is always the puller, so the sims judge. The rest is as in v3: at most 4 ride steps, pull from step 2, 3 steps to talk, one look each, caught only with more fingers than anybody else (-5 and the round's points), away +15.

**Mutants.** `v4-m-idle` (boring): only waiting on the ride. `v4-m-oil` (unfair): eating leaves no oil.
**Pairs.** `p-v4-v3`, `p-v4-idle`, `p-v4-oil` and the reverse orders. Next to a round of v3 the turns are v3's: two different pullers.

## v3 (after the second pilot)

**To learn:** "Share plates with people. One of your friends pulls the chain. Shout until you know who."

**Turns.** Every human pulls exactly once, in a secret random order; no sim ever does. As many rounds as humans, at most 5 (6 to 8 humans: 5 of them are drawn). Alone: you pull in round 2 of 3. Before the ride the puller may swap turns with a later one, once a game; only the two of them know.

**Ride, at most 4 steps of 10 s.** 8 travellers, 4 coaches, always the same row (front half 2, rear half 2). Each step choose one:
- **share a plate** with one person in your coach. A friend must pick you too: +2 each, the same friend again +1. A sim always says yes: +1. Who eats has oily hands until the stop, and everybody in the coach sees it;
- **walk** next door (the screen says how many friends and sims are there);
- **look out of the window**: no plate, clean hands.

**Pull.** From step 2, where the puller stands, instead of their choice. Nobody walks or eats in that step.
- In that coach all are told: "The chain HERE was pulled", and who was there.
- The others are told the half, and that it was not their coach.
- Two friends who had just picked each other know that it was neither of them.

**Stop, 3 steps.** Talk. One button per step: look at one person's hands (once per stop, all see the answer), "this person was with me: innocent", "it was this person". Clean = innocent.

**Pointing, 1 step.** Caught only with more fingers than anybody else. Right +5, wrong -2 (that person gets a chai, one at most). Got away: +15. Caught: the points of the round are lost, and 5 more; the puller picks an announcement.

**Secret.** Who got away, and the points of that round, are told at the end of the game. Otherwise the last rounds could be solved by counting who has had a turn.

**Sims** share, walk and can be blamed, but say nothing. They point only when the friends can count who it is (two humans, or everybody else already caught): then the friends must convince them.

**Mutants.** `v3-m-idle` (boring): on the ride there is only waiting. `v3-m-oil` (unfair): eating leaves no oil, so one look settles it.
**Pairs.** `p-v3-v2`, `p-v3-idle`, `p-v3-oil` and the reverse orders: 2 rounds with two different human pullers.

## v2 (after the pilot): what differs from the first rules

**One new sentence to learn:** "Your pakoras are for a person: catch them." The rest is less to know, or on the screen.

1. **Plates are for people.** Your plate is for one named traveller; the screen says which coach they are in now. Meet them (same coach, or walking towards each other): +1 for you, a new plate, and **their** hands are oily for the next step. Yours stay clean. So every step is a guess where they will go, and whom to be seen with.
2. **Standing at the chain** replaces watching. It blocks the chain in your coach in the *next* step. Everybody in the coach sees you there, the puller too, who can wait or walk on. Nobody ever sees the hand.
3. **Being caught costs the round.** The puller loses the chillar of this round and pays 10. Getting away pays 15, more than anybody else can earn in a round. A wrongly blamed person gets one chai, however many fingers.
4. **Passing the lot.** Before the ride, once a game, the puller may pass the lot on. A new draw picks somebody else; only those two are told, and the first does not learn who.
5. **Screens.** Countdown to the first step in which chains work; the row of coaches with names where you are and numbers next door; "a friend, or a simulated passenger"; who came, left and walked with you; at the stop your ride in two lines; clean hands listed as innocent, oily ones as "proves nothing alone"; for the puller whether the chain can be pulled now.

**Mutants of v2.** `v2-m-idle` (boring): no plates and no chain duty, all sit until the stop. `v2-m-eye` (unfair): a watcher in any coach sees the hand.
**Pairs.** `p-v2-base`, `p-v2-idle`, `p-v2-eye` and the reverse orders: 2 rounds, one per rule set, a new draw for each. `tags.rules` names the rule set in the log, never on a screen.

## The first rules (`baseline`)

**One line each.** Passenger: "Carry pakoras, remember who is with you; when the train stops, find who did it." Chain puller: "Stop the train for a samosa, then look innocent."

**Setting.** Always 8 travellers (simulated passengers fill up), 5 coaches in a row: front half (3), rear half (2). 3 rounds. One step = 10 s.

**Roles.** Each round one traveller is secretly the chain puller, drawn by lot. A human's lot counts 2, a sim's 1; it is halved after each turn, so nobody can count on it. A lone human takes turns with the sims.

**Ride, at most 6 steps.** Each step: walk to the next coach, stay, or watch the chain in this coach. Everybody has a plate of pakoras for a coach at least 2 away: arriving there pays +2, brings a new plate, and leaves your hands **oily** for 2 steps. You see who is in your coach, and how many are next door.
From step 3 the puller can pull the chain where they stand. The train stops for everybody; all are told only **which half** the chain is in. Nobody notices the hand, except who watched the chain in that coach in that very step. If nobody pulls in 6 steps, the puller chickened out: the others get +2 each.

**Stop, 2 steps.** All gather at the chai stall. Each step everybody does one thing, seen by all:
- *vouch*: "X was with me, far from the chain" (may be a lie);
- *blame*: "It was X!" (may be a lie);
- *look at X's hands*: oily or clean, always true. The chain is oily, so the puller's hands always are;
- or keep quiet.

**Pointing, 1 step.** All secretly point at one person, or at nobody. The puller is **caught** if nobody else got more fingers (at least one is needed). Right finger +5. Wrong finger: you buy that person a chai, -2 for you, +2 for them. Sims look and point only when no human passenger plays; else they only vouch or blame.

**End.** The truth is always told. Got away: +10 for the puller. Caught: the puller picks one of three silly announcements for the whole train, and for the first 2 steps of the next round a loudspeaker tells everybody which coach they are in. They play on (30 s in all).

**Order within a step.** Watch, pull, walk, deliver. When somebody pulls, nobody walks in that step.

**Why it should work.** Everybody knows a little: who was with them. Company far from the chain is an alibi, oily hands are a hint, clean hands are proof. Pakoras pay, but cost you clean hands.

**Alternatives.** `no-watch`: no watching. `exact-guard`: the exact coach is told.
**Mutants.** `m-no-errand` (boring): all sit until the stop, pakoras are passed round. `m-red-hands` (unfair): pakoras leave no oil. `m-fog` (confusing): the named half and the looks are random, and nobody is told. `m-free-finger` (subtle): a wrong finger costs nothing.

## Pilots of v6 (26 December 2026) and what to change when it is built
Four games with eight AI personas (two of `v6`, one `p-v6-v4`, one `p-v4-v6`; logs in `pilot-runs/`, the four newest). 16 of 16 would play again, 15 of 16 would tell a friend, fun 3.7 to 4.0, pullers away in 4 of the 12 rounds played under v6. Back to back, 7 of 8 preferred whichever round came second, so these games do not tell v6 from v4. This is what AI players said; no person has played.

What every version kept failing at, and what to do about it in the 3D train:
- **The passenger's ride.** "I just press share on whoever is new, there's nothing to decide." Players named it in every one of the six rounds of pilots (15 games). In 3D, walking and seeing who is where is itself the activity: keep the ride to 20 to 30 seconds and drop plate points if nobody misses them.
- **Points nobody follows.** "Who gets chai and minus and plus, I did not follow." Build it with three numbers only: a right finger +5, a wrong finger -2, a puller who gets away +15.
- **The puller's seat is the game.** In every back-to-back game people preferred the round in which they pulled; "I never got to be the puller" is the commonest complaint after the ride. Play as many rounds as there are people plus one, and show nobody's turn count.
- **The penalty should be seen.** "Only an announcement, I wanted costumes or something stupid." Give a caught puller a silly hat for the next round.
- **Passing the lot** was used by the one persona who hates lying and puzzled two others. Keep it, as one plain button on the puller's first screen: "Not me, please".
