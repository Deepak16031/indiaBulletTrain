// Half-size copies of the height tiles for phones: every second sample of a 257 x 257 tile, about a quarter of the bytes.
// A PNG in, a PNG out, with nothing but Node: height = (red * 256 + green) / 8 - 100 metres, so samples are picked, never averaged. Neighbours keep the same edge.
import zlib from 'node:zlib';
const table = Int32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? n >>> 1 ^ 0xEDB88320 : n >>> 1; return n; }), crc = b => { let c = -1; for (const x of b) c = table[(c ^ x) & 255] ^ c >>> 8; return (c ^ -1) >>> 0; };
const paeth = (a, b, c) => { const p = a + b - c, x = Math.abs(p - a), y = Math.abs(p - b), z = Math.abs(p - c); return x <= y && x <= z ? a : y <= z ? b : c; };
export function half(png) {
  const w = png.readUInt32BE(16), h = png.readUInt32BE(20), depth = png[24], type = png[25], n = { 0: 1, 2: 3, 6: 4 }[type]; if (depth !== 8 || !n || n < 3 || png[28]) throw Error(`heights: unexpected PNG (${depth} bit, type ${type})`);
  const idat = []; for (let p = 8; p < png.length;) { const l = png.readUInt32BE(p); if (png.toString('latin1', p + 4, p + 8) === 'IDAT') idat.push(png.subarray(p + 8, p + 8 + l)); p += l + 12; }
  const raw = zlib.inflateSync(Buffer.concat(idat)), L = w * n, px = Buffer.alloc(L * h);
  for (let y = 0; y < h; y++) { const f = raw[y * (L + 1)]; for (let x = 0; x < L; x++) { const v = raw[y * (L + 1) + 1 + x], a = x >= n ? px[y * L + x - n] : 0, b = y ? px[(y - 1) * L + x] : 0, c = x >= n && y ? px[(y - 1) * L + x - n] : 0; px[y * L + x] = v + [0, a, b, a + b >> 1, paeth(a, b, c)][f]; } }
  const W = (w >> 1) + 1, H = (h >> 1) + 1, M = W * 3, o = Buffer.alloc(M * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let k = 0; k < 2; k++) o[y * M + x * 3 + k] = px[y * 2 * L + x * 2 * n + k];
  const out = Buffer.alloc((M + 1) * H), row = Buffer.alloc(M); for (let y = 0; y < H; y++) { let best = Infinity; for (let f = 0; f < 5; f++) { let s = 0; for (let x = 0; x < M; x++) { const a = x >= 3 ? o[y * M + x - 3] : 0, b = y ? o[(y - 1) * M + x] : 0, c = x >= 3 && y ? o[(y - 1) * M + x - 3] : 0; row[x] = o[y * M + x] - [0, a, b, a + b >> 1, paeth(a, b, c)][f]; s += row[x] < 128 ? row[x] : 256 - row[x]; } if (s < best) { best = s; out[y * (M + 1)] = f; row.copy(out, y * (M + 1) + 1); } } }
  const chunk = (t, d) => { const b = Buffer.alloc(d.length + 12); b.writeUInt32BE(d.length); b.write(t, 4, 'latin1'); d.copy(b, 8); b.writeUInt32BE(crc(b.subarray(4, d.length + 8)), d.length + 8); return b; }, head = Buffer.alloc(13); head.writeUInt32BE(W); head.writeUInt32BE(H, 4); head[8] = 8; head[9] = 2;
  return Buffer.concat([png.subarray(0, 8), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(out, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
