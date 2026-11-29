
// it works" / "you might have to pressurize the room and speed up the time dial".
// HOW REAL CRYSTALS GET THEIR FACES (looked up, Nov 20: LibreTexts Mineralogy 11.07 "Crystal Habit and Crystal Faces"; Hartman-Perdok F/S/K
// faces; the Bravais-Friedel law): every face grows outward at its own speed, layer by layer at its steps and kinks. Fast faces grow
// themselves out of the crystal; the SLOW faces (the densely packed lattice planes) are what's left, so the shape (the habit) is set by the
// relative growth rates. Supersaturation (how far past saturated the solution is: "pressurize the room") can change which faces are slow.
// So this grows by the kinetic Wulff construction: from a seed at the centre, after time t each face i sits at distance rate_i(s) x t along its
// normal, and the crystal is everything inside all of those planes (a convex solid). A face too fast simply never makes it onto the surface.
//   import { grow, HABITS } from '../stock/crystal.mjs';
//   const q = grow('quartz', { time: 1, supersaturation: 0.3, size: 0.12 });   // { pos, idx, faces: [{ name, area }] }
// DIALS (three since Nov 20: COOLING added, see coolGrow below; habits now quartz, alum, ice(temperature)): supersaturation 0..1 (low = slow faces rule, a long clean prism; high = the fast caps catch up, a stubby blocky crystal),
// time (how long it grows: the whole crystal scales with it; `size` sets the length of the longest axis at the end instead).
const deg = Math.PI / 180;
// quartz-like (trigonal, shown as its common habit): six prism faces {10-10}, the SLOWEST, so a long hexagonal prism; six rhombohedral cap
// faces at about 52 deg from the axis, faster; the basal pinacoid {0001} fastest of all (it never shows on real quartz). Rates are relative,
// in "lattice layers per unit time", chosen to reproduce that habit; how supersaturation shifts them is a simple linear guess (say so).
export const HABITS = {
  quartz: () => { const F = [];
    for (let k = 0; k < 6; k++) { const a = k * 60 * deg; F.push({ name: 'prism', n: [Math.cos(a), 0, Math.sin(a)], rate: s => 0.30 + 0.25 * s }); }
    for (const up of [1, -1]) for (let k = 0; k < 6; k++) { const a = (k * 60 + 30) * deg, tilt = 52 * deg;
      F.push({ name: 'rhomb', n: [Math.sin(tilt) * Math.cos(a), up * Math.cos(tilt), Math.sin(tilt) * Math.sin(a)], rate: s => 0.95 - 0.2 * s }); }
    for (const up of [1, -1]) F.push({ name: 'basal', n: [0, up, 0], rate: () => 2.0 });
    return F; },

  // ALUM (potassium alum, the classic jar-on-the-windowsill crystal): cubic; grows as an OCTAHEDRON (the eight {111} faces are the slow,
  // densely packed ones). The cube faces {100} are faster and only show as small cut-off corners when it grows fast (high supersaturation).
  // The octahedron is from the well-known habit; how fast the cube faces catch up with supersaturation is a simple guess (say so).
  alum: () => { const F = [], r3 = 1 / Math.sqrt(3);
    for (const a of [1, -1]) for (const b of [1, -1]) for (const c of [1, -1]) F.push({ name: 'octahedron', n: [a * r3, b * r3, c * r3], rate: s => 0.50 + 0.10 * s });
    for (const n of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) F.push({ name: 'cube', n, rate: s => 0.95 - 0.35 * s });
    return F; },
  // ICE: a hexagonal prism. WHICH faces are slow depends on the temperature it grows at (the Nakaya diagram, 1930s, as summarised by
  // Libbrecht; regimes from memory, not re-checked tonight): 0 to -4 C plates, -4 to -10 C columns, -10 to -22 C plates (the classic
  // snowflake star when wetter), colder: columns again. Plate = the basal faces slow; column = the prism faces slow.
  ice: (o = {}) => { const T = o.temperature ?? -15, F = [];
    const plate = T > -4 ? 1 : T > -10 ? 0 : T > -22 ? 1 : 0, basal = plate ? 0.25 : 1.6, prism = plate ? 1.0 : 0.45;   // sharp borders: a simplification
    for (let k = 0; k < 6; k++) { const a = k * 60 * deg; F.push({ name: 'prism', n: [Math.cos(a), 0, Math.sin(a)], rate: () => prism }); }
    for (const up of [1, -1]) F.push({ name: 'basal', n: [0, up, 0], rate: () => basal });
    return F; },
};

