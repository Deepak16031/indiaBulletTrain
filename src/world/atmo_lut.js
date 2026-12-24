// Full-screen pass helper, atmosphere look-up tables, noise textures and the sun/moon ephemeris.
import * as THREE from 'three';
import { A, LIB, A_TOP, atlasRT, cloudRT, froxelRT, FROX } from './atmo_glsl.js';
const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); tri.boundingSphere = new THREE.Sphere(undefined, Infinity);
export const fullscreenTriangle = tri;
const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), VS = 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4( position.xy, 0.5, 1.0 ); }';
export class Pass {
  constructor(fragmentShader, uniforms = {}, o = {}) { this.m = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: 'precision highp float; precision highp sampler3D; varying vec2 vUv;\n' + fragmentShader, uniforms, depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false, ...o }); this.u = uniforms; this.mesh = new THREE.Mesh(tri, this.m); this.mesh.frustumCulled = false; this.scene = new THREE.Scene(); this.scene.add(this.mesh); this.scene.matrixWorldAutoUpdate = false; }
  render(r, target = null, layer) { const ac = r.autoClear; r.autoClear = false; r.setRenderTarget(target, layer); r.render(this.scene, cam); r.autoClear = ac; }
}
// ---- transmittance, multiple scattering (Hillaire 2020) and ground irradiance
const TRANS = `${LIB}
void main() { vec2 u = clamp( ( gl_FragCoord.xy - 0.5 ) / vec2( 255.0, 63.0 ), 0.0, 1.0 ); float H = sqrt( A_TOP * ( 2.0 * A_R + A_TOP ) ), rho = H * u.y, h = rho * rho / ( A_R + sqrt( A_R * A_R + rho * rho ) ), r = A_R + h;
  float a = A_TOP - h, b = rho + H, d = a + u.x * ( b - a ), mu = d <= 0.0 ? 1.0 : clamp( ( H * H - rho * rho - d * d ) / ( 2.0 * r * d ), - 1.0, 1.0 ); vec3 tau = vec3( 0.0 );
  for ( int i = 0; i < 160; i ++ ) { float s0 = float( i ) / 160.0, s1 = float( i + 1 ) / 160.0; s0 *= s0; s1 *= s1; float x = max( aAlt( h, mu, ( s0 + s1 ) * 0.5 * d ), 0.0 );
    tau += ( A_RAY * exp( - x / 8000.0 ) + ( uAMie.rgb + uAMieA.rgb ) * exp( - x / uAMie.w ) + A_OZ * max( 0.0, 1.0 - abs( x - 25000.0 ) / 15000.0 ) ) * ( s1 - s0 ) * d; }
  gl_FragColor = vec4( exp( - tau ), 1.0 ); }`;
const MULTI = `${LIB}
void main() { vec2 u = clamp( ( gl_FragCoord.xy - 0.5 ) / vec2( 63.0, 31.0 ), 0.0, 1.0 ); float q = u.x * 2.0 - 1.0, mu = sign( q ) * q * q, h = max( u.y * A_TOP, 5.0 ); vec3 sun = vec3( sqrt( 1.0 - mu * mu ), mu, 0.0 ), L2 = vec3( 0.0 ), F = vec3( 0.0 );
  for ( int k = 0; k < 64; k ++ ) { float y = 1.0 - ( float( k ) + 0.5 ) / 32.0, f = float( k ) * 2.399963, s = sqrt( 1.0 - y * y ); vec3 rd = vec3( cos( f ) * s, y, sin( f ) * s ), T = vec3( 1.0 );
    vec2 g = aShell( h, rd.y, 0.0 ), o = aShell( h, rd.y, A_TOP ); bool hit = g.x < g.y && g.x > 0.0; float len = hit ? g.x : o.y;
    for ( int i = 0; i < 20; i ++ ) { float a = float( i ) / 20.0, b = float( i + 1 ) / 20.0; a *= a; b *= b; float t = ( a + b ) * 0.5 * len, dt = ( b - a ) * len, x = max( aAlt( h, rd.y, t ), 0.0 );
      vec3 sS = A_RAY * exp( - x / 8000.0 ) + uAMie.rgb * exp( - x / uAMie.w ), sT = sS + uAMieA.rgb * exp( - x / uAMie.w ) + A_OZ * max( 0.0, 1.0 - abs( x - 25000.0 ) / 15000.0 );
      vec3 up = ( rd * t + vec3( 0.0, A_R + h, 0.0 ) ) / ( A_R + x ), e = exp( - sT * dt ), S = sS * aLight( x, dot( up, sun ) ) * 0.0795775; L2 += T * ( S - S * e ) / max( sT, vec3( 1e-12 ) ); F += T * ( sS - sS * e ) / max( sT, vec3( 1e-12 ) ); T *= e; }
    if ( hit ) { vec3 up = normalize( rd * len + vec3( 0.0, A_R + h, 0.0 ) ); float m = dot( up, sun ); L2 += T * aLight( 0.0, m ) * max( m, 0.0 ) * 0.2 / A_PI; } }
  gl_FragColor = vec4( ( L2 / 64.0 ) / ( 1.0 - F / 64.0 ), 1.0 ); }`;
