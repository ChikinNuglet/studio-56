
// a cup, a bowl, a gong with a rim, a pipe ring, a lamp's glass globe, a tank's round wall). It answers "at what frequencies does this
// round thing ring, and how does each ring move?" from its own SHAPE (a cross-section turned round the axis) and its own MATERIAL
// (E, Poisson's ratio, density). Nothing fitted inside it: it is the theory of elasticity, solved.
//
// METHOD (textbook, RECALLED: the "semi-analytical" or Fourier finite element for axisymmetric solids, e.g. Zienkiewicz & Taylor, The Finite
// Element Method vol. 1, ch. on axisymmetric solids under non-symmetric loads; the way bell founders' FE studies are done):
//   a mode with n waves round the rim has  u_r = U(r,z) cos n.th,  u_th = V(r,z) sin n.th,  u_z = W(r,z) cos n.th.
//   The cross-section (r, z) is meshed with 9-node quadrilaterals (Q9, 3x3 Gauss points: they bend without locking); each node carries U, V, W.
//   Strains of the n-th harmonic (engineering shear):  e_r = U,r   e_th = (U + nV)/r   e_z = W,z   g_rz = U,z + W,r
//                                                       g_rth = -nU/r + V,r - V/r      g_thz = V,z - nW/r
//   Stiffness K = int B^T D B r dr dz, mass M = int rho N^T N r dr dz (the common factor pi, or 2 pi for n = 0, drops out of K x = w^2 M x).
//   Eigen: K x = w^2 M x by subspace iteration with Rayleigh-Ritz (Bathe), K - sigma M factored once as a BANDED Cholesky (sigma < 0, so it is
//   positive definite even with the rigid-body modes of n = 0 and n = 1). Ritz problem: Cholesky of the small mass matrix + Jacobi rotations.
//
//   import { stripMesh, modesOfRevolution } from '../stock/axisym.mjs';
//   const mesh = stripMesh(inner, outer, { along: 30, through: 2 });   // inner/outer: [[r, z], ...] same count, from one end of the section to the other
//   const res = modesOfRevolution(mesh, { E: 110e9, nu: 0.331, rho: 8530 }, { ns: [2, 3, 4], perN: 4 });
//   res -> [{ n, k, f (Hz), shape: Float64Array (U,V,W per node, mass-normalised: x^T M x = 1 over the 2D section x pi), nodes }, ...]
//
// CHECKED (control/axisym-test.mjs, the ANSWER KEY): a thin free ring's in-plane bending modes, exact formula
//   w_n^2 = (E I / rho A R^4) n^2 (n^2 - 1)^2 / (n^2 + 1)  (Love / Rayleigh; RECALLED, every vibration text): see DONE.md for the numbers.
// WEAK: linear elastic, isotropic, small vibration; no damping inside (the loss factor is applied by sound.mjs per mode); one material per mesh.

