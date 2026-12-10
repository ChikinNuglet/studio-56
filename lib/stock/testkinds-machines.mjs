

import { MATERIALS } from './materials.mjs';
import { pinShear } from './fasteners.mjs';
import { jointsOutside } from './benchcheck.mjs';
import * as BRK from './breaking.mjs';

const lab = (v, src, u = 'mm', is = 'OURS') => ({ [u]: v, is, src: 'testkinds-machines.mjs: ' + src });
const partOf = (rc, n, w) => { const p = (rc.parts || []).find(q => q.name === n); if (!p) throw new Error(`recipe: test.${w} names no part "${n}"`); return p; };
const A36 = MATERIALS.steel.grades['A36 (angles, channels, plate)'];
const Z = [0, 0, 1];
const V3 = () => new Float64Array(3);
/** a WORLD offset from the body's centre at step 0 (recipes give points that way: parts start square, a disc or rod is turned onto its axis)
 *  -> the body's own local point */
export function localOf(b, off) { const i = b.init, x = -i[3], y = -i[4], z = -i[5], w = i[6], l = off, tx = 2 * (y * l[2] - z * l[1]), ty = 2 * (z * l[0] - x * l[2]), tz = 2 * (x * l[1] - y * l[0]);
  return [l[0] + w * tx + (y * tz - z * ty), l[1] + w * ty + (z * tx - x * tz), l[2] + w * tz + (x * ty - y * tx)]; }
/** a local point in world at the body's START pose (before the world is finalised: body.S does not exist yet) */
function atStart(b, l, out = V3()) { const i = b.init, x = i[3], y = i[4], z = i[5], w = i[6], tx = 2 * (y * l[2] - z * l[1]), ty = 2 * (z * l[0] - x * l[2]), tz = 2 * (x * l[1] - y * l[0]);
  out[0] = i[0] + l[0] + w * tx + (y * tz - z * ty); out[1] = i[1] + l[1] + w * ty + (z * tx - x * tz); out[2] = i[2] + l[2] + w * tz + (x * ty - y * tx); return out; }

// ------------------------------------------------------------------------------------------------------------- the rope

export function ropeBreak(material, dMm) {
  if (typeof BRK.ropeBreakN !== 'function') throw new Error('rope: breaking.mjs has no ropeBreakN (no sourced rope break loads on the shelf)');
  return { N: BRK.ropeBreakN(material, dMm), src: 'breaking.mjs ropeBreakN("' + material + '", ' + dMm + ' mm): FAO vegetable-fibre rope table (the builder, shelf-gaps team)' };
}

/** A ROPE through the rigid engine. nodes (in order along the rope):
 *    { body, at: [x, y, z] local m }                               a tied end (a hook, an eye)
 *    { body, sheave: { at: local centre m, r: m, pin: mm } }       a free sheave turning on a pin in that body; axis world z
 *    { body, drum: { at: local centre m, r: m } }                  a drum the rope is wound on (first or last node only); axis world z
 *  Rope centreline radii are used throughout (r = the sheave's or drum's own radius + half the rope). The geometry is solved in the x-y
 *  plane (all axles along z: the tangent from one round thing to the next); the z offsets between nodes go into each straight run's length.
 *  The rope is cut to the length its path has at step 0 (taut, as a rope is pulled snug before a test). o: { dMm, material, name, breakN, breakSrc } */
