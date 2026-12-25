// Clouds: half-resolution ray-marched cumulus / monsoon deck with temporal accumulation, plus analytic far cumulus,
// synoptic fields and cirrus drawn at full resolution. Composited in the scene with a real depth, so hills and trains occlude them.
import * as THREE from 'three';
import { most } from '../core/graphics.js';
import { A, LIB } from './atmo_glsl.js';
import { Pass, fullscreenTriangle } from './atmo_lut.js';
export const RAY_VERTEX = `varying vec3 vRay; varying vec4 vClip;
void main() { vRay = ( vec4( ( position.xy + vec2( projectionMatrix[ 2 ][ 0 ], projectionMatrix[ 2 ][ 1 ] ) ) / vec2( projectionMatrix[ 0 ][ 0 ], projectionMatrix[ 1 ][ 1 ] ), - 1.0, 0.0 ) * viewMatrix ).xyz;
  #ifdef USE_REVERSED_DEPTH_BUFFER
    gl_Position = vec4( position.xy, 0.0, 1.0 );
  #else
    gl_Position = vec4( position.xy, 1.0, 1.0 );
  #endif
  vClip = gl_Position; }`;
const MARCH = `${LIB}
uniform highp sampler3D tVol; uniform sampler2D tPrev; uniform mat3 uCamM; uniform vec4 uPrj, uJit; uniform mat4 uPrevVP; uniform vec4 uMove; uniform float uSizeH;
float lodAt( float px, float period ) { return log2( max( px * 96.0 / period, 1.0 ) ); }
float dens( vec3 q, float hf, float k, float px ) { // q = absolute metres, hf = height in the layer 0..1, px = footprint of a pixel in metres
  float deck = smoothstep( 1.0, 1.4, uACloud.x ), top = mix( clamp( 0.16 + 1.25 * sqrt( max( k, 0.0 ) ), 0.0, 1.0 ), 0.55 + 0.45 * min( k, 1.0 ), deck ), lo = deck * 0.16 * ( 1.0 - min( k, 1.0 ) );
  float d = smoothstep( lo, lo + mix( 0.10, 0.12, deck ), hf ) * smoothstep( 0.0, 0.55, ( top - hf ) / max( top, 0.05 ) ) * smoothstep( 0.0, 0.16, k + deck );
  if ( d <= 0.0 ) return 0.0; float n = textureLod( tVol, q / 1450.0, lodAt( px, 1450.0 ) ).r; d = d - ( 1.0 - n ) * mix( 1.05, 0.55, deck ) * ( 1.0 - 0.35 * d );
  if ( d > 0.0 && px < 60.0 ) { d -= ( 1.0 - textureLod( tVol, q / 410.0, lodAt( px, 410.0 ) ).g ) * 0.46 * ( 1.0 - d ); if ( px < 8.0 ) d -= ( 1.0 - textureLod( tVol, q.zxy / 133.0, lodAt( px, 133.0 ) ).g ) * 0.2 * ( 1.0 - d ); } return clamp( d * 1.25, 0.0, 1.0 ); }
void main() {
  vec3 rd = normalize( uCamM * vec3( ( ( vUv + uJit.zw ) * 2.0 - 1.0 + uPrj.zw ) * uPrj.xy, - 1.0 ) ); float h0 = max( uACam.y, 0.5 ), base = uACloud.y, top = base + uACloud.z;
  vec2 sb = aShell( h0, rd.y, base ), st = aShell( h0, rd.y, top ), sg = aShell( h0, rd.y, 0.0 ); float t0 = 0.0, t1 = - 1.0;
  if ( h0 < base ) { if ( ! ( sg.x < sg.y && sg.x > 0.0 ) ) { t0 = sb.y; t1 = st.y; } }
  else if ( h0 > top ) { if ( st.x < st.y && st.x > 0.0 ) { t0 = st.x; t1 = sb.x < sb.y && sb.x > 0.0 ? sb.x : st.y; } }
  else t1 = rd.y < 0.0 && sb.x < sb.y && sb.x > 0.0 ? sb.x : st.y;
  vec4 o = vec4( 0.0 ); float tr = 1.0, tm = 0.0, wm = 0.0; const float FAR = 75000.0; t1 = min( t1, t0 + 26000.0 );
  if ( t1 > t0 && t0 < FAR ) {
    vec3 K = mix( uASun.xyz, uAMoon.xyz, uAMoon.w ), EK = mix( uASunE.rgb, uAMoonE.rgb, uAMoon.w ); float t = t0, cs = dot( rd, K ), deck = smoothstep( 1.0, 1.4, uACloud.x ), fine = mix( 26.0, ( t1 - t0 ) / uSteps, deck ) * ( 1.0 + t0 / 9000.0 ), j0 = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) + uJit.y );
    fine = max( fine, ( t1 - t0 ) / ( uSteps * 4.0 ) ); t += j0 * fine; vec3 amb = vec3( 0.0 ), L = vec3( 0.0 );
    float p0 = mix( aHG( cs, 0.8 ), aHG( cs, - 0.15 ), 0.45 ), p1 = mix( aHG( cs, 0.45 ), aHG( cs, - 0.1 ), 0.5 ), p2 = 0.0795775;
    for ( int i = 0; i < CSTEPS; i ++ ) { if ( t > t1 || float( i ) >= uSteps ) break;
      float h = aAlt( h0, rd.y, t ), hf = ( h - base ) / uACloud.z, dt = fine; vec2 q = uACam.xz + rd.xz * t; float px = t * uPrj.y * 2.0 / uSizeH, k = aCumulusLod( q, uACloud.x, log2( max( px / 32.0, 1.0 ) ) );
      if ( k <= - deck ) dt = fine * clamp( - k * 9.0, 1.0, 5.0 ); // empty air: longer strides, shorter near a cloud
      else { float d = dens( vec3( q.x, h, q.y ), hf, k, px + 1.5 );
        if ( d > 0.004 ) { float tau = 0.0, s = 0.0, ds = uACloud.z * 0.05 * ( 0.7 + 0.6 * j0 );
          for ( int j = 0; j < 4; j ++ ) { s += ds; vec2 q2 = q + K.xz * s; float h2 = h + K.y * s; tau += dens( vec3( q2.x, h2, q2.y ), ( h2 - base ) / uACloud.z, aCumulusLod( q2, uACloud.x, 0.0 ), 1e3 ) * ds * 1.6; ds *= 1.8; }
          tau *= mix( 0.075, 0.03, deck ); vec3 up = aUpAt( rd * t ), kl = EK * aLight( h, dot( up, K ) ); amb = ( aSkyE( dot( up, uASun.xyz ) ) * uASunE.rgb + uAMoonE.rgb * 0.12 + uACam.w * vec3( 1.2, 0.8, 0.5 ) ) / A_PI;
          float ext = d * mix( 0.034, 0.02, deck ); vec3 S = kl * ( exp( - tau ) * p0 + 0.6 * exp( - tau * 0.32 ) * p1 + 0.5 * exp( - tau * 0.09 ) * p2 ) * ( 1.0 - 0.45 * exp( - d * 8.0 ) * smoothstep( 0.3, - 0.6, cs ) ) * 2.5
            + amb * mix( 0.5, 1.0, smoothstep( 0.0, 0.8, hf ) ) + kl * 0.05 * ( 1.0 - hf );
          float kd = clamp( k, 0.0, 1.0 ); if ( deck > 0.0 ) S = mix( S, S * smoothstep( 0.2, 1.0, hf ) + uAOver.rgb * ( 0.42 + 1.25 * ( 1.0 - kd ) + 0.45 * hf ) * ( 1.3 - 0.5 * d ), deck );
          float a = 1.0 - exp( - ext * dt ); L += tr * a * S; wm += tr * a; tm += tr * a * t; tr *= 1.0 - a; if ( tr < 0.01 ) break; } }
      t += dt; fine *= 1.006; }
    float al = 1.0 - tr; if ( al > 0.0 ) { tm /= max( wm, 1e-5 ); vec3 T, S = aAir( vUv, rd * tm, T ); al *= 1.0 - smoothstep( FAR * 0.55, FAR * 0.95, tm ); o = vec4( ( L / max( 1.0 - tr, 1e-4 ) * T + S ) * al, al ); } }
  // reproject the previous result through the cloud base, clamped only by plausibility: clouds move slowly
  if ( uJit.x > 0.0 ) { vec3 r0 = normalize( uCamM * vec3( ( vUv * 2.0 - 1.0 + uPrj.zw ) * uPrj.xy, - 1.0 ) ); vec4 c = uPrevVP * vec4( r0 * ( tm > 0.0 ? tm : max( t0, 500.0 ) ) + uMove.xyz, 1.0 ); vec2 u = c.xy / c.w * 0.5 + 0.5; if ( c.w > 0.0 && all( greaterThan( u, vec2( 0.0 ) ) ) && all( lessThan( u, vec2( 1.0 ) ) ) ) { vec4 p = texture2D( tPrev, u ); if ( p.a >= 0.0 && p.a <= 1.001 ) o = mix( o, p, uJit.x ); } }
  gl_FragColor = o; }`;
