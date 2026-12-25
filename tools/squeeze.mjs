// Makes models smaller without changing what is seen: node tools/squeeze.mjs [name ...] [--check]
// Run it after a Blender script in assets/src has written public/models/<name>.glb. It rewrites the file in place; a file that is already
// squeezed is left alone, so running it twice is safe. To open a squeezed model in Blender again: node tools/squeeze.mjs --open name out.glb
//
// What it does (EXT_meshopt_compression, a published glTF extension that three.js reads):
//   positions  on a grid of at most 0.5 mm (error 0.25 mm), still 32-bit floats after loading
//   normals    in steps of 1/2048 (0.03 degrees), still 32-bit floats after loading; the coaches of the party train (car_*) in steps of 1/256 (0.2 degrees), positions within 0.25 mm: light is baked there
//   colours    16-bit baked light keeps 10 bits; 8-bit stays as it is
//   triangles  same triangles, in an order that packs well. Glass keeps its order, because blending depends on it
// Nodes, names, empties, materials and extras are untouched.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { MeshoptEncoder as E } from 'meshoptimizer'; import { MeshoptDecoder as D } from '../vendor/meshopt/meshopt_decoder_reference.js';
const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '../public/models'), EXT = 'EXT_meshopt_compression', GRID = .0005, NORMAL_BITS = 13;
const TYPES = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }, WIDTH = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const bytes = a => new Uint8Array(a.buffer, a.byteOffset, a.byteLength), pad4 = n => (n + 3) & ~3;

export function readGlb(b) {
  const n = b.readUInt32LE(12), json = JSON.parse(b.subarray(20, 20 + n).toString()), bin = b.subarray(28 + n, 28 + n + b.readUInt32LE(20 + n));
  const view = i => { const v = json.bufferViews[i], x = v.extensions?.[EXT]; if (!x) return { data: bin.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength), stride: v.byteStride }; const out = new Uint8Array(x.count * x.byteStride); D.decodeGltfBuffer(out, x.count, x.byteStride, new Uint8Array(bin.subarray(x.byteOffset || 0, (x.byteOffset || 0) + x.byteLength)), x.mode, x.filter); return { data: Buffer.from(out.buffer), stride: x.mode === 'ATTRIBUTES' ? x.byteStride : 0 }; };
  // an accessor as a tight typed array
  const read = i => { const a = json.accessors[i], T = TYPES[a.componentType], w = WIDTH[a.type], size = T.BYTES_PER_ELEMENT * w, { data, stride = 0 } = view(a.bufferView), step = stride || size, out = new Uint8Array(a.count * size); for (let k = 0; k < a.count; k++) out.set(data.subarray((a.byteOffset || 0) + k * step, (a.byteOffset || 0) + k * step + size), k * size); return new T(out.buffer); };
  return { json, read, squeezed: !!json.extensionsUsed?.includes(EXT) };
}
export function writeGlb(json, chunks) {
  const bin = Buffer.concat(chunks), short = (k, v) => typeof v === 'number' && !Number.isInteger(v) ? +v.toPrecision(9) : v; let j = Buffer.from(JSON.stringify(json, short)); j = Buffer.concat([j, Buffer.alloc(pad4(j.length) - j.length, 32)]);
  const h = Buffer.alloc(20), g = Buffer.alloc(8); h.write('glTF', 0); h.writeUInt32LE(2, 4); h.writeUInt32LE(28 + j.length + bin.length, 8); h.writeUInt32LE(j.length, 12); h.write('JSON', 16); g.writeUInt32LE(bin.length, 0); g.write('BIN\0', 4); return Buffer.concat([h, j, g, bin]);
}
// Grid step for positions: the largest coordinate decides how many bits are needed
const positionBits = a => { let m = 0; for (const v of a) m = Math.max(m, Math.abs(v)); return Math.min(24, Math.max(12, Math.ceil(Math.log2(Math.max(m, 1e-3) / GRID)) + 2)); };

