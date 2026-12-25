import './core/packed.js';
import { json, loading, progress, onProgress } from './core/net.js'; // downloads for the first view start here, before anything below has arrived
import * as THREE from 'three';
import './core/patch.js';
import './world/atmo_glsl.js'; // atmosphere, sun and shadow patches: before any material compiles
import { makeContext, indiaHour } from './core/world.js';
import { Line } from './core/line.js';
import { makeWarm } from './core/warm.js';
import { takeTurns } from './core/turns.js';
import { rehearse, rest } from './core/rehearse.js';
const canvas = document.getElementById('view'), ctx = window.LINE = makeContext(canvas);
// Optional modules load independently, so that one failure never blanks the world
const want = (ctx.query.get('m') || 'terrain,sky,line,stations,train,sites,life,post,ui').split(','), files = { terrain: 'world/terrain', sky: 'world/sky', line: 'world/structures', stations: 'world/stations', train: 'world/train', sites: 'world/sites', life: 'world/life', post: 'world/post', ui: 'ui/ui' };
const say = { terrain: 'Laying out the land', sky: 'Lighting the sky', line: 'Placing 12,723 bays of 40 m', stations: 'Building stations', train: 'Bringing in the train', sites: 'Setting up work sites', life: 'Adding fields and towns', post: 'Focusing', ui: 'Nearly there' };
// Two stages. The first view is the whole line from space: it needs neither train nor towns nor any model. Those follow while it is on screen.
// The screenshot harness (?shot) loads everything first, so that a picture never depends on the speed of the network.
const staged = ctx.staged = !ctx.query.has('shot'), LATER = ['track', 'train', 'life'], first = want.filter(k => !staged || !LATER.includes(k));
const mods = ctx.mods = {}, warm = ctx.warm = makeWarm(ctx); ctx.errors = []; ctx.loading = loading; onProgress((k, f) => ctx.bus.emit('progress', [k, f]));
const code = k => import(`./${files[k]}.js`), fail = (k, e) => { ctx.errors.push(`${k}: ${e.message}`); console.error('module', k, e); };
async function boot() {
  const parts = Object.fromEntries(first.map(k => [k, code(k)])), Dir = import('./core/director.js'); for (const p of Object.values(parts)) p.catch(() => {}); // all at once; a failure is reported where the module is made
  progress.begin(first.length + 1); progress.label(say[first[0]] || 'Loading');
  const [line, data] = await Promise.all([json('public/data/line.json'), json('public/data/progress.json').catch(() => ({}))]); ctx.line = new Line(line); ctx.data = data;
  const { Director } = await Dir; ctx.director = new Director(ctx); resize(); ctx.director.update(0); Promise.allSettled(Object.values(parts)).then(() => progress.code());
  for (const k of first) { progress.label(say[k] || 'Loading'); try { mods[k] = await (await parts[k]).create(ctx); } catch (e) { fail(k, e); } progress.step(k); }
  if (staged) await firstPicture(); progress.step();
  if (staged && window.LOADER) try { await rehearse(ctx, { start: async k => k === 'track' || want.includes(k) ? start(k) : null, fail, draw: frame }); } catch (e) { fail('rehearsal', e); ctx.director.mode = 'orbit'; }
  ctx.ready = true; takeTurns(staged); progress.end(); ctx.bus.emit('ready'); requestAnimationFrame(loop); if (staged) background();
}
// Two frames are drawn while the opening still covers them: programs, textures and tables are slow once, and that is over before 'ready'
const beat = () => new Promise(r => { const t = setTimeout(r, 100); requestAnimationFrame(() => { clearTimeout(t); setTimeout(r, 0); }); }); // the next frame, or a moment later on a hidden page
async function firstPicture() { try { await beat(); frame(0); await beat(); frame(1 / 60); await beat(); } catch (e) { fail('first picture', e); } }

// ---- the second stage. ctx.need(name) gives a promise for a module ('track', 'train', 'sites', 'life') and moves it to the front.
const jobs = {}, done = new Set(); const arrived = k => { done.add(k); ctx.bus.emit('mod', k); };
const start = k => jobs[k] ||= (async () => {
  try {
    if (k === 'track') await mods.line?.models?.();
    else { const [m] = await Promise.all([code(k), k === 'train' && ctx.fetchModel('train'), k === 'train' && start('track')]); mods[k] = await m.create(ctx); }
    await warm.all(); arrived(k); return mods[k];
  } catch (e) { fail(k, e); jobs[k] = null; /* asked for again, it is tried again */ return null; }
})();
ctx.urgent = 0; // how many modules somebody is waiting for: map tiles then leave them most of the line
ctx.need = k => { if (done.has(k) || first.includes(k)) return Promise.resolve(mods[k]); if (k !== 'track' && !(want.includes(k) && LATER.includes(k))) return Promise.resolve(null); ctx.urgent++; return start(k).finally(() => { ctx.urgent--; }); };
async function background() {
  for (const k of first) if (k === 'sites') arrived(k);
  await new Promise(r => setTimeout(r, 300)); await rest(ctx, { need: async () => { for (const k of LATER) if (k === 'track' ? mods.line : want.includes(k)) await start(k); } });
}
ctx.bus.on('place', () => { if (staged) for (const k of ['track', 'life']) ctx.need(k); }); // somebody goes there now

