// water.mjs: WATER, Studio 56's liquid (team The Drip Line, the builder, Nov 20 2026 night; GENERIC, reuse anywhere).

//
// THE FOURTH FORM. A liquid flows: it keeps its volume but has no shape of its own (no shear strength), so gravity always wins and it
// finds the lowest place. Studio 56 had it as a rule on one table (the studio research notes (not shipped)). This is the substance.
//
// HOW IT WORKS (two layers, the way the camera needs it; "water only has to be real where the camera looks"):
//  1. BULK WATER (where it pours, piles, splashes): fluid2d(), the same MLS-MPM method as the clay (stock/mpm.mjs; Hu et al. SIGGRAPH 2018),
//     in the side camera's plane (2D, a slab `depth` thick for mass). ONE change from the clay: the law. Clay springs until a yield stress and
//     then keeps its shape; water has NO yield stress and pushes back only against being squashed (a pressure from how much a bit of it is
//     compressed, J), plus a little drag between neighbours (viscosity). The clay law lives in the same function (law: 'clay'), so the
//     control runs in the same code, one switch away (rule 14).
//  2. SMALL WATER (rain, beads, drips, splash crowns): drops as points with real sizes and real rules, no grid at all:

//     bead() a drop stuck to glass that slides only when its weight beats the pinning of its edge (Furmidge 1962);
//     drip() how much hangs from an edge before it lets go (Tate's law, 1864); splashes() when a hit throws a crown (Mundo et al. 1995).
//

//   "if it is moving it is fabric, if it hits something, it is playdough until it has freedom, then it is fabric"

//
//   import { WATER, water, fluid2d, rain, terminal, bead, drip, splashes } from '../stock/water.mjs';
//   const m = water('clean');                         // { density, viscosity, tension, ... } (dial: clean .. muddy .. syrupy, or 0..1)
//   const sim = fluid2d({ box: [0, 0, 0.6, 0.3], dx: 0.005, mark: 'clean' });  sim.fill([0, 0, 0.1, 0.2]); sim.run(1.0);
//

const g0 = 9.81;
// ---- THE REAL NUMBERS (rule 13). Where each came from is written beside it. ----
export const WATER = {
  density: 998.2,          // kg/m3 at 20 C (CRC Handbook table, from memory; 999.84 at 0 C was confirmed in a search; 958.4 at 100 C)
  viscosity: 1.002e-3,     // Pa s at 20 C (dynamic; confirmed in a search: 1.002 mPa s, engineersedge/Engineering ToolBox tables). 1.79e-3 at 0 C.
  tension: 0.0728,         // N/m at 20 C against air (CRC; a search found 0.0720 at 25 C and 72.5 dyn/cm at 25 C, which fits the usual fall with heat)
  bulkModulus: 2.2e9,      // Pa (standard table value, from memory): why water is "incompressible"
  soundSpeed: 1482,        // m/s at 20 C (standard, from memory) = sqrt(K / rho)
  capillaryLength: null,   // sqrt(tension / (rho g)) = 2.73 mm: the size where surface tension and weight are equal (worked out below)
  source: 'CRC Handbook / Engineering ToolBox water tables; checked by plain searches Nov 20 2026 (viscosity confirmed; density at 0 C confirmed; tension at 25 C confirmed)',
};
WATER.capillaryLength = Math.sqrt(WATER.tension / (WATER.density * g0));

