// Downloads. Whatever the first view needs is asked for here at once, before three.js has arrived: each file once, and counted while it comes in.
// `loading` is what a progress bar may show. value: 0..1, the share of the first view's bytes received, then the last building steps; it only rises.
// It exists before main.js runs, as window.LINE_LOADING, and later as ctx.loading.
import './packed.js';
import { DATA, CODE } from './first.js';
const q = new URLSearchParams(location.search), m = q.get('m'), has = k => !m || k === 'core' || m.split(',').includes(k), files = new Map(), got = new Map(), ears = new Set();
export const loading = window.LINE_LOADING = { value: 0, label: 'Loading' };
const BYTES = .9, wanted = DATA.filter(d => d.use.some(has)), sum = wanted.reduce((s, d) => s + d.kb, 0) + Object.values(CODE).reduce((s, v) => s + v, 0); let steps = 0, step = 0, name = 'first', ended = false;
const share = () => { let s = 0; for (const [url, f] of got) s += f * (CODE[url] ?? wanted.find(d => d.url === url)?.kb ?? 0); return Math.min(1, s / sum); };

async function read(url, priority, size) {
  const r = await fetch(url, priority ? { priority } : undefined); if (!r.ok) throw Error(`${url} ${r.status}`); if (!size || !r.body?.getReader) return r.blob();
  const parts = [], body = r.body.getReader(); let n = 0; for (;;) { const { done, value } = await body.read(); if (done) break; parts.push(value); got.set(url, Math.min(.99, (n += value.length) / size)); }
  return new Blob(parts, { type: r.headers.get('content-type') || '' });
}
// Start a download without waiting for it. The next blob() or json() of the same file gets this one
export function ahead(url, { priority, keep = false, size = 0 } = {}) {
  let f = files.get(url); if (f) { f.keep ||= keep; return f; }
  f = { keep, p: read(url, priority, size).catch(e => { if (e instanceof TypeError) return new Promise(r => setTimeout(r, 600)).then(() => read(url, priority, size)); throw e; }) }; // one more try after a broken connection
  f.p.then(() => { if (size) got.set(url, 1); }, () => files.delete(url)); files.set(url, f); return f;
}
export function blob(url, o) { const f = ahead(url, o), free = () => { if (!f.keep && files.get(url) === f) files.delete(url); }; f.p.then(free, free); return f.p; }
export const json = (url, o) => blob(url, o).then(b => b.text()).then(JSON.parse);
for (const d of wanted) ahead(d.url, { keep: d.keep, size: d.bytes });

// Modules are loaded by the browser itself, so they count when they are complete
const here = new URL('.', document.baseURI).href, seen = l => { for (const e of l) { const u = e.name.startsWith(here) ? e.name.slice(here.length) : ''; if (u in CODE) got.set(u, 1); } };
let watch = null; try { watch = new PerformanceObserver(l => seen(l.getEntries())); watch.observe({ type: 'resource', buffered: true }); } catch { }
const tell = () => { for (const f of ears) f(name, loading.value); };
const timer = setInterval(() => { const real = BYTES * share() + (steps ? (1 - BYTES) * step / steps : 0), v = Math.max(loading.value, Math.min(real, .99)); if (v - loading.value < .0005) return; loading.value += (v - loading.value) * .45; tell(); }, 80); // eased, so a file that completes at once does not make the bar jump
export const onProgress = f => { ears.add(f); };
export const progress = { code() { for (const u in CODE) got.set(u, 1); }, begin(n) { steps = n; }, label(t) { loading.label = t; }, step(k) { step++; if (k) name = k; }, end() { if (ended) return; ended = true; clearInterval(timer); watch?.disconnect(); loading.value = 1; loading.label = ''; tell(); } };