export function rope(R, nodes, o = {}) {
  const n = nodes.length; if (n < 2) throw new Error('rope: a rope needs two ends');
  nodes.forEach((q, i) => { if (q.drum && i !== 0 && i !== n - 1) throw new Error('rope: a drum can only be at an end of the rope (it is wound on it)'); });
  const br = o.breakN != null ? { N: o.breakN, src: o.breakSrc || 'given' } : ropeBreak(o.material || 'hemp rope', o.dMm);
  const C = nodes.map(() => V3()), T = nodes.map(() => [V3(), V3()]), rad = nodes.map(q => q.sheave ? q.sheave.r : q.drum ? q.drum.r : 0), rho = new Float64Array(n);
  const pinLim = nodes.map(q => q.sheave ? pinShear({ d: q.sheave.pin, planes: 2, fu: A36.Fu / 1e6 }) : Infinity);
  let live = false;
  const centres = () => { for (let i = 0; i < n; i++) { const q = nodes[i], l = q.sheave ? q.sheave.at : q.drum ? q.drum.at : q.at; if (live) q.body.toWorld(l, C[i]); else atStart(q.body, l, C[i]); } };
  // the turn at each sheave (left = counter-clockwise seen from +z): the rope runs on the outside of the turn, so its signed radius is -turn x r.
  // A drum at an end: o.sides[i] says which side of the drum the rope leaves on ('+x' / '-x'); checked against the first straight run.
  centres();
  for (let i = 0; i < n; i++) { const q = nodes[i]; if (!rad[i]) continue;
    if (q.sheave) { const a = C[i], p = C[i - 1], s = C[i + 1], cr = (a[0] - p[0]) * (s[1] - a[1]) - (a[1] - p[1]) * (s[0] - a[0]); // centres in one line (a tackle's blocks one over the other): the rope keeps to the side it came in on (the same signed radius
      // as the round thing before it: the run between them is straight and parallel to the line); a tied end before it cannot say: refused
      if (Math.abs(cr) < 1e-12 * Math.max(1, Math.hypot(a[0] - p[0], a[1] - p[1]) * Math.hypot(s[0] - a[0], s[1] - a[1]) * 1e6)) { if (!rho[i - 1]) throw new Error('rope: the rope runs straight from a tied end past sheave ' + i + ': move the tied end to the side the rope should lie on'); rho[i] = rho[i - 1]; }
      else rho[i] = -Math.sign(cr) * rad[i]; }
    else { const other = C[i === 0 ? 1 : i - 1], dx = (i === 0 ? other[0] - C[i][0] : C[i][0] - other[0]), dy = (i === 0 ? other[1] - C[i][1] : C[i][1] - other[1]), D = Math.hypot(dx, dy);
      const px = -dy / D, side = q.drum.side; rho[i] = rad[i] * Math.sign(px * side) || rad[i]; } }
  // geometry: the tangent points of each straight run, its direction, the length (straight runs + the arcs round the sheaves)
  const U = Array.from({ length: n - 1 }, () => V3()), NRM = Array.from({ length: n - 1 }, () => [0, 0]);
  function geom() { centres(); let L = 0;
    for (let k = 0; k < n - 1; k++) { const a = C[k], b = C[k + 1], dx = b[0] - a[0], dy = b[1] - a[1], D = Math.hypot(dx, dy); if (D < 1e-9) throw new Error('rope: two nodes on one spot');
      const s = (rho[k] - rho[k + 1]) / D; if (Math.abs(s) >= 1) throw new Error('rope: two round things overlap (no straight run between them)');
      const ux = dx / D, uy = dy / D, c = Math.sqrt(1 - s * s), nx = s * ux - c * uy, ny = s * uy + c * ux; NRM[k][0] = nx; NRM[k][1] = ny;
      const P = T[k][1], Q = T[k + 1][0]; P[0] = a[0] + rho[k] * nx; P[1] = a[1] + rho[k] * ny; P[2] = a[2]; Q[0] = b[0] + rho[k + 1] * nx; Q[1] = b[1] + rho[k + 1] * ny; Q[2] = b[2];
      const ex = Q[0] - P[0], ey = Q[1] - P[1], ez = Q[2] - P[2], l = Math.sqrt(ex * ex + ey * ey + ez * ez); U[k][0] = ex / l; U[k][1] = ey / l; U[k][2] = ez / l; L += l; }
    for (let i = 1; i < n - 1; i++) { if (!rad[i]) continue; const a = NRM[i - 1], b = NRM[i], dot = a[0] * b[0] + a[1] * b[1], cr = a[0] * b[1] - a[1] * b[0];
      // the arc the rope lies on: from the incoming run's touch point round to the outgoing one, the way the rope turns
      let ang = Math.atan2(cr, dot); const turn = -Math.sign(rho[i]); ang *= turn; if (ang < 0) ang += 2 * Math.PI; L += rad[i] * ang; }
    return L; }
  const L0 = geom(); live = true;
  // a drum pays rope out as it turns: first node C += rho0 theta0, last node C -= rho theta (signs from the tangent point's own motion)
  const drumIdx = [0, n - 1].filter(i => nodes[i].drum), unwound = () => 0;
  const j = R.joint({ kind: 'rope', name: o.name || 'rope', a: nodes[0].body, b: nodes[n - 1].body, bodies: nodes.map(q => q.body), stateInit: [0, -1, 0, 0], lam: 0, most: 0, tension: 0, breakN: br.N, breakSrc: br.src, L0,
    begin() { this.lam = 0; },
    solve(R2) { const S = R2.world.state; if (S[this.off] > 0.5) return; let L = geom();
      for (const i of drumIdx) { const th = S[this.off + 2 + (i === 0 ? 0 : 1)] + R2._dtheta(nodes[i].body, Z); L += (i === 0 ? 1 : -1) * rho[i] * th; }
      const Cv = L - L0; if (Cv <= 0 && this.lam === 0) return;   // slack: a rope never pushes
      // each node's gradient (the change of the rope's length as that point moves) and the point it acts at
      let w = 0; const G = [];
      for (let i = 0; i < n; i++) { const g = [0, 0, 0]; if (i > 0) { g[0] += U[i - 1][0]; g[1] += U[i - 1][1]; g[2] += U[i - 1][2]; } if (i < n - 1) { g[0] -= U[i][0]; g[1] -= U[i][1]; g[2] -= U[i][2]; }
        const q = nodes[i], P = q.drum ? (i === 0 ? T[0][1] : T[n - 1][0]) : C[i], S0 = q.body.S, ob = q.body.off, m = Math.hypot(g[0], g[1], g[2]);
        const r = [P[0] - S0[ob], P[1] - S0[ob + 1], P[2] - S0[ob + 2]]; G.push({ b: q.body, r, g, m }); }
      // bodies that carry two nodes (a block with two sheaves) are one body: their generalised inverse mass sums the linear and angular parts first
      const per = new Map(); for (const e of G) { if (!e.m || e.b.fixed) continue; let a = per.get(e.b); if (!a) per.set(e.b, a = { L: [0, 0, 0], A: [0, 0, 0] });
        for (let k = 0; k < 3; k++) a.L[k] += e.g[k]; a.A[0] += e.r[1] * e.g[2] - e.r[2] * e.g[1]; a.A[1] += e.r[2] * e.g[0] - e.r[0] * e.g[2]; a.A[2] += e.r[0] * e.g[1] - e.r[1] * e.g[0]; }
      const IA = V3(); for (const [b, a] of per) { b.iI(a.A[0], a.A[1], a.A[2], IA); w += b.invM * (a.L[0] ** 2 + a.L[1] ** 2 + a.L[2] ** 2) + a.A[0] * IA[0] + a.A[1] * IA[1] + a.A[2] * IA[2]; }
      if (w <= 0) return; let tot = this.lam - Cv / w; if (tot > 0) tot = 0;   // lam <= 0: the rope only pulls
      const dl = tot - this.lam; this.lam = tot; if (dl === 0) return;
      for (const e of G) if (e.m) R2._push(e.b, e.r[0], e.r[1], e.r[2], e.g[0] * dl, e.g[1] * dl, e.g[2] * dl, 1); },
    end(R2, h, t) { const S = R2.world.state; for (const i of drumIdx) S[this.off + 2 + (i === 0 ? 0 : 1)] += R2._dtheta(nodes[i].body, Z);
      if (S[this.off] > 0.5) { this.tension = 0; return; } const F = -this.lam / (h * h); this.tension = F; if (F > this.most) this.most = F;
      let why = F > br.N ? 'rope' : null; if (!why) { geom(); for (let i = 1; i < n - 1; i++) if (nodes[i].sheave) { const gx = U[i - 1][0] - U[i][0], gy = U[i - 1][1] - U[i][1], gz = U[i - 1][2] - U[i][2]; if (F * Math.hypot(gx, gy, gz) > pinLim[i]) why = 'sheave pin ' + i; } }
      if (why) { S[this.off] = 1; S[this.off + 1] = t; this.why = why; } },
    get broken() { return R.world.state && this.off >= 0 ? R.world.state[this.off] > 0.5 : false; },
    turned(i) { return R.world.state[this.off + 2 + (i === 0 ? 0 : 1)]; },
    falls(body) { let k = 0; for (let s = 0; s < n - 1; s++) if ((nodes[s].body === body) !== (nodes[s + 1].body === body)) k++; return k; } });
  return j;
}

/** BEARINGS on several bodies at once (a wheel glued to its drum: one stub in each end): ball joints from each body's point into ITS bench
 *  post, each pushing back on that post; a stub shears past EC3 0.6 fu A (one plane). As testkinds-statics.mjs bearing(), per mount body. */
