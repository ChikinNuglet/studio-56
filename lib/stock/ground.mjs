

//
// HOW IT WORKS: the same MLS-MPM method as the clay (stock/mpm.mjs) and the water (stock/water.mjs fluid2d; Hu et al. SIGGRAPH 2018),
// in the side camera's plane (2D, a slab `depth` thick for kg). ONE change from the clay per ground: the LAW (how a bit of it gives way).
//   clay  (the control, rule 14): springs, then flows past a fixed yield and keeps its dent (the numbers of mpm.mjs / water.mjs).
//   sand  : gives way by FRICTION (Mohr-Coulomb in the plane; the graphics field's Drucker-Prager sand, Klar et al. SIGGRAPH 2016):
//           the shear it can carry grows with how hard it is pressed, it cannot pull at all. So it piles at its angle of repose.
//   soil  : sand's law + a little cohesion (garden earth holds a cut bank a while; its wetness dial adds the water's grip).
//   mud   : soil + water. Past the plastic limit wet soil loses its friction and is held only by its undrained strength, which falls
//           a hundredfold from the plastic to the liquid limit (Wroth & Wood 1978: 1.7 kPa at the liquid limit). The wetness dial
//           (wet.mjs's 0 dry .. 1 soaked) sets the water. So it slumps (Pashias et al. 1996) and takes deep prints.
//   snow  : a COMPACTION cap: it squashes for good when it is pressed past the strength of its density, and gets stronger as it packs
//           (Abele & Gow 1975, CRREL: settled snow 200-220 kg/m3 reaches 380 at 50 kPa, 410 at 100, 470 at 200, 540 at 500, 620 at 1000).

// GRASS: turf() is copies of one blade (rule 5), each with its own small story; bladeShape() bends a blade by its own weight and the wind
//   (wind.mjs) as a discrete elastica; a print lays blades flat and they get back up.
//
//   import { GROUND, ground, ground2d, foot, turf, bladeShape } from '../stock/ground.mjs';
//   const sim = ground2d({ box: [0, 0, 0.4, 0.15], dx: 0.004, depth: 0.17 });
//   sim.fill([0, 0, 0.4, 0.08], ground('sand'));  sim.fill([0.3, 0, 0.4, 0.08], ground('clay'));   // the clay beside it
//   const f = sim.foot({ at: [0.15, 0.08 + 0.072], mass: 9.1 });  sim.run(0.8);  f.sink   // m

import { darken, wetDial } from './wet.mjs';
import { beaufortSpeed, gustSeries, drag, RHO_AIR } from './wind.mjs';
const g0 = 9.81, DEG = Math.PI / 180;

// ---- THE REAL NUMBERS (rule 13) ----
// SNOW: Abele & Gow 1975 (CRREL Research Report 336), as tabled in CRREL TR-01-16 (table 2): vertical stress (kPa) -> density (kg/m3)
// for natural snow that started at 200-220 kg/m3, at 0 to -3 C. Mean stress there = 0.413 x vertical.
export const ABELE_GOW = [[50, 380], [100, 410], [200, 470], [500, 540], [1000, 620], [2000, 770], [2800, 900]];

const fit = (() => { const P = ABELE_GOW.slice(0, 4), n = P.length; let sx = 0, sy = 0, sxx = 0, sxy = 0;
  for (const [s, r] of P) { const X = Math.log(s * 1e3); sx += X; sy += r; sxx += X * X; sxy += X * r; }
  const b = (n * sxy - sx * sy) / (n * sxx - sx * sx), a = (sy - b * sx) / n; return { a, b }; })();
/** the vertical pressure (Pa) that packs snow to density rho (kg/m3): Abele & Gow's curve; below 380 it is the same line carried down (EXTRAPOLATED) */
export const snowStrength = rho => Math.exp((rho - fit.a) / fit.b);
/** the density (kg/m3) snow is packed to by a vertical pressure p (Pa), never less than it started */
export const snowPackedBy = (p, rho0) => Math.max(rho0, fit.a + fit.b * Math.log(Math.max(p, 1)));
export const SNOW_FIT = fit;

// SOIL + WATER: a typical low-plasticity silty clay soil (CL) as the garden earth: plastic limit 20 %, liquid limit 35 % water by weight
// (ESTIMATE: textbook-typical values, not measured for any one garden), grains 2.65 g/cm3 (quartz, standard).
export const SOIL = { PL: 0.20, LL: 0.35, Gs: 2.65, dryBulk: 1300, phi: 32, cL: 1700, R: 100,
  source: 'Wroth & Wood 1978 (cL = 1.7 kPa at the liquid limit, x100 at the plastic limit; Vardanega & Haigh 2014 question the 100); PL/LL typical CL (estimate); dry topsoil bulk 1.1-1.6 g/cm3 (memory)' };
