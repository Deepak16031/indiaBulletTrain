// The opening screen is up for some seconds anyway: this uses them. Behind it the camera really goes where people go first (the map from space, today's train, a seat in
// the party coach) and stays at each place until everything there is loaded, decoded, on the graphics card and drawn once. The first tap then opens without a wait or a hitch.
//   await rehearse(ctx, { start, draw, fail })     resolves when the curtain may open: all done, time is up, or somebody tapped "Tap to start"
//   rest(ctx, { start })                           afterwards, in the background: what the opening did not get to
// Which files: src/core/soon.js. Nothing here may block the page: a step that fails or takes too long is left out, and its parts load when they are asked for, as before.
import * as THREE from 'three';
import { progress, part, sizeOf, speed, isSlow, forget } from './net.js';
import { PARTY, STEPS, stepsFor } from './soon.js';
const LEAST = 2400 /* ms the picture stays at least */, CAP = 10000 /* then it opens, whatever is still on its way */, KNOWN = 3500 /* the same on a later visit, when all of it is in the browser's cache */, MOST = 19000 /* the same, when the map itself came late */, PEOPLE = Array.from({ length: 6 }, (_, i) => ({ seat: i + 1, role: [null, 'tt', 'driver', 'pantry'][i] || null, sim: i > 3 }));
const sleep = ms => new Promise(r => setTimeout(r, ms)), name = f => /([^/]+)\.glb$/.exec(f)?.[1], state = { done: new Set(), slow: false };

// Party files: the code is fetched side by side (its imports would otherwise come one after the other), then run; the models go through ctx.fetchModel, so that the coach finds them there
const link = (rel, href, more) => { const l = Object.assign(document.createElement('link'), { rel, href, ...more }); document.head.append(l); return l; };
function fetchFiles(ctx, list, priority) { const urls = []; for (const f of list) { if (name(f)) urls.push(ctx.fetchModel(name(f), priority, sizeOf(f))); else { urls.push(f); f.endsWith('.css') ? link('stylesheet', f, { media: 'not all' }) /* downloaded, not applied */ : link('modulepreload', f); } } return urls; }
const files = async (k, list) => { const { NEXT } = await import('./first.js'); return [...new Set([...list, ...(NEXT[k] || []).map(d => d.url).filter(u => u.endsWith('.js'))])]; };

