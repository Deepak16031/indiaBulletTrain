// Shared parts for the construction sites: one vertex-coloured material, a geometry builder, flattened machines, crews and particles.
import * as THREE from 'three';
import { uniforms } from '../core/patch.js';
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const rnd = seed => { let a = seed | 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
const hash = (x, y, z) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1274126177) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
export function noise(x, y, z = 0) { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), s = t => t * t * (3 - 2 * t), u = s(x - i), v = s(y - j), w = s(z - k), L = c => lerp(lerp(hash(i, j, c), hash(i + 1, j, c), u), lerp(hash(i, j + 1, c), hash(i + 1, j + 1, c), u), v); return lerp(L(k), L(k + 1), w); }
export const fbm = (x, y, z = 0) => noise(x, y, z) * .55 + noise(x * 2.1, y * 2.1, z * 2.1) * .28 + noise(x * 4.3, y * 4.3, z * 4.3) * .17;

// Colours: [sRGB hex, roughness, metalness, glow]
export const C = { conc: [0xb4afa4, .85, 0], concD: [0x86827a, .9, 0], concWet: [0x6f6d67, .55, 0], steel: [0x8b9197, .45, .7], rust: [0x7a4630, .9, .1], rebar: [0x70503e, .8, .3], yellow: [0xe9ab1b, .5, .1], blue: [0x1f5c99, .5, .2], red: [0xb8322a, .5, .1], green: [0x2f7d4f, .6, 0], white: [0xe6e4dd, .5, 0], dark: [0x2b2e31, .7, .2], soil: [0x8a6242, 1, 0], soilD: [0x5f4632, 1, 0], sand: [0xb79d72, 1, 0], rock: [0x4d5054, .9, 0], shot: [0x9b9790, .95, 0], wood: [0x8a6a45, .9, 0], tarp: [0x2a63a8, .7, 0], lampC: [0xe8f1ff, .4, 0, 1], lampW: [0xffd39a, .4, 0, 1], lampR: [0xff3a28, .4, 0, 1] };
const cv = new THREE.Color();
export class Geo {
  constructor() { this.p = []; this.n = []; this.c = []; this.m = []; this.T = new THREE.Matrix4(); this.S = []; this.v = new THREE.Vector3(); this.N = new THREE.Matrix3(); }
  at(x, y, z, ry = 0, rx = 0, rz = 0) { this.S.push(this.T.clone()); this.T.multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')).setPosition(x, y, z)); return this; }
  up() { this.T = this.S.pop(); return this; }
  tri(a, b, c, col, na, nb, nc, ao = [1, 1, 1]) {
    const T = this.T, A = this.v, P = [a, b, c].map(q => A.set(...q).applyMatrix4(T).toArray()); let N;
    if (na) { this.N.setFromMatrix4(T); N = [na, nb, nc].map(q => A.set(...q).applyMatrix3(this.N).normalize().toArray()); }
    else { const u = P[1].map((v, i) => v - P[0][i]), w = P[2].map((v, i) => v - P[0][i]), n = A.set(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]).normalize().toArray(); N = [n, n, n]; }
    cv.set(col[0]); for (let i = 0; i < 3; i++) { this.p.push(...P[i]); this.n.push(...N[i]); this.c.push(cv.r * ao[i], cv.g * ao[i], cv.b * ao[i]); this.m.push(col[1], col[2], col[3] || 0); }
  }
  quad(a, b, c, d, col, ao = [1, 1, 1, 1]) { this.tri(a, b, c, col, 0, 0, 0, [ao[0], ao[1], ao[2]]); this.tri(a, c, d, col, 0, 0, 0, [ao[0], ao[2], ao[3]]); }
  box(x, y, z, w, h, d, col, ry = 0, rx = 0, rz = 0) { // centre, size
    this.at(x, y, z, ry, rx, rz); w /= 2; h /= 2; d /= 2; const q = (...a) => this.quad(...a, col, [.8, .8, 1, 1]);
    q([-w, -h, d], [w, -h, d], [w, h, d], [-w, h, d]); q([w, -h, -d], [-w, -h, -d], [-w, h, -d], [w, h, -d]); q([w, -h, d], [w, -h, -d], [w, h, -d], [w, h, d]); q([-w, -h, -d], [-w, -h, d], [-w, h, d], [-w, h, -d]);
    this.quad([-w, h, d], [w, h, d], [w, h, -d], [-w, h, -d], col); this.quad([-w, -h, -d], [w, -h, -d], [w, -h, d], [-w, -h, d], col, [.6, .6, .6, .6]); return this.up(); }
  cyl(a, b, r0, r1, col, n = 8, caps = true) { const A = new THREE.Vector3(...a), D = new THREE.Vector3(...b).sub(A), L = D.length(), Q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), D.normalize()); this.S.push(this.T.clone()); this.T.multiply(new THREE.Matrix4().compose(A, Q, new THREE.Vector3(1, 1, 1)));
    for (let i = 0; i < n; i++) { const t0 = i / n * 6.28319, t1 = (i + 1) / n * 6.28319, c0 = Math.cos(t0), s0 = Math.sin(t0), c1 = Math.cos(t1), s1 = Math.sin(t1), P = [[c0 * r0, 0, s0 * r0], [c0 * r1, L, s0 * r1], [c1 * r1, L, s1 * r1], [c1 * r0, 0, s1 * r0]], k = (r0 - r1) / L, N0 = [c0, k, s0], N1 = [c1, k, s1];
      if (r1 > 0) this.tri(P[0], P[1], P[2], col, N0, N0, N1); if (r0 > 0) this.tri(P[0], P[2], P[3], col, N0, N1, N1); if (caps) { if (r1 > 0) this.tri([0, L, 0], P[2], P[1], col); if (r0 > 0) this.tri([0, 0, 0], P[0], P[3], col); } } return this.up(); }
  beam(a, b, w, col) { return this.cyl(a, b, w * .7, w * .7, col, 4, false); }
  prism(pts, z0, z1, col) { // polygon in x,y (counter-clockwise), extruded along z
    const V = pts.map(p => new THREE.Vector2(...p)), F = THREE.ShapeUtils.triangulateShape(V, []); for (const [a, b, c] of F) { this.tri([...pts[a], z1], [...pts[b], z1], [...pts[c], z1], col); this.tri([...pts[c], z0], [...pts[b], z0], [...pts[a], z0], col); }
    for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; this.quad([...a, z1], [...a, z0], [...b, z0], [...b, z1], col); } return this; }
  heap(x, y, z, rx, rz, h, col, seed = 1, n = 22) { const f = (i, j) => { const u = i / n * 2 - 1, v = j / n * 2 - 1, r = Math.hypot(u, v), e = clamp(1 - r, 0, 1), q = fbm(u * 3 + seed * 7, v * 3, seed); return [x + u * rx * (1 + (q - .5) * .3), y + h * Math.pow(e, .82) * (.7 + .6 * q) - (r > 1 ? .4 : .05), z + v * rz * (1 + (q - .5) * .3)]; };
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const a = f(i, j), b = f(i, j + 1), c = f(i + 1, j + 1), d = f(i + 1, j), s = .75 + .4 * noise(i * .9, j * .9, seed); if (Math.hypot((i + .5) / n * 2 - 1, (j + .5) / n * 2 - 1) < 1.15) this.quad(a, b, c, d, col, [s, s, s, s]); } return this; }
  rail(pts, col = C.yellow, h = 1.1, step = 2.5) { for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], L = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.max(1, Math.round(L / step)), P = t => a.map((v, k) => lerp(v, b[k], t)); for (const y of [h, h * .55]) this.beam([a[0], a[1] + y, a[2]], [b[0], b[1] + y, b[2]], .035, col); for (let k = 0; k <= n; k++) { const q = P(k / n); this.beam(q, [q[0], q[1] + h, q[2]], .035, col); } } return this; }
  mast(x, y, z, h, tx, tz) { this.beam([x, y, z], [x, y + h, z], .16, C.steel); const a = Math.atan2(tx - x, tz - z); this.at(x, y + h, z, a); this.box(0, 0, .1, 2.2, .1, .1, C.steel); for (const k of [-.8, 0, .8]) this.box(k, .25, .15, .6, .42, .14, C.lampC, 0, .55); return this.up(); }
  build() { const g = new THREE.BufferGeometry(); for (const [k, a] of [['position', this.p], ['normal', this.n], ['color', this.c], ['aMat', this.m]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, 3)); g.computeBoundingSphere(); this.p = this.n = this.c = this.m = []; return g; }
}

