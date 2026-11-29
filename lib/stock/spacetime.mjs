
// 1988 kind ... build the curved space from the published math ... Don't invent a material to make it work").
//
// Plainly: in Einstein's gravity, space itself can be curved, and things simply go as straight as the curved space lets them (a "geodesic").
// This piece takes ONE published shape of space, the Morris & Thorne (1988) static round wormhole (Am. J. Phys. 56, 395; DOI 10.1119/1.15620):
//     ds^2 = -e^(2 Phi(r)) c^2 dt^2 + dr^2 / (1 - b(r)/r) + r^2 (dtheta^2 + sin^2 theta dphi^2)
// with two dials, the redshift function Phi(r) and the shape function b(r), and the paper's rules: throat b(r0) = r0, flare-out b'(r0) < 1.
// From that metric ALONE it works out, by the textbook definitions and finite differences (nothing hand-tuned):
//   - how things move: geodesics for light and for slow particles, through the throat to the other side;
//   - the shape: the embedding picture (how the throat flares out);
//   - the curvature (Einstein tensor) and from it, by Einstein's equations, the matter the space REQUIRES (energy density, radial pressure).
// The matter is reported, never built: there is no 'exotic matter' substance on the shelf.
//
// Units: lengths in metres, "geometric" (c = G = 1) inside; toSI() converts. Two coordinates are used:
//   r (the paper's: circumference / 2 pi) for curvature probes, and l (proper distance through the throat, dr/dl = sqrt(1 - b/r),
//   l < 0 on the other side) for paths, because r stops at the throat and l goes straight through it.
export const SI = { c: 299792458, G: 6.67430e-11 };

export function wormhole({ b0, b = (r) => b0 * b0 / r, Phi = () => 0 }) {
  const db = (r, h = 1e-6 * b0) => (b(r + h) - b(r - h)) / (2 * h);
  if (Math.abs(b(b0) - b0) > 1e-9 * b0) throw new Error('spacetime: not a throat, b(b0) != b0');
  const flare = db(b0);                                          // the paper's flare-out rule: must be < 1
  // r(l): integrate dr/dl = sqrt(1 - b/r) out from the throat (RK4, small steps). At the throat dr/dl = 0, so start from the series
  // r ~ b0 + (1 - b'(b0)) l^2 / (4 b0) (the second derivative of r there is (1 - b')/(2 b0), worked out from the same equation).
  const L = 40 * b0, N = 40000, dl = L / N, R = new Float64Array(N + 1), l0 = 1e-3 * b0;
  const f = (r) => Math.sqrt(Math.max(0, 1 - b(r) / r));
  let r = b0 + (1 - flare) * l0 * l0 / (4 * b0), l = l0;
  R[0] = b0; const tab = [[0, b0]];
  const k = Math.round(l0 / dl);                                  // fill the first cells by the series, then RK4
  for (let i = 1; i <= k; i++) R[i] = b0 + (1 - flare) * (i * dl) ** 2 / (4 * b0);
  r = R[k]; l = k * dl;
  for (let i = k + 1; i <= N; i++) { const a = f(r), bb = f(r + a * dl / 2), c = f(r + bb * dl / 2), d = f(r + c * dl); r += dl * (a + 2 * bb + 2 * c + d) / 6; R[i] = r; }
  const rOf = (lq) => { const x = Math.min(Math.abs(lq), L - 2 * dl) / dl, i = Math.floor(x), u = x - i;   // smooth (cubic Hermite) lookup
    const p0 = R[Math.max(0, i - 1)], p1 = R[i], p2 = R[i + 1], p3 = R[Math.min(N, i + 2)], m1 = (p2 - (i ? p0 : p2)) / 2, m2 = (p3 - p1) / 2;
    return (2 * u ** 3 - 3 * u ** 2 + 1) * p1 + (u ** 3 - 2 * u ** 2 + u) * m1 + (-2 * u ** 3 + 3 * u ** 2) * p2 + (u ** 3 - u ** 2) * m2; };
  return { b0, b, Phi, db, flare, rOf, Lmax: L, f };
}

// ---- the metric in each coordinate system (diagonal), x = [t, s, theta, phi] with s = l (paths) or s = r (probes)
const metricL = (W) => (x) => { const r = W.rOf(x[1]); return [-Math.exp(2 * W.Phi(r)), 1, r * r, (r * Math.sin(x[2])) ** 2]; };
const metricR = (W) => (x) => { const r = x[1]; return [-Math.exp(2 * W.Phi(r)), 1 / (1 - W.b(r) / r), r * r, (r * Math.sin(x[2])) ** 2]; };

// Christoffel symbols Gamma^a_bc of a diagonal metric, by central differences in s (index 1) and theta (index 2).
function christoffel(g, x, h) {
  const g0 = g(x), dg = [[0, 0, 0, 0], null, null, [0, 0, 0, 0]];
  for (const i of [1, 2]) { const xp = x.slice(), xm = x.slice(); xp[i] += h; xm[i] -= h; const gp = g(xp), gm = g(xm); dg[i] = gp.map((v, k) => (v - gm[k]) / (2 * h)); }
  const G = [...Array(4)].map(() => [...Array(4)].map(() => [0, 0, 0, 0]));
  for (let a = 0; a < 4; a++) for (let b2 = 0; b2 < 4; b2++) for (let c = 0; c < 4; c++) {
    // diagonal metric: Gamma^a_bc = 1/(2 g_aa) (d_b g_ac + d_c g_ab - d_a g_bc)
    const t1 = a === c ? dg[b2][a] : 0, t2 = a === b2 ? dg[c][a] : 0, t3 = b2 === c ? dg[a][b2] : 0;
    G[a][b2][c] = (t1 + t2 - t3) / (2 * g0[a]);
  }
  return G;
}

