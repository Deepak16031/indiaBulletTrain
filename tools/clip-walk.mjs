// The walk through the party train for tools/clip.mjs: one shot from the front window through all eight coaches to the rear window.
//   node tools/serve.mjs 5081   and then   node tools/clip.mjs walk --url http://localhost:5081      writes shots/kit/line508-coaches-vertical.mp4 and its small copy
// Nobody is on the line: the coach is opened by itself (coachFor), never a party, so there is no session, no microphone and no other rider. All passengers are placed here.
export const WALK = { out: 'shots/kit/line508-coaches-vertical.mp4', blur: 6 /* pictures for one frame */, shutter: .45 /* of the frame it is open */, sec: 21.8, walk: 18.2 /* then the camera stands at the rear window */, card: 20.1 /* the last card */, hour: 17.25, s: 262000, v: 69,
  caps: [{ from: 0, to: 3.4, text: 'India’s bullet train. Walk through it.' }, { from: 9.2, to: 12.6, text: '8 coaches.\nYour friends.\nVoice chat.' }] };

// Runs in the page. window.WALK = { ready(), at(t, dt), info() }
export async function openWalk(cfg) {
  const L = LINE, D = L.director, T = L.train, C = await (await import('/src/party/index.js')).coachFor(L), { zOf, coachOf, N } = await import('/src/party/coaches.js'), { min, max, abs, cos, sin, PI, atan2, hypot } = Math, FL = C.plan.floor, cars = C.cars;
  await cars.askTube(); for (let i = 0; i < N; i++) await cars.need(i, 60); const plain = cars.list.filter(c => c.state !== 2).map(c => c.name); if (plain.length) throw Error('no model for ' + plain.join());
  // the way: [coach, z in it, x, height above the floor, yaw away from the rear (left is positive), pitch]. Between the points it is a smooth curve
  const KEYS = [[0, 8.8, 0, 1.72, PI, -.05], [0, 7.2, 0, 1.72, PI * .96, -.06], [0, 4.2, .3, 1.73, PI * .72, -.09], [0, 1.2, .95, 1.74, PI * .32, -.13], [0, -2.4, .25, 1.72, .08, -.16], [0, -7, 0, 1.7, -.06, -.12], [0, -12.5, 0, 1.62, 0, -.1],
    [1, 8, 0, 1.7, .16, -.17], [1, 0, -.1, 1.72, -.16, -.18], [1, -7, 0, 1.7, .1, -.14], [1, -12.5, 0, 1.62, 0, -.1],
    [2, 8, 0, 1.7, -.2, -.14], [2, 0, 0, 1.72, .2, -.16], [2, -7, 0, 1.7, -.08, -.13], [2, -12.5, 0, 1.62, 0, -.1],
    [3, 8, .1, 1.7, .14, -.2], [3, 0, 0, 1.76, -.14, -.22], [3, -7, 0, 1.7, .06, -.15], [3, -12.5, 0, 1.62, 0, -.1],
    [4, 8, -.1, 1.7, -.2, -.15], [4, 0, 0, 1.72, .16, -.18], [4, -7, 0, 1.7, -.05, -.15], [4, -12.5, 0, 1.62, 0, -.1],
    [5, 9, -.5, 1.7, -.1, -.18], [5, 4.4, -1.25, 1.74, -.22, -.2], [5, 0, -.35, 1.72, -.12, -.17], [5, -7, -.35, 1.7, -.08, -.14], [5, -12.5, 0, 1.62, 0, -.1],
    [6, 8, 0, 1.7, .08, -.15], [6, 0, -.1, 1.72, -.1, -.18], [6, -7, 0, 1.7, .05, -.14], [6, -12.5, 0, 1.62, 0, -.1],
    [7, 9, .4, 1.68, .05, -.14], [7, 4.5, 1.3, 1.72, .18, -.16], [7, 0, .1, 1.7, 0, -.15], [7, -5, 0, 1.62, 0, -.12], [7, -9.8, 0, 1.46, 0, -.05]].map(([i, z, ...r]) => [zOf(i) + z, ...r]);
  const curve = (z, k) => { let i = 0; while (i < KEYS.length - 2 && KEYS[i + 1][0] > z) i++; const a = KEYS[i], b = KEYS[i + 1], p = KEYS[i - 1] || a, q = KEYS[i + 2] || b, h = b[0] - a[0], t = min(1, max(0, (z - a[0]) / h)), m = (u, v) => u === v ? 0 : (v[k] - u[k]) / (v[0] - u[0]) * h, m0 = m(p, b), m1 = i + 2 < KEYS.length ? m(a, q) : 0; return (2 * t ** 3 - 3 * t * t + 1) * a[k] + (t ** 3 - 2 * t * t + t) * m0 + (3 * t * t - 2 * t ** 3) * b[k] + (t ** 3 - t * t) * m1; };
  // the pace: slow in the middle of a coach, quick through the doors, soft at the end
  const z0 = KEYS[0][0], z1 = KEYS.at(-1)[0], STEP = .05, tab = [0], pace = z => { const o = z - zOf(coachOf(z)); return (1 - .3 * cos(o / 25 * 2 * PI)) * min(1, .42 + (z0 - z) / 24) * (1 - .3 * Math.exp(-(((z - 9.5) / 3) ** 2)) /* a look at the chai stall */) * min(1, Math.sqrt(max(.004, z - z1) / 9)); }; for (let z = z0; z > z1; z -= STEP) tab.push(tab.at(-1) + STEP / max(.004, pace(z - STEP / 2))); const all = tab.at(-1);
  const zAt = t => { const w = min(1, t / cfg.walk) * all; let a = 0, b = tab.length - 1; while (b - a > 1) { const m = (a + b) >> 1; tab[m] <= w ? a = m : b = m; } return max(z1, z0 - STEP * (a + (w - tab[a]) / (tab[b] - tab[a] || 1))); };
  // the passengers: [coach, seat number or [x, z, looks at], what they do, cap]. r = 0 looks to the front, towards the camera
  const CREW = [[0, 0], [0, 3], [0, 7], [0, 13], [0, 16, 'wave'], [0, 18], [0, 21, 'yes'], [0, 23],
    [1, 1], [1, 2], [1, 7], [1, 8], [1, 11, 'yes'], [1, 13], [1, 17], [1, 20], [1, [.75, -8.7, -.6], 'chai'],
    [2, 1], [2, 2], [2, 12], [2, 15, 'yes'], [2, 4, 'wave'], [2, 17], [2, 10], [2, 23], [2, [-1.25, 8.9, -1.57]],
    [3, 0], [3, 1], [3, 6], [3, 7, 'cheers'], [3, 10, 'clap'], [3, 13], [3, 14], [3, [1.46, 5.55, 0]], [3, [1.46, 7.6, PI]],
    [4, 0], [4, 2, 'yes'], [4, 5], [4, 6], [4, 13], [4, 15], [4, 17, 'cheers'], [4, 21], [4, 24, 'wave'], [4, [1.76, 9.4, -PI / 2], 0, 'pantry'], [4, [.72, 9.9, PI / 2], 'chai'],
    [5, 3], [5, 4, 'yes'], [5, 7], [5, 11, 'cheers'], [5, 13], [5, 15], [5, 0], [5, 2], [5, 19], [5, [1.63, -5.35, -PI / 2], 0, 'pantry'],
    [6, [1.25, -3.3, -PI / 2 + .5], 'dance'], [6, 3, 'clap'], [6, 5, 'clap'], [6, 7, 'clap'], [6, 12], [6, 17, 'wave'], [6, [.85, 3.4, .3], 'dance'], [6, [-.95, 5, .2], 'dance'], [6, 0],
    [7, 1, 'wave'], [7, 3], [7, 6], [7, 9], [7, 11], [7, 13], [7, 14, 'yes'], [7, 16]];
  C.setPeople([{ seat: 1, name: 'camera' }]); C.enter(1); const me = C.people[1], Person = me.constructor, who = ['female-a', 'male-e', 'female-b', 'male-f', 'female-d', 'male-d', 'female-e', 'female-f', 'male-a', 'female-c', 'worker', 'male-g'], cup = me.by['arm-right'].children.find(o => o.isMesh);
  CREW.forEach(([i, at, act, cap], k) => { const p = new Person(2 + k % 7); p.seed = k * 1.7; p.on = p.g.visible = true; p.dress(who[(k * 5 + i) % 12]); if (cap) p.hat(cap); if (Array.isArray(at)) p.put(at[0], zOf(i) + at[1], at[2]); else p.put(0, 0, 0, cars.seatNo(i, at)); p.face = p.r; p.play(p.sit >= 0 ? 'sit' : act === 'chai' ? 'holding-right' : 'idle', 0); if (act === 'chai') { p.chai = 1e6; const c = cup.clone(); c.visible = true; p.by['arm-right'].add(c); } else if (act) { p.gest = act; p.gt = 1e6; } p.turnTo = p.r; C.people.push(p); });
  // the camera of the coach gives way to this one just before the doors and the visible coaches are worked out
  let z = z0, lead = 0; const look = cars.look, eye = C.state.eye, door = { on: true, sit: -1, x: 0, z: 0, speed: 0 };
  cars.look = (dt, people, me_, eye_, yaw, fov, aspect) => { const S = C.state; eye.set(curve(z, 1), FL + curve(z, 2), z); S.yaw = PI - curve(z, 3); S.pitch = curve(z, 4) - .04; S.fov = cfg.fov || 80; { const q = min(N - 1, max(0, 4 - z / 25)), i = min(N - 2, Math.floor(q)), t = min(1, max(0, (q - i - .3) / .4)); S.f = i + t * t * (3 - 2 * t); } me.g.visible = false; door.z = z; door.speed = (lead - 1.35) / .42; look(dt, [door], null, eye, S.yaw, S.fov, aspect); };
  L.renderer.domElement.style.filter = 'brightness(1.13) contrast(1.05) saturate(1.1) sepia(.07)'; // graded a little brighter and warmer: a small screen in daylight
  D.setMode('window'); D.blend = 1; T.leave?.(); T.live = false; if (T.passing) T.passing.update = () => { }; // no second train in front of the windows
  const drive = t => { T.dir = -1; T.target = 249; T.run = true; T.dwell = 0; T.warp = 1; T.v = cfg.v; T.s = cfg.s - cfg.v * t; };
  let last = 0; const step = (t, d) => { const dt = d ?? max(1e-4, t - last); last = t; z = zAt(t); lead = 9.5; me.x = 0; me.z = z; me.path = []; drive(t - dt); C.sign({ line: 'Line 508', small: `${Math.round(cfg.v * 3.6)} km/h`, at: T.s / L.line.length }); C.update(dt); L.step(dt); };
  window.WALK = { step, async go(t) { for (let i = 0; i < 90; i++) { last = t; step(max(0, t - 1.6), 1 / 30); } /* the light in the coach settles */ for (let q = max(0, t - 1.6); q < t; q += 1 / 30) step(q, 1 / 30); let calm = 0; for (let i = 0; i < 400 && calm < 14; i++) { step(t, 1e-4); await new Promise(r => setTimeout(r, 25)); calm = L.mods.terrain.idle && !(L.busy > 0) ? calm + 1 : 0; } }, calm: async ms => { const t = performance.now(); while (!L.mods.terrain.idle && performance.now() - t < ms) await new Promise(r => setTimeout(r, 8)); }, info: () => ({ z: +z.toFixed(1), coach: coachOf(z), eye: eye.toArray().map(v => +v.toFixed(2)), drawn: cars.vis.map(Number).join(''), doors: cars.gates.map(g => +g.k.toFixed(1)).join(' '), calls: L.renderer.info.render.calls, kind: L.line.kindAt?.(T.s), errors: L.errors.length }) };
}
