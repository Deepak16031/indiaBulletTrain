# Party train: the transport (version 1)

What a browser needs to reach a coach. The game messages themselves (everything a coach says and understands after
`hello`) belong to the engine: see the message reference at the top of `src/party/engine.js`. The server only hosts the
engine: it adds nothing to those messages and removes nothing.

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

- every message is one JSON object with a string `t`, at most 16 KB (16,384 bytes of UTF-8). It goes to the engine as it is. The types `hello`, `join`, `gone` and `tick` are the host's own and are refused from a browser. A `pid` field is overwritten.
- the text `{"t":"ka"}` (exactly these 10 characters) is answered with the same text by Cloudflare itself. It does not wake the coach and costs nothing: use it as the keepalive, every 25 to 30 seconds, and to notice a dead connection. The engine's `ping` is for the clock (`pong { now }`): once after joining is enough.
- `flags` comes again when the owner has moved a switch (within about five minutes of the change, or at the next thing that happens in the coach). Obey it at once. While the switch for this coach's voice is off the server refuses `voice` and `rtc` with `{ t: "err", code: "voice" }`, whatever the coach was told when it began.
- the same key on a second socket: the first one gets `moved` and is closed with 4001. The seat stays.
- a closed socket is a `gone` for the engine. The rider's record (wallet, stamps, ...) waits for the return with the same key to the same coach; the seat only while nobody else has taken it.

Host errors, all `{ t: "err", code }` (the engine has codes of its own; `version` and `ended` exist on both sides and mean the same): `hello` (something else came before hello), `bad` (not JSON, no `t`, a host-only type, binary), `big` (over 16 KB), `garbage` (the fifth bad or big message; one is forgiven per minute), `flood`, `key`, `version`, `busy` (`why: "train"`: the train is full; `why: "addr"`: too many boardings from this address in ten minutes), `off`, `voice`, `ended`. Every other `err` comes from the engine.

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
- An address is counted in memory under a mark, never written to storage and never logged. No names, keys, codes or signalling are logged.

## For tests only

Where the variable `TEST_HOOKS` is `1` and the address is `localhost` or `127.0.0.1` (never on the deployed site; `node server/test.mjs` proves it), the query of a coach address may carry `skew` (ms added to that train's clock), `save`, `linger`, `hello` (seconds), `cap`, `boards`, `addr`, and `?debug` and `?abort` work, as do `GET /api/debug/stats` and `/api/debug/train?train=<dep>`.
