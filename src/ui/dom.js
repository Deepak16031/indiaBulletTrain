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
  pin: '<path d="M10 17.5S4.2 12.300 4.200 8a5.800 5.800 0 0111.600 0c0 4.300-5.800 9.500-5.800 9.500z"/><circle cx="10" cy="8" r="2"/>', train: '<path d="M2.500 14.500V6.200c0-.8.6-1.400 1.400-1.400h5.600c4 0 6.500 3.600 8 7.300.500 1.300-.2 2.400-1.600 2.400z"/><path d="M2.500 10h9.800M11.500 5.200V10M2 17.300h16"/>', clock: '<circle cx="10" cy="10" r="7.300"/><path d="M10 5.800V10l3 2"/>', piers: '<path d="M2 6h16M2 8.800h16M5 8.800V17M10 8.800V17M15 8.800V17"/>', dots: '<path d="M4.500 10h.01M10 10h.01M15.500 10h.01" stroke-width="3"/>', film: '<path d="M3 4.500h14v11H3zM6.500 4.500v11M13.500 4.500v11M3 10h14"/>', sun: '<circle cx="10" cy="10" r="3.400"/><path d="M10 2.300v1.900M10 15.800v1.900M2.300 10h1.900M15.800 10h1.900M4.600 4.600l1.300 1.300M14.100 14.100l1.300 1.300M15.400 4.600l-1.300 1.300M5.900 14.100l-1.300 1.300"/>', sliders: '<path d="M3 6h6.500M14 6h3M3 14h3M10.500 14H17"/><circle cx="11.700" cy="6" r="2"/><circle cx="8.200" cy="14" r="2"/>', prev: '<path d="M12.300 4.500L6.800 10l5.500 5.500"/>', next: '<path d="M7.700 4.500l5.500 5.500-5.500 5.500"/>', eye: '<path d="M2 10s3-5.500 8-5.500S18 10 18 10s-3 5.500-8 5.500S2 10 2 10z"/><circle cx="10" cy="10" r="2.300"/>', info: '<circle cx="10" cy="10" r="7.300"/><path d="M10 9.200v4.600M10 6.200v.1"/>', egg: '<path d="M10 2.700c3 0 5.300 4.600 5.300 8.200a5.300 5.300 0 01-10.600 0c0-3.600 2.300-8.200 5.300-8.200z"/><path d="M5 9.600l2 1.500 2-1.500 2 1.500 2-1.500 1.900 1.300"/>',
  camera: '<path d="M2.500 6.500h3.300L7.300 4.300h5.400l1.500 2.200h3.300v9.200h-15z"/><circle cx="10" cy="10.900" r="2.700"/>',
  swap: '<path d="M3 7h13l-3.2-3.2M17 13H4l3.2 3.2"/>', out: '<path d="M7 4H4v12h12v-3M11 4h5v5M16 4l-7 7"/>',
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
