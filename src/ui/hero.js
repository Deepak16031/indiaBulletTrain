// The opening shot. From the map the camera goes down to today's train as it runs, and stays beside it.
// It never takes the view away from anybody: it starts only if nothing was touched, and ends when something else is opened.
// Dragging and zooming look around the train without ending it. After two minutes on its own it goes back up, so that a page left open does not load the whole line.
// It loads what the first tap on a place loads, 15 to 25 MB of map, so it is left out with data saver and on a slow connection (where the browser tells: Safari and Firefox do not).
const ALONE = 120, WAIT = 2.4, DOWN = 7.5, AHEAD = 11000 /* m of open line the train needs in front: more than it covers in DOWN + ALONE */;
export function makeHero(ctx, { table, places, busy, home, back, fit, changed }) {
  const D = ctx.director, line = ctx.line, P = {}, tunnels = line.kinds.filter(k => k[2] === 'tunnel');
  let state = 0 /* 0 off, 1 waiting for the train, 2 on the way down, 3 beside it, 4 letting it run on */, used = false, T = null, fl = null, seen = 0, alone = 0, t = 0, still = null, hid = 0, ready = false, was = null, rising = false;
  const net = navigator.connection, off = ctx.query.has('shot') || ctx.query.has('live') || ctx.query.has('calm') || D.reduced || net?.saveData || /2g|3g/.test(net?.effectiveType || '');
  // the whole train and the next m metres in front of it are in the open, and not at an end of the line. Over a tunnel the camera would look at a hillside.
  const free = (s, dir, m) => { const a = Math.min(s - dir * 250, s + dir * m), b = Math.max(s - dir * 250, s + dir * m); return a > 2500 && b < line.length - 2500 && !tunnels.some(k => k[0] < b && k[1] > a); };
  const open = q => !q.waiting && !q.ended && free(q.s, q.dir, AHEAD), at = () => table.at(Date.now() / 1000), inside = () => tunnels.some(k => k[0] < T.s - 110 && k[1] > T.s + 110);
  const set = s => { if (s === state) return; state = s; D.follow = s === 3 && !still; changed(); }, tall = () => innerWidth < innerHeight, yawOf = (dir = T.dir) => Math.atan2(P.tx, -P.tz) + (dir > 0 ? 1 : -1) * (tall() ? .75 : .6) + (dir > 0 ? 0 : Math.PI), dist = () => tall() ? 215 : 150;
  // A phone looks down from higher, like the drone view of a ride: less of the far country is in the picture, which a phone draws more easily, and the train fills an upright screen better.
  const tilt = () => tall() || ctx.mobile ? .33 : .16;
  const park = () => { if (T?.live) { T.stop(); Object.assign(T, was, { v: 0 }); /* back where a ride of your own starts */ } };
  function stop(keep) { if (!state) return; const s = state; if (s === 2 && fl && D.trip === fl) { D.trip = null; D.goal = { ...D.cur }; /* its own flight ends with it */ } fl = null; still = null; if (s > 1 && !keep) park(); set(0); }
  // The camera stops following and the train runs on, into the tunnel or to the end of the line. Somebody who is looking around keeps the view; an untouched page goes back up to the map.
  function letGo(up) { fl = null; rising = up; t = 0; set(4); if (up) home(); }
  const surat = () => { const p = places.by.get('surat'), g = D.poseAt(p.s, p.pose); g.d *= fit(); return [p, g]; };
  function down() { if (state !== 1) return; T = ctx.train; if (!T || busy() || D.trip || D.idle < seen) return stop(); const q = at(); ctx.bus.emit('place', 'hero'); /* track and trees are wanted now */
    if (open(q)) { was = { s: T.s, dir: T.dir }; T.join(); line.at(T.s, P); still = null; D.goPose({ x: P.x, y: P.y, z: P.z, d: dist(), yaw: yawOf(), pitch: tilt(), fov: 42 }, DOWN); }
    else { const [p, g] = surat(); still = { place: p, x: g.x, z: g.z }; D.goPose(g, DOWN); }
    fl = D.trip; alone = 0; set(2); }
  document.addEventListener('visibilitychange', () => { if (document.hidden) hid = performance.now(); else if (state > 1 && performance.now() - hid > 20000) { stop(); home(0); } }); // the train is somewhere else by now
  // "nothing was touched" means the whole page, not only the map: a click on a button, a turn of the wheel or a key before the shot begins says the visitor has plans of their own
  const mark = e => { if (!ctx.ready || state > 1 || e.type === 'keydown' && /^(Shift|Meta|Control|Alt|CapsLock)$/.test(e.key)) return; used = true; if (state === 1) stop(); };
  for (const n of ['pointerdown', 'wheel', 'keydown']) addEventListener(n, mark, { capture: true, passive: true });
  return { get on() { return state === 2 || state === 3; }, // where the shot will end if it begins `sec` seconds from now; nothing when there will be none. core/rehearse.js loads that place ahead
    preview(sec) { if (off) return null; const q = table.at(Date.now() / 1000 + sec); if (!open(q)) return surat()[1]; line.at(q.s, P); return { x: P.x, y: P.y, z: P.z, d: dist(), yaw: yawOf(q.dir), pitch: tilt(), fov: 42 }; },
    get place() { return this.on && still ? still.place : null; }, stop,
    // called once the opening has settled on the map
    start() { if (off || used || state) return; used = true; if (busy() || !ctx.need) return; seen = D.idle; t = 0; set(1); ctx.need('train').then(() => { ready = true; }, () => stop()); },
    never() { used = true; stop(); }, // somebody skipped the opening: they want the map
    update(dt) { if (!state) return; if (busy()) { const mid = state === 2; stop(); if (mid) back(); /* a panel opened over the map: the map stays under it */ return; }
      if (state === 1) { if (D.idle < seen) return stop(); seen = D.idle; if (D.trip) return; /* the opening is still arriving over the map */ t += dt; if (t > WAIT && ready && ctx.train) down(); return; }
      if (state === 4) { t += dt; line.at(T.s, P); if (!T.live || t > 25 || inside() || (rising ? D.cur.d > 6000 || !D.trip : Math.hypot(D.cur.x - P.x, D.cur.z - P.z) > 3000)) stop(); return; }
      const touched = D.idle < seen; seen = D.idle; if (touched) alone = 0; else alone += dt;
      if (state === 2) { if (D.trip !== fl) { if (fl.t < 1) return stop(); fl = null; set(3); } else if (!still) { line.at(T.s, P); const b = fl.b; b.x = P.x; b.y = P.y; b.z = P.z; return; } else return; }
      if (D.trip || D.cur.d > 9000) return stop();
      if (still) { if (Math.hypot(D.cur.x - still.x, D.cur.z - still.z) > 1500) return stop(); /* panned away from the station */ if (alone > ALONE) { stop(); home(); return; } }
      else { if (!T.live) return stop(); if (alone > ALONE) return letGo(true); if (!free(T.s, T.dir, 350)) return letGo(alone > 8); line.at(T.s, P); for (const o of [D.cur, D.goal]) { o.x = P.x; o.y = P.y; o.z = P.z; } }
      if (alone > 5) D.goal.yaw += dt * (still ? .035 : .05); } };
}