// ---- THE DIAL: clean .. muddy .. syrupy (or 0..1 in between, interpolated on the log of viscosity) ----
export const WATER_MARKS = {
  clean:  { at: 0.0, density: 998.2, viscosity: 1.002e-3, tension: 0.0728, colour: '#7fb6d6', source: 'water at 20 C (above)' },
  muddy:  { at: 0.5, density: 1150, viscosity: 8e-3, tension: 0.070, colour: '#8a6a43',
            source: 'NOT measured: a guess for brown run-off with about 25% fine soil by weight (density from soil grains ~2650 kg/m3 mixed in; thicker by a few times). Logged.' },
  syrupy: { at: 1.0, density: 1420, viscosity: 14.1, tension: 0.065, colour: '#c98a2a',
            source: 'flower honey at 20 C: 14,095 mPa s and 1.4198 g/cm3 (Anton Paar viscosity wiki, found by search Nov 20); its tension a typical value, not looked up' },
};
const lerp = (a, b, k) => a + (b - a) * k;
export function water(d = 'clean') {
  if (typeof d === 'string') { const m = WATER_MARKS[d]; if (!m) throw new Error('water: no mark "' + d + '". Marks: ' + Object.keys(WATER_MARKS).join(', ')); return { name: d, ...m }; }
  const k = Math.max(0, Math.min(1, d)), A = k < 0.5 ? WATER_MARKS.clean : WATER_MARKS.muddy, B = k < 0.5 ? WATER_MARKS.muddy : WATER_MARKS.syrupy, t = k < 0.5 ? k / 0.5 : (k - 0.5) / 0.5;
  return { name: 'water ' + k.toFixed(2), at: k, density: lerp(A.density, B.density, t), viscosity: Math.exp(lerp(Math.log(A.viscosity), Math.log(B.viscosity), t)), tension: lerp(A.tension, B.tension, t), colour: t < 0.5 ? A.colour : B.colour };
}

