

import { MATERIALS } from './materials.mjs';
import { BREAK } from './breaking.mjs';
import { part } from './workshop.mjs';   // the bolt, bracket and hinge dials (workshop.mjs)

const G_OF = name => (MATERIALS[name] && MATERIALS[name].sg) || (MATERIALS[name] && MATERIALS[name].density / 1120) || 0.5;
export const SIZES = { '8d nail': { d: 3.3, len: 63.5 }, '#8 wood screw': { d: 4.2, len: 50 }, '#10 x 4 in screw': { d: 4.8, len: 101.6 } };   // 8d common nail 0.131 x 2.5 in; #8 screw 0.164 in; #10 screw 0.190 in
// A screw shorter than the piece it goes through has nothing left to grip with (its depth is 0): the first bed's 50 mm screws through 70 mm posts fell straight out.

/** where a point sits inside a box prop, as weights over its 8 corner particles (the box stays rigid, so this point rides with it) */
function anchor(P, at) { const c = P.spec.at, h = P.half, ids = new Int32Array(8), wts = new Float64Array(8);
  const t = [0, 1, 2].map(k => ((at[k] - c[k]) / h[k] + 1) / 2);   // not clamped: a point on the face (outside the corner points' rounding) rides along exactly
  for (let i = 0; i < 8; i++) { ids[i] = P.ids[i]; wts[i] = (i & 1 ? t[0] : 1 - t[0]) * (i & 2 ? t[1] : 1 - t[1]) * (i & 4 ? t[2] : 1 - t[2]); }
  return { ids, wts }; }
function at3(x, A, out) { out[0] = out[1] = out[2] = 0; for (let i = 0; i < 8; i++) { const o = 3 * A.ids[i], w = A.wts[i]; out[0] += w * x[o]; out[1] += w * x[o + 1]; out[2] += w * x[o + 2]; } return out; }

// Each wooden piece moves as one rigid thing, so a nail's push moves and turns the WHOLE piece (Mueller et al. 2020, "Detailed rigid body
// simulation with extended position based dynamics": a joint between two bodies, corrected through each body's mass and turning inertia).
// That is what makes the force the nail feels the real one (the whole board's weight), not only the weight of the corner it sits next to.
function rigid(W, ids) { const x = W.x, w = W.w; let M = 0, cx = 0, cy = 0, cz = 0;
  for (const id of ids) { if (w[id] === 0) return null; const m = 1 / w[id], o = 3 * id; M += m; cx += m * x[o]; cy += m * x[o + 1]; cz += m * x[o + 2]; }
  cx /= M; cy /= M; cz /= M; let a = 0, b = 0, c = 0, d = 0, e = 0, f = 0;   // inertia [[a d e],[d b f],[e f c]]
  for (const id of ids) { const m = 1 / w[id], o = 3 * id, rx = x[o] - cx, ry = x[o + 1] - cy, rz = x[o + 2] - cz;
    a += m * (ry * ry + rz * rz); b += m * (rx * rx + rz * rz); c += m * (rx * rx + ry * ry); d -= m * rx * ry; e -= m * rx * rz; f -= m * ry * rz; }
  const A = b * c - f * f, B = e * f - d * c, Cc = d * f - b * e, det = a * A + d * B + e * Cc;
  const I = [A / det, B / det, Cc / det, B / det, (a * c - e * e) / det, (d * e - a * f) / det, Cc / det, (d * e - a * f) / det, (a * b - d * d) / det];
  return { M, c: [cx, cy, cz], I }; }