// ---- PATHS: geodesics in (t, l, theta, phi). state = [x(4), u(4)], u = dx/dlambda. RK4.
export function geodesic(W, { l, theta = Math.PI / 2, phi = 0, ut, ul, uth = 0, uph }, { dlam, steps, probe }) {
  const g = metricL(W), h = 1e-5 * W.b0;
  const acc = (x, u) => { const G = christoffel(g, x, h), a = [0, 0, 0, 0];
    for (let m = 0; m < 4; m++) { let s = 0; for (let b2 = 0; b2 < 4; b2++) for (let c = 0; c < 4; c++) s += G[m][b2][c] * u[b2] * u[c]; a[m] = -s; } return a; };
  let x = [0, l, theta, phi], u = [ut, ul, uth, uph];
  for (let n = 0; n < steps; n++) {
    const k1u = acc(x, u), k1x = u;
    const x2 = x.map((v, i) => v + dlam / 2 * k1x[i]), u2 = u.map((v, i) => v + dlam / 2 * k1u[i]), k2u = acc(x2, u2), k2x = u2;
    const x3 = x.map((v, i) => v + dlam / 2 * k2x[i]), u3 = u.map((v, i) => v + dlam / 2 * k2u[i]), k3u = acc(x3, u3), k3x = u3;
    const x4 = x.map((v, i) => v + dlam * k3x[i]), u4 = u.map((v, i) => v + dlam * k3u[i]), k4u = acc(x4, u4), k4x = u4;
    x = x.map((v, i) => v + dlam / 6 * (k1x[i] + 2 * k2x[i] + 2 * k3x[i] + k4x[i])); u = u.map((v, i) => v + dlam / 6 * (k1u[i] + 2 * k2u[i] + 2 * k3u[i] + k4u[i]));
    if (probe) probe(n, x, u);                                     // the travelling probe logs; nobody watches
    if (Math.abs(x[1]) > W.Lmax * 0.9) break;
  }
  return { x, u };
}

// ---- CURVATURE PROBE at areal radius r (> b0; the throat itself is read as r -> b0 from outside, where the r coordinate still works):
// Ricci tensor from the Christoffel symbols and their derivatives, then the mixed Einstein tensor G^a_b, then by Einstein's equations
// (c = G = 1): energy density rho = -G^t_t / (8 pi), radial pressure p_r = G^r_r / (8 pi), tension tau = -p_r. Returned in 1/m^2.
export function curvatureProbe(W, r, theta = Math.PI / 2) {
  // the r coordinate stretches hard near the throat (g_rr ~ 1/(1 - b/r)), so the measuring step shrinks with the distance to the throat
  const g = metricR(W), h = Math.min(1e-4 * W.b0, (r - W.b0) / 20), x = [0, r, theta, 0];
  const Gm = (y) => christoffel(g, y, h * 1e-1);
  const G0 = Gm(x), dG = [null, null, null, null];
  for (const i of [1, 2]) { const xp = x.slice(), xm = x.slice(); xp[i] += h; xm[i] -= h; const p = Gm(xp), m = Gm(xm);
    dG[i] = p.map((A, a) => A.map((B, b2) => B.map((v, c) => (v - m[a][b2][c]) / (2 * h)))); }
  const d = (i, a, b2, c) => (i === 1 || i === 2 ? dG[i][a][b2][c] : 0);
  const Ric = [...Array(4)].map(() => [0, 0, 0, 0]);
  for (let b2 = 0; b2 < 4; b2++) for (let c = 0; c < 4; c++) { let s = 0;   // R_bc = d_a G^a_bc - d_c G^a_ba + G^a_ad G^d_bc - G^a_cd G^d_ba
    for (let a = 0; a < 4; a++) { s += d(a, a, b2, c) - d(c, a, b2, a);
      for (let e = 0; e < 4; e++) s += G0[a][a][e] * G0[e][b2][c] - G0[a][c][e] * G0[e][b2][a]; }
    Ric[b2][c] = s; }
  const g0 = g(x), Rs = Ric.reduce((s, row, i) => s + row[i] / g0[i], 0);
  const Gmix = (a) => Ric[a][a] / g0[a] - Rs / 2;                  // G^a_a for a diagonal metric
  const rho = -Gmix(0) / (8 * Math.PI), pr = Gmix(1) / (8 * Math.PI);
  return { r, rho, pr, tau: -pr, Gtt: Gmix(0), Grr: Gmix(1), scalar: Rs };
}

// Geometric (1/m^2) to SI: energy density (J/m^3) = value * c^4 / G ; mass density (kg/m^3) = value * c^2 / G.
export const toSI = { energyDensity: (v) => v * SI.c ** 4 / SI.G, massDensity: (v) => v * SI.c ** 2 / SI.G, massFromLength: (m) => m * SI.c ** 2 / SI.G };

// The embedding picture (how the throat looks as a surface): dz/dr = 1 / sqrt(r / b(r) - 1), integrated from the throat outward.
export function embedding(W, rMax, n = 20000) {
  const out = [[W.b0, 0]], dr = (rMax - W.b0) / n; let z = 0;
  for (let i = 0; i < n; i++) { const r1 = W.b0 + i * dr, r2 = r1 + dr, m = (r1 + r2) / 2;   // midpoint rule; the 1/sqrt edge at the throat is integrable
    z += dr / Math.sqrt(m / W.b(m) - 1); out.push([r2, z]); }
  return out;
}
