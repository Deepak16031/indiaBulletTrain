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
  play: '<path d="M5 3.2v13.6L16.5 10z" fill="currentColor"/>', pause: '<path d="M4.5 3.5h4v13h-4zM11.5 3.5h4v13h-4z" fill="currentColor"/>', 
  close: '<path d="M4.5 4.5l11 11M15.5 4.5l-11 11"/>', sound: '<path d="M3 7.6v4.8h3.2L10.5 16V4L6.2 7.6z" fill="currentColor" stroke="none"/><path d="M13.2 7.2a4 4 0 010 5.6M15.4 4.9a7.2 7.2 0 010 10.2"/>', mute: '<path d="M3 7.6v4.8h3.2L10.5 16V4L6.2 7.6z" fill="currentColor" stroke="none"/><path d="M13.2 7.8l4.4 4.4M17.6 7.8l-4.4 4.4"/>',
  map: '<path d="M2.500 5l5-2 5 2 5-2v12l-5 2-5-2-5 2zM7.500 3v12M12.500 5v12"/>', people: '<circle cx="10" cy="6.500" r="2.700"/><path d="M4.800 17v-1.600a5.200 5.200 0 0110.400 0V17M4.300 8.900a2 2 0 111-3.700M1.500 14.500a4 4 0 012-3.200M15.700 8.900a2 2 0 10-1-3.700M18.500 14.500a4 4 0 00-2-3.200"/>',
  pin: '<path d="M10 17.5S4.2 12.300 4.200 8a5.800 5.800 0 0111.600 0c0 4.300-5.800 9.500-5.800 9.500z"/><circle cx="10" cy="8" r="2"/>', train: '<path d="M2.500 14.500V6.200c0-.8.6-1.400 1.400-1.400h5.600c4 0 6.500 3.600 8 7.300.500 1.300-.2 2.400-1.600 2.400z"/><path d="M2.500 10h9.800M11.500 5.200V10M2 17.300h16"/>', piers: '<path d="M2 6h16M2 8.800h16M5 8.800V17M10 8.800V17M15 8.800V17"/>', prev: '<path d="M12.300 4.500L6.800 10l5.500 5.500"/>', next: '<path d="M7.700 4.500l5.500 5.500-5.500 5.500"/>', info: '<circle cx="10" cy="10" r="7.300"/><path d="M10 9.200v4.600M10 6.200v.1"/>', 
  camera: '<path d="M2.500 6.500h3.300L7.300 4.300h5.400l1.500 2.200h3.300v9.200h-15z"/><circle cx="10" cy="10.900" r="2.700"/>',
  mic: '<rect x="7.400" y="2.500" width="5.200" height="9.200" rx="2.600"/><path d="M4.300 9.300a5.700 5.700 0 0011.400 0M10 15v2.600"/>',
  tune: '<path d="M2.500 6h8.200M15.300 6h2.200M2.500 14h2.200M9.300 14h8.200"/><circle cx="13" cy="6" r="2.300"/><circle cx="7" cy="14" r="2.300"/>', check: '<path d="M4 10.500l4 4L16 6"/>',
  out: '<path d="M7 4H4v12h12v-3M11 4h5v5M16 4l-7 7"/>',
  full: '<path d="M3.5 7.5v-4h4M12.5 3.5h4v4M16.5 12.5v4h-4M7.5 16.5h-4v-4"/>', small: '<path d="M7.5 3.5v4h-4M16.5 7.5h-4v-4M12.5 16.5v-4h4M3.5 12.5h4v4"/>',
};
export const icon = n => { const e = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); e.setAttribute('viewBox', '0 0 20 20'); e.setAttribute('class', 'icon'); e.setAttribute('aria-hidden', 'true'); e.innerHTML = PATHS[n]; return e; };
// the address to share: a page of its own with its own picture (tools/share.mjs) where there is one, or else the place inside the site
export const pageLink = id => location.origin + location.pathname.replace(/index\.html$/, '') + (window.LINE_PAGES?.includes(id) ? `s/${id}/` : `#${id}`);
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