const mul = (I, v) => [I[0] * v[0] + I[1] * v[1] + I[2] * v[2], I[3] * v[0] + I[4] * v[1] + I[5] * v[2], I[6] * v[0] + I[7] * v[1] + I[8] * v[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
function wAt(R, p, n) { if (!R) return 0; const rn = cross([p[0] - R.c[0], p[1] - R.c[1], p[2] - R.c[2]], n); const t = mul(R.I, rn); return 1 / R.M + rn[0] * t[0] + rn[1] * t[1] + rn[2] * t[2]; }
function shove(W, ids, R, p, imp) { if (!R) return; const x = W.x, r = [p[0] - R.c[0], p[1] - R.c[1], p[2] - R.c[2]], th = mul(R.I, cross(r, imp));
  for (const id of ids) { const o = 3 * id, q = [x[o] - R.c[0], x[o + 1] - R.c[1], x[o + 2] - R.c[2]], tq = cross(th, q);
    x[o] += imp[0] / R.M + tq[0]; x[o + 1] += imp[1] / R.M + tq[1]; x[o + 2] += imp[2] / R.M + tq[2]; } }

const PA = new Float64Array(3), PB = new Float64Array(3), PX = new Float64Array(3);
class FastenGroup {
  constructor() { this.type = 'fasten'; this.name = 'fasteners'; this.joints = []; this.enabled = 1; }
  solve(W) { if (!this.enabled) return; const inv = W.invSdt2;
    for (const j of this.joints) { if (j.out) continue; const x = W.x;
      at3(x, j.A, PA); at3(x, j.B, PB); at3(x, j.X, PX);
      const al = Math.hypot(PA[0] - PX[0], PA[1] - PX[1], PA[2] - PX[2]) || 1, u = [(PA[0] - PX[0]) / al, (PA[1] - PX[1]) / al, (PA[2] - PX[2]) / al];   // the way it was driven
      const RA = rigid(W, j.a.ids), RB = rigid(W, j.b.ids);
      // the gap at the nail, allowing for how far it has already slid out along its own line
      const C = [PA[0] - PB[0] + j.slid * u[0], PA[1] - PB[1] + j.slid * u[1], PA[2] - PB[2] + j.slid * u[2]];
      const along = C[0] * u[0] + C[1] * u[1] + C[2] * u[2];
      let keep = along;
      if (along < 0) {   // b is being pulled away from the head: the nail's grip is what resists
        const wn = wAt(RA, PA, u) + wAt(RB, PB, u); if (wn) { const pull = -along / wn * inv; if (pull > j.pull) j.pull = pull;
          if (pull > j.grip) { if (j.kind === 'nail') { const give = along * (1 - j.grip / pull); keep = along - give; j.slid += -give; if (j.slid * 1000 >= j.depth) j.out = 1; }
            else { j.out = 1; continue; } } } }   // a nail slides out a bit; a screw's thread strips all at once
      // sideways (unknown strength: always held) plus along the line up to the grip
      const D = [C[0] - (along - keep) * u[0], C[1] - (along - keep) * u[1], C[2] - (along - keep) * u[2]], dl = Math.hypot(D[0], D[1], D[2]); if (dl < 1e-12) continue;
      const n = [D[0] / dl, D[1] / dl, D[2] / dl], ws = wAt(RA, PA, n) + wAt(RB, PB, n); if (!ws) continue;
      const lam = dl / ws, imp = [n[0] * lam, n[1] * lam, n[2] * lam];
      shove(W, j.a.ids, RA, PA, imp.map(v => -v)); shove(W, j.b.ids, RB, PB, imp); } }
}

/** The grip (max pull-out, N) of a nail or screw: the Wood Handbook formulas above, one place for both worlds (particle and rigid).
 *  G specific gravity (ovendry), d mm, depth mm in the holding piece, endGrain: driven along the fibres. */
export const WH_SCREW = { k: 108.25, endGrain: 0.75, is: 'SOURCED', src: 'USDA Wood Handbook FPL-GTR-190 (2010) ch. 8 p 8-10, eq 8-10a: wood screw ultimate withdrawal p = 108.25 G^2 D L (N; G ovendry at 12%, D shank mm, L penetration of the THREADED part mm); end grain "should average 75% of the load sustained by screws inserted in the side grain" (same page); read Dec 3 2026 in the PDF (the equation is an image on that page)' };
/** gripOf: 'nail' Wood Handbook eq 8-1 (54.12); 'screw' 111.8 = FITTED (Engineering ToolBox allowable x the Handbook nail ratio; see above). */
export function gripOf(kind, G, d, depth, endGrain = false) {
  return kind === 'nail' ? 54.12 * Math.pow(G, 2.5) * d * depth * (endGrain ? 0.5 : 1) : 111.8 * G * G * d * depth * (endGrain ? 0.75 : 1); }

export function nailRigid(R, a, b, o) {
  const len = o.len ?? SIZES['8d nail'].len, d = o.d ?? SIZES['8d nail'].d, depth = Math.max(0, Math.min(len - o.thickA * 1000, o.thickB != null ? o.thickB * 1000 : Infinity));

  const G = o.G, grip = o.grip ?? gripOf('nail', G, d, depth, !!o.endGrain);

  const latInfo = o.lateral != null ? { F: o.lateral, label: 'given' } : nailLateral({ woodA: o.woodA || 'pine', woodB: o.woodB || 'pine', d, t1: o.thickA * 1000, t2: depth, Fax: grip, endGrain: !!o.endGrain });
  const lat = latInfo.F, slipOut = LATERAL.slipOut.mm / 1000;
  const nd = Math.sqrt(o.dir[0] ** 2 + o.dir[1] ** 2 + o.dir[2] ** 2), u = o.dir.map(v => v / nd);
  const loc = (B, p) => { const i = B.init, x = i[3], y = i[4], z = i[5], w = i[6], q = [p[0] - i[0], p[1] - i[1], p[2] - i[2]];
    // inverse-rotate q by the body's start quaternion (x,y,z,w)
    const tx = 2 * (-y * q[2] + z * q[1]), ty = 2 * (-z * q[0] + x * q[2]), tz = 2 * (-x * q[1] + y * q[0]);
    return [q[0] + w * tx + (-y * tz + z * ty), q[1] + w * ty + (-z * tx + x * tz), q[2] + w * tz + (-x * ty + y * tx)]; };
  const locDir = (B, v) => { const p0 = loc(B, [B.init[0], B.init[1], B.init[2]]), p1 = loc(B, [B.init[0] + v[0], B.init[1] + v[1], B.init[2] + v[2]]); return [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]]; };
  const PA = new Float64Array(3), PB = new Float64Array(3), UA = new Float64Array(3), SL = new Float64Array(3), JL = new Float64Array(3);
  // state: slid (m), out (0/1), when out (s), sideways slip in a's frame (3, m), how it went (0 pulled out, 1 yielded sideways)
  const strips = !!o.strips, squares = !!o.squares;
  const j = { kind: o.kind || 'nail', name: o.name || 'nail', a, b, grip, depth, d, len, G, endGrain: !!o.endGrain, lateral: lat, lateralInfo: latInfo, stateInit: [0, 0, -1, 0, 0, 0, 0, 0],
    la: loc(a, o.at), lb: loc(b, o.at), lu: locDir(a, u), lam: 0, force: 0, pull: 0, off: -1, latForce: 0, mostLat: 0,
    get slid() { return this.S ? this.S[this.off] * 1000 : 0; }, get out() { return this.S ? this.S[this.off + 1] > 0.5 : false; }, get when() { return this.S ? this.S[this.off + 2] : -1; },
    get slip() { if (!this.S) return 0; const k = this.off + 3; return Math.hypot(this.S[k], this.S[k + 1], this.S[k + 2]) * 1000; },
    get how() { return this.S && this.S[this.off + 6] > 0.5 ? 'sideways' : 'pulled out'; },

    get latCap() { const f = this.S ? this.S[this.off + 7] : 0; return f > 0 ? this.lateral * f : this.lateral; },
    get onLine() { return !!(this.S && this.S[this.off + 7] > 0); },
    begin(R) { this.S = a.S; this.lam = 0; JL.fill(0); this.yd = false; },
    solve(R, h, t) { const S = this.S; if (S[this.off + 1] > 0.5) return;
      a.toWorld(this.la, PA); b.toWorld(this.lb, PB); const m = a.R, l = this.lu;
      UA[0] = m[0] * l[0] + m[3] * l[1] + m[6] * l[2]; UA[1] = m[1] * l[0] + m[4] * l[1] + m[7] * l[2]; UA[2] = m[2] * l[0] + m[5] * l[1] + m[8] * l[2];
      const oa = a.off, ob = b.off, rax = PA[0] - S[oa], ray = PA[1] - S[oa + 1], raz = PA[2] - S[oa + 2], rbx = PB[0] - S[ob], rby = PB[1] - S[ob + 1], rbz = PB[2] - S[ob + 2];
      const dx = PB[0] - PA[0], dy = PB[1] - PA[1], dz = PB[2] - PA[2], s = dx * UA[0] + dy * UA[1] + dz * UA[2];
      // ALONG: C = s - slid (s > slid: b has come further off the head than the nail has slid)
      const wsum = R._w(a, rax, ray, raz, UA[0], UA[1], UA[2]) + R._w(b, rbx, rby, rbz, UA[0], UA[1], UA[2]);
      if (wsum > 0) { const C = s - S[this.off]; let dl = -C / wsum, tot = this.lam + dl; const cap = -this.grip * h * h;
        if (tot < cap) { tot = cap; dl = tot - this.lam; const left = C + wsum * dl; S[this.off] += left;   // it slides: the rest of the gap is slide
          if (strips || S[this.off] * 1000 >= this.depth) { S[this.off + 1] = 1; S[this.off + 2] = t; } }   // a screw's thread strips all at once at its grip (it does not slide out)
        this.lam = tot; R._push(b, rbx, rby, rbz, UA[0] * dl, UA[1] * dl, UA[2] * dl, 1); R._push(a, rax, ray, raz, UA[0] * dl, UA[1] * dl, UA[2] * dl, -1); }

      const sideways = () => { a.toWorld(this.la, PA); b.toWorld(this.lb, PB); rotV(a, S.subarray(this.off + 3, this.off + 6), SL);
        const ex = PB[0] - PA[0] - SL[0], ey = PB[1] - PA[1] - SL[1], ez = PB[2] - PA[2] - SL[2], s2 = ex * UA[0] + ey * UA[1] + ez * UA[2];
        return [ex - s2 * UA[0], ey - s2 * UA[1], ez - s2 * UA[2]]; };
      const q = sideways(), ql = Math.hypot(q[0], q[1], q[2]);
      if (this.alpha > 0) { this.solveElastic(R, h, t, S, q, oa, ob); return; }
      if (ql > 1e-12) { const nx = q[0] / ql, ny = q[1] / ql, nz = q[2] / ql, r2ax = PA[0] - S[oa], r2ay = PA[1] - S[oa + 1], r2az = PA[2] - S[oa + 2], r2bx = PB[0] - S[ob], r2by = PB[1] - S[ob + 1], r2bz = PB[2] - S[ob + 2];
        const w2 = R._w(a, r2ax, r2ay, r2az, nx, ny, nz) + R._w(b, r2bx, r2by, r2bz, nx, ny, nz);
        if (w2 > 0) { const dl = -ql / w2, tx = JL[0] + nx * dl, ty = JL[1] + ny * dl, tz = JL[2] + nz * dl, tl = Math.hypot(tx, ty, tz);
          const cap = this.latCap * h * h;   // the hold across it while it bends (latCap: the lateral load, or its share on the (8.27) line, Dec 5); the axial+lateral interaction (8.27) is the strength check in end() (round 3: NOT taken off this cap: then a straight pull at its grip leaves no hold across, and the solver's cross-talk slid it 15 mm sideways; while it slips, the few N along it are ignored, OURS)
          let px = nx * dl, py = ny * dl, pz = nz * dl, yielded = false;
          if (tl > cap) { const f = tl > 0 ? cap / tl : 0; px = tx * f - JL[0]; py = ty * f - JL[1]; pz = tz * f - JL[2]; yielded = true; }
          JL[0] += px; JL[1] += py; JL[2] += pz; if (yielded) this.yd = true;
          R._push(b, r2bx, r2by, r2bz, px, py, pz, 1); R._push(a, r2ax, r2ay, r2az, px, py, pz, -1);
          if (yielded) { const q2 = sideways(); const L = this._loc || (this._loc = new Float64Array(3)); unrotV(a, q2, L);   // what is left of the gap is slip
            S[this.off + 3] += L[0]; S[this.off + 4] += L[1]; S[this.off + 5] += L[2];
            if (Math.hypot(S[this.off + 3], S[this.off + 4], S[this.off + 5]) >= slipOut) { S[this.off + 1] = 1; S[this.off + 2] = t; S[this.off + 6] = 1; } } } } },

    alpha: o.kser > 0 ? 1 / (o.kser * 1000) : 0, kser: o.kser > 0 ? o.kser : null,
    // DAMPING (Dec 5, A, after box.json rang at 76,800 Hz: an XPBD compliance alone is an undamped spring; the rigid row had nothing to ring):
    // beta = 2 zeta sqrt(k m), m = the pair's reduced mass (OURS), zeta = NAIL_SLIP.zeta (GUESS, see there). Only on the group (compliant) row.
    damp: o.kser > 0 ? 2 * NAIL_SLIP.zeta.share * Math.sqrt(o.kser * 1000 * (a.fixed ? b.mass : b.fixed ? a.mass : a.mass * b.mass / (a.mass + b.mass))) : 0, q0: null,
    solveElastic(R, h, t, S, q, oa, ob) { const aT = this.alpha / (h * h), Q0 = this.q0, g = Q0 ? this.alpha * this.damp / h : 0;   // XPBD damping (Macklin et al. 2016 eq 26): gamma = alpha beta / h
      const rx = q[0] + aT * JL[0] + (Q0 ? g * (q[0] - Q0[0]) : 0), ry = q[1] + aT * JL[1] + (Q0 ? g * (q[1] - Q0[1]) : 0), rz = q[2] + aT * JL[2] + (Q0 ? g * (q[2] - Q0[2]) : 0), rl = Math.hypot(rx, ry, rz); if (!(rl > 1e-12)) return;
      const nx = rx / rl, ny = ry / rl, nz = rz / rl, r2ax = PA[0] - S[oa], r2ay = PA[1] - S[oa + 1], r2az = PA[2] - S[oa + 2], r2bx = PB[0] - S[ob], r2by = PB[1] - S[ob + 1], r2bz = PB[2] - S[ob + 2];
      const w2 = R._w(a, r2ax, r2ay, r2az, nx, ny, nz) + R._w(b, r2bx, r2by, r2bz, nx, ny, nz); if (!(w2 > 0)) return;
      const dl = -rl / ((1 + g) * w2 + aT), tx = JL[0] + nx * dl, ty = JL[1] + ny * dl, tz = JL[2] + nz * dl, tl = Math.hypot(tx, ty, tz), cap = this.latCap * h * h;
      let px = nx * dl, py = ny * dl, pz = nz * dl, yielded = false;
      if (tl > cap) { const f = cap / tl; px = tx * f - JL[0]; py = ty * f - JL[1]; pz = tz * f - JL[2]; yielded = true; }
      JL[0] += px; JL[1] += py; JL[2] += pz; if (yielded) this.yd = true;
      R._push(b, r2bx, r2by, r2bz, px, py, pz, 1); R._push(a, r2ax, r2ay, r2az, px, py, pz, -1);
      if (yielded) { const q2 = this.gapNow(S), L = this._loc || (this._loc = new Float64Array(3)), e = this._e || (this._e = new Float64Array(3));
        e[0] = q2[0] + aT * JL[0]; e[1] = q2[1] + aT * JL[1]; e[2] = q2[2] + aT * JL[2]; unrotV(a, e, L); if (Q0) { Q0[0] -= e[0]; Q0[1] -= e[1]; Q0[2] -= e[2]; }   // CHECKER (nail group team, Dec 5): shift the damping's last gap by the plastic slip just taken, so it reads the ELASTIC rate only (without this, each capped iteration read its own slip as speed and flung the block 2.4 mm at yield: NAILS-CHECK.md)   // what the elastic part does not take is plastic slip
        S[this.off + 3] += L[0]; S[this.off + 4] += L[1]; S[this.off + 5] += L[2];
        if (Math.hypot(S[this.off + 3], S[this.off + 4], S[this.off + 5]) >= slipOut) { S[this.off + 1] = 1; S[this.off + 2] = t; S[this.off + 6] = 1; } } },
    // the sideways gap now (b's point from a's, less the plastic slip, off the nail's line): the same as solve()'s sideways(), for solveElastic
    gapNow(S) { a.toWorld(this.la, PA); b.toWorld(this.lb, PB); rotV(a, S.subarray(this.off + 3, this.off + 6), SL);
      const ex = PB[0] - PA[0] - SL[0], ey = PB[1] - PA[1] - SL[1], ez = PB[2] - PA[2] - SL[2], s2 = ex * UA[0] + ey * UA[1] + ez * UA[2];
      return [ex - s2 * UA[0], ey - s2 * UA[1], ez - s2 * UA[2]]; },
    end(R, h, t) { this.force = -this.lam / (h * h); if (this.force > this.pull) this.pull = this.force;
      if (this.alpha > 0 && this.S[this.off + 1] < 0.5) { const g2 = this.gapNow(this.S); this.q0 = g2; }   // the elastic gap now = the next substep's start (damping)
      this.latForce = Math.hypot(JL[0], JL[1], JL[2]) / (h * h); if (this.latForce > this.mostLat) this.mostLat = this.latForce;

      const S = this.S, ax = Math.max(0, this.group ? this.group.axialOf(this, h, t) : this.force);   // a group: the elastic-method pull (nailGroupAxial, Dec 5 A)
      const inter = squares ? (ax / this.grip) ** 2 + (this.latForce / this.lateral) ** 2 : ax / this.grip + this.latForce / this.lateral;   // screws: EC5 (8.28) squares

      const onL = S[this.off + 7] > 0;
      if (S[this.off + 1] < 0.5 && (onL || (!this.yd && ax < this.grip * (1 - 1e-6) && this.latForce > 0.05 * this.lateral && inter > 1))) {
        const u2 = Math.min(1, ax / this.grip); S[this.off + 7] = Math.max(1e-9, squares ? Math.sqrt(1 - u2 * u2) : 1 - u2);
        if (!onL) this.combined = { pull: ax, across: this.latForce, t }; } },
  };
  return R.joint(j);
}

export function screwLateralTT({ woodA, woodB, size = '#8 wood screw', t1, t2, Fax, endGrain = false }) {
  const root = LATERAL.screwRoot[size]; if (!root) throw new Error('fasteners.screwLateralTT: no sourced root diameter for "' + size + '" (LATERAL.screwRoot)');
  const def = 1.1 * root.mm, f1 = _ec5.fhNail(_rho(woodA), def), f2 = _ec5.fhNail(_rho(woodB), def), My = _ec5.My(def);
  const r = johansenTT({ f1, f2, t1, t2, d: def, My, Fax, rope: 1 });
  return { ...r, F: r.F * (endGrain ? 1 / 3 : 1), def, f1, f2, My, endGrain, label: 'EC5 8.2.2 (8.6) Johansen timber to timber, d_ef = 1.1 x root ' + root.mm + ' mm (8.7.1(3)), nail rules (8.7.1(5)): (8.14) My, (8.15) fh, rope 100% (screws)' + (endGrain ? ', x 1/3 end grain (8.3.1.2(4))' : '') + '; rho = mean density (OURS)' };
}

export function nailGroupAxial(members) {
  const n = members.length, d0 = members[0].lu, nd = Math.hypot(d0[0], d0[1], d0[2]), u = d0.map(v => v / nd);
  const e1 = Math.abs(u[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0], dot = (x, y) => x[0] * y[0] + x[1] * y[1] + x[2] * y[2];
  const t1 = (() => { const k = dot(e1, u), v = [e1[0] - k * u[0], e1[1] - k * u[1], e1[2] - k * u[2]], l = Math.hypot(...v); return v.map(x => x / l); })();
  const t2 = [u[1] * t1[2] - u[2] * t1[1], u[2] * t1[0] - u[0] * t1[2], u[0] * t1[1] - u[1] * t1[0]];
  const P = members.map(m => [dot(m.la, t1), dot(m.la, t2)]), mu = [P.reduce((s2, p) => s2 + p[0], 0) / n, P.reduce((s2, p) => s2 + p[1], 0) / n];
  const X = P.map(p => [p[0] - mu[0], p[1] - mu[1]]);
  // the 2x2 second moment of the nails' places; a row (rank 1) or one point (rank 0) keeps only the directions it has
  const sxx = X.reduce((s2, p) => s2 + p[0] * p[0], 0), syy = X.reduce((s2, p) => s2 + p[1] * p[1], 0), sxy = X.reduce((s2, p) => s2 + p[0] * p[1], 0);
  const g = { members, axialOf(m, h, t) { if (this.t !== t) { this.t = t; const f = members.map(q => -q.lam / (h * h)), fm = f.reduce((a2, b2) => a2 + b2, 0) / n;
      let bx = 0, by = 0; const fx = X.reduce((s2, p, i) => s2 + p[0] * f[i], 0), fy = X.reduce((s2, p, i) => s2 + p[1] * f[i], 0), det = sxx * syy - sxy * sxy, tr = sxx + syy;
      if (det > 1e-18 * tr * tr && tr > 0) { bx = (syy * fx - sxy * fy) / det; by = (sxx * fy - sxy * fx) / det; }
      else if (tr > 1e-18) { const l = Math.hypot(sxx, sxy) > 0 ? [sxx, sxy] : [sxy, syy], ll = Math.hypot(l[0], l[1]), dx = l[0] / ll, dy = l[1] / ll, sl = X.reduce((s2, p) => s2 + (p[0] * dx + p[1] * dy) ** 2, 0), fl = X.reduce((s2, p, i) => s2 + (p[0] * dx + p[1] * dy) * f[i], 0), k = fl / sl; bx = k * dx; by = k * dy; }
      this.fit = X.map(p => fm + bx * p[0] + by * p[1]); }
    return this.fit[members.indexOf(m)]; } };
  for (const m of members) m.group = g; return g;
}
export function screwRigid(R, a, b, o) {
  const sz = SIZES[o.size]; if (!sz || !LATERAL.screwRoot[o.size]) throw new Error('fasteners.screwRigid: no sourced size and root diameter for "' + o.size + '" (SIZES, LATERAL.screwRoot)');
  // round 3: the thread is the screw's TIP end (SCREW_THREAD of its length); count only the part of it inside b: from the face to
  // min(how far it reaches, b's thickness), minus whatever of that is smooth shank. (The loader refuses a tip out of the far face.)
  const inB = Math.max(0, sz.len - o.thickA * 1000), tB = o.thickB != null ? o.thickB * 1000 : Infinity, depth = Math.min(inB, tB),
    thread = Math.max(0, depth - Math.max(0, inB - sz.len * SCREW_THREAD.share));
  const grip = WH_SCREW.k * o.G * o.G * sz.d * thread * (o.endGrain ? WH_SCREW.endGrain : 1);   // round 2: the Handbook's own eq 8-10a, not gripOf's fitted 111.8
  const lat = screwLateralTT({ woodA: o.woodA, woodB: o.woodB, size: o.size, t1: o.thickA * 1000, t2: depth, Fax: grip, endGrain: !!o.endGrain });
  const j = nailRigid(R, a, b, { ...o, kind: 'screw', d: sz.d, len: sz.len, grip, lateral: lat.F, strips: true, squares: true, name: o.name || o.size });
  j.lateralInfo = lat; j.thread = thread; return j;
}
function unrotV(B, v, out) { const m = B.R; out[0] = m[0] * v[0] + m[1] * v[1] + m[2] * v[2]; out[1] = m[3] * v[0] + m[4] * v[1] + m[5] * v[2]; out[2] = m[6] * v[0] + m[7] * v[1] + m[8] * v[2]; return out; }

export function fasteners(world, pile, o = {}) {
  const g = new FastenGroup(), body = pile.body; body.groups.push(g);
  const wood = P => P.spec.material || o.wood || 'pine';
  const grainOf = P => { const s = P.size; return s[0] >= s[1] && s[0] >= s[2] ? [1, 0, 0] : s[1] >= s[2] ? [0, 1, 0] : [0, 0, 1]; };   // a board's grain runs its long way
  const thick = (P, dir) => Math.abs(dir[0]) * P.size[0] + Math.abs(dir[1]) * P.size[1] + Math.abs(dir[2]) * P.size[2];
  function add(kind, a, b, at, dir, d, len, extra = {}) {
    const n = Math.hypot(...dir), u = dir.map(v => v / n);
    // how deep it goes into b: its length less what it spends crossing a (the head sits on a's far side; `at` is where it crosses into b)
    const depth = Math.max(0, Math.min(len - thick(a, u) * 1000, thick(b, u) * 1000));
    const gr = grainOf(b), end = Math.abs(gr[0] * u[0] + gr[1] * u[1] + gr[2] * u[2]) > 0.7, G = G_OF(wood(b));
    const grip = gripOf(kind, G, d, depth, end);
    const j = { kind, a, b, A: anchor(a, at), B: anchor(b, at), X: anchor(a, at.map((v, k) => v - u[k] * 0.01)), grip, depth, endGrain: end, pull: 0, slid: 0, out: 0, ...extra };
    g.joints.push(j); return j; }
  const shop = {
    group: g,
    nail(a, b, at, dir, s = SIZES['8d nail']) { return add('nail', a, b, at, dir, s.d, s.len); },
    screw(a, b, at, dir, s = SIZES['#8 wood screw']) { return add('screw', a, b, at, dir, s.d, s.len); },
    /** a hinge: its pin runs from -> to, on the line where the two pieces meet; `into` is the way from a's leaf across to b's.
     *  Two points on the pin hold the pieces together, so they can only turn about that line. Each holds with half the leaf screws' grip. */
    hinge(a, b, from, to, into, s = { screws: 3, d: 3.5, len: 25 }) { const out = [];
      for (const t of [0.15, 0.85]) { const p = from.map((v, k) => v + (to[k] - v) * t), j = add('screw', a, b, p, into, s.d, s.len, { hinge: 1 });
        j.grip = 111.8 * Math.pow(G_OF(wood(b)), 2) * s.d * s.len * s.screws / 2; out.push(j); }
      return out; },
    /** A BOLT through both pieces with a nut (dial: M3..M20): it clamps, so it lets go only past its proof load (ISO 898-1, class 8.8).
     *  NOT modelled: the wood crushing under the washer first (real bolted wood often fails that way, well before the bolt). */
    bolt(a, b, at, dir, size = 'M8') { const bp = part('bolt', size), j = add('screw', a, b, at, dir, bp.d, 1000, { bolt: size }); j.grip = bp.proofN; j.depth = 1000; return j; },
    /** A steel BRACKET at a corner (dial: corner brace .. beam): screws through each leg; it holds as long as the weaker leg's screws hold. */
    bracket(a, b, at, intoA, intoB, size = 'small L') { const br = part('bracket', size), sz = { '#6': { d: 3.5, len: 25 }, '#8': { d: 4.2, len: 32 }, '#10': { d: 4.8, len: 38 } }[br.screw] || { d: 4.2, len: 32 };
      const G = 111.8 * Math.pow(G_OF(wood(a)), 2), gripA = G * sz.d * sz.len * br.screws, gripB = 111.8 * Math.pow(G_OF(wood(b)), 2) * sz.d * sz.len * br.screws;
      const j = add('screw', a, b, at, intoB, sz.d, sz.len, { bracket: size }); j.grip = Math.min(gripA, gripB); j.depth = sz.len; return j; },
    /** A HINGE by its dial (cabinet .. piano): the pin from -> to, leaves screwed with that hinge's own screws. */
    hingeOf(a, b, from, to, into, size = 'door (3.5 in butt)') { const h = part('hinge', size); return this.hinge(a, b, from, to, into, { screws: h.screws, d: h.screw.d, len: h.screw.len }); },
    report() { return g.joints.map(j => ({ kind: j.hinge ? 'hinge' : j.bolt ? 'bolt ' + j.bolt : j.bracket ? 'bracket (' + j.bracket + ')' : j.kind, a: j.a.spec.name || '?', b: j.b.spec.name || '?', endGrain: j.endGrain, grip: Math.round(j.grip), pull: Math.round(j.pull), slid: +(j.slid * 1000).toFixed(1), out: !!j.out })); },
  };
  return shop;
}

export const PEG_WOOD = {
  // Round 2 (Dec 1): every row re-read from the Handbook tables (re-read Dec 1 2026 (round 2) in the chapter as reproduced by CED Engineering course S04-019). The OAK is NORTHERN RED OAK throughout (materials.mjs 'oak' sg 0.63 is
  // red oak's: table 5-3a northern red 12% sg 0.63), so density, stiffness and crushing all come from one species (the checker caught a red/white mix).
  // nu across the grain = the mean of the table 5-2 Poisson ratios mu_RT and mu_TR (OURS: the Lame sum wants one number for the plane across the grain).
  'pine': { EL: { GPa: 12.3, is: 'SOURCED', src: 'USDA Wood Handbook (FPL-GTR-190, 2010) ch. 5 table 5-3a, loblolly pine 12%: modulus of elasticity 12,300 MPa (re-read Dec 1 2026 (round 2) in the chapter as reproduced by CED Engineering course S04-019)' },
    ER: { share: 0.113, is: 'SOURCED', src: 'USDA Wood Handbook (FPL-GTR-190, 2010) ch. 5 table 5-1, loblolly E_R/E_L 0.113' },
    ET: { share: 0.078, is: 'SOURCED', src: 'USDA Wood Handbook (FPL-GTR-190, 2010) ch. 5 table 5-1, loblolly E_T/E_L 0.078' },
    nu: { share: 0.372, is: 'SOURCED', src: 'USDA Wood Handbook (FPL-GTR-190, 2010) ch. 5 table 5-2, loblolly mu_RT 0.382, mu_TR 0.362: their mean (OURS)' },
    crush: { MPa: 5.4, is: 'SOURCED', src: 'USDA Wood Handbook (FPL-GTR-190, 2010) ch. 5 table 5-3a, loblolly pine 12%: compression perpendicular to grain 5,400 kPa' } },
  'oak': { EL: { GPa: 12.5, is: 'SOURCED', src: 'USDA Wood Handbook (FPL-GTR-190, 2010) ch. 5 table 5-3a, NORTHERN RED oak 12%: modulus of elasticity 12,500 MPa (re-read Dec 1 2026 (round 2) in the chapter as reproduced by CED Engineering course S04-019)' },
    ER: { share: 0.154, is: 'SOURCED', src: 'USDA Wood Handbook (FPL-GTR-190, 2010) ch. 5 table 5-1, red oak E_R/E_L 0.154' },
    ET: { share: 0.082, is: 'SOURCED', src: 'USDA Wood Handbook (FPL-GTR-190, 2010) ch. 5 table 5-1, red oak E_T/E_L 0.082' },
    nu: { share: 0.426, is: 'SOURCED', src: 'USDA Wood Handbook (FPL-GTR-190, 2010) ch. 5 table 5-2, red oak mu_RT 0.560, mu_TR 0.292: their mean (OURS)' },
    crush: { MPa: 7.0, is: 'SOURCED', src: 'USDA Wood Handbook (FPL-GTR-190, 2010) ch. 5 table 5-3a, northern red oak 12%: compression perpendicular to grain 7,000 kPa' } },
};
const _si = (x) => x.GPa != null ? x.GPa * 1e9 : x.MPa != null ? x.MPa * 1e6 : x.share;
/** the squeeze a dowel of wood `peg` (diameter d m, fit m fatter than its hole) makes in a hole drilled in wood `hole`: { p (Pa), pElastic, crush, crushed, labels } */
export function pegFit(hole, peg, d, fit) {
  const H = PEG_WOOD[hole], P = PEG_WOOD[peg]; if (!H || !P) throw new Error(`fasteners.pegFit: no across-grain numbers for "${!H ? hole : peg}" in PEG_WOOD (add a sourced row)`);
  const Eh = _si(H.EL) * (_si(H.ER) + _si(H.ET)) / 2, Ep = _si(P.EL) * (_si(P.ER) + _si(P.ET)) / 2;
  const pE = fit / (d * ((1 + _si(H.nu)) / Eh + (1 - _si(P.nu)) / Ep)), crush = Math.min(_si(H.crush), _si(P.crush));
  return { p: Math.min(pE, crush), pElastic: pE, crush, crushed: pE > crush, Ehole: Eh, Epeg: Ep,
    labels: { E: 'E_L ' + H.EL.is + ' / ' + P.EL.is + '; ratios ' + H.ER.is + '; nu ' + H.nu.is, crush: H.crush.is + ' (Wood Handbook table 5-3a)', method: 'Lame press fit (shaft in an infinite plate), as in Shigley' } };
}
// local point / direction of a body at its step-0 pose (as nailRigid does)
function locP(B, p) { const i = B.init, x = i[3], y = i[4], z = i[5], w = i[6], q = [p[0] - i[0], p[1] - i[1], p[2] - i[2]];
  const tx = 2 * (-y * q[2] + z * q[1]), ty = 2 * (-z * q[0] + x * q[2]), tz = 2 * (-x * q[1] + y * q[0]);
  return [q[0] + w * tx + (-y * tz + z * ty), q[1] + w * ty + (-z * tx + x * tz), q[2] + w * tz + (-x * ty + y * tx)]; }
function locD(B, v) { const p0 = locP(B, [B.init[0], B.init[1], B.init[2]]), p1 = locP(B, [B.init[0] + v[0], B.init[1] + v[1], B.init[2] + v[2]]); return [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]]; }
/** a world direction v as body B's own (step-0 pose), as pegRigid keeps its hole's line (Dec 3: exported for pegSocket's grain) */
export function localDir(B, v) { return locD(B, v); }
function rotV(B, l, out) { const m = B.R; out[0] = m[0] * l[0] + m[3] * l[1] + m[6] * l[2]; out[1] = m[1] * l[0] + m[4] * l[1] + m[7] * l[2]; out[2] = m[2] * l[0] + m[5] * l[1] + m[8] * l[2]; return out; }

/** A PEG IN ONE HOLE between `piece` (the drilled wood) and `peg` (the dowel body). One joint per hole: a dowel spanning two pieces is two.
 *   pegRigid(R, piece, peg, { at: [x,y,z] (world: the hole's mouth on the peg's line), out: [0,-1,0] (the way the peg leaves this hole),
 *            d (m), depth (m, how far it is in), p (Pa, pegFit), ms, mk (touch.mjs pair of the two woods), name })
 *   .grip (N, static, at full depth), .slid (mm), .out, .when, .force (N this substep, + = holding it in), .pull (most) */
export function pegRigid(R, piece, peg, o) {
  const area0 = Math.PI * o.d * o.depth, grip = o.ms * o.p * area0, U = new Float64Array(3), PA = new Float64Array(3), PB = new Float64Array(3);
  const nd = Math.hypot(o.out[0], o.out[1], o.out[2]), u = o.out.map(v => v / nd);
  const j = { kind: 'peg', name: o.name || 'peg', a: piece, b: peg, grip, gripKinetic: o.mk * o.p * area0, depth: o.depth * 1000, d: o.d, p: o.p, ms: o.ms, mk: o.mk,
    stateInit: [0, 0, -1, 0, 0],   // slid (m, + = out of the hole), out (0/1), when out (s), moving last substep (0/1), slid at the substep's start
    la: locP(piece, o.at), lb: locP(peg, o.at), lu: locD(piece, u), lup: locD(peg, u), lam: 0, force: 0, pull: 0, off: -1, tilt: 0, maxTilt: 0,
    o, piece, peg,
    lbs: [locP(peg, o.at), locP(peg, [o.at[0] - u[0] * o.depth, o.at[1] - u[1] * o.depth, o.at[2] - u[2] * o.depth])],
    lateral: o.lateral ?? null, lateralInfo: o.lateralInfo || null, JP: new Float64Array(3), latForce: 0, mostLat: 0, snapped: false,

    JQ: new Float64Array(6), socket: o.socket || null, bottomCap: o.bottomCap ?? null, how: '', socketNow: null, socketMost: null, bottomMost: 0,
    get slid() { return this.S ? this.S[this.off] * 1000 : 0; }, get out() { return this.S ? this.S[this.off + 1] > 0.5 : false; }, get when() { return this.S ? this.S[this.off + 2] : -1; },
    begin(R2) { this.S = peg.S; this.lam = 0; this.S[this.off + 4] = this.S[this.off]; this.JP.fill(0); this.JQ.fill(0); },
    solve(R2, h, t) { const S = this.S, k = this.off; if (S[k + 1] > 0.5) return;
      const oa = piece.off, ob = peg.off, mateOn = this.mate && !this.noPair && S[this.mate.off + 1] < 0.5;   // round 2 (Dec 3): two FIXED pieces: the pair is singular, each hole alone
      if (mateOn) { if (this.lead) pegPairAxial(R2, this, this.mate, h, t); }   // round 2: both holes' pulls solved as ONE (below)
      else { piece.toWorld(this.la, PA); peg.toWorld(this.lb, PB); rotV(piece, this.lu, U);
      const rax = PA[0] - S[oa], ray = PA[1] - S[oa + 1], raz = PA[2] - S[oa + 2], rbx = PB[0] - S[ob], rby = PB[1] - S[ob + 1], rbz = PB[2] - S[ob + 2];
      const s = (PB[0] - PA[0]) * U[0] + (PB[1] - PA[1]) * U[1] + (PB[2] - PA[2]) * U[2];
      const wsum = R2._w(piece, rax, ray, raz, U[0], U[1], U[2]) + R2._w(peg, rbx, rby, rbz, U[0], U[1], U[2]);
      if (wsum > 0) { const C = s - S[k], L = Math.max(0, o.depth - S[k]), cap = (S[k + 3] > 0.5 ? o.mk : o.ms) * o.p * Math.PI * o.d * L * h * h;
        let dl = -C / wsum, tot = this.lam + dl;
        if (tot < -cap) {   // pulled harder than the wall's friction: it slides OUT, the rest of the gap is slide
          tot = -cap; dl = tot - this.lam; S[k] += C + wsum * dl; if (S[k] >= o.depth) { S[k + 1] = 1; S[k + 2] = t; } }
        else if (tot > cap && S[k] > 0) {   // pushed back in harder than friction: slides back in, until it bottoms (then held hard)
          const dl1 = cap - this.lam, left = C + wsum * dl1;
          if (S[k] + left >= 0) { tot = cap; dl = dl1; S[k] += left; } else { S[k] = 0; dl = -s / wsum; tot = this.lam + dl; } }
        this.lam = tot; R2._push(peg, rbx, rby, rbz, U[0] * dl, U[1] * dl, U[2] * dl, 1); R2._push(piece, rax, ray, raz, U[0] * dl, U[1] * dl, U[2] * dl, -1); } }
      // SIDEWAYS: the hole wall, held exactly, at TWO points down the hole (round 2: one point let the dowel pivot like a ball joint, 50 deg
      // at failure, lying across solid wood): the mouth, and the dowel's point that sat at the hole's bottom. A line held at two points cannot
      // tilt: the dowel can only slide along the hole (and spin in it).
      rotV(piece, this.lu, U);   // (the hole's line now: the paired pull above does not set it)
      for (let ip = 0; ip < 2; ip++) { const lbx = this.lbs[ip]; piece.toWorld(this.la, PA); peg.toWorld(lbx, PB);
        const ex = PB[0] - PA[0], ey = PB[1] - PA[1], ez = PB[2] - PA[2], s2 = ex * U[0] + ey * U[1] + ez * U[2];
        const qx = ex - s2 * U[0], qy = ey - s2 * U[1], qz = ez - s2 * U[2], ql = Math.sqrt(qx * qx + qy * qy + qz * qz);
        if (ql > 1e-12) { const nx = qx / ql, ny = qy / ql, nz = qz / ql, r2ax = PB[0] - qx - S[oa], r2ay = PB[1] - qy - S[oa + 1], r2az = PB[2] - qz - S[oa + 2], r2bx = PB[0] - S[ob], r2by = PB[1] - S[ob + 1], r2bz = PB[2] - S[ob + 2];
          const w2 = R2._w(piece, r2ax, r2ay, r2az, nx, ny, nz) + R2._w(peg, r2bx, r2by, r2bz, nx, ny, nz);
          if (w2 > 0) { const dl = -ql / w2; R2._push(peg, r2bx, r2by, r2bz, nx * dl, ny * dl, nz * dl, 1); R2._push(piece, r2ax, r2ay, r2az, nx * dl, ny * dl, nz * dl, -1);
            this.JP[0] += nx * dl; this.JP[1] += ny * dl; this.JP[2] += nz * dl; this.JQ[3 * ip] += nx * dl; this.JQ[3 * ip + 1] += ny * dl; this.JQ[3 * ip + 2] += nz * dl; } } } },
    end(R2, h, t) { const S = this.S, k = this.off; this.force = -this.lam / (h * h); if (this.force > this.pull) this.pull = this.force;
      // SIDEWAYS: the net push of the hole wall on the peg; past the peg's lateral load it snaps (wood is brittle), and the peg is out of BOTH holes
      this.latForce = Math.hypot(this.JP[0], this.JP[1], this.JP[2]) / (h * h); if (S[k + 1] < 0.5 && this.latForce > this.mostLat) this.mostLat = this.latForce;
      if (this.lateral != null && S[k + 1] < 0.5 && this.latForce > this.lateral) { this.snapped = true; S[k + 1] = 1; S[k + 2] = t;
        // round 2 (Dec 3): the words name THIS hole and ITS numbers (the old fail line printed the mate's: "3030 N > 3761 N")
        this.how = `snapped sideways across the joint line at its hole in ${this.piece.name} (${this.latForce.toFixed(1)} N > its lateral ${this.lateral.toFixed(1)} N, pegLateral)`;
        if (this.mate) { const m2 = this.mate; m2.snapped = true; S[m2.off + 1] = 1; S[m2.off + 2] = t; m2.how = 'its dowel ' + this.how; } }
      // THE FREE SPAN (round 2, Dec 3): a dowel between two holes in pieces that do NOT meet at it (a rung, a stretcher) bends between the
      // mouths. Checked once a substep, by the lead hole, after both holes' pushes are in (pegSpan below).
      if (this.span && this.lead && S[k + 1] < 0.5 && S[this.mate.off + 1] < 0.5) { const c = this.span.check(this, this.mate, h);
        this.spanNow = c; if (!this.spanMost || c.M > this.spanMost.M) this.spanMost = { ...c, t };
        if (c.M >= this.span.My) { const m2 = this.mate; this.snapped = m2.snapped = true; S[k + 1] = 1; S[k + 2] = t; S[m2.off + 1] = 1; S[m2.off + 2] = t;
          this.how = m2.how = `dowel snapped in its free span (${c.M.toFixed(2)} N m >= My ${this.span.My.toFixed(2)} N m, ${(c.s * 100).toFixed(1)}% along from ${this.piece.name}; load ${c.R.toFixed(0)} N, ends taken as pinned)`; } }
      // ONE HOLE (Dec 3): the socket's sideways check (pegSocket.check: the wall's embedment and the peg's own bending), from the two points' pushes
      // round 2 (Dec 3): also each hole of a two-hole dowel whose pieces do not meet at it
      if (this.socket && S[k + 1] < 0.5) { const ih2 = 1 / (h * h), Q = this.JQ; rotV(piece, this.socket.lg, U);
        const c = this.socket.check([Q[0] * ih2, Q[1] * ih2, Q[2] * ih2], [Q[3] * ih2, Q[4] * ih2, Q[5] * ih2], U);
        this.socketNow = c; if (!this.socketMost || c.use > this.socketMost.use) this.socketMost = { ...c, t };
        if (c.use >= 1) { this.snapped = true; S[k + 1] = 1; S[k + 2] = t; this.how = c.mode; } }
      // THE HOLE BOTTOM (Dec 3, every peg): pushed in past the wall's friction AND the bottom's crushing (bottomCap: compression across / along
      // the piece's grain x the peg's end, Wood Handbook), the bottom crushes and the peg punches on through: the joint lets go
      if (this.bottomCap != null && S[k + 1] < 0.5 && S[k] <= 1e-12) { const onBottom = Math.max(0, -this.force - this.grip); if (onBottom > this.bottomMost) this.bottomMost = onBottom;
        if (onBottom > this.bottomCap) { S[k + 1] = 1; S[k + 2] = t; this.how = 'hole bottom crushed (' + onBottom.toFixed(0) + ' N past the wall\'s grip > ' + this.bottomCap.toFixed(0) + ' N)';
          if (this.mate) { const m2 = this.mate; S[m2.off + 1] = 1; S[m2.off + 2] = t; m2.how = 'its mate\'s ' + this.how; } } }
      S[k + 3] = Math.abs(S[k] - S[k + 4]) > 1e-9 ? 1 : 0;
      // TILT read-out (round 2): the dowel's axis against the hole's, degrees (worst while it is still in this hole)
      rotV(piece, this.lu, U); rotV(peg, this.lup, PB); const c = Math.min(1, Math.abs(U[0] * PB[0] + U[1] * PB[1] + U[2] * PB[2])); this.tilt = Math.acos(c) * 180 / Math.PI;
      if (S[k + 1] < 0.5 && this.tilt > this.maxTilt) this.maxTilt = this.tilt; },
  };
  return R.joint(j);
}

/** ONE DOWEL IN TWO HOLES (round 2): the two holes' pulls along the dowel solved together, as one 2 x 2 system, each substep pass.
 *  Why: the dowel weighs 2 g and sits between two stiff holds on two 1 kg pieces. Solved one hole after the other, each pass moves the light
 *  dowel back and forth and hands the heavy pieces only ~0.2% of the gap, so the joint read soft (about 0.3 kN/mm at a 2400 Hz step against the
 *  10 kN/mm load cell) and HOW it failed changed with the step (the checker's 600 / 2400 / 4800 Hz). Solved together, the dowel carries the pull
 *  straight through. Friction caps stay per hole: a hole past its grip is held at its cap and the other re-solved. pegMate(R, a, b) links two pegRigid on one dowel. */
export function pegMate(a, b) { if (a.peg !== b.peg) throw new Error('fasteners.pegMate: not the same dowel'); a.mate = b; b.mate = a; a.lead = true; b.lead = false;
  // Dec 3 (checker "Glued To Nothing": a rung between two bench rails read "hole bottom crushed (101,939,801 N)" on its first substep): with BOTH
  // pieces fixed only the dowel moves, the two holes' pulls are one and the same line (K = [[k, -k], [-k, k]], det 0): solve each hole alone.
  if (a.piece.fixed && b.piece.fixed) { a.noPair = true; b.noPair = true; } }
const _PA = new Float64Array(3), _PB = new Float64Array(3), _V = new Float64Array(3);
function pegPairAxial(R2, j1, j2, h, t) {
  const peg = j1.peg, S = j1.S, ob = peg.off, js = [j1, j2], G = js.map(j => {
    const U = new Float64Array(3); j.piece.toWorld(j.la, _PA); peg.toWorld(j.lb, _PB); rotV(j.piece, j.lu, U); const oa = j.piece.off, k = j.off;
    const ra = [_PA[0] - S[oa], _PA[1] - S[oa + 1], _PA[2] - S[oa + 2]], rb = [_PB[0] - S[ob], _PB[1] - S[ob + 1], _PB[2] - S[ob + 2]];
    const s = (_PB[0] - _PA[0]) * U[0] + (_PB[1] - _PA[1]) * U[1] + (_PB[2] - _PA[2]) * U[2], L = Math.max(0, j.o.depth - S[k]);
    const cap = (S[k + 3] > 0.5 ? j.o.mk : j.o.ms) * j.o.p * Math.PI * j.o.d * L * h * h;
    const cr = [rb[1] * U[2] - rb[2] * U[1], rb[2] * U[0] - rb[0] * U[2], rb[0] * U[1] - rb[1] * U[0]];
    return { j, U, ra, rb, cr, C: s - S[k], kk: R2._w(j.piece, ra[0], ra[1], ra[2], U[0], U[1], U[2]) + R2._w(peg, rb[0], rb[1], rb[2], U[0], U[1], U[2]),
      lo: -cap, hi: S[k] > 1e-12 ? cap : Infinity }; });
  // coupling through the dowel only (the two pieces are different bodies): K12 = invM U1.U2 + (rb1 x U1) . I^-1 (rb2 x U2)
  peg.fixed ? _V.fill(0) : peg.iI(G[1].cr[0], G[1].cr[1], G[1].cr[2], _V);
  const k12 = peg.fixed ? 0 : peg.invM * (G[0].U[0] * G[1].U[0] + G[0].U[1] * G[1].U[1] + G[0].U[2] * G[1].U[2]) + G[0].cr[0] * _V[0] + G[0].cr[1] * _V[1] + G[0].cr[2] * _V[2];
  const K = [[G[0].kk, k12], [k12, G[1].kk]], lam = [j1.lam, j2.lam], dl = [0, 0], clamp = [null, null];
  for (let pass = 0; pass < 4; pass++) {   // a 2-unknown box-limited solve: free holes solved together, a held-at-cap hole fixed at its cap
    const free = [0, 1].filter(i => clamp[i] === null);
    for (const i of [0, 1]) if (clamp[i] !== null) dl[i] = clamp[i] - lam[i];
    if (free.length === 2) { const det = K[0][0] * K[1][1] - K[0][1] * K[1][0]; if (Math.abs(det) < 1e-300) return;
      dl[0] = (-G[0].C * K[1][1] + G[1].C * K[0][1]) / det; dl[1] = (-G[1].C * K[0][0] + G[0].C * K[1][0]) / det; }
    else if (free.length === 1) { const i = free[0], o2 = 1 - i; dl[i] = K[i][i] > 0 ? (-G[i].C - K[i][o2] * dl[o2]) / K[i][i] : 0; }
    let changed = false;
    for (const i of free) { const tot = lam[i] + dl[i]; if (tot < G[i].lo) { clamp[i] = G[i].lo; changed = true; } else if (tot > G[i].hi) { clamp[i] = G[i].hi; changed = true; } }
    if (!changed) break; }
  for (const i of [0, 1]) { const g = G[i], j = g.j, k = j.off;
    if (clamp[i] !== null) { const left = g.C + K[i][0] * dl[0] + K[i][1] * dl[1];   // the gap the friction could not close is slide
      S[k] = Math.max(0, S[k] + left); if (S[k] >= j.o.depth) { S[k + 1] = 1; S[k + 2] = t; } }
    j.lam += dl[i]; const U = g.U;
    R2._push(peg, g.rb[0], g.rb[1], g.rb[2], U[0] * dl[i], U[1] * dl[i], U[2] * dl[i], 1); R2._push(j.piece, g.ra[0], g.ra[1], g.ra[2], U[0] * dl[i], U[1] * dl[i], U[2] * dl[i], -1); }}

/** A WOOD SCREW'S THREADED LENGTH (round 2): the Wood Handbook withdrawal formula's L is the length of the THREADED part in the wood, not the
 *  whole screw (the checker caught the hinge counting all 22.5 mm). Cut-thread wood screws are threaded ~2/3 of their nominal length
 *  (rolled: at least 4 D or 2/3 L, whichever is greater), the smooth shank under the head. threadIn(len, depth) = the threaded mm in the wood. */
export const SCREW_THREAD = { share: 2 / 3, is: 'SOURCED', src: 'ASME/ANSI B18.6.1 wood screws: thread length approximately two-thirds of the nominal length (as quoted by Fairwind Fasteners "ANSI Wood Screw Standards: B18.6.1" and the Canadian Wood Council screws page; Machinery\'s Handbook: rolled threads at least 4 D or 2/3 L); read via web search Dec 1 2026, the standard itself not read' };
export function threadIn(len, depth) { return Math.max(0, Math.min(depth, len * SCREW_THREAD.share)); }

/** A HINGE between `post` and `leaf` in the rigid engine: one or more butt hinges (KNUCKLES) on one pin line. Each knuckle holds the leaf's
 *  pin point on the post's pin point (a ball joint); two on one line leave only the turn about the pin. The pin turns with steel-on-steel
 *  FRICTION (touch.mjs steel|steel) at the pin's radius, against the pin's load. Each knuckle holds while its SCREWS hold: the post leaf's
 *  screws and the door leaf's screws are pulled along their line (withdrawal) by the knuckle's force; past their grip (gripOf('screw'), the
 *  Wood Handbook) that side's threads strip all at once and the knuckle holds nothing. Sideways the screws hold (no sideways strength sourced).
 *   hingeRigid(R, post, leaf, { knuckles: [[x,y,z], ...] (world, on the pin line), axis: [0,0,1], postDrive: [0,1,0] (screws driven into the
 *              post), leafDrive: [1,0,0] (into the leaf, at step 0), gripPost, gripLeaf (N per knuckle), pin: { r, ms, mk }, arm: [1,0,0]
 *              (world, step 0: from the pin into the leaf, for the swing read-out), down: [0,-1,0], name })
 *   .knuckles[i] -> { out, when, side ('post' | 'leaf'), loadPost, loadLeaf (N now), mostPost, mostLeaf }; .swing -> read-out (below) */
export function hingeRigid(R, post, leaf, o) {

  const n = o.knuckles.length, PA = new Float64Array(3), PB = new Float64Array(3), AX = new Float64Array(3), DL = new Float64Array(3), AR = new Float64Array(3), V = new Float64Array(3), DP = new Float64Array(3), DQ = new Float64Array(3), SL = new Float64Array(3);
  const NS = 6;   // state per knuckle: out (0/1), when (s), side (1 post, 2 leaf, 3 sheared sideways, 4 pin sheared), slip in the post's frame (3, m)
  const ks = o.knuckles.map(p => ({ la: locP(post, p), lb: locP(leaf, p), J: new Float64Array(3), loadPost: 0, loadLeaf: 0, mostPost: 0, mostLeaf: 0, lat: 0, mostLat: 0 }));
  const lax = locD(post, o.axis), lpd = locD(post, o.postDrive), lld = locD(leaf, o.leafDrive), larm = locD(leaf, o.arm), down = o.down || [0, -1, 0];
  const latPost = o.latPost ?? null, latLeaf = o.latLeaf ?? null, pinCap = o.pinShear ?? null, slipOut = LATERAL.slipOut.mm / 1000;
  // the turn of body b about world axis ax since this substep began (from its substep-start quaternion qp)
  const turn = (b, ax) => { if (b.fixed) return 0; const S = b.S, q = b.off + 3, qx = S[q], qy = S[q + 1], qz = S[q + 2], qw = S[q + 3], px = -b.qp[0], py = -b.qp[1], pz = -b.qp[2], pw = b.qp[3];
    const dx = qw * px + qx * pw + qy * pz - qz * py, dy = qw * py - qx * pz + qy * pw + qz * px, dz = qw * pz + qx * py - qy * px + qz * pw, dw = qw * pw - qx * px - qy * py - qz * pz;
    const s = dw >= 0 ? 2 : -2; return s * (dx * ax[0] + dy * ax[1] + dz * ax[2]); };
  const angInv = (b, ax) => { if (b.fixed) return 0; b.iI(ax[0], ax[1], ax[2], V); return ax[0] * V[0] + ax[1] * V[1] + ax[2] * V[2]; };
  const twist = (b, ax, d, sg) => {   // a pure turn-impulse d about ax: two equal and opposite pushes 1 m either side (no net push)
    if (b.fixed) return; const e = Math.abs(ax[0]) < 0.9 ? [0, -ax[2], ax[1]] : [-ax[2], 0, ax[0]], el = Math.hypot(e[0], e[1], e[2]); e[0] /= el; e[1] /= el; e[2] /= el;
    const f = [ax[1] * e[2] - ax[2] * e[1], ax[2] * e[0] - ax[0] * e[2], ax[0] * e[1] - ax[1] * e[0]], S = b.S;
    R._push(b, e[0], e[1], e[2], f[0] * d / 2, f[1] * d / 2, f[2] * d / 2, sg); R._push(b, -e[0], -e[1], -e[2], -f[0] * d / 2, -f[1] * d / 2, -f[2] * d / 2, sg); };
  // the lateral cap (N) a knuckle may carry now, given the pull along the screws in force F (on the leaf): EC5 (8.28) on each side, the weaker
  const latCap = (F) => { if (latPost == null) return Infinity; rotV(post, lpd, DP); rotV(leaf, lld, DQ);
    const ap = Math.max(0, F[0] * DP[0] + F[1] * DP[1] + F[2] * DP[2]), al = Math.max(0, -(F[0] * DQ[0] + F[1] * DQ[1] + F[2] * DQ[2]));
    return Math.min(latPost * Math.sqrt(Math.max(0, 1 - (ap / o.gripPost) ** 2)), latLeaf * Math.sqrt(Math.max(0, 1 - (al / o.gripLeaf) ** 2))); };
  const j = { kind: 'hinge', name: o.name || 'hinge', a: post, b: leaf, knuckles: ks, gripPost: o.gripPost, gripLeaf: o.gripLeaf, latPost, latLeaf, pinShear: pinCap, pin: o.pin,
    stateInit: [...ks.flatMap(() => [0, -1, 0, 0, 0, 0]), 0],   // per knuckle (NS); then: the pin moving last substep (0/1)
    lamT: 0, off: -1, frictionTorque: 0,
    // swing read-out (a meter: read every substep, holds nothing; not in world.state, so it is not scrubbed): angle from plumb about the pin
    swing: { theta: 0, crossings: [], peaks: [], maxGap_mm: 0, maxSlide_mm: 0, maxOff_mm: 0, t: 0, _last: null, _peak: 0 },
    get out() { return this.S ? ks.every((k, i) => this.S[this.off + NS * i] > 0.5) : false; },
    get when() { if (!this.S) return -1; let w = -1; ks.forEach((k, i) => { w = Math.max(w, this.S[this.off + NS * i + 1]); }); return w; },
    knuckleState(i) { const S = this.S, k = this.off + NS * i, sd = S[k + 2];
      return { out: S[k] > 0.5, when: S[k + 1], side: sd === 1 ? 'post' : sd === 2 ? 'leaf' : sd === 3 ? 'sheared sideways' : sd === 4 ? 'pin sheared' : '', slip_mm: +(Math.hypot(S[k + 3], S[k + 4], S[k + 5]) * 1000).toFixed(3) }; },
    begin(R2) { this.S = leaf.S; for (const k of ks) k.J.fill(0); this.lamT = 0; },
    solve(R2, h, t) { const S = this.S; rotV(post, lax, AX); let N = 0;
      for (let i = 0; i < n; i++) { const kk = this.off + NS * i; if (S[kk] > 0.5) continue; const k = ks[i];
        const gap = () => { post.toWorld(k.la, PA); leaf.toWorld(k.lb, PB); rotV(post, S.subarray(kk + 3, kk + 6), SL); return [PB[0] - PA[0] - SL[0], PB[1] - PA[1] - SL[1], PB[2] - PA[2] - SL[2]]; };
        const g0 = gap(), dl = Math.hypot(g0[0], g0[1], g0[2]);
        if (dl > 1e-14) { const nx = g0[0] / dl, ny = g0[1] / dl, nz = g0[2] / dl, oa = post.off, ob = leaf.off;
          const rax = PA[0] - S[oa], ray = PA[1] - S[oa + 1], raz = PA[2] - S[oa + 2], rbx = PB[0] - S[ob], rby = PB[1] - S[ob + 1], rbz = PB[2] - S[ob + 2];
          const w = R2._w(post, rax, ray, raz, nx, ny, nz) + R2._w(leaf, rbx, rby, rbz, nx, ny, nz);
          if (w > 0) { const lam = -dl / w; let px = nx * lam, py = ny * lam, pz = nz * lam, yielded = false;
            if (latPost != null) {   // split the trial knuckle impulse into along the post's screws and across them; cap the across part
              rotV(post, lpd, DP); const Jx = k.J[0] + px, Jy = k.J[1] + py, Jz = k.J[2] + pz, ja = Jx * DP[0] + Jy * DP[1] + Jz * DP[2];
              const cx = Jx - ja * DP[0], cy = Jy - ja * DP[1], cz = Jz - ja * DP[2], cl = Math.hypot(cx, cy, cz), ih2 = 1 / (h * h);
              const cap = latCap([Jx * ih2, Jy * ih2, Jz * ih2]) * h * h;
              if (cl > cap) { const f = cap / cl; px = ja * DP[0] + cx * f - k.J[0]; py = ja * DP[1] + cy * f - k.J[1]; pz = ja * DP[2] + cz * f - k.J[2]; yielded = true; }

              else if (cap < Infinity && cl >= cap * (1 - 1e-6)) yielded = true;
              // ALONG the screws (round 2, after the Checker: a stripping knuckle read 8,900 N against its 6,106.6 N grip): the pull along the
              // screws is capped at the weaker side's grip (cut by the sideways load, EC5 (8.28)); a knuckle held at it strips at the end of the substep
              rotV(leaf, lld, DQ); const clF = Math.min(cl, cap) * ih2, cutS = (lt) => yielded ? 1 : Math.sqrt(Math.max(0, 1 - Math.min(1, clF / lt) ** 2 + 1e-9));   // round 3: cut by THIS iteration's sideways force, not last substep's (k.lat), so a knuckle under its cap is always inside (8.28)   // sliding sideways: the cap above already took the pull off its hold
              const gP = o.gripPost * cutS(latPost), gL = (DP[0] * DQ[0] + DP[1] * DQ[1] + DP[2] * DQ[2]) < -0.9 ? o.gripLeaf * cutS(latLeaf) : Infinity, gA = Math.min(gP, gL) * h * h;
              const ja2 = (k.J[0] + px) * DP[0] + (k.J[1] + py) * DP[1] + (k.J[2] + pz) * DP[2];
              if (ja2 > gA) { const d2 = ja2 - gA; px -= d2 * DP[0]; py -= d2 * DP[1]; pz -= d2 * DP[2]; k.axc = gL < gP ? 2 : 1; } else k.axc = 0; }
            R2._push(leaf, rbx, rby, rbz, px, py, pz, 1); R2._push(post, rax, ray, raz, px, py, pz, -1);
            k.J[0] += px; k.J[1] += py; k.J[2] += pz;
            k.yd = yielded; } }   // the slip is booked once, at the end of the substep (end()), from where the solve left it
        N += Math.sqrt(k.J[0] * k.J[0] + k.J[1] * k.J[1] + k.J[2] * k.J[2]); }
      // PIN FRICTION: the leaf's turn about the pin this substep is resisted up to mu x the pin's load x the pin's radius (static until it turns)
      if (o.pin && N > 0) { const C = turn(leaf, AX) - turn(post, AX), w = angInv(leaf, AX) + angInv(post, AX);
        if (w > 0) { const cap = (S[this.off + NS * n] > 0.5 ? o.pin.mk : o.pin.ms) * o.pin.r * N; let tot = this.lamT - C / w; if (tot > cap) tot = cap; if (tot < -cap) tot = -cap;
          const d = tot - this.lamT; this.lamT = tot; twist(leaf, AX, d, 1); twist(post, AX, d, -1); } } },
    end(R2, h, t) { const S = this.S, ih2 = 1 / (h * h); rotV(post, lax, AX);
      for (let i = 0; i < n; i++) { const kk = this.off + NS * i; if (S[kk] > 0.5) continue; const k = ks[i];
        // SLIP (round 3b, Dec 2): a knuckle still at its sideways cap after the last iteration has yielded this substep: the across part of
        // the gap the solve could not close is booked as slip (the screws bent that far). Booking it once here, not inside each iteration,
        // stops one knuckle from swallowing the error the other knuckle's later iterations would have shared (that made the two hinges of a
        // hung door take turns: stick-slip at ~80% of their summed hold, door recipe first run)
        const onCap = !!k.yd; if (k.yd) { k.yd = false; post.toWorld(k.la, PA); leaf.toWorld(k.lb, PB); rotV(post, S.subarray(kk + 3, kk + 6), SL);
          const g1 = [PB[0] - PA[0] - SL[0], PB[1] - PA[1] - SL[1], PB[2] - PA[2] - SL[2]]; unrotV(post, g1, SL); const ga = SL[0] * lpd[0] + SL[1] * lpd[1] + SL[2] * lpd[2];
          S[kk + 3] += SL[0] - ga * lpd[0]; S[kk + 4] += SL[1] - ga * lpd[1]; S[kk + 5] += SL[2] - ga * lpd[2];
          if (Math.hypot(S[kk + 3], S[kk + 4], S[kk + 5]) >= slipOut) { S[kk] = 1; S[kk + 1] = t; S[kk + 2] = 3; continue; } }
        const F = [k.J[0] * ih2, k.J[1] * ih2, k.J[2] * ih2];   // the force on the leaf from this knuckle
        rotV(post, lpd, DL); k.loadPost = Math.max(0, F[0] * DL[0] + F[1] * DL[1] + F[2] * DL[2]); const fa = F[0] * DL[0] + F[1] * DL[1] + F[2] * DL[2];
        k.lat = Math.hypot(F[0] - fa * DL[0], F[1] - fa * DL[1], F[2] - fa * DL[2]); if (k.lat > k.mostLat) k.mostLat = k.lat;
        rotV(leaf, lld, DL); k.loadLeaf = Math.max(0, -(F[0] * DL[0] + F[1] * DL[1] + F[2] * DL[2]));
        if (k.loadPost > k.mostPost) k.mostPost = k.loadPost; if (k.loadLeaf > k.mostLeaf) k.mostLeaf = k.loadLeaf;
        // along the screws, cut down by the sideways load (EC5 (8.28)); a knuckle with no lateral numbers keeps the old straight grip
        const cut = (lt) => lt == null ? 1 : Math.sqrt(Math.max(0, 1 - Math.min(1, k.lat / lt) ** 2 + 1e-9));
        // a knuckle held AT its sideways cap this substep sits on the (8.28) surface by construction (the cap already took the pull along the
        // screws off): it fails by slipping, so for it the along check is the straight grip alone (a pull past the grip still strips it),
        // or rounding on that surface would strip it at once
        const cP = onCap ? 1 : cut(latPost), cL = onCap ? 1 : cut(latLeaf);
        if (k.axc) { const sd = k.axc; k.axc = 0; S[kk] = 1; S[kk + 1] = t; S[kk + 2] = sd; } else if (k.loadPost > o.gripPost * cP) { S[kk] = 1; S[kk + 1] = t; S[kk + 2] = 1; } else if (k.loadLeaf > o.gripLeaf * cL) { S[kk] = 1; S[kk + 1] = t; S[kk + 2] = 2; }
        else if (pinCap != null && Math.hypot(F[0], F[1], F[2]) > pinCap) { S[kk] = 1; S[kk + 1] = t; S[kk + 2] = 4; }
        // how far the leaf's pin point is off the post's (along the pin, and off it)
        post.toWorld(k.la, PA); leaf.toWorld(k.lb, PB); const g = [PB[0] - PA[0], PB[1] - PA[1], PB[2] - PA[2]], along = Math.abs(g[0] * AX[0] + g[1] * AX[1] + g[2] * AX[2]), all = Math.hypot(g[0], g[1], g[2]);
        const sw = this.swing; sw.maxGap_mm = Math.max(sw.maxGap_mm, all * 1000); sw.maxSlide_mm = Math.max(sw.maxSlide_mm, along * 1000); sw.maxOff_mm = Math.max(sw.maxOff_mm, Math.sqrt(Math.max(0, all * all - along * along)) * 1000); }
      const C = turn(leaf, AX) - turn(post, AX); S[this.off + NS * n] = Math.abs(C) > 1e-10 ? 1 : 0; this.frictionTorque = this.lamT * ih2;
      // the swing: angle of the leaf's arm from plumb, about the pin (+ = the way it started)
      rotV(leaf, larm, AR); const ad = AR[0] * AX[0] + AR[1] * AX[1] + AR[2] * AX[2], px = AR[0] - ad * AX[0], py = AR[1] - ad * AX[1], pz = AR[2] - ad * AX[2];
      const c = px * down[0] + py * down[1] + pz * down[2], cr = [down[1] * pz - down[2] * py, down[2] * px - down[0] * pz, down[0] * py - down[1] * px];
      const sw = this.swing, th = Math.atan2(cr[0] * AX[0] + cr[1] * AX[1] + cr[2] * AX[2], c);
      if (sw._s == null) sw._s = Math.sign(th) || 1;
      const thS = th * sw._s;
      if (sw._last != null && (sw._last[1] > 0) !== (thS > 0)) { const f = sw._last[1] / (sw._last[1] - thS); sw.crossings.push(sw._last[0] + f * (t - sw._last[0])); sw.peaks.push(sw._peak); sw._peak = 0; }
      sw._peak = Math.max(sw._peak, Math.abs(th)); sw._last = [t, thS]; sw.theta = th; sw.t = t; },
  };
  return R.joint(j);
}

export const LATERAL = {
  fuWire: { MPa: 600, is: 'SOURCED', src: 'EN 1995-1-1 8.3.1.1(4): round smooth nails produced from wire with a minimum tensile strength of 600 N/mm2 (used for screws d <= 6 mm too, by 8.7.1(5))' },
  slipOut: { mm: 15, is: 'RECALLED', src: 'EN 26891 / ISO 6891 (timber joints made with mechanical fasteners, test method): the maximum load is the load reached at or before 15 mm slip (as remembered; not re-read)' },
  screwRoot: { '#8 wood screw': { mm: 2.82, is: 'SOURCED', src: 'ASME B18.6.1 #8 wood screw minor (root) diameter max 0.111 in (L.H. Dottie flat-head wood screw spec sheet, via zoro.com, read Dec 2 2026)' } },
  rho: 'materials.mjs density (MEAN at 12% moisture; EC5 wants rho_k: OURS choice, see above)',
  hardwood: new Set(['oak']),
};
const _ec5 = {
  My: (d, fu = LATERAL.fuWire.MPa) => 0.3 * fu * Math.pow(d, 2.6),                       // N mm (8.14)
  fhNail: (rho, d) => 0.082 * rho * Math.pow(d, -0.3),                                     // N/mm2 (8.15)
  fhDowel: (rho, d, wood, ang = Math.PI / 2) => { const f0 = 0.082 * (1 - 0.01 * d) * rho, k90 = (LATERAL.hardwood.has(wood) ? 0.90 : 1.35) + 0.015 * d;
    return f0 / (k90 * Math.sin(ang) ** 2 + Math.cos(ang) ** 2); },                         // (8.31)-(8.33)
};
/** Johansen, timber-to-timber, single shear (EC5 8.6 a-f). N, mm. rope: the share cap (0.15 nails, 1 screws, 0 dowels). -> { F, mode, modes } */
export function johansenTT({ f1, f2, t1, t2, d, My, Fax = 0, rope = 0 }) {
  const b = f2 / f1, r = t2 / t1, J = { a: f1 * t1 * d, b: f2 * t2 * d,
    c: f1 * t1 * d / (1 + b) * (Math.sqrt(b + 2 * b * b * (1 + r + r * r) + b ** 3 * r * r) - b * (1 + r)),
    d: 1.05 * f1 * t1 * d / (2 + b) * (Math.sqrt(2 * b * (1 + b) + 4 * b * (2 + b) * My / (f1 * d * t1 * t1)) - b),
    e: 1.05 * f1 * t2 * d / (1 + 2 * b) * (Math.sqrt(2 * b * b * (1 + b) + 4 * b * (1 + 2 * b) * My / (f1 * d * t2 * t2)) - b),
    f: 1.15 * Math.sqrt(2 * b / (1 + b)) * Math.sqrt(2 * My * f1 * d) };
  const roped = k => (k === 'a' || k === 'b') ? J[k] : J[k] + Math.min(Fax / 4, rope * J[k]);
  let best = null; for (const k of Object.keys(J)) { const v = roped(k); if (!best || v < best.F) best = { F: v, mode: k }; }
  return { ...best, modes: Object.fromEntries(Object.keys(J).map(k => [k, +roped(k).toFixed(1)])) };
}
/** Johansen, steel plate (thickness ts) to timber (penetration t1), single shear (EC5 8.9 thin / 8.10 thick, interpolated). N, mm. */
export function johansenST({ fh, t1, d, ts, My, Fax = 0, rope = 0 }) {
  const rp = j => Math.min(Fax / 4, rope * j);
  const thinJ = 1.15 * Math.sqrt(2 * My * fh * d), thin = Math.min(0.4 * fh * t1 * d, thinJ + rp(thinJ));
  const c = fh * t1 * d * (Math.sqrt(2 + 4 * My / (fh * d * t1 * t1)) - 1), dd = 2.3 * Math.sqrt(My * fh * d), thick = Math.min(c + rp(c), dd + rp(dd), fh * t1 * d);
  const k = Math.max(0, Math.min(1, (ts - 0.5 * d) / (0.5 * d)));
  return { F: thin + k * (thick - thin), thin, thick, plate: k <= 0 ? 'thin' : k >= 1 ? 'thick' : 'between (interpolated ' + k.toFixed(3) + ')' };
}

export const BOLT_WOOD = {
  rope: { share: 0.25, is: 'RECALLED', src: 'EN 1995-1-1:2004 8.2.2(2): the rope contribution F_ax,Rk / 4 is limited to 25% of the Johansen part for bolts (as remembered; the same clause the shelf\'s nails 15% and screws 100% come from; confirmed against roymech.org "Timber connections" table (c) 2020, no licence: not a citable source)' },
  washer: { factor: 3, is: 'RECALLED', src: 'EN 1995-1-1:2004 8.5.2(2): "the bearing capacity of a washer should be calculated assuming a characteristic compressive strength on the contact area of 3,0 f_c,90,k" (wording confirmed against roymech.org (c) 2020, no licence; the standard itself not read)' },
  johansen: { is: 'RECALLED', src: 'EN 1995-1-1:2004 (8.6) single shear a-f and (8.7) double shear g-k, timber to timber (from memory, the form the shelf\'s johansenTT already uses); the European Yield Model and the embedment rule (8.32) f_h,0 = 0.082 (1 - 0.01 d) rho with k90 confirmed in Brandner, Ringhofer, Dietsch (eds.), "Connections in Timber Engineering - From Research to Standards", COST FP1402 conference, TU Graz 2017, pp 21-22 and p 98 eq (11) (doi 10.3217/978-3-85125-553-9, CC BY 4.0), read Dec 4 2026' },
  My: { is: 'RECALLED', src: 'EN 1995-1-1:2004 (8.30): bolts M_y,Rk = 0.3 f_u,k d^2.6 (N mm), f_u from the bolt\'s grade (benchcheck.mjs BOLTS, ISO 898-1)' },
  dMax: { mm: 30, is: 'RECALLED', src: 'EN 1995-1-1 8.5.1.1(2): the embedment rule is given for bolts up to 30 mm (PEG_SOCKET.dMax)' },
  mean: 'mean density (materials.mjs, 12%), no kmod, no partial factors: a mean-ish yield load, not a design value (the shelf\'s standing choice, LATERAL.rho; OURS)',
};
/** Johansen, timber-to-timber, DOUBLE shear (EC5 (8.7) g-k), per shear plane. 1 = an outer (side) member, 2 = the middle member. N, mm.
 *  rope: the share cap (0.25 bolts); F_ax/4 added to j and k only. -> { F, mode, modes } */
export function johansenDS({ f1, f2, t1, t2, d, My, Fax = 0, rope = 0 }) {
  const b = f2 / f1, J = { g: f1 * t1 * d, h: 0.5 * f2 * t2 * d,
    j: 1.05 * f1 * t1 * d / (2 + b) * (Math.sqrt(2 * b * (1 + b) + 4 * b * (2 + b) * My / (f1 * d * t1 * t1)) - b),
    k: 1.15 * Math.sqrt(2 * b / (1 + b)) * Math.sqrt(2 * My * f1 * d) };
  const roped = k => (k === 'g' || k === 'h') ? J[k] : J[k] + Math.min(Fax / 4, rope * J[k]);
  let best = null; for (const k of Object.keys(J)) { const v = roped(k); if (!best || v < best.F) best = { F: v, mode: k }; }
  return { ...best, modes: Object.fromEntries(Object.keys(J).map(k => [k, +roped(k).toFixed(1)])), raw: J };
}
// what each mode does, in words (the joint's `how`): which board's wood gives, what the bolt does
const BOLT_MODE_WORDS = { a: 'the bolt stayed straight and crushed its way through the head-side board\'s wood', b: 'the bolt stayed straight and crushed its way through the nut-side board\'s wood',
  c: 'the bolt stayed straight and TIPPED, crushing both boards\' wood', d: 'the bolt BENT once (one plastic hinge, in the nut-side board) and crushed the wood', e: 'the bolt BENT once (one plastic hinge, in the head-side board) and crushed the wood',
  f: 'the bolt BENT twice (two plastic hinges) and crushed the wood', g: 'the bolt stayed straight and crushed its way through the side boards\' wood', h: 'the bolt stayed straight and crushed its way through the middle board\'s wood',
  j: 'the bolt BENT once in each side board (one plastic hinge a plane) and crushed the wood', k: 'the bolt BENT twice a plane (two plastic hinges) and crushed the wood' };
const _bP = new Float64Array(3), _bQ = new Float64Array(3), _bS = new Float64Array(3), _bU = new Float64Array(3), _bL = new Float64Array(3);
/** one point of a clearance hole: the rod's point lr may wander c (m) from the hole's centre (la in A, moved by A's slip at S[sOff..+2]);
 *  past c it is held, up to cap (N) for this point; past the cap the wall crushes and the hole's centre slips after the rod. JL: the
 *  accumulated push this substep (world). Returns true if it was held at its cap (yielding). */
function boltHoleHold(R, S, A, la, B, lr, U, SL, sOff, c, cap, JL, h) {   // S: the world state (bodies), SL[sOff..+2]: this hole's slip (Dec 5: the washers passed their own slip array AS the state, read NaN, and fell off the shank)
  A.toWorld(la, _bP); rotV(A, SL.subarray(sOff, sOff + 3), _bS); _bP[0] += _bS[0]; _bP[1] += _bS[1]; _bP[2] += _bS[2]; B.toWorld(lr, _bQ);
  let ex = _bQ[0] - _bP[0], ey = _bQ[1] - _bP[1], ez = _bQ[2] - _bP[2]; const s = ex * U[0] + ey * U[1] + ez * U[2]; ex -= s * U[0]; ey -= s * U[1]; ez -= s * U[2];
  const ql = Math.sqrt(ex * ex + ey * ey + ez * ez); if (ql <= c) return false;
  const nx = ex / ql, ny = ey / ql, nz = ez / ql, C = ql - c, oa = A.off, ob = B.off;
  const rax = _bP[0] + ex - S[oa], ray = _bP[1] + ey - S[oa + 1], raz = _bP[2] + ez - S[oa + 2], rbx = _bQ[0] - S[ob], rby = _bQ[1] - S[ob + 1], rbz = _bQ[2] - S[ob + 2];
  const w = R._w(A, rax, ray, raz, nx, ny, nz) + R._w(B, rbx, rby, rbz, nx, ny, nz); if (!(w > 0)) return false;
  const dl = -C / w, tx = JL[0] + nx * dl, ty = JL[1] + ny * dl, tz = JL[2] + nz * dl, tl = Math.sqrt(tx * tx + ty * ty + tz * tz), capH = cap * h * h;
  let px = nx * dl, py = ny * dl, pz = nz * dl, held = false;
  if (tl > capH) { const f = capH / tl; px = tx * f - JL[0]; py = ty * f - JL[1]; pz = tz * f - JL[2]; held = true; }
  JL[0] += px; JL[1] += py; JL[2] += pz;
  R._push(B, rbx, rby, rbz, px, py, pz, 1); R._push(A, rax, ray, raz, px, py, pz, -1);
  if (held) {   // what the wall could not stop is crush: the hole's centre moves after the rod (in A's own frame), so the rod sits c from it
    A.toWorld(la, _bP); rotV(A, SL.subarray(sOff, sOff + 3), _bS); _bP[0] += _bS[0]; _bP[1] += _bS[1]; _bP[2] += _bS[2]; B.toWorld(lr, _bQ);
    ex = _bQ[0] - _bP[0]; ey = _bQ[1] - _bP[1]; ez = _bQ[2] - _bP[2]; const s2 = ex * U[0] + ey * U[1] + ez * U[2]; ex -= s2 * U[0]; ey -= s2 * U[1]; ez -= s2 * U[2];
    const q2 = Math.sqrt(ex * ex + ey * ey + ez * ez); if (q2 > c) { const k = (q2 - c) / q2; _bL[0] = ex * k; _bL[1] = ey * k; _bL[2] = ez * k; unrotV(A, _bL, _bS); SL[sOff] += _bS[0]; SL[sOff + 1] += _bS[1]; SL[sOff + 2] += _bS[2]; } }
  return held;
}
/** THE BOLT'S WOOD SIDE in the rigid engine.
 *   boltRigid(R, rod, { d (m), hole (m, the clearance hole's diameter), axis: [x,y,z] (world, head -> nut), fu (MPa, the bolt's),
 *     boards: [{ body, wood, grain: [x,y,z] world, t (m along the shank), faces: [[x,y,z],[x,y,z]] (world: where the shank's line crosses
 *               its two faces) }] in order head -> nut (2 or 3),
 *     washers: [{ body, board (index into boards), area (m2, its footprint on that board less the hole), centre: [x,y,z] }] (2),
 *     proof (N, the bolt's tension limit, B's boltSteel / BOLTS), name })
 *   .modeNow, .planes (the planes' loads now), .caps (each hole's cap now, N), .how, .out, .when, .most (each board's biggest push, N),
 *   .washerMost (N each), .washerCap (N each), .Fax (N), .slip (mm, the most any board has slipped), .yieldAt { t, mode, F }   */
export function boltRigid(R, rod, o) {
  const dmm = o.d * 1000, n = o.boards.length;
  if (n < 2 || n > 3) throw new Error(`fasteners.boltRigid: ${n} boards on one bolt: EC5 (8.6) / (8.7) give one or two shear planes (2 or 3 boards); more is not on the shelf (a GAP)`);
  if (!(dmm <= BOLT_WOOD.dMax.mm + 1e-9)) throw new Error(`fasteners.boltRigid: a ${dmm} mm bolt: the embedment rule (8.32) is given up to ${BOLT_WOOD.dMax.mm} mm (a GAP)`);
  if (!(o.washerShear > 0)) throw new Error('fasteners.boltRigid: no limit for the washers on the shank (washerShear, N: the shank\'s shear 0.6 fub As): nothing is unlimited');
  if (!(o.hole > o.d)) throw new Error(`fasteners.boltRigid: the hole (${(o.hole * 1000).toFixed(2)} mm) must be bigger than the bolt (${dmm} mm): a bolt goes through a CLEARANCE hole (a tight hole is a peg)`);
  const nu = Math.hypot(...o.axis), U0 = o.axis.map(v => v / nu), c = (o.hole - o.d) / 2, My = 0.3 * o.fu * Math.pow(dmm, 2.6);
  const BB = o.boards.map((bd, i) => { const M = MATERIALS[bd.wood], BR = BREAK[bd.wood];
    if (!M || !M.density || !M.sg) throw new Error(`fasteners.boltRigid: board ${i} is "${bd.wood}": a bolt's wood side needs a wood with a density on the shelf (materials.mjs)`);
    const g = bd.grain, gn = Math.hypot(...g), along = Math.abs(g[0] * U0[0] + g[1] * U0[1] + g[2] * U0[2]) / gn;
    if (along > 0.5) throw new Error(`fasteners.boltRigid: the bolt runs along the grain of board ${i} (${bd.wood}): EC5 gives no bolt embedment into end grain (refused: a GAP)`);
    return { ...bd, rho: M.density, fc90: BR && BR.fc90, fc90src: BR && BR.fc90src, tmm: bd.t * 1000, lg: localDir(bd.body, g.map(v => v / gn)),
      la: bd.faces.map(p => locP(bd.body, p)), lr: bd.faces.map(p => locP(rod, p)) }; });
  const WW = (o.washers || []).map((ws, i) => { const bd = BB[ws.board]; if (!bd) throw new Error(`fasteners.boltRigid: washer ${i} names no board`);
    if (bd.fc90 == null) throw new Error(`fasteners.boltRigid: no sourced crushing across the grain (fc90) for "${bd.wood}" (breaking.mjs BREAK): the washer's bearing has no limit (a GAP)`);
    return { ...ws, boardName: bd.name, cap: BOLT_WOOD.washer.factor * bd.fc90 * ws.area, la: locP(ws.body, ws.centre), lr: locP(rod, ws.centre) }; });
  const washerBear = WW.length === 2 ? Math.min(...WW.map(q => q.cap)) : 0, Fax = Math.min(washerBear, o.proof ?? Infinity);
  const lu = locD(rod, U0), JL = BB.map(() => [new Float64Array(3), new Float64Array(3)]), JW = WW.map(() => new Float64Array(3));
  const fhAt = (bd, F) => { const fl = Math.hypot(F[0], F[1], F[2]); let ang = 0;   // no push yet: along the grain (OURS: the strong way; nothing is near a cap then)
    if (fl > 1e-9) { rotV(bd.body, bd.lg, _bU); ang = Math.acos(Math.min(1, Math.abs(F[0] * _bU[0] + F[1] * _bU[1] + F[2] * _bU[2]) / fl)); }
    return _ec5.fhDowel(bd.rho, dmm, bd.wood, ang); };
  // the caps (N) for each hole from the pushes each board felt last substep: Johansen per plane, then each board's share (see the top)
  const capsFrom = Fs => { const fh = BB.map((bd, i) => fhAt(bd, Fs[i])), caps = BB.map(() => 0), planes = [];
    if (n === 2) { const r = johansenTT({ f1: fh[0], f2: fh[1], t1: BB[0].tmm, t2: BB[1].tmm, d: dmm, My, Fax, rope: BOLT_WOOD.rope.share });
      caps[0] = r.mode === 'b' ? r.modes.a : r.F; caps[1] = r.mode === 'a' ? r.modes.b : r.F; planes.push({ between: [0, 1], F: r.F, mode: r.mode, modes: r.modes }); }
    else for (const side of [0, 2]) { const r = johansenDS({ f1: fh[side], f2: fh[1], t1: BB[side].tmm, t2: BB[1].tmm, d: dmm, My, Fax, rope: BOLT_WOOD.rope.share });
      caps[side] += r.mode === 'h' ? r.modes.g : r.F; caps[1] += r.mode === 'g' ? r.modes.h : r.F; planes.push({ between: [side, 1], F: r.F, mode: r.mode, modes: r.modes }); }
    return { caps, planes, fh }; };
  const Fz = () => BB.map(() => [0, 0, 0]);
  const j = { kind: 'bolt', name: o.name || 'bolt', washerShear: o.washerShear, a: rod, b: BB[0].body, rod, boards: BB, washers: WW, d: o.d, hole: o.hole, clearance: c, My, Fax, washerBear, proof: o.proof ?? null,
    stateInit: [...BB.flatMap(() => [0, 0, 0, 0, 0, 0]), 0, -1, 0],   // each board: two points' slip (3 each, in the board's frame); out; when; how (0 = wood, 1 = washer)
    lastF: Fz(), now: capsFrom(Fz()), most: BB.map(() => 0), washerNow: WW.map(() => 0), washerMost: WW.map(() => 0), yieldAt: null, heldNow: false, washerWhich: -1,
    get out() { return this.S ? this.S[this.off + 6 * n] > 0.5 : false; }, get when() { return this.S ? this.S[this.off + 6 * n + 1] : -1; },
    slipOf(i) { if (!this.S) return 0; const k = this.off + 6 * i, S = this.S; return Math.hypot((S[k] + S[k + 3]) / 2, (S[k + 1] + S[k + 4]) / 2, (S[k + 2] + S[k + 5]) / 2) * 1000; },
    get slip() { let m = 0; for (let i = 0; i < n; i++) m = Math.max(m, this.slipOf(i)); return m; },
    get modeNow() { return this.now.planes.map(p => p.mode).join('+'); }, get caps() { return this.now.caps; }, get planes() { return this.now.planes; },
    get how() { if (!this.out) return ''; if (this.S[this.off + 6 * n + 2] > 0.5) { const w = this.washers[this.washerWhich]; return `washer crushed into ${w ? w.boardName : 'its board'} (${this.washerMost[this.washerWhich].toFixed(0)} N > 3 fc90 x ${(w.area * 1e6).toFixed(1)} mm2 = ${w.cap.toFixed(0)} N, EC5 8.5.2(2))`; }
      const y = this.yieldAt || { mode: this.modeNow, F: 0 }, ms = y.mode.split('+'), i = this.slips.indexOf(Math.max(...this.slips));
      return `EC5 mode ${y.mode}: ${BOLT_MODE_WORDS[ms[0]]}${ms[1] && ms[1] !== ms[0] ? ' / ' + BOLT_MODE_WORDS[ms[1]] : ''}; ${this.boards[i].name} slipped ${this.slips[i].toFixed(1)} mm on the shank (out at ${LATERAL.slipOut.mm} mm)`; },
    slips: BB.map(() => 0),
    begin(R2) { this.S = rod.S; for (const p of JL) { p[0].fill(0); p[1].fill(0); } for (const w of JW) w.fill(0); this.now = capsFrom(this.lastF); this.heldNow = false; },
    solve(R2, h, t) { const S = this.S; rotV(rod, lu, _bU); const U = [_bU[0], _bU[1], _bU[2]];
      // OUT (round 2, Dec 5): 15 mm of slip is the READ (EN 26891 takes the joint's load at or before it); the wood does not vanish there.
      // Every hole keeps holding at its cap after it (the board crushes on): letting go at once freed a 0.3 kg board under a 0.86 mm
      // compressed load cell, it hit the platen and bounced into the crosshead (a 16-18 kN spike after the read, Dec 5 runs t2-t4)
      for (let i = 0; i < n; i++) { const bd = BB[i]; for (let k = 0; k < 2; k++) if (boltHoleHold(R2, S, bd.body, bd.la[k], rod, bd.lr[k], U, S, this.off + 6 * i + 3 * k, c, this.now.caps[i] / 2, JL[i][k], h)) this.heldNow = true; }
      // the washers on the shank, sideways in their own clearance holes: held up to the shank's own shear (they can hold no more than the bolt)
      for (let i = 0; i < WW.length; i++) { const ws = WW[i], z = this._z || (this._z = new Float64Array(3)); z.fill(0);   // (no slip: a washer at its cap means the bolt has sheared)
        boltHoleHold(R2, S, ws.body, ws.la, rod, ws.lr, U, z, 0, c, this.washerShear, JW[i], h); } },
    end(R2, h, t) { const S = this.S, ih2 = 1 / (h * h), gone = S[this.off + 6 * n] > 0.5;
      for (let i = 0; i < n; i++) { const a0 = JL[i][0], a1 = JL[i][1], F = this.lastF[i]; F[0] = -(a0[0] + a1[0]) * ih2; F[1] = -(a0[1] + a1[1]) * ih2; F[2] = -(a0[2] + a1[2]) * ih2;   // the push ON the board (the rod's on it)
        const fl = Math.hypot(F[0], F[1], F[2]); if (!gone && fl > this.most[i]) this.most[i] = fl; this.slips[i] = this.slipOf(i); }
      if (gone) return;
      if (this.heldNow && !this.yieldAt) this.yieldAt = { t, mode: this.modeNow, F: Math.max(...this.most), planes: this.now.planes.map(p => ({ ...p })) };
      if (this.slip >= LATERAL.slipOut.mm) { S[this.off + 6 * n] = 1; S[this.off + 6 * n + 1] = t; return; }
      // the washers' bearing on the wood: the real contact force between each washer and its board, this substep
      for (let i = 0; i < WW.length; i++) { const ws = WW[i], bb = BB[ws.board].body; let ln = 0;
        for (let q = 0; q < R2.nc; q++) { const cc = R2.contacts[q]; if ((cc.a === ws.body && cc.b === bb) || (cc.a === bb && cc.b === ws.body)) ln += cc.ln; }
        const F = ln * ih2; this.washerNow[i] = F; if (F > this.washerMost[i]) { this.washerMost[i] = F; (this.washerMostAt || (this.washerMostAt = WW.map(() => -1)))[i] = t; }
        if (F > ws.cap) { S[this.off + 6 * n] = 1; S[this.off + 6 * n + 1] = t; S[this.off + 6 * n + 2] = 1; this.washerWhich = i; return; } } },
  };
  return R.joint(j);
}
const _rho = w => { const M = MATERIALS[w]; if (!M || !M.density) throw new Error('fasteners: no density for "' + w + '"'); return M.density; };

export const NAIL_SLIP = {
  slipAt: { mm: 0.381, is: 'SOURCED', src: 'Wood Handbook FPL-GTR-190 (2010) p 8-6: test loads at joint slips of 0.38 mm (0.015 in.)' },
  zeta: { share: 0.07, is: 'GUESS', src: 'damping ratio of a nailed joint row (viscous, per nail, on the pair\'s reduced mass). A web search summary (Dec 5 2026) of an open review on CORE (core.ac.uk 236631901, not readable from this seat: 403) reports Polensek\'s free-vibration tests on nailed wood-joint floors at about 7% to 11% damping, and that joint slip, not the wood, gives most of it; 0.07 = the low end. NOT read in the source: GUESS until someone reads Polensek (Wood Science, 1970s) or another open test' },
  softwood: [[0.29, 0.42, 50.04], [0.43, 0.47, 62.55], [0.48, 0.52, 76.45]],
  hardwood: [[0.33, 0.47, 50.04], [0.48, 0.56, 69.50], [0.57, 0.74, 94.52]],
  is: 'SOURCED', src: 'USDA Wood Handbook FPL-GTR-190 (2010) ch. 8 eq (8-2) p = K D^1.5 and table 8-4 (nails, metric K, N with D in mm), read in the PDF (research.fs.usda.gov treesearch 37424) Dec 5 2026; public domain',
};
/** the slip stiffness (N/mm) of one bright common wire nail, D mm, in the side grain of wood `wood` (sg from materials.mjs). -> { k, K, label } */
export function nailSlipK(wood, D, endGrain = false) {
  const M = MATERIALS[wood]; if (!M || !(M.sg > 0)) throw new Error('fasteners.nailSlipK: no specific gravity for "' + wood + '"');
  const hard = LATERAL.hardwood.has(wood), rows = hard ? NAIL_SLIP.hardwood : NAIL_SLIP.softwood, g = Math.round(M.sg * 100) / 100, row = rows.find(r => g >= r[0] - 1e-9 && g <= r[1] + 1e-9);
  if (!row) throw new Error(`fasteners.nailSlipK: ${wood} (sg ${M.sg}, ${hard ? 'hardwood' : 'softwood'}) is outside the Wood Handbook table 8-4 ranges (${rows.map(r => r[0] + '-' + r[1]).join(', ')}): no sourced slip stiffness (refused, not stretched)`);
  const k = row[2] * Math.pow(D, 1.5) / NAIL_SLIP.slipAt.mm;
  return { k, K: row[2], label: `Wood Handbook (8-2) table 8-4 ${hard ? 'hardwood' : 'softwood'} sg ${row[0]}-${row[1]}: K ${row[2]} x D^1.5 at 0.381 mm slip (SOURCED, public domain); k = p / slip (OURS: the secant)` + (endGrain ? '; END grain: the same row, the Handbook p 8-8 "Grain Direction Effects": the average proportional limit loads appear to be about the same for end- and side-grain nailing (limited softwood data; individual results more erratic)' : '') };
}
/** a round smooth nail, timber to timber: d mm, t1 head-side thickness mm, t2 point-side penetration mm, Fax its withdrawal grip N. -> N */
export function nailLateral({ woodA, woodB, d, t1, t2, Fax, endGrain = false }) {
  const f1 = _ec5.fhNail(_rho(woodA), d), f2 = _ec5.fhNail(_rho(woodB), d), My = _ec5.My(d);

  const pen = Math.max(0, Math.min(1, t2 / (4 * d) - 2)), FaxRope = Fax * pen;
  const r = johansenTT({ f1, f2, t1, t2, d, My, Fax: FaxRope, rope: 0.15 });
  return { ...r, F: r.F * (endGrain ? 1 / 3 : 1), f1, f2, My, endGrain, ropeShare: pen, label: 'EC5 8.2.2 (8.6) Johansen with (8.14) My, (8.15) fh, rope 15% (round nails)' + (pen < 1 ? ', rope Fax x ' + pen.toFixed(3) + ' (point ' + (t2 / d).toFixed(2) + ' d in: smooth nails need 8 d, full at 12 d, EC5 8.3.2 RECALLED)' : '') + (endGrain ? '; x 1/3 end grain (8.3.1.2(4))' : '') + '; rho = mean density (OURS)' };
}
/** one wood screw through a steel hinge leaf ts mm into wood (penetration t1 mm past the leaf): its lateral yield load, N */
export function screwLateralSteel({ wood, screw = '#8 wood screw', d, t1, ts, Fax }) {
  const root = LATERAL.screwRoot[screw]; if (!root) throw new Error('fasteners.screwLateralSteel: no sourced root diameter for "' + screw + '" (LATERAL.screwRoot)');
  const def = 1.1 * root.mm, fh = _ec5.fhNail(_rho(wood), def), My = _ec5.My(def);
  const r = johansenST({ fh, t1, d: def, ts, My, Fax, rope: 1 });
  return { ...r, def, fh, My, label: 'EC5 8.2.3 (8.9)/(8.10) steel-to-timber, d_ef = 1.1 x root (8.7.1(3)), nail rules (8.7.1(5)): (8.14) My, (8.15) fh, rope 100% (screws); rho = mean density (OURS)' };
}
/** a WOODEN dowel (peg) of wood `peg`, diameter d mm, t1 / t2 mm into two pieces of woodA / woodB: its lateral (snap) load, N. EC5 covers
 *  METAL dowels only (8.2 title): here the same yield theory with the peg's own bending strength, My = MOR x pi d^3 / 32 (MOR is defined by
 *  that elastic formula at break), embedment by (8.32) at 90 deg to the grain (the weakest way, OURS), no rope effect (dowels 0%). */
export const PEG_MOR = { 'oak': { MPa: 98.6, is: 'SOURCED', src: 'USDA Wood Handbook FPL-GTR-190 table 5-3b, northern red oak 12%: modulus of rupture 14,300 lbf/in2 = 98.6 MPa (read Dec 2 2026 in the chapter as reproduced by CED Engineering S04-019)' },
  'pine': { MPa: 88.3, is: 'SOURCED', src: 'USDA Wood Handbook FPL-GTR-190 table 5-3b, loblolly pine 12%: modulus of rupture 12,800 lbf/in2 = 88.3 MPa (read Dec 2 2026, CED Engineering S04-019)' } };
export function pegLateral({ peg, woodA, woodB, d, t1, t2 }) {
  if (!(d <= PEG_SOCKET.dMax.mm + 1e-9)) throw new Error(`fasteners.pegLateral: a ${d.toFixed(1)} mm dowel: EC5 (8.32) embedment is for diameters up to ${PEG_SOCKET.dMax.mm} mm (PEG_SOCKET.dMax): no sourced sideways limit, refused (a GAP)`);   // round 2, Dec 3 (the checker's 40 mm pads)
  const mor = PEG_MOR[peg]; if (!mor) throw new Error('fasteners.pegLateral: no sourced MOR for a "' + peg + '" peg (PEG_MOR)');
  const My = mor.MPa * Math.PI * d ** 3 / 32, f1 = _ec5.fhDowel(_rho(woodA), d, woodA), f2 = _ec5.fhDowel(_rho(woodB), d, woodB);
  const r = johansenTT({ f1, f2, t1, t2, d, My, rope: 0 });
  return { ...r, f1, f2, My, label: 'Johansen (EC5 8.6 form) for a WOOD dowel: My = MOR x pi d^3/32 (PEG_MOR), fh (8.32)/(8.31) at 90 deg, no rope; method extrapolated from metal dowels (OURS)' };
}

export const PEG_SOCKET = {
  dMax: { mm: 30, is: 'RECALLED', src: 'EN 1995-1-1:2004 8.5.1.1(2): (8.31)/(8.32) are given "for bolts up to 30 mm diameter" (and apply to dowels by 8.6(1)); the clause the shelf\'s (8.32) comes from, read Dec 2 by the recipe-library team; the 30 mm wording not re-read Dec 3 (two web searches did not show it): RECALLED' },
  method: 'Johansen rigid-peg equilibrium with plastic embedment (OURS derivation; reduces to EC5 (8.9a) 0.4 fh t d at a mouth load) + the peg\'s own bending at My = MOR pi d^3/32',
  mean: 'fh from EC5 (8.32)/(8.31) fed the MEAN density (materials.mjs, 12%), MOR the Wood Handbook average: a mean estimate, no partial or calibration factors (OURS)',
};
/** a peg of wood `peg`, d mm across, t mm deep in a blind hole in wood `hole`, the piece's grain along local axis gLocal (a unit vector in
 *  the piece's frame) and the hole along hLocal. -> { Fp0, Fp90, Mp0, Mp90, My, fhPeg, check(P1, P2, gWorld) } (N, N m; P1 / P2 = the wall's
 *  push on the peg at the mouth / at the bottom, N, world; gWorld = the piece's grain now). check -> { use, mode, F, Mc, Mmouth, fhF, fhM } */
export function pegSocket({ hole, peg, d, t, gLocal, hLocal }) {
  if (!(d <= PEG_SOCKET.dMax.mm + 1e-9)) throw new Error(`fasteners.pegSocket: a ${d.toFixed(1)} mm peg in a hole (on its own, or one of two holes in pieces that do not meet): the embedment rule (EC5 (8.32)) is for diameters up to ${PEG_SOCKET.dMax.mm} mm (PEG_SOCKET.dMax): no sourced sideways limit, so it is refused (a GAP, not a pass)`);
  const along = Math.abs(gLocal[0] * hLocal[0] + gLocal[1] * hLocal[1] + gLocal[2] * hLocal[2]);
  if (along > 0.5) throw new Error(`fasteners.pegSocket: the hole in "${hole}" runs along its grain (end grain): EC5 gives no dowel embedment into end grain, so a one-hole peg there has no sourced sideways limit (refused: a GAP)`);
  const mor = PEG_MOR[peg]; if (!mor) throw new Error('fasteners.pegSocket: no sourced MOR for a "' + peg + '" peg (PEG_MOR)');
  const rh = _rho(hole), rp = _rho(peg), fh = a => _ec5.fhDowel(rh, d, hole, a), fhPeg = _ec5.fhDowel(rp, d, peg, Math.PI / 2);
  const My = mor.MPa * Math.PI * d ** 3 / 32 / 1000;   // N m
  const dm = d / 1000, tm = t / 1000, G = [0, 0, 0];
  const fhAt = (v, g) => { const n = Math.hypot(v[0], v[1], v[2]); if (n < 1e-12) return Math.min(fh(Math.PI / 2), fhPeg) * 1e6;
    const c = Math.abs(v[0] * g[0] + v[1] * g[1] + v[2] * g[2]) / n; return Math.min(fh(Math.acos(Math.min(1, c))), fhPeg) * 1e6; };   // Pa
  const S = { Fp0: Math.min(fh(0), fhPeg) * d * t, Fp90: Math.min(fh(Math.PI / 2), fhPeg) * d * t, fh0: fh(0), fh90: fh(Math.PI / 2), fhPeg, My, d, t,
    Mp90: Math.min(fh(Math.PI / 2), fhPeg) * d * t * t / 4 / 1000, label: PEG_SOCKET.method + '; ' + PEG_SOCKET.mean,
    check(P1, P2, g) {
      const F = [P1[0] + P2[0], P1[1] + P2[1], P1[2] + P2[2]], D = [P1[0] - P2[0], P1[1] - P2[1], P1[2] - P2[2]];
      const Fm = Math.hypot(F[0], F[1], F[2]), Mc = tm / 2 * Math.hypot(D[0], D[1], D[2]), Mm = tm * Math.hypot(P2[0], P2[1], P2[2]);
      const fhF = fhAt(F, g), fhM = fhAt(D, g), Fp = fhF * dm * tm, Mp = fhM * dm * tm * tm / 4;
      const emb = (Fm / Fp) ** 2 + Mc / Mp, bend = (Mm + Fm * Fm / (2 * fhF * dm)) / My;
      const use = Math.max(emb, bend), mode = emb >= bend ? `socket crushed (the hole wall gave: embedment, ${Fm.toFixed(1)} N + ${Mc.toFixed(2)} N m about the hole's middle)` : `peg snapped at the mouth (bending past My ${My.toFixed(2)} N m)`;
      return { use, emb, bend, mode, F: Fm, Mc, Mmouth: Mm, fhF: fhF / 1e6, fhM: fhM / 1e6 }; } };
  return S;
}

export function pegSpan({ peg, d }) {
  const mor = PEG_MOR[peg]; if (!mor) throw new Error('fasteners.pegSpan: no sourced MOR for a "' + peg + '" dowel (PEG_MOR)');
  const My = mor.MPa * Math.PI * d ** 3 / 32 / 1000, P = new Float64Array(3);
  return { My, label: 'span on pinned ends, M = |R| s (1 - s) L at the load line found from the walls\' moments; My = MOR pi d^3/32 (PEG_MOR ' + mor.is + ', Wood Handbook average); pinned ends OURS (safe side)',
    check(jA, jB, h) { const ih2 = 1 / (h * h), peg = jA.peg, F = [0, 0, 0], MA = [0, 0, 0];
      peg.toWorld(jA.lbs[0], P); const A = [P[0], P[1], P[2]]; peg.toWorld(jB.lbs[0], P); const B = [P[0], P[1], P[2]];
      for (const j of [jA, jB]) for (let ip = 0; ip < 2; ip++) { peg.toWorld(j.lbs[ip], P); const f = [j.JQ[3 * ip] * ih2, j.JQ[3 * ip + 1] * ih2, j.JQ[3 * ip + 2] * ih2], r = [P[0] - A[0], P[1] - A[1], P[2] - A[2]];
        F[0] += f[0]; F[1] += f[1]; F[2] += f[2]; MA[0] += r[1] * f[2] - r[2] * f[1]; MA[1] += r[2] * f[0] - r[0] * f[2]; MA[2] += r[0] * f[1] - r[1] * f[0]; }
      const D = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], L = Math.hypot(D[0], D[1], D[2]), e = D.map(v => v / L);
      const fa = F[0] * e[0] + F[1] * e[1] + F[2] * e[2], Fp = [F[0] - fa * e[0], F[1] - fa * e[1], F[2] - fa * e[2]], R = Math.hypot(Fp[0], Fp[1], Fp[2]);
      if (R < 1e-9 || L < 1e-9) return { M: 0, R: 0, s: 0.5, L };
      const g = [L * (e[1] * Fp[2] - e[2] * Fp[1]), L * (e[2] * Fp[0] - e[0] * Fp[2]), L * (e[0] * Fp[1] - e[1] * Fp[0])], gg = g[0] * g[0] + g[1] * g[1] + g[2] * g[2];
      const s = Math.min(1, Math.max(0, (MA[0] * g[0] + MA[1] * g[1] + MA[2] * g[2]) / gg));
      return { M: R * s * (1 - s) * L, R, s, L }; } };
}
/** a hinge pin in shear: n shear planes x 0.6 fu x pi r^2 (EN 1993-1-8 table 3.4: shear resistance per plane alpha_v f_ub A, alpha_v 0.6; no gamma) */
export function pinShear({ d, planes = 2, fu }) { return planes * 0.6 * fu * Math.PI * d * d / 4; }

