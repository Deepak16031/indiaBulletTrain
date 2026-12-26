// Streaming quadtree terrain: real satellite colour + elevation, from a 2600 km view down to 10 m per pixel, with water and night lights.
import * as THREE from 'three';
import { uniforms } from '../core/patch.js';
import { blob, json } from '../core/net.js';
import { turn } from '../core/turns.js';
import { LIFE_GROUND } from './life_ground.js'; // LIFE: plots, rows and soil near the camera
import { createPortals, BOX } from './portals.js';
const N = 128;
// ===== COLOUR GRADE (owned by sky/post) ===== 2016 Sentinel-2 is dark, red and seamed: lift it to real albedo, calm the orange, free the greens.
// c = linear texture colour, q = absolute x/z, water = 0..1
export const TERRAIN_GRADE = /* glsl */`
vec3 terrainGrade( vec3 c, vec2 q, float water ) {
  // the mosaic's brightness step at 25.3 N / 70.3 E is already corrected in the tiles (pipeline/03_tiles.py)
  float l = dot( c, vec3( 0.25, 0.65, 0.10 ) ), red = clamp( ( c.r - c.g * 1.02 ) / ( l + 0.01 ), 0.0, 0.8 ), grn = clamp( ( c.g - c.r * 0.96 ) / ( l + 0.01 ), 0.0, 0.6 );
  vec3 g = mix( vec3( l ), c, 1.0 - 0.4 * red ); g = mix( g, l * vec3( 1.16, 1.0, 0.62 ), 0.7 * red ); // laterite -> dry straw and dust
  g *= mix( vec3( 1.0 ), vec3( 1.04, 1.02, 0.58 ), smoothstep( 0.0, 0.25, grn ) );                           // teal shadows -> crops and forest
  g *= vec3( 1.0, 0.99, 0.88 ) * mix( 2.0, 1.0, smoothstep( 0.03, 0.42, l ) );
  vec3 s = mix( c * vec3( 0.95, 1.10, 1.12 ), l * vec3( 0.62, 1.02, 1.12 ), 0.6 );
  return mix( g, mix( vec3( 0.005, 0.021, 0.038 ), s, smoothstep( 0.03, 0.14, l ) * 0.85 ), water ); // silt keeps a hint of brown, the sea reads slate
}`;
// ===== END COLOUR GRADE =====
function gridGeometry(N) { // unit grid plus a skirt ring; aSkirt = 1 on lowered vertices
  const v = N + 1, pos = [], sk = [], idx = [];
  for (let j = 0; j < v; j++) for (let i = 0; i < v; i++) { pos.push(i / N, 0, j / N); sk.push(0); }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * v + i, b = a + 1, c = a + v, d = c + 1; ((i ^ j) & 1) ? idx.push(a, c, b, b, c, d) : idx.push(a, d, b, a, c, d); }
  const edge = []; for (let i = 0; i < N; i++) edge.push(i); for (let j = 0; j < N; j++) edge.push(j * v + N); for (let i = N; i > 0; i--) edge.push(N * v + i); for (let j = N; j > 0; j--) edge.push(j * v);
  const base = pos.length / 3; edge.forEach(e => { pos.push(pos[e * 3], 0, pos[e * 3 + 2]); sk.push(1); });
  edge.forEach((e, k) => { const n = (k + 1) % edge.length; idx.push(e, edge[n], base + k, edge[n], base + n, base + k); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aSkirt', new THREE.Float32BufferAttribute(sk, 1));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length).fill(0).map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setIndex(idx); return g;
}
export async function create(ctx) {
  const { scene, renderer, origin } = ctx, man = await json('public/data/tiles.json'), S0 = man.s0, TOP = man.top;
  const have = new Set(); for (const k in man.levels) for (const t of man.levels[k]) have.add(`${k}/${t}`);
  const grids = [N, N / 2, N / 4, N / 8].map(gridGeometry) /* flat land needs few triangles: every tile takes the coarsest grid that cannot be told from the full one, see grid() */, group = new THREE.Group(); group.name = 'terrain'; scene.add(group);
  const linear = renderer.extensions.has('OES_texture_float_linear'), tiles = new Map(), thrifty = ctx.mobile || matchMedia('(pointer:coarse)').matches, aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const cv = new OffscreenCanvas(257, 257), cx = cv.getContext('2d', { willReadFrequently: true }); let loading = 0;
  // SITES HOOK: up to three oriented boxes cut out of the ground (undersea trench, tunnel portal, station pit). sites.js owns the values.
  // uCutA = centre x, z, axis x, z (abs); uCutB = half length, half width, corner radius, on. Only tiles near a cut pay for the discard.
  const CUTS = [12050, 68232, 220].map(q => ctx.line.at(q)), cutNear = t => t.k < 6 && CUTS.some(p => p.x > t.x - 700 && p.x < t.x + t.S + 700 && p.z > t.z - 700 && p.z < t.z + t.S + 700);
  const shared = ctx.terrainUniforms = { uCutA: { value: [0, 1, 2].map(() => new THREE.Vector4()) }, uCutB: { value: [0, 1, 2].map(() => new THREE.Vector4()) }, uNightMap: { value: null }, uDetail: { value: ctx.detailTexture }, uWaterN: { value: ctx.waterTexture } };
  // A decoded picture is released as soon as the GPU has it: keeping both copies doubles the memory of every tile
  const upload = (t, b) => { t.image = b; t.needsUpdate = true; renderer.initTexture(t); b.close(); };
  const blank = new THREE.DataTexture(new Uint8Array(4), 1, 1); blank.needsUpdate = true; shared.uNightMap.value = blank; // no lights until the light map is there: swapping the picture later needs no new shader
  async function nightMap() { const b = await blob('public/data/night.webp', { priority: 'low' }).then(b => createImageBitmap(b, { colorSpaceConversion: 'none' })).catch(() => null); if (!b) return; await turn(); let t = shared.uNightMap.value; if (t === blank) { t = shared.uNightMap.value = new THREE.Texture(); t.flipY = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = aniso; } upload(t, b); }
  let lights = null; const night = () => lights ||= nightMap(); if (ctx.staged) ctx.bus.on('ready', () => setTimeout(night, 1200)); else await night(); // the first view is by day
  const portalUniforms = { uPortA: { value: [0, 1, 2].map(() => new THREE.Vector4()) }, uPortOn: { value: [0, 0, 0] } }; let serial = 0;
  function material(t, patch = false) {
    const m = new THREE.MeshStandardMaterial({ roughness: .96, metalness: 0, map: t.map }); m.defines = { USE_UV: '' }; const cut = cutNear(t); if (cut) m.defines.SITE_CUT = ''; if (patch) m.defines.PATCH = ''; else if (t.k === 0) m.defines.PORT_CUT = '';
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, uniforms, shared, portalUniforms, { tH: { value: t.hTex }, uTile: { value: new THREE.Vector4(t.S, t.x, t.z, t.k) }, uFade: t.fade, tP: t.pMap, uP: t.pRect });
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
attribute float aSkirt; uniform sampler2D tH; uniform vec4 uTile; uniform float uExag; varying vec2 vT; varying vec3 vAbs; varying float vDist;
#ifdef PATCH
attribute float aH, aCut; varying vec3 vPN; varying float vCut;
#endif`)
        .replace('#include <begin_vertex>', `ivec2 tc = ivec2( position.xz * 256.0 + 0.5 ); float hh = texelFetch( tH, tc, 0 ).r;
#ifdef PATCH
hh = aH; vPN = normal; vCut = aCut;
#endif
vec2 ep = abs( uTile.yz + position.xz * uTile.x ); hh *= 1.0 - smoothstep( 0.98e6, 1.29e6, max( ep.x, ep.y ) ); // settle onto the sky's globe before the data ends
vec3 transformed = vec3( position.x, hh * uExag - aSkirt * uTile.x * 0.02, position.z ); vT = position.xz; vAbs = vec3( uTile.y + position.x * uTile.x, hh, uTile.z + position.z * uTile.x );`)
        .replace('#include <project_vertex>', '#include <project_vertex>\nvDist = length( mvPosition.xyz );');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
uniform sampler2D tH, tP, uNightMap, uDetail, uWaterN; uniform vec4 uTile, uP; uniform float uExag, uFade, uTime, uNight; uniform vec3 uSunDir; varying vec2 vT; varying vec3 vAbs; varying float vDist; float gWater; vec3 gN;
${TERRAIN_GRADE}
#ifdef SITE_CUT
uniform vec4 uCutA[ 3 ], uCutB[ 3 ];
bool siteCut( vec2 p ) { for ( int i = 0; i < 3; i ++ ) if ( uCutB[ i ].w > 0.5 ) { vec2 d = p - uCutA[ i ].xy, t = uCutA[ i ].zw, q = abs( vec2( dot( d, t ), dot( d, vec2( - t.y, t.x ) ) ) ) - uCutB[ i ].xy + uCutB[ i ].z; if ( length( max( q, 0.0 ) ) + min( max( q.x, q.y ), 0.0 ) < uCutB[ i ].z ) return true; } return false; }
#endif
#ifdef PATCH
varying vec3 vPN; varying float vCut;
#endif
#ifdef PORT_CUT
uniform vec4 uPortA[ 3 ]; uniform float uPortOn[ 3 ];
#endif
${LIFE_GROUND}
float hAt( vec2 u ) { return texture2D( tH, ( u * 256.0 + 0.5 ) / 257.0 ).r; }`)
        .replace('#include <map_fragment>', `
#ifdef SITE_CUT
if ( siteCut( vAbs.xz ) ) discard;
#endif
#ifdef PORT_CUT
for ( int i = 0; i < 3; i ++ ) if ( uPortOn[ i ] > 0.5 ) { vec2 d = vAbs.xz - uPortA[ i ].xy, t = uPortA[ i ].zw; float u = dot( d, t ), v = dot( d, vec2( - t.y, t.x ) ); if ( u > 0.6 - uPortOn[ i ] && u < ${(BOX.u1 - .6).toFixed(1)} && abs( v ) < ${(BOX.v - .6).toFixed(1)} ) discard; }
#endif
vec2 lw = lifeWarp( vAbs.xz, vDist ); float lfw = max( length( fwidth( vAbs.xz ) ) * 0.7, 0.002 ); /* LIFE */ gFt = max( sqrt( length( dFdx( vAbs.xz ) ) * length( dFdy( vAbs.xz ) ) ), 0.002 ); vec4 tx = textureGrad( map, vT + lw, dFdx( vT ), dFdy( vT ) ); if ( uFade < 1.0 ) tx = mix( texture2D( tP, uP.xy + vT * uP.z ), tx, uFade );
gWater = smoothstep( 0.25, 0.75, ( 1.0 - tx.a ) * 2.008 );
vec3 col = terrainGrade( tx.rgb, vAbs.xz, gWater ); // colour grade, defined at the top of this file
float near1 = 1.0 - smoothstep( 1500.0, 9000.0, vDist ), near2 = 1.0 - smoothstep( 60.0, 700.0, vDist );
vec3 d1 = texture2D( uDetail, vAbs.xz / 256.0 ).rgb, d2 = texture2D( uDetail, vAbs.zx / 32.0 ).rgb, d3 = texture2D( uDetail, vAbs.xz / 4.0 ).rgb;
float dt = ( d1.r - 0.5 ) * 0.55 * near1 + ( d2.g - 0.5 ) * 0.38 * near1 + ( d3.b - 0.5 ) * 0.7 * near2;

#ifdef PATCH
col = mix( col, vec3( 0.30, 0.225, 0.15 ) * ( 0.8 + 0.4 * d2.r ), vCut * 0.8 ); // freshly shaped soil
#endif
col *= 1.0 + dt * ( 1.0 - gWater );
col = lifeGround( col, vAbs.xz, vDist, gWater, lfw ); // LIFE
diffuseColor.rgb = mix( col, col * 0.55 + vec3( 0.004, 0.014, 0.018 ), gWater );`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix( 0.97, 0.12 + 0.22 * smoothstep( 2000.0, 60000.0, vDist ), gWater );')
        .replace('#include <normal_fragment_begin>', `
float e = 1.0 / 256.0, tex = uTile.x / 256.0;
vec3 nW = normalize( vec3( ( hAt( vT - vec2( e, 0. ) ) - hAt( vT + vec2( e, 0. ) ) ) * uExag, 2.0 * tex, ( hAt( vT - vec2( 0., e ) ) - hAt( vT + vec2( 0., e ) ) ) * uExag ) );
#ifdef PATCH
nW = normalize( vPN );
#endif
nW.xz += ( d2.gr - 0.5 ) * 0.14 * near2 * ( 1.0 - gWater ); nW = normalize( nW );
if ( gWater > 0.01 ) { vec2 p = vAbs.xz; float a = 1.0 - smoothstep( 3000.0, 30000.0, vDist );
  vec2 w = ( texture2D( uWaterN, p / 64.0 + uTime * vec2( 0.012, 0.007 ) ).xy + texture2D( uWaterN, p.yx / 256.0 - uTime * vec2( 0.004, 0.003 ) ).xy + texture2D( uWaterN, p / 1024.0 + uTime * 0.001 ).xy - 1.5 );
  nW = normalize( mix( nW, vec3( w.x * 0.22 * a, 1.0, w.y * 0.22 * a ), gWater ) ); }
vec3 normal = normalize( ( viewMatrix * vec4( nW, 0.0 ) ).xyz ); vec3 nonPerturbedNormal = normal;`)
        .replace('#include <emissivemap_fragment>', `#ifdef NIGHT_MAP
{ vec2 nu = vec2( ( vAbs.x + 1310720.0 ) / 2621440.0, ( vAbs.z + 1310720.0 ) / 2621440.0 ); vec3 nl = texture2D( uNightMap, nu ).rgb;
  // gain owned by sky/post: city cores from the air, nearly nothing near the ground, where modelled lamps take over
  float g = max( nl.r - 0.07, 0.0 ), hiN = smoothstep( 6000.0, 150000.0, vDist );
  #ifdef A_LIB
    hiN *= smoothstep( 2500.0, 120000.0, uACam.y ); // seen edge-on from the ground the map would be a glowing sheet
  #endif
  g = mix( g * g * 0.0015, g * ( 0.07 + 1.1 * g * g ), hiN );
  #ifdef A_LIB
    float nK = 1.0 - smoothstep( - 0.105, 0.035, dot( uASun.xyz, aUpAt( ( vec4( - vViewPosition, 0.0 ) * viewMatrix ).xyz ) ) ); // night falls along the terminator, not everywhere at once
  #else
    float nK = uNight;
  #endif
  #ifdef A_LIB
    float cityK = 1.0 - smoothstep( 1.0e5, 5.0e5, vDist ); if ( g > 0.0 && cityK > 0.0 ) { float s = texture2D( tCloud, vAbs.xz / 5300.0 ).a * texture2D( tCloud, vAbs.zx / 17900.0 ).a; g *= mix( 1.0, 0.12 + 1.5 * smoothstep( 0.18, 0.46, s ), cityK ); } // blocks and dark gaps the light map is too coarse for
  #endif
  totalEmissiveRadiance += nK * g * mix( vec3( 1.0, 0.56, 0.24 ), vec3( 1.0, 0.80, 0.55 ), smoothstep( 0.35, 0.9, nl.r ) ) * ( 1.0 - gWater ); }
#endif`);
    };
    m.customProgramCacheKey = () => 'terrain' + (cut ? 'c' : '') + (patch ? 'p' : t.k === 0 ? 'o' : ''); m.defines.NIGHT_MAP = '';
    return m;
  }
  // On a phone a tile outside the view comes without its picture (`bare`): it borrows its parent's, and fetches its own once it can be seen. A quarter of the download, that way
  const speck = document.createElement('canvas'); speck.width = speck.height = 2;
  const img = (u, half) => blob(u).then(b => createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none', ...(half ? { resizeWidth: 512, resizeHeight: 512, resizeQuality: 'high' } : {}) }));
  async function load(t) {
    t.state = 1; loading++; const small = ctx.mobile && self.LINE_PACKED && t.k > 0 && t.k < TOP; // a phone takes half-size heights for all but the ground it rides over
    try {
      const [c, h] = await Promise.all([t.bare ? null : img(`public/tiles/${t.key}.webp`, !(t.sharp ??= !thrifty)), img(`public/tiles/${t.key}${small ? '.h' : ''}.png`)]);
      await turn(); cx.drawImage(h, 0, 0); const e = small ? 129 : 257, d = cx.getImageData(0, 0, e, e).data, H = t.H = new Float32Array(257 * 257); let lo = 1e9, hi = -1e9;
      const m2 = small ? 2 : 1; for (let j = 0; j < e; j++) for (let i = 0; i < e; i++) { const q = (j * e + i) * 4, v = H[j * m2 * 257 + i * m2] = (d[q] * 256 + d[q + 1]) / 8 - 100; if (v < lo) lo = v; if (v > hi) hi = v; } h.close();
      if (small) { for (let j = 0; j < 257; j += 2) for (let i = 1, r = j * 257; i < 257; i += 2) H[r + i] = (H[r + i - 1] + H[r + i + 1]) / 2; for (let j = 1; j < 257; j += 2) for (let i = 0, r = j * 257; i < 257; i++) H[r + i] = (H[r + i - 257] + H[r + i + 257]) / 2; }
      if (t.k < 2) for (const st of ctx.line.stations) { const p = st.pos ||= ctx.line.at(st.s), c = t.S / 256; if (p.x < t.x - 500 || p.x > t.x + t.S + 500 || p.z < t.z - 500 || p.z > t.z + t.S + 500) continue; // level the ground under a station
        for (let j = 0; j < 257; j++) for (let i = 0; i < 257; i++) { const dx = t.x + i * c - p.x, dz = t.z + j * c - p.z, u = Math.abs(dx * p.tx + dz * p.tz), v = Math.abs(dx * p.nx + dz * p.nz); if (u > 420 || v > 300) continue; const f = Math.max(0, 1 - Math.max(0, u - 270) / 150) * Math.max(0, 1 - Math.max(0, v - 120) / 180), q = j * 257 + i; H[q] += ((p.y - (st.id === 'bkc' ? -25 : 16)) - .12 - H[q]) * f * f * (3 - 2 * f); } }
      t.lo = lo - 2; t.hi = hi + 2; t.bend = bends(H, t.S); await turn();
      t.hTex = linear ? new THREE.DataTexture(H, 257, 257, THREE.RedFormat, THREE.FloatType) : new THREE.DataTexture(Uint16Array.from(H, THREE.DataUtils.toHalfFloat), 257, 257, THREE.RedFormat, THREE.HalfFloatType);
      t.hTex.minFilter = t.hTex.magFilter = THREE.LinearFilter; t.hTex.needsUpdate = true;
      const m = t.map = new THREE.Texture(); m.colorSpace = THREE.SRGBColorSpace; m.flipY = false; m.generateMipmaps = true; m.minFilter = THREE.LinearMipmapLinearFilter; m.anisotropy = aniso; if (c) upload(m, c); else { m.image = speck; m.needsUpdate = true; }
      t.fade = { value: 1 }; t.pMap = { value: blank }; t.pRect = { value: new THREE.Vector4(0, 0, 1, 0) };
      const p = t.parent; if (p && p.map) { const u = (t.i - p.i * 2) / 2, v = (t.j - p.j * 2) / 2, r = p.pRect.value; if (p.bare) { t.pMap.value = p.pMap.value; t.pRect.value.set(r.x + u * r.z, r.y + v * r.z, r.z / 2, 0); } else { t.pMap.value = p.map; t.pRect.value.set(u, v, .5, 0); } t.fade.value = 0; }
      const mesh = t.mesh = new THREE.Mesh(grids[0], material(t)); mesh.scale.set(t.S, 1, t.S); mesh.frustumCulled = false; mesh.receiveShadow = t.k < 2; mesh.visible = false; mesh.renderOrder = t.k; group.add(mesh); t.serial = ++serial; t.state = 2; if (t.k === 0) ctx.groundRev = (ctx.groundRev | 0) + 1;
    } catch (e) { t.state = 3; t.tries = (t.tries | 0) + 1; const wait = Math.min(30000, 800 * 2 ** t.tries); if (t.tries === 5) console.warn('tile', t.key, e.message); setTimeout(() => { if (t.state === 3) { t.state = 0; if (t.k === TOP) load(t); } }, wait); }
    loading--;
  }
  const node = (k, i, j, parent) => { const key = `${k}/${i}_${j}`; let t = tiles.get(key); if (!t) { const S = S0 * 2 ** k; t = { key, k, i, j, S, x: i * S, z: j * S, state: 0, parent, lo: 0, hi: 300, used: 0 }; tiles.set(key, t); } t.parent = parent; return t; };
  const roots = [[-1, -1], [0, -1], [-1, 0], [0, 0]].map(([i, j]) => node(TOP, i, j, null)); let queue = [], frame = 0, visible = 0;
  await Promise.all(roots.map(load));
  const evict = t => { group.remove(t.mesh); t.mesh.material.dispose(); t.map.dispose(); t.hTex.dispose(); t.map = null; tiles.delete(t.key); if (t.parent) t.parent.kids = null; };
  // After a lost GL context nothing on the GPU is left: fetch the four roots again and let the rest stream in
  ctx.restore.push(async () => { for (const t of [...tiles.values()].filter(t => t.state === 2 && t.k < TOP).sort((a, b) => a.k - b.k)) evict(t); await Promise.all([nightMap(), ...roots.map(async t => { if (t.map) upload(t.map, await img(`public/tiles/${t.key}.webp`, !t.sharp)); })]); });
  // Phones: a tile that is not looked at has a picture of 512 px instead of 1024. The same texture object takes the other size, so whoever fades from it keeps working
  async function repaint(t, sharp) { if (t.busy || t.state !== 2) return; t.busy = true; loading++; try { const b = await img(`public/tiles/${t.key}.webp`, !sharp); await turn(); if (t.map) { t.map.dispose(); upload(t.map, b); t.sharp = sharp; t.bare = false; } else b.close(); t.busy = false; } catch { setTimeout(() => { t.busy = false; }, 5000); } loading--; }
  // Phones: refine only what is near (the life layer needs its heights) or inside a widened view, and hold about CAP tiles, SHARP of them at full size (5.3 MB, the others 1.3 MB)
  const NEAR = 9000, CAP = 64, SHARP = 30, blurred = []; let flying = false, diving = false; /* diving: from the map into the train; what flies past keeps its parent's picture */ // in a flight between places pictures stay small until the last stretch
  const wide = new THREE.Frustum(), P4 = new THREE.Matrix4(), fr = new THREE.Frustum(), M4 = new THREE.Matrix4(), box = new THREE.Box3(), cam = new THREE.Vector3();
  const dist = t => Math.hypot(Math.max(t.x - cam.x, cam.x - t.x - t.S, 0), Math.max(cam.y - t.hi * uniforms.uExag.value, 0), Math.max(t.z - cam.z, cam.z - t.z - t.S, 0));
  const bound = (t, d) => { const ex = uniforms.uExag.value, drop = 2 + (d * d) / 1.2742e7; box.min.set(t.x - origin.x, t.lo * ex - t.S * .02 - drop - (t.S > 3e5 ? 3e5 : 0), t.z - origin.z); box.max.set(t.x + t.S - origin.x, t.hi * ex + 2, t.z + t.S - origin.z); return box; };
  // How far each coarser grid strays from the full one, in metres: 3.5 times the mean square, so that one odd height does not decide, and the bend of the Earth inside one cell
  function bends(H, S) { return [2, 4, 8].map(m => { let s = 0, n = 0, top = 0; for (let j = 0; j < N; j += m) for (let i = 0; i < N; i += m) { const q = (j * 257 + i) * 2, a = H[q], b = H[q + 2 * m], c = H[q + 514 * m], d = H[q + 516 * m], odd = (i / m ^ j / m) & 1; for (let v = 0; v < m; v++) for (let u = 0; u < m; u++) { const f = u / m, g = v / m, h = odd ? f + g < 1 ? a + (b - a) * f + (c - a) * g : d + (c - d) * (1 - f) + (b - d) * (1 - g) : f > g ? a + (b - a) * f + (d - b) * g : a + (d - c) * f + (c - a) * g, e = Math.abs(H[q + v * 514 + u * 2] - h); s += e * e; n++; if (e > top) top = e; } } return Math.min(top, 3.5 * Math.sqrt(s / n)) + (S * m / N) ** 2 / 5.1e7; }); }
  let lod = 1, perM = 1000; // perM: pixels a metre covers at a distance of one metre
  function grid(t, d) { if (t.k === 0 && d < ctx.quality.exact) return grids[0]; /* what stands and lies on the land was seated on this surface */ let g = thrifty && ctx.mobile ? 1 : 0; const far = ctx.quality.bend * Math.max(d, 1) / perM, ex = Math.max(1, uniforms.uExag.value); while (g < 3 && t.bend[g] * ex < far) g++; return grids[g]; }
  function visit(t, show) {
    t.used = frame; const d = dist(t);
    const kidsExist = t.k > 0 && have.has(`${t.k - 1}/${t.i * 2}_${t.j * 2}`);
    if (kidsExist && d < t.S * lod && (!thrifty || d < (ctx.director?.film ? 1200 : NEAR) || wide.intersectsBox(bound(t, d)))) {
      const K = t.kids || (t.kids = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([a, b]) => node(t.k - 1, t.i * 2 + a, t.j * 2 + b, t))); let ok = true;
      for (const c of K) { c.used = frame; if (c.state === 0) { queue.push([d / c.S, c]); const dc = dist(c), near = !thrifty || wide.intersectsBox(bound(c, dc)); c.sharp = !thrifty || !flying && !diving && near && (ctx.ready || dc < c.S) /* what is loaded ahead takes little memory: full size only where it will show */; c.bare = !near || diving; } if (c.state !== 2) ok = false; }
      if (ok) { for (const c of K) visit(c, show); return; }
    }
    if (t.state !== 2 || !show) return;
    if (fr.intersectsBox(bound(t, d))) { t.seen = frame; if (!diving && (t.bare || !t.sharp && !flying && d < t.S * (ctx.ready ? 2 : 1))) blurred.push(t); t.mesh.visible = true; t.mesh.geometry = grid(t, d); t.mesh.position.set(t.x - origin.x, 0, t.z - origin.z); visible++; }
  }
  // Height of the surface that is really drawn: the mesh uses every second height sample, with alternating diagonals (see gridGeometry).
  function tileHeight(t, x, z) { const u = clamp01((x - t.x) / t.S) * N, v = clamp01((z - t.z) / t.S) * N, i = Math.min(u | 0, N - 1), j = Math.min(v | 0, N - 1), f = u - i, g = v - j, H = t.H, q = (j * 257 + i) * 2, a = H[q], b = H[q + 2], c = H[q + 514], d = H[q + 516];
    if ((i ^ j) & 1) return f + g < 1 ? a + (b - a) * f + (c - a) * g : d + (c - d) * (1 - f) + (b - d) * (1 - g); return f > g ? a + (b - a) * f + (d - b) * g : a + (d - c) * f + (c - a) * g; }
  const clamp01 = q => Math.min(1, Math.max(0, q)), fine = (x, z) => { const t = tiles.get(`0/${Math.floor(x / S0)}_${Math.floor(z / S0)}`); return t && t.state === 2 ? t : null; };
  function meshAt(x, z) { for (let k = 0; k <= TOP; k++) { const S = S0 * 2 ** k, t = tiles.get(`${k}/${Math.floor(x / S)}_${Math.floor(z / S)}`); if (t && t.H) return tileHeight(t, x, z); } return 0; }
  let portals = null; const groundAt = (x, z) => { const h = portals && portals.heightAt(x, z); return h ?? meshAt(x, z); };
  ctx.groundAt = groundAt; ctx.fineGround = (x, z) => { const t = fine(x, z); return t ? tileHeight(t, x, z) : undefined; };
  // Places somebody will look from soon (core/rehearse.js): their tiles are loaded and kept, although the camera is elsewhere. eye() remembers the present view
  const eyes = [], eyeCam = new THREE.PerspectiveCamera(); let until = 0;
  const eye = () => { const c = ctx.camera; eyes.push({ x: c.position.x + origin.x, y: c.position.y, z: c.position.z + origin.z, q: c.quaternion.clone(), fov: c.fov, ex: uniforms.uExag.value, lod: ctx.quality.lod }); };
  const keep = sec => { until = performance.now() + sec * 1000; }, done = () => { if (ctx.ready) eyes.length = 0; }; ctx.bus.on('mode', done); ctx.bus.on('place', v => v !== 'hero' && done());
  function lookAhead() { if (ctx.ready && performance.now() > until) return done(); const ex = uniforms.uExag.value, own = lod, was = [flying, diving]; flying = diving = false;
    for (const e of eyes) { eyeCam.fov = e.fov; eyeCam.aspect = ctx.camera.aspect; eyeCam.near = ctx.camera.near; eyeCam.far = ctx.camera.far; eyeCam.position.set(e.x - origin.x, e.y, e.z - origin.z); eyeCam.quaternion.copy(e.q); eyeCam.updateMatrixWorld(); eyeCam.updateProjectionMatrix(); cam.set(e.x, e.y, e.z); uniforms.uExag.value = e.ex; lod = e.lod;
      P4.copy(eyeCam.projectionMatrix); P4.elements[0] *= .5; P4.elements[5] *= .6; wide.setFromProjectionMatrix(M4.multiplyMatrices(P4, eyeCam.matrixWorldInverse), eyeCam.coordinateSystem, eyeCam.reversedDepth); for (const r of roots) visit(r, false); }
    uniforms.uExag.value = ex; lod = own; [flying, diving] = was; }
  return { tiles, night, eye, keep, ahead(list) { eyes.length = 0; eyes.push(...list); keep(12); } /* the flight says where it will be next */, heightOf: tileHeight, get stats() { return { loaded: [...tiles.values()].filter(t => t.state === 2).length, visible, loading, queued: queue.length }; },
    get idle() { return loading === 0 && queue.length === 0; },
    update(dt) {
      frame++; visible = 0; const film = ctx.director?.film; lod = ctx.quality.lod * (film?.lod ?? 1); perM = (ctx.renderSize?.y || 1080) / 2 / Math.tan(ctx.camera.fov * Math.PI / 360); queue.length = blurred.length = 0; { const q = thrifty && ctx.director?.trip; flying = !!q && q.t < .85 || thrifty && !!film?.on; diving = thrifty && !q && ctx.director?.blend < .8 && ctx.director.mode !== 'orbit'; } const c = ctx.camera; cam.set(c.position.x + origin.x, c.position.y, c.position.z + origin.z); M4.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); fr.setFromProjectionMatrix(M4, c.coordinateSystem, c.reversedDepth);
      if (thrifty) { P4.copy(c.projectionMatrix); P4.elements[0] *= .5; P4.elements[5] *= .6; wide.setFromProjectionMatrix(M4.multiplyMatrices(P4, c.matrixWorldInverse), c.coordinateSystem, c.reversedDepth); }
      for (const t of tiles.values()) if (t.mesh) { if (t.mesh.visible && !t.bare && t.fade.value < 1) t.fade.value = Math.min(1, t.fade.value + dt * 2.2); t.mesh.visible = false; }
      for (const r of roots) visit(r, true);
      if (eyes.length && (!ctx.ready || frame % 20 === 0)) lookAhead(); // in the same frames in which old tiles are thrown away, further down
      if (!portals && ctx.build && ctx.line.kindAt) portals = createPortals(ctx, { meshAt, fine, patchMaterial: t => material(t, true), portalUniforms }); if (portals) portals.update();
      queue.sort((a, b) => a[0] - b[0]); const most = ctx.urgent ? 3 : 8; for (const [, t] of queue) { if (loading >= most) break; if (t.state === 0) load(t); }
      queue = queue.filter(q => q[1].state === 0); for (const t of blurred) if (loading < most) repaint(t, !flying);
      if (frame % (thrifty ? 20 : 120) === 0) { // oldest first, children before their parent, whose picture they may still fade from
        const idle = [...tiles.values()].filter(t => t.k < TOP && t.state === 2 && t.used < frame).sort((a, b) => a.used - b.used || a.k - b.k); let n = thrifty ? tiles.size - CAP : 0; if (thrifty) for (const t of tiles.values()) if (t.state !== 2) n--;
        for (const t of idle) { if (frame - t.used > (thrifty ? 300 : 900) || n > 0) { evict(t); n--; } else break; }
        if (thrifty) { const s = [...tiles.values()].filter(t => t.sharp && t.state === 2), old = s.filter(t => !t.busy && frame - (t.seen || 0) > 45).sort((a, b) => (a.seen || 0) - (b.seen || 0)); for (const t of old.slice(0, Math.min(8, s.length - (eyes.length ? 12 : SHARP)))) repaint(t, false); } }
    } };
}
