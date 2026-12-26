# Party train: the transport (version 1)

What a browser needs to reach a coach. The game messages themselves (everything a coach says and understands after
`hello`) belong to the engine: see the message reference at the top of `src/party/engine.js`. The server only hosts the
engine: it adds nothing to those messages and removes nothing. The one thing it does by itself is to pass on where
riders are on the floor and their gestures (`mv`, `em`, `at`: see "Walking about" below).

Times are seconds since 1970 (fractions allowed). `<dep>` is a train: its departure in seconds, as `timetable.at(now).dep` gives it.
All addresses are on the site's own origin. Everything is JSON.

## Before joining

| Request | Answer |
|---|---|
| `GET /api/health` | `{ ok: true, v, now }` |
| `GET /api/flags` | `{ party, voice, publicVoice, v }`. `party: false`: no multiplayer, offer the solo coach. `voice: false`: no voice anywhere. `publicVoice` is true only when the owner has switched it on and TURN keys exist. `v` is the engine's version. |
| `GET /api/trains` | `{ now, v, trains: [{ dep, arr, dir, from, to, open, aboard, coaches }] }`: the train on the line and the next two. `open`: its coaches can be joined now (from 30 min before the departure to 4 min after the arrival, when the engine closes its rooms). `aboard`: people connected, all coaches; `coaches`: coaches with somebody in them. May be up to 15 s old. |
| `GET /api/seat?train=<dep>` | `{ train, coach: "c7" }`: the public coach to join (the fullest that has a free seat), or `{ full: true }` when the train is full. |
| `GET /api/ice?train=<dep>&coach=<coach>` with header `Authorization: Bearer <key>` | `{ ice: [...], turn, relayOnly, ttl }`. `ice` goes into `RTCPeerConnection({ iceServers })`. Empty when this coach has no voice. `turn: true`: the list holds TURN credentials that last `ttl` seconds; they are given only to a rider connected to that coach, at most once a minute. `relayOnly: true` (every public coach): use `iceTransportPolicy: 'relay'`. Without the header the answer is the public part only. |

Errors: `{ error }` with status 404 (no such train or address), 410 (`gone`: the train is over), 425 (`early`), 429 (`slow down`: too many requests from one address; wait a few seconds), 503 (`off`: `PARTY` is off).

Each of these costs the owner one request of a small daily allowance. Ask `/api/trains` when the boarding card opens, not on a timer; read `/api/flags` before joining. While connected the coach itself sends `flags` (below), so no polling is needed.

## A coach

`wss://<host>/api/coach/<dep>/<coach>`

- `<coach>` is `c1` to `c40` for a public coach (6 seats; take the one `/api/seat` names), or `p` + 32 hex digits for a private party (8 seats): the first 32 hex digits of SHA-256 of `'line508-party:' + code` (`roomOf()` in `src/party/id.js`). The code itself never goes to the server. A party nobody else has joined is simply an empty coach.
- The upgrade is refused with the statuses above (a browser only sees that the socket failed: check `/api/trains` first), and with 403 for a page of another origin.

First message, within 15 seconds:

    { "t": "hello", "key": "<the rider's key>", "name": <as the engine wants it>, "v": 1 }

- `key`: 22 to 128 characters of `A-Z a-z 0-9 _ -` (the 32 hex digits of `rider.key` fit). The server makes the rider's identity from it (16 hex digits of its SHA-256). Neither the key nor that identity is ever sent to anybody; people know each other by seat number. Whoever has the key is that rider, so it must not leave the browser.
- `v` must be the engine's version (`V`), else `{ t: "err", code: "version", v }` and close 4002: load the page again.

The server answers with `{ t: "flags", party, voice, publicVoice, v }` and then whatever the engine says to a join: `welcome`, or `full` (close 4003), or an `err` (close 4004 for `closed`, else 4008). From then on:

- every message is one JSON object with a string `t`, at most 16 KB (16,384 bytes of UTF-8). It goes to the engine as it is (`mv` and `em` do not: see below). The types `hello`, `join`, `gone` and `tick` are the host's own and are refused from a browser. A `pid` field is overwritten.
- the text `{"t":"ka"}` (exactly these 10 characters) is answered with the same text by Cloudflare itself. It does not wake the coach and costs nothing: use it as the keepalive, every 25 to 30 seconds, and to notice a dead connection. The engine's `ping` is for the clock (`pong { now }`): once after joining is enough.
- `flags` comes again when the owner has moved a switch (within about five minutes of the change, or at the next thing that happens in the coach). Obey it at once. While the switch for this coach's voice is off the server refuses `voice` and `rtc` with `{ t: "err", code: "voice" }`, whatever the coach was told when it began.
- the same key on a second socket: the first one gets `moved` and is closed with 4001. The seat stays.
- a closed socket is a `gone` for the engine. The rider's record (wallet, stamps, ...) waits for the return with the same key to the same coach; the seat only while nobody else has taken it.

