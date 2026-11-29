
// The full incompressible Navier-Stokes equations, solved by the published Fourier pseudo-spectral method in a periodic box:
//   du/dt = -P[(u . grad) u] + nu laplacian(u),  div u = 0 (P = the projection that keeps the water incompressible, exact in Fourier space),
// RK2 (Heun) in time, 2/3 dealiasing. Solids sit in the water by VOLUME PENALIZATION (Brinkman: Angot, Bruneau & Fabrie 1999; with Fourier
// codes: Kolomenskiy & Schneider 2009): where the mask chi = 1 the water is pulled (implicitly) to the solid's own velocity; the momentum
// that takes IS the force the water and the solid exchange. A sponge (a soft mask with a target speed) can make the box act like open water.

function fft1(re, im, inv, cos, sin, rev) {
  const n = re.length;
  for (let i = 0; i < n; i++) { const j = rev[i]; if (j > i) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  for (let size = 2; size <= n; size <<= 1) { const half = size >> 1, step = n / size;
    for (let i = 0; i < n; i += size) for (let j = 0; j < half; j++) { const k = j * step, c = cos[k], s = inv ? -sin[k] : sin[k];
      const a = i + j, b = a + half, tr = re[b] * c + im[b] * s, ti = -re[b] * s + im[b] * c;
      re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti; } }
  if (inv) for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n; }
}
function tables(n) { const cos = new Float64Array(n / 2), sin = new Float64Array(n / 2), rev = new Uint32Array(n), bits = Math.log2(n);
  for (let k = 0; k < n / 2; k++) { cos[k] = Math.cos(2 * Math.PI * k / n); sin[k] = Math.sin(2 * Math.PI * k / n); }
  for (let i = 0; i < n; i++) { let r = 0; for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b); rev[i] = r; }
  return { cos, sin, rev }; }

