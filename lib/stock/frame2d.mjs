// frame2d.mjs: THE FRAME AND TRUSS CALCULATOR (Studio 56's own; added Nov 20 2026 by the factory builder of team The Rope Race,

// this is it. GENERIC (a tool; reuse anywhere).
//
// What it does: a flat (2D) frame or truss -> how far every joint moves, what every support pushes back with, and the force in every
// member (pull or push along it, shear across it, bending moment at each end). The standard DIRECT STIFFNESS METHOD, written here from
// the textbook method (each member's 6x6 stiffness in its own axes, turned to the page, added into one big matrix, solved for the
// joints' moves): nothing copied from any program. PyNite (tools/eng-venv) is its OUTSIDE CHECK, never part of it.
//
//   import { frame2d } from './frame2d.mjs';
//   const F = frame2d();
//   const a = F.node(0, 0), b = F.node(6, 0);                     // metres
//   F.fix(a, 'pin'); F.fix(b, 'roller');                         // 'fixed' | 'pin' | 'roller' (roller: holds y only) | [ux, uy, rz] booleans
//   F.member(a, b, { E: 200e9, A: 5884e-6, I: 45.8e-6 });        // a FRAME member (bends). { truss: true } = a pin-ended bar (axial only)
//   F.udl(memberIndex, -12e3);                                  // a load spread along a member, N/m, in page y (down = negative)
//   F.load(b, 0, -10e3, 0);                                     // a load on a joint: Fx, Fy (N), M (N m)
//   const R = F.solve();  // R.d[node] = [ux, uy, rz]; R.react[node] = [Rx, Ry, Mz]; R.forces[m] = { N, V1, M1, V2, M2, Mmax, defl }
//   (N > 0 = TENSION (pulled), N < 0 = compression (pushed). Moments: + = sagging.)
//
// THE DIAL: frame2d({ dial }) picks how finely each member is checked along its length for its biggest moment and sag (dial 0 = ends +
// middle only .. 1 = every 1/40 of its length). The answers at the joints do not depend on it.
//
// TESTED (stock/control/frame2d-test.mjs, numbers in stock/blueprints/tools/frame-calculator.md):
//   a propped cantilever with a load in the middle: moment under the load = 5PL/32, the prop takes 5P/16 (textbook);
//   a simply supported beam under a spread load: middle sag = 5wL^4/384EI;  a 3-4-5 truss: bar forces by hand (joint equilibrium);

function solveDense(K, f) {   // Gaussian elimination with partial pivoting (the matrices here are small: a few hundred unknowns)
  const n = f.length, A = K.map(r => Float64Array.from(r)), b = Float64Array.from(f), big = Math.max(1e-30, ...A.map((r, i) => Math.abs(r[i])));
  for (let c = 0; c < n; c++) { let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    if (Math.abs(A[p][c]) < 1e-9 * big) throw new Error('frame2d: the frame is a mechanism (it can move without bending: add a support or a brace) at unknown ' + c);
    [A[c], A[p]] = [A[p], A[c]]; [b[c], b[p]] = [b[p], b[c]];
    for (let r = c + 1; r < n; r++) { const k = A[r][c] / A[c][c]; if (!k) continue; for (let j = c; j < n; j++) A[r][j] -= k * A[c][j]; b[r] -= k * b[c]; } }
  const x = new Float64Array(n); for (let r = n - 1; r >= 0; r--) { let s = b[r]; for (let j = r + 1; j < n; j++) s -= A[r][j] * x[j]; x[r] = s / A[r][r]; } return x;
}

