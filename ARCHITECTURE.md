# LINE 508: a 1:1 world of the Mumbai-Ahmedabad bullet train

**Idea.** One continuous real-scale world, from orbit to rail head, on the surveyed alignment.
*What has been built is concrete. What has not been built is light* (a luminous blueprint of the same geometry).
A date slider turns light into concrete, 2021 to 2029. You can fly, follow, or ride.

**Honesty rule.** Every number on screen comes from `public/data/progress.json` with a source and date.
Reported facts, and things modelled to match reported totals, are always told apart. Never invent a figure.

## Stack
Three.js 0.187 (WebGL2, reversed-Z float depth), native ES modules, import map, **no bundler**. Runs from any static server.
Assets are built by scripts: `pipeline/*.py` (geodata), `assets/src/*.py` (headless Blender 5.3). Never hand-edit outputs.
No runtime network calls except same-origin files. No remote textures. Files over 100 KB of data live in `public/`.

## Coordinates
Metres. +X east, +Y up (0 = sea level), +Z **south**. Origin lat 21.08, lon 72.95.
`x = N cos(lat) dlon`, `z = -M (lat - lat0)` with M = 6343624, N = 6385500 (radians).
"abs" coordinates are JS doubles. The scene uses a **floating origin** `ctx.origin` snapped to 4096 m:
scene position = abs - origin. Anything placed in the world is parented to `ctx.anchor(absX, absZ)`, which core re-bases.
Procedural patterns must have periods that divide 4096 m, so they survive a re-base.
Earth curvature is applied globally in the vertex shader (patched `project_vertex`), so custom ShaderMaterials
must `#include <project_vertex>` and never write their own gl_Position.

Chainage `s`: metres from Mumbai BKC (0) to Sabarmati (~508 700). The train direction "north" is increasing `s`.

## Model contract (Blender -> `public/models/*.glb`)
- glTF, Y up, metres. **+Z = increasing chainage (forward)**; right-hand side when facing forward is **-X**.
- Origin on the line centre, **y = 0 at rail top**. Track centres at x = +-2.25. Deck is 12.2 m wide.
- No textures. Colour comes from named materials (list below); engine swaps them by name for its own PBR/night materials.
- Vertex colour attribute = baked ambient occlusion (white = open, multiplied in the engine). Bake with Cycles/`bake` or a ray-cast script.
- Bevel edges that catch light. Merge meshes by material per named node. No n-gon artefacts, normals outward, no z-fighting.
- Named empties for logic: `light_*`, `anim_*`, `cam_*`.
- Shared material names: `concrete`, `concrete_dark`, `steel`, `steel_painted_blue`, `steel_painted_yellow`, `steel_painted_red`,
  `glass`, `glass_dark`, `roof_white`, `roof_metal`, `floor`, `platform_edge`, `sign_yellow`, `sign_blue`, `light_warm`, `light_cool`,
  `light_red`, `train_white`, `train_green`, `train_stripe`, `train_grey`, `rubber`, `soil`, `foliage`, `wood`, `accent` (per-model base colour).
- After a build: `node tools/squeeze.mjs <name>` packs the file with meshopt to well under half its size (0.5 mm grid, normals within 0.03 degrees). Blender cannot read a packed file; `node tools/squeeze.mjs --open <name> out.glb` writes a plain copy, which the review scripts (`*_render.py`, `render_linekit.py`, `verify_linekit.py`) need.
- Verify by looking: `tools/mcp-probe.mjs` drives the Rust Blender MCP (`look` gives labelled multi-angle sheets). Iterate until it is good.

## Runtime contract
`src/main.js` builds `ctx` and calls each module:

    export async function create(ctx) { return { update(dt, t) {}, dispose() {} } }

`ctx`: `renderer, scene, camera, line, data, origin, anchor(x,z), env, clock, quality, director, bus, uniforms, loadModel(name), mat(name)`
- `ctx.line.at(s, out)` -> `{x,y,z, tx,ty,tz, nx,nz, ground, kind}`; y = rail top; t = unit forward; n = unit right; kind = viaduct|tunnel|bridge|station.
- `ctx.env` -> `{sunDir, sunColor, night (0..1), hour, weather, fog}`
- `ctx.clock.date` -> decimal year currently shown (2020.9 .. 2029.99). `ctx.uniforms.uDate` mirrors it.
- `ctx.director` -> camera modes and tours: `orbit | chase | cab | window | nose | track | drone`, `goTo(id)`, `play(tour)`.
- `ctx.bus` -> tiny event emitter: `date`, `mode`, `place`, `hour`, `progress`, `ready`, `mod`.