// A salt dissolves better in hot water. Fill hot water with as much as it takes, let it cool, and the water can no longer hold it all:
// the extra comes out onto whatever crystal is there. Slow cooling = only a little past saturated at any moment = big clean crystals;
// fast cooling = far past saturated = the fast faces catch up (and in a real jar, lots of small crystals).
// SOLUBILITY of potassium alum, grams per 100 g of water (Wikipedia "Alum", its solubility table, found by search Nov 20 2026):
// 0 C 3.90, 10 C 9.52, 50 C 44.11, 80 C 134.47, 100 C 357.48. Sources disagree (Wikipedia's potassium alum page: 14.00 g/100 mL at 20.5 C;
// WikiChem 11.4 at 20 C; a supplier 5.7 at 0 C): this one table, interpolated on the log, gives 13.97 at 20 C. Alum density 1.725 g/cm3 (from memory).
export const SOLUBILITY = { alum: { table: [[0, 3.90], [10, 9.52], [50, 44.11], [80, 134.47], [100, 357.48]], density: 1.725, habit: 'alum', source: 'Wikipedia "Alum" solubility table (mass basis)' } };
export function solubility(salt, T) { const tb = SOLUBILITY[salt].table; if (T <= tb[0][0]) return tb[0][1]; for (let i = 1; i < tb.length; i++) if (T <= tb[i][0]) { const [t0, c0] = tb[i - 1], [t1, c1] = tb[i], k = (T - t0) / (t1 - t0); return Math.exp(Math.log(c0) + (Math.log(c1) - Math.log(c0)) * k); } return tb.at(-1)[1]; }
/** cool a saturated solution and grow one seed in it. water (g), from / to (C), tau (minutes: how fast the jar cools, Newton's law),
 *  hours, seed (mm), share (how much of what comes out lands on OUR crystal; the rest on the jar and other crystals), kg: growth
 *  speed g/cm2/s per unit supersaturation (TUNED so a seed on a thread reaches about a centimetre overnight; not sourced). */
export function coolGrow(o = {}) {
  const salt = o.salt ?? 'alum', S = SOLUBILITY[salt], Wg = o.water ?? 100, T0 = o.from ?? 50, T1 = o.to ?? 20, tau = (o.tau ?? 45) * 60, end = (o.hours ?? 12) * 3600, share = o.share ?? 0.1, kg = o.kg ?? 6e-3;
  let dissolved = solubility(salt, T0) * Wg / 100, m = S.density * (o.seed ?? 1) ** 3 * 1e-3 * Math.SQRT2 / 3, others = 0;    // g; seed = an octahedron of that edge (mm)
  const curve = []; let peak = 0, sumS = 0, nS = 0;
  for (let t = 0; t <= end; t += 5) { const T = T1 + (T0 - T1) * Math.exp(-t / tau), cs = solubility(salt, T) * Wg / 100, sigma = Math.max(0, (dissolved - cs) / cs);
    const edge = Math.cbrt(m / S.density * 3 / Math.SQRT2), A = 2 * Math.sqrt(3) * edge * edge;              // cm
    const dm = kg * A * sigma * 5, dOthers = dm * (1 - share) / share;                                       // what lands on us, and on everything else
    const take = Math.min(dm + dOthers, Math.max(0, dissolved - cs)); m += take * share; others += take * (1 - share); dissolved -= take;
    if (sigma > peak) peak = sigma; if (T > T1 + 0.5) { sumS += sigma; nS++; }
    if (t % 600 === 0) curve.push({ t, T: +T.toFixed(2), sigma: +sigma.toFixed(4), grams: +m.toFixed(4) }); }
  const edge = Math.cbrt(m / S.density * 3 / Math.SQRT2) * 10;   // mm
  return { salt, from: T0, to: T1, tau: tau / 60, hours: end / 3600, grams: m, edgeMm: edge, peakSupersaturation: peak, meanSupersaturation: nS ? sumS / nS : 0, leftDissolved: dissolved, onEverythingElse: others, curve };
}

