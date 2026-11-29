

//
// Why: STOCK.wire (stock.mjs) is the engine's spring-bone chain: every joint is pulled back to where it was made, so it always springs back.
// Its own note says "NOT matched to a real wire". Annealed copper wire bends and stays bent. This is that wire, on the same engine (s56phys
// World, XPBD), so STOCK.hand grips it like any other stuff.
//
// The physics (each number from the material, none set by eye):
//   - a chain of particles, mass rho * pi a^2 * (segment length) each; links that keep each segment's length (inextensible: E A is ~2e5 N);
//   - BENDING at every inner joint: the discrete curvature binormal kb = 2 (e0 x e1) / (|e0||e1| + e0.e1) (Bergou et al. 2008,
//     "Discrete Elastic Rods"), written in a twist-free (parallel-transported, "bishop") frame as 2 numbers, with energy
//     (EI / 2 l) |kb - kb0|^2 (l = the joint's share of length): XPBD compliance l / EI per component. EI = E pi a^4 / 4.
//     Twist is not a separate freedom here: the frame is parallel-transported (zero material twist). Said: torsion is held
//     only through the shape, not by G J. A GAP for wire that is twisted on purpose; fine for a wound coil.
//   - PLASTICITY, elastic-perfectly-plastic: the bending moment EI |kb - kb0| / l can never exceed the wire's FULL PLASTIC moment
//     Mp = (4/3) sigma_y a^3 (a round bar, every fibre at yield). Past it the rest shape kb0 moves with the wire: it keeps the bend.
//     On letting go it springs back by at most Mp / EI in curvature = 16 sigma_y / (3 pi E a). (Bilinear: the real section yields
//     gradually between My = sigma_y pi a^3 / 4 and Mp; wireTheory() below integrates that real section for the test's prediction.)
//   - its own thickness: turns can't pass through each other (point vs segment contact at 2a), and colliders (formers, hooks) at radius a.
//
//   import { rod, COPPER_ANNEALED } from './wirerod.mjs';
//   const w = rod(world, joints, { ...COPPER_ANNEALED, colliders, pin: [0, 1], driver });   // before world.finalize()
//   const h = STOCK.hand(world, w);                                                          // hands work on it
// Tested by the studio research notes (not shipped) (bend 90 deg by hand over a mandrel, let go, kept angle vs theory).
import { DistanceGroup, restLengths } from '../physics/src/constraints/distance.mjs';
import { AttachGroup } from '../physics/src/constraints/attach.mjs';
import { FRICTION } from './touch.mjs';   /* round 6: wire on wire, 'copper|copper' */
import { densityKgM3 } from './elements.mjs';

/** Annealed copper wire, 1.5 mm (about 14 AWG). Sources: E 17 Msi = 117 GPa and yield 10 ksi = 69 MPa for annealed C11000 (Metals
 *  Suppliers Online C11000 datasheet, https://www.metalsuppliersonline.com/browse/copper/c11000); MatWeb's annealed pure copper reads
 */
export const COPPER_ANNEALED = { name: 'copper wire (annealed)', E: 117e9, sy: 69e6, rho: densityKgM3('Cu'), d: 1.5e-3, mu: 0.4,
  sources: { E: 'Metals Suppliers Online, C11000 annealed: 17 Msi', sy: 'Metals Suppliers Online, C11000 annealed: 10 ksi (MatWeb annealed pure Cu: 33.3 MPa)', rho: 'elements.mjs Cu 8.96 g/cm3 (CRC / Lange); was 8790 Engineering ToolBox until Nov 27', friction: 'GUESS 0.4 (the engine default)' } };

/** Section numbers of a round wire. */
export function wireNumbers(m) { const a = m.d / 2, I = Math.PI * a ** 4 / 4, EI = m.E * I, My = m.sy * I / a, Mp = 4 / 3 * m.sy * a ** 3;
  return { a, I, EI, My, Mp, kappaY: m.sy / (m.E * a), springMax: Mp / EI, massPerM: m.rho * Math.PI * a * a }; }

/** The real section's bending moment at curvature k (elastic-perfectly-plastic round bar, integrated over the circle). */
export function sectionMoment(m, k) { const a = m.d / 2, N = 2000; let M = 0;
  for (let i = 0; i < N; i++) { const y = -a + (i + 0.5) * 2 * a / N, w = 2 * Math.sqrt(a * a - y * y), s = Math.max(-m.sy, Math.min(m.sy, m.E * k * y)); M += s * y * w * (2 * a / N); }
  return M; }
/** Theory for the bend test: wrap a wire of this material round radius R (to its centre line) by angle th (rad) and let go. Unloading is
 *  elastic: the curvature drops by M(1/R)/EI along the wrapped arc, so the kept angle = th * (1 - R M(1/R) / EI) (never below 0). */
export function wireTheory(m, R, th) { const { EI } = wireNumbers(m), M = sectionMoment(m, 1 / R), dk = M / EI;
  return { M, springBackRad: th * Math.min(1, R * dk), keptRad: th * Math.max(0, 1 - R * dk) }; }

