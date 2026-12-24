// Camera director: one continuous control from orbit to rail level, plus ride cameras, smooth travel and tours.
import * as THREE from 'three';
import { uniforms } from './patch.js';
const { exp, log, sin, cos, tanh, cosh, sinh, sqrt, min, max, PI } = Math, clamp = (v, a, b) => max(a, min(b, v)), lerp = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const angle = (a, b) => ((b - a + PI) % (2 * PI) + 2 * PI) % (2 * PI) - PI, ease = t => t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
// Ride cameras in the order the interface lists them. What a drag may turn (yaw, down, up) and what a pinch or wheel may zoom, per camera
export const VIEWS = [{ id: 'chase', label: 'Outside' }, { id: 'cab', label: 'Driver' }, { id: 'window', label: 'Window seat' }, { id: 'nose', label: 'Nose' }, { id: 'track', label: 'Trackside' }, { id: 'drone', label: 'Drone' }];
const LOOK = { cab: [2.7, -1.0, 1.0], window: [1.5, -.6, .6], nose: [2.9, -.35, .9], track: [1.3, -.5, .8] }, ZOOM = { cab: [.4, 1.12], window: [.5, 1.1], nose: [.5, 1.2], track: [.35, 1.5] }, orbits = m => m === 'chase' || m === 'drone';
export class Director {
  constructor(ctx) {
    this.ctx = ctx; this.mode = 'orbit'; this.p = {}; this.reduced = matchMedia('(prefers-reduced-motion:reduce)').matches;
    // orbit pose: focus (abs), distance, yaw (0 = looking north), pitch (0 = horizon, PI/2 = straight down)
    this.cur = { x: -20000, y: 0, z: 20000, d: 1.9e6, yaw: 0, pitch: 1.2, fov: 42 }; this.goal = { ...this.cur }; this.trip = null; this.VIEWS = this.views = VIEWS; this.look = { yaw: 0, pitch: 0, z: 1 }; this.seen = { yaw: 0, pitch: 0, z: 1 }; this.idle = 0; this.auto = null; this.hold = null; this.inset = { l: 0, r: 0, t: 0, b: 0 }; this.shift = { x: 0, y: 0, w: 0, h: 0 }; // inset: the part of the screen the interface covers
    this.v = new THREE.Vector3(); this.q = new THREE.Quaternion(); this.blend = 1; this.from = { p: new THREE.Vector3(), q: new THREE.Quaternion(), fov: 45 }; this.input();
  }
  input() {
    const el = this.ctx.renderer.domElement, P = new Map(); let pinch = 0, mid = null;
    const drag = (dx, dy, pan) => { this.touch(); const g = this.goal, k = 2.6 / innerHeight;
      const Lk = this.mode === 'window' && this.lookLimit || LOOK[this.mode]; if (Lk) { const w = k * .5 * min(1, this.look.z); this.look.yaw = clamp(this.look.yaw + dx * w, -Lk[0], Lk[0]); this.look.pitch = clamp(this.look.pitch + dy * w, Lk[1], Lk[2]); return; }
      if (pan && this.mode === 'orbit') { const s = g.d * 1.1 / innerHeight, c = cos(g.yaw), n = sin(g.yaw); g.x -= (dx * c + dy * n / max(.35, sin(g.pitch))) * s; g.z -= (dx * n - -dy * c / max(.35, sin(g.pitch))) * s; this.clampFocus(); }
      else { g.yaw += dx * k; g.pitch = clamp(g.pitch + dy * k, -.12, 1.55); } };
    el.addEventListener('pointerdown', e => { el.setPointerCapture(e.pointerId); P.set(e.pointerId, e); this.moved = 0; });
    el.addEventListener('pointermove', e => { const o = P.get(e.pointerId); if (!o) return; const dx = e.clientX - o.clientX, dy = e.clientY - o.clientY; this.moved += Math.abs(dx) + Math.abs(dy); P.set(e.pointerId, e);
      if (P.size === 1) drag(dx, dy, e.buttons & 2 || e.shiftKey); else { const [a, b] = [...P.values()], d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), m = [(a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2]; if (pinch) { this.zoom(pinch / d); drag((m[0] - mid[0]) / 2, (m[1] - mid[1]) / 2, true); } pinch = d; mid = m; } });
    const up = e => { P.delete(e.pointerId); pinch = 0; }; el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    el.addEventListener('contextmenu', e => e.preventDefault()); el.addEventListener('wheel', e => { e.preventDefault(); this.touch(); this.zoom(exp(clamp(e.deltaY * (e.deltaMode ? 20 : 1), -120, 120) * .0016 * (e.ctrlKey ? 4 : 1))); }, { passive: false });
    const keys = this.keys = {}; addEventListener('keydown', e => { if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return; keys[e.code] = 1; if (/^(Arrow|Key[WASDQE])/.test(e.code)) this.touch(); }); addEventListener('keyup', e => { keys[e.code] = 0; }); addEventListener('blur', () => { for (const k in keys) keys[k] = 0; });
  }
  touch() { this.idle = 0; if (this.trip && !this.trip.locked) { this.trip = null; this.goal = { ...this.cur }; } if (this.auto) { this.auto = null; this.ctx.bus.emit('tour', null); } }
  zoom(f) { const g = this.goal, [a, b] = this.mode === 'orbit' ? [12, 2.6e6] : this.mode === 'drone' ? [70, 2500] : [9, 1500], Z = ZOOM[this.mode]; if (Z) { this.look.z = clamp(this.look.z * f, Z[0], Z[1]); return; } const ex = this.mode === 'orbit' ? g.d / 1e5 : 0; g.d = clamp(g.d * f, a, b); if (ex && f < 1 && g.d < 1.2e5 && g.pitch > .9) g.pitch = lerp(g.pitch, .55, .05); }
  clampFocus() { const g = this.goal; g.x = clamp(g.x, -9e5, 9e5); g.z = clamp(g.z, -9e5, 9e5); }
  // ---- places on the line
  poseAt(s, o = {}) { const p = this.ctx.line.at(s); const h = Math.atan2(p.tx, -p.tz); return { x: p.x, y: o.ground ? p.ground : p.y, z: p.z, d: o.d ?? 420, yaw: h + (o.yaw ?? .7), pitch: o.pitch ?? .28, fov: o.fov ?? 42 }; }
  goPose(g, sec) { this.setMode('orbit', true); const a = { ...this.cur }, b = { ...a, ...g }; b.yaw = a.yaw + angle(a.yaw, b.yaw); const D = Math.hypot(b.x - a.x, b.z - a.z);
    // van Wijk & Nuij smooth zoom-and-pan
    const rho = 1.25, w0 = a.d, w1 = b.d, u1 = max(D, 1e-6), r2 = rho * rho; let S, f;
    if (D < max(w0, w1) * .02) { S = Math.abs(log(w1 / w0)) / rho; f = t => ({ u: t, w: w0 * exp((w1 > w0 ? 1 : -1) * rho * S * t) }); }
    else { const b0 = (w1 * w1 - w0 * w0 + r2 * r2 * u1 * u1) / (2 * w0 * r2 * u1), b1 = (w1 * w1 - w0 * w0 - r2 * r2 * u1 * u1) / (2 * w1 * r2 * u1), r0 = log(-b0 + sqrt(b0 * b0 + 1)), r1 = log(-b1 + sqrt(b1 * b1 + 1)); S = (r1 - r0) / rho; f = t => { const s = S * t; return { u: clamp(w0 / r2 * (cosh(r0) * tanh(rho * s + r0) - sinh(r0)) / u1, 0, 1), w: w0 * cosh(r0) / cosh(rho * s + r0) }; }; }
    const T = sec ?? clamp(1.6 + S * .62, 1.8, 9); if (this.reduced || T <= 0) { this.cur = b; this.goal = { ...b }; this.trip = null; return Promise.resolve(); }
    return new Promise(res => { this.trip = { a, b, f, T, t: 0, res }; }); }
  goTo(s, o, sec) { return this.goPose(this.poseAt(s, o), sec); }
  overview(sec) { return this.goPose({ x: -15000, y: 0, z: 62000, d: 9.8e5, yaw: 0, pitch: 1.06, fov: 42 }, sec); }
  setMode(m, keep) { if (m === this.mode) return; const c = this.ctx.camera; this.ctx.abs(this.from.p); this.from.q.copy(c.quaternion); this.from.fov = c.fov; this.blend = this.reduced ? 1 : 0; const was = this.mode; this.mode = m; this.look = { yaw: 0, pitch: 0, z: 1 }; this.seen = { yaw: 0, pitch: 0, z: 1 }; this.trip = null;
    if (m === 'orbit' && was !== 'orbit' && this.f) { const t = this.f; Object.assign(this.cur, { x: t.x, y: t.y, z: t.z, d: orbits(was) ? this.cur.d : 60, yaw: orbits(was) ? this.cur.yaw + t.h : t.h, fov: 42 }); this.goal = { ...this.cur }; }
    if (m === 'chase') { Object.assign(this.cur, { d: 62, yaw: -2.6, pitch: .15, fov: 42 }); this.goal = { ...this.cur }; } if (m === 'drone') { Object.assign(this.cur, { d: 235, yaw: -2.35, pitch: .36, fov: 42 }); this.goal = { ...this.cur }; } if (orbits(was) && m !== 'orbit') this.cur.fov = 42; this.ctx.bus.emit('mode', m); }
  // a tour is a list of async steps; touching the view cancels it
  async play(steps) { const me = this.auto = {}; this.ctx.bus.emit('tour', true); for (const f of steps) { await f(this); if (this.auto !== me) return; } this.auto = null; this.ctx.bus.emit('tour', null); }
  wait(sec) { return new Promise(r => { this.hold = { t: sec, r }; }); }
  update(dt) {
    const { ctx, cur: c, goal: g, keys: K } = this, tr = ctx.train; this.idle += dt; if (this.hold && (this.hold.t -= dt) <= 0) { const h = this.hold; this.hold = null; h.r(); }
    if (this.mode === 'orbit') { const mv = g.d * dt * .9, f = (K.KeyW || K.ArrowUp ? 1 : 0) - (K.KeyS || K.ArrowDown ? 1 : 0), r = (K.KeyD || K.ArrowRight ? 1 : 0) - (K.KeyA || K.ArrowLeft ? 1 : 0); if (f || r) { g.x += (sin(g.yaw) * f + cos(g.yaw) * r) * mv; g.z += (-cos(g.yaw) * f + sin(g.yaw) * r) * mv; this.clampFocus(); } }
    if (K.KeyQ) g.yaw -= dt; if (K.KeyE) g.yaw += dt;
    if (this.trip) { const t = this.trip; t.t = min(1, t.t + dt / t.T); const e = ease(t.t) * .6 + t.t * t.t * (3 - 2 * t.t) * .4, { u, w } = t.f(e); c.x = lerp(t.a.x, t.b.x, u); c.z = lerp(t.a.z, t.b.z, u); c.y = lerp(t.a.y, t.b.y, u); c.d = w; const k = ease(clamp(e * 1.02, 0, 1)); c.yaw = lerp(t.a.yaw, t.b.yaw, k); c.pitch = lerp(t.a.pitch, t.b.pitch, k) + sin(PI * k) * .25 * ss(5e3, 2e5, w); c.pitch = min(c.pitch, 1.5); c.fov = lerp(t.a.fov, t.b.fov, k); Object.assign(g, c); if (t.t >= 1) { this.trip = null; t.res(); } }
    else { const k = 1 - exp(-dt * 7); c.x += (g.x - c.x) * k; c.y += (g.y - c.y) * k; c.z += (g.z - c.z) * k; c.d *= exp(log(g.d / c.d) * k); c.yaw += (g.yaw - c.yaw) * k; c.pitch += (g.pitch - c.pitch) * k; c.fov += (g.fov - c.fov) * k; }
    let pos = this.v, q = this.q, fov = c.fov; const E = this.e ||= new THREE.Euler(0, 0, 0, 'YXZ');
    if (this.mode !== 'orbit' && tr) { const f = this.f = tr.frame(this.mode, this.f || {}); // {x,y,z,h,pitch,roll}
      if (orbits(this.mode)) { const high = this.mode === 'drone'; let near = 1e9; for (const st of ctx.line.stations) near = min(near, Math.abs(st.s - tr.s - tr.dir * 60)); const roof = f.under || (ctx.under && !f.under) ? 1 : high ? 0 : 1 - ss(230, 420, near); // under a station roof or in a tunnel: come in low, close and along the track
        const sg = c.yaw < 0 ? -1 : 1, cd = lerp(c.d, min(c.d, f.under ? 16 : 30), roof), cq = lerp(c.pitch, clamp(c.pitch, -.02, .06), roof), y = f.h + lerp(c.yaw + (high && !this.reduced ? sin(ctx.clock.t * .07) * .22 : 0), sg * (Math.abs(c.yaw) > PI / 2 ? PI - .2 : .2), roof), cp = cos(cq); pos.set(f.x - sin(y) * cp * cd, f.y + 2 + sin(cq) * cd, f.z + cos(y) * cp * cd); q.setFromEuler(E.set(-cq, -y, 0)); const gy = ctx.groundAt ? ctx.groundAt(pos.x, pos.z) + 1.2 : 0; if (!f.under && pos.y < gy) pos.y = gy; }
      else { const l = this.look, e = this.seen, k = 1 - exp(-dt * 16); e.yaw += (l.yaw - e.yaw) * k; e.pitch += (l.pitch - e.pitch) * k; e.z += (l.z - e.z) * k; pos.set(f.x, f.y, f.z); q.setFromEuler(E.set(clamp(f.pitch + e.pitch, -1.5, 1.5), -(f.h) + e.yaw, f.roll || 0)); fov = (this.mode === 'cab' ? 62 : this.mode === 'nose' ? 66 : this.mode === 'track' ? f.fov : f.fov || 58) * e.z; } }
    else { const cp = cos(c.pitch), y0 = c.y * uniforms.uExag.value; pos.set(c.x - sin(c.yaw) * cp * c.d, y0 + sin(c.pitch) * c.d, c.z + cos(c.yaw) * cp * c.d); q.setFromEuler(E.set(-c.pitch, -c.yaw, 0)); if (ctx.groundAt && !this.under) { const gy = ctx.groundAt(pos.x, pos.z) * uniforms.uExag.value + 1.5; if (pos.y < gy) pos.y = gy; } }
    if (this.blend < 1) { this.blend = min(1, this.blend + dt / 1.6); const k = ease(this.blend); pos.lerpVectors(this.from.p, this.mode === 'orbit' ? pos : pos, k); q.slerpQuaternions(this.from.q, q.clone(), k); fov = lerp(this.from.fov, fov, k); }
    const alt = max(1, pos.y); uniforms.uExag.value = lerp(1, 7, ss(log(6e3), log(1.6e5), log(alt)));
    ctx.setCamera(pos.x, pos.y, pos.z); const cam = ctx.camera; cam.quaternion.copy(q); if (Math.abs(cam.fov - fov) > .001) { cam.fov = fov; cam.updateProjectionMatrix(); }
    { const I = this.inset, S = this.shift, W = innerWidth, H = innerHeight, gx = (I.r - I.l) / 2, gy = (I.b - I.t) / 2, k = this.reduced || !S.w ? 1 : 1 - exp(-dt * 6), x = Math.abs(gx - S.x) < .3 ? gx : S.x + (gx - S.x) * k, y = Math.abs(gy - S.y) < .3 ? gy : S.y + (gy - S.y) * k; // the subject sits in the middle of what is left uncovered
      if (x !== S.x || y !== S.y || W !== S.w || H !== S.h) { S.x = x; S.y = y; S.w = W; S.h = H; cam.setViewOffset(W, H, x, y, W, H); } }
    this.alt = alt; const n = ctx.line.nearest(c.x, c.z); this.s = this.mode === 'orbit' || !tr ? n.s : tr.s; this.off = n.d;
  }
}
