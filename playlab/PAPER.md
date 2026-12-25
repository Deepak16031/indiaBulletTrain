# Can a panel of AI personas be trusted to playtest a party game? Two pre-registered checks, both failed

## Abstract

Only play can test a party-game idea. We built a small lab in which AI agents play personas through a text version of a multiplayer game before any graphics exist, and write how each move feels. To test the panel itself, we let it play, blind, rules that we had broken on purpose. We ran two pre-registered experiments on one game: 32 games with 128 agent players, then 28 games with 112. The panel failed its trust check both times: 1 of 3 gross faults was noticed where 2 were needed, then 2 of 4 predictions were met where 3 were needed. Its opinion of our candidate designs is therefore not evidence. We learned that which model plays can matter more than which rules are played, that a quit must be scored, that chance roles can drive preferences, and that a broken variant must reach the player who is asked. No human has played yet.

## 1. Introduction

A party game often sounds fun when somebody describes it. Whether it is fun shows only when people play. People are expensive to gather, and graphics cost still more.

Language-model agents offer a cheap substitute. An agent can be given a persona and a text screen, and asked how it feels. It will answer fluently, but a fluent answer need not track anything.

This paper asks two questions. Can a panel of persona agents be trusted to judge the rules of a multiplayer game? And how would we know?

Our approach to the second question is to give the panel games whose faults we already know, because we put them there. If it does not rate them worse than the normal game, its praise means nothing. We wrote down beforehand what would count as a pass. The panel did not pass, twice.

## 2. Related work

We searched for prior work on 25 December 2026, with about 20 searches and 18 fetches. We read abstracts, through a summariser, and no full texts. Items marked [S] were seen only as search results and are unverified. Patents, industry talks and work not in English were barely covered.

**Persona agents as playtesters.** Persona agents have been used in a game-prototyping study and compared with humans (*Free Lunch for User Experience*, arXiv:2505.22981). PREFER uses persona playtesters who rate their experience and guide rule revisions (arXiv:2610.19213). MeepleLM produces persona critiques from rulebooks, without turn-by-turn play (arXiv:2601.07251). In PlayCraft an agent plays and reflects, and the game is revised, with learning progression as the target (arXiv:2611.26624). Agent performance has been reported to correlate with human difficulty (arXiv:2410.02829). *Beyond Playtesting* simulates interventions in a large online game with agents tuned on player logs (arXiv:2512.02358). Older procedural personas used utility functions (arXiv:1802.06881 [S]). EmoSTL verifies a designer's emotion requirements in temporal logic, with modelled emotions ([2024 paper](https://research-portal.uu.nl/ws/files/240669304/EmoSTL_Formal_Spatial-Temporal_Verification_of_Emotion_Specifications_in_Computer_Games.pdf) [S]).

**Testing the judge.** Mutation testing has been applied to language-model judges of class diagrams (*Breaking Models to Test the Judge*, arXiv:2608.14315). Planted defects have been used to measure the coverage of an agent panel on websites (arXiv:2612.36825). *Calibrating the Instrument* pre-registers checks that synthetic ratings put stimuli of known valence in the right order (arXiv:2607.00910).

**Known failure modes.** Simulated users are reported to be too positive and too cooperative (arXiv:2603.11245), to collapse together (arXiv:2604.24698), and to drift to a "positive average person" (arXiv:2604.08362). Results depend on the model (arXiv:2601.17087). Changing the condition can also change the simulated user (arXiv:2605.20767). Assistants in general show sycophancy (Sharma et al., arXiv:2310.13548).

**What we did not find.** We found no blind play of boring, unfair and confusing rule variants by one persona panel, with its ratings accepted only if those variants score below the baseline, for a multiplayer social game that has not been built. The search was short, so this absence is weak evidence. Mutation-testing a language-model evaluator is known work; ours is a combination of known parts and its application.

## 3. Method

### 3.1 Rules as a pure module, and bots first

A game is one module without pictures or network. It gives each player a text screen of at most 20 lines and a list of actions, and turns everybody's moves into the next state. One step stands for a fixed amount of game time (10 seconds in both games here).

Scripted bots play first, thousands of games in seconds. They show balance, pace and dead time. They do not talk.

### 3.2 The game

In *Ticketless*, friends ride a train of three open coaches (with up to four riders). One is the ticket examiner (TT). Some riders have no ticket. Riders walk between coaches, stamp cards, talk and lie; those without a ticket hiccup at random. The TT watches, blows a whistle that holds people in place, and has a limited number of checks. Our experiments used four players and two rounds a game.

