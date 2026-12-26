// Sky, sun, moon, stars, clouds, rain, key light with shadows, and environment lighting, for any camera altitude from rail to orbit.
import * as THREE from 'three';
import { uniforms } from '../core/patch.js';
import { blob } from '../core/net.js';
import { A, LIB, A_TOP } from './atmo_glsl.js';
import { Pass, makeLuts, makeAir, makeNoise, ephemeris, transmittance, fullscreenTriangle } from './atmo_lut.js';
import { createClouds, RAY_VERTEX } from './atmo_clouds.js';
import { createRain } from './atmo_rain.js';
import { KeyLight } from './atmo_shadow.js';
import { earthMap, createPlanet } from './atmo_earth.js';
import { TERRAIN_GRADE } from './terrain.js';
const { max, min, exp, log, abs, pow, hypot, PI } = Math, lerp = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { const t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// Sky-view table: azimuth from the sun with a square root (dense at the sun), elevation above the true horizon with a square root (dense at the horizon)
const VIEW = `${LIB}
uniform vec4 uAz; void main() { vec2 u = ( gl_FragCoord.xy - 0.5 ) / vec2( 255.0, 143.0 ); float q = u.x * 2.0 - 1.0, az = uAz.x + sign( q ) * q * q * A_PI, h0 = clamp( uACam.y, 0.5, A_TOP - 1.0 ), hz = - acos( clamp( A_R / ( A_R + h0 ), 0.0, 1.0 ) ), el = hz + u.y * u.y * ( A_PI * 0.5 - hz );
  vec3 rd = vec3( cos( az ) * cos( el ), sin( el ), sin( az ) * cos( el ) ), T; float t1 = aShell( h0, rd.y, A_TOP ).y; gl_FragColor = vec4( aScatter( h0, rd, 0.0, t1, - 0.9, 30, T ), T.g ); }`;
const SKY = `${LIB}
varying vec3 vRay; uniform sampler2D tSky; uniform vec4 uAz, uStar; uniform mat3 uCel; 
float h11( vec3 p ) { p = fract( p * 0.1031 ); p += dot( p, p.zyx + 31.32 ); return fract( ( p.x + p.y ) * p.z ); }
float vn( vec3 x ) { vec3 i = floor( x ), f = fract( x ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( mix( h11( i ), h11( i + vec3( 1, 0, 0 ) ), f.x ), mix( h11( i + vec3( 0, 1, 0 ) ), h11( i + vec3( 1, 1, 0 ) ), f.x ), f.y ), mix( mix( h11( i + vec3( 0, 0, 1 ) ), h11( i + vec3( 1, 0, 1 ) ), f.x ), mix( h11( i + vec3( 0, 1, 1 ) ), h11( i + vec3( 1 ) ), f.x ), f.y ), f.z ); }
vec3 starGrid( vec3 d, float n, float seed, float p, float gain ) { vec3 a = abs( d ); float m = max( a.x, max( a.y, a.z ) ), f = m == a.x ? ( d.x > 0.0 ? 1.0 : 2.0 ) : m == a.y ? ( d.y > 0.0 ? 3.0 : 4.0 ) : ( d.z > 0.0 ? 5.0 : 6.0 ); vec2 u = ( m == a.x ? d.yz : m == a.y ? d.zx : d.xy ) / m * n, c = floor( u ); vec3 k = vec3( c, f * 17.0 + seed );
  float b = h11( k + 7.7 ); vec2 o = 0.2 + 0.6 * vec2( h11( k ), h11( k + 3.3 ) ); float r = length( ( u - c - o ) / n ) / uStar.x, w = 0.62 + b * 0.25, fl = exp( - r * r / ( w * w ) ), mag = pow( h11( k + 9.1 ), p ), t = h11( k + 5.5 ); return gain * mag * fl * mix( vec3( 1.0, 0.72, 0.48 ), vec3( 0.7, 0.83, 1.15 ), smoothstep( 0.05, 0.6, t ) ); }
vec3 stars( vec3 d ) { d = uCel * d; vec3 s = starGrid( d, 26.0, 1.0, 14.0, 9.0 ) + starGrid( d, 70.0, 2.0, 9.0, 2.2 ) + starGrid( d, 190.0, 3.0, 5.0, 0.42 );
  // the galactic plane: glow, dust lanes, and denser faint stars
  vec3 gp = vec3( - 0.867, 0.456, - 0.199 ), gc = vec3( - 0.055, - 0.483, - 0.874 ); float l = dot( d, gp ), c = dot( d, gc ), band = exp( - l * l * 26.0 ) * ( 0.32 + 0.9 * smoothstep( - 0.2, 1.0, c ) ), n = vn( d * 7.0 ) * 0.5 + vn( d * 16.0 ) * 0.3 + vn( d * 37.0 ) * 0.2, lane = smoothstep( 0.36, 0.62, n + 0.35 * exp( - l * l * 700.0 ) );
  s += starGrid( d, 330.0, 4.0, 3.0, 0.3 ) * band; return s + band * ( 0.35 + n ) * ( 1.0 - 0.72 * lane ) * vec3( 0.026, 0.026, 0.032 ); }
void main() {
  vec3 rd = normalize( vRay ), T = vec3( 1.0 ), L = vec3( 0.0 ); float h0 = max( uACam.y, 0.5 ); vec2 g = aShell( h0, rd.y, 0.0 ), o = aShell( h0, rd.y, A_TOP );
  if ( g.x < g.y && g.x > 0.0 ) L = aScatter( h0, rd, max( o.x, 0.0 ), g.x, h0 > 8000.0 ? 1.0 : 0.0, 8, T ); // only seen where neither tiles nor globe were drawn
  else {
    if ( o.x < o.y && o.y > 0.0 ) {
      if ( h0 < 40000.0 ) { float hz = - acos( clamp( A_R / ( A_R + h0 ), 0.0, 1.0 ) ), el = asin( clamp( rd.y, - 1.0, 1.0 ) ), az = atan( rd.z, rd.x ) - uAz.x; az = mod( az + A_PI, 2.0 * A_PI ) - A_PI;
        vec2 u = vec2( 0.5 + 0.5 * sign( az ) * sqrt( abs( az ) / A_PI ), sqrt( clamp( ( el - hz ) / ( A_PI * 0.5 - hz ), 0.0, 1.0 ) ) ); L = texture2D( tSky, ( u * vec2( 255.0, 143.0 ) + 0.5 ) / vec2( 256.0, 144.0 ) ).rgb; T = aTrans( h0, rd.y ); }
      else L = aScatter( h0, rd, max( o.x, 0.0 ), o.y, 0.0, 26, T ); }
    // sun with limb darkening; moon at full phase, its maria painted by noise
    float s = length( rd - uASun.xyz ) / 0.00465, m = length( rd - uAMoon.xyz ) / 0.0052, px = uStar.x / 0.0047; vec3 b = vec3( 0.0 );
    if ( s < 2.0 ) { float w = 1.0 - smoothstep( 1.0 - px, 1.0 + px, s ), v = sqrt( max( 1.0 - s * s, 0.0 ) ); b += w * uASunE.rgb * 3200.0 * ( 0.4 + 0.6 * pow( vec3( v ), vec3( 0.45, 0.6, 0.8 ) ) ); }
    if ( m < 2.0 ) { float w = 1.0 - smoothstep( 1.0 - px, 1.0 + px, m ); vec3 k = ( rd - uAMoon.xyz ) / 0.0052; float t = vn( k * 1.7 + 4.0 ) * 0.6 + vn( k * 4.3 + 9.0 ) * 0.3 + vn( k * 11.0 ) * 0.1; b += w * vec3( 1.0, 0.95, 0.86 ) * uASunE.g * 0.052 * mix( 0.5, 1.12, smoothstep( 0.35, 0.62, t ) ); }
    else if ( uStar.y > 0.0 ) b += stars( rd ) * uStar.y;
    L += b * T; }
  gl_FragColor = vec4( min( L, vec3( 14000.0 ) ), 1.0 ); }`;
// The same sky for a phone near the ground by day: the table and the sun, no loops, no stars, no moon. A phone paints it a good deal faster (measured on an iPhone)
const SKYLOW = `${LIB}
varying vec3 vRay; uniform sampler2D tSky; uniform vec4 uAz, uStar;
void main() { vec3 rd = normalize( vRay ); float h0 = max( uACam.y, 0.5 ), hz = - acos( clamp( A_R / ( A_R + h0 ), 0.0, 1.0 ) ), el = asin( clamp( rd.y, - 1.0, 1.0 ) ), az = atan( rd.z, rd.x ) - uAz.x; az = mod( az + A_PI, 2.0 * A_PI ) - A_PI;
  vec2 u = vec2( 0.5 + 0.5 * sign( az ) * sqrt( abs( az ) / A_PI ), sqrt( clamp( ( el - hz ) / ( A_PI * 0.5 - hz ), 0.0, 1.0 ) ) ); vec3 L = texture2D( tSky, ( u * vec2( 255.0, 143.0 ) + 0.5 ) / vec2( 256.0, 144.0 ) ).rgb;
  float s = length( rd - uASun.xyz ) / 0.00465; if ( s < 2.0 && el > hz ) { float px = uStar.x / 0.0047, w = 1.0 - smoothstep( 1.0 - px, 1.0 + px, s ), v = sqrt( max( 1.0 - s * s, 0.0 ) ); L += w * uASunE.rgb * 3200.0 * ( 0.4 + 0.6 * pow( vec3( v ), vec3( 0.45, 0.6, 0.8 ) ) ) * aTrans( h0, rd.y ); }
  gl_FragColor = vec4( min( L, vec3( 14000.0 ) ), 1.0 ); }`;
const ENV = `${LIB}
varying vec3 vWorldDirection;
void main() { vec3 rd = normalize( vWorldDirection ), T; float mu = uASun.y; vec3 E = uASunE.rgb * ( aLight( 0.0, mu ) * max( mu, 0.0 ) * uASun.w + aSkyE( mu ) * mix( 0.3, 1.0, uASun.w ) ) + uAMoonE.rgb * ( 0.12 + max( uAMoon.y, 0.0 ) * 0.6 ) + uACam.w;
  vec3 sky = aScatter( 40.0, normalize( vec3( rd.x, max( rd.y, 0.004 ), rd.z ) ), 0.0, aShell( 40.0, max( rd.y, 0.004 ), A_TOP ).y, - 0.9, 16, T ); sky = mix( sky, uAOver.rgb * ( 0.75 + 0.5 * max( rd.y, 0.0 ) ), uAOver.w );
  vec3 gnd = vec3( 0.17, 0.145, 0.105 ) * E / A_PI; gl_FragColor = vec4( mix( gnd, sky, smoothstep( - 0.02, 0.015, rd.y ) ), 1.0 ); }`;
const WEATHER = { // cover, cloud base, thickness, ground-shadow strength, direct sun left, haze multiplier, wet, rain, cirrus, synoptic
  clear: [.235, 1250, 420, .45, 1, 1.6 /* a dry winter day over farmland: some 75 km of sight */, 0, 0, .8, .5], haze: [.12, 1300, 420, .3, .96, 5.5, 0, 0, .35, .4], monsoon: [1.5, 620, 2600, 0, .05, 1.5, 1, 1, 0, .9] };
export async function create(ctx) {
  const { renderer, scene, camera, env, bus } = ctx, u = k => A[k].value;
  const roots = (await Promise.all([[-1, -1], [0, -1], [-1, 0], [0, 0]].map(([i, j]) => blob(`public/tiles/7/${i}_${j}.webp`, { keep: true }).then(b => createImageBitmap(b)).then(t => [i, j, t], () => null)))).filter(Boolean);
  const bake = makeLuts(renderer), vol = makeNoise(renderer), globe = createPlanet(ctx, earthMap(roots), TERRAIN_GRADE); for (const r of roots) r[2].close();
  scene.fog = new THREE.Fog(0xffffff, 1, 2); scene.background = null; if (ctx.fallbackLight) scene.remove(ctx.fallbackLight); // turns the fog chunks on; the colour comes from the atmosphere
  const az = { value: new THREE.Vector4() }, viewRT = new THREE.WebGLRenderTarget(256, 144, { type: THREE.HalfFloatType, depthBuffer: false }), view = new Pass(VIEW, { ...A, uAz: az });
  const star = { value: new THREE.Vector4(.001, 0, 0, 0) }, cel = { value: new THREE.Matrix3() };
  const sky = new THREE.Mesh(fullscreenTriangle, new THREE.ShaderMaterial({ vertexShader: RAY_VERTEX, fragmentShader: 'precision highp float;\n' + SKY, depthWrite: false, toneMapped: false, uniforms: { ...A, tSky: { value: viewRT.texture }, uAz: az, uStar: star, uCel: cel } })); sky.frustumCulled = false; sky.renderOrder = 900; sky.name = 'sky'; scene.add(sky);
  const low = ctx.mobile && !ctx.query.has('fullsky') ? sky.clone() : null; if (low) { low.material = new THREE.ShaderMaterial({ vertexShader: RAY_VERTEX, fragmentShader: 'precision highp float;\n' + SKYLOW, depthWrite: false, toneMapped: false, uniforms: sky.material.uniforms }); low.name = 'sky low'; low.visible = false; scene.add(low); }
  const light = new KeyLight(ctx.quality.shadows); scene.add(light); bus.on('graphics', () => { light.shadow.resize(ctx.quality.shadows); shAge = 99; }); ctx.sun = light; const sh = light.shadow; sh.origin = ctx.origin; sh.camera.coordinateSystem = camera.coordinateSystem;
  const air = makeAir(renderer, camera), clouds = createClouds(ctx, vol), rain = createRain(ctx);
  // ---- environment map: one source cube, then one prefiltered level per frame, then swap
  const gen = new THREE.PMREMGenerator(renderer); gen._cubeSize = 128; const pm = [gen._allocateTarget(), gen._allocateTarget()], cube = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.ShaderMaterial({ vertexShader: 'varying vec3 vWorldDirection; void main() { vWorldDirection = position; gl_Position = projectionMatrix * viewMatrix * vec4( position, 1.0 ); }', fragmentShader: 'precision highp float;\n' + ENV, uniforms: { ...A }, side: THREE.BackSide, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending })), cubeScene = new THREE.Scene(); cubeScene.add(cube);
  let front = 0, stage = -1, envKey = null; const levels = pm[0].texture.mipmaps.length - 1;
  function envStep(all) {
    do { const src = gen._getSourceTarget(false);
      if (stage === 0) { const cc = new THREE.CubeCamera(.1, 10, src); cc.update(renderer, cubeScene); }
      else { const lod = stage - 1, tgt = pm[front ^ 1]; // the generator's own filters, one level at a time
        if (!gen._ggxMaterial) gen._applyPMREM(tgt); const rough = THREE.PMREMGenerator.lodToRoughness(lod, levels), g = gen._ggxMaterial.uniforms, q = gen._integrationMaterial.uniforms; g.envMap.value = q.envMap.value = src.texture; q.sourceLod.value = Math.log2(128 / 16);
        if (lod > levels - 3) { q.roughness.value = rough; gen._renderCube(tgt, lod, gen._integrationMaterial); } else { g.roughness.value = rough; g.lodBias.value = rough > 0 ? 7 + .5 * Math.log2(6 / (256 * rough ** 4)) + .5 : 0; gen._renderCube(tgt, lod, gen._ggxMaterial); }
        if (lod === levels) { front ^= 1; scene.environment = pm[front].texture; stage = -1; return; } }
      stage++; } while (all);
  }
  // ---- state
  const S0 = WEATHER[env.weather] || WEATHER.clear, w = [...S0], sun = env.sunDir, moon = new THREE.Vector3(), key = new THREE.Vector3(), mie = { s: [0, 0, 0], a: [0, 0, 0], h: 1200 }, strip = new Uint16Array(128 * 4), skyE = Array.from({ length: 128 }, () => [0, 0, 0]);
  const E0 = [4.05, 4.0, 4.12], ME = [.0135, .0165, .0225]; let bakedHaze = -1, instant = true, envUse = 1; env.fog ??= 1; env.haze = 1; let glow = null, scan = 0;
  bus.on('hour', h => { if (h !== undefined) env.hour = h; }); let lastHour = env.hour; bus.on('weather', k => { if (WEATHER[k]) env.weather = k; if (ctx.paused || ctx.query.has('shot')) instant = true; }); for (const k of ['ready', 'mod', 'station']) bus.on(k, () => { glow = null; });
  const skyAt = mu => { const f = (.5 + .5 * Math.sign(mu) * Math.sqrt(abs(mu))) * 127, i = min(126, f | 0), t = f - i; return skyE[i].map((v, k) => lerp(v, skyE[i + 1][k], t)); };
  function setHaze(h) { bakedHaze = h; const b = 3.1e-5 * h; mie.h = lerp(1300, 1050, ss(1, 6, h)); mie.s = [b * .97, b, b * 1.06]; mie.a = [b * .05, b * .085, b * .17]; u('uAMie').set(...mie.s, mie.h); u('uAMieA').set(...mie.a, .77);
    bake(); renderer.readRenderTargetPixels(bakeTarget, 66, 70, 128, 1, strip); for (let i = 0; i < 128; i++) for (let k = 0; k < 3; k++) skyE[i][k] = THREE.DataUtils.fromHalfFloat(strip[i * 4 + k]); }
  const bakeTarget = (await import('./atmo_glsl.js')).atlasRT, m3 = new THREE.Matrix3(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), m4 = new THREE.Matrix4();
  // plain lines (wires, fences) have no lighting of their own: dim them with the ground, or they shine at night. Opt out with userData.unlit
  const wires = new Map();
  function glowList() { glow = []; const add = new Set(); scene.traverse(o => { for (const m of [].concat(o.material || [])) { if (m.isLineBasicMaterial && !m.userData.unlit && m.blending === THREE.NormalBlending && !wires.has(m)) wires.set(m, m.color.clone()); if (m.blending === THREE.AdditiveBlending && !m.isShaderMaterial && !m.defines?.ATMO_ADDITIVE) { (m.defines ||= {}).ATMO_ADDITIVE = ''; m.needsUpdate = true; } } }); for (const k in ctx.mats) if (ctx.mats[k].userData.glow) add.add(ctx.mats[k]); glow = [...add]; }
  const drawn = { x: 0, y: 0, z: 0, h: 1, ox: NaN, oz: NaN, d: new THREE.Vector3() }; let shAge = 99;
  function update(dt) {
    const tgt = WEATHER[env.weather] || WEATHER.clear, k = instant ? 1 : 1 - exp(-dt * .9); for (let i = 0; i < w.length; i++) w[i] += (tgt[i] - w[i]) * k; if (instant || abs(env.hour - lastHour) > .2) clouds.reset(); instant = false; lastHour = env.hour;
    const alt = max(.5, camera.position.y), H = ephemeris(env.hour, sun, moon), night = env.night = 1 - ss(-.105, .035, sun.y), orbit = ss(3e4, 1.5e5, alt);
    const haze = w[5] * env.fog * env.haze; if (abs(haze - bakedHaze) > max(.02, bakedHaze * .03) || bakedHaze < 0) setHaze(haze);
    uniforms.uWet.value = w[6]; env.wet = w[6]; env.rain = w[7];
    // the moon takes over as key light once the sun has gone; from orbit the lit side is still in view, so later
    const useMoon = sun.y < lerp(-.12, -.62, orbit) ? 1 : 0; key.copy(useMoon ? moon : sun); const mE = ss(-.02, -.2, sun.y) * lerp(1, 12, ss(8, 11.3, log(alt))); // from orbit the moonlight is pushed until land parts from sea
    u('uASun').set(sun.x, sun.y, sun.z, w[4]); u('uASunE').set(...E0, 1); u('uAMoon').set(moon.x, moon.y, moon.z, useMoon); u('uAMoonE').set(ME[0] * mE, ME[1] * mE, ME[2] * mE, 0);
    u('uACam').set(camera.position.x + ctx.origin.x, alt, camera.position.z + ctx.origin.z, 0.0045 * night * (1 - orbit)); u('uACloud').set(w[0], w[1], w[2], w[3]); clouds.syn.set(w[9], w[8], 0, 0); { const c = ctx.director?.cur, on = ctx.director?.mode === 'orbit' ? ss(600, 1100, alt) * (1 - ss(12e3, 25e3, alt)) : 0; if (c) u('uAFocus').set(c.x, c.z, 1800 + c.d * .45, on); }
    // ground illumination drives the light colour that other modules read, and the exposure
    const T = transmittance(30, sun.y, mie), sk = skyAt(sun.y), mu = max(sun.y, 0), G = E0.map((e, i) => e * (T[i] * mu * w[4] + sk[i] * lerp(.3, 1, w[4]))); env.ground = G; env.sunColor.setRGB(...E0.map((e, i) => useMoon ? ME[i] * mE : e * T[i] * w[4]));
    const ov = ss(.9, 1.35, w[0]); u('uAOver').set(...sk.map((s, i) => (E0[i] * (s * .32 + T[i] * mu * .085) + ME[i] * mE * .2 + .006 * night * [1.15, .85, .6][i]) / PI * 1.5), ov);
    env.light = (G[0] * .25 + G[1] * .65 + G[2] * .1) * lerp(1, 2.9, ov) + ME[1] * mE * (.1 + max(moon.y, 0) * .8) + .002 * night; env.sunVisible = w[4];
    light.color.setRGB(...(useMoon ? ME.map(v => v * mE) : E0)); light.aim(key);
    // shadow focus: what the director looks at, or the train ahead of a riding camera
    const D = ctx.director, f = sh.focus; if (D && D.mode === 'orbit') { f.x = D.cur.x; f.y = D.cur.y; f.z = D.cur.z; const d = D.cur.d; sh.half[0] = min(2500, max(45, d * 1.15)); sh.half[1] = min(6500, sh.half[0] * 6.5); } else if (D?.f) { f.x = D.f.x; f.y = D.f.y; f.z = D.f.z; sh.half[0] = D.mode === 'chase' || D.mode === 'drone' ? min(400, max(70, D.cur.d * 1.5)) : ctx.quality.reach[0]; sh.half[1] = ctx.quality.reach[1]; }
    const reach = D?.mode === 'orbit' ? D.cur.d : 100; sh.intensity = (1 - ss(5e3, 13e3, reach)) * ss(.004, .03, key.y); { // static casters: the maps are redrawn every third frame, every frame while riding, and at once after a re-base or a change of light
      const every = D && D.mode !== 'orbit' ? 1 : ctx.train?.run && reach < 600 ? 2 : 3, moved = hypot(f.x - drawn.x, f.y - drawn.y, f.z - drawn.z) > sh.half[0] * .15 || abs(sh.half[0] / drawn.h - 1) > .12;
      sh.autoUpdate = false; if (sh.intensity > 0 && (++shAge >= every || moved || drawn.ox !== ctx.origin.x || drawn.oz !== ctx.origin.z || drawn.d.distanceToSquared(key) > 1e-7)) { sh.needsUpdate = true; shAge = 0; drawn.d.copy(key); Object.assign(drawn, { x: f.x, y: f.y, z: f.z, h: sh.half[0], ox: ctx.origin.x, oz: ctx.origin.z }); } } sh.bias = -.00004;
    // stars turn about the celestial pole; pixel size keeps them sharp at any field of view
    q1.setFromAxisAngle(X, -(PI / 2 - 21.1 * PI / 180)); q2.setFromAxisAngle(Y, H); m4.makeRotationFromQuaternion(q2.multiply(q1)); cel.value.setFromMatrix4(m4);
    const px = 2 * Math.tan(camera.fov * PI / 360) / (ctx.renderSize?.y || innerHeight); star.value.set(px * .95, lerp(.055 * ss(-.08, -.28, sun.y) * lerp(1, .25, ss(.3, 1.2, w[0])), .27, orbit), 0, 0);
    if (low) { low.visible = alt < 3e4 && star.value.y === 0 && moon.y < -.02; sky.visible = !low.visible; }
    az.value.x = Math.atan2(sun.z, sun.x); const time = ctx.time || ((k, f) => f()); if (alt < 41000) time('skylut', () => view.render(renderer, viewRT)); u('uARes').set(1 / (ctx.renderSize?.x || renderer.domElement.width), 1 / (ctx.renderSize?.y || renderer.domElement.height), 0, 0); time('air', air); time('clouds', () => clouds.render(ctx.quality.clouds, ctx.quality.steps)); globe.update(); rain.update(dt, w[7], sun, G);
    // environment map follows the light; above the air it is lit by a fixed high sun and scaled per fragment instead
    const eu = u('uAEnv'), ref = orbit > .5 ? .55 : sun.y, ek = [ref, orbit > .5 ? 0 : Math.atan2(sun.z, sun.x), w[4], bakedHaze]; eu.y = w[6];
    if (stage < 0 && (!envKey || abs(ek[0] - envKey[0]) > .004 * (1 + 20 * max(0, ref)) || abs(ek[1] - envKey[1]) > .02 || abs(ek[2] - envKey[2]) > .02 || abs(ek[3] / envKey[3] - 1) > .1)) { stage = 0; const first = !envKey || ctx.paused; envKey = ek; envLit = ref; if (first) { withRef(ref, () => envStep(true)); eu.x = ref; } }
    else if (stage >= 0) { withRef(envLit, () => envStep(false)); if (stage < 0) eu.x = envLit; }
    if (!glow || ++scan % 240 === 0) glowList(); for (const m of glow) m.emissiveIntensity = lerp(.25, 2.6, night) * (m.userData.glowGain || 1); const dimK = min(1.2, env.light / 2.6); for (const [m, c] of wires) m.color.copy(c).multiplyScalar(dimK);
    renderer.setRenderTarget(null);
  }
  ctx.restore.push(() => { vol.draw(); bakedHaze = -1; envKey = null; stage = -1; shAge = 99; clouds.reset(); }); // the next update bakes the tables and the environment again
  let envLit = 0; const keep = new THREE.Vector4(); function withRef(ref, f) { const s = u('uASun'); keep.copy(s); if (abs(ref - s.y) > 1e-4) { const h = hypot(s.x, s.z) || 1, c = Math.sqrt(1 - ref * ref); s.set(s.x / h * c, ref, s.z / h * c, s.w); } f(); s.copy(keep); }
  return { update, light, clouds, skyAt, dispose() { scene.remove(sky, light, clouds.mesh); } };
}
