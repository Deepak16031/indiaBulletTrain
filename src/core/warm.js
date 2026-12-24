// Compiles shader programs in the background, a few per frame, before the camera first needs them. Without this the first look at
// a new kind of object stalls the picture for up to half a second.
import * as THREE from 'three';
export function makeWarm(ctx) {
  const { renderer, scene, camera } = ctx, seen = new WeakMap(), queue = [], stats = { done: 0, busy: 0 }; let next = 0, rt = null;
  const kind = o => (o.isInstancedMesh ? 1 : 0) + (o.instanceColor ? 2 : 0) + (o.isSkinnedMesh ? 4 : 0) + (o.isPoints ? 8 : 0) + (o.isLine ? 16 : 0) + (o.receiveShadow ? 32 : 0) + (o.geometry?.attributes.color ? 64 : 0);
  function scan() {
    scene.traverse(o => { if (!o.material || o.isSprite || !(o.geometry?.attributes.position?.count > 0)) return; if (o.isMesh && !o.geometry.attributes.normal) return; /* still a placeholder */ const k = kind(o); for (const m of Array.isArray(o.material) ? o.material : [o.material]) { let s = seen.get(m); if (!s) seen.set(m, s = new Set()); if (!s.has(k)) { s.add(k); queue.push(o); } } });
  }
  return { stats, queue, update(dt) {
    if (!ctx.ready || ctx.noWarm) return; if ((next -= dt) < 0) { next = 1.5; scan(); }
    if (!queue.length || stats.busy > 3) return;
    const was = renderer.getRenderTarget(); renderer.setRenderTarget(rt ||= new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 2 }));
    const t = performance.now(); // compile() walks children too, so hand it one object without them
    do { const o = queue.shift(), kids = o.children; if (!o.parent) continue; o.children = []; stats.busy++; try { renderer.compileAsync(o, camera, scene).catch(() => {}).finally(() => { stats.busy--; stats.done++; }); } finally { o.children = kids; } } while (queue.length && stats.busy < 4 && performance.now() - t < 3);
    renderer.setRenderTarget(was);
  } };
}