/** wetness (wet.mjs dial: 0 dry .. 1 soaked, or a mark) -> liquidity index IL = 1.6 x wetness (the bridge: 'wet' 0.5 = IL 0.8 a stiff wet soil, 'soaked' = IL 1.6 a soup) */
export const liquidityOf = w => 1.6 * wetDial(w);
/** undrained strength (Pa) at liquidity index IL: Wroth & Wood: cu = cL R^(1 - IL) */
export const undrained = IL => SOIL.cL * Math.pow(SOIL.R, 1 - IL);
/** water content (by weight) at IL */
export const waterContent = IL => SOIL.PL + IL * (SOIL.LL - SOIL.PL);
/** saturated density (kg/m3) of soil at water content w: rho_w (1 + w) / (w + 1/Gs) */
export const satDensity = w => 1000 * (1 + w) / (w + 1 / SOIL.Gs);

// ---- THE GROUNDS (the dial: a mark, or for soil/mud a wetness) ----
// E (Pa) and nu: how much it springs before it gives way. Like water.mjs's slower sound speed, these are SIM stiffnesses (real sand is
// ~10-50 MPa; we use ~0.35 MPa, the graphics field's sand, Klar et al.): the plastic law carries the truth, the elastic give stays under

export const GROUND = {
  clay:   { law: 'clay', density: 1500, E: 2.7e5, nu: 0.4, yieldStress: 1e4, colour: '#b9a27a', source: 'the control: stock/mpm.mjs numbers (mu 1e5, lambda 9 mu, yield 1e4 Pa), matched to the Army clay drop' },
  sand:   { law: 'sand', density: 1600, E: 3.5e5, nu: 0.3, phi: 34, cohesion: 0, colour: '#d8b977',
            source: 'dry sand angle of repose 34 deg (Wikipedia table; 35 Engineering ToolBox; ~32 Britannica; ~33 Springer); bulk 1600 kg/m3 (memory, 1500-1700 loose dry)' },
  'damp sand': { law: 'sand', density: 1750, E: 3.5e5, nu: 0.3, phi: 40, cohesion: 300, colour: '#b89a5e',
            source: 'damp sand dumps at ~40 deg (Engineering ToolBox), wet sand 45 (Wikipedia table); its cohesion from the water bridges 300 Pa is an ESTIMATE (enough to stand a sandcastle wall a hand high)' },
  soil:   { law: 'sand', density: 1300, E: 3e5, nu: 0.3, phi: 32, cohesion: 800, colour: '#5b4330',
            source: 'garden topsoil: friction 32 deg (typical, memory), cohesion 0.8 kPa (ESTIMATE: a crumbly bank stands a hand high), dry bulk 1300' },
  snow:   { law: 'snow', density: 100, E: 1e5, nu: 0.2, phi: 20, cohesion: 150, colour: '#dfe6ec',
            source: 'fresh snow ~100 kg/m3 (memory; a review gives 10 to 600 for fresh to snowpack); compaction from Abele & Gow 1975 (extrapolated below 380); friction 20 deg and cohesion 150 Pa ESTIMATES' },
  'settled snow': { law: 'snow', density: 210, E: 3e5, nu: 0.2, phi: 25, cohesion: 500, colour: '#d2dbe3',
            source: 'Abele & Gow 1975 natural snow 200-220 kg/m3 (their own start); friction, cohesion ESTIMATES' },
  'packed snow': { law: 'snow', density: 380, E: 1e6, nu: 0.2, phi: 30, cohesion: 3000, colour: '#c3cfd9',
            source: 'Abele & Gow: 380 kg/m3 is settled snow packed at 50 kPa (a trodden path); friction, cohesion ESTIMATES' },
};
// snow sits a little blue-grey in a flat cartoon, never white (NO WHITE LINES: the colour is a fill, the ink stays dark)

