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
- Verify by looking: `tools/mcp-probe.mjs` drives the Rust Blender MCP (`look` gives labelled multi-angle sheets). Iterate until it is good.

## Runtime contract
`src/main.js` builds `ctx` and calls each module:

    export async function create(ctx) { return { update(dt, t) {}, dispose() {} } }

`ctx`: `renderer, scene, camera, line, data, origin, anchor(x,z), env, clock, quality, director, bus, uniforms, loadModel(name), mat(name)`
- `ctx.line.at(s, out)` -> `{x,y,z, tx,ty,tz, nx,nz, ground, kind}`; y = rail top; t = unit forward; n = unit right; kind = viaduct|tunnel|bridge|station.
- `ctx.env` -> `{sunDir, sunColor, night (0..1), hour, weather, fog}`
- `ctx.clock.date` -> decimal year currently shown (2020.9 .. 2029.99). `ctx.uniforms.uDate` mirrors it.
- `ctx.director` -> camera modes and tours: `orbit | fly | chase | cab | window | site`, `goTo(id)`, `play(tour)`.
- `ctx.bus` -> tiny event emitter: `date`, `mode`, `place`, `hour`, `progress`, `ready`.
