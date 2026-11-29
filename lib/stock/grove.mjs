// grove.mjs: GROW A GROVE, CUT EVERY PLANK FROM ITS OWN TREE (team The Ring Counters, Nov 27 2026; home: resource-loop; GENERIC, reuse anywhere).

// batches, but each tree is unique: vary seed, water, age with the time dial, so ring structure differs."
//
// HOW A FORESTER AND A SAWYER WOULD DO IT, and how this does it:
//   1. THE GROVE'S WEATHER: one run of growing seasons, wet and dry years, shared by every tree in the grove (that is why real trees in one
//      wood "cross-date": the same drought year is a thin ring in all of them). groveClimate(seed, from, n).
//   2. EACH TREE: its own seed, its own spot (site water: by the stream or up the bank), its own vigour, planted its own year (so its own age).
//      growTree(): every year it lays down ONE RING whose width follows that year's water and the tree's age, and its leader grows up one
//      year's shoot with ONE WHORL of branches at its base (a pine is uninodal: one whorl a year). Low branches die as the crown rises,
//      their stubs are grown over: dead knots inside, clear wood outside. Old rings turn to heartwood. Nothing is a look dial.
//   3. THE RING FIELD: from that history alone, at any height and radius, which year's ring you are in, early or late wood, heart or sap,
//      inside a knot or not (RingField). The stem's taper comes out of it (a ring only forms where the tree was already that tall).
//   4. FELL AND BUCK: logs from the stump up while the top end is still thick enough (buck()).
//   5. SAW: each log is sawn where a sawyer would: a boxed-heart beam (a "cant") from a big log with boards off its sides, or through and
//      through for a small one; kerf lost each cut (sawLog()). Every board keeps its exact place in its tree, so its grain is ITS grain.
//   6. THE TIME DIAL: weatherWood(years, exposure): greying, erosion (early wood faster than late: the grain stands up), checks.
//
//   import { HABITS, groveClimate, growTree, RingField, buck, sawLog, plankTexels, endTexels, weatherWood, woodColour } from '<stock>/grove.mjs';
//   const clim = groveClimate(7, 1940, 90);                       // relative water per calendar year (1 = the grove's mean)
//   const t = growTree({ seed: 3, planted: 1952, felled: 2026, site: 1.1, climate: clim });
//   const logs = buck(t); const boards = sawLog(t, logs[0], { seed: 5 });   // -> plank items ready for a pile (piles.mjs)
//
// RULES AND THEIR LABELS (SOURCED = looked up and read; RECALLED = from memory, believed right; GUESS = picked to be plausible):
//   R1 ring width follows the growing season's water where water is what limits growth (Fritts, Tree Rings and Climate, 1976): RECALLED.
//      Its power 0.8: GUESS. Wet years help less than dry years hurt: capped at 1.6x: GUESS.
//   R2 the age trend: wide rings young, narrowing to a slow steady width (the negative-exponential curve dendrochronologists remove): RECALLED
//      form; Scots pine young rings ~4 mm, old ~1-1.5 mm: RECALLED range, the numbers in HABITS GUESS inside it.
//   R3 height by a Chapman-Richards curve H = Hmax (1 - e^(-k a))^c: RECALLED form; Hmax 21 m, k 0.035, c 1.3: GUESS (a 70-year pine ~18 m).
//   R4 pines make one whorl of branches a year, at the base of that year's shoot: RECALLED (uninodal pines; Scots pine). 3-6 per whorl: GUESS.
//   R5 the crown lifts: branches die once they sit below the live crown (crown ~45% of the height in a stand, reached some years after the
//      stand closes at 14-20 years: GUESS); a dead stub stays
//      8-22 years then is grown over (GUESS; Scots pine prunes itself slowly: RECALLED): dead (encased) knot inside that radius, clear wood outside: RECALLED (how knots form).
//   R6 heartwood: the oldest rings turn to heartwood once the tree is ~30 years old, keeping ~28-42 rings of sapwood: GUESS (RECALLED as the
//      order of size for Scots pine).
//   R7 a ring's width is about the same up the stem below the crown (so the stem tapers by losing rings, not by thinner ones): RECALLED as a
//      rough rule; root flare at the foot: GUESS shape.
//   R8 latewood ~ 20-40% of a pine ring, darker and denser: RECALLED; per year GUESS scatter.
//   R9 sawing: kerf 4 mm (a circular sawmill 4-6 mm, band 2-3: RECALLED); boards 25 mm; boxed-heart beams 100 / 125 / 150 mm: common sizes.
//   R10 weathering: bare wood greys within about a year in the sun (UV breaks the lignin, rain washes it out; Wood Handbook ch. 16, Williams):
//      RECALLED. Softwood surfaces erode about 6 mm per century: RECALLED (Wood Handbook ch. 16); early wood ~2x faster than late: direction
//      RECALLED, factor GUESS. Checks: count and length GUESS, along the grain, more on flat-sawn faces: RECALLED.
import { MATERIALS } from './materials.mjs';