/** ground(mark | { soil wetness }): the numbers for one ground. ground('mud', 0.8) = soil at wetness 0.8 (past 0.5 it is mud). */
export function ground(name = 'sand', wet) {
  if (name === 'soil' || name === 'mud') {
    const w = wet ?? (name === 'mud' ? 'soaked' : 'damp'), IL = liquidityOf(w), wc = waterContent(Math.max(IL, 0)), wd = wetDial(w);
    const base = { ...GROUND.soil, colour: darken(GROUND.soil.colour, Math.min(1, wd * 1.4)), wetness: wd, IL };
    if (IL < 0.8) {   // still soil: friction, plus the cohesion of its water (Wroth-Wood strength, capped: damp earth crumbles, it is not clay)
      return { ...base, name: 'soil', density: SOIL.dryBulk * (1 + wc * Math.min(1, wd * 2)), cohesion: GROUND.soil.cohesion + (wd > 0 ? 0.03 * undrained(Math.max(IL, 0)) : 0) };   // dry earth crumbles (0.8 kPa); damp earth holds by its water (3% of Wroth-Wood's cu: ESTIMATE)
    }
    const cu = undrained(IL);   // mud: undrained, no friction, held by cu alone
    return { ...base, name: 'mud', law: 'mud', density: satDensity(wc), E: 2e5, nu: 0.45, cu, eta: 2,   // Bingham plastic viscosity 2 Pa s: ESTIMATE (mud slurries ~0.1-10 Pa s)
      waterContent: wc,
      source: 'Wroth & Wood cu = 1.7 kPa x 100^(1 - IL) at IL = ' + IL.toFixed(2) + '; saturated density from w = ' + (100 * wc).toFixed(0) + '% and Gs 2.65' };
  }
  const m = GROUND[name]; if (!m) throw new Error('ground: no "' + name + '". Grounds: ' + Object.keys(GROUND).join(', ') + ', soil, mud');
  return { name, ...m };
}