## Loading
Two stages. **Ready** means the whole line from space can be used: terrain, sky, line (as light), stations (labels), sites (their data), post, ui. That is about 1.4 MB with brotli.
Then, with the world on screen: track kit, train, life, one after another. `?shot` loads everything first, so pictures never depend on the network.

- `src/core/net.js` starts all downloads of the first view at once, each file once, and counts their bytes. `ctx.loading` = `window.LINE_LOADING` = `{ value 0..1, label }`, only rising; `progress` is sent with `[name, value]`.
- `src/core/first.js` lists those files with their sizes. `node tools/first.mjs` writes it, and the `modulepreload` lines in the head of `index.html`; `tools/pack.mjs` does both for `dist/`. Run it after adding a module to the first view.
- `mod` (name) is sent when a late part is complete and its shaders are compiled: `sites`, `track`, `train`, `life`. `ctx.need(name)` gives a promise for one and moves it to the front (null when it is not part of the page). `ctx.train` does not exist before that.
- Work that arrives later takes turns: `await turn()` (`src/core/turns.js`) before each piece of a few milliseconds. `src/core/warm.js` compiles shaders before they are first drawn.

**The opening loads what people open first** (`src/core/rehearse.js`): behind the loading picture the camera really goes to the map, to today's train and to a seat in the party coach, and stays at each until everything there is loaded and drawn once. `src/core/soon.js` lists the files of each step (run `node tools/first.mjs` after a change). It opens after 10 s at the latest on a fast line, about 3.5 s on a later visit; below 7 Mbit/s or with data saver it waits for the map only. "Tap to start" ends it early. `node tools/loading-check.mjs` measures all of it.

**The loading picture** (`src/ui/loader.js`) is a classic script at the top of `<body>`, with its own styles, so that it moves before anything else has arrived. It draws in a worker and stays smooth while the page is busy (without OffscreenCanvas it draws on the page). The title counts from Line 0 to Line 508. `startLoader({ font })` gives `progress(0..1, label)` and `finish(route)`.
`src/ui/opening.js` feeds it from `net.js`, and offers to load the page again when a download has failed. When the world has drawn its first picture, `ui.js` calls `LOADER.open(points)` with the line's place on the screen, and the loader's track bends into exactly that shape. Its jokes and figures are in `LINES`: keep them true.

**The graphics setting** (`src/core/graphics.js`): Quality, Balanced and Performance. Its table holds every number that differs between them, for computers and phones; do not add such numbers elsewhere. `ctx.quality` is the row in use, changed in place, so read it when you draw. Listen to `graphics` on `ctx.bus` only where something has to be rebuilt; it is sent at the start of a picture.
- A computer starts with Quality and a phone with Balanced, both at a steady 30 on the train. Whoever cannot hold that goes down a mode, and later tries again at most twice. A chosen mode stays; then only the resolution gives way. The choice is `line508-graphics` in localStorage (`~balanced`: came down to it, not chosen). `?gfx=quality` is for one visit.
- Shadow maps draw only what reaches them: `castsIn(mesh, 0 | 1)` in `src/world/atmo_shadow.js` puts a mesh in the close or the wide one. In the coach, `own` leaves only the coach's own shadows.
- `node tools/graphics-check.mjs` counts triangles, calls and pixels of each mode in five views, changes modes live and feeds the governor slow pictures. `node tools/pace-check.mjs` checks the steady 30.

**Losing the GPU.** `src/core/context.js` handles a lost WebGL context. A module that bakes something only the GPU holds must put a function that rebuilds it in `ctx.restore`.

## Time and sound

- The sky follows the clock in India (`ctx.skyLive`, `indiaHour()` in `src/core/world.js`) and is the same for everybody. `?shot` always starts at 15.6.
- Sound is on by default. Browsers allow it only after the first tap, click or key; turning it off is remembered on that device.
- The sound is music in raga Hamsadhwani on G (see the top of `src/ui/audio.js`); `node tools/sound-check.mjs` measures it without a loudspeaker, `node tools/sound-render.mjs demo.wav` writes a short trip to a file.

## Things that are the same for everybody

Nothing here needs a server: every device works it out from the clock.

- **Today's train** (`src/core/timetable.js`): one simulated train, a pure function of the time in India. Leaves Mumbai at 12 and 6, Sabarmati at 3 and 9, morning and evening. `train.join()` puts the train of the page on it, `train.leave()` takes it off; driving or stopping also leaves. Link: `#today`.
- **The first trains** (`src/ui/today.js`): the days to the target date and what has been said about it, with sources, at the end of the progress panel. It is a target, and the page says so. When a new date is announced, change it there. Link: `#first`.
- **Stream picture** (`src/ui/live.js`, `?live`): no controls, cameras that change by themselves. It loads itself afresh in the pause between two trips. See `LIVESTREAM.md`.
- **Film clips** (`tools/clip.mjs`): draws clips for social media frame by frame, so they are smooth on any computer. They always say "3D model".