/** XPBD bending + plastic yield for a rod body, in a parallel-transported frame. */
class BendPlastic {
  constructor(body, n, EI, Mp, restLen) {
    this.type = 'bend'; this.name = 'bend-plastic'; this.body = body; this.n = n; this.EI = EI; this.Mp = Mp; this.enabled = 1; this.plastic = 1;
    this.k0 = new Float64Array(2 * n);   // rest curvature (2 numbers) at joints 1..n-2, in the frame of the incoming segment
    this.L = restLen;                    // segment rest lengths (n-1)
    this.t = new Float64Array(3 * (n - 1)); this.m1 = new Float64Array(3 * (n - 1)); this.m2 = new Float64Array(3 * (n - 1));
    this.ref = null;                      // segment 0's m1, carried from step to step by parallel transport in time
    this.yielded = 0;
  }
  /* FRAMES. Round 2 of the coil (Nov 26): each segment keeps ITS OWN frame from step to step, turned only as far as its own tangent turned
     (time-parallel transport, per segment: Bergou 2008's reference frame). The first version re-derived every frame each step by carrying
     segment 0's frame down the whole wire: on a 600-segment helix a tiny change near the start spun every frame after it, the rest bends read
     as new bends, and the wire yielded everywhere (zig-zags). Twist itself is still not a freedom (said above). */
  frames(x) { if (!this.framed) { this.framesAlong(x); this.framed = true; return; } const n = this.n, p0 = this.body.p0, t = this.t, m1 = this.m1, m2 = this.m2;
    for (let s = 0; s < n - 1; s++) { const a = 3 * (p0 + s), b = a + 3; let dx = x[b] - x[a], dy = x[b + 1] - x[a + 1], dz = x[b + 2] - x[a + 2]; const l = Math.hypot(dx, dy, dz) || 1e-12; dx /= l; dy /= l; dz /= l;
      const o = 3 * s, u = transport([m1[o], m1[o + 1], m1[o + 2]], [t[o], t[o + 1], t[o + 2]], [dx, dy, dz]), d = u[0] * dx + u[1] * dy + u[2] * dz; let ux = u[0] - d * dx, uy = u[1] - d * dy, uz = u[2] - d * dz; const ll = Math.hypot(ux, uy, uz) || 1; ux /= ll; uy /= ll; uz /= ll;
      t[o] = dx; t[o + 1] = dy; t[o + 2] = dz; m1[o] = ux; m1[o + 1] = uy; m1[o + 2] = uz; m2[o] = dy * uz - dz * uy; m2[o + 1] = dz * ux - dx * uz; m2[o + 2] = dx * uy - dy * ux; } }
  framesAlong(x) { const n = this.n, p0 = this.body.p0, t = this.t, m1 = this.m1, m2 = this.m2;
    for (let s = 0; s < n - 1; s++) { const a = 3 * (p0 + s), b = a + 3; let dx = x[b] - x[a], dy = x[b + 1] - x[a + 1], dz = x[b + 2] - x[a + 2]; const l = Math.hypot(dx, dy, dz) || 1e-12; t[3 * s] = dx / l; t[3 * s + 1] = dy / l; t[3 * s + 2] = dz / l; }
    if (!this.ref) { const tx = t[0], ty = t[1], tz = t[2]; let u = Math.abs(ty) < 0.9 ? [0, 1, 0] : [1, 0, 0]; const d = u[0] * tx + u[1] * ty + u[2] * tz; u = [u[0] - d * tx, u[1] - d * ty, u[2] - d * tz]; const l = Math.hypot(...u); this.ref = { u: u.map(v => v / l), t: [tx, ty, tz] }; }
    // time transport of segment 0's frame from its last tangent to now
    let u = transport(this.ref.u, this.ref.t, [t[0], t[1], t[2]]); this.ref.u = u; this.ref.t = [t[0], t[1], t[2]];
    for (let s = 0; s < n - 1; s++) { if (s > 0) u = transport(u, [t[3 * s - 3], t[3 * s - 2], t[3 * s - 1]], [t[3 * s], t[3 * s + 1], t[3 * s + 2]]);
      const tx = t[3 * s], ty = t[3 * s + 1], tz = t[3 * s + 2], d = u[0] * tx + u[1] * ty + u[2] * tz; let ux = u[0] - d * tx, uy = u[1] - d * ty, uz = u[2] - d * tz; const l = Math.hypot(ux, uy, uz) || 1; ux /= l; uy /= l; uz /= l; u = [ux, uy, uz];
      m1[3 * s] = ux; m1[3 * s + 1] = uy; m1[3 * s + 2] = uz; m2[3 * s] = ty * uz - tz * uy; m2[3 * s + 1] = tz * ux - tx * uz; m2[3 * s + 2] = tx * uy - ty * ux; } }
  /** the current curvature (2 numbers) at joint i, in segment i-1's frame */
  kAt(x, i, out) { const p0 = this.body.p0, A = 3 * (p0 + i - 1), B = A + 3, C = B + 3;
    const ax = x[B] - x[A], ay = x[B + 1] - x[A + 1], az = x[B + 2] - x[A + 2], bx = x[C] - x[B], by = x[C + 1] - x[B + 1], bz = x[C + 2] - x[B + 2];
    const la = Math.hypot(ax, ay, az), lb = Math.hypot(bx, by, bz), D = la * lb + ax * bx + ay * by + az * bz;
    const kx = 2 * (ay * bz - az * by) / D, ky = 2 * (az * bx - ax * bz) / D, kz = 2 * (ax * by - ay * bx) / D, s = 3 * (i - 1), m1 = this.m1, m2 = this.m2;
    out[0] = kx * m1[s] + ky * m1[s + 1] + kz * m1[s + 2]; out[1] = kx * m2[s] + ky * m2[s + 1] + kz * m2[s + 2];
    return { ax, ay, az, bx, by, bz, la, lb, D }; }
  /** take the shape as it is now as the rest shape (a wire straight off the reel, or a shape a process made) */
  setRest(x) { this.framed = false; this.frames(x); const k = [0, 0]; for (let i = 1; i < this.n - 1; i++) { this.kAt(x, i, k); this.k0[2 * i] = k[0]; this.k0[2 * i + 1] = k[1]; } }
  /* THE SOLVE: stretch + bending of the whole wire at once, a DIRECT banded solve each substep (Deul, Kugelstadt, Weiler, Bender 2018,
     "Direct Position-Based Solver for Stiff Rods"). A stiff wire can't be solved one joint at a time (Gauss-Seidel): the clamp's moment never
     reaches the far end and a cantilever droops like a chain. Constraints in wire order (stretch j, bend joint j+1 x2) make the system
     J W J^T + alpha banded (bandwidth 8): an LDL^T on the band, O(n). Two linearisations per substep.
     Plastic flow is judged once per step (the last substep), on the solved shape. */
  /* A FIRM HAND (STOCK.hand, soft 0) places what it holds exactly: inside the direct solve those points count as immovable (weight 0), and the
     hand places them FIRST, so the wire is solved round where the hand really is. (Solved after, a firm hand fought the wire's length: a link
     beside a hand stretched to 11 cm while a can turned.) */
  solve(W, j, judgeNow) { if (!this.enabled) return; if (j >= 0) { this.fingerPrep(W); this.weightFix(W); } if (j >= 0 && this.dragRel) this.dragRel(W, j); const n = this.n, p0 = this.body.p0, k = [0, 0], judge = this.judgeAfterContacts ? !!judgeNow : j === this.body.substeps - 1, x = W.x;
    let w = W.w; const hands = this.body.groups.filter(g => g.type === 'hand' && g.enabled && !g.compliance && g.ids.length);
    if (hands.length) { if (!this.wTmp || this.wTmp.length !== W.w.length) this.wTmp = new Float64Array(W.w.length); this.wTmp.set(W.w); for (const g of hands) { g.solve(W); for (const id of g.ids) this.wTmp[id] = 0; } w = this.wTmp; }
    this.frames(x);
    /* the plastic judge uses the curvature AVERAGED over the step's after-contact passes (the moment the wire really carries over 1/60 s),
       not one instant: the solver's micron jitter (~0.1-0.5 /m) against an elastic range of 1.3 /m otherwise ratchets the rest shape up */
    if (this.plastic && this.judgeAfterContacts && j < 0) { if (!this.kSum || this.kSum.length !== 2 * n) this.kSum = new Float64Array(2 * n); for (let i = 1; i < n - 1; i++) { this.kAt(x, i, k); this.kSum[2 * i] += k[0]; this.kSum[2 * i + 1] += k[1]; } this.kN = (this.kN || 0) + 1; }
    if (this.plastic && judge) for (let i = 1; i < n - 1; i++) { if (this.brk && (this.brk[i - 1] || this.brk[i])) continue; if (this.kN) { k[0] = this.kSum[2 * i] / this.kN; k[1] = this.kSum[2 * i + 1] / this.kN; } else this.kAt(x, i, k); const l = 0.5 * (this.L[i - 1] + this.L[i]), d0 = k[0] - this.k0[2 * i], d1 = k[1] - this.k0[2 * i + 1], cap = (this.Mps ? this.Mps[i] : this.Mp) * l / (this.EIs ? this.EIs[i] : this.EI), dm = Math.hypot(d0, d1);
      if (dm > cap) { const f = 1 - cap / dm; this.k0[2 * i] += d0 * f; this.k0[2 * i + 1] += d1 * f; this.yielded++; } }
    if (this.plastic && judge && this.kSum) { this.kSum.fill(0); this.kN = 0; }
    if (j >= 0) this.handSubstep(); if (this.lam && j >= 0) this.lam.fill(0); for (let it = 0; it < (j >= 0 ? (this.iters ?? 2) : 1); it++) this.solveHands(W, x, w, n, p0, k, []); }   /* (the after-contacts pass, j -1, carries on the same lambda: a fresh one would count the wire's stiffness twice) */   /* lambda carried between the iterations of one substep (XPBD: -C - alpha lambda) */
  direct(W, x, w, n, p0, k) {
    // constraint rows: for j = 0..n-2: stretch j (points j, j+1); then if j+1 <= n-2: bend joint j+1, comps 0 and 1 (points j, j+1, j+2)
    const m = (n - 1) + 2 * (n - 2), B = 9; if (!this.A || this.A.length !== m * (B + 1)) { this.A = new Float64Array(m * (B + 1)); this.rhs = new Float64Array(m); this.G = new Float64Array(m * 9); this.P = new Int32Array(m); this.al = new Float64Array(m); this.lam = new Float64Array(m); }
    const A = this.A, rhs = this.rhs, G = this.G, P = this.P, al = this.al; A.fill(0); G.fill(0);
    let r = 0; const isd2 = W.invSdt2;
    for (let jj = 0; jj < n - 1; jj++) {
      if (this.brk && this.brk[jj]) { rhs[r] = 0; P[r] = jj; al[r] = 0; r++; } else   /* round 6: a break between two separate wires: no length row (identity) */
      { const a = 3 * (p0 + jj), b = a + 3, dx = x[b] - x[a], dy = x[b + 1] - x[a + 1], dz = x[b + 2] - x[a + 2], l = Math.hypot(dx, dy, dz) || 1e-12;
        rhs[r] = -(l - this.L[jj]); P[r] = jj; al[r] = this.L[jj] / (this.EAs ? this.EAs[jj] : this.EA) * isd2;   /* the wire's real stretch, l / (E A): it never shows (~1e-8 m), but it keeps the solve well-posed when a hand and a clamp both hold it */ const g = 9 * r; G[g] = -dx / l; G[g + 1] = -dy / l; G[g + 2] = -dz / l; G[g + 3] = dx / l; G[g + 4] = dy / l; G[g + 5] = dz / l; r++; }
      const i = jj + 1; if (i > n - 2) continue;
      if (this.brk && (this.brk[i - 1] || this.brk[i])) { for (let c = 0; c < 2; c++) { rhs[r] = 0; P[r] = i - 1; al[r] = 0; r++; } continue; }   /* no bend across a break */
      const q = this.kAt(x, i, k), l = 0.5 * (this.L[i - 1] + this.L[i]), s = 3 * (i - 1), { ax, ay, az, bx, by, bz, la, lb, D } = q;
      for (let c = 0; c < 2; c++) { const mx = c ? this.m2[s] : this.m1[s], my = c ? this.m2[s + 1] : this.m1[s + 1], mz = c ? this.m2[s + 2] : this.m1[s + 2], kc = k[c];
        const gax = (2 * (by * mz - bz * my) - kc * (lb * ax / la + bx)) / D, gay = (2 * (bz * mx - bx * mz) - kc * (lb * ay / la + by)) / D, gaz = (2 * (bx * my - by * mx) - kc * (lb * az / la + bz)) / D;
        const gbx = (2 * (my * az - mz * ay) - kc * (la * bx / lb + ax)) / D, gby = (2 * (mz * ax - mx * az) - kc * (la * by / lb + ay)) / D, gbz = (2 * (mx * ay - my * ax) - kc * (la * bz / lb + az)) / D;
        const g = 9 * r; G[g] = -gax; G[g + 1] = -gay; G[g + 2] = -gaz; G[g + 3] = gax - gbx; G[g + 4] = gay - gby; G[g + 5] = gaz - gbz; G[g + 6] = gbx; G[g + 7] = gby; G[g + 8] = gbz;
        rhs[r] = -(kc - this.k0[2 * i + c]); P[r] = i - 1; al[r] = l / (this.EIs ? this.EIs[i] : this.EI) * isd2; r++; } }
    // A = J W J^T + alpha (band: A[row*(B+1) + (row-col)] for col <= row)
    for (let a = 0; a < m; a++) for (let b = Math.max(0, a - B); b <= a; b++) { const pa = P[a], pb = P[b], lo = Math.max(pa, pb), hi = Math.min(pa + 2, pb + 2); let v = 0;
      for (let pt = lo; pt <= hi; pt++) { const ia = pt - pa, ib = pt - pb; if (ia > 2 || ib > 2) continue; const wi = w[p0 + pt]; if (!wi) continue; const ga = 9 * a + 3 * ia, gb = 9 * b + 3 * ib; v += wi * (G[ga] * G[gb] + G[ga + 1] * G[gb + 1] + G[ga + 2] * G[gb + 2]); }
      if (a === b) { if (v < 1e-12) { v = 1; rhs[a] = 0; al[a] = 0; } else v += al[a]; } A[a * (B + 1) + (a - b)] = v; }   /* a row on pinned points only: no freedom, identity row (a near-zero pivot here poisoned the whole band) */
    // banded LDL^T, in place, then solve for dlambda
    const Dg = new Float64Array(m);
    for (let a = 0; a < m; a++) { for (let b = Math.max(0, a - B); b < a; b++) { let v = A[a * (B + 1) + (a - b)]; for (let c = Math.max(0, a - B); c < b; c++) v -= A[a * (B + 1) + (a - c)] * A[b * (B + 1) + (b - c)] * Dg[c]; A[a * (B + 1) + (a - b)] = v / Dg[b]; }
      let d = A[a * (B + 1)]; for (let c = Math.max(0, a - B); c < a; c++) { const L = A[a * (B + 1) + (a - c)]; d -= L * L * Dg[c]; } Dg[a] = d > 1e-30 ? d : 1e-30; }
    for (let a = 0; a < m; a++) rhs[a] -= al[a] * this.lam[a];
    const y = rhs; for (let a = 0; a < m; a++) for (let c = Math.max(0, a - B); c < a; c++) y[a] -= A[a * (B + 1) + (a - c)] * y[c];
    for (let a = 0; a < m; a++) y[a] /= Dg[a];
    for (let a = m - 1; a >= 0; a--) for (let c = a + 1; c <= Math.min(m - 1, a + B); c++) y[a] -= A[c * (B + 1) + (c - a)] * y[c];
    for (let a = 0; a < m; a++) this.lam[a] += y[a];
    // dx = W J^T dlambda
    for (let a = 0; a < m; a++) { const dl = y[a], pa = P[a]; if (!dl) continue; for (let q2 = 0; q2 < 3; q2++) { const pt = pa + q2; if (pt >= n) break; const wi = w[p0 + pt]; if (!wi) continue; const o = 3 * (p0 + pt), g = 9 * a + 3 * q2; x[o] += wi * dl * G[g]; x[o + 1] += wi * dl * G[g + 1]; x[o + 2] += wi * dl * G[g + 2]; } } }
}
/* ===== ROUND 8: CONTACT + STICK ROWS INSIDE THE WIRE'S OWN SOLVE (outer iterations, the band kept) =====
   Round 7 showed friction done as a correction AFTER the solve can't hold a stiff wire that touches at a few points: the solve hands the
   slip back. Here each touching pair adds rows to the same banded solve as the wire's lengths and bends:
   - a NORMAL row on the touching point: it can't come closer than 2a to the other wire (that other part's place is FROZEN for this pass:
     its coupling rides on the right-hand side), and its reaction lambda_n is the contact force (force = lambda / dt^2, from the solve itself);
   - two STICK rows (the two sideways directions): the point keeps its place relative to the other wire since the substep began;
   - COULOMB, per pair: it sticks while |lambda_t| <= mu_s lambda_n; past that it slides: the stick rows go and the point is moved back
     against its slip by mu_k lambda_n (kinetic), never more than the slip itself;
   - the other side of each pair gets the equal and opposite rows the same way (its partner frozen), so both wires feel it;
   - passes repeat (contacts found again, rows rebuilt) until the stick / slide states stop changing, at most MAXPASS; counts are logged.
   Rows touch one point each, so sorted by point they stay inside a band (its width is measured each pass, not assumed). */
/* ROUND 13: the size of a touch's give is a SOLVER SETTING that keeps this solve stable (1e-6 m/N for a point standing for one segment),
   NOT a material number. The real contact stiffness (Hertz) is far stiffer along a line and softer at a crossing, and isn't usable directly
   by this solver: it needs smaller steps (round 12: GAP row). What IS physics here is how the give SPLITS along the wire: every metre of
   wire in touch gets the same give per metre, so a point's give is the setting x (one segment / the length its point stands for): the two
   end points stand for half a segment, so their give is twice as soft (round 11: the ends took ~1.9x the average share). */
