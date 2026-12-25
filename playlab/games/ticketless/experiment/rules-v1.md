# Ticketless v1: merged rules, in the lab's abstraction

One step = 10 s of game time. One round = step 0 to step 9 (100 s) at most. A game in the lab = `rounds` rounds (default 2); the TT cap passes to the next human each round.

## People and space
- Humans: 1 to 8. One human is the TT each round (boarding order). The others are riders. If there is only 1 human: round 1 they ride and a simulated TT hunts; round 2 they are the TT.
- Simulated riders (named, e.g. "Chintu", "Pinky Aunty", "Bunty", "Mrs Batliwala"; marked "(sim)" on every screen) fill the riders up to 4. They play by a simple bot inside the rules.
- Open coaches: 3 when riders <= 4, else 5 (param `coaches`). A row of positions 0..K-1. Everybody starts in the middle coach. Coach names from: Games room, Adda, Dining car, Stage, Window seats.
- W.T. ("without ticket") among the riders, dealt at random each round: 2 with 4 or 5 riders, 3 with 6 or 7 (param `wt`). The other riders are Pakka (have a ticket). Sims can be W.T.
- TT checks: W + 1 (param `checks`).

## What a step is, in this order
1. Everybody chooses one action (below).
2. Checks resolve on positions at the START of the step.
3. Pass, tip, stamp, block resolve (start positions).
4. Movement.
5. Hiccups happen at the position AFTER movement: real ones that are due, and fakes.
6. Everybody gets their new screen.

## Actions
Riders (W.T. and Pakka look the same to the TT):
- `left` / `right`: walk one coach. `stay`.
- `stamp`: stay and stamp your card at this coach's machine (+2 chillar). Not in the same coach as your previous stamp. Everybody in the coach hears THUNK and sees who; the TT's train plan flashes that coach, wherever the TT is.
- A W.T. who has stamps from 2 different coaches (param `stampsToSafe`, 0 = off) has "earned a ticket": becomes Pakka at once, banner for that rider "Bach gaye!", +10.
- `bolt-left` / `bolt-right`: once a round. Move one coach and cannot be caught this step. Everybody who was in the coach sees "X bolted!".
- `pass <name>` (Pakka only; target in your coach at step start): give your ticket. If the target is W.T., they become Pakka and you become W.T. (your first hiccup comes 2 steps later). If the TT checks the target in this same step, the target shows a valid ticket. Nobody but you two is told. If the target already has a ticket nothing changes and you are told so.
- `tip <name>`: once a round, about any rider. The TT's next screen says "A tip from the <coach>: somebody points at <name>". If <name> is W.T. and is caught within the next 2 steps: +5 ("samosa"). All tips are shown with names when the round ends.
- Modifier on any action for a Pakka: `hic=1` = also fake a hiccup this step.
- W.T. hiccup by themselves every 2 steps (param `hicEvery`); first one at step 1 or 2 (random). Their screen always says whether the next step has a hiccup. A hiccup is a sound and a jump: everybody in the same coach (after movement) sees who; people in the two neighbouring coaches only read "a hiccup next door, in the <coach>".
TT:
- `left` / `right` / `stay`.
- `check <name>`: a rider in the TT's coach at step start. Not in step 0. Costs one check.
  - W.T., did not bolt, no ticket passed to them this step: CAUGHT. TT +10. Banner for all.
  - Pakka (or saved by a pass): "Valid ticket. Happy journey." TT -3 and may not check in the next step (param `wrongFreeze`).
  - Target bolted: the check is not used up; TT sees them run.
Caught rider:
- Next step: must choose one of 3 excuses (drawn from the list); it is shown to everybody on the train with their name.
- After that they are the "chai helper": `left`, `right`, `stay`, `stamp`, `block-left` / `block-right` (the TT cannot go through that door of your coach this step; not twice in a row).

## What each one sees (screens are text; show only this)
- Everybody: round and seconds left; own role in one line of at most 12 words; own coach and who is in it by name (the TT is marked); what happened in the coach last step (hiccups by whom, stamps, bolts, a check and its result); whether the TT is in a neighbouring coach ("you see the cap through the door"); hiccups next door; everything anybody said last step (one voice channel: the TT hears the riders and they hear the TT); banners (caught, excuse).
- Riders also: own chillar and stamps; W.T.: "hiccup next step: yes/no"; W.T. and Pakka see a sweat drop on the W.T. who are in their coach (so they know whom a ticket would save). Riders do NOT see where the TT is unless in the same or a neighbouring coach.
- TT: checks left; flashes on the plan (coaches where a stamp was made last step); tips; how many riders are in each neighbouring coach (no names). The TT never sees sweat drops.
- A hint line appears the first time an action becomes possible (at most 12 words), e.g. first time a W.T. is in a Pakka's coach: "Pass = give them your ticket. Then YOU hiccup."