export function frame2d(o = {}) {
  const N = [], M = [], FIX = [], P = [], W = [], samples = Math.max(2, Math.round(2 + (o.dial ?? 0.5) * 38));
  const F = {
    node(x, y) { N.push([x, y]); FIX.push([false, false, false]); P.push([0, 0, 0]); return N.length - 1; },
    fix(i, how) { FIX[i] = Array.isArray(how) ? how.slice() : how === 'fixed' ? [true, true, true] : how === 'pin' ? [true, true, false] : how === 'roller' ? [false, true, false] : how === 'rollerX' ? [true, false, false] : (() => { throw new Error('frame2d: support is fixed | pin | roller | rollerX | [ux,uy,rz]'); })(); return F; },
    member(i, j, p) { if (!(p.E > 0 && p.A > 0)) throw new Error('frame2d: a member needs E and A'); M.push({ i, j, E: p.E, A: p.A, I: p.truss ? 0 : p.I, truss: !!p.truss, name: p.name || '' }); W.push(0); return M.length - 1; },
    udl(m, wy) { W[m] += wy; return F; },             // page-y load per metre of member length (gravity on a sloping rafter = its weight per metre along it)
    load(i, fx, fy, mz = 0) { P[i][0] += fx; P[i][1] += fy; P[i][2] += mz; return F; },
    get nodes() { return N; }, get members() { return M; },
    solve() {
      const n = N.length, ndof = 3 * n, K = Array.from({ length: ndof }, () => new Float64Array(ndof)), f = new Float64Array(ndof), fixedEnd = [];
      for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) f[3 * i + k] = P[i][k];
      const geo = M.map(m => { const [x1, y1] = N[m.i], [x2, y2] = N[m.j], L = Math.hypot(x2 - x1, y2 - y1); return { L, c: (x2 - x1) / L, s: (y2 - y1) / L }; });
      M.forEach((m, e) => { const { L, c, s } = geo[e], EA = m.E * m.A / L, EI = m.truss ? 0 : m.E * m.I;
        // local stiffness (axial; bending of a beam with both ends rigid; a truss bar has bending zero)
        const k = [[EA, 0, 0, -EA, 0, 0], [0, 12 * EI / L ** 3, 6 * EI / L ** 2, 0, -12 * EI / L ** 3, 6 * EI / L ** 2], [0, 6 * EI / L ** 2, 4 * EI / L, 0, -6 * EI / L ** 2, 2 * EI / L],
          [-EA, 0, 0, EA, 0, 0], [0, -12 * EI / L ** 3, -6 * EI / L ** 2, 0, 12 * EI / L ** 3, -6 * EI / L ** 2], [0, 6 * EI / L ** 2, 2 * EI / L, 0, -6 * EI / L ** 2, 4 * EI / L]];
        const T = [[c, s, 0, 0, 0, 0], [-s, c, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0], [0, 0, 0, c, s, 0], [0, 0, 0, -s, c, 0], [0, 0, 0, 0, 0, 1]];
        const kg = Array.from({ length: 6 }, (_, a) => Array.from({ length: 6 }, (_, b) => { let v = 0; for (let p = 0; p < 6; p++) for (let q = 0; q < 6; q++) v += T[p][a] * k[p][q] * T[q][b]; return v; }));
        const map = [3 * m.i, 3 * m.i + 1, 3 * m.i + 2, 3 * m.j, 3 * m.j + 1, 3 * m.j + 2];
        for (let a = 0; a < 6; a++) for (let b = 0; b < 6; b++) K[map[a]][map[b]] += kg[a][b];
        // a spread page-y load w per metre of length: split into along (wx) and across (wy) the member, fixed-end forces (local)
        const w = W[e], wa = w * s, wt = w * c, fe = m.truss ? [wa * L / 2, wt * L / 2, 0, wa * L / 2, wt * L / 2, 0] : [wa * L / 2, wt * L / 2, wt * L * L / 12, wa * L / 2, wt * L / 2, -wt * L * L / 12];
        fixedEnd.push({ k, T, map, fe, w: wt, wa });
        for (let a = 0; a < 6; a++) { let v = 0; for (let p = 0; p < 6; p++) v += T[p][a] * fe[p]; f[map[a]] += v; } });
      // a joint where only truss bars meet has no rotation stiffness: hold it (it does not matter for a truss)
      const rotFree = new Array(n).fill(true); M.forEach(m => { if (!m.truss) { rotFree[m.i] = false; rotFree[m.j] = false; } });
      const free = []; for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) if (!FIX[i][k] && !(k === 2 && rotFree[i])) free.push(3 * i + k);
      const Kff = free.map(r => free.map(c => K[r][c])), ff = free.map(r => f[r]), uf = solveDense(Kff, ff), u = new Float64Array(ndof); free.forEach((r, i) => { u[r] = uf[i]; });
      const react = N.map((_, i) => [0, 1, 2].map(k => { const r = 3 * i + k; if (free.includes(r)) return 0; let v = -f[r]; for (let c = 0; c < ndof; c++) v += K[r][c] * u[c]; return v; }));
      const forces = M.map((m, e) => { const { k, T, map, fe, w } = fixedEnd[e], { L } = geo[e], ug = map.map(r => u[r]), ul = T.map(row => row.reduce((s, t, q) => s + t * ug[q], 0)),
          fl = k.map((row, a) => row.reduce((s, kv, b) => s + kv * ul[b], 0) - fe[a]);
        // end forces on the member (local): fl[0] axial at i, fl[1] shear at i, fl[2] moment at i ... ; N = tension positive
        const Nax = -fl[0], V1 = fl[1], M1 = -fl[2], M2 = fl[5]; let Mmax = 0, at = 0, defl = 0;
        for (let q = 0; q <= samples; q++) { const x = L * q / samples, Mx = M1 + V1 * x + w * x * x / 2; if (Math.abs(Mx) > Math.abs(Mmax)) { Mmax = Mx; at = x; }
          if (!m.truss) { const t = x / L, h1 = 1 - 3 * t * t + 2 * t ** 3, h2 = x * (1 - t) ** 2, h3 = 3 * t * t - 2 * t ** 3, h4 = x * (t * t - t),   // shape of the bent member + the load's own sag
              v = h1 * ul[1] + h2 * ul[2] + h3 * ul[4] + h4 * ul[5] + w * x * x * (L - x) ** 2 / (24 * m.E * m.I); if (Math.abs(v) > Math.abs(defl)) defl = v; } }
        return { name: m.name, L, N: Nax, V1, M1, V2: -fl[4], M2, Mmax, MmaxAt: at, defl }; });
      return { d: N.map((_, i) => [u[3 * i], u[3 * i + 1], u[3 * i + 2]]), react, forces, check: (() => { let fx = 0, fy = 0; for (let i = 0; i < n; i++) { fx += P[i][0] + react[i][0]; fy += P[i][1] + react[i][1]; }
        M.forEach((m, e) => { fx += 0; fy += W[e] * geo[e].L; }); return { sumFx: fx, sumFy: fy }; })() };
    },
  };
  return F;
}
export const FRAME2D = { what: '2D frame + truss calculator (direct stiffness method): joint moves, support reactions, member forces, biggest moment and sag', dial: 'how finely each member is checked along its length (0 .. 1)' };
