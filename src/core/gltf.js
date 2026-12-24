// Reads .glb files. Loaded with the first model, because the first view has none. Models are packed by tools/squeeze.mjs; the unpacker is plain
// JavaScript (no WebAssembly, which some hosts forbid) and takes turns with the frames.
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from '../../vendor/meshopt/meshopt_decoder_reference.js';
import { turn } from './turns.js';
let slice = 0; const loader = new GLTFLoader().setMeshoptDecoder({ supported: true, async decodeGltfBufferAsync(count, size, source, mode, filter) {
  if (performance.now() - slice > 3) { await turn(); slice = performance.now(); } const out = new Uint8Array(count * size); MeshoptDecoder.decodeGltfBuffer(out, count, size, source, mode, filter); return out; } });
export const parse = buffer => loader.parseAsync(buffer, '');
// base64 -> bytes, a piece at a time
export async function unbase64(t) { if (Uint8Array.fromBase64) return Uint8Array.fromBase64(t); const out = new Uint8Array(t.length / 4 * 3 - (t.endsWith('==') ? 2 : t.endsWith('=') ? 1 : 0)), N = 1 << 18; let o = 0; for (let i = 0; i < t.length; i += N) { await turn(); const s = atob(t.slice(i, i + N)); for (let k = 0; k < s.length; k++) out[o++] = s.charCodeAt(k); } return out; }
