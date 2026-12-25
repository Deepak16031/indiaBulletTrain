# Ticketless on the party train: real-time rules (from the lab's `v2`)

The lab tested these rules in 10-second steps of text. This is the same game in real time, in the 3D coaches. Numbers marked (tune) are starting values. Three switches stay configurable in one place because the experiment decides them: `PASS` (a ticket holder may give the ticket away once), `FOREHEAD` (nobody is told their own ticket), `TEAM_BONUS`.

## Who and where
- Any rider aboard may start it: a "Ticketless" button in the dock, only in the home coach (Adda). The starter is the first TT. Everybody else in the party (or shared coach) gets a card for 8 s: "Ticketless starts. Join?" Join / Not now. Not answering = not playing. Late joiners enter the next round.
- Needs 1 human (then the TT or the riders are simulated: round 1 the human rides and a simulated TT hunts; round 2 the human is TT). Riders = joined humans plus simulated riders so that there are at least 4 riders. The simulated riders are the coach's existing simulated passengers, by name.
- Play area: three coaches, the Games room (index 3), the Adda (4), the Dining car (5). For players in a round the two outer doors stay shut ("Staff only during Ticketless"). People not playing are unaffected and cannot be checked.
- Ticketless ("W.T.") among riders: 2 of 4 or 5 riders, 3 of 6 or 7. TT's checks: 2 for 4 or 5 riders, 3 for 6 or 7.
- A round lasts 100 s at most. The cap passes to the next joined human after each round; "Again" keeps you in; a match is as many rounds as there are humans, then it ends with totals (people may start a new one).

## Secrets (server side)
- The room's rules deal the tickets and tell every rider only their own ("you have a ticket" / "you have NO ticket"), and tell all riders (never the TT) who is ticketless, so that they see a sweat drop over those heads. With `FOREHEAD` a rider is told everybody's ticket except their own, and there are no hiccups.
- Hiccups are timed by the rules, not by the browsers: for each W.T. a random gap, mean 14 s, never under 6 s (tune; the lab's 0.6 per 10 s). The rules broadcast "seat X hiccups" to everybody; a fake hiccup asked for by a ticket holder produces the identical broadcast. Nothing in a message may tell real from fake.
- Simulated riders' tickets, hiccups, stamps, tips and bolts come from the rules' private randomness.

## What players do
- Hiccup: the figure jumps with a "HIC!" and a sound. Everybody who can see it sees it; the sound carries within the coach and faintly next door.
- Ticket holder ("Pakka"): one fake hiccup a round (button "Fake a hiccup", then gone).
- Stamp: each of the three coaches has a stamping machine (a marked spot by the wall). Stand on it 2 s: THUNK, +2 chillar. Not twice in a row in the same coach. The TT's train plan flashes that coach for 3 s. A W.T. with stamps from 3 visits "earns a ticket": safe, banner for them "Bach gaye!", they stop hiccuping.
- Tip (once a round): tap a rider, "Tip the TT". The TT reads "A tip from the Dining car: somebody points at Meera". Names of tippers appear only in the round summary.
- Bolt (once a round, any rider): 3 s at double speed and no check can land. Everybody sees the dust.
- TT, check: within 2.5 m of a rider, tap them: "Ticket dikhaiye!", a ring closes in 1.2 s (the rider may walk off: out of 3.5 m breaks it, and a bolt always breaks it). No ticket: CAUGHT. Ticket: "Valid ticket. Happy journey", the check is spent. Not in the first 10 s of a round.
- TT, whistle (twice a round): "SEETI!" The doors of the TT's coach shut for 6 s for everybody; the whole train hears it and reads in which coach. No check while the whistle blows? No: checks are allowed (in the lab the whistle took the TT's step; in real time it costs nothing else).
- With `PASS`: a ticket holder within 2 m of a W.T. may give the ticket, once a round: the two swap states at once (the giver starts hiccuping after 6 to 14 s); if a check ring is closing on the receiver it ends in "Valid ticket". Nobody else is told until the summary.
- Caught: within 1 s a card with 3 excuses (4 s, else the first); the choice shows as a bubble over the head and a banner for all. Then the figure wears an apron and has "Block a door" (the nearer door of their coach shuts for the TT only, 3 s, every 10 s). They keep stamping.
- Voice and words stay as they are. In shared coaches without voice players get four one-tap lines: "Not me!", "That one!", "Help!", "TT aa gaya!".

## What each one sees
- Everybody: a slim banner with the round clock and their role line; the last event as a one-line note.
- Riders: own ticket state (not with `FOREHEAD`), fakes left, stamps (n of 3), sweat drops on the ticketless. The train plan does NOT show the TT, nor other people.
- TT: checks and whistles left; a small tally "hic x1 / x2" over each rider for hiccups the TT's own screen saw (a memory aid, kept by the TT's browser); plan flashes for stamps; tips. No dots on the plan. Never sweat drops.
- First-use hints, one line each, as in the lab's screens.
- Role lines (as tested): W.T. "You have NO ticket. You hiccup by yourself. Last the round or collect 3 stamps." Pakka "You have a ticket. Riders are one team: +10 each if a ticketless rider gets away. One fake hiccup. Or tip the TT for a samosa." TT "Find the riders with no ticket. They hiccup. A ticket holder can fake only ONE: twice = no ticket. N checks."

## End of a round, rewards
- Ends when no W.T. is left uncaught and unsafe, when the TT has spent the last check, or at 100 s.
- Summary sheet in plain words (why it ended, who had no ticket and what became of them, tips with names and what they were: Informer or Decoy, excuses, chillar with its parts). Buttons: Again, Leave.
- Chillar: stamp +2; every rider +10 if at least one W.T. got away (not for a rider whose tip led to a catch; they keep the samosa +5); TT +10 a catch, +5 more if all are caught, -2 a wrong check. Chillar goes through the existing wallet.
- Simulated TT (one human): walks towards stamp flashes and hiccups it saw, checks a rider it saw hiccup twice, or the latest hiccuper when 30 s are left; never checks in the first 20 s.

## While a round runs
- Statue, call cards and the existing TT / pantry / driver shifts are paused for the players of the round and resume after it.
- A player who disconnects for over 10 s is out of the round (their ticket state is revealed in the summary); if the TT leaves, a simulated TT takes the cap.
- Measures kept for each round, without names and only in the room's own memory until the round ends, then sent to each player's browser as part of the summary and kept there (localStorage, last 50 rounds), to compare real play with the lab: round length, how it ended, catches, wrong checks, per role the seconds with nothing possible, who tapped Again, who left mid-round.