export function bearings(R, mounts, { shaft, name }) {
  const pts = mounts.map(m => { const c = m.body.init; return { body: m.body, post: m.post, l: localOf(m.body, [m.at[0] - c[0], m.at[1] - c[1], m.at[2] - c[2]]), w: m.at.slice(), lam: [0, 0, 0] }; });   // body-local (a rod or disc is a turned body)
  const limit = pinShear({ d: shaft, planes: 1, fu: A36.Fu / 1e6 }), PA = V3();
  return R.joint({ kind: 'bearing', name: name || 'bearings', a: mounts[0].body, b: mounts[0].post, stateInit: [0, -1], limit, most: 0, shaft_mm: shaft,
    begin() { for (const p of pts) p.lam.fill(0); },
    solve(R2) { const S = R2.world.state; if (S[this.off] > 0.5) return;
      for (const p of pts) for (let k = 0; k < 3; k++) { const a = p.body, o = a.off, Sa = a.S, post = p.post, Sp = post.S, op = post.off; a.toWorld(p.l, PA); const Cv = PA[k] - p.w[k]; if (Cv === 0) continue;
        const rx = PA[0] - Sa[o], ry = PA[1] - Sa[o + 1], rz = PA[2] - Sa[o + 2], e = [0, 0, 0]; e[k] = 1; const w = R2._w(a, rx, ry, rz, e[0], e[1], e[2]); if (w <= 0) continue; const dl = -Cv / w; p.lam[k] += dl;
        R2._push(a, rx, ry, rz, e[0] * dl, e[1] * dl, e[2] * dl, 1); R2._push(post, PA[0] - Sp[op], PA[1] - Sp[op + 1], PA[2] - Sp[op + 2], e[0] * dl, e[1] * dl, e[2] * dl, -1); } },
    end(R2, h, t) { const S = R2.world.state; if (S[this.off] > 0.5) return; const ih2 = 1 / (h * h);
      for (const p of pts) { const F = Math.hypot(p.lam[0], p.lam[1], p.lam[2]) * ih2; if (F > this.most) this.most = F; if (F > limit) { S[this.off] = 1; S[this.off + 1] = t; } } },
    get broken() { return R.world.state && this.off >= 0 ? R.world.state[this.off] > 0.5 : false; } });
}

// ------------------------------------------------------------------------------------------------------------- the coil spring
// ROUND 1 FINDING (Dec 3): the coil built as 72 light wire bodies (0.066 g each) welded end to end under a 75 g platen did NOT converge:
// the joints are solved one after another, and a stiff chain of light pieces needs on the order of N^2 passes. With 24, 200 and 1000
// passes it sagged 30 / 8 / 8 mm under 0.74 N where the wire allows 0.28 mm (and rang at about a tenth of its frequency). So the wire is
// solved the way one would by hand for a spring pressed slowly: the pieces are MASSLESS (quasi-static: 4.7 g of wire under a 75 g platen)
// and the coil's flexibility at its top is the SUM over every weld of that weld's own compliance carried to the top (the flexibility method
// for a chain: a wrench at the top reaches weld i as F and M + (p - v_i) x F; the weld gives by L/EA, L/kGA, L/GJ, L/EI in its own frame
// (rigid.weld's own formulas); the top moves by the sum). Same welds, same numbers, same geometry; no rate is typed anywhere. The 6 x 6
// result is ONE joint between the two platens, solved in one go each pass (XPBD with a full compliance matrix).
function solveN(A, b, n) { const M = A.map(r => r.slice()), x = b.slice();
  for (let c = 0; c < n; c++) { let p = c; for (let i = c + 1; i < n; i++) if (Math.abs(M[i][c]) > Math.abs(M[p][c])) p = i; [M[c], M[p]] = [M[p], M[c]]; [x[c], x[p]] = [x[p], x[c]];
    for (let i = c + 1; i < n; i++) { const f = M[i][c] / M[c][c]; for (let j = c; j < n; j++) M[i][j] -= f * M[c][j]; x[i] -= f * x[c]; } }
  for (let c = n - 1; c >= 0; c--) { let v = x[c]; for (let j = c + 1; j < n; j++) v -= M[c][j] * x[j]; x[c] = v / M[c][c]; } return x; }
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** the coil's wire, piece by piece. spec (SI): { material, d, D (mean), n (active turns), pitch, perTurn, base: [x, y, z] (the wire's
 *  centreline at its first point) } -> { welds: [{ v, t (tangent), L }], first, last, side (square weld face), M, props } */
export function coilWire(s) {
  const M = MATERIALS[s.material]; if (!M || !(M.E > 0) || !(M.G > 0) || !(M.tauAllow > 0) || !(M.density > 0)) throw new Error(`coil: material "${s.material}" needs density, E, G and tauAllow on the shelf (materials.mjs)`);
  const N = Math.round(s.n * s.perTurn), R0 = s.D / 2, dphi = 2 * Math.PI / s.perTurn, dy = s.pitch / s.perTurn, a = s.d * Math.pow(3 * Math.PI / 16, 0.25);
  const P = i => [s.base[0] + R0 * Math.cos(i * dphi), s.base[1] + i * dy, s.base[2] + R0 * Math.sin(i * dphi)], arc = Math.hypot(R0 * dphi, dy), welds = [];
  const chord = i => { const A = P(i), B = P(i + 1), l = Math.hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]); return [(B[0] - A[0]) / l, (B[1] - A[1]) / l, (B[2] - A[2]) / l]; };
  // the seat at each end (half a piece of wire between the seat and the first piece's middle), then a weld at every inner corner (one
  // piece's length of wire, middle to middle): 2 x 1/2 + (N - 1) = N pieces of wire in all, the coil's whole length
  welds.push({ v: P(0), t: chord(0), L: arc / 2, seat: 0 });
  for (let i = 1; i < N; i++) { const t1 = chord(i - 1), t2 = chord(i), t = [t1[0] + t2[0], t1[1] + t2[1], t1[2] + t2[2]], l = Math.hypot(...t); welds.push({ v: P(i), t: t.map(x => x / l), L: arc }); }
  welds.push({ v: P(N), t: chord(N - 1), L: arc / 2, seat: 1 });
  return { welds, first: P(0), last: P(N), side: a, M, props: { N, arc, R0, a, d: s.d, length: N * arc, mass: M.density * Math.PI * s.d * s.d / 4 * N * arc } };
}
/** the 6 x 6 flexibility of the coil at point p (its top), world frame: [dx; dtheta] = F6 [F; M] */
export function coilFlex(W, p) {
  const { M } = W, a = W.side, A = a * a, I = a ** 4 / 12, J = a ** 4 / 6, kap = 5 / 6, F6 = Array.from({ length: 6 }, () => new Array(6).fill(0));
  for (const w of W.welds) { const n = w.t, e1 = Math.abs(n[1]) < 0.9 ? cross(cross(n, [0, 1, 0]), n) : cross(cross(n, [1, 0, 0]), n), l1 = Math.hypot(...e1), u1 = e1.map(x => x / l1), u2 = cross(n, u1), fr = [n, u1, u2];
    const c = [w.L / (M.E * A), w.L / (kap * M.G * A), w.L / (kap * M.G * A), w.L / (M.G * J), w.L / (M.E * I), w.L / (M.E * I)], r = [p[0] - w.v[0], p[1] - w.v[1], p[2] - w.v[2]];
    for (let k = 0; k < 6; k++) { const F = [0, 0, 0], Mm = [0, 0, 0]; if (k < 3) F[k] = 1; else Mm[k - 3] = 1; const Mi = [Mm[0] + r[1] * F[2] - r[2] * F[1], Mm[1] + r[2] * F[0] - r[0] * F[2], Mm[2] + r[0] * F[1] - r[1] * F[0]];
      const f = fr.map(e => dot(e, F)), m = fr.map(e => dot(e, Mi)), th = [0, 0, 0], tr = [0, 0, 0];
      for (let q = 0; q < 3; q++) for (let z = 0; z < 3; z++) { th[z] += fr[q][z] * c[3 + q] * m[q]; tr[z] += fr[q][z] * c[q] * f[q]; }
      const dx = cross(th, r); for (let z = 0; z < 3; z++) { F6[z][k] += tr[z] + dx[z]; F6[3 + z][k] += th[z]; } } }
  return F6;
}
function qturnBody(b, w) { const S = b.S, o = b.off, qx = S[o + 3], qy = S[o + 4], qz = S[o + 5], qw = S[o + 6];   // as rigid.mjs qturn: q += 0.5 (w, 0) q, normalised
  const x = qx + 0.5 * (w[0] * qw + w[1] * qz - w[2] * qy), y = qy + 0.5 * (w[1] * qw + w[2] * qx - w[0] * qz), z = qz + 0.5 * (w[2] * qw + w[0] * qy - w[1] * qx), ww = qw + 0.5 * (-w[0] * qx - w[1] * qy - w[2] * qz);
  const l = Math.hypot(x, y, z, ww); S[o + 3] = x / l; S[o + 4] = y / l; S[o + 5] = z / l; S[o + 6] = ww / l; b.sync(); }
