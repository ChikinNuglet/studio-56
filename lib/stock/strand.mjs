// strand.mjs: HAIR AND FUR FROM A SLIDE (team The Microtome, Nov 25 2026). GENERIC (reuse anywhere: hair, fur, whiskers, wool, any fibre).

// layers inside ... Then pull that traced slice along into a tube to make the strand. The slide is the blueprint, not a picture to copy."

//
// THE IDEA IN ONE LINE: slice in (outline + layer rings, each a material) -> the strand's mass per metre and bending stiffness EI out
// (integrated over the traced section, hollow medulla and all) -> the studio engine hangs it, the wind pushes it. Nothing is a look dial.
//
//   import { SLIDES, slice, section, strand, lock, tube } from '<stock>/strand.mjs';
//   const S = slice(SLIDES.human);                 // the traced slice: { rings: [{ name, poly: [[x,y]..] (metres), E, rho }], ... }
//   const P = section(S);                          // { A, mu (kg/m), EImin, EImax, EIiso, l (gravity bending length, m), share }
//   const h = strand(world, S, { root: [0,1.6,0], dir: [1,0,0], L: 0.1, n: 40 });   // a strand in a s56phys World (gravity -9.81!)
//   h.windOn(W)                                     // real cylinder drag from a wind.mjs windOn() W (per node, normal to the strand)
//   h.points()                                      // the centreline now, [[x,y,z]..]
//   tube(S, h.points(), { every: 1 })              // the slice swept along the centreline -> { positions, index } (one ring per node)
//
// THE BEND (the one new piece; the engine file is NOT changed): an XPBD bending group added to the strand's own body. For each inner node
// the discrete curvature vector d = x[i-1] - 2 x[i] + x[i+1] (|d| ~ s theta) is held at 0 with compliance s^3 / EI: that is the bending
// energy EI theta^2 / (2 s) per node (Euler-Bernoulli, discrete). The substeps are chosen so the solver's own softness (sdt^2 sum w) stays
// under 1% of that compliance. Checked against beam theory and the exact elastica (hair-slice/strand-test.mjs).
// NOT IN IT (gaps, logged): twist and the ellipse's preferred bending axis (it bends with ONE EI: EImin by default, labelled), rest curl

import { DistanceGroup } from '../physics/src/constraints/distance.mjs';
import { RHO_AIR } from './wind.mjs';

export const MU_AIR = 1.81e-5;   // Pa s, air at 20 C (RECALLED, standard)
const um = 1e-6;

// ---- THE SLIDES (measured numbers; status of each in hair-slice/SOURCES.md) ----
// d = mean diameter, ell = minor/major, cuticle = layers x 0.5 um, medulla = its diameter / the hair's, fill = keratin share inside it.
export const SLIDES = {
  human: { name: 'human scalp hair', d: 79 * um, ell: 0.80, layers: 7, scale: 0.5 * um, medulla: 0.10, fill: 0.5,
    cortex: { E: 3.8e9, rho: 1300 }, cuticle: { E: 5.0e9, rho: 1300 }, note: 'round-oval, 7 scales, thin broken medulla' },
  deer: { name: 'deer guard hair', d: 200 * um, ell: 0.85, layers: 1, scale: 0.5 * um, medulla: 0.80, fill: 0.15,
    cortex: { E: 3.8e9, rho: 1300 }, cuticle: { E: 5.0e9, rho: 1300 }, note: 'thick, one thin scale layer, a big hollow lattice medulla' },
  wool: { name: 'merino wool (underfur-like)', d: 20 * um, ell: 0.95, layers: 1, scale: 0.5 * um, medulla: 0, fill: 0,
    cortex: { E: 2.5e9, rho: 1320 }, cuticle: { E: 2.5e9, rho: 1320 }, note: 'thin, round, one scale, no medulla' },

  // the studio research notes (not shipped) P6 (d 110 um chosen in 80-150; ell, layers, fill GUESS; medulla 'wide' recalled -> 0.6)
  bearGuard: { name: 'brown bear guard hair', d: 110 * um, ell: 0.85, layers: 1, scale: 0.5 * um, medulla: 0.60, fill: 0.30,
    cortex: { E: 3.8e9, rho: 1300 }, cuticle: { E: 5.0e9, rho: 1300 }, melanin: 0.02, melaninTip: 0.005,
    note: 'thick, wide continuous medulla, 8-12 cm (to ~15 on the hump), tips paler; melanin = volume fraction GUESS (SPECS-materials 4)' },
  bearUnderfur: { name: 'brown bear underfur', d: 20 * um, ell: 0.95, layers: 1, scale: 0.5 * um, medulla: 0, fill: 0,
    cortex: { E: 3.8e9, rho: 1300 }, cuticle: { E: 5.0e9, rho: 1300 }, melanin: 0.015,
    note: 'fine, wavy (curl not in strand.mjs yet: gap), 2-5 cm, no medulla' },
};

