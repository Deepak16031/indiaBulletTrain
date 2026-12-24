// The party coach in 3D: the inside of one standard coach (public/models/coach.glb, made by assets/src/coach.py) with people in the bay.
//
//   const c = await createCoach(ctx)     loads the model once and adds c.root to ctx.train.inner (hidden until somebody enters)
//   c.root, c.car                        the group, and the car of the train it stands in (4)
//   c.enter(seat)                        sets ctx.train.coach and ctx.director.lookLimit; the camera mode stays as it is ('window' shows the coach)
//   c.leave()                            clears both and hides the coach
//   c.view(name, seat)                   'seat' (across the table), 'window' (out of the nearest window), 'aisle' (the examiner's view of the bay),
//                                        'pantry' (from behind the counter), 'bay' (over the shoulders, for the souvenir). Eases 0.6 s unless ctx.director.reduced
//   c.setPeople(list)                    [{ seat: 1..8, hue: 0..360, role: null | 'driver' | 'tt' | 'pantry', sim, standing }]; only the figures are rebuilt
//   c.speak(seat, level)                 0..1: the head nods, a soft ring shows around it, the others turn towards the speaker
//   c.tag(seat, out)                     writes { x, y, visible } in CSS pixels, a little above that person's head; returns out
//   c.act(kind, seat)                    'chai' (a steel glass on the table for a while), 'ticket' (holds up a slip), 'wave', 'stamp' (the slip lands on the table)
//   c.update(dt), c.dispose()
//
// Seats 1..8 are the bay: 1, 3, 5 face forward and 2, 4, 6 face them across the table on the three-seat side (1 and 2 at the window);
// 7 and 8 are the aisle seats across the aisle. The driver is in the cab: their cap lies on the seat. The examiner ('tt') stands in the
// aisle at the bay, the pantry person behind the counter. A figure closer than half a metre to the eye is not drawn (that is you).
//
// One shader for everything solid: uv.x picks the look, the vertex colour carries baked light (r crevices, g daylight through the
// windows, b the ceiling lamps), so there are no lights and no shadows at run time. Seats and figures are instanced.
import * as THREE from 'three';
const { sin, cos, min, max, abs, exp, PI, atan2, tan, atan, hypot } = Math, HP = PI / 2, clamp = (v, a, b) => max(a, min(b, v)), ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
// name: [colour, shine, glow, kind]; kind 1 = the person's colour, 2 = a pale shade of it (head, hands), 3 = a dark shade (trousers), 4 = lit from behind (blinds)
const LOOKS = {
  accent: [0xe8862a, .1], apron: [0xf2efe6, 0], armrest: [0x2a2c30, .25], bag_grey: [0x6b7078, .1], bag_olive: [0x5c6440, .05], bag_red: [0x9c2f2b, .1], bag_tan: [0xb08a5a, .05], blind: [0xd9d2c0, 0, 0, 4],
  bottle_o: [0xe07a1f, .5], bottle_w: [0xbfd8e6, .6], cabinet: [0xc9c4b8, .1], cap_black: [0x17181b, .2], cap_navy: [0x1b2a4a, .2], carpet: [0x2c3a55, 0], carton: [0xb58f5e, 0], ceiling: [0xf4f2ec, .05],
  chai: [0xa8683a, .3], cloth: [0xefe6d2, 0], cloth_p: [0xffffff, 0, 0, 1], counter: [0xe9e4d8, .35], deck: [0x4a4d52, .1], door: [0xd8d9da, .2], door_g: [0xc4c7ca, .2], door_wc: [0xcfcbc0, .15],
  ext_red: [0xc2281f, .3], floor: [0x5a534c, .12], frost: [0xdce6ea, .2], glass: [0xbfd0d0, .5], gloss: [0x0c0d10, .9], gold: [0xc9a23a, .5], grille: [0x3a3c40, .1], ink: [0x1b2233, .1],
  kick: [0x8a8d90, .2], lamp: [0xfff1d6, 0, 3.2], lamp2: [0xffe9c4, 0, 2.2], led_green: [0x3be07a, 0, 2.4], mirror: [0x9fb3bf, .9], navy: [0x1f2e4d, .1], net: [0x2b2d31, 0], paper: [0xf3f0e8, 0],
  pod: [0xdad7cf, .15], rack_top: [0xb9b4a8, .1], rubber: [0x1a1b1d, .1], samosa: [0xc98a3c, 0], seam: [0xa9a69c, 0], seat: [0x3c5a7a, 0], seat_shell: [0xc8c6c0, .2], shoe_p: [0x2a2422, .1],
  sign_blue: [0x1f5fa8, .2], skin_p: [0xffffff, 0, 0, 2], smoke: [0x30363c, .6], steel: [0xb4b8bc, .7], steel_dark: [0x54585d, .5], table: [0xe6dfd0, .35], tin_green: [0x2f6b4a, .4], tin_red: [0xa8322c, .4],
  tray: [0xd2d0ca, .2], trolley: [0x9aa0a6, .5], trouser_p: [0xffffff, 0, 0, 3], wall: [0xe9e7e0, .08], wood: [0xa8733f, .15], yellow: [0xf2c230, .1],
};
const VS = n => /* glsl */`
attribute vec4 color; uniform vec4 uPal[${n}]; uniform vec4 uPar[${n}]; uniform mat4 uCarInv;
varying vec3 vBase; varying vec3 vPar; varying vec3 vBake; varying vec3 vP; varying vec3 vN; varying vec4 vHead; varying vec3 vWho;
void main() {
  int i = int(uv.x * ${n}.0); vec3 col = uPal[i].rgb; vec4 par = uPar[i]; vec3 tint = vec3(1.0); vHead = vec4(0.0); vWho = vec3(0.0);
  #ifdef USE_INSTANCING_COLOR
    tint = instanceColor;
  #endif
  if (par.z > 2.5 && par.z < 3.5) col = tint * .16 + vec3(.012, .013, .018); else if (par.z > 1.5 && par.z < 2.5) { // skin: everybody has their own tone, hair and hairline, always the same for the same seat
    vWho = fract(sin(vec3(dot(floor(tint * 40.0), vec3(12.99, 78.23, 37.72))) * vec3(1.0, 1.7, 2.3)) * 437.585); col = vWho.x < .5 ? mix(vec3(.20, .078, .034), vec3(.46, .215, .105), vWho.x * 2.0) : mix(vec3(.46, .215, .105), vec3(.70, .40, .235), vWho.x * 2.0 - 1.0);
    #ifndef USE_INSTANCING_COLOR
      col = vec3(.46, .215, .105);
    #endif
    float hl = length(position); vHead = vec4(position, step(.1, hl) * step(hl, .125)); } else if (par.z > .5 && par.z < 1.5) col = tint;
  vBase = col; vPar = par.xyz; vBake = vec3(color.r, color.g * color.g, color.b * color.b);
  vec4 q = vec4(position, 1.0); vec3 nn = normal;
  #ifdef USE_INSTANCING
    q = instanceMatrix * q; nn = mat3(instanceMatrix) * nn;
  #endif
  mat4 toCar = uCarInv * modelMatrix; vP = (toCar * q).xyz; vN = mat3(toCar) * nn;
  vec3 transformed = position;
  #include <project_vertex>
}`;
const FS = /* glsl */`
uniform vec3 uSky; uniform vec3 uLamp; uniform vec3 uSun; uniform vec3 uSunDir; uniform vec3 uEye; uniform float uGlow;
varying vec3 vBase; varying vec3 vPar; varying vec3 vBake; varying vec3 vP; varying vec3 vN; varying vec4 vHead; varying vec3 vWho;
// a face drawn on the round head: it looks along +z. Simple on purpose, like a good badge
vec3 face(vec3 skin) {
  vec3 d = normalize(vHead.xyz); float x = abs(d.x), e = max(fwidth(d.y), .012);
  float side = mix(-.12, -.62, step(.45, vWho.y)), line = mix(side, .50 + .10 * cos(d.x * 4.0 + vWho.z * 6.0), smoothstep(.05, .62, d.z)); // short or long at the back, and a hairline in front
  vec3 hair = mix(vec3(.012, .009, .008), vec3(.05, .026, .014), vWho.z); vec3 c = mix(skin, hair, smoothstep(line - e, line + e, d.y));
  if (d.z > 0.0) {
    c = mix(c, skin * vec3(.92, .72, .68), .5 * (1.0 - smoothstep(.10, .24, length(vec2(x - .46, d.y + .22))))); // cheeks
    c = mix(c, hair, (1.0 - smoothstep(-e, e, abs(d.y - .235 + x * x * .22) - .024)) * step(.17, x) * (1.0 - step(.47, x))); // brows
    c = mix(c, vec3(.008), 1.0 - smoothstep(-e, e, length(vec2(x - .315, (d.y - .06) * .74)) - .062)); c = mix(c, vec3(.9), 1.0 - smoothstep(-e, e, length(vec2(d.x - sign(d.x) * .295, d.y - .09)) - .018)); // eyes, with a light in them
    c = mix(c, skin * .62, (1.0 - smoothstep(-e, e, length(vec2(d.x, (d.y + .13) * 1.5)) - .045)) * .6); // nose
    c = mix(c, skin * vec3(.42, .22, .20), (1.0 - smoothstep(-e, e, abs(d.y + .36 - d.x * d.x * 1.3) - .020)) * (1.0 - smoothstep(.22, .27, x))); // a small smile
  }
  return c;
}
void main() {
  vec3 N = normalize(vN), V = normalize(uEye - vP); float ao = vBake.r; vec3 vCol = vHead.w > .5 ? face(vBase) : vBase;
  vec3 L = (uSky * vBake.g + uLamp * vBake.b) * (.5 + .5 * ao);
  // the sun through the side windows: follow the ray back to the wall and see whether it meets an opening
  if (uSunDir.y > .03 && abs(uSunDir.x) > .08) {
    float t = (sign(uSunDir.x) * 1.56 - vP.x) / uSunDir.x; vec3 h = vP + uSunDir * t; float u = mod(h.z - 5.55, 1.97);
    float w = smoothstep(1.955, 2.01, h.y) * (1.0 - smoothstep(2.70, 2.755, h.y)) * smoothstep(0.0, .06, u) * (1.0 - smoothstep(1.44, 1.50, u)) * step(-6.3, h.z) * step(h.z, 7.1);
    L += uSun * w * max(dot(N, uSunDir), 0.0) * (1.0 - smoothstep(1.3, 2.8, t)) * (.35 + .65 * ao);
  }
  if (vPar.z > 3.5) L += uSky * .55;
  float fr = pow(1.0 - max(dot(N, V), 0.0), 4.0);
  vec3 col = vCol * L + vCol * vPar.y * uGlow + vPar.x * fr * (uSky * (.15 + vBake.g) * .6 + uLamp * vBake.b * 1.2);
  gl_FragColor = vec4(col, 1.0);
}`;
const GLASS_VS = /* glsl */`uniform mat4 uCarInv; varying vec3 vP; varying vec3 vN; void main() { mat4 toCar = uCarInv * modelMatrix; vP = (toCar * vec4(position, 1.0)).xyz; vN = mat3(toCar) * normal; vec3 transformed = position;
#include <project_vertex>
}`;
const GLASS_FS = /* glsl */`uniform vec3 uRefl; uniform float uA; uniform vec3 uEye; varying vec3 vP; varying vec3 vN; void main() { float fr = pow(1.0 - abs(dot(normalize(vN), normalize(uEye - vP))), 3.0); float band = .75 + .25 * sin(vP.z * 3.19 + vP.y * 2.0); gl_FragColor = vec4(uRefl * (.5 + 1.6 * fr) * band, min(.9, uA + fr * .3)); }`;
const RING_VS = /* glsl */`varying vec2 vU; varying vec3 vC; void main() { vU = uv - .5; vC = instanceColor; vec3 transformed = position;
#include <project_vertex>
}`;
const RING_FS = /* glsl */`uniform float uK; varying vec2 vU; varying vec3 vC; void main() { float r = length(vU) * 2.0; float a = smoothstep(.62, .76, r) * (1.0 - smoothstep(.80, .98, r)); gl_FragColor = vec4(vC * uK, a); }`;
const VIEWS = { seat: [70, 1.9, -.6, .45], window: [60, .9, -.5, .4], aisle: [76, 1.5, -.6, .4], pantry: [68, 1.2, -.5, .35], bay: [64, .6, -.3, .3] }; // field of view, then how far the look may turn: yaw, pitch down, pitch up