/** THE COIL SPRING as one joint between a lower bench body and an upper free body: it holds the upper body's point at the coil's top, and
 *  its turn, to where they started, exactly as compliant as the wire (coilFlex). Massless wire, small movements (linear). Reads the wrench
 *  it carries at the top and the worst shear in the wire; it lets go past the wire's tauAllow (the spring takes a set). */
export function coil(R, base, top, W, name, at, carry) {
  const p0 = (at || W.last).slice(), Kc = coilFlex(W, p0), st = { lam: new Array(6).fill(0), wrench: new Array(6).fill(0), tau: 0, tauMax: 0 };
  // carry (optional): a wrench [F; M] at p0 the coil already holds at step 0 (the upper platen's own weight): the coil starts squeezed by
  // exactly the give its own flexibility gives under it (pre = F6 carry), so the platen starts AT REST on it instead of dropping and ringing
  // (the wire's damping is not on the shelf: a dropped platen would ring for ever). Same numbers, nothing typed.
  const pre = carry ? Kc.map(r => r.reduce((s2, v, k) => s2 + v * carry[k], 0)) : [0, 0, 0, 0, 0, 0];
  const q0 = top.init.slice(3, 7), c0 = top.init.slice(0, 3), lp = localOf(top, [p0[0] - c0[0], p0[1] - c0[1], p0[2] - c0[2]]), PA = V3(), V = V3();
  return R.joint({ kind: 'coil spring', name: name || 'coil spring', a: top, b: base, stateInit: [0, -1], flex: Kc, W, st, p0,
    begin() { st.lam.fill(0); },
    solve(R2, h) { const S = R2.world.state; if (S[this.off] > 0.5) return; const b = top, o = b.off, Sb = b.S; b.toWorld(lp, PA); const r = [PA[0] - Sb[o], PA[1] - Sb[o + 1], PA[2] - Sb[o + 2]];
      // the turn since step 0: q q0^-1 (small: its vector part x 2)
      const qx = Sb[o + 3], qy = Sb[o + 4], qz = Sb[o + 5], qw = Sb[o + 6], px = -q0[0], py = -q0[1], pz = -q0[2], pw = q0[3];
      const dx = qw * px + qx * pw + qy * pz - qz * py, dy = qw * py - qx * pz + qy * pw + qz * px, dz = qw * pz + qx * py - qy * px + qz * pw, dw = qw * pw - qx * px - qy * py - qz * pz, sg = dw < 0 ? -2 : 2;
      const C = [PA[0] - p0[0] + pre[0], PA[1] - p0[1] + pre[1], PA[2] - p0[2] + pre[2], sg * dx + pre[3], sg * dy + pre[4], sg * dz + pre[5]], ih2 = 1 / (h * h);
      const A = Array.from({ length: 6 }, () => new Array(6).fill(0));
      for (let k = 0; k < 6; k++) { const th = V3(); let lin = [0, 0, 0]; if (k < 3) { const e = [0, 0, 0]; e[k] = 1; lin = e.map(x => x * b.invM); const c = cross(r, e); b.iI(c[0], c[1], c[2], th); } else { const e = [0, 0, 0]; e[k - 3] = 1; b.iI(e[0], e[1], e[2], th); }
        const mv = cross([th[0], th[1], th[2]], r); for (let z = 0; z < 3; z++) { A[z][k] = lin[z] + mv[z]; A[3 + z][k] = th[z]; } }
      const rhs = new Array(6); for (let z = 0; z < 6; z++) { let s2 = C[z]; for (let k = 0; k < 6; k++) { A[z][k] += Kc[z][k] * ih2; s2 += Kc[z][k] * ih2 * st.lam[k]; } rhs[z] = -s2; }
      const dl = solveN(A, rhs, 6); for (let k = 0; k < 6; k++) st.lam[k] += dl[k];
      // the linear impulse at the point (it also turns the body by r x p), then the pure turn
      R2._push(b, r[0], r[1], r[2], dl[0], dl[1], dl[2], 1); if (dl[3] || dl[4] || dl[5]) { b.iI(dl[3], dl[4], dl[5], V); qturnBody(b, V); }
      // the base is a bench: its push back is read by the bench meter (the same wrench, the other way, at the coil's top point)
      if (base.fixed) R2._push(base, PA[0] - base.S[base.off], PA[1] - base.S[base.off + 1], PA[2] - base.S[base.off + 2], dl[0], dl[1], dl[2], -1); },
    end(R2, h, t) { const S = R2.world.state; if (S[this.off] > 0.5) return; const ih2 = 1 / (h * h); for (let k = 0; k < 6; k++) st.wrench[k] = st.lam[k] * ih2;
      // the worst shear in the round wire at any weld, from the wrench carried there: |T| 16 / (pi d^3) + 4 |V| / (3 A)
      const F = st.wrench.slice(0, 3), Mt = st.wrench.slice(3), dd = W.props.d; let worst = 0;
      for (const w of W.welds) { const r = [p0[0] - w.v[0], p0[1] - w.v[1], p0[2] - w.v[2]], Mi = [Mt[0] + r[1] * F[2] - r[2] * F[1], Mt[1] + r[2] * F[0] - r[0] * F[2], Mt[2] + r[0] * F[1] - r[1] * F[0]];
        const T = Math.abs(dot(Mi, w.t)), Vt = Math.hypot(...cross(F, w.t)), tau = 16 * T / (Math.PI * dd ** 3) + 4 * Vt / (3 * Math.PI * dd * dd / 4); if (tau > worst) worst = tau; }
      st.tau = worst; if (worst > st.tauMax) st.tauMax = worst; if (worst > W.M.tauAllow) { S[this.off] = 1; S[this.off + 1] = t; } },
    get broken() { return R.world.state && this.off >= 0 ? R.world.state[this.off] > 0.5 : false; } });
}