// ================================================================================================================================
// ground2d: the grounds, side-on. box [x0,y0,x1,y1]; dx; depth (m, the slab, for kg); floor 'rough' (sticks) | 'slip';
// left/right walls slip (a wall of the room, or a mirror line for a half-heap).
// ================================================================================================================================
export function ground2d(o = {}) {
  const B = o.box || [0, 0, 0.4, 0.15], dx = o.dx ?? 0.004, inv = 1 / dx, depth = o.depth ?? 0.17;
  const nx = Math.round((B[2] - B[0]) * inv) + 1, ny = Math.round((B[3] - B[1]) * inv) + 1, NN = nx * ny, wall = 2, g = o.gravity ?? -g0;
  const floorGrip = o.floor === 'slip' ? 0 : 1;
  const gm = new Float64Array(NN), gv = new Float64Array(2 * NN);
  let N = 0, x = new Float64Array(0), v = new Float64Array(0), C = new Float64Array(0), F = new Float64Array(0), Jp = new Float64Array(0), mat = new Int32Array(0);
  const mats = [], vol = (dx * 0.5) ** 2, feet = [];
  let maxC = 0;
  const sim = { nx, ny, dx, box: B, depth, mats, feet, t: 0, x0: B[0] + wall * dx, x1: B[2] - wall * dx, y0: B[1] + wall * dx, /* where the walls and the floor really are: fill from these */ get N() { return N; }, get x() { return x; }, get v() { return v; }, get mat() { return mat; }, get Jp() { return Jp; },
    /** fill a box [x0,y0,x1,y1] or a polygon [[x,y],...] with a ground (from ground()) */
    fill(shape, m) { let k = mats.indexOf(m); if (k < 0) { k = mats.length; mats.push(prep(m)); }
      const pts = [], h = dx / 2, poly = Array.isArray(shape[0]) ? shape : null, bb = poly ? [Math.min(...poly.map(p => p[0])), Math.min(...poly.map(p => p[1])), Math.max(...poly.map(p => p[0])), Math.max(...poly.map(p => p[1]))] : shape;
      for (let X = bb[0] + h / 2; X < bb[2]; X += h) for (let Y = bb[1] + h / 2; Y < bb[3]; Y += h) if (!poly || inside(poly, X, Y)) pts.push(X, Y);
      const n0 = N, n = pts.length / 2; N += n;
      const grow = (a, kk, Ty = Float64Array) => { const r = new Ty(kk * N); r.set(a); return r; };
      x = grow(x, 2); v = grow(v, 2); C = grow(C, 4); F = grow(F, 4); Jp = grow(Jp, 1); mat = grow(mat, 1, Int32Array); x.set(pts, 2 * n0);
      for (let p = n0; p < N; p++) { F[4 * p] = F[4 * p + 3] = 1; Jp[p] = 1; mat[p] = k; }
      maxC = Math.max(maxC, mats[k].c); return n; },

    foot(f = {}) { const ft = { flat: !!f.flat, a: f.a ?? 0.1226, b: f.b ?? 0.072, mass: f.mass ?? 9.1, c: Float64Array.from(f.at), v: 0, ramp: f.ramp ?? 0.25, damp: f.damp ?? 8, J: 0, y0: f.at[1] - (f.b ?? 0.072),
      get sink() { return (ft.touch ?? ft.y0) - (ft.c[1] - ft.b); }, /* from where it first met the ground, not where it was hung */ lift(h) { ft.lifted = h; } }; feet.push(ft); return ft; },
    safeDt() { return 0.3 * dx / (maxC + (o.vmax ?? 2)); },
    step(dt) { stepOnce(dt); sim.t += dt; },
    run(sec, dt = sim.safeDt(), each) { const n = Math.ceil(sec / dt); for (let i = 0; i < n; i++) { stepOnce(dt); sim.t += dt; if (each) each(sim, i); } },
    /** the top of the ground over x (m), sampled every `step`, for the points of material k (or all) */
    surface(step = dx, k = -1) { const n = Math.ceil((B[2] - B[0]) / step), top = new Float64Array(n).fill(NaN);
      for (let p = 0; p < N; p++) { if (k >= 0 && mat[p] !== k) continue; const i = Math.floor((x[2 * p] - B[0]) / step); if (i >= 0 && i < n && !(top[i] >= x[2 * p + 1])) top[i] = x[2 * p + 1]; }
      return Array.from(top, (y, i) => ({ x: B[0] + (i + 0.5) * step, y })); },
    /** the PACKED density of material k in box b (kg/m3): what stays when the load comes off (its start density / the plastic squash) */
    packedIn(b, k = 0) { let n = 0, s = 0; for (let p = 0; p < N; p++) if (mat[p] === k && x[2 * p] > b[0] && x[2 * p] < b[2] && x[2 * p + 1] > b[1] && x[2 * p + 1] < b[3]) { n++; s += 1 / Jp[p]; } return n ? mats[k].rho * s / n : NaN; },
    /** density now of the points of material k inside the box [x0,y0,x1,y1] (kg/m3): their kg over the area they fill now */
    densityIn(b, k = 0) { let n = 0, J = 0; for (let p = 0; p < N; p++) if (mat[p] === k && x[2 * p] > b[0] && x[2 * p] < b[2] && x[2 * p + 1] > b[1] && x[2 * p + 1] < b[3]) { n++; const f = F.subarray(4 * p, 4 * p + 4); J += (f[0] * f[3] - f[1] * f[2]) * Jp[p]; }
      return n ? mats[k].rho * n / J : NaN; },
  };
  function prep(m) { const E = m.E, nu = m.nu, mu = E / (2 * (1 + nu)), la = E * nu / ((1 + nu) * (1 - 2 * nu));
    // phi is the REAL angle a slope of it stands at (its friction on a plane). The law caps the biggest shear at p sin(phi_law); on a sliding
    // layer (simple shear) that is the friction on the slope itself, so a heap stops at atan(sin phi_law): we set sin(phi_law) = tan(phi).
    // (Found the hard way, Nov 21: with sin(phi_law) = sin(34) every heap stopped near 24-25 deg.)
    const law = m.law, sp = Math.min(0.95, Math.tan((m.phi ?? 0) * DEG)), cp = Math.sqrt(1 - sp * sp);
    return { ...m, law, rho: m.density, mu, la, c: Math.sqrt((la + 2 * mu) / m.density), sp, cp, coh: m.cohesion ?? 0, ty: m.yieldStress ?? 1e4, cu: m.cu ?? 0, rho0: m.density }; }
  function inside(P, X, Y) { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, yi] = P[i], [xj, yj] = P[j];
    if ((yi > Y) !== (yj > Y) && X < (xj - xi) * (Y - yi) / (yj - yi) + xi) c = !c; } return c; }

  const w = new Float64Array(6), base = new Int32Array(2), fx = new Float64Array(2), A = new Float64Array(4);
  function stepOnce(dt) {
    gm.fill(0); gv.fill(0);
    const k4 = 4 * inv * inv;
    for (let p = 0; p < N; p++) {
      const M = mats[mat[p]], f = F.subarray(4 * p, 4 * p + 4), c = C.subarray(4 * p, 4 * p + 4), pm = vol * M.rho;
      // F = U diag(s) V^T (2x2, the water.mjs clay's polar split)
      const E = (f[0] + f[3]) / 2, Fq = (f[0] - f[3]) / 2, Gq = (f[2] + f[1]) / 2, H = (f[2] - f[1]) / 2;
      const Q = Math.hypot(E, H), R = Math.hypot(Fq, Gq), a1 = Math.atan2(Gq, Fq), a2 = Math.atan2(H, E);
      const th = (a2 - a1) / 2, ph = (a2 + a1) / 2, uc = Math.cos(ph), us = Math.sin(ph), vc = Math.cos(th), vs = Math.sin(th);
      let e0 = Math.log(Math.max(Q + R, 1e-6)), e1 = Math.log(Math.max(Q - R, 1e-6)); const e0i = e0, e1i = e1;
      const mu = M.mu, la = M.la, KK = mu + la;            // 2D: mean stress = (mu + lambda) (e0 + e1)
      let tr = e0 + e1, d = (e0 - e1) / 2;                 // volume part and twist part of the Hencky strain
      if (M.law === 'clay') {                              // the control: von Mises on the twist (as water.mjs: ||dev e|| <= yield / 2 mu)
        const yn = M.ty / (2 * mu), dn = Math.SQRT2 * Math.abs(d); if (dn > yn) d *= yn / dn;
      } else if (M.law === 'mud') {                        // Tresca: the biggest shear |s1 - s2| / 2 = 2 mu |d| <= cu; no friction
        const lim = M.cu / (2 * mu); if (Math.abs(d) > lim) d = Math.sign(d) * lim;
      } else {                                             // sand, soil, snow: Mohr-Coulomb in the plane: tau <= -p sin(phi) + c cos(phi)
        if (M.law === 'snow') {                            // compaction first: pressed past the strength of its density, it packs for good
          // the cap is on the BIGGEST squeeze (what Abele & Gow measured: the vertical stress of a plate): sigma = KK tr -+ 2 mu |d|
          const pc = snowStrength(M.rho0 / Jp[p]), s1 = -KK * tr + 2 * mu * Math.abs(d);
          if (s1 > pc) { const trNew = (2 * mu * Math.abs(d) - pc) / KK; if (trNew > tr) { Jp[p] *= Math.exp(tr - trNew); tr = trNew; } }
        }
        const pmean = KK * tr, coh = M.law === 'snow' ? M.coh * Math.pow(M.rho0 / Jp[p] / M.rho0, 2) : M.coh;   // packed snow holds harder (the square: ESTIMATE)
        const tens = M.sp > 1e-6 ? coh * M.cp / M.sp : coh;                         // the most it can be pulled (the cone's tip)
        if (pmean >= tens) { tr = tens / KK; d = 0; }                               // pulled apart: no grip at all (sand cannot hold tension)
        else { const lim = (-pmean * M.sp + coh * M.cp) / (2 * mu); if (Math.abs(d) > lim) d = Math.sign(d) * lim; }
      }
      e0 = tr / 2 + d; e1 = tr / 2 - d;
      if (e0 !== e0i || e1 !== e1i) { const S0 = Math.exp(e0), S1 = Math.exp(e1);
        const u00 = uc, u01 = -us, u10 = us, u11 = uc, v00 = vc, v01 = vs, v10 = -vs, v11 = vc;
        f[0] = u00 * S0 * v00 + u01 * S1 * v01; f[1] = u00 * S0 * v10 + u01 * S1 * v11; f[2] = u10 * S0 * v00 + u11 * S1 * v01; f[3] = u10 * S0 * v10 + u11 * S1 * v11; }
      const q0 = 2 * mu * e0 + la * (e0 + e1), q1 = 2 * mu * e1 + la * (e0 + e1);
      let t00 = uc * uc * q0 + us * us * q1, t11 = us * us * q0 + uc * uc * q1, t01 = uc * us * (q0 - q1);
      if (Jp[p] !== 1) { const jp = Jp[p]; t00 *= jp; t11 *= jp; t01 *= jp; }   // packed snow: its points fill less room now (V = V0 Jp), so they push with V0 Jp sigma (found Nov 21: without it snow held 1/Jp too much)
      if (M.eta) { t00 += 2 * M.eta * c[0]; t11 += 2 * M.eta * c[3]; t01 += M.eta * (c[1] + c[2]); }   // mud is thick: Bingham's plastic viscosity on top of its yield (as water.mjs's viscosity)
      const a00 = -dt * vol * k4 * t00 + pm * c[0], a01 = -dt * vol * k4 * t01 + pm * c[1], a10 = -dt * vol * k4 * t01 + pm * c[2], a11 = -dt * vol * k4 * t11 + pm * c[3];
      for (let dd = 0; dd < 2; dd++) { const gx = (x[2 * p + dd] - B[dd]) * inv; base[dd] = Math.floor(gx - 0.5); fx[dd] = gx - base[dd];
        w[3 * dd] = 0.5 * (1.5 - fx[dd]) ** 2; w[3 * dd + 1] = 0.75 - (fx[dd] - 1) ** 2; w[3 * dd + 2] = 0.5 * (fx[dd] - 0.5) ** 2; }
      const vx = v[2 * p], vy = v[2 * p + 1];
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { const I = base[0] + i, Jn = base[1] + j; if (I < 0 || Jn < 0 || I >= nx || Jn >= ny) continue;
        const wt = w[i] * w[3 + j], ex = (i - fx[0]) * dx, ey = (j - fx[1]) * dx, n = I + nx * Jn;
        gv[2 * n] += wt * (pm * vx + a00 * ex + a01 * ey); gv[2 * n + 1] += wt * (pm * vy + a10 * ex + a11 * ey); gm[n] += wt * pm; } }

    for (const ft of feet) ft.J = 0;
    const gk = o.gRamp ? Math.min(1, sim.t / o.gRamp) : 1;   // gRamp (s): let gravity in slowly = a slump-test mould lifted slowly (no splash: the quasi-static answer)
    for (let Jn = 0; Jn < ny; Jn++) for (let I = 0; I < nx; I++) { const n = I + nx * Jn, m = gm[n]; if (m <= 0) continue;
      let ux = gv[2 * n] / m, uy = gv[2 * n + 1] / m + dt * g * gk;
      if (I < wall && ux < 0) ux = 0; if (I >= nx - wall && ux > 0) ux = 0; if (Jn >= ny - wall && uy > 0) uy = 0;
      if (Jn < wall) { if (uy < 0) uy = 0; ux *= 1 - floorGrip; }
      for (const ft of feet) { if (ft.lifted) continue; const px = B[0] + I * dx - ft.c[0], py = B[1] + Jn * dx - ft.c[1], q = ft.flat ? Math.max(Math.abs(px) / ft.a, Math.abs(py) / ft.b) : (px / ft.a) ** 2 + (py / ft.b) ** 2;
        if (q < 1) { let nX = ft.flat ? 0 : px / (ft.a * ft.a), nY = ft.flat ? -1 : py / (ft.b * ft.b); const L = Math.hypot(nX, nY) || 1; nX /= L; nY /= L;
          const rel = ux * nX + (uy - ft.v) * nY;
          if (rel < 0) { const dux = -ux, duy = ft.v - uy; ux = 0; uy = ft.v; ft.J -= m * duy; } } }
      gv[2 * n] = ux; gv[2 * n + 1] = uy; }
    for (const ft of feet) { if (ft.lifted) continue; const Md = ft.mass / depth, load = Math.min(1, sim.t / ft.ramp);   // kg per metre of slab
      if (ft.touch === undefined && ft.J > 0) ft.touch = ft.c[1] - ft.b;
      ft.v += ft.J / Md + dt * g * load; ft.v *= Math.exp(-ft.damp * dt * (1 - Math.min(1, sim.t / (ft.ramp * 3)) * 0.5)); ft.c[1] += dt * ft.v;
      const fl = B[1] + wall * dx + ft.b; if (ft.c[1] < fl) { ft.c[1] = fl; ft.v = Math.max(0, ft.v); } }
    // grid -> points
    for (let p = 0; p < N; p++) {
      for (let dd = 0; dd < 2; dd++) { const gx = (x[2 * p + dd] - B[dd]) * inv; base[dd] = Math.floor(gx - 0.5); fx[dd] = gx - base[dd];
        w[3 * dd] = 0.5 * (1.5 - fx[dd]) ** 2; w[3 * dd + 1] = 0.75 - (fx[dd] - 1) ** 2; w[3 * dd + 2] = 0.5 * (fx[dd] - 0.5) ** 2; }
      let vx = 0, vy = 0; const c = C.subarray(4 * p, 4 * p + 4); c.fill(0);
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { const I = base[0] + i, Jn = base[1] + j; if (I < 0 || Jn < 0 || I >= nx || Jn >= ny) continue;
        const wt = w[i] * w[3 + j], n = I + nx * Jn, ux = gv[2 * n], uy = gv[2 * n + 1], ex = (i - fx[0]) * dx, ey = (j - fx[1]) * dx;
        vx += wt * ux; vy += wt * uy; c[0] += k4 * wt * ux * ex; c[1] += k4 * wt * ux * ey; c[2] += k4 * wt * uy * ex; c[3] += k4 * wt * uy * ey; }
      v[2 * p] = vx; v[2 * p + 1] = vy; x[2 * p] += dt * vx; x[2 * p + 1] += dt * vy;
      const lo = wall * dx * 0.5; x[2 * p] = Math.min(Math.max(x[2 * p], B[0] + lo), B[2] - lo); x[2 * p + 1] = Math.min(Math.max(x[2 * p + 1], B[1] + lo), B[3] - lo);
      const f = F.subarray(4 * p, 4 * p + 4), b00 = 1 + dt * c[0], b01 = dt * c[1], b10 = dt * c[2], b11 = 1 + dt * c[3];
      A[0] = b00 * f[0] + b01 * f[2]; A[1] = b00 * f[1] + b01 * f[3]; A[2] = b10 * f[0] + b11 * f[2]; A[3] = b10 * f[1] + b11 * f[3]; f.set(A); } }
  return sim;
}