const ellipse = (a, b, k = 96) => Array.from({ length: k }, (_, i) => { const t = 2 * Math.PI * i / k; return [a * Math.cos(t), b * Math.sin(t)]; });

/** THE TRACE: measured numbers -> nested rings (outer first). Each ring = the area inside its poly minus the next ring's poly.
 *  A slide traced from a real image would hand the same thing in: { rings: [{ name, poly, E, rho }] } (outline, cuticle-inner, medulla). */
export function slice(m) {
  if (m.rings) return m;   // already traced
  const a = m.d / (2 * Math.sqrt(m.ell)), b = a * m.ell;          // area-equivalent diameter d: pi a b = pi d^2 / 4
  const c = m.layers * m.scale, rings = [];
  rings.push({ name: 'cuticle', poly: ellipse(a, b), E: m.cuticle.E, rho: m.cuticle.rho });
  rings.push({ name: 'cortex', poly: ellipse(a - c, b - c), E: m.cortex.E, rho: m.cortex.rho });
  if (m.medulla > 0) { const ma = m.medulla * a, mb = m.medulla * b;   // medulla: porous keratin lattice, air between
    rings.push({ name: 'medulla', poly: ellipse(Math.min(ma, a - c), Math.min(mb, b - c)), E: m.cortex.E * m.fill, rho: m.cortex.rho * m.fill + RHO_AIR * (1 - m.fill) }); }
  return { name: m.name, from: m, rings };
}

// polygon integrals (Green's theorem): area, first moments, second moments about the origin
function polyInt(P) {
  let A = 0, Sx = 0, Sy = 0, Ixx = 0, Iyy = 0, Ixy = 0;
  for (let i = 0; i < P.length; i++) { const [x0, y0] = P[i], [x1, y1] = P[(i + 1) % P.length], c = x0 * y1 - x1 * y0;
    A += c; Sx += (x0 + x1) * c; Sy += (y0 + y1) * c; Iyy += (x0 * x0 + x0 * x1 + x1 * x1) * c; Ixx += (y0 * y0 + y0 * y1 + y1 * y1) * c;
    Ixy += (x0 * y1 + 2 * x0 * y0 + 2 * x1 * y1 + x1 * y0) * c; }
  return { A: A / 2, Sx: Sx / 6, Sy: Sy / 6, Ixx: Ixx / 12, Iyy: Iyy / 12, Ixy: Ixy / 24 };
}