## End of a round
- When no W.T. is left uncaught and unsafe; or when the TT has no checks left (after the step); or after step 9.
- Then one summary screen for all: who was W.T., who was caught / safe / survived (+10 for surviving), passes ("HERO" +10 if the person you passed to was being checked that step or survived), tips with names ("Informer" if it led to a catch, "Decoy" if it pointed at a Pakka), all excuses, chillar of the round. Pakka: +5 if no W.T. was caught.
- Next round starts at once with the next TT.

## Variants (parameters only)
Candidates:
- `base`: as above.
- `forehead`: nobody is told their own ticket; riders see the ticket state (ticket / no ticket) over every other rider in their coach; the TT sees none; no hiccups at all; no pass. Role line: "Do you have a ticket? Only the others can see."
- `no-pass`: base without `pass`.
- `strangers`: base, but no free speech: `say` may only be one of "Not me!", "That one!", "Help!", "Phew!", "TT aa gaya!" (anything else is dropped and the player is told so).
Mutants (worse on purpose; names never shown to players):
- `m-sitout`: a caught rider has only `stay` until the round ends, and a round always runs all 10 steps.
- `m-blind-tt`: the TT sees and hears no hiccups, gets no plan flashes and no tips.
- `m-big-train`: 8 coaches, everybody starts at a random coach.
- `m-xray`: the TT's screen marks every W.T. (bots only).

## Content
Excuses (12): "Ticket chai mein gir gaya. It fell in the chai!", "My ticket is in the other pant.", "Mummy has the ticket. Mummy is at home.", "I am only here to drop my friend.", "Phone is at 1%. Ticket is at 0%.", "This is not the platform?", "I was asleep when I boarded.", "The ticket is waitlisted. So am I, emotionally.", "A goat ate it. A very fast goat.", "Sir, you checked me yesterday!", "I am the window seat's cousin.", "Bas next station, sir. Just one stop!"
TT lines shown with results: "Ticket dikhaiye! Ticket, please!", "Very nice story. Now the ticket.", "Your face says ticket. Your pocket says no.", "Sorry ji, valid ticket. Happy journey."
Role lines: W.T. "No ticket! You hiccup. Stay out of the TT's sight." Pakka "Ticket: yes. Fake hiccups, save a friend, or sell one." TT "Find the ticketless. They hiccup. Checks are few." Caught "Chai duty! Block the TT's door for the others."

## Bots (for sweeps and for sims)
- TT `random`: walks at random, checks a random rider in the coach when it can.
- TT `watcher`: goes to flashes and to hiccups heard; checks the rider it saw hiccup most recently who is still in its coach; clears riders it watched 2 steps without a hiccup; follows tips with probability 0.5.
- Rider `drifter`: random walk and stamps.
- Rider `sly`: W.T.: leaves when the TT is in or next to its coach and a hiccup is due, else goes for 2 stamps; bolts when checked-range and hiccup due. Pakka: fakes hiccups near the TT, stamps, passes its ticket with probability 0.3 to a W.T. in its coach when the TT is there, tips with probability 0.15.
- Sims inside a game use `sly` at reduced sharpness (acts at random 35% of the time).

## Metrics (per variant and number of humans)
Share of W.T. caught / safe by stamps / survived; round length; how the round ended; checks used and wrong; passes and tips per round; share of steps the TT has no rider in its coach; share of W.T. steps with the TT in the same or next coach; per role: share of steps with only one sensible action; steps from being caught to the first non-forced action.

## Intents (the designer's bets, as checks on a log)
1. Each role has a real choice in at least 80% of its steps.
2. Every W.T. meets the TT (same or next coach) while a hiccup is due at least once a round.
3. The TT makes its first check by step 5.
4. Nobody is without a real action for more than 2 steps in a row.
5. A round lasts 50 to 100 s.
6. Diary: in the 2 steps after being caught the mood is not bored, annoyed or left-out.
7. Diary: the TT is not bored or confused 2 steps in a row.
8. Diary: nobody is confused after step 2 of their first round.
9. A blind TT (`random`) catches at most 40% of W.T.; `watcher` catches 50 to 75% against `sly`.
