// Packed build: map tiles and town data travel in bundles (packs/*.json: file name -> base64). This makes fetch() find a file inside its bundle.
// Of the map tiles only the heights are bundled: pictures are fetched one by one, so that a phone never downloads those outside its view (pack.mjs --few bundles them too).
// x_y.h.png is the half-size copy of a height tile that phones ask for (tools/heights.mjs).
// The four tiles of level 7 stay files: they are the first view, and are preloaded by name.
const root = new URL('../../', import.meta.url).href, real = self.fetch.bind(self), open = new Map();
const packOf = p => { let m = /^public\/tiles\/([0-6])\/(-?\d+)_(-?\d+)\.(h\.)?png$/.exec(p); if (m) return `${m[4] ? 'h' : 't'}${m[1]}_${m[2] >> 1}_${m[3] >> 1}`; m = /^public\/data\/life\/c(\d+)\.json$/.exec(p); return m ? `life${+m[1] >> 3}` : null; };
const bytes = s => { if (Uint8Array.fromBase64) return Uint8Array.fromBase64(s); const t = atob(s), b = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) b[i] = t.charCodeAt(i); return b; };
const get = (n, tries = 0) => real(`${root}packs/${n}.json`).then(r => { if (!r.ok) throw Error(`${n} ${r.status}`); return r.json(); });
function load(n) { let q = open.get(n); if (!q) { q = get(n); open.set(n, q); q.then(() => setTimeout(() => open.delete(n), 15000), () => open.delete(n)); } return q; }
self.fetch = async (u, o) => { const url = new URL(typeof u === 'string' ? u : u.url || String(u), self.document ? document.baseURI : root).href, p = url.startsWith(root) ? url.slice(root.length) : '', n = packOf(p); if (!n) return real(u, o);
  const s = (await load(n))[p]; if (s === undefined) return new Response(null, { status: 404 }); return new Response(bytes(s), { headers: { 'content-type': p.endsWith('.webp') ? 'image/webp' : p.endsWith('.png') ? 'image/png' : 'application/json' } }); };
