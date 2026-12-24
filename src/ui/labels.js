// Names floating over the world. Each is projected from its world position with the same vertical exaggeration and Earth curvature the shaders use.
import { h, clamp } from './dom.js';
import { CITIES, SEAS } from './names.js';
import { curveDrop } from '../core/patch.js';
const R = 6371000, D2R = Math.PI / 180, xz = (lat, lon) => [6385500 * Math.cos(lat * D2R) * (lon - 72.95) * D2R, -6343624 * (lat - 21.08) * D2R];
export function makeLabels(ctx, places, onPick) {
  const root = h('div', { class: 'labels', 'aria-hidden': true }), items = [], rank = { mumbai: 0, sabarmati: 3, ahmedabad: 0, surat: 0, vadodara: 1, vapi: 2, bharuch: 2, anand: 3, bilimora: 3, thane: 3, virar: 3, boisar: 3 };
  const add = (o, cls, text, act) => { const e = h('div', { class: `lb ${cls}` }, act ? h('button', { type: 'button', tabindex: -1, onclick: act }, text) : h('span', { text })); if (cls !== 'sea') e.prepend(h('i')); root.append(e); items.push({ ...o, e, box: e.lastChild, w: 0, h: 0, on: false, side: -1 }); };
  for (const p of places.list) if (p.kind === 'station') { const a = ctx.line.at(p.s); add({ id: p.id, x: a.x, z: a.z, y: Math.max(a.y, a.ground), pr: rank[p.id], station: true }, 'st', p.name, () => onPick(p.id)); }
  for (const p of places.list) if (p.kind === 'river' && p.len >= 300 || p.kind === 'view' && p.id !== 'line') { const a = ctx.line.at(p.s); add({ id: p.id, x: a.x, z: a.z, y: Math.max(a.y, a.ground), pr: 6, far: 60000 }, 'pt', p.river || p.name, () => onPick(p.id)); }
  for (const [n, la, lo, r] of CITIES) { const [x, z] = xz(la, lo); add({ x, z, y: 60, pr: 3.5 + r, rank: r }, 'city', n); }
  for (const [n, la, lo, a, b] of SEAS) { const [x, z] = xz(la, lo); add({ x, z, y: 0, pr: 3.2, sea: [a, b] }, 'sea', n); }
  items.sort((a, b) => a.pr - b.pr); const measure = () => { for (const q of items) { q.w = q.box.offsetWidth; q.h = q.box.offsetHeight; } }; let key = '', measured = false, tidy = false;
  const boxes = [], hit = (a, b, c, d) => boxes.some(q => a < q[2] && c > q[0] && b < q[3] && d > q[1]);
  const api = { root, project(x, z, y) { const c = ctx.camera, V = c.matrixWorldInverse.elements, P = c.projectionMatrix.elements, X = x - ctx.origin.x - c.position.x, Z = z - ctx.origin.z - c.position.z, Y = y * ctx.uniforms.uExag.value - curveDrop(Math.hypot(X, Z)) - c.position.y, w = V[2] * X + V[6] * Y + V[10] * Z; return [((V[0] * X + V[4] * Y + V[8] * Z) * P[0] + w * P[8]) / -w * innerWidth / 2 + innerWidth / 2, innerHeight / 2 - ((V[1] * X + V[5] * Y + V[9] * Z) * P[5] + w * P[9]) / -w * innerHeight / 2]; }, measure() { measured = false; }, dirty() { key = ''; }, blocked: [], selected: null, update(show) {
    if (!show) { if (root._on !== false) { root._on = false; root.classList.remove('on'); } return; } if (root._on !== true) { root._on = true; root.classList.add('on'); key = ''; }
    const c = ctx.camera, V = c.matrixWorldInverse.elements, P = c.projectionMatrix.elements, W = innerWidth, H = innerHeight, k = `${(c.position.x + ctx.origin.x).toFixed(1)}|${c.position.y.toFixed(1)}|${(c.position.z + ctx.origin.z).toFixed(1)}|${V[0].toFixed(5)}|${V[9].toFixed(5)}|${P[0].toFixed(4)}|${P[8].toFixed(4)}|${P[9].toFixed(4)}|${W}|${H}|${api.selected}|${api.blocked.length}`;
    if (k === key) { if (tidy) return; tidy = true; for (const q of items) { q.side = -1; q.cls = 0; } } else { key = k; tidy = false; } if (!measured) { measure(); measured = true; } const alt = Math.max(1, c.position.y), ex = ctx.uniforms.uExag.value, hor = Math.sqrt(2 * R * alt), dist = ctx.director.cur.d; boxes.length = 0; for (const b of api.blocked) boxes.push(b);
    for (const q of items) {
      const X = q.x - ctx.origin.x - c.position.x, Z = q.z - ctx.origin.z - c.position.z, d2 = Math.hypot(X, Z), Y = q.y * ex - curveDrop(d2) - c.position.y; let on = d2 < hor * 1.02 + Math.sqrt(2 * R * Math.max(0, q.y * ex));
      if (q.sea) on &&= dist > q.sea[0] && dist < q.sea[1]; else if (q.rank) on &&= q.rank === 1 ? dist > 7e5 : q.rank === 2 ? dist > 2.2e5 : q.rank === 3 ? dist > 1.2e5 && dist < 1.1e6 : dist > 14000 && dist < 4.2e5; else if (q.far) on &&= dist < q.far && d2 < q.far * 1.6; else on &&= alt > 4000 || d2 < 30000;
      if (q.id && q.id === api.selected && dist < 30000) on = false;
      if (on) { const vx = V[0] * X + V[4] * Y + V[8] * Z, vy = V[1] * X + V[5] * Y + V[9] * Z, vz = V[2] * X + V[6] * Y + V[10] * Z;
        if (vz > -.5) on = false; else { const sx = ((vx * P[0] + vz * P[8]) / -vz * .5 + .5) * W, sy = (.5 - (vy * P[5] + vz * P[9]) / -vz * .5) * H; if (sx < -20 || sx > W + 20 || sy < 50 || sy > H) on = false; else {
          const g = q.station ? 14 : q.sea ? 0 : 9, fit = side => { const a = side === 0 ? sx - q.w / 2 : side < 0 ? sx - g - q.w : sx + g, b = side === 0 ? sy - q.h / 2 : sy - q.h / 2; return a < 6 || a + q.w > W - 6 || hit(a - 5, b - 3, a + q.w + 5, b + q.h + 3) ? null : [a, b]; };
          let side = q.sea ? 0 : q.side, p = fit(side); if (!p && !q.sea) { side = -side; p = fit(side); } if (!p) on = false; else { if (q.side !== side || !q.cls) { q.side = side; q.cls = 1; q.e.classList.toggle('r', side > 0); } boxes.push([p[0] - 5, p[1] - 3, p[0] + q.w + 5, p[1] + q.h + 3]); q.e.style.transform = `translate3d(${sx.toFixed(1)}px,${sy.toFixed(1)}px,0)`; } } } }
      if (on !== q.on) { q.on = on; q.e.classList.toggle('on', on); }
    } } };
  return api;
}