// ---- THE SUMS a print is checked against (soil mechanics, plane strain, a strip as long as the slab is deep) ----

export const chord = (d, a = 0.1226, b = 0.072) => d >= b ? 2 * a : 2 * a * Math.sqrt(Math.max(0, 1 - ((b - d) / b) ** 2));
/** Terzaghi-Vesic bearing factors for friction angle phi (deg) */
export function bearingFactors(phi) { const t = Math.tan(phi * DEG), Nq = Math.exp(Math.PI * t) * Math.tan((45 + phi / 2) * DEG) ** 2, Nc = phi > 0 ? (Nq - 1) / t : Math.PI + 2; return { Nq, Nc, Ng: 2 * (Nq + 1) * t }; }
/** how deep a rounded foot of `kg` sinks until the ground can carry it: q(chord) = c Nc + gamma d Nq + 0.5 gamma w Ng. Returns d (m). */
export function bearingSink(m, kg = 9.1, depth = 0.17, o = {}) {
  const phi = o.phi ?? (m.law === 'mud' ? 0 : m.phi), c = m.law === 'mud' ? m.cu : (m.cohesion ?? 0), gam = m.density * g0, { Nq, Nc, Ng } = bearingFactors(phi), W = kg * g0;
  for (let d = 1e-5; d < 0.3; d *= 1.01) { const wd = chord(d, o.a, o.b), q = W / (wd * depth), qu = c * Nc + gam * d * Nq + 0.5 * gam * wd * Ng; if (qu >= q) return d; }
  return Infinity; }
