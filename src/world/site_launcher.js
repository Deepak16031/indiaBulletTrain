// Full-span launching: a 27-axle carrier brings a 970 t girder along the finished deck, the gantry takes it over, lowers it onto its bearings and walks on.
// The gantry model is set up for the span z = -20..20 of its own frame, so seating it at a bay centre lines it up with structures.js exactly.
import * as THREE from 'three';
import { Geo, C, clamp, lerp, ss } from './site_kit.js';
const T = 46, Zc = -44.6, HIGH = 6.5, ON = 6.22, IDLE = 7.3, AHEAD = 12, BEHIND = 9;
const ease = (a, b, t) => ss(a, b, t);
export function launcher(ctx, kit, gnd, o0) { // o0: { id?, tag, name, from, to } chainage range to search
  const { sched, B, S0, NB } = ctx.build, { line } = ctx, me = { ...o0, R: 4200, bayRev: 0 }; let o = null, cur = null;
  const g = i => 2020 + sched.g[i] / 100, p = i => 2020 + sched.p[i] / 100, sOf = i => S0 + (i + .5) * B, a = {}, b = {};
  const front = (i, d) => g(i) > d && g(i - 1) <= d && g(i - 2) <= d && g(i - 3) <= d;
  // Best front at a date: free piers ahead, nearly straight, piers tall enough to read, away from tunnels and stations
  function score(i, d) { let run = 0; while (run < 14 && p(i + run) <= d && g(i + run) > d) run++; if (run < 4) return -1; const s = sOf(i); for (let k = -BEHIND; k <= AHEAD; k++) if (line.kindAt(s + k * B) !== 'viaduct') return -1; if (line.stations.some(t => Math.abs(t.s - s) < 900)) return -1; line.at(s - 60, a); line.at(s + 100, b); const bend = Math.abs(a.yaw - b.yaw), h = b.y - b.ground; if (bend > .034) return -1; return run * .35 + Math.min(h, 20) * .4 - bend * 60; }
  me.place = d => { if (cur !== null && front(cur, d)) return { key: 'g' + cur, s: sOf(cur), bay: cur }; let best = 0; cur = null; for (let i = Math.max(4, Math.floor(o0.from / B)); i < Math.min(NB - 20, o0.to / B); i++) if (front(i, d)) { const q = score(i, d); if (q > best) { best = q; cur = i; } } return cur === null ? null : { key: 'g' + cur, s: sOf(cur), bay: cur }; };
  me.pose = at => { const q = line.at(at.s, {}), h = Math.atan2(q.tx, -q.tz); return { x: q.x + q.tx * 4, y: q.y + 1, z: q.z + q.tz * 4, d: 108, yaw: h + 2.28, pitch: .1, fov: 42 }; };
  me.load = async (root, at) => { const [L, K, G, crane, exc, truck, off] = await Promise.all(['launcher', 'girder_carrier', null, 'crane_crawler', 'excavator', 'mixer_truck', 'site_office'].map(n => n ? kit.machine(n) : kit.trackNode('girder_40', kit.mac))); o = { root, L, K, G, crane, exc, truck, off, gr: new gnd.Ground(root, at), n: 0, seen: -1 }; me.t0 = 0; };
  me.build = function* (at) {
    const { root, gr } = o; root.add(o.L, o.K, o.G); gr.drape(-26, 26, -170, 330, 0x9a7350, 5); yield; gr.drape(18, 64, -34, 62, 0x94704f, 4); yield;
    gr.sit(o.crane, -19, 74, -2.5); gr.sit(o.exc, 20, 128, .6); gr.sit(o.truck, 15, 34, .08); gr.sit(o.off, 47, 4, Math.PI / 2); yield;
    // stores: rebar bundles, bearing crates, fence, lighting masts
    const s = new Geo(); for (let i = 0; i < 5; i++) for (let k = 0; k < 7; k++) s.beam([31 + i * 1.7 + k * .12, .25 + (k % 3) * .11, 28], [31 + i * 1.7 + k * .12, .25 + (k % 3) * .11, 40], .09, C.rebar); for (let i = 0; i < 12; i++) for (const k of [0, 1]) { s.box(44 + (i % 6) * 1.5, .35 + k * .5, 28 + (i / 6 | 0) * 5, 1.1, .3, 4.2, C.concD); s.box(44 + (i % 6) * 1.5, .15 + k * .5, 28 + (i / 6 | 0) * 5, 1.2, .1, .2, C.wood); } s.box(33, 1.3, -14, 2.5, 2.6, 6.1, C.blue); s.box(33, 1.3, -21, 2.5, 2.6, 6.1, C.red, .05);
    gr.level(kit.mesh(s.build()), 40, 20); yield; const m = new Geo(); m.mast(0, 0, 0, 13, -20, 0); const mg = m.build(); for (const [x, z] of [[24, 48], [24, -40], [24, 104]]) gr.sit(kit.mesh(mg), x, z); yield;
    const A = []; for (let i = 0; i < 9; i++) A.push({ x: 25 + i * 1.6, z: 14 + (i * 7) % 11, r: i * 1.7, arm: i % 4 === 0 ? -1.1 : 0 }); A.push({ walk: [[24, -30], [22, 60]] }, { walk: [[16, 44], [15, 100]], v: 1.3 }, { walk: [[42, 14], [22, 34], [20, 70]] }); o.crewG = new kit.Crew(A); gr.level(o.crewG.mesh, 28, 22, .1);
    // two crews ride with the gantry: on the deck behind the bearings and on the next pier head
    const D = []; for (const [x, z, r, arm] of [[-3.4, -21.6, .3, -1.2], [3.2, -22.4, -.4, 0], [-1.2, -24.5, 0, 0], [4.4, -29, .8, 0], [-4.5, -33, 2.4, 0]]) D.push({ x, y: -.72, z, r, arm }); for (const [x, z, r] of [[-1.4, 20.2, 3.1], [1.6, 19.7, 2.8]]) D.push({ x, y: -4.55, z, r }); D.push({ y: 10.22, walk: [[5.62, -24], [5.62, 20]], v: .8 }); o.crewD = new kit.Crew(D); o.L.add(o.crewD.mesh); yield;
    const P = new kit.Puffs(); for (const [x, y, z] of [[5.3, 9.4, -28], [-5.3, 9.4, -28], [5.3, 9.4, -12], [-5.3, 9.4, -12], [5.3, 9.4, 4], [-5.3, 9.4, 4], [5.3, 9.4, 34], [-5.3, 9.4, 34], [5.3, 9.4, 50], [-5.3, 9.4, 50]]) P.add(2, x, y, z, { s0: 7 }); P.add(1, -3.1, -3.9, 20.2, { n: 34 }); P.add(2, -3.1, -3.8, 20.2, { s0: 3, color: 0xbfe0ff }); P.add(0, 0, 0, -24, { n: 6, spread: 5, s1: 5 }); o.L.add(P.build()); const Q = new kit.Puffs(); Q.add(0, 15, .4, 30, { n: 12, spread: 9, s1: 9, v: [1.1, .5, .8] }).add(0, 20, .5, 124, { n: 12, spread: 5, s1: 7 }); gr.level(Q.build(), 10, 40); yield;
  };
  // Timeline of one span; every number is seconds into the loop
  me.update = (dt, t, cam) => {
    me.t0 += dt; const at = me.at, N = AHEAD - 3, n = Math.floor(me.t0 / T) % N, u = me.t0 % T, s = sOf(at.bay + n), { L, K, G } = o, P = L.part, walk = ease(34, 43.5, u);
    gnd.seat(at, L, s + walk * B, .35 * ss(33.4, 34, u) * (1 - ss(43.5, 44.4, u)));
    const kz = u < 23 ? lerp(-190, Zc, 1 - (1 - clamp(u / 9.5, 0, 1)) ** 2.2) : lerp(Zc, -190, ss(23, 36, u) ** 1.3); gnd.seat(at, K, s + kz);
    const zg = lerp(Zc, 0, ease(11.5, 21, u)), rear = zg - 16.8 > -33, dy = u < 11.5 ? ON : lerp(rear ? lerp(ON, HIGH, ss(-16.2, -12, zg)) : ON, 0, ease(21.5, 31, u)); gnd.seat(at, G, s + (u < 11.5 ? kz : zg), dy); G.visible = u < 34;
    const back = ease(35, 43, u), z1 = u < 34 ? Math.max(zg, Zc) + 16.8 : lerp(16.8, Zc + 16.8, back), z2 = u < 34 ? Math.max(-33, zg - 16.8) : lerp(-16.8, -33, back), free = ss(32, 34.5, u), d1 = u < 11.5 ? lerp(IDLE, ON, ease(9.6, 11.3, u)) : lerp(dy, IDLE, free), d2 = u < 11.5 || !rear ? lerp(IDLE, ON, ss(-24, -16.6, zg)) : lerp(dy, IDLE, free);
    for (const [k, z, d] of [[1, z1, d1], [2, z2, d2]]) { const y = -.72 + d + 2.15 - 14.41; P['trolley_' + k].position.z = z; P['spreader_' + k].position.y = y; P['cable_' + k].scale.y = 1.45 - y; }
    const done = n + (u >= 31.5 ? 1 : 0); if (done !== o.seen) { o.seen = done; me.bayRev++; } if (u >= 31.5) G.visible = false;
    o.crane.part.slew_crawler.rotation.y = .5 * Math.sin(t * .11); const e = o.exc.part, w = t * .55; e.exc_upper.rotation.y = 1.1 * Math.sin(w * .5); e.exc_boom.rotation.x = .12 * Math.sin(w); e.exc_stick.rotation.x = .25 * Math.sin(w + 1); e.exc_bucket.rotation.x = .5 * Math.sin(w + 2); o.truck.part.drum.rotateZ(dt * .9); o.crewG.update(t); o.crewD.update(t); o.gr.update(dt); o.gr.step();
  };
  me.bays = () => { const m = new Map(), i0 = me.at.bay, placed = o ? Math.max(o.seen, 0) : 0; for (let i = i0 - BEHIND; i < i0 + AHEAD; i++) m.set(i, i < i0 + placed ? 1 : 0); return m; };
  const q = new THREE.Vector3(); me.lamps = (set, day) => { const k = (1 - day) * 3.2; if (!o) return; for (const [i, x, y, z] of [[0, 9, 9, -14], [1, -9, 9, -14], [2, 9, 8, 34], [3, -9, 8, 34], [4, 24, 13, 48], [5, 0, 7, -40]]) { q.set(x, y, z); if (i !== 4) q.applyMatrix4(o.L.matrix); else q.y += o.gr.h(24, 48); set(i, q, i === 4 ? 60 : 44, 0xe4eeff, k); } };
  me.drop = () => { o = null; };
  me.note = 'Girders are going up in this district now. The exact bay is modelled so that the totals match the reported kilometres, and the cycle is shortened: a real gantry needs hours for one span.';
  return me;
}