const IRR = `${LIB}
void main() { float q = clamp( ( gl_FragCoord.x - 0.5 ) / 127.0, 0.0, 1.0 ) * 2.0 - 1.0, mu = sign( q ) * q * q; vec3 sun = vec3( sqrt( 1.0 - mu * mu ), mu, 0.0 ), E = vec3( 0.0 );
  for ( int k = 0; k < 96; k ++ ) { float u = ( float( k ) + 0.5 ) / 96.0, y = sqrt( u ), s = sqrt( 1.0 - u ), f = float( k ) * 2.399963, len = aShell( 2.0, y, A_TOP ).y; vec3 rd = vec3( cos( f ) * s, y, sin( f ) * s ), T = vec3( 1.0 ), L = vec3( 0.0 ); float c = dot( rd, sun ), pR = aPhaseR( c ), pM = aPhaseM( c );
    for ( int i = 0; i < 16; i ++ ) { float a = float( i ) / 16.0, b = float( i + 1 ) / 16.0; a *= a; b *= b; float t = ( a + b ) * 0.5 * len, dt = ( b - a ) * len, x = max( aAlt( 2.0, y, t ), 0.0 ), dM = exp( - x / uAMie.w ); vec3 sR = A_RAY * exp( - x / 8000.0 ), sM = uAMie.rgb * dM, sT = sR + sM + uAMieA.rgb * dM + A_OZ * max( 0.0, 1.0 - abs( x - 25000.0 ) / 15000.0 );
      float m = dot( ( rd * t + vec3( 0.0, A_R, 0.0 ) ) / ( A_R + x ), sun ); vec3 e = exp( - sT * dt ), S = aLight( x, m ) * ( sR * pR + sM * pM ) + aMulti( x, m ) * ( sR + sM ); L += T * ( S - S * e ) / max( sT, vec3( 1e-12 ) ); T *= e; }
    E += L; }
  gl_FragColor = vec4( E * A_PI / 96.0, 1.0 ); }`;