export const HABITS = {
  'scots pine': { wood: 'pine', green: 'green pine', w0: 2.2, juv: 1.55, tau: 20, beta: 0.8, cap: 1.6, Hmax: 21, k: 0.035, c: 1.3, crown: 0.45, whorl: [3, 6],
    branchAng: [0.85, 1.25], sap: [28, 42], heartFrom: 30, occl: [8, 22], lw: 0.28, ecc: 0.10 },
};

// ---------------------------------------------------------------- seeded numbers
export function rng(seed) { let s = (seed >>> 0) || 1; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const gauss = r => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
const r2 = x => Math.round(x * 100) / 100, r3 = x => Math.round(x * 1000) / 1000;

// ---------------------------------------------------------------- 1. the grove's weather
/** relative growing-season water for n years from `from`: AR(1) wet and dry runs (phi 0.35, sd 0.22: GUESS) plus rare droughts (7%: GUESS) */
export function groveClimate(seed, from, n, { phi = 0.35, sd = 0.22, drought = 0.07 } = {}) { const r = rng(seed * 7919 + 13), years = []; let z = 0;
  for (let i = 0; i < n; i++) { z = phi * z + Math.sqrt(1 - phi * phi) * gauss(r); let w = Math.exp(sd * z - sd * sd / 2); if (r() < drought) w *= 0.45 + 0.2 * r(); years.push(r3(w)); }
  return { seed, from, years }; }
const waterIn = (clim, y) => clim.years[Math.max(0, Math.min(clim.years.length - 1, y - clim.from))];

// ---------------------------------------------------------------- 2. one tree, year by year
export function growTree({ seed, species = 'scots pine', planted, felled, site = 1, climate, pith = null }) {
  const h = HABITS[species], r = rng(seed), vigour = r3(0.8 + 0.4 * r()), age = felled - planted;
  const w = [], lw = [], H = [], wr = [], whorls = []; let top = 0.05;
  for (let a = 1; a <= age; a++) { const y = planted + a - 1, water = Math.max(0.2, waterIn(climate, y) * site * (1 + 0.08 * gauss(r)));
    const trend = 0.45 + h.juv * Math.exp(-a / h.tau), ring = h.w0 * trend * vigour * Math.min(h.cap, water) ** h.beta * (1 + 0.06 * gauss(r));
    const cr = (x) => h.Hmax * Math.pow(1 - Math.exp(-h.k * x), h.c), dH = (cr(a) - cr(a - 1)) * Math.sqrt(Math.min(1.5, water)) * Math.sqrt(vigour);
    if (a >= 3) { const n = h.whorl[0] + Math.floor(r() * (h.whorl[1] - h.whorl[0] + 1)), az0 = r() * 6.283, br = [];
      for (let i = 0; i < n; i++) br.push({ az: r3(az0 + i * 6.283 / n + (r() - 0.5) * 0.9), ang: r2(h.branchAng[0] + (h.branchAng[1] - h.branchAng[0]) * r()), v: r2(0.7 + 0.6 * r()) });
      whorls.push({ a, z: r2(top), br }); }
    top += dH; w.push(r2(Math.max(0.15, ring))); lw.push(r2(Math.max(0.15, Math.min(0.45, h.lw + 0.05 * gauss(r))))); H.push(r2(top)); wr.push(r2(water)); }
  // R5: each branch dies when the live crown's base rises past it; its stub is grown over some years later
  // until the stand closes (closure, GUESS 14-20 years) a young pine keeps branches to the ground; then the live crown shrinks to h.crown
  const closure = 14 + Math.floor(r() * 7), crownBase = a => (1 - (h.crown + (1 - h.crown) * Math.exp(-Math.max(0, a - closure) / 8))) * H[a - 1];
  for (const wh of whorls) { let ad = age + 1; for (let a = wh.a; a <= age; a++) if (crownBase(a) > wh.z) { ad = a; break; }
    for (const b of wh.br) { b.ad = ad; b.d = r2(Math.min(42, (1.1 * (ad - wh.a) + 3) * b.v * vigour)); b.ao = ad > age ? age + 1 : ad + h.occl[0] + Math.floor(r() * (h.occl[1] - h.occl[0] + 1)); } }
  const sap = h.sap[0] + Math.floor(r() * (h.sap[1] - h.sap[0] + 1));
  if (!pith) { const sw = 0.03 * gauss(r), ax = r() * 6.283; pith = []; for (let z = 0; z <= top + 0.01; z += 1) pith.push([z, r3(sw * Math.cos(ax) * (z / top) ** 2 * 3), r3(sw * Math.sin(ax) * (z / top) ** 2 * 3)]); }
  const eccAz = r3(r() * 6.283);
  return { id: species.replace(' ', '-') + '-' + seed, seed, species, planted, felled, age, site: r3(site), vigour, sap, eccAz, climateSeed: climate.seed,
    rings: { w, lw, H, wr }, whorls, pith, height: r2(top) }; }

// ---------------------------------------------------------------- 3. the ring field
export class RingField {
  constructor(t) { this.t = t; const h = HABITS[t.species]; this.h = h; const w = t.rings.w; this.C = new Float64Array(w.length + 1); for (let i = 0; i < w.length; i++) this.C[i + 1] = this.C[i] + w[i];
    this.wh = t.whorls.slice().sort((a, b) => a.z - b.z); this.ecc = h.ecc; }
  /** first year index (0-based) whose top reached height z */
  k0(z) { const H = this.t.rings.H; let lo = 0, hi = H.length; while (lo < hi) { const m = (lo + hi) >> 1; if (H[m] >= z) hi = m; else lo = m + 1; } return lo; }
  flare(z) { return 1 + 0.35 * Math.exp(-z / 0.35); }   // root flare at the foot (GUESS shape)
  /** radius in mm at height z at the end of year index k (all rings when k omitted) */
  R(z, k = this.t.age - 1) { const k0 = this.k0(z); if (k < k0) return 0; return (this.C[k + 1] - this.C[k0]) * this.flare(z); }
  pith(z) { const P = this.t.pith; const f = Math.max(0, Math.min(P.length - 1.001, z)), i = Math.floor(f), u = f - i; return [P[i][1] * (1 - u) + P[i + 1][1] * u, P[i][2] * (1 - u) + P[i + 1][2] * u]; }
  /** where a point sits in the tree: z (m up), dx, dy (m from the pith) -> { k (ring year index), f (0..1 across the ring), late, heart, bark } */
  at(z, dx, dy) { const t = this.t, th = Math.atan2(dy, dx), rr = Math.hypot(dx, dy) * 1000 / (this.flare(z) * (1 + this.ecc * Math.cos(th - t.eccAz)));
    const k0 = this.k0(z), base = this.C[k0], target = base + rr; let lo = k0, hi = t.age; if (target > this.C[t.age]) return { k: -1, bark: true };
    while (lo < hi) { const m = (lo + hi) >> 1; if (this.C[m + 1] >= target) hi = m; else lo = m + 1; }
    const k = lo, f = (target - this.C[k]) / t.rings.w[k]; return { k, f, late: f > 1 - t.rings.lw[k], heart: t.age >= this.h.heartFrom && k < t.age - t.sap, r: rr, th }; }
  /** is the point inside a knot? -> null or { live, edge (0 centre .. 1 rim), d (mm) } */
  knot(z, dx, dy, ringK) { const rr = Math.hypot(dx, dy) * 1000, th = Math.atan2(dy, dx); let best = null;
    for (const wh of this.wh) { if (wh.z > z + 0.02 || wh.z < z - 0.45) continue;
      for (const b of wh.br) { const dz = Math.tan(Math.PI / 2 - b.ang) * rr / 1000; const zc = wh.z + dz; if (Math.abs(z - zc) * 1000 > b.d) continue;
        if (ringK >= 0 && ringK >= b.ao - 1) continue;   // grown over: clear wood beyond this ring
        const kAlive = Math.min(b.ad, this.t.age) - wh.a, grownR = Math.max(0.15, Math.min(1, (ringK - wh.a + 1) / Math.max(1, kAlive)));
        const rb = 0.5 * b.d * (ringK < b.ad - 1 ? grownR : 1); let da = th - b.az; da = Math.atan2(Math.sin(da), Math.cos(da));
        const e = Math.hypot(da * rr, (z - zc) * 1000 * Math.sin(b.ang)) / rb; if (e < 1 && (!best || e < best.edge)) best = { live: ringK < b.ad - 1, edge: e, d: b.d }; } }
    return best; }
}

// ---------------------------------------------------------------- 4. fell and buck
export function buck(t, { stump = 0.3, lengths = [3.0, 2.4], minTop = 0.14 } = {}) { const F = new RingField(t), logs = []; let z = stump;
  for (let guard = 0; guard < 12; guard++) { let L = null; for (const l of lengths) if (2 * F.R(z + l) / 1000 >= minTop && z + l < t.height - 1) { L = l; break; } if (!L) break;
    logs.push({ i: logs.length, z0: r2(z), z1: r2(z + L), dBig: r3(2 * F.R(z) / 1000), dSmall: r3(2 * F.R(z + L) / 1000) }); z += L + 0.02; }   // 2 cm lost to each cross-cut
  return logs; }

// ---------------------------------------------------------------- 5. saw a log into boards and a beam
const KERF = 0.004, BOARD = 0.025, CANTS = [0.15, 0.125, 0.10, 0.075], ST = 9;
/** chord of a circle of radius R centred c (in board u,v coords) across the band v in [v0, v1]: clear (both faces) and wane (either face) */
function chord(R, cu, cv, v0, v1) { const half = v => { const d = v - cv; return Math.abs(d) >= R ? -1 : Math.sqrt(R * R - d * d); };
  const a = half(v0), b = half(v1), inner = Math.min(a, b), outer = Math.max(a, b);
  if (outer < 0) return null; const midIn = v0 < cv && v1 > cv ? R : inner;   // a band across the centre is cleared by the circle's widest point
  return { cl: inner < 0 ? null : [cu - inner, cu + inner], wn: [cu - Math.max(outer, midIn), cu + Math.max(outer, midIn)] }; }
/** -> board items (piles.mjs shape). The log is sawn on a straight line from pith-at-butt to pith-at-top; the pith wanders off it (sweep). */
export function sawLog(t, log, { seed = 1, by = 'sawmill' } = {}) {
  const F = new RingField(t), r = rng(seed * 104729 + log.i), phi = r3(r() * Math.PI), L = log.z1 - log.z0, out = [];
  const p0 = F.pith(log.z0), p1 = F.pith(log.z1), cs = Math.cos(phi), sn = Math.sin(phi);
  const stn = Array.from({ length: ST }, (_, i) => { const s = L * i / (ST - 1), z = log.z0 + s, p = F.pith(z), ax = [p0[0] + (p1[0] - p0[0]) * s / L, p0[1] + (p1[1] - p0[1]) * s / L], d = [p[0] - ax[0], p[1] - ax[1]];
    return { s, z, R: F.R(z) / 1000, cu: d[0] * cs + d[1] * sn, cv: -d[0] * sn + d[1] * cs }; });
  const Rmin = Math.min(...stn.map(q => q.R)), bands = [];
  // R11 the sawyer's choice by the small-end diameter (GUESS rule, the usual pattern RECALLED): a big butt log gives a boxed-heart beam with
  // boards off it, a middle log is sawn through and through for boards, a thin top log is squared into a small beam (corners may keep a
  // little wane: a waney arris, country timber)
  const D = 2 * Rmin, cant = D >= 0.24 ? CANTS.find(c => c * Math.SQRT2 <= D * 0.92) : D < 0.185 && D >= 0.13 ? CANTS.find(c => c * Math.SQRT2 <= D * 1.06) : null;
  if (cant) { const h = cant / 2; bands.push({ v0: -h, v1: h, kind: 'beam', u: [-h, h] });
    for (let v = h + KERF; v + BOARD <= Rmin * 0.97; v += BOARD + KERF) { bands.push({ v0: v, v1: v + BOARD }); bands.push({ v0: -v - BOARD, v1: -v }); }
    for (const sg of [1, -1]) { const u0 = h + KERF, u1 = u0 + BOARD; bands.push({ v0: -h, v1: h, side: sg, kind: 'plank', t0: sg > 0 ? u0 : -u1, t1: sg > 0 ? u1 : -u0 }); } }   // boards off the cant's two sides (thickness along u)   // boards off the cant's two sides (u direction)
  else for (let v = -BOARD / 2 - Math.floor((Rmin - BOARD / 2) / (BOARD + KERF)) * (BOARD + KERF); v + BOARD <= Rmin * 0.97; v += BOARD + KERF) bands.push({ v0: v, v1: v + BOARD });
  const dens = MATERIALS[HABITS[t.species].wood].density;
  for (const b of bands) {
    let cl = [], wn = [], ok = true;
    for (const q of stn) {
      if (b.kind === 'beam') { cl.push([b.u[0], b.u[1]]); wn.push([b.u[0], b.u[1]]); if (Math.hypot(b.u[1] + Math.abs(q.cu), b.v1 + Math.abs(q.cv)) > q.R * 1.08) ok = false; continue; }
      if (b.side) { const c = chord(q.R, q.cv, q.cu, b.t0, b.t1);   // the side boards: same sum turned 90 degrees (width along v, thickness along u)
        if (!c || !c.cl) { ok = false; break; } const lim = [Math.max(c.cl[0], b.v0), Math.min(c.cl[1], b.v1)]; cl.push(lim); wn.push([Math.max(c.wn[0], b.v0), Math.min(c.wn[1], b.v1)]); continue; }
      const c = chord(q.R, q.cu, q.cv, b.v0, b.v1); if (!c || !c.cl) { ok = false; break; } cl.push(c.cl); wn.push(c.wn); }
    if (!ok) continue;
    const clearW = Math.min(...cl.map(c => c[1] - c[0])), waneW = Math.max(...wn.map(c => c[1] - c[0]));
    if (clearW < 0.06) continue;   // too narrow: a slab for the fire, not a board
    const edged = b.kind === 'beam' || !!b.side || clearW >= 0.72 * waneW;   // the sawyer edges a board unless edging would waste most of it (GUESS rule)
    let outline; if (edged) { const w = Math.floor(clearW * 100) / 100, mid = cl.map(c => (c[0] + c[1]) / 2), m = (mid[0] + mid[ST - 1]) / 2; outline = stn.map(() => [r3(m - w / 2), r3(m + w / 2)]); }
    else outline = wn.map(c => [r3(c[0]), r3(c[1])]);   // waney edge kept: the log's own curve
    const t0 = b.side ? b.t0 : b.v0, t1 = b.side ? b.t1 : b.v1;   // the thickness band, whichever way the board was sawn
    const W = Math.max(...outline.map(o => o[1] - o[0])), area = outline.reduce((a, o) => a + (o[1] - o[0]), 0) / ST, thick = t1 - t0, vol = area * thick * L;
    const kind = b.kind === 'beam' ? 'beam' : 'plank', sd = (seed * 1000003 + log.i * 1009 + out.length * 7 + 1) >>> 0;
    const heartAt = F.at(log.z0 + L / 2, 0, (t0 + t1) / 2);
    out.push({ kind, seed: sd, edged,
      recipe: { made: 'sawn from one tree (grove.mjs sawLog)', tree: t, log: { i: log.i, z0: log.z0, z1: log.z1 }, saw: { axis: [log.z0, log.z1], phi, v0: r3(t0), v1: r3(t1), side: b.side || 0, kerf: KERF, pattern: cant ? 'cant + boards (boxed heart ' + Math.round(cant * 1000) + ' mm)' : 'through and through' } },
      history: [{ ev: 'grown', years: t.age, from: t.planted, by: 'grove (climate seed ' + t.climateSeed + ')' }, { ev: 'felled', year: t.felled }, { ev: 'cut', by, log: log.i, at: [log.z0, log.z1] }],
      size: { len: r2(L), w: r3(W), t: r3(kind === 'beam' ? cant : thick), clearW: r3(clearW) }, outline, kg: r2(vol * dens),
      look: { ringsAtButt: Math.max(0, t.age - F.k0(log.z0)), pithIn: !b.side && t0 < 0 && t1 > 0, heart: !!heartAt.heart, wood: HABITS[t.species].wood } }); }
  return out; }

/** CUT TO LENGTH: the part of a board from s0 to s1 (m from its butt end) as its own item: it keeps its exact place in the tree (log span
 *  narrowed, the sawmill's saw line kept), so an offcut's grain is still its grain. Mass by its share of the length. */
export function cutPiece(it, s0, s1, ev = 'cut to length', by = 'builder') { const L = it.size.len, o = it.outline, n = o.length;
  const at = s => { const q = Math.max(0, Math.min(n - 1.0001, s / L * (n - 1))), j = Math.floor(q), a = q - j; return [r3(o[j][0] * (1 - a) + o[j + 1][0] * a), r3(o[j][1] * (1 - a) + o[j + 1][1] * a)]; };
  const out = JSON.parse(JSON.stringify(it)); delete out.id; out.seed = (it.seed * 31 + Math.round(s0 * 1000) * 7 + Math.round(s1 * 1000)) >>> 0;
  out.recipe.log = { ...it.recipe.log, z0: r3(it.recipe.log.z0 + s0), z1: r3(it.recipe.log.z0 + s1) }; out.recipe.cutFrom = it.id || null;
  out.outline = Array.from({ length: n }, (_, i) => at(s0 + (s1 - s0) * i / (n - 1)));
  out.size = { ...it.size, len: r3(s1 - s0), w: r3(Math.max(...out.outline.map(q => q[1] - q[0]))) }; out.kg = r2(it.kg * (s1 - s0) / L);
  out.history = [...it.history, { ev, by, from: it.id, s: [r3(s0), r3(s1)] }]; return out; }

// ---------------------------------------------------------------- the look, from the ring field (never a picture)
/** where a board point sits in its tree. s along (m from the butt end), u across (m), v through (m, from v0 to v1) */
export function boardToTree(F, it, s, u, v) { const { log, saw } = it.recipe, [a0, a1] = saw.axis || [log.z0, log.z1], L = a1 - a0, z = log.z0 + s, sa = z - a0, p0 = F.pith(a0), p1 = F.pith(a1), p = F.pith(z);
  let uu = u, vv = v; if (saw.side) { uu = v; vv = u; }   // side boards were sawn turned 90 degrees
  const cs = Math.cos(saw.phi), sn = Math.sin(saw.phi), ax = [p0[0] + (p1[0] - p0[0]) * sa / L, p0[1] + (p1[1] - p0[1]) * sa / L];   // the saw line is the LOG's (an offcut keeps it)
  return [z, ax[0] + uu * cs - vv * sn - p[0], ax[1] + uu * sn + vv * cs - p[1]]; }
/** the wood at one point of a board (s along, u across, v through, metres) -> [kind (0 clear, 1 live knot, 2 dead knot, 3 wane), ring year, f*255, flags] */
export function woodAt(F, it, s, u, v) { const [z, dx, dy] = boardToTree(F, it, s, u, v), R = F.at(z, dx, dy); if (R.bark) return [3, 0, 0, 0];
  const kn = F.knot(z, dx, dy, R.k); return [kn ? (kn.live ? 1 : 2) : 0, R.k, Math.round(R.f * 255), (R.late ? 1 : 0) | (R.heart ? 2 : 0) | (kn ? Math.round(kn.edge * 15) << 2 : 0)]; }
/** per-texel wood state for one face of a board: face 'top' (v1) | 'bottom' (v0); nx along, ny across -> Uint8 [kind, ringYear, f*255, flags] */
export function plankTexels(it, face = 'top', nx = 256, ny = 24, F = new RingField(it.recipe.tree)) {
  const { saw } = it.recipe, L = it.size.len, out = new Uint8Array(nx * ny * 4), v = face === 'top' ? saw.v1 : saw.v0, o = it.outline;
  for (let i = 0; i < nx; i++) { const s = (i + 0.5) / nx * L, q = Math.min(o.length - 1.001, s / L * (o.length - 1)), j0 = Math.floor(q), a = q - j0;
    const u0 = o[j0][0] * (1 - a) + o[j0 + 1][0] * a, u1 = o[j0][1] * (1 - a) + o[j0 + 1][1] * a;
    for (let j = 0; j < ny; j++) { const u = u0 + (u1 - u0) * (j + 0.5) / ny, [z, dx, dy] = boardToTree(F, it, s, u, v);
      const R = F.at(z, dx, dy), k = 4 * (j * nx + i);
      if (R.bark) { out[k] = 3; continue; }   // past the last ring: the wane (bark / cambium line)
      const kn = F.knot(z, dx, dy, R.k); out[k] = kn ? (kn.live ? 1 : 2) : 0; out[k + 1] = R.k; out[k + 2] = Math.round(R.f * 255); out[k + 3] = (R.late ? 1 : 0) | (R.heart ? 2 : 0) | (kn ? Math.round(kn.edge * 15) << 2 : 0); } }
  return out; }
/** the end grain at the butt end of a board (what a person counts rings on) -> same texel layout, nx across, ny through */
export function endTexels(it, nx = 64, ny = 16, end = 0, F = new RingField(it.recipe.tree)) { const { saw } = it.recipe, o = it.outline[end ? it.outline.length - 1 : 0], out = new Uint8Array(nx * ny * 4), s = end ? it.size.len : 0;
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const u = o[0] + (o[1] - o[0]) * (i + 0.5) / nx, v = saw.v0 + (saw.v1 - saw.v0) * (j + 0.5) / ny, [z, dx, dy] = boardToTree(F, it, s, u, v), R = F.at(z, dx, dy), k = 4 * (j * nx + i);
    if (R.bark) { out[k] = 3; continue; } out[k + 1] = R.k; out[k + 2] = Math.round(R.f * 255); out[k + 3] = (R.late ? 1 : 0) | (R.heart ? 2 : 0); }
  return out; }

