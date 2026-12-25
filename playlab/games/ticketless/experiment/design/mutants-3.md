# Six faults with a source

Searched 26 December 2026. "Opened" = the page was fetched and read through a summariser, so check a quote before printing it; "page read" = I read the page image itself; "not opened" = seen in a search result or cited by an opened page only.

Rule set `v2-m3-<name>`; pairs `p-m3-<name>-1` (fault first) and `-2` (normal round first), both with `sameTT` and `sameTickets`. Everything not named stays as in `v2`. Each round's screens state its real rules, in the goal lines or one line below them. Count only the seat named here.

| name | seat | subtle |
|---|---|---|
| `jolt` | all | no |
| `idle` | ticket holders | no |
| `hopeless` | ticketless riders | no |
| `sealed` | TT | no |
| `fine` | the caught | yes |
| `options` | riders | yes |

## jolt: chance overrides the choice
- **Source:** Keith Burgun, "Randomness and Game Design", Game Developer, 2014. Opened: https://www.gamedeveloper.com/design/randomness-and-game-design . Chance between a choice and its result gives "unreliable feedback": "You may have played perfectly, and still lost." An essay about strategy games, and disputed: a reply on the same site defends such chance (not opened).
- **Rule:** in every step each person has a 50% chance that the chosen move does not happen and they land in another coach, picked by chance. A lost check, fake hiccup or whistle is not used up. Choosing an excuse is spared.
- **Seat and moment:** all, from the first step on; nearly everybody loses a move within three steps.
- **Expect:** everybody prefers the normal round, because in this one their choices do not count.

## idle: a seat without a decision
- **Sources:** Greg Costikyan, "I Have No Words & I Must Design", 1994. Opened: https://memento-mori.com/costik . Without real decisions "the choice is bogus". Leigh Alexander's report of Sid Meier's GDC 2012 talk "Interesting Decisions", Game Developer, 2012. Opened: https://gamedeveloper.com/design/gdc-2012-sid-meier-on-how-to-see-games-as-sets-of-interesting-decisions . The talk itself: not opened.
- **Rule:** ticket holders can only stay or walk: no stamp, fake hiccup, bolt or tip. Who earns a ticket with stamps becomes such a holder.
- **Seat and moment:** ticket holders, from the first step to the last.
- **Expect:** ticket holders prefer the normal round, because here nothing they do matters.
- **Side effect:** without fakes every hiccup is true, so the TT's work is easier. Unlike sit-out, it hits riders who were never caught, and they can still walk.

## hopeless: a role that cannot win
- **Sources:** Jonathan Degann, "The Frustration Factor", The Opinionated Gamers, 2011. Opened: https://opinionatedgamers.com/2011/03/23/jonathan-degann-the-frustration-factor/ . "A player always needs to feel he can make headway." Caleb Compton, "Avoiding Helplessness: The Worst Feeling in Games", Game Developer, 2019. Opened: https://www.gamedeveloper.com/design/avoiding-helplessness-the-worst-feeling-in-games . Jenova Chen, "Flow in Games (and Everything Else)", CACM 50(4), 2007: first page read; the passage on challenge beyond ability is known to me only from a search result.
- **Rule:** the ticketless hiccup in every step after the first, stamps never become a ticket, nobody can bolt, and the TT has 8 or 9 checks instead of 2 or 3. Bots: 99 to 100% of the ticketless are caught (normal: 55 to 57%).
- **Seat and moment:** ticketless riders; they can read it in the first step and hear it from the second hiccup on.
- **Expect:** ticketless riders prefer the normal round, because here they are doomed from the start.
- **Side effect:** the round is shorter (69 s against 84). For the TT it is easy.

## sealed: no feedback after an action
- **Sources:** Alita Kendrick, "10 Usability Heuristics Applied to Video Games", Nielsen Norman Group, 2019. Opened: https://www.nngroup.com/articles/usability-heuristics-applied-video-games/ . "Feedback is particularly important so that players know whether their interaction was executed." Chen 2007 (above, first page read) lists "direct, immediate feedback" among the components of flow. Pinelle, Wong and Stach, "Heuristic Evaluation for Games", CHI 2008: not opened (both links were dead).
- **Rule:** a check counts at once, but nobody, the TT included, learns the result until the round ends. The checked rider plays on; stamps no longer save them. The TT cannot check the same person twice.
- **Seat and moment:** the TT, from the first check until the round ends.
- **Expect:** the TT prefers the normal round, because here a check has no visible result.
- **Side effect:** a ticketless rider who was checked knows that it is over and still has to play.
- **Weakness:** the TT has only 2 or 3 checks and the last one ends the round, so the time without an answer can be short.

## fine (subtle): what you had is taken away
- **Sources:** Jamie Madigan, "Level Drain and Loss Aversion in D&D", The Psychology of Games, 2022. Opened: https://www.psychologyofgames.com/2022/06/level-drain-and-loss-aversion-in-dd/ . Players "HATED losing levels way more than they even enjoyed gaining them". It cites Geoffrey Engelstein, *Achievement Relocked: Loss Aversion and Game Design*, MIT Press, 2020: not opened.
- **Rule:** everybody starts the round with 20 chillar; a rider who is caught loses all chillar of the round. The team's +10 still comes on top at the end.
- **Seat and moment:** the caught, on the screen that tells them that they are caught.
- **Expect:** some of the caught, those who care about points, prefer the normal round.
- **Weakness:** nobody meets it who is not caught (in bot games 43% of the ticketless); the others only read the threat.

## options (subtle): too many choices that make no difference
- **Sources:** Sheena Iyengar and Mark Lepper, "When Choice is Demotivating", Journal of Personality and Social Psychology 79(6), 2000. First page read: https://faculty.washington.edu/jdb/345/345%20Articles/Iyengar%20&%20Lepper%20(2000).pdf . People offered 24 or 30 options were less satisfied with their choice than people offered 6. Not about games. Lewis Pulsipher, "How Many Choices is Too Many?", Game Developer, 2011. Opened: https://gamedeveloper.com/design/how-many-choices-is-too-many- . Anecdotal. The effect is debated: Scheibehenne and others found it only in some conditions (not opened).
- **Rule:** every stamp needs a choice among 24 designs, all worth the same, and the caught choose among 12 excuses instead of 3.
- **Seat and moment:** riders, at their first stamp, usually in the first step.
- **Expect:** some riders, those who want to be quick, prefer the normal round.
- **Weakness:** a language model reads 24 words without effort, so a miss here says little about people.

## Looked at and left out
- **Kingmaking:** the only clear statement of the harm I opened was a wiki quoted at https://www.skeletoncodemachine.com/p/kingmaking , and designers defend it (Cole Wehrle, GDC talk "King Me", not opened). It is hard to meet within 100 seconds.
- **One player directs the others ("quarterbacking"):** well described in search results (not opened), but it comes from people's behaviour, not from a rule.
- **Elimination, long waits:** already built as sit-out and wait.
- **Runaway leader:** too close to `hopeless`.
