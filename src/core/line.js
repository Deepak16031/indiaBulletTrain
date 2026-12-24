// The alignment: O(1) sampling by chainage, smooth (Catmull-Rom) between 20 m samples.
export class Line {
  constructor(d) {
    const n = this.n = d.dx.length + 1; this.step = d.step; this.length = d.step * (n - 1); this.meta = d;
    const X = this.X = new Float64Array(n), Z = this.Z = new Float64Array(n); X[0] = d.x0 / 1000; Z[0] = d.z0 / 1000; let a = d.x0, b = d.z0;
    for (let i = 1; i < n; i++) { X[i] = (a += d.dx[i - 1]) / 1000; Z[i] = (b += d.dz[i - 1]) / 1000; }
    this.Y = Float64Array.from(d.y, v => v / 100); this.G = Float64Array.from(d.g, v => v / 100);
    this.kinds = d.kinds; // [[s0, s1, kind], ...] sorted, metres
    this.stations = d.stations; this.bridges = d.bridges;
  }
  kindAt(s) { const K = this.kinds; let lo = 0, hi = K.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (K[m][0] <= s) lo = m; else hi = m - 1; } return K[lo][2]; }
  at(s, o = {}) {
    const n = this.n, f = Math.min(Math.max(s / this.step, 0), n - 1.000001), i = f | 0, t = f - i, i0 = Math.max(i - 1, 0), i2 = i + 1, i3 = Math.min(i + 2, n - 1);
    const h = A => { const p0 = i0 === i ? 2 * A[i] - A[i2] : A[i0], p1 = A[i], p2 = A[i2], p3 = i3 === i2 ? 2 * p2 - p1 : A[i3];
      const a = -.5 * p0 + 1.5 * p1 - 1.5 * p2 + .5 * p3, b = p0 - 2.5 * p1 + 2 * p2 - .5 * p3, c = -.5 * p0 + .5 * p2; this._d = (3 * a * t * t + 2 * b * t + c) / this.step; return ((a * t + b) * t + c) * t + p1; };
    o.x = h(this.X); let tx = this._d; o.z = h(this.Z); let tz = this._d; o.y = h(this.Y); let ty = this._d;
    const l = Math.hypot(tx, ty, tz); o.tx = tx / l; o.ty = ty / l; o.tz = tz / l; const q = Math.hypot(tx, tz); o.nx = -tz / q; o.nz = tx / q; // right-hand side facing +s
    o.ground = this.G[i] + (this.G[i2] - this.G[i]) * t; o.yaw = Math.atan2(tx, tz); return o;
  }
  nearest(x, z) { let b = 1e30, k = 0; for (let i = 0; i < this.n; i += 25) { const d = (this.X[i] - x) ** 2 + (this.Z[i] - z) ** 2; if (d < b) { b = d; k = i; } }
    for (let i = Math.max(0, k - 25), e = Math.min(this.n, k + 26); i < e; i++) { const d = (this.X[i] - x) ** 2 + (this.Z[i] - z) ** 2; if (d < b) { b = d; k = i; } } return { s: k * this.step, d: Math.sqrt(b) }; }
}