const CONTACT_COMPLIANCE = 1e-6;   // m per N: two crossed 1.5 mm copper wires pressed by ~1 N flatten by a few microns (Hertz contact, order of magnitude: GUESS)
BendPlastic.prototype.direct2 = function (W, x, w, n, p0, k, extra) {
  const m0 = (n - 1) + 2 * (n - 2), ne = extra.length, M = m0 + ne, isd2 = W.invSdt2;
  if (!this.lam || this.lam.length !== m0) this.lam = new Float64Array(m0);   /* round 45: direct2 may now run before direct() ever has (joins always add rows) */
  const rhs = new Float64Array(M), P = new Int32Array(M), al = new Float64Array(M), G = new Float64Array(M * 9), span = new Uint8Array(M).fill(3);
  let r = 0;
  for (let jj = 0; jj < n - 1; jj++) {
    if (this.brk && this.brk[jj]) { P[r] = jj; r++; } else { const a = 3 * (p0 + jj), b = a + 3, dx = x[b] - x[a], dy = x[b + 1] - x[a + 1], dz = x[b + 2] - x[a + 2], l = Math.hypot(dx, dy, dz) || 1e-12;
      rhs[r] = -(l - this.L[jj]); P[r] = jj; al[r] = this.L[jj] / (this.EAs ? this.EAs[jj] : this.EA) * isd2; const g = 9 * r; G[g] = -dx / l; G[g + 1] = -dy / l; G[g + 2] = -dz / l; G[g + 3] = dx / l; G[g + 4] = dy / l; G[g + 5] = dz / l; r++; }
    const i = jj + 1; if (i > n - 2) continue;
    if (this.brk && (this.brk[i - 1] || this.brk[i])) { P[r] = i - 1; P[r + 1] = i - 1; r += 2; continue; }
    const q = this.kAt(x, i, k), l = 0.5 * (this.L[i - 1] + this.L[i]), s = 3 * (i - 1), { ax, ay, az, bx, by, bz, la, lb, D } = q;
    for (let c = 0; c < 2; c++) { const mx = c ? this.m2[s] : this.m1[s], my = c ? this.m2[s + 1] : this.m1[s + 1], mz = c ? this.m2[s + 2] : this.m1[s + 2], kc = k[c];
      const gax = (2 * (by * mz - bz * my) - kc * (lb * ax / la + bx)) / D, gay = (2 * (bz * mx - bx * mz) - kc * (lb * ay / la + by)) / D, gaz = (2 * (bx * my - by * mx) - kc * (lb * az / la + bz)) / D;
      const gbx = (2 * (my * az - mz * ay) - kc * (la * bx / lb + ax)) / D, gby = (2 * (mz * ax - mx * az) - kc * (la * by / lb + ay)) / D, gbz = (2 * (mx * ay - my * ax) - kc * (la * bz / lb + az)) / D;
      const g = 9 * r; G[g] = -gax; G[g + 1] = -gay; G[g + 2] = -gaz; G[g + 3] = gax - gbx; G[g + 4] = gay - gby; G[g + 5] = gaz - gbz; G[g + 6] = gbx; G[g + 7] = gby; G[g + 8] = gbz;
      rhs[r] = -(kc - this.k0[2 * i + c]); P[r] = i - 1; al[r] = l / (this.EIs ? this.EIs[i] : this.EI) * isd2; r++; } }
  for (let e = 0; e < ne; e++) { const X = extra[e], q = m0 + e, g = 9 * q; P[q] = X.pt; span[q] = 1; G[g] = X.d[0]; G[g + 1] = X.d[1]; G[g + 2] = X.d[2]; rhs[q] = -X.C; al[q] = (X.cc !== undefined ? X.cc : (this.cc ?? CONTACT_COMPLIANCE) * (X.lw ?? 1)) * isd2; }   /* a touch is a little soft (Hertz): it also keeps the solve well-posed where one touch is seen from both wires (6 rows on one point's 3 freedoms made it singular: NaN) */
  // order rows by their first point (contact rows after the wire's rows of the same point), then measure the band
  const rev = this.probeReverse ? -1 : 1;   /* round 14 probe (a): the rows sorted downhill end first */
  const ord = Array.from({ length: M }, (_, i) => i).sort((a, b) => rev * (P[a] - P[b]) || a - b), pos = new Int32Array(M); ord.forEach((q, i) => pos[q] = i);
  /* the band, measured for any order: for every point, the spread of positions of the rows that touch it */
  let B = 0; { const lo_ = new Int32Array(n).fill(M), hi_ = new Int32Array(n).fill(-1); for (let a = 0; a < M; a++) { const q = ord[a]; for (let k2 = 0; k2 < span[q]; k2++) { const pt = P[q] + k2; if (pt >= n) break; if (a < lo_[pt]) lo_[pt] = a; if (a > hi_[pt]) hi_[pt] = a; } } for (let pt = 0; pt < n; pt++) if (hi_[pt] >= 0) B = Math.max(B, hi_[pt] - lo_[pt]); }
  const Ab = new Float64Array(M * (B + 1)), Dg = new Float64Array(M), y = new Float64Array(M);
  const wOf = pt => w[p0 + pt];
  for (let a = 0; a < M; a++) { const qa = ord[a], pa = P[qa], sa = span[qa];
    for (let b = Math.max(0, a - B); b <= a; b++) { const qb = ord[b], pb = P[qb], sb = span[qb], l0 = Math.max(pa, pb), h0 = Math.min(pa + sa - 1, pb + sb - 1); let v = 0;
      for (let pt = l0; pt <= h0; pt++) { const wi = wOf(pt); if (!wi) continue; const ga = 9 * qa + 3 * (pt - pa), gb = 9 * qb + 3 * (pt - pb); v += wi * (G[ga] * G[gb] + G[ga + 1] * G[gb + 1] + G[ga + 2] * G[gb + 2]); }
      if (a === b) { if (v < 1e-12) { v = 1; rhs[qa] = 0; } else v += al[qa]; } Ab[a * (B + 1) + (a - b)] = v; } }
  for (let a = 0; a < M; a++) { const qa = ord[a], X = qa < m0 ? null : extra[qa - m0]; y[a] = rhs[qa] - (qa < m0 ? al[qa] * this.lam[qa] : (X.hand ? al[qa] * X.hand.lamH[X.k] : (X.lam0 ? al[qa] * X.lam0 : 0))); }   /* round 47: a warm-started contact row carries its lambda (lam0) */   /* round 22: a hand row carries its force through the substep, as the wire's rows do */
  for (let a = 0; a < M; a++) { for (let b = Math.max(0, a - B); b < a; b++) { let v = Ab[a * (B + 1) + (a - b)]; for (let c = Math.max(0, a - B); c < b; c++) v -= Ab[a * (B + 1) + (a - c)] * Ab[b * (B + 1) + (b - c)] * Dg[c]; Ab[a * (B + 1) + (a - b)] = v / Dg[b]; }
    let d = Ab[a * (B + 1)]; for (let c = Math.max(0, a - B); c < a; c++) { const L = Ab[a * (B + 1) + (a - c)]; d -= L * L * Dg[c]; } Dg[a] = d > 1e-30 ? d : 1e-30; }
  for (let a = 0; a < M; a++) for (let c = Math.max(0, a - B); c < a; c++) y[a] -= Ab[a * (B + 1) + (a - c)] * y[c];
  for (let a = 0; a < M; a++) y[a] /= Dg[a];
  for (let a = M - 1; a >= 0; a--) for (let c = a + 1; c <= Math.min(M - 1, a + B); c++) y[a] -= Ab[c * (B + 1) + (c - a)] * y[c];
  const lamE = new Float64Array(ne);
  for (let a = 0; a < M; a++) { const q = ord[a], dl = y[a]; if (q < m0) this.lam[q] += dl; else lamE[q - m0] = dl + (extra[q - m0].lam0 || 0); if (!dl) continue;
    for (let q2 = 0; q2 < span[q]; q2++) { const pt = P[q] + q2; if (pt >= n) break; const wi = wOf(pt); if (!wi) continue; const o = 3 * (p0 + pt), g = 9 * q + 3 * q2; x[o] += wi * dl * G[g]; x[o + 1] += wi * dl * G[g + 1]; x[o + 2] += wi * dl * G[g + 2]; } }
  this.band = Math.max(this.band || 0, B); return lamE; };
/* ROUND 20: A HAND INSIDE THE SOLVE. A STOCK.hand marked inSolve (and switched off in the engine's own loop) becomes rows in the wire's
   solve: each held point is pulled toward the hand's place by a compliant row (the hand's compliance, m per N). Once the hand's solved pull
   passes its cap (g.capN, newtons), it stops being a spring for the rest of that substep and pulls with exactly the cap, toward its place,
   the way a finger gives (as the friction rows switch from stick to slide). Rounds 18-19: a hand outside the solve either pulled with no
   limit (exact place: hundreds of N) or was undone by the next wire solve (soft: under 1 N). */
/* round 22: THE CAP AS A CLAMPED SPRING, solved as an ACTIVE SET the way the friction rows are (stick / slide). A hand is a spring row inside
   the solve (compliance m per N); its force is carried through the substep like the wire's own rows (XPBD lambda).
   - spring state: solved with the wire. If its solved pull is over the cap, it is the wrong state: redo this solve in cap state.
   - cap state: the pull is exactly the cap, toward the hand, entered ONCE into the substep's carried force (so later solves add nothing) and
     solved together with the wire. If the end then comes closer to the hand than the spring's full stretch (cap x compliance), a spring
     would pull less than the cap there: wrong state, redo as spring. So the end can never be pushed past the hand: near it, the pull falls to zero.
   - both states rejected in one solve = the end sits on the kink (pull = the cap at full stretch): keep the spring, its force clamped to the
     cap (counted in g.kinks).
   (A clamp after the solve alone, round 22 first try, broke the wire's coupling: the rest of the wire had moved under the unclamped pull,
   anchor 2,128 N. Round 21's constant force, applied before every solve, whipped the 7.8 mg end past the hand.) */
/* round 25: THE FINGER HAS A BODY. A hand with g.fingerMass (kg) is a fingertip that GRIPS the points it holds: they move as one, so each held
   point's mass becomes its wire share + fingerMass / (points held) (its inverse mass in W.w, put back when the hand lets go). Gravity acts on it
   with the point (same g). Its muscle is the same capped spring (solveHands); its tissue is a damper g.fingerDamp (N s / m) on the
   fingertip's speed relative to the hand's path, applied once a substep, implicitly (never flips the sign of the speed). */
/* round 50: SOLVER SETTING inertiaScale (o.inertiaMass: per point, the mass the solve's inertia uses, kg; 0/undefined = real). A point
   given a bigger inertial mass is more sluggish in the solve (its inverse mass is 1 / inertiaMass), but its WEIGHT stays its real weight:
   the engine's gravity accelerates every point by g, so each substep the extra is taken back, (1 - real/inertial) g dt^2, leaving an
   acceleration of (real/inertial) g = a force of (real mass) g. For STATIC questions only (does friction hold?): inertia does not change a
   static answer; it does change how a light piece rings. */
BendPlastic.prototype.weightFix = function (W) { const f = this.gFix; if (!f) return; const x = W.x, p0 = this.body.p0, g = W.gravity, gs = this.body.gravity ?? 1, sdt2 = 1 / W.invSdt2;
  for (let i = 0; i < this.n; i++) { if (!f[i]) continue; const o = 3 * (p0 + i); x[o] -= f[i] * g[0] * gs * sdt2; x[o + 1] -= f[i] * g[1] * gs * sdt2; x[o + 2] -= f[i] * g[2] * gs * sdt2; } };
BendPlastic.prototype.fingerPrep = function (W) { const x = W.x, pp = W.p, sdt = 1 / Math.sqrt(W.invSdt2);
  for (const g of this.body.groups) { if (g.type !== 'hand' || !g.inSolve || !g.fingerMass) continue;
    const on = g.enabled && g.ids.length;
    if (!on) { if (g.wSaved) { for (const [id, w0] of g.wSaved) W.w[id] = w0; g.wSaved = null; } g.Tprev = null; continue; }
    if (!g.wSaved) { g.wSaved = g.ids.map(id => [id, W.w[id]]); for (const [id, w0] of g.wSaved) if (w0 > 0) W.w[id] = 1 / (1 / w0 + g.fingerMass / g.ids.length); }
    /* the hand's path speed: the hand is moved once a step (not every substep), so its speed is the last move over the time it took */
    const Ts = handTargets(g); g.nSub = (g.nSub || 0) + 1; if (!g.Tprev) { g.Tprev = Ts; g.vH = Ts.map(() => [0, 0, 0]); g.nSub = 0; }
    else if (Ts.some((T, r) => T[0] !== g.Tprev[r][0] || T[1] !== g.Tprev[r][1] || T[2] !== g.Tprev[r][2])) { g.vH = Ts.map((T, r) => T.map((v, q) => (v - g.Tprev[r][q]) / (g.nSub * sdt))); g.Tprev = Ts; g.nSub = 0; }
    if (g.fingerDamp) g.ids.forEach((id, r) => { const o = 3 * id, wi = W.w[id]; if (!wi) return; const c = g.fingerDamp / g.ids.length, f = c * wi * sdt / (1 + c * wi * sdt);
      for (let q = 0; q < 3; q++) { const v = (x[o + q] - pp[o + q]) / sdt; x[o + q] -= f * (v - g.vH[r][q]) * sdt; } });
    /* round 33: A THUMB THAT PRESSES. g.press = { N, at, dir }: instead of a spring toward a point, the fingertip pushes its points toward a
       line (the bundle's axis) with a constant force N (the cap), shared over the points it holds, once a substep, like gravity. It has no
       place of its own to go to: what stops it is the bundle, and friction between tie and strand does the holding. */
    if (g.press) { const P = g.press, np = g.ids.length; g.ids.forEach(id => { const o = 3 * id, wi = W.w[id]; if (!wi) return; const r = [x[o] - P.at[0], x[o + 1] - P.at[1], x[o + 2] - P.at[2]], dd = r[0] * P.dir[0] + r[1] * P.dir[1] + r[2] * P.dir[2];
      for (let q = 0; q < 3; q++) r[q] -= dd * P.dir[q]; const rl = Math.hypot(...r); if (rl < 1e-12) return; const mv = wi * (P.N / np) * sdt * sdt / rl; for (let q = 0; q < 3; q++) x[o + q] -= r[q] * mv; }); g.appliedF = P.N; g.mode = 'press'; } } };
/* round 44: JOINS (o.joins, pairs of points of this rod held at one place: where a twist locks two ends of a tie together). After every
   solve the two points are moved to their mass-weighted middle (a rigid position projection, the plain PBD way; the banded solve can't
   take a row between far-apart points). Points near a join (o.noTouch) don't touch each other: they ARE the joint. */