// ---------------------------------------------------------------- colour (from optics.mjs's pine albedo; the shifts are labelled)
// fresh pine = optics('pine') albedo (CIELAB 72/7/20, Esteves 2008: SOURCED there); latewood x0.70, heartwood tint, knots: GUESS factors.
// weathered = optics('weathered wood') albedo (RECALLED/GUESS there). Passed in so this file needs no optics import in a page.
export function woodColour(px, pine, grey, wx = 0) { const [kind, , f, fl] = px; if (kind === 3) { const w = [0.34, 0.24, 0.16]; return wx > 0 ? w.map((x, i) => x * (1 - wx) + grey[i] * 0.8 * wx) : w; }   // the wane: cambium + bark scraps (GUESS); greys like the rest once the bark flakes off
  let c = pine.slice(); const late = fl & 1, heart = fl & 2;
  if (heart) c = [c[0] * 0.93, c[1] * 0.80, c[2] * 0.66];                    // Scots pine heartwood: reddish brown (RECALLED), factor GUESS
  if (late) c = c.map(x => x * 0.70); else c = c.map(x => x * (0.96 + 0.06 * (f / 255)));   // early wood pale, late wood dark: R8
  if (kind === 1) { const e = (fl >> 2) / 15; c = [c[0] * (0.55 + 0.2 * e), c[1] * (0.42 + 0.2 * e), c[2] * (0.30 + 0.2 * e)]; }   // live (intergrown) knot
  if (kind === 2) { const e = (fl >> 2) / 15; c = e > 0.82 ? [0.08, 0.06, 0.04] : [c[0] * 0.40, c[1] * 0.30, c[2] * 0.22]; }        // dead knot, bark ring round it
  if (wx > 0) { const g = grey.map(x => x * (late ? 0.86 : 1.06)); c = c.map((x, i) => x * (1 - wx) + g[i] * wx); }
  return c; }

// ---------------------------------------------------------------- 6. the time dial on bare wood
/** exposure 0 (indoors) .. 1 (full sun and rain, facing up). -> grey share, erosion mm (early, late), checks per m2 and mean length */
export function weatherWood(years, exposure = 1) { const e = Math.max(0, exposure);
  return { grey: 1 - Math.exp(-years * (0.15 + 0.85 * e) / 1.0), earlyMm: 0.06 * years * e * 1.33, lateMm: 0.06 * years * e * 0.67,
    checksPerM2: 60 * (1 - Math.exp(-years / 8)) * e, checkLenM: 0.04 + 0.12 * (1 - Math.exp(-years / 15)) }; }
export const GROVE = { HABITS, groveClimate, growTree, RingField, buck, sawLog, cutPiece, woodAt, plankTexels, endTexels, boardToTree, woodColour, weatherWood };
