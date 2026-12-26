// The railway itself. Every 40 m bay has dates for pier, girder, track, wires and noise barrier. At the date shown,
// finished parts are solid; everything else is the same geometry drawn as light.
import { castsIn } from './atmo_shadow.js';
import * as THREE from 'three';
import { uniforms } from '../core/patch.js';
import { json } from '../core/net.js';
import { turn } from '../core/turns.js';
import { most } from '../core/graphics.js';
import { rushMaterial, postMaterial, pierMaterial, smear, POST, FADE, BAR, solidOnly } from './rush.js';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ease = t => 1 - (1 - t) ** 3;
export const STATUS = ['planned', 'piers', 'viaduct', 'track', 'electrified'];
export const COLORS = { planned: 0xff9d1c, piers: 0xffc14d, viaduct: 0xffffff, track: 0x3fe0c0, electrified: 0x3fe0c0 };

// "Light" look: one glowing front surface (a depth-only twin is drawn first, so layers never pile up), rim, contour lines, a slow sweep.
// From a seat inside the train the walls of a deck that is not built yet would hide the country: close to the eye they fade to a trace.
const holoNear = { value: 1 };
export function holoMaterial(color = 0xff9a1f, gain = 1, post = false) {
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthFunc: THREE.LessEqualDepth, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide, uniforms: { uTime: uniforms.uTime, uNight: uniforms.uNight, uSunDir: uniforms.uSunDir, uC: { value: new THREE.Color(color) }, uGain: { value: gain }, uNear: holoNear, uSmear: smear }, defines: post ? { POST: 1 } : {},
    vertexShader: HOLO_V, fragmentShader: `uniform float uTime, uNight, uGain, uNear, uSmear; uniform vec3 uC, uSunDir; varying float vZ; varying vec3 vL;${BAR}
#ifdef POST
varying vec3 vPost;
#endif
 varying vec3 vN, vV, vP, vW; varying float vD;
${PLAN}void main() { vec3 n = normalize( vN ); float f = 1.0 - abs( dot( n, normalize( vV ) ) ), rim = pow( f, 3.0 ), lam = 0.5 + 0.5 * abs( vW.y ) ;
 vec3 q = vP * vec3( 0.5, 1.0, 0.5 ), w = fwidth( q ); vec3 g = 1.0 - min( abs( fract( q - 0.5 ) - 0.5 ) / max( w, 1e-4 ), 1.0 ); vec3 aw = abs( vW ); float near = 1.0 - smoothstep( 80.0, 420.0, vD );
 float grid = max( g.y * ( 1.0 - aw.y ), max( g.x * ( 1.0 - aw.x ), g.z * ( 1.0 - aw.z ) ) * smoothstep( 0.5, 0.9, aw.y ) * ( 1.0 - 0.9 * smoothstep( 0.15, 0.6, uSmear ) ) /* lines 2 m apart would seem to run backwards at speed */ ) * near;
 float sweep = pow( 0.5 + 0.5 * sin( ( vP.x + vP.z ) * 0.010 - uTime * 1.3 ), 30.0 );
 float l = ( 0.20 * lam + rim * 0.9 + grid * 0.55 + sweep * 0.14 ) * uGain * mix( 1.6, 0.75, uNight ); float a = clamp( 0.34 + rim * 0.4 + grid * 0.3, 0.0, 0.85 ) * min( uGain, 1.0 );

#if defined( TRACK ) || defined( POST )
 gl_FragColor = planOf( aw, vD ) * mix( uNear, 1.0, smoothstep( 20.0, 160.0, vD ) );
#else
 gl_FragColor = vec4( mix( uC, vec3( 1.0, 0.86, 0.6 ), clamp( rim * 0.6 + sweep * 0.25, 0.0, 0.8 ) ) * l, a * mix( 0.75, 0.5, uNight ) ) * mix( uNear, 1.0, smoothstep( 20.0, 160.0, vD ) );
 float run = smoothstep( 0.05, 0.4, uSmear ); if ( run > 0.0 ) { float bar = rushBar( vZ + 10.2, 20.0, 0.4, max( uSmear, 0.1 ) ) * run * ( 1.0 - smoothstep( 90.0, 260.0, vD ) ); gl_FragColor += vec4( mix( uC, vec3( 1.0, 0.86, 0.6 ), 0.4 ) * 0.55 * uGain, 0.25 ) * bar; } // at speed: bars of light across the deck and up its walls, 20 m apart
#endif
#ifdef POST
 ${FADE} gl_FragColor *= post;
#endif
}` });
}
// Track and masts that are still to come are a drawing on the real deck, as a surveyor would set them out: clean lines and next to no fill, so that concrete and the shadow of the train show through.
// Lines keep at least a pixel and pay for it with their strength; what repeats along the line runs together at speed (rushBar)
const PLAN = /* glsl */`
#if defined( TRACK ) || defined( POST )
float pen( float d, float w ) { float f = max( fwidth( d ), 1e-4 ), k = max( w, f * 0.75 ); return ( 1.0 - smoothstep( k - f * 0.5, k + f * 0.5, abs( d ) ) ) * sqrt( w / k ); }
vec4 planOf( vec3 aw, float dist ) { float ink = 0.0, wash = 0.05;
#ifdef TRACK
 float x = abs( vL.x ) - 2.25, r = abs( abs( x ) - 0.75 ), s = max( uSmear + fwidth( vL.z ), 0.004 ), up = smoothstep( 0.5, 0.9, aw.y ), nigh = 1.0 - smoothstep( 60.0, 260.0, dist );
 if ( vL.y > - 0.205 ) ink = mix( 0.42, 1.0, up ); // the rails: a line along the head, the web behind it fainter
 else if ( vL.y > - 0.23 ) { ink = max( pen( abs( x ) - 1.085, 0.022 ), step( abs( x ), 1.1 ) * rushBar( vL.z + 20.03, 5.0, 0.06, s ) ) * 0.8; ink = max( ink, step( r, 0.17 ) * rushBar( vL.z + 0.3925, 0.625, 0.10, s ) * 0.42 * nigh ); wash = 0.10; } // slabs and the places of the fastenings
 else ink = pen( vL.y + 0.7, 0.018 ) * 0.5;
#else
 if ( vL.x > 5.1 && vL.x < 5.75 ) { ink = abs( vL.x - 5.42 ) > 0.1285 ? pen( 1.0 - abs( vPost.y ), 0.10 ) : pen( abs( vL.x - 5.42 ) - 0.13, 0.014 ); wash = 0.10; } else ink = 0.75; // only the edges of the post; its arms are lines already
#endif
 float lit = uGain * mix( 1.6, 0.75, uNight ); return vec4( mix( uC, vec3( 1.0, 0.80, 0.5 ), 0.10 ) * lit * ( ink * 0.62 + wash * 0.55 ), clamp( ink * 0.92 + wash, 0.0, 0.95 ) * min( uGain, 1.0 ) ); }
#endif
`;
const HOLO_V = `#include <common>
varying vec3 vN, vV, vP, vW, vL; varying float vD, vZ;
#ifdef POST
uniform float uSmear; varying vec3 vPost;
#endif
void main() { vec3 transformed = position; vec3 n = normal;
#ifdef POST
 ${POST}
#endif
 mat4 mm = modelMatrix;
#ifdef USE_INSTANCING
 mm = modelMatrix * instanceMatrix;
#endif
 vW = normalize( mat3( mm ) * n ); vP = ( mm * vec4( transformed, 1.0 ) ).xyz; vZ = position.z; vL = position;
#ifdef RING
 if ( gl_InstanceID % 20 == 0 ) vZ -= 10.0; // the rings stand in rows of 40, a metre each
#endif
#ifdef WALL
 if ( gl_InstanceID % 8 < 2 || gl_InstanceID % 8 == 4 || gl_InstanceID % 8 == 5 ) vZ -= 10.0; // and the panels of the wall in rows of eight, ten metres each, left and right in turn
#endif

 #include <project_vertex>
 vN = normalize( ( viewMatrix * vec4( vW, 0.0 ) ).xyz ); vV = normalize( - mvPosition.xyz ); vD = length( mvPosition.xyz ); }`;
