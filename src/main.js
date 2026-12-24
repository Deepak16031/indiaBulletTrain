import './core/packed.js';
import * as THREE from 'three';
import './core/patch.js';
import './world/atmo_glsl.js'; // atmosphere, sun and shadow patches: before any material compiles
import { makeContext } from './core/world.js';
import { Line } from './core/line.js';
import { makeWarm } from './core/warm.js';
const canvas = document.getElementById('view'), ctx = window.LINE = makeContext(canvas);
const J = u => fetch(u).then(r => { if (!r.ok) throw Error(`${u} ${r.status}`); return r.json(); });
// Optional modules load independently, so that one failure never blanks the world
const want = (ctx.query.get('m') || 'terrain,sky,line,stations,train,sites,life,post,ui').split(','), files = { terrain: 'world/terrain', sky: 'world/sky', line: 'world/structures', stations: 'world/stations', train: 'world/train', sites: 'world/sites', life: 'world/life', post: 'world/post', ui: 'ui/ui' };
const mods = ctx.mods = {}; let ready = false;
const warm = ctx.warm = makeWarm(ctx);
ctx.errors = [];
async function boot() {
  const [line, data] = await Promise.all([J('public/data/line.json'), J('public/data/progress.json').catch(() => ({}))]); ctx.line = new Line(line); ctx.data = data;
  const { Director } = await import('./core/director.js'); ctx.director = new Director(ctx); resize(); ctx.director.update(0);
  requestAnimationFrame(loop);
  for (const k of want) { try { const m = await import(`./${files[k]}.js`); mods[k] = await m.create(ctx); ctx.bus.emit('progress', [k, Object.keys(mods).length / want.length]); } catch (e) { ctx.errors.push(`${k}: ${e.message}`); console.error('module', k, e); } }
  ready = ctx.ready = true; ctx.bus.emit('ready');
}
function resize() { const w = innerWidth, h = innerHeight; ctx.renderer.setPixelRatio(ctx.quality.dpr); ctx.renderer.setSize(w, h, false); ctx.camera.aspect = w / h; ctx.camera.updateProjectionMatrix(); ctx.bus.emit('resize', [w, h]); }
addEventListener('resize', resize);
let last = 0, basic;
function loop(now) {
  requestAnimationFrame(loop); if (ctx.paused) return; const dt = Math.min(.1, (now - last) / 1000 || 0); last = now; frame(dt);
}
function frame(dt) {
  ctx.clock.t += dt; ctx.uniforms.uTime.value = ctx.clock.t % 4096; ctx.uniforms.uDate.value = ctx.clock.date; ctx.uniforms.uNight.value = ctx.env.night; ctx.renderer.info.reset();
  if (mods.train?.move) try { mods.train.move(dt); } catch (e) { if (!mods.train.badMove) { mods.train.badMove = 1; ctx.errors.push(`train.move: ${e.message}`); } }
  ctx.director.update(dt); ctx.camera.updateMatrixWorld(); ctx.uniforms.uCamAlt.value = ctx.camera.position.y;
  for (const k in mods) if (mods[k].update) { try { mods[k].update(dt, ctx.clock.t); } catch (e) { if (!mods[k].bad) { mods[k].bad = 1; ctx.errors.push(`${k}.update: ${e.message}`); console.error(k, e); } } }
  warm.update(dt);
  if (mods.post && !mods.post.bad) mods.post.render(dt);
  else { if (!mods.sky && !basic) { const sun = new THREE.DirectionalLight(0xfff1dd, 3); sun.position.set(4, 5, 3); basic = ctx.fallbackLight = new THREE.Group().add(sun, new THREE.HemisphereLight(0xbfd8ff, 0x9a8a70, 1)); ctx.scene.add(basic); ctx.scene.background = new THREE.Color(0x9db9d3); } ctx.renderer.toneMapping = THREE.ACESFilmicToneMapping; ctx.renderer.render(ctx.scene, ctx.camera); }
}
ctx.step = frame; // deterministic stepping for the screenshot harness
boot().catch(e => { ctx.errors.push(e.message); console.error(e); });