// clip a convex polygon soup (a big cube) by each plane n.x <= d; returns convex polyhedron faces as polygons
function clipPoly(poly, n, d) { const out = []; for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length];
  const da = a[0] * n[0] + a[1] * n[1] + a[2] * n[2] - d, db = b[0] * n[0] + b[1] * n[1] + b[2] * n[2] - d;
  if (da <= 0) out.push(a); if ((da < 0) !== (db < 0) && da !== db) { const t = da / (da - db); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]); } }
  return out; }
export function grow(habit = 'quartz', o = {}) {
  let cooled = null;
  if (o.cooling) { cooled = coolGrow(o.cooling); o = { ...o, supersaturation: Math.min(1, cooled.peakSupersaturation / 0.3), size: cooled.edgeMm / 1000 * Math.SQRT2 }; }   // the dial reads the jar: peak 30% past saturated = full stubby; size = the octahedron's tip-to-tip
  const s = Math.max(0, Math.min(1, o.supersaturation ?? 0.3)), time = o.time ?? 1, F = (typeof habit === 'string' ? HABITS[habit](o) : habit).map(f => ({ ...f, d: f.rate(s) * time }));
  const B = 10 * Math.max(...F.map(f => f.d)); let faces = [];
  const cube = [[[1, 0, 0], B], [[-1, 0, 0], B], [[0, 1, 0], B], [[0, -1, 0], B], [[0, 0, 1], B], [[0, 0, -1], B]];
  const all = [...cube.map(([n, d]) => ({ name: 'box', n, d })), ...F];
  for (const f of F) {   // each crystal face's polygon: a big square on its plane, cut by every other plane
    const n = f.n, u = Math.abs(n[1]) < 0.9 ? [-n[2], 0, n[0]] : [1, 0, 0], ul = Math.hypot(...u), U = u.map(v => v / ul), W = [n[1] * U[2] - n[2] * U[1], n[2] * U[0] - n[0] * U[2], n[0] * U[1] - n[1] * U[0]];
    const c = n.map(v => v * f.d); let poly = [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([a, b]) => [c[0] + (U[0] * a + W[0] * b) * B, c[1] + (U[1] * a + W[1] * b) * B, c[2] + (U[2] * a + W[2] * b) * B]);
    for (const g of all) { if (g === f) continue; poly = clipPoly(poly, g.n, g.d); if (poly.length < 3) break; }
    if (poly.length >= 3) faces.push({ name: f.name, n, poly }); }
  // scale to size (the longest extent) if asked
  let mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9]; for (const f of faces) for (const p of f.poly) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], p[k]); mx[k] = Math.max(mx[k], p[k]); }
  const ext = Math.max(...mx.map((v, k) => v - mn[k])), sc = o.size ? o.size / ext : 1;
  const pos = [], idx = [], out = [];
  for (const f of faces) { const base = pos.length / 3; for (const p of f.poly) pos.push(p[0] * sc, p[1] * sc, p[2] * sc);
    for (let i = 1; i < f.poly.length - 1; i++) idx.push(base, base + i, base + i + 1);
    let A = 0; for (let i = 1; i < f.poly.length - 1; i++) { const a = f.poly[0], b = f.poly[i], c = f.poly[i + 1], ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      A += Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2; }
    out.push({ name: f.name, n: f.n, area: A * sc * sc }); }
  return { pos, idx, faces: out, size: ext * sc, supersaturation: s, time, cooled };
}