// ================================================================================================================================
// 1. BULK WATER: fluid2d, MLS-MPM in the camera's plane.
//   box [x0, y0, x1, y1] (metres; y up), dx grid spacing, depth (m, the slab's thickness, for kg), mark (the water dial) or law: 'clay'.
//   c: the sound speed the sim uses. Real water's is 1482 m/s, which would need a step ~100x smaller; like every film and game liquid
//   ("weakly compressible"), we use a slower one, 10x faster than anything in the scene moves, which keeps the squash under ~1% (checked
//   by the test: the hydrostatic pressure at the bottom of still water). Dial it up for more truth, down for speed.
//   walls: the box's four sides are walls water slides along (no friction, it is a liquid); solids: [{ box: [x0,y0,x1,y1] }] inside.
// ================================================================================================================================
export function fluid2d(o = {}) {
  const B = o.box || [0, 0, 0.6, 0.3], dx = o.dx ?? 0.005, inv = 1 / dx, depth = o.depth ?? dx;
  const nx = Math.round((B[2] - B[0]) * inv) + 1, ny = Math.round((B[3] - B[1]) * inv) + 1, NN = nx * ny;
  const law = o.law || 'water', mat = law === 'water' ? water(o.mark ?? 'clean') : null;
  const rho = o.density ?? (mat ? mat.density : 1500);
  const c = o.c ?? 20, K = rho * c * c;                                    // the pressure stiffness (bulk modulus the sim uses)
  const mu = law === 'water' ? (o.viscosity ?? mat.viscosity) : 0;
  // clay: the same numbers as stock/mpm.mjs (its control matched real clay at the Army drop): shear mu 1e5 Pa, lambda 9 mu, yield 1e4 Pa
  const G = o.mu ?? 1e5, LA = o.lambda ?? 9 * G, TY = o.yieldStress ?? 1e4;
  const g = o.gravity ?? -g0, wall = 2, solids = (o.solids || []).map(s => s.box);
  const gm = new Float64Array(NN), gv = new Float64Array(2 * NN), solidNode = new Uint8Array(NN), sn = new Float32Array(2 * NN);
  // mark grid nodes inside a solid, and which way is out (to the nearest face) so water slides along it
  for (let J = 0; J < ny; J++) for (let I = 0; I < nx; I++) { const X = B[0] + I * dx, Y = B[1] + J * dx, n = I + nx * J;
    for (const s of solids) if (X >= s[0] && X <= s[2] && Y >= s[1] && Y <= s[3]) { solidNode[n] = 1;
      const d = [X - s[0], s[2] - X, Y - s[1], s[3] - Y], k = d.indexOf(Math.min(...d)); sn[2 * n] = k === 0 ? -1 : k === 1 ? 1 : 0; sn[2 * n + 1] = k === 2 ? -1 : k === 3 ? 1 : 0; } }
  let N = 0, x = new Float64Array(0), v = new Float64Array(0), C = new Float64Array(0), J = new Float64Array(0), F = new Float64Array(0), tag = new Int32Array(0);
  const vol = (dx * 0.5) ** 2, pm = vol * rho;                              // 4 points per cell, each a quarter of a cell
  const sim = { nx, ny, dx, box: B, law, rho, c, K, mu, mark: mat, depth, t: 0, get N() { return N; }, get x() { return x; }, get v() { return v; }, get J() { return J; }, get tag() { return tag; },
    pointKg() { return vol * depth * rho; },
    kg() { return N * vol * depth * rho; },
    /** water (or clay) in a box [x0,y0,x1,y1], or a disc { at: [x,y], r }, moving at v */
    fill(b, vel = [0, 0], t = 0) { const pts = []; const h = dx / 2;
      if (Array.isArray(b)) { for (let X = b[0] + h / 2; X < b[2]; X += h) for (let Y = b[1] + h / 2; Y < b[3]; Y += h) pts.push(X, Y); }
      else { const [cx, cy] = b.at, r = b.r; for (let X = cx - r + h / 2; X < cx + r; X += h) for (let Y = cy - r + h / 2; Y < cy + r; Y += h) if ((X - cx) ** 2 + (Y - cy) ** 2 <= r * r) pts.push(X, Y); }
      const n0 = N, n = pts.length / 2; N += n;
      const grow = (a, k, Ty = Float64Array) => { const r = new Ty(k * N); r.set(a); return r; };
      x = grow(x, 2); v = grow(v, 2); C = grow(C, 4); J = grow(J, 1); F = grow(F, 4); tag = grow(tag, 1, Int32Array); x.set(pts, 2 * n0);
      for (let p = n0; p < N; p++) { v[2 * p] = vel[0]; v[2 * p + 1] = vel[1]; J[p] = 1; F[4 * p] = F[4 * p + 3] = 1; tag[p] = t; } return n; },
    safeDt() { const vmax = o.vmax ?? 0; const cfl = 0.3 * dx / (c + vmax); const visc = mu > 0 ? 0.2 * dx * dx * rho / mu : 1; const el = law === 'clay' ? 0.3 * dx / Math.sqrt((LA + 2 * G) / rho) : 1; return Math.min(cfl, visc, el); },
    step(dt) { stepOnce(dt); sim.t += dt; },
    run(sec, dt = sim.safeDt(), each) { const n = Math.ceil(sec / dt); for (let i = 0; i < n; i++) { stepOnce(dt); sim.t += dt; if (each) each(sim, i); } },
    /** pressure at a point from the water's own squash (Pa), averaged over the points within r */
    pressureAt(px, py, r = 2 * dx) { let s = 0, k = 0; for (let p = 0; p < N; p++) if ((x[2 * p] - px) ** 2 + (x[2 * p + 1] - py) ** 2 < r * r) { s += K * (1 / J[p] - 1); k++; } return k ? s / k : 0; },
    /** how far the water reaches along the floor (the front), m from the left wall */
    front(yMax = 2 * dx) { let f = -1e9; for (let p = 0; p < N; p++) if (x[2 * p + 1] < B[1] + wall * dx + yMax) f = Math.max(f, x[2 * p]); return f; },
    top() { let t = -1e9; for (let p = 0; p < N; p++) t = Math.max(t, x[2 * p + 1]); return t; },
  };

  const w = new Float64Array(6), base = new Int32Array(2), fx = new Float64Array(2), A = new Float64Array(4);
  function stepOnce(dt) {
    gm.fill(0); gv.fill(0);
    const k4 = 4 * inv * inv;
    for (let p = 0; p < N; p++) {
      // the law: the stress (Kirchhoff, tau) this bit pushes with
      let t00, t01, t10, t11; const c = C.subarray(4 * p, 4 * p + 4);
      if (law === 'water') {
        const Jp = J[p], pr = K * (1 / Jp - 1);                   // squashed (J < 1): pushes out; stretched: pulls (a little cohesion)
        const pc = Math.max(pr, -0.1 * K * 0.01);                // but it cannot pull hard: water tears into drops instead of rubber-banding
        t00 = -pc * Jp + mu * Jp * 2 * c[0]; t11 = -pc * Jp + mu * Jp * 2 * c[3]; t01 = t10 = mu * Jp * (c[1] + c[2]);
      } else {                                                    // clay (the control): the stock/mpm.mjs law, in 2D
        const f = F.subarray(4 * p, 4 * p + 4);
        // polar/SVD of a 2x2: F = U diag(s) V^T
        const E = (f[0] + f[3]) / 2, Fq = (f[0] - f[3]) / 2, Gq = (f[2] + f[1]) / 2, H = (f[2] - f[1]) / 2;
        const Q = Math.hypot(E, H), R = Math.hypot(Fq, Gq), a1 = Math.atan2(Gq, Fq), a2 = Math.atan2(H, E);
        let s0 = Q + R, s1 = Q - R; const th = (a2 - a1) / 2, ph = (a2 + a1) / 2;
        const uc = Math.cos(ph), us = Math.sin(ph), vc = Math.cos(th), vs = Math.sin(th);   // U = rot(ph), V = rot(-th)  (F = U S V^T)
        s1 = Math.max(s1, 1e-6); s0 = Math.max(s0, 1e-6);
        let e0 = Math.log(s0), e1 = Math.log(s1); const m2 = (e0 + e1) / 2, d0 = e0 - m2, d1 = e1 - m2, dn = Math.hypot(d0, d1), yn = TY / (2 * G);
        if (dn > yn) { const kk = (dn - yn) / dn; e0 -= kk * d0; e1 -= kk * d1;
          const S0 = Math.exp(e0), S1 = Math.exp(e1);   // rebuild F = U diag(S) V^T with V = [[vc, vs],[-vs, vc]]
          const u00 = uc, u01 = -us, u10 = us, u11 = uc, v00 = vc, v01 = vs, v10 = -vs, v11 = vc;
          f[0] = u00 * S0 * v00 + u01 * S1 * v01; f[1] = u00 * S0 * v10 + u01 * S1 * v11; f[2] = u10 * S0 * v00 + u11 * S1 * v01; f[3] = u10 * S0 * v10 + u11 * S1 * v11; }
        const tr = e0 + e1, q0 = 2 * G * e0 + LA * tr, q1 = 2 * G * e1 + LA * tr;
        t00 = uc * uc * q0 + us * us * q1; t11 = us * us * q0 + uc * uc * q1; t01 = t10 = uc * us * (q0 - q1);
      }
      const a00 = -dt * vol * k4 * t00 + pm * c[0], a01 = -dt * vol * k4 * t01 + pm * c[1], a10 = -dt * vol * k4 * t10 + pm * c[2], a11 = -dt * vol * k4 * t11 + pm * c[3];
      for (let d = 0; d < 2; d++) { const gx = (x[2 * p + d] - B[d]) * inv; base[d] = Math.floor(gx - 0.5); fx[d] = gx - base[d];
        w[3 * d] = 0.5 * (1.5 - fx[d]) ** 2; w[3 * d + 1] = 0.75 - (fx[d] - 1) ** 2; w[3 * d + 2] = 0.5 * (fx[d] - 0.5) ** 2; }
      const vx = v[2 * p], vy = v[2 * p + 1];
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { const I = base[0] + i, Jn = base[1] + j; if (I < 0 || Jn < 0 || I >= nx || Jn >= ny) continue;
        const wt = w[i] * w[3 + j], ex = (i - fx[0]) * dx, ey = (j - fx[1]) * dx, n = I + nx * Jn;
        gv[2 * n] += wt * (pm * vx + a00 * ex + a01 * ey); gv[2 * n + 1] += wt * (pm * vy + a10 * ex + a11 * ey); gm[n] += wt * pm; } }
    // grid: velocity, gravity, walls (slide along: a liquid has no grip; clay sticks to the floor like the control's frame)
    for (let Jn = 0; Jn < ny; Jn++) for (let I = 0; I < nx; I++) { const n = I + nx * Jn, m = gm[n]; if (m <= 0) continue;
      let ux = gv[2 * n] / m, uy = gv[2 * n + 1] / m + dt * g;
      if (I < wall && ux < 0) ux = 0; if (I >= nx - wall && ux > 0) ux = 0; if (Jn >= ny - wall && uy > 0) uy = 0;
      if (Jn < wall) { if (uy < 0) uy = 0; if (law === 'clay') ux = 0; else ux *= (o.floorGrip ?? 1) * Math.exp(-(o.floorDrag ?? 0) * dt); }   // floorGrip 0 = no slip (honey test); floorDrag (per second) = a rough floor holding back a film one cell thin
      if (solidNode[n]) { const nX = sn[2 * n], nY = sn[2 * n + 1], vn = ux * nX + uy * nY; if (vn < 0) { ux -= vn * nX; uy -= vn * nY; } if (law === 'clay') { ux = 0; uy = Math.max(uy, 0); } }
      gv[2 * n] = ux; gv[2 * n + 1] = uy; }
    // grid -> points
    for (let p = 0; p < N; p++) {
      for (let d = 0; d < 2; d++) { const gx = (x[2 * p + d] - B[d]) * inv; base[d] = Math.floor(gx - 0.5); fx[d] = gx - base[d];
        w[3 * d] = 0.5 * (1.5 - fx[d]) ** 2; w[3 * d + 1] = 0.75 - (fx[d] - 1) ** 2; w[3 * d + 2] = 0.5 * (fx[d] - 0.5) ** 2; }
      let vx = 0, vy = 0; const c = C.subarray(4 * p, 4 * p + 4); c.fill(0);
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { const I = base[0] + i, Jn = base[1] + j; if (I < 0 || Jn < 0 || I >= nx || Jn >= ny) continue;
        const wt = w[i] * w[3 + j], n = I + nx * Jn, ux = gv[2 * n], uy = gv[2 * n + 1], ex = (i - fx[0]) * dx, ey = (j - fx[1]) * dx;
        vx += wt * ux; vy += wt * uy; c[0] += k4 * wt * ux * ex; c[1] += k4 * wt * ux * ey; c[2] += k4 * wt * uy * ex; c[3] += k4 * wt * uy * ey; }
      v[2 * p] = vx; v[2 * p + 1] = vy; x[2 * p] += dt * vx; x[2 * p + 1] += dt * vy;
      const lo = wall * dx * 0.5; x[2 * p] = Math.min(Math.max(x[2 * p], B[0] + lo), B[2] - lo); x[2 * p + 1] = Math.min(Math.max(x[2 * p + 1], B[1] + lo), B[3] - lo);
      if (law === 'water') J[p] *= 1 + dt * (c[0] + c[3]);
      else { const f = F.subarray(4 * p, 4 * p + 4); const b00 = 1 + dt * c[0], b01 = dt * c[1], b10 = dt * c[2], b11 = 1 + dt * c[3];
        A[0] = b00 * f[0] + b01 * f[2]; A[1] = b00 * f[1] + b01 * f[3]; A[2] = b10 * f[0] + b11 * f[2]; A[3] = b10 * f[1] + b11 * f[3]; f.set(A); J[p] = A[0] * A[3] - A[1] * A[2]; } } }
  return sim;
}