// ---------- meshing: a strip between two curves (the inner and outer faces of the wall) ----------
const lerp = (a, b, t) => a + (b - a) * t;
function resample(pts, N) {   // N + 1 points evenly by arclength along a polyline
  const s = [0]; for (let i = 1; i < pts.length; i++) s.push(s[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const out = []; let j = 0; for (let k = 0; k <= N; k++) { const t = s[s.length - 1] * k / N; while (j < pts.length - 2 && s[j + 1] < t) j++;
    const u = (t - s[j]) / Math.max(1e-30, s[j + 1] - s[j]); out.push([lerp(pts[j][0], pts[j + 1][0], u), lerp(pts[j][1], pts[j + 1][1], u)]); } return out; }
/** a structured Q9 strip: `along` elements along the section, `through` elements through the wall. inner/outer are paired polylines;
 *  if `paired` is true they are used point-for-point (same count, already matched), else each is resampled by its own arclength. */
export function stripMesh(inner, outer, { along = 30, through = 2, paired = false } = {}) {
  const NA = 2 * along, NT = 2 * through;
  const A = paired ? inner : resample(inner, NA), B = paired ? outer : resample(outer, NA);
  if (A.length !== NA + 1 || B.length !== NA + 1) throw new Error('axisym: paired curves need ' + (NA + 1) + ' points');
  const nodes = [];   // node (i, j) at index i * (NT + 1) + j
  for (let i = 0; i <= NA; i++) for (let j = 0; j <= NT; j++) { const t = j / NT; nodes.push([lerp(A[i][0], B[i][0], t), lerp(A[i][1], B[i][1], t)]); }
  const els = [], id = (i, j) => i * (NT + 1) + j;
  for (let a = 0; a < along; a++) for (let b = 0; b < through; b++) { const i = 2 * a, j = 2 * b;
    // Q9 local order: corners (-1,-1) (1,-1) (1,1) (-1,1), mids (0,-1) (1,0) (0,1) (-1,0), centre (0,0); xi along i, eta along j
    els.push([id(i, j), id(i + 2, j), id(i + 2, j + 2), id(i, j + 2), id(i + 1, j), id(i + 2, j + 1), id(i + 1, j + 2), id(i, j + 1), id(i + 1, j + 1)]); }
  return { nodes, els, along, through, NA, NT, id };
}

// ---------- the Q9 element ----------
const XI = [-1, 1, 1, -1, 0, 1, 0, -1, 0], ETA = [-1, -1, 1, 1, -1, 0, 1, 0, 0];
const l1 = (x, a) => a === -1 ? x * (x - 1) / 2 : a === 1 ? x * (x + 1) / 2 : 1 - x * x;
const d1 = (x, a) => a === -1 ? x - 0.5 : a === 1 ? x + 0.5 : -2 * x;
const GP = [-Math.sqrt(0.6), 0, Math.sqrt(0.6)], GW = [5 / 9, 8 / 9, 5 / 9];
function shape(x, e) { const N = new Float64Array(9), Nx = new Float64Array(9), Ne = new Float64Array(9);
  for (let k = 0; k < 9; k++) { N[k] = l1(x, XI[k]) * l1(e, ETA[k]); Nx[k] = d1(x, XI[k]) * l1(e, ETA[k]); Ne[k] = l1(x, XI[k]) * d1(e, ETA[k]); } return { N, Nx, Ne }; }
const SHAPES = []; for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) SHAPES.push({ ...shape(GP[a], GP[b]), w: GW[a] * GW[b] });

/** element stiffness and mass (27 x 27, dense) for harmonic n */
function element(xy, n, D, rho) {
  const Ke = new Float64Array(729), Me = new Float64Array(729), B = new Float64Array(6 * 27);
  for (const g of SHAPES) {
    let J11 = 0, J12 = 0, J21 = 0, J22 = 0, r = 0;
    for (let k = 0; k < 9; k++) { J11 += g.Nx[k] * xy[k][0]; J12 += g.Nx[k] * xy[k][1]; J21 += g.Ne[k] * xy[k][0]; J22 += g.Ne[k] * xy[k][1]; r += g.N[k] * xy[k][0]; }
    const det = J11 * J22 - J12 * J21; if (!(Math.abs(det) > 0) || r <= 0) throw new Error('axisym: bad element (det ' + det + ', r ' + r + ')');
    const ad = Math.abs(det), wt = g.w * ad * r;
    B.fill(0);
    for (let k = 0; k < 9; k++) {
      const Nr = (J22 * g.Nx[k] - J12 * g.Ne[k]) / det, Nz = (-J21 * g.Nx[k] + J11 * g.Ne[k]) / det, N = g.N[k], c = 3 * k;
      B[0 * 27 + c] = Nr;                                         // e_r
      B[1 * 27 + c] = N / r; B[1 * 27 + c + 1] = n * N / r;        // e_th
      B[2 * 27 + c + 2] = Nz;                                     // e_z
      B[3 * 27 + c] = Nz; B[3 * 27 + c + 2] = Nr;                 // g_rz
      B[4 * 27 + c] = -n * N / r; B[4 * 27 + c + 1] = Nr - N / r;  // g_rth
      B[5 * 27 + c + 1] = Nz; B[5 * 27 + c + 2] = -n * N / r;      // g_thz
      for (let m = 0; m < 9; m++) { const mm = rho * N * g.N[m] * wt; for (let d = 0; d < 3; d++) Me[(c + d) * 27 + 3 * m + d] += mm; }
    }
    // DB (6 x 27) then B^T (DB)
    const DB = new Float64Array(6 * 27);
    for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) { const dij = D[i * 6 + j]; if (!dij) continue; for (let q = 0; q < 27; q++) DB[i * 27 + q] += dij * B[j * 27 + q]; }
    for (let p = 0; p < 27; p++) for (let i = 0; i < 6; i++) { const bp = B[i * 27 + p]; if (!bp) continue; const f = bp * wt; for (let q = 0; q < 27; q++) Ke[p * 27 + q] += f * DB[i * 27 + q]; }
  }
  return { Ke, Me };
}
function elasticD(E, nu) { const lam = E * nu / ((1 + nu) * (1 - 2 * nu)), mu = E / (2 * (1 + nu)), D = new Float64Array(36);
  for (let i = 0; i < 3; i++) { for (let j = 0; j < 3; j++) D[i * 6 + j] = lam; D[i * 6 + i] = lam + 2 * mu; } for (let i = 3; i < 6; i++) D[i * 6 + i] = mu; return D; }

