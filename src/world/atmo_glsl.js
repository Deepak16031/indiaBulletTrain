// Atmosphere shared by every material: one GLSL library, its uniforms, and the shader-chunk patches that apply it.
// Imported by main.js before any material compiles. sky.js fills the values.
import * as THREE from 'three';
import { uniforms, R_EARTH } from '../core/patch.js';
export const A_TOP = 90000;
// ShaderLib uniforms are cloned per material. These clone to themselves, so every material reads the same live value.
const live = v => { v.clone = () => v; return v; }, V = (...a) => ({ value: live(new THREE.Vector4(...a)) });
const rt = (w, h, o) => { const t = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, ...o }); t.texture.isRenderTargetTexture = false; live(t.texture); return t; };
// Atlas: transmittance 256x64 at (0,0), multiple scattering 64x32 at (0,66), ground irradiance strip 128x8 at (66,66)
export const atlasRT = rt(256, 100), cloudRT = rt(1024, 1024, { type: THREE.UnsignedByteType, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 8 });
// Aerial perspective of the current view: 96x54 rays by 32 distances, laid out 8x4. [0] = scattered light, [1] = transmittance
export const FROX = { w: 96, h: 54, cols: 8, rows: 4 }, froxelRT = rt(FROX.w * FROX.cols, FROX.h * FROX.rows, { count: 2 }); froxelRT.textures.forEach(t => { t.isRenderTargetTexture = false; live(t); });
export const A = {
  uASun: V(.3, .5, .2, 1),        // direction to the sun, w = direct sunlight left below the cloud deck
  uASunE: V(4, 4, 4, 0),          // irradiance above the atmosphere, w = 1 once the sky module runs
  uAMoon: V(0, 1, 0, 0), uAMoonE: V(0, 0, 0, 0), // moon direction and irradiance; uAMoon.w = 1 while the moon is the shadow-casting light
  uAMie: V(4e-5, 4e-5, 4e-5, 1200), uAMieA: V(4e-6, 5e-6, 7e-6, .78), // aerosol scattering + scale height, absorption + phase g
  uACam: V(0, 1000, 0, 0),        // camera: abs x, altitude, abs z; w = night glow of the air
  uACloud: V(.3, 1100, 700, 0),   // cover, base, thickness, shadow strength
  uAFocus: V(0, 0, 1, 0),         // no cumulus over this spot while the camera looks at it from above: x, z, radius, strength
  uAOver: V(0, 0, 0, 0),          // radiance of an overcast deck seen from below, w = how closed it is
  uAEnv: V(.5, 0, 0, 0),          // x = cosine of the sun the environment map was lit with, y = wetness
  uARes: V(1 / 1600, 1 / 900, 0, 0), // 1 / size of the target being drawn, so that fragments find their ray in the aerial table
  tAtmo: { value: atlasRT.texture }, tAirL: { value: froxelRT.textures[0] }, tAirT: { value: froxelRT.textures[1] }, tCloud: { value: cloudRT.texture },
};
Object.assign(uniforms, A);
export const LIB = /* glsl */`
#ifndef A_LIB
#define A_LIB
#define A_R ${R_EARTH}.0
#define A_TOP ${A_TOP}.0
#define A_PI 3.14159265359
#ifndef A_STEPS
#define A_STEPS 9
#endif
uniform sampler2D tAtmo, tCloud, tAirL, tAirT;
uniform vec4 uASun, uASunE, uAMoon, uAMoonE, uAMie, uAMieA, uACam, uACloud, uAEnv, uARes, uAOver, uAFocus;
// Coefficients at the effective wavelengths of the sRGB primaries (615, 545, 455 nm). The usual 680/550/440 set turns twilight purple.
const vec3 A_RAY = vec3( 7.6e-6, 13.9e-6, 31.0e-6 ), A_OZ = vec3( 2.35e-6, 1.75e-6, 0.17e-6 );
// Altitude after t metres along a ray, written so that 32-bit floats keep centimetres near the ground
float aAlt( float h0, float mu, float t ) { float q = h0 * ( 2.0 * A_R + h0 ) + t * ( t + 2.0 * ( A_R + h0 ) * mu ); return q / ( A_R + sqrt( max( A_R * A_R + q, 0.0 ) ) ); }
float aAltAt( vec3 p ) { float h0 = uACam.y, q = h0 * ( 2.0 * A_R + h0 ) + dot( p, p ) + 2.0 * ( A_R + h0 ) * p.y; return q / ( A_R + sqrt( max( A_R * A_R + q, 0.0 ) ) ); }
// Both distances at which a ray crosses the sphere of altitude hs; y < 0 or x > y means it misses
vec2 aShell( float h0, float mu, float hs ) { float b = ( A_R + h0 ) * mu, c = ( h0 - hs ) * ( 2.0 * A_R + h0 + hs ), d = b * b - c; if ( d < 0.0 ) return vec2( 1.0, - 1.0 ); d = sqrt( d ); float q = b > 0.0 ? - b - d : - b + d; float o = q == 0.0 ? 0.0 : c / q; return vec2( min( q, o ), max( q, o ) ); }
float aSq( float x ) { return 0.5 + 0.5 * sign( x ) * sqrt( abs( x ) ); }
vec2 aTransUV( float h, float mu ) { h = clamp( h, 0.0, A_TOP ); float r = A_R + h, H = sqrt( A_TOP * ( 2.0 * A_R + A_TOP ) ), rho = sqrt( h * ( 2.0 * A_R + h ) );
  float d = - r * mu + sqrt( max( r * r * mu * mu - ( h - A_TOP ) * ( 2.0 * A_R + h + A_TOP ), 0.0 ) ), a = A_TOP - h, b = rho + H; return vec2( clamp( ( d - a ) / ( b - a ), 0.0, 1.0 ), rho / H ); }
vec3 aTrans( float h, float mu ) { if ( h > A_TOP ) return vec3( 1.0 ); vec2 u = aTransUV( h, mu ); return texture2D( tAtmo, ( u * vec2( 255.0, 63.0 ) + 0.5 ) / vec2( 256.0, 100.0 ) ).rgb; }
// Sunlight reaching altitude h, with the soft edge of the Earth's own shadow
vec3 aLight( float h, float mu ) { h = max( h, 0.0 ); float m = - sqrt( h * ( 2.0 * A_R + h ) ) / ( A_R + h ); return aTrans( h, max( mu, m + 0.0002 ) ) * smoothstep( m - 0.006, m + 0.0045, mu ); }
vec3 aMulti( float h, float mu ) { return texture2D( tAtmo, ( vec2( aSq( mu ), clamp( h / A_TOP, 0.0, 1.0 ) ) * vec2( 63.0, 31.0 ) + vec2( 0.5, 66.5 ) ) / vec2( 256.0, 100.0 ) ).rgb; }
vec3 aSkyE( float mu ) { return texture2D( tAtmo, vec2( aSq( mu ) * 127.0 + 66.5, 70.0 ) / vec2( 256.0, 100.0 ) ).rgb; } // sky irradiance on level ground per unit sun
float aPhaseR( float c ) { return 0.0596831 * ( 1.0 + c * c ); }
float aHG( float c, float g ) { float g2 = g * g; return 0.0795775 * ( 1.0 - g2 ) / pow( max( 1.0 + g2 - 2.0 * g * c, 1e-4 ), 1.5 ); }
float aPhaseM( float c ) { return mix( aHG( c, uAMieA.w ), aHG( c, 0.35 ), 0.35 ); }
// Light scattered into a ray between t0 and t1, and what is left of the light behind it. b > 0 packs samples to the far end.
vec3 aScatter( float h0, vec3 rd, float t0, float t1, float b, int N, out vec3 T ) {
  float cs = dot( rd, uASun.xyz ), pR = aPhaseR( cs ), pM = aPhaseM( cs ), a0 = 0.0, len = max( t1 - t0, 0.0 ); vec3 L = vec3( 0.0 ); T = vec3( 1.0 );
  float cm = dot( rd, uAMoon.xyz ), qR = aPhaseR( cm ), qM = aPhaseM( cm ); bool moon = uAMoonE.g > 0.0;
  for ( int i = 0; i < N; i ++ ) {
    float s = float( i + 1 ) / float( N ), e = 1.0 - s, a1 = b > 0.0 ? mix( s, 1.0 - e * e * e, b ) : mix( s, s * s, - b ), dt = ( a1 - a0 ) * len, t = t0 + ( a0 + a1 ) * 0.5 * len; a0 = a1;
    float h = max( aAlt( h0, rd.y, t ), 0.0 ), dR = exp( - h / 8000.0 ), dM = exp( - h / uAMie.w ), oz = max( 0.0, 1.0 - abs( h - 25000.0 ) / 15000.0 );
    vec3 sR = A_RAY * dR, sM = uAMie.rgb * dM, sT = sR + sM + uAMieA.rgb * dM + A_OZ * oz, up = ( rd * t + vec3( 0.0, A_R + h0, 0.0 ) ) / ( A_R + h ); float mu = dot( up, uASun.xyz );
    float deck = mix( uASun.w, 1.0, smoothstep( uACloud.y, uACloud.y + uACloud.z, h ) );
    vec3 S = uASunE.rgb * deck * ( aLight( h, mu ) * ( sR * pR + sM * pM ) + aMulti( h, mu ) * ( sR + sM ) );
    if ( moon ) { float mm = dot( up, uAMoon.xyz ); S += uAMoonE.rgb * deck * ( aLight( h, mm ) * ( sR * qR + sM * qM ) + aMulti( h, mm ) * ( sR + sM ) ); }
    S += uACam.w * vec3( 1.0, 0.72, 0.5 ) * ( sM + sR * 0.4 ) + uAOver.rgb * uAOver.w * ( 1.0 - smoothstep( uACloud.y, uACloud.y + uACloud.z, h ) ) * ( sM + sR );
    vec3 k = exp( - sT * dt ); L += T * ( S - S * k ) / max( sT, vec3( 1e-12 ) ); T *= k;
  }
  return L;
}
// Aerial perspective for a point given relative to the camera, in world axes
vec3 aAerial( vec3 p, out vec3 T ) {
  float d = length( p ); vec3 rd = p / max( d, 1e-3 ); float h0 = max( uACam.y, 0.5 ), t0 = 0.0; T = vec3( 1.0 );
  if ( h0 > A_TOP ) { vec2 s = aShell( h0, rd.y, A_TOP ); if ( s.y < 0.0 ) return vec3( 0.0 ); t0 = min( max( s.x, 0.0 ), d ); }
  float h1 = max( aAltAt( p ), 0.0 ); return aScatter( h0, rd, t0, d, clamp( ( min( h0, A_TOP ) - h1 ) / 9000.0, - 0.8, 1.0 ), A_STEPS, T );
}
// The aerial table: distance to slice, and back. High up the slices crowd towards the ground, low down towards the camera.
const float A_HIGH = 8000.0;
vec2 aSpan( float h0, float mu ) { // start and end of the sliced part of a ray; continuous across the horizon
  float hz = sqrt( h0 * ( 2.0 * A_R + h0 ) ), dip = hz / ( A_R + h0 ), t1 = mu < - dip ? aShell( h0, mu, 0.0 ).x : max( - ( A_R + h0 ) * mu, 0.0 );
  if ( h0 >= A_HIGH ) return vec2( h0 > A_TOP ? max( aShell( h0, min( mu, - 1e-4 ), A_TOP ).x, 0.0 ) : 0.0, max( t1, hz * 0.2 * step( - dip, mu ) ) );
  float D = hz + 250e3; return vec2( 0.0, mu < - dip ? min( D, t1 * 1.15 + 2000.0 + D * exp( ( mu + dip ) * 34.0 ) ) : D ); }
vec3 aAir( vec2 uv, vec3 p, out vec3 T ) { float d = length( p ), h0 = max( uACam.y, 0.5 ); vec2 s = aSpan( h0, p.y / max( d, 1e-3 ) ); float x = clamp( ( d - s.x ) / max( s.y - s.x, 1.0 ), 0.0, 1.0 ), w = ( h0 >= A_HIGH ? 1.0 - pow( 1.0 - x, 0.3333333 ) : sqrt( x ) ) * 32.0 - 1.0;
  float lo = max( floor( w ), 0.0 ), hi = min( lo + 1.0, 31.0 ), f = clamp( w - lo, 0.0, 1.0 ), g = clamp( w + 1.0, 0.0, 1.0 ); vec2 c = clamp( uv, 0.0, 1.0 ) * vec2( ${FROX.w - 1}.0, ${FROX.h - 1}.0 ) + 0.5, z = 1.0 / vec2( ${FROX.w * FROX.cols}.0, ${FROX.h * FROX.rows}.0 ), k = vec2( ${FROX.w}.0, ${FROX.h}.0 );
  vec2 a = ( c + k * vec2( mod( lo, ${FROX.cols}.0 ), floor( lo / ${FROX.cols}.0 ) ) ) * z, b = ( c + k * vec2( mod( hi, ${FROX.cols}.0 ), floor( hi / ${FROX.cols}.0 ) ) ) * z;
  T = mix( vec3( 1.0 ), mix( textureLod( tAirT, a, 0.0 ).rgb, textureLod( tAirT, b, 0.0 ).rgb, f ), g ); // a photographer's haze filter: from the air, clear downward views lose part of their veil; long hazy paths and the limb keep it
  return mix( textureLod( tAirL, a, 0.0 ).rgb, textureLod( tAirL, b, 0.0 ).rgb, f ) * g * ( 1.0 - 0.7 * smoothstep( 1500.0, 16000.0, h0 ) * T.g ); }
vec3 aUpAt( vec3 p ) { return normalize( vec3( p.x, A_R + uACam.y + p.y, p.z ) ); }
// Rotation that takes the flat-map up (yV) to the local up n
vec3 aBend( vec3 v, vec3 yV, vec3 n ) { vec3 a = cross( yV, n ); float c = dot( yV, n ); return v * c + cross( a, v ) + a * dot( a, v ) / ( 1.0 + c ); }
// Footprint of the cumulus layer over the map: > 0 inside a cloud. The volumetric pass, the far shell and the ground shadows share it.
float aCover( float c, float m, float cover ) { if ( cover > 1.0 ) return 0.1 + 0.75 * smoothstep( 0.3, 0.72, m ) + 0.25 * c; return c - 1.0 + cover * smoothstep( 0.36, 0.74, m ) * 1.7; }
float aBody( vec2 u, float c ) { return c - 0.7 * uAFocus.w * ( 1.0 - smoothstep( 0.45, 1.0, length( u * 32768.0 - uAFocus.xy ) / uAFocus.z ) ) - 0.42 * ( 1.0 - smoothstep( 0.30, 0.62, textureLod( tCloud, u, 4.5 ).r ) ); } // only wide humps grow into clouds: no crumbs
float aCumulus( vec2 q, float cover ) { return aCover( aBody( q / 32768.0, texture2D( tCloud, q / 32768.0 ).r ), texture2D( tCloud, q.yx / 262144.0 + 0.37 ).g, cover ); }
float aCumulusLod( vec2 q, float cover, float l ) { return aCover( aBody( q / 32768.0, textureLod( tCloud, q / 32768.0, l ).r ), textureLod( tCloud, q.yx / 262144.0 + 0.37, 0.0 ).g, cover ); } // inside loops, where derivatives are undefined
float aCloudShade( vec2 q, float h, vec3 l ) { if ( uACloud.w <= 0.0 || h > uACloud.y ) return 1.0; vec2 o = q + l.xz * ( uACloud.y - h ) / max( l.y, 0.12 ); return 1.0 - uACloud.w * smoothstep( 0.0, 0.22, aCumulus( o, uACloud.x ) ); }
#endif`;
// ---- chunk patches
const C = THREE.ShaderChunk, rep = (k, a, b) => { if (!C[k].includes(a)) console.error('atmo patch', k, a); C[k] = C[k].replace(a, b); };
C.fog_pars_vertex += '\n#ifdef USE_FOG\nvarying vec3 vAPos;\n#endif\n';
C.fog_vertex += '\n#ifdef USE_FOG\nvAPos = ( vec4( mvPosition.xyz, 0.0 ) * viewMatrix ).xyz;\n#endif\n'; // relative to the camera, in world axes, after curvature
C.fog_pars_fragment = '#ifdef USE_FOG\nuniform vec3 fogColor; uniform float fogNear, fogFar; varying float vFogDepth; varying vec3 vAPos;\n' + LIB + '\n#endif\n';
// Runs before tone mapping when that chunk is present, otherwise at the fog chunk; never twice. Additive materials define ATMO_ADDITIVE.
const AERIAL = `#if defined( USE_FOG ) && ! defined( A_DONE )
#define A_DONE
{ vec3 aT, aL = aAir( gl_FragCoord.xy * uARes.xy, vAPos, aT ); gl_FragColor.rgb = min( gl_FragColor.rgb, vec3( 40.0 ) );
  #ifdef ATMO_ADDITIVE
    gl_FragColor.rgb *= aT;
  #else
    gl_FragColor.rgb = gl_FragColor.rgb * aT + aL;
  #endif
}
#endif
`;
C.tonemapping_fragment = AERIAL + C.tonemapping_fragment; C.fog_fragment = AERIAL;
// Sun and sky light at the fragment: local vertical, extinction through the air, cloud shadow
rep('lights_fragment_begin', 'vec3 geometryNormal = normal;', `vec3 geometryNormal = normal;
#ifdef A_LIB
  vec3 aW = ( vec4( - vViewPosition, 0.0 ) * viewMatrix ).xyz, aUp = aUpAt( aW ); float aH = aAltAt( aW ), aFar = dot( aW, aW );
  if ( aFar > 4e8 ) geometryNormal = aBend( normal, ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz, ( viewMatrix * vec4( aUp, 0.0 ) ).xyz );
#endif`);
rep('lights_fragment_begin', 'getSunLightInfo( sunLight, directLight );', `getSunLightInfo( sunLight, directLight );
    #ifdef A_LIB
    { vec3 aK = mix( uASun.xyz, uAMoon.xyz, uAMoon.w ); directLight.color *= aLight( aH, dot( aK, aUp ) ) * uASun.w * aCloudShade( uACam.xz + aW.xz, aH, aK ); }
    #endif`);
