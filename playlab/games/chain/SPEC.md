# Chain pulling: spec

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
