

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