const COPY = `uniform sampler2D t0, t1, t2; void main() { ivec2 p = ivec2( gl_FragCoord.xy ); gl_FragColor = p.y < 65 ? texelFetch( t0, min( p, ivec2( 255, 63 ) ), 0 ) : p.x < 65 ? texelFetch( t1, clamp( p - ivec2( 0, 66 ), ivec2( 0 ), ivec2( 63, 31 ) ), 0 ) : texelFetch( t2, ivec2( clamp( p.x - 66, 0, 127 ), 0 ), 0 ); }`;
export function makeLuts(renderer) {
  const rt = (w, h) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false }), a = rt(256, 64), b = rt(64, 32), c = rt(128, 1), pt = new Pass(TRANS, A), pm = new Pass(MULTI, A), pi = new Pass(IRR, A), cp = new Pass(COPY, { t0: { value: a.texture }, t1: { value: b.texture }, t2: { value: c.texture } });
  // each pass reads the atlas that the previous copy filled
  return () => { pt.render(renderer, a); cp.render(renderer, atlasRT); pm.render(renderer, b); cp.render(renderer, atlasRT); pi.render(renderer, c); cp.render(renderer, atlasRT); renderer.setRenderTarget(null); };
}
// Aerial table: every texel marches its ray from the start of the span to its own slice
const AIR = `${LIB}
layout( location = 0 ) out vec4 oL; layout( location = 1 ) out vec4 oT; uniform mat3 uCamM; uniform vec4 uPrj;
void main() { vec2 k = vec2( ${FROX.w}.0, ${FROX.h}.0 ), c = floor( gl_FragCoord.xy / k ), uv = ( gl_FragCoord.xy - c * k - 0.5 ) / ( k - 1.0 ); vec3 rd = normalize( uCamM * vec3( ( uv * 2.0 - 1.0 + uPrj.zw ) * uPrj.xy, - 1.0 ) ), T = vec3( 1.0 ), L = vec3( 0.0 );
  float h0 = max( uACam.y, 0.5 ), last = c.x + c.y * ${FROX.cols}.0, cs = dot( rd, uASun.xyz ), cm = dot( rd, uAMoon.xyz ), pR = aPhaseR( cs ), pM = aPhaseM( cs ), qR = aPhaseR( cm ), qM = aPhaseM( cm ), t0 = 0.0; vec2 s = aSpan( h0, rd.y ); bool high = h0 >= A_HIGH, moon = uAMoonE.g > 0.0;
  for ( int i = 0; i < 32; i ++ ) { if ( float( i ) > last ) break; float w = float( i + 1 ) / 32.0, e = 1.0 - w, x = high ? 1.0 - e * e * e : w * w, t1 = x * ( s.y - s.x ), dt = t1 - t0, t = s.x + ( t0 + t1 ) * 0.5; t0 = t1;
    float h = max( aAlt( h0, rd.y, t ), 0.0 ), dM = exp( - h / uAMie.w ); vec3 sR = A_RAY * exp( - h / 8000.0 ), sM = uAMie.rgb * dM, sT = sR + sM + uAMieA.rgb * dM + A_OZ * max( 0.0, 1.0 - abs( h - 25000.0 ) / 15000.0 ), up = ( rd * t + vec3( 0.0, A_R + h0, 0.0 ) ) / ( A_R + h ); float mu = dot( up, uASun.xyz ), deck = mix( uASun.w, 1.0, smoothstep( uACloud.y, uACloud.y + uACloud.z, h ) );
    vec3 S = uASunE.rgb * deck * ( aLight( h, mu ) * ( sR * pR + sM * pM ) + aMulti( h, mu ) * ( sR + sM ) ); if ( moon ) { float mm = dot( up, uAMoon.xyz ); S += uAMoonE.rgb * deck * ( aLight( h, mm ) * ( sR * qR + sM * qM ) + aMulti( h, mm ) * ( sR + sM ) ); }
    S += uACam.w * vec3( 1.0, 0.72, 0.5 ) * ( sM + sR * 0.4 ) + uAOver.rgb * uAOver.w * ( 1.0 - smoothstep( uACloud.y, uACloud.y + uACloud.z, h ) ) * ( sM + sR ); vec3 q = exp( - sT * dt ); L += T * ( S - S * q ) / max( sT, vec3( 1e-12 ) ); T *= q; }
  oL = vec4( L, 1.0 ); oT = vec4( T, 1.0 ); }`;
