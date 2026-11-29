
// The Material Point Method (MPM), the film studios' method for snow, sand, mud and clay. Rebuilt in our own code from the
// published method: MLS-MPM (Hu, Fang, Ge, Qu, Zhu, Pradhana, Jiang, SIGGRAPH 2018; their 88-line demo is MIT-licensed, credited
// in ASSET-CREDITS.md, not copied). Clay is a cloud of points that hand their push to a background grid every step, so it cannot
// tear the way the pyramid cage did; it flows, and keeps a dent.
// The clay law (how the graphics field does plasticine): it springs a little (stiffness mu, lambda) until the twist in it passes
// a yield stress, then it flows and keeps the new shape (von Mises on the log strain). Units are real: metres, kg, seconds,
// pascals, gravity 9.81 (Studio 56 is Earth.
//
//   const sim = mpm({ box: [x0,y0,z0, x1,y1,z1], dx, mu, lambda, yieldStress, density });
//   sim.fill([x0,y0,z0, x1,y1,z1])            clay in that box (8 points per grid cell)
//   sim.ball({ r, mass, at, v })              a hard ball that pushes the clay and is pushed back (two-way)
//   sim.step(dt) / sim.run(seconds)           move time on (dt default: a safe step for this clay and grid)
//   sim.x (Float64Array, 3 per point)         where every bit of clay is now
// The edge of the box is a sticky wall on every side but the top: the clay sits in a frame on a table, like the Army test's clay.
export function mpm(o = {}) {
  const B = o.box || [-0.06, 0, -0.06, 0.06, 0.14, 0.06], dx = o.dx ?? 0.005, inv = 1 / dx;
  const nx = Math.round((B[3] - B[0]) * inv) + 1, ny = Math.round((B[4] - B[1]) * inv) + 1, nz = Math.round((B[5] - B[2]) * inv) + 1, NN = nx * ny * nz;
  const mu = o.mu ?? 1e5, la = o.lambda ?? 9 * mu, ty = o.yieldStress ?? 1e4, rho = o.density ?? 1500, g = o.gravity ?? -9.81, wall = o.wall ?? 2;
  const gm = new Float64Array(NN), gv = new Float64Array(3 * NN);
  let N = 0, x = new Float64Array(0), v = new Float64Array(0), C = new Float64Array(0), F = new Float64Array(0);
  const vol = (dx * 0.5) ** 3, pm = vol * rho;                     // 8 points per cell: each is half a cell across
  const balls = [];
  const sim = { nx, ny, nz, dx, get N() { return N; }, get x() { return x; }, balls, t: 0,
    fill(b) { const pts = []; const h = dx / 2;
      for (let X = b[0] + h / 2; X < b[3]; X += h) for (let Y = b[1] + h / 2; Y < b[4]; Y += h) for (let Z = b[2] + h / 2; Z < b[5]; Z += h) pts.push(X, Y, Z);
      const n0 = N, n = pts.length / 3; N += n;
      const grow = (a, k) => { const r = new Float64Array(k * N); r.set(a); return r; };
      x = grow(x, 3); v = grow(v, 3); C = grow(C, 9); F = grow(F, 9); x.set(pts, 3 * n0);
      for (let p = n0; p < N; p++) { F[9 * p] = F[9 * p + 4] = F[9 * p + 8] = 1; } return n; },
    ball(b) { const ball = { r: b.r, mass: b.mass, c: Float64Array.from(b.at), v: Float64Array.from(b.v || [0, 0, 0]), on: true, away() { ball.on = false; } }; balls.push(ball); return ball; },
    safeDt() { return 0.3 * dx / Math.sqrt((la + 2 * mu) / rho); },
    step(dt) { stepOnce(dt); sim.t += dt; },
    run(sec, dt = sim.safeDt(), each) { const n = Math.ceil(sec / dt); for (let i = 0; i < n; i++) { stepOnce(dt); sim.t += dt; if (each) each(sim); } } };

  // --- 3x3 helpers (row-major) ---
  const U = new Float64Array(9), V = new Float64Array(9), S = new Float64Array(3), A = new Float64Array(9), T9 = new Float64Array(9);
  function eigSym(a, vec, val) {           // Jacobi: a symmetric (destroyed) -> eigenvectors in vec's columns, eigenvalues in val
    vec.fill(0); vec[0] = vec[4] = vec[8] = 1;
    for (let sweep = 0; sweep < 12; sweep++) {
      const off = a[1] * a[1] + a[2] * a[2] + a[5] * a[5]; if (off < 1e-30) break;
      for (const [p, q] of [[0, 1], [0, 2], [1, 2]]) { const apq = a[3 * p + q]; if (Math.abs(apq) < 1e-300) continue;
        const app = a[4 * p], aqq = a[4 * q], th = (aqq - app) / (2 * apq), t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1)), c = 1 / Math.sqrt(t * t + 1), s = t * c;
        for (let k = 0; k < 3; k++) { const akp = a[3 * k + p], akq = a[3 * k + q]; a[3 * k + p] = c * akp - s * akq; a[3 * k + q] = s * akp + c * akq; }
        for (let k = 0; k < 3; k++) { const apk = a[3 * p + k], aqk = a[3 * q + k]; a[3 * p + k] = c * apk - s * aqk; a[3 * q + k] = s * apk + c * aqk; }
        for (let k = 0; k < 3; k++) { const vkp = vec[3 * k + p], vkq = vec[3 * k + q]; vec[3 * k + p] = c * vkp - s * vkq; vec[3 * k + q] = s * vkp + c * vkq; } } }
    val[0] = a[0]; val[1] = a[4]; val[2] = a[8]; }
  function svd(f) {                         // F = U diag(S) V^T
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) A[3 * i + j] = f[i] * f[j] + f[3 + i] * f[3 + j] + f[6 + i] * f[6 + j];   // F^T F
    eigSym(A, V, S);
    for (let k = 0; k < 3; k++) { const s = Math.sqrt(Math.max(S[k], 1e-20)); S[k] = s;
      for (let i = 0; i < 3; i++) U[3 * i + k] = (f[3 * i] * V[k] + f[3 * i + 1] * V[3 + k] + f[3 * i + 2] * V[6 + k]) / s; } }

  const w = new Float64Array(9), base = new Int32Array(3), fx = new Float64Array(3), tau = new Float64Array(9), Ep = new Float64Array(3);
  function stepOnce(dt) {
    gm.fill(0); gv.fill(0);
    const k4 = 4 * inv * inv, yieldNorm = ty / (2 * mu);
    // particle -> grid
    for (let p = 0; p < N; p++) {
      const f = F.subarray(9 * p, 9 * p + 9);
      // the clay law: log strain, clamp its twist to the yield, rebuild F, and its stress
      svd(f); let tr = 0; for (let k = 0; k < 3; k++) { Ep[k] = Math.log(S[k]); tr += Ep[k]; }
      const m3 = tr / 3, d0 = Ep[0] - m3, d1 = Ep[1] - m3, d2 = Ep[2] - m3, dn = Math.sqrt(d0 * d0 + d1 * d1 + d2 * d2);
      if (dn > yieldNorm) { const k = (dn - yieldNorm) / dn; Ep[0] -= k * d0; Ep[1] -= k * d1; Ep[2] -= k * d2;
        for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { let s = 0; for (let k2 = 0; k2 < 3; k2++) s += U[3 * i + k2] * Math.exp(Ep[k2]) * V[3 * j + k2]; f[3 * i + j] = s; } }
      tr = Ep[0] + Ep[1] + Ep[2];
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { let s = 0; for (let k2 = 0; k2 < 3; k2++) s += U[3 * i + k2] * (2 * mu * Ep[k2] + la * tr) * U[3 * j + k2]; tau[3 * i + j] = s; }
      // affine momentum (MLS-MPM): -dt vol 4/dx^2 tau + m C
      const c = C.subarray(9 * p, 9 * p + 9); for (let i = 0; i < 9; i++) T9[i] = -dt * vol * k4 * tau[i] + pm * c[i];
      for (let d = 0; d < 3; d++) { const gx = (x[3 * p + d] - B[d]) * inv; base[d] = Math.floor(gx - 0.5); fx[d] = gx - base[d];
        w[3 * d] = 0.5 * (1.5 - fx[d]) ** 2; w[3 * d + 1] = 0.75 - (fx[d] - 1) ** 2; w[3 * d + 2] = 0.5 * (fx[d] - 0.5) ** 2; }
      const vx = v[3 * p], vy = v[3 * p + 1], vz = v[3 * p + 2];
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) {
        const I = base[0] + i, J = base[1] + j, K = base[2] + k; if (I < 0 || J < 0 || K < 0 || I >= nx || J >= ny || K >= nz) continue;
        const wt = w[i] * w[3 + j] * w[6 + k], ex = (i - fx[0]) * dx, ey = (j - fx[1]) * dx, ez = (k - fx[2]) * dx, n = I + nx * (J + ny * K);
        gv[3 * n] += wt * (pm * vx + T9[0] * ex + T9[1] * ey + T9[2] * ez);
        gv[3 * n + 1] += wt * (pm * vy + T9[3] * ex + T9[4] * ey + T9[5] * ez);
        gv[3 * n + 2] += wt * (pm * vz + T9[6] * ex + T9[7] * ey + T9[8] * ez);
        gm[n] += wt * pm; } }
    // grid: momentum -> velocity, gravity, the frame, the ball
    for (const b of balls) if (b.on) { b.J = [0, 0, 0]; }
    for (let K = 0; K < nz; K++) for (let J = 0; J < ny; J++) for (let I = 0; I < nx; I++) { const n = I + nx * (J + ny * K), m = gm[n]; if (m <= 0) continue;
      let ux = gv[3 * n] / m, uy = gv[3 * n + 1] / m + dt * g, uz = gv[3 * n + 2] / m;
      if (J < wall || I < wall || K < wall || I >= nx - wall || K >= nz - wall) { ux = uy = uz = 0; }          // the frame and the table: sticky
      if (J >= ny - wall && uy > 0) uy = 0;
      for (const b of balls) { if (!b.on) continue; const px = B[0] + I * dx - b.c[0], py = B[1] + J * dx - b.c[1], pz = B[2] + K * dx - b.c[2], d = Math.hypot(px, py, pz);
        if (d < b.r && d > 1e-12) { const nxv = px / d, nyv = py / d, nzv = pz / d, rel = (ux - b.v[0]) * nxv + (uy - b.v[1]) * nyv + (uz - b.v[2]) * nzv;
          if (rel < 0) { ux -= rel * nxv; uy -= rel * nyv; uz -= rel * nzv; b.J[0] += m * rel * nxv; b.J[1] += m * rel * nyv; b.J[2] += m * rel * nzv; } } }   // clay stops going into the ball; the ball feels it
      gv[3 * n] = ux; gv[3 * n + 1] = uy; gv[3 * n + 2] = uz; }
    for (const b of balls) { if (!b.on) continue; for (let d = 0; d < 3; d++) b.v[d] += b.J[d] / b.mass; b.v[1] += dt * g; for (let d = 0; d < 3; d++) b.c[d] += dt * b.v[d];
      const floor = B[1] + wall * dx + b.r; if (b.c[1] < floor) { b.c[1] = floor; if (b.v[1] < 0) b.v[1] = 0; } }   // the table under the clay stops the ball too
    // grid -> particle
    for (let p = 0; p < N; p++) {
      for (let d = 0; d < 3; d++) { const gx = (x[3 * p + d] - B[d]) * inv; base[d] = Math.floor(gx - 0.5); fx[d] = gx - base[d];
        w[3 * d] = 0.5 * (1.5 - fx[d]) ** 2; w[3 * d + 1] = 0.75 - (fx[d] - 1) ** 2; w[3 * d + 2] = 0.5 * (fx[d] - 0.5) ** 2; }
      let vx = 0, vy = 0, vz = 0; const c = C.subarray(9 * p, 9 * p + 9); c.fill(0);
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) {
        const I = base[0] + i, J = base[1] + j, K = base[2] + k; if (I < 0 || J < 0 || K < 0 || I >= nx || J >= ny || K >= nz) continue;
        const wt = w[i] * w[3 + j] * w[6 + k], n = I + nx * (J + ny * K), ux = gv[3 * n], uy = gv[3 * n + 1], uz = gv[3 * n + 2], ex = (i - fx[0]) * dx, ey = (j - fx[1]) * dx, ez = (k - fx[2]) * dx;
        vx += wt * ux; vy += wt * uy; vz += wt * uz;
        c[0] += k4 * wt * ux * ex; c[1] += k4 * wt * ux * ey; c[2] += k4 * wt * ux * ez; c[3] += k4 * wt * uy * ex; c[4] += k4 * wt * uy * ey; c[5] += k4 * wt * uy * ez; c[6] += k4 * wt * uz * ex; c[7] += k4 * wt * uz * ey; c[8] += k4 * wt * uz * ez; }
      v[3 * p] = vx; v[3 * p + 1] = vy; v[3 * p + 2] = vz; x[3 * p] += dt * vx; x[3 * p + 1] += dt * vy; x[3 * p + 2] += dt * vz;
      const f = F.subarray(9 * p, 9 * p + 9); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) T9[3 * i + j] = (i === j ? 1 : 0) + dt * c[3 * i + j];
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) A[3 * i + j] = T9[3 * i] * f[j] + T9[3 * i + 1] * f[3 + j] + T9[3 * i + 2] * f[6 + j];
      f.set(A); } }
  return sim;
}
