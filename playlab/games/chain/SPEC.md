# Chain pulling: spec

## v3 (after the second pilot): the whole game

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