// ------------------------------------------------------------------------------------------------------------- rate
// test: { kind: "rate", coil: { material, d {mm}, D {mm} (mean), n {count} active turns, pitch {mm}, perTurn {count} }, base: bench part (the
// lower platen, the coil stands on its top centre), top: free part (the upper platen, its bottom face on the coil's last turn), speed {mm/s},
// start {s}, cell {N/mm}, until {s}, from {N}, to {N} (the read range of the push) }
const rate = {
  words: 'rate spring rate stiffness spring constant hooke k coil spring compression spring helical spring wire spring force per mm spring tester',
  expand(rc) { const t = rc.test; partOf(rc, t.base, 'base'); const top = partOf(rc, t.top, 'top');
    rc.load = { kind: 'push', on: t.top, toward: '-y', at: lab([0, top.size.mm[1] / 2, 0], 'the top face of the upper platen, on the coil\'s axis'), speed: t.speed, start: t.start, cell: t.cell, until: t.until, touch: true, reactsOn: 'floor',
      reactsWhy: 'a spring tester standing on the floor presses the upper platen down' };
    return rc; },
  build(ctx) { const { test, num, parts, specs, R, load } = ctx, base = parts[test.base], top = parts[test.top];
    if (!base || specs[test.base].kind !== 'bench') throw new Error('recipe: test "rate": "base" must be a bench part (the lower platen)');
    if (!top || specs[test.top].kind === 'bench') throw new Error('recipe: test "rate": "top" must be a free part (the upper platen)');
    const c = test.coil, mat = c.material, d = num(c.d, 'test.coil.d').si, D = num(c.D, 'test.coil.D').si, n = num(c.n, 'test.coil.n').si, p = num(c.pitch, 'test.coil.pitch').si, per = num(c.perTurn, 'test.coil.perTurn').si;
    if (!(per >= 12)) throw new Error('recipe: test "rate": at least 12 wire pieces a turn (perTurn)');
    if (!(p > d * 1.05)) throw new Error('recipe: test "rate": the pitch must leave a gap between the turns (pitch > 1.05 d)');
    const bs = specs[test.base], ts = specs[test.top], bTop = (bs.at[1] + bs.size[1] / 2), tBot = (ts.at[1] - ts.size[1] / 2), want = bTop + n * p + d;
    if (Math.abs(tBot - want) > 1e-5) throw new Error(`recipe: test "rate": the upper platen's bottom must rest on the coil's last turn: at ${(want * 1000).toFixed(3)} mm (lower platen top ${(bTop * 1000).toFixed(3)} + n x pitch + d), not ${(tBot * 1000).toFixed(3)} mm`);
    if (Math.hypot(ts.at[0] - bs.at[0], ts.at[2] - bs.at[2]) > 1e-6) throw new Error('recipe: test "rate": the two platens must be on one axis (the coil stands on the lower platen\'s centre)');
    for (const P of [bs, ts]) if (Math.min(P.size[0], P.size[2]) < D + 2 * d) throw new Error('recipe: test "rate": each platen must be wider than the coil (D + 2d)');
    const W = coilWire({ material: mat, d, D, n, pitch: p, perTurn: per, base: [bs.at[0], bTop + d / 2, bs.at[2]] });
    // the joint holds the upper platen at the point on the coil's AXIS in its bottom face (the platen is rigid: where the wire's end meets it
    // and where the axis meets it move together); held there, the coil's axial rate is what the welds give (checked: 2641 N/mm at 12 a turn)
    const pAx = [bs.at[0], bTop + n * p + d, bs.at[2]], mg = [0, -ctx.g / top.invM, 0], tc = [top.init[0] - pAx[0], top.init[1] - pAx[1], top.init[2] - pAx[2]],
      K = coil(R, base, top, W, 'coil spring', pAx, [mg[0], mg[1], mg[2], ...cross(tc, mg)]), own = new Set([K]), M = W.M;
    // THE SEATS are the coil's two ends on the platens (closed and ground ends, held by their own load), WATCHED: the spring may only push
    // the upper platen (never pull it down) and the moment at each end must stay inside the end turn's footprint (|M across| <= push x (D + d)).
    const st = { y0: null, n: 0, sF: 0, sX: 0, sFF: 0, sFX: 0, seatPull: 0, seatLever: 0, tilt: 0, travel: 0, Fmax: 0 }, from = num(test.from, 'test.from').si, to = num(test.to, 'test.to').si;
    if (!(to > from && from > 0)) throw new Error('recipe: test "rate": read range from < to, both pushes in N');
    R.joint({ kind: 'meter', name: 'rate meter', a: top, b: top, stateInit: [], begin() {}, solve() {},
      end(R2, h, t) { const y = top.position()[1]; if (t < load.t0) { st.y0 = y; return; } const F = Math.max(0, load.sign * load.press.force), x = st.y0 - y; st.travel = x; if (F > st.Fmax) st.Fmax = F;
        if (F >= from && F <= to) { st.n++; st.sF += F; st.sX += x; st.sFF += F * F; st.sFX += F * x;
          const w = K.st.wrench, Fy = w[1];   // the spring's push on the upper platen (+y = up)
          if (Fy < 0) st.seatPull = Math.max(st.seatPull, -Fy);
          for (const sv of [W.welds[0].v, W.last]) { const r = [pAx[0] - sv[0], pAx[1] - sv[1], pAx[2] - sv[2]], Mi = [w[3] + r[1] * w[2] - r[2] * w[1], w[4] + r[2] * w[0] - r[0] * w[2], w[5] + r[0] * w[1] - r[1] * w[0]];
            const across = Math.hypot(Mi[0], Mi[2]), lim = Math.max(0, Fy) * (D + d); if (across > lim * 1.001) st.seatLever = Math.max(st.seatLever, across - lim); }
          const q = top.quaternion(); st.tilt = Math.max(st.tilt, 2 * Math.asin(Math.min(1, Math.hypot(q[0], q[2]))) * 180 / Math.PI); } } });
    ctx.constraints.push({ kind: 'coil spring (testkinds-machines.mjs coilWire + coil): ' + W.props.N + ' straight pieces of ' + mat + ' welded end to end (each weld: twist L/GJ, bending L/EI, stretch L/EA, shear L/kGA, L = the wire between piece middles), condensed to one 6 x 6 flexibility at the upper platen (massless wire, linear); seats watched: push only, moment inside the end turn',
      wire_mm: d * 1000, coil_mm: D * 1000, turns: n, pitch_mm: p * 1000, piecesPerTurn: per, weldFace_mm: +(W.side * 1000).toFixed(4), wireLength_mm: +(W.props.length * 1000).toFixed(2), wireMass_g_notInSim: +(W.props.mass * 1000).toFixed(2),
      axialFlex_mm_per_N: +(K.flex[1][1] * 1000).toFixed(6), G_Pa: M.G, E_Pa: M.E, tauAllow_Pa: M.tauAllow, src: M.source });
    const TW = touchWatch(R, [top], 'the upper platen: nothing but the coil and the crosshead');
    return { t0: load.t0, until: load.until, machine: {},
      frame() { return st.n > 20 && load.sign * load.press.force > to * 1.05 ? 'done' : null; },
      read(r) { const den = st.n * st.sFF - st.sF * st.sF, slope = st.n > 10 && den > 0 ? (st.n * st.sFX - st.sF * st.sX) / den : null, k = slope ? 1 / slope : null;   // x = a + F/k: k from the slope
        const broke = r.R.breaks.length > 0 || K.broken, jo = jointsOutside(R, [top], { own }), gap = p - d - st.travel / n;
        const tw = TW.report(), ok = k != null && !broke && st.seatPull === 0 && st.seatLever === 0 && gap > 0 && st.tilt < 2 && jo.length === 0 && tw.clean;
        return { got: k, unit: 'N/mm', event: 'the crosshead pressed the upper platen down through the read range (' + from + ' to ' + to + ' N), the wire never passed its allowable shear, the spring only pushed and its end moments stayed inside the end turns, the turns never closed, the platen stayed level within 2 deg, nothing but the coil and the crosshead touched it; read: the straight line through every substep\'s push against the platen\'s travel in the range',
          happened: ok, readout: { rate_N_mm: k == null ? null : +(k / 1000).toFixed(5), samples: st.n, travel_mm: +(st.travel * 1000).toFixed(4), peakPush_N: +st.Fmax.toFixed(3), wireShearMost_MPa: +(K.st.tauMax / 1e6).toFixed(2), seatPulled_N: +st.seatPull.toFixed(4), seatLeverOver_Nm: +st.seatLever.toExponential(2),
            gapLeftPerTurn_mm: +(gap * 1000).toFixed(4), platenTilt_deg: +st.tilt.toFixed(4), coilBroken: K.broken, breaks: r.R.breaks.map(b => b.name), jointsOutside: jo, touch: tw, pieces: W.props.N } }; } };
  },
};