C.lights_fragment_maps += `
#if defined( A_LIB ) && defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
  if ( aFar > 1e9 ) { vec3 aK = ( aSkyE( dot( uASun.xyz, aUp ) ) * uASunE.rgb + uAMoonE.rgb * 0.12 ) / ( aSkyE( uAEnv.x ) * uASunE.rgb + uAMoonE.rgb * 0.12 ); iblIrradiance *= aK; radiance *= aK; }
#endif`;
// Rain-wet surfaces: darker, glossier where they face up
C.lights_physical_fragment = `#ifdef A_LIB
if ( uAEnv.y > 0.0 ) { float aU = uAEnv.y * smoothstep( 0.2, 0.9, dot( normal, ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz ) ); diffuseColor.rgb *= 1.0 - aU * 0.42; roughnessFactor = mix( roughnessFactor, min( roughnessFactor, 0.28 ), aU * 0.8 ); }
#endif
` + C.lights_physical_fragment;
// Cascades are chosen by position, tightest first, instead of by view depth: they are centred on what the camera looks at
{ const a = C.shadowmap_pars_fragment.indexOf('vec4 shadowWorldPosition = vec4( vSunShadowWorldPosition'), b = C.shadowmap_pars_fragment.indexOf('return shadow;', a);
  C.shadowmap_pars_fragment = C.shadowmap_pars_fragment.slice(0, a) + `
			vec4 p = vec4( vSunShadowWorldPosition.xyz, 1.0 ); int o = shadowIndex * SUN_LIGHT_CASCADES; vec3 n = vSunShadowWorldNormal * sunLightShadow.shadowNormalBias; float shadow = 1.0; if ( sunLightShadow.shadowIntensity <= 0.0 ) return shadow;
			float left = 1.0; // tight cascade first; the wide one is sampled only where the tight one fades out
			for ( int i = 0; i < SUN_LIGHT_CASCADES; i ++ ) { vec4 q = sunShadowCascade[ o + i ]; vec4 lp = sunShadowMatrix[ o + i ] * p; vec2 e = abs( lp.xy - q.xy ) * vec2( 4.0, 2.0 ); float w = 1.0 - smoothstep( 0.86, 0.98, max( max( e.x, e.y ), abs( lp.z * 2.0 - 1.0 ) ) ); // in depth too: with a low sun, far ground lies behind the box
				if ( w > 0.0 ) { float s = getShadow( shadowMap, sunLightShadow.shadowMapSize, sunLightShadow.shadowIntensity, sunLightShadow.shadowBias, sunLightShadow.shadowRadius, sunShadowMatrix[ o + i ] * vec4( p.xyz + n * q.w, 1.0 ) ); shadow -= left * w * ( 1.0 - s ); left *= 1.0 - w; if ( left <= 0.0 ) break; } }
			` + C.shadowmap_pars_fragment.slice(b); }
// UniformsLib was already merged into ShaderLib when three loaded, so both need the new entries
Object.assign(THREE.UniformsLib.fog, A); for (const k in THREE.ShaderLib) if (THREE.ShaderLib[k].uniforms.fogColor) Object.assign(THREE.ShaderLib[k].uniforms, A);