Bot sweeps exposed a flaw in the first design: **hiccups carried almost no information.** Against bots that hid well, watching beat blind checking by only 3 to 5 points. The second design, `v2`, made hiccups random and unannounced, limited fakes to one per rider, gave the TT two whistles, and removed ticket passing. At four humans the watching bot then caught 56% and the blind one 35% (2,000 games per cell). It still missed some targets at other group sizes. `v2` is the "normal game" below.

### 3.3 Personas, diary and exit survey

Eight personas, two panels of four, stand for a group of friends. **All persona names are invented.** Each is one paragraph: age, taste, patience and habits. One closes the tab the third time the screen makes no sense; another looks for the dominant strategy. The briefing tells the agent to stay in character, to use the whole scale, and that boredom and confusion are valuable results.

With every move a player must give one sentence on what they feel, fun from 1 to 5, and a mood. Two extra actions belong to the lab and not to the game: *look away* (check another app) and *quit* (close the tab). After the game comes an exit survey. We count bored, confused, annoyed and left-out as negative moods.

Agents were fresh for every game. They were told not to read files, and their folder held only the client program, but nothing enforced the rule.

### 3.4 Mutants, control and trust rule

A *mutant* is a variant broken on purpose. Each carries an `expect` line saying what should go wrong, such as "the caught are bored and left out until the round ends". Players are never told which variant they are in.

An *A/A control* plays the same rules twice and shows how much results move when nothing changes.

The *trust rule* states how many mutants must be noticed before the panel's view of real candidate designs may be used. The predictions and this rule were committed before the first game of each experiment:

| experiment | plan committed (IST) | commit | results committed | commit |
|---|---|---|---|---|
| 1 | 25 Dec 2026, 23:09:01 | `d6768f5` | 23:30:25 | `8236345` |
| 2 | 25 Dec 2026, 23:36:58 | `db24d4c` | 23:55:34 | `e629653` |

These are commits in our own repository, not entries in a public registry. One pilot game was played before the first plan. It led to clearer texts and a team reward, and is not in the sample.

### 3.5 From rating to comparison

Experiment 1 compared ratings between games. Experiment 2 put two rule sets in one game, one per round. The same four players played both, the TT stayed the TT, and nothing on the screen said that the rules had changed. At the end each player said which round they enjoyed more (first, second or the same) and why. Both orders were played.

### 3.6 The human anchor (planned, not yet run)

None of this shows that an agent's feelings match a person's. The lab has a seat for people, on a phone or in a browser, which also records what they do: time to act, hidden pages, leaving.

The planned *twin test* turns one person's game into a persona of at most 150 words. This twin and the person then play the same second variant, separately, and we measure the distance between their records. **No human has taken a seat, and no twin test has been run.**

## 4. Experiment 1: ratings

### 4.1 Design

There were eight conditions of four games: the normal game twice (A1 and A2), two candidate designs, three gross mutants and one subtle mutant. That makes 32 games and 128 player records. Two models played, Haiku (smaller) and Sonnet (larger), 64 players each. Assignments were swapped between seeds, so that persona and model were not confounded in the totals. All games finished and all 128 surveys were answered.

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

**Sit-out was noticed.** After being caught, 72% of moods were negative, against 36% and 33% in the normal runs. All 5 caught players wrote bored or left-out, against 2 of 3 and 1 of 3. Fun after the catch was 1.95, against 2.54 and 3.22. The two normal runs (3 caught players each) differ so much on fun that the moods and look-aways carry this result, not the fun number.

**Blind TT was not noticed.** The TT's fun was 3.26, against 3.13 and 3.12. **Big train was not noticed** either. The subtle mutant was within the noise on fun, as we had expected.

The diaries suggest why. Without clues, TTs read people: "Meera ran the second I sat there", and "Kabir talks way too much, so I'm using my last check on him".

### 4.3 The model effect

| model | players | fun | negative moods | confused | quits | would play again |
|---|---|---|---|---|---|---|
| Haiku (smaller) | 64 | 2.55 | 50% | 25% | 29 | 14% |
| Sonnet (larger) | 64 | 3.54 | 14% | 1% | 2 | 83% |

The models differ by 0.99 in mean fun. The highest and lowest of the eight conditions differ by 0.28 (3.19 and 2.91). The same persona text gave two different players: "Arjun" quit 8 of 8 games on the smaller model and 0 of 8 on the larger. The smaller model stayed near its floor in every condition. We dropped it from experiment 2.

### 4.4 Behaviour (exploratory)