// ------------------------------------------------------------------------------------------------------------- windlass and tackle: shared
const RING = [30, 10, 30];   // mm, OURS: the steel pull ring the crosshead draws down (a hook at the rope's hauling end)
function ringPart(x, y, z, src) { return { name: 'pull ring', material: 'steel', shape: 'box', why: 'the hauling end\'s ring: the crosshead draws it down', size: lab(RING, src), at: lab([x, y, z], src) }; }
function ropeOf(test, num) { const r = test.rope || {}, d = r.d ? num(r.d, 'test.rope.d').raw : null; if (!(d > 0)) throw new Error('recipe: test.rope { material, d {mm} }'); return { material: r.material || 'hemp rope', dMm: d }; }
/** the hoist meter: the hauling rope's tension (a spring balance spliced in the hauling line) when the weight has risen `rise`, averaged
 *  over 20 ms; beside it, the crosshead's pull + the ring's weight (two instruments on one line must agree within 2%) */
/** THE TOUCH WATCH (round 2, the checker's tackle-wall fool): every substep, every contact that pushes (over 0.1 mN) between one of `bodies`
 *  and anything outside them (another part, a bench, the ground) is logged while `on(t)` says so. A hoisted weight, a turning drum, a pull
 *  ring, a spring's upper platen may be held only by the kind's own rope, bearings or coil (joints, not contacts): a wall, a prop or a shelf
 *  it leans on fails the event. Reads only. */
function touchWatch(R, bodies, what, on = () => true) { const set = new Set(bodies), w = { first: null, most: null, count: 0, what };
  R.joint({ kind: 'meter', name: 'touch watch (' + what + ')', a: bodies[0], b: bodies[0], stateInit: [], begin() {}, solve() {},
    end(R2, h, t) { if (!on(t)) return; const cs = R2.contacts, n = R2.nc;
      for (let i = 0; i < n; i++) { const q = cs[i]; if (!(q.ln > 0)) continue; const inA = set.has(q.a), inB = !!q.b && set.has(q.b); if (inA === inB) continue;
        const N = q.ln / (h * h); if (N < 1e-4) continue; const rec = { t: +t.toFixed(4), part: (inA ? q.a : q.b).name, with: inA ? (q.b ? q.b.name : 'the ground') : q.a.name, N: +N.toFixed(4) };
        w.count++; if (!w.first) w.first = rec; if (!w.most || N > w.most.N) w.most = rec; } } });
  w.report = () => ({ clean: !w.first, first: w.first, most: w.most, pushes: w.count }); return w; }

/** the hoist's two watches: the weight (with what rides on it) from 0.5 mm off its rest until the read; the ring and turning parts always */
function hoistWatch(R, M, W, rise, always) { const w1 = touchWatch(R, [W], 'the weight, once off its rest: nothing but the rope', t => M.st.y0 != null && W.position()[1] - M.st.y0 >= 0.0005 && !(M.st.at && t > M.st.at.t + 1e-9));
  const w2 = touchWatch(R, always, 'the ring and the turning parts: nothing (rope and bearings are joints)');
  return { report() { const a = w1.report(), b = w2.report(); return { clean: a.clean && b.clean, weight: a, others: b }; } }; }

function hoistMeter(ctx, W, haul, ring, rise) { const { R, load, g } = ctx, st = { y0: null, at: null, buf: [] };
  R.joint({ kind: 'meter', name: 'hoist meter', a: W, b: W, stateInit: [], begin() {}, solve() {},
    end(R2, h, t) { const F = Math.max(0, load.sign * load.press.force), T = haul.tension; st.buf.push([t, T, F]); while (st.buf.length && st.buf[0][0] < t - 0.02) st.buf.shift();
      if (t < load.t0) { st.y0 = W.position()[1]; return; } if (st.at === null && W.position()[1] - st.y0 >= rise) { const k = st.buf.length; st.at = { t, T: st.buf.reduce((s, e) => s + e[1], 0) / k, F: st.buf.reduce((s, e) => s + e[2], 0) / k }; } } });
  return { st, read(r, extra = {}) { const a = st.at, ringW = ring.mass * g, agree = a ? (a.F + ringW) / a.T : null;
    return { got: a ? a.T : null, agree, readout: { haulTension_N: a ? +a.T.toFixed(4) : null, crosshead_N: a ? +a.F.toFixed(4) : null, ringWeight_N: +ringW.toFixed(4), meterAgree: agree == null ? null : +agree.toFixed(5), at_s: a ? +a.t.toFixed(4) : null, weightRose_mm: st.y0 == null ? null : +((W.position()[1] - st.y0) * 1000).toFixed(3), ...extra } }; } };
}