export function makeKit(ctx) {
  // Lamps: six cheap point lights that only site materials see, so that switching a site on never recompiles the world's shaders
  const U = { uLP: { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, -1e5, 0, 1)) }, uLC: { value: Array.from({ length: 6 }, () => new THREE.Vector3()) }, uGlow: { value: 1 }, uDay: { value: new THREE.Color(1, 1, 1) }, uDet: { value: ctx.detailTexture } };
  const LAMPS = `uniform vec4 uLP[ 6 ]; uniform vec3 uLC[ 6 ]; varying vec3 vSite;
vec3 siteLamps( vec3 p, vec3 n ) { vec3 e = vec3( 0.0 ); for ( int i = 0; i < 6; i ++ ) { vec3 d = uLP[ i ].xyz - p; float q = dot( d, d ), f = max( 0.0, 1.0 - q / ( uLP[ i ].w * uLP[ i ].w ) ); e += uLC[ i ] * f * f * ( 0.25 + 0.75 * max( dot( n, d / sqrt( q + 0.01 ) ), 0.0 ) ) / ( 1.0 + q * 0.012 ); } return e; }`;
  function patch(m, o = {}) { // o: { key, vs, vb, fs, fc (after colour), fe (emissive), uniforms }
    m.onBeforeCompile = s => { Object.assign(s.uniforms, U, { uTime: uniforms.uTime, uNight: uniforms.uNight, uOrigin: uniforms.uOrigin }, o.uniforms); const plain = o.plain;
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${plain ? '' : 'attribute vec3 aMat; varying vec3 vMat;'} varying vec3 vSite, vObj; uniform float uTime;\n${o.vs || ''}`).replace('#include <begin_vertex>', `#include <begin_vertex>\nvObj = position;${plain ? '' : ' vMat = aMat;'}\n${o.vb || ''}`)
        .replace('#include <project_vertex>', `#include <project_vertex>\n{ vec4 q = vec4( transformed, 1.0 );\n#ifdef USE_INSTANCING\n q = instanceMatrix * q;\n#endif\n vSite = ( modelMatrix * q ).xyz; }${o.pull ? `\n{ vec4 q = projectionMatrix * vec4( mvPosition.xyz * ${(1 - o.pull).toFixed(4)}, 1.0 ); gl_Position.z = q.z / q.w * gl_Position.w; }` : ''}`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${LAMPS}\n${plain ? '' : 'varying vec3 vMat;'} varying vec3 vObj; uniform sampler2D uDet; uniform float uGlow, uTime, uNight; uniform vec3 uDay, uOrigin;\n${o.fs || ''}`)
        .replace('#include <color_fragment>', `#include <color_fragment>\n${plain ? '' : `{ vec3 a = abs( vObj ); float g = texture2D( uDet, ( vObj.xz + vObj.yy * vec2( 0.7, 1.3 ) ) * 0.11 ).r, h = texture2D( uDet, vec2( vObj.x + vObj.z, vObj.y * 0.35 ) * 0.045 ).g; diffuseColor.rgb *= 0.78 + 0.24 * g + 0.2 * h; }`}\n${o.fc || ''}`);
      if (!plain) s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vMat.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vMat.y;');
      s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', `${plain ? '' : 'totalEmissiveRadiance += diffuseColor.rgb * vMat.z * uGlow;'}\n${o.fe || ''}\ntotalEmissiveRadiance += diffuseColor.rgb * siteLamps( vSite, inverseTransformDirection( normal, viewMatrix ) );`);
    }; m.customProgramCacheKey = () => 'site' + (o.key || ''); return m; }
  const std = p => new THREE.MeshStandardMaterial({ vertexColors: true, ...p });
  const mat = patch(std()), two = patch(std({ side: THREE.DoubleSide }));

  // ---- machines: every named node becomes one mesh (colour, roughness, metalness and glow move into vertex attributes), children keep their pivots
  const flat = new Map();
  function flatten(node) { if (flat.has(node)) return flat.get(node); const parts = []; if (node.isMesh) parts.push(node); for (const c of node.children) if (c.isMesh && !/^(anim|light|cam)_/.test(c.name)) parts.push(c); if (!parts.length) { flat.set(node, null); return null; }
    let n = 0; for (const p of parts) n += p.geometry.index ? p.geometry.index.count : p.geometry.attributes.position.count; const P = new Float32Array(n * 3), N = new Int16Array(n * 4), K = new Uint8Array(n * 4), M = new Uint8Array(n * 4); let o = 0;
    for (const p of parts) { const g = p.geometry, a = g.attributes, I = g.index && g.index.array, m = p.material, q = m.color, glow = /^light_/.test(m.name) ? 255 : 0, r = m.roughness * 255, e = m.metalness * 255, k = I ? I.length : a.position.count, own = p !== node; if (own) p.updateMatrix(); const v = new THREE.Vector3();
      for (let i = 0; i < k; i++, o++) { const j = I ? I[i] : i; v.fromBufferAttribute(a.position, j); if (own) v.applyMatrix4(p.matrix); P[o * 3] = v.x; P[o * 3 + 1] = v.y; P[o * 3 + 2] = v.z; N[o * 4] = a.normal.getX(j) * 32767; N[o * 4 + 1] = a.normal.getY(j) * 32767; N[o * 4 + 2] = a.normal.getZ(j) * 32767;
        for (let c = 0; c < 3; c++) K[o * 4 + c] = Math.sqrt(clamp(q.getComponent ? q.getComponent(c) : [q.r, q.g, q.b][c], 0, 1) * a.color.getComponent(j, c)) * 255; K[o * 4 + 3] = 255; M[o * 4] = r; M[o * 4 + 1] = e; M[o * 4 + 2] = glow; } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); g.setAttribute('aSq', new THREE.BufferAttribute(K, 4, true)); g.setAttribute('aMat', new THREE.BufferAttribute(M, 4, true)); g.computeBoundingSphere(); g.userData.keep = 1; flat.set(node, g); return g; }
  // colours are stored as square roots to survive 8 bits
  const macO = { key: 'mac', vs: 'attribute vec4 aSq; varying vec3 vSq;', vb: 'vSq = aSq.rgb;', fs: 'varying vec3 vSq;', fc: 'diffuseColor.rgb *= vSq * vSq;' };
  const mac = patch(new THREE.MeshStandardMaterial(), macO);
  let lib = null; const machineNode = async n => { lib ||= await ctx.loadModel('machines'); const o = lib.getObjectByName(n); if (!o) throw Error('machines: ' + n); return o; };
  function clone(node, material = mac) { const g = flatten(node), o = g ? new THREE.Mesh(g, material) : new THREE.Object3D(); o.name = node.name; o.position.copy(node.position); o.quaternion.copy(node.quaternion); o.scale.copy(node.scale); if (g) o.castShadow = o.receiveShadow = true; for (const c of node.children) if (/^(anim|light|cam)_/.test(c.name)) o.add(clone(c, material)); return o; }
  async function machine(name, material) { const o = clone(await machineNode(name), material); o.position.set(0, 0, 0); o.quaternion.identity(); o.scale.set(1, 1, 1); o.part = {}; o.traverse(c => { if (/^anim_/.test(c.name)) o.part[c.name.slice(5)] = c; }); return o; }
  async function machines(name, list) { // static copies of one machine, instanced: list of [x, y, z, ry, scale]
    const src = await machineNode(name), G = new THREE.Group(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0); src.updateMatrixWorld(true); const inv = src.matrixWorld.clone().invert();
    src.traverse(o => { if (o !== src && !/^anim_/.test(o.name)) return; const g = flatten(o); if (!g) return; const L = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld), m = new THREE.InstancedMesh(g, mac, list.length); list.forEach(([x, y, z, r = 0, k = 1], i) => { M.compose(S.set(x, y, z), Q.setFromAxisAngle(Y, r), new THREE.Vector3(k, k, k)).multiply(L); m.setMatrixAt(i, M); }); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; G.add(m); }); return G; }
  // nodes of track.glb as one material-free mesh, e.g. a girder that a site moves by itself
  const trackNode = async (n, material) => { const t = await ctx.loadModel('track'), o = clone(t.getObjectByName(n), material); o.position.set(0, 0, 0); return o; };

  // ---- crew: 1.75 m figures; legs and arms swing in the vertex shader
  const cg = new Geo(), skin = [0x8a5a3c, .8, 0], navy = [0x27324a, .9, 0], org = [0xf2620f, .75, 0], hi = [0xe8f07a, .5, 0], hat = [0xffc400, .35, 0];
  for (const s of [-1, 1]) { cg.box(s * .1, .47, 0, .15, .8, .17, navy); cg.box(s * .1, .05, .05, .14, .1, .28, C.dark); cg.box(s * .29, 1.14, 0, .1, .58, .12, org); cg.box(s * .29, .81, .01, .09, .1, .1, skin); }
  cg.prism([[-.2, .85], [.2, .85], [.25, 1.45], [.12, 1.52], [-.12, 1.52], [-.25, 1.45]], -.12, .12, org); cg.box(0, 1.03, 0, .47, .06, .26, hi); for (const s of [-.13, .13]) cg.box(s, 1.24, 0, .05, .5, .262, hi); cg.cyl([0, 1.5, 0], [0, 1.72, 0], .085, .095, skin, 7); cg.cyl([0, 1.66, 0], [0, 1.74, 0], .15, .14, hat, 10); cg.cyl([0, 1.74, 0], [0, 1.83, 0], .14, .05, hat, 10); cg.box(0, 1.67, .1, .2, .02, .18, hat);
  const crewGeo = cg.build(); crewGeo.userData.keep = 1;
  const crewMat = patch(std(), { key: 'crew', vs: 'attribute vec3 aW;', vb: `{ float a = sin( uTime * 5.6 + aW.x ) * aW.y, s = sign( position.x ), k = 0.0; if ( position.y < 0.86 && abs( position.x ) < 0.2 ) { k = ( 0.86 - position.y ) * a * s; } else if ( abs( position.x ) > 0.235 && position.y < 1.44 ) { k = ( 1.42 - position.y ) * ( - a * s * 0.8 + aW.z ); transformed.y += max( aW.z, 0.0 ) * ( 1.42 - position.y ) * 0.45; } transformed.z += k; transformed.y += abs( a ) * 0.04; }` });
  class Crew { // people: {x, y, z, r, walk: [[x, z], ...] | null, v, arm}
    constructor(people) { this.list = people; const n = people.length, g = new THREE.InstancedBufferGeometry(); for (const k in crewGeo.attributes) g.setAttribute(k, crewGeo.attributes[k]); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4); const a = new Float32Array(n * 3); people.forEach((p, i) => { a.set([i * 2.4, p.walk ? .5 : 0, p.arm || 0], i * 3); if (p.walk) { p.L = [0]; for (let k = 1; k < p.walk.length; k++) p.L.push(p.L[k - 1] + Math.hypot(p.walk[k][0] - p.walk[k - 1][0], p.walk[k][1] - p.walk[k - 1][1])); } }); g.setAttribute('aW', new THREE.InstancedBufferAttribute(a, 3)); this.mesh = new THREE.InstancedMesh(g, crewMat, n); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.M = new THREE.Matrix4(); people.forEach((p, i) => this.set(i, p.x || 0, p.y || 0, p.z || 0, p.r || 0)); }
    set(i, x, y, z, r) { const c = Math.cos(r), s = Math.sin(r); this.M.set(c, 0, s, x, 0, 1, 0, y, -s, 0, c, z, 0, 0, 0, 1); this.mesh.setMatrixAt(i, this.M); }
    update(t) { let any = 0; this.list.forEach((p, i) => { if (!p.walk) return; any = 1; const L = p.L[p.L.length - 1], v = p.v || 1.1; let d = (t * v + i * 17.3) % (2 * L), back = d > L; if (back) d = 2 * L - d; let k = 1; while (k < p.L.length - 1 && p.L[k] < d) k++; const a = p.walk[k - 1], b = p.walk[k], f = (d - p.L[k - 1]) / (p.L[k] - p.L[k - 1] || 1); this.set(i, lerp(a[0], b[0], f), p.y || 0, lerp(a[1], b[1], f), Math.atan2(b[0] - a[0], b[1] - a[1]) + (back ? Math.PI : 0)); }); if (any) this.mesh.instanceMatrix.needsUpdate = true; }
  }

  // ---- particles in one draw call, moved by the GPU: dust, sparks, steam and lamp halos. Premultiplied, so additive and soft ones share a pass
  const pMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { uTime: uniforms.uTime, uNight: uniforms.uNight, uDay: U.uDay },
    vertexShader: `#include <common>
attribute vec4 aP, aV, aK; attribute vec3 aC; uniform float uTime; varying vec2 vQ; varying vec4 vC; varying float vK;
void main() { float kind = aK.z, life = aV.w, a = kind > 1.5 ? 0.5 : fract( uTime / life + aP.w ); float n = floor( uTime / life + aP.w ); vec3 j = kind > 1.5 ? vec3( 0.0 ) : fract( sin( ( n + aP.w * 91.0 ) * vec3( 12.99, 78.23, 37.72 ) ) * 43758.5 ) - 0.5;
 vec3 p = aP.xyz + ( aV.xyz + j * length( aV.xyz ) * 1.1 ) * a * life; if ( kind > 0.5 && kind < 1.5 ) p.y -= 4.9 * a * a * life * life; float size = mix( aK.x, aK.y, a );
 vec3 c = ( modelMatrix * vec4( p, 1.0 ) ).xyz; vec3 r = vec3( viewMatrix[ 0 ][ 0 ], viewMatrix[ 1 ][ 0 ], viewMatrix[ 2 ][ 0 ] ), u = vec3( viewMatrix[ 0 ][ 1 ], viewMatrix[ 1 ][ 1 ], viewMatrix[ 2 ][ 1 ] );
 vec4 mvPosition = viewMatrix * vec4( c + ( r * position.x + u * position.y ) * size, 1.0 );
 vec3 transformed = p;
 #include <project_vertex>
 gl_Position = projectionMatrix * mvPosition; vQ = position.xy * 2.0; vK = kind; float burst = kind > 0.5 && kind < 1.5 ? step( 0.45, fract( sin( floor( uTime * 1.7 + aK.w ) * 91.7 ) * 437.5 ) ) : 1.0; vC = vec4( aC, ( kind > 1.5 ? 1.0 : ( 1.0 - a ) * smoothstep( 0.0, 0.12, a ) ) * burst ); }`.replace(' #include <project_vertex>\n gl_Position = projectionMatrix * mvPosition;', ' gl_Position = projectionMatrix * mvPosition;'),
    fragmentShader: `uniform float uNight; uniform vec3 uDay; varying vec2 vQ; varying vec4 vC; varying float vK;
void main() { float d = dot( vQ, vQ ); if ( d > 1.0 ) discard; float f = ( 1.0 - d ) * ( 1.0 - d );
 if ( vK < 0.5 ) { float a = f * vC.a * 0.22; gl_FragColor = vec4( vC.rgb * uDay * a, a ); }
 else if ( vK < 1.5 ) gl_FragColor = vec4( vC.rgb * f * f * vC.a * 9.0, 0.0 );
 else gl_FragColor = vec4( vC.rgb * ( pow( 1.0 - sqrt( d ), 4.0 ) * 0.22 + pow( f, 40.0 ) * 0.9 ) * mix( 0.0, 1.0, uNight ), 0.0 ); }` });
  class Puffs { constructor() { this.a = [[], [], [], []]; } // kinds: 0 dust, 1 spark, 2 halo
    add(kind, x, y, z, o = {}) { const [P, V, K, Cc] = this.a, n = o.n || 1; cv.set(o.color ?? (kind === 1 ? 0xffc27a : kind === 2 ? 0xdce9ff : 0xb8a184)); for (let i = 0; i < n; i++) { const s = o.spread || 0, r = () => (Math.random() - .5) * 2; P.push(x + r() * s, y + r() * (o.sy ?? s * .3), z + r() * s, Math.random()); V.push(...(o.v || (kind === 1 ? [r() * 1.6, 1.6 + Math.random() * 2, r() * 1.6] : [.7, .5, .2])), o.life || (kind === 1 ? .7 : 6)); K.push(o.s0 ?? (kind === 1 ? .07 : kind === 2 ? 9 : 1.2), o.s1 ?? (kind === 1 ? .03 : kind === 2 ? 9 : 6), kind, x * 3.1 + z); Cc.push(cv.r, cv.g, cv.b); } return this; }
    build() { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);['aP', 'aV', 'aK'].forEach((k, i) => g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(this.a[i]), 4))); g.setAttribute('aC', new THREE.InstancedBufferAttribute(new Float32Array(this.a[3]), 3)); g.instanceCount = this.a[3].length / 3; const m = new THREE.Mesh(g, pMat); m.frustumCulled = false; m.renderOrder = 30; return m; } }
  const mesh = (g, material = mat, shadow = true) => { const m = new THREE.Mesh(g, material); m.castShadow = shadow; m.receiveShadow = true; return m; };
  return { U, patch, std, mat, two, mac, macO, machine, machines, trackNode, Crew, Puffs, mesh, clone, flatten };
}
