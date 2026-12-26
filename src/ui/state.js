// The two states of the line, the same wherever the interface draws them: built is a solid warm white line; to come is the same white at two fifths of its
// strength, in fine, still dots. Which stretch is which comes from the bay dates that also draw the world, for the date that is shown.
import { h } from './dom.js';
export const WARM = '#f3ebdc', SOFT = .4;
// one value for each pixel of the width: 1 where most of the bays under it have this part on the date
export function stretch({ build: B, line }, part, date, W) {
  const v = Math.floor((date - 2020.02) * 100 + .001), a = B.sched[part], out = new Uint8Array(W), L = line.length;
  for (let x = 0; x < W; x++) { const i0 = B.bayOf(x / W * L), i1 = Math.max(i0 + 1, B.bayOf((x + 1) / W * L)); let n = 0; for (let i = i0; i < i1; i++) if (a[i] <= v) n++; out[x] = n * 2 > i1 - i0 ? 1 : 0; } return out;
}
// ok: from stretch(); y: the middle of the line; t: how thick; step: from dot to dot; upto: how much of the width is uncovered so far
export function twoState(g, ok, y, t, { step = 6, upto = ok.length, ink = WARM } = {}) {
  const W = Math.min(ok.length, Math.ceil(upto)), r = t * .36, dot = x => { if (x > W) return; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }; g.fillStyle = ink;
  for (let x = 0; x < W;) { const is = ok[x]; let e = x; while (e < ok.length && ok[e] === is) e++;
    if (is) g.fillRect(x, y - t / 2, Math.min(e, W) - x, t); else { g.globalAlpha = SOFT; const a = x + r + 1, b = e - r - 1; let n = 0; for (let q = (Math.ceil(a / step - .5) + .5) * step; q <= b; q += step, n++) dot(q); if (!n && b >= a - .6) dot((x + e) / 2); /* a short gap has one dot in its middle */ g.globalAlpha = 1; }
    x = e; }
}
// a line of its own under a figure
export function makeLine(ctx, part) {
  const cv = h('canvas', { class: 'line2', 'aria-hidden': true }); let key = '';
  return { el: cv, draw(date) { const W = Math.round(cv.clientWidth), H = 8, dpr = Math.min(3, devicePixelRatio || 1); if (!ctx.build || !W) return; const k = `${date.toFixed(3)}|${W}|${dpr}`; if (k === key) return; key = k; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); twoState(g, stretch(ctx, part, date, W), H / 2, 4); } };
}
export const sample = built => h('i', { class: `two ${built ? 'built' : 'come'}`, 'aria-hidden': true });
export const legend = () => h('ul', { class: 'two-key' }, h('li', {}, sample(true), 'Built'), h('li', {}, sample(false), 'To come'));