export async function createCoach(ctx) {
  if (!ctx.train) await ctx.need?.('train');
  const kit = await ctx.loadModel('coach'), src = kit.getObjectByName('coach') || kit, names = src.userData.palette.split(','), plan = JSON.parse(src.userData.plan), n = names.length, D = ctx.director;
  const root = new THREE.Group(); root.name = 'coach'; root.visible = false; for (const c of [...src.children]) root.add(c);
  const pal = new Float32Array(n * 4), par = new Float32Array(n * 4), tmpC = new THREE.Color(); names.forEach((k, i) => { const [hex, shine = 0, glow = 0, kind = 0] = LOOKS[k] || [0xff00ff]; tmpC.setHex(hex); pal.set([tmpC.r, tmpC.g, tmpC.b, 1], i * 4); par.set([shine, glow, kind, 0], i * 4); });
  const v3 = () => ({ value: new THREE.Vector3() }), U = { uPal: { value: pal }, uPar: { value: par }, uCarInv: { value: new THREE.Matrix4() }, uSky: v3(), uLamp: v3(), uSun: v3(), uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uEye: v3(), uGlow: { value: 1 } };
  const solid = new THREE.ShaderMaterial({ uniforms: U, vertexShader: VS(n), fragmentShader: FS }), GU = { uCarInv: U.uCarInv, uEye: U.uEye, uRefl: v3(), uA: { value: .05 } };
  const glass = new THREE.ShaderMaterial({ uniforms: GU, vertexShader: GLASS_VS, fragmentShader: GLASS_FS, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const RU = { uK: { value: 1 } }, ringMat = new THREE.ShaderMaterial({ uniforms: RU, vertexShader: RING_VS, fragmentShader: RING_FS, transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending });
  const take = k => { const o = root.getObjectByName(k); o?.removeFromParent(); return o; }, spot = (k, d) => { const o = root.getObjectByName(k); return o ? o.position.clone() : new THREE.Vector3(...d); };
  const G = {}; for (const k of ['seat_std', 'seat_std_lod', 'pawn_seated', 'pawn_standing', 'pawn_head', 'prop_cap_driver', 'prop_cap_tt', 'prop_clipboard', 'prop_apron', 'prop_tray', 'prop_chai', 'prop_ticket', 'prop_hand']) G[k] = take(k).geometry;
  root.traverse(o => { if (!o.isMesh) return; const gl = /glass/.test(o.name); o.material = gl ? glass : solid; o.renderOrder = gl ? 955 : -20; o.castShadow = o.receiveShadow = false; });
  const inst = (geo, count, tint, mat = solid) => { const m = new THREE.InstancedMesh(geo, mat, count); m.count = 0; m.frustumCulled = false; m.renderOrder = -20; m.castShadow = m.receiveShadow = false; if (tint) m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(count * 3).fill(1), 3); root.add(m); return m; };
  const one = k => { const m = new THREE.Mesh(G[k], solid); m.renderOrder = -20; m.visible = false; m.matrixAutoUpdate = false; m.frustumCulled = false; root.add(m); return m; };
  const M = new THREE.Matrix4(), M2 = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), V = new THREE.Vector3(), W = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1), S3 = new THREE.Vector3(), col = new THREE.Color(), WHITE = new THREE.Color(1, 1, 1);
  // ---- seats: the full one near the eye, the simple one further away
  const seats = plan.seats, FL = plan.floor, sNear = inst(G.seat_std, seats.length), sFar = inst(G.seat_std_lod, seats.length);
  function splitSeats(eye) { let a = 0, b = 0; for (const [x, z, f] of seats) { M.makeRotationY(f > 0 ? 0 : PI).setPosition(x, FL, z); if (hypot(x - eye.x, z - eye.z) < 4.4) sNear.setMatrixAt(a++, M); else sFar.setMatrixAt(b++, M); } sNear.count = a; sFar.count = b; sNear.instanceMatrix.needsUpdate = sFar.instanceMatrix.needsUpdate = true; }
  // ---- people
  const [TY, TZ] = plan.table, HS = plan.head_seated, HT = plan.head_standing, pTT = spot('spot_examiner_1', [plan.aisle, FL, TZ]), pPan = spot('spot_pantry_staff', [1.06, FL, 8.95]);
  const P = []; for (let i = 0; i <= 8; i++) P.push({ on: false, seat: i, hue: 0, role: null, sim: false, stand: false, away: false, hidden: false, x: 0, y: 0, z: 0, ry: 0, head: new THREE.Vector3(), hi: -1, level: 0, lvl: 0, hy: 0, tint: new THREE.Color(1, 1, 1) });
  const sit = inst(G.pawn_seated, 8, true), stand = inst(G.pawn_standing, 8, true), heads = inst(G.pawn_head, 8, true), rings = inst(new THREE.PlaneGeometry(.62, .62), 8, true, ringMat); rings.renderOrder = 960;
  const capD = inst(G.prop_cap_driver, 8), capT = one('prop_cap_tt'), clip = one('prop_clipboard'), apron = one('prop_apron'), tray = one('prop_tray'), chai = inst(G.prop_chai, 8), ticket = one('prop_ticket'), hand = inst(G.prop_hand, 1, true);
  const chaiT = new Float32Array(9), gest = { kind: '', seat: 0, t: 0 }; let my = 0, inside = false, viewName = '', t = 0, speaker = 0;
  const base = s => plan.bay[clamp(s, 1, 8) - 1];
  function place(p) { const [x, z, f] = base(p.seat); p.away = p.role === 'driver'; p.stand = p.role === 'tt' || p.role === 'pantry' || (p.standing && !p.away);
    if (p.role === 'tt') { p.x = pTT.x; p.z = pTT.z; p.ry = HP; } else if (p.role === 'pantry') { p.x = pPan.x; p.z = pPan.z; p.ry = -HP; } else if (p.stand) { p.x = plan.aisle; p.z = z; p.ry = x > plan.aisle ? HP : -HP; } else { p.x = x; p.z = z; p.ry = f > 0 ? 0 : PI; }
    p.y = FL; const h = p.stand ? HT : HS; if (p.away) p.head.set(x, FL + .62, z); else p.head.set(h[0], h[1], h[2]).applyAxisAngle(V.set(0, 1, 0), p.ry).add(V.set(p.x, p.y, p.z)); }
  function figures() { let a = 0, b = 0, h = 0, d = 0, c = 0; capT.visible = clip.visible = apron.visible = tray.visible = false; const eye = tgt.eye;
    for (const p of P) { p.hi = -1; if (!p.on) continue; p.hidden = !p.away && hypot(p.head.x - eye.x, p.head.z - eye.z) < .5 && abs(p.head.y - eye.y) < .7;
      if (p.away) { M.makeRotationY(.5).setPosition(p.head.x, FL + .42, p.head.z + .02); capD.setMatrixAt(d++, M); continue; } if (p.hidden) continue;
      M.makeRotationY(p.ry).setPosition(p.x, p.y, p.z); const im = p.stand ? stand : sit, k = p.stand ? b++ : a++; im.setMatrixAt(k, M); im.setColorAt(k, p.tint); p.hi = h; heads.setColorAt(h++, p.tint);
      if (p.role === 'tt') { clip.matrix.copy(M); capT.visible = clip.visible = true; } else if (p.role === 'pantry') { apron.matrix.copy(M); tray.matrix.copy(M); apron.visible = tray.visible = true; } }
    for (let s = 1; s <= 8; s++) if (chaiT[s] > 0) { const [x, z, f] = base(s); M.makeTranslation(x + .07 * f, TY, TZ - f * .11); chai.setMatrixAt(c++, M); }
    sit.count = a; stand.count = b; heads.count = h; capD.count = d; chai.count = c; for (const m of [sit, stand, heads, capD, chai]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; } }
  function setPeople(list) { for (const p of P) p.on = false; for (const q of list || []) { const p = P[q.seat]; if (!p || !q.seat) continue; p.on = true; p.hue = q.hue || 0; p.role = q.role || null; p.sim = !!q.sim; p.standing = !!q.standing; p.tint.setHSL(((p.hue % 360) + 360) % 360 / 360, p.sim ? .22 : .58, p.sim ? .52 : .46); place(p); } for (const p of P) if (!p.on) p.level = p.lvl = 0; figures(); }
  // ---- views. Yaw turns right (towards -X) from the direction of travel, as world/train.js reads it
  const state = { root, car: 4, eye: new THREE.Vector3(1.2, FL + 1.2, 0), yaw: 0, pitch: 0, fov: 70 }, from = { eye: new THREE.Vector3(), yaw: 0, pitch: 0 }, tgt = { eye: new THREE.Vector3(1.2, FL + 1.2, 0), yaw: 0, pitch: 0, fov: 70, lim: [1.9, -.6, .45] }; let ease = 1;
  const yawTo = (dx, dz) => atan2(-dx, dz);
  function pose(name, s) { const [x, z, f] = base(s || my || 1), v = VIEWS[name] || VIEWS.seat, sx = x > plan.aisle ? 1 : -1, e = tgt.eye; tgt.fov = v[0]; tgt.lim = [v[1], v[2], v[3]];
    if (name === 'window') { e.set(sx * 1.0, FL + 1.17, z + (TZ - z) * .55); tgt.yaw = yawTo(sx * .93, .36); tgt.pitch = -.03; }
    else if (name === 'aisle') { e.set(plan.aisle - .22, FL + 1.62, TZ - .02); tgt.yaw = yawTo(1, .02); tgt.pitch = -.30; }
    else if (name === 'pantry') { e.set(pPan.x + .04, FL + 1.56, pPan.z - .33); tgt.yaw = 2.12; tgt.pitch = -.24; } // beside the urn, clear of the display fridge
    else if (name === 'bay') { e.set(-.66, FL + 1.80, TZ - 1.62); tgt.yaw = yawTo(.74, .67); tgt.pitch = -.38; }
    else { e.set(x, FL + 1.20, z - f * .06); const cx = sx > 0 ? .62 : .1; tgt.yaw = yawTo(cx - x, TZ + f * .5 - e.z); tgt.pitch = -.14; } }
  function view(name, s) { if (s) my = s; viewName = VIEWS[name] ? name : 'seat'; from.eye.copy(state.eye); from.yaw = state.yaw; from.pitch = state.pitch; pose(viewName, my); ease = D.reduced || !inside || !root.visible ? 1 : 0;
    if (inside) { D.lookLimit = tgt.lim; if (D.look) D.look.yaw = D.look.pitch = 0; } splitSeats(tgt.eye); figures(); if (ease >= 1) settle(1); }
  function settle(k) { const e = ss(0, 1, k); let d = (tgt.yaw - from.yaw) % (2 * PI); if (d > PI) d -= 2 * PI; else if (d < -PI) d += 2 * PI; state.eye.lerpVectors(from.eye, tgt.eye, e); state.yaw = from.yaw + d * e; state.pitch = from.pitch + (tgt.pitch - from.pitch) * e; }
  function enter(s) { my = s || my || 1; inside = true; if (ctx.train) ctx.train.coach = state; view(viewName || 'seat', my); ease = 1; settle(1); D.lookLimit = tgt.lim; }
  function leave() { inside = false; if (ctx.train?.coach === state) ctx.train.coach = null; D.lookLimit = null; root.visible = false; }
  // ---- pictures: the displays, the menu, the coach number and the row numbers, all on one sheet
  const pic = (() => { const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 256; const g = cv.getContext('2d'), F = (px, w = 600) => `${w} ${px}px "Anek Latin", system-ui, sans-serif`; g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 256); g.textBaseline = 'middle';
    const cell = {}, box = (k, x, y, w, h, bg) => { cell[k] = [x, y, w, h]; g.fillStyle = bg; g.fillRect(x, y, w, h); };
    box('info_f', 0, 0, 512, 72, '#0b0b0d'); g.fillStyle = '#ffb43a'; g.font = F(34); g.textAlign = 'center'; g.fillText('Coach 5  ·  Refreshments ahead', 256, 38);
    box('info_r', 512, 0, 512, 72, '#0b0b0d'); g.fillStyle = '#ffb43a'; g.fillText('Coach 5  ·  Luggage and crew desk', 768, 38);
    box('route', 0, 72, 512, 44, '#101418'); g.strokeStyle = '#e8e6df'; g.lineWidth = 3; g.beginPath(); g.moveTo(24, 94); g.lineTo(488, 94); g.stroke(); for (let i = 0; i < 12; i++) { g.fillStyle = i < 5 ? '#3be07a' : '#e8e6df'; g.beginPath(); g.arc(24 + i * 42.2, 94, i === 4 ? 9 : 6, 0, 7); g.fill(); }
    box('menu', 0, 116, 368, 128, '#1c2430'); g.textAlign = 'left'; g.fillStyle = '#e8862a'; g.font = F(26, 800); g.fillText('REFRESHMENTS', 16, 138); g.font = F(22); g.fillStyle = '#f3eee0'; [['Chai', '20'], ['Coffee', '30'], ['Samosa', '25'], ['Water', '15']].forEach(([a, b], i) => { const x = 16 + (i % 2) * 180, y = 176 + (i >> 1) * 36; g.fillText(a, x, y); g.textAlign = 'right'; g.fillText('₹' + b, x + 156, y); g.textAlign = 'left'; });
    box('coachno', 372, 116, 128, 128, '#1f2e4d'); g.fillStyle = '#fff'; g.font = F(92, 800); g.textAlign = 'center'; g.fillText('5', 436, 186);
    for (let r = 0; r < plan.rows; r++) for (let s = 0; s < 2; s++) { const i = r * 2 + s, x = 512 + (i % 7) * 72, y = 116 + (i / 7 | 0) * 30; box(`row${r}_${s}`, x, y, 70, 28, '#5a3d22'); g.fillStyle = '#f6ead2'; g.font = F(19, 800); g.fillText(`${r + 1} ${s ? 'D E' : 'A B C'}`, x + 35, y + 15); }
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; const pos = [], uv = [], idx = []; let k = 0;
    const quad = (c, r, u, key) => { const q = cell[key]; if (!q) return; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { pos.push(c.x + r.x * a + u.x * b, c.y + r.y * a + u.y * b, c.z + r.z * a + u.z * b); uv.push((q[0] + (a + 1) / 2 * q[2]) / 1024, 1 - (q[1] + (1 - b) / 2 * q[3]) / 256); } idx.push(k, k + 1, k + 2, k, k + 2, k + 3); k += 4; };
    const R = new THREE.Vector3(), Up = new THREE.Vector3(), C = new THREE.Vector3(); root.traverse(o => { const m = /^pl_(info_f|info_r|route|menu|coachno)/.exec(o.name); if (!m) return; R.set(o.scale.x / 2, 0, 0).applyQuaternion(o.quaternion); Up.set(0, o.scale.y / 2, 0).applyQuaternion(o.quaternion); C.set(0, 0, .002).applyQuaternion(o.quaternion).add(o.position); quad(C, R, Up, m[1]); });
    const L = plan.rowlabel; for (let r = 0; r < plan.rows; r++) for (let s = 0; s < 2; s++) { const sg = s ? -1 : 1; quad(C.set(sg * (L.x - .0015), L.y, seats[r * 5][1]), R.set(0, 0, sg * L.w / 2), Up.set(0, L.h / 2, 0), `row${r}_${s}`); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx);
    const mat = new THREE.MeshBasicMaterial({ map: tex, fog: false }), mesh = new THREE.Mesh(geo, mat); mesh.renderOrder = -19; mesh.frustumCulled = false; root.add(mesh); return { mat, tex, geo }; })();
  ctx.train.inner.add(root); pose('seat', 1); settle(1); splitSeats(tgt.eye); figures();
  // ---- every frame: the light of the day outside, the lamps, heads and hands
  let skyK = 1, lampK = .5; const sunD = new THREE.Vector3(), cam = ctx.camera;
  function headAt(p, extraYaw, nod) { E.set(nod, p.ry + extraYaw, 0); Q.setFromEuler(E); return M.compose(p.head, Q, ONE); }
  function update(dt) {
    t += dt; if (ease < 1) { ease = min(1, ease + dt / .6); settle(ease); } const a = cam.aspect || 1.6; state.fov = a >= 1.3 ? tgt.fov : min(96, 2 * atan(tan(tgt.fov * PI / 360) * min(2.2, (1.3 / a) ** .75)) * 180 / PI);
    let dirty = false; for (let s = 1; s <= 8; s++) if (chaiT[s] > 0 && (chaiT[s] -= dt) <= 0) dirty = true; if (dirty) figures();
    if (!root.visible) return;
    const T = ctx.train, env = ctx.env, e = env.exposure || 1.85, K = 1 / e, nt = env.night || 0, un = !!ctx.under, Gd = env.ground || [3, 3, 3]; root.updateMatrixWorld(true); U.uCarInv.value.copy(root.matrixWorld).invert(); U.uEye.value.copy(cam.position).applyMatrix4(U.uCarInv.value);
    let st = 1e9; for (const q of ctx.line.stations) st = min(st, abs(q.s - T.s)); const roof = 1 - ss(150, 230, st); skyK += ((un ? 0 : 1 - .45 * roof) - skyK) * (1 - exp(-dt * 5)); if (skyK < .004) skyK = 0;
    lampK += (max(nt, un ? 1 : 0, roof * .4) - lampK) * (1 - exp(-dt * 3)); const dark = max(nt, 1 - skyK);
    U.uSky.value.set(Gd[0], Gd[1], Gd[2]).multiplyScalar(1.9 * skyK); U.uLamp.value.set(1, .80, .58).multiplyScalar(K * (.75 + 1.05 * lampK)); U.uGlow.value = K * (.7 + .5 * lampK);
    sunD.copy(ctx.sun?.position || env.sunDir || V.set(0, 1, 0)).normalize().applyQuaternion(Q.copy(root.quaternion).invert()); U.uSunDir.value.copy(sunD); const sc = env.sunColor; if (sc) U.uSun.value.set(sc.r, sc.g, sc.b).multiplyScalar(.75 * skyK * (1 - nt) * (env.sunVisible ?? 1)); else U.uSun.value.set(0, 0, 0);
    GU.uRefl.value.set(1, .82, .62).multiplyScalar(K * .5); GU.uA.value = .04 + .30 * dark; RU.uK.value = K * 1.5; pic.mat.color.setScalar(K * (.55 + .35 * dark));
    // heads: nod when speaking, turn towards whoever speaks
    let top = 0; speaker = 0; for (const p of P) { if (!p.on) continue; p.lvl += (p.level - p.lvl) * (1 - exp(-dt * 10)); if (p.lvl > top + .02) { top = p.lvl; speaker = p.seat; } } let r = 0; Q2.copy(root.quaternion).invert().multiply(cam.quaternion);
    for (const p of P) { if (!p.on || p.hi < 0) continue; let want = 0; if (speaker && speaker !== p.seat && top > .1) { const q = P[speaker]; want = atan2(q.head.x - p.head.x, q.head.z - p.head.z) - p.ry; want = clamp(((want + PI) % (2 * PI) + 2 * PI) % (2 * PI) - PI, -1.1, 1.1); } p.hy += (want - p.hy) * (1 - exp(-dt * 4));
      const nod = p.lvl > .02 ? (.05 + .07 * sin(t * 9 + p.seat)) * p.lvl : 0; heads.setMatrixAt(p.hi, headAt(p, p.hy, nod)); if (p.role === 'tt') capT.matrix.copy(M);
      if (p.lvl > .03) { const s = 1 + .08 * sin(t * 7); rings.setMatrixAt(r, M2.compose(p.head, Q2, S3.set(s, s, s))); rings.setColorAt(r++, col.copy(p.tint).lerp(WHITE, .35).multiplyScalar(min(1, p.lvl * 1.6))); } }
    heads.instanceMatrix.needsUpdate = true; rings.count = r; if (r) { rings.instanceMatrix.needsUpdate = true; rings.instanceColor.needsUpdate = true; }
    // one gesture at a time
    hand.count = 0; ticket.visible = false; if (gest.kind) { gest.t += dt; const p = P[gest.seat], g = gest.t, [x, z, f] = base(gest.seat);
      if (g > 3 || !p?.on) gest.kind = ''; else if (gest.kind === 'stamp') { const s = 1 + .9 * exp(-g * 9); E.set(-HP, (f > 0 ? 0 : PI) + .25, 0); ticket.matrix.compose(V.set(x - .06 * f, TY + .004 + .25 * exp(-g * 14), TZ - f * .12), Q.setFromEuler(E), S3.set(s, s, s)); ticket.visible = true; }
      else if (!p.hidden && !p.away) { const up = ss(0, .3, g) * (1 - ss(2.6, 3, g)), wave = gest.kind === 'wave', sway = wave ? sin(g * 11) * .5 : 0; E.set(0, p.ry, sway); Q.setFromEuler(E); V.set(wave ? .30 : .24, (p.stand ? .05 : -.02) - .35 * (1 - up), wave ? .06 : .20).applyAxisAngle(W.set(0, 1, 0), p.ry).add(p.head);
        hand.setMatrixAt(0, M.compose(V, Q, ONE)); hand.setColorAt(0, p.tint); hand.count = 1; hand.instanceMatrix.needsUpdate = hand.instanceColor.needsUpdate = true; if (!wave) { V.y += .15; ticket.matrix.compose(V, Q, ONE); ticket.visible = true; } } }
  }
  function speak(s, level) { const p = P[s]; if (p) p.level = clamp(level || 0, 0, 1); }
  function tag(s, out) { const p = P[s]; out.visible = false; if (!root.visible || !p || !p.on || p.hidden) return out; V.copy(p.head); V.y += p.away ? .12 : .24; V.applyMatrix4(root.matrixWorld); W.copy(V).applyMatrix4(cam.matrixWorldInverse); if (W.z > -.25) return out; V.project(cam); if (abs(V.x) > 1.02 || abs(V.y) > 1.02) return out;
    const c = ctx.renderer.domElement; out.x = (V.x * .5 + .5) * c.clientWidth; out.y = (.5 - V.y * .5) * c.clientHeight; out.visible = true; return out; }
  function act(kind, s) { if (!P[s]) return; if (kind === 'chai') { chaiT[s] = 40; figures(); } else if (kind === 'ticket' || kind === 'wave' || kind === 'stamp') { gest.kind = kind; gest.seat = s; gest.t = 0; } }
  function dispose() { leave(); root.removeFromParent(); for (const m of [solid, glass, ringMat, pic.mat]) m.dispose(); pic.tex.dispose(); pic.geo.dispose(); rings.geometry.dispose(); for (const m of [sNear, sFar, sit, stand, heads, rings, capD, chai, hand]) m.dispose(); }
  return { root, car: state.car, enter, leave, view, setPeople, speak, tag, act, update, dispose };
}