const COMP = `${LIB}
varying vec3 vRay; varying vec4 vClip; uniform sampler2D tVolume; uniform vec4 uSyn; uniform mat4 projectionMatrix;
// Synoptic fields seen from high up: streets and clusters over the seas and the Himalaya, kept off the rail corridor
float corridor( vec2 q ) { vec2 a = vec2( - 10e3, 223e3 ), b = vec2( - 37e3, - 222e3 ), d = b - a; float s = clamp( dot( q - a, d ) / dot( d, d ), 0.0, 1.0 ); return smoothstep( 380e3, 1300e3, length( q - a - d * s ) ); }
float synoptic( vec2 q, float gate ) { if ( gate <= 0.0 ) return 0.0; vec2 w = ( texture2D( tCloud, q / 4.1e6 + 0.1 ).ga - 0.5 ) * 7e5, r = mat2( 0.8, 0.6, - 0.6, 0.8 ) * q; float m = texture2D( tCloud, ( q + w ) / 9.7e6 + 0.21 ).g, f = texture2D( tCloud, ( r + w ) / 2.9e6 ).g, g = texture2D( tCloud, ( q.yx + w * 0.4 ) / 7.3e5 ).g, d = texture2D( tCloud, ( r + w * 0.1 ) / 1.7e5 ).g;
  float k = f * 0.45 + g * 0.33 + d * 0.22; return clamp( ( k - 0.70 + 0.62 * uSyn.x * smoothstep( 0.30, 0.80, m ) * gate ) * 3.4, 0.0, 1.0 ); }
void put( inout vec4 o, vec3 c, float a ) { o.rgb += ( 1.0 - o.a ) * a * c; o.a += ( 1.0 - o.a ) * a; }
void main() {
  vec3 rd = normalize( vRay ), K = mix( uASun.xyz, uAMoon.xyz, uAMoon.w ), EK = mix( uASunE.rgb, uAMoonE.rgb, uAMoon.w ); float h0 = max( uACam.y, 0.5 ), cs = dot( rd, K );
  vec2 sg = aShell( h0, rd.y, 0.0 ); bool ground = sg.x < sg.y && sg.x > 0.0; vec4 far = vec4( 0.0 ), cir = vec4( 0.0 ), vol = vec4( 0.0 ); float hs = uACloud.y + 300.0, zt = 1e9;
  vec2 s = aShell( h0, rd.y, hs ); float t = h0 > hs ? ( s.x < s.y && s.x > 0.0 ? s.x : - 1.0 ) : ( ground ? - 1.0 : s.y ); vec2 q = uACam.xz + rd.xz * t;
  float cu = aCumulus( q, uACloud.x ), cu2 = aCumulus( q + K.xz * 420.0, uACloud.x ), gate = corridor( q ), sy = synoptic( q, gate ), sy2 = synoptic( q + K.xz * 9000.0, gate );
  float vw = 1.0 - smoothstep( 30e3, 46e3, h0 ); // the ray-marched layer carries the near field up to about 40 km altitude
  if ( t > 0.0 ) { zt = t; float near = max( 1.0 - vw, smoothstep( 41e3, 71e3, t ) ), a = smoothstep( 0.0, 0.45, cu ) * 0.8 * near * ( 1.0 - smoothstep( 7e4, 2.2e5, h0 ) ), b = smoothstep( 0.0, 1.0, sy ) * 0.94 * smoothstep( 25e3, 140e3, max( h0, t * 0.4 ) ); vec3 p = rd * t, up = aUpAt( p ), T; float mu = dot( up, K );
    a = 1.0 - ( 1.0 - a ) * ( 1.0 - b ); if ( a > 0.002 ) { vec3 lk = EK * aLight( hs, mu ) / A_PI * uASun.w, am = aSkyE( dot( up, uASun.xyz ) ) * uASunE.rgb / A_PI; float rel = clamp( ( cu - cu2 ) * 1.2 + ( sy - sy2 ) * 0.9, - 0.55, 0.45 );
      vec3 c = lk * ( 0.62 * max( mu, 0.0 ) + 0.22 * smoothstep( - 0.05, 0.25, mu ) ) * ( 1.0 + rel ) + am * 0.85; if ( h0 < hs ) c = mix( c, lk * 0.35 + am * 0.6, 0.6 ); if ( uACloud.x > 1.2 && h0 < hs ) c = uAOver.rgb; vec3 S = aAir( gl_FragCoord.xy * uARes.xy, p, T ); far = vec4( ( c * T + S ) * a, a ); } }
  float hc = 9200.0, hiFade = 1.0 - smoothstep( 6e4, 2.5e5, h0 ); s = aShell( h0, rd.y, hc ); float tc = h0 > hc ? ( s.x < s.y && s.x > 0.0 ? s.x : - 1.0 ) : ( ground ? - 1.0 : s.y );
  if ( tc > 0.0 && uSyn.y * hiFade > 0.0 ) { vec3 p = rd * tc; vec2 c = uACam.xz + p.xz; vec4 a = texture2D( tCloud, c / 393216.0 ), b = texture2D( tCloud, c.yx / 90112.0 + 0.3 ); float f = a.b * ( 0.45 + 0.75 * b.b + 0.35 * b.a ) * uSyn.y * hiFade;
    f = clamp( f, 0.0, 1.0 ) * 0.75; if ( f > 0.003 ) { vec3 up = aUpAt( p ), T; vec3 lk = EK * aLight( hc, dot( up, K ) ), am = aSkyE( dot( up, uASun.xyz ) ) * uASunE.rgb / A_PI; vec3 S = aAir( gl_FragCoord.xy * uARes.xy, p, T ); cir = vec4( ( ( lk * ( aHG( cs, 0.72 ) * 0.9 + 0.14 ) + am * 0.7 ) * T + S ) * f, f ); } }
  if ( vw > 0.0 ) vol = texture2D( tVolume, vClip.xy * 0.5 + 0.5 ) * vw;
  vec4 o = vec4( 0.0 ); if ( h0 > hc ) { o = cir; o += vol * ( 1.0 - o.a ); o += far * ( 1.0 - o.a ); } else { o = vol; o += far * ( 1.0 - o.a ); o += cir * ( 1.0 - o.a ); }
  if ( o.a < 0.002 ) discard;
  // depth of the nearest layer, so that whatever stands in front of the clouds covers them
  if ( h0 > uACloud.y && h0 < uACloud.y + uACloud.z ) zt = 400.0; else if ( zt > 1e8 ) zt = tc; if ( h0 < uACloud.y ) zt = 3e6;
  float vz = - zt * dot( rd, normalize( ( vec4( 0.0, 0.0, - 1.0, 0.0 ) * viewMatrix ).xyz ) ), z = ( projectionMatrix[ 2 ][ 2 ] * vz + projectionMatrix[ 3 ][ 2 ] ) / - vz;
  #ifdef USE_REVERSED_DEPTH_BUFFER
    gl_FragDepth = clamp( z, 0.0, 1.0 );
  #else
    gl_FragDepth = clamp( z * 0.5 + 0.5, 0.0, 1.0 );
  #endif
  gl_FragColor = o; }`;