function resize() { const w = innerWidth, h = innerHeight; ctx.renderer.setPixelRatio(ctx.baseDpr = ctx.gfx.fit()); /* the scaler lowers quality.dpr; the canvas keeps its size */ ctx.renderer.setSize(w, h, false); ctx.camera.aspect = w / h; ctx.camera.updateProjectionMatrix(); ctx.bus.emit('resize', [w, h]); }
addEventListener('resize', resize);
let last = 0, cost = 0, basic, stillAt = 0, odd = false; const seenFrom = new THREE.Matrix4(); addEventListener('pointerdown', () => { stillAt = last; }, { capture: true, passive: true });
// A phone rests while nobody touches it and the view stands still, or only drifts: every second frame is left out, for the battery and the heat
function resting(now) { const a = ctx.camera.matrixWorld.elements, b = seenFrom.elements, far = 2e-3 * Math.max(5, Math.abs(ctx.director.alt || 0)); let turn = 0, go = 0; for (let i = 0; i < 11; i++) turn = Math.max(turn, Math.abs(a[i] - b[i])); for (let i = 12; i < 15; i++) go = Math.max(go, Math.abs(a[i] - b[i])); seenFrom.copy(ctx.camera.matrixWorld); if (turn > 1.5e-3 || go > far) stillAt = now; return now - stillAt > 4000 && (odd = !odd); }
function loop(now) {
  requestAnimationFrame(loop); const early = ctx.gfx.skip(now, last); if (ctx.paused || early || ctx.pace < 2 && ctx.mobile && resting(now)) return; if (ctx.urgent && cost > 14 && now - last < Math.min(100, cost * 3)) return; // somebody waits for the train on a slow machine: drawing without a pause leaves no time for loading (22 s instead of 2)
  const dt = Math.min(.1, (now - last) / 1000 || 0), t = performance.now(); ctx.gfx.measure(now - last); last = now; frame(dt); cost += (performance.now() - t - cost) * .2;
}
let skyAt = 0; ctx.frames = 0;
function frame(dt) { ctx.frames++; ctx.gfx.turn();
  if (ctx.skyLive && ctx.clock.t - skyAt > 20) { skyAt = ctx.clock.t; ctx.env.hour = indiaHour(); ctx.bus.emit('hour', ctx.env.hour); }
  ctx.clock.t += dt; ctx.uniforms.uTime.value = ctx.clock.t % 4096; ctx.uniforms.uDate.value = ctx.clock.date; ctx.uniforms.uNight.value = ctx.env.night; ctx.renderer.info.reset();
  if (mods.train?.move) try { mods.train.move(dt); } catch (e) { if (!mods.train.badMove) { mods.train.badMove = 1; ctx.errors.push(`train.move: ${e.message}`); } }
  ctx.director.update(dt); ctx.camera.updateMatrixWorld(); ctx.uniforms.uCamAlt.value = ctx.camera.position.y;
  for (const k in mods) if (mods[k].update && (k !== 'ui' || ctx.ready || !ctx.awake) /* the interface sleeps while core/rehearse.js moves the camera */) { try { mods[k].update(dt, ctx.clock.t); } catch (e) { if (!mods[k].bad) { mods[k].bad = 1; ctx.errors.push(`${k}.update: ${e.message}`); console.error(k, e); } } }
  warm.update(dt);
  if (mods.post && !mods.post.bad) mods.post.render(dt);
  else { if (!mods.sky && !basic) { const sun = new THREE.DirectionalLight(0xfff1dd, 3); sun.position.set(4, 5, 3); basic = ctx.fallbackLight = new THREE.Group().add(sun, new THREE.HemisphereLight(0xbfd8ff, 0x9a8a70, 1)); ctx.scene.add(basic); ctx.scene.background = new THREE.Color(0x9db9d3); } ctx.renderer.toneMapping = THREE.ACESFilmicToneMapping; ctx.renderer.render(ctx.scene, ctx.camera); }
}
ctx.step = frame; // deterministic stepping for the screenshot harness
boot().catch(e => { ctx.errors.push(e.message); console.error(e); });