/** snow: the 1D sum. A layer H of density rho0 pressed by q packs to snowPackedBy(q): it sinks H (1 - rho0 / rho). The foot's own chord sets q. */
export function snowSink(rho0, H, kg = 9.1, depth = 0.17, o = {}) { const W = kg * g0;
  for (let d = 1e-5; d < H; d *= 1.01) { const q = W / (chord(d, o.a, o.b) * depth), rho = snowPackedBy(q, rho0); if (H * (1 - rho0 / rho) <= d) return d; } return H; }
/** Pashias et al. 1996: how far a block (cylinder; here a plane-strain slab, the same sum) of height H slumps, as a fraction of H */
export function pashiasSlump(tauY, rho, H) { const t = tauY / (rho * g0 * H); return 2 * t >= 1 ? 0 : 1 - 2 * t * (1 - Math.log(2 * t)); }

// ================================================================================================================================
// GRASS: copies of one blade, each with its own story (rule 5). Bent by weight and wind as a discrete elastica.
// Blade (Kentucky bluegrass): 2-4 mm wide (NC State Extension), lawn mown 50-75 mm (K-State MF2262). Leaf thickness 0.3 mm, tissue
// E 300 MPa, 900 kg/m3, ~2 shoots per cm2 (ESTIMATES from memory; logged). Drag Cd 1.2 on the blade's face (a strip across the wind).
// The wind near a lawn: the log law with z0 = 0.01 m for mown grass (memory), from wind.mjs's Beaufort speed at 10 m.
// ================================================================================================================================
export const BLADE = { width: 0.003, thick: 0.0003, E: 3e8, rho: 900, Cd: 1.2, z0: 0.01, mown: 0.06, perCm2: 2,
  source: 'width 2-4 mm NC State Extension (Kentucky bluegrass); mown 50-75 mm K-State MF2262; thickness, E, density, shoot count, z0: ESTIMATES (memory)' };