// The same picture from below the clouds, for phones. Setting the depth of each pixel, and discarding, both forbid a phone to skip what stands behind the train and the
// ground: here the triangle itself lies behind everything. Far cumulus only where there is some, low over the horizon; no synoptic fields, which belong to the view from high up.
const LOW_VERTEX = RAY_VERTEX.replace('vClip = gl_Position; }', `vClip = gl_Position; float z = ( - projectionMatrix[ 2 ][ 2 ] * 3e6 + projectionMatrix[ 3 ][ 2 ] ) / 3e6;
  #ifdef USE_REVERSED_DEPTH_BUFFER
    gl_Position.z = clamp( z, 0.0, 1.0 );
  #else
    gl_Position.z = clamp( z, - 1.0, 0.9999999 );
  #endif
}`);
const LOW = `${LIB}
varying vec3 vRay; varying vec4 vClip; uniform sampler2D tVolume; uniform vec4 uSyn;
void main() { vec4 o = texture2D( tVolume, vClip.xy * 0.5 + 0.5 ); vec3 rd = normalize( vRay ); float h0 = max( uACam.y, 0.5 ); if ( rd.y < - 0.004 ) { gl_FragColor = o; return; }
  vec3 K = mix( uASun.xyz, uAMoon.xyz, uAMoon.w ), EK = mix( uASunE.rgb, uAMoonE.rgb, uAMoon.w ); float hs = uACloud.y + 300.0, t = aShell( h0, rd.y, hs ).y;
  if ( t > 41e3 && rd.y > - 0.002 ) { vec2 q = uACam.xz + rd.xz * t; float l = clamp( log2( t * t / hs * 2.5e-5 ), 0.0, 7.0 ), cu = aCumulusLod( q, uACloud.x, l ), a = smoothstep( 0.0, 0.45, cu ) * 0.8 * smoothstep( 41e3, 71e3, t );
    if ( a > 0.002 ) { vec3 p = rd * t, up = aUpAt( p ), T; float mu = dot( up, K ), rel = clamp( ( cu - aCumulusLod( q + K.xz * 420.0, uACloud.x, l ) ) * 1.2, - 0.55, 0.45 ); vec3 lk = EK * aLight( hs, mu ) / A_PI * uASun.w, am = aSkyE( dot( up, uASun.xyz ) ) * uASunE.rgb / A_PI, c = lk * ( 0.62 * max( mu, 0.0 ) + 0.22 * smoothstep( - 0.05, 0.25, mu ) ) * ( 1.0 + rel ) + am * 0.85;
      c = mix( c, lk * 0.35 + am * 0.6, 0.6 ); if ( uACloud.x > 1.2 ) c = uAOver.rgb; vec3 S = aAir( gl_FragCoord.xy * uARes.xy, p, T ); o += vec4( ( c * T + S ) * a, a ) * ( 1.0 - o.a ); } }
  if ( uSyn.y > 0.0 && o.a < 0.98 ) { float tc = aShell( h0, rd.y, 9200.0 ).y; vec3 p = rd * tc; vec2 c = uACam.xz + p.xz; vec4 a = texture2D( tCloud, c / 393216.0 ), b = texture2D( tCloud, c.yx / 90112.0 + 0.3 ); float f = clamp( a.b * ( 0.45 + 0.75 * b.b + 0.35 * b.a ) * uSyn.y, 0.0, 1.0 ) * 0.75;
    if ( f > 0.003 ) { vec3 up = aUpAt( p ), T, lk = EK * aLight( 9200.0, dot( up, K ) ), am = aSkyE( dot( up, uASun.xyz ) ) * uASunE.rgb / A_PI, S = aAir( gl_FragCoord.xy * uARes.xy, p, T ); o += vec4( ( ( lk * ( aHG( dot( rd, K ), 0.72 ) * 0.9 + 0.14 ) + am * 0.7 ) * T + S ) * f, f ) * ( 1.0 - o.a ); } }
  gl_FragColor = o; }`;