/** THE SECTION: rings -> what the strand is. Modulus-weighted centroid, principal EI (min, max), mass per metre, each layer's share of EI. */
export function section(S, g = 9.81) {
  const R = S.rings, parts = R.map((r, i) => { const o = polyInt(r.poly), n = R[i + 1] ? polyInt(R[i + 1].poly) : { A: 0, Sx: 0, Sy: 0, Ixx: 0, Iyy: 0, Ixy: 0 };
    const q = {}; for (const k in o) q[k] = o[k] - n[k]; return { name: r.name, E: r.E, rho: r.rho, ...q }; });
  let EA = 0, ESx = 0, ESy = 0, mu = 0, A = 0;
  for (const p of parts) { EA += p.E * p.A; ESx += p.E * p.Sx; ESy += p.E * p.Sy; mu += p.rho * p.A; A += p.A; }
  const cx = ESx / EA, cy = ESy / EA; let Exx = 0, Eyy = 0, Exy = 0;
  for (const p of parts) { // parallel axis to the modulus-weighted centroid
    p.EIxx = p.E * (p.Ixx - 2 * cy * p.Sy + cy * cy * p.A); p.EIyy = p.E * (p.Iyy - 2 * cx * p.Sx + cx * cx * p.A);
    p.EIxy = p.E * (p.Ixy - cx * p.Sy - cy * p.Sx + cx * cy * p.A); Exx += p.EIxx; Eyy += p.EIyy; Exy += p.EIxy; }
  const mid = (Exx + Eyy) / 2, rad = Math.hypot((Exx - Eyy) / 2, Exy), EImin = mid - rad, EImax = mid + rad;
  const share = {}; for (const p of parts) share[p.name] = +((p.EIxx + p.EIyy) / (Exx + Eyy)).toFixed(3);
  const solidMu = parts.reduce((s, p) => s + p.A, 0) * R[0].rho;
  return { name: S.name, A, mu, solidMu, EA, EImin, EImax, EIiso: Math.sqrt(EImin * EImax), centroid: [cx, cy], share,
    l: Math.cbrt(EImin / (mu * g)), lMax: Math.cbrt(EImax / (mu * g)), rings: parts.map(p => ({ name: p.name, A: p.A, E: p.E, rho: p.rho })) };
}

/** cylinder drag coefficient across the flow by Reynolds number (White's correlation, RECALLED; held at Re = 1 below that) */
export const cdCylinder = Re => 1 + 10 * Math.pow(Math.max(1, Re), -2 / 3);

// XPBD bending: d = x0 - 2 x1 + x2 -> 0, compliance alpha per node (s^3 / EI)
class BendGroup {
  constructor(p0, n, alpha) { this.type = 'bend'; this.name = 'bend'; this.p0 = p0; this.n = n; this.alpha = alpha; }
  solve(W, sub) {
    const x = W.x, w = W.w, a = this.alpha * W.invSdt2, p0 = this.p0, back = (sub & 1) === 1;
    for (let r = 1; r < this.n - 1; r++) { const i = back ? this.n - 1 - r : r;
      const i0 = p0 + i - 1, i1 = p0 + i, i2 = p0 + i + 1, w0 = w[i0], w1 = w[i1], w2 = w[i2], den = w0 + 4 * w1 + w2 + a;
      if (w0 + w1 + w2 === 0) continue;
      const A = 3 * i0, B = 3 * i1, C = 3 * i2;
      for (let c = 0; c < 3; c++) { const d = x[A + c] - 2 * x[B + c] + x[C + c], l = -d / den;
        x[A + c] += w0 * l; x[B + c] -= 2 * w1 * l; x[C + c] += w2 * l; }
    }
  }
}
// air drag per node (applied inside the substep as a velocity change, before the constraints): cylinder cross-flow, normal component only
class AirGroup {
  constructor(h) { this.type = 'air'; this.name = 'air'; this.h = h; }
  solve(W, sub) { const h = this.h; if (!h.air) return; const x = W.x, p = W.p, w = W.w, sdt = W.sdt, n = h.n, p0 = h.p0, d = h.d, s = h.s;
    const t = (W.k + (sub + 0.5) / h.body.substeps) / W.rate, U = h._U;
    for (let i = 0; i < n; i++) { const id = p0 + i; if (w[id] === 0) continue; const o = 3 * id;
      const ia = 3 * (p0 + Math.max(0, i - 1)), ib = 3 * (p0 + Math.min(n - 1, i + 1));
      let tx = x[ib] - x[ia], ty = x[ib + 1] - x[ia + 1], tz = x[ib + 2] - x[ia + 2]; const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
      h.air(t, x[o], x[o + 1], x[o + 2], U);
      let ux = U[0] - (x[o] - p[o]) / sdt, uy = U[1] - (x[o + 1] - p[o + 1]) / sdt, uz = U[2] - (x[o + 2] - p[o + 2]) / sdt;   // air minus the predicted speed
      const ut = ux * tx + uy * ty + uz * tz; ux -= ut * tx; uy -= ut * ty; uz -= ut * tz;
      const un = Math.hypot(ux, uy, uz); if (un === 0) continue;
      const Re = RHO_AIR * un * d / MU_AIR, len = (i === 0 || i === n - 1) ? s / 2 : s;
      const F = 0.5 * RHO_AIR * cdCylinder(Re) * d * len * un;   // times u_n (vector) below
      let k = F * w[id] * sdt * sdt; if (k > 0.5 * sdt) k = 0.5 * sdt;   // never overshoot the air speed in one substep
      x[o] += k * ux; x[o + 1] += k * uy; x[o + 2] += k * uz; } }
}

