// Construction set-pieces: found by date, built a few milliseconds per frame when the camera comes near, dropped when it leaves.
// Each site_*.js module returns { id, name, R, place(date) -> {key, s} | null, load, build*, after, update, lamps, bays, setCut, note }.
import * as THREE from 'three';
import { uniforms } from '../core/patch.js';
import { makeKit, lerp, ss } from './site_kit.js';
import { undersea } from './site_undersea.js';
import * as more from './site_works.js';
const BUDGET = 4; // ms of building per frame
export async function create(ctx) {
  if (!ctx.build) return { update() {} }; // the line has to exist first
  const kit = makeKit(ctx), { line, origin } = ctx, all = [undersea(ctx, kit), ...more.create(ctx, kit)], v = new THREE.Vector3(), col = new THREE.Vector3(), hex = new THREE.Color();
  let lastDate = -1, bayKey = '', lampOwner = null, force = null, slow = 0, sun = null; ctx.siteBays = new Map(); ctx.siteRev = 0; for (const v of ctx.terrainUniforms?.uCutB.value || []) v.w = 0;
  // Ground taken by the fixed sites, for layers that plant or build: oriented boxes, absolute centre, axis along the line, half length and half width
  ctx.siteZones = [['undersea', 12050, -76, 170, 90], ['mountain-tunnel', 68225, 0, 64, 24], ['mountain-tunnel', 68320, 14, 40, 46], ['casting-yard', 188489, 195, 210, 100], ['casting-yard', 188489, 55, 16, 62], ['station-bkc', line.stations.find(q => q.id === 'bkc').s, 0, 250, 82]].map(([id, s, x, hl, hw]) => { const q = line.at(s, {}), h = Math.hypot(q.tx, q.tz); return { id, x: q.x - q.nx * x, z: q.z - q.nz * x, tx: q.tx / h, tz: q.tz / h, hl, hw }; });
  const F = ctx.data;
  for (const m of all) { m.at = null; m.root = null; m.phase = 0; } // phase: 0 away, 1 loading, 2 building, 3 revealing, 4 live
  const listed = all.filter(m => m.id);
  ctx.siteReady = tag => all.find(m => m.tag === tag)?.phase === 4;
  ctx.sites = listed.map(m => ({ id: m.id, name: m.name, note: m.note, facts: [], get s() { return m.at ? m.at.s : m.s; }, get active() { return !!m.at; }, get pose() { return m.at || m.s !== undefined ? m.pose(m.at || { s: m.s }) : null; }, get loaded() { return m.phase === 4; },
    enter() { force = m; }, exit() { if (force === m) force = null; } }));
  const { facts } = await import('./site_facts.js'); for (const s of ctx.sites) s.facts = facts(F, s.id);

  function relocate() { const d = ctx.clock.date; if (Math.abs(d - lastDate) < .002) return; lastDate = d; for (const m of all) { const at = m.place(d); if (!at || !m.at || at.key !== m.at.key) { if (m.phase) drop(m); m.at = at; if (at) Object.assign(at, { p: line.at(at.s, {}) }); } else m.at.date = d; } }
  function drop(m) { if (m.busy) { m.busy = false; ctx.busy--; } if (m.root) { m.root.traverse(o => { if (o.isInstancedMesh) o.dispose(); if (o.geometry && !o.geometry.userData.keep) o.geometry.dispose(); }); ctx.freeAnchor(m.root); } m.setCut?.(false); m.token = {}; m.root = null; m.gen = null; m.phase = 0; m.drop?.(); }
  async function load(m) { const tk = m.token = {}; m.phase = 1; m.busy = true; ctx.busy = (ctx.busy || 0) + 1; const p = m.at.p, root = ctx.anchor(p.x, p.z, m.lift ? m.lift(m.at) : 0); root.rotation.y = p.yaw; root.visible = false; root.name = 'site:' + (m.id || m.tag); m.root = root;
    try { await m.load(root, m.at); if (m.token !== tk) return; m.gen = m.build(m.at); m.phase = 2; } catch (e) { console.error('site', m.id || m.tag, e); ctx.errors.push(`site ${m.id || m.tag}: ${e.message}`); m.busy = false; ctx.busy--; m.phase = 5; } }
  async function warm(m) { const tk = m.token; m.phase = 3; m.after?.(m.at); m.root.updateMatrixWorld(true); const post = ctx.mods.post && !ctx.mods.post.bad, was = ctx.renderer.getRenderTarget(); // compile for the target we will really draw into
    if (post) ctx.renderer.setRenderTarget(kit.dummy ||= new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: ctx.mobile ? 2 : 4 })); const job = ctx.renderer.compileAsync(m.root, ctx.camera, ctx.scene); ctx.renderer.setRenderTarget(was); await job.catch(() => {}); if (m.token !== tk) return; m.reveal = []; m.root.traverse(o => { if (o !== m.root && (o.isMesh || o.isPoints)) { m.reveal.push([o, o.visible]); o.visible = false; } }); m.root.visible = true; }

  const lampSet = m => (i, p, r, c, gain) => { m.root.localToWorld(p); kit.U.uLP.value[i].set(p.x, p.y, p.z, r); hex.set(c); kit.U.uLC.value[i].set(hex.r, hex.g, hex.b).multiplyScalar(gain * lerp(1, m.lampK || .42, ctx.env.night)); }; // the eye adapts at night, so lamps need less
  // Inside the trench the orbit camera may go below the ground, but not through the walls
  function guard(m, D) { const c = D.cur, inside = !D.film && m.phase === 4 && D.mode === 'orbit' && m.inCut(c.x, c.z) && c.d < 2500; D.under = inside; if (!inside) return; ctx.abs(v); const f = m.floorAt(); let d = c.d; const cp = Math.cos(c.pitch), dx = -Math.sin(c.yaw) * cp, dz = Math.cos(c.yaw) * cp, dy = Math.sin(c.pitch), ok = q => { const x = c.x + dx * q, y = c.y + dy * q, z = c.z + dz * q; return m.inCut(x, z, 1.5) ? y > f : y > (ctx.groundAt ? ctx.groundAt(x, z) : 0) + 1.6; };
    if (ok(d)) return; for (let k = 0; k < 60 && !ok(d) && d > 4; k++) d *= .965; ctx.setCamera(c.x + dx * d, c.y + dy * d, c.z + dz * d); ctx.camera.updateMatrixWorld(); if (!D.trip) { c.d = d; D.goal.d = Math.min(D.goal.d, d * 1.02); } }

  relocate(); const L0 = all.find(m => m.id === 'launcher').at; if (L0) { const q = L0.p, h = Math.hypot(q.tx, q.tz), x = 20, z = 25; ctx.siteZones.push({ id: 'launcher', x: q.x - q.nx * x + q.tx * z, z: q.z - q.nz * x + q.tz * z, tx: q.tx / h, tz: q.tz / h, hl: 95, hw: 50 }); } // where it stands at the opening date
  return { all, kit, update(dt, t) {
    const D = ctx.director, E = ctx.env, night = E.night; relocate(); ctx.abs(v); const cx = v.x, cy = v.y, cz = v.z; let near = null, nd = 1e9;
    const g = E.ground; if (g && ctx.mods.sky) kit.U.uDay.value.setRGB(g[0] / Math.PI, g[1] / Math.PI, g[2] / Math.PI); else kit.U.uDay.value.setRGB(1, .97, .92).multiplyScalar(lerp(1, .02, night)); kit.U.uGlow.value = lerp(.35, 2.6, night);
    for (const m of all) { if (!m.at) continue; const p = m.at.p, r = m.dist = Math.hypot(p.x - cx, p.z - cz, Math.max(0, cy - p.y)), soon = force === m || !!D.film?.wants(m.at.s) /* the flight comes there in a few seconds */, want = (r < m.R || (soon && (r < 3e4 || D.film))) && (!m.open || m.open());
      if (m.phase === 0 && want) load(m); else if (m.phase && (r > m.R * 1.35 && !soon || (m.open && !m.open()))) drop(m);
      if (m.phase === 2) { const a = performance.now(); try { for (;;) { if (m.gen.next().done) { warm(m); break; } if (performance.now() - a > BUDGET) break; } } catch (e) { console.error('site', m.id || m.tag, e); ctx.errors.push(`site ${m.id || m.tag}: ${e.message}`); m.phase = 5; m.busy = false; ctx.busy--; } }
      if (m.phase === 3 && m.reveal) { for (let k = 0; k < 4 && m.reveal.length; k++) { const [o, vis] = m.reveal.pop(); o.visible = vis; } if (!m.reveal.length) { m.reveal = null; m.phase = 4; m.busy = false; ctx.busy--; m.setCut?.(true); } }
      if (m.phase >= 3 && m.phase < 5) { m.root.visible = r < m.R * 1.2; if (r < nd && m.lamps) { nd = r; near = m; } } }
    if (all[0].inCut) guard(all[0], D); ctx.abs(v);
    const w = new THREE.Vector3();
    for (const m of all) if (m.phase === 4 && m.root.visible) m.update(dt, t, w.copy(ctx.camera.position), m.dist);
    if (near) { for (let i = 0; i < 6; i++) kit.U.uLC.value[i].set(0, 0, 0); near.lamps(lampSet(near), 1 - night); lampOwner = near; } else if (lampOwner) { for (let i = 0; i < 6; i++) kit.U.uLC.value[i].set(0, 0, 0); lampOwner = null; }
    // tell the viaduct which bays are ours
    let key = ''; for (const m of all) if (m.phase === 4 && m.bays) key += (m.id || m.tag) + (m.bayRev | 0) + m.at.key + '|'; if (key !== bayKey) { bayKey = key; ctx.siteBays.clear(); for (const m of all) if (m.phase === 4 && m.bays) for (const [i, k] of m.bays()) ctx.siteBays.set(i, k); ctx.siteRev++; }
  }, dispose() { for (const m of all) if (m.phase) drop(m); } };
}