We added wrong checks after feelings had failed to separate two mutants. Pooled over a condition's games, the TT's checks were wrong in 42% of cases with a blind TT, 50% in the big train and 56% with slow hiccups, against 27% and 31% in the normal runs. The direction fits what each mutant takes from the TT. With 9 to 13 checks in each of these conditions, the sizes should not be trusted.

## 5. Experiment 2: comparisons

### 5.1 Design

There were four mutants, two candidates and one control, four games each: 28 games, 112 players. The models were Opus and Sonnet, 56 players each, two of each in every game. We kept sit-out and chose three other faults that we believed were known from play with people:

- *wait*: every second step is a tunnel in which nobody can act;
- *cryptic*: the same game, with bare codes in place of explanations;
- *x-ray*: the TT is shown who has no ticket.

The plan named the players who counted for each mutant. The trust rule asked for at least 3 mutants to meet their prediction, and for the control to hold. All 112 players gave a preference.

### 5.2 Result: failed, 2 of 4

| rule set against normal | who counts | predicted to prefer normal | result | verdict |
|---|---|---|---|---|
| wait | all | at least 12 of 16 | 13 of 16 | met |
| cryptic | all | at least 12 of 16 | 8 of 16 | not met |
| x-ray | riders | at least 9 of 12 | 7 of 12 | not met |
| sit-out | riders caught in that round | at least three quarters | 5 of 5 | met |

The control held exactly at its limit: 5 players preferred the first round and 11 the second, where 11 of 16 was the most allowed. The *wait* result does not rest on that lean, since the normal round won in both orders (6 of 8 and 7 of 8). One player wrote: "Round 1 kept moving, round 2 kept going dark and I just sat there."

The sit-out games had 17 look-aways in the sit-out rounds and none in the normal rounds (n = 16).

We do not re-score the check. The two misses are of different kinds.

**Cryptic: a fault in our plan.** All 16 players quit during the cryptic round. Nobody quit in any other round of the experiment. Mean fun was 1.61 against 3.41, and 47% of moves were confused against 4%. In half of the games the cryptic round came first, so those 8 players never saw the normal round. Of these, 7 answered "same" and 1 chose the other round. All 8 who saw both rounds preferred the normal one. Our measure counted the strongest reaction available as no preference.

**X-ray: we asked the wrong seat.** A rider cannot see that the TT knows everything. The TT can, and 3 of 4 TTs preferred the normal round: "in the second the names were on my screen, so it was only a chase". We had declined to predict for that seat, so it did not count, and four players are very few.

### 5.3 Role luck (exploratory)

Tickets were dealt afresh each round. After reading the reasons, we checked whether players were choosing by role and not by rules. Of 20 riders whose ticket differed between their two rounds and who chose a round, 16 chose the round *without* a ticket. In the control games it was 7 of 8.

> "Having no ticket meant every move could get me caught, while with a ticket I mostly pressed stamp and watched."

This may explain the control's lean, and it adds noise to every comparison in 5.2. Repetition mattered too: one TT called the second round "a solved opening".

## 6. What we learned about the method

**The model can matter more than the game.** In experiment 1 the gap between models was larger than any gap between conditions. In experiment 2, two models closer in strength behaved alike: fun 3.37 and 3.50, and 8 quits each (n = 56 each). Mixed panels should report each model alone.

**Behaviour can move where reported feelings do not.** In experiment 1, wrong checks rose in mutants that the TTs did not rate as worse. This is exploratory and rests on few checks, but it is a reason to plan behavioural measures from the start.

**A comparison served us better than a rating, but we did not isolate why.** In experiment 2, 13 of 16 players picked the normal round over the waiting round and gave the reason in their own words. But the design also brought new mutants, a stronger model in place of the weaker one, and the same players on both sides. Per-move ratings separated this fault too: fun was lower in the waiting round for 12 of 16 players. The gain may come from comparing within a player, not from the final question.

**A broken variant is a claim about people, and must name the seat that meets the fault.** Of the seven gross mutant tests in the two experiments, four did not register as worse from the seat we asked, by the measure we had chosen: blind TT, big train, cryptic and x-ray. The reasons differ. The x-ray fault was invisible from the riders' seat. The blind TT met the fault and seems to have enjoyed reading people instead. The cryptic fault was felt by everybody and lost by our scoring. For the big train we have no clear reason. An unnoticed mutant may mean a blind panel, or a wrong guess by its author. Without people we cannot tell which.

**A quit is an answer.** It was the clearest signal in either experiment, and our plan gave it no value.

**Chance roles are a confound.** They should be held still or dealt in balance.

