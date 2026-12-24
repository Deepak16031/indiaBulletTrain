// One shader for the whole cab. Colour and finish come from a palette; the baked vertex colour holds light terms (assets/src/cockpit.py):
// r = crevices, g = share of sky seen through the windows, b = light from the ceiling lamps. Sun and reflections are traced through the window outlines.
import * as THREE from 'three';
// name: [colour, roughness, metalness, glow, grain]
export const LOOK = {
  shell: [0xd9d3c6, .62, 0, 0, .25], shell_dark: [0x575a5b, .7, 0, 0, .5], face: [0x5d6264, .6, 0, 0, .7], soft: [0x2b2d30, .78, 0, 0, 1], cowl: [0x1b1d1f, .93, 0, 0, 1], desk: [0xb9b2a3, .46, 0, 0, .45], trim: [0xef6510, .34, .05, 0, 0], gloss: [0x0b0d0f, .16, 0, 0, 0], rubber: [0x141517, .85, 0, 0, .3], fabric: [0x3a4048, .95, 0, 0, 1.6],
  steel: [0xc6c9cb, .24, 1, 0, 0], steel_dark: [0x5e6469, .42, .8, 0, 0], gold: [0xd9a441, .28, 1, 0, 0], smoke: [0x101417, .2, 0, 0, 0], key: [0x3a3e42, .5, 0, 0, 0], key_light: [0xcfcabd, .5, 0, 0, 0], paper: [0xf2ead8, .8, 0, 0, 0], wood: [0x6b4226, .5, 0, 0, .4],
  lamp: [0xfff0d8, .5, 0, 1.6, 0], glow: [0xffb060, .5, 0, .55, 0], bar: [0xff8a1c, .4, 0, 1.2, 0], led_green: [0x35e07a, .4, 0, .9, 0], led_amber: [0xffab2e, .4, 0, .9, 0], led_red: [0xff4a36, .4, 0, .75, 0], led_white: [0xeaf4ff, .4, 0, .75, 0], led_blue: [0x4bb6ff, .4, 0, .8, 0], led_blink: [0xffb02e, .4, 0, 2.2, 0],
  horn_red: [0xc8201a, .22, 0, 0, 0], ext_red: [0xb9241c, .32, 0, 0, 0], lemon: [0xf2cf1d, .48, 0, 0, .8], chilli: [0x2f8a1f, .26, 0, 0, 0], stem: [0x5d7a2a, .7, 0, 0, 0], coal: [0x0e0e10, .55, 0, 0, 0], thread: [0xf1ede2, .8, 0, 0, 0],
  chai: [0xa9622c, .3, 0, 0, 0], chai_foam: [0xd9a56b, .7, 0, 0, 0], samosa: [0xc98a3b, .62, 0, .10, 2.2], ele: [0x8f9fb2, .55, 0, 0, .3], ele_pink: [0xe3a7a0, .6, 0, 0, 0], tusk: [0xf5efdf, .4, 0, 0, 0], navy: [0x1d2f57, .7, 0, 0, .4], cloth: [0xd8421f, .8, 0, 0, .8], ball: [0xa11a17, .3, 0, 0, .5], lens: [0x2b2140, .08, .3, 0, 0], marigold_o: [0xf26a08, .85, 0, 0, 0], marigold_y: [0xf7ae12, .85, 0, 0, 0],
};
export const WINDOW = /* glsl */`
float cabHole( float y, float t ) { float v = ( y - 2.845 ) / 0.425, a = pow( pow( abs( t / ( 0.76794 - 0.069813 * v ) ), 9.0 ) + pow( abs( v ), 9.0 ), 0.1111 ) - 1.0; v = ( y - 2.80 ) / 0.36; float b = pow( pow( abs( ( abs( t ) - 1.378810 + 0.02618 * v ) / 0.401426 ), 7.0 ) + pow( abs( v ), 7.0 ), 0.142857 ) - 1.0; return min( a, b ); }
// how freely light passes along d from p to the outside: 0..1, with an edge s wide
float cabThru( vec3 p, vec3 d, float s ) { p.z -= 8.48; float t = 1.0, k = 0.0; vec2 q; for ( int i = 0; i < 7; i ++ ) { k = clamp( p.y + d.y * t - 2.3, 0.0, 1.25 ); vec2 e = 1.0 / vec2( 1.40 - 0.17 * k, 2.15 - 1.10 * k ), a = p.xz * e, b = d.xz * e; float A = dot( b, b ) + 1e-5, B = dot( a, b ), C = min( dot( a, a ) - 1.0, -0.001 ); float u = ( - B + sqrt( B * B - A * C ) ) / A; t = i == 0 ? u : mix( t, u, 0.62 ); q = a + b * t; }
  float y = p.y + d.y * t; if ( y > 3.4 || y < 2.3 || abs( dot( q, q ) - 1.0 ) > 0.12 ) return 0.0; return 1.0 - smoothstep( - s, s, cabHole( y, atan( q.x, q.y ) ) ); }
`;
export const U = { uCabInv: { value: new THREE.Matrix4() }, uSunCab: { value: new THREE.Vector3(0, 1, 0) }, uCabSky: { value: 1 }, uLamp: { value: new THREE.Color(0, 0, 0) }, uTun: { value: new THREE.Color(0, 0, 0) }, uBounce: { value: new THREE.Color(0, 0, 0) }, uScr: { value: new THREE.Color(0, 0, 0) }, uLed: { value: 1 }, uPic: { value: 1 }, uBlink: { value: 1 }, uGlint: { value: 1 } };
const PV = /* glsl */`
uniform mat4 uCabInv; varying vec3 vCab, vCabN, vBake; `, PF = /* glsl */`
varying vec3 vCab, vCabN, vBake; uniform vec3 uSunCab, uLamp, uTun, uBounce, uScr; uniform float uCabSky, uLed, uPic, uGlint; uniform mat4 uCabInv; uniform sampler2D tGrain;${WINDOW}`;
const LIGHT = /* glsl */`
{ // the sun comes in through the glass only, and the hood shades the desk behind it
  float cS = uCabSky; if ( cS > 0.0 && dot( vCabN, uSunCab ) > 0.0 ) { cS *= cabThru( vCab, uSunCab, 0.012 ); vec2 hA = ( vCab.xz - vec2( 0.0, 8.73 ) ) / vec2( 0.888, 0.935 ), hB = uSunCab.xz / vec2( 0.888, 0.935 ); float hC = dot( hA, hA ) - 1.0; if ( hC < 0.0 && vCab.y < 2.50 ) { float a = dot( hB, hB ) + 1e-5, b = dot( hA, hB ), t = ( - b + sqrt( b * b - a * hC ) ) / a; cS *= smoothstep( -0.006, 0.006, vCab.y + uSunCab.y * t - 2.504 ); } } else cS = 0.0;
  reflectedLight.directDiffuse *= cS; reflectedLight.directSpecular *= cS;
}`;
const AMBIENT = /* glsl */`
{ mat3 cR = mat3( uCabInv ); vec3 cD = normalize( vCab - ( uCabInv * vec4( cameraPosition, 1.0 ) ).xyz ), cN = normalize( cR * transformNormalByInverseViewMatrix( geometryNormal, viewMatrix ) ), cRef = reflect( cD, cN ), out_ = normalize( vec3( 0.0, 0.45, 1.0 ) );
  vec3 fwd = ( viewMatrix * vec4( out_ * cR, 0.0 ) ).xyz; float ao = vBake.r;
  vec3 room = uBounce * ( 0.8 + 0.2 * cN.y ) * ao + uTun * ( 0.4 + 0.6 * max( cN.z, 0.0 ) + 0.25 * cN.y ) * ao;
  iblIrradiance = getIBLIrradiance( normalize( fwd + geometryNormal * 0.4 ) ) * vBake.g * 1.5 * uCabSky + room; iblIrradiance += uLamp * vBake.b;
  if ( uScr.b > 0.0 ) { vec3 s = vec3( 0.0 ); for ( int i = 0; i < 4; i ++ ) { float a = i == 0 ? 0.129 : i == 1 ? -0.127 : i == 2 ? 0.497 : -0.497; vec3 q = vec3( sin( a ) * 0.855, 2.3875, 8.73 + cos( a ) * 0.90 ), l = q - vCab; float d = dot( l, l ) + 0.004; l *= inversesqrt( d ); vec3 f = normalize( vec3( - sin( a ), 0.55, - cos( a ) ) ); s += ( i == 1 ? vec3( 1.0, 0.80, 0.62 ) : vec3( 0.55, 0.8, 1.0 ) ) * max( dot( cN, l ), 0.0 ) * max( dot( - l, f ), 0.0 ) * 0.03 / d; } iblIrradiance += uScr * s * ao; }
  float gl = cabThru( vCab, cRef, 0.02 + material.roughness * 0.5 ), wide = vBake.g * 1.6; radiance *= mix( gl, wide, smoothstep( 0.25, 0.8, material.roughness ) ) * uCabSky * uGlint * mix( 1.0, ao, 0.5 ); radiance += room * 0.3183 * ( 0.6 + 0.4 * cRef.y ) + uLamp * 0.10 * smoothstep( 0.0, 1.0, cRef.y ) * ao;
  for ( int i = 0; i < 2; i ++ ) { vec3 l = vec3( i == 0 ? 0.42 : -0.42, 3.40, 9.02 ) - vCab; float d = length( l ); l /= d; float nl = dot( cN, l ); if ( nl > 0.0 ) reflectedLight.directSpecular += uLamp * 0.5 * nl * smoothstep( 0.0, 0.12, vBake.b ) * BRDF_GGX( ( viewMatrix * vec4( l * cR, 0.0 ) ).xyz, geometryViewDir, geometryNormal, material ); }
}`;
export function makeMaterials(ctx, palette) {
  palette.push('marigold_o', 'marigold_y'); const base = palette.length - 2; // uv.x was written for the palette of the model; two flowers were added here
  const c = new THREE.Color(), A = [], B = []; for (const n of palette) { const q = LOOK[n] || [0xff00ff, .5, 0, 0, 0]; c.set(q[0]); A.push(new THREE.Vector4(c.r, c.g, c.b, q[1])); B.push(new THREE.Vector4(q[2], q[3], q[4], n === 'led_blink' ? 1 : 0)); }
  const N = palette.length, own = { uPalA: { value: A }, uPalB: { value: B }, tGrain: { value: ctx.detailTexture } };
  function patch(m, kind) {
    m.onBeforeCompile = s => { Object.assign(s.uniforms, U, own); const pal = kind === 'solid';
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${PV}${pal ? `uniform vec4 uPalA[ ${N} ], uPalB[ ${N} ]; varying vec4 vPa, vPb;` : ''}`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>\nvCab = ( uCabInv * modelMatrix * vec4( position, 1.0 ) ).xyz; vCabN = mat3( uCabInv ) * mat3( modelMatrix ) * normal; vBake = color.rgb;${pal ? ` { int k = int( uv.x * ${base}.0 ); vPa = uPalA[ k ]; vPb = uPalB[ k ]; }` : ''}`)
        .replace('#include <color_vertex>', '');
      let f = s.fragmentShader.replace('#include <common>', `#include <common>\n${PF}${pal ? 'varying vec4 vPa, vPb; uniform float uBlink;' : ''}`).replace('#include <color_fragment>', pal ? 'diffuseColor.rgb = vPa.rgb;' : '')
        .replace('#include <lights_physical_fragment>', THREE.ShaderChunk.lights_physical_fragment.replace('uAEnv.y > 0.0', 'false'))
        .replace('#include <lights_fragment_begin>', '#include <lights_fragment_begin>' + LIGHT).replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>' + AMBIENT);
      if (pal) f = f.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vPa.a;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vPb.x;')
        .replace('#include <normal_fragment_maps>', `if ( vPb.z > 0.0 ) { vec3 a = abs( vCabN ); vec2 q = a.y > a.x && a.y > a.z ? vCab.xz : a.x > a.z ? vCab.zy : vCab.xy; vec3 g = texture2D( tGrain, q * 31.0 ).rgb - 0.5; float w = vPb.z * ( 1.0 - smoothstep( 0.9, 2.2, length( vViewPosition ) ) ); normal = normalize( normal + vec3( g.xy, 0.0 ) * 0.20 * w ); diffuseColor.rgb *= 1.0 + g.z * 0.16 * w; roughnessFactor = clamp( roughnessFactor + g.x * 0.12 * w, 0.05, 1.0 ); }`)
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vPa.rgb * vPb.y * uLed * ( vPb.w > 0.5 ? uBlink : 1.0 );');
      if (kind === 'screen') f = f.replace('#include <map_fragment>', 'vec4 cPic = texture2D( map, vMapUv ); diffuseColor.rgb = vec3( 0.006 );').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += cPic.rgb * uPic;');
      s.fragmentShader = f; };
    m.customProgramCacheKey = () => 'cab' + kind + N; return m; }
  const std = o => new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, ...o });
  // glass of small things: a rim, a reflection of the windscreen, nothing else
  const glass = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...U, uSkyC: { value: new THREE.Color(1, 1, 1) } }, vertexShader: `${PV} varying vec3 vN2, vV2; void main() { vec3 transformed = position;
#include <project_vertex>
 vCab = ( uCabInv * modelMatrix * vec4( position, 1.0 ) ).xyz; vCabN = mat3( uCabInv ) * mat3( modelMatrix ) * normal; vBake = vec3( 1.0 ); vN2 = normalMatrix * normal; vV2 = - mvPosition.xyz; }`,
    fragmentShader: `varying vec3 vCab, vCabN, vBake, vN2, vV2; uniform mat4 uCabInv; uniform vec3 uSkyC, uLamp, uTun; uniform float uCabSky;${WINDOW} void main() { vec3 n = normalize( vCabN ), d = normalize( vCab - ( uCabInv * vec4( cameraPosition, 1.0 ) ).xyz ); if ( dot( n, d ) > 0.0 ) n = - n; float f = 0.04 + 0.96 * pow( 1.0 - max( dot( n, - d ), 0.0 ), 4.0 ); vec3 r = reflect( d, n ); vec3 c = uSkyC * uCabSky * cabThru( vCab, r, 0.05 ) * f * 1.3 + ( uLamp * 0.25 + uTun * 0.3 + uSkyC * uCabSky * 0.10 ) * ( f + 0.03 ); vec3 l = normalize( vec3( vCab.x > 0.0 ? 0.42 : -0.42, 3.4, 9.02 ) - vCab ); c += uLamp * pow( max( dot( r, l ), 0.0 ), 220.0 ) * 3.0; gl_FragColor = vec4( c, f * 0.35 + 0.03 ); }`, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
  return { palette, base, solid: patch(std({}), 'solid'), pic: map => patch(std({ map, roughness: .78 }), 'pic'), screen: map => patch(std({ map, roughness: .1 }), 'screen'), glass };
}