/** the wind (m/s) at height z over a mown lawn when the dial is Beaufort B: log law from the 10 m speed */
export const lawnWind = (B, z) => beaufortSpeed(B) * Math.log(Math.max(z, 0.011) / BLADE.z0) / Math.log(10 / BLADE.z0);
/**
 * bladeShape(L, o): the bent blade as points [[x, y], ...] from its root (n segments). o: U (wind m/s, +x), lean (rad, its own tilt from growth),
 * trod (0..1: pressed flat by a foot), w, t (thickness), E. Gravity + drag on each segment's face; moments balanced root to tip, iterated.
 */
export function bladeShape(L, o = {}) {
  const n = o.n ?? 8, ds = L / n, wd = o.w ?? BLADE.width, tk = o.t ?? BLADE.thick, EI = (o.E ?? BLADE.E) * wd * tk ** 3 / 12, W = BLADE.rho * wd * tk * ds * g0, U = o.U ?? 0;
  const th0 = (o.lean ?? 0) + (o.trod ?? 0) * 1.45 * Math.sign((o.lean ?? 0) || 1);   // trodden: its root laid ~83 deg over the way it already leant
  const th = new Float64Array(n).fill(th0), pts = Array.from({ length: n + 1 }, () => [0, 0]);   // th: each segment's angle from upright (+ = toward +x)
  const lay = () => { for (let i = 0; i < n; i++) { pts[i + 1][0] = pts[i][0] + ds * Math.sin(th[i]); pts[i + 1][1] = pts[i][1] + ds * Math.cos(th[i]); } };
  for (let it = 0; it < 80; it++) { lay();
    let prev = th0;
    for (let i = 0; i < n; i++) { const [jx, jy] = pts[i]; let M = 0;                   // the moment at joint i from everything above it
      for (let k = i; k < n; k++) { const rx = (pts[k][0] + pts[k + 1][0]) / 2 - jx, ry = (pts[k][1] + pts[k + 1][1]) / 2 - jy, Fn = drag(BLADE.Cd, wd * ds, U * Math.cos(th[k]));
        M += rx * W + Fn * (ry * Math.cos(th[k]) + rx * Math.sin(th[k])); }              // weight (0, -W); drag on its face along (cos, -sin)
      const tgt = Math.max(-1.56, Math.min(1.56, prev + M * ds / EI)); th[i] = 0.6 * th[i] + 0.4 * tgt; prev = th[i]; } }
  lay(); return pts.map(p => [p[0], p[1]]);
}

