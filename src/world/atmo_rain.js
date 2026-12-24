// Rain: instanced streaks in a box that wraps around the camera, stretched along their fall relative to it.
import * as THREE from 'three';
import { A } from './atmo_glsl.js';
export function createRain(ctx) {
  const n = ctx.mobile ? 3500 : 11000, g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0], 3)); g.setIndex([0, 1, 2, 2, 1, 3]); const s = new Float32Array(n * 4); for (let i = 0; i < s.length; i++) s[i] = Math.random(); g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(s, 4)); g.instanceCount = n;
  const u = { uCam: { value: new THREE.Vector3() }, uFall: { value: new THREE.Vector4(1.6, -9.2, .7, 0) }, uCol: { value: new THREE.Vector4() }, uT: { value: 0 } }, last = new THREE.Vector3(), vel = new THREE.Vector3(), now = new THREE.Vector3();
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, vertexShader: `attribute vec4 aSeed; uniform vec3 uCam; uniform vec4 uFall; uniform float uT; varying vec2 vS;
void main() { vec3 B = vec3( 34.0, 22.0, 34.0 ), v = vec3( uFall.xyz ) * ( 0.85 + 0.3 * aSeed.w ), p = mod( aSeed.xyz * B + v * uT - uCam, B ) - B * 0.5; float d = length( p );
  vec3 dir = normalize( v - vec3( 0.0 ) ), side = normalize( cross( dir, p ) ); float w = max( 0.0011, d * 0.00075 ); p += dir * position.y * ( 0.32 + 0.25 * aSeed.w ) + side * position.x * w; vS = vec2( position.y, smoothstep( 1.2, 2.6, d ) * ( 1.0 - smoothstep( 10.0, 17.0, d ) ) * 0.0011 / w );
  gl_Position = projectionMatrix * viewMatrix * vec4( p + cameraPosition, 1.0 ); }`, fragmentShader: `uniform vec4 uCol; varying vec2 vS; void main() { float a = uCol.a * vS.y * sin( vS.x * 3.1416 ); gl_FragColor = vec4( uCol.rgb, a ); }` })); m.frustumCulled = false; m.renderOrder = 950; m.visible = false; m.name = 'rain'; ctx.scene.add(m);
  return { mesh: m, update(dt, k, sun, G) { m.visible = k > .03 && ctx.camera.position.y < 700 && !ctx.env.indoor; if (!m.visible) return; ctx.abs(now); u.uT.value = ctx.clock.t % 1000; u.uCam.value.set(now.x % (34 * 4096), now.y, now.z % (34 * 4096)); u.uCol.value.set(G[0] * .34 + .02, G[1] * .35 + .02, G[2] * .37 + .02, .42 * k); } };
}
