// Final image: HDR scene with MSAA and float depth, ambient occlusion, light shafts, depth of field, bloom, exposure, AgX, grain and dither.
import * as THREE from 'three';
import { Pass } from './atmo_lut.js';
const { max, min, pow, abs, tan, PI } = Math, lerp = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { const t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const COMMON = `uniform vec4 uPrj, uZ; // uPrj = 1/P00, 1/P11, P20, P21; uZ = P22, P32, reversed
float vz( float d ) { return - uZ.y / ( ( uZ.z > 0.5 ? d : d * 2.0 - 1.0 ) + uZ.x ); } // view z, negative in front
vec3 vpos( vec2 uv, float z ) { return vec3( ( uv * 2.0 - 1.0 + uPrj.zw ) * uPrj.xy * - z, z ); }
float ign( vec2 p ) { return fract( 52.9829189 * fract( dot( p, vec2( 0.06711056, 0.00583715 ) ) ) ); }
`;
// Horizon-based occlusion, two slices of five steps each way, near range only; output r = visibility, g = linear depth
const AO = `${COMMON} uniform sampler2D tDepth; uniform vec4 uAo; // radius, fade distance, full-res texel
float dz( vec2 uv ) { return vz( texture2D( tDepth, uv ).r ); }
void main() { ivec2 s = textureSize( tDepth, 0 ); vec2 uv = ( floor( vUv * vec2( s ) ) + 0.5 ) / vec2( s ); float z = dz( uv ); if ( - z > uAo.y ) { gl_FragColor = vec4( 1.0, min( - z, 6e4 ), 0.0, 1.0 ); return; }
  vec3 P = vpos( uv, z ), V = normalize( - P ); vec2 e = uAo.zw; vec3 r = vpos( uv + vec2( e.x, 0.0 ), dz( uv + vec2( e.x, 0.0 ) ) ) - P, l = P - vpos( uv - vec2( e.x, 0.0 ), dz( uv - vec2( e.x, 0.0 ) ) ), t = vpos( uv + vec2( 0.0, e.y ), dz( uv + vec2( 0.0, e.y ) ) ) - P, b = P - vpos( uv - vec2( 0.0, e.y ), dz( uv - vec2( 0.0, e.y ) ) );
  vec3 N = normalize( cross( abs( r.z ) < abs( l.z ) ? r : l, abs( t.z ) < abs( b.z ) ? t : b ) ); float R = uAo.x * ( 1.0 + - z * 0.012 ), px = R / ( uPrj.y * - z ) * 0.5; px = min( px, 0.22 ); float vis = 0.0, n = ign( gl_FragCoord.xy ), m = fract( n * 7.13 + 0.37 );
  if ( px < e.y * 1.5 ) { gl_FragColor = vec4( 1.0, - z, 0.0, 1.0 ); return; }
  for ( int k = 0; k < 2; k ++ ) { float a = ( float( k ) + n ) * 1.5707963; vec2 w = vec2( cos( a ), sin( a ) ); vec3 D = vec3( w, 0.0 ), ax = normalize( cross( D, V ) ), T = cross( V, ax ), pn = N - ax * dot( N, ax ); float pl = max( length( pn ), 1e-4 ), g = sign( dot( pn, T ) ) * acos( clamp( dot( pn, V ) / pl, - 1.0, 1.0 ) ); vec2 h = vec2( - 1.0 );
    for ( int i = 0; i < 5; i ++ ) { float q = ( float( i ) + m ) / 5.0; q = q * q + e.y * 1.2 / px; vec2 o = w * vec2( uPrj.y / uPrj.x, 1.0 ) * q * px; for ( int j = 0; j < 2; j ++ ) { vec2 u = uv + ( j == 0 ? - o : o ); vec3 S = vpos( u, dz( u ) ) - P; float d = length( S ), c = dot( S, V ) / max( d, 1e-5 ); c = mix( c, - 1.0, smoothstep( 0.35, 1.0, d / R ) ); if ( j == 0 ) h.x = max( h.x, c ); else h.y = max( h.y, c ); } }
    float h0 = g + max( - acos( clamp( h.x, - 1.0, 1.0 ) ) - g, - 1.5707963 ), h1 = g + min( acos( clamp( h.y, - 1.0, 1.0 ) ) - g, 1.5707963 ); vis += pl * 0.25 * ( - cos( 2.0 * h0 - g ) + cos( g ) + 2.0 * h0 * sin( g ) - cos( 2.0 * h1 - g ) + cos( g ) + 2.0 * h1 * sin( g ) ); }
  gl_FragColor = vec4( mix( clamp( vis * 0.5, 0.0, 1.0 ), 1.0, smoothstep( uAo.y * 0.5, uAo.y, - z ) ), - z, 0.0, 1.0 ); }`;
const AOBLUR = `uniform sampler2D tA; uniform vec4 uD; void main() { vec2 c = texture2D( tA, vUv ).rg; float s = c.r, w = 1.0; for ( int i = - 3; i <= 3; i ++ ) { if ( i == 0 ) continue; vec2 q = texture2D( tA, vUv + uD.xy * float( i ) ).rg; float k = exp( - float( i * i ) * 0.12 ) * exp( - abs( q.g - c.g ) / ( 0.02 * c.g + 0.02 ) ); s += q.r * k; w += k; } gl_FragColor = vec4( s / w, c.g, 0.0, 1.0 ); }`;
const DOWN = `uniform sampler2D tA; uniform vec4 uD; vec3 s( float x, float y ) { return min( texture2D( tA, vUv + vec2( x, y ) * uD.xy ).rgb, vec3( 9000.0 ) ); } float k( vec3 c ) { return uD.z > 0.5 ? 1.0 / ( 1.0 + max( c.r, max( c.g, c.b ) ) * uD.w ) : 1.0; }
void main() { vec3 a = s( - 2., 2. ), b = s( 0., 2. ), c = s( 2., 2. ), d = s( - 2., 0. ), e = s( 0., 0. ), f = s( 2., 0. ), g = s( - 2., - 2. ), h = s( 0., - 2. ), i = s( 2., - 2. ), j = s( - 1., 1. ), l = s( 1., 1. ), m = s( - 1., - 1. ), n = s( 1., - 1. );
  vec3 p[ 5 ]; p[ 0 ] = ( j + l + m + n ) * 0.25; p[ 1 ] = ( a + b + d + e ) * 0.25; p[ 2 ] = ( b + c + e + f ) * 0.25; p[ 3 ] = ( d + e + g + h ) * 0.25; p[ 4 ] = ( e + f + h + i ) * 0.25; vec3 o = vec3( 0.0 ); float t = 0.0; for ( int q = 0; q < 5; q ++ ) { float w = ( q == 0 ? 0.5 : 0.125 ) * k( p[ q ] ); o += p[ q ] * w; t += w; } gl_FragColor = vec4( max( o / t, vec3( 0.0 ) ), 1.0 ); }`;
const UP = `uniform sampler2D tA, tB; uniform vec4 uD; void main() { vec3 o = vec3( 0.0 ); for ( int y = - 1; y <= 1; y ++ ) for ( int x = - 1; x <= 1; x ++ ) o += texture2D( tA, vUv + vec2( x, y ) * uD.xy ).rgb * float( ( 2 - abs( x ) ) * ( 2 - abs( y ) ) ) / 16.0; gl_FragColor = vec4( mix( texture2D( tB, vUv ).rgb, o, uD.z ), 1.0 ); }`;
// Mean log luminance, centre-weighted, eased over time; r = adapted value
const METER = `uniform sampler2D tA, tB; uniform vec4 uD; void main() { float s = 0.0, w = 0.0; for ( int y = 0; y < 9; y ++ ) for ( int x = 0; x < 16; x ++ ) { vec2 u = ( vec2( x, y ) + 0.5 ) / vec2( 16.0, 9.0 ), c = u - vec2( 0.5, 0.45 ); float k = exp( - dot( c, c ) * 3.0 ); s += k * log2( clamp( dot( texture2D( tA, u ).rgb, vec3( 0.25, 0.65, 0.1 ) ), 1e-5, 60.0 ) ); w += k; } float o = texture2D( tB, vec2( 0.5 ) ).r; gl_FragColor = vec4( uD.x >= 1.0 ? s / w : mix( o, s / w, uD.x ), 0.0, 0.0, 1.0 ); }`;
// Occlusion mask for shafts: bright sky near the sun, then two radial blurs
const MASK = `uniform sampler2D tA, tDepth; uniform vec4 uSun, uZ; void main() { float d = texture2D( tDepth, vUv ).r; bool sky = uZ.z > 0.5 ? d <= 1e-7 : d >= 0.9999999; vec2 q = ( vUv - uSun.xy ) * vec2( uSun.w, 1.0 ); vec3 c = texture2D( tA, vUv ).rgb; gl_FragColor = vec4( sky ? min( c, vec3( uSun.z ) ) * exp( - dot( q, q ) * 9.0 ) : vec3( 0.0 ), 1.0 ); }`;
const RADIAL = `uniform sampler2D tA; uniform vec4 uSun, uD; float ign( vec2 p ) { return fract( 52.9829189 * fract( dot( p, vec2( 0.06711056, 0.00583715 ) ) ) ); } void main() { vec2 v = ( uSun.xy - vUv ) * uD.x; vec3 o = vec3( 0.0 ); float w = 0.0, n = ign( gl_FragCoord.xy ); for ( int i = 0; i < 10; i ++ ) { float t = ( float( i ) + n ) / 10.0, k = 1.0 - t * uD.y; o += texture2D( tA, vUv + v * t ).rgb * k; w += k; } gl_FragColor = vec4( o / w, 1.0 ); }`;
// Depth of field: circle of confusion from the thin lens, gathered on a golden spiral at half resolution
const DOF = `${COMMON} uniform sampler2D tA, tDepth; uniform vec4 uF; float coc( vec2 u ) { float z = min( - vz( texture2D( tDepth, u ).r ), 1e6 ); return clamp( uF.y * ( z - uF.x ) / z, - uF.z, uF.z ); }
void main() { vec2 asp = vec2( uPrj.y / uPrj.x, 1.0 ); float c0 = coc( vUv ), n = ign( gl_FragCoord.xy ) * 6.2831853; vec3 o = min( texture2D( tA, vUv ).rgb, vec3( 60.0 ) ); float w = 1.0, far = abs( c0 ); for ( int i = 1; i < 56; i ++ ) { float r = sqrt( float( i ) / 56.0 ) * uF.z, a = float( i ) * 2.399963 + n; vec2 u = vUv + vec2( cos( a ), sin( a ) ) * r * asp; float c = coc( u ), k = smoothstep( r * 0.75, r, c > c0 ? min( abs( c ), max( abs( c0 ), 0.0 ) + uF.z * 0.02 ) : abs( c ) ); o += min( texture2D( tA, u ).rgb, vec3( 60.0 ) ) * k; w += k; far = max( far, k * abs( c ) ); } gl_FragColor = vec4( o / w, clamp( far / ( uF.z * 0.12 ), 0.0, 1.0 ) ); }`;
const FINAL = `${COMMON} uniform sampler2D tA, tAO, tBloom, tMeter, tShaft, tDof, tDepth; uniform vec4 uExp, uMix, uSize, uGrade, uLift; uniform float uSeed;
vec3 agx( vec3 c ) { const mat3 A = mat3( 0.856627153315983, 0.137318972929847, 0.11189821299995, 0.0951212405381588, 0.761241990602591, 0.0767994186031903, 0.0482516061458583, 0.101439036467562, 0.811302368396859 ), B = mat3( 1.1271005818144368, - 0.1413297634984383, - 0.14132976349843826, - 0.11060664309660323, 1.157823702216272, - 0.11060664309660294, - 0.016493938717834573, - 0.016493938717834257, 1.2519364065950405 ), S = mat3( 0.6274, 0.0691, 0.0164, 0.3293, 0.9195, 0.0880, 0.0433, 0.0113, 0.8956 ), I = mat3( 1.6605, - 0.1246, - 0.0182, - 0.5876, 1.1329, - 0.1006, - 0.0728, - 0.0083, 1.1187 );
  c = A * ( S * c ); c = clamp( ( log2( max( c, 1e-10 ) ) + 12.47393 ) / 16.5, 0.0, 1.0 ); vec3 x2 = c * c, x4 = x2 * x2; c = 15.5 * x4 * x2 - 40.14 * x4 * c + 31.96 * x4 - 6.868 * x2 * c + 0.4298 * x2 + 0.1191 * c - 0.00232;
  // look: slope/power for contrast, then saturation
  c = pow( max( c * uGrade.y + uLift.w, 0.0 ), vec3( uGrade.x ) ); float l = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ); c = l + ( c - l ) * uGrade.z; c = B * max( c, 0.0 ); return clamp( I * pow( max( c, 0.0 ), vec3( 2.2 ) ), 0.0, 1.0 ); }
float h( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * 0.1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
vec3 sharp( vec2 uv ) { vec3 c = texture2D( tA, uv ).rgb; if ( uMix.w <= 0.0 ) return c; vec2 e = uSize.xy; vec3 m = texture2D( tA, uv + vec2( e.x, 0. ) ).rgb + texture2D( tA, uv - vec2( e.x, 0. ) ).rgb + texture2D( tA, uv + vec2( 0., e.y ) ).rgb + texture2D( tA, uv - vec2( 0., e.y ) ).rgb; vec3 d = c - m * 0.25; return max( c + uMix.w * d / ( 1.0 + abs( d ) * 4.0 * uExp.x ), 0.0 ); }
void main() { vec3 c = sharp( vUv );
  if ( uMix.y > 0.0 ) { vec4 d = texture2D( tDof, vUv ); c = mix( c, d.rgb, smoothstep( 0.0, 1.0, d.a ) ); }
  if ( uMix.x > 0.0 ) { // occlusion upsampled along depth; sunlit surfaces keep more of their light
    float z = min( - vz( texture2D( tDepth, vUv ).r ), 6e4 ), s = 0.0, w = 0.0; vec2 e = uSize.zw; for ( int i = 0; i < 4; i ++ ) { vec2 q = texture2D( tAO, vUv + ( vec2( i & 1, i >> 1 ) - 0.5 ) * e ).rg; float k = 1.0 / ( 0.004 + abs( q.g - z ) / z ); s += q.r * k; w += k; }
    float a = mix( 1.0, s / w, uMix.x ), l = dot( c, vec3( 0.25, 0.65, 0.1 ) ) * uExp.x; c *= mix( a, sqrt( a ), smoothstep( 0.15, 0.9, l ) ); }
  c = mix( c, texture2D( tBloom, vUv ).rgb, uExp.z ); if ( uMix.z > 0.0 ) c += texture2D( tShaft, vUv ).rgb * uMix.z;
  float ev = uExp.y * clamp( uExp.w - texture2D( tMeter, vec2( 0.5 ) ).r, - 2.6, 1.6 ); c *= uExp.x * exp2( ev );
  vec2 v = ( vUv - 0.5 ) * vec2( uPrj.x / uPrj.y, 1.0 ); c *= 1.0 / pow( 1.0 + dot( v, v ) * 0.16, 2.0 ); c *= uLift.rgb;
  c = agx( c ); vec3 s = mix( c * 12.92, 1.055 * pow( c, vec3( 1.0 / 2.4 ) ) - 0.055, step( 0.0031308, c ) );
  // luminance grain, strongest in the mid shadows, and triangular dither one 8-bit step wide
  vec2 p = gl_FragCoord.xy + uSeed * vec2( 173.0, 97.0 ); float l = dot( s, vec3( 0.3, 0.6, 0.1 ) ), g = h( p ) + h( p + 41.7 ) - 1.0; s += g * uGrade.w * ( 0.3 + 1.4 * sqrt( max( l, 0.0 ) ) * ( 1.0 - l ) ); s += ( vec3( h( p + 11.3 ), h( p + 23.1 ), h( p + 57.9 ) ) + vec3( h( p + 71.3 ), h( p + 83.1 ), h( p + 97.9 ) ) - 1.0 ) / 255.0;
  gl_FragColor = vec4( s, 1.0 ); }`;
export async function create(ctx) {
  const { renderer, scene, camera, env, quality, mobile } = ctx, HF = THREE.HalfFloatType, rt = (o = {}) => new THREE.WebGLRenderTarget(8, 8, { type: HF, depthBuffer: false, ...o }), gl = renderer.getContext();
  const samples = mobile || quality.dpr >= 1.5 ? 2 : 4, main = rt({ depthBuffer: true, samples, depthTexture: new THREE.DepthTexture(8, 8, THREE.FloatType) }); main.depthTexture.minFilter = main.depthTexture.magFilter = THREE.NearestFilter;
  const N = 7, down = Array.from({ length: N }, () => rt()), up = Array.from({ length: N - 1 }, () => rt()), ao = [rt(), rt()], sh = [rt(), rt()], dofRT = rt(), meter = [rt({ type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), rt({ type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter })]; meter.forEach(m => m.setSize(1, 1));
  const V4 = (...a) => ({ value: new THREE.Vector4(...a) }), T = (t = null) => ({ value: t }), prj = V4(), z = V4(), sun = V4();
  const P = { ao: new Pass(AO, { uPrj: prj, uZ: z, uAo: V4(), tDepth: T(main.depthTexture) }), blur: new Pass(AOBLUR, { tA: T(), uD: V4() }), down: new Pass(DOWN, { tA: T(), uD: V4() }), up: new Pass(UP, { tA: T(), tB: T(), uD: V4() }), meter: new Pass(METER, { tA: T(), tB: T(), uD: V4() }), mask: new Pass(MASK, { tA: T(), tDepth: T(main.depthTexture), uSun: sun, uZ: z }), radial: new Pass(RADIAL, { tA: T(), uSun: sun, uD: V4() }), dof: new Pass(DOF, { uPrj: prj, uZ: z, tA: T(main.texture), tDepth: T(main.depthTexture), uF: V4() }),
    final: new Pass(FINAL, { uPrj: prj, uZ: z, tA: T(main.texture), tAO: T(), tBloom: T(up[0].texture), tMeter: T(), tShaft: T(sh[0].texture), tDof: T(dofRT.texture), tDepth: T(main.depthTexture), uExp: V4(), uMix: V4(), uSize: V4(), uGrade: V4(1.38, 1.0, 1.32, .009), uLift: V4(1, 1, 1, 0), uSeed: { value: 0 } }) };
  let W = 0, H = 0, flip = 0, fresh = true, n = 0, last = 0; const base = quality.dpr, size = new THREE.Vector2(); ctx.renderSize = new THREE.Vector2(); quality.ao ??= !mobile; quality.shafts ??= true;
  function resize() { renderer.getSize(size); const w = max(64, Math.round(size.x * quality.dpr)), h = max(64, Math.round(size.y * quality.dpr)); if (w === W && h === H) return; W = w; H = h; ctx.renderSize.set(w, h); main.setSize(w, h); let a = w, b = h; for (let i = 0; i < N; i++) { a = max(2, a >> 1); b = max(2, b >> 1); down[i].setSize(a, b); if (i < N - 1) up[i].setSize(a, b); } ao.forEach(t => t.setSize(w >> 1, h >> 1)); dofRT.setSize(w >> 1, h >> 1); sh.forEach(t => t.setSize(w >> 2, h >> 2)); fresh = true; }
  ctx.bus.on('resize', resize); resize(); ctx.restore.push(() => { fresh = true; }); // the exposure meter starts again
  // Automatic resolution: the median of 45 frames decides. Over 20 ms the render scale drops a step at once; at a steady 17.5 ms or less it
  // climbs back a step after a wait, and the wait doubles each time a climb had to be undone. The canvas keeps its size. Never under ?shot.
  const STEPS = [1, .85, .72, .6, .5], times = [], auto = ctx.autoScale = { on: !ctx.query.has('shot'), step: 0, wait: 4, median: 0, target: 16.7 }; let since = 0, climbed = 0, probe = 0, slow = 0;
  // Phones: a ride that cannot hold 60 pictures a second is given a steady 30 instead, at full sharpness. Chasing 60 heats a phone until it slows itself down (an iPhone 15 Plus
  // went from 13 to 45 ms a picture within a minute), and a pace that wanders looks worse than an even one. The map keeps its full rate. main.js reads ctx.pace.
  let calm = false; ctx.pace = 1; function pace() { if (!mobile || !auto.on) return; const want = calm && ctx.director?.mode !== 'orbit' ? 2 : 1; if (want === ctx.pace) return; ctx.pace = want; auto.target = want > 1 ? 33.3 : 16.7; auto.step = 0; quality.dpr = base; times.length = 0; since = climbed = probe = slow = 0; auto.wait = 4; }
  function autoScale(ms) {
    pace();
    if (!auto.on || ctx.paused || !ctx.ready || ms > 250 || document.hidden) { times.length = 0; return; }
    since += ms / 1000; times.push(ms); if (times.length < 45) return; times.sort((a, b) => a - b); const m = auto.median = times[22], even = times[40] - times[4] < 3; times.length = 0;
    const floor = mobile ? .7 : .75, go = d => { const v = max(floor, base * STEPS[auto.step + d]); if (STEPS[auto.step + d] === undefined || v === quality.dpr) return false; auto.step += d; quality.dpr = v; since = 0; return true; };
    // Low Power Mode and battery savers hold the page at an even 30 frames a second. Fewer pixels cannot change that, so try the lowest step once: if the pace stays, it is the display's own
    if (probe) { const same = abs(m - probe) < 1.5; probe = 0; if (same) { auto.target = m; go(-auto.step); return; } } else if (m < 20 && ctx.pace < 2) auto.target = 16.7;
    else if (even && m > 31.5 && m < 35 && auto.target < 20) { probe = m; go(STEPS.length - 1 - auto.step); return; }
    if (m <= auto.target * 1.2) slow = 0; else if (++slow < 3 && ctx.mods.terrain && !ctx.mods.terrain.idle) return; // loading makes frames late for a moment; that alone is no reason to blur
    if (mobile && ctx.pace < 2 && auto.step > 0 && auto.target < 20 && m > 20 && ctx.director?.mode !== 'orbit') { calm = true; return pace(); }
    if (m > auto.target * 1.2) { slow = 0; if (auto.step < STEPS.length - 1 && go(1) && climbed) { auto.wait = min(120, auto.wait * 2); climbed = 0; } }
    else if (m < auto.target * 1.05 && auto.step > 0 && since > auto.wait) climbed = go(-1) ? 1 : 0;
    else if (climbed && since > 10) { climbed = 0; auto.wait = max(4, auto.wait / 2); }
  }
  // GPU timings for the harness (?prof): one timer query per pass, never nested
  const tq = ctx.query.has('prof') && gl.getExtension('EXT_disjoint_timer_query_webgl2'), gpu = {}, pend = []; const time = (k, f) => { if (!tq) return f(); const q = gl.createQuery(); gl.beginQuery(tq.TIME_ELAPSED_EXT, q); f(); gl.endQuery(tq.TIME_ELAPSED_EXT); pend.push([k, q]); while (pend.length && gl.getQueryParameter(pend[0][1], gl.QUERY_RESULT_AVAILABLE)) { const [n, q] = pend.shift(), v = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6; gpu[n] = gpu[n] === undefined ? v : lerp(gpu[n], v, .15); gl.deleteQuery(q); } };
  ctx.time = time;
  const tmp = new THREE.Vector3();
  // Hand-made exposure: full daylight sits at 1, dusk and night open up without ever looking like noon
  function exposure() { const E = max(env.light ?? 2.6, 1e-5), alt = camera.position.y, orbit = ss(3e4, 2e5, alt), high = ss(8, 11.3, Math.log(max(alt, 1))); let e = pow(2.6 / E, E > 2.6 ? .5 : .74) * lerp(1.85 * (1 + .42 * ss(.25, 1.6, E)) /* near the ground a sunny day looks sunny */, 1.5, orbit); e = min(e, lerp(13 + 27 * ss(-.14, -.03, env.sunDir.y), 2.2, high)); return e; }
  return { gpu, main, passes: P, render(dt) {
    resize(); n++; const now = performance.now(), ms = now - last; last = now;
    autoScale(ms);
    const M = camera.projectionMatrix.elements; prj.value.set(1 / M[0], 1 / M[5], M[8], M[9]); z.value.set(M[10], M[14], renderer.capabilities.reversedDepthBuffer ? 1 : 0, 0);
    // tiny terrain triangles make 4x costly between 2.5 and 60 km, where nothing has a fine edge; dense screens need only 2x anywhere
    if (!mobile) { const h = camera.position.y, dense = base >= 1.5, mid = dense || (main.samples === 2 ? h > 2e3 && h < 7e4 : h > 2.5e3 && h < 6e4), want = mid ? 2 : 4; if (want !== main.samples) { main.samples = want; main.dispose(); } }
    time('scene', () => { renderer.setRenderTarget(main); renderer.render(scene, camera); });
    const e = exposure(), F = P.final.u, D = ctx.director, near = D?.mode === 'orbit' ? D.cur.d : 60, aoOn = quality.ao && near < 1500; env.exposure = e;
    if (aoOn) time('ao', () => { P.ao.u.uAo.value.set(2.2, 420, 1 / W, 1 / H); P.ao.render(renderer, ao[0]); const b = P.blur.u; b.tA.value = ao[0].texture; b.uD.value.set(1 / ao[0].width, 0, 0, 0); P.blur.render(renderer, ao[1]); b.tA.value = ao[1].texture; b.uD.value.set(0, 1 / ao[0].height, 0, 0); P.blur.render(renderer, ao[0]); });
    F.tAO.value = ao[0].texture;
    time('bloom', () => { const d = P.down.u, u = P.up.u; let src = main; for (let i = 0; i < N; i++) { d.tA.value = src.texture; d.uD.value.set(1 / src.width, 1 / src.height, i === 0 ? 1 : 0, e); P.down.render(renderer, down[i]); src = down[i]; }
      for (let i = N - 2; i >= 0; i--) { u.tA.value = src.texture; u.tB.value = down[i].texture; u.uD.value.set(1 / src.width, 1 / src.height, .62, 0); P.up.render(renderer, up[i]); src = up[i]; }
      const m = P.meter.u; m.tA.value = down[4].texture; m.tB.value = meter[flip].texture; m.uD.value.set(fresh ? 1 : 1 - Math.exp(-dt * 2.2), 0, 0, 0); flip ^= 1; P.meter.render(renderer, meter[flip]); fresh = false; });
    // shafts only while the sun is near the frame and the air is not space
    let shaft = 0; if (quality.shafts && camera.position.y < 2e4 && env.sunDir.y > -.04) { tmp.copy(env.sunDir).transformDirection(camera.matrixWorldInverse); if (tmp.z < -.2) { const x = (tmp.x / -tmp.z * M[0]) * .5 + .5, y = (tmp.y / -tmp.z * M[5]) * .5 + .5, off = max(abs(x - .5), abs(y - .5)); shaft = (1 - ss(.55, .95, off)) * ss(-.04, .02, env.sunDir.y) * (env.sunVisible ?? 1) * lerp(.09, .035, ss(.15, .6, env.sunDir.y)); if (shaft > .002) { sun.value.set(x, y, 22 / e, W / H); time('shafts', () => { P.mask.u.tA.value = down[1].texture; P.mask.render(renderer, sh[0]); const r = P.radial.u; r.tA.value = sh[0].texture; r.uD.value.set(.3, .4, 0, 0); P.radial.render(renderer, sh[1]); r.tA.value = sh[1].texture; r.uD.value.set(.75, .8, 0, 0); P.radial.render(renderer, sh[0]); }); } else shaft = 0; } }
    const dof = env.dof && env.dof.aperture > 0; if (dof) time('dof', () => { P.dof.u.uF.value.set(max(.5, env.dof.focus), env.dof.aperture, .028, 0); P.dof.render(renderer, dofRT); });
    const nt = env.night || 0, low = ss(.32, .02, env.sunDir.y) * (1 - nt); F.tMeter.value = meter[flip].texture; F.uExp.value.set(e, .42, lerp(.045, .085, nt), Math.log2(.26 / e)); F.uMix.value.set(aoOn ? .9 : 0, dof ? 1 : 0, shaft, W < size.x * base * .98 ? .5 : .22); F.uSize.value.set(1 / W, 1 / H, 2 / W, 2 / H);
    // gentle grade: a breath of warmth at a low sun, cooler shadows at night
    const tw = ss(.05, -.05, env.sunDir.y) * (1 - ss(3e4, 2e5, camera.position.y)); F.uLift.value.set(lerp(1, 1.10, low) * lerp(1, .9, nt), lerp(1, .955, low), lerp(.985, .84, low) * lerp(1, 1.16, nt), .027 * tw); F.uGrade.value.x = lerp(1.36, 1.22, max(nt, low * .5)) + .16 * ss(2e3, 2e4, camera.position.y) * (1 - nt) + .16 * (env.wet || 0) * (1 - nt); F.uSeed.value = ctx.query.has('shot') ? 0 : n % 64; renderer.setPixelRatio !== undefined; time('final', () => P.final.render(renderer, null));
  } };
}
