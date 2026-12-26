// Screenshot harness on the real GPU: node tools/shot.mjs shots.json outDir [query]
// each shot: {name, pose:{x,y,z,d,yaw,pitch,fov} | s, o, mode, train:{s,v}, date, hour, weather, frames, js, w, h, ui}
import { chromium } from 'playwright'; import fs from 'node:fs';
const [,, spec, out = 'shots', query = 'm=terrain,sky,line,stations,train,sites,life,post'] = process.argv; const shots = JSON.parse(spec.trim().startsWith('[') ? spec : fs.readFileSync(spec)); fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--enable-unsafe-swiftshader=false'] });
const pg = await b.newPage({ viewport: { width: shots[0].w || 1600, height: shots[0].h || 900 }, deviceScaleFactor: +(process.env.DPR || 1) }); const log = [];
pg.on('console', m => { if (/error|warn/.test(m.type())) log.push(`${m.type()}: ${m.text().slice(0, 600)}`); }); pg.on('pageerror', e => log.push('pageerror: ' + e.message)); pg.on('requestfailed', r => log.push('failed ' + r.url()));
await pg.goto(`http://localhost:${process.env.PORT || 5080}/?shot&${query}`); await pg.waitForFunction('window.LINE && LINE.ready', null, { timeout: 90000 });
console.log('GPU', await pg.evaluate(() => { const g = LINE.renderer.getContext(), e = g.getExtension('WEBGL_debug_renderer_info'); return g.getParameter(e.UNMASKED_RENDERER_WEBGL) + ' reversedZ=' + LINE.renderer.capabilities.reversedDepthBuffer; }));
for (const s of shots) {
  if (s.w) await pg.setViewportSize({ width: s.w, height: s.h }); const t0 = Date.now();
  const r = await pg.evaluate(async s => { const L = LINE, D = L.director; L.paused = true; if (s.date) L.clock.date = s.date; L.build?.showProgress(s.progress ?? !!s.date); /* a date shows the line as it stood; without one it is drawn finished */ if (s.hour !== undefined) { L.env.hour = s.hour; L.bus.emit('hour', s.hour); } if (s.weather) { L.env.weather = s.weather; L.bus.emit('weather', s.weather); }
    if (s.train && L.train) Object.assign(L.train, s.train); if (s.mode) { D.setMode(s.mode); D.blend = 1; if (s.o) { Object.assign(D.cur, s.o); Object.assign(D.goal, s.o); } } else { D.setMode('orbit'); D.blend = 1; const p = s.pose || D.poseAt(s.s, s.o); Object.assign(D.cur, p); D.goal = { ...D.cur }; } if (s.js) await (0, eval)(`(async()=>{${s.js}})()`);
    let n = 0, still = 0; while (n < 900 && still < (s.frames || 20)) { L.step(1 / 30); n++; still = (!L.mods.terrain || L.mods.terrain.idle) && !(L.busy > 0) ? still + 1 : 0; if (n % 2) await new Promise(r => setTimeout(r, 4)); }
    const g = L.renderer.getContext(); const t = performance.now(); for (let i = 0; i < 8; i++) { L.step(1 / 60); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, new Uint8Array(4)); } const ms = (performance.now() - t) / 8, I = L.renderer.info; return { ms: +ms.toFixed(1), n, tris: I.render.triangles, calls: I.render.calls, tex: I.memory.textures, geo: I.memory.geometries, terrain: L.mods.terrain?.stats, errors: L.errors }; }, s);
  await pg.screenshot({ path: `${out}/${s.name}.png` }); console.log(s.name, JSON.stringify(r), `${Date.now() - t0}ms`);
}
console.log([...new Set(log)].slice(0, 12).join('\n')); await b.close();