Host errors, all `{ t: "err", code }` (the engine has codes of its own; `version` and `ended` exist on both sides and mean the same): `hello` (something else came before hello), `bad` (not JSON, no `t`, a host-only type, binary), `big` (over 16 KB), `garbage` (the fifth bad or big message; one is forgiven per minute), `flood`, `key`, `version`, `busy` (`why: "train"`: the train is full; `why: "addr"`: too many boardings from this address in ten minutes), `off`, `voice`, `ended`. Every other `err` comes from the engine.

## Walking about

The host's own messages: the engine never sees them and its version does not change. There are none in the solo coach.
(During a round of Ticketless the host tells the engine where riders probably are, which it works out from their `mv`: see below. The messages stay as they are.)

| A browser sends | Everybody else in the coach gets |
|---|---|
| `{ t: "mv", x, z, r, a, s }`: "I am going to (or am at) this point of the floor". A target, not a stream | `{ t: "mv", seat, x, z, r, a, s }` |
| `{ t: "em", k }`: a gesture | `{ t: "em", seat, k }` |

- `x`, `z`: finite numbers, cut to `|x| <= 2.4` and `-87.2 <= z <= 112.2`: the floor of all eight coaches of the walkable train as one. `z` counts from the middle of the Adda (coach 4 of 0..7), forward is plus, and coach `i` is centred at `(4 - i) * 25` (`src/party/coaches.js`). `r`: facing, radians, brought into -PI..PI. All three rounded to 2 decimals.
- `a`: `walk`, `stand`, `sit` or `run`. `s`: a seat, a whole number 0..899, or -1. The Adda's seats are 0, 1, 2 ...; those of another coach `i` start at `100 * (i + 1)`. `k`: `wave`, `yes`, `no`, `jump`, `dance`, `clap`, `cheers` or `sit`.
- During a rollout: a page from before the train was connected knows one coach. It shows a rider who is elsewhere standing at that end of the Adda, and a seat it does not know as standing. An older server cuts `z` to 12.2 and drops an `mv` with a seat above 63, so the server goes first or together with the page.
- `seat` is the sender's seat in the engine (1..8), set by the server. Anything else in the message is left out.
- All five fields of `mv` are needed. A message with a missing or wrong value, or from a socket without a seat, is dropped without an answer.
- Per socket: `mv` a burst of 8, then 5 a second; `em` a burst of 3, then 1 a second. More are dropped without an answer and without a strike (the limits for all messages, below, count them too). Send the newest target later rather than every step.

After `welcome` a rider gets `{ t: "at", list: [{ seat, x, z, r, a, s }] }`: the last place of everybody else aboard who has sent an `mv` (an empty list when nobody has). Replace what you knew with it.
A place is forgotten when its rider's socket closes (`leave` says so), also after a restart of the coach that dropped the sockets: whoever comes back says `mv` again. A second tab with the same key takes the rider's place over for the others; it is not told it itself.

## Ticketless

The hiccup game (private parties and the solo coach). Its messages are the engine's, all of type `tl`; the host treats them like any other. The reference, with every field, is the comment at the top of `src/party/ticketless-shared.js`; `reduce()` there keeps a browser's copy of the round. The engine's version stays 1: an older page ignores `tl`, and a page that finds no key `tl` in `welcome` is on an older server and does not offer the game.

