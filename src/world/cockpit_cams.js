// Two ride cameras that stand apart from the train's body: low in front of the nose, and beside the track.
import * as THREE from 'three';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, HALF = 101;
export const NOSE = new THREE.Vector3(0, .98, 14.3); // in the leading car: 1.3 m ahead of the tip
// Trackside: the camera stands still, the train rushes past, then the camera is already waiting further on.
// l = metres to the side, positive on the side of the empty track; y above the rail. Masts stand at bay centres, so spots sit between them.
const SPOTS = [{ l: 5.0, y: .75, fov: 50 }, { l: 10.5, y: 4.6, fov: 44 }, { l: -10.5, y: 3.4, fov: 52 }, { l: 2.25, y: .5, fov: 46 }, { l: 13, y: 9.5, fov: 44 }, { l: -5.0, y: 1.9, fov: 56 }], MID = { l: 2.25, y: 1.35, fov: 52 };
export function trackside(ctx, T, TRACK) {
  const { line } = ctx, p = {}, a = {}; let sp = null, n = 0, age = 0, last = 0;
  const plain = s => { if (line.kindAt(s - 45) === 'tunnel' || line.kindAt(s + 45) === 'tunnel' || line.kindAt(s) === 'tunnel') return false; if (line.stations.some(q => Math.abs(q.s - s) < 250)) return false; return !(ctx.build?.sched.trusses || []).some(b => Math.abs(b.s - s) < b.len / 2 + 25); };
  const clear = (s, q) => { line.at(s, p); const x = p.x + p.nx * q.l * T.dir, z = p.z + p.nz * q.l * T.dir, g = ctx.groundAt ? ctx.groundAt(x, z) : -1e9; return p.y + q.y > g + 1.6; };
  function pick() {
    const d = T.dir, B = ctx.build?.B || 40, S0 = ctx.build?.S0 || 0, lead = clamp(T.v * Math.min(T.warp, 5) * 3, 90, 440); let s = clamp(T.s + d * (HALF + lead), 30, line.length - 30); s = S0 + Math.round((s - S0) / B) * B; let q = MID; if (plain(s)) for (let i = 0; i < SPOTS.length; i++) { const k = SPOTS[(n + i) % SPOTS.length]; if (clear(s, k)) { q = k; n += i + 1; break; } } sp = { s, d, q }; age = 0; }
  return { reset() { sp = null; n = 0; }, frame(o) {
    const now = ctx.clock.t, dt = clamp(now - last, 0, .2); last = now; age += dt; const cut = !sp || sp.d !== T.dir || Math.abs(T.s - sp.s) > 1200 || ((T.s - sp.s) * T.dir > HALF + clamp(T.v * T.warp, 50, 170) && age > 2.5); if (cut) pick();
    const { s, q, d } = sp; line.at(s, a); o.x = a.x + a.nx * q.l * d; o.y = a.y + q.y; o.z = a.z + a.nz * q.l * d;
    // aim at the nose while it comes, then turn with the train as it passes, then watch the tail leave
    const nose = (T.s - s) * d + HALF, k = ctx.director.reduced ? 0 : ss(-25, 2 * HALF + 10, nose), u = lerp(Math.min(nose, -34), Math.max(nose - 2 * HALF, 34), k); line.at(clamp(s + d * u, 0, line.length), p); const x = p.x - p.nx * TRACK * d - o.x, z = p.z - p.nz * TRACK * d - o.z, y = p.y + 1.7 - o.y;
    o.h = Math.atan2(x, -z); o.pitch = Math.atan2(y, Math.hypot(x, z)); o.roll = 0; o.fov = q.fov; o.s = s; o.under = line.kindAt(s) === 'tunnel'; return o; } };
}
