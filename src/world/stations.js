// The 12 stations: streamed by distance, solid once built, light before that, with name boards in three scripts.
import * as THREE from 'three';
import { uniforms } from '../core/patch.js';
import { turn } from '../core/turns.js';
const NAMES = { bkc: ['Mumbai BKC', 'मुंबई बीकेसी', 'मुंबई बीकेसी'], thane: ['Thane', 'ठाणे', 'ठाणे'], virar: ['Virar', 'विरार', 'विरार'], boisar: ['Boisar', 'बोईसर', 'बोईसर'], vapi: ['Vapi', 'वापी', 'વાપી'], bilimora: ['Bilimora', 'बिलिमोरा', 'બીલીમોરા'], surat: ['Surat', 'सूरत', 'સુરત'], bharuch: ['Bharuch', 'भरूच', 'ભરૂચ'], vadodara: ['Vadodara', 'वडोदरा', 'વડોદરા'], anand: ['Anand / Nadiad', 'आणंद / नडियाद', 'આણંદ / નડિયાદ'], ahmedabad: ['Ahmedabad', 'अहमदाबाद', 'અમદાવાદ'], sabarmati: ['Sabarmati', 'साबरमती', 'સાબરમતી'] };
// Year a station turns solid. Gujarat structures are reported complete by Dec 2026, their exact dates are modelled; later ones are illustrative.
const SOLID = { surat: 2024.6, bilimora: 2024.9, vapi: 2025.5, bharuch: 2025.4, anand: 2025.0, vadodara: 2026.6, ahmedabad: 2025.9, sabarmati: 2025.2, bkc: 2029.3, thane: 2028.6, virar: 2028.3, boisar: 2028.1 };
// one mesh per material: the assets are many small linked pieces, which would cost hundreds of draw calls
export function mergeByMaterial(root) {
  root.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(root.matrixWorld).invert(), by = new Map(), M = new THREE.Matrix4(), R = new THREE.Matrix3(), out = new THREE.Group(); out.name = root.name;
  root.traverse(o => { if (o.isMesh) (by.get(o.material) || by.set(o.material, []).get(o.material)).push(o); });
  // three numbers per vertex, as plain floats
  const three = a => { if (a.itemSize === 3 && !a.normalized && !a.isInterleavedBufferAttribute) return a.array; const r = new Float32Array(a.count * 3); for (let i = 0; i < a.count; i++) for (let c = 0; c < 3; c++) r[i * 3 + c] = a.getComponent(i, c); return r; };
  for (const [m, list] of by) {
    let nv = 0, ni = 0, v = 0, i = 0; for (const { geometry: g } of list) { nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
    const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), K = new Float32Array(nv * 3), I = new Uint32Array(ni);
    for (const o of list) { const g = o.geometry, n = g.attributes.position.count, p = three(g.attributes.position), q = three(g.attributes.normal), e = M.multiplyMatrices(inv, o.matrixWorld).elements, r = R.getNormalMatrix(M).elements, ix = g.index?.array, k = ix ? ix.length : n; K.set(three(g.attributes.color).subarray(0, n * 3), v * 3);
      for (let j = 0, w = v * 3; j < n * 3; j += 3, w += 3) { const x = p[j], y = p[j + 1], z = p[j + 2], a = q[j], b = q[j + 1], c = q[j + 2]; P[w] = e[0] * x + e[4] * y + e[8] * z + e[12]; P[w + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; P[w + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
        const nx = r[0] * a + r[3] * b + r[6] * c, ny = r[1] * a + r[4] * b + r[7] * c, nz = r[2] * a + r[5] * b + r[8] * c, l = 1 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1); N[w] = nx * l; N[w + 1] = ny * l; N[w + 2] = nz * l; }
      for (let j = 0; j < k; j++) I[i + j] = (ix ? ix[j] : j) + v; if (M.determinant() < 0) for (let j = i; j < i + k; j += 3) { const s = I[j]; I[j] = I[j + 1]; I[j + 1] = s; } // mirrored parts keep their front side
      v += n; i += k; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('color', new THREE.BufferAttribute(K, 3)); g.setIndex(new THREE.BufferAttribute(I, 1)); const k = new THREE.Mesh(g, m); k.castShadow = k.receiveShadow = true; out.add(k); }
  return out;
}
// Station lighting after dark, in station coordinates: lamps inside the hall, uplights on the facades, lamp posts on the forecourt.
const lit = new Map();
function litMaterial(m) {
  if (lit.has(m)) return lit.get(m); const k = m.clone(), old = m.onBeforeCompile; k.vertexColors = m.vertexColors; if (m.name === 'glass') k.side = THREE.DoubleSide;
  k.onBeforeCompile = (s, r) => { if (old) old.call(m, s, r); s.uniforms.uNight = uniforms.uNight;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSt, vSn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSt = position; vSn = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNight; varying vec3 vSt, vSn;').replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
if ( uNight > 0.01 ) { vec3 p = vSt, n = normalize( vSn ); float ax = abs( p.x ), outw = smoothstep( 0.35, 0.7, n.x * sign( p.x ) ) * smoothstep( 13.0, 16.0, ax ), top = smoothstep( 0.2, 0.6, n.y ) * smoothstep( 5.5, 7.0, p.y );
  float lamp = 0.75 + 0.25 * cos( p.z * 0.5236 ), hall = ( 1.0 - smoothstep( 19.0, 25.0, ax ) ) * ( 1.0 - outw ) * ( 1.0 - top ) * lamp * ( 0.62 + 0.38 * abs( n.y ) );
  float wash = outw * exp( - max( p.y + 14.0, 0.0 ) / 13.0 ) * ( 0.55 + 0.45 * cos( p.z * 0.6283 ) ) * step( ax, 40.0 );
  vec2 g = vec2( ax - 38.0, ( fract( p.z / 28.0 ) - 0.5 ) * 28.0 ); float pool = exp( - dot( g, g ) / 130.0 ) * smoothstep( 0.3, 0.8, n.y ) * step( 20.0, ax ) * step( p.y, -8.0 );
  totalEmissiveRadiance += uNight * diffuseColor.rgb * ( vec3( 1.0, 0.76, 0.48 ) * ( hall * 0.30 + wash * 0.17 ) + vec3( 1.0, 0.72, 0.42 ) * pool * 0.30 ); ${/^glass/.test(m.name) ? 'totalEmissiveRadiance += uNight * vec3( 1.0, 0.66, 0.34 ) * ( 0.16 + 0.10 * lamp ) * step( ax, 34.0 ) * step( p.y, 7.5 );' : ''} }`); };
  k.customProgramCacheKey = () => 'station' + (/^glass/.test(m.name) ? 'g' : '') + (m.customProgramCacheKey ? m.customProgramCacheKey() : ''); lit.set(m, k); return k;
}
export async function create(ctx) {
  const { line } = ctx, list = line.stations.map(s => ({ ...s, state: 0, solid: null })), have = new Set(); ctx.stationHasDeck = id => have.has(id); ctx.stationNames = NAMES; ctx.stationSolid = SOLID;
  let asked = null; const scripts = () => asked ||= document.fonts ? Promise.race([Promise.allSettled(['700 40px "Anek Latin"', '700 40px "Anek Devanagari"', '700 40px "Anek Gujarati"'].map((f, i) => document.fonts.load(f, ['A', 'अ', 'અ'][i]))), new Promise(r => setTimeout(r, 4000))]) : null; // for the name boards, with the first station
  function board(id) { const [en, hi, loc] = NAMES[id], c = document.createElement('canvas'); c.width = 1024; c.height = 384; const x = c.getContext('2d'); x.fillStyle = '#f7c600'; x.fillRect(0, 0, 1024, 384); x.strokeStyle = '#111'; x.lineWidth = 10; x.strokeRect(14, 14, 996, 356); x.fillStyle = '#111'; x.textAlign = 'center'; x.textBaseline = 'middle';
    const fit = (t, y, s, f) => { do { x.font = `700 ${s}px ${f}`; s -= 4; } while (x.measureText(t).width > 930); x.fillText(t, 512, y); }; fit(loc, 82, 92, '"Anek Gujarati","Anek Devanagari",sans-serif'); fit(hi, 192, 92, '"Anek Devanagari",sans-serif'); fit(en.toUpperCase(), 306, 104, '"Anek Latin",sans-serif'); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
  async function load(s) { s.state = 1; ctx.busy = (ctx.busy || 0) + 1; try { const [kit] = await Promise.all([ctx.loadModel('station_' + s.id), scripts()]); await turn(); const g = kit.clone(), a = ctx.anchor(line.at(s.s).x, line.at(s.s).z, line.at(s.s).y), p = line.at(s.s); a.rotation.y = p.yaw; a.visible = false; /* until it is complete */ a.add(g); s.root = a; s.model = g; for (const n of ['lod0', 'lod1']) { const q = g.getObjectByName(n); if (!q) continue; const k = mergeByMaterial(q); await turn(); q.parent.add(k); q.removeFromParent(); s[n === 'lod0' ? 'l0' : 'l1'] = k; } s.meshes = []; g.traverse(o => { if (o.isMesh) { o.userData.mat = o.material = litMaterial(o.material); s.meshes.push(o); } }); for (const m of s.meshes) { const z = new THREE.Mesh(m.geometry, ctx.holoDepth || m.material); z.renderOrder = 19; z.visible = false; m.userData.z = z; m.parent.add(z); }
      const signs = []; g.traverse(o => { if (/^sign_/.test(o.name) && !o.isMesh) signs.push(o); }); if (signs.length) { const m = new THREE.MeshStandardMaterial({ map: board(s.id), roughness: .5, emissive: 0xffffff, emissiveMap: null, emissiveIntensity: 0, side: THREE.DoubleSide }); m.emissiveMap = m.map; s.signMat = m; for (const e of signs) { const k = e.scale, q = new THREE.Mesh(new THREE.PlaneGeometry(2.4, .9), m); q.userData.sign = 1; e.add(q); } }
      s.cams = {}; g.traverse(o => { if (/^cam_/.test(o.name)) s.cams[o.name] = o; }); s.state = 2; have.add(s.id); ctx.bus.emit('station', s.id); } catch (e) { s.state = 3; } ctx.busy--; }
  ctx.bus.on('place', id => { const s = list.find(q => q.id === (id === 'mumbai' ? 'bkc' : id)); if (s?.state === 0) load(s); }); // asked for by name: its model starts with the flight, not at the end of it
  return { list, want(id) { const s = list.find(q => q.id === id); if (s?.state === 0) load(s); }, update() { const D = ctx.director, d = ctx.clock.date, cam = ctx.camera.position, o = ctx.origin; for (const s of list) { const p = s.p || (s.p = line.at(s.s, {})), r = Math.hypot(p.x - cam.x - o.x, p.z - cam.z - o.z, cam.y - p.y); if (s.state === 0 && r < 9000) load(s); if (s.state !== 2) continue; s.root.visible = r < 24000 && D.alt < 16000; if (!s.root.visible) continue; if (s.l1) { s.l0.visible = r < 2600; s.l1.visible = !s.l0.visible; }
      const solid = d >= SOLID[s.id]; if (solid !== s.solid) { s.solid = solid; for (const m of s.meshes) { m.material = solid ? m.userData.mat : ctx.holo; m.castShadow = solid; m.receiveShadow = solid; m.renderOrder = solid ? 0 : 20; m.userData.z.visible = !solid; m.userData.z.material = ctx.holoDepth; } } if (s.signMat) s.signMat.emissiveIntensity = .7 * Math.max(ctx.env.night, 0); } } };
}
