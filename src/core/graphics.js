// The graphics setting: Quality, Balanced or Performance. Every number that differs between them stands in the table below and nowhere else.
// Other modules read ctx.quality, which always holds the row in use, and listen to 'graphics' on ctx.bus where they have to rebuild something.
//   ctx.gfx.mode        the mode on the screen now          ctx.gfx.picked   the one the person chose, or null
//   ctx.gfx.choose(m)   from the sheet: takes effect with the next picture, is kept for the next visit
// Without a choice a computer starts with Quality and a phone with Balanced. If it cannot hold that, it goes down a mode, and later tries once or twice to come back.
// A chosen mode stays; then only the resolution gives way. ?gfx=quality|balanced|performance is a choice for this visit alone.
const { max, min, floor, round, sqrt } = Math, KEY = 'line508-graphics';
export const MODES = ['quality', 'balanced', 'performance'];
/* pace     2 = a steady 30 pictures a second on board, 1 = no limit             dpr      pixels of the picture per CSS pixel, at most   least  the resolution never goes under this
   samples  edge smoothing (0 = 2 on dense screens, 4 on others)                 shadows  size of one shadow map in texels               reach  half its width on board: close map, wide map, m
   lod      how far each level of the land reaches                               bend     how many pixels the land may be simplified by  exact  no simplifying nearer than this, m
   plants   how many trees grow                                                  full     trees as whole models up to here, m            trees, cap  lighter models up to here, m, and this many
   crowns   round crowns with a fine outline up to here, m                       treesFar the last trees, m                              parts  tanks, balconies and signs on houses up to here, m
   small    houses smaller than this share of the picture are left out           lanes  small streets up to here, m             castTrees, castHouses  they throw shadows up to here, m
   grass, tufts  grass up to here, dense grass up to here, m                     clouds, steps  resolution and samples of the clouds     ao  directions and steps of the shading in corners, 0 = off
   bays, wall    40 m bays of the line with the whole model, noise barriers too  cars     the train: whole model, middle, plain up to here, m
   own      in the lounge only the lounge throws shadows */
const DESK = {
  quality: { pace: 2, dpr: 2, least: 1, samples: 4, shadows: 3072, reach: [120, 1300], lod: 2, bend: .5, exact: 6000, plants: 1.25, full: 150, trees: 260, cap: 620, crowns: 420, treesFar: 4300, parts: 380, small: .0026, lanes: 7000, castTrees: 700, castHouses: 1000, grass: 160, tufts: 60, clouds: .56, steps: 120, ao: [3, 6], bays: 26, wall: 6, cars: [90, 340, 1900], own: false },
  balanced: { pace: 1, dpr: 1.5, least: .75, samples: 0, shadows: 2048, reach: [110, 900], lod: 1.6, bend: .8, exact: 4500, plants: 1, full: 90, trees: 165, cap: 260, crowns: 260, treesFar: 3200, parts: 260, small: .0036, lanes: 4500, castTrees: 330, castHouses: 650, grass: 130, tufts: 44, clouds: .42, steps: 80, ao: [2, 5], bays: 14, wall: 4, cars: [70, 260, 1500], own: false },
  performance: { pace: 1, dpr: 1.3, least: .75, samples: 0, shadows: 1536, reach: [100, 700], lod: 1.3, bend: 1.2, exact: 2500, plants: 1, full: 75, trees: 130, cap: 170, crowns: 200, treesFar: 2600, parts: 180, small: .0046, lanes: 3000, castTrees: 200, castHouses: 400, grass: 115, tufts: 34, clouds: .36, steps: 56, ao: [2, 4], bays: 9, wall: 3, cars: [40, 150, 900], own: true } };