// ---------- banded symmetric storage: A[i][i + d] for d = 0..bw (upper band) ----------
class Band { constructor(N, bw) { this.N = N; this.bw = bw; this.a = new Float64Array(N * (bw + 1)); }
  add(i, j, v) { if (j < i) [i, j] = [j, i]; const d = j - i; if (d > this.bw) throw new Error('band'); this.a[i * (this.bw + 1) + d] += v; }
  mul(x, y) { const { N, bw, a } = this; y.fill(0); for (let i = 0; i < N; i++) { const o = i * (bw + 1); y[i] += a[o] * x[i];
      for (let d = 1; d <= bw && i + d < N; d++) { const v = a[o + d]; y[i] += v * x[i + d]; y[i + d] += v * x[i]; } } return y; }
  // in-place Cholesky A = L L^T (banded), stores L^T in the upper band
  chol() { const { N, bw, a } = this, W = bw + 1;
    for (let i = 0; i < N; i++) { const oi = i * W; let s = a[oi]; for (let k = Math.max(0, i - bw); k < i; k++) { const v = a[k * W + (i - k)]; s -= v * v; }
      if (!(s > 0)) throw new Error('axisym: matrix not positive definite at ' + i); const lii = Math.sqrt(s); a[oi] = lii;
      for (let d = 1; d <= bw && i + d < N; d++) { const j = i + d; let t = a[oi + d]; for (let k = Math.max(0, j - bw); k < i; k++) t -= a[k * W + (i - k)] * a[k * W + (j - k)]; a[oi + d] = t / lii; } } return this; }
  solve(b, x) { const { N, bw, a } = this, W = bw + 1; for (let i = 0; i < N; i++) { let s = b[i]; for (let k = Math.max(0, i - bw); k < i; k++) s -= a[k * W + (i - k)] * x[k]; x[i] = s / a[i * W]; }
    for (let i = N - 1; i >= 0; i--) { let s = x[i]; for (let d = 1; d <= bw && i + d < N; d++) s -= a[i * W + d] * x[i + d]; x[i] = s / a[i * W]; } return x; } }

/** assemble K and M (banded) for harmonic n */
export function assemble(mesh, { E, nu, rho }, n) {
  const N = 3 * mesh.nodes.length; let bw = 0;
  for (const el of mesh.els) for (const a of el) for (const b of el) bw = Math.max(bw, Math.abs(3 * a - 3 * b) + 2);
  const K = new Band(N, bw), M = new Band(N, bw), D = elasticD(E, nu);
  for (const el of mesh.els) { const { Ke, Me } = element(el.map(k => mesh.nodes[k]), n, D, rho);
    for (let p = 0; p < 27; p++) { const gp = 3 * el[(p / 3) | 0] + (p % 3); for (let q = p; q < 27; q++) { const gq = 3 * el[(q / 3) | 0] + (q % 3);
      const kv = Ke[p * 27 + q], mv = Me[p * 27 + q]; if (gp === gq && p !== q) { K.add(gp, gq, 2 * kv); M.add(gp, gq, 2 * mv); } else { K.add(gp, gq, kv); M.add(gp, gq, mv); } } } }
  return { K, M, N, bw };
}