export function makeAir(renderer, camera) { const u = { ...A, uCamM: { value: new THREE.Matrix3() }, uPrj: { value: new THREE.Vector4() } }, p = new Pass(AIR, u, { glslVersion: THREE.GLSL3 }); return () => { const P = camera.projectionMatrix.elements; u.uCamM.value.setFromMatrix4(camera.matrixWorld); u.uPrj.value.set(1 / P[0], 1 / P[5], P[8], P[9]); p.render(renderer, froxelRT); }; }
// ---- the same optical depths on the CPU, for light colour and exposure
export function transmittance(h, mu, mie) {
  const R = 6371000, r = R + h, out = [0, 0, 0], ray = [7.6e-6, 13.9e-6, 31e-6], oz = [2.35e-6, 1.75e-6, .17e-6]; if (mu < -Math.sqrt(h * (2 * R + h)) / r - .003) return out; mu = Math.max(mu, -Math.sqrt(h * (2 * R + h)) / r);
  const d = -r * mu + Math.sqrt(Math.max(0, r * r * (mu * mu - 1) + (R + A_TOP) ** 2)); let s0 = 0; for (let i = 1; i <= 60; i++) { const s = (i / 60) ** 2, t = (s + s0) / 2 * d, x = Math.max(0, Math.sqrt(r * r + t * t + 2 * r * t * mu) - R), dt = (s - s0) * d; s0 = s; for (let k = 0; k < 3; k++) out[k] += dt * (ray[k] * Math.exp(-x / 8000) + (mie.s[k] + mie.a[k]) * Math.exp(-x / mie.h) + oz[k] * Math.max(0, 1 - Math.abs(x - 25000) / 15000)); }
  return out.map(v => Math.exp(-v));
}
// ---- sun and moon for 21.1 N, 72.9 E on 24 December (IST runs 38 min ahead of local solar time there; the moon is full)
const D = Math.PI / 180, LAT = 21.1 * D;
const dir = (H, dec, out) => { const c = Math.cos(dec), y = Math.sin(LAT) * Math.sin(dec) + Math.cos(LAT) * c * Math.cos(H), e = -c * Math.sin(H), n = Math.cos(LAT) * Math.sin(dec) - Math.sin(LAT) * c * Math.cos(H); return out.set(e, y, -n); };
export function ephemeris(hour, sun, moon) {
  const H = (hour - 12.637) * 15 * D; dir(H, -23.42 * D, sun); if (sun.y < .15) { sun.y += .0085 * Math.exp(-Math.abs(sun.y) * 14); sun.normalize(); } // refraction lifts a low sun by half a degree
  dir(H + Math.PI + 9 * D, 24.5 * D, moon); return H;
}
// ---- noise: one tiling cloud map (R cumulus cells, G weather, B cirrus, A detail) and one 3D texture (R billows, G wisps)
const HASH = `
uvec3 pcg( uvec3 v ) { v = v * 1664525u + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> 16u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; return v; }
vec3 h3( ivec3 p ) { return vec3( pcg( uvec3( p + 32768 ) ) ) / 4294967295.0; }
ivec3 wr( ivec3 p, ivec3 n ) { return ( ( p % n ) + n ) % n; }
float vn( vec3 x, ivec3 n, int s ) { ivec3 i = ivec3( floor( x ) ); vec3 f = fract( x ); f = f * f * f * ( f * ( f * 6.0 - 15.0 ) + 10.0 ); float r = 0.0;
  for ( int k = 0; k < 8; k ++ ) { ivec3 o = ivec3( k & 1, ( k >> 1 ) & 1, k >> 2 ); vec3 g = h3( wr( i + o, n ) + s * 97 ) * 2.0 - 1.0, w = mix( 1.0 - f, f, vec3( o ) ); r += w.x * w.y * w.z * dot( g, x - floor( x ) - vec3( o ) ); } return r; }
float fb( vec3 p, ivec3 n, int oct, int s ) { float a = 0.5, r = 0.0; for ( int i = 0; i < oct; i ++ ) { r += a * vn( p * vec3( n ), n, s + i ); a *= 0.5; n *= 2; } return r; }
float wo( vec3 p, ivec3 n, int s ) { p *= vec3( n ); ivec3 i = ivec3( floor( p ) ); float d = 9.0; for ( int k = 0; k < 27; k ++ ) { ivec3 o = ivec3( k % 3, ( k / 3 ) % 3, k / 9 ) - 1; vec3 q = vec3( i + o ) + h3( wr( i + o, n ) + s * 131 ) - p; if ( n.z == 1 ) q.z = 0.0; d = min( d, dot( q, q ) ); } return 1.0 - sqrt( d ); }`;
const MAP2 = `${HASH}
float cells( vec2 p, int n, float occ, int s ) { vec2 x = p * float( n ); ivec2 i = ivec2( floor( x ) ); float r = 0.0; for ( int b = - 2; b <= 2; b ++ ) for ( int a = - 2; a <= 2; a ++ ) { ivec2 c = i + ivec2( a, b ); vec3 h = h3( wr( ivec3( c, s ), ivec3( n, n, 4096 ) ) ), g = h3( wr( ivec3( c, s + 7 ), ivec3( n, n, 4096 ) ) );
    float rad = h.z < occ ? mix( 0.35, 1.25, g.x * g.x ) : 0.0; if ( rad > 0.0 ) { vec2 q = vec2( c ) + h.xy - x; r = max( r, ( 1.0 - dot( q, q ) / ( rad * rad ) ) * mix( 0.55, 1.0, g.x ) ); } } return r; }
void main() { vec2 p = vUv, w = vec2( fb( vec3( p, 0.13 ), ivec3( 40, 40, 1 ), 4, 1 ), fb( vec3( p, 0.57 ), ivec3( 40, 40, 1 ), 4, 5 ) ); vec2 q = p + w * 0.02;
  float c = max( cells( q, 30, 0.2, 1 ), cells( q + 0.31, 62, 0.26, 2 ) * 0.84 ); c = max( c, cells( q + 0.77, 128, 0.24, 3 ) * 0.56 ); c = clamp( c + fb( vec3( p, 0.2 ), ivec3( 110, 110, 1 ), 4, 9 ) * 0.5 * smoothstep( 0.0, 0.25, c ), 0.0, 1.0 );
  float m = clamp( 0.5 + 1.5 * fb( vec3( p + w * 0.05, 0.4 ), ivec3( 6, 6, 1 ), 6, 20 ), 0.0, 1.0 );
  vec2 s = p + vec2( fb( vec3( p, 0.1 ), ivec3( 3, 3, 1 ), 3, 40 ), fb( vec3( p, 0.7 ), ivec3( 3, 3, 1 ), 3, 44 ) ) * 0.12; float ci = fb( vec3( s, 0.3 ), ivec3( 5, 40, 1 ), 5, 50 ), cg = fb( vec3( p, 0.3 ), ivec3( 4, 4, 1 ), 4, 60 ); ci = clamp( ( ci + 0.12 ) * 2.2, 0.0, 1.0 ) * smoothstep( - 0.05, 0.3, cg );
  gl_FragColor = vec4( c, m, ci, clamp( 0.5 + fb( vec3( p, 0.8 ), ivec3( 48, 48, 1 ), 5, 70 ) * 1.3, 0.0, 1.0 ) ); }`;
