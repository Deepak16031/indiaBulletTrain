// Static dev server: node tools/serve.mjs [port] [folder]
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib'; import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', process.argv[3] || '.'), port = +(process.argv[2] || 5080);
const T = { html:'text/html', js:'text/javascript', mjs:'text/javascript', css:'text/css', json:'application/json', webp:'image/webp', svg:'image/svg+xml', png:'image/png', jpg:'image/jpeg', glb:'model/gltf-binary', woff2:'font/woff2', mp3:'audio/mpeg' };
// Text goes out with brotli, as the real hosts do it; each file is packed once per change
const packed = new Map(), text = /^\.(html|m?js|css|json)$/, pack = (f, b) => { const k = `${b.length} ${fs.statSync(f).mtimeMs}`, c = packed.get(f); if (c?.k === k) return c.b; const z = zlib.brotliCompressSync(b, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 4 } }); packed.set(f, { k, b: z }); return z; };
http.createServer((q, r) => {
  let f = path.normalize(path.join(root, decodeURIComponent(q.url.split('?')[0]))); if (!f.startsWith(root)) return r.writeHead(403).end();
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  fs.readFile(f, (e, b) => { if (e) return r.writeHead(404).end(); const x = path.extname(f), br = text.test(x) && b.length > 1000 && /\bbr\b/.test(q.headers['accept-encoding'] || '');
    const tag = `"${b.length}-${fs.statSync(f).mtimeMs}"`; if (q.headers['if-none-match'] === tag) return r.writeHead(304, { etag: tag, 'cache-control': 'no-cache' }).end(); // a second visit asks again and gets a short answer, as on the real host
    r.writeHead(200, { etag: tag, 'content-type': T[x.slice(1)] || 'application/octet-stream', 'cache-control': 'no-cache', ...(br ? { 'content-encoding': 'br', vary: 'accept-encoding' } : {}) }).end(br ? pack(f, b) : b); });
}).listen(port, '127.0.0.1', () => console.log(`Line 508 on http://localhost:${port}`));
