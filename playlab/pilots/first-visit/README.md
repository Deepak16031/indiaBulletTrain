# Eight AI personas open the site for the first time (26 December 2026)

The Ticketless pilot (`games/ticketless/3d-pilot/`) put personas inside the game. This one starts earlier: on the site's first screen, with one sentence of context and no task.

> A friend sent a link on WhatsApp with the words "India's bullet train in 3D, look at this". Nothing else.

Each persona had a phone-sized page of the real site (`tools/tl-seat.mjs --from start`), whose clock stands still while the agent thinks, a picture of the screen for every look, and taps, a joystick and waits as actions. They were told to stay as long as that person really would, and that closing the page is a good result. At the end: what do you think this page is and who made it, what did you look for and not find, and the exact words you would send a friend.

These are AI readers, not people. Their marks are not evidence of anything; each remark is a lead, and a lead counts only once somebody has reproduced it on the page.

## Numbers

| Visitor | Actions | Mean "want to go on" | Overall | Ended | First tap after the opening | Reached the game |
| --- | --- | --- | --- | --- | --- | --- |
| Riya | 36 | 4.06 | 4 | survey | Ride together | yes, 4th action |
| Arjun | 17 | 3.12 | none | closed the page | Look at it (the train), then the cab | yes, then quit in it |
| Meera | 38 | 3.55 | 4 | survey | Look at it (the train) | no: took the cook's job |
| Kabir | 46 | 3.13 | 4 | survey | Ride together | yes |
| Sana | 33 | 2.91 | 3 | survey | Look at it (the train) | yes |
| Dev | 45 | 2.87 | 3 | survey | Ride together | yes, 4th action |
| Sunil | 73 | 4.01 | 4 | survey | Surat, his own city, on the map | yes, after 35 actions |
| Zoya | 42 | 3.64 | 4 | survey | Ride together | yes |

330 actions. Four of eight pressed the yellow "Ride together" as their first tap, three "Look at it", one his own city. Seven reached the game. Three (Riya, Dev, Zoya) went straight into the coach and never looked at the train from outside, which is what the friend's message was about.

## What they liked

The train from close ("the first view of the train, after the flight down from the map"), the driver's cab ("sit in the driver seat and touch the nimbu mirchi, you will laugh"), their own city's station ("see our Sabarmati station in it!"), the coaches ("the giant ludo board, the sleeping dog, the puris on the table"), and the game's one idea ("you hiccup if you have no ticket").

What they would send a friend is in `SURVEYS.md`; none of the seven messages mentions construction progress, which is what the site began as.

## What it found

