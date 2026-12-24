// Coarse painted map of Asia around the streamed terrain, for the limb seen from orbit. Coastlines are hand-placed (lon, lat).
import * as THREE from 'three';
import { uniforms } from '../core/patch.js';
import { mulberry } from '../core/textures.js';
export const EARTH_HALF = 5242880, ROOT_HALF = 1310720;
const M = 6343624, N = 6385500, D = Math.PI / 180;
const LAND = [
  // Asia with Arabia and Europe's south-east
  [[66.7, 25], [61.6, 25.1], [57.3, 25.7], [56.6, 27.1], [54.5, 26.6], [51.4, 27.9], [50.1, 30], [48, 30], [48.2, 28.5], [50.1, 26.6], [51.6, 25.3], [51.5, 24.2], [54.2, 24.2], [56.3, 26.2], [56.6, 24.5], [58.7, 23.5], [59.8, 22.5], [57.8, 19], [55.2, 17.4], [52.2, 15.6], [45, 12.7], [43.3, 12.7], [42.6, 16.6], [39.1, 21.3], [35, 28], [32.6, 30], [34.4, 31.5], [36, 36], [30, 36.4], [26.5, 39], [29, 41], [36, 41.6], [41.5, 41.5], [37, 45], [30, 46], [20, 46], [20, 75], [150, 75], [142, 54], [135, 44], [129.5, 41], [127, 39], [129.3, 36], [126.5, 34.5], [126, 38], [122, 40.5], [118, 39], [121, 37], [119.5, 35], [122, 31], [120, 26], [116.5, 23], [110.5, 21], [108, 21.5], [106, 19], [109, 13], [106.8, 10.4], [105, 8.8], [104.8, 10.5], [102, 12.6], [100.5, 13.4], [99.3, 10], [103.3, 4.5], [104, 1.4], [101.3, 3], [98.3, 8], [98.6, 13], [97.5, 16.5], [95, 15.8], [94.3, 18], [92, 21.2], [90.5, 22.4], [88, 21.6], [86.5, 20], [82.3, 16.5], [80.2, 15], [80.2, 12], [77.5, 8], [73, 17], [72.8, 21], [70, 21], [69, 22.4], [67, 24]],
  // Africa
  [[20, 32], [32.4, 31.1], [32.6, 29.9], [35.5, 24], [37.3, 20.8], [39.5, 15.5], [43, 12.6], [43.4, 11.4], [51.2, 11.8], [50.8, 9.5], [47.8, 4.2], [42, -1], [39.2, -5], [40.6, -11], [35.5, -20], [32.6, -26], [10, -30], [10, 32]],
  [[79.8, 8.2], [80.3, 9.8], [81.8, 7.5], [81, 6.1], [80, 6.2]], [[95.3, 5.6], [97.6, 5.2], [103.5, -.5], [106, -3], [105.7, -5.8], [102.2, -4], [98.7, 1.7]], [[109, 1.5], [111.5, 2.5], [117, 7], [119, 5], [117.5, 0], [116, -4], [110.3, -3]], [[105.2, -6.8], [108.5, -6.6], [114.4, -7.7], [114.4, -8.7], [106.5, -7.4]],
  [[44, -16.2], [49.5, -12.2], [50.3, -15.8], [47, -25], [43.8, -23]], [[108.7, 19.2], [110.6, 20.1], [110, 18.4]]];