BendPlastic.prototype.joinRows = function (x, p0) { const rows = []; if (!this.joins) return rows; const cc = this.joinCC ?? this.cc ?? CONTACT_COMPLIANCE;
  for (const [i, j] of this.joins) { const a = 3 * (p0 + i), b = 3 * (p0 + j), mid = [0.5 * (x[a] + x[b]), 0.5 * (x[a + 1] + x[b + 1]), 0.5 * (x[a + 2] + x[b + 2])];
    for (const [q, o] of [[i, a], [j, b]]) for (let c = 0; c < 3; c++) rows.push({ pt: q, d: [c === 0 ? 1 : 0, c === 1 ? 1 : 0, c === 2 ? 1 : 0], C: x[o + c] - mid[c], cc }); }
  return rows; };
BendPlastic.prototype.projectJoins = function (x, w, p0) {   /* round 44's projection: no longer called (round 45) */ if (!this.joins) return; for (const [i, j] of this.joins) { const a = 3 * (p0 + i), b = 3 * (p0 + j), wa = w[p0 + i], wb = w[p0 + j], ws = wa + wb; if (!(ws > 0)) continue;
  for (let c = 0; c < 3; c++) { const d = x[b + c] - x[a + c]; x[a + c] += d * wa / ws; x[b + c] -= d * wb / ws; } } };
BendPlastic.prototype.handSubstep = function () { for (const g of this.body.groups) if (g.type === 'hand' && g.inSolve) { if (!g.lamH || g.lamH.length !== 3 * g.ids.length) g.lamH = new Float64Array(3 * g.ids.length); else g.lamH.fill(0); } };
BendPlastic.prototype.handLam = function (keep) { const hs = this.body.groups.filter(g => g.type === 'hand' && g.inSolve && g.lamH); if (!keep) return hs.map(g => [g, g.lamH.slice()]); for (const [g, v] of keep) g.lamH.set(v); };
const handTargets = g => { const m = g.driver.m, p = g.driver.pos; return g.ids.map((id, r) => { const lx = g.local[3 * r], ly = g.local[3 * r + 1], lz = g.local[3 * r + 2]; return [p[0] + m[0] * lx + m[3] * ly + m[6] * lz, p[1] + m[1] * lx + m[4] * ly + m[7] * lz, p[2] + m[2] * lx + m[5] * ly + m[8] * lz]; }); };
BendPlastic.prototype.handRows = function (W, x, w, p0) { const rows = [];
  for (const g of this.body.groups) { if (g.type !== 'hand' || !g.inSolve || g.press || !g.ids.length || g.mode === 'cap' || g.mode === 'kink') continue; if (!g.lamH || g.lamH.length !== 3 * g.ids.length) g.lamH = new Float64Array(3 * g.ids.length);
    handTargets(g).forEach((T, r) => { const id = g.ids[r], o = 3 * id; for (let c = 0; c < 3; c++) rows.push({ pt: id - p0, id, d: [c === 0 ? 1 : 0, c === 1 ? 1 : 0, c === 2 ? 1 : 0], C: x[o + c] - T[c], cc: g.compliance, hand: g, c, k: 3 * r + c }); }); }
  return rows; };
/** a direct solve of the wire + `extra` rows + the hands, the hands' state chosen as an active set. Returns the extra rows' lambdas. */
BendPlastic.prototype.solveHands = function (W, x, w, n, p0, k, extra0) {
  /* round 45: JOIN ROWS inside the solve (replacing round 44's projection after it): each joined point gets three always-on rows pulling
     it toward the pair's FROZEN middle (its partner's place and its own, as at the start of this solve: both move halfway, symmetric), with
     the contact give (cc, m/N) as compliance; like the contact rows, the partner is frozen for the pass and the passes iterate. */
  const jr = this.joinRows(x, p0), nE0 = extra0.length, extra = jr.length ? [...extra0, ...jr] : extra0;
  const hands = this.body.groups.filter(g => g.type === 'hand' && g.inSolve && !g.press && g.enabled && g.ids.length);   /* round 25: a hand that has let go (enabled 0) no longer pulls (rounds 20-24 missed this) */
  if (!hands.length) { const r_ = extra.length ? this.direct2(W, x, w, n, p0, k, extra) : (this.direct(W, x, w, n, p0, k), new Float64Array(0)); return r_.subarray(0, nE0); }
  const sdt2 = 1 / W.invSdt2, xs = x.slice(), lw = this.lam ? this.lam.slice() : null, hk = this.handLam(), tried = new Map(hands.map(g => [g, new Set()]));
  for (const g of hands) { if (!g.mode) g.mode = 'spring'; if (!g.lamH || g.lamH.length !== 3 * g.ids.length) g.lamH = new Float64Array(3 * g.ids.length); }
  let lam = null;
  for (let tries = 0; ; tries++) {
    const dirs = new Map();
    for (const g of hands) { if (g.mode !== 'cap' && g.mode !== 'kink') continue; const capPt = g.capN / g.ids.length, Ts = handTargets(g), ds = [];
      Ts.forEach((T, r) => { const id = g.ids[r], o = 3 * id, d = [T[0] - x[o], T[1] - x[o + 1], T[2] - x[o + 2]], dl = Math.hypot(...d) || 1e-12, u = d.map(v => v / dl); ds.push(u);
        for (let c = 0; c < 3; c++) { const want = capPt * sdt2 * u[c], inc = want - g.lamH[3 * r + c]; x[o + c] += w[id] * inc; g.lamH[3 * r + c] = want; } });   /* the cap's pull, the rest of this substep's total only */
      dirs.set(g, { Ts, ds }); }
    /* round 24: THE KINK, HONEST. Exactly the cap toward the hand (above), plus a one-sided limit: the end may not come inside the spring's
       full-stretch sphere (cap x compliance, 2 mm) round the hand. The limit can only push the end OUT (lambda >= 0), so the net pull is at
       most the cap. (Round 22 kept the spring solve's positions here and clamped only the logged force: the end was pumped to m per substep.) */
    const lim = []; for (const g of hands) { if (g.mode !== 'kink' || g.noLimit) continue; const r0 = g.capN * g.compliance;
      handTargets(g).forEach((T, r) => { const id = g.ids[r], o = 3 * id, e = [x[o] - T[0], x[o + 1] - T[1], x[o + 2] - T[2]], el = Math.hypot(...e); if (el < 1e-12) return; lim.push({ pt: id - p0, id, d: e.map(v => v / el), C: el - r0, cc: 0, limHand: g, r }); }); }
    const hr = this.handRows(W, x, w, p0), all = [...extra, ...lim, ...hr]; lam = all.length ? this.direct2(W, x, w, n, p0, k, all) : (this.direct(W, x, w, n, p0, k), new Float64Array(0));
    hr.forEach((r, q) => { r.hand.lamH[r.k] += lam[extra.length + lim.length + q]; });
    let limBad = false; lim.forEach((L, q) => { const v = lam[extra.length + q]; L.limHand.limLam = (L.limHand.limLam || 0); if (v < 0) { L.limHand.noLimit = true; limBad = true; } else { const g = L.limHand; for (let c = 0; c < 3; c++) g.lamH[3 * L.r + c] += v * L.d[c]; } });   /* the limit's push counts against the pull (net force); a pulling limit is not a limit: drop it and redo */
    let redo = false;
    for (const g of hands) { const capPt = g.capN ? g.capN / g.ids.length : Infinity;
      if (g.mode === 'kink') continue;
      if (g.mode === 'spring') { let over = false; for (let r = 0; r < g.ids.length; r++) if (Math.hypot(g.lamH[3 * r], g.lamH[3 * r + 1], g.lamH[3 * r + 2]) * W.invSdt2 > capPt * (1 + 1e-9)) over = true;
        if (over) { if (tried.get(g).has('cap')) { g.mode = 'kink'; g.kinks = (g.kinks || 0) + 1; redo = true; }
          else { tried.get(g).add('spring'); g.mode = 'cap'; redo = true; } } }
      else { const { Ts, ds } = dirs.get(g); let near = false; Ts.forEach((T, r) => { const o = 3 * g.ids[r], left = (T[0] - x[o]) * ds[r][0] + (T[1] - x[o + 1]) * ds[r][1] + (T[2] - x[o + 2]) * ds[r][2]; if (left < g.capN * g.compliance) near = true; });
        if (near) { if (tried.get(g).has('spring')) { g.mode = 'kink'; g.kinks = (g.kinks || 0) + 1; } else g.mode = 'spring'; tried.get(g).add('cap'); redo = true; } } }   /* (spring then over the cap again = the kink: clamped above) */
    if (limBad) redo = true;
    if (!redo || tries >= 4) break;
    x.set(xs); if (lw) this.lam.set(lw); this.handLam(hk); }
  for (const g of hands) { g.noLimit = false; if (g.mode === 'kink') g.mode = 'spring'; let kept = [0, 0, 0]; for (let r = 0; r < g.ids.length; r++) for (let c = 0; c < 3; c++) kept[c] += g.lamH[3 * r + c] * W.invSdt2; g.appliedF = Math.hypot(...kept); g.lastF = g.appliedF; g.capped = g.mode === 'cap'; }
  return lam.subarray(0, nE0); };
/** find the touching pairs now (point i vs segment s of another part of the wire, closer than dmin) */
function findPairs(x, p0, n, dmin, brk, piece, arcS, aPt, noTouch) {   /* round 26: aPt = each point's own radius (pieces of different gauge); touching = closer than a_i + a_s */
  const self_ = { arcS }; const h = 0.006, key = (a, b, c) => (a * 73856093) ^ (b * 19349663) ^ (c * 83492791), cell = new Map(), out = [];
  for (let s = 0; s < n - 1; s++) { if (brk && brk[s]) continue; const o = 3 * (p0 + s), K = key(Math.floor((x[o] + x[o + 3]) / 2 / h), Math.floor((x[o + 1] + x[o + 4]) / 2 / h), Math.floor((x[o + 2] + x[o + 5]) / 2 / h)); let a = cell.get(K); if (!a) cell.set(K, a = []); a.push(s); }
  for (let i = 0; i < n; i++) { const o = 3 * (p0 + i), cx = Math.floor(x[o] / h), cy = Math.floor(x[o + 1] / h), cz = Math.floor(x[o + 2] / h);
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) { const a = cell.get(key(cx + dx, cy + dy, cz + dz)); if (!a) continue;
      for (const s of a) { if ((!piece || piece[s] === piece[i]) && s >= i - 2 && s <= i + 1) continue; if (noTouch && noTouch[i] && (noTouch[s] || noTouch[s + 1])) continue;
        /* round 18 (c): a wire can't touch ITSELF within a few of its own widths along its length. The old rule skipped only 2 segments
           each way, which is enough at 2.5 mm segments but not at 0.5 mm (a tie): points 1 mm apart along a STRAIGHT tie read as touching
           (2a = 1.5 mm) and the solve threw the tie, and the bundle with it, apart (rounds 17-18). Skip any same-wire pair closer than 4a along the wire. */
        if ((!piece || piece[s] === piece[i]) && (self_.arcS ? Math.abs(self_.arcS[i] - 0.5 * (self_.arcS[s] + self_.arcS[s + 1])) < 4 * (aPt ? aPt[i] : dmin / 2) : false)) continue;   /* (round 26: 4 of THIS wire's own radius) */
        if (piece && piece[s] !== piece[i] ? piece[i] < piece[s] : i < s) continue;   /* each touch seen from ONE side only (the later wire's points on the earlier wire's segments): seen from both, the rows doubled and the band grew to 131 */
        const A = 3 * (p0 + s), B = A + 3, ex = x[B] - x[A], ey = x[B + 1] - x[A + 1], ez = x[B + 2] - x[A + 2], L2 = ex * ex + ey * ey + ez * ez; if (!(L2 > 1e-16)) continue;
        let t = ((x[o] - x[A]) * ex + (x[o + 1] - x[A + 1]) * ey + (x[o + 2] - x[A + 2]) * ez) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t;
        const d = Math.hypot(x[o] - x[A] - ex * t, x[o + 1] - x[A + 1] - ey * t, x[o + 2] - x[A + 2] - ez * t); if (d < (aPt ? aPt[i] + aPt[s] : dmin) * 1.02 && d > 1e-12) out.push([i, s, t, d]); } } }
  /* round 28: ONE TOUCH PER POINT PER PLACE ON THE OTHER WIRE. A point at a joint of the other wire (or beside two of its segments, as along
     a parallel strand) was two pairs, (i, s) and (i, s+1), with the same normal and depth: two rows for one touch, and their states flipped
     against each other every pass (round 27: thousands of flips per 0.01 s, passes always at the cap). Now the touches of point i on
     NEIGHBOURING segments of the same wire (a run s, s+1, ... with no break) are merged into one pair: the closest point on that run. */
  out.sort((A, B) => A[0] - B[0] || A[1] - B[1]); const merged = [];
  for (let q = 0; q < out.length;) { let r = q, best = q; while (r + 1 < out.length && out[r + 1][0] === out[q][0] && out[r + 1][1] === out[r][1] + 1 && !(brk && brk[out[r][1]])) { r++; if (out[r][3] < out[best][3]) best = r; }
    merged.push(out[best]); q = r + 1; }
  return merged; }