**Bots do not talk.** Our second game, *Chain pulling*, shows the gap. In each round one traveller secretly stops the train, and the others must work out who it was from alibis, oily hands and what they saw. In sweeps of 2,000 bot games per cell, the puller escaped in 40% to 54% of cases with two to eight humans (43% with four). In a single pilot game with four talking agents, the puller was caught 3 times out of 3, and 8 of 9 pointing fingers were right.

The players pooled what they knew. In two of the three rounds a player had also seen the pull, and the others had to decide whom to believe: "I was watching the chain and saw Dev pull it, and then Riya and Sunil believed me and not him." Three rounds prove little: at the bots' 43% escape rate, and if rounds were independent, three catches in a row would happen about 19% of the time by luck. Still, a bot sweep of a game about talking leaves out the talking.

## 7. What the lab said about the game (weak evidence)

**By our own rule, nothing in this section is evidence for choosing a design.** These are leads for real rounds to test.

- **Caught players need something to do at once.** This has the best support. Sit-out was the one fault the panel noticed in both experiments (5 caught players in the first, 5 counted riders in the second).
- **The ticket holder is the weak seat.** Under the normal rules of experiment 2, riders' mean fun was 3.98 without a ticket (44 player-rounds) and 3.27 with one (46). This was found after the fact.
- **Passing the ticket may help that seat.** When a holder could give the ticket away, 12 of 16 players preferred that round, 6 of 8 in each order, and all 4 riders who held a ticket did so. "I could really save a friend with my ticket." It has a cost: 6 of the TT's 8 checks in those rounds were wrong, and one TT objected that "tickets were being passed behind my back". Bot sweeps had shown the same: one pass cuts the gain from watching from about 20 points to 7 to 10.
- **Hiding a player's own ticket from them** was preferred by 11 of 16, but mostly when it came second (7 of 8, against 4 of 8 when first). The control leans the same way.

## 8. Limits

- **There are no humans yet.** Nothing here shows that people would feel or choose as these agents did.
- **One vendor's models played every part.** Players who share a model are not independent, so 16 players are not 16 opinions. We report no significance tests.
- **We wrote the personas.** They may carry our own expectations of who enjoys what.
- **The samples are small.** There were four games per condition, sometimes 3 to 5 players in the role that mattered, and one game design in both experiments.
- **It is text only.** There is no walking time, no timing skill, no faces, no real voices and no company of friends.
- **We chose the mutants.** Two of the first three were guesses about what is worse. For the second set we relied on faults we believed to be known from play, and our records cite no source for that.
- **Blinding can leak.** An agent may recognise broken rules from the text alone.
- **The analysis was not fully fixed in advance.** The script for experiment 1 was written while its games were running, after the first six had finished; only the list of finished games had been looked at. The main script for experiment 2 was committed with its plan, but the role analysis, the split by order and the count of quits per round came after the data. Findings marked exploratory are not confirmed.
- **Seats followed the order of joining in experiment 1.** The same persona could have different roles in games meant to be compared, which adds noise.

No game was dropped or re-run in either experiment.

## 9. How to reproduce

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

| what | experiment 1 | experiment 2 |
|---|---|---|
| plan | `PREREGISTRATION.md` | `PREREGISTRATION-2.md` |
| logs of every game | `runs/` | `runs2/` |
| scripts | `analyse.mjs` | `analyse2.mjs`, `roles2.mjs` |
| tables and report | `RESULTS-tables.md`, `RESULTS.md` | `RESULTS-2-tables.md`, `RESULTS-2.md` |
| agent players | 128 | 112 |
| tokens, about | 8.4 million | 7.4 million |
| wall time, about | 18 minutes | 16 minutes |

Token counts and wall times come from our session accounts and are not in the logs. The players' briefing is made by `brief.py` from `personas.md`. Bot results are in each game's `SWEEP.md`, and the pilot of the second game is in `games/chain/pilot-runs/`. New games will differ, because the agents' answers are not deterministic.

## 10. Next steps

1. **Put humans in seats and run the twin test.** Until then we have checked only whether the panel notices faults, not whether it feels as people do.
2. **Balance the roles.** Deal each rider the same ticket state in both rounds, and avoid a stale second round for the TT.
3. **Score quits in the plan.** Leaving a round should count against that round, and players who never saw the other round should be handled by a rule written beforehand.
4. **Use held-out mutants written by somebody else.** Each should name the seat that meets the fault, and we should not see them before the panel does.
5. **Use other vendors' models,** and report each model alone.

If the panel passes a third check, that will be one pass after two failures, and should be reported so.
