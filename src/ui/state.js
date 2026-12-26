// The two states of the line, the same wherever the interface draws them: built is a solid warm white line; to come is the same white at two fifths of its
// strength, in fine, still dots. Which stretch is which comes from the bay dates that also draw the world, for the date that is shown.
import { h } from './dom.js';
export const WARM = '#f3ebdc', SOFT = .4;
// one value for each pixel of the width: 1 where most of the bays under it have this part on the date, 0 where not. With `cap`, the kilometres of the figure
// that stands above the line, tunnels are left out (2: the reported lengths do not count them) and the line is never longer than the figure
export function stretch({ build: B, line }, part, date, W, cap = null) {
  const v = Math.floor((date - 2020.02) * 100 + .001), a = B.sched[part], L = line.length, share = new Float32Array(W), out = new Uint8Array(W), open = cap !== null;
  for (let x = 0; x < W; x++) { const i0 = B.bayOf(x / W * L), i1 = Math.max(i0 + 1, B.bayOf((x + 1) / W * L)); let n = 0, all = 0; for (let i = i0; i < i1; i++) { if (open && line.kindAt(B.sOf(i)) === 'tunnel') continue; all++; if (a[i] <= v) n++; } share[x] = all * 2 > i1 - i0 ? n / all : -1; }
  let sum = 0; for (let x = 0; x < W; x++) { out[x] = share[x] < 0 ? 2 : share[x] > .5 ? 1 : 0; if (share[x] > 0) sum += share[x]; } if (!open) return out;
  // under a figure the length counts: as many pixels as there are kilometres, the most finished ones first
  const most = Math.min(Math.floor(cap * 1000 / L * W), Math.round(sum)), order = [...out.keys()].filter(x => share[x] > 0).sort((p, q) => share[q] - share[p]); order.forEach((x, i) => { out[x] = i < most ? 1 : 0; });
  return out;
}
// ok: from stretch(); y: the middle of the line; t: how thick; step: from dot to dot; upto: how much of the width is uncovered so far
export function twoState(g, ok, y, t, { step = 6, upto = ok.length, ink = WARM } = {}) {
  const W = Math.min(ok.length, Math.ceil(upto)), r = t * .36, dot = x => { if (x > W) return; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }; g.fillStyle = ink;
  for (let x = 0; x < W;) { const is = ok[x]; let e = x; while (e < ok.length && ok[e] === is) e++;
    if (is === 2) { g.globalAlpha = SOFT; g.fillRect(x, y - .5, Math.min(e, W) - x, 1); g.globalAlpha = 1; } /* a tunnel, where only the viaduct is counted */ else if (is) g.fillRect(x, y - t / 2, Math.min(e, W) - x, t); else { g.globalAlpha = SOFT; const a = x + r + 1, b = e - r - 1; let n = 0; for (let q = (Math.ceil(a / step - .5) + .5) * step; q <= b; q += step, n++) dot(q); if (!n && b >= a - .6) dot((x + e) / 2); /* a short gap has one dot in its middle */ g.globalAlpha = 1; }
    x = e; }
}
// a line of its own under a figure
export function makeLine(ctx, part) {
  const cv = h('canvas', { class: 'line2', 'aria-hidden': true }); let key = '';
  return { el: cv, draw(date, cap) { const W = Math.round(cv.clientWidth), H = 8, dpr = Math.min(3, devicePixelRatio || 1); if (!ctx.build || !W) return; const k = `${date.toFixed(3)}|${W}|${dpr}|${cap}`; if (k === key) return; key = k; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); twoState(g, stretch(ctx, part, date, W, cap), H / 2, 4); } };
}
export const sample = built => h('i', { class: `two ${built ? 'built' : 'come'}`, 'aria-hidden': true });
export const legend = () => h('ul', { class: 'two-key' }, h('li', {}, sample(true), 'Built'), h('li', {}, sample(false), 'To come'));