export function ruleOf(sim, p) {
  const x = sim.x, v = sim.v, N = sim.N, dx = sim.dx, px = x[2 * p], py = x[2 * p + 1];
  if (py < sim.box[1] + 3 * dx) return 'playdough';
  // resting on something = water (or the floor) right under it that it is not falling away from
  let under = 0; for (let q = 0; q < N; q++) { const ddx = x[2 * q] - px, ddy = py - x[2 * q + 1]; if (ddy > 0 && ddy < 1.5 * dx && Math.abs(ddx) < dx) { under++; if (under > 1) break; } }
  const speedDown = -v[2 * p + 1];
  return under > 1 && speedDown < 0.5 ? 'playdough' : 'fabric';
}

// ================================================================================================================================
// 2. SMALL WATER: drops, with real sizes and real rules
// ================================================================================================================================
/** how fast a raindrop of diameter D (mm) falls in still air at sea level, m/s. Atlas, Srivastava & Sekhon 1973's fit to Gunn & Kinzer's
 *  1949 laboratory measurements: v = 9.65 - 10.3 exp(-0.6 D). Good from about 0.6 to 6 mm; below that, Stokes-like small drops (we clamp). */
export function terminal(Dmm) { return Math.max(0.0, Math.min(9.65 - 10.3 * Math.exp(-0.6 * Dmm), 9.2)) || 0.1 + 3.6 * Dmm; }
// What Gunn & Kinzer measured (from memory of the textbook table, Rogers & Yau; NOT re-checked: the search found only the fits): mm -> m/s
export const GUNN_KINZER = [[1.0, 4.03], [2.0, 6.49], [3.0, 8.06], [4.0, 8.83], [5.0, 9.09]];

