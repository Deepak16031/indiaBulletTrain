// The same pictures every time, of the line drawn finished and drawn as it stands (ctx.build.showProgress), to compare before and after a change.
//   node tools/status-shots.mjs <url> <out folder> [--label text] [--only a,b,c…]     the views in both modes, then labelled contact sheets (sheet-*.png); takes a few minutes
//   node tools/status-shots.mjs --pair <folder A> <folder B> <out folder>             side by side: A left, B right, the same view and mode
// Needs ffmpeg (it joins the cells; the label strips are drawn by Chrome, so no font support is needed in ffmpeg). --only takes parts of view names.
import { chromium } from 'playwright'; import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
const av = process.argv.slice(2), opt = k => { const i = av.indexOf(k); return i < 0 ? null : av.splice(i, 2)[1]; };
const pairing = av[0] === '--pair'; if (pairing) av.shift(); const label = opt('--label') || '', only = opt('--only')?.split(',');
if (av.length < (pairing ? 3 : 2)) { console.error('node tools/status-shots.mjs <url> <out> [--label text] | --pair <A> <B> <out>'); process.exit(2); }
const MODES = ['finished', 'progress'], NOW = new Date('2026-12-26T10:30:00+05:30'); // the pages' clock stands still here, so today's train is in the same place each run
const DAY = 10.5, NIGHT = 21.5;
// s: metres along the line. w: turn from "looking up the line" (towards Ahmedabad); d: metres away; y: metres from the rail to the point looked at
const side = { w: 1.3, d: 95, pitch: .09, y: -5, fov: 42 }, drone = { w: .65, d: 270, pitch: .34, y: -5, fov: 42 };
const STRETCH = [['wires', 246000], ['viaduct-no-track', 360000], ['piers-only', 90000], ['nothing-built', 82800]];
const pairOf = (tag, [name, s], extra) => [['side', side], ['drone', drone]].map(([cam, pose]) => ({ name: `${tag}-${name}-${cam}`, s, pose, ...extra }));
const VIEWS = [
  { name: 'a-map', map: true, ui: true },
  ...pairOf('b', STRETCH[0]), ...pairOf('c', STRETCH[1]), ...pairOf('d', STRETCH[2]), ...pairOf('d', STRETCH[3]),
  { name: 'e-station-finished-anand', s: 448000, pose: { w: .75, d: 430, pitch: .24, y: -6, fov: 42 } },
  { name: 'e-station-unfinished-boisar', s: 104920, pose: { w: .75, d: 430, pitch: .24, y: -6, fov: 42 } },
  { name: 'f-portal-mt2-not-built', s: 54806, pose: { w: .3, d: 150, pitch: .27, y: 2, fov: 42 } },
  { name: 'f-narmada-bridge', s: 320880, pose: { w: 1.05, d: 620, pitch: .17, y: -10, fov: 42 } },
  { name: 'f-undersea-whole', place: 'undersea-tunnel' },
  { name: 'f-undersea-cut-open', place: 'thane-creek' },
  ...STRETCH.flatMap(q => pairOf('g-night', q, { hour: NIGHT })),
  { name: 'h-progress-panel', hash: 'progress', ui: true },
  { name: 'h-phone-first-screen', phone: true, ui: true },
].filter(v => !only || only.some(o => v.name.includes(o)));

