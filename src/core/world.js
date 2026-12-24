// Context shared by all modules: renderer, floating origin, model loading, tiny event bus.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { uniforms } from './patch.js';
import * as T from './textures.js';
export function makeBus() { const m = {}; return { on(k, f) { (m[k] ||= []).push(f); return () => m[k] = m[k].filter(g => g !== f); }, emit(k, v) { (m[k] || []).forEach(f => f(v)); } }; }
export function makeContext(canvas) {
  const mobile = matchMedia('(pointer:coarse)').matches && Math.min(innerWidth, innerHeight) < 820, q = new URLSearchParams(location.search);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, reversedDepthBuffer: true, powerPreference: 'high-performance', preserveDrawingBuffer: q.has('shot') });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.NoToneMapping; renderer.info.autoReset = false;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 1, .3, 6e6), origin = new THREE.Vector3(), anchors = new Set();
  const ctx = { renderer, scene, camera, origin, uniforms, bus: makeBus(), query: q, mobile,
    quality: { lod: mobile ? 1.0 : 1.6, dpr: Math.min(devicePixelRatio, 1.5), shadows: mobile ? 1024 : 2048, density: mobile ? .4 : 1 },
    env: { sunDir: uniforms.uSunDir.value, sunColor: uniforms.uSunColor.value, night: 0, hour: 15.6, weather: 'clear', fog: 1 }, clock: { date: 2026.98, t: 0 },
    detailTexture: T.detail(), waterTexture: T.waterNormal(),
    anchor(x, z, y = 0) { const g = new THREE.Group(); g.abs = { x, z }; g.position.set(x - origin.x, y, z - origin.z); anchors.add(g); scene.add(g); return g; },
    freeAnchor(g) { anchors.delete(g); scene.remove(g); },
    abs(v = new THREE.Vector3()) { return v.set(camera.position.x + origin.x, camera.position.y, camera.position.z + origin.z); },
    // Camera is set in abs coordinates; the origin follows it on a 4096 m lattice
    setCamera(x, y, z) { const G = 4096, ox = Math.round(x / G) * G, oz = Math.round(z / G) * G; if (Math.abs(x - origin.x) > G * .75 || Math.abs(z - origin.z) > G * .75) { origin.set(ox, 0, oz); uniforms.uOrigin.value.copy(origin); for (const g of anchors) g.position.set(g.abs.x - ox, g.position.y, g.abs.z - oz); ctx.bus.emit('rebase', origin); } camera.position.set(x - origin.x, y, z - origin.z); },
  };
  // ---- materials: assets name them, the engine owns the look
  const mats = {}, P = { concrete: [0xb9b4aa, .82, 0], concrete_dark: [0x7d7a74, .9, 0], steel: [0x8b9197, .38, .85], steel_painted_blue: [0x1f5c99, .45, .25], steel_painted_yellow: [0xf0b21c, .5, .15], steel_painted_red: [0xb8322a, .5, .15], glass: [0x9fc6d6, .06, .1], glass_dark: [0x0d1519, .08, .3], roof_white: [0xeceae4, .5, 0], roof_metal: [0xb9c0c5, .35, .7], floor: [0xc9c3b8, .35, 0], platform_edge: [0xe8c22a, .7, 0], sign_yellow: [0xf7c600, .5, 0], sign_blue: [0x0d4c92, .5, 0], light_warm: [0xffd9a0, .5, 0, 0xffc070], light_cool: [0xdcecff, .5, 0, 0xcfe4ff], light_red: [0xff3a28, .5, 0, 0xff2414], train_white: [0xe2d5ba, .22, .05], train_green: [0xef6510, .24, .1], train_stripe: [0xf56d0a, .28, .1], train_grey: [0x5d6367, .5, .4], rubber: [0x17181a, .85, 0], soil: [0x8a6a49, 1, 0], foliage: [0x4c6b2c, .95, 0], wood: [0x7b5637, .85, 0] };
  ctx.mat = (name, base) => { const own = base && /^(wood|foliage)$/.test(name); /* these come in several colours */ const k = P[name] && !own ? name : `${name}#${base ? base.color.getHexString() : ''}`; if (mats[k]) return mats[k]; const p = P[name], c = p && !own ? new THREE.Color(p[0]) : base ? base.color.clone() : new THREE.Color(.7, .7, .7);
    const m = new THREE.MeshStandardMaterial({ color: c, roughness: p ? p[1] : base?.roughness ?? .7, metalness: p ? p[2] : base?.metalness ?? 0 }); m.name = name; m.vertexColors = true;
    if (p && p[3]) { m.emissive = new THREE.Color(p[3]); m.userData.glow = 1; m.emissiveIntensity = 1; } if (name === 'glass') { m.transparent = true; m.opacity = .38; m.depthWrite = false; } return mats[k] = m; };
  ctx.mats = mats;
  const loader = new GLTFLoader(), cache = {};
  const raw = name => window.LINE_PACKED ? fetch(`public/models/${name}.json`).then(r => { if (!r.ok) throw Error(name); return r.json(); }).then(j => { const t = atob(j.glb), b = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) b[i] = t.charCodeAt(i); return loader.parseAsync(b.buffer, ''); }) : loader.loadAsync(`public/models/${name}.glb`);
  ctx.loadModel = name => cache[name] ||= raw(name).then(g => { g.scene.updateMatrixWorld(true); g.scene.traverse(o => { if (o.isMesh) { const n = o.geometry; if (!n.attributes.color) n.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n.attributes.position.count * 3).fill(1), 3)); o.material = ctx.mat(o.material.name.replace(/\.\d+$/, ''), o.material); o.castShadow = o.receiveShadow = true; } }); return g.scene; });
  return ctx;
}
