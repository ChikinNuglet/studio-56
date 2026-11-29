// temperature.mjs: HOT AND COLD, Studio 56's temperature dial (team The Drip Line, the builder, Nov 20 2026 night; GENERIC, reuse anywhere).

//
// WHAT IT DOES
//  - PHASES: every shelf material that has a real melting / boiling / burning point, with where the number came from. Turn the dial
//    (degrees C) and stateAt(material, T) says what it is now: solid, liquid, gas, or that it chars/burns/softens instead of melting.
//  - WATER across the dial: ice below 0 C (stock material 'ice', a SOLID, 917 kg/m3, so it floats), water from 0 to 100 C (stock/water.mjs,
//    a LIQUID; thicker when cold), and at 100 C it BOILS: the temperature stops climbing while the heat goes into turning it to steam.
//    Steam is gas.mjs's: boil() hands over HOW MUCH leaves (kg/s) and where, and nothing more (the door left open).
//  - HEAT MOVES by conduction (Fourier's law), solved with the enthalpy method (each bit stores its heat; ice that is half melted sits at
//    0 C until the latent heat is paid), on an axisymmetric grid: a cup seen cut in half from the side, the camera's own view.
//
//   import { PHASES, stateAt, cupFreeze, kettle, boilingPoint, WATER_HEAT } from '../stock/temperature.mjs';
//   stateAt('paraffin wax', 70)          -> { phase: 'liquid', ... }
//   const run = cupFreeze({ ml: 250, air: -18, h: 15 });   run.frames[i] = { t, ice: fraction, T: grid }
//   kettle({ litres: 1, watts: 2000, from: 20 })           -> seconds to the boil, steam kg/s after (for gas.mjs)

const C2K = 273.15;
// ---- water's heat numbers (rule 13). Searched Nov 20 2026: latent heats confirmed in physics textbooks (OpenStax College Physics, ch. 14.3:
//      334 kJ/kg; 2256 kJ/kg at 100 C, Wikipedia's table 2264.7); ice's specific heat 2.108 kJ/kgK (Engineering ToolBox, found by search).
//      Conductivities 0.598 (water, 20 C) and 2.22 W/mK (ice, 0 C) and water's 4.186 kJ/kgK: standard table values from memory, NOT re-checked. ----
export const WATER_HEAT = {
  melt: 0, boil: 100,              // C at 1 atm
  Lf: 334e3, Lv: 2256e3,           // J/kg
  cWater: 4186, cIce: 2108,        // J/kgK
  kWater: 0.598, kIce: 2.22,       // W/mK
  rhoWater: 999.8, rhoIce: 917,    // kg/m3 at 0 C (999.84 confirmed by search; ice from materials.mjs)
  source: 'OpenStax College Physics 14.3 (latent heats), Engineering ToolBox (ice c), CRC tables from memory (k, water c)',
};
/** density of liquid water at T C (a smooth fit to the CRC table, from memory: peaks at 3.98 C, 999.97; 998.2 at 20 C; 958.4 at 100 C) */
export function waterDensity(T) { const d = T - 3.98; return 999.97 - 0.007376 * d * d + 2.986e-5 * d * d * d; }   // fitted here through 999.97 (3.98 C), 998.2 (20), 958.4 (100); 987.3 at 50 vs the table's 988.0
/** viscosity of liquid water at T C, Pa s: the Vogel equation fit mu = A 10^(B / (T - C)), A = 2.414e-5 Pa s, B = 247.8 K, C = 140 K (a standard fit, from memory) */
export function waterViscosity(T) { return 2.414e-5 * Math.pow(10, 247.8 / (T + C2K - 140)); }
/** the temperature water boils at under a given pressure (Pa): the Antoine equation, water 1-100 C: log10(P mmHg) = 8.07131 - 1730.63 / (233.426 + T)
 *  (NIST-style constants, from memory). 101325 Pa -> 100.0 C; on a mountain at 70 kPa it boils near 90 C: "pressurize the room" works both ways. */
export function boilingPoint(Pa = 101325) { const mmHg = Pa / 133.322; return 1730.63 / (8.07131 - Math.log10(mmHg)) - 233.426; }