const VOL = `${HASH} uniform float uZ; void main() { vec3 p = vec3( vUv, uZ ); float w = wo( p, ivec3( 6 ), 1 ) * 0.6 + wo( p, ivec3( 12 ), 2 ) * 0.27 + wo( p, ivec3( 24 ), 3 ) * 0.13, f = 0.5 + fb( p, ivec3( 5 ), 4, 5 ) * 0.9;
  float d = wo( p, ivec3( 9 ), 6 ) * 0.55 + wo( p, ivec3( 18 ), 7 ) * 0.3 + wo( p, ivec3( 36 ), 8 ) * 0.15; gl_FragColor = vec4( smoothstep( 0.36, 0.74, mix( f, w, 0.62 ) * 1.35 - 0.12 ), smoothstep( 0.34, 0.68, d * 1.2 ), 0.0, 1.0 ); }`;
export function makeNoise(renderer) {
  const n = 96, map = new Pass(MAP2), v = new THREE.WebGL3DRenderTarget(n, n, n, { type: THREE.UnsignedByteType, format: THREE.RGFormat, depthBuffer: false }), t = v.texture; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.mipmapsAutoUpdate = false;
  const p = new Pass(VOL, { uZ: { value: 0 } }); t.draw = () => { map.render(renderer, cloudRT); for (let i = 0; i < n; i++) { p.u.uZ.value = (i + .5) / n; t.mipmapsAutoUpdate = i === n - 1; p.render(renderer, v, i); } renderer.setRenderTarget(null); }; t.draw(); return t;
}