export async function rehearse(ctx, { start, draw, fail }) {
  const P = window.LOADER, D = ctx.director, { terrain, ui } = ctx.mods, t0 = P.since ?? 0, now = () => performance.now() - t0, order = stepsFor(location), alone = order[0] !== 'map'; if (!terrain || !ui) return;
  let over = false, leave; const left = new Promise(r => { leave = () => { over = true; r(); }; }), T0 = {}, home = { ...D.cur }; let tick = null, dt = 1 / 30;
  state.slow = isSlow(); if (state.slow && !alone) P.canStart?.(leave); /* there is a map to look at already, if not a sharp one */ ctx.awake = true; // frames are drawn from now on, although nobody sees them: shaders compile, tiles and trees stream in
  (async () => { while (!over) { await new Promise(r => { const t = setTimeout(r, 120); requestAnimationFrame(() => { clearTimeout(t); setTimeout(r, 0); }); }); if (!over) try { draw(dt); tick?.(dt); } catch (e) { fail('rehearsal', e); } } })();
  // ---- standing somewhere until it is complete. The mode is set by hand: the interface must not hear of it
  const orbit = p => { D.mode = 'orbit'; D.blend = 1; D.trip = null; Object.assign(D.cur, p); D.goal = { ...D.cur }; };
  const ride = (mode, live) => { const T = ctx.train; if (live) { T.live = true; T.lag = null; } D.mode = mode; D.blend = 1; D.trip = null; if (mode === 'chase' || mode === 'drone') { Object.assign(D.cur, mode === 'chase' ? { d: 62, yaw: -2.6, pitch: .15, fov: 42 } : { d: 235, yaw: -2.35, pitch: .36, fov: 42 }); D.goal = { ...D.cur }; } };
  const calm = () => terrain.idle && !(ctx.busy > 0) && ctx.warm.idle;
  async function stand(k, from, to, keep = true) { // reports from..to of step k while it waits: tiles that have come, of those it is known to need, then what is still being built. keep: hold them until somebody gets there
    if (over) return; const base = count(), t = now(), want = STEPS[k].tiles * (from > .7 ? .3 : 1) /* the second look at the same country */; let still = 0, seen = -1, most = 1; ctx.warm.look();
    while (!over && still < 4 && now() - t < (k === 'map' ? 16000 : 9000)) { await sleep(40); if (ctx.frames === seen) continue; seen = ctx.frames; still = calm() ? still + 1 : 0; const left = (ctx.busy || 0) + ctx.warm.queue.length; most = Math.max(most, left); progress.part(k, from + (to - from) * (.75 * (terrain.idle && still ? 1 : want ? Math.min(.96, (count() - base) / want) : 0) + .2 * (terrain.idle ? 1 - left / most : 0))); }
    if (over) return; dt = 1; const f = ctx.frames; while (!over && ctx.frames < f + 2) await sleep(20); dt = 1 / 30; /* a long step ends every fade */ if (keep) terrain.eye(); progress.part(k, to); }
  const less = async (f, k = .6) => { const q = ctx.quality, was = q.lod; if (ctx.mobile && !alone) q.lod = was * k; try { await f(); } finally { q.lod = was; } }; // a phone must hold the map, the shot and the ride at once: the far country of the ride comes on the way there
  const count = () => terrain.stats.loaded, bytes = (k, urls, a, b) => { const kb = urls.map(u => sizeOf(u.replace(/\.json$/, '.glb')) || 4e5), all = kb.reduce((s, v) => s + v, 0); const q = setInterval(() => progress.part(k, a + (b - a) * urls.reduce((s, u, i) => s + part(u) * kb[i], 0) / all), 150); return () => clearInterval(q); };
  const need = async (k, list, a, b) => { const urls = fetchFiles(ctx, await files(k, list)), end = bytes(k, urls, a, b); return end; };
  const steps = {
    async map() { progress.label('Drawing the coast from space'); orbit(ctx.overPose()); await Promise.all([stand('map', 0, .9), state.slow && !ctx.env.night ? 0 : Promise.race([terrain.night(), sleep(3000)])]); progress.part('map', 1); },
    async train() {
      const end = await need('train', STEPS.train.files, 0, .3), own = !order.includes('map') && !order.includes('party') && !/^#today/.test(location.hash) && decodeURIComponent(location.hash.slice(1)), mode = !own || own === 'ride' ? 'chase' : own;
      if (order.includes('party')) files('party', PARTY).then(l => fetchFiles(ctx, l, 'low')); // half a megabyte: it travels along
      const pose = !own && !alone && ctx.hero.preview((LEAST + 9000) / 1000); progress.label('Laying track and planting trees'); if (pose) { orbit(pose); } // the ground can come while the models do
      await Promise.all([start('track'), start('train'), start('life')]).finally(end); progress.part('train', .4); if (over || !ctx.train) return;
      const T = ctx.train; for (const q of ['s', 'v', 'run', 'dir', 'live', 'dwell', 'last', 'limit']) T0[q] = T[q];
      progress.label('Bringing in today’s train'); if (pose) await stand('train', .4, .8); if (over) return; ride(mode, !own); await less(() => stand('train', pose ? .8 : .4, 1, !pose || !ctx.mobile /* a phone keeps one of the two views; the ground around the train is the same */)); },
    async party() {
      progress.label('Setting the tables in the party coach'); const end = await need('party', PARTY, 0, .5); let c; try { const m = await import('../party/index.js'); [c] = await Promise.all([m.coachFor(ctx), import('../party/engine.js')]); } finally { end(); } progress.part('party', .6); if (over || !c || !ctx.train) return;
      ride('window', true); c.enter(1); c.setPeople(PEOPLE); tick = c.update; try { await less(() => stand('party', .6, 1, false), .3); } finally { tick = null; c.setPeople(PEOPLE.map(p => ({ ...p, role: null }))); /* hats off */ c.setPeople([]); c.leave(); } },
    async place() {
      const id = decodeURIComponent(location.hash.slice(1)), p = ui.places.by.get(id); if (!p) return steps.map(); const end = await need('train', STEPS.place.files, 0, 0); progress.label(`On the way to ${p.name}`); orbit(p.site?.pose ? { ...p.site.pose } : D.poseAt(p.s, { ...p.pose, free: true })); p.site?.enter();
      await Promise.all([start('track'), start('life')]).finally(end); progress.part('place', .4); await stand('place', .4, 1); p.site?.exit(); }
  };
  // ---- the order, the clock and the way out
  const cached = speed() === Infinity, limit = cached ? KNOWN : state.slow ? MOST : CAP, cap = setTimeout(leave, Math.max(cached ? 0 : 1500, (now() > CAP - 2500 ? MOST : limit) - now())), run = async () => {
    for (const k of order) { if (over) return;
      // on a slow line people get the map at once, and the rest comes while they look at it
      if (k !== order[0]) { state.slow ||= isSlow(); if (state.slow || now() + 800 > limit) { progress.skip(k); continue; } }
      try { await steps[k](); if (!over) state.done.add(k); } catch (e) { console.warn('rehearsal', k, e.message); progress.skip(k); } if (k === order[0]) P.canStart?.(leave); }
    if (now() < LEAST) await Promise.race([sleep(LEAST - now()), left]); };
  await Promise.race([run(), left]); over = true; clearTimeout(cap); tick = null;
  // ---- back to where the opening begins
  if (ctx.train && 's' in T0) { Object.assign(ctx.train, T0); ctx.train.lag = null; } if (ctx.train) ctx.train.coach = null; D.lookLimit = null; D.f = null; ctx.under = false; /* the train may stand in a tunnel, and from space nobody takes that back */ orbit(home); draw(1); draw(1); // two long steps: exposure and fades have settled
  terrain.keep(60);
}

// The rest, once the map is on screen. On a slow line, or with data saver, the coach waits until somebody asks for it
export async function rest(ctx, { need }) {
  await need(); if (state.slow || state.done.has('party') || !ctx.train || /[?&](live|calm)\b/.test(location.search)) return clean(); await sleep(1500);
  try { fetchFiles(ctx, await files('party', PARTY), 'low'); const m = await import('../party/index.js'); await m.coachFor(ctx); } catch (e) { console.warn('party ahead', e.message); } clean();
}
const clean = () => { for (const f of PARTY) if (name(f)) for (const e of ['glb', 'json']) forget(f.replace(/glb$/, e)); };