/**
 * A strand in a s56phys World. o: root [x,y,z], dir (root tangent, unit), L (m), n (segments, 40), bend ('min' | 'iso' | 'max' | a number EI),
 * clamp (true: the root angle is held, like a follicle), still (true: still air, drag from the air at rest), substeps (auto), maxSub (6000).
 * The World MUST have real gravity [0, -9.81, 0].
 */
export function strand(world, S, o = {}) {
  const P = section(S), n = (o.n ?? 40) + 1, L = o.L ?? 0.1, s = L / (n - 1), root = o.root || [0, 0, 0];
  const dl = Math.hypot(...(o.dir || [1, 0, 0])), dir = (o.dir || [1, 0, 0]).map(v => v / dl);
  const EI = typeof o.bend === 'number' ? o.bend : o.bend === 'iso' ? P.EIiso : o.bend === 'max' ? P.EImax : P.EImin;
  const m = P.mu * s, wv = 1 / m, alpha = s * s * s / EI;
  const rest = new Float64Array(3 * n); for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) rest[3 * i + c] = root[c] + dir[c] * s * i;
  const invMass = new Float64Array(n).fill(wv); invMass[0] = 0; if (o.clamp !== false) invMass[1] = 0;
  invMass[n - 1] = 1 / (m / 2); if (o.clamp === false) invMass[1] = wv;   // the end node carries half a segment
  // substeps: the solver's own softness sdt^2 (w0 + 4w1 + w2) must stay under 1% of alpha
  const sdtMax = Math.sqrt(0.01 * alpha / (6 * wv)), sub = o.substeps ?? Math.min(o.maxSub ?? 6000, Math.max(8, Math.ceil(1 / (world.rate * sdtMax))));
  const body = world.addBody({ kind: 'strand', name: o.name || 'strand', n, rest, invMass, radius: 0, space: null, substeps: sub, drag: o.drag ?? 0, gravity: 1, vmax: 30 });
  const p0 = body.p0, ids = new Int32Array(2 * (n - 1)); for (let i = 0; i < n - 1; i++) { ids[2 * i] = p0 + i; ids[2 * i + 1] = p0 + i + 1; }
  const h = { body, p0, n, s, L, EI, mu: P.mu, d: Math.sqrt(4 * P.A / Math.PI), section: P, substeps: sub, air: null, _U: [0, 0, 0],
    softness: sub ? (1 / (world.rate * sub)) ** 2 * 6 * wv / alpha : 0 };
  body.groups.push(new AirGroup(h), new DistanceGroup(ids, new Float64Array(n - 1).fill(s), 0, { alternate: true, name: 'links' }), new BendGroup(p0, n, alpha));
  if (o.still !== false) h.air = (t, x, y, z, U) => { U[0] = U[1] = U[2] = 0; return U; };
  /** let a wind.mjs W blow on it (W.speed at each node, along W.dir) */
  h.windOn = W => { h.air = (t, x, y, z, U) => { const along = x * W.dir[0] + z * W.dir[2], sp = W.speed(t, along, y); U[0] = W.dir[0] * sp; U[1] = W.dir[1] * sp; U[2] = W.dir[2] * sp; return U; }; return h; };
  h.points = () => { const x = world.x, out = []; for (let i = 0; i < n; i++) out.push([x[3 * (p0 + i)], x[3 * (p0 + i) + 1], x[3 * (p0 + i) + 2]]); return out; };
  h.stretch = () => body.groups[1].maxError(world.x);
  return h;
}