// ------------------------------------------------------------------------------------------------------------- windlass
// test: { kind: "windlass", drum: part (rod or disc along z), wheel: part (disc along z), turns: [parts that turn together: drum, wheel and
// anything joined to them], weight: free part resting on the floor under the drum, rope: { material, d {mm} }, loadSide: "-x" | "+x" (the
// side of the drum the load rope hangs on; the hauling rope hangs on the wheel's other side), ringY {mm} (the pull ring's centre height),
// shaft {mm} (the stubs), speed {mm/s}, start {s}, cell {N/mm}, until {s}, rise {mm} }
const axisZ = (p, w) => { if (p.shape !== 'disc' && p.shape !== 'rod') throw new Error(`recipe: test "windlass": ${w} must be a rod or a disc`); if (p.axis !== 'z') throw new Error(`recipe: test "windlass": ${w}'s axis must be "z" (the windlass turns about z)`); return p.size.mm[0] / 2; };
const windlass = {
  words: 'windlass wheel and axle winch crank drum capstan hoist hauling rope well roller lift a weight mechanical advantage simple machine',
  expand(rc) { const t = rc.test, dr = partOf(rc, t.drum, 'drum'), wh = partOf(rc, t.wheel, 'wheel'), W = partOf(rc, t.weight, 'weight');
    const rd = axisZ(dr, 'drum'), rw = axisZ(wh, 'wheel'), dRope = t.rope && t.rope.d && t.rope.d.mm, side = t.loadSide === '+x' ? 1 : t.loadSide === '-x' ? -1 : 0;
    if (!side) throw new Error('recipe: test "windlass": loadSide "-x" or "+x"'); if (!(dRope > 0)) throw new Error('recipe: test.rope.d {mm}');
    const ax = dr.at.mm, src = 'the windlass rig', turns = (t.turns || [t.drum, t.wheel]).map(nm => partOf(rc, nm, 'turns'));
    if (Math.abs(wh.at.mm[0] - ax[0]) > 1e-6 || Math.abs(wh.at.mm[1] - ax[1]) > 1e-6) throw new Error('recipe: test "windlass": the wheel and the drum must be on one axle line');
    const zs = turns.flatMap(p => [p.at.mm[2] - p.size.mm[2] / 2, p.at.mm[2] + p.size.mm[2] / 2]), z0 = Math.min(...zs), z1 = Math.max(...zs), postH = ax[1] + 30;
    const xW = ax[0] - side * (rw + dRope / 2), Wt = W.at.mm[1] + W.size.mm[1] / 2, xL = ax[0] + side * (rd + dRope / 2);
    if (Math.abs(W.at.mm[0] - xL) > 0.5) throw new Error(`recipe: test "windlass": the weight's centre must hang under the load rope: x ${xL.toFixed(3)} mm (the drum's side, rope centreline), not ${W.at.mm[0]}`);
    if (W.at.mm[2] < dr.at.mm[2] - dr.size.mm[2] / 2 || W.at.mm[2] > dr.at.mm[2] + dr.size.mm[2] / 2) throw new Error('recipe: test "windlass": the weight must hang under the drum (its z inside the drum\'s length)');
    const ringY = t.ringY.mm; if (!(ringY + RING[1] / 2 < ax[1] - rw - 20)) throw new Error('recipe: test "windlass": ringY must put the pull ring well below the wheel');
    rc.parts.push({ name: 'bearing post near', kind: 'bench', material: 'steel', shape: 'box', why: 'holds the axle\'s near shaft stub', size: lab([40, postH, 40], src), at: lab([ax[0], postH / 2, z0 - 10 - 20], src) },
      { name: 'bearing post far', kind: 'bench', material: 'steel', shape: 'box', why: 'holds the axle\'s far shaft stub', size: lab([40, postH, 40], src), at: lab([ax[0], postH / 2, z1 + 10 + 20], src) },
      ringPart(xW, ringY, wh.at.mm[2], src + ': under the wheel\'s hauling side'));
    rc.load = { kind: 'pull', on: 'pull ring', toward: '-y', at: lab([0, 0, 0], 'the ring\'s middle'), speed: t.speed, start: t.start, cell: t.cell, until: t.until, reactsOn: 'floor', reactsWhy: 'a testing machine standing on the floor draws the hauling rope down' };
    return rc; },
  build(ctx) { const { test, num, parts, specs, R } = ctx, mm = 1e-3, dr = parts[test.drum], wh = parts[test.wheel], W = parts[test.weight], ring = parts['pull ring'];
    const turns = (test.turns || [test.drum, test.wheel]).map(nm => parts[nm]), rp = ropeOf(test, num), rr = rp.dMm / 2 * mm;
    const rd = specs[test.drum].size[0] / 2 + rr, rw = specs[test.wheel].size[0] / 2 + rr, ax = specs[test.drum].at;
    const zs = turns.flatMap(b => { const s2 = specs[b.name]; return [s2.at[2] - s2.size[2] / 2, s2.at[2] + s2.size[2] / 2]; }), G = { z0: Math.min(...zs) / mm, z1: Math.max(...zs) / mm, side: test.loadSide === '+x' ? 1 : -1 };
    // the two shaft stubs: into the turning parts' two end faces on the axle line
    const endBody = z => turns.find(b => { const s = specs[b.name]; return Math.abs(s.at[2] + (z > ax[2] ? 1 : -1) * s.size[2] / 2 - z) < 1e-9; });
    const zN = G.z0 * mm, zF = G.z1 * mm, bN = endBody(zN), bF = endBody(zF);
    const brg = bearings(R, [{ body: bN, post: parts['bearing post near'], at: [ax[0], ax[1], zN] }, { body: bF, post: parts['bearing post far'], at: [ax[0], ax[1], zF] }], { shaft: num(test.shaft, 'test.shaft').si * 1000, name: 'axle stubs' });
    const Wsp = specs[test.weight], Rsp = specs['pull ring'];
    const loadRope = rope(R, [{ body: dr, drum: { at: localOf(dr, [0, 0, Wsp.at[2] - specs[test.drum].at[2]]), r: rd, side: G.side } }, { body: W, at: localOf(W, [0, Wsp.size[1] / 2, 0]) }], { ...rp, name: 'load rope (on the drum)' });
    const haul = rope(R, [{ body: wh, drum: { at: [0, 0, 0], r: rw, side: -G.side } }, { body: ring, at: localOf(ring, [0, Rsp.size[1] / 2, 0]) }], { ...rp, name: 'hauling rope (on the wheel)' });
    const rise = num(test.rise, 'test.rise').si, M = hoistMeter(ctx, W, haul, ring, rise), own = new Set([loadRope, haul, brg]), TW = hoistWatch(R, M, W, rise, [ring, ...turns]);
    ctx.constraints.push({ kind: 'windlass: the turning parts on two shaft stubs (ball joints on the axle line, each pushing back on its bench post; a stub shears past EC3 0.6 fu A); a rope wound on the drum to the weight, a rope wound the other way on the wheel to the pull ring (testkinds-machines.mjs rope: one tension, taut only, inextensible, breaks at its sourced load); bearings FRICTIONLESS (the engine has no pivot friction)',
      drumRopeRadius_mm: +(rd / mm).toFixed(3), wheelRopeRadius_mm: +(rw / mm).toFixed(3), rope: rp, ropeBreak_N: +haul.breakN.toFixed(0), ropeBreakSrc: haul.breakSrc, shaftShear_N: +brg.limit.toFixed(0) });
    return { t0: ctx.load.t0, until: ctx.load.until, machine: {},
      frame(r) { return M.st.at && r.world.time > M.st.at.t + 0.05 ? 'done' : null; },
      read(r) { const out = M.read(r, { drumTurned_deg: +(loadRope.turned(0) * 180 / Math.PI).toFixed(3), wheelTurned_deg: +(haul.turned(0) * 180 / Math.PI).toFixed(3), loadRope_N: +loadRope.tension.toFixed(4), ropeMost_N: +Math.max(loadRope.most, haul.most).toFixed(3), bearingMost_N: +brg.most.toFixed(2), bearingBroken: brg.broken, ropeBroken: loadRope.broken || haul.broken });
        const jo = jointsOutside(R, [W], { own }); out.readout.jointsOutside = jo;
        const tw = TW.report(); out.readout.touch = tw; const ok = out.got != null && Math.abs(out.agree - 1) < 0.02 && r.R.breaks.length === 0 && !brg.broken && !loadRope.broken && !haul.broken && jo.length === 0 && tw.clean;
        return { got: out.got, unit: 'N', event: 'the weight rose ' + (rise * 1000) + ' mm off the floor while the crosshead drew the hauling rope down (the hauling rope\'s pull read there, averaged over 20 ms; the crosshead plus the ring\'s weight agree with it within 2%), nothing broke, nothing but the rope holds the weight (a touch watch: once it is 0.5 mm off its rest the weight touches nothing until the read; the ring and the turning parts touch nothing at all)', happened: ok, readout: out.readout }; } };
  },
};

