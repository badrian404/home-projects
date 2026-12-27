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
      const p = -(u[k + N] - u[k] + v[k + 1] - v[k] - (this.q ? this.q[k] : 0)) / S * 1.85;     // q: gas swelling as it burns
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

// Slice through the boiler from front to back. Grid x runs from the rear (z = -10) to the front (z = 9), grid y is up.
// The burner blows in at the front. Hot gas turns at the target wall, climbs between the sections and leaves at the rear flue.
export const SLICE = { z0: -10.5, y0: 1.5, h: .5, nx: 39, ny: 64 };
// How the oil spreads inside the spray cone. t is 0 on the centre line and 1 at the edge. All are 60 degree cones.
// W: Delavan calls it neither truly hollow nor solid. B: solid. A: hollow. Exact curves and flame lengths are estimates.
export const NOZZLES = {
  W: { name: '60° W, fitted now', half: 30, len: 8.6, f: t => t > 1 ? 0 : .42 + .58 * Math.exp(-(((t - .78) / .24) ** 2)) },
  B: { name: '60° B, on the sticker', half: 30, len: 10.2, f: t => t > 1 ? 0 : 1 - .25 * t * t },
  A: { name: '60° A, hollow', half: 30, len: 7.8, f: t => t > 1 ? 0 : .05 + .95 * Math.exp(-(((t - .84) / .15) ** 2)) },
};
export const TIP = { z: 8.4, y: 9.56 };
export class FireSlice extends Fluid {
  constructor(isIron) {
    const { nx, ny, h, z0, y0 } = SLICE; super(nx, ny, h, z0, y0);
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) if (isIron(z0 + (i + .5) * h, y0 + (j + .5) * h)) this.s[this.id(i, j)] = 0;
    this.jets = []; for (let j = 0; j < ny; j++) { const y = y0 + (j + .5) * h; if (y > 8.4 && y < 10.8) this.jets.push(j); }
    this.outs = []; for (let j = 0; j < ny; j++) { const y = y0 + (j + .5) * h; if (y > 28 && y < 32) this.outs.push(j); }
    this.iJet = Math.round((7 - z0) / h) - 1;
  }
  // Work out which cells the spray cone crosses, and how much oil burns in each
  setNozzle(key) {
    const { nx, ny, h, z0, y0 } = SLICE, N = NOZZLES[key]; this.cone = []; this.q = new Float32Array(nx * ny); let sum = 0;
    for (let i = 2; i <= this.iJet; i++) for (let j = 0; j < ny; j++) { const k = this.id(i, j); if (!this.s[k]) continue; const a = TIP.z - (z0 + (i + .5) * h), b = y0 + (j + .5) * h - TIP.y, d = Math.hypot(a, b), th = Math.atan2(b, a), t = Math.abs(th) / (N.half * Math.PI / 180); if (t > 1.12 || d > N.len + 2) continue;
      const w = (t > 1 ? N.f(1) * (1.12 - t) / .12 : N.f(t)) * Math.min(1, (d - .6) / 1.6) * Math.min(1, Math.max(0, (N.len + 1.5 - d) / 3.5)); this.cone.push({ i, j, k, d, w, c: Math.cos(th), s: Math.sin(th) }); sum += w; }
    for (const q of this.cone) q.n = q.w / sum;
  }
  drive(dt, air, flame, time) {
    const q = air ? 34 : .8, n = this.jets.length, o = this.outs.length, grow = flame ? 1.1 * q * n : 0, N = this.ny;
    this.jets.forEach((j, k) => { const w = 1 + .2 * Math.sin(time * 23 + k * 2); this.setU(this.iJet + 1, j, -q * w); const id = this.id(this.iJet, j); this.T[id] = flame ? .45 : 0; this.m[id] = 1; });
    for (const j of this.outs) this.setU(1, j, -(q * n + grow) / o);
    this.q.fill(0);
    for (const e of this.cone) { if (air && e.d < 6.5) { const V = 38 * (1 - e.d / 9), g = Math.min(1, dt * 14); if (!this.keepU[e.k]) this.u[e.k] += (-V * e.c - this.u[e.k]) * g; if (!this.keepV[e.k] && this.s[e.k - 1]) this.v[e.k] += (V * e.s - this.v[e.k]) * g; }
      if (flame) { this.q[e.k] = grow * e.n; this.T[e.k] = Math.min(1.25, this.T[e.k] + dt * 9.5 * e.w * (1 + .45 * Math.sin(time * 27 + e.i * 1.3 + e.j * .9))); } }
    this.step(dt, 20, flame ? 5.5 : 3, .5, 20);
  }
}
