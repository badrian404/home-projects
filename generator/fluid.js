// 2D incompressible flow on a staggered grid: forces, pressure projection, then semi-Lagrangian advection.
export class Fluid {
  constructor(nx, ny, h, x0, y0) {
    Object.assign(this, { nx, ny, h, x0, y0 });
    const n = nx * ny;
    for (const k of ['u','v','u2','v2','T','T2','m','m2']) this[k] = new Float32Array(n);
    this.s = new Float32Array(n).fill(1);
    this.keepU = new Uint8Array(n); this.keepV = new Uint8Array(n);
  }
  id(i, j) { return i * this.ny + j; }
  solid(i0, i1, j0, j1) { for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) this.s[this.id(i, j)] = 0; }
  setV(i, j, val) { const k = this.id(i, j); this.v[k] = val; this.keepV[k] = 1; }
  setU(i, j, val) { const k = this.id(i, j); this.u[k] = val; this.keepU[k] = 1; }
  step(dt, buoy, cool, fade, iters) {
    const { nx, ny, s, u, v, T } = this, N = ny;
    for (let i = 1; i < nx - 1; i++) for (let j = 2; j < ny - 1; j++) {
      const k = i * N + j;
      if (s[k] && s[k - 1] && !this.keepV[k]) v[k] += dt * buoy * .5 * (T[k] + T[k - 1]);
    }
    for (let it = 0; it < iters; it++) for (let i = 1; i < nx - 1; i++) for (let j = 1; j < ny - 1; j++) {
      const k = i * N + j; if (!s[k]) continue;
      const a = s[k - N], b = s[k + N], c = s[k - 1], d = s[k + 1], S = a + b + c + d; if (!S) continue;
      const p = -(u[k + N] - u[k] + v[k + 1] - v[k]) / S * 1.85;
      u[k] -= a * p; u[k + N] += b * p; v[k] -= c * p; v[k + 1] += d * p;
    }
    for (let i = 0; i < nx; i++) { u[i * N] = u[i * N + 1]; u[i * N + N - 1] = u[i * N + N - 2]; }
    for (let j = 0; j < ny; j++) { v[j] = v[N + j]; v[(nx - 1) * N + j] = v[(nx - 2) * N + j]; }
    this.u2.set(u); this.v2.set(v);
    const h = this.h, h2 = h / 2;
    for (let i = 1; i < nx; i++) for (let j = 1; j < ny; j++) {
      const k = i * N + j;
      if (s[k] && s[k - N] && !this.keepU[k] && j < ny - 1) {
        const vv = (v[k - N] + v[k] + v[k - N + 1] + v[k + 1]) * .25;
        this.u2[k] = this.samp(u, i * h - dt * u[k], j * h + h2 - dt * vv, 0, h2);
      }
      if (s[k] && s[k - 1] && !this.keepV[k] && i < nx - 1) {
        const uu = (u[k - 1] + u[k] + u[k + N - 1] + u[k + N]) * .25;
        this.v2[k] = this.samp(v, i * h + h2 - dt * uu, j * h - dt * v[k], h2, 0);
      }
    }
    [this.u, this.u2] = [this.u2, this.u]; [this.v, this.v2] = [this.v2, this.v];
    const ct = Math.exp(-dt * cool), cm = Math.exp(-dt * fade), U = this.u, V = this.v;
    for (let i = 1; i < nx - 1; i++) for (let j = 1; j < ny - 1; j++) {
      const k = i * N + j; if (!s[k]) continue;
      const x = i * h + h2 - dt * (U[k] + U[k + N]) * .5, y = j * h + h2 - dt * (V[k] + V[k + 1]) * .5;
      this.T2[k] = this.samp(this.T, x, y, h2, h2) * ct; this.m2[k] = this.samp(this.m, x, y, h2, h2) * cm;
    }
    [this.T, this.T2] = [this.T2, this.T]; [this.m, this.m2] = [this.m2, this.m];
  }
  samp(f, x, y, dx, dy) {
    const { nx, ny, h } = this;
    x = Math.max(h, Math.min(nx * h - h, x)) - dx; y = Math.max(h, Math.min(ny * h - h, y)) - dy;
    const i = Math.min(nx - 2, Math.floor(x / h)), j = Math.min(ny - 2, Math.floor(y / h)), a = x / h - i, b = y / h - j, k = i * ny + j;
    return (1 - a) * ((1 - b) * f[k] + b * f[k + 1]) + a * ((1 - b) * f[k + ny] + b * f[k + ny + 1]);
  }
  at(f, wx, wy, dx, dy) { return this.samp(f, wx - this.x0, wy - this.y0, dx, dy); }
  velX(wx, wy) { return this.at(this.u, wx, wy, 0, this.h / 2); }
  velY(wx, wy) { return this.at(this.v, wx, wy, this.h / 2, 0); }
  isSolid(wx, wy) {
    const i = Math.floor((wx - this.x0) / this.h), j = Math.floor((wy - this.y0) / this.h);
    return i < 0 || j < 0 || i >= this.nx || j >= this.ny || !this.s[this.id(i, j)];
  }
}

// Open air behind the generator, seen side-on: x runs away from the muffler outlet, y is up.
export class ExhaustFlow extends Fluid {
  constructor(y0) { super(60, 50, .8, 0, y0); this.solid(0, 0, 0, 49); this.solid(0, 59, 0, 0); this.jet = [Math.round((12 - y0) / .8), Math.round((12 - y0) / .8) + 1]; }
  drive(dt, flow, hot, smoke, time) {
    const w = 4 + 2.5 * Math.sin(time * .4) + 1.5 * Math.sin(time * 1.1);
    for (const j of this.jet) { this.setU(1, j, 58 * flow); const k = this.id(1, j); this.T[k] = hot; this.m[k] = smoke; }
    for (let j = 28; j < 49; j++) this.setU(1, j, w);
    this.step(dt, 70, .8, .22, 16);
  }
}
