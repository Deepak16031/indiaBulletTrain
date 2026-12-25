// Global shader patches. Import before any material compiles.
import * as THREE from 'three';
export const R_EARTH = 6371000;
export const uniforms = {
  uTime: { value: 0 }, uDate: { value: 2026.98 }, uNight: { value: 0 }, uExag: { value: 1 },
  uSunDir: { value: new THREE.Vector3(.4, .6, .3).normalize() }, uSunColor: { value: new THREE.Color(1, 1, 1) },
  uCamAlt: { value: 1000 }, uOrigin: { value: new THREE.Vector3() }, uHolo: { value: 1 }, uWet: { value: 0 }, uSmear: { value: 0 } /* world/rush.js */,
};
// Earth curvature: every perspective camera sees the world drop onto a true sphere (atmosphere and horizon use the same one). Shadow (orthographic) passes are left flat,
// and shadow lookups use the flat world position, so the two agree.
THREE.ShaderChunk.project_vertex = THREE.ShaderChunk.project_vertex.replace('gl_Position = projectionMatrix * mvPosition;', /* glsl */`
{ if ( projectionMatrix[ 2 ][ 3 ] == - 1.0 ) {
    vec3 _up = ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz;
    vec3 _h = mvPosition.xyz - _up * dot( mvPosition.xyz, _up );
    float _d2 = dot( _h, _h ); mvPosition.xyz -= _up * _d2 / ( ${R_EARTH}.0 + sqrt( max( ${(R_EARTH * R_EARTH).toExponential(8)} - _d2, 0.0 ) ) );
} }
gl_Position = projectionMatrix * mvPosition;`);
export const curveDrop = d => d * d / (R_EARTH + Math.sqrt(Math.max(0, R_EARTH * R_EARTH - d * d)));
