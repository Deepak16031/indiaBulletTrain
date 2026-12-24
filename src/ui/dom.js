// Small DOM and formatting helpers. All data reaches the page through textContent.
export function h(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const k in props) { const v = props[k]; if (v == null || v === false) continue;
    if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v; else if (k === 'html') e.innerHTML = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'style') e.style.cssText = v; else e.setAttribute(k, v === true ? '' : v); }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c);
  return e;
}
export function s(tag, props = {}, ...kids) { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in props) if (props[k] != null) e.setAttribute(k, props[k]); for (const c of kids.flat()) if (c != null) e.append(c); return e; }
const PATHS = {
  play: '<path d="M5 3.2v13.6L16.5 10z" fill="currentColor"/>', pause: '<path d="M4.5 3.5h4v13h-4zM11.5 3.5h4v13h-4z" fill="currentColor"/>', stop: '<path d="M4.5 4.5h11v11h-11z" fill="currentColor"/>',
  close: '<path d="M4.5 4.5l11 11M15.5 4.5l-11 11"/>', more: '<path d="M3 5.5h14M3 10h14M3 14.5h14"/>', sound: '<path d="M3 7.6v4.8h3.2L10.5 16V4L6.2 7.6z" fill="currentColor" stroke="none"/><path d="M13.2 7.2a4 4 0 010 5.6M15.4 4.9a7.2 7.2 0 010 10.2"/>', mute: '<path d="M3 7.6v4.8h3.2L10.5 16V4L6.2 7.6z" fill="currentColor" stroke="none"/><path d="M13.2 7.8l4.4 4.4M17.6 7.8l-4.4 4.4"/>',
  swap: '<path d="M3 7h13l-3.2-3.2M17 13H4l3.2 3.2"/>', out: '<path d="M7 4H4v12h12v-3M11 4h5v5M16 4l-7 7"/>',
};
export const icon = n => { const e = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); e.setAttribute('viewBox', '0 0 20 20'); e.setAttribute('class', 'icon'); e.setAttribute('aria-hidden', 'true'); e.innerHTML = PATHS[n]; return e; };
export const setText = (e, t) => { if (e._t !== t) { e._t = t; e.textContent = t; } };
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
export const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const dec = iso => { const p = iso.split('-').map(Number), y = p[0], m = p[1] || 7, d = p[2] || 15, t0 = Date.UTC(y, 0, 1), t1 = Date.UTC(y + 1, 0, 1); return y + (Date.UTC(y, m - 1, d) - t0) / (t1 - t0); };
export const parts = d => { const y = Math.floor(d + 1e-9), t0 = Date.UTC(y, 0, 1), t1 = Date.UTC(y + 1, 0, 1), x = new Date(t0 + (d - y) * (t1 - t0) + 6e5); return { y: x.getUTCFullYear(), m: x.getUTCMonth(), d: x.getUTCDate() }; };
export const monthYear = d => { const p = parts(d); return `${LONG[p.m]} ${p.y}`; };
export const isoText = iso => { const [y, m, d] = iso.split('-').map(Number); return m ? d ? `${d} ${MON[m - 1]} ${y}` : `${MON[m - 1]} ${y}` : `${y}`; };
export const num = (v, f = 0) => v.toLocaleString('en-IN', { maximumFractionDigits: f, minimumFractionDigits: 0 });
export const metres = m => m >= 5000 ? `${num(m / 1000, 1)} km` : `${num(m)} m`;
// "NHSRCL press release, 2026-07-18: "Title"" -> "NHSRCL press release, 18 Jul 2026"
export const sourceName = d => { if (!d) return 'Source'; const m = d.match(/^(.*?), (\d{4}-\d\d-\d\d)/); if (m) return `${m[1]}, ${isoText(m[2])}`; return d.split(/, (?:reporting|quoting|citing|NHSRCL)/)[0]; };
export const link = (href, text, title) => /^https?:/.test(href || '') ? h('a', { href, rel: 'noopener', target: '_blank', title, class: 'src' }, text) : h('span', { class: 'src', title }, text);
export const cap = t => t ? t[0].toUpperCase() + t.slice(1) : t;
