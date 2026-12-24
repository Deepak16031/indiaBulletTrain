// Placing things: on the line by chainage, or on the terrain (re-seated when a finer terrain tile arrives).
import * as THREE from 'three';
import { noise, ss } from './site_kit.js';
export function makeGround(ctx, kit) {
  const { line } = ctx, q = {}, E = new THREE.Euler(0, 0, 0, 'YXZ');
  // Height of the finest terrain mesh as drawn (every second sample, alternating diagonals), not the smoother bilinear groundAt
  let cell = 0; const surf = (x, z) => { if (!ctx.groundAt) return 0; if (!cell) { for (const [k, t] of ctx.mods.terrain?.tiles || []) if (k[0] === '0' && k[1] === '/') { cell = t.S / 128; break; } if (!cell) return ctx.groundAt(x, z); }
    const i = Math.floor(x / cell), j = Math.floor(z / cell), u = x / cell - i, v = z / cell - j, H = (a, b) => ctx.groundAt((i + a) * cell + 1e-4, (j + b) * cell + 1e-4), a = H(0, 0), b = H(1, 0), c = H(0, 1), d = H(1, 1); return (i ^ j) & 1 ? (u + v < 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v)) : u > v ? a + (b - a) * u + (d - b) * v : a + (d - c) * u + (c - a) * v; };
  // Bare earth: soft-edged and slightly above the terrain, so machines stand on worked ground and not on grass
  const dirt = kit.patch(kit.std({ transparent: true, depthWrite: false, roughness: 1 }), { key: 'dirt', plain: true, pull: .004, vs: 'attribute float aE; varying float vE;', vb: 'vE = aE;', fs: 'varying float vE;',
    fc: `{ vec3 a = texture2D( uDet, vObj.xz / 31.0 ).rgb, b = texture2D( uDet, vObj.zx / 5.3 ).rgb; diffuseColor.rgb *= 0.55 + 0.5 * a.r + 0.35 * b.g; float rut = smoothstep( 0.55, 0.75, texture2D( uDet, vec2( vObj.x / 9.0, vObj.z / 160.0 ) ).b ); diffuseColor.rgb *= 1.0 - 0.28 * rut; diffuseColor.a = smoothstep( 0.18, 0.55, vE + ( a.g - 0.5 ) * 0.55 + ( b.r - 0.5 ) * 0.25 ) * 0.96; }` });
  class Ground {
    constructor(root, at) { this.root = root; this.at = at; this.items = []; this.t = 0; this.c = Math.cos(at.p.yaw); this.s = Math.sin(at.p.yaw); }
    abs(x, z) { const p = this.at.p; return [p.x + x * this.c + z * this.s, p.z - x * this.s + z * this.c]; }
    h(x, z) { const [a, b] = this.abs(x, z); return ctx.groundAt ? surf(a, b) : this.at.p.ground; }
    sit(o, x, z, ry = 0, dy = 0) { o.position.set(x, this.h(x, z) + dy, z); o.rotation.y = ry; this.root.add(o); this.items.push(() => { o.position.y = this.h(o.position.x, o.position.z) + dy; }); return o; }
    // several things on one level: y follows a reference point
    level(o, x, z, dy = 0) { this.root.add(o); const f = () => { o.position.y = this.h(x, z) + dy; }; f(); this.items.push(f); return o; }
    drape(x0, x1, z0, z1, color, step = 4, up = .14, f0 = z0, f1 = z1) { /* f0, f1: where the soft edge lies when a large area is laid in strips */ const nx = Math.max(2, Math.ceil((x1 - x0) / step)), nz = Math.max(2, Math.ceil((z1 - z0) / step)), g = new THREE.PlaneGeometry(1, 1, nx, nz), P = g.attributes.position, n = P.count, e = new Float32Array(n), col = new Float32Array(n * 3), c = new THREE.Color(color);
      for (let i = 0; i < n; i++) { const u = P.getX(i) + .5, v = .5 - P.getY(i), x = x0 + (x1 - x0) * u, z = z0 + (z1 - z0) * v; P.setXYZ(i, x, 0, z); e[i] = Math.min(1, Math.min(x - x0, x1 - x, z - f0, f1 - z) / 9); const k = .85 + .3 * noise(x / 14, z / 14, 6); col.set([c.r * k, c.g * k, c.b * k], i * 3); }
      g.setAttribute('aE', new THREE.BufferAttribute(e, 1)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); const f = () => { for (let i = 0; i < n; i++) P.setY(i, this.h(P.getX(i), P.getZ(i)) + up); P.needsUpdate = true; g.computeVertexNormals(); }; f(); g.computeBoundingSphere(); const m = new THREE.Mesh(g, dirt); m.receiveShadow = true; m.renderOrder = 6; m.frustumCulled = false; this.root.add(m); this.items.push(f); return m; }
    update(dt) { this.t += dt; if (this.t < .7) return; this.t = 0; const k = [[0, 0], [30, 60], [-30, -60]].map(([a, b]) => this.h(a, b)).join(); if (k === this.k) return; this.k = k; this.q = this.items.length; this.run = true; }
    // one item per frame keeps re-seating invisible in the frame time
    step() { if (this.run && --this.q >= 0) this.items[this.q](); else this.run = false; }
  }
  // stand an object on the alignment; x to the left of travel, dy above rail top
  function seat(at, o, s, dy = 0, x = 0, flip = false) { line.at(s, q); const p = at.p, dx = q.x - q.nx * x - p.x, dz = q.z - q.nz * x - p.z, c = Math.cos(p.yaw), n = Math.sin(p.yaw); o.position.set(dx * c - dz * n, q.y + dy, dx * n + dz * c); E.set(Math.asin(q.ty) * (flip ? 1 : -1), q.yaw - p.yaw + (flip ? Math.PI : 0), 0); o.quaternion.setFromEuler(E); return o; }
  return { Ground, seat, dirt };
}
