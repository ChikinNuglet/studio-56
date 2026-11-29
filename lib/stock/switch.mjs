// switch.mjs: THE SILICON SWITCH, Studio 56's transistor (shelf piece; GENERIC: any circuit, gate, memory or processor built in the studio).
// Made by Claude (Opus) Nov 25 2026 inside the memory chip (the studio research notes (not shipped)); moved onto the shelf Nov 26 2026

// The memory chip now takes its switches from here.
//
// WHAT IT DOES
//   One switch = silicon with an SiO2 gate (a MOSFET). Put a voltage on its gate and current flows between its other two ends, or doesn't,
//   or leaks a little in between. idsN(...) for an n switch, idsP(...) for a p switch. With these you build NAND gates, inverters, flip-flops,
//   memory cells and processors (the drawn processor, the memory chip). nand/and/not give the same gates at the logic level, for speed.
//   mismatchSigma(W, L): how far real switches of that size differ from each other (Pelgrom's law), for a seeded spread.
//
// ITS RULES
//   - One smooth law for on, off and the leaky in-between: the symmetric EKV MOSFET law, plus first-order velocity saturation.
//   - Material numbers (sources: the studio research notes (not shipped)): electron inversion mobility 400 cm2/Vs (handbook 400-700, low end);
//     holes 1/3 (APPROX); saturation velocities 1.0e5 / 8.0e4 m/s; body factor 1.4 (~84 mV/decade, APPROX); Pelgrom 3.5 mV.um (UNVERIFIED);
//     SiO2 relative permittivity 3.9; 300 K.
//   - Two device kinds: 'thick' (oxide 5 nm, threshold 0.8 V: access switches, ASSUMED) and 'thin' (2.5 nm, 0.4 V: logic, ASSUMED).
//     Pass your own { tox, Vt } instead of a name for any other switch.
//   - Sizes W, L in metres. Voltages in volts. Current in amps, drain -> source positive (symmetric: negative flows the other way).
//
// ENERGY BOOKS: a switch only passes charge; the circuit that uses it keeps the books (charge drawn from each supply x its voltage). The memory
//   chip does: energy per bit per read 42 fJ (real HBM2 study 112 fJ).
//
// HOW TO TEST WITH IT
//   import { idsN, idsP, nand } from '<stock>/switch.mjs';   idsN(1.2, 1.2, 0, 0.4e-6, 0.1e-6, 'thin', 0)   // on: ~ hundreds of uA
//   Bench test: node lib/stock/control/switch-test.mjs (off leaks ~nothing, on conducts, it falls ~a decade per n*60 mV below
//   threshold, n and p mirror each other, current reverses with the ends swapped, an inverter built of one n + one p flips, NAND truth table).

const q = 1.602176634e-19, kB = 1.380649e-23, eps0 = 8.8541878128e-12;
export const MAT = {
  T: 300, epsSiO2: 3.9,
  mu_n: 0.040, mu_p: 0.040 / 3,          // m^2/Vs: electron inversion mobility 400 cm2/Vs (handbook 400-700, low end); holes 1/3 (APPROX)
  vsat_n: 1.0e5, vsat_p: 8.0e4,          // m/s: silicon saturation velocities (textbook; holes APPROX)
  n: 1.4,                                // body factor (subthreshold slope n x 60 mV/dec ~ 84 mV/dec) APPROX
  A_VT: 3.5e-3 * 1e-6,                   // V.m  Pelgrom 3.5 mV.um (CMOS65 NMOS, UNVERIFIED)
};
const VT = kB * MAT.T / q;
// device kinds. thick = access/equalizer/column switches (gate sees the pumped 2.5 V); thin = sense amp + its drivers.
export const KIND = {
  thick: { tox: 5e-9, Vt: 0.8 },         // ASSUMED (exact DRAM values not found; source says only "thicker" and "high threshold")
  thin: { tox: 2.5e-9, Vt: 0.4 },        // ASSUMED (typical logic-ish values)
};
const sp = (z) => (z > 40 ? z : Math.log1p(Math.exp(z)));
const F = (x) => { const s = sp(x / 2); return s * s; };
const kindOf = (kind) => (typeof kind === 'string' ? KIND[kind] : kind);
/** current flowing drain -> source through an n switch (symmetric: negative means source -> drain) */
export function idsN(vg, vd, vs, W, L, kind, dVt) {
  const k = kindOf(kind), Cox = MAT.epsSiO2 * eps0 / k.tox, Is = 2 * MAT.n * MAT.mu_n * Cox * (W / L) * VT * VT;
  const vp = (vg - (k.Vt + dVt)) / MAT.n, i = Is * (F((vp - vs) / VT) - F((vp - vd) / VT));
  return i / (1 + Math.abs(vd - vs) / (2 * MAT.vsat_n / MAT.mu_n * L));
}
/** p switch, body at vb: mirror the voltages around the body, same law with hole numbers */
export function idsP(vg, vd, vs, W, L, kind, dVt, vb) {
  const k = kindOf(kind), Cox = MAT.epsSiO2 * eps0 / k.tox, Is = 2 * MAT.n * MAT.mu_p * Cox * (W / L) * VT * VT;
  const g = vb - vg, d = vb - vd, s = vb - vs, vp = (g - (k.Vt + dVt)) / MAT.n, i = Is * (F((vp - s) / VT) - F((vp - d) / VT));
  return -i / (1 + Math.abs(vd - vs) / (2 * MAT.vsat_p / MAT.mu_p * L));
}
/** Pelgrom: the spread (V, one sigma) of a switch's threshold for its size */
export const mismatchSigma = (W, L) => MAT.A_VT / Math.sqrt(W * L);
// logic level: the NAND gate and what it builds (the drawn processor's one kind of gate)
export const nand = (a, b) => 1 - (a & b);
export const and = (a, b) => nand(nand(a, b), nand(a, b));
export const not = (a) => nand(a, a);