// small dense symmetric eigen (cyclic Jacobi)
function jacobi(A, m) { const V = new Float64Array(m * m); for (let i = 0; i < m; i++) V[i * m + i] = 1;
  for (let sweep = 0; sweep < 100; sweep++) { let off = 0; for (let p = 0; p < m; p++) for (let q = p + 1; q < m; q++) off += A[p * m + q] ** 2; if (off < 1e-30) break;
    for (let p = 0; p < m; p++) for (let q = p + 1; q < m; q++) { const apq = A[p * m + q]; if (Math.abs(apq) < 1e-300) continue;
      const th = (A[q * m + q] - A[p * m + p]) / (2 * apq), t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1)), c = 1 / Math.sqrt(t * t + 1), s = t * c;
      for (let k = 0; k < m; k++) { const akp = A[k * m + p], akq = A[k * m + q]; A[k * m + p] = c * akp - s * akq; A[k * m + q] = s * akp + c * akq; }
      for (let k = 0; k < m; k++) { const apk = A[p * m + k], aqk = A[q * m + k]; A[p * m + k] = c * apk - s * aqk; A[q * m + k] = s * apk + c * aqk; }
      for (let k = 0; k < m; k++) { const vkp = V[k * m + p], vkq = V[k * m + q]; V[k * m + p] = c * vkp - s * vkq; V[k * m + q] = s * vkp + c * vkq; } } }
  return { vals: Array.from({ length: m }, (_, i) => A[i * m + i]), V }; }
// generalized small problem Kr y = lam Mr y: Mr = L L^T, C = L^-1 Kr L^-T
function smallGen(Kr, Mr, m) { const L = new Float64Array(m * m);
  for (let i = 0; i < m; i++) for (let j = 0; j <= i; j++) { let s = Mr[i * m + j]; for (let k = 0; k < j; k++) s -= L[i * m + k] * L[j * m + k]; L[i * m + j] = i === j ? Math.sqrt(Math.max(s, 1e-300)) : s / L[j * m + j]; }
  const Li = new Float64Array(m * m); for (let i = 0; i < m; i++) { Li[i * m + i] = 1 / L[i * m + i]; for (let j = 0; j < i; j++) { let s = 0; for (let k = j; k < i; k++) s -= L[i * m + k] * Li[k * m + j]; Li[i * m + j] = s / L[i * m + i]; } }
  const T1 = new Float64Array(m * m), C = new Float64Array(m * m);
  for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) { let s = 0; for (let k = 0; k < m; k++) s += Li[i * m + k] * Kr[k * m + j]; T1[i * m + j] = s; }
  for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) { let s = 0; for (let k = 0; k < m; k++) s += T1[i * m + k] * Li[j * m + k]; C[i * m + j] = s; }
  for (let i = 0; i < m; i++) for (let j = i + 1; j < m; j++) { const v = (C[i * m + j] + C[j * m + i]) / 2; C[i * m + j] = C[j * m + i] = v; }
  const { vals, V } = jacobi(C, m), Y = new Float64Array(m * m);   // y = L^-T v
  for (let col = 0; col < m; col++) for (let i = 0; i < m; i++) { let s = 0; for (let k = 0; k < m; k++) s += Li[k * m + i] * V[k * m + col]; Y[i * m + col] = s; }
  const ord = vals.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0]); return { vals: ord.map(o => o[0]), Y, ord: ord.map(o => o[1]) }; }