const perp = nn => { const a = Math.abs(nn[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0], t1 = [nn[1] * a[2] - nn[2] * a[1], nn[2] * a[0] - nn[0] * a[2], nn[0] * a[1] - nn[1] * a[0]], l = Math.hypot(...t1); t1[0] /= l; t1[1] /= l; t1[2] /= l;
  return [t1, [nn[1] * t1[2] - nn[2] * t1[1], nn[2] * t1[0] - nn[0] * t1[2], nn[0] * t1[1] - nn[1] * t1[0]]]; };
/** one substep's contact passes. Returns {passes, pairs, sticking, sliding}. */
BendPlastic.prototype.flip23 = function (key, tr) { (this.flips23 = this.flips23 || []).push([key, tr]); };
BendPlastic.prototype.contactSolve = function (W, DMIN, mu, judgeNow, maxPass = 8) { const n = this.n, p0 = this.body.p0, x = W.x, pp = W.p, k = [0, 0];
  let w = W.w; const hands = this.body.groups.filter(g => g.type === 'hand' && g.enabled && !g.compliance && g.ids.length);
  if (hands.length) { if (!this.wTmp || this.wTmp.length !== W.w.length) this.wTmp = new Float64Array(W.w.length); this.wTmp.set(W.w); for (const g of hands) { g.solve(W); for (const id of g.ids) this.wTmp[id] = 0; } w = this.wTmp; }
  /* ACTIVE-SET passes (round 8b): every pass starts again from the SAME positions (before any contact this substep) with the current
     stick / slide / off states, so a pair that turns to sliding isn't left where its stick rows had pinned it (8a: it never slid). The states
     carry over from the last substep. */
  let sumFt = 0, sumN = 0; if (this.debugPairs) this.dbg = []; const x0 = x.slice(), h0 = this.handLam(), state = new Map(this.prevState || []);
  /* round 29: ANTI-CYCLING (the standard active-set rule). A pair the solve switches OFF in a pass (its push came out as a pull) stays off
     for the REST OF THIS SUBSTEP'S passes, even if it still overlaps. Round 28: such a pair was put back on in the next pass because it
     still overlapped, solved as a pull again, off again: on/off thousands of times per 0.01 s, even with the bundle at rest, and 8 passes
     never settled. Any overlap it leaves is picked up fresh at the next substep, where it starts as a normal pair (offNow is per substep). */
  const offNow = new Set();
  /* round 47: SOLVER SETTING: WARM START (this.warmStart, default on). A pair that ended the last substep touching starts this one with
     its last push and tangential force already applied (as a position shift on its point and the segment's ends, the way its rows had
     moved them) and keeps its stick state; the rows then solve only what's left. Its decisions use the TOTAL (warm + this substep's).
     Matched by the pair's identity (point + segment); a pair that's gone is dropped. Round 46: a resting line contact restarted from zero
     every substep, switched off, came back and kicked a light rod with many times its weight. */
  const warmN = new Map(), warmT = new Map(), nOf = new Map(), tdOf = new Map(); let lastRows = [];
  if (this.warmShift && this.warm && this.warm.size) {   /* (round 47 first try: a position pre-shift; it double-counts in XPBD, where the last correction is already in the velocity: off) */ const pr = findPairs(x, p0, n, DMIN, this.brk, this.piece, this.arcS, this.aPt, this.noTouch);
    for (const [i, s2, t] of pr) { const key = i * 100000 + s2, J = this.warm.get(key); if (!J || warmN.has(key)) continue; const o = 3 * (p0 + i), A = 3 * (p0 + s2), B = A + 3;
      const qx = x[A] + (x[B] - x[A]) * t, qy = x[A + 1] + (x[B + 1] - x[A + 1]) * t, qz = x[A + 2] + (x[B + 2] - x[A + 2]) * t; let nx = x[o] - qx, ny = x[o + 1] - qy, nz = x[o + 2] - qz; const dl = Math.hypot(nx, ny, nz); if (!(dl > 1e-12)) continue; nx /= dl; ny /= dl; nz /= dl;
      const tv = J.t.map(v => v), tn = tv[0] * nx + tv[1] * ny + tv[2] * nz; tv[0] -= tn * nx; tv[1] -= tn * ny; tv[2] -= tn * nz;   /* the tangential part, kept tangential to the touch now */
      const D = [J.n * nx + tv[0], J.n * ny + tv[1], J.n * nz + tv[2]], wi = w[p0 + i], wa = w[p0 + s2], wb = w[p0 + s2 + 1];
      for (let c = 0; c < 3; c++) { x[o + c] += wi * D[c]; x[A + c] -= wa * (1 - t) * D[c]; x[B + c] -= wb * t * D[c]; } warmN.set(key, J.n); warmT.set(key, tv); }
    x0.set(x); }  /* round 39: SOLVER SETTING (not a material number): MAXIMUM DEPENETRATION SPEED (this.maxDepen, m/s, default 0.3; real engines carry
     the same knob). A contact row stops the APPROACH made this substep in full, but an overlap that was already there at the substep's
     start is taken out at no more than maxDepen x dt per substep, spread over substeps. Round 38: overlaps pushed out in one shot launched
     light 0.5 mm pieces of tie (100+ N), which landed deeper and cascaded. C_row = (C - pen0) + max(pen0, -maxDepen dt), pen0 = min(0,
     distance at the substep's start - touching distance) for the same point and segment place. */
  const sdtC = 1 / Math.sqrt(W.invSdt2), vDep = this.maxDepen ?? 0.3;
  const capC = (i, s2, t, C, dmin) => { if (!(vDep > 0) || !(C < 0)) return C; const o = 3 * (p0 + i), A = 3 * (p0 + s2), B = A + 3, q0 = pp[A] + (pp[B] - pp[A]) * t, q1 = pp[A + 1] + (pp[B + 1] - pp[A + 1]) * t, q2 = pp[A + 2] + (pp[B + 2] - pp[A + 2]) * t;
    const pen0 = Math.min(0, Math.hypot(pp[o] - q0, pp[o + 1] - q1, pp[o + 2] - q2) - dmin); return (C - pen0) + Math.max(pen0, -vDep * sdtC); }; let acc = new Map(), pass = 0, changed = true, pairs = [];
  for (; pass < maxPass && changed; pass++) { changed = false; if (pass) { x.set(x0); this.handLam(h0); } acc = new Map(); this.frames(x); pairs = findPairs(x, p0, n, DMIN, this.brk, this.piece, this.arcS, this.aPt, this.noTouch);
    /* STAGE A (round 10, the coordinator's order): the pushes alone first, so the two walls of a groove carry the weight across it; the
       slip each pair still has after that is the way it would slide. Stage B (below) adds the stick row along THAT direction. */
    const xs = x.slice(), lamKeep = this.lam ? this.lam.slice() : null, hKeep = this.handLam(), nRows = [];
    for (const [i, s, t] of pairs) { const dmin = this.aPt ? this.aPt[i] + this.aPt[s] : DMIN; const o = 3 * (p0 + i), A = 3 * (p0 + s), B = A + 3, qx = x[A] + (x[B] - x[A]) * t, qy = x[A + 1] + (x[B + 1] - x[A + 1]) * t, qz = x[A + 2] + (x[B + 2] - x[A + 2]) * t;
      let nx = x[o] - qx, ny = x[o + 1] - qy, nz = x[o + 2] - qz; const d = Math.hypot(nx, ny, nz); if (d - dmin > 0 || offNow.has(i * 100000 + s)) continue; nx /= d; ny /= d; nz /= d; nRows.push({ pt: i, d: [nx, ny, nz], C: capC(i, s, t, d - dmin, dmin) });
      for (const [ptE, wt] of [[s, 1 - t], [s + 1, t]]) if (wt >= 1e-3) nRows.push({ pt: ptE, d: [-nx, -ny, -nz], C: capC(i, s, t, d - dmin, dmin) * wt }); }
    this.solveHands(W, x, w, n, p0, k, nRows);
    const slipA = new Map(); for (const [i, s, t] of pairs) { const dmin = this.aPt ? this.aPt[i] + this.aPt[s] : DMIN; const o = 3 * (p0 + i), A = 3 * (p0 + s), B = A + 3;
      slipA.set(i * 100000 + s, [(x[o] - pp[o]) - ((1 - t) * (x[A] - pp[A]) + t * (x[B] - pp[B])), (x[o + 1] - pp[o + 1]) - ((1 - t) * (x[A + 1] - pp[A + 1]) + t * (x[B + 1] - pp[B + 1])), (x[o + 2] - pp[o + 2]) - ((1 - t) * (x[A + 2] - pp[A + 2]) + t * (x[B + 2] - pp[B + 2]))]); }
    x.set(xs); if (lamKeep) this.lam.set(lamKeep); this.handLam(hKeep);
    const extra = [], meta = [];
    for (const [i, s, t] of pairs) { const dmin = this.aPt ? this.aPt[i] + this.aPt[s] : DMIN; const o = 3 * (p0 + i), A = 3 * (p0 + s), B = A + 3, qx = x[A] + (x[B] - x[A]) * t, qy = x[A + 1] + (x[B + 1] - x[A + 1]) * t, qz = x[A + 2] + (x[B + 2] - x[A + 2]) * t;
      let nx = x[o] - qx, ny = x[o + 1] - qy, nz = x[o + 2] - qz; const d = Math.hypot(nx, ny, nz); nx /= d; ny /= d; nz /= d;
      const [t1, t2] = perp([nx, ny, nz]), key = i * 100000 + s; if (offNow.has(key)) continue;   /* round 29: switched off this substep: no rows for the rest of its passes */
      let st = state.get(key) || 'stick'; if (st === 'off') { st = 'stick'; state.set(key, 'stick'); }   /* round 9 (the groove's log): a pair once marked 'off' (pulling) and touching again got stick rows but kept the 'off' label, so Coulomb never judged it again: 59 such pairs held the piece to 70 deg */
      // the slip since the substep began, relative to the other wire's touching place (its own motion taken off)
      const sx = (x[o] - pp[o]) - ((1 - t) * (x[A] - pp[A]) + t * (x[B] - pp[B])), sy = (x[o + 1] - pp[o + 1]) - ((1 - t) * (x[A + 1] - pp[A + 1]) + t * (x[B + 1] - pp[B + 1])), sz = (x[o + 2] - pp[o + 2]) - ((1 - t) * (x[A + 2] - pp[A + 2]) + t * (x[B + 2] - pp[B + 2]));
      const li = 0.5 * ((i > 0 && !(this.brk && this.brk[i - 1]) ? this.L[i - 1] : 0) + (i < n - 1 && !(this.brk && this.brk[i]) ? this.L[i] : 0)), seg = (i > 0 && !(this.brk && this.brk[i - 1])) ? this.L[i - 1] : this.L[Math.min(i, n - 2)], lw = seg / Math.max(li, 1e-9);   /* give x (a segment / this point's own length) */
      const rows = []; const add = (pt, d3, C, kind, sign) => { rows.push(extra.length); const lam0 = this.warmRows && (this.warmStart === true || (this.warmNormal === true && (kind === 'n' || kind === 'nE'))) ? (this.warmRows.get(key + ':' + kind + ':' + pt) || 0) : 0;   /* round 47: warmStart (all rows) OFF by default: it broke the groove (32.3 deg) and the cross (0.8 deg). Round 48: SOLVER SETTING warmNormal: the NORMAL rows only carry their last lambda; friction rows start from zero */ extra.push({ pt, d: d3, C, lw, lam0 }); meta.push({ key, kind, sign }); };
      // the point side (partner frozen), then the segment's two ends (point frozen), each with its share t of the reaction
      /* round 10: ONE stick row, along the way the pair is slipping (its sideways slip since the substep began), not two fixed sideways
         directions. Two rows also held the weight ACROSS a groove (the pushes' job), spent the friction budget on it, and let go at 15-25 deg */
      const sA = slipA.get(key) || [sx, sy, sz], snA = sA[0] * nx + sA[1] * ny + sA[2] * nz, ax_ = sA[0] - snA * nx, ay_ = sA[1] - snA * ny, az_ = sA[2] - snA * nz, al_ = Math.hypot(ax_, ay_, az_), td = al_ > 1e-13 ? [ax_ / al_, ay_ / al_, az_ / al_] : null;   /* the way it slips once the pushes have carried what they can (stage A) */
      const tsl = td ? sx * td[0] + sy * td[1] + sz * td[2] : 0;   /* the slip to undo, along that way */
      add(i, [nx, ny, nz], capC(i, s, t, d - dmin, dmin), 'n', 1);
      if (st === 'stick' && td) add(i, td, tsl, 't1', 1);
      for (const [ptE, wt] of [[s, 1 - t], [s + 1, t]]) { if (wt < 1e-3) continue;
        add(ptE, [-nx, -ny, -nz], capC(i, s, t, d - dmin, dmin) * wt, 'nE', wt);
        if (st === 'stick' && td) add(ptE, [-td[0], -td[1], -td[2]], tsl * wt, 't1E', wt); }
      // only push when touching closer than dmin (an inequality): a pair already apart gets its normal row only if it was pushing last pass
      if (d - dmin > 0 && !acc.has(key)) { for (const q of rows) extra[q].skip = true; }
    }
    const use = extra.filter(e => !e.skip), useMeta = meta.filter((_, q) => !extra[q].skip);
    const lam = this.solveHands(W, x, w, n, p0, k, use); lastRows = use.map((r, q) => [useMeta[q].key + ':' + useMeta[q].kind + ':' + r.pt, lam[q], useMeta[q].key]);
    // Coulomb per pair, from the solve's own reactions (point side): N = lambda_n, F_t = |(lambda_t1, lambda_t2)|
    /* the pair's reaction = the point side's rows + the segment ends' rows (a pinned side has none of its own: round 8a judged Coulomb on the point side only, so a piece resting on a PINNED wire's points never let go) */
    const per = new Map(); useMeta.forEach((mm, q) => { const kk = mm.kind.replace('E', ''); const r = per.get(mm.key) || { n: 0, t1: 0, t2: 0 }; r[kk] += lam[q]; per.set(mm.key, r); if (mm.kind === 'n') nOf.set(mm.key, use[q].d); if (mm.kind === 't1') tdOf.set(mm.key, use[q].d); });
    for (const [key, r] of per) { const a = acc.get(key) || { n: 0, t1: 0, t2: 0 }; a.n += r.n; a.t1 += r.t1; a.t2 += r.t2; acc.set(key, a); this.maxPushN = Math.max(this.maxPushN || 0, a.n * W.invSdt2);   /* round 19 log: the biggest contact push this step, newtons */
      const nTot = a.n + (warmN.get(key) || 0), wT = warmT.get(key), td_ = tdOf.get(key), tvec = [(wT ? wT[0] : 0) + (td_ ? a.t1 * td_[0] : 0), (wT ? wT[1] : 0) + (td_ ? a.t1 * td_[1] : 0), (wT ? wT[2] : 0) + (td_ ? a.t1 * td_[2] : 0)]; a.nTot = nTot; a.tvec = tvec;
      /* round 49: SOLVER SETTING deadband (hysteresis; this.deadband, newtons; default 0 = off; DEADBAND_N for the tests): a pair that was
         in contact at the end of the last substep is only switched off if its push solves out as a pull LARGER than the deadband; inside
         it the pair stays on (taken as zero push: no off, no restart). A pair that's off switches on only when it really overlaps (as now).
         No force is carried between substeps. */
      if (nTot < 0 && this.deadband > 0 && this.prevState && this.prevState.has(key) && this.prevState.get(key) !== 'off' && -nTot * W.invSdt2 <= this.deadband) { a.nTot = 0; sumN += 0; continue; }
      if (nTot < 0) { if (state.get(key) !== 'off') { if (this.diag23) this.flip23(key, (state.get(key) || 'stick') + '>off'); state.set(key, 'off'); changed = true; } offNow.add(key); continue; }   // pulling: not touching
      const ft = Math.hypot(...tvec), st = state.get(key) || 'stick'; sumFt += ft; sumN += Math.max(0, nTot);
      if (this.debugPairs) (this.dbg = this.dbg || []).push({ pass, key, n: +a.n.toExponential(3), ft: +ft.toExponential(3), msN: +(mu.ms * a.n).toExponential(3), st, isNew: !(this.prevState && this.prevState.has(key)) });
      if (st === 'stick' && ft > mu.ms * nTot) { if (this.diag23) this.flip23(key, 'stick>slide'); state.set(key, 'slide'); changed = true; }
    } }
  /* the passes may stop at maxPass with states still changing: the positions must belong to the FINAL states, so solve once more if so
     (round 10: the last pass's positions came from stick rows the Coulomb check had just turned off, and the piece never moved) */
  if (changed) { x.set(x0); this.handLam(h0); this.frames(x); pairs = findPairs(x, p0, n, DMIN, this.brk, this.piece, this.arcS, this.aPt, this.noTouch); const ex2 = []; for (const [i, s, t] of pairs) { const dmin = this.aPt ? this.aPt[i] + this.aPt[s] : DMIN; const key = i * 100000 + s, st = state.get(key) || 'stick'; if (offNow.has(key)) continue; const o = 3 * (p0 + i), A = 3 * (p0 + s), B = A + 3, qx = x[A] + (x[B] - x[A]) * t, qy = x[A + 1] + (x[B + 1] - x[A + 1]) * t, qz = x[A + 2] + (x[B + 2] - x[A + 2]) * t;
      let nx = x[o] - qx, ny = x[o + 1] - qy, nz = x[o + 2] - qz; const d = Math.hypot(nx, ny, nz); if (d >= dmin) continue; nx /= d; ny /= d; nz /= d; ex2.push({ pt: i, d: [nx, ny, nz], C: capC(i, s, t, d - dmin, dmin) });
      for (const [ptE, wt] of [[s, 1 - t], [s + 1, t]]) if (wt >= 1e-3) ex2.push({ pt: ptE, d: [-nx, -ny, -nz], C: capC(i, s, t, d - dmin, dmin) * wt });
      if (st === 'stick') { const sx = (x[o] - pp[o]) - ((1 - t) * (x[A] - pp[A]) + t * (x[B] - pp[B])), sy = (x[o + 1] - pp[o + 1]) - ((1 - t) * (x[A + 1] - pp[A + 1]) + t * (x[B + 1] - pp[B + 1])), sz = (x[o + 2] - pp[o + 2]) - ((1 - t) * (x[A + 2] - pp[A + 2]) + t * (x[B + 2] - pp[B + 2]));
        const sn = sx * nx + sy * ny + sz * nz, tsx = sx - sn * nx, tsy = sy - sn * ny, tsz = sz - sn * nz, tsl = Math.hypot(tsx, tsy, tsz); if (tsl > 1e-13) { const td = [tsx / tsl, tsy / tsl, tsz / tsl]; ex2.push({ pt: i, d: td, C: tsl }); for (const [ptE, wt] of [[s, 1 - t], [s + 1, t]]) if (wt >= 1e-3) ex2.push({ pt: ptE, d: [-td[0], -td[1], -td[2]], C: tsl * wt }); } } }
    this.solveHands(W, x, w, n, p0, k, ex2); }
  // kinetic friction on the sliding pairs: back against the slip by mu_k N, never more than the slip
  let sliding = 0, sticking = 0;
  for (const [i, s, t] of pairs) { const dmin = this.aPt ? this.aPt[i] + this.aPt[s] : DMIN; const key = i * 100000 + s, st = state.get(key) || 'stick', a = acc.get(key); if (!a || !((a.nTot ?? a.n) > 0)) continue; if (st === 'stick') { sticking++; continue; } sliding++;
    const o = 3 * (p0 + i), A = 3 * (p0 + s), B = A + 3, wi = w[p0 + i], wa = w[p0 + s], wb = w[p0 + s + 1], sw = wi + wa * (1 - t) * (1 - t) + wb * t * t; if (sw <= 0) continue;
    const sx = (x[o] - pp[o]) - ((1 - t) * (x[A] - pp[A]) + t * (x[B] - pp[B])), sy = (x[o + 1] - pp[o + 1]) - ((1 - t) * (x[A + 1] - pp[A + 1]) + t * (x[B + 1] - pp[B + 1])), sz = (x[o + 2] - pp[o + 2]) - ((1 - t) * (x[A + 2] - pp[A + 2]) + t * (x[B + 2] - pp[B + 2]));
    const qx = x[A] + (x[B] - x[A]) * t, qy = x[A + 1] + (x[B + 1] - x[A + 1]) * t, qz = x[A + 2] + (x[B + 2] - x[A + 2]) * t; let nx = x[o] - qx, ny = x[o + 1] - qy, nz = x[o + 2] - qz; const dn = Math.hypot(nx, ny, nz) || 1; nx /= dn; ny /= dn; nz /= dn;
    const un = sx * nx + sy * ny + sz * nz, tx = sx - un * nx, ty = sy - un * ny, tz = sz - un * nz, tl = Math.hypot(tx, ty, tz); if (tl < 1e-12) continue;
    const back = Math.min(tl, mu.mk * (a.nTot ?? a.n) * sw) / tl / sw;   // lambda_n x w = the move the force makes in one substep
    if (mu.mk * (a.nTot ?? a.n) * sw >= tl) state.set(key, 'stick');   /* round 10: kinetic friction stopped the slip: it grips again next substep (the old re-grip test read a sideways force a sliding pair has no rows to carry) */
    x[o] -= wi * back * tx; x[o + 1] -= wi * back * ty; x[o + 2] -= wi * back * tz; const fa = wa * (1 - t) * back, fb = wb * t * back; x[A] += fa * tx; x[A + 1] += fa * ty; x[A + 2] += fa * tz; x[B] += fb * tx; x[B + 1] += fb * ty; x[B + 2] += fb * tz; }
  if (this.diag23) { /* round 23 DIAGNOSIS ONLY (changes nothing): per substep, the big pairs, how deep they start, how far tie points moved */
    const pc = this.piece, isTie = q => pc && pc[q] >= 3, prev = this.prevState, isd2 = W.invSdt2;
    const dist = (X, i, s2) => { const o = 3 * (p0 + i), A = 3 * (p0 + s2), B = A + 3, ex = X[B] - X[A], ey = X[B + 1] - X[A + 1], ez = X[B + 2] - X[A + 2], L2 = ex * ex + ey * ey + ez * ez; let t = ((X[o] - X[A]) * ex + (X[o + 1] - X[A + 1]) * ey + (X[o + 2] - X[A + 2]) * ez) / (L2 || 1); t = t < 0 ? 0 : t > 1 ? 1 : t; return Math.hypot(X[o] - X[A] - ex * t, X[o + 1] - X[A + 1] - ey * t, X[o + 2] - X[A + 2] - ez * t); };
    let mvPred = 0, mvFin = 0, mvStr = 0; for (let i = 0; i < n; i++) { const o = 3 * (p0 + i), a0 = Math.hypot(x0[o] - pp[o], x0[o + 1] - pp[o + 1], x0[o + 2] - pp[o + 2]), a1 = Math.hypot(x[o] - pp[o], x[o + 1] - pp[o + 1], x[o + 2] - pp[o + 2]); if (isTie(i)) { if (a0 > mvPred) { mvPred = a0; this.d23at = i - (this.d23tie0 ?? 0); } mvFin = Math.max(mvFin, a1); } else mvStr = Math.max(mvStr, a1); }
    const kindOf = (i, s2) => (isTie(i) ? 'tie' : 'strand') + '-' + (isTie(s2) ? 'tie' : 'strand');
    const dirAt = (X, i) => { const j = (i < n - 1 && !(this.brk && this.brk[i])) ? i : i - 1, A = 3 * (p0 + j), e = [X[A + 3] - X[A], X[A + 4] - X[A + 1], X[A + 5] - X[A + 2]], l = Math.hypot(...e) || 1; return e.map(v => v / l); };
    const raw30 = this.diag30 ? (this.flips23 || []).slice() : undefined; const flips = {}; for (const [key, tr] of (this.flips23 || [])) { const i = Math.floor(key / 100000), s2 = key % 100000, kk = kindOf(i, s2) + ' ' + tr; flips[kk] = (flips[kk] || 0) + 1; } this.flips23 = [];
    const big = []; let inward = 0, nTS = 0;
    for (const [i, s2] of pairs) { const dmin = this.aPt ? this.aPt[i] + this.aPt[s2] : DMIN; const key = i * 100000 + s2, a = acc.get(key); if (!a) continue; const N = a.n * isd2, kind = (isTie(i) ? 'tie' : 'strand') + '-' + (isTie(s2) ? 'tie' : 'strand');
      if (kind === 'tie-strand' || kind === 'strand-tie') { if (N > 0) inward += N; nTS++; }
      if (N > 20) big.push({ kind, i, s: s2, N: +N.toFixed(1), depthAtSubstepStartMm: +((dmin - dist(pp, i, s2)) * 1000).toFixed(4), depthBeforeContactsMm: +((dmin - dist(x0, i, s2)) * 1000).toFixed(4), isNew: !(prev && prev.has(key)), angleDeg: (() => { const u = dirAt(x, i), v = dirAt(x, s2); return +(Math.acos(Math.min(1, Math.abs(u[0] * v[0] + u[1] * v[1] + u[2] * v[2]))) * 180 / Math.PI).toFixed(1); })() }); }
    (this.d23 = this.d23 || []).push({ raw30, flips, passes: pass, flippingAtCap: changed && pass >= maxPass, maxTieMoveBeforeContactsMm: +(mvPred * 1000).toFixed(4), fastestTiePt: this.d23at, maxTieMoveFinalMm: +(mvFin * 1000).toFixed(4), maxStrandMoveMm: +(mvStr * 1000).toFixed(4), pairs: pairs.length, tieStrandPairs: nTS, inwardTieStrandN: +inward.toFixed(2), big }); }
  if (this.diag46pts) { /* round 46 DIAGNOSIS ONLY: per substep, the watched points' contacts, rows and drag */
    const isd2 = W.invSdt2, dist = (X, i, s2, t) => { const o = 3 * (p0 + i), A = 3 * (p0 + s2), B = A + 3; return Math.hypot(X[o] - X[A] - (X[B] - X[A]) * t, X[o + 1] - X[A + 1] - (X[B + 1] - X[A + 1]) * t, X[o + 2] - X[A + 2] - (X[B + 2] - X[A + 2]) * t); };
    const L = this.lam, rec = { passes: pass, atCapFlipping: changed && pass >= maxPass, pts: this.diag46pts.map(i => { const dm = q => this.aPt ? this.aPt[i] + this.aPt[q] : DMIN;
      const cs = pairs.filter(([pi]) => pi === i).map(([pi, s2, t]) => { const key = pi * 100000 + s2, dmin = dm(s2), pen0 = Math.min(0, dist(pp, pi, s2, t) - dmin), a_ = acc.get(key);
        return { seg: s2, st: state.get(key) || 'stick', pushN: a_ ? +(a_.n * isd2).toFixed(3) : null, ftN: a_ ? +(Math.hypot(a_.t1, a_.t2) * isd2).toFixed(3) : null, depthAtStartUm: +(-pen0 * 1e6).toFixed(2), depthBeforeUm: +((dmin - dist(x0, pi, s2, t)) * 1e6).toFixed(2), capActing: pen0 < -vDep * sdtC, stayOff: offNow.has(key), wasState: this.prevState ? (this.prevState.get(key) || 'new') : 'new' }; });
      const sg = j => (j >= 0 && j < n - 1 && !(this.brk && this.brk[j])) ? +(L[3 * j] * isd2).toFixed(3) : null, bd = j => (j >= 0 && j < n - 1) ? +(Math.hypot(L[3 * j + 1] || 0, L[3 * j + 2] || 0) * isd2).toFixed(4) : null, o = 3 * (p0 + i);
      return { i, moveUm: +(Math.hypot(x[o] - pp[o], x[o + 1] - pp[o + 1], x[o + 2] - pp[o + 2]) * 1e6).toFixed(2), contacts: cs, stretchN: [sg(i - 1), sg(i)], bendRowLam_x_isd2: bd(i - 1), drag: this.drag46 ? this.drag46[i] : null }; }) };
    (this.d46 = this.d46 || []).push(rec); }
  { const nw = new Map(); for (const [i, s2] of pairs) { const key = i * 100000 + s2, a = acc.get(key); if (!a || offNow.has(key) || state.get(key) === 'off' || !((a.nTot ?? a.n) > 0)) continue; nw.set(key, { n: a.nTot ?? a.n, t: (state.get(key) === 'stick' && a.tvec) ? a.tvec : [0, 0, 0] }); } this.warm = nw; const wr = new Map(); for (const [id, l, key] of lastRows) if (nw.has(key)) wr.set(id, l); this.warmRows = wr; }   /* round 47: what the next substep starts from: each live pair's rows' lambda */
  this.prevState = state; this.lastPairs = pairs; this.cstats = { passes: pass, pairs: pairs.length, sticking, sliding, band: this.band, stickOverPush: +(sumFt / Math.max(sumN, 1e-30)).toFixed(3) };   /* the share the stick rows carry, against the pushes (summed over passes) */
  if (judgeNow) this.solve(W, -1, true);   // the step's plastic judge, on the final shape (one more plain pass)
  return this.cstats; };
function transport(u, t0, t1) { const bx = t0[1] * t1[2] - t0[2] * t1[1], by = t0[2] * t1[0] - t0[0] * t1[2], bz = t0[0] * t1[1] - t0[1] * t1[0], c = t0[0] * t1[0] + t0[1] * t1[1] + t0[2] * t1[2];
  if (c < -0.999999) return [-u[0], -u[1], -u[2]]; const bu = bx * u[0] + by * u[1] + bz * u[2], f = 1 / (1 + c);
  return [u[0] * c + (by * u[2] - bz * u[1]) + bx * bu * f, u[1] * c + (bz * u[0] - bx * u[2]) + by * bu * f, u[2] * c + (bx * u[1] - by * u[0]) + bz * bu * f]; }

/** A rod of wire. joints = [[x,y,z], ...] world rest positions (made straight, or in whatever shape the wire comes in: that shape is its rest).
 *  o: the material (E, sy, rho, d), colliders, pin (indices held by a driver: o.driver, world space if none), substeps, drag, plastic (true). */
/** ROUND 6: several separate wires in ONE body (so they're solved together and touch each other): pieces = [[joints...], [joints...], ...].
 *  Returns the rod plus .pieces (each piece's first index and count). Every other option as rod(). */
export function rodPieces(world, pieces, o = {}) { const joints = [], brk = [], starts = []; pieces.forEach((pc, q) => { starts.push([joints.length, pc.length]); pc.forEach((j, i) => { if (i === 0 && joints.length) brk.push(joints.length - 1); joints.push(j); }); });
  const radii = o.radii ?? (o.pieceD ? pieces.flatMap((pc, q) => pc.map(() => o.pieceD[q] / 2)) : undefined);
  const r = rod(world, joints, { ...o, breaks: brk, radii }); r.pieces = starts; return r; }
export function rod(world, joints, o = {}) {
  const m = { ...COPPER_ANNEALED, ...o }, N = wireNumbers(m), n = joints.length, rest = new Float64Array(3 * n); joints.forEach((j, i) => rest.set(j, 3 * i));
  const brk = new Uint8Array(Math.max(0, n - 1)); for (const b of o.breaks || []) brk[b] = 1;   /* segments that are NOT wire (the gap between two pieces) */
  const piece = new Int32Array(n); for (let i = 1; i < n; i++) piece[i] = piece[i - 1] + (brk[i - 1] ? 1 : 0);
  const L = new Float64Array(n - 1); for (let i = 0; i < n - 1; i++) L[i] = Math.hypot(joints[i + 1][0] - joints[i][0], joints[i + 1][1] - joints[i][1], joints[i + 1][2] - joints[i][2]);
  /* round 26: PIECES OF DIFFERENT GAUGE. o.radii (one per point; rodPieces makes it from o.pieceD, a diameter per piece) gives each piece its
     own mass, stiffness (EI, EA), plastic moment (Mp) and contact width. Same material (E, sy, rho) for all. Without it: one gauge, as before. */
  const aPt = o.radii ? Float64Array.from(o.radii) : null, aOf = i => aPt ? aPt[i] : N.a;
  /* round 44: o.stiffRadii / o.stiffX (per point): the radius the wire's stiffness and mass come from, and a factor on them, where a rod
     stands for something that isn't one round wire (a twisted pair as one rod: contact radius = its envelope, stiffness = the pair's) */
  const aS = i => o.stiffRadii ? o.stiffRadii[i] : aOf(i), sX = i => o.stiffX ? o.stiffX[i] : 1;
  const invMass = new Float64Array(n); for (let i = 0; i < n; i++) { const share = 0.5 * ((i > 0 && !brk[i - 1] ? L[i - 1] : 0) + (i < n - 1 && !brk[i] ? L[i] : 0)); invMass[i] = 1 / (m.rho * Math.PI * aS(i) * aS(i) * sX(i) * Math.max(share, 1e-6)); }
  let gFix = null; if (o.inertiaMass) { gFix = new Float64Array(n); for (let i = 0; i < n; i++) { const M = o.inertiaMass[i]; if (!(M > 0) || !(invMass[i] > 0)) continue; const real = 1 / invMass[i], wt = o.weightMass ? (o.weightMass[i] || real) : real; invMass[i] = 1 / M; gFix[i] = 1 - wt / M; } }   /* round 50 */
  const pins = o.pin || []; for (const i of pins) invMass[i] = 0;
  const body = world.addBody({ kind: 'rod', name: o.name || 'wire', n, rest, invMass, radius: N.a, colliders: o.colliders || [], substeps: o.substeps ?? 40, drag: o.dragRelative ? 0 : (o.drag ?? 0.5), gravity: o.gravity ?? 1, vmax: o.vmax ?? 30 });
  const p0 = body.p0, ids = new Int32Array(2 * (n - 1)), lids = new Int32Array(2 * (n - 1));
  for (let i = 0; i < n - 1; i++) { ids[2 * i] = p0 + i; ids[2 * i + 1] = p0 + i + 1; lids[2 * i] = i; lids[2 * i + 1] = i + 1; }
  const links = new DistanceGroup(ids, restLengths(rest, lids), 0, { name: 'wire-length' });
  let pin = null; if (pins.length) { const loc = new Float64Array(3 * pins.length); pins.forEach((i, r) => { const d = o.driver; if (!d) loc.set(joints[i], 3 * r); else loc.set(o.pinLocal ? o.pinLocal[r] : joints[i], 3 * r); }); pin = new AttachGroup(new Int32Array(pins.map(i => p0 + i)), loc, o.driver || null, 0); body.groups.push(pin); }
  const bend = new BendPlastic(body, n, N.EI, N.Mp, L); bend.brk = brk; bend.plastic = o.plastic === false ? 0 : 1; bend.EA = m.E * Math.PI * N.a * N.a;
  if (aPt) { bend.aPt = aPt; const ix = Array.from(aPt, (_, i) => i); bend.EIs = Float64Array.from(ix, i => m.E * Math.PI * aS(i) ** 4 / 4 * sX(i)); bend.Mps = Float64Array.from(ix, i => 4 / 3 * m.sy * aS(i) ** 3 * sX(i)); bend.EAs = Float64Array.from(ix, i => m.E * Math.PI * aS(i) * aS(i) * sX(i)); }
  if (o.joins) bend.joins = o.joins; if (o.noTouch) { bend.noTouch = new Uint8Array(n); for (const i of o.noTouch) bend.noTouch[i] = 1; }
  body.groups.push(bend);   // lengths + bending, solved together (direct)
  // its own thickness: no point closer than 2a to a segment of the wire that isn't its neighbour
  /* after the colliders and its own contacts push it about, the wire is solved once more, so it ends every substep the length it is (the
     contacts' pushes, solved before, piled up into stretch where turns press on turns under tension: tried) */
  /* round 3 (the spring-back trace): plastic flow is judged HERE, on the very last pass of the step, after the contacts and the final solve:
     the smoothest the wire ever is. Judged before the contacts, the contacts' micron pushes (a curvature jitter of ~0.5 /m, against an elastic
     range of only 1.3 /m) ratcheted the rest shape up, and the bent wire held ~25-75 % of its real moment: too little spring-back. */
  bend.judgeAfterContacts = true;
  /* round 7: contacts + friction and the wire's own solve take turns 3 times a substep. Done once, the last solve handed a point's held slip
     back to it through the wire (a piece touching at 2 points of 49 slid at 3 deg instead of 45: contacttest cross) */
  const CI = o.contactIters ?? 3;
  { const arc = new Float64Array(n); for (let i = 1; i < n; i++) arc[i] = brk[i - 1] ? 0 : arc[i - 1] + L[i - 1]; bend.arcS = arc; }   /* length along each wire, for the self-touch rule */
  bend.piece = piece; if (o.maxDepenetration !== undefined) bend.maxDepen = o.maxDepenetration;
  bend.gFix = gFix;
  bend.deadband = o.deadband ?? (typeof process !== 'undefined' && process.env && process.env.DEADBAND_N ? +process.env.DEADBAND_N : 0);   /* round 49 SOLVER SETTING, N; default 0 (off) */
  bend.warmNormal = o.warmNormal ?? (typeof process !== 'undefined' && process.env && process.env.WARMNORMAL === '1');   /* round 48 SOLVER SETTING (warm start, normal pushes only); default off; WARMNORMAL=1 for the tests */   /* round 39 SOLVER SETTING, m/s (default 0.3; 0 = off) */
  if (o.contactCompliance) bend.cc = o.contactCompliance; if (o.probeReverse) bend.probeReverse = true; if (o.probeEAx) bend.EA *= o.probeEAx;   /* round 14 probes */   /* round 11 probe: the touch's give (default the GUESS 1e-6 m/N) */
  /* ROUND 15: THE QUASI-STATIC DRAG, RELATIVE TO WHAT THE WIRE RESTS ON. The heavy drag that keeps this solve quasi-static was against the
     ROOM: on a tilting support the end going down was held back and the end going up pushed down, ~25 % each way at 30 deg/s (round 14's
     arithmetic; round 15's drag-10 probe). A real wire on a slowly tilting support feels no drag from the tilt. So the damping acts on each
     point's motion RELATIVE to the touching places it rests on (the average of its partners' motion this substep), and against the room only
     where it touches nothing. Same coefficient (o.drag), the engine's own drag set to 0. */
  const dragRel = (W, j) => { if (!o.dragRelative) return; const x = W.x, pp = W.p, w = W.w, damp = 1 - (o.drag ?? 0.5) / (W.rate * body.substeps), ref = new Float64Array(3 * n), cnt = new Float64Array(n);
    for (const [i, s2, t] of (bend.lastPairs || [])) { const A = 3 * (p0 + s2), B = A + 3, o3 = 3 * (p0 + i);
      for (let c = 0; c < 3; c++) { const dSeg = (1 - t) * (x[A + c] - pp[A + c]) + t * (x[B + c] - pp[B + c]), dPt = x[o3 + c] - pp[o3 + c]; ref[3 * i + c] += dSeg; ref[3 * s2 + c] += dPt * (1 - t); ref[3 * (s2 + 1) + c] += dPt * t; }
      cnt[i] += 1; cnt[s2] += 1 - t; cnt[s2 + 1] += t; }
    /* round 42: a point that touches nothing is damped relative to ITS OWN WIRE's mean motion this substep (internal damping), not the room:
       a falling body is never held back, wobble inside it still is. (Round 41: the pigtail's free tip, damped against the room at 100 /s,
       lagged the falling tie and the stiff wire yanked: 11.6 kN in free fall.) */
    const pm = new Map(); for (let i = 0; i < n; i++) { if (!w[p0 + i]) continue; const q = piece[i], o3 = 3 * (p0 + i); let e = pm.get(q); if (!e) pm.set(q, e = [0, 0, 0, 0]); e[0] += x[o3] - pp[o3]; e[1] += x[o3 + 1] - pp[o3 + 1]; e[2] += x[o3 + 2] - pp[o3 + 2]; e[3]++; }
    if (bend.diag46pts) { bend.drag46 = {}; for (const i of bend.diag46pts) { const o3 = 3 * (p0 + i), e = pm.get(piece[i]); bend.drag46[i] = { touching: cnt[i] > 1e-9, partners: +cnt[i].toFixed(2), ownMoveUm: +(Math.hypot(x[o3] - pp[o3], x[o3 + 1] - pp[o3 + 1], x[o3 + 2] - pp[o3 + 2]) * 1e6).toFixed(2), refUm: cnt[i] > 1e-9 ? +(Math.hypot(ref[3 * i], ref[3 * i + 1], ref[3 * i + 2]) / cnt[i] * 1e6).toFixed(2) : +(Math.hypot(e[0], e[1], e[2]) / e[3] * 1e6).toFixed(2), refIs: cnt[i] > 1e-9 ? 'partners' : 'own wire mean (' + e[3] + ' points)' }; } }
    for (let i = 0; i < n; i++) { if (!w[p0 + i]) continue; const o3 = 3 * (p0 + i), e = pm.get(piece[i]); for (let c = 0; c < 3; c++) { const r = cnt[i] > 1e-9 ? ref[3 * i + c] / cnt[i] : e[c] / e[3], dsp = x[o3 + c] - pp[o3 + c]; x[o3 + c] = pp[o3 + c] + r + damp * (dsp - r); } } };
  /* round 16: the relative drag now acts BEFORE the solve, on the predicted motion (where the engine's own drag sits), with the partners from
     the last substep's touches; round 15 applied it after the solve as a position shift and undid what the stick rows had placed (22 deg) */
  bend.dragRel = o.dragRelative ? dragRel : null;
  if (o.contactInSolve) body.collide = (W, b, j) => { bend.contactSolve(W, 2 * N.a, o.contactFriction ?? FRICTION['copper|copper'], j === body.substeps - 1, o.maxPass ?? 8); };   /* round 8 */
  else body.collide = (W, b, j) => { for (let it = 0; it < CI; it++) { if (o.selfContact !== false) selfContact(W, p0, n, 2 * N.a, brk, piece, o.contactFriction ?? FRICTION['copper|copper']); bend.solve(W, -1, it === CI - 1 && j === body.substeps - 1); } };
  let restSet = false; const origPre = body.pre;
  body.pre = (W, b, k) => { if (!restSet) { bend.setRest(W.x); restSet = true; } if (origPre) origPre(W, b, k); };
  return { body, kind: 'rod', n, links, bend, pin, material: m, numbers: N,
    /** let go of the pinned points (they get their mass back) */
    unpin(W) { if (!pin) return; pin.enabled = 0; for (const i of pins) { const share = 0.5 * ((i > 0 ? L[i - 1] : 0) + (i < n - 1 ? L[i] : 0)); W.w[p0 + i] = 1 / (N.massPerM * share); } },
    points(W, out = new Float64Array(3 * n)) { for (let i = 0; i < 3 * n; i++) out[i] = W.x[3 * p0 + i]; return out; } };
}

const CELL = new Map();
const CONTACTS = [], PENSUM = [];
export function selfContact(W, p0, n, dmin, brk, piece, mu) { CONTACTS.length = 0; PENSUM.length = 0; const x = W.x, w = W.w, pp = W.p, h = 0.006, key = (a, b, c) => (a * 73856093) ^ (b * 19349663) ^ (c * 83492791); CELL.clear();
  for (let s = 0; s < n - 1; s++) { if (brk && brk[s]) continue; const o = 3 * (p0 + s), cx = Math.floor((x[o] + x[o + 3]) / 2 / h), cy = Math.floor((x[o + 1] + x[o + 4]) / 2 / h), cz = Math.floor((x[o + 2] + x[o + 5]) / 2 / h), K = key(cx, cy, cz); let a = CELL.get(K); if (!a) CELL.set(K, a = []); a.push(s); }
  /* ROUND 6: + FRICTION (position based, Macklin et al. 2014 as the engine's colliders do): the sideways slip of the touching pair over this
     substep is cancelled while it is under mu_s x the push, else cut by mu_k x the push. mu: copper on copper, touch.mjs 'copper|copper'. */
  const ms = mu ? mu.ms : 0, mk = mu ? mu.mk : 0;
  for (let i = 0; i < n; i++) { const o = 3 * (p0 + i), px = x[o], py = x[o + 1], pz = x[o + 2], cx = Math.floor(px / h), cy = Math.floor(py / h), cz = Math.floor(pz / h);
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) { const a = CELL.get(key(cx + dx, cy + dy, cz + dz)); if (!a) continue;
      for (const s of a) { if ((!piece || piece[s] === piece[i]) && s >= i - 2 && s <= i + 1) continue; const A = 3 * (p0 + s), B = A + 3;
        const ex = x[B] - x[A], ey = x[B + 1] - x[A + 1], ez = x[B + 2] - x[A + 2], L2 = ex * ex + ey * ey + ez * ez; if (!(L2 > 1e-16)) continue; let t = ((px - x[A]) * ex + (py - x[A + 1]) * ey + (pz - x[A + 2]) * ez) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t;
        const qx = x[A] + ex * t, qy = x[A + 1] + ey * t, qz = x[A + 2] + ez * t, rx = x[o] - qx, ry = x[o + 1] - qy, rz = x[o + 2] - qz, d = Math.hypot(rx, ry, rz); if (d >= dmin || d < 1e-12) continue; selfContact.hits = (selfContact.hits || 0) + 1; if (selfContact.log) selfContact.log.push([i, s, +d.toFixed(5)]);
        const wi = w[p0 + i], wa = w[p0 + s], wb = w[p0 + s + 1], sw = wi + wa * (1 - t) * (1 - t) + wb * t * t; if (sw <= 0) continue; const pen = dmin - d, c = pen / sw, nx = rx / d, ny = ry / d, nz = rz / d;
        x[o] += wi * c * nx; x[o + 1] += wi * c * ny; x[o + 2] += wi * c * nz;
        const ca = wa * (1 - t) * c, cb = wb * t * c; x[A] -= ca * nx; x[A + 1] -= ca * ny; x[A + 2] -= ca * nz; x[B] -= cb * nx; x[B + 1] -= cb * ny; x[B + 2] -= cb * nz;
        if (ms > 0 && pp) CONTACTS.push([i, s, t, nx, ny, nz, pen, sw]); PENSUM[i] = (PENSUM[i] || 0) + pen;
        if (false) { const ux = (x[o] - pp[o]) - ((1 - t) * (x[A] - pp[A]) + t * (x[B] - pp[B])), uy = (x[o + 1] - pp[o + 1]) - ((1 - t) * (x[A + 1] - pp[A + 1]) + t * (x[B + 1] - pp[B + 1])), uz = (x[o + 2] - pp[o + 2]) - ((1 - t) * (x[A + 2] - pp[A + 2]) + t * (x[B + 2] - pp[B + 2]));
          const un = ux * nx + uy * ny + uz * nz, tx = ux - un * nx, ty = uy - un * ny, tz = uz - un * nz, tl = Math.hypot(tx, ty, tz); if (tl < 1e-12) continue;
          const f = tl < ms * pen ? 1 : Math.min(1, mk * pen / tl), cf = f / sw;   // the share of the slip to undo
          x[o] -= wi * cf * tx; x[o + 1] -= wi * cf * ty; x[o + 2] -= wi * cf * tz; const fa = wa * (1 - t) * cf, fb = wb * t * cf; x[A] += fa * tx; x[A + 1] += fa * ty; x[A + 2] += fa * tz; x[B] += fb * tx; x[B + 1] += fb * ty; x[B + 2] += fb * tz; } } } }
  /* the friction pass (round 6b): each point's grip is set by ALL its pushes this substep (two rails hold a wire in a groove), then each
     contact undoes the slip it still sees: all of it while that is under mu_s x the point's push, else mu_k x the push. Judged per contact
     (6a), a groove gripped at only half its push and let go at 30 deg instead of 49 (contacttest). */
  for (const [i, s2, t, nx, ny, nz, pen, sw] of CONTACTS) { const o = 3 * (p0 + i), A = 3 * (p0 + s2), B = A + 3, wi = w[p0 + i], wa = w[p0 + s2], wb = w[p0 + s2 + 1];
    const ux = (x[o] - pp[o]) - ((1 - t) * (x[A] - pp[A]) + t * (x[B] - pp[B])), uy = (x[o + 1] - pp[o + 1]) - ((1 - t) * (x[A + 1] - pp[A + 1]) + t * (x[B + 1] - pp[B + 1])), uz = (x[o + 2] - pp[o + 2]) - ((1 - t) * (x[A + 2] - pp[A + 2]) + t * (x[B + 2] - pp[B + 2]));
    const un = ux * nx + uy * ny + uz * nz, tx = ux - un * nx, ty = uy - un * ny, tz = uz - un * nz, tl = Math.hypot(tx, ty, tz); if (tl < 1e-12) continue;
    const P = PENSUM[i] || pen, f = tl < ms * P ? 1 : Math.min(1, mk * P / tl), cf = f / sw;
    x[o] -= wi * cf * tx; x[o + 1] -= wi * cf * ty; x[o + 2] -= wi * cf * tz; const fa = wa * (1 - t) * cf, fb = wb * t * cf; x[A] += fa * tx; x[A + 1] += fa * ty; x[A + 2] += fa * tz; x[B] += fb * tx; x[B + 1] += fb * ty; x[B + 2] += fb * tz; } }