async function shoot(url, out) {
  fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] }), notes = [], stats = {}, shots = [];
  async function open(dev, shotFlag) {
    const c = await b.newContext(dev), p = await c.newPage(), u = new URL(url); if (shotFlag) u.searchParams.set('shot', '');
    await p.clock.setFixedTime(NOW); p.on('pageerror', e => notes.push('pageerror: ' + e.message));
    await p.goto(u.href); await p.waitForFunction(() => window.LINE?.ready, null, { timeout: 90000 }); return p;
  }
  // stand in the view; the train is put 150 km away, standing
  const stand = (p, v) => p.evaluate(v => { const L = LINE, D = L.director, T = L.train; L.paused = true; L.skyLive = false; L.env.weather = 'clear'; L.bus.emit('weather', 'clear'); L.env.hour = v.hour; L.bus.emit('hour', v.hour);
    const at = v.s ?? 448000, away = at < 250000 ? at + 150000 : at - 150000; window.stay = () => { if (T && !v.phone) { T.live = false; T.s = away; T.v = 0; T.run = false; } };
    if (v.phone || v.hash) return; D.setMode('orbit'); D.blend = 1; D.trip = null; let g;
    if (v.map) g = L.overPose ? L.overPose() : { x: -15000, y: 0, z: 62000, d: 9.8e5, yaw: 0, pitch: 1.06, fov: 42 };
    else if (v.place) { const q = L.mods.ui.places.by.get(v.place); g = D.poseAt(q.s, { ...q.site?.pose, ...q.pose }); if (q.site?.pose) g = { ...g, ...q.site.pose }; }
    else { const { w, d, pitch, y, fov } = v.pose; g = D.poseAt(v.s, { yaw: w, d, pitch, fov }); g.y += y; }
    Object.assign(D.cur, g); D.goal = { ...D.cur }; }, v);
  // until the land, the stations and everything else that streams in has arrived and the picture has stopped changing
  const settle = (p, dt) => p.evaluate(async dt => { const L = LINE; let still = 0, n = 0; for (; n < 2400 && still < 30; n++) { window.stay?.(); L.clock.t = 100; L.step(dt); const busy = (L.mods.terrain && !L.mods.terrain.idle) || L.busy > 0 || L.urgent > 0; still = busy || n < 60 ? 0 : still + 1; if (n % 2) await new Promise(r => setTimeout(r, 5)); }
    const R = L.renderer, was = R.renderBufferDirect; let tris = 0, calls = 0; R.renderBufferDirect = function (...a) { const i = R.info.render, x = i.triangles, y = i.calls; was.apply(this, a); tris += i.triangles - x; calls += i.calls - y; }; for (let i = 0; i < 8; i++) { window.stay?.(); L.clock.t = 100; L.step(dt && 1 / 60); } /* the shadows are not all drawn every frame */ R.renderBufferDirect = was; return { n, tris: Math.round(tris / 8), calls: Math.round(calls / 8), progress: !!L.build.progress, errors: L.errors.slice() }; }, dt);
  async function take(p, v) {
    for (const mode of MODES) {
      await p.evaluate(on => LINE.build.showProgress(on), mode === 'progress'); const r = await settle(p, v.phone ? 0 /* the opening shot stands still, so that both modes are seen from one place */ : 1 / 30), file = `${v.name}__${mode}.png`;
      if (r.progress !== (mode === 'progress')) notes.push(`${v.name} ${mode}: the page switched the mode back by itself`); if (r.n >= 2400) notes.push(`${v.name} ${mode}: still loading when taken`); for (const e of r.errors) notes.push('page error list: ' + e);
      const hide = v.ui ? null : await p.addStyleTag({ content: '#ui{visibility:hidden!important}#ui *{visibility:hidden!important}' });
      await p.screenshot({ path: path.join(out, file) }); if (hide) await hide.evaluate(e => e.remove());
      stats[`${v.name}__${mode}`] = { calls: r.calls, triangles: r.tris }; shots.push({ view: v.name, mode, file, phone: !!v.phone }); console.log(v.name, mode, `${r.calls} calls, ${(r.tris / 1e6).toFixed(2)} M triangles`);
    }
  }
  const DESK = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 };
  let p = null;
  for (const v of VIEWS) {
    v.hour ??= DAY;
    if (v.phone) { const q = await open({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 }, false); await q.waitForFunction(() => !document.querySelector('.opening') && LINE.train, null, { timeout: 60000 }).catch(() => notes.push('phone: the opening did not end')); await q.waitForFunction(() => LINE.director.follow, null, { timeout: 45000 }).catch(() => notes.push('phone: the opening shot did not reach the train')); /* it flies down from the map to today's train and stays beside it */ await stand(q, v); await take(q, v); await q.context().close(); continue; }
    if (!p || v.hash) { await p?.context().close(); p = await open(DESK, true); }
    await stand(p, v); if (v.hash) { await p.evaluate(h => { location.hash = h; }, v.hash); await p.waitForTimeout(1500); } await take(p, v);
  }
  await b.close();
  const meta = { label, shots, stats, notes: [...new Set(notes)] }; fs.writeFileSync(path.join(out, 'meta.json'), JSON.stringify(meta, null, 1));
  return meta;
}