/** A LOCK: several strands, each MADE (own diameter inside the measured spread, own root spot, own angle), never copied. */
export function lock(world, m, o = {}) {
  const k = o.count ?? 7, out = [], sd = o.spread ?? 0.2, rnd = mulberry(o.seed ?? 7);
  for (let j = 0; j < k; j++) { const f = 1 + sd * (rnd() * 2 - 1), sl = slice({ ...m, d: m.d * f });
    const r = o.root || [0, 0, 0], off = (j - (k - 1) / 2) * (o.gap ?? 0.0015), a = (o.angle ?? 0) + (rnd() - 0.5) * (o.jitter ?? 0.15);
    const dir = [Math.cos(a), Math.sin(a), 0];
    out.push(strand(world, sl, { ...o, root: [r[0], r[1], r[2] + off], dir, L: (o.L ?? 0.15) * (1 + 0.08 * (rnd() - 0.5)), name: 'lock-' + j })); }
  return out;
}
function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

/** THE SWEEP: the slice's outer outline pulled along a centreline into a tube mesh (parallel-transport frames). Inner rings kept as ids. */
export function tube(S, pts, o = {}) {
  const ring = S.rings[o.ring ?? 0].poly, k = ring.length, N = pts.length, pos = new Float64Array(3 * k * N), idx = [];
  let T = norm(sub(pts[1], pts[0])), U = norm(cross(T, Math.abs(T[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), V;
  for (let i = 0; i < N; i++) {
    const Tn = norm(sub(pts[Math.min(N - 1, i + 1)], pts[Math.max(0, i - 1)]));
    U = norm(sub(U, scale(Tn, dot(U, Tn)))); T = Tn; V = cross(T, U);
    const sc = o.scale ?? 1;
    for (let j = 0; j < k; j++) { const [a, b] = ring[j], q = 3 * (i * k + j);
      for (let c = 0; c < 3; c++) pos[q + c] = pts[i][c] + sc * (a * U[c] + b * V[c]); }
  }
  for (let i = 0; i < N - 1; i++) for (let j = 0; j < k; j++) { const a = i * k + j, b = i * k + (j + 1) % k, c = a + k, d = b + k; idx.push(a, c, b, b, c, d); }
  return { positions: pos, index: new Uint32Array(idx) };
}
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], scale = (a, k) => a.map(v => v * k);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], norm = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); };

/** OPTICS (THEORY, labelled): a cuticle scale's tilt from the slide, atan(thickness / exposed length), and the first highlight's shift = 2 x tilt
 *  toward the root (Marschner et al. 2003 put that shift at "several degrees"; -10 .. -5 RECALLED). exposed = how much of each scale shows (ESTIMATE). */
export const highlightShift = (m, exposed = 7 * um) => { const tilt = Math.atan(m.scale / exposed) * 180 / Math.PI; return { tiltDeg: +tilt.toFixed(2), shiftDeg: +(-2 * tilt).toFixed(2) }; };

export const STRAND = { SLIDES, slice, section, strand, lock, tube, cdCylinder, highlightShift };

// The medulla's air lattice scatters (why guard hairs look paler, duller): returned as medullaShare, the part of the width that is air (a renderer
// treats that core as a white-ish scatterer, albedo ~0.6 GUESS). Highlight shift: highlightShift(slide) above.
export const HAIR_N = 1.55;
export const eumelaninMuaPerMm = nm => 6.49e12 * nm ** -3.48 / 10;   // per mm inside pure melanosome material
/** hairOptics(SLIDES.bearGuard, 550, { tip: 0..1 }) -> { n, sigmaA (per mm), keptAcross (one straight pass through the diameter), medullaShare } */
export function hairOptics(slide, nm, { tip = 0 } = {}) {
  const f = (slide.melanin ?? 0.02) * (1 - tip) + (slide.melaninTip ?? slide.melanin ?? 0.02) * tip;
  const sigmaA = f * eumelaninMuaPerMm(nm), dmm = slide.d * 1000;
  return { n: HAIR_N, sigmaA, keptAcross: Math.exp(-sigmaA * dmm * (1 - (slide.medulla || 0))), medullaShare: slide.medulla || 0 };
}