import { BOLTS } from './benchcheck.mjs';   // shelf-gaps team's ISO 898-1 8.8 rows (Fp, As, d0, fub); used only inside functions (no import-time cycle with benchcheck -> fasteners)
export const BOLT_STEEL = {
  // ISO 4014 hex head bolt (partly threaded): b = thread length from the tip for l <= 125 mm (bLong for 125 < l <= 200; over 200: bOver),
  // s = width across flats nom (min), k = head height nom (min). ISO 4032 style 1 hex nut, product grade A: m = nut height max (min), s (min).
  rows: {
    M5:  { b: 16, bLong: 22, bOver: 35, s: 8,  sMin: 7.64,  k: 3.5, kMin: 3.26, m: 4.7,  mMin: 4.40, nutS: 8,  nutSMin: 7.78 },
    M6:  { b: 18, bLong: 24, bOver: 37, s: 10, sMin: 9.64,  k: 4,   kMin: 3.76, m: 5.2,  mMin: 4.90, nutS: 10, nutSMin: 9.78 },
    M8:  { b: 22, bLong: 28, bOver: 41, s: 13, sMin: 12.57, k: 5.3, kMin: 5.06, m: 6.8,  mMin: 6.44, nutS: 13, nutSMin: 12.73 },
    M10: { b: 26, bLong: 32, bOver: 45, s: 16, sMin: 15.57, k: 6.4, kMin: 6.11, m: 8.4,  mMin: 8.04, nutS: 16, nutSMin: 15.73 },
    M12: { b: 30, bLong: 36, bOver: 49, s: 18, sMin: 17.57, k: 7.5, kMin: 7.21, m: 10.8, mMin: 10.37, nutS: 18, nutSMin: 17.73 } },
  head: { is: 'SOURCED', src: 'ISO 4014 table 1 (preferred threads: b ref for l <= 125 / 125-200 / > 200, k nom and min, s nom and min), as reproduced in Westfield Fasteners\' product specification "ISO 4014 - Hex Head Bolts" (westfieldfasteners.co.uk/Standards/ScrewBolt-HexHd4014-M-THRpart.pdf, read Dec 4 2026; free to read, no open licence stated: the numbers are the standard\'s table)' },
  nut: { is: 'SOURCED', src: 'ISO 4032:2023 table 1 (nuts M5 to M16, product grade A: m max / min, s nom / min) and table 3 (style 1 property classes 5, 6, 8, 10, 12 for M5..M16, mechanical properties per ISO 898-2), read Dec 4 2026 in the ISO preview copy (cdn.standards.iteh.ai sample, "© ISO 2023 - All rights reserved": free to read, not openly licensed)' },
  nutClass: { is: 'RECALLED', src: 'ISO 898-2: a nut of property class 8 mated with a class 8.8 bolt is made so the bolt fails before the nut\'s thread strips (as remembered; ISO 898-2 not read)' },
  ultimate: { is: 'SOURCED', src: 'ISO 898-1:2013 table 3, Rm nom 800 MPa for 8.8 (shelf benchcheck.mjs BOLTS.fub): ultimate tensile load As x Rm' },
  My: { is: 'RECALLED', src: 'EN 1995-1-1 (8.30) bolts: My,Rk = 0.3 fu,k d^2.6 (N mm), the same form as the shelf\'s (8.14); fu = Rm 800 MPa' },
  stack: { mm: 0.5, is: 'OURS', src: 'the studio\'s touch give (recipe.mjs SINK_OK_MM): the clamp\'s parts must touch along the axis within it' },
  grades: ['8.8'],
};
/** the steel of one bolt: the shank `rod`, its `head`, its `nut`, its `washers` (bodies) with their recipe specs (spec.at, spec.size in m,
 *  spec.material, spec.rodAxis) and the members it clamps (`members`: specs of the parts in `between`, head side first). `axis`: the
 *  direction from the head to the nut ([0,0,1] ...). `size` 'M8', `grade` '8.8'. Refuses what is not a bolt (see above).
 *  -> { Fp, As, d, d0, fub, Fu, My, thread_mm, clamp_mm, len_mm, headWeld, nutWeld, state(), labels, constraint } (N, mm, N mm) */