## Cab and ride cameras

- `director.VIEWS`: chase, cab, window, nose, track, drone. `src/world/cockpit_cams.js` has the last three. The interface offers three, outside (`#today`), the cab (`#cab`) and the drone (`#drone`), always on today's train; the others serve the party coach, the stream (`?live`) and the clips. The party coach offers Inside, Outside and Drone.
- The drone (`glide()` in `director.js`) fits both ends of the 202 m train into the free part of the screen (`whole()`), drifts slowly along a course of its own (`course()`), rests after a touch and then drifts on from the pose the visitor chose. Before tunnels and station halls it comes down to the nose and rises again after them; `roofs()` lifts it over houses. With reduced motion it does not drift, and cuts once instead of flying down.
- **The party train** is one walkable floor of eight coaches with one z for all: `src/party/coaches.js` (shared with the server: 25 m from coach to coach, the Adda in the middle at z = 0, seat numbers), `cars.js` (models, doors, gangways, the floor plan and the way through it, how far the camera may go, light), `lounge.js` (people, camera, walking, sitting), `trainplan.js` (the little plan of the train). A coach is loaded when somebody may soon need it and drawn only when it can be seen; if its file is missing or late, a recoloured Adda stands in. The coach follows the car of the real train you are in, whose body and neighbours are hidden (`src/world/train.js`). Models: `assets/src/car_*.py` with `carkit.py`, checked by `node tools/cars-check.mjs`; the walk itself by `node tools/walk-check.mjs`.
- **Ticketless**, the hiccup game of the party train (one TT, riders with and without a ticket, three coaches, 100 s a round; private parties and solo only):
  - What all parts agree on (numbers to tune, places, messages, the browser's `reduce()`): `src/party/ticketless-shared.js`. Read its top first.
  - The rules: `src/party/ticketless-rules.js`, run by `engine.js` on the server or, solo, in the page. The round is `state.tl`, plain JSON, saved with the coach.
  - The interface: `src/party/ticketless.js`, fed by `S.state.tl` and `S.on('tl', m => ...)` of `session.js`; its words are in `content.js`; closed doors, bounce and bolt in `lounge.js` and `cars.js`.
  - A dare: "Dare a friend" on the summary sends the party's link (alone: of a new party, `dare()` in `party.js`) with a text from the result (`resultOf()`, words in `TICKETLESS.dare`) and a picture drawn in the page (`src/party/sharecard.js`). The link holds the code only: who dared is said in the coach by the one-tap line `dare`, sent by the inviter's page when a friend gets on. When one of the two presses Play the other has joined. `host.share()` in `index.js` always ends in something to see: a browser may have `navigator.share` and do nothing. Check: `node tools/dare-check.mjs`.
  - The secrets: only the rules know the tickets. Riders hear them in their own `you`; the TT's page never gets them, not even hidden. A new message must not differ with a ticket on its way to the TT.
  - Where people are: the hosts (`server/coach.js`, and `session.js` for solo) estimate it from `mv` with `track()` and `spotAt()` in `coaches.js` and hand it to the engine with each event of a round. It is never in the state.
  - Tests: `node tools/engine-check.mjs` (rules), `node tools/ticketless-reduce-test.mjs`, `node server/unit.mjs` and `node server/test.mjs` (hosts, with the stand-in rules of `server/stub/ticketless.js`), `node tools/ticketless-check.mjs` (two riders and a passer-by through the real site), `node tools/ticketless-solo-check.mjs` (alone, in the party lab). The feel of the rules was tried out in `playlab/`.
- **Chain pulling**, the second game (one rider secretly pulls the emergency chain, the others work out who; private parties and solo only). Designed and tried out as text in `playlab/games/chain/`:
  - Shared numbers and messages `src/party/chain-shared.js`; rules `src/party/chain-rules.js` (the round is `state.cp`); interface `src/party/chain.js`, which also joins the two games into one for `party.js` (`bothGames`); words in `content.js` (`CHAIN`).
  - The stop is this page's own: `halt()` in `src/world/train.js` brakes the drawn train and lets it catch up with the timetable; the shared clock and arrival never change. The red handles, the lurch and the samosa hat are in `lounge.js`.
  - Tests: `node tools/engine-check.mjs --only Chain`, `node tools/chain-solo-check.mjs` (a match alone on the real page), `node tools/chain-check.mjs` (two friends through the real server).
- Speed: `src/world/rush.js`. At speed the near track, deck and wall take their plain shape and the shader draws joints and sleepers averaged over an open shutter (`uSmear`, metres in 1/100 s, 0 at rest and for a camera that stands still), masts turn see-through, and `ctx.train.passing` brings a second simulated train the other way (`train` → `pass` on the bus when its nose is beside the eye; on today's train every 150 s by the clock, away from stations). `node tools/speed-check.mjs <address>` measures what the eye gets.
- `src/world/cockpit.js` builds the cab from `cockpit.glb` (`assets/src/cockpit.py`), loaded on first use or when the browser is idle; until then a plain cab stands in. `cockpit_art.js` draws the screens, `cockpit_mat.js` the materials.
- Surprises: `cockpit_list.js` holds the texts, `cockpit_eggs.js` what they do. `ctx.eggs = { list, found, total }`, `ctx.pickEgg(x, y)`; `egg` and `eggs-all` are sent on the bus. Figures come from `ctx.data` when the page runs. Rules for the texts: laugh with, not at; no real people, parties or brands, nothing against a nation or a faith.
- Stations bring 207.8 m of deck either way. `structures.js` cuts the bay beside a station to length (`besideStation`).

## Interface

Phone first, and being together first: the biggest thing on every screen is getting on the one train that everybody shares.

**The bar never moves.** Map, Ride together, Places, Progress: the same four in the same order and the same place in every state, at the bottom on a phone and at the top on a wide screen, with the place where you are marked. Map is always the way back to the whole line. Only the inside of the coach has its own controls. Everything is at most two taps from everything else, and `tools/nav-check.mjs` proves it. Something new belongs inside one of the four, not beside them.

The world is never squeezed: it is re-centred.

- `src/ui/route.js` is the history: every step of the visitor is an entry, and Back, Escape and every cross go one step back. The address names what is open (`#surat`, `#places`, `#progress`, `#about`, `#today`, `#cab`, `#drone`, `#party`, `#party=friends`, `#party=CODE`; the map has none). Pages inside the boarding card use `step()`. Links to removed things are sent on by `GONE` in `ui.js`.
- Talk is the first button of the party dock in every coach. `voiceWhy()` in `party.js` says why it cannot talk there (shared coach, no connection, switched off, muted by the coach) and `WHY` holds the words; the server's switches decide, never the interface. The first time it asks for consent, after that one tap turns the mic on. `vBar` is the invitation and the trouble line, `vWho` says who speaks and opens the list with Mute.
- `ui.js` keeps two halves of "where": `view`, what the camera shows (the map, a place, the train), and `over`, what lies on top (a panel, the boarding card). `show(id)` is the only way between them.

- `src/ui/ui.js` decides everything that depends on the mode, the open panel or the window size in one function, `paint()`. Classes on `#ui`: `narrow` (under 760 px), `wide`, `short` (a phone on its side), `riding`, `open`, `boarding` (the card before getting on), `partying` (aboard), `bare`.
- `insets()` measures what the interface covers and writes `director.inset`. The director shifts the picture with `camera.setViewOffset`, so any pose has its subject in the middle of the free area. `fit()` moves the camera back when that area is small. New poses need no phone version.
- `src/ui/sheet.js` is the only panel: a sheet with a handle on a phone (first height, full height, flick to close, swipe sideways between places), a column on the left on wide screens. A panel is `{ id, title, el, update(), open?, sign?, half? }`; mark the part that must show at the first height with `data-peek`.
- Rows in `.dock` stand in the normal flow, and there is one message at a time (`.toast`). Keep it that way: absolute positioning is what made parts overlap before.
- `tools/ui-check.mjs` opens every screen size and state and reports overlaps, cut text and small tap targets. Run it after any change here.

### The first screen

What a visitor sees before touching anything decides whether they stay, so it shows the world and not a menu.

- **The opening shot** (`src/ui/hero.js`): once the opening has settled on the map, the camera goes down to today's train as it runs and stays beside it. When the train is in a tunnel, has less than 11 km of open line in front of it or waits at the end of the line, it goes to Surat station instead. States: waiting for the train, on the way down, beside it, letting it run on (the camera stops and the train goes into the tunnel by itself).
  - It never takes the view from anybody. It starts only if nothing on the page was touched, and it ends when a panel, a place or a ride opens; `busy()` in `ui.js` is the list. Dragging and zooming look around the train without ending it.
  - It is left out with reduced motion, data saver, a 2G or 3G connection, `?calm`, `?shot`, `?live` and any link to a place. Safari and Firefox do not tell the connection, so there it always runs. It loads what a first tap on a place loads, 15 to 25 MB of map, and goes back up after two minutes untouched so that an open tab does not load the whole line.
  - The words beside it always say the train is simulated.
- **Under it**: where today's train is, and the ways to be with it. No menu of features: what there is to do is in the bar.
- `tools/hero-check.mjs` plays every way to interrupt the opening shot. Run it after a change to `hero.js`, to the director or to anything that opens.