// ---- THE PHASE LIST: what each shelf material does when heated. Names match materials.mjs. 'from memory' = a standard handbook value Claude
//      knows but did NOT look up tonight (rule 13 says look it up: these are logged as a gap to check, tools/gaps.py). ----
export const PHASES = {
  'ice':            { melt: 0, boil: 100, becomes: 'water', note: 'melts to water (stock/water.mjs); latent heat 334 kJ/kg', source: 'searched (see WATER_HEAT)' },
  'water':          { freeze: 0, boil: 100, becomes: 'ice / steam', note: 'boils at 100 C at sea level (boilingPoint(Pa) for others); steam: see gas.mjs', source: 'searched' },
  'paraffin wax':   { melt: [46, 68], boil: 370, note: 'melts over a range (a mix of chain lengths); flashes / burns before a clean boil', source: 'from memory (handbook range)' },
  'copper':         { melt: 1085, boil: 2562, source: 'from memory (CRC)' },
  'aluminium':      { melt: 660, boil: 2470, source: 'from memory (CRC)' },
  'steel':          { melt: [1425, 1540], note: 'carbon steel melts over a range; glows red from ~500 C', source: 'from memory' },
  'steel wire':     { melt: [1425, 1540], source: 'as steel, from memory' },
  'cast iron':      { melt: [1150, 1200], source: 'from memory' },
  'wrought iron':   { melt: [1480, 1540], source: 'from memory' },
  'glass':          { softens: [600, 720], note: 'no sharp melt: soda-lime glass sags (works ~1000 C)', source: 'from memory' },
  'lead crystal':   { softens: [550, 650], source: 'from memory (rough)' },
  'HDPE plastic':   { melt: [120, 135], burns: 340, source: 'from memory' },
  'rubber':         { burns: 260, note: 'natural rubber does not melt cleanly: goes sticky, then breaks down', source: 'from memory (rough)' },
  'foam':           { burns: 250, note: 'polyurethane foam: chars and burns', source: 'from memory (rough)' },
  'granite':        { melt: [1215, 1260], source: 'from memory' },
  'marble':         { decomposes: 825, note: 'calcium carbonate gives off CO2 (quicklime) before melting', source: 'from memory' },
  'limestone':      { decomposes: 825, source: 'as marble, from memory' },
  'pine':           { burns: 300, note: 'wood chars from ~250 C, ignites ~300 C; never melts', source: 'from memory (rough)' },
  'oak':            { burns: 300, source: 'as pine, from memory' },
  'printer paper':  { burns: 233, note: 'the famous 451 F', source: 'from memory' },
  'cotton':         { burns: 255, source: 'from memory (rough)' },
  'modelling clay': { softens: [30, 50], note: 'oil-based plasticine goes soft and smeary when warm, stiff when cold (NOT the clay law: logged)', source: 'from memory (rough)' },
};
/** what a material is at T C */
export function stateAt(name, T) {
  const P = PHASES[name]; if (!P) return { phase: 'unknown', note: 'no temperature numbers for "' + name + '" yet (logged gap)' };
  const lo = v => Array.isArray(v) ? v[0] : v, hi = v => Array.isArray(v) ? v[1] : v;
  if (name === 'water' || name === 'ice') { const b = boilingPoint(); return T < 0 ? { phase: 'solid', form: 'solid', material: 'ice' } : T < b ? { phase: 'liquid', form: 'liquid', material: 'water', viscosity: waterViscosity(T), density: waterDensity(T) } : { phase: 'gas', form: 'gas (stock/gas.mjs: steam, condenses to cloud)', material: 'steam' }; }
  if (P.burns != null && T >= P.burns && (P.melt == null || T < lo(P.melt))) return { phase: 'burns', form: 'fire (stock/fire.mjs: it breaks down to gas and the gas burns)', note: P.note };
  if (P.decomposes != null && T >= P.decomposes) return { phase: 'decomposes', note: P.note };
  if (P.softens != null) return T < lo(P.softens) ? { phase: 'solid' } : T < hi(P.softens) ? { phase: 'softening', note: P.note } : { phase: 'soft / sagging', note: P.note };
  if (P.boil != null && T >= P.boil) return { phase: 'gas' };
  if (P.melt != null) return T < lo(P.melt) ? { phase: 'solid' } : T < hi(P.melt) ? { phase: 'melting', fraction: (T - lo(P.melt)) / Math.max(1e-9, hi(P.melt) - lo(P.melt)) } : { phase: 'liquid' };
  return { phase: 'solid' };
}
/** does a lump float, and how deep does it sit? (Archimedes) -> share of it under the surface */
export function floats(rhoThing, rhoLiquid = 999.8) { return { floats: rhoThing < rhoLiquid, under: Math.min(1, rhoThing / rhoLiquid) }; }

