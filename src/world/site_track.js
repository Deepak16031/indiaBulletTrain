// Slab track: the laying machine sets one 4.9 m J-slab after another towards the south, where the finished track ends at this date.
import * as THREE from 'three';
import { Geo, C, lerp, ss, rnd } from './site_kit.js';
const T = 16, N = 40, P = 5, X = 2.25, REBAR = [0x6f5140, .8, .3];
export function track(ctx, kit, gnd, me) {
  let o = null;
  me.load = async (root, at) => { o = { root, M: await kit.machine('track_layer'), gr: new gnd.Ground(root, at) }; me.t0 = 0; };
  me.build = function* (at) {
    const { root } = o, L = new THREE.Group(); root.add(L); o.deck = L; gnd.seat(at, L, at.s); root.add(o.M); const W = (g, m = kit.mat) => { const q = kit.mesh(g, m); L.add(q); return q; };
    // both concrete beds with their round stoppers run ahead of the slabs; slabs and rails appear behind the machine. Local -z = the way the work moves
    const bed = new Geo(); bed.box(0, -.57, 0, 2.9, .3, P - .04, C.conc); bed.cyl([0, -.42, -P / 2], [0, -.2, -P / 2], .26, .26, C.concD, 14); const bg = bed.build(), inst = (g, n) => { const m = new THREE.InstancedMesh(g, kit.mat, n); m.receiveShadow = m.castShadow = true; m.frustumCulled = false; L.add(m); return m; }, M = new THREE.Matrix4(); const beds = inst(bg, 2 * 56); for (let i = 0; i < 112; i++) beds.setMatrixAt(i, M.makeTranslation(i % 2 ? X : -X, 0, -P / 2 - (i >> 1) * P)); yield;
    const sl = new Geo(); sl.box(0, -.3, 0, 2.22, .19, 4.9, [0xc9c5ba, .75, 0]); sl.box(0, -.405, 0, 2.2, .03, 4.86, C.dark); for (let k = 0; k < 8; k++) for (const s of [-.72, .72]) sl.box(s, -.18, -2.1 + k * .6, .34, .06, .2, C.dark); o.slabs = inst(sl.build(), N); for (let i = 0; i < N; i++) o.slabs.setMatrixAt(i, M.makeTranslation(X, 0, -P / 2 - i * P)); yield;
    const rl = new Geo(); for (const s of [-.72, .72]) { rl.box(s, -.03, -.5, .07, .06, 1, [0xa9adb0, .3, .9]); rl.box(s, -.1, -.5, .15, .08, 1, C.rust); } o.rails = W(rl.build()); o.rails.position.x = X; yield;
    // slabs lined up on the other track, rail strings, mortar tanks
    const st = new Geo(); for (let i = 0; i < 9; i++) { const z = -62 - i * 6.2; for (let k = 0; k < 4; k++) { st.box(-X, -.2 + k * .33, z, 2.22, .19, 4.9, [0xc9c5ba, .75, 0], (k % 2 - .5) * .012); for (const q of [-1.5, 1.5]) st.box(-X, -.35 + k * .33, z + q, 2.1, .11, .12, C.wood); } } for (const x of [-4.55, -4.3, 4.5, 4.75]) { st.box(x, -.5, -70, .07, .16, 130, C.rust); } for (let i = 0; i < 3; i++) { st.cyl([-X, .15, -18 - i * 3], [-X, 1.75, -18 - i * 3], .85, .85, [0x8f979c, .45, .5], 16); st.box(-X, -.1, -18 - i * 3, 1.9, .3, 1.9, C.steel); } st.box(-X, .35, -30, 1.6, 1.3, 2.4, C.blue); for (let i = 0; i < 26; i++) st.beam([4.1, -.7, -30 - i * 4], [4.1, .35, -30 - i * 4], .04, C.red); W(st.build()); yield;
    const A = [], R = rnd(11); for (let i = 0; i < 7; i++) A.push({ z: 0, x: 0 }); for (let i = 0; i < 4; i++) A.push({ x: -X + (i % 2 ? 1.35 : -1.35), y: -.42, z: -16 - i * 3.6, r: R() * 6, arm: R() < .5 ? -1 : 0 }); A.push({ y: -.7, walk: [[.1, -46], [.1, -120]] }, { y: -.7, walk: [[0, -90], [0, -20]], v: 1.25 }, { y: -.7, walk: [[-4.0, -110], [-4.0, -30]], v: .95 }); o.crew = new kit.Crew(A); L.add(o.crew.mesh); yield;
    const Q = new kit.Puffs(); Q.add(2, 1.45, 4.3, 0, { s0: 5 }).add(2, -1.45, 4.3, 0, { s0: 5 }); o.halo = Q.build(); o.halo.position.set(0, 0, 9.4); o.M.add(o.halo); const S = new kit.Puffs(); S.add(1, 0, -.02, 0, { n: 46 }).add(2, 0, .1, 0, { s0: 2.4, color: 0xcfe6ff }); o.weld = S.build(); L.add(o.weld); yield;
  };
  me.bays = () => { const m = new Map(); for (let i = me.at.bay - 5; i <= me.at.bay; i++) m.set(i, 1); return m; };
  me.update = (dt, time) => { me.t0 += dt; const n = 3 + Math.floor(me.t0 / T) % (N - 4), u = me.t0 % T, go = ss(12.5, 15.8, u), adv = (n + go) * P, zm = -adv - P / 2 + 8.8 + 9 - P, h = o.M.part.slab_hoist; // the hoist reaches 9 m ahead of its middle position
    gnd.seat(me.at, o.M, me.at.s - adv + 12.4, 0, X, true); const grab = -5.2, lay = 8.9, z = u < 1.5 ? grab : lerp(grab, lay, ss(1.5, 7, u)) - (lay - grab) * ss(9.5, 12.3, u); h.position.z = z; h.position.y = 4.8 + .62 * (1 - ss(7, 8.6, u) + ss(9, 9.6, u)) ; o.slabs.count = n + (u > 8.7 ? 1 : 0); o.rails.scale.z = Math.max(1, adv - 12);
    const c = o.crew.list, zf = -adv - 1; [[.75, zf - 3.4, 0, -1.2], [3.8, zf - 1.5, 4.6, -1], [.6, zf + 1.6, 2, 0], [3.9, zf + 3, 4.4, 0], [3.95, zf + 9, 4, -.7], [2.9, zf + 27, 3.4, -1.3], [1.2, zf + 28.4, .5, 0]].forEach(([x, z, r], i) => o.crew.set(i, x, -.7 + (i > 4 ? .5 : 0), z, r)); o.crew.mesh.instanceMatrix.needsUpdate = true; o.crew.update(time); o.weld.position.set(X + .72, 0, zf + 27.4); };
  const q = new THREE.Vector3(); me.lamps = (set, day) => { if (!o) return; const k = (1 - day) * 4, z = o.M.position.z, y = o.M.position.y; [[0, 5, -14], [2, 5, -4], [-2, 5, -34], [0, 5, 12], [-2, 6, -60], [-2, 6, -90]].forEach(([x, h, dz], i) => set(i, q.set(x, y + h, z + dz), 32, 0xe6eeff, k)); };
  me.drop = () => { o = null; }; return me;
}