// THE RAIN DIAL (mm of rain an hour): drizzle 1, steady 5, heavy 25, storm 75 (the usual weather-office bands, from memory)
export const RAIN_MARKS = { drizzle: 1, steady: 5, heavy: 25, storm: 75 };

export function marshallPalmer(R) { const L = 4.1 * Math.pow(R, -0.21); return { N0: 8000, L, N: D => 8000 * Math.exp(-L * D) }; }
/** the rain this spread makes, worked back (mm/h): R = 3.6e6 * (pi/6) * integral of D^3 v(D) N(D) dD  (D in m inside) */
export function rainRateOf(R) { const mp = marshallPalmer(R); let s = 0; const dD = 0.01; for (let D = 0.1; D < 8; D += dD) s += (Math.PI / 6) * (D * 1e-3) ** 3 * terminal(D) * mp.N(D) * dD; return s * 3.6e6; }
function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x297a2d39 >>> 0) / 4294967296); }
/** rain: a stream of drops crossing a horizontal patch `width` (m, times `depth` m deep) for `seconds`, with wind (m/s, sideways).
 *  Each drop: { t (when it crosses the top), x, D (mm), v: [vx, vy] }. Sizes drawn from Marshall-Palmer weighted by how fast each falls. */
export function rain(o = {}) {
  const R = typeof o.rate === 'string' ? RAIN_MARKS[o.rate] : (o.rate ?? 5), mp = marshallPalmer(R), r = rng(o.seed ?? 7), wind = o.wind ?? 0;
  const width = o.width ?? 1, depth = o.depth ?? 0.01, seconds = o.seconds ?? 5, Dmin = o.Dmin ?? 0.3;
  // flux of drops through a horizontal area, per second per m2, per mm: N(D) v(D)
  const Ds = [], cum = []; let tot = 0; for (let D = Dmin; D < 7; D += 0.02) { tot += mp.N(D) * terminal(D) * 0.02; Ds.push(D); cum.push(tot); }
  const n = Math.round(tot * width * depth * seconds), out = [];
  for (let i = 0; i < n; i++) { const u = r() * tot; let k = cum.findIndex(c => c >= u); if (k < 0) k = Ds.length - 1; const D = Ds[k] + r() * 0.02;
    out.push({ t: r() * seconds, x: r() * width, D, v: [wind, -terminal(D)] }); }
  out.sort((a, b) => a.t - b.t); return { R, perSecondPerM2: tot, drops: out };
}
/** how much rain hits a VERTICAL pane each second per m2: drops arrive at the wind's sideways speed, so (R / v_t) * wind (for a typical drop). */
export function onPane(R, wind, Dmm = 2) { return R * wind / terminal(Dmm); }   // mm of water per hour, per unit pane area