export function createClouds(ctx, vol) {
  const { renderer, camera } = ctx, mk = () => new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType, depthBuffer: false }), T = [mk(), mk()]; let flip = 0, n = 0, warm = 0; const last = { x: 0, y: 0, z: 0 }, vp = new THREE.Matrix4(), m4 = new THREE.Matrix4(), size = new THREE.Vector2();
  const syn = new THREE.Vector4(.3, .5, 0, 0), u = { ...A, tVol: { value: vol }, tPrev: { value: null }, uCamM: { value: new THREE.Matrix3() }, uPrj: { value: new THREE.Vector4() }, uJit: { value: new THREE.Vector4() }, uPrevVP: { value: new THREE.Matrix4() }, uMove: { value: new THREE.Vector4() }, uSizeH: { value: 450 }, uSteps: { value: 34 } };
  const pass = new Pass(`#define CSTEPS ${most(ctx.mobile, 'steps')}\nuniform float uSteps;\n` + MARCH, u), cu = { ...A, tVolume: { value: null }, uSyn: { value: syn } };
  const mesh = new THREE.Mesh(fullscreenTriangle, new THREE.ShaderMaterial({ vertexShader: RAY_VERTEX, fragmentShader: 'precision highp float;\n' + COMP, uniforms: cu, transparent: true, depthWrite: false, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor })); mesh.frustumCulled = false; mesh.renderOrder = -900; mesh.name = 'clouds'; ctx.scene.add(mesh);
  const low = ctx.mobile && !ctx.query.has('fullsky') ? mesh.clone() : null; if (low) { low.material = mesh.material.clone(); Object.assign(low.material, { vertexShader: LOW_VERTEX, fragmentShader: 'precision highp float;\n' + LOW, uniforms: cu }); low.name = 'clouds low'; low.visible = false; ctx.scene.add(low); }
  return { mesh, syn, vol, reset() { warm = 0; }, render(scale, steps) { u.uSteps.value = steps;
    if (low) { low.visible = camera.position.y < A.uACloud.value.y - 60; mesh.visible = !low.visible; }
    if (camera.position.y > 46e3) { warm = 0; return; } renderer.getDrawingBufferSize(size); const w = Math.max(8, Math.round((ctx.renderSize?.x || size.x) * scale)), h = Math.max(8, Math.round((ctx.renderSize?.y || size.y) * scale)); if (T[0].width !== w || T[0].height !== h) { T.forEach(t => t.setSize(w, h)); warm = 0; }
    const P = camera.projectionMatrix.elements, o = ctx.origin, x = camera.position.x + o.x, y = camera.position.y, z = camera.position.z + o.z; u.uCamM.value.setFromMatrix4(camera.matrixWorld); u.uPrj.value.set(1 / P[0], 1 / P[5], P[8], P[9]);
    u.uSizeH.value = h; u.uMove.value.set(x - last.x, y - last.y, z - last.z, 0); if (Math.hypot(x - last.x, y - last.y, z - last.z) > Math.max(4000, y * .3)) warm = 0; n++; const keep = warm ? Math.min(.93, warm / (warm + 1)) : 0; u.uJit.value.set(keep, n * .61803 % 1, ((n * .7549) % 1 - .5) / w, ((n * .5698) % 1 - .5) / h); warm++;
    u.uPrevVP.value.copy(vp); u.tPrev.value = T[flip].texture; flip ^= 1; pass.render(renderer, T[flip]); cu.tVolume.value = T[flip].texture;
    // view-projection about the camera position, so that re-basing the origin cannot disturb it
    m4.copy(camera.matrixWorldInverse).setPosition(0, 0, 0); vp.multiplyMatrices(camera.projectionMatrix, m4); last.x = x; last.y = y; last.z = z; renderer.setRenderTarget(null); } };
}
