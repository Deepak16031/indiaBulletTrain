// Downloads. Whatever the first view needs is asked for here at once, before three.js has arrived: each file once, and counted while it comes in.
// `loading` is what a progress bar may show. value: 0..1, bytes received and steps done of everything the opening screen waits for (soon.js); it only rises.
// It exists before main.js runs, as window.LINE_LOADING, and later as ctx.loading.
import './packed.js';
import { DATA, CODE, NEXT } from './first.js';
import { STEPS, stepsFor, thin } from './soon.js';
const q = new URLSearchParams(location.search), m = q.get('m'), has = k => !m || k === 'core' || m.split(',').includes(k), files = new Map(), got = new Map(), ears = new Set();
export const loading = window.LINE_LOADING = { value: 0, label: 'Loading' };
const BYTES = .9, wanted = DATA.filter(d => d.use.some(has)), sum = wanted.reduce((s, d) => s + d.kb, 0) + Object.values(CODE).reduce((s, v) => s + v, 0); let steps = 0, step = 0, name = 'first', ended = false;
// What follows the first view: each step has a weight in kB and reports how far it is. A step that is left out (slow line, tapped away) leaves the sum
const sizes = new Map(Object.values(NEXT).flat().map(d => [d.url, d])), weigh = k => STEPS[k].work + STEPS[k].tiles * 120 + (STEPS[k].files || []).reduce((s, u) => s + (sizes.get(u)?.kb ?? 400), 0);
const staged = !q.has('shot') && document.documentElement.classList.contains('opening'), after = new Map(staged ? stepsFor(location).map(k => [k, { w: weigh(k), f: 0 }]) : []);
export const sizeOf = url => sizes.get(url)?.bytes ?? 0, part = url => got.get(url) ?? 0;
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
export const forget = url => files.delete(url); // nobody came for it: do not keep the copy
// How fast the line is, in Mbit/s, from what has come over it so far (time in which nothing was on its way does not count); Infinity when all came from the cache
export function speed() { let n = 0, t = 0, end = 0; for (const e of performance.getEntriesByType('resource').sort((a, b) => a.requestStart - b.requestStart)) { if (!e.transferSize || !e.requestStart) continue; n += e.transferSize; const a = Math.max(end, e.requestStart); if (e.responseEnd > a) { t += e.responseEnd - a; end = e.responseEnd; } } return n < 2e5 ? Infinity : n * 8 / 1000 / Math.max(1, t); }
export const json = (url, o) => blob(url, o).then(b => b.text()).then(JSON.parse);
for (const d of wanted) ahead(d.url, { keep: d.keep, size: d.bytes });

// Modules are loaded by the browser itself, so they count when they are complete
const here = new URL('.', document.baseURI).href, seen = l => { for (const e of l) { const u = e.name.startsWith(here) ? e.name.slice(here.length) : ''; if (u in CODE || sizes.has(u)) got.set(u, 1); } };
let watch = null; try { watch = new PerformanceObserver(l => seen(l.getEntries())); watch.observe({ type: 'resource', buffered: true }); } catch { }
const tell = () => { for (const f of ears) f(name, loading.value); };
// Under SLOW Mbit/s the opening waits for the map only. Known as soon as a megabyte is here, so that the percentage counts towards the right end early
const SLOW = 7; let slow = thin; export const isSlow = () => slow ||= speed() < SLOW;
const judge = () => { if (after.size < 2 || !after.has('map') || share() * sum < 900) return; if (isSlow()) for (const k of [...after.keys()]) if (k !== 'map') after.delete(k); judge.done = true; };
const timer = setInterval(() => { if (!judge.done) judge();  let w = sum / BYTES, real = w * (BYTES * share() + (steps ? (1 - BYTES) * step / steps : 0)); for (const a of after.values()) { w += a.w; real += a.w * a.f; } real /= w; const v = Math.max(loading.value, Math.min(real, .99)); if (v - loading.value < .0005) return; loading.value += (v - loading.value) * .45; tell(); }, 80); // eased, so a file that completes at once does not make the bar jump
export const onProgress = f => { ears.add(f); };
export const progress = { code() { for (const u in CODE) got.set(u, 1); }, begin(n) { steps = n; }, label(t) { if (t === loading.label) return; loading.label = t; tell(); }, part(k, f) { const a = after.get(k); if (a) a.f = Math.max(a.f, Math.min(1, f)); }, skip(k) { after.delete(k); }, step(k) { step++; if (k) name = k; }, end() { if (ended) return; ended = true; clearInterval(timer); watch?.disconnect(); loading.value = 1; loading.label = ''; tell(); } };
