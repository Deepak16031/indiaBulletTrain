# Can a panel of AI personas be trusted to playtest a party game? Three pre-registered checks, all three failed

## Abstract

Only play can test a party-game idea. We built a small lab in which AI agents play personas through a text version of a multiplayer game before any graphics exist, and write how each move feels. To test the panel itself, we let it play, blind, rules that we had broken on purpose. We ran three pre-registered experiments on one game: 32, 28 and 52 games, with 128, 112 and 208 agent players. The panel failed its trust check all three times: 1 of 3 gross faults noticed where 2 were needed, then 2 of 4 and again 2 of 4 where 3 were needed. Its opinion of our designs is therefore not evidence. Afterwards we saw a pattern: the panel registered faults that take away a player's part in the game, but not most changes to chance and information. Without people we cannot tell a blind panel from a wrong mutant. Used differently, on the finished 3D build and for defects that anybody can verify, the same personas found a fault that threw half of them out of the game and that no scripted check had caught. No human has played yet.

## 1. Introduction

A party game often sounds fun when somebody describes it. Only play can show whether it is, and people and graphics are expensive.

Language-model agents offer a cheap substitute. Given a persona and a text screen, an agent will say how it feels, but a fluent answer need not track anything.

Can a panel of persona agents be trusted to judge the rules of a multiplayer game? And how would we know?

To find out, we give the panel games that we broke ourselves. If it does not rate them worse than the normal game, its praise means nothing. We wrote down beforehand what would count as a pass. The panel did not pass, three times.

## 2. Related work

We searched for prior work on 25 December 2026, with about 20 searches and 18 fetches. We read abstracts, through a summariser, and no full texts. Items marked [S] were seen only as search results and are unverified.