// ------------------------------------------------------------------------------------------------------------- tackle
// test: { kind: "tackle", weight: free part resting on the floor, sheaves: [{ name, on: part, at {mm local centre}, r {mm} (the sheave's own
// radius), pin {mm} }], dead: { on: part, at {mm local} } (the rope's dead end), reeve: [sheave names in the order the rope runs], rope: {
// material, d {mm} }, ringY {mm}, speed, start, cell, until, rise }. The hauling end leaves the last sheave straight down to the pull ring.
const tackle = {
  words: 'tackle block and tackle pulley pulleys sheave sheaves falls purchase gun tackle luff tackle hoist rope mechanical advantage lift a weight simple machine',
  expand(rc) { const t = rc.test, src = 'the tackle rig'; partOf(rc, t.weight, 'weight'); const sh = t.sheaves || []; if (!sh.length || !(t.reeve || []).length) throw new Error('recipe: test "tackle": sheaves and reeve');
    for (const s of sh) partOf(rc, s.on, 'sheaves.on'); const last = sh.find(s => s.name === t.reeve[t.reeve.length - 1]); if (!last) throw new Error('recipe: test "tackle": reeve names an unknown sheave');
    const host = partOf(rc, last.on, 'sheaves.on'), dR = t.rope && t.rope.d && t.rope.d.mm; if (!(dR > 0)) throw new Error('recipe: test.rope.d {mm}');
    // the hauling end leaves the last sheave on the side away from the rope coming in: worked out in build(); here the ring hangs on the
    // side the recipe says (haulSide "+x" | "-x")
    const side = t.haulSide === '+x' ? 1 : t.haulSide === '-x' ? -1 : 0; if (!side) throw new Error('recipe: test "tackle": haulSide "-x" or "+x" (the side of the last sheave the hauling end comes down)');
    const cx = host.at.mm[0] + last.at.mm[0] + side * (last.r.mm + dR / 2), cz = host.at.mm[2] + last.at.mm[2];
    rc.parts.push(ringPart(cx, t.ringY.mm, cz, src + ': under the last sheave\'s hauling side'));
    rc.load = { kind: 'pull', on: 'pull ring', toward: '-y', at: lab([0, 0, 0], 'the ring\'s middle'), speed: t.speed, start: t.start, cell: t.cell, until: t.until, reactsOn: 'floor', reactsWhy: 'a testing machine standing on the floor draws the hauling end down' };
    return rc; },
  build(ctx) { const { test, num, parts, specs, R } = ctx, mm = 1e-3, W = parts[test.weight], ring = parts['pull ring'], rp = ropeOf(test, num), rr = rp.dMm / 2 * mm;
    const S = Object.fromEntries(test.sheaves.map(s => [s.name, s])), nodes = [{ body: parts[test.dead.on], at: localOf(parts[test.dead.on], num(test.dead.at, 'test.dead.at').si) }];
    for (const nm of test.reeve) { const s = S[nm]; if (!s) throw new Error('recipe: test "tackle": reeve names an unknown sheave "' + nm + '"');
      nodes.push({ body: parts[s.on], sheave: { at: localOf(parts[s.on], num(s.at, 'sheave ' + nm + '.at').si), r: num(s.r, 'sheave ' + nm + '.r').si + rr, pin: num(s.pin, 'sheave ' + nm + '.pin').si * 1000 }, name: nm }); }
    nodes.push({ body: ring, at: localOf(ring, [0, specs['pull ring'].size[1] / 2, 0]) });
    const line = rope(R, nodes, { ...rp, name: 'tackle rope' }), rise = num(test.rise, 'test.rise').si, M = hoistMeter(ctx, W, line, ring, rise), own = new Set([line]), TW = hoistWatch(R, M, W, rise, [ring]);
    const falls = line.falls(W);
    ctx.constraints.push({ kind: 'tackle: one rope (testkinds-machines.mjs rope: one tension, taut only, inextensible, breaks at its sourced load or when a sheave pin shears) from its dead end through ' + test.reeve.length + ' free sheaves to the pull ring; sheaves FRICTIONLESS (the engine has no pin friction)',
      reeve: test.reeve, fallsOnTheWeight: falls, rope: rp, ropeBreak_N: +line.breakN.toFixed(0), ropeBreakSrc: line.breakSrc });
    return { t0: ctx.load.t0, until: ctx.load.until, machine: {},
      frame(r) { return M.st.at && r.world.time > M.st.at.t + 0.05 ? 'done' : null; },
      read(r) { const out = M.read(r, { fallsOnTheWeight: falls, ropeMost_N: +line.most.toFixed(3), ropeBroken: line.broken, ropeWhy: line.why || null }); const jo = jointsOutside(R, [W], { own }); out.readout.jointsOutside = jo;
        const tw = TW.report(); out.readout.touch = tw; const ok = out.got != null && Math.abs(out.agree - 1) < 0.02 && r.R.breaks.length === 0 && !line.broken && jo.length === 0 && tw.clean;
        return { got: out.got, unit: 'N', event: 'the weight rose ' + (rise * 1000) + ' mm off the floor while the crosshead drew the hauling end down (the hauling rope\'s pull read there, averaged over 20 ms; the crosshead plus the ring\'s weight agree with it within 2%), nothing broke, nothing but the rope holds the weight (a touch watch: once it is 0.5 mm off its rest the weight touches nothing until the read; the ring and the turning parts touch nothing at all)', happened: ok, readout: out.readout }; } };
  },
};

export const KINDS = { rate, windlass, tackle };
export const TESTKINDS_MACHINES = { KINDS, rope, coil, coilWire, coilFlex, bearings, ropeBreak };