**Browser to engine**, `{ t: "tl", do, ... }`: `start`; `join { on }`, `again { on }`; `quit`; riders: `hic`, `stamp { coach }`, `tip { seat }`, `bolt`, `pass { seat, d }` (the ticket to somebody without one, once), `block { gate }` for who is caught or has a ticket, and once caught `excuse { pick }`; the TT: `check { seat, d }` (`d`: the distance on the TT's screen: it counts), `whistle { coach }`; the TT or the rider in the ring: `off`. (`call` is kept for later and answered `what`.)

**Engine to browsers**, `{ t: "tl", ev, ... }`:

| To | `ev` |
|---|---|
| everybody aboard | `open`, `play`, `sum` `{ tl }`: a phase begins, with the whole public round. `in { in }`, `left { seat }`, `tt { tt }`, `over`. `hic { seat }`, the same bytes real or fake. `go { seat, x0, z0, x, z, v, at, to }`: a simulated player walks. `ring { seat, until }`, then `off { seat, why }` (`ran`, `bolt`, `door` or `left`; it says nothing about tickets), `valid { seat }` or `caught { seat, line }`. `excuse { seat, pick }`, `bolt { seat, until }`, `whistle { coach, until }`, `block { seat, gate, until }` (`seat: null` while its holder is not caught: that one has a ticket; the holder alone gets it again with the seat) |
| the riders of the round | `stamp { seat, coach }` |
| one rider | `paid { seat, n }`: whom you pointed at is caught |
| everybody in that coach, and the TT | `pass { coach }`: a ticket changed hands there. No names before the summary |
| one player | `you { you }`: their own part, always whole; only a rider's says who has no ticket. `flash { coach }`: to the TT |

- `welcome.tl` is null, or the public round plus `you`: whoever comes back within 10 s goes on from it.
- Also `wallet` with `why: "ticketless"` once a round, and `err` with `playing`, `few`, `late`, `far`, `early`, `spent`, `phase`, `shared` or `shut`.
- **Secrets.** Who has a ticket is told to riders only. Nothing sent to the TT or to somebody who only watches may differ with it before `sum`; of a ticket that is given away they learn the coach.
- **Places.** While `state.tl` is there the host calls `apply(state, ev, now, pl)` with `pl = { <rider id>: { x, z, slack, tx, tz, sure } }`: an estimate that moves towards the last `mv` at walking or running speed (`track` and `placeAt` in `src/party/coaches.js`); `stand` and `sit` count at once. A rider who has not said `mv` on this socket is not in it, and is too far away for whatever they want to do; the page says where they are when the round begins and after a reload. It is kept with the socket, never in the engine's state. The estimate knows no furniture, no shut doors, no coach that still loads and no bolt, so after a tap it can be a whole coach away from the figure (`sure: false`). Therefore the page's word goes first: a `check` or a `pass` with a `d` within reach is never `far`. The engine refuses a check only through a shut door, from a place nobody knows, or without a `d` beyond its own estimate. Whoever forges a `d` wins play money: that is accepted.
- **Traffic.** The game needs no limits of its own. The busiest second is about 7 messages from one page (4 `mv` with the stick held down, 3 `tl`) and, with eight players, about 50 to each page (28 of them `mv`). `node server/test.mjs` plays that second.

## Chain pulling

The second game, wired like Ticketless, with messages of type `cp`; never both games at once. Every field is in the comment at the top of `src/party/chain-shared.js`; `reduce()` there keeps a browser's copy. A page that finds no key `cp` in `welcome` is on an older server. Who pulls is told only to the puller (`ev: "you"`); the `stop` event does not say in which coach: each player reads that, and who was with them, in their own `you.seen`. The train itself does not stop: a page lets its own view brake and catch up.

**Browser to engine**, `{ t: "cp", do, ... }`: `start`; `join { on }`, `again { on }`; `quit`; the puller: `pull { coach }`, `pass`; after the stop: `say { seat, kind: "vouch" | "blame" }`, `point { seat | 0 }`.

## Close codes

| Code | Meaning | What the page does |
|---|---|---|
| 4000 | no `hello` in time | a bug: do not retry |
| 4001 | `moved`: the same key joined on another socket | "riding in another tab"; do not reconnect by itself |
| 4002 | wrong version | load the page again |
| 4003 | `full`: no free seat in this coach (or too many sockets on it) | ask `/api/seat` again |
| 4004 | `ended`: the trip is over, the coach is deleted | the next train |
| 4005 | `off`: the owner has switched multiplayer off | the solo coach |
| 4006 | bad key | a bug: do not retry |
| 4008 | `refused`: the engine did not seat this rider (its `err` came just before) | a bug: do not retry |
| 4009 | `busy`: the train's limit or this address's limit | the solo coach; try again in a minute at the earliest |
| 4010 | `restart`: the coach came back from a restart without this rider | reconnect now and say hello again |
| 1008 | `garbage` or `flood` | a bug: do not retry |
| 1009 | a message over 64 KB | a bug: do not retry |
| 1006, 1001, 1011, 1012 | the connection or the server went away (also after a deploy, up to five minutes later) | reconnect with a growing pause (1 s, 2 s, 4 s ... 30 s) and say hello again: the seat is there |

## Limits

- A message: 16 KB. Over 64 KB closes the socket.
- Messages per socket: a burst of 150, then 50 a second; more are dropped without an answer, and a socket that keeps flooding is closed. (The engine has its own, much lower, limits per kind of event.)
- Sockets per coach: its seats + 4. People per train: 300 (a rider coming back to a seat always gets in).
- Per address (an IPv4 address, or the first 64 bits of an IPv6 address): 120 coach sockets or seat requests in a burst, then 2 a second; 40 boardings per train in ten minutes. Generous on purpose: many phones share one address.

## What the server keeps

- Per coach: the engine's state, until the trip is over: deleted when the engine says `phase closed` (4 min after the arrival; everybody still connected is closed with 4004), or 5 min after the arrival if nobody is there to hear it. After a crash or a forced update a coach goes on from its last write, which is at most 25 seconds old; riders whose join was lost are closed with 4010 and join again.
- Per train: how many people sit in which coach. A private party appears there under a mark from which it cannot be joined.
- An address is counted in memory under a mark, never written to storage and never logged. No names, keys, codes, signalling or movements are logged.
- Where riders are on the floor is kept with their sockets only: never in storage, never in the engine's state. The same goes for the estimate a round of Ticketless uses.

## For tests only

Where the variable `TEST_HOOKS` is `1` and the address is `localhost` or `127.0.0.1` (never on the deployed site; `node server/test.mjs` proves it), the query of a coach address may carry `skew` (ms added to that train's clock), `save`, `linger`, `hello` (seconds), `cap`, `boards`, `addr`, and `?debug` and `?abort` work, as do `GET /api/debug/stats` and `/api/debug/train?train=<dep>`.