export function boltSteel(R, { rod, head, nut, washers = [], specs, members = [], axis, size, grade = '8.8', name = 'bolt', give = 5e-4 }) {
  const W = (s) => `fasteners.boltSteel (${name}): ${s}`;
  if (!nut) throw new Error(W('a bolt needs its NUT (a part named in "nut"): with no nut nothing holds it along its axis (a bolt that holds with no nut is a peg)'));
  if (!head) throw new Error(W('a bolt needs its HEAD (a part named in "head")'));
  if (!BOLT_STEEL.grades.includes(String(grade))) throw new Error(W(`property class "${grade}": the shelf has proof loads for class 8.8 only (benchcheck.mjs BOLTS, ${BOLTS.src}): a GAP, not a guess`));
  const row = BOLT_STEEL.rows[size], B = BOLTS.sizes[size];
  if (!row || !B) throw new Error(W(`size "${size}": a free bolt is on the shelf for ${Object.keys(BOLT_STEEL.rows).filter(k => BOLTS.sizes[k]).join(', ')} (ISO 898-1 table 5 AND ISO 4032 table 1 both read)`));
  const isSteelM = m => m === 'steel' || /^steel\b/.test(m || '');
  for (const [k, s] of [['rod', specs.rod], ['head', specs.head], ['nut', specs.nut], ...specs.washers.map((s, i) => ['washer ' + (i + 1), s])]) if (!isSteelM(s.material)) throw new Error(W(`the ${k} "${s.name}" is ${s.material}: a bolt, its nut and its washers are steel`));
  const ia = axis.findIndex(v => Math.abs(v) > 0.5), sg = axis[ia], o2 = [0, 1, 2].filter(k => k !== ia), rs = specs.rod;
  if (!rs.rodAxis || rs.rodAxis.findIndex(v => v !== 0) !== ia) throw new Error(W(`the shank "${rs.name}" must be a part of shape "rod" along the bolt's axis`));
  const d = rs.size[o2[0]] * 1000; if (Math.abs(d - B.d) > 0.01) throw new Error(W(`the shank is ${d.toFixed(2)} mm across: an ${size} is ${B.d} mm (ISO 898-1 / ISO 4014)`));
  const tol = 1e-6, lo = s => s.at[ia] - s.size[ia] / 2, hi = s => s.at[ia] + s.size[ia] / 2;
  const near = s => sg > 0 ? lo(s) : -hi(s), far = s => sg > 0 ? hi(s) : -lo(s);   // positions measured along the axis, head -> nut
  const onAxis = (s, what, minAcross) => { for (const k of o2) { if (Math.abs(s.at[k] - rs.at[k]) > tol) throw new Error(W(`the ${what} "${s.name}" is not centred on the shank (off by ${(Math.abs(s.at[k] - rs.at[k]) * 1000).toFixed(2)} mm along ${'xyz'[k]})`));
      if (s.size[k] * 1000 < minAcross - 1e-6) throw new Error(W(`the ${what} "${s.name}" is ${(s.size[k] * 1000).toFixed(2)} mm across along ${'xyz'[k]}: less than ${minAcross} mm (${what === 'head' ? 'ISO 4014 s min' : what === 'nut' ? 'ISO 4032 s min' : 'the nut / head it sits under'})`)); } };
  onAxis(specs.head, 'head', row.sMin); onAxis(specs.nut, 'nut', row.nutSMin); specs.washers.forEach(s => onAxis(s, 'washer', Math.max(row.sMin, row.nutSMin)));
  const kH = specs.head.size[ia] * 1000, mN = specs.nut.size[ia] * 1000;
  if (kH < row.kMin - 1e-6) throw new Error(W(`the head is ${kH.toFixed(2)} mm high: ISO 4014 k min for ${size} is ${row.kMin} mm`));
  if (mN < row.mMin - 1e-6) throw new Error(W(`the nut is ${mN.toFixed(2)} mm high: ISO 4032 m min for ${size} is ${row.mMin} mm (a thinner nut is a jam nut: it can strip before the bolt's proof load)`));
  // the shank: under the head to the tip (l), threaded b from the tip (ISO 4014 b by l)
  const g0 = BOLT_STEEL.stack.mm / 1000, lenM = rs.size[ia], tip = far(rs), root = near(rs), l = lenM * 1000;
  if (Math.abs(far(specs.head) - root) > g0) throw new Error(W(`the head does not sit on the shank's end (the head's face is ${((root - far(specs.head)) * 1000).toFixed(2)} mm from it): head and shank are one forged piece`));
  const b = Math.min(l, l <= 125 ? row.b : l <= 200 ? row.bLong : row.bOver), thread0 = tip - b / 1000;
  if (far(specs.nut) > tip + tol) throw new Error(W(`the nut runs ${((far(specs.nut) - tip) * 1000).toFixed(2)} mm off the shank's tip: the thread must go right through it`));
  if (near(specs.nut) < thread0 - tol) throw new Error(W(`the nut starts ${((thread0 - near(specs.nut)) * 1000).toFixed(2)} mm before the thread does (an ${size} x ${l.toFixed(0)} has b = ${b} mm of thread from its tip, ISO 4014): a nut on the plain shank holds nothing`));
  // THE CLAMP: head, washers, members, nut stacked along the axis, each touching the next (members side by side at one span are one layer)
  const items = [specs.head, ...specs.washers, ...members, specs.nut].map(s => ({ s, a: near(s), z: far(s) }));
  items.sort((p, q) => p.a - q.a || p.z - q.z); const layers = [];
  for (const it of items) { const L = layers[layers.length - 1]; if (L && Math.abs(L.a - it.a) < tol && Math.abs(L.z - it.z) < tol) L.names.push(it.s.name); else layers.push({ a: it.a, z: it.z, names: [it.s.name] }); }
  for (let i = 1; i < layers.length; i++) { const gap = layers[i].a - layers[i - 1].z;
    if (Math.abs(gap) > g0) throw new Error(W(`${gap > 0 ? 'AIR' : 'OVERLAP'} IN THE CLAMP: ${layers[i - 1].names.join(' + ')} and ${layers[i].names.join(' + ')} are ${(Math.abs(gap) * 1000).toFixed(2)} mm ${gap > 0 ? 'apart' : 'into each other'} along the axis (head, washers, members, nut must touch in a stack, within ${BOLT_STEEL.stack.mm} mm)`)); }
  if (layers[0].names[0] !== specs.head.name || !layers[layers.length - 1].names.includes(specs.nut.name)) throw new Error(W('the stack must run head -> ... -> nut along "axis" (axis points from the head to the nut)'));
  const clamp = near(specs.nut) - far(specs.head);   // m, bearing face to bearing face
  if (!(clamp > 0)) throw new Error(W('nothing between the head and the nut'));
  // the numbers (N, mm): shelf rows only
  const As = B.As, fub = BOLTS.fub, Fp = B.Fp, Fu = As * fub, Fv = 0.6 * fub * As, My = 0.3 * fub * Math.pow(B.d, 2.6), E = MATERIALS.steel.E;
  const side = Math.sqrt(As) / 1000, e1 = [0, 0, 0]; e1[o2[0]] = 1;
  const pt = (s) => { const p = rs.at.slice(); p[ia] = sg > 0 ? s : -s; return p; };
  const ev = { proof: null, headTorn: null, threadTorn: null, most: 0, mostAt: -1, shear: 0, bend: 0 };
  const proofWhy = F => `${name} past its PROOF LOAD: ${F.toFixed(0)} N of tension > Fp ${Fp} N (ISO 898-1:2013 table 5, ${size} class ${grade}): stretched for good, spent`;
  // NOTE the weld's own tension / shear limits are off (ft, fs Infinity): every limit is this check, read from the force the bodies made
  const steelCheck = (where, tensionLimit, tensionWhy) => (wd, t) => { const Fn = wd.force[0], Ft = Math.hypot(wd.force[1], wd.force[2]), M = Math.hypot(wd.moment[1], wd.moment[2]) * 1000;
    if (where === 'nut') { if (Fn > ev.most) { ev.most = Fn; ev.mostAt = t; } if (Ft > ev.shear) ev.shear = Ft; if (M > ev.bend) ev.bend = M; }
    // THE PROOF LOAD IS AN EVENT, NOT A BREAK (r7, Dec 5): ISO 898-1's proof test HOLDS the bolt at Fp (it must not stretch for good); past
    // it the bolt is spent but still holds. Recorded once in R.breaks (tag 'bolt', event: true) so the run reads it; the weld stays on.
    if (where === 'nut' && Fn > Fp && !ev.proof) { const why = proofWhy(Fn); ev.proof = { t, F: Fn, why }; R.breaks.push({ t, name: wd.name, tag: 'bolt', why, event: true, sigma: Fn / wd.A, tau: 0, Fn, M1: 0, M2: 0 }); }
    if (Fn > tensionLimit) { const why = tensionWhy(Fn); if (where === 'nut') ev.threadTorn = { t, F: Fn, why }; else ev.headTorn = { t, F: Fn, why }; return why; }
    if (Ft > Fv) return `${name} SHEARED at the ${where} (${Ft.toFixed(0)} N across > 0.6 fub As = ${Fv.toFixed(0)} N, EN 1993-1-8 table 3.4)`;
    if (M > My) return `${name} BENT at the ${where} (${(M / 1000).toFixed(2)} N m > My = 0.3 fu d^2.6 = ${(My / 1000).toFixed(2)} N m, EN 1995-1-1 (8.30))`;
    return null; };
  const headWeld = R.weld(rod, head, { at: pt(root), normal: axis.map(v => -v), e1, face: [side, side], E, G: E / 2.6, L: kH / 1000, ft: Infinity, fs: Infinity, shearPeak: 1, name: name + ' head (forged on)', tag: 'bolt',
    check: steelCheck('head', Fu, F => `${name} TORE at the head (${F.toFixed(0)} N > As Rm = ${Fu.toFixed(0)} N, ISO 898-1 table 3)`) });
  const nutWeld = R.weld(rod, nut, { at: pt(near(specs.nut)), normal: axis.slice(), e1, face: [side, side], E, G: E / 2.6, L: clamp, ft: Infinity, fs: Infinity, shearPeak: 1, name: name + ' nut (on the thread)', tag: 'bolt',
    check: steelCheck('nut', Fu, F => `${name} TORE in the thread (${F.toFixed(0)} N > As Rm = ${Fu.toFixed(0)} N, ISO 898-1 table 3)`) });
  for (const w of washers) R.apartPair(rod, w);   // the shank passes through the washer's hole
  // the shank is INSIDE the nut (its box overlaps the nut's): when the thread lets go they must not touch as boxes, or the contact fires the
  // overlap apart (sweep r4, Dec 5: 16 J to 310 J of free energy at the break, the ledger caught it). Torn in the thread, the nut comes off the end.
  R.apartPair(rod, nut);
  const labels = { proof: 'SOURCED: Fp ' + Fp + ' N = ' + BOLTS.src, As: 'SOURCED: As ' + As + ' mm2 (same table)', ultimate: BOLT_STEEL.ultimate.src, shear: 'SOURCED: 0.6 fub As (' + BOLTS.ec3 + ')', My: BOLT_STEEL.My.is + ': ' + BOLT_STEEL.My.src,
    head: BOLT_STEEL.head.src, nut: BOLT_STEEL.nut.src, nutClass: BOLT_STEEL.nutClass.is + ': ' + BOLT_STEEL.nutClass.src, stretch: 'axial stiffness E As / clamp length (OURS: As over the whole clamp; the plain shank is stiffer)', d0: BOLTS.d0src };
  const out = { Fp, As, d: B.d, d0: B.d0, fub, Fu, Fv, My, thread_mm: b, clamp_mm: clamp * 1000, len_mm: l, headWeld, nutWeld, labels, ev,
    state() { return { tension_N: +nutWeld.force[0].toFixed(1), mostTension_N: +ev.most.toFixed(1), mostTensionAt_s: +ev.mostAt.toFixed(4), proof: !!ev.proof, proofAt_s: ev.proof ? +ev.proof.t.toFixed(4) : null, proof_N: ev.proof ? +ev.proof.F.toFixed(1) : null,
      mostShear_N: +ev.shear.toFixed(1), mostBend_Nm: +(ev.bend / 1000).toFixed(3), headTorn: !!ev.headTorn, out: !!(nutWeld.broken || headWeld.broken), how: nutWeld.broken ? (ev.threadTorn ? ev.threadTorn.why : 'gone at the nut') : headWeld.broken ? 'gone at the head' : ev.proof ? ev.proof.why : null }; },
    get proofAt() { return ev.proof ? ev.proof.t : -1; } };
  out.constraint = { kind: 'bolt steel (head forged on: a weld that tears past As Rm; nut on the thread: a weld whose own check marks the PROOF LOAD Fp as the event (it holds on) and tears past As Rm; both shear past 0.6 fub As and bend past My; stretch stiffness E As / clamp; washers: free steel parts the shank passes through. NOT modelled: the stretch from Fp to As Rm, preload, the helix)',
    size, grade: String(grade), d_mm: B.d, As_mm2: As, proof_N: Fp, ultimate_N: +Fu.toFixed(0), shear_N: +Fv.toFixed(0), My_Nm: +(My / 1000).toFixed(3), thread_mm: b, len_mm: +l.toFixed(2), clamp_mm: +(clamp * 1000).toFixed(2),
    head_mm: { across: +(specs.head.size[o2[0]] * 1000).toFixed(2), k: +kH.toFixed(2) }, nut_mm: { across: +(specs.nut.size[o2[0]] * 1000).toFixed(2), m: +mN.toFixed(2) }, stack: layers.map(L => L.names.join(' + ')), labels };
  return out;
}