function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x297a2d39 >>> 0) / 4294967296); }
/**
 * turf(o): a strip of lawn seen from the side. o: from, to (x, m), deep (m of lawn toward the camera that is drawn; default 0.02: only what
 * the side camera sees), seed, mown (m), stories: { edge: [x0, x1] long uncut grass by a wall, dry: [x0, x1] a dry patch, clover: [x0, x1],
 * takes to stand back up; ESTIMATE 1800 s). Returns { blades, at(t, B) } where at() gives every blade's points at time t in wind B.
 * Each copy carries its story in `story` (words) so the next reader knows why it differs.
 */
export function turf(o = {}) {
  const r = rng(o.seed ?? 11), from = o.from ?? 0, to = o.to ?? 1, deep = o.deep ?? 0.02, mown = o.mown ?? BLADE.mown, st = o.stories || {};
  const count = Math.round((to - from) * deep * 1e4 * (o.perCm2 ?? BLADE.perCm2)), blades = [];
  const inR = (x, R) => R && x >= R[0] && x <= R[1];
  for (let i = 0; i < count; i++) {
    const x = from + r() * (to - from), z = r() * deep, story = [];
    let h = mown * (0.85 + 0.3 * r()), wd = BLADE.width * (0.7 + 0.6 * r()), lean = (r() - 0.5) * 0.35, col = ['#5e8f3a', '#679a3f', '#557f34', '#6fa346'][Math.floor(r() * 4)];
    story.push('mown with the rest, grew back ' + ((h - mown * 0.85) * 1000).toFixed(0) + ' mm since');
    if (inR(x, st.edge)) { h *= 1.8 + 0.6 * r(); lean += 0.25 * (r() - 0.3); story.push('by the wall, the mower never reached it'); }
    if (inR(x, st.dry)) { h *= 0.6; col = ['#9a8f4a', '#a89a55', '#8a8a45'][Math.floor(r() * 3)]; story.push('a dry patch: browned, shorter'); }
    let kind = 'blade';
    if (inR(x, st.clover) && r() < 0.35) { kind = 'clover'; h *= 0.55; col = '#4f8a3c'; story.push('a clover crept in'); }
    if (kind === 'blade' && r() < (st.seeds ?? 0.03)) { kind = 'seedhead'; h *= 1.6; col = '#8c9150'; story.push('missed a mowing: went to seed'); }
    blades.push({ x, z, h, w: wd, lean, colour: col, kind, story, gust: r() * 1000, trodAt: null });
  }
  for (const pr of (o.prints || [])) for (const b of blades) if (Math.abs(b.x - pr.x) < pr.w / 2) { b.trodAt = pr.t ?? 0; b.story.push('someone stood here'); }
  const recover = o.recover ?? 1800;
  return { blades, count, deep,
    at(t, B = 0) { const U10 = beaufortSpeed(B), gs = U10 > 0 ? gustSeries(U10, 2, 'open', o.seed ?? 11) : null;
      return blades.map(b => { const z = b.h * 0.7, gu = gs ? 1 + 0.25 * gs(t - b.x / Math.max(1, lawnWind(B, 2))) : 1;   // gusts travel downwind (frozen turbulence); intensity 1/ln(2/0.05) ~ 0.27 at 2 m
        const trod = b.trodAt != null && t >= b.trodAt ? Math.exp(-(t - b.trodAt) / recover) : 0;
        return { b, pts: bladeShape(b.kind === 'clover' ? b.h * 0.6 : b.h, { U: lawnWind(B, z) * gu, lean: b.lean, w: b.kind === 'clover' ? 0.008 : b.w, trod: trod }) }; }); } };
}
