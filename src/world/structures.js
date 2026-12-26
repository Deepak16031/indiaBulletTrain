// The railway itself. Every 40 m bay has dates for pier, girder, track, wires and noise barrier. By default the finished line is drawn.
// In progress mode (ctx.build.showProgress) parts that stand on the clock's date have their real materials; the others are the same shapes as an unpainted architect's model.
import { castsIn } from './atmo_shadow.js';
import * as THREE from 'three';
import { uniforms } from '../core/patch.js';
import { json } from '../core/net.js';
import { turn } from '../core/turns.js';
import { most } from '../core/graphics.js';
import { rushMaterial, postMaterial, pierMaterial, smear } from './rush.js';
import { mergeByMaterial } from './stations.js';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ease = t => 1 - (1 - t) ** 3;
export const STATUS = ['planned', 'piers', 'viaduct', 'track', 'electrified'];
// Two states and one hue: what is built, and the same at 40 % on a dark ground for what is to come. A bay counts as built once its viaduct (or its tunnel) stands
export const BUILT = 2, COLORS = { planned: 0x6a6863, piers: 0x6a6863, viaduct: 0xfff1dc, track: 0xfff1dc, electrified: 0xfff1dc };

// What is to come: matte, solid, lit by the scene like everything else. No glow, no lines, nothing see-through. The names are from the time when it was drawn as light;
// other files use them, and their colour and strength no longer matter.
const whites = [], TO_COME = new THREE.Color(0xf4f0e8) /* a little warm: the sky makes it cool again */, known = m => { whites.push(m); return m; }, shade = k => { for (const m of whites) m.color.copy(TO_COME).multiplyScalar(k); };
const plaster = (o = {}) => { const m = new THREE.MeshStandardMaterial({ color: TO_COME, roughness: 1, metalness: 0, ...o }); m.name = 'to_come'; return known(m); };
export const holoMaterial = (color, gain, post = false) => post ? known(postMaterial(plaster())) : plaster({ side: THREE.DoubleSide });
export const holoDepthMaterial = () => { const m = new THREE.MeshBasicMaterial({ colorWrite: false }); m.visible = false; return m; }; // solid things need no depth drawn first: a twin with this material costs nothing
export async function create(ctx) {
  const { scene, line, origin } = ctx, sched = await json('public/data/build.json'), B = sched.bay, S0 = sched.s0, NB = sched.p.length, Y = v => 2020 + v / 100;
  let kit = null, stocked = false; const group = new THREE.Group(); group.name = 'line'; scene.add(group); // the models come later, see models(): from space only the ribbon is drawn
  ctx.holo = holoMaterial(); ctx.holoDepth = holoDepthMaterial(); const white = plaster({ vertexColors: true }) /* the models carry their soft shadows in the vertex colours */, bent = new Map();
  // curved bays: the straight 40 m models are bent to the local radius in the vertex shader. What repeats along them is drawn as an open shutter sees it, see rush.js
  const bend = (m, kind = '') => { const k = kind + m.uuid; if (!bent.has(k)) bent.set(k, ctx.mats[`bent_${kind}${m.name}`] = kind === 'post' ? postMaterial(m) : kind === 'pier' ? pierMaterial(m, ctx.detailTexture) : rushMaterial(m, kind, ctx.detailTexture)); if (m === white) known(bent.get(k)); return bent.get(k); };
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), Sc = new THREE.Vector3(), E = new THREE.Euler(0, 0, 0, 'YXZ');
  // a node as one mesh of one material, which is one draw; tint: the colours of its materials go into the vertices (for what is far away, or small: the bearings of a pier)
  const far = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8 }); far.name = 'far';
  const single = (n, m, tint) => { n = mergeByMaterial(n); for (const c of n.children) { if (tint) { const a = c.geometry.attributes.color.array, q = c.material.color, w = m.color; for (let i = 0; i < a.length; i += 3) { a[i] *= q.r / w.r; a[i + 1] *= q.g / w.g; a[i + 2] *= q.b / w.b; } } c.material = m; } return n.children.length > 1 ? mergeByMaterial(n) : n; };
  // a pool draws one named node (all of its materials) many times
  class Pool {
    constructor(name, max, o = {}) { let n = kit.getObjectByName(name); if (!n) throw Error('kit: ' + name); if (o.toCome || o.one) n = single(n, o.toCome ? white : o.look === 'pier' ? kit.getObjectByProperty('name', 'pier_round_shaft_lod1').getObjectByProperty('isMesh', true).material : far, !o.toCome); this.max = max; this.meshes = []; this.bends = [];
      n.traverse(c => { if (!c.isMesh) return; let g = c.geometry; const look = o.toCome ? o.look === 'post' ? 'post' : '' : o.look === 'pier' ? /^concrete/.test(c.material.name) ? 'pier' : '' : !o.bend && o.look !== 'post' ? '' : /^(track|bed)$/.test(o.look) && !/^concrete/.test(c.material.name) ? c.material.name === 'steel' ? 'head' : 'rail' : o.look; if (o.bend) { g = g.clone(); const a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aBend', a); this.bends.push(a); }
        const m = new THREE.InstancedMesh(g, o.bend || look ? bend(c.material, look) : c.material, max); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.castShadow = !!o.shadow; m.receiveShadow = true; m.count = 0; if (o.map >= 0 && m.castShadow) castsIn(m, o.map); const late = o.look === 'post' ? 885 : 0; /* what is see-through at speed is drawn after the sky, or the sky would cover it */ m.renderOrder = late && 905; group.add(m); this.meshes.push(m); }); this.n = 0; this.upto = new Uint16Array(MID + 2); /* how many stand within so many bays of the middle: the shadow maps need no more than they can show */ for (const m of this.meshes) if (m.castShadow) { const was = [m.onBeforeShadow, m.onAfterShadow]; m.onBeforeShadow = (...a) => { was[0].apply(m, a); m.count = Math.min(m.count, this.upto[Math.min(MID, Math.ceil((a[3].right * 1.42 + lead) / 40) + 1)]); }; m.onAfterShadow = (...a) => { was[1].apply(m, a); m.count = this.all; }; } this.all = 0; }
    add(m, bx = 0, by = 0, s0 = 0, sense = 1) { if (this.n >= this.max) return; for (const k of this.meshes) m.toArray(k.instanceMatrix.array, this.n * 16); for (const b of this.bends) { const o = this.n * 4; b.array[o] = bx; b.array[o + 1] = by; b.array[o + 2] = s0; b.array[o + 3] = sense; } this.n++; }
    mark(o) { this.upto[o] = this.n; }
    flush() { this.all = this.n; for (const k of this.meshes) { k.count = this.n; k.visible = this.n > 0; if (this.n) { k.instanceMatrix.clearUpdateRanges(); k.instanceMatrix.addUpdateRange(0, this.n * 16); k.instanceMatrix.needsUpdate = true; } } if (this.n) for (const b of this.bends) b.needsUpdate = true; this.n = 0; }
  }
  const lite = ctx.mobile, MOST = most(lite, 'bays'), WIRE = lite ? 8 : 26, MID = lite ? 160 : 420, pool = {}; let NEAR = ctx.quality.bays, WALL = ctx.quality.wall; // bays each side of the camera
  ctx.bus.on('graphics', () => { NEAR = ctx.quality.bays; WALL = ctx.quality.wall; key = ''; });
  const def = (k, name, max, o) => { pool[k] = new Pool(name, max, o); pool[k + '_h'] = new Pool(kit.getObjectByName(name + '_lod1') ? name + '_lod1' : name, max, { ...o, toCome: true }); }, lod = (k, name, max, o) => { const p = lite ? { ...o, shadow: !o?.small, map: 1 } : { ...o, shadow: true }; pool[k + '1'] = new Pool(name + '_lod1', max, p); pool[k + '1_h'] = new Pool(name + '_lod1', max, { ...p, look: k === 'mast' ? 'post' : '', toCome: true }); };
  const n2 = MOST * 2 + 4, m2 = MID * 2 + 4;
  let asked = null; const models = () => asked ||= (async () => { kit = await ctx.loadModel('track'); await turn();
  for (const k of ['cap', 'shaft']) def(k + '_portal', `pier_portal_${k}`, 40, { shadow: true });
  for (const [k, name] of [['girder', 'girder_40'], ['track', 'track_40']]) { def(k, name, n2, { bend: true, shadow: k === 'girder', look: k === 'girder' ? 'girder' : 'bed' }); lod(k, name, m2, k === 'track' ? { one: true } : {}); await turn(); }
  const run = (k, name, max, look, shadow) => { pool[k + '_f'] = new Pool(name + '_lod1', max, { bend: true, look, shadow }); }; run('track', 'track_40', n2, 'track', false); // at speed: the plain shape, with its marks in the shader
  for (const t of ['rect', 'round', 'well']) { const pier = { shadow: true, look: 'pier', one: true }; def('cap_' + t, `pier_${t}_cap`, n2, pier); lod('cap_' + t, `pier_${t}_cap`, m2, pier); def('shaft_' + t, `pier_${t}_shaft`, n2, pier); lod('shaft_' + t, `pier_${t}_shaft`, m2, pier); await turn(); }
  def('pile', 'pile_cap', n2, { one: true }); def('well', 'pier_well_base', 200, { one: true }); const small = lite ? { map: 0, small: true } : {}; def('mast', 'ohe_mast', n2 * 2, { shadow: true, look: 'post', ...small }); lod('mast', 'ohe_mast', m2 * 2, small); def('nb', 'noise_barrier_10', n2 * 8, { shadow: true, look: 'wall', ...small }); lod('nb', 'noise_barrier_10', 2400, small); def('nbg', 'noise_barrier_glass_10', n2 * 8, { look: 'wall' }); lod('nbg', 'noise_barrier_glass_10', 1200); for (const [k, name] of [['nb', 'noise_barrier_10'], ['nbg', 'noise_barrier_glass_10']]) run(k, name, n2 * 8, 'wall', k === 'nb'); await turn();
  def('ring', 'tunnel_ring', 260, {}); lod('ring', 'tunnel_ring', 900); def('fit', 'tunnel_fitting', 60, { look: 'lamp' }); def('portal', 'portal', 24, { shadow: true }); for (const L of [60, 100, 130]) { def('truss' + L, 'truss_' + L, 12, { shadow: true }); lod('truss' + L, 'truss_' + L, 40, {}); await turn(); }
    stocked = true; key = ''; })();
  // overhead wires for the near window
  const WMAX = 9000, wPos = new Float32Array(WMAX * 6), wGeo = new THREE.BufferGeometry(); wGeo.setAttribute('position', new THREE.BufferAttribute(wPos, 3).setUsage(THREE.DynamicDrawUsage)); const wires = new THREE.LineSegments(wGeo, new THREE.LineBasicMaterial({ color: 0x2b2f33, transparent: true, opacity: .85 })); wires.frustumCulled = false; group.add(wires);
  // ---- status of a bay at a date
  const at = (k, i) => sched[k][i], prog = (k, i, d, dur) => { const v = at(k, i); return v < 0 ? 1 : clamp((d - Y(v)) / dur, 0, 1); };
  const statusAt = (i, d) => prog('o', i, d, .02) >= 1 && prog('t', i, d, .02) >= 1 ? 4 : prog('t', i, d, .02) >= 1 ? 3 : prog('g', i, d, .02) >= 1 ? 2 : prog('p', i, d, .02) >= 1 ? 1 : 0;
  ctx.build = { sched, B, S0, NB, statusAt, bayOf: s => clamp(Math.floor((s - S0) / B), 0, NB - 1), sOf: i => S0 + (i + .5) * B, totals(d) { const o = [0, 0, 0, 0, 0]; for (let i = 0; i < NB; i++) for (let k = statusAt(i, d); k >= 0; k--) o[k]++; return o.map(v => v * B / 1000); } };
  // what the world is drawn as: the finished line (the default), or the line as it stands on the clock's date (Progress, the flight, the building sites).
  // Everything that DRAWS reads ctx.build.seen(); everything that COUNTS or WRITES a figure keeps ctx.clock.date. A change is announced on ctx.bus as 'built', with true or false ('progress' is the loading of files).
  ctx.build.progress = false; ctx.build.seen = () => ctx.build.progress ? ctx.clock.date : 9999; ctx.build.showProgress = on => { on = !!on; if (on === ctx.build.progress) return; ctx.build.progress = on; ctx.bus.emit('built', on); };
  ctx.bus.on('built', () => { key = ''; });
  // steel spans: exact ends, the deck pieces left over beside them, and one portal pier per end (shared where two spans meet)
  const spans = (sched.trusses || []).map(b => ({ a: b.s - b.len / 2, b: b.s + b.len / 2, t: b })).sort((p, q) => p.a - q.a); for (let i = 1; i < spans.length; i++) if (Math.abs(spans[i].a - spans[i - 1].b) < 12) spans[i].a = spans[i - 1].b = (spans[i].a + spans[i - 1].b) / 2;
  const inSpan = (s, m = 0) => spans.some(p => s > p.a - m && s < p.b + m), rest = new Map(), ends = new Map();
  for (const p of spans) for (const e of [p.a, p.b]) { const i = Math.floor((e - S0) / B), k = ends.get(i) || ends.set(i, []).get(i); if (!k.some(x => Math.abs(x - e) < 6)) k.push(e); }
  for (const i of new Set(spans.flatMap(p => { const r = []; for (let i = Math.floor((p.a - S0) / B); i <= Math.floor((p.b - S0) / B); i++) r.push(i); return r; }))) { let free = [[S0 + i * B, S0 + (i + 1) * B]]; for (const p of spans) free = free.flatMap(([x, y]) => p.b <= x || p.a >= y ? [[x, y]] : [[x, p.a], [p.b, y]].filter(q => q[1] - q[0] > .8)); rest.set(i, free); }
  const trussAt = new Map(), trussIn = new Set(); for (const b of sched.trusses || []) { const i0 = Math.floor((b.s - b.len / 2 - S0) / B), i1 = Math.ceil((b.s + b.len / 2 - S0) / B); trussAt.set(Math.floor((b.s - S0) / B), b); for (let i = i0; i < i1; i++) trussIn.add(i); }
  const pt = {}, p2 = {}, DECK = 207.8; // a station brings its own deck, this far either way
  // what a station leaves of a bay: null all of it, 0 nothing, or the [from, to] that joins the station's deck
  const besideStation = i => { const x = S0 + i * B, y = x + B, t = line.stations.find(t => Math.abs(t.s - (x + y) / 2) < DECK + B / 2 && ctx.stationHasDeck?.(t.id)); if (!t) return null; if (line.kindAt((x + y) / 2) === 'tunnel') return Math.abs(t.s - (x + y) / 2) < 215 ? 0 : null; const q = x < t.s - DECK ? [x, t.s - DECK] : y > t.s + DECK ? [t.s + DECK, y] : null; return q && q[1] - q[0] > .3 ? q : 0; };
  function place(s, dy = 0, flip = 0, out = pt) { line.at(s, out); E.set(-Math.asin(out.ty) * (flip ? -1 : 1), out.yaw + (flip ? Math.PI : 0), 0); Q.setFromEuler(E); P.set(out.x - origin.x, out.y + dy, out.z - origin.z); return out; }
  function put(k, near, solid, sx = 1, sy = 1, sz = 1, bx = 0, by = 0, s0 = 0, sense = 1) { const n = k + (near ? '' : '1') + (solid ? '' : '_h'), p = fast && near && solid && pool[k + '_f'] || pool[n]; if (!p) return; Sc.set(sx, sy, sz); M.compose(P, Q, Sc); p.add(M, bx, by, s0, sense); }
  let key = '', fast = false, lead = 0;
  function fill(sc, date) {
    const ic = Math.floor((sc - S0) / B), a = clamp(ic - MID, 0, NB), b = clamp(ic + MID + 1, 0, NB), under = ctx.under; let nw = 0;
    for (let o = 0; o <= MID; o++) { for (const i of o ? [ic - o, ic + o] : [ic]) { if (i < a || i >= b) continue; // from the middle outwards
      const s = S0 + (i + .5) * B, way = i * B % 3200 + 20 /* metres along the line at the middle of the bay, for the shader */, near = Math.abs(i - ic) <= NEAR, kind = line.kindAt(s), pr = prog('p', i, date, .12), pg = prog('g', i, date, .03), ptk = prog('t', i, date, .04), po = prog('o', i, date, .03), pn = prog('n', i, date, .03); const cut = besideStation(i); if (cut === 0) continue; const mid = cut ? (cut[0] + cut[1]) / 2 : s, part = cut ? (cut[1] - cut[0]) / B : 1;
      const own = ctx.siteBays && ctx.siteBays.get(i); place(s); const g = near && ctx.fineGround && kind !== 'bridge' ? ctx.fineGround(pt.x, pt.z) ?? pt.ground : pt.ground, h = pt.y - g; line.at(s - 20, p2); let d = pt.yaw - p2.yaw; const bx = -d / 20, by = 0; // curvature
      if (kind === 'tunnel') { if (own !== undefined) continue; if (near && !under && i > 0 && line.kindAt(s - B) !== 'tunnel') { place(s - B / 2); put('portal', true, pr >= 1); } if (near && !under && line.kindAt(s + B) !== 'tunnel') { place(s + B / 2, 0, 1); put('portal', true, pr >= 1); }
        if (!under || ctx.director.film) continue; /* the flight brings its own light */ const nr = Math.abs(i - ic); if (nr > 14) continue; for (let k = 0; k < 40; k += 1) { place(s - 20 + k + .5); put('ring', nr <= 2, pr >= 1); } if (nr < 12) for (let k = 0; k < 40; k += 10) { place(s - 20 + k + 5); put('fit', true, pr >= 1); } place(s); put('track', near, ptk >= 1, 1, 1, 1, near ? bx : 0, by, way); continue; }
      const T = trussAt.get(i), inT = trussIn.has(i);
      if (h > 7.6 || kind === 'bridge') { // pier at the start of the bay
        const wet = kind === 'bridge', t = wet ? 'well' : sched.city[i] ? 'rect' : 'round'; if (!inSpan(s - B / 2, 5) && !(cut && cut[0] > s - B / 2)) { place(s - B / 2); const gd = near && !wet && ctx.fineGround ? ctx.fineGround(pt.x, pt.z) ?? p2.ground : p2.ground, gr = gd - (wet ? 1 : 1.6), top = pt.y - 7.3, H = Math.max(.5, top - gr), solid = pr > 0; Q.setFromEuler(E.set(0, pt.yaw, 0));
          const k = ease(clamp(pr * 1.15, 0, 1)); P.y = gr; put('shaft_' + t, near, solid, 1, solid ? H * k : H, 1); P.y = pt.y; if ((!solid || pr > .85) && o <= 130 /* further away it is less than a pixel */) put('cap_' + t, near, solid && pr > .85); if (near && !wet && pr > 0) { P.y = gd - .25; put('pile', true, true); } if (near && wet) { P.y = gr + 1.2; put('well', true, pr > 0); } } }
      // SITES HOOK: sites.js owns what stands on these piers. ctx.siteBays: bay -> 1 deck in place, 0 still to come, -1 draw nothing; ctx.siteRev bumps on change
      if (own !== undefined) { if (own >= 0 && !inT) { place(s); put('girder', near, own > 0, 1, 1, 1, near ? bx : 0, by, way); } continue; }
      if (T) { const sp = spans.find(p => p.t === T); place((sp.a + sp.b) / 2); put('truss' + T.model, near, pg >= 1, 1, 1, (sp.b - sp.a) / T.model); }
      for (const e of ends.get(i) || []) { place(e); const gd = (near && ctx.fineGround && ctx.fineGround(pt.x, pt.z)) ?? pt.ground, y = pt.y; E.set(0, pt.yaw, 0); Q.setFromEuler(E); P.y = gd - .3; put('shaft_portal', true, pr > 0, 1, Math.max(.5, y - 7.6 - gd + .3), 1); P.y = y; put('cap_portal', true, pr > .85); }
      for (const [x, y] of rest.get(i) || []) { place((x + y) / 2); put('girder', near, pg > 0, 1, 1, (y - x) / 40, near ? bx : 0, by, way); } 
      place(mid); const drop = pg > 0 && pg < 1 ? (1 - ease(pg)) * 9 : 0;
      if (!inT) { P.y += drop; put('girder', near, pg > 0, 1, 1, part, near ? bx : 0, by, way); P.y -= drop; }
      if (near || pg >= 1) put('track', near, ptk > 0 && pg >= 1, 1, 1, part, near ? bx : 0, by, way);
      const showM = near || Math.abs(i - ic) < 130; if (showM && !inT && (!cut || (s > cut[0] + 2 && s < cut[1] - 2))) { place(s); const sol = po > 0 && pg >= 1; put('mast', near, sol, 1, sol ? .15 + .85 * ease(po) : 1, 1); place(s, 0, 1); put('mast', near, sol, 1, sol ? .15 + .85 * ease(po) : 1, 1); }
      if (Math.abs(i - ic) <= WIRE && po >= 1 && nw < WMAX - 80) { for (const x of [-2.25, 2.25]) { let ax = 0, ay = 0, az = 0, cy = 0; for (let k = 0; k <= 8; k++) { line.at(mid + (k * 5 - 20) * part, p2); const X = p2.x - p2.nx * x - origin.x, Z = p2.z - p2.nz * x - origin.z, u = k / 8 * 2 - 1, my = p2.y + 6.25 - .75 * (1 - u * u), c = p2.y + 5.02; if (k) { wPos.set([ax, ay, az, X, my, Z, ax, cy, az, X, c, Z], nw * 6); nw += 2; if (k < 8) { wPos.set([X, my, Z, X, c, Z], nw * 6); nw++; } } ax = X; ay = my; az = Z; cy = c; } } }
      if (sched.nb[i] && !inT && !cut && (near || Math.abs(i - ic) < 70)) { const kn = sched.nb[i] === 2 ? 'nbg' : 'nb', sol = pn > 0 && pg >= 1; for (let k = 0; k < 4; k++) for (const f of [0, 1]) { place(s - 15 + k * 10, 0, f); put(kn, near && Math.abs(i - ic) < (fast ? 12 : WALL), sol, 1, 1, 1, 0, 0, way - 15 + k * 10, f ? -1 : 1); } }
    } for (const k in pool) pool[k].mark(o); }
    for (const k in pool) pool[k].flush(); wGeo.setDrawRange(0, nw * 2); wGeo.attributes.position.clearUpdateRanges(); wGeo.attributes.position.addUpdateRange(0, nw * 6); wGeo.attributes.position.needsUpdate = true; wires.visible = nw > 0;
  }
  // ---- the line seen from afar: a screen-space ribbon. Built: a solid warm white line; to come: the same white, weaker, in fine dots that stand still
  const RS = 5, NR = Math.floor(line.n / RS), rp = new Float32Array(NR * 2 * 3), rq = new Float32Array(NR * 2 * 3), ra = new Float32Array(NR * 2 * 2), ri = [];
  for (let i = 0; i < NR; i++) { const j = i * RS, j2 = Math.min(line.n - 1, j + RS), j1 = j2 - RS; for (const e of [0, 1]) { const k = (i * 2 + e) * 3; rp.set([line.X[j], Math.max(line.Y[j], line.G[j]), line.Z[j]], k); rq.set([line.X[j2] - line.X[j1], 0, line.Z[j2] - line.Z[j1]], k); ra.set([e * 2 - 1, j * line.step], (i * 2 + e) * 2); } if (i) ri.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2); }
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(rp, 3)); rg.setAttribute('aDir', new THREE.BufferAttribute(rq, 3)); rg.setAttribute('aE', new THREE.BufferAttribute(ra, 2)); rg.setIndex(ri);
  // how much of each 128 m stands, and in the smaller copies of each 256 m, 512 m...: a piece of the line on the screen is solid if most of it stands
  const NT = 4096, share = new THREE.DataTexture(new Uint8Array(NT).fill(255), NT, 1, THREE.RedFormat); share.unpackAlignment = 1; share.generateMipmaps = true; share.magFilter = THREE.NearestFilter; share.minFilter = THREE.NearestMipmapNearestFilter; share.needsUpdate = true;
  const ribMat = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, uniforms: { uExag: uniforms.uExag, uC: { value: new THREE.Color(COLORS.track) }, uShare: { value: share }, uRes: { value: new THREE.Vector2(innerWidth, innerHeight) }, uW: { value: 5 }, uOp: { value: 1 }, uReveal: ctx.uniforms.uReveal = { value: 1e9 }, uFocus: ctx.uniforms.uFocus = { value: new THREE.Vector2(-1, -1) } },
    vertexShader: `#include <common>
attribute vec3 aDir; attribute vec2 aE;  uniform float uExag, uW; uniform vec2 uRes; varying float vE, vS, vK;
void main() { vec3 transformed = vec3( position.x, position.y * uExag, position.z ); #include <project_vertex>
 vec4 q = projectionMatrix * ( mvPosition + viewMatrix * vec4( normalize( aDir ) * length( mvPosition.xyz ) * 0.01, 0.0 ) );
 vec2 a = gl_Position.xy / gl_Position.w, b = q.xy / q.w, d = normalize( ( b - a ) * uRes + 1e-5 ); gl_Position.xy += vec2( - d.y, d.x ) / uRes * 2.0 * uW * aE.x * gl_Position.w; vK = length( mvPosition.xyz ) * 0.01 / max( length( ( b - a ) * uRes ) * 0.5, 1e-3 ) * uW; /* metres for one unit of vE */ vE = aE.x; vS = aE.y; }`.replace('{ vec3 transformed', '{\nvec3 transformed').replace('; #include', ';\n#include').replace('project_vertex>\n', 'project_vertex>\n'),
    fragmentShader: `uniform float uOp, uReveal; uniform vec2 uFocus; uniform vec3 uC; uniform sampler2D uShare; varying float vE, vS, vK;
float stands( float P ) { return step( 0.5, textureLod( uShare, vec2( ( floor( vS / P ) + 0.5 ) * P / ${NT * 128}.0, 0.5 ), max( log2( P / 128.0 ), 0.0 ) ).r ); }
void main() { float e = abs( vE ), core = 1.0 - smoothstep( 0.26, 0.42, e ), glow = exp( - e * e * 5.0 ) * 0.30;
 // dots: round and evenly spaced on the screen. Their places on the line are fixed; as the view widens, every second one fades away
 float o = log2( max( vK, 1e-3 ) * 0.95 ), t = smoothstep( 0.35, 1.0, fract( o ) ), P = exp2( floor( o ) + 1.0 ), n = floor( vS / P );
 float dot1 = ( 1.0 - smoothstep( 0.17, 0.33, length( vec2( ( vS - ( n + 0.5 ) * P ) / vK, vE ) ) ) ) * 0.55 * mix( 1.0, mod( n, 2.0 ), t ), line1 = core + glow;
 float vis = step( vS, uReveal ), tip = exp( - abs( uReveal - vS ) / 6000.0 ) * vis, foc = uFocus.x < 0.0 ? 1.0 : mix( 0.28, 1.25, step( uFocus.x, vS ) * step( vS, uFocus.y ) );
 float a = mix( mix( dot1, line1, stands( P ) ), mix( dot1, line1, stands( P * 2.0 ) ), t ) * uOp * vis * foc; gl_FragColor = vec4( uC * ( 1.35 + tip * 6.0 ), min( a, 1.0 ) ); }` });
  const rib = new THREE.Mesh(rg, ribMat); rib.frustumCulled = false; rib.renderOrder = 50; scene.add(rib); ctx.bus.on('resize', ([w, h]) => ribMat.uniforms.uRes.value.set(w, h));
  let rDate = 9999; // the date the ribbon shows; it begins finished
  function mark(d) { rDate = d; const a = share.image.data; if (d > 9000) a.fill(255); else for (let i = 0; i < NT; i++) { let n = 0; for (let k = 0; k < 3; k++) if (statusAt(ctx.build.bayOf((i + (k + .5) / 3) * 128), d) >= BUILT) n++; a[i] = n * 85; } share.needsUpdate = true; }
  if (!ctx.staged) await models();
  return { group, models, update() { shade(1.15 + 1.6 * (ctx.env.night || 0)); // it gives back more of what light there is, most at night: seen from afar it stays white, and in the dark it is still not a lamp
    const D = ctx.director, d = ctx.build.seen(), alt = D.alt; rib.position.set(-origin.x, 0, -origin.z); let op = clamp((Math.log(alt) - Math.log(900)) / (Math.log(5000) - Math.log(900)), 0, 1); if (D.film) op = clamp(Math.log(D.film.h / 190 || alt / 190) / Math.log(5), 0, 1); /* the flight: the line says what is built, from lower down */ rib.visible = op > 0; ribMat.uniforms.uOp.value = op; ribMat.uniforms.uW.value = alt > 1e5 ? 9 : 7; if (rib.visible && Math.abs(d - rDate) > .003) mark(d);
    const show = alt < (D.film ? 1900 : 14000); group.visible = show; if (!show) return; const c = ctx.camera, s = ctx.train && D.mode !== 'orbit' ? D.f?.s ?? ctx.train.s : D.s /* where the riding camera is, which is not always where the train is */, near = line.nearest(c.position.x + origin.x, c.position.z + origin.z).s, sc = D.mode === 'orbit' ? near : s, lk = line.kindAt(sc), un = D.mode !== 'orbit' && lk === 'tunnel'; const film = D.film, high = film ? film.h : 0; ctx.under = un || !!D.under || !!film?.under; if (!stocked) return; { const f = ctx.sun?.shadow.focus; line.at(sc, pt); lead = f ? Math.min(4000, Math.hypot(f.x - pt.x, f.z - pt.z)) : 4000; } fast = smear.value > (fast ? .06 : .09); // above some 30 km/h, for a camera that rides along
    const step = film ? 40 * Math.max(1, Math.round(high / 50)) : 40; NEAR = film && high > 300 ? 0 : ctx.quality.bays; // high up and fast nobody sees a bay
    const k = `${fast}|${ctx.siteRev | 0}|${Math.floor(sc / step)}|${film ? high > 300 : ''}|${d.toFixed(4)}|${origin.x}|${origin.z}|${ctx.under}|${ctx.groundRev | 0}`; if (k !== key) { key = k; fill(sc, d); } } };
}
