// Static dev server: node tools/serve.mjs [port] [folder]
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', process.argv[3] || '.'), port = +(process.argv[2] || 5080);
const T = { html:'text/html', js:'text/javascript', mjs:'text/javascript', css:'text/css', json:'application/json', webp:'image/webp', png:'image/png', jpg:'image/jpeg', glb:'model/gltf-binary', woff2:'font/woff2', mp3:'audio/mpeg' };
http.createServer((q, r) => {
  let f = path.normalize(path.join(root, decodeURIComponent(q.url.split('?')[0]))); if (!f.startsWith(root)) return r.writeHead(403).end();
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  fs.readFile(f, (e, b) => e ? r.writeHead(404).end() : r.writeHead(200, { 'content-type': T[path.extname(f).slice(1)] || 'application/octet-stream', 'cache-control': 'no-cache' }).end(b));
}).listen(port, '127.0.0.1', () => console.log(`Line 508 on http://localhost:${port}`));