const PHONE = {
  quality: { pace: 2, dpr: 2, least: 1.2, samples: 2, shadows: 2048, reach: [110, 900], lod: 1.15, bend: 1, exact: 1800, plants: .6, full: 70, trees: 165, cap: 170, crowns: 230, treesFar: 3200, parts: 260, small: .0036, lanes: 2600, castTrees: 260, castHouses: 420, grass: 110, tufts: 20, clouds: .46, steps: 44, ao: 0, bays: 9, wall: 4, cars: [40, 110, 800], own: true },
  balanced: { pace: 2, dpr: 1.5, least: 1.05, samples: 2, shadows: 1024, reach: [110, 900], lod: 1, bend: 1.4, exact: 1200, plants: .4, full: 40, trees: 165, cap: 104, crowns: 0, treesFar: 3200, parts: 260, small: .0036, lanes: 2200, castTrees: 150, castHouses: 300, grass: 95, tufts: 14, clouds: .42, steps: 34, ao: 0, bays: 8, wall: 3, cars: [30, 75, 700], own: true },
  performance: { pace: 1, dpr: 1.3, least: 1.1, samples: 2, shadows: 1024, reach: [100, 700], lod: .85, bend: 2, exact: 900, plants: .4, full: 26, trees: 120, cap: 88, crowns: 0, treesFar: 2200, parts: 150, small: .005, lanes: 1500, castTrees: 90, castHouses: 180, grass: 60, tufts: 0, clouds: .36, steps: 26, ao: 0, bays: 5, wall: 2, cars: [18, 50, 450], own: true } };
