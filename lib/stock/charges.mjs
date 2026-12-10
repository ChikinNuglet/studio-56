

export const C = { e: 1.602176634e-19, c: 299792458, mp: 1.67262192369e-27, me: 9.1093837015e-31, eV: 1.602176634e-19 };

// The particles on the shelf (charge in units of e, mass in kg). H2+ is two protons sharing one electron (Lawrence's 1931 ion);
// its binding energy (~16 eV) changes its mass by one part in a hundred million, so it is left out.
export const KINDS = {
  proton: { q: 1, m: C.mp, made: 'a hydrogen nucleus' },
  'H2+': { q: 1, m: 2 * C.mp + C.me, made: 'a hydrogen molecule that lost one electron (Lawrence & Livingston 1931)' },
  electron: { q: -1, m: C.me, made: 'the light negative charge' },
  deuteron: { q: 1, m: 3.3435837724e-27, made: 'heavy hydrogen nucleus (CODATA 2018)' },
};

export function particle(kind, { pos = [0, 0, 0], vel = [0, 0, 0] } = {}) {
  const k = KINDS[kind]; if (!k) throw new Error('charges.particle: unknown kind ' + kind);
  return { kind, q: k.q * C.e, m: k.m, x: [...pos], v: [...vel], warned: false };
}

// The spin rate a charge has in a magnetic field: f = qB / (2 pi m). Famous for NOT depending on speed (why a cyclotron works).
export const cycFreq = (kind, B) => Math.abs(KINDS[kind].q * C.e) * B / (2 * Math.PI * KINDS[kind].m);

// A magnetic field in space: uniform, pointing straight up (z), filling a disc of radius `r` (the magnet's poles); zero outside.
export function uniformB(tesla, { r = Infinity } = {}) { return (x) => (Math.hypot(x[0], x[1]) <= r ? [0, 0, tesla] : [0, 0, 0]); }

// The flipping electric field across the gap between the two dees. The gap is the thin strip |x| < gap/2 (all y); inside the dees
// (everywhere else) there is no electric field, because a hollow metal box shields its inside. Across the gap: E = V(t) / gap,
// pointing along x, with V(t) = volts * cos(2 pi hz t + phase).
export function gapField({ volts, gap, hz, phase = 0 }) {
  const w = 2 * Math.PI * hz;
  return (x, t) => (Math.abs(x[0]) < gap / 2 ? [volts * Math.cos(w * t + phase) / gap, 0, 0] : [0, 0, 0]);
}

const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

// One Boris step. E and B are functions (E(x, t), B(x)); either may be null. No air: nothing else acts.
export function step(p, dt, t, E, B) {
  const k = p.q * dt / (2 * p.m);
  const e = E ? E(p.x, t + dt / 2) : [0, 0, 0], b = B ? B(p.x) : [0, 0, 0];
  const vm = [p.v[0] + k * e[0], p.v[1] + k * e[1], p.v[2] + k * e[2]];          // half the electric push
  const tt = [k * b[0], k * b[1], k * b[2]], t2 = tt[0] ** 2 + tt[1] ** 2 + tt[2] ** 2, s = tt.map((c) => 2 * c / (1 + t2));
  const vp = cross(vm, tt), v1 = [vm[0] + vp[0], vm[1] + vp[1], vm[2] + vp[2]], v2 = cross(v1, s);
  const vr = [vm[0] + v2[0], vm[1] + v2[1], vm[2] + v2[2]];                         // the magnetic turn (a pure rotation: speed kept)
  p.v = [vr[0] + k * e[0], vr[1] + k * e[1], vr[2] + k * e[2]];                    // the other half of the electric push
  p.x = [p.x[0] + p.v[0] * dt, p.x[1] + p.v[1] * dt, p.x[2] + p.v[2] * dt];
  if (!p.warned && Math.hypot(...p.v) > 0.05 * C.c) { p.warned = true; console.warn('charges: over 5% of light speed; plain motion is getting less honest'); }
  return p;
}

export const energyJ = (p) => 0.5 * p.m * (p.v[0] ** 2 + p.v[1] ** 2 + p.v[2] ** 2);
export const energyEV = (p) => energyJ(p) / C.eV;
export const radius = (p) => Math.hypot(p.x[0], p.x[1]);
// The radius a charge of kinetic energy K (eV) circles at in field B: r = sqrt(2 m K) / (q B).
export const radiusFor = (kind, B, KeV) => Math.sqrt(2 * KINDS[kind].m * KeV * C.eV) / (Math.abs(KINDS[kind].q * C.e) * B);