// ================================================================================================================================
// HEAT MOVING: an enthalpy-method conduction solver on an axisymmetric (r, z) grid: a cup of water cut in half, seen from the side.
//   H per cell (J/m3, measured from ice at 0 C): H < 0 ice colder than 0; 0..rho Lf melting (sits at 0 C); above: water warmer than 0.
//   The outside loses heat to the air through a film (h, W/m2K: still air ~5-10, a fan freezer ~15-25; a textbook range from memory: THE dial).
// ================================================================================================================================
const W = WATER_HEAT, RHO = W.rhoWater;
const Tof = H => H < 0 ? H / (RHO * W.cIce) : H <= RHO * W.Lf ? 0 : (H - RHO * W.Lf) / (RHO * W.cWater);
const Hof = T => T < 0 ? T * RHO * W.cIce : RHO * W.Lf + T * RHO * W.cWater;
const fracLiquid = H => H <= 0 ? 0 : H >= RHO * W.Lf ? 1 : H / (RHO * W.Lf);
const kOf = H => { const f = fracLiquid(H); return W.kIce * (1 - f) + W.kWater * f; };
/** cool (or warm) a cup of water. ml, radius (m), start C, air C, h W/m2K, n cells across. Returns frames every `every` seconds. */
export function cupFreeze(o = {}) {
  const ml = o.ml ?? 250, R = o.radius ?? 0.035, Hgt = ml * 1e-6 / (Math.PI * R * R), nr = o.n ?? 14, dr = R / nr, nz = Math.max(4, Math.round(Hgt / dr)), dz = Hgt / nz;
  const air = o.air ?? -18, h = o.h ?? 15, T0 = o.from ?? 20, every = o.every ?? 600, end = o.seconds ?? 8 * 3600;
  const H = new Float64Array(nr * nz).fill(Hof(T0)), id = (i, j) => i + nr * j, frames = [];
  const dt = 0.2 * Math.min(dr, dz) ** 2 * RHO * W.cIce / W.kIce;      // stable explicit step (ice conducts best and stores least)
  let t = 0, nextF = 0, frozenAt = null;
  const iceFrac = () => { let s = 0, v = 0; for (let j = 0; j < nz; j++) for (let i = 0; i < nr; i++) { const ri = (i + 0.5) * dr, dv = ri; s += (1 - fracLiquid(H[id(i, j)])) * dv; v += dv; } return s / v; };
  const snap = () => frames.push({ t: Math.round(t), ice: +iceFrac().toFixed(4), T: Array.from(H, Tof).map(x => +x.toFixed(2)), liquid: Array.from(H, fracLiquid).map(x => +x.toFixed(3)) });
  const dH = new Float64Array(nr * nz);
  while (t <= end) {
    if (t >= nextF) { snap(); nextF += every; }
    dH.fill(0);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nr; i++) { const n = id(i, j), Tn = Tof(H[n]), k = kOf(H[n]), ri = (i + 0.5) * dr, V = ri * dr * dz;   // per radian
      // radial neighbour (outward face at r_i + dr/2)
      const ro = (i + 1) * dr;
      if (i + 1 < nr) { const m = id(i + 1, j), km = 2 * k * kOf(H[m]) / (k + kOf(H[m])), q = km * (Tof(H[m]) - Tn) / dr * ro * dz; dH[n] += q / V; dH[m] -= q / ((i + 1.5) * dr * dr * dz); }
      else { const U = 1 / (1 / h + dr / 2 / k), q = U * (air - Tn) * ro * dz; dH[n] += q / V; }               // the side wall to the air
      // vertical neighbour
      if (j + 1 < nz) { const m = id(i, j + 1), km = 2 * k * kOf(H[m]) / (k + kOf(H[m])), q = km * (Tof(H[m]) - Tn) / dz * ri * dr; dH[n] += q / V; dH[m] -= q / V; }
      else { const U = 1 / (1 / h + dz / 2 / k), q = U * (air - Tn) * ri * dr; dH[n] += q / V; }                 // the open top to the air
      if (j === 0) { const U = 1 / (1 / (o.hBottom ?? h) + dz / 2 / k), q = U * (air - Tn) * ri * dr; dH[n] += q / V; } }   // the bottom (on a shelf)
    for (let n = 0; n < H.length; n++) H[n] += dt * dH[n];
    t += dt; if (frozenAt === null && iceFrac() > 0.999) frozenAt = Math.round(t);
    if (frozenAt !== null && t > frozenAt + (o.after ?? 0) && t >= nextF) { snap(); break; } }
  return { ml, radius: R, height: Hgt, nr, nz, air, h, from: T0, dt, frozenAt, frames };
}
/** 1D slab frozen from one face held at Tw < 0 (start at 0 C): where the ice front is after t seconds (for the Stefan / Neumann check). */
export function slabFreeze(o = {}) {
  const L = o.length ?? 0.05, n = o.n ?? 100, dx = L / n, Tw = o.wall ?? -10, H = new Float64Array(n).fill(RHO * W.Lf), end = o.seconds ?? 3600;
  const dt = 0.2 * dx * dx * RHO * W.cIce / W.kIce; let t = 0;
  while (t < end) { const q = new Float64Array(n + 1);
    q[0] = 2 * kOf(H[0]) * (Tw - Tof(H[0])) / dx;
    for (let i = 0; i + 1 < n; i++) { const k = 2 * kOf(H[i]) * kOf(H[i + 1]) / (kOf(H[i]) + kOf(H[i + 1])); q[i + 1] = -k * (Tof(H[i + 1]) - Tof(H[i])) / dx; }   // q[i] = heat flowing +x across face i
    for (let i = 0; i < n; i++) H[i] += dt * (q[i] - q[i + 1]) / dx; t += dt; }
  let front = 0; for (let i = 0; i < n; i++) front += (1 - fracLiquid(H[i])) * dx; return { front, t };
}
/** Neumann's exact answer for that slab: front = 2 lam sqrt(alpha_ice t), lam from lam e^lam^2 erf(lam) = St / sqrt(pi), St = c_ice (0 - Tw) / Lf */
export function neumannFront(Tw, t) {
  const St = W.cIce * (0 - Tw) / W.Lf, a = W.kIce / (RHO * W.cIce), erf = x => { const s = Math.sign(x), y = Math.abs(x), tt = 1 / (1 + 0.3275911 * y); return s * (1 - (((((1.061405429 * tt - 1.453152027) * tt) + 1.421413741) * tt - 0.284496736) * tt + 0.254829592) * tt * Math.exp(-y * y)); };
  let lo = 1e-6, hi = 2; for (let i = 0; i < 80; i++) { const m = (lo + hi) / 2; if (m * Math.exp(m * m) * erf(m) < St / Math.sqrt(Math.PI)) lo = m; else hi = m; }
  return 2 * lo * Math.sqrt(a * t);
}
/** a kettle: litres of water from `from` C on `watts` (all of it into the water; real kettles lose ~10-20%: the efficiency dial).
 *  Returns seconds to the boil, then the steam it gives off: kg/s (gas.mjs's input), and seconds to boil dry. */
export function kettle(o = {}) {
  const L = o.litres ?? 1, P = (o.watts ?? 2000) * (o.efficiency ?? 1), T0 = o.from ?? 20, Tb = boilingPoint(o.pressure ?? 101325), m = L * waterDensity(T0) / 1000;
  const toBoil = m * W.cWater * (Tb - T0) / P, steam = P / W.Lv;
  return { boilsAt: +Tb.toFixed(2), secondsToBoil: toBoil, steamKgPerS: steam, secondsToBoilDry: m / steam, steam: { kgPerS: steam, at: 'the water surface', T: Tb, handTo: 'gas.mjs (not built here)' } };
}