**Persona agents as playtesters.** Persona agents have been used in a game-prototyping study and compared with humans (*Free Lunch for User Experience*, arXiv:2505.22981). PREFER uses persona playtesters who rate their experience and guide rule revisions (arXiv:2610.19213). MeepleLM produces persona critiques from rulebooks, without turn-by-turn play (arXiv:2601.07251). In PlayCraft an agent plays and reflects, and the game is revised (arXiv:2611.26624). Agent performance has been reported to correlate with human difficulty (arXiv:2410.02829). *Beyond Playtesting* uses agents tuned on player logs (arXiv:2512.02358). Older procedural personas used utility functions (arXiv:1802.06881 [S]). EmoSTL verifies emotion requirements in temporal logic ([2024 paper](https://research-portal.uu.nl/ws/files/240669304/EmoSTL_Formal_Spatial-Temporal_Verification_of_Emotion_Specifications_in_Computer_Games.pdf) [S]).

**Testing the judge.** Mutation testing has been applied to language-model judges of class diagrams (*Breaking Models to Test the Judge*, arXiv:2608.14315). Planted defects have been used to measure the coverage of an agent panel on websites (arXiv:2612.36825). *Calibrating the Instrument* pre-registers checks that synthetic ratings put stimuli of known valence in the right order (arXiv:2607.00910).

**Known failure modes.** Simulated users are reported to be too positive and too cooperative (arXiv:2603.11245), to collapse together (arXiv:2604.24698), and to drift to a "positive average person" (arXiv:2604.08362). Results depend on the model (arXiv:2601.17087). Changing the condition can also change the simulated user (arXiv:2605.20767). Assistants in general show sycophancy (Sharma et al., arXiv:2310.13548).

**What we did not find.** We found no persona panel that plays boring, unfair and confusing rule variants of an unbuilt social game blind, and is believed only if it scores them below the baseline. The search was short, so this absence is weak evidence. Mutation-testing a language-model evaluator is known work; we combine known parts.

## 3. Method

### 3.1 Rules as a pure module, and bots first

A game is one module without pictures or network. It gives each player a text screen of at most 20 lines and a list of actions, and turns everybody's moves into the next state. One step is 10 seconds of game time.

Scripted bots play first, thousands of games in seconds. They show balance, pace and dead time, but do not talk.

### 3.2 The game

In *Ticketless*, friends ride a train of three open coaches (with up to four riders). One is the ticket examiner (TT). Some riders have no ticket. Riders walk between coaches, stamp cards, talk and lie; those without a ticket hiccup at random. The TT watches, blows a whistle that holds people in place, and has a limited number of checks. Our experiments used four players and two rounds a game.

Bot sweeps exposed a flaw in the first design: **hiccups carried almost no information.** Watching beat blind checking by only 3 to 5 points against bots that hid well. The second design, `v2`, made hiccups random, limited fakes, gave the TT two whistles, and removed ticket passing. At four humans the watching bot then caught 56% and the blind one 35% (2,000 games per cell). It missed some targets. `v2` is the "normal game" below.

### 3.3 Personas, diary and exit survey

Eight personas, two panels of four, stand for a group of friends. **All persona names are invented.** The briefing tells the agent to stay in character, to use the whole scale, and that boredom and confusion are valuable results.

With every move a player must give one sentence on what they feel, fun from 1 to 5, and a mood. Two extra actions belong to the lab: *look away* (check another app) and *quit* (close the tab). After the game comes an exit survey. We count bored, confused, annoyed and left-out as negative moods.

Agents were fresh for every game. They were told not to read files, and their folder held only the client program, but nothing enforced the rule.

### 3.4 Mutants, control and trust rule

A *mutant* is a variant broken on purpose. Each carries an `expect` line saying what should go wrong, such as "the caught are bored and left out until the round ends". Players are never told which variant they are in.

An *A/A control* plays the same rules twice. The *trust rule* states how many mutants must be noticed before the panel's view of real candidate designs may be used. The predictions and this rule were committed before the first game of each experiment:

| experiment | plan committed (IST) | commit | results committed | commit |
|---|---|---|---|---|
| 1 | 25 Dec 2026, 23:09:01 | `d6768f5` | 23:30:25 | `8236345` |
| 2 | 25 Dec 2026, 23:36:58 | `db24d4c` | 23:55:34 | `e629653` |
| 3 | 26 Dec 2026, 00:11:42 | `4f5604f` | 00:45:52 | `28e5f43` |

These are commits in our own repository, not a public registry. One pilot game, played before the first plan, is not in the sample.

### 3.5 From rating to comparison

Experiment 1 compared ratings between games. Experiments 2 and 3 put two rule sets in one game, one per round. The same four players played both, the TT stayed the TT, and nothing on the screen said that the rules had changed. At the end each player said which round they enjoyed more, or neither, and why. Both orders were played.

### 3.6 The human anchor (planned, not yet run)

None of this shows that an agent's feelings match a person's. The lab has a seat for people, on a phone or in a browser.

The planned *twin test* turns one person's game into a persona of at most 150 words. This twin and the person then play the same second variant, separately, and we measure the distance between their records. **No human has taken a seat, and no twin test has been run.**

## 4. Experiment 1: ratings

### 4.1 Design

There were eight conditions of four games: the normal game twice (A1 and A2), two candidates, three gross mutants and one subtle mutant. Two models played, Haiku (smaller) and Sonnet (larger), 64 players each. Assignments were swapped between seeds. All games finished and all 128 surveys were answered.

The rule: at least 2 of 3 gross mutants must come out worse than normal, by more than the A1 to A2 gap, on fun or negative moods, in the role the mutant targets.

### 4.2 Result: failed, 1 of 3

The control held. Mean fun differed by 0.13 and negative moods by 2 points between the two normal runs (n = 16 players each).

| condition (n = 16 each) | fun | negative moods | look-aways | quits | wrong checks |
|---|---|---|---|---|---|
| normal, A1 | 2.96 | 31% | 6 | 4 | 3 of 11 |
| normal, A2 | 3.08 | 30% | 5 | 4 | 4 of 13 |
| sit-out: caught riders only wait | 2.91 | 38% | 13 | 3 | 2 of 12 |
| blind TT: no hiccups, flashes or tips | 2.98 | 30% | 3 | 5 | 5 of 12 |
| big train: eight coaches | 3.04 | 31% | 6 | 2 | 5 of 10 |
| slow hiccups (subtle) | 3.05 | 35% | 7 | 5 | 5 of 9 |

**Sit-out was noticed.** After being caught, 72% of moods were negative, against 36% and 33% in the normal runs. All 5 caught players wrote bored or left-out, against 2 of 3 and 1 of 3. Fun after the catch was 1.95, against 2.54 and 3.22. With only 3 caught players in each normal run, the moods and look-aways carry this result, not fun.

**Blind TT was not noticed.** The TT's fun was 3.26, against 3.13 and 3.12. **Big train was not noticed** either. The diaries suggest why blind TTs did not mind: they read people ("Meera ran the second I sat there"). The subtle mutant was within the noise on fun, as expected.

### 4.3 The model effect

| model | players | fun | negative moods | confused | quits | would play again |
|---|---|---|---|---|---|---|
| Haiku (smaller) | 64 | 2.55 | 50% | 25% | 29 | 14% |
| Sonnet (larger) | 64 | 3.54 | 14% | 1% | 2 | 83% |

The models differ by 0.99 in mean fun. The eight conditions span 0.28 (2.91 to 3.19). The same persona text gave two different players: "Arjun" quit 8 of 8 games on the smaller model and 0 of 8 on the larger. We dropped the smaller model from the later experiments.

### 4.4 Behaviour (exploratory)

We added wrong checks after feelings had failed to separate two mutants. They made up 42% of checks with a blind TT, 50% in the big train and 56% with slow hiccups, against 27% and 31% in the normal runs. With 9 to 13 checks in each of these conditions, the sizes should not be trusted.

## 5. Experiment 2: comparisons

### 5.1 Design

There were four mutants, two candidates and one control, four games each: 28 games, 112 players. The models were Opus and Sonnet, 56 players each, two of each in every game. We kept sit-out and added three faults that we believed were known from play with people:

- *wait*: every second step is a tunnel in which nobody can act;
- *cryptic*: the same game, with bare codes in place of explanations;
- *x-ray*: the TT is shown who has no ticket.

The trust rule asked for at least 3 mutants to meet their prediction, and for the control to hold. All 112 players gave a preference.

### 5.2 Result: failed, 2 of 4

| rule set against normal | who counts | predicted to prefer normal | result | verdict |
|---|---|---|---|---|
| wait | all | at least 12 of 16 | 13 of 16 | met |
| cryptic | all | at least 12 of 16 | 8 of 16 | not met |
| x-ray | riders | at least 9 of 12 | 7 of 12 | not met |
| sit-out | riders caught in that round | at least three quarters | 5 of 5 | met |

The control held exactly at its limit: 5 players preferred the first round and 11 the second, where 11 of 16 was the most allowed. The normal round beat *wait* in both orders (6 of 8 and 7 of 8): "Round 1 kept moving, round 2 kept going dark and I just sat there." The sit-out games had 17 look-aways in the sit-out rounds and none in the normal rounds (n = 16).

We do not re-score the check.

**Cryptic: a fault in our plan.** All 16 players quit during the cryptic round. Nobody quit in any other round of the experiment. Mean fun was 1.61 against 3.41, and 47% of moves were confused against 4%. In half of the games the cryptic round came first, so those 8 players never saw the normal round: 7 answered "same" and 1 chose the cryptic round. All 8 who saw both preferred the normal one. Our measure missed the strongest reaction available.

**X-ray: we asked the wrong seat.** A rider cannot see that the TT knows everything. The TT can, and 3 of 4 TTs preferred the normal round: "in the second the names were on my screen, so it was only a chase". We had made no prediction for that seat, so it did not count.

### 5.3 Role luck (exploratory)

Tickets were dealt afresh each round. Of 20 riders whose ticket differed between their two rounds and who chose a round, 16 chose the round *without* a ticket. In the control games it was 7 of 8. As one wrote, "with a ticket I mostly pressed stamp and watched". This adds noise to every comparison in 5.2.

## 6. Experiment 3: faults with a source, counted from the seat that meets them

### 6.1 Design

**The faults have a source.** Each comes from writing on game design or user research that calls it harmful. The author of the rules chose them, not the author of the predictions. We read the sources through a summariser unless marked otherwise.

| fault | rule | source | who counts |
|---|---|---|---|
| jolt | half of all moves fail, and the player lands in a coach by chance | [Burgun 2014](https://www.gamedeveloper.com/design/randomness-and-game-design), an essay on strategy games; its claim is disputed | TT; riders with the same ticket state in both rounds |
| idle | ticket holders can only stay or walk | [Costikyan 1994](https://memento-mori.com/costik); [Alexander 2012](https://gamedeveloper.com/design/gdc-2012-sid-meier-on-how-to-see-games-as-sets-of-interesting-decisions), a report of a talk we did not open | riders with a ticket in both rounds |
| hopeless | riders without a ticket cannot get away | [Degann 2011](https://opinionatedgamers.com/2011/03/23/jonathan-degann-the-frustration-factor/); [Compton 2019](https://www.gamedeveloper.com/design/avoiding-helplessness-the-worst-feeling-in-games) | riders without a ticket in both rounds |
| sealed | a check's result stays hidden until the round ends | [Kendrick 2019](https://www.nngroup.com/articles/usability-heuristics-applied-video-games/), a usability heuristic; Chen, "Flow in Games", 2007 (first page read) | TTs who made a check |
| options (subtle) | 24 stamp designs and 12 excuses that make no difference | Iyengar and Lepper 2000 (first page read; not about games; the effect is debated); [Pulsipher 2011](https://gamedeveloper.com/design/how-many-choices-is-too-many-) (anecdotal) | riders with the same ticket state in both rounds |

**Only the seat that meets the fault counts**, and among riders only those whose ticket state was the same in both rounds. This reduces the role luck of 5.3 and costs about half of the riders.

**A quit is scored** as a preference for the other round.

**There are more games:** 8 for each fault and for the candidate, and 4 for the control. That makes 52 games and 208 players (Opus and Sonnet, 104 each). The candidate was ticket passing with a sign: the TT and everybody in the coach read that a ticket had changed hands.

A fault *registers* if at least three quarters of its counted players prefer the normal round. The panel passes if at least 3 of the 4 gross faults register, and if in the control neither round is preferred by more than three quarters.

### 6.2 Result: failed, 2 of 4

| | prediction | result |
|---|---|---|
| T1 | control: neither round above three quarters | held, at the limit: 6 of 8 chose the second |
| T2 | jolt registers | no: 15 of 24 |
| T3 | idle registers | yes: 8 of 8 |
| T4 | hopeless: unsure | registered: 7 of 8 |
| T5 | sealed: will not register | as guessed: 2 of 8 |
| T6 | 2 or 3 of the 4 gross faults register | 2 of 4: **trust check failed** |
| T7 | options: under three quarters | as guessed: 5 of 16 |
| T8 | passing: two thirds of the counted players, and three quarters of steady ticket holders, prefer it | held, both at the limit: 16 of 24 and 6 of 8 |
| T9 | the two models agree where a fault registers | held: idle 4 of 4 and 4 of 4; hopeless 4 of 4 and 3 of 4 |

All 208 players gave a preference. One quit, in an idle round. For the counted ticket holders in idle, fun was 2.06 against 3.46, and 75% of moods were negative against 14% (n = 8). "In the first round I at least had a hiccup to fake and stamps to press, while in the second I was furniture."

### 6.3 The second round is liked more (exploratory)

In the control, 12 of all 16 players preferred the second round. So we split every rule set by position, for all players, counted or not:

| prefer the normal round | normal round second | normal round first | both |
|---|---|---|---|
| what the control's lean would give | 75% | 25% | 50% |
| idle | 12 of 16 | 12 of 16 | 24 of 32 |
| hopeless | 10 of 16 | 14 of 16 | 24 of 32 |
| jolt | 10 of 16 | 10 of 16 | 20 of 32 |
| sealed | 6 of 16 | 8 of 16 | 14 of 32 |
| options | 6 of 16 | 3 of 16 | 9 of 32 |
| passing with a sign | 9 of 16 | 1 of 16 | 10 of 32 |

Most players disliked idle and hopeless in either position. But when the normal round came second, the lean alone would give as much. The evidence lies in the other column and in the counted seats.

### 6.4 The three that did not register

**Jolt was felt, and many enjoyed it.** Critics said what the source says: "when Dev cornered me it was Dev who beat me and not the train". Others liked the chaos: "The train was throwing everybody here and there like a real general coach and I was laughing". Among counted players, negative moods rose from 10% to 25%.

**Sealed became suspense.** Six of 8 TTs preferred it. "Not being told if the first check was right made the last check a real decision".

**Options was no burden.** Most preferred the round that had them. A language model reads 24 words without effort, so this says little about people.

## 7. What we learned about the method

### 7.1 The pattern over three experiments

A mutant must name the seat that meets its fault. Asked from that seat, the panel registered every fault that **takes away a player's part in the game**:

- sitting out: all 5 caught players wrote bored or left-out (experiment 1), and 5 of 5 preferred the normal round (experiment 2);
- forced waiting: 13 of 16;
- a seat with nothing to decide (idle): 8 of 8;
- a role that cannot win (hopeless): 7 of 8;
- screens that cannot be read (cryptic): 16 of 16 quit, although our scoring missed it.

It did not register most changes to **chance and information**: a TT without clues, a TT who sees all (7 of 12 riders), random jolts (15 of 24), sealed results (2 of 8), and the subtle extra options (5 of 16). The longer train did not register either.

We drew this line after seeing the data, and its edges are soft. Unreadable screens are also a loss of information, and 3 of the 4 TTs who could see everything did prefer the normal round.

The panel may be blind to such faults. Or these changes may not be faults in a talking, bluffing party game. The sources do not settle it: those for jolt, sealed and options come from writing about strategy games, usability and choice in general. So **a mutation check of a playtest panel is bounded by the evidence that each mutant is worse for people in this genre.** We do not have that evidence. Without people we cannot separate "blind panel" from "wrong mutant".

### 7.2 Smaller lessons

**A quit is an answer.** In experiment 2 it was the strongest signal, and our plan gave it no value.

**Chance roles and position are confounds.** Players chose by their ticket and leaned to the second round.

**The model can matter more than the game.** In experiment 1 the gap between models exceeded any gap between conditions. Two models closer in strength behaved alike: fun 3.37 and 3.50 (n = 56 each), then 3.50 and 3.66 (n = 104 each).

**Comparing within a player served us better than rating between games.** We did not isolate why, since models and mutants changed too.

**Behaviour can move where feelings do not.** Wrong checks rose in mutants that TTs did not rate as worse (experiment 1). This rests on few checks.

### 7.3 Bots do not talk

Our second game, *Chain pulling*, shows what bot sweeps leave out. One traveller secretly stops the train, and the others work out who it was. We played five pilot games with four agents each, without a pre-registered plan, and redesigned twice. In the first version bots let the puller escape in 43% of rounds with four humans, but the agents caught 3 of 3. Sharing facts does not explain this: bots that share everything still let 43% away. A watcher had seen two of the pulls, and pullers seem to have given themselves away in talk, which no bot models. Version 2 removed the watching. The puller was caught in 4 of 6 rounds, including both rounds with an agent as puller. The other four pullers were simulated passengers, and players missed a friend to accuse: "you can't shout at a bot and enjoy it". In version 3 every friend pulls once. In one game 3 of 4 pullers escaped. In the other the first 3 were caught, and in round 4 the screen named the last one by elimination. All four players quit: "there's nothing to deduce and I'm not sitting through a solved round". The sweep had shown that the last rounds were the easiest (22% escape in round 4). It had not shown that players would leave. Five games give leads, not rates.

## 8. What the lab said about the game (weak evidence)

**By our own rule, nothing in this section is evidence for choosing a design.** These are leads for real rounds to test.

- **Every seat needs something to do.** Those who met sit-out and idle disliked them most clearly.
- **The ticket holder is the weak seat.** In the normal rounds of experiment 2, riders' mean fun was 3.98 without a ticket (44 player-rounds) and 3.27 with one (46).
- **Passing the ticket, with a sign, may help.** In experiment 2, silent passing was preferred by 12 of 16 players. In experiment 3, passing with a sign was preferred by 22 of 32, and fun was 3.97 against 3.61. Position matters here: 15 of 16 preferred it when it came second, but only 7 of 16 when it came first, where the control's lean would give 4. All 6 steady ticket holders who preferred it met it second; the 2 who met it first did not.
- **TTs seem to accept passing when they can see it.** With silent passing 2 of 4 TTs preferred that round, and one complained that "tickets were being passed behind my back". With a sign 7 of 8 did: "I had to listen to what people said and work out who gave it to whom". The sign was not compared directly with silence.
- **The TT's job gets solved.** One TT called "counting to two hiccups" "nearly solved". Passing brings doubt back: 6 of 14 checks were wrong, against 18 of 80 under the normal rules.

### 8.1 A second game, designed from pilots only (exploratory)

To see what the lab is like when used the way a designer would use it, we designed a second game in it from nothing: *Chain pulling* (`games/chain/`), in which one player secretly stops the train and the others have a few steps of talk to name who. It went through six versions in 15 pilot games of four personas each (60 seats), with no mutants, no pre-registration and no trust check. So nothing here is evidence about the game; it is a record of what the method does in ordinary use.

- **Every change came from something a persona said, and none from the bots' numbers.** The sweep tuned each version's balance (how often the puller escapes); the pilots said which tuned versions were dull. `games/chain/SPEC.md` lists each version with the remark that caused the next.
- **The bots' numbers did not warn of a game dying.** In version 3's sweep the puller's chance of escape fell from 52% in the first round to 22% in the fourth, which read as a mild slope. In one of its two pilots three of four players quit and none would play again: a rule that let each player pull once had made the last rounds a matter of elimination.
- **A fix that looked obviously right made the game worse.** Players had complained that a shared plate looked like an alibi and was not. Making it a true alibi (version 5) let them solve rounds by subtraction: 4 of 5 pullers were caught in one game and 2 of 4 players would not play again.
- **The comparison could not separate two good versions.** In four two-round games, 11 of 16 players preferred the round they played second (7 of 8 in the last pair), and 7 of the 8 players who were the puller in one of the two rounds preferred that round. Version 6 was preferred by 3 of 8 against version 4. This is the same position and role effect as in sections 5.3 and 6.3, here in a second game.

In the last version 16 of 16 persona seats would play again. Given sections 4 to 6, we read that as "no persona found it broken", not as "people will like it".

### 8.2 On the real build: what personas are good for (exploratory)

After the three experiments the game was built into the 3D train, and we gave the same eight personas a seat on the real page: a phone-sized browser whose clock stands still while the agent thinks, a picture of the screen for every look, and taps, a joystick and waits as actions (`games/ticketless/3d-pilot/`). Each played alone, first time, with nothing explained. We did not ask whether they liked it. We asked what they could not find, and checked every answer by hand.

- **Four of eight were thrown out of the train by a tap.** The map's station names had only been made transparent inside the coach and still took taps; a tap on one opened that station and ended the round. We reproduced it with a script. It had been live for every rider of the train, and no check of ours had found it, probably because our scripts tap where they know something is.
- **The other findings were of the same kind**: a stamp counter that did not move (the button walked between two coaches while the rule wanted three), checks that could not land with one thumb, a check that the screen offered and the server refused, a tip reported as wasted when it had worked. Each was confirmed in the code or by a scripted run, fixed, and absent from a second run by eight fresh copies of the same personas.
- **A broken thing was hiding a dull one.** In the second run five of eight said the rider's round was now too easy and then empty. The bug that slowed stamping had been the only thing that made it last.
- **The list changed kind, run after run.** A third run, after a second round of changes, named neither of those: its list was mostly about things that happen where the player is not looking (a door one blocks, a tip one gave, the last check before the round ends). One persona, the strategist, gave the same verdict in all three runs: against simulated riders the game is solved. We cannot tell whether that is the truest finding or a property of that persona.
- **Without a task they found the door, not the game.** Sent to the site's first screen with one line of context ("India's bullet train in 3D, look at this"), six of the eight thought boarding had failed: the view was still flying down from the sky while the coach's buttons were already on the screen, for 5 to 8 seconds, which we then measured on the live site (`pilots/first-visit/`). None of the seven who answered could say who had made the page.

So the same panel that failed three checks of its taste found real defects in one night. The difference is not the panel but the claim. "This round is more fun" cannot be checked without people. "This tap leaves the game" can be checked by anybody, and the persona only has to stumble on it. We think that is the honest use of such a panel today: many cheap, varied first-time users whose every complaint is treated as a lead to verify, never as a verdict.

## 9. Limits

- **There are no humans yet.** Nothing here shows that people would feel or choose as these agents did.
- **One vendor's models played every part.** Players who share a model are not independent, so 16 players are not 16 opinions. We report no significance tests.
- **We wrote the personas.**
- **The samples are small.** There were four to eight games per condition, sometimes 3 to 8 players in the role that mattered, and one game in all three experiments.
- **It is text only.** There is no walking, no timing skill, no faces and no real voices.
- **The control leaned.** In experiment 3, 12 of its 16 players preferred the second round. Our split by position came after the data.
- **Thresholds were met exactly at the limit three times in experiment 3:** the control (6 of 8) and both parts of T8 (16 of 24, 6 of 8). One player fewer, or one more in the control, would have reversed each.
- **Small counts can register by luck.** If 8 players each tossed a coin, 6 or more would agree on the normal round about 14% of the time. Our plan understated this (2 to 11%).
- **We chose the mutants.** Two of the first three were guesses, and for the second set our records cite no source. The third set has sources, but we read them through a summariser or in part, and some concern other kinds of games.
- **Blinding can leak.** An agent may recognise broken rules from the text alone.
- **The analysis was not fully fixed in advance.** The script for experiment 1 was written while its games were running. The main scripts for experiments 2 and 3 were committed with their plans, but the role analysis, the splits by position and the count of quits per round in experiment 2 came after the data. Findings marked exploratory are not confirmed.

No game was dropped or re-run in any experiment.

## 10. How to reproduce

The lab needs Node 22 or later and has no dependencies. From the lab's root folder:

```sh
npm test
node bin/sweep.mjs examples/corridor-tag/rules.mjs
node examples/scripted-players.mjs --variant sit-out --seed 3
node bin/report.mjs runs/* --by role
```

A session with agents is one server and one agent per seat, briefed with `PERSONA.md`:

```sh
node bin/lab-serve.mjs examples/corridor-tag/rules.mjs --players 3 --seed 3 --variant sit-out --port 8801
```

The experiments are in `games/ticketless/experiment/`:

| what | experiment 1 | experiment 2 | experiment 3 |
|---|---|---|---|
| plan | `PREREGISTRATION.md` | `PREREGISTRATION-2.md` | `PREREGISTRATION-3.md` |
| logs | `runs/` | `runs2/` | `runs3/` |
| scripts | `analyse.mjs` | `analyse2.mjs`, `roles2.mjs` | `analyse3.mjs` |
| tables | `RESULTS-tables.md` | `RESULTS-2-tables.md` | `RESULTS-3-tables.md` |
| report | `RESULTS.md` | `RESULTS-2.md` | `RESULTS-3.md` |
| agent players | 128 | 112 | 208 |
| tokens, about | 8.4 million | 7.4 million | 14.0 million |
| wall time, about | 18 minutes | 16 minutes | 32 minutes |

Token counts and wall times come from our session accounts and are not in the logs. Bot results are in each game's `SWEEP.md`, the sources of the third set of faults are in `design/mutants-3.md`, and the pilots of the second game are in `games/chain/pilot-runs/`.

## 11. Next steps

1. **Put humans in seats, first on the mutants.** Let people play the normal game against jolt, sealed, idle and hopeless. Only this can tell a blind panel from a wrong mutant.
2. **Run the twin test,** to see whether an agent's record resembles that of the person it copies.
3. **Balance roles and position in the plan.** Use a larger control, and require a preference to hold in both positions.
4. **Use held-out mutants written by somebody else,** with evidence from this kind of game and with the seat named.
5. **Use other vendors' models,** and report each model alone.

If the panel passes a fourth check, that will be one pass after three failures, and should be reported so.