export function makeFlow({ Nx, Ny, dx, nu, rho = 1 }) {
  const N = Nx * Ny, F = { Nx, Ny, dx, nu, rho, N, u: new Float64Array(N), v: new Float64Array(N), tx: tables(Nx), ty: tables(Ny), t: 0 };
  F.kx = new Float64Array(Nx); F.ky = new Float64Array(Ny);
  for (let i = 0; i < Nx; i++) F.kx[i] = 2 * Math.PI / (Nx * dx) * (i <= Nx / 2 ? i : i - Nx);
  for (let j = 0; j < Ny; j++) F.ky[j] = 2 * Math.PI / (Ny * dx) * (j <= Ny / 2 ? j : j - Ny);
  F.keep = new Uint8Array(N);                                       // 2/3 dealiasing
  for (let j = 0; j < Ny; j++) for (let i = 0; i < Nx; i++) F.keep[j * Nx + i] = Math.abs(F.kx[i]) < (2 / 3) * Math.PI / dx && Math.abs(F.ky[j]) < (2 / 3) * Math.PI / dx ? 1 : 0;
  F.rowR = new Float64Array(Nx); F.rowI = new Float64Array(Nx); F.colR = new Float64Array(Ny); F.colI = new Float64Array(Ny);
  return F;
}
function fft2(F, re, im, inv) {                                      // index j*Nx + i
  const { Nx, Ny } = F;
  for (let j = 0; j < Ny; j++) { F.rowR.set(re.subarray(j * Nx, j * Nx + Nx)); F.rowI.set(im.subarray(j * Nx, j * Nx + Nx)); fft1(F.rowR, F.rowI, inv, F.tx.cos, F.tx.sin, F.tx.rev); re.set(F.rowR, j * Nx); im.set(F.rowI, j * Nx); }
  for (let i = 0; i < Nx; i++) { for (let j = 0; j < Ny; j++) { F.colR[j] = re[j * Nx + i]; F.colI[j] = im[j * Nx + i]; } fft1(F.colR, F.colI, inv, F.ty.cos, F.ty.sin, F.ty.rev);
    for (let j = 0; j < Ny; j++) { re[j * Nx + i] = F.colR[j]; im[j * Nx + i] = F.colI[j]; } }
}
// the right-hand side -P[(u.grad)u] + nu lap u, returned in physical space
function rhs(F, u, v) {
  const { Nx, Ny, N, kx, ky, nu, keep } = F, ur = Float64Array.from(u), ui = new Float64Array(N), vr = Float64Array.from(v), vi = new Float64Array(N);
  fft2(F, ur, ui, false); fft2(F, vr, vi, false);
  for (let q = 0; q < N; q++) if (!keep[q]) { ur[q] = ui[q] = vr[q] = vi[q] = 0; }
  const der = (ar, ai, which) => { const r = new Float64Array(N), im = new Float64Array(N);
    for (let j = 0; j < Ny; j++) for (let i = 0; i < Nx; i++) { const q = j * Nx + i, k = which === 'x' ? kx[i] : ky[j]; r[q] = -k * ai[q]; im[q] = k * ar[q]; }
    fft2(F, r, im, true); return r; };
  const ux = der(ur, ui, 'x'), uy = der(ur, ui, 'y'), vx = der(vr, vi, 'x'), vy = der(vr, vi, 'y');
  const nr = new Float64Array(N), ni = new Float64Array(N), mr = new Float64Array(N), mi = new Float64Array(N);
  for (let q = 0; q < N; q++) { nr[q] = -(u[q] * ux[q] + v[q] * uy[q]); mr[q] = -(u[q] * vx[q] + v[q] * vy[q]); }
  fft2(F, nr, ni, false); fft2(F, mr, mi, false);
  for (let j = 0; j < Ny; j++) for (let i = 0; i < Nx; i++) { const q = j * Nx + i, k2 = kx[i] ** 2 + ky[j] ** 2;
    if (!keep[q]) { nr[q] = ni[q] = mr[q] = mi[q] = 0; continue; }
    let ar = nr[q] - nu * k2 * ur[q], ai = ni[q] - nu * k2 * ui[q], br = mr[q] - nu * k2 * vr[q], bi = mi[q] - nu * k2 * vi[q];
    if (k2 > 0) { const dr = (kx[i] * ar + ky[j] * br) / k2, di = (kx[i] * ai + ky[j] * bi) / k2; ar -= kx[i] * dr; ai -= kx[i] * di; br -= ky[j] * dr; bi -= ky[j] * di; }
    nr[q] = ar; ni[q] = ai; mr[q] = br; mi[q] = bi; }
  fft2(F, nr, ni, true); fft2(F, mr, mi, true); return [nr, mr];
}
export function project(F) {
  const { Nx, Ny, N, kx, ky } = F, ur = Float64Array.from(F.u), ui = new Float64Array(N), vr = Float64Array.from(F.v), vi = new Float64Array(N);
  fft2(F, ur, ui, false); fft2(F, vr, vi, false);
  for (let j = 0; j < Ny; j++) for (let i = 0; i < Nx; i++) { const q = j * Nx + i, k2 = kx[i] ** 2 + ky[j] ** 2; if (!k2) continue;
    const dr = (kx[i] * ur[q] + ky[j] * vr[q]) / k2, di = (kx[i] * ui[q] + ky[j] * vi[q]) / k2; ur[q] -= kx[i] * dr; ui[q] -= kx[i] * di; vr[q] -= ky[j] * dr; vi[q] -= ky[j] * di; }
  fft2(F, ur, ui, true); fft2(F, vr, vi, true); F.u.set(ur); F.v.set(vr);
}
// One step. solids: [{ chi: Float64Array (0..1), ub, vb: Float64Array or numbers }]; sponge likewise (optional). Returns, per solid, the force
// the WATER puts on the SOLID (per unit depth, rho * momentum taken per second), plus the per-cell force arrays for distributing it.
export function step(F, dt, solids = [], { penal = 20, sponge = null } = {}) {
  const { N, rho, dx } = F, u0 = Float64Array.from(F.u), v0 = Float64Array.from(F.v);
  const [a1, b1] = rhs(F, F.u, F.v), u1 = u0.map((x, q) => x + dt * a1[q]), v1 = v0.map((x, q) => x + dt * b1[q]), [a2, b2] = rhs(F, u1, v1);
  for (let q = 0; q < N; q++) { F.u[q] = u0[q] + dt / 2 * (a1[q] + a2[q]); F.v[q] = v0[q] + dt / 2 * (b1[q] + b2[q]); }
  const out = [];
  for (const S of solids) { const fx = new Float64Array(N), fy = new Float64Array(N); let Fx = 0, Fy = 0;
    for (let q = 0; q < N; q++) { const c = S.chi[q]; if (!c) continue; const a = penal * c, ubq = typeof S.ub === 'number' ? S.ub : S.ub[q], vbq = typeof S.vb === 'number' ? S.vb : S.vb[q];
      const nu_ = (F.u[q] + a * ubq) / (1 + a), nv_ = (F.v[q] + a * vbq) / (1 + a);
      fx[q] = -rho * (nu_ - F.u[q]) / dt * dx * dx; fy[q] = -rho * (nv_ - F.v[q]) / dt * dx * dx;   // on the SOLID = minus what it does to the water
      Fx += fx[q]; Fy += fy[q]; F.u[q] = nu_; F.v[q] = nv_; }
    out.push({ Fx, Fy, fx, fy }); }
  if (sponge) for (let q = 0; q < N; q++) { const c = sponge.chi[q]; if (!c) continue; const a = penal * c; F.u[q] = (F.u[q] + a * sponge.ub) / (1 + a); F.v[q] = (F.v[q] + a * sponge.vb) / (1 + a); }
  project(F); F.t += dt; return out;
}
// a smooth mask (edge spread over ~1 cell) from a signed distance function d(x, y) (< 0 inside)
export function maskFrom(F, dist) { const { Nx, Ny, dx } = F, chi = new Float64Array(Nx * Ny);
  for (let j = 0; j < Ny; j++) for (let i = 0; i < Nx; i++) { const d = dist(i * dx, j * dx); chi[j * Nx + i] = 0.5 * (1 - Math.tanh(d / dx)); } return chi; }