export const TABLE = { desk: DESK, phone: PHONE }, most = (mobile, k) => max(...MODES.map(m => TABLE[mobile ? 'phone' : 'desk'][m][k]));
const PIXELS = 9e6; // Quality on a very large window stays under this many
const STEPS = [1, .85, .72, .6, .5]; // of the resolution, when a machine is too slow
export function makeGraphics(ctx) {
  const { query, mobile, renderer, bus } = ctx, T = TABLE[mobile ? 'phone' : 'desk'], shot = query.has('shot'), is = m => MODES.includes(m) ? m : null;
  const store = v => { if (!shot && !is(query.get('gfx'))) try { localStorage.setItem(KEY, v); } catch { } }; let kept = ''; if (!shot) try { kept = localStorage.getItem(KEY) || ''; } catch { } // '~balanced' is a mode the machine came down to, not a choice
  const weak = !mobile && (matchMedia('(pointer:coarse)').matches /* tablets */ || (navigator.deviceMemory || 8) < 8 || (navigator.hardwareConcurrency || 8) <= 4), ladder = MODES.slice(mobile || weak ? 1 : 0);
  let picked = is(query.get('gfx')) || is(kept), mode = picked || (kept[0] === '~' && ladder.includes(kept.slice(1)) ? kept.slice(1) : ladder[0]), next = null, early = !shot, thin = 1, lost = 1, base = 1, step = 0;
  const q = ctx.quality = { density: mobile ? .4 : 1, shafts: true }; // density: traffic, and how far the country is kept loaded
  const fit = () => { const L = T[mode]; base = min(devicePixelRatio || 1, L.dpr, max(T.balanced.dpr, sqrt(PIXELS / max(1, innerWidth * innerHeight)))); q.dpr = max(min(L.least, base), base * STEPS[step]); return base; };
  const land = () => { q.lod = (early ? min(T.balanced.lod, T[mode].lod) : T[mode].lod) * thin * lost; }; // the opening loads the land of Balanced; the finer land of Quality comes afterwards
  function fill() { Object.assign(q, T[mode], { mode }); if (!picked && !shot) q.pace = 2; land(); fit(); }
  fill();
  // ---- the pace on board: every n-th refresh of the display, so that 60, 75, 90, 120 and 144 Hz are all even
  let raw = 0, gap = 16.7, n = 2, held = -1e9; const gaps = []; ctx.pace = 1;
  if (!mobile) for (const e of ['pointermove', 'wheel']) addEventListener(e, x => { if (x.type === 'wheel' || x.buttons) held = performance.now(); }, { capture: true, passive: true }); // a hand on the camera: no limit while it moves
  const riding = () => !!ctx.director && ctx.director.mode !== 'orbit';
  function skip(now, last) { const d = now - raw; raw = now; if (d > 2 && d < 60) { gaps.push(d); if (gaps.length >= 40) { gaps.sort((a, b) => a - b); if (gaps[10] < 21) /* longer is a busy machine, not its display */ gap = gaps[10]; gaps.length = 0; n = gap > 18 ? round(33.3 / gap) : floor(33.6 / gap); } }
    const want = q.pace > 1 && riding() ? 2 : 1; if (want !== ctx.pace) { ctx.pace = want; calm(); if (mobile) { step = 0; fit(); } } return want > 1 && now - held > 350 && now - last < (n - .5) * gap; }
  // ---- too slow? 45 pictures at a time decide. Without a choice the mode goes down first, then the resolution; with one only the resolution. Never under ?shot.
  const times = [], auto = ctx.autoScale = { on: !shot, get step() { return step; }, median: 0, late: 0, target: 16.7, wait: 4 }; let since = 0, age = 0, climbed = 0, probe = 0, slow = 0, tries = 0, rest = 60, tried = false;
  const calm = () => { times.length = 0; since = climbed = probe = slow = 0; auto.wait = 4; }, go = d => { const v = step + d; if (!(v in STEPS)) return false; const was = q.dpr; step = v; fit(); if (q.dpr === was) { if (d > 0) step = v - d; return false; } since = 0; return true; };
  const change = m => { store('~' + m); next = m; age = 0; };
  function measure(ms) {
    if (!auto.on || ctx.paused || !ctx.ready || ms > 250 || document.hidden) { times.length = 0; return; } since += ms / 1000; age += ms / 1000; if (age < 2) return; // the first moments after a change do not count
    times.push(ms); if (times.length < 45) return; times.sort((a, b) => a - b); const m = auto.median = times[22], even = times[40] - times[4] < 3, steady = ctx.pace > 1, due = steady ? n * gap : q.pace > 1 && !mobile ? 33.3 : auto.target, late = auto.late = times.filter(t => t > due + max(6, gap * .6)).length; times.length = 0;
    const bad = steady ? late >= 8 : m > due * 1.2, good = steady ? late <= 2 : m < due * 1.05, loads = ctx.mods.terrain && !ctx.mods.terrain.idle || ctx.busy > 0;
    // Low Power Mode and battery savers hold the page at an even 30. Fewer pixels cannot change that, so try the lowest step once: if the pace stays, it is the display's own
    if (!steady && due < 20) { if (probe) { const same = Math.abs(m - probe) < 1.5; probe = 0; if (same) { auto.target = m; go(-step); return; } } else if (even && m > 31.5 && m < 35) { probe = m; go(STEPS.length - 1 - step); return; } } else if (!steady && m < 20) auto.target = 16.7;
    if (!bad) slow = 0; else if (++slow < (loads ? 4 : steady || !picked ? 2 : 1)) return; // loading makes pictures late for a moment; that alone is no reason
    const at = ladder.indexOf(mode); if (bad) { slow = 0;
      if (!picked && at < ladder.length - 1 && (steady || !mobile)) { if (tried) { tried = false; rest *= 4; } return change(ladder[at + 1]); } // a phone's map only gives up resolution
      if (go(1) && climbed) { auto.wait = min(120, auto.wait * 2); climbed = 0; } }
    else if (good && step > 0 && since > auto.wait) climbed = go(-1) ? 1 : 0;
    else if (climbed && since > 10) { climbed = 0; auto.wait = max(4, auto.wait / 2); }
    else if (good && steady && !step && !picked && at > 0 && tries < 2 && age > rest) { tries++; tried = true; change(ladder[at - 1]); }
    else if (tried && age > 120) tried = false; // it held: a later failure is a new one
  }
  // ---- a change waits for the start of the next picture: the canvas is resized and drawn in one go, so nothing flashes
  function turn() { if (!next) return; const m = next; next = null; mode = m; step = 0; const was = ctx.baseDpr; fill(); calm(); age = 0; if (ctx.baseDpr = base, base !== was) { renderer.setPixelRatio(base); renderer.setSize(innerWidth, innerHeight, false); } bus.emit('graphics', mode); }
  bus.on('ready', () => { const look = () => { if (ctx.busy > 0 || ctx.mods.terrain && !ctx.mods.terrain.idle) return setTimeout(look, 700); early = false; land(); }; setTimeout(look, 2500); });
  return { get mode() { return next || mode; }, get picked() { return picked; }, fit, turn, skip, measure,
    choose(m) { if (!is(m)) return; picked = m; store(m); next = m; auto.target = 16.7; bus.emit('picked', m); },
    thin(k) { thin = k; land(); }, less() { lost = max(.6, lost * .85); land(); } }; // for core/rehearse.js, and after the graphics memory ran out
}
