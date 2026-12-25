// The key light (sun or moon) with two shadow cascades centred on the focus. Cascades snap to a texel lattice fixed in
// absolute coordinates, so shadows neither shimmer when the camera moves nor jump when the floating origin re-bases.
import * as THREE from 'three';
const { max, min, floor, abs, log, exp, ceil } = Math;
class KeyShadow extends THREE.LightShadow {
  constructor(size) {
    super(new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 10)); this.isSunLightShadow = true; this.mapSize.set(size, size); this._viewportCount = 2; this._frameExtents.set(2, 1);
    this.cams = [0, 1].map(() => new THREE.OrthographicCamera()); this.mats = [new THREE.Matrix4(), new THREE.Matrix4()]; this.frs = [new THREE.Frustum(), new THREE.Frustum()]; this._cascadeData = [new THREE.Vector4(), new THREE.Vector4()];
    this._viewports = [new THREE.Vector4(0, 0, 1, 1), new THREE.Vector4(1, 0, 1, 1)]; this.dir = new THREE.Vector3(0, 1, 0); this.focus = { x: 0, y: 0, z: 0 }; this.half = [120, 700]; this.origin = null; this.normalBias = 1; this.radius = 1.6; this.X = new THREE.Vector3(); this.Y = new THREE.Vector3();
  }
  resize(size) { if (this.mapSize.x === size) return; this.mapSize.set(size, size); this.map?.depthTexture?.dispose(); this.map?.dispose(); this.map = null; this.needsUpdate = true; } // the maps are made again at the next picture, before anything is drawn with them
  getCamera(i = 0) { return this.cams[i]; } getMatrix(i = 0) { return this.mats[i]; } getFrustum(i = 0) { return this.frs[i]; }
  updateMatrices() {
    const { dir: L, X, Y, focus: f, origin: o } = this; X.set(0, 1, 0).cross(L); if (X.lengthSq() < 1e-4) X.set(1, 0, 0); X.normalize(); Y.crossVectors(L, X);
    for (let i = 0; i < 2; i++) {
      // extents move in 12 % steps, so that zooming changes the texel size rarely
      const h = exp(ceil(log(this.half[i]) / .1133) * .1133), tx = 2 * h / this.mapSize.x, u = floor((X.x * f.x + X.y * f.y + X.z * f.z) / tx) * tx, v = floor((Y.x * f.x + Y.y * f.y + Y.z * f.z) / tx) * tx, w = L.x * f.x + L.y * f.y + L.z * f.z, c = this.cams[i], R = h * 1.5 + 400;
      c.position.set(X.x * u + Y.x * v + L.x * (w + R) - o.x, X.y * u + Y.y * v + L.y * (w + R), X.z * u + Y.z * v + L.z * (w + R) - o.z); c.matrixAutoUpdate = false; c.matrix.makeBasis(X, Y, L).setPosition(c.position); c.matrixWorld.copy(c.matrix); c.matrixWorldInverse.copy(c.matrix).invert(); c.matrixWorldAutoUpdate = false;
      c.left = c.bottom = -h; c.right = c.top = h; c.near = 0; c.far = 2 * R; c.coordinateSystem = this.camera.coordinateSystem; c._reversedDepth = this.camera.reversedDepth; c.updateProjectionMatrix();
      this._updateMatrix(c, this.mats[i], this.frs[i], this._viewports[i]); this._cascadeData[i].set(.25 + i * .5, .5, 0, tx * 1.5); } // atlas centre, normal offset in metres
  }
}
// Small things cast no shadow that the wide map could hold (its texels are more than a metre), and a far copy none that the tight map would show: they are left out there.
export const castsIn = (mesh, map) => { const g = mesh.geometry; mesh.onBeforeShadow = (r, o, c, sc) => { if ((sc.right < 420 ? 0 : 1) !== map) g.setDrawRange(0, 0); }; mesh.onAfterShadow = () => g.setDrawRange(0, Infinity); return mesh; };
export class KeyLight extends THREE.Light {
  constructor(size) { super(0xffffff, 1); this.isSunLight = true; this.type = 'SunLight'; this.castShadow = true; this.shadow = new KeyShadow(size); }
  aim(d) { this.position.copy(d); this.shadow.dir.copy(d); this.updateMatrixWorld(); }
}