| # | Found | Who | Checked by hand | State |
| --- | --- | --- | --- | --- |
| 1 | Boarding looks like it failed: "I pressed board and I am looking at fields from the sky. Where is the train and the little guys" | Riya, Kabir, Dev, Meera, Zoya, Sunil | Yes, on the live site: for 5 to 8 s after "Join the train" the view is still flying down while the coach's controls and "Welcome aboard" are already on the screen (`boarding.jpg`: 1.5 s, 3 s, 10 s) | Fixed: during the flight one line only ("Boarding"), the controls once inside; inside 2.5 s after the tap from the map (2.8 s with the processor slowed six times) |
| 2 | "Inside" asks for a ticket instead of showing the inside: "I pressed Inside to see the seats and got a ticket form and then a page of warnings"; no way "to just sit inside at the window alone" | Sana, Meera, Arjun | | Fixed: "Inside the coach" boards alone at once; the name and "Bring friends" are offered inside |
| 3 | The text before boarding: "wall of rules", "two pages of text before getting inside"; "strangers, screen recording, OTP: I went back the first time" | Riya, Arjun, Meera, Zoya, Dev, Kabir | | Fixed: two lines beside the button; the rest is one tap away under "House rules" |
| 4 | Nobody can say who made it. All seven who answered guessed a fan or a small team; two could not tell whether it is official: "is it from the railway or not, I do not know" | Sunil, Kabir; all seven | | Fixed: "Independent fan model, not by or for NHSRCL. Train and passengers are simulated." on the first screen and on the ticket |
| 5 | Words nobody explained: "Line 508", "deck up", "Your letters", "chillar", "Statue every 4 minutes" | Sana, Meera, Riya | | Fixed: "Bullet train, Mumbai to Ahmedabad: 508 km" under the name, "viaduct built", "play money" under chillar; "Your letters" is now "Initials, if you like" |
| 6 | The first seconds: "first it was just a map with nothing to press"; "the map at the start was boring" | Zoya, Kabir, Dev | | Fixed: the first button could be tapped after 3.35 s, now 2.27 s, and any tap ends the opening |
| 7 | An order vanishes: "I paid 8 chillar for gota with chai and never saw it" | Sunil | | Fixed: the food or drink is in the figure's hand and a line says so |
| 8 | A station with nothing to see: "in Surat, my own city, there was no station to see, only fields"; "the station building at Ahmedabad: I saw only the track and houses" | Sunil, Meera | | Partly a real defect: Surat and Ahmedabad have station models, but they loaded late. They load at the tap now, and the card says what one is looking at |
| 9 | The share arrow "showed me nothing" | Riya | | Real: where the browser cannot share or copy, nothing was shown. Now "Link copied", or the link itself to press and hold |
| 10 | Simulated or real? "I never understood if the riders were real people or fake"; "that the others are simulated I found only by luck" | Zoya, Meera | | Partly: the coach now says "Just you and a simulated crew" at the top |
| 11 | With real friends only: "against bots I would get bored after a couple of matches" | Riya, Kabir, Sana, Dev, Zoya | | Not a defect: it is what the game is for |

One limit of the tool showed too: the seat could not keep a button pressed, so "Hold to pour" failed for Meera and she was told her chai was "way off". That is our fault, not hers; the seat has a `hold` action now.

## Second visit, after the fixes (morning of 26 December)

The same eight personas, each again a first-time visitor with the same one line of context.

| Visitor | Actions | Mean "want to go on" | Overall | First visit: mean, overall |
| --- | --- | --- | --- | --- |
| Riya | 70 | 4.29 | 4 | 4.06, 4 |
| Arjun | 8 | 3.38 | 4 | 3.12, closed the page |
| Meera | 15 | 3.53 | 4 | 3.55, 4 |
| Kabir | 68 | 3.96 | 4 | 3.13, 4 |
| Sana | 29 | 3.31 | 3 | 2.91, 3 |
| Dev | 20 | 3.15 | 3 | 2.87, 3 |
| Sunil | 73 | 4.48 | 5 | 4.01, 4 |
| Zoya | 53 | 3.81 | 4 | 3.64, 4 |

336 actions, mean 3.98 (3.48). One run each and many changes at once, so the marks say only that nothing got worse. What can be checked:

- Nobody thought boarding had failed (six of eight the first time), and nobody mentioned a wall of text before it.
- All eight said, unasked for the wording, that it is a fan's work and not the railway's: "not by the government, it was written on top". Nobody could say who the fan is, which is as intended.
- New: "Look at it" showed "only fields from very high up, no train" (Arjun, Meera, Dev). Checked on the live site with a running clock: the view flies down and the train is in the picture within 3 seconds. The seat stops the clock after a fraction of a second, so they looked at a frame from the middle of the flight. This one is the tool's doing, not the page's.
- Still there: the share arrow "showed me nothing" (Riya, Kabir), a samosa paid for and not seen (Kabir), "Shortcut Uncle is not playing this round" after a whistle was spent on him (Riya, Sunil).

## Files

- `SURVEYS.md`, `SURVEYS-2.md`: the eight end surveys of each visit, whole.
- `logs/<name>.jsonl`, `logs-2/<name>.jsonl`: every look and action with the screen's texts, the feeling and mood. Pictures are not kept here.
- `briefsite.py`: the instruction given to each visitor.
- `boarding.jpg`: the live site 1.5 s, 3 s and 10 s after "Join the train", and the local copy at 10 s.