export function latchRigid(R, gate, bar, post, o) {
  const K = o.keeper, cap = o.caps, lv = o.levers, mu = o.mu;
  const lpG = locP(gate, o.pivot), lpB = locP(bar, o.pivot), lgG = locP(gate, o.guide), lgB = locP(bar, o.guide), lcB = locP(bar, o.catch), ltG = locP(gate, o.guideTop), ltB = locP(bar, o.guideTop);   // guideTop: the bar's top edge in the staple (it stops the bar rolling about the pivot-guide line)
  const nOutL = locD(gate, o.out), upW = o.up || [0, 1, 0];
  const upIn = [0, 1, 2].map(k => upW[k] - (upW[0] * o.out[0] + upW[1] * o.out[1] + upW[2] * o.out[2]) * o.out[k]), ul = Math.hypot(...upIn), uL = locD(gate, upIn.map(v => v / ul));
  // the keeper's frame (the post is a bench: it never moves): s = away from the post (the way the gate OPENS), y = up, w = across
  const sH = o.closes.map(v => -v), yH = upW, wH = [yH[1] * sH[2] - yH[2] * sH[1], yH[2] * sH[0] - yH[0] * sH[2], yH[0] * sH[1] - yH[1] * sH[0]], C0 = o.catch.slice();
  const ramp = Math.hypot(K.run, K.rise), rN = [K.rise / ramp, K.run / ramp];   // the ramp's outward normal (s, y)
  const NS = 8;   // state: out (0/1), when, how (1 keeper pulled off, 2 keeper across, 3 keeper pushed in, 4 bar bent, 5 pivot, 6 guide), latchedAt, touchedAt, crestAt, sliding (0/1), maxLift (m)
  const P = new Float64Array(3), Q = new Float64Array(3), V3 = new Float64Array(3), N1 = new Float64Array(3), U1 = new Float64Array(3);
  const HOW = ['', 'the keeper pulled off the post (its screws withdrew)', 'the keeper pushed off across its screws', 'the keeper crushed into the post', 'the bar BENT out of the notch (its plastic moment)', 'the pivot screw let go', 'the guide staple let go', 'the bar crushed the gate\'s face at the guide'];
  const kp = s => [C0[0] + sH[0] * s[0] + yH[0] * s[1], C0[1] + sH[1] * s[0] + yH[1] * s[1], C0[2] + sH[2] * s[0] + yH[2] * s[1]];
  const sy = (p) => { const d = [p[0] - C0[0], p[1] - C0[1], p[2] - C0[2]]; return [d[0] * sH[0] + d[1] * sH[1] + d[2] * sH[2], d[0] * yH[0] + d[1] * yH[1] + d[2] * yH[2], d[0] * wH[0] + d[1] * wH[1] + d[2] * wH[2]]; };
  const prof = s => s <= K.front + K.flat ? K.crest : K.crest - K.rise * (s - K.front - K.flat) / K.run;   // the keeper's top past the notch
  const sEnd = K.front + K.flat + K.run;
  // round 2: the compliant catch sinks a little into the wall it presses (k x 0.44 mm at the biggest cap), so "inside the notch" carries
  // a margin past the front wall: without it a pressed catch crossed the wall's plane, read as "on the crest" and got shoved 12 mm up. OURS
  const MARG = 0.001;
  // round 2: the let-go limits are judged on forces AVERAGED over the last AVG s (benchcheck.mjs PERSIST.avg, the studio's rule for a
  // one-substep spike: OURS). The rigid pivot and staple still take a knock as impulse / h (the gate stopping dead on its post); a screw
  // in wood does not let go on 0.1 ms. No 10 ms count (PERSIST.s): a slow pull would climb ~1 kN past a cap before it counted.
  const AVG = 0.002, avgQ = [];
  // one-way push on the bar at world point p along world unit n by a positional impulse; lam[slot] stays >= 0 (released when it would pull)
  const lam = new Float64Array(5), Jc = new Float64Array(3);   // catch slots: 0 back wall, 1 floor, 2 front wall, 3 top (crest / ramp), 4 friction (signed)
  const lamP = new Float64Array(3), lamG = new Float64Array(6);   // pivot (vector), guide: 0 off face, 1 rest, 2 top, 3 into the face; 4 off face, 5 into the face at the bar's top edge
  // al: the push's compliance (m/N, XPBD: alpha~ = al / h^2), 0 = rigid. The catch's pushes carry the bar's own bending compliance (o.catchK)
  const oneWay = (arr, i, pen, n, p, body, other, al = 0, h = 1) => {
    let w; const ra = [p[0] - body.S[body.off], p[1] - body.S[body.off + 1], p[2] - body.S[body.off + 2]];
    w = R._w(body, ra[0], ra[1], ra[2], n[0], n[1], n[2]);
    let rb = null; if (other && !other.fixed) { rb = [p[0] - other.S[other.off], p[1] - other.S[other.off + 1], p[2] - other.S[other.off + 2]]; w += R._w(other, rb[0], rb[1], rb[2], n[0], n[1], n[2]); }
    if (!(w > 0)) return 0; const at = al / (h * h), nl = Math.max(0, arr[i] + (pen - at * arr[i]) / (w + at)), d = nl - arr[i]; arr[i] = nl;
    if (d !== 0) { R._push(body, ra[0], ra[1], ra[2], n[0] * d, n[1] * d, n[2] * d, 1); if (rb) R._push(other, rb[0], rb[1], rb[2], n[0] * d, n[1] * d, n[2] * d, -1); }
    return d; };
  const j = { kind: 'latch', name: o.name || 'latch', a: gate, b: bar, post, keeper: K, caps: cap, levers: lv,
    stateInit: [0, -1, 0, -1, -1, -1, 0, 0],
    most: { keeperPull: 0, keeperAcross: 0, keeperPush: 0, barMoment: 0, pivotAcross: 0, pivotPull: 0, guidePull: 0, guidePush: 0, guideAcross: 0, frontWall: 0, peakOneSubstep: 0 },
    force: { frontWall: 0, top: 0, floor: 0, backWall: 0 }, latched: false, region: '', lift_mm: 0, s_mm: 0,
    get out() { return this.S ? this.S[this.off] > 0.5 : false; }, get when() { return this.S ? this.S[this.off + 1] : -1; },
    get how() { return this.S ? HOW[this.S[this.off + 2]] : ''; }, get latchedAt() { return this.S ? this.S[this.off + 3] : -1; },
    get touchedAt() { return this.S ? this.S[this.off + 4] : -1; }, get crestAt() { return this.S ? this.S[this.off + 5] : -1; },
    get maxLift_mm() { return this.S ? this.S[this.off + 7] * 1000 : 0; },
    begin(R2) { this.S = bar.S; this._cap = false; lam.fill(0); lamP.fill(0); lamG.fill(0); Jc.fill(0);
      R2._prevWorld(bar, lcB, Q); const q = sy(Q); this._prev = q; this._prevIn = q[0] <= K.front + MARG && q[1] < K.crest; },
    solve(R2, h, t) { const S = this.S, isOut = S[this.off] > 0.5, how = S[this.off + 2];
      // after a let-go only the part that let go stops holding (round 2, the checker: a bent bar fell through the gate): the keeper (how 1-3)
      // or the bent bar (4) lose the catch; the pivot (5) or the guide (6, 7) lose themselves and the catch (the bar swings off it)
      const keepPivot = !isOut || how !== 5, keepGuide = !isOut || (how !== 6 && how !== 7), keepCatch = !isOut;
      // the PIVOT: the bar's pivot point held on the gate's (a ball joint: one screw)
      gate.toWorld(lpG, P); bar.toWorld(lpB, Q); { const g = [Q[0] - P[0], Q[1] - P[1], Q[2] - P[2]], dl = Math.hypot(g[0], g[1], g[2]);
        if (keepPivot && dl > 1e-14) { const n = [g[0] / dl, g[1] / dl, g[2] / dl], ra = [P[0] - gate.S[gate.off], P[1] - gate.S[gate.off + 1], P[2] - gate.S[gate.off + 2]], rb = [Q[0] - bar.S[bar.off], Q[1] - bar.S[bar.off + 1], Q[2] - bar.S[bar.off + 2]];
          const w = R2._w(gate, ra[0], ra[1], ra[2], n[0], n[1], n[2]) + R2._w(bar, rb[0], rb[1], rb[2], n[0], n[1], n[2]);
          if (w > 0) { const l = -dl / w; R2._push(bar, rb[0], rb[1], rb[2], n[0] * l, n[1] * l, n[2] * l, 1); R2._push(gate, ra[0], ra[1], ra[2], n[0] * l, n[1] * l, n[2] * l, -1); lamP[0] += n[0] * l; lamP[1] += n[1] * l; lamP[2] += n[2] * l; } } }
      // the GUIDE staple: the bar may not leave the face there, nor drop below its rest, nor lift past its top
      rotV(gate, nOutL, N1); rotV(gate, uL, U1);
      if (keepGuide) for (const slot of [0, 3, 1, 2]) { gate.toWorld(lgG, P); bar.toWorld(lgB, Q); const d = [Q[0] - P[0], Q[1] - P[1], Q[2] - P[2]];
        if (slot === 0) { const c = d[0] * N1[0] + d[1] * N1[1] + d[2] * N1[2]; oneWay(lamG, 0, c, [-N1[0], -N1[1], -N1[2]], Q, bar, gate); }
        else if (slot === 3) { const c = d[0] * N1[0] + d[1] * N1[1] + d[2] * N1[2]; oneWay(lamG, 3, -c, [N1[0], N1[1], N1[2]], Q, bar, gate); }   // the bar bears on the gate's face at the guide (its seat)
        else if (slot === 1) { const c = d[0] * U1[0] + d[1] * U1[1] + d[2] * U1[2]; oneWay(lamG, 1, -c, [U1[0], U1[1], U1[2]], Q, bar, gate); }
        else { const c = d[0] * U1[0] + d[1] * U1[1] + d[2] * U1[2]; oneWay(lamG, 2, c - o.lift, [-U1[0], -U1[1], -U1[2]], Q, bar, gate); } }
      // the staple holds the bar's top edge to the face too (both ways): with the bottom point and the pivot, the bar cannot roll off the face
      if (keepGuide) for (const slot of [4, 5]) { gate.toWorld(ltG, P); bar.toWorld(ltB, Q); const c = (Q[0] - P[0]) * N1[0] + (Q[1] - P[1]) * N1[1] + (Q[2] - P[2]) * N1[2];
        if (slot === 4) oneWay(lamG, 4, c, [-N1[0], -N1[1], -N1[2]], Q, bar, gate); else oneWay(lamG, 5, -c, [N1[0], N1[1], N1[2]], Q, bar, gate); }
      if (!keepCatch) return;
      // the CATCH on the keeper (the post never moves: pushes go to the bar only). Its pushes are COMPLIANT (round 2): the bar is a
      // cantilever from its guide to the catch, k = 3 E I / L^3 (o.catchK), so a knock is spread over the bar's own spring, not over one
      // substep: the force (lam / h^2) no longer grows with the substep. alpha = 1 / k. Rigid (0) if no catchK.
      const cA = o.catchK > 0 ? 1 / o.catchK : 0;
      bar.toWorld(lcB, Q); let [s, y, w] = sy(Q); const onK = Math.abs(w) <= K.width / 2, BIG = -1e9, pIn = this._prevIn;
      const inNotch = onK && s >= -K.behind - 1e-9 && s <= K.front + MARG;
      // back wall (only from inside the notch: push toward +s)
      oneWay(lam, 0, onK && pIn && y < K.wallTop ? (-K.behind - s) : BIG, sH, Q, bar, null, cA, h);
      bar.toWorld(lcB, Q); [s, y, w] = sy(Q);
      // the notch floor
      oneWay(lam, 1, (inNotch || (onK && pIn)) ? (-K.below - y) : BIG, yH, Q, bar, null, cA, h);
      bar.toWorld(lcB, Q); [s, y, w] = sy(Q);
      // the front wall (from inside the notch, below the crest: push back toward -s)
      oneWay(lam, 2, onK && pIn && y < K.crest ? (s - K.front) : BIG, sH.map(v => -v), Q, bar, null, cA, h);
      bar.toWorld(lcB, Q); [s, y, w] = sy(Q);
      // the top: the crest's flat and the ramp (from outside the notch)
      let nTop = null, penTop = BIG;
      if (onK && !pIn && s > K.front && s <= sEnd) { const Y = prof(s);
        if (s <= K.front + K.flat) { nTop = yH; penTop = Y - y; } else { nTop = [sH[0] * rN[0] + yH[0] * rN[1], sH[1] * rN[0] + yH[1] * rN[1], sH[2] * rN[0] + yH[2] * rN[1]]; penTop = (Y - y) * rN[1]; } }
      oneWay(lam, 3, penTop, nTop || yH, Q, bar, null, cA, h);
      // FRICTION along the profile (steel on steel): the catch point's slide since the substep began, along the surface it presses,
      // held while the hold stays under mu_s x the push, else sliding at mu_k x the push
      const ln = lam[1] + lam[2] + lam[3] + lam[0];
      if (ln > 0) { const nA = lam[3] > 0 ? (nTop || yH) : lam[2] > 0 ? sH.map(v => -v) : lam[0] > 0 ? sH : yH;
        const tA = [ (nA === yH ? sH : yH) ].map(v => { const dd = v[0] * nA[0] + v[1] * nA[1] + v[2] * nA[2], t3 = [v[0] - dd * nA[0], v[1] - dd * nA[1], v[2] - dd * nA[2]], tl = Math.hypot(...t3); return t3.map(x => x / tl); })[0];
        bar.toWorld(lcB, Q); R2._prevWorld(bar, lcB, P); const slide = (Q[0] - P[0]) * tA[0] + (Q[1] - P[1]) * tA[1] + (Q[2] - P[2]) * tA[2];
        const rb = [Q[0] - bar.S[bar.off], Q[1] - bar.S[bar.off + 1], Q[2] - bar.S[bar.off + 2]], wt = R2._w(bar, rb[0], rb[1], rb[2], tA[0], tA[1], tA[2]);
        if (wt > 0) { let tot = lam[4] - slide / wt; const lim = (S[this.off + 6] > 0.5 ? mu.mk : mu.ms) * ln; if (tot > lim) { tot = lim; this._cap = true; } if (tot < -lim) { tot = -lim; this._cap = true; }
          const d = tot - lam[4]; lam[4] = tot; this._tA = tA; R2._push(bar, rb[0], rb[1], rb[2], tA[0] * d, tA[1] * d, tA[2] * d, 1); } }
      else if (lam[4] !== 0 && this._tA) { const tA = this._tA; bar.toWorld(lcB, Q); const rb = [Q[0] - bar.S[bar.off], Q[1] - bar.S[bar.off + 1], Q[2] - bar.S[bar.off + 2]];
        R2._push(bar, rb[0], rb[1], rb[2], -tA[0] * lam[4], -tA[1] * lam[4], -tA[2] * lam[4], 1); lam[4] = 0; } },
    end(R2, h, t) { const S = this.S, ih2 = 1 / (h * h); if (S[this.off] > 0.5) { this.latched = false; return; }
      bar.toWorld(lcB, Q); const [s, y, w] = sy(Q), onK = Math.abs(w) <= K.width / 2;
      // forces on the bar from the keeper (N, world), and so on the keeper (equal, opposite)
      const nTopNow = s <= K.front + K.flat ? yH : [sH[0] * rN[0] + yH[0] * rN[1], sH[1] * rN[0] + yH[1] * rN[1], sH[2] * rN[0] + yH[2] * rN[1]], tA = this._tA || [0, 0, 0];
      const Fb = [0, 1, 2].map(k => (lam[0] * sH[k] + lam[1] * yH[k] - lam[2] * sH[k] + lam[3] * nTopNow[k] + lam[4] * tA[k]) * ih2);
      const Fs = Fb[0] * sH[0] + Fb[1] * sH[1] + Fb[2] * sH[2], Fk = Fb.map(v => -v), kS = -Fs, across = Math.hypot(Fk[0] - kS * sH[0], Fk[1] - kS * sH[1], Fk[2] - kS * sH[2]);
      this.force = { frontWall: lam[2] * ih2, top: lam[3] * ih2, floor: lam[1] * ih2, backWall: lam[0] * ih2, friction: lam[4] * ih2, along_s: Fs };
      const M = Math.abs(Fs) * lv.guide;   // the bar is a lever held at the guide (it bears there both ways) and the pivot: across it at the catch, its moment at the guide
      // the pivot and the guide (forces on the bar)
      rotV(gate, nOutL, N1); const Fp = [lamP[0] * ih2, lamP[1] * ih2, lamP[2] * ih2], fpn = Fp[0] * N1[0] + Fp[1] * N1[1] + Fp[2] * N1[2];
      const pPull = Math.max(0, -fpn), pAcross = Math.hypot(Fp[0] - fpn * N1[0], Fp[1] - fpn * N1[1], Fp[2] - fpn * N1[2]);
      const gPull = (lamG[0] + lamG[4]) * ih2, gPush = (lamG[3] + lamG[5]) * ih2, gAcross = Math.max(lamG[1], lamG[2]) * ih2;
      // this substep's forces, then their average over the last AVG s (time-weighted, by h): the averages are what is judged and read
      avgQ.push([h, kS, across, M, pPull, pAcross, gPull, gPush, gAcross, lam[2] * ih2]); let tot = 0; for (const e of avgQ) tot += e[0];
      while (avgQ.length > 1 && tot - avgQ[0][0] >= AVG - 1e-12) { tot -= avgQ[0][0]; avgQ.shift(); }
      const A = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]; for (const e of avgQ) for (let k = 1; k < 10; k++) A[k] += e[0] * e[k] / tot;
      const [, aKS, aAcross, aM, aPPull, aPAcross, aGPull, aGPush, aGAcross, aFront] = A;
      const m = this.most, upd = (k, v) => { if (v > m[k]) m[k] = v; };
      upd('keeperPull', Math.max(0, aKS)); upd('keeperPush', Math.max(0, -aKS)); upd('keeperAcross', aAcross); upd('barMoment', aM); upd('pivotPull', aPPull); upd('pivotAcross', aPAcross); upd('guidePull', aGPull); upd('guidePush', aGPush); upd('guideAcross', aGAcross); upd('frontWall', aFront);
      upd('peakOneSubstep', Math.max(Math.abs(kS), across, pPull, pAcross, gPull, gPush, gAcross));   // the raw one-substep peak, for the record (not judged)
      const fail = aKS > cap.keeperPull ? 1 : aAcross > cap.keeperAcross ? 2 : -aKS > cap.keeperPush ? 3 : aM > cap.barMp ? 4 : (aPPull > cap.pivotPull || aPAcross > cap.pivotAcross) ? 5 : (aGPull > cap.guidePull || aGAcross > cap.guideAcross) ? 6 : aGPush > cap.guidePush ? 7 : 0;
      if (fail) { S[this.off] = 1; S[this.off + 1] = t; S[this.off + 2] = fail; this.latched = false; this.failForce = { averagedOver_s: AVG, keeperPull: aKS, keeperAcross: aAcross, barMoment: aM, frontWall: aFront, pivotPull: aPPull, pivotAcross: aPAcross, guidePull: aGPull, guidePush: aGPush, guideAcross: aGAcross }; return; }
      // events, read off the bar's catch point
      if (S[this.off + 4] < 0 && lam[3] > 0) S[this.off + 4] = t;   // first touch on the keeper's top (the ramp or the crest)
      if (onK && s > K.front && s <= sEnd && y - 0 > S[this.off + 7]) S[this.off + 7] = y;   // the most the ramp has lifted it (above its rest)
      if (S[this.off + 5] < 0 && S[this.off + 4] >= 0 && onK && s <= K.front) S[this.off + 5] = t;   // over the crest, into the notch
      this.latched = onK && s >= -K.behind - 1e-6 && s <= K.front + MARG && y <= K.seat;
      if (this.latched && S[this.off + 3] < 0) S[this.off + 3] = t;
      S[this.off + 6] = this._cap ? 1 : 0;   // sliding: the friction was at its cap this substep (kinetic next), else it held (static)
      this.lift_mm = y * 1000; this.s_mm = s * 1000; this.region = !onK ? 'off the keeper' : s < -K.behind ? 'behind the notch' : s <= K.front ? (y < K.crest ? 'in the notch' : 'over the notch') : s <= sEnd ? 'on the ramp / crest' : 'clear of the keeper'; },
    state() { return { latched: this.latched, latchedAt: this.latchedAt, touchedAt: this.touchedAt, crestAt: this.crestAt, out: this.out,
      missedKeeper: this.touchedAt < 0 ? 1 : 0, overCrest: this.crestAt >= 0 ? 1 : 0,   // round 2: 0/1 flags off the events, for atMost checks ("stopped ON the keeper" = missedKeeper 0 and overCrest 0)
      when: this.when, how: this.how, maxLift_mm: +this.maxLift_mm.toFixed(3),
      lift_mm: +this.lift_mm.toFixed(3), s_mm: +this.s_mm.toFixed(3), region: this.region, most: Object.fromEntries(Object.entries(this.most).map(([k, v]) => [k, +v.toFixed(2)])), failForce: this.failForce }; },
  };
  j.kp = kp;
  return R.joint(j);
}
