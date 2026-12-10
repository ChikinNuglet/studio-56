// slender-reactive.mjs: THE WATER'S REACTIVE PUSH ON A SLENDER CHAIN WHOSE SECTIONS TURN (GENERIC; no animal in it).
// Studio 56 shelf piece (Dec 4 2026, The Chalk Pond, water fix, Builder 1 of 3). Pure functions, no imports; copy it unchanged into any engine.
//
// What it is: a slender body (a rod, an eel-like toy, a hose, a towed cable, a swimmer) as a planar chain of nodes, each carrying the water
// it drags sideways ("added mass", per section rho pi b^2, b = half its span across the motion). The water's sideways momentum per node is
//   P_k = madd_k (v_k . n_k) n_k
// and the water pushes back with its rate of change, following the section as it moves AND turns.
// RECEIPT [THEORY, SOURCED]: Eloy & Michelin 2025, J. Fluid Mech. 1009 A72, doi 10.1017/jfm.2025.325 (arXiv 2409.20162v2, CC BY 4.0):
//   local force eq 3.2 p.5   f = -d/dt(m v n) + (m u v n)' - 1/2 (m v^2 t)'   ;  m = rho pi b^2 eq 2.7 p.4 ;  whole body + tail term eq 3.4 p.6.
//   (Lighthill 1971 Proc R Soc B 179:125 and Candelier et al. 2011 JFM 674:196 cited THROUGH that paper, not opened: GAP.)
// [OURS] On an inextensible chain, eq 3.2 without its end terms = Lagrange's equations of the store sum 1/2 madd (v.n)^2 (virtual-work identity,
//   written out in the studio research notes (not shipped)). So the part a solver must ADD when it already
//   keeps madd n (n.a) in its mass matrix is: a node force  F_k = madd_k alphadot_k [ (v.u) n + (v.n) u ]  (n turning: ndot = -alphadot u)
//   and a moment on the node's section angle  mu_k = -madd_k (v.n)(v.u)  (the interior part of eq 3.2's flux term; a Munk-type moment).
// NOT in here on purpose: the end (tail) term  [m u v n - 1/2 m v^2 t] at the tail  (momentum shed into a wake): tailTerm() computes it so a
//   caller can LOOK at it; nothing adds it. Limits (THEORY): slender, slowly varying sections, curvature << 1/b; no viscosity (drag is separate).
//
// Conventions: node k has velocity (vx, vy); its section angle a_k (the link it rides on); u = (cos a, sin a) along, n = (-sin a, cos a) across.

/** added mass of one section [kg]: rho pi (span/2)^2 ds  (eq 2.7 with b = span/2) [SOURCED] */
export function sectionAddedMass(rho, span, ds) { return rho * Math.PI * (span / 2) ** 2 * ds; }

/** the water's sideways momentum held by each node: P_k = madd (v.n) n. Returns { px, py } summed, and per node. [SOURCED p.5] */
export function carriedMomentum(madd, vx, vy, ang) {
  let px = 0, py = 0; const per = [];
  for (let k = 0; k < madd.length; k++) { const nx = -Math.sin(ang[k]), ny = Math.cos(ang[k]), vn = vx[k] * nx + vy[k] * ny; const a = madd[k] * vn * nx, b = madd[k] * vn * ny; px += a; py += b; per.push([a, b]); }
  return { px, py, per };
}

/** the turning part a mass-matrix solver is missing: per node force (fx, fy) and per node section moment mu. [OURS from SOURCED eq 3.2] */
export function turningPush(madd, vx, vy, ang, angDot) {
  const fx = new Float64Array(madd.length), fy = new Float64Array(madd.length), mu = new Float64Array(madd.length);
  for (let k = 0; k < madd.length; k++) {
    const ma = madd[k]; if (ma === 0) continue;
    const ux = Math.cos(ang[k]), uy = Math.sin(ang[k]), nx = -uy, ny = ux, vn = vx[k] * nx + vy[k] * ny, vu = vx[k] * ux + vy[k] * uy, w = ma * angDot[k];
    fx[k] = w * (vu * nx + vn * ux); fy[k] = w * (vu * ny + vn * uy); mu[k] = -ma * vn * vu;
  }
  return { fx, fy, mu };
}

/** its power [W]: sum F.v + mu * angDot (for a ledger: the 'reactive' account). */
export function turningPower(push, vx, vy, angDot) { let p = 0; for (let k = 0; k < vx.length; k++) p += push.fx[k] * vx[k] + push.fy[k] * vy[k] + push.mu[k] * angDot[k]; return p; }

/** LOOK ONLY (not added anywhere): Lighthill's end term at one end, [m u v n - 1/2 m v^2 t] (eq 3.4); sign +1 at the tail, -1 at the head. */
export function tailTerm(mPerLength, vx, vy, ang, sign = 1) {
  const ux = Math.cos(ang), uy = Math.sin(ang), nx = -uy, ny = ux, u = vx * ux + vy * uy, v = vx * nx + vy * ny;
  return { fx: sign * (mPerLength * u * v * nx - 0.5 * mPerLength * v * v * ux), fy: sign * (mPerLength * u * v * ny - 0.5 * mPerLength * v * v * uy) };
}

export const RECEIPTS = {
  force: 'Eloy & Michelin 2025 JFM 1009 A72 eq 3.2 (doi 10.1017/jfm.2025.325; arXiv 2409.20162v2, CC BY 4.0) [THEORY SOURCED]',
  addedMass: 'same, eq 2.7 (m = rho pi b^2) [SOURCED]',
  chainForm: 'Lagrange of sum 1/2 madd (v.n)^2 = eq 3.2 without end terms (the studio math library notes, not shipped) [OURS]',
  notAdded: 'tail / head end term of eq 3.4 [GAP: a later door]',
};