const SEAS = [[[47, 45], [50, 47], [53, 46.5], [51.3, 44.5], [53.2, 41], [54, 37], [50.2, 37.4], [48.8, 39], [49.6, 40.5], [47.6, 43]], [[58.5, 45.5], [60, 46.4], [61.3, 45], [59.5, 44]], [[74, 46.4], [78, 46.8], [77, 46], [74, 45.2]], [[104, 51.6], [109.5, 55.5], [109.8, 55], [105.8, 51.6]]];
// lon, lat, radius (deg), colour, strength
const TINT = [[78, 60, 16, '#5a6340', 1], [100, 58, 18, '#4c5a3c', 1], [62, 50, 13, '#8f8055', 1], [75, 48, 9, '#86794f', .9], [48, 24, 15, '#c39a66', 1], [55, 20, 7, '#cda368', .9], [57, 33, 10, '#ab8a62', 1], [62, 40, 8, '#b1946a', 1], [68, 34, 6, '#a58a66', .8], [84, 39.5, 7, '#c0a274', 1], [90, 34, 11, '#9a835f', 1], [104, 41, 10, '#b89a6c', 1], [100, 47, 7, '#8f8055', .8], [112, 34, 9, '#7a7148', .9], [112, 26, 10, '#465636', 1], [96, 22, 9, '#3c4f2c', 1], [103, 17, 9, '#4a5a32', .9], [102, 4, 10, '#2f5228', 1], [113, 0, 9, '#2c5026', 1], [28, 20, 16, '#c6a06a', 1], [30, 5, 11, '#5f6b38', 1], [44, 6, 8, '#a2794c', 1], [36, -6, 9, '#6f7040', .9], [28, -10, 12, '#5d6a3b', .9], [90, 24, 4, '#4a6a3a', 1], [120, 48, 12, '#5f6440', .9], [47, -19, 7, '#7d5e3e', .9]];
export function earthMap(roots) {
  const n = 1024, k = n / (2 * EARTH_HALF), c = new OffscreenCanvas(n, n), g = c.getContext('2d'), at = (lon, lat) => [n / 2 + N * Math.cos(lat * D) * (lon - 72.95) * D * k, n / 2 - M * (lat - 21.08) * D * k];
  const shape = P => { g.beginPath(); P.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...at(...p))); g.closePath(); };
  // land layer: tints and grain, then masked by the coastline and set on the sea
  const l = new OffscreenCanvas(n, n), h = l.getContext('2d'), r = mulberry(7); h.fillStyle = '#7b7049'; h.fillRect(0, 0, n, n);
  for (const [lo, la, R, col, a] of TINT) { const [x, y] = at(lo, la), q = R * 111000 * k, s = h.createRadialGradient(x, y, 0, x, y, q * 1.25); s.addColorStop(0, col); s.addColorStop(.55, col + 'cc'); s.addColorStop(1, col + '00'); h.globalAlpha = a; h.fillStyle = s; h.fillRect(0, 0, n, n); }
  for (let i = 0; i < 9000; i++) { const x = r() * n, y = r() * n, q = 1 + r() ** 3 * 12; h.globalAlpha = .06 + r() * .1; h.fillStyle = r() < .5 ? '#2c2f1c' : '#e0c79a'; h.beginPath(); h.ellipse(x, y, q * (1 + r() * 2), q * .5, r() * 3.1, 0, 7); h.fill(); }
  h.fillStyle = '#eef2f6'; for (let i = 0; i < 900; i++) { const t = r(), lo = 76 + t * 25, la = 33.5 - Math.sin(t * 2.2) * 6 + (r() - .5) * 2, [x, y] = at(lo, la); h.globalAlpha = .5 * r(); h.beginPath(); h.ellipse(x, y, 1 + r() * 4, .8 + r() * 1.3, .5, 0, 7); h.fill(); }
  h.globalAlpha = 1; h.globalCompositeOperation = 'destination-in'; const m = new OffscreenCanvas(n, n), mg = m.getContext('2d'); { const G = g; mg.fillStyle = '#fff'; for (const P of LAND) { mg.beginPath(); P.forEach((p, i) => mg[i ? 'lineTo' : 'moveTo'](...at(...p))); mg.fill(); } mg.globalCompositeOperation = 'destination-out'; for (const P of SEAS) { mg.beginPath(); P.forEach((p, i) => mg[i ? 'lineTo' : 'moveTo'](...at(...p))); mg.fill(); } } h.drawImage(m, 0, 0);
  g.fillStyle = '#0d2648'; g.fillRect(0, 0, n, n); g.save(); g.shadowColor = '#2a6a72'; g.shadowBlur = 9; g.drawImage(l, 0, 0); g.restore(); g.drawImage(l, 0, 0);
  // the real imagery sits in the middle; its stretched copy feathers the seam outwards
  const R = ROOT_HALF * k, x0 = n / 2 - R, T = new OffscreenCanvas(256, 256), tg = T.getContext('2d'); for (const [i, j, img] of roots) tg.drawImage(img, (i + 1) * 128, (j + 1) * 128, 128, 128);
  const E = new OffscreenCanvas(n, n), eg = E.getContext('2d'), e = R * .1; eg.filter = 'blur(3px)'; for (let q = 8; q >= 0; q--) { const s = e * q / 8; eg.globalAlpha = q ? .3 : 1; eg.drawImage(T, x0 - s, x0 - s, 2 * (R + s), 2 * (R + s)); } eg.filter = 'none'; g.drawImage(E, 0, 0); g.drawImage(T, x0, x0, 2 * R, 2 * R);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 8; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t;
}
// The globe past the streamed tiles: a polar grid that follows the camera, lit and hazed by the same material path as the
// terrain, so that the border between them cannot be seen. It sinks under the tiles where both exist.
export function createPlanet(ctx, map, grade) {
  const R = [], n = 192, rings = 96, pos = [], idx = []; for (let j = 0; j <= rings; j++) R.push(j / rings);
  for (const r of R) for (let i = 0; i <= n; i++) { const a = i / n * 2 * Math.PI; pos.push(Math.cos(a), r, Math.sin(a)); }
  for (let j = 0; j < rings; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + n + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length).map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setIndex(idx);
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, map }), reach = { value: 1 }; m.defines = { USE_UV: '' };
  m.onBeforeCompile = s => { Object.assign(s.uniforms, uniforms, { uReach: reach });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uReach; uniform vec3 uOrigin; varying vec2 vQ;').replace('#include <begin_vertex>', `float rr = position.y; vec3 transformed = vec3( position.x, 0.0, position.z ) * uReach * ( 1.0 - ( 1.0 - rr ) * ( 1.0 - rr ) ); transformed.y = 0.0;
vQ = ( modelMatrix * vec4( transformed, 1.0 ) ).xz + uOrigin.xz; float inside = 1310720.0 - max( abs( vQ.x ), abs( vQ.y ) ); transformed.y = - 3000.0 - max( 0.0, min( inside, 4e5 ) ) * 0.02;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vQ; float gW;\n${grade}`).replace('#include <map_fragment>', `
{ float out1 = smoothstep( 0.0, 3.5e5, max( abs( vQ.x ), abs( vQ.y ) ) - 1310720.0 ); vec2 w = ( texture2D( tCloud, vQ / 2.6e6 ).ga - 0.5 ) * vec2( 1.5e5, 0.9e5 ) + ( texture2D( tCloud, vQ.yx / 5.3e5 ).ga - 0.5 ) * 5e4;
  vec3 c = texture2D( map, ( vQ + w * out1 ) / ${(2 * EARTH_HALF).toFixed(1)} + 0.5 ).rgb; gW = smoothstep( 0.0, 0.03, c.b - c.r * 1.15 ); c = terrainGrade( c, vQ, gW ); float d = texture2D( tCloud, vQ / 1.9e6 + 0.4 ).g + texture2D( tCloud, vQ.yx / 4.3e5 ).g - 1.0; c *= 1.0 + d * 0.9 * out1 * ( 1.0 - gW );
  diffuseColor.rgb = mix( c, c * 0.55 + vec3( 0.004, 0.014, 0.018 ), gW ); }`).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix( 0.97, 0.34, gW );'); };
  m.customProgramCacheKey = () => 'planet'; const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 30; mesh.name = 'planet'; ctx.scene.add(mesh);
  return { mesh, update() { const h = ctx.camera.position.y; mesh.visible = h > 9000; if (!mesh.visible) return; const r = 6371000, a = Math.acos(r / (r + h)); reach.value = r * Math.sin(Math.min(a + .004, 1.5)); mesh.position.set(ctx.camera.position.x, 0, ctx.camera.position.z); } };
}