export const holoDepthMaterial = post => new THREE.ShaderMaterial({ uniforms: { uSmear: smear }, defines: post ? { POST: 1 } : {}, colorWrite: false, side: THREE.DoubleSide, vertexShader: HOLO_V, fragmentShader: 'void main() { gl_FragColor = vec4( 0.0 ); }' });
export async function create(ctx) {
  const { scene, line, origin } = ctx, sched = await json('public/data/build.json'), B = sched.bay, S0 = sched.s0, NB = sched.p.length, Y = v => 2020 + v / 100;
  let kit = null, stocked = false; const group = new THREE.Group(); group.name = 'line'; scene.add(group); // the models come later, see models(): from space only the ribbon is drawn
  const dark = new THREE.MeshBasicMaterial({ color: 0x07090d, side: THREE.DoubleSide, fog: false }); // unbored tunnel: light on black, so that nothing outside shows through
  const holoT = Object.assign(holoMaterial(0xff9a1f, .42), { defines: { RING: 1 } }), holo = ctx.holo = holoMaterial(), holoZ = ctx.holoDepth = holoDepthMaterial(), holoP = holoMaterial(0xff9a1f, 1, true), holoPZ = solidOnly(holoDepthMaterial(true)), bent = new Map(); holoP.uniforms.uGain = holo.uniforms.uGain; holoP.uniforms.uNear = { value: 1 }; const holoW = Object.assign(holoMaterial(), { defines: { WALL: 1 } }); holoW.uniforms.uGain = holo.uniforms.uGain; const holoK = Object.assign(holoMaterial(), { defines: { TRACK: 1 } }); holoK.uniforms.uGain = holo.uniforms.uGain; const holoF = holoMaterial(0xffc98a, 1.5); holoF.uniforms.uNear = holoP.uniforms.uNear; /* tunnel lamps that are not there yet */
  // curved bays: the straight 40 m models are bent to the local radius in the vertex shader. What repeats along them is drawn as an open shutter sees it, see rush.js
  const bend = (m, kind = '') => { const k = kind + m.uuid; if (!bent.has(k)) bent.set(k, ctx.mats[`bent_${kind}${m.name}`] = kind === 'post' ? postMaterial(m) : kind === 'pier' ? pierMaterial(m, ctx.detailTexture) : rushMaterial(m, kind, ctx.detailTexture)); return bent.get(k); };
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), Sc = new THREE.Vector3(), E = new THREE.Euler(0, 0, 0, 'YXZ');
  // a pool draws one named node (all of its materials) many times
  class Pool {
    constructor(name, max, o = {}) { const n = kit.getObjectByName(name); if (!n) throw Error('kit: ' + name); this.max = max; this.meshes = []; this.bends = [];
      n.traverse(c => { if (!c.isMesh) return; let g = c.geometry; const look = o.look === 'pier' ? /^concrete/.test(c.material.name) ? 'pier' : '' : !o.bend && o.look !== 'post' ? '' : /^(track|bed)$/.test(o.look) && !/^concrete/.test(c.material.name) ? c.material.name === 'steel' ? 'head' : 'rail' : o.look; if (o.bend) { g = g.clone(); const a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aBend', a); this.bends.push(a); }
        const m = new THREE.InstancedMesh(g, o.holo ? /^tunnel_ring/.test(name) ? holoT : o.look === 'post' ? holoP : o.look === 'lamp' ? holoF : o.look === 'wall' ? holoW : /^(track|bed)$/.test(o.look) ? holoK : holo : o.bend || look ? bend(c.material, look) : c.material, max); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.castShadow = !o.holo && !!o.shadow; m.receiveShadow = !o.holo; m.count = 0; if (o.map >= 0 && m.castShadow) castsIn(m, o.map); const late = o.look === 'post' ? 885 : 0; /* what is see-through at speed is drawn after the sky, or the sky would cover it */ m.renderOrder = late && 905; if (o.holo) { m.renderOrder = 20 + late; const z = new THREE.InstancedMesh(g, /^tunnel_/.test(name) ? dark : o.look === 'post' ? holoPZ : holoZ, 1); z.instanceMatrix = m.instanceMatrix; z.frustumCulled = false; z.renderOrder = 19 + late; z.count = 0; m.userData.z = z; group.add(z); } group.add(m); this.meshes.push(m); }); this.n = 0; this.upto = new Uint16Array(MID + 2); /* how many stand within so many bays of the middle: the shadow maps need no more than they can show */ for (const m of this.meshes) if (m.castShadow) { const was = [m.onBeforeShadow, m.onAfterShadow]; m.onBeforeShadow = (...a) => { was[0].apply(m, a); m.count = Math.min(m.count, this.upto[Math.min(MID, Math.ceil((a[3].right * 1.42 + lead) / 40) + 1)]); }; m.onAfterShadow = (...a) => { was[1].apply(m, a); m.count = this.all; }; } this.all = 0; }
    add(m, bx = 0, by = 0, s0 = 0, sense = 1) { if (this.n >= this.max) return; for (const k of this.meshes) m.toArray(k.instanceMatrix.array, this.n * 16); for (const b of this.bends) { const o = this.n * 4; b.array[o] = bx; b.array[o + 1] = by; b.array[o + 2] = s0; b.array[o + 3] = sense; } this.n++; }
    mark(o) { this.upto[o] = this.n; }
    flush() { this.all = this.n; for (const k of this.meshes) { k.count = this.n; k.visible = this.n > 0; const z = k.userData.z; if (z) { z.count = this.n; z.visible = k.visible; } if (this.n) { k.instanceMatrix.clearUpdateRanges(); k.instanceMatrix.addUpdateRange(0, this.n * 16); k.instanceMatrix.needsUpdate = true; } } if (this.n) for (const b of this.bends) b.needsUpdate = true; this.n = 0; }
  }
  const lite = ctx.mobile, MOST = most(lite, 'bays'), WIRE = lite ? 8 : 26, MID = lite ? 160 : 420, pool = {}; let NEAR = ctx.quality.bays, WALL = ctx.quality.wall; // bays each side of the camera
  ctx.bus.on('graphics', () => { NEAR = ctx.quality.bays; WALL = ctx.quality.wall; key = ''; });
  const def = (k, name, max, o) => { pool[k] = new Pool(name, max, o); pool[k + '_h'] = new Pool(kit.getObjectByName(name + '_lod1') ? name + '_lod1' : name, max, { ...o, holo: true, bend: false }); }, lod = (k, name, max, o) => { pool[k + '1'] = new Pool(name + '_lod1', max, lite ? { ...o, shadow: !o?.small, map: 1 } : { ...o, shadow: true }); pool[k + '1_h'] = new Pool(name + '_lod1', max, { holo: true, look: k === 'track' ? 'track' : k === 'mast' ? 'post' : '' }); };
  const n2 = MOST * 2 + 4, m2 = MID * 2 + 4;
  let asked = null; const models = () => asked ||= (async () => { kit = await ctx.loadModel('track'); await turn();
  for (const k of ['cap', 'shaft']) def(k + '_portal', `pier_portal_${k}`, 40, { shadow: true });
  for (const [k, name] of [['girder', 'girder_40'], ['track', 'track_40']]) { def(k, name, n2, { bend: true, shadow: k === 'girder', look: k === 'girder' ? 'girder' : 'bed' }); lod(k, name, m2); await turn(); }
  const run = (k, name, max, look, shadow) => { pool[k + '_f'] = new Pool(name + '_lod1', max, { bend: true, look, shadow }); }; run('track', 'track_40', n2, 'track', false); // at speed: the plain shape, with its marks in the shader
  for (const t of ['rect', 'round', 'well']) { const pier = { shadow: true, look: 'pier' }; def('cap_' + t, `pier_${t}_cap`, n2, pier); lod('cap_' + t, `pier_${t}_cap`, m2, pier); def('shaft_' + t, `pier_${t}_shaft`, n2, pier); lod('shaft_' + t, `pier_${t}_shaft`, m2, pier); await turn(); }
  def('pile', 'pile_cap', n2, {}); def('well', 'pier_well_base', 200, {}); const small = lite ? { map: 0, small: true } : {}; def('mast', 'ohe_mast', n2 * 2, { shadow: true, look: 'post', ...small }); lod('mast', 'ohe_mast', m2 * 2, small); def('nb', 'noise_barrier_10', n2 * 8, { shadow: true, look: 'wall', ...small }); lod('nb', 'noise_barrier_10', 2400, small); def('nbg', 'noise_barrier_glass_10', n2 * 8, { look: 'wall' }); lod('nbg', 'noise_barrier_glass_10', 1200); for (const [k, name] of [['nb', 'noise_barrier_10'], ['nbg', 'noise_barrier_glass_10']]) run(k, name, n2 * 8, 'wall', k === 'nb'); await turn();
  def('ring', 'tunnel_ring', 260, {}); lod('ring', 'tunnel_ring', 900); def('fit', 'tunnel_fitting', 60, { look: 'lamp' }); def('portal', 'portal', 24, { shadow: true }); for (const L of [60, 100, 130]) { def('truss' + L, 'truss_' + L, 12, { shadow: true }); lod('truss' + L, 'truss_' + L, 40, {}); await turn(); }
    stocked = true; key = ''; })();
  // overhead wires for the near window
  const WMAX = 9000, wPos = new Float32Array(WMAX * 6), wGeo = new THREE.BufferGeometry(); wGeo.setAttribute('position', new THREE.BufferAttribute(wPos, 3).setUsage(THREE.DynamicDrawUsage)); const wires = new THREE.LineSegments(wGeo, new THREE.LineBasicMaterial({ color: 0x2b2f33, transparent: true, opacity: .85 })); wires.frustumCulled = false; group.add(wires);
  const DMAX = 2400, dPos = new Float32Array(DMAX * 6), dGeo = new THREE.BufferGeometry(); dGeo.setAttribute('position', new THREE.BufferAttribute(dPos, 3).setUsage(THREE.DynamicDrawUsage)); const drawn = new THREE.LineSegments(dGeo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uC: { value: new THREE.Color(0xff9a1f) }, uGain: holo.uniforms.uGain, uNight: uniforms.uNight }, vertexShader: 'varying float vD;\nvoid main() { vec3 transformed = position;\n#include <project_vertex>\nvD = length( mvPosition.xyz ); }', fragmentShader: 'uniform vec3 uC; uniform float uGain, uNight; varying float vD; void main() { gl_FragColor = vec4( uC * uGain * mix( 1.0, 0.5, uNight ), 0.75 * ( 1.0 - smoothstep( 180.0, 520.0, vD ) ) ); }' })); drawn.frustumCulled = false; drawn.renderOrder = 906; group.add(drawn); // wires to come: dashes, as on a drawing
  // ---- status of a bay at a date
  const at = (k, i) => sched[k][i], prog = (k, i, d, dur) => { const v = at(k, i); return v < 0 ? 1 : clamp((d - Y(v)) / dur, 0, 1); };
  const statusAt = (i, d) => prog('o', i, d, .02) >= 1 && prog('t', i, d, .02) >= 1 ? 4 : prog('t', i, d, .02) >= 1 ? 3 : prog('g', i, d, .02) >= 1 ? 2 : prog('p', i, d, .02) >= 1 ? 1 : 0;
  ctx.build = { sched, B, S0, NB, statusAt, bayOf: s => clamp(Math.floor((s - S0) / B), 0, NB - 1), sOf: i => S0 + (i + .5) * B, totals(d) { const o = [0, 0, 0, 0, 0]; for (let i = 0; i < NB; i++) for (let k = statusAt(i, d); k >= 0; k--) o[k]++; return o.map(v => v * B / 1000); } };
  // what the world is drawn as: the finished line (the default), or the line as it stands on the clock's date (Progress, the flight, the building sites).
  // Everything that DRAWS reads ctx.build.seen(); everything that COUNTS or WRITES a figure keeps ctx.clock.date. A change is announced on ctx.bus as 'progress'.
  ctx.build.progress = false; ctx.build.seen = () => ctx.build.progress ? ctx.clock.date : 9999; ctx.build.showProgress = on => { on = !!on; if (on === ctx.build.progress) return; ctx.build.progress = on; ctx.bus.emit('progress', on); };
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
    const ic = Math.floor((sc - S0) / B), a = clamp(ic - MID, 0, NB), b = clamp(ic + MID + 1, 0, NB), under = ctx.under; let nw = 0, nd = 0;
    for (let o = 0; o <= MID; o++) { for (const i of o ? [ic - o, ic + o] : [ic]) { if (i < a || i >= b) continue; // from the middle outwards
      const s = S0 + (i + .5) * B, way = i * B % 3200 + 20 /* metres along the line at the middle of the bay, for the shader */, near = Math.abs(i - ic) <= NEAR, kind = line.kindAt(s), pr = prog('p', i, date, .12), pg = prog('g', i, date, .03), ptk = prog('t', i, date, .04), po = prog('o', i, date, .03), pn = prog('n', i, date, .03); const cut = besideStation(i); if (cut === 0) continue; const mid = cut ? (cut[0] + cut[1]) / 2 : s, part = cut ? (cut[1] - cut[0]) / B : 1;
      const own = ctx.siteBays && ctx.siteBays.get(i); place(s); const g = near && ctx.fineGround && kind !== 'bridge' ? ctx.fineGround(pt.x, pt.z) ?? pt.ground : pt.ground, h = pt.y - g; line.at(s - 20, p2); let d = pt.yaw - p2.yaw; const bx = -d / 20, by = 0; // curvature
      if (kind === 'tunnel') { if (own !== undefined) continue; if (near && !under && i > 0 && line.kindAt(s - B) !== 'tunnel') { place(s - B / 2); put('portal', true, pr >= 1); } if (near && !under && line.kindAt(s + B) !== 'tunnel') { place(s + B / 2, 0, 1); put('portal', true, pr >= 1); }
        if (!under || ctx.director.film) continue; /* the flight brings its own light */ const nr = Math.abs(i - ic); if (nr > 14) continue; for (let k = 0; k < 40; k += 1) { place(s - 20 + k + .5); put('ring', nr <= 2, pr >= 1); } if (nr < 12) for (let k = 0; k < 40; k += 10) { place(s - 20 + k + 5); put('fit', true, pr >= 1); } place(s); put('track', near, ptk >= 1, 1, 1, 1, near ? bx : 0, by, way); continue; }
      const T = trussAt.get(i), inT = trussIn.has(i);
      if (h > 7.6 || kind === 'bridge') { // pier at the start of the bay
        const wet = kind === 'bridge', t = wet ? 'well' : sched.city[i] ? 'rect' : 'round'; if (!inSpan(s - B / 2, 5) && !(cut && cut[0] > s - B / 2)) { place(s - B / 2); const gd = near && !wet && ctx.fineGround ? ctx.fineGround(pt.x, pt.z) ?? p2.ground : p2.ground, gr = gd - (wet ? 1 : 1.6), top = pt.y - 7.3, H = Math.max(.5, top - gr), solid = pr > 0; Q.setFromEuler(E.set(0, pt.yaw, 0));
          const k = ease(clamp(pr * 1.15, 0, 1)); P.y = gr; put('shaft_' + t, near, solid, 1, solid ? H * k : H, 1); P.y = pt.y; if ((!solid || pr > .85) && o <= 130 /* further away it is less than a pixel */) put('cap_' + t, near, solid && pr > .85); if (near && !wet && pr > 0) { P.y = gd - .25; put('pile', true, true); } if (near && wet) { P.y = gr + 1.2; put('well', true, pr > 0); } } }
      // SITES HOOK: sites.js owns what stands on these piers. ctx.siteBays: bay -> 1 deck in place, 0 still light, -1 draw nothing; ctx.siteRev bumps on change
      if (own !== undefined) { if (own >= 0 && !inT) { place(s); put('girder', near, own > 0, 1, 1, 1, near ? bx : 0, by, way); } continue; }
      if (T) { const sp = spans.find(p => p.t === T); place((sp.a + sp.b) / 2); put('truss' + T.model, near, pg >= 1, 1, 1, (sp.b - sp.a) / T.model); }
      for (const e of ends.get(i) || []) { place(e); const gd = (near && ctx.fineGround && ctx.fineGround(pt.x, pt.z)) ?? pt.ground, y = pt.y; E.set(0, pt.yaw, 0); Q.setFromEuler(E); P.y = gd - .3; put('shaft_portal', true, pr > 0, 1, Math.max(.5, y - 7.6 - gd + .3), 1); P.y = y; put('cap_portal', true, pr > .85); }
      for (const [x, y] of rest.get(i) || []) { place((x + y) / 2); put('girder', near, pg > 0, 1, 1, (y - x) / 40, near ? bx : 0, by, way); } 
      place(mid); const drop = pg > 0 && pg < 1 ? (1 - ease(pg)) * 9 : 0;
      if (!inT) { P.y += drop; put('girder', near, pg > 0, 1, 1, part, near ? bx : 0, by, way); P.y -= drop; }
      if (near || pg >= 1) put('track', near, ptk > 0 && pg >= 1, 1, 1, part, near ? bx : 0, by, way);
      const showM = near || Math.abs(i - ic) < 130; if (showM && !inT && (!cut || (s > cut[0] + 2 && s < cut[1] - 2))) { place(s); const sol = po > 0 && pg >= 1; put('mast', near, sol, 1, sol ? .15 + .85 * ease(po) : 1, 1); place(s, 0, 1); put('mast', near, sol, 1, sol ? .15 + .85 * ease(po) : 1, 1); }
      if (Math.abs(i - ic) <= WIRE / 2 && po < 1 && nd < DMAX - 64) for (const x of [-2.25, 2.25]) for (let k = 0; k < 16; k++) { const e = [k, k + .55].map(q => { const u = q / 8 - 1; line.at(mid + u * 20 * part, p2); return [p2.x - p2.nx * x - origin.x, p2.y + 5.02, p2.z - p2.nz * x - origin.z, p2.y + 6.25 - .75 * (1 - u * u)]; }), [A, C] = e; dPos.set([A[0], A[1], A[2], C[0], C[1], C[2], A[0], A[3], A[2], C[0], C[3], C[2]], nd * 6); nd += 2; }
      if (Math.abs(i - ic) <= WIRE && po >= 1 && nw < WMAX - 80) { for (const x of [-2.25, 2.25]) { let ax = 0, ay = 0, az = 0, cy = 0; for (let k = 0; k <= 8; k++) { line.at(mid + (k * 5 - 20) * part, p2); const X = p2.x - p2.nx * x - origin.x, Z = p2.z - p2.nz * x - origin.z, u = k / 8 * 2 - 1, my = p2.y + 6.25 - .75 * (1 - u * u), c = p2.y + 5.02; if (k) { wPos.set([ax, ay, az, X, my, Z, ax, cy, az, X, c, Z], nw * 6); nw += 2; if (k < 8) { wPos.set([X, my, Z, X, c, Z], nw * 6); nw++; } } ax = X; ay = my; az = Z; cy = c; } } }
      if (sched.nb[i] && !inT && !cut && (near || Math.abs(i - ic) < 70)) { const kn = sched.nb[i] === 2 ? 'nbg' : 'nb', sol = pn > 0 && pg >= 1; if (sol || near) for (let k = 0; k < 4; k++) for (const f of [0, 1]) { place(s - 15 + k * 10, 0, f); put(kn, near && Math.abs(i - ic) < (fast ? 12 : WALL), sol, 1, 1, 1, 0, 0, way - 15 + k * 10, f ? -1 : 1); } }
    } for (const k in pool) pool[k].mark(o); }
    for (const k in pool) pool[k].flush(); wGeo.setDrawRange(0, nw * 2); wGeo.attributes.position.clearUpdateRanges(); wGeo.attributes.position.addUpdateRange(0, nw * 6); wGeo.attributes.position.needsUpdate = true; wires.visible = nw > 0; dGeo.setDrawRange(0, nd * 2); dGeo.attributes.position.needsUpdate = true; drawn.visible = nd > 0;
  }
  // ---- the line seen from afar: a screen-space ribbon coloured by status
  const RS = 5, NR = Math.floor(line.n / RS), rp = new Float32Array(NR * 2 * 3), rq = new Float32Array(NR * 2 * 3), ra = new Float32Array(NR * 2 * 2), rc = new Float32Array(NR * 2 * 4), ri = [];
  for (let i = 0; i < NR; i++) { const j = i * RS, j2 = Math.min(line.n - 1, j + RS), j1 = j2 - RS; for (const e of [0, 1]) { const k = (i * 2 + e) * 3; rp.set([line.X[j], Math.max(line.Y[j], line.G[j]), line.Z[j]], k); rq.set([line.X[j2] - line.X[j1], 0, line.Z[j2] - line.Z[j1]], k); ra.set([e * 2 - 1, j * line.step], (i * 2 + e) * 2); } if (i) ri.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2); }
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(rp, 3)); rg.setAttribute('aDir', new THREE.BufferAttribute(rq, 3)); rg.setAttribute('aE', new THREE.BufferAttribute(ra, 2)); rg.setAttribute('aC', new THREE.BufferAttribute(rc, 4)); rg.setIndex(ri);
  const ribMat = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, uniforms: { uExag: uniforms.uExag, uTime: uniforms.uTime, uRes: { value: new THREE.Vector2(innerWidth, innerHeight) }, uW: { value: 5 }, uOp: { value: 1 }, uReveal: ctx.uniforms.uReveal = { value: 1e9 }, uFocus: ctx.uniforms.uFocus = { value: new THREE.Vector2(-1, -1) } },
    vertexShader: `#include <common>
attribute vec3 aDir; attribute vec2 aE; attribute vec4 aC; uniform float uExag, uW; uniform vec2 uRes; varying vec4 vC; varying float vE, vS;
void main() { vec3 transformed = vec3( position.x, position.y * uExag, position.z ); #include <project_vertex>
 vec4 q = projectionMatrix * ( mvPosition + viewMatrix * vec4( normalize( aDir ) * length( mvPosition.xyz ) * 0.01, 0.0 ) );
 vec2 a = gl_Position.xy / gl_Position.w, b = q.xy / q.w, d = normalize( ( b - a ) * uRes + 1e-5 ); gl_Position.xy += vec2( - d.y, d.x ) / uRes * 2.0 * uW * aE.x * gl_Position.w; vC = aC; vE = aE.x; vS = aE.y; }`.replace('{ vec3 transformed', '{\nvec3 transformed').replace('; #include', ';\n#include').replace('project_vertex>\n', 'project_vertex>\n'),
    fragmentShader: `uniform float uTime, uOp, uReveal; uniform vec2 uFocus; varying vec4 vC; varying float vE, vS;
void main() { float e = abs( vE ), core = 1.0 - smoothstep( 0.26, 0.42, e ), glow = exp( - e * e * 5.0 ) * 0.42; float dash = vC.a < 0.5 ? 0.35 + 0.65 * step( 0.5, fract( vS / 4000.0 - uTime * 0.25 ) ) : 1.0;
 float tip = exp( - abs( uReveal - vS ) / 6000.0 ) * step( vS, uReveal ); float vis = step( vS, uReveal ); float foc = uFocus.x < 0.0 ? 1.0 : mix( 0.28, 1.25, step( uFocus.x, vS ) * step( vS, uFocus.y ) );
 float a = ( core * dash + glow ) * uOp * vis * foc; gl_FragColor = vec4( vC.rgb * ( 1.35 + tip * 6.0 ), min( a, 1.0 ) ); }` });
  const rib = new THREE.Mesh(rg, ribMat); rib.frustumCulled = false; rib.renderOrder = 50; scene.add(rib); ctx.bus.on('resize', ([w, h]) => ribMat.uniforms.uRes.value.set(w, h));
  const col = STATUS.map(k => new THREE.Color(COLORS[k])); let rDate = -1;
  function recolor(d) { rDate = d; for (let i = 0; i < NR; i++) { const st = statusAt(ctx.build.bayOf(i * RS * line.step), d), c = col[st]; for (const e of [0, 1]) rc.set([c.r, c.g, c.b, st > 0 ? 1 : .2], (i * 2 + e) * 4); } rg.attributes.aC.needsUpdate = true; }
  if (!ctx.staged) await models();
  return { group, models, update() { { const e = ctx.env, g = Math.min(1, (1.6 + 1.2 * (e.night || 0)) / (e.exposure || 1.6)); holo.uniforms.uGain.value = g; holoT.uniforms.uGain.value = .42 * g; holo.uniforms.uNear.value = holoT.uniforms.uNear.value = ctx.director.mode === 'window' ? .1 : 1; holoP.uniforms.uNear.value = ctx.director.mode === 'window' ? .6 : 1; } // the light keeps its brightness on screen at any exposure
   
    const D = ctx.director, d = ctx.clock.date, alt = D.alt; rib.position.set(-origin.x, 0, -origin.z); let op = clamp((Math.log(alt) - Math.log(900)) / (Math.log(5000) - Math.log(900)), 0, 1); if (D.film) op = clamp(Math.log(D.film.h / 190 || alt / 190) / Math.log(5), 0, 1); /* the flight: its colours say what is built, from lower down */ rib.visible = op > 0; ribMat.uniforms.uOp.value = op; ribMat.uniforms.uW.value = alt > 1e5 ? 9 : 7; if (rib.visible && Math.abs(d - rDate) > .003) recolor(d);
    const show = alt < (D.film ? 1900 : 14000); group.visible = show; if (!show) return; const c = ctx.camera, s = ctx.train && D.mode !== 'orbit' ? D.f?.s ?? ctx.train.s : D.s /* where the riding camera is, which is not always where the train is */, near = line.nearest(c.position.x + origin.x, c.position.z + origin.z).s, sc = D.mode === 'orbit' ? near : s, lk = line.kindAt(sc), un = D.mode !== 'orbit' && lk === 'tunnel'; const film = D.film, high = film ? film.h : 0; ctx.under = un || !!D.under || !!film?.under; if (!stocked) return; { const f = ctx.sun?.shadow.focus; line.at(sc, pt); lead = f ? Math.min(4000, Math.hypot(f.x - pt.x, f.z - pt.z)) : 4000; } fast = smear.value > (fast ? .06 : .09); // above some 30 km/h, for a camera that rides along
    const step = film ? 40 * Math.max(1, Math.round(high / 50)) : 40; NEAR = film && high > 300 ? 0 : ctx.quality.bays; // high up and fast nobody sees a bay
    const k = `${fast}|${ctx.siteRev | 0}|${Math.floor(sc / step)}|${film ? high > 300 : ''}|${d.toFixed(4)}|${origin.x}|${origin.z}|${ctx.under}|${ctx.groundRev | 0}`; if (k !== key) { key = k; fill(sc, d); } } };
}