/** a sessile drop as a spherical cap: volume (m3) and contact angle (deg) -> base radius a, height h */
export function cap(V, thetaDeg) { const th = thetaDeg * Math.PI / 180, f = Math.PI * (2 - 3 * Math.cos(th) + Math.cos(th) ** 3) / (3 * Math.sin(th) ** 3); const a = Math.cbrt(V / f); return { a, h: a * (1 - Math.cos(th)) / Math.sin(th) }; }
// the pane: advancing / receding contact angles of rain on an ordinary outdoor window. NOT measured: typical values for glass that is not
// perfectly clean (clean glass wets almost flat, under 10 deg; dirty/weathered glass beads). A dial: 'clean' .. 'weathered'.
export const PANE_MARKS = { clean: { adv: 25, rec: 8 }, everyday: { adv: 55, rec: 25 }, weathered: { adv: 80, rec: 45 } };
/** BEAD: will a drop of volume V (m3) on a pane tilted `tilt` deg from flat slide? Furmidge 1962: m g sin(tilt) >= k gamma w (cos rec - cos adv),
 *  w = the drop's width (its base diameter), k = 1 (the common form; later papers argue 24/pi^3 .. pi/2 for round drops: say so). */
export function bead(V, o = {}) {
  const m = water(o.mark ?? 'clean'), P = typeof o.pane === 'string' || !o.pane ? PANE_MARKS[o.pane ?? 'everyday'] : o.pane, tilt = (o.tilt ?? 90) * Math.PI / 180, k = o.k ?? 1;
  const { a } = cap(V, (P.adv + P.rec) / 2), w = 2 * a, pull = m.density * V * g0 * Math.sin(tilt), pin = k * m.tension * w * (Math.cos(P.rec * Math.PI / 180) - Math.cos(P.adv * Math.PI / 180));
  // sliding speed once it goes: the extra pull against the drag at its foot, F = cd * mu * v * w. cd = 2000 is TUNED so a window run is a
  // few cm/s (an everyday sight; NOT measured here, not sourced). What it keeps from the literature (Kim, Lee & Kang 2002): speed grows with the
  // extra pull and falls with viscosity, so a honey drop crawls.
  const speed = pull > pin ? (pull - pin) / ((o.drag ?? 2000) * m.viscosity * w) : 0;
  return { slides: pull > pin, pull, pin, width: w, speed: Math.min(speed, 0.5) };
}
/** the smallest drop that slides on this pane (m3), found by halving */
export function slideVolume(o = {}) { let lo = 1e-12, hi = 1e-5; for (let i = 0; i < 60; i++) { const mid = Math.sqrt(lo * hi); if (bead(mid, o).slides) hi = mid; else lo = mid; } return hi; }
/** DRIP: the drop that lets go of an edge (kg). Tate's law m g = 2 pi r gamma, with Harkins & Brown's correction (~0.6: part of the hanging
 *  drop stays behind). r = the radius of the wetted edge it hangs from (a dropper tip, a sill's drip groove, a roof edge's hanging bead). */
