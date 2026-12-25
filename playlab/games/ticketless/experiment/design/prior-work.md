# Prior work (searched 25 Dec 2026)
[A] = abstract page opened (via summariser); [S] = search result only, unverified.

## Closest works
1. [Free Lunch for User Experience](https://arxiv.org/abs/2505.22981), 2025 [A]. Persona agents in a game-prototyping study, compared with humans. Differs: no broken-variant check in the abstract.
2. [PREFER](https://arxiv.org/abs/2610.19213), 2026 [A]. Persona playtesters rate experience and guide rule revisions. Differs: refines implemented games; no mutant check seen.
3. [MeepleLM](https://arxiv.org/abs/2601.07251), 2026 [A]. Persona critique from rulebooks. Differs: no turn-by-turn play; validated by community alignment and user preference.
4. [PlayCraft](https://arxiv.org/abs/2611.26624), 2026 [A]. Agent plays, reflects; game is revised. Differs: targets learning progression, not social feelings.
5. [LLMs ... Can Be Testers](https://arxiv.org/abs/2410.02829), 2024 [A]. Agent performance correlates with human difficulty. Differs: difficulty, not feelings.
6. [Breaking Models to Test the Judge](https://arxiv.org/abs/2608.14315), 2026 [A]. Mutation-tests LLM judges. Differs: class diagrams, not players or games.
7. [How Many Agents Does a Usability Study Need?](https://arxiv.org/abs/2612.36825), 2026 [A]. Planted defects measure an agent panel's coverage. Differs: websites, detection, not ratings.
8. [Calibrating the Instrument](https://arxiv.org/abs/2607.00910), 2026 [A]. Pre-registered checks that synthetic ratings order known-valence stimuli. Differs: municipal messages, not rule variants.
9. [EmoSTL](https://research-portal.uu.nl/ws/files/240669304/EmoSTL_Formal_Spatial-Temporal_Verification_of_Emotion_Specifications_in_Computer_Games.pdf), 2024 [S]. Designer emotion requirements verified in temporal logic. Differs: modelled emotions, no LLM personas.
10. [Procedural personas (MCTS)](https://arxiv.org/abs/1802.06881), 2018 [S]. Persona playtesting. Differs: utility functions, no self-report.
11. [Beyond Playtesting](https://arxiv.org/abs/2512.02358), 2025 [A]. LLM agents simulate MMO interventions. Differs: fine-tuned on live player logs.

## Verdict
**Known:** persona LLM playtesters; in-play reflections; simulated quitting (seen in item 11, [S]); seeded defects or mutation to test LLM judges and agent panels; known-valence checks on synthetic raters; executable emotion requirements.

**Not found:** blind play of boring, unfair and confusing rule mutants by the same persona panel, with its ratings accepted only if mutants score below baseline, for an unbuilt multiplayer social game. Per-move feelings plus executable intended-feeling checks in that loop also not found.

Claim the combination and application, not mutation-testing an LLM evaluator. About 20 searches and 18 fetches; no full texts read; patents, industry talks and non-English work barely covered. Absence of evidence is weak.

## Strongest objections
1. **Sensitivity is not validity.** Catching gross mutants does not show that ratings track human fun, or can rank two plausible designs.
2. **Shortcut detection.** Agents may spot "broken rules" from text priors without experiencing anything; blinding can leak through wording or length. Needs subtle mutants, neutral controls (A/A, reskins) and human anchoring.
3. **Weak statistics and circularity.** Agents sharing one model are not independent players; hand-picked mutants and post-hoc thresholds can guarantee a pass. Pre-register, hold out mutants, vary models.

## Known failure modes
- Too positive, cooperative, little frustration: [Sim2Real Gap](https://arxiv.org/abs/2603.11245) [A].
- Personas collapse together: [Chameleon's Limit](https://arxiv.org/abs/2604.24698) [A].
- Drift to a "positive average person": [Behaviour-trace benchmark](https://arxiv.org/abs/2604.08362) [A].
- Results depend on the model; demographic miscalibration: [Lost in Simulation](https://arxiv.org/abs/2601.17087) [A].
- Changing the condition also changes the simulated user: [Illusion of Intervention](https://arxiv.org/abs/2605.20767) [A].
- Sycophancy (assistants generally): [Sharma et al.](https://arxiv.org/abs/2310.13548) [A].
- Play weaker than average humans: [Testers paper](https://arxiv.org/abs/2410.02829) [A].