/** lowest `count` modes of K x = lam M x. sigma: the shift (rad/s)^2, below the lowest mode (default -(2 pi 5 Hz)^2) */
export function lowestModes(K, M, count, { sigma = -((2 * Math.PI * 5) ** 2), iters = 80, tol = 1e-9, seed = 7 } = {}) {
  const N = K.N, p = Math.min(N, Math.max(2 * count, count + 8)), A = new Band(N, K.bw);
  for (let i = 0; i < A.a.length; i++) A.a[i] = K.a[i] - sigma * M.a[i]; A.chol();
  let s = seed >>> 0; const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296 - 0.5; };
  let X = Array.from({ length: p }, () => Float64Array.from({ length: N }, rnd)); const tmp = new Float64Array(N); let last = null, vals = null;
  for (let it = 0; it < iters; it++) {
    const Y = X.map(x => A.solve(M.mul(x, tmp).slice(), new Float64Array(N)));      // (K - sigma M) Y = M X
    const KY = Y.map(y => K.mul(y, new Float64Array(N))), MY = Y.map(y => M.mul(y, new Float64Array(N)));
    const Kr = new Float64Array(p * p), Mr = new Float64Array(p * p);
    for (let i = 0; i < p; i++) for (let j = i; j < p; j++) { let a = 0, b = 0; for (let k = 0; k < N; k++) { a += Y[i][k] * KY[j][k]; b += Y[i][k] * MY[j][k]; } Kr[i * p + j] = Kr[j * p + i] = a; Mr[i * p + j] = Mr[j * p + i] = b; }
    const r = smallGen(Kr, Mr, p); vals = r.vals;
    X = r.ord.map(col => { const x = new Float64Array(N); for (let i = 0; i < p; i++) { const c = r.Y[i * p + col]; if (c) for (let k = 0; k < N; k++) x[k] += c * Y[i][k]; } return x; });
    if (last && vals.slice(0, count).every((v, i) => Math.abs(v - last[i]) <= tol * Math.max(1, Math.abs(v)))) break; last = vals.slice(0, count);
  }
  return X.slice(0, count).map((x, i) => { const mx = M.mul(x, tmp); let mm = 0; for (let k = 0; k < N; k++) mm += x[k] * mx[k]; const sc = 1 / Math.sqrt(mm); return { lam: vals[i], x: x.map(v => v * sc) }; });
}

/** the modes of a solid of revolution. ns: the harmonics to do; perN: modes per harmonic. Rigid-body modes (f < fMin) are dropped. */
export function modesOfRevolution(mesh, mat, { ns = [0, 1, 2, 3, 4, 5, 6], perN = 4, fMin = 1 } = {}) {
  const out = [];
  for (const n of ns) { const { K, M } = assemble(mesh, mat, n), want = perN + (n <= 1 ? 2 : 0);
    const ms = lowestModes(K, M, want);
    let k = 0; for (const m of ms) { const f = Math.sqrt(Math.max(0, m.lam)) / (2 * Math.PI); if (f < fMin) continue; if (k >= perN) break; out.push({ n, k: k++, f, shape: m.x }); } }
  return out.sort((a, b) => a.f - b.f);
}
/** the wall's NORMAL motion of a mode along the section's mid-surface (for counting nodal circles + where to strike) */
export function normalAlong(mesh, mode) {
  const { NA, NT, id, nodes } = mesh, jm = NT / 2, out = [];
  for (let i = 0; i <= NA; i++) { const a = nodes[id(i, 0)], b = nodes[id(i, NT)], k = id(i, jm), tr = b[0] - a[0], tz = b[1] - a[1], L = Math.hypot(tr, tz);
    const nr = tr / L, nz = tz / L;   // through-thickness direction ~ the wall normal
    out.push({ r: nodes[k][0], z: nodes[k][1], w: mode.shape[3 * k] * nr + mode.shape[3 * k + 2] * nz, u: mode.shape[3 * k], v: mode.shape[3 * k + 1] }); }
  return out;
}
export function nodalCircles(mesh, mode, { from = 0, frac = 0.02 } = {}) {
  const w = normalAlong(mesh, mode).slice(from).map(p => p.w), mx = Math.max(...w.map(Math.abs)); let c = 0, s = 0;
  for (const v of w) { if (Math.abs(v) < frac * mx) continue; const sg = Math.sign(v); if (s && sg !== s) c++; s = sg; } return c;
}