export function drip(r = 0.0015, o = {}) { const m = water(o.mark ?? 'clean'); const kg = 2 * Math.PI * r * m.tension * (o.harkinsBrown ?? 0.6) / g0; const V = kg / m.density; return { kg, V, D: Math.cbrt(6 * V / Math.PI) }; }
/** SPLASH: does a drop of diameter D (m) hitting a surface at speed U (m/s) throw a crown? Mundo, Sommerfeld & Tropea 1995:
 *  K = We * Oh^-0.4 > 57.7 splashes (We = rho U^2 D / gamma, Oh = mu / sqrt(rho gamma D)). Returns K, splashes, and the crown's droplets
 *  (how many and how fast: NOT from the paper: a guess that grows with K, thrown at 20-50% of U, 15-60 deg up; logged). */
export function splashes(D, U, o = {}) {
  const m = water(o.mark ?? 'clean'), We = m.density * U * U * D / m.tension, Oh = m.viscosity / Math.sqrt(m.density * m.tension * D), K = We * Math.pow(Oh, -0.4);
  const r = rng(o.seed ?? 3), n = K > 57.7 ? Math.min(24, Math.round(2 + 3 * Math.log(K / 57.7))) : 0, out = [];
  for (let i = 0; i < n; i++) { const side = r() < 0.5 ? -1 : 1, ang = (15 + 45 * r()) * Math.PI / 180, sp = U * (0.2 + 0.3 * r()), d = D * (0.1 + 0.2 * r()); out.push({ D: d, v: [side * sp * Math.cos(ang), sp * Math.sin(ang)] }); }
  return { We, Oh, K, splashes: K > 57.7, crown: out };
}