export function vorticity(F) { const { Nx, Ny, dx } = F, w = new Float64Array(Nx * Ny);
  for (let j = 0; j < Ny; j++) for (let i = 0; i < Nx; i++) { const ip = (i + 1) % Nx, im = (i - 1 + Nx) % Nx, jp = (j + 1) % Ny, jm = (j - 1 + Ny) % Ny;
    w[j * Nx + i] = (F.v[j * Nx + ip] - F.v[j * Nx + im]) / (2 * dx) - (F.u[jp * Nx + i] - F.u[jm * Nx + i]) / (2 * dx); } return w; }

// (cells clearly inside / outside skip the sampling). Puts the wall where it is to a fraction of a cell, instead of a 1-cell-wide blur.
export function maskFraction(F, dist, sub = 8) { const { Nx, Ny, dx } = F, chi = new Float64Array(Nx * Ny);
  for (let j = 0; j < Ny; j++) for (let i = 0; i < Nx; i++) { const d0 = dist(i * dx, j * dx), q = j * Nx + i;
    if (d0 < -dx) { chi[q] = 1; continue; } if (d0 > dx) continue;
    let c = 0; for (let a = 0; a < sub; a++) for (let b = 0; b < sub; b++) if (dist((i + (a + 0.5) / sub - 0.5) * dx, (j + (b + 0.5) / sub - 0.5) * dx) < 0) c++;
    chi[q] = c / (sub * sub); }
  return chi; }
// SPLIT STEP (Nov 25, for bodies about as dense as water): advance() moves the water alone (RK2); the caller can then read the water's
// velocity in the body's cells, settle body + water on shared velocities (momentum-conserving), and call settle() to pin the water in the
// body's cells to those velocities (penalization) and re-project. step() above is advance + the explicit version of settle.
export function advance(F, dt) { const { N } = F, u0 = Float64Array.from(F.u), v0 = Float64Array.from(F.v);
  const [a1, b1] = rhs(F, F.u, F.v), u1 = u0.map((x, q) => x + dt * a1[q]), v1 = v0.map((x, q) => x + dt * b1[q]), [a2, b2] = rhs(F, u1, v1);
  for (let q = 0; q < N; q++) { F.u[q] = u0[q] + dt / 2 * (a1[q] + a2[q]); F.v[q] = v0[q] + dt / 2 * (b1[q] + b2[q]); } }
export function settle(F, dt, chi, ub, vb, penal = 200) { const { N } = F;
  for (let q = 0; q < N; q++) { const c = chi[q]; if (!c) continue; const a = penal * c; F.u[q] = (F.u[q] + a * ub[q]) / (1 + a); F.v[q] = (F.v[q] + a * vb[q]) / (1 + a); }
  project(F); F.t += dt; }
