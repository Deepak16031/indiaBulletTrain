// The film: about 90 seconds, eight shots, one caption each. Any touch on the view ends it.
import { indiaHour } from '../core/world.js';
export function makeFilm(ctx, places, time, today, say, overview, fit = () => 1) {
  const D = ctx.director, P = id => places.by.get(id), sleep = s => D.wait(s), turn = (yaw, sec, pitch) => () => { if (!D.auto) return; /* the film was ended during the flight before */ const a = { ...D.cur }; return D.reduced ? sleep(sec) : D.goPose({ ...a, yaw: a.yaw + yaw, pitch: pitch ?? a.pitch, d: a.d * .93 }, sec); };
  const fly = (id, sec, o) => () => { const p = P(id); if (p.site?.pose) { p.site.enter(); return D.goPose({ ...p.site.pose, d: p.site.pose.d * fit() }, sec); } const q = D.poseAt(p.s, { ...p.pose, ...o }); q.d *= fit(); return D.goPose(q, sec); };
  // the light follows the story: high sun from orbit, late afternoon on the ground
  const sun = (h, sec) => { const a = ctx.env.hour, t0 = ctx.clock.t, me = D.auto; if (Math.abs(h - a) < .01) return; const off = ctx.bus.on('tick', () => { const k = Math.min(1, (ctx.clock.t - t0) / sec); if (D.auto !== me) return off(); ctx.env.hour = a + (h - a) * k * k * (3 - 2 * k); ctx.bus.emit('hour', ctx.env.hour); if (k >= 1) off(); }); };
  const steps = () => [
    async () => { time.stop(); time.set(today); sun(11.5, .5); await D.goPose({ x: -20000, y: 0, z: 20000, d: 1.9e6, yaw: 0, pitch: 1.2, fov: 42 }, 1.2); say('India’s west coast, seen from about 1,800 km up.'); await sleep(4); },
    async () => { say('The line runs 508 km, from Mumbai to Ahmedabad. White has its deck, green has track too, orange has no deck yet.'); await overview(6); await sleep(4); },
    async () => { sun(15.8, 6); say('Surat. The station’s structure is complete and finishing works are under way.'); await fly('surat', 7.5)(); await turn(.45, 5)(); },
    async () => { say('In Maharashtra the piers go up first. A gantry then sets the girders, each 40 m long and 970 tonnes.'); sun(16.6, 6); await fly(P('gantry') ? 'gantry' : P('deck-end') ? 'deck-end' : 'boisar', 7)(); await turn(.4, 5)(); },
    async () => { say('The Narmada bridge, 1,366 m. In July 2026, 21 of its 25 wells and 6 of its 24 spans were done.'); await fly('narmada', 7)(); await turn(-.5, 5)(); },
    async () => { const cut = P('thane-creek'); say(`A 21 km tunnel leads into Mumbai, and 7 km of it run under Thane Creek.${cut ? ' The machine’s position here is illustrative.' : ''}`); await fly(cut ? 'thane-creek' : 'undersea-tunnel', 7.5)(); cut ? await sleep(5) : await turn(.3, 5)(); },
    async () => { say('Ahmedabad. The bridge over the Sabarmati is 36 m high and was finished in October 2026.'); sun(17.2, 7); await fly('sabarmati-bridge', 8)(); await turn(.4, 5)(); },
    async () => { say('From here on the picture is illustrative. The minister’s target for the full line is the end of 2029.', true); sun(11.5, 7); const go = overview(8), t0 = ctx.clock.t; const me = D.auto; await new Promise(r => { const off = ctx.bus.on('tick', () => { const k = Math.min(1, (ctx.clock.t - t0) / 9); if (D.auto !== me) { off(); return; } time.set(today + (2029.98 - today) * k, true); if (k >= 1) { off(); r(); } }); }); await go; await sleep(4); },
  ];
  // The light goes back the moment the film ends. A touch drops the flight without an answer, so waiting for the steps is not enough: endFilm() calls restore().
  let was = null; const restore = () => { if (!was) return; const { h, live } = was; was = null; ctx.skyLive = live; ctx.env.hour = live ? indiaHour() : h; ctx.bus.emit('hour', ctx.env.hour); };
  return { restore, async run() { const me = was = { h: ctx.env.hour, live: ctx.skyLive }; ctx.skyLive = false; try { await D.play(steps()); } finally { if (was === me) restore(); } } };
}