export function squeeze(buffer, coach = false) {
  const { json, read } = readGlb(buffer), out = structuredClone(json), chunks = [], views = []; let at = 0, plain = 0;
  const shared = new Map(); for (const m of json.meshes) for (const p of m.primitives) for (const i of [p.indices, ...Object.values(p.attributes)]) shared.set(i, (shared.get(i) || 0) + 1);
  const put = (acc, coded, count, stride, mode, filter) => { const size = pad4(count * stride), data = Buffer.concat([Buffer.from(coded), Buffer.alloc(pad4(coded.length) - coded.length)]); views.push({ buffer: 1, byteOffset: plain, byteLength: count * stride, ...(mode === 'ATTRIBUTES' ? { byteStride: stride } : {}), target: mode === 'ATTRIBUTES' ? 34962 : 34963, extensions: { [EXT]: { buffer: 0, byteOffset: at, byteLength: coded.length, byteStride: stride, count, mode, ...(filter ? { filter } : {}) } } }); chunks.push(data); at += data.length; plain += size; acc.bufferView = views.length - 1; delete acc.byteOffset; };
  const done = new Set();
  for (const m of json.meshes) for (const p of m.primitives) {
    if (p.mode !== undefined && p.mode !== 4) throw Error('only triangle meshes are expected');
    const ids = Object.values(p.attributes), single = [p.indices, ...ids].every(i => shared.get(i) === 1), glass = /^glass/.test(json.materials?.[p.material]?.name || ''), count = json.accessors[ids[0]].count;
    let index = p.indices === undefined ? null : Uint32Array.from(read(p.indices)), map = null, n = count;
    if (index && single) { // glass: number the vertices by first use, but keep the triangles where they are
      if (glass) { map = new Uint32Array(count).fill(0xffffffff); n = 0; for (const i of index) if (map[i] === 0xffffffff) map[i] = n++; index = index.map(i => map[i]); }
      else [map, n] = E.reorderMesh(index, true, true); // renumbers index in place
    }
    if (index && !done.has(p.indices)) { done.add(p.indices); const a = out.accessors[p.indices], T = n <= 65535 ? Uint16Array : Uint32Array, data = T.from(index); a.componentType = T === Uint16Array ? 5123 : 5125; put(a, E.encodeGltfBuffer(bytes(data), data.length, T.BYTES_PER_ELEMENT, 'TRIANGLES'), data.length, T.BYTES_PER_ELEMENT, 'TRIANGLES'); }
    for (const [name, i] of Object.entries(p.attributes)) {
      if (done.has(i)) continue; done.add(i); const a = out.accessors[i], w = WIDTH[a.type], src = read(i); let v = src;
      if (map) { v = new src.constructor(n * w); for (let k = 0; k < count; k++) if (map[k] !== 0xffffffff) for (let c = 0; c < w; c++) v[map[k] * w + c] = src[k * w + c]; }
      a.count = n; const stride = v.BYTES_PER_ELEMENT * w;
      if (v instanceof Float32Array) { const coded = E.encodeFilterExp(v, n, stride, name === 'NORMAL' ? (coach ? 9 : NORMAL_BITS) : name === 'POSITION' ? positionBits(v) - (coach ? 1 : 0) : 16, 'SharedComponent'); put(a, E.encodeGltfBuffer(coded, n, stride, 'ATTRIBUTES', 0), n, stride, 'ATTRIBUTES', 'EXPONENTIAL'); }
      else { if (v instanceof Uint16Array && a.normalized) v = v.map(q => q > 65503 ? 65535 : (q + 32) & ~63); put(a, E.encodeGltfBuffer(bytes(v), n, stride, 'ATTRIBUTES', 0), n, stride, 'ATTRIBUTES'); }
      if (name === 'POSITION') { const q = decode(views[a.bufferView], chunks[a.bufferView]), lo = Array(3).fill(Infinity), hi = Array(3).fill(-Infinity); for (let k = 0; k < q.length; k++) { lo[k % 3] = Math.min(lo[k % 3], q[k]); hi[k % 3] = Math.max(hi[k % 3], q[k]); } a.min = lo; a.max = hi; }
    }
  }
  if (done.size !== json.accessors.length) throw Error('accessors outside meshes are not expected');
  out.bufferViews = views; out.buffers = [{ byteLength: at }, { byteLength: plain, extensions: { [EXT]: { fallback: true } } }]; for (const k of ['extensionsUsed', 'extensionsRequired']) out[k] = [...new Set([...(out[k] || []), EXT])];
  return writeGlb(out, chunks);
}
const decode = (view, chunk) => { const x = view.extensions[EXT], o = new Uint8Array(x.count * x.byteStride); D.decodeGltfBuffer(o, x.count, x.byteStride, new Uint8Array(chunk.subarray(0, x.byteLength)), x.mode, x.filter); return new Float32Array(o.buffer); };
// The same model without the extension, for tools that cannot read it
export function open(buffer) { const { json, read } = readGlb(buffer), out = structuredClone(json), chunks = []; let at = 0; out.bufferViews = []; out.accessors.forEach((a, i) => { const d = Buffer.from(bytes(read(i))), data = Buffer.concat([d, Buffer.alloc(pad4(d.length) - d.length)]); out.bufferViews.push({ buffer: 0, byteOffset: at, byteLength: d.length }); a.bufferView = i; delete a.byteOffset; chunks.push(data); at += data.length; }); out.buffers = [{ byteLength: at }]; for (const k of ['extensionsUsed', 'extensionsRequired']) { out[k] = (out[k] || []).filter(e => e !== EXT); if (!out[k].length) delete out[k]; } return writeGlb(out, chunks); }