// ---- contact sheets. A group is a pair of cells that stay side by side; desktop: two groups in a row of 4 × 640, phone: 4 × 390
async function sheets(groups, out) {
  fs.mkdirSync(out, { recursive: true }); for (const f of fs.readdirSync(out)) if (/^sheet-.*\.png$/.test(f)) fs.unlinkSync(path.join(out, f));
  const tmp = fs.mkdtempSync(path.join(out, '.cells-')), b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio'] }), pg = await b.newPage(), made = [], ff = a => execFileSync('ffmpeg', ['-v', 'error', '-y', ...a]);
  let n = 0;
  for (const [kind, w, h, rows] of [['desktop', 640, 400, 6], ['phone', 390, 844, 3]]) {
    const G = groups.filter(g => g.phone === (kind === 'phone')); if (!G.length) continue;
    for (let at = 0, page = 1; at < G.length; at += rows * 2, page++) {
      const cells = [];
      for (const g of G.slice(at, at + rows * 2)) for (const c of g.cells) {
        const lab = path.join(tmp, `l${n}.png`), cell = path.join(tmp, `c${n++}.png`); await pg.setViewportSize({ width: w, height: 30 });
        await pg.setContent(`<body style="margin:0;height:30px;background:#14171c;color:#fff;font:600 ${w < 500 ? 12 : 14}px/30px -apple-system,sans-serif;padding:0 8px;box-sizing:border-box;white-space:nowrap;overflow:hidden;border-left:${c.first ? 6 : 0}px solid #f5b93b"></body>`); await pg.evaluate(t => { document.body.textContent = t; }, c.text); await pg.screenshot({ path: lab });
        const src = c.file ? ['-i', c.file] : ['-f', 'lavfi', '-i', `color=c=gray:s=${w}x${h}`];
        ff([...src, '-i', lab, '-filter_complex', `[0]scale=${w}:${h}:force_original_aspect_ratio=decrease,pad=${w}:${h}:(ow-iw)/2:(oh-ih)/2,format=rgb24[i];[1]format=rgb24[l];[l][i]vstack`, '-frames:v', '1', cell]); cells.push(cell);
      }
      const file = path.join(out, `sheet-${kind}-${page}.png`), H = h + 30, pos = cells.map((_, i) => `${(i % 4) * w + (i % 4 >= 2 ? 12 : 0)}_${Math.floor(i / 4) * (H + 8)}`);
      if (cells.length < 2) fs.copyFileSync(cells[0], file); else ff([...cells.flatMap(c => ['-i', c]), '-filter_complex', `xstack=inputs=${cells.length}:layout=${pos.join('|')}:fill=white`, '-frames:v', '1', file]);
      made.push(file);
    }
  }
  await b.close(); fs.rmSync(tmp, { recursive: true, force: true }); return made;
}

const read = dir => JSON.parse(fs.readFileSync(path.join(dir, 'meta.json')));
if (pairing) {
  const [A, B, out] = av, a = read(A), z = read(B), find = (m, s) => m.shots.find(q => q.view === s.view && q.mode === s.mode);
  const all = [...a.shots, ...z.shots.filter(s => !find(a, s))];
  const groups = all.map(s => ({ phone: s.phone, cells: [[A, a, 'A'], [B, z, 'B']].map(([dir, m, side], i) => { const q = find(m, s); return { first: !i, file: q && path.join(dir, q.file), text: `${s.view} · ${s.mode} · ${m.label || side}${q ? '' : ' (missing)'}` }; }) }));
  console.log((await sheets(groups, out)).join('\n'));
} else {
  const [url, out] = av, meta = await shoot(url, out), views = [...new Set(meta.shots.map(s => s.view))];
  const groups = views.map(v => { const q = meta.shots.filter(s => s.view === v); return { phone: q[0].phone, cells: q.map((s, i) => ({ first: !i, file: path.join(out, s.file), text: `${v} · ${s.mode}${label ? ' · ' + label : ''}` })) }; });
  console.log((await sheets(groups, out)).join('\n')); if (meta.notes.length) console.log('NOTES\n' + meta.notes.join('\n'));
}
