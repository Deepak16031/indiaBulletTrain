// Earthworks at the tunnel mouths: a 2 m ground patch per portal (cutting in front, fill beside the wing walls, earth cap behind the headwall).
// Local frame: u = metres into the tunnel from the headwall, v = metres to the side. The base terrain is discarded inside the same box.
import * as THREE from 'three';
export const BOX = { u0: -60, u1: 100, v: 60 };
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), step = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
// Height of the shaped ground. b = natural ground, Y = rail level, both in metres.
export function shape(u, v, b, Y, u0 = BOX.u0) {
  const a = Math.abs(v); let lo, hi;
  if (u < 0) { // cutting between the wing walls, and the ground they retain
    const q = clamp(-u / 16, 0, 1), wall = 13.3 + 5 * q, out = Math.max(0, -u - 21);
    if (a < wall) { lo = Y - 1.75 - out * .6; hi = Y - 1.75; } else { const top = Y + 8.2 - 9.95 * q; lo = top - (a - wall) * .62 - out * .6; hi = top + (a - wall) * .8; }
  } else { const top = Y + (a < 9.2 ? 12 : a < 13.5 ? 12 - (a - 9.2) * .88 : 8.2 - (a - 13.5) * .62); lo = top - Math.max(0, u - 45) * .5; hi = Y + (a < 13.5 ? 12 : 8.2 + (a - 13.5) * .8) + u * .9; }
  const e = step(0, 12, Math.min(u - u0, BOX.u1 - u, BOX.v - a)); return b + (clamp(b, lo, Math.max(lo, hi)) - b) * e;
}
const axis = (a, b, inner) => { const r = [a, a + .1]; for (let x = Math.ceil((a + 1) / 2) * 2; x < b - 1; x += 2) r.push(...(x === 0 && inner ? [-.2, .2] : [x])); r.push(b - .1, b); return r; };
export function createPortals(ctx, terrain) {
  const { line, build } = ctx, { S0, NB, B } = build, list = [], group = new THREE.Group(); group.name = 'portals'; ctx.scene.add(group);
  const add = (s, dir) => { const p = line.at(s); list.push({ s, dir, x: p.x, z: p.z, tx: p.tx * dir, tz: p.tz * dir, y: p.y, parts: null, key: '' }); };
  for (let i = 1; i < NB; i++) { const a = line.kindAt(S0 + (i - .5) * B) === 'tunnel', b = line.kindAt(S0 + (i + .5) * B) === 'tunnel'; if (b && !a) add(S0 + i * B, 1); if (a && !b) add(S0 + i * B, -1); }
  // two mouths that face each other across a short gap share it
  list.forEach((p, i) => { const q = list[i - 1]; p.u0 = BOX.u0; if (q && q.dir < 0 && p.dir > 0 && p.s - q.s < 120) p.u0 = q.u0 = -Math.floor((p.s - q.s) / 2); });
  const V = axis(-BOX.v, BOX.v, false), dark = new THREE.MeshBasicMaterial({ color: 0x020203 }), plug = new THREE.PlaneGeometry(13, 9.5);
  const railY = (p, u) => line.at(p.s + p.dir * u).y, at = (p, u, v) => shape(u, v, terrain.meshAt(p.x + p.tx * u - p.tz * v, p.z + p.tz * u + p.tx * v), railY(p, u), p.u0);
  function tilesOf(p) { const m = new Map(); for (const u of [p.u0, BOX.u1]) for (const v of [-BOX.v, BOX.v]) { const t = terrain.fine(p.x + p.tx * u - p.tz * v, p.z + p.tz * u + p.tx * v); if (!t) return null; m.set(t.key, t); } return [...m.values()]; }
  function buildPatch(p, ts) {
    drop(p); const U = axis(p.u0, BOX.u1, true), n = U.length * V.length, H = new Float32Array(n), N = new Float32Array(n * 3), W = new Float32Array(n * 2), C = new Float32Array(n);
    U.forEach((u, i) => { const Y = railY(p, u), h = (uu, v) => shape(uu, v, terrain.meshAt(p.x + p.tx * uu - p.tz * v, p.z + p.tz * uu + p.tx * v), Y, p.u0); V.forEach((v, j) => {
      const k = i * V.length + j, x = p.x + p.tx * u - p.tz * v, z = p.z + p.tz * u + p.tx * v, b = terrain.meshAt(x, z), rim = i === 0 || j === 0 || i === U.length - 1 || j === V.length - 1, side = u < 0 ? -1 : 1;
      const y = h(u, v), du = (h(u + side, v) - y) * side, dv = (h(u, v + 1) - h(u, v - 1)) / 2, l = Math.hypot(du, dv, 1); H[k] = y - (rim ? 4 : 0); W[k * 2] = x; W[k * 2 + 1] = z; C[k] = step(.4, 2.5, Math.abs(y - b));
      N[k * 3] = (-du * p.tx + dv * p.tz) / l; N[k * 3 + 1] = 1 / l; N[k * 3 + 2] = (-du * p.tz - dv * p.tx) / l; }); });
    p.parts = ts.map(t => { const pos = new Float32Array(n * 3), idx = []; for (let k = 0; k < n; k++) { pos[k * 3] = (W[k * 2] - t.x) / t.S; pos[k * 3 + 2] = (W[k * 2 + 1] - t.z) / t.S; }
      for (let i = 0; i < U.length - 1; i++) for (let j = 0; j < V.length - 1; j++) { const a = i * V.length + j, b = a + 1, c = a + V.length, d = c + 1, cx = (pos[a * 3] + pos[d * 3]) / 2, cz = (pos[a * 3 + 2] + pos[d * 3 + 2]) / 2; if (ts.length > 1 && (cx < 0 || cx >= 1 || cz < 0 || cz >= 1)) continue; idx.push(a, b, c, b, d, c); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('aH', new THREE.BufferAttribute(H, 1)); g.setAttribute('aCut', new THREE.BufferAttribute(C, 1)); g.setIndex(idx);
      const m = new THREE.Mesh(g, terrain.patchMaterial(t)); m.scale.set(t.S, 1, t.S); m.frustumCulled = false; m.receiveShadow = true; m.userData.t = t; group.add(m); return m; });
    const k = p.plug = new THREE.Mesh(plug, dark); k.rotation.y = Math.atan2(-p.tx, -p.tz); group.add(k);
  }
  function drop(p) { if (!p.parts) return; for (const m of p.parts) { group.remove(m); m.geometry.dispose(); m.material.dispose(); } group.remove(p.plug); p.parts = null; }
  const A = terrain.portalUniforms.uPortA.value, on = terrain.portalUniforms.uPortOn.value;
  return { list, heightAt(x, z) { for (const p of list) if (p.live) { const dx = x - p.x, dz = z - p.z, u = dx * p.tx + dz * p.tz, v = -dx * p.tz + dz * p.tx; if (u > p.u0 && u < BOX.u1 && Math.abs(v) < BOX.v) return at(p, u, v); } return null; },
    update() {
      const o = ctx.origin, c = ctx.camera.position; let n = 0; on.fill(0);
      for (const p of list) { const d = Math.hypot(p.x - o.x - c.x, p.z - o.z - c.z), own = ctx.siteBays && (ctx.siteBays.has(Math.floor((p.s - S0) / B - .5)) || ctx.siteBays.has(Math.floor((p.s - S0) / B + .5)));
        const ts = !own && d < 2600 && n < 3 ? tilesOf(p) : null, live = p.live = !!ts && ts.every(t => t.mesh.visible); if (ts) { const key = ts.map(t => t.key + t.serial).join(); if (key !== p.key) { buildPatch(p, ts); p.key = key; } } else if (p.parts && d > 6000) { drop(p); p.key = ''; }
        if (p.parts) { for (const m of p.parts) { m.visible = live; m.position.set(m.userData.t.x - o.x, 0, m.userData.t.z - o.z); } p.plug.visible = live && !ctx.under; p.plug.position.set(p.x - o.x - p.tx * .3, p.y + 3.2, p.z - o.z - p.tz * .3); }
        if (live) { A[n].set(p.x, p.z, p.tx, p.tz); on[n++] = -p.u0; } }
    } };
}