// Largest difference between two versions of a model: triangles are matched by their corners, whatever order they come in
export function compare(a, b) {
  const A = readGlb(a), B = readGlb(b), worst = { mm: 0, normalDeg: 0, colour: 0 };
  A.json.meshes.forEach((m, mi) => m.primitives.forEach((p, pi) => {
    const q = B.json.meshes[mi].primitives[pi], side = (G, p) => { const I = G.read(p.indices), P = G.read(p.attributes.POSITION), N = G.read(p.attributes.NORMAL), c = p.attributes.COLOR_0, C = c === undefined ? null : G.read(c), full = C && (C instanceof Uint16Array ? 65535 : 255), w = C && WIDTH[G.json.accessors[c].type]; return { n: I.length, corner: k => { const i = I[k]; return [P[i * 3], P[i * 3 + 1], P[i * 3 + 2], N[i * 3], N[i * 3 + 1], N[i * 3 + 2], ...(C ? [C[i * w] / full, C[i * w + 1] / full, C[i * w + 2] / full] : [])]; } }; };
    const x = side(A, p), y = side(B, q); if (x.n !== y.n) throw Error(`${m.name}: ${x.n} and ${y.n} indices`);
    const cell = c => `${Math.round(c[0] * 100)},${Math.round(c[1] * 100)},${Math.round(c[2] * 100)}`, grid = new Map(), diff = (c, d) => { let s = 0; for (let k = 0; k < c.length; k++) s += Math.abs(c[k] - d[k]) * (k < 3 ? 50 : 1); return s; };
    for (let k = 0; k < y.n; k++) { const c = y.corner(k), g = cell(c); (grid.get(g) || grid.set(g, []).get(g)).push(c); }
    for (let k = 0; k < x.n; k += 7) { const c = x.corner(k); let best = null, bd = 1e9; const [i, j, l] = cell(c).split(',').map(Number); for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) for (let w = -1; w <= 1; w++) for (const d of grid.get(`${i + u},${j + v},${l + w}`) || []) { const s = diff(c, d); if (s < bd) { bd = s; best = d; } }
      if (!best) throw Error(`${m.name}: a corner is missing`); worst.mm = Math.max(worst.mm, Math.hypot(c[0] - best[0], c[1] - best[1], c[2] - best[2]) * 1000); const dot = (c[3] * best[3] + c[4] * best[4] + c[5] * best[5]) / (Math.hypot(c[3], c[4], c[5]) * Math.hypot(best[3], best[4], best[5]) || 1); worst.normalDeg = Math.max(worst.normalDeg, Math.acos(Math.min(1, dot)) * 57.3); for (let k = 6; k < c.length; k++) worst.colour = Math.max(worst.colour, Math.abs(c[k] - best[k])); }
  })); return worst;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), check = args.includes('--check'), names = args.filter(a => !a.startsWith('--')); await E.ready;
  if (args.includes('--open')) { fs.writeFileSync(names[1], open(fs.readFileSync(path.join(DIR, names[0] + '.glb')))); console.log('wrote', names[1]); }
  else for (const f of names.length ? names.map(n => n + '.glb') : fs.readdirSync(DIR).filter(f => f.endsWith('.glb'))) {
    const file = path.join(DIR, f), was = fs.readFileSync(file); if (readGlb(was).squeezed) { console.log(f, 'already squeezed', (was.length / 1e6).toFixed(2), 'MB'); continue; }
    const now = squeeze(was, /^car_/.test(f)), w = check ? compare(was, now) : null; fs.writeFileSync(file, now);
    console.log(f, (was.length / 1e6).toFixed(2), '->', (now.length / 1e6).toFixed(2), 'MB', w ? `largest differences: ${w.mm.toFixed(2)} mm, ${w.normalDeg.toFixed(3)} deg, light ${(w.colour * 100).toFixed(2)} %` : '');
  }
}
