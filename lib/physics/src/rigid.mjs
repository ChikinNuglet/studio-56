

const TINY = 1e-12;

// ------------------------------------------------------------------------------------------------ small maths (no allocation)
function rotM(q, o, m) {   // quaternion (x,y,z,w) at q[o] -> column-major 3x3
  const x = q[o], y = q[o + 1], z = q[o + 2], w = q[o + 3], x2 = x + x, y2 = y + y, z2 = z + z;
  const xx = x * x2, xy = x * y2, xz = x * z2, yy = y * y2, yz = y * z2, zz = z * z2, wx = w * x2, wy = w * y2, wz = w * z2;
  m[0] = 1 - (yy + zz); m[1] = xy + wz; m[2] = xz - wy; m[3] = xy - wz; m[4] = 1 - (xx + zz); m[5] = yz + wx; m[6] = xz + wy; m[7] = yz - wx; m[8] = 1 - (xx + yy);
}
function qnorm(q, o) { const l = Math.sqrt(q[o] * q[o] + q[o + 1] * q[o + 1] + q[o + 2] * q[o + 2] + q[o + 3] * q[o + 3]); if (l === 0) { q[o + 3] = 1; return; } const s = 1 / l; q[o] *= s; q[o + 1] *= s; q[o + 2] *= s; q[o + 3] *= s; }
/** q += 0.5 * [wx,wy,wz,0] * q (a small rotation by the vector (wx,wy,wz)), then normalise. */
function qturn(q, o, wx, wy, wz) {
  const x = q[o], y = q[o + 1], z = q[o + 2], w = q[o + 3];
  q[o] += 0.5 * (wx * w + wy * z - wz * y); q[o + 1] += 0.5 * (wy * w + wz * x - wx * z);
  q[o + 2] += 0.5 * (wz * w + wx * y - wy * x); q[o + 3] += 0.5 * (-wx * x - wy * y - wz * z);
  qnorm(q, o);
}

// ------------------------------------------------------------------------------------------------ the bodies
let _id = 0;
const PART_GAP = 1e-5;   // 10 microns: a pair this far apart at every corner, with no push, has parted (OURS: resting gaps are sub-micron)

const VEL_ITERS = 16;
const GRACE_MAX = 0.02;   // the most overlap a broken weld's pieces may keep (m): a cap only; what they keep is what they had (see _grace)
class Body {
  constructor(o, shape) {
    this.uid = _id++; this.shape = shape; this.name = o.name || '';
    this.mass = o.mass ?? 1; this.fixed = !(this.mass > 0);
    this.invM = this.fixed ? 0 : 1 / this.mass;
    this.muS = o.friction ?? 0.5; this.muK = o.kinetic ?? this.muS * 0.8; this.e = o.bounce ?? 0;
    this.material = o.material || null; this.touches = o.touches ?? true; this.rolls = !!o.rolls;
    if (shape === 'box') {
      const s = o.size || [1, 1, 1]; this.size = [s[0], s[1], s[2]]; this.h = new Float64Array([s[0] / 2, s[1] / 2, s[2] / 2]);
      const m = this.mass; this.I = [m * (s[1] * s[1] + s[2] * s[2]) / 12, m * (s[0] * s[0] + s[2] * s[2]) / 12, m * (s[0] * s[0] + s[1] * s[1]) / 12];
      this.rad = Math.sqrt(s[0] * s[0] + s[1] * s[1] + s[2] * s[2]) / 2;
    } else if (shape === 'disc') {
      const r = o.r ?? 0.01, t = o.thick ?? 0.002, m = this.mass; this.r = r; this.thick = t; this.roll = o.roll ?? 0; this.size = [2 * r, t, 2 * r]; this.h = new Float64Array([r, t / 2, r]);
      this.I = [m * (3 * r * r + t * t) / 12, m * r * r / 2, m * (3 * r * r + t * t) / 12];   // solid cylinder (any mechanics handbook)
      this.rad = Math.sqrt(r * r + t * t / 4);
    } else {
      this.r = o.r ?? 0.5; this.size = [2 * this.r, 2 * this.r, 2 * this.r]; const i = 0.4 * this.mass * this.r * this.r; this.I = [i, i, i]; this.rad = this.r;
    }
    if (o.inertia) this.I = o.inertia.slice();
    this.invI = this.fixed ? [0, 0, 0] : [1 / this.I[0], 1 / this.I[1], 1 / this.I[2]];
    const at = o.at || [0, 0, 0], q = o.quat || [0, 0, 0, 1], v = o.v || [0, 0, 0], w = o.spin || [0, 0, 0];
    this.init = [at[0], at[1], at[2], q[0], q[1], q[2], q[3], v[0], v[1], v[2], w[0], w[1], w[2]];
    this.off = -1; this.S = null;                // its 13 numbers in world.state: x(3) q(4) v(3) w(3)
    this.R = new Float64Array(9);                 // rotation (derived each pass)
    this.xp = new Float64Array(3); this.qp = new Float64Array(4);   // substep start (derived)
    this.col = null; this.contacts = 0; this.sleep = 0;
  }
  // world inverse inertia times a vector: R diag(invI) R^T v -> out
  iI(vx, vy, vz, out) {
    const m = this.R, a = this.invI;
    const lx = (m[0] * vx + m[1] * vy + m[2] * vz) * a[0], ly = (m[3] * vx + m[4] * vy + m[5] * vz) * a[1], lz = (m[6] * vx + m[7] * vy + m[8] * vz) * a[2];
    out[0] = m[0] * lx + m[3] * ly + m[6] * lz; out[1] = m[1] * lx + m[4] * ly + m[7] * lz; out[2] = m[2] * lx + m[5] * ly + m[8] * lz;
    return out;
  }
  /** World point of a local point. */
  toWorld(l, out, o = 0) { const S = this.S, b = this.off, m = this.R; out[o] = S[b] + m[0] * l[0] + m[3] * l[1] + m[6] * l[2]; out[o + 1] = S[b + 1] + m[1] * l[0] + m[4] * l[1] + m[7] * l[2]; out[o + 2] = S[b + 2] + m[2] * l[0] + m[5] * l[1] + m[8] * l[2]; return out; }
  sync() { rotM(this.S, this.off + 3, this.R); }
  // ---- read-outs (render calls are read-only)
  position(out = new Float64Array(3)) { const S = this.S, b = this.off; out[0] = S[b]; out[1] = S[b + 1]; out[2] = S[b + 2]; return out; }
  quaternion(out = new Float64Array(4)) { const S = this.S, b = this.off + 3; out[0] = S[b]; out[1] = S[b + 1]; out[2] = S[b + 2]; out[3] = S[b + 3]; return out; }
  velocity(out = new Float64Array(3)) { const S = this.S, b = this.off + 7; out[0] = S[b]; out[1] = S[b + 1]; out[2] = S[b + 2]; return out; }
  spin(out = new Float64Array(3)) { const S = this.S, b = this.off + 10; out[0] = S[b]; out[1] = S[b + 1]; out[2] = S[b + 2]; return out; }
  /** Column-major 4x4 for three.js Object3D.matrix. */
  matrix(out = new Float64Array(16)) {
    const m = new Float64Array(9); rotM(this.S, this.off + 3, m); const S = this.S, b = this.off;
    out[0] = m[0]; out[1] = m[1]; out[2] = m[2]; out[3] = 0; out[4] = m[3]; out[5] = m[4]; out[6] = m[5]; out[7] = 0;
    out[8] = m[6]; out[9] = m[7]; out[10] = m[8]; out[11] = 0; out[12] = S[b]; out[13] = S[b + 1]; out[14] = S[b + 2]; out[15] = 1; return out;
  }
  energy(g = 9.81) { if (this.fixed) return 0; const S = this.S, b = this.off, v2 = S[b + 7] * S[b + 7] + S[b + 8] * S[b + 8] + S[b + 9] * S[b + 9];
    const wx = S[b + 10], wy = S[b + 11], wz = S[b + 12], m = new Float64Array(9); rotM(S, b + 3, m);
    const lx = m[0] * wx + m[1] * wy + m[2] * wz, ly = m[3] * wx + m[4] * wy + m[5] * wz, lz = m[6] * wx + m[7] * wy + m[8] * wz;
    return 0.5 * this.mass * v2 + 0.5 * (this.I[0] * lx * lx + this.I[1] * ly * ly + this.I[2] * lz * lz); }
}

// ------------------------------------------------------------------------------------------------ contact records (pooled)
// n points from B to A (the way A is pushed). la: the point on A (A's frame), lb: on B (B's frame, or world when B is null/plane).
class Contact {
  constructor() { this.a = null; this.b = null; this.n = new Float64Array(3); this.la = new Float64Array(3); this.lb = new Float64Array(3);
    this.ln = 0; this.vn0 = 0;  this.ms = 0; this.mk = 0; this.e = 0; this.rA = new Float64Array(3); this.rB = new Float64Array(3); }
}

const T = new Float64Array(64);   // scratch
const V1 = new Float64Array(3), V2 = new Float64Array(3), V3 = new Float64Array(3), V4 = new Float64Array(3);
const PA = new Float64Array(3), PB = new Float64Array(3), PA0 = new Float64Array(3), PB0 = new Float64Array(3);

export class Rigid {
  /**
   * @param {World} world  the s56phys World (built, not finalized)
   * @param {{ substeps?: number, iters?: number, margin?: number, mix?: (a, b) => ({ms, mk, e}), name?: string }} o
   */
  constructor(world, o = {}) {
    this.world = world; this.substeps = o.substeps ?? 20; this.margin = o.margin ?? 0.002;
    this.mix = o.mix || null; this.name = o.name || 'rigid'; this.iters = o.iters ?? 1; this.weldContacts = !!o.weldContacts; this.jointFriction = !!o.jointFriction; this.oneBudget = o.oneBudget ?? this.jointFriction; /* ONE GRIP BUDGET (see _pairStatic), on with jointFriction */ this.jointIters = o.jointIters ?? 8; this.npair = 0;
    this.velIters = o.velIters ?? VEL_ITERS; this.velSweeps = 0;
    this.bodies = []; this.planes = []; this.axles = []; this.gears = []; this.motors = []; this.cables = [];
    this.welds = []; this.presses = []; this.custom = []; this.bonded = new Map(); this.apart = new Set(); this.breaks = [];
    this.pool = []; this.pairs = []; this.contacts = []; this.nc = 0; this.finished = false;
    this.stats = { contacts: 0, pairs: 0 };
  }
  box(o = {}) { return this._add(new Body(o, 'box')); }
  sphere(o = {}) { if (o.rolls) this.rollers = (this.rollers || 0) + 1; return this._add(new Body(o, 'sphere')); }
  /** A disc (short solid cylinder) of radius r and thickness thick, its axis along local y: a coin, a washer, a puck. Touches the floor
   *  plane exactly (its deepest rim points), and boxes and other discs by rim samples (24 a face) and the boxes' corners (see _discPair). */
  disc(o = {}) { this.discs = (this.discs || 0) + 1; return this._add(new Body(o, 'disc')); }
  _add(b) { if (this.finished) throw new Error('rigid: add bodies before finish()'); this.bodies.push(b); return b; }
  /** A fixed plane n . x = d (the floor). */
  plane(o = {}) { const n = o.n || [0, 1, 0], l = Math.sqrt(n[0] * n[0] + n[1] * n[1] + n[2] * n[2]);
    const p = { n: [n[0] / l, n[1] / l, n[2] / l], d: o.d ?? 0, muS: o.friction ?? 0.5, muK: o.kinetic ?? (o.friction ?? 0.5) * 0.8, e: o.bounce ?? 0, material: o.material || null };
    this.planes.push(p); return p; }
  /** Axle: body point `at` (local, default its centre) held at its world place, local axis `axis` held along the world axis it starts on. */
  axle(body, o = {}) { const ax = o.axis || [0, 0, 1], l = Math.sqrt(ax[0] * ax[0] + ax[1] * ax[1] + ax[2] * ax[2]);
    const a = { body, at: o.at || [0, 0, 0], axis: [ax[0] / l, ax[1] / l, ax[2] / l], world: null, wa: null, off: -1, torque: 0 };
    this.axles.push(a); body.axleOf = a; return a; }
  /** Gear mesh between two bodies on parallel axles: no slip where the pitch circles meet. ra, rb = pitch radii (module x teeth / 2).
   *  internal: true for a ring gear (both turn the same way). Read-out: .force (N at the pitch circle, last substep). */
  gear(a, b, o) { const g = { a, b, ra: o.ra, rb: o.rb, s: o.internal ? -1 : 1, force: 0 }; this.gears.push(g); return g; }
  /** Motor on an axled body: drives it toward `speed` rad/s (a number, or a pure function of song time) about its axle, never with more than `torque` N m. Read-out: .torque. */
  motor(body, o) { const m = { body, speed: o.speed ?? 1, max: o.torque ?? Infinity, torque: 0, from: o.from ?? 0 }; this.motors.push(m); body.motorOf = m; return m; }
  /** Cable from body a's local point pa to body b's local point pb (b null: a world point). Pulls only. EA (N) sets the stretch
   *  (compliance L / EA); without it the cable does not stretch. Read-out: .tension (N). */
  cable(a, pa, b, pb, o = {}) { const c = { a, pa, b, pb, length: o.length, EA: o.EA ?? Infinity, tension: 0 }; this.cables.push(c); return c; }

  /** Lays out the state and joins the World. Call once, before world.finalize(). */
  finish() {
    if (this.finished) return this;
    const W = this.world, init = [];
    for (const b of this.bodies) for (const v of b.init) init.push(v);
    for (const a of this.axles) init.push(0);                // the angle each axle has turned (rad)
    for (const wd of this.welds) { init.push(0, -1); if (wd.plastic) init.push(0, 0); init.push(0); }   // a weld: broken (0/1), when (s) [The Weak Joint]; plastic: hinge rotation about e1, e2 (rad); the overlap its pieces may keep once broken (m) [recipe library]
    for (const c of this.custom) for (const v of c.stateInit) init.push(v);   // custom joints' own numbers (joint-recipes, Dec 1: the nail)
    this.off = W.allocState(init);
    let o = this.off; for (const b of this.bodies) { b.off = o; o += 13; } for (const a of this.axles) { a.off = o; o++; } for (const wd of this.welds) { wd.off = o; wd.gs = wd.plastic ? 4 : 2; o += wd.gs + 1; } for (const c of this.custom) { c.off = o; o += c.stateInit.length; }
    this.body = W.addBody({ kind: 'rigid', name: this.name, n: 0, substeps: 1, colliders: [] });
    this.body.pre = (w, body, k) => this.step(w, k);
    this.body.onReset = (w) => this._attach(w);
    // colliders that particle bodies (cloth, dough, rope) can hit: posed from the rigid state every frame
    this.finished = true;
    return this;
  }
  /** A s56phys BOX collider that follows a rigid box (one way: cloth and dough feel the book, the book does not feel them).
   *  Call before world.finalize(); build the Rigid before the particle bodies that use it. */
  collider(b, o = {}) { if (b.shape !== 'box') throw new Error('rigid.collider: boxes only'); const c = this.world.box({ half: [b.h[0], b.h[1], b.h[2]], friction: o.friction ?? b.muS }); b.col = c; return c; }

  _attach(w) {
    for (const b of this.bodies) { b.S = w.state; b.sync(); }
    for (const a of this.axles) {
      const b = a.body; b.S = w.state; b.sync();
      // world place of the held point and the world axis, from the initial pose
      const p = new Float64Array(3), init = b.init, m = new Float64Array(9); rotM(init, 3, m);
      p[0] = init[0] + m[0] * a.at[0] + m[3] * a.at[1] + m[6] * a.at[2]; p[1] = init[1] + m[1] * a.at[0] + m[4] * a.at[1] + m[7] * a.at[2]; p[2] = init[2] + m[2] * a.at[0] + m[5] * a.at[1] + m[8] * a.at[2];
      a.world = p; const x = a.axis; a.wa = [m[0] * x[0] + m[3] * x[1] + m[6] * x[2], m[1] * x[0] + m[4] * x[1] + m[7] * x[2], m[2] * x[0] + m[5] * x[1] + m[8] * x[2]];
    }
    this._attachWelds(w);
    this._poseColliders();
  }
  _poseColliders() {
    for (const b of this.bodies) { if (!b.col) continue; const c = b.col, S = b.S, o = b.off; c.la[0] = S[o]; c.la[1] = S[o + 1]; c.la[2] = S[o + 2]; rotM(S, o + 3, c.lm); c._s = -1; }
  }
  /** Angle (rad) an axled body has turned about its axle since the start. */
  angle(body) { return body.axleOf ? this.world.state[body.axleOf.off] : 0; }

  // ============================================================================================ one frame
  step(w, k) {
    if (!this.bodies.length) return;
    if (this.bodies[0].S !== w.state || !this.axles.every(a => a.world)) this._attach(w);
    const dt = 1 / w.rate, n = this.substeps, h = dt / n, g = w.gravity, S = w.state; this._h = h;
    for (const b of this.bodies) b.sync();
    if (this.welds.length) this._rebond(S);
    this._detect(dt, g); this._buildPairs();
    const bs = this.bodies, cs = this.contacts; let nc = this.nc;

    if (this.nBroken) this._markSearch(S);
    this._newBreak = 0;
    for (const m of this.motors) m.sum = 0; for (const gr of this.gears) gr.sum = 0; for (const c of this.cables) c.sum = 0;   // read-outs: the frame's average
    for (let j = 0; j < n; j++) {

      if (this._newBreak || (this.nBroken && this._outran())) { this._newBreak = 0; this._rebuildMid(S, (n - j) * h, g); nc = this.nc; }
      // relative normal speed before the substep (for restitution)
      if (this.discs) this._rollContacts(cs, nc);
      if (this.rollers) this._rollSpheres(cs, nc, true);
      for (let i = 0; i < nc; i++) { const c = cs[i]; c.vn0 = this._vn(c); c.ln = 0; }
      // ---- integrate
      for (const b of bs) {
        const o = b.off; b.xp[0] = S[o]; b.xp[1] = S[o + 1]; b.xp[2] = S[o + 2]; b.qp[0] = S[o + 3]; b.qp[1] = S[o + 4]; b.qp[2] = S[o + 5]; b.qp[3] = S[o + 6];
        if (b.fixed) continue;
        S[o + 7] += h * g[0]; S[o + 8] += h * g[1]; S[o + 9] += h * g[2];

        if ((b.ext && (b.ext[0] || b.ext[1] || b.ext[2])) || (b.extT && (b.extT[0] || b.extT[1] || b.extT[2]))) { const e = this.extUsed || (this.extUsed = new Map()), F = b.ext ? Math.sqrt(b.ext[0] * b.ext[0] + b.ext[1] * b.ext[1] + b.ext[2] * b.ext[2]) : 0; if (!(e.get(b) >= F)) e.set(b, F); }   // every outside force is remembered: an audit asks who gave it (recipe library round 2)
        if (b.ext) { S[o + 7] += h * b.ext[0] * b.invM; S[o + 8] += h * b.ext[1] * b.invM; S[o + 9] += h * b.ext[2] * b.invM; }

        if (b.extT) { b.iI(b.extT[0], b.extT[1], b.extT[2], V4); S[o + 10] += h * V4[0]; S[o + 11] += h * V4[1]; S[o + 12] += h * V4[2]; }
        S[o] += h * S[o + 7]; S[o + 1] += h * S[o + 8]; S[o + 2] += h * S[o + 9];
        // gyroscopic term in the body frame: w += h I^-1 (-(w x I w))
        const m = b.R, wx = S[o + 10], wy = S[o + 11], wz = S[o + 12];
        const lx = m[0] * wx + m[1] * wy + m[2] * wz, ly = m[3] * wx + m[4] * wy + m[5] * wz, lz = m[6] * wx + m[7] * wy + m[8] * wz;
        const Ix = b.I[0] * lx, Iy = b.I[1] * ly, Iz = b.I[2] * lz;
        const tx = -(ly * Iz - lz * Iy) * b.invI[0] * h, ty = -(lz * Ix - lx * Iz) * b.invI[1] * h, tz = -(lx * Iy - ly * Ix) * b.invI[2] * h;
        S[o + 10] += m[0] * tx + m[3] * ty + m[6] * tz; S[o + 11] += m[1] * tx + m[4] * ty + m[7] * tz; S[o + 12] += m[2] * tx + m[5] * ty + m[8] * tz;
        qturn(S, o + 3, h * S[o + 10], h * S[o + 11], h * S[o + 12]); b.sync();
      }
      // ---- positions: contacts (normal + static friction), then joints
      // all the pushes first, then all the static friction (found Nov 21: friction solved right after each corner's push let the
      // other corners' pushes tip the box, and a lone book crept 2-4 mm/s; split, it stays within microns)
      if (this.discs) this._rollContacts(cs, nc);
      if (this.rollers) this._rollSpheres(cs, nc, false);
      for (let r = 0; r < this.iters; r++) for (let i = 0; i < nc; i++) this._solveContact(cs[i]);
      // friction is worked per touching PAIR at the middle of its patch (all its corners' pushes summed), not corner by corner: by
      // corners, Gauss-Seidel's order made a lone book creep 2-4 mm/s, a top book 0.11 mm/s, and a sliding block spin and slide 26 %
      // too far (Nov 21). Static: the patch's middle is held where it first touched while the sideways hold spent since then stays
      // under mu_s x the push since then (Coulomb on the frame's impulses).
      for (let i = 0; i < this.npair; i++) { this.pairs[i].ln = 0; this.pairs[i].lv = 0; }
      for (let i = 0; i < nc; i++) this.pairs[cs[i].pid].ln += cs[i].ln;
      for (let i = 0; i < this.npair; i++) this._pairStatic(this.pairs[i]);
      // joints, a few passes (Gauss-Seidel: a light gear between a motor and a heavy load needs them; Nov 21: one pass, the big gear
      // barely turned). Read-outs (torque, force, tension) are summed over the passes.
      for (const m of this.motors) m.lam = 0; for (const gr of this.gears) gr.lam = 0; for (const c of this.cables) c.lam = 0;
      this._weldsBegin(h, (k + (j + 1) / n) / w.rate);
      for (const c of this.custom) c.begin(this, h, (k + (j + 1) / n) / w.rate);
      for (let r = 0; r < this.jointIters; r++) {
        const tt = (k + (j + 1) / n) / w.rate;   // there and back (symmetric Gauss-Seidel): a chain motor -> gear -> gear -> load settles far faster
        for (const a of this.axles) this._solveAxle(a);
        for (const m of this.motors) this._solveMotor(m, h, tt);
        for (const gr of this.gears) this._solveGear(gr, h, tt);
        for (const c of this.cables) this._solveCable(c, h);
        for (let q = this.cables.length - 1; q >= 0; q--) this._solveCable(this.cables[q], h);
        for (let q = this.gears.length - 1; q >= 0; q--) this._solveGear(this.gears[q], h, tt);
        for (let q = this.motors.length - 1; q >= 0; q--) this._solveMotor(this.motors[q], h, tt);
        if (this.custom.length) { for (const c of this.custom) c.solve(this, h, tt); for (let q = this.custom.length - 1; q >= 0; q--) this.custom[q].solve(this, h, tt); }
        if (this.welds.length || this.presses.length) { this._solveWelds(h, tt); for (let i = nc - 1; i >= 0; i--) { const c = cs[i]; if (this.weldContacts || (c.b && !c.a.welded !== !c.b.welded)) this._solveContact(c); } }
        // a STRIKE (a body with no welds against a welded one: a ball on a pane, a stick on its supports) is settled together with the welds,
        // so the blow goes into the pieces the way a real one does (Nov 21: solved only before them, a 4 kg ball rebounded off glass at 0.9 of its
        // speed and needed 3x the energy). Pieces against pieces are NOT (with them, a cracked wall came apart in 50 ms: weldContacts, off).
      }
      // jointFriction (joint-recipes, Dec 1 2026; opt-in, off by default): contacts re-solved inside the joint passes above (a welded piece
      // against an unwelded one) took most of their push there, AFTER the static friction pass, so their grip was worked from the small push
      // before it (a glued pair pulled against a bench stop at 5 kN slid out sideways with almost no grip). Give the extra push its friction:
      // static now, and the full push to the kinetic pass below.
      if (this.jointFriction && (this.welds.length || this.custom.length)) {
        for (let i = 0; i < this.npair; i++) { const P = this.pairs[i]; P.l0 = P.ln; P.ln = 0; }
        for (let i = 0; i < nc; i++) this.pairs[cs[i].pid].ln += cs[i].ln;
        for (let i = 0; i < this.npair; i++) { const P = this.pairs[i], full = P.ln, extra = full - P.l0; if (extra > 0) { P.ln = extra; this._pairStatic(P); } P.ln = full; }
      }
      if (this.welds.length || this.presses.length) this._weldsEnd(h, (k + (j + 1) / n) / w.rate);
      for (const c of this.custom) c.end(this, h, (k + (j + 1) / n) / w.rate);
      const ih2 = 1 / (h * h);
      for (const m of this.motors) m.sum += m.lam * ih2; for (const gr of this.gears) gr.sum += gr.lam * ih2; for (const c of this.cables) c.sum -= c.lam * ih2;

      for (let i = 0; i < this.npair; i++) { this.pairs[i].lt = 0; this.pairs[i].gap = Infinity; }
      for (let i = 0; i < nc; i++) { const c = cs[i], P = this.pairs[c.pid]; P.lt += c.ln;
        if (P.anc && !(P.lt > 0)) { c.a.toWorld(c.la, PA); if (c.b) c.b.toWorld(c.lb, PB); else { PB[0] = c.lb[0]; PB[1] = c.lb[1]; PB[2] = c.lb[2]; }
          const sep = (PA[0] - PB[0]) * c.n[0] + (PA[1] - PB[1]) * c.n[1] + (PA[2] - PB[2]) * c.n[2]; if (sep < P.gap) P.gap = sep; } }
      for (let i = 0; i < this.npair; i++) { const P = this.pairs[i]; if (P.anc && !(P.lt > 0) && P.gap > PART_GAP) { P.anc = 0; P.lf = 0; P.PT[0] = P.PT[1] = P.PT[2] = 0; P.PK[0] = P.PK[1] = P.PK[2] = 0; P.KS = 0; P.slip = 0; } }
      // ---- velocities from the move
      const ih = 1 / h;
      for (const b of bs) {
        if (b.fixed) continue;
        const o = b.off;
        S[o + 7] = (S[o] - b.xp[0]) * ih; S[o + 8] = (S[o + 1] - b.xp[1]) * ih; S[o + 9] = (S[o + 2] - b.xp[2]) * ih;
        // dq = q * qp^-1
        const qx = S[o + 3], qy = S[o + 4], qz = S[o + 5], qw = S[o + 6], px = -b.qp[0], py = -b.qp[1], pz = -b.qp[2], pw = b.qp[3];
        let dx = qw * px + qx * pw + qy * pz - qz * py, dy = qw * py - qx * pz + qy * pw + qz * px, dz = qw * pz + qx * py - qy * px + qz * pw;
        const dw = qw * pw - qx * px - qy * py - qz * pz, s = (dw >= 0 ? 2 : -2) * ih;
        S[o + 10] = dx * s; S[o + 11] = dy * s; S[o + 12] = dz * s;
        if (b.axleOf) { const A = b.axleOf; S[A.off] += h * (S[o + 10] * A.wa[0] + S[o + 11] * A.wa[1] + S[o + 12] * A.wa[2]); }
      }
      // ---- velocity pass: kinetic friction, restitution
      const gl = Math.sqrt(g[0] * g[0] + g[1] * g[1] + g[2] * g[2]);
      this._ksweep = 0;
      for (let i = 0; i < nc; i++) this._velNormal(cs[i], h, gl);

      for (let i = 0; i < this.npair; i++) { const P = this.pairs[i]; P.kspent = 0; P.tspent = 0; }
      for (let s = 0; s < this.velIters; s++) { this._kgave = 0; this._ksweep = s; this.velSweeps++;   // _ksweep: the first sweep (0) does exactly what the one pass did before
        // each later sweep first re-solves the normal speeds (the same _velNormal; a landing's extra grip is counted in the first sweep only):
        // swept friction alone pushed a light brick forward at its top face and back at its bottom face many times over (a couple), and only the
        // next substep's position pass answered it, so the brick rocked and was sometimes fired out from under the slab (b-job2/3: f-brick
        // 76,800 Hz, K 16, 652 N; the 2-brick couplet: 19.5 kN spike, 33.5 J from nowhere). Answered here, inside the velocity pass, it does not.
        if (s) for (let i = 0; i < nc; i++) this._velNormal(cs[i], h, gl);
        for (let i = 0; i < this.npair; i++) this._pairKinetic(this.pairs[i], h);
        if (!this._kgave) break; }
      if (this.discs) for (let i = 0; i < this.npair; i++) this._pairRoll(this.pairs[i], h);
      if (this.welds.length) this._weldsVel();
    }
    for (const m of this.motors) m.torque = m.sum / n; for (const gr of this.gears) gr.force = gr.sum / n; for (const c of this.cables) c.tension = c.sum / n;
    for (const b of bs) b.sync();
    this._poseColliders();
  }

  // ------------------------------------------------------------------------------------------ contact solving
  _vn(c) {   // relative normal velocity of the contact points (A minus B) along n
    const a = c.a, b = c.b, S = a.S, n = c.n;
    a.toWorld(c.la, PA); const oa = a.off;
    const rx = PA[0] - S[oa], ry = PA[1] - S[oa + 1], rz = PA[2] - S[oa + 2];
    let vx = S[oa + 7] + S[oa + 11] * rz - S[oa + 12] * ry, vy = S[oa + 8] + S[oa + 12] * rx - S[oa + 10] * rz, vz = S[oa + 9] + S[oa + 10] * ry - S[oa + 11] * rx;
    if (b) { b.toWorld(c.lb, PB); const ob = b.off, sx = PB[0] - S[ob], sy = PB[1] - S[ob + 1], sz = PB[2] - S[ob + 2];
      vx -= S[ob + 7] + S[ob + 11] * sz - S[ob + 12] * sy; vy -= S[ob + 8] + S[ob + 12] * sx - S[ob + 10] * sz; vz -= S[ob + 9] + S[ob + 10] * sy - S[ob + 11] * sx; }
    return vx * n[0] + vy * n[1] + vz * n[2];
  }
  /** generalised inverse mass of body b at world offset r along unit d */
  _w(b, rx, ry, rz, dx, dy, dz) {
    if (!b || b.fixed) return 0;
    const cx = ry * dz - rz * dy, cy = rz * dx - rx * dz, cz = rx * dy - ry * dx; b.iI(cx, cy, cz, V4);
    return b.invM + cx * V4[0] + cy * V4[1] + cz * V4[2];
  }
  /** apply a positional impulse p (world) at world offset r to body b (sign +1 / -1) */
  _push(b, rx, ry, rz, px, py, pz, sg) {
    if (!b || b.fixed) return;
    const S = b.S, o = b.off, im = b.invM * sg;
    S[o] += px * im; S[o + 1] += py * im; S[o + 2] += pz * im;
    b.iI(ry * pz - rz * py, rz * px - rx * pz, rx * py - ry * px, V4);
    qturn(S, o + 3, V4[0] * sg, V4[1] * sg, V4[2] * sg); b.sync();
  }
  _solveContact(c) {
    const a = c.a, b = c.b, n = c.n, S = a.S;
    a.toWorld(c.la, PA); if (b) b.toWorld(c.lb, PB); else { PB[0] = c.lb[0]; PB[1] = c.lb[1]; PB[2] = c.lb[2]; }
    const d = (PB[0] - PA[0]) * n[0] + (PB[1] - PA[1]) * n[1] + (PB[2] - PA[2]) * n[2] - c.allow;
    if (d <= 0) return;
    const oa = a.off, rAx = PA[0] - S[oa], rAy = PA[1] - S[oa + 1], rAz = PA[2] - S[oa + 2];
    let rBx = 0, rBy = 0, rBz = 0; if (b) { const ob = b.off; rBx = PB[0] - S[ob]; rBy = PB[1] - S[ob + 1]; rBz = PB[2] - S[ob + 2]; }
    const wsum = this._w(a, rAx, rAy, rAz, n[0], n[1], n[2]) + this._w(b, rBx, rBy, rBz, n[0], n[1], n[2]);
    if (wsum <= 0) return;
    const give = (a.give || 0) + (b && b.give ? b.give : 0), at = give ? give / (this._h * this._h) : 0;   // a give (m/N): the contact springs (The Weak Joint)
    const dl = at ? (d - at * c.ln) / (wsum + at) : d / wsum; c.ln += dl;
    this._push(a, rAx, rAy, rAz, n[0] * dl, n[1] * dl, n[2] * dl, 1); this._push(b, rBx, rBy, rBz, n[0] * dl, n[1] * dl, n[2] * dl, -1);
    c.rA[0] = rAx; c.rA[1] = rAy; c.rA[2] = rAz; c.rB[0] = rBx; c.rB[1] = rBy; c.rB[2] = rBz;
  }
  // ------------------------------------------------------------------------------------------ friction per touching pair
  _buildPairs() {
    const cs = this.pool; let i = 0;
    for (let p = 0; p < this.npair; p++) {
      let P = this.pairs[p]; if (!P) { P = { la: new Float64Array(3), lb: new Float64Array(3), n: new Float64Array(3), A0: new Float64Array(3), B0: new Float64Array(3), PT: new Float64Array(3), PK: new Float64Array(3) }; this.pairs[p] = P; }
      const c0 = cs[i]; P.a = c0.a; P.b = c0.b; P.pl = c0.pl;  P.ms = c0.ms; P.mk = c0.mk; P.n.set(c0.n); P.la.fill(0); P.lb.fill(0); P.PT.fill(0); P.PK.fill(0); P.KS = 0; P.slip = 0; P.lf = 0; P.anc = 0; let k = 0;
      for (; i < this.nc && cs[i].pid === p; i++, k++) { const c = cs[i]; for (let q = 0; q < 3; q++) { P.la[q] += c.la[q]; P.lb[q] += c.lb[q]; } }
      for (let q = 0; q < 3; q++) { P.la[q] /= k; P.lb[q] /= k; }
      // twist: how far out the patch reaches (0.6 x the corners' mean distance from the middle: about right for a loaded rectangle)
      let r = 0; for (let j = i - k; j < i; j++) { const c = cs[j], dx = c.la[0] - P.la[0], dy = c.la[1] - P.la[1], dz = c.la[2] - P.la[2]; r += Math.sqrt(dx * dx + dy * dy + dz * dz); }
      P.reff = 0.6 * r / k;
    }
  }

  _rebuildMid(S, rest, g) {
    const keep = new Map();
    for (let i = 0; i < this.npair; i++) { const P = this.pairs[i];
      let m = keep.get(P.a); if (!m) { m = new Map(); keep.set(P.a, m); }
      m.set(P.b || P.pl, { la: P.la.slice(), lb: P.lb.slice(), n: P.n.slice(), A0: P.A0.slice(), B0: P.B0.slice(), PT: P.PT.slice(), PK: P.PK.slice(),
        KS: P.KS, slip: P.slip, lf: P.lf, anc: P.anc, reff: P.reff }); }
    this._rebond(S); this._detect(rest, g); this._buildPairs();
    for (let i = 0; i < this.npair; i++) { const P = this.pairs[i], m = keep.get(P.a), o = m && m.get(P.b || P.pl); if (!o) continue;
      P.la.set(o.la); P.lb.set(o.lb); P.n.set(o.n); P.A0.set(o.A0); P.B0.set(o.B0); P.PT.set(o.PT); P.PK.set(o.PK);
      P.KS = o.KS; P.slip = o.slip; P.lf = o.lf; P.anc = o.anc; P.reff = o.reff; }
    this._markSearch(S);
    this.stats.midSearches = (this.stats.midSearches || 0) + 1;
  }

  _markSearch(S) {
    for (const b of this.bodies) { if (b.fixed) continue; const o = b.off; if (!b.sx) { b.sx = new Float64Array(3); b.sq = new Float64Array(4); }
      b.sx[0] = S[o]; b.sx[1] = S[o + 1]; b.sx[2] = S[o + 2]; b.sq[0] = S[o + 3]; b.sq[1] = S[o + 4]; b.sq[2] = S[o + 5]; b.sq[3] = S[o + 6]; }
  }

  _outran() {
    for (const b of this.bodies) { if (b.fixed || !b.touches || !b.sx) continue; const S = b.S, o = b.off;
      const dx = S[o] - b.sx[0], dy = S[o + 1] - b.sx[1], dz = S[o + 2] - b.sx[2];
      const qx = S[o + 3], qy = S[o + 4], qz = S[o + 5], qw = S[o + 6], px = -b.sq[0], py = -b.sq[1], pz = -b.sq[2], pw = b.sq[3];
      const vx = qw * px + qx * pw + qy * pz - qz * py, vy = qw * py - qx * pz + qy * pw + qz * px, vz = qw * pz + qx * py - qy * px + qz * pw;
      if (Math.sqrt(dx * dx + dy * dy + dz * dz) + 2 * b.rad * Math.sqrt(vx * vx + vy * vy + vz * vz) > this.margin * 0.5) return true; }
    return false;
  }
  _pairPoints(P) {   // world points of the patch middle on A (PA) and B (PB), offsets into P.rA / P.rB
    const a = P.a, b = P.b, S = a.S; a.toWorld(P.la, PA);
    if (b) b.toWorld(P.lb, PB); else { PB[0] = P.lb[0]; PB[1] = P.lb[1]; PB[2] = P.lb[2]; }
  }
  _pairStatic(P) {
    if (P.ln <= 0) return;
    P.lf += P.ln;
    const a = P.a, b = P.b, n = P.n, S = a.S;
    if (!P.anc) { this._prevWorld(a, P.la, P.A0); if (b) this._prevWorld(b, P.lb, P.B0); else P.B0.set(P.lb); P.anc = 1; }
    this._pairPoints(P);
    let dx = PA[0] - P.A0[0] - (PB[0] - P.B0[0]), dy = PA[1] - P.A0[1] - (PB[1] - P.B0[1]), dz = PA[2] - P.A0[2] - (PB[2] - P.B0[2]);
    const dn = dx * n[0] + dy * n[1] + dz * n[2]; dx -= dn * n[0]; dy -= dn * n[1]; dz -= dn * n[2];
    const tl = Math.sqrt(dx * dx + dy * dy + dz * dz); if (tl < TINY) return;
    const tx = dx / tl, ty = dy / tl, tz = dz / tl, oa = a.off;
    const rAx = PA[0] - S[oa], rAy = PA[1] - S[oa + 1], rAz = PA[2] - S[oa + 2];
    let rBx = 0, rBy = 0, rBz = 0; if (b) { const ob = b.off; rBx = PB[0] - S[ob]; rBy = PB[1] - S[ob + 1]; rBz = PB[2] - S[ob + 2]; }
    const wt = this._w(a, rAx, rAy, rAz, tx, ty, tz) + this._w(b, rBx, rBy, rBz, tx, ty, tz); if (wt <= 0) return;
    const lt = tl / wt, sx = P.PT[0] + tx * lt, sy = P.PT[1] + ty * lt, sz = P.PT[2] + tz * lt;

    const ob = this.oneBudget && !this._joinedPair(P);
    if (Math.hypot(sx, sy, sz) + (ob ? P.KS || 0 : 0) >= P.ms * P.lf) { P.slip = 1; return; }   // more than the grip: it slides (kinetic, in the velocity pass)
    P.PT[0] = sx; P.PT[1] = sy; P.PT[2] = sz;
    this._push(a, rAx, rAy, rAz, -tx * lt, -ty * lt, -tz * lt, 1); this._push(b, rBx, rBy, rBz, -tx * lt, -ty * lt, -tz * lt, -1);
  }
  _joinedPair(P) { const a = P.a, b = P.b; if (!(b && this.joinedPairs && this.joinedPairs.has(a.uid < b.uid ? a.uid + ':' + b.uid : b.uid + ':' + a.uid))) return false;

    for (const c of this.custom) if (!c.out && !c.broken && c.b && c.a !== c.b && ((c.a === a && c.b === b) || (c.a === b && c.b === a))) return true; return false; }
  _pairKinetic(P, h) {
    if (P.ln <= 0 && P.lv <= 0) return;
    const a = P.a, b = P.b, n = P.n, S = a.S, oa = a.off;
    this._pairPoints(P);
    const rAx = PA[0] - S[oa], rAy = PA[1] - S[oa + 1], rAz = PA[2] - S[oa + 2];
    let vx = S[oa + 7] + S[oa + 11] * rAz - S[oa + 12] * rAy, vy = S[oa + 8] + S[oa + 12] * rAx - S[oa + 10] * rAz, vz = S[oa + 9] + S[oa + 10] * rAy - S[oa + 11] * rAx;
    let rBx = 0, rBy = 0, rBz = 0, wn = S[oa + 10] * n[0] + S[oa + 11] * n[1] + S[oa + 12] * n[2];
    if (b) { const ob = b.off; rBx = PB[0] - S[ob]; rBy = PB[1] - S[ob + 1]; rBz = PB[2] - S[ob + 2];
      vx -= S[ob + 7] + S[ob + 11] * rBz - S[ob + 12] * rBy; vy -= S[ob + 8] + S[ob + 12] * rBx - S[ob + 10] * rBz; vz -= S[ob + 9] + S[ob + 10] * rBy - S[ob + 11] * rBx;
      wn -= S[ob + 10] * n[0] + S[ob + 11] * n[1] + S[ob + 12] * n[2]; }
    const vn = vx * n[0] + vy * n[1] + vz * n[2], tx = vx - vn * n[0], ty = vy - vn * n[1], tz = vz - vn * n[2], vt = Math.sqrt(tx * tx + ty * ty + tz * tz);
    const full = P.mk * (P.ln / h + P.lv);   // the most friction may give this substep: mu_k |f_n| h, f_n = ln / h^2 (+ a landing's push)

    let grip = full; if (this._ksweep && P.kspent) { grip = full - P.kspent; if (!(grip > 0)) grip = 0; }
    if (vt > TINY) {
      const ux = tx / vt, uy = ty / vt, uz = tz / vt, wt = this._w(a, rAx, rAy, rAz, ux, uy, uz) + this._w(b, rBx, rBy, rBz, ux, uy, uz);
      if (wt > 0 && (grip > 0 || !this._ksweep)) { let p = Math.min(grip, vt / wt); P.kspent += p; if (p !== 0) this._kgave = 1;
        if (this.oneBudget && P.anc && P.PK && !this._joinedPair(P)) {   // kinetic hold while this frame's grip is anchored counts toward the same mu_s budget (see _pairStatic)
          P.KS = (P.KS || 0) + p * h; }
        this._impulse(a, rAx, rAy, rAz, -ux * p, -uy * p, -uz * p, 1); this._impulse(b, rBx, rBy, rBz, -ux * p, -uy * p, -uz * p, -1); }
    }
    // twist about the normal: the patch drags against turning, up to grip x its reach
    if (wn > TINY || wn < -TINY) {
      let wa = 0, wb = 0; if (!a.fixed) { a.iI(n[0], n[1], n[2], V1); wa = n[0] * V1[0] + n[1] * V1[1] + n[2] * V1[2]; }
      if (b && !b.fixed) { b.iI(n[0], n[1], n[2], V2); wb = n[0] * V2[0] + n[1] * V2[1] + n[2] * V2[2]; }

      let tmax = full * P.reff; if (this._ksweep && P.tspent) { tmax -= P.tspent; if (!(tmax > 0)) tmax = 0; }
      if (wa + wb > 0 && (tmax > 0 || !this._ksweep)) { let t = Math.abs(wn) / (wa + wb); if (t > tmax) t = tmax; P.tspent += t; if (t !== 0) this._kgave = 1; if (wn > 0) t = -t;
        if (wa) { S[oa + 10] += V1[0] * t; S[oa + 11] += V1[1] * t; S[oa + 12] += V1[2] * t; }
        if (wb) { const ob = b.off; S[ob + 10] -= V2[0] * t; S[ob + 11] -= V2[1] * t; S[ob + 12] -= V2[2] * t; } }
    }
  }
  /** ROLLING RESISTANCE of a disc (its option roll = the rolling-resistance coefficient Crr, 0 = none, the default): a moment
   *  Crr x N x r about its middle against its rolling (its spin across the contact normal), never more than stops it. The floor's grip then
   *  slows its travel too. A dial, not a law: Crr depends on both surfaces (a GAP when unsourced). */
  _pairRoll(P, h) {
    if (P.ln <= 0) return; const a = P.a; if (a.shape !== 'disc' || !a.roll) return;
    const S = a.S, o = a.off, n = P.n, wx = S[o + 10], wy = S[o + 11], wz = S[o + 12], wn = wx * n[0] + wy * n[1] + wz * n[2];
    const tx = wx - wn * n[0], ty = wy - wn * n[1], tz = wz - wn * n[2], wt = Math.sqrt(tx * tx + ty * ty + tz * tz); if (wt < TINY) return;
    const M = a.roll * (P.ln / h) / h * a.r;   // N = ln / h^2 (this substep's push), M = Crr N r; impulse M h
    a.iI(tx / wt, ty / wt, tz / wt, V1); const k = V1[0] * tx / wt + V1[1] * ty / wt + V1[2] * tz / wt; let dw = M * h * k; if (dw > wt) dw = wt;
    const s = dw / k; S[o + 10] -= V1[0] * s; S[o + 11] -= V1[1] * s; S[o + 12] -= V1[2] * s;
  }
  _prevWorld(b, l, out) {   // where local point l was at the start of this substep (a patch's anchor is taken there when it first touches)
    const q = b.qp, x = b.xp, m = T; rotM(q, 0, m);
    out[0] = x[0] + m[0] * l[0] + m[3] * l[1] + m[6] * l[2]; out[1] = x[1] + m[1] * l[0] + m[4] * l[1] + m[7] * l[2]; out[2] = x[2] + m[2] * l[0] + m[5] * l[1] + m[8] * l[2]; return out;
  }
  /** relative velocity of the contact points (A minus B) into VR, offsets into c.rA / c.rB */
  _relVel(c) {
    const a = c.a, b = c.b, S = a.S, oa = a.off;
    a.toWorld(c.la, PA);
    const rAx = PA[0] - S[oa], rAy = PA[1] - S[oa + 1], rAz = PA[2] - S[oa + 2];
    let vx = S[oa + 7] + S[oa + 11] * rAz - S[oa + 12] * rAy, vy = S[oa + 8] + S[oa + 12] * rAx - S[oa + 10] * rAz, vz = S[oa + 9] + S[oa + 10] * rAy - S[oa + 11] * rAx;
    let rBx = 0, rBy = 0, rBz = 0;
    if (b) { b.toWorld(c.lb, PB); const ob = b.off; rBx = PB[0] - S[ob]; rBy = PB[1] - S[ob + 1]; rBz = PB[2] - S[ob + 2];
      vx -= S[ob + 7] + S[ob + 11] * rBz - S[ob + 12] * rBy; vy -= S[ob + 8] + S[ob + 12] * rBx - S[ob + 10] * rBz; vz -= S[ob + 9] + S[ob + 10] * rBy - S[ob + 11] * rBx; }
    c.rA[0] = rAx; c.rA[1] = rAy; c.rA[2] = rAz; c.rB[0] = rBx; c.rB[1] = rBy; c.rB[2] = rBz; VR[0] = vx; VR[1] = vy; VR[2] = vz;
  }
  /** velocity pass, part 1 (by turns): the normal speed -> 0, or the bounce */
  _velNormal(c, h, gl) {
    if (c.ln <= 0) return;
    if (c.a.give || (c.b && c.b.give)) return;   // a springy contact keeps its own rebound
    this._relVel(c); const n = c.n, vn = VR[0] * n[0] + VR[1] * n[1] + VR[2] * n[2], rA = c.rA, rB = c.rB;
    const e = Math.abs(c.vn0) <= 2 * gl * h ? 0 : c.e, target = -e * c.vn0 > 0 ? -e * c.vn0 : 0, dv = target - vn;
    if (dv > -TINY && dv < TINY) return;
    const ws = this._w(c.a, rA[0], rA[1], rA[2], n[0], n[1], n[2]) + this._w(c.b, rB[0], rB[1], rB[2], n[0], n[1], n[2]); if (ws <= 0) return;
    const pn = dv / ws;
    if (pn > 0 && -c.vn0 > 2 * gl * h && !this._ksweep) { const P = this.pairs[c.pid]; P.lv += pn; P.lf += pn * h; }
    if (this._ksweep) this._kgave = 1;
    this._impulse(c.a, rA[0], rA[1], rA[2], n[0] * pn, n[1] * pn, n[2] * pn, 1); this._impulse(c.b, rB[0], rB[1], rB[2], n[0] * pn, n[1] * pn, n[2] * pn, -1);
  }
  _impulse(b, rx, ry, rz, px, py, pz, sg) {
    if (!b || b.fixed) return;
    const S = b.S, o = b.off, im = b.invM * sg;
    S[o + 7] += px * im; S[o + 8] += py * im; S[o + 9] += pz * im;
    b.iI(ry * pz - rz * py, rz * px - rx * pz, rx * py - ry * px, V4);
    S[o + 10] += V4[0] * sg; S[o + 11] += V4[1] * sg; S[o + 12] += V4[2] * sg;
  }

  // ------------------------------------------------------------------------------------------ joints
  _solveAxle(A) {
    const b = A.body; if (b.fixed) return;
    const S = b.S, o = b.off;
    b.toWorld(A.at, PA);
    let cx = PA[0] - A.world[0], cy = PA[1] - A.world[1], cz = PA[2] - A.world[2];
    let cl = Math.sqrt(cx * cx + cy * cy + cz * cz);
    if (cl > TINY) {
      const nx = cx / cl, ny = cy / cl, nz = cz / cl, rx = PA[0] - S[o], ry = PA[1] - S[o + 1], rz = PA[2] - S[o + 2];
      const ww = this._w(b, rx, ry, rz, nx, ny, nz); if (ww > 0) { const dl = cl / ww; this._push(b, rx, ry, rz, -nx * dl, -ny * dl, -nz * dl, 1); }
    }
    // axis: turn the body's axis back onto the world axis
    const m = b.R, x = A.axis, bx = m[0] * x[0] + m[3] * x[1] + m[6] * x[2], by = m[1] * x[0] + m[4] * x[1] + m[7] * x[2], bz = m[2] * x[0] + m[5] * x[1] + m[8] * x[2];
    const wa = A.wa, ex = by * wa[2] - bz * wa[1], ey = bz * wa[0] - bx * wa[2], ez = bx * wa[1] - by * wa[0];
    const el = Math.sqrt(ex * ex + ey * ey + ez * ez);
    if (el > TINY) { const ux = ex / el, uy = ey / el, uz = ez / el; b.iI(ux, uy, uz, V1); const ww = ux * V1[0] + uy * V1[1] + uz * V1[2];
      if (ww > 0) { const dl = el / ww; qturn(S, o + 3, V1[0] * dl, V1[1] * dl, V1[2] * dl); b.sync(); } }
  }
  _dtheta(b, ax) {   // the substep's turn of body b about the (world) axis ax
    const S = b.S, o = b.off, qx = S[o + 3], qy = S[o + 4], qz = S[o + 5], qw = S[o + 6], px = -b.qp[0], py = -b.qp[1], pz = -b.qp[2], pw = b.qp[3];
    const dx = qw * px + qx * pw + qy * pz - qz * py, dy = qw * py - qx * pz + qy * pw + qz * px, dz = qw * pz + qx * py - qy * px + qz * pw, dw = qw * pw - qx * px - qy * py - qz * pz;
    return (dw >= 0 ? 2 : -2) * (dx * ax[0] + dy * ax[1] + dz * ax[2]);
  }
  _solveGear(G, h, t) {
    // A gear on a running motor is held by the motor (it does not give) until the motor's torque limit: then it gives. Solving it that
    // way (instead of a light gear between a motor and a heavy load, all by turns) makes the train settle at once (Nov 21: by turns,
    // 64 passes still let the big gear sag 3 degrees and read the torque 6 % low).
    const a = G.a, b = G.b, ax = a.axleOf ? a.axleOf.wa : [0, 0, 1], bx = b.axleOf ? b.axleOf.wa : ax;
    const C = G.ra * this._dtheta(a, ax) + G.s * G.rb * this._dtheta(b, bx);
    a.iI(ax[0], ax[1], ax[2], V1); b.iI(bx[0], bx[1], bx[2], V2);
    const Ma = a.motorOf && t >= a.motorOf.from ? a.motorOf : null, Mb = b.motorOf && t >= b.motorOf.from ? b.motorOf : null, lim2 = h * h;
    const holdA = Ma && Math.abs(Ma.lam) < Ma.max * lim2, holdB = Mb && Math.abs(Mb.lam) < Mb.max * lim2;
    const wa = a.fixed || holdA ? 0 : G.ra * G.ra * (ax[0] * V1[0] + ax[1] * V1[1] + ax[2] * V1[2]), wb = b.fixed || holdB ? 0 : G.rb * G.rb * (bx[0] * V2[0] + bx[1] * V2[1] + bx[2] * V2[2]);
    if (wa + wb <= 0) return;
    const dl = -C / (wa + wb); G.lam += dl;
    this._gearSide(a, Ma, holdA, G.ra * dl, V1, lim2);
    this._gearSide(b, Mb, holdB, G.s * G.rb * dl, V2, lim2);
  }
  _gearSide(g, M, hold, P, Vi, lim2) {   // P: the turn-impulse the mesh gives gear g along its axle
    if (g.fixed) return;
    let net = P;
    if (hold) { const L = M.lam, Ln = L - P, lim = M.max * lim2, Lc = Ln > lim ? lim : Ln < -lim ? -lim : Ln; M.lam = Lc; net = Lc - Ln; if (net === 0) return; }
    qturn(g.S, g.off + 3, Vi[0] * net, Vi[1] * net, Vi[2] * net); g.sync();
  }
  _solveMotor(M, h, t) {
    const b = M.body; if (b.fixed || t < M.from) return;
    const ax = b.axleOf ? b.axleOf.wa : [0, 0, 1];
    const C = this._dtheta(b, ax) - (typeof M.speed === 'function' ? M.speed(t) : M.speed) * h;
    b.iI(ax[0], ax[1], ax[2], V1); const ww = ax[0] * V1[0] + ax[1] * V1[1] + ax[2] * V1[2]; if (ww <= 0) return;
    const lim = M.max * h * h; let tot = M.lam - C / ww; if (tot > lim) tot = lim; else if (tot < -lim) tot = -lim;
    const dl = tot - M.lam; M.lam = tot;
    qturn(b.S, b.off + 3, V1[0] * dl, V1[1] * dl, V1[2] * dl); b.sync();
  }
  _solveCable(Cb, h) {
    const a = Cb.a, b = Cb.b, S = a.S;
    a.toWorld(Cb.pa, PA); if (b) b.toWorld(Cb.pb, PB); else { PB[0] = Cb.pb[0]; PB[1] = Cb.pb[1]; PB[2] = Cb.pb[2]; }
    const dx = PA[0] - PB[0], dy = PA[1] - PB[1], dz = PA[2] - PB[2], d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (d <= Cb.length || d < TINY) return;
    const nx = dx / d, ny = dy / d, nz = dz / d, C = d - Cb.length;
    const oa = a.off, rAx = PA[0] - S[oa], rAy = PA[1] - S[oa + 1], rAz = PA[2] - S[oa + 2];
    let rBx = 0, rBy = 0, rBz = 0; if (b) { const ob = b.off; rBx = PB[0] - S[ob]; rBy = PB[1] - S[ob + 1]; rBz = PB[2] - S[ob + 2]; }
    const alpha = Cb.EA === Infinity ? 0 : Cb.length / Cb.EA / (h * h);
    const ws = this._w(a, rAx, rAy, rAz, nx, ny, nz) + this._w(b, rBx, rBy, rBz, nx, ny, nz); if (ws + alpha <= 0) return;
    const dl = (-C - alpha * Cb.lam) / (ws + alpha); Cb.lam += dl;
    this._push(a, rAx, rAy, rAz, nx * dl, ny * dl, nz * dl, 1); this._push(b, rBx, rBy, rBz, nx * dl, ny * dl, nz * dl, -1);
  }

  // ============================================================================================ finding contacts (once a frame)
  _new(a, b, nx, ny, nz) {
    let c = this.pool[this.nc]; if (!c) { c = new Contact(); this.pool[this.nc] = c; }
    this.nc++; c.a = a; c.b = b; c.pl = b ? null : this._plane;  c.pid = this.npair; c.n[0] = nx; c.n[1] = ny; c.n[2] = nz; c.ln = 0; c.disc = 0; c.allow = 0;
    // friction and bounce of the pair
    const pb = b || this._plane;
    const r = this.mix ? this.mix(a, pb) : null;
    if (r) { c.ms = r.ms; c.mk = r.mk; c.e = r.e; }
    else { c.ms = Math.sqrt(a.muS * pb.muS); c.mk = Math.sqrt(a.muK * pb.muK); c.e = a.e > pb.e ? a.e : pb.e; }
    return c;
  }
  _speed(b) { const S = b.S, o = b.off; return Math.sqrt(S[o + 7] * S[o + 7] + S[o + 8] * S[o + 8] + S[o + 9] * S[o + 9]) + b.rad * Math.sqrt(S[o + 10] * S[o + 10] + S[o + 11] * S[o + 11] + S[o + 12] * S[o + 12]); }
  _detect(dt, g) {
    this.nc = 0; this.contacts = this.pool; this.npair = 0;
    const bs = this.bodies, gl = Math.sqrt(g[0] * g[0] + g[1] * g[1] + g[2] * g[2]);
    for (const b of bs) b.spd = b.fixed ? 0 : this._speed(b) * dt + gl * dt * dt;
    for (let i = 0; i < bs.length; i++) {
      const A = bs[i];
      if (!A.touches) continue;
      if (!A.fixed) for (const P of this.planes) { this._plane = P; this._bodyPlane(A, P, this.margin + A.spd); this._closePair(); }
      for (let j = i + 1; j < bs.length; j++) {
        const B = bs[j]; if ((A.fixed && B.fixed) || !B.touches) continue;
        if (this.bonded.size || this.apart.size) { const kk = A.uid < B.uid ? A.uid + ':' + B.uid : B.uid + ':' + A.uid; if (this.bonded.get(kk) > 0 || this.apart.has(kk)) continue; }   // held by an unbroken weld, or told apart: no contact
        const mg = this.margin + A.spd + B.spd, S = A.S, oa = A.off, ob = B.off;
        const gw = this.gracePairs && this.gracePairs.size ? this.gracePairs.get(A.uid < B.uid ? A.uid + ':' + B.uid : B.uid + ':' + A.uid) : null, nc0 = this.nc;
        const dx = S[oa] - S[ob], dy = S[oa + 1] - S[ob + 1], dz = S[oa + 2] - S[ob + 2], rr = A.rad + B.rad + mg;
        if (dx * dx + dy * dy + dz * dz > rr * rr) { if (gw) this._grace(gw, nc0); continue; }
        this.stats.pairs++;
        // the dynamic one is A in the record when one is fixed (so B is the fixed one)
        const a = A.fixed ? B : A, b = A.fixed ? A : B;
        if (a.shape === 'disc' || b.shape === 'disc') { if (a.shape !== 'sphere' && b.shape !== 'sphere') this._discPair(a, b, mg); }   // disc vs sphere: not made (no use yet)
        else if (a.shape === 'box' && b.shape === 'box') this._boxBox(a, b, mg);
        else if (a.shape === 'sphere' && b.shape === 'sphere') this._sphereSphere(a, b, mg);
        else if (a.shape === 'sphere') this._sphereBox(a, b, mg, 1);
        else this._sphereBox(b, a, mg, -1);
        if (gw) this._grace(gw, nc0);
        this._closePair();
      }
    }
    this.stats.contacts = this.nc;
  }

  _grace(ws, nc0) { let g = 0; for (const wd of ws) g = Math.max(g, wd.a.S[wd.off + wd.gs]); let gn = 0;
    for (let i = nc0; i < this.nc; i++) { const c = this.pool[i]; c.a.toWorld(c.la, PA); if (c.b) c.b.toWorld(c.lb, PB); else { PB[0] = c.lb[0]; PB[1] = c.lb[1]; PB[2] = c.lb[2]; }
      const d0 = (PB[0] - PA[0]) * c.n[0] + (PB[1] - PA[1]) * c.n[1] + (PB[2] - PA[2]) * c.n[2]; c.allow = Math.min(g, Math.max(0, d0)); if (c.allow > gn) gn = c.allow; }
    for (const wd of ws) wd.a.S[wd.off + wd.gs] = gn; }
  _closePair() { if (this.nc && this.pool[this.nc - 1].pid === this.npair) { this.npair++; } }
  _bodyPlane(A, P, mg) {
    const n = P.n, S = A.S, o = A.off;
    if (A.shape === 'sphere') { const dist = n[0] * S[o] + n[1] * S[o + 1] + n[2] * S[o + 2] - P.d - A.r; if (dist > mg) return;
      const c = this._new(A, null, n[0], n[1], n[2]); this._localA(A, S[o] - n[0] * A.r, S[o + 1] - n[1] * A.r, S[o + 2] - n[2] * A.r, c.la);
      c.lb[0] = S[o] - n[0] * (A.r + dist); c.lb[1] = S[o + 1] - n[1] * (A.r + dist); c.lb[2] = S[o + 2] - n[2] * (A.r + dist); c.sph = A.rolls ? 1 : 0; c.pd = P.d; return; }
    if (A.shape === 'disc') { this._discPlane(A, P, mg); return; }
    // box: its corners within the margin, deepest 4
    const m = A.R, h = A.h; let k = 0;
    for (let i = 0; i < 8; i++) {
      const lx = i & 1 ? h[0] : -h[0], ly = i & 2 ? h[1] : -h[1], lz = i & 4 ? h[2] : -h[2];
      const wx = S[o] + m[0] * lx + m[3] * ly + m[6] * lz, wy = S[o + 1] + m[1] * lx + m[4] * ly + m[7] * lz, wz = S[o + 2] + m[2] * lx + m[5] * ly + m[8] * lz;
      const dist = n[0] * wx + n[1] * wy + n[2] * wz - P.d;
      if (dist > mg) continue;
      T[5 * k] = dist; T[5 * k + 1] = i; T[5 * k + 2] = wx; T[5 * k + 3] = wy; T[5 * k + 4] = wz; k++;
    }
    const keep = this._deepest(k, 4);
    for (let q = 0; q < keep; q++) { const dist = T[5 * q], i = T[5 * q + 1], c = this._new(A, null, n[0], n[1], n[2]);
      c.la[0] = i & 1 ? h[0] : -h[0]; c.la[1] = i & 2 ? h[1] : -h[1]; c.la[2] = i & 4 ? h[2] : -h[2];
      c.lb[0] = T[5 * q + 2] - n[0] * dist; c.lb[1] = T[5 * q + 3] - n[1] * dist; c.lb[2] = T[5 * q + 4] - n[2] * dist; }
  }
  _deepest(k, max) {   // sort the k records in T (5 numbers, first = distance) by distance, ties by corner index; keep max
    for (let i = 1; i < k; i++) for (let j = i; j > 0 && (T[5 * j] < T[5 * (j - 1)] || (T[5 * j] === T[5 * (j - 1)] && T[5 * j + 1] < T[5 * (j - 1) + 1])); j--)
      for (let q = 0; q < 5; q++) { const t = T[5 * j + q]; T[5 * j + q] = T[5 * (j - 1) + q]; T[5 * (j - 1) + q] = t; }
    return k < max ? k : max;
  }
  _localA(b, wx, wy, wz, out) { const S = b.S, o = b.off, m = b.R, dx = wx - S[o], dy = wy - S[o + 1], dz = wz - S[o + 2];
    out[0] = m[0] * dx + m[1] * dy + m[2] * dz; out[1] = m[3] * dx + m[4] * dy + m[5] * dz; out[2] = m[6] * dx + m[7] * dy + m[8] * dz; return out; }
  _sphereSphere(a, b, mg) {
    const S = a.S, oa = a.off, ob = b.off, dx = S[oa] - S[ob], dy = S[oa + 1] - S[ob + 1], dz = S[oa + 2] - S[ob + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (d - a.r - b.r > mg || d < TINY) return;
    const nx = dx / d, ny = dy / d, nz = dz / d, c = this._new(a, b, nx, ny, nz);
    this._localA(a, S[oa] - nx * a.r, S[oa + 1] - ny * a.r, S[oa + 2] - nz * a.r, c.la); this._localA(b, S[ob] + nx * b.r, S[ob + 1] + ny * b.r, S[ob + 2] + nz * b.r, c.lb);
  }
  _sphereBox(s, bx, mg, order) {   // order 1: sphere is the record's A; -1: the box is A (sphere fixed)
    const S = s.S, os = s.off;
    this._localA(bx, S[os], S[os + 1], S[os + 2], V1);
    const h = bx.h; let cx = V1[0] < -h[0] ? -h[0] : V1[0] > h[0] ? h[0] : V1[0], cy = V1[1] < -h[1] ? -h[1] : V1[1] > h[1] ? h[1] : V1[1], cz = V1[2] < -h[2] ? -h[2] : V1[2] > h[2] ? h[2] : V1[2];
    let lx, ly, lz, d;
    if (cx === V1[0] && cy === V1[1] && cz === V1[2]) {   // centre inside: out by the nearest face
      const fx = h[0] - Math.abs(V1[0]), fy = h[1] - Math.abs(V1[1]), fz = h[2] - Math.abs(V1[2]);
      lx = 0; ly = 0; lz = 0; if (fx <= fy && fx <= fz) { lx = V1[0] < 0 ? -1 : 1; cx = lx * h[0]; } else if (fy <= fz) { ly = V1[1] < 0 ? -1 : 1; cy = ly * h[1]; } else { lz = V1[2] < 0 ? -1 : 1; cz = lz * h[2]; }
      d = -Math.min(fx, fy, fz);
    } else { lx = V1[0] - cx; ly = V1[1] - cy; lz = V1[2] - cz; d = Math.sqrt(lx * lx + ly * ly + lz * lz); lx /= d; ly /= d; lz /= d; }
    if (d - s.r > mg) return;
    const m = bx.R, nx = m[0] * lx + m[3] * ly + m[6] * lz, ny = m[1] * lx + m[4] * ly + m[7] * lz, nz = m[2] * lx + m[5] * ly + m[8] * lz;   // box -> sphere
    const ob = bx.off, px = S[ob] + m[0] * cx + m[3] * cy + m[6] * cz, py = S[ob + 1] + m[1] * cx + m[4] * cy + m[7] * cz, pz = S[ob + 2] + m[2] * cx + m[5] * cy + m[8] * cz;
    if (order === 1) { const c = this._new(s, bx, nx, ny, nz); this._localA(s, S[os] - nx * s.r, S[os + 1] - ny * s.r, S[os + 2] - nz * s.r, c.la); c.lb[0] = cx; c.lb[1] = cy; c.lb[2] = cz; }
    else { const c = this._new(bx, s, -nx, -ny, -nz); c.la[0] = cx; c.la[1] = cy; c.la[2] = cz; this._localA(s, S[os] - nx * s.r, S[os + 1] - ny * s.r, S[os + 2] - nz * s.r, c.lb); }
  }

  // ---- box against box: separating axes, then the manifold
  _boxBox(A, B, mg) {
    const S = A.S, oa = A.off, ob = B.off, ma = A.R, mb = B.R, ha = A.h, hb = B.h;
    const dx = S[ob] - S[oa], dy = S[ob + 1] - S[oa + 1], dz = S[ob + 2] - S[oa + 2];   // A -> B
    // C[i][j] = uA_i . uB_j
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) T[3 * i + j] = ma[3 * i] * mb[3 * j] + ma[3 * i + 1] * mb[3 * j + 1] + ma[3 * i + 2] * mb[3 * j + 2];
    const absC = (i, j) => { const v = T[3 * i + j]; return (v < 0 ? -v : v) + 1e-9; };
    let bestA = -Infinity, ia = -1, bestB = -Infinity, ib = -1;
    for (let i = 0; i < 3; i++) {   // A's faces
      const ux = ma[3 * i], uy = ma[3 * i + 1], uz = ma[3 * i + 2], dd = dx * ux + dy * uy + dz * uz;
      const s = (dd < 0 ? -dd : dd) - (ha[i] + hb[0] * absC(i, 0) + hb[1] * absC(i, 1) + hb[2] * absC(i, 2));
      if (s > mg) return; if (s > bestA) { bestA = s; ia = i; }
    }
    for (let j = 0; j < 3; j++) {   // B's faces
      const ux = mb[3 * j], uy = mb[3 * j + 1], uz = mb[3 * j + 2], dd = dx * ux + dy * uy + dz * uz;
      const s = (dd < 0 ? -dd : dd) - (hb[j] + ha[0] * absC(0, j) + ha[1] * absC(1, j) + ha[2] * absC(2, j));
      if (s > mg) return; if (s > bestB) { bestB = s; ib = j; }
    }
    let bestE = -Infinity, ei = -1, ej = -1, ex = 0, ey = 0, ez = 0;
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {   // edge x edge
      let lx = ma[3 * i + 1] * mb[3 * j + 2] - ma[3 * i + 2] * mb[3 * j + 1], ly = ma[3 * i + 2] * mb[3 * j] - ma[3 * i] * mb[3 * j + 2], lz = ma[3 * i] * mb[3 * j + 1] - ma[3 * i + 1] * mb[3 * j];
      const l = Math.sqrt(lx * lx + ly * ly + lz * lz); if (l < 1e-5) continue; lx /= l; ly /= l; lz /= l;
      let ra = 0, rb = 0;
      for (let k = 0; k < 3; k++) { const pa = ma[3 * k] * lx + ma[3 * k + 1] * ly + ma[3 * k + 2] * lz, pb = mb[3 * k] * lx + mb[3 * k + 1] * ly + mb[3 * k + 2] * lz; ra += ha[k] * (pa < 0 ? -pa : pa); rb += hb[k] * (pb < 0 ? -pb : pb); }
      const dd = dx * lx + dy * ly + dz * lz, s = (dd < 0 ? -dd : dd) - ra - rb;
      if (s > mg) return; if (s > bestE) { bestE = s; ei = i; ej = j; const sg = dd < 0 ? -1 : 1; ex = lx * sg; ey = ly * sg; ez = lz * sg; }
    }
    // prefer faces (Catto's tolerances): an edge axis wins only if clearly better
    const tol = 0.0005, useA = !(bestB > 0.95 * bestA + tol), faceBest = useA ? bestA : bestB;
    if (ei >= 0 && bestE > 0.95 * faceBest + tol) { this._edgeEdge(A, B, ei, ej, ex, ey, ez, mg); return; }
    if (useA) this._faceClip(A, B, ia, mg, true); else this._faceClip(B, A, ib, mg, false);
  }
  /** Reference face: box R's axis i (on the side facing box I). Incident: I's face most against it. refIsA: R is the record's A. */
  _faceClip(R, I, i, mg, refIsA) {
    const S = R.S, or = R.off, oi = I.off, mr = R.R, mi = I.R, hr = R.h, hi = I.h;
    const vx = S[oi] - S[or], vy = S[oi + 1] - S[or + 1], vz = S[oi + 2] - S[or + 2];
    const sg = vx * mr[3 * i] + vy * mr[3 * i + 1] + vz * mr[3 * i + 2] < 0 ? -1 : 1;
    const nx = mr[3 * i] * sg, ny = mr[3 * i + 1] * sg, nz = mr[3 * i + 2] * sg;   // reference normal, R -> I
    // incident face
    let best = -1, j = 0, t = 1;
    for (let q = 0; q < 3; q++) { const p = mi[3 * q] * nx + mi[3 * q + 1] * ny + mi[3 * q + 2] * nz, a = p < 0 ? -p : p; if (a > best) { best = a; j = q; t = p > 0 ? -1 : 1; } }
    const k1 = (j + 1) % 3, k2 = (j + 2) % 3;
    const fcx = S[oi] + mi[3 * j] * hi[j] * t, fcy = S[oi + 1] + mi[3 * j + 1] * hi[j] * t, fcz = S[oi + 2] + mi[3 * j + 2] * hi[j] * t;
    // 4 corners of the incident face into poly (P: up to 16 points x 3) in T[16..]
    const P = POLY, Q = POLY2; let np = 0;
    for (const [s1, s2] of SIGNS) {
      P[3 * np] = fcx + mi[3 * k1] * hi[k1] * s1 + mi[3 * k2] * hi[k2] * s2; P[3 * np + 1] = fcy + mi[3 * k1 + 1] * hi[k1] * s1 + mi[3 * k2 + 1] * hi[k2] * s2; P[3 * np + 2] = fcz + mi[3 * k1 + 2] * hi[k1] * s1 + mi[3 * k2 + 2] * hi[k2] * s2; np++;
    }
    // clip by the reference face's 4 side planes
    const r1 = (i + 1) % 3, r2 = (i + 2) % 3;
    let src = P, dst = Q;
    for (const [ax, sgn] of [[r1, 1], [r1, -1], [r2, 1], [r2, -1]]) {
      const ux = mr[3 * ax] * sgn, uy = mr[3 * ax + 1] * sgn, uz = mr[3 * ax + 2] * sgn, off = ux * S[or] + uy * S[or + 1] + uz * S[or + 2] + hr[ax];
      let m = 0;
      for (let p = 0; p < np; p++) {
        const q = (p + 1) % np, ax0 = src[3 * p], ay0 = src[3 * p + 1], az0 = src[3 * p + 2], bx0 = src[3 * q], by0 = src[3 * q + 1], bz0 = src[3 * q + 2];
        const da = ux * ax0 + uy * ay0 + uz * az0 - off, db = ux * bx0 + uy * by0 + uz * bz0 - off;
        if (da <= 0) { dst[3 * m] = ax0; dst[3 * m + 1] = ay0; dst[3 * m + 2] = az0; m++; }
        if ((da < 0 && db > 0) || (da > 0 && db < 0)) { const f = da / (da - db); dst[3 * m] = ax0 + (bx0 - ax0) * f; dst[3 * m + 1] = ay0 + (by0 - ay0) * f; dst[3 * m + 2] = az0 + (bz0 - az0) * f; m++; }
      }
      np = m; const tmp = src; src = dst; dst = tmp; if (!np) return;
    }
    // keep the points below the reference face (within the margin); depth = how far below
    const face = nx * S[or] + ny * S[or + 1] + nz * S[or + 2] + hr[i];
    let k = 0;
    for (let p = 0; p < np; p++) { const depth = face - (nx * src[3 * p] + ny * src[3 * p + 1] + nz * src[3 * p + 2]); if (depth < -mg) continue;
      KEEP[4 * k] = -depth; KEEP[4 * k + 1] = src[3 * p]; KEEP[4 * k + 2] = src[3 * p + 1]; KEEP[4 * k + 3] = src[3 * p + 2]; k++; }
    const nk = reduce4(k);
    for (let p = 0; p < nk; p++) {
      const depth = -KEEP[4 * p], wx = KEEP[4 * p + 1], wy = KEEP[4 * p + 2], wz = KEEP[4 * p + 3], fx = wx + nx * depth, fy = wy + ny * depth, fz = wz + nz * depth;
      if (refIsA) { const c = this._new(R, I, -nx, -ny, -nz); this._localA(R, fx, fy, fz, c.la); this._localA(I, wx, wy, wz, c.lb); }
      else { const c = this._new(I, R, nx, ny, nz); this._localA(I, wx, wy, wz, c.la); this._localA(R, fx, fy, fz, c.lb); }
    }
  }
  _edgeEdge(A, B, i, j, lx, ly, lz, mg) {   // (lx,ly,lz): axis from A towards B
    const S = A.S, oa = A.off, ob = B.off, ma = A.R, mb = B.R, ha = A.h, hb = B.h;
    let pax = S[oa], pay = S[oa + 1], paz = S[oa + 2], pbx = S[ob], pby = S[ob + 1], pbz = S[ob + 2];
    for (let k = 0; k < 3; k++) {
      if (k !== i) { const p = ma[3 * k] * lx + ma[3 * k + 1] * ly + ma[3 * k + 2] * lz, s = p < 0 ? -ha[k] : ha[k]; pax += ma[3 * k] * s; pay += ma[3 * k + 1] * s; paz += ma[3 * k + 2] * s; }
      if (k !== j) { const p = mb[3 * k] * lx + mb[3 * k + 1] * ly + mb[3 * k + 2] * lz, s = p < 0 ? hb[k] : -hb[k]; pbx += mb[3 * k] * s; pby += mb[3 * k + 1] * s; pbz += mb[3 * k + 2] * s; }
    }
    const uax = ma[3 * i], uay = ma[3 * i + 1], uaz = ma[3 * i + 2], ubx = mb[3 * j], uby = mb[3 * j + 1], ubz = mb[3 * j + 2];
    const rx = pax - pbx, ry = pay - pby, rz = paz - pbz, b = uax * ubx + uay * uby + uaz * ubz, c = uax * rx + uay * ry + uaz * rz, f = ubx * rx + uby * ry + ubz * rz;
    const den = 1 - b * b; let s = 0, t = 0;
    if (den > 1e-9) { s = (b * f - c) / den; t = (f - b * c) / den; }
    s = s < -ha[i] ? -ha[i] : s > ha[i] ? ha[i] : s; t = t < -hb[j] ? -hb[j] : t > hb[j] ? hb[j] : t;
    const ax = pax + uax * s, ay = pay + uay * s, az = paz + uaz * s, bx = pbx + ubx * t, by = pby + uby * t, bz = pbz + ubz * t;
    const sep = (bx - ax) * lx + (by - ay) * ly + (bz - az) * lz;   // > 0 = apart
    if (sep > mg) return;
    const cc = this._new(A, B, -lx, -ly, -lz); this._localA(A, ax, ay, az, cc.la); this._localA(B, bx, by, bz, cc.lb);
  }

  /** disc on the floor plane: EXACT deepest rim points. On each face, the rim point furthest down the plane's normal, its two neighbours
   *  16.3 deg either side (cos 0.96, sin 0.28: a 7-24-25 triangle, so exact) and the points a quarter and a half turn round. On its edge it
   *  touches along a line (2 deepest points, one per face): it rolls. Flat, a whole face: it rests. reduce4 keeps a spread of 4. */
  _discPlane(A, P, mg) {
    const n = P.n, S = A.S, o = A.off, m = A.R, r = A.r, hh = A.h[1], ax = m[3], ay = m[4], az = m[5];
    const an = -(n[0] * ax + n[1] * ay + n[2] * az); let dx = -n[0] - an * ax, dy = -n[1] - an * ay, dz = -n[2] - an * az, l = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (l < 1e-6) { dx = m[0]; dy = m[1]; dz = m[2]; l = 1; }
    dx /= l; dy /= l; dz /= l; const ex = ay * dz - az * dy, ey = az * dx - ax * dz, ez = ax * dy - ay * dx;
    let k = 0;
    for (const s of [-1, 1]) for (const [cs, sn] of RIM_PLANE) {
      const wx = S[o] + s * hh * ax + r * (cs * dx + sn * ex), wy = S[o + 1] + s * hh * ay + r * (cs * dy + sn * ey), wz = S[o + 2] + s * hh * az + r * (cs * dz + sn * ez);
      const dist = n[0] * wx + n[1] * wy + n[2] * wz - P.d; if (dist > mg) continue;
      KEEP[4 * k] = dist; KEEP[4 * k + 1] = wx; KEEP[4 * k + 2] = wy; KEEP[4 * k + 3] = wz; k++;
    }
    k = nearDeepest(KEEP, 4, k, 0.1 * hh);   // only points within 0.1 h of the deepest: a flat coin's TOP face is not a contact, and an edge-rolling coin touches at a point pair (no false twist grip)
    const nk = reduce4(k);
    for (let q = 0; q < nk; q++) { const dist = KEEP[4 * q], wx = KEEP[4 * q + 1], wy = KEEP[4 * q + 2], wz = KEEP[4 * q + 3], c = this._new(A, null, n[0], n[1], n[2]);
      this._localA(A, wx, wy, wz, c.la); c.lb[0] = wx - n[0] * dist; c.lb[1] = wy - n[1] * dist; c.lb[2] = wz - n[2] * dist;
      // a ROLLING contact: remember where on the rim it sits relative to the deepest direction (face s, cos, sin), so every substep it is
      // put back on the rim's current lowest place (the contact point slides round the rim as the coin rolls; it is not a fixed speck of copper)
      discDir(A, n); c.disc = 1; c.ds = c.la[1] < 0 ? -1 : 1; c.dc = (c.la[0] * DD[0] + c.la[2] * DD[2]) / r; c.dsn = (c.la[0] * DD[2] - c.la[2] * DD[0]) / r; }
  }
  /** put each disc-on-plane contact back on the rim's current lowest place (before a substep's speeds are read, and after it moves) */

  _rollSpheres(cs, nc, fresh) { for (let i = 0; i < nc; i++) { const c = cs[i]; if (!c.sph || c.b) continue; const A = c.a, S = A.S, o = A.off, n = c.n; A.sync();
    this._localA(A, S[o] - n[0] * A.r, S[o + 1] - n[1] * A.r, S[o + 2] - n[2] * A.r, c.la);
    const dn = n[0] * S[o] + n[1] * S[o + 1] + n[2] * S[o + 2] - c.pd; c.lb[0] = S[o] - n[0] * dn; c.lb[1] = S[o + 1] - n[1] * dn; c.lb[2] = S[o + 2] - n[2] * dn;
    const P = this.pairs[c.pid]; if (!P) continue; P.la.set(c.la); P.lb.set(c.lb); if (fresh) { P.anc = 0; P.lf = 0; P.PT[0] = P.PT[1] = P.PT[2] = 0; if (P.PK) { P.PK[0] = P.PK[1] = P.PK[2] = 0; } P.KS = 0; P.slip = 0; } } }
  _rollContacts(cs, nc) { for (let i = 0; i < nc; i++) { const c = cs[i]; if (!c.disc) continue; const A = c.a;
    discDir(A, c.n); c.la[0] = A.r * (c.dc * DD[0] + c.dsn * DD[2]); c.la[1] = c.ds * A.h[1]; c.la[2] = A.r * (c.dc * DD[2] - c.dsn * DD[0]); } }
  /** disc against a box or another disc. The test points of each body (a disc: 24 rim points on each face; a box: its 8 corners) are put
   *  against the other body's solid shape; each one inside (or within the margin) gives a contact from that point to the nearest place on
   *  the other's surface, along the other's outward normal there. A spread of up to 4 is kept (the deepest first). Edge-across-face
   *  crossings that put no test point inside are missed (a card's edge laid across a coin's face): said, not hidden. */
  _discPair(A, B, mg) {
    let k = 0;
    k = this._pointsInto(A, B, k, mg, 1);    // A's points against B: n = B's outward normal (from B to A)
    k = this._pointsInto(B, A, k, mg, -1);   // B's points against A: n = minus A's outward normal
    if (!k) return;
    k = nearDeepest(DREC, 10, k, 0.5 * Math.min(A.shape === 'disc' ? A.h[1] : 1, B.shape === 'disc' ? B.h[1] : 1));
    // pick a spread of 4 (as reduce4: deepest, farthest from it, then the biggest triangles either side)
    const D = p => DREC[10 * p], X = p => DREC[10 * p + 1], Y = p => DREC[10 * p + 2], Z = p => DREC[10 * p + 3];
    const pick = [];
    if (k <= 4) { for (let p = 0; p < k; p++) pick.push(p); }
    else {
      let i0 = 0; for (let p = 1; p < k; p++) if (D(p) < D(i0)) i0 = p;
      let i1 = -1, bd = -1; for (let p = 0; p < k; p++) { const d = (X(p) - X(i0)) * (X(p) - X(i0)) + (Y(p) - Y(i0)) * (Y(p) - Y(i0)) + (Z(p) - Z(i0)) * (Z(p) - Z(i0)); if (d > bd) { bd = d; i1 = p; } }
      const fx0 = X(i1) - X(i0), fy0 = Y(i1) - Y(i0), fz0 = Z(i1) - Z(i0);
      let i2 = -1, i3 = -1, best = -1, nx = 0, ny = 0, nz = 0;
      for (let p = 0; p < k; p++) { const fx = X(p) - X(i0), fy = Y(p) - Y(i0), fz = Z(p) - Z(i0), cx = fy0 * fz - fz0 * fy, cy = fz0 * fx - fx0 * fz, cz = fx0 * fy - fy0 * fx, a = cx * cx + cy * cy + cz * cz; if (a > best) { best = a; i2 = p; nx = cx; ny = cy; nz = cz; } }
      best = 0; for (let p = 0; p < k; p++) { const fx = X(p) - X(i0), fy = Y(p) - Y(i0), fz = Z(p) - Z(i0), cx = fy0 * fz - fz0 * fy, cy = fz0 * fx - fx0 * fz, cz = fx0 * fy - fy0 * fx, a = -(cx * nx + cy * ny + cz * nz); if (a > best) { best = a; i3 = p; } }
      pick.push(i0); if (i1 !== i0) pick.push(i1); if (i2 >= 0 && i2 !== i0 && i2 !== i1) pick.push(i2); if (i3 >= 0) pick.push(i3);
    }
    for (const p of pick) { const o = 10 * p, c = this._new(A, B, DREC[o + 7], DREC[o + 8], DREC[o + 9]);
      this._localA(A, DREC[o + 1], DREC[o + 2], DREC[o + 3], c.la); this._localA(B, DREC[o + 4], DREC[o + 5], DREC[o + 6], c.lb); }
  }
  /** test points of body P (rim or corners) against the solid shape of body Q. side 1: P is the record's A; -1: P is B. Writes DREC records
   *  [dist (negative = inside), point on A (xyz), point on B (xyz), n from B to A]. Returns the new count. */
  _pointsInto(P, Q, k, mg, side) {
    const S = P.S, op = P.off, mp = P.R, oq = Q.off, mq = Q.R;
    const np = P.shape === 'disc' ? 2 * RIM_N + 13 : 8;
    for (let i = 0; i < np && k < 192; i++) {
      let lx, ly, lz;
      if (P.shape === 'disc') {
        if (i < 2 * RIM_N) { const f = i < RIM_N ? -1 : 1, rr = RIMN[i % RIM_N]; lx = P.r * rr[0]; ly = f * P.h[1]; lz = P.r * rr[1]; }
        else { // 13 points across its middle plane (centre + 12 at half and 0.85 radius): catches two coins crossed like an X, where no rim point is inside
          const j = i - 2 * RIM_N; if (!j) { lx = 0; ly = 0; lz = 0; } else { const rr = RIMN[(2 * ((j - 1) % 6) + (j > 6 ? 1 : 0)) * 2 % RIM_N], f = j > 6 ? 0.85 : 0.5; lx = P.r * f * rr[0]; ly = 0; lz = P.r * f * rr[1]; } } }
      else { lx = i & 1 ? P.h[0] : -P.h[0]; ly = i & 2 ? P.h[1] : -P.h[1]; lz = i & 4 ? P.h[2] : -P.h[2]; }
      const wx = S[op] + mp[0] * lx + mp[3] * ly + mp[6] * lz, wy = S[op + 1] + mp[1] * lx + mp[4] * ly + mp[7] * lz, wz = S[op + 2] + mp[2] * lx + mp[5] * ly + mp[8] * lz;
      // into Q's frame
      const dx = wx - S[oq], dy = wy - S[oq + 1], dz = wz - S[oq + 2];
      const qx = mq[0] * dx + mq[1] * dy + mq[2] * dz, qy = mq[3] * dx + mq[4] * dy + mq[5] * dz, qz = mq[6] * dx + mq[7] * dy + mq[8] * dz;
      if (!(Q.shape === 'disc' ? cylNearest(qx, qy, qz, Q.r, Q.h[1]) : boxNearest(qx, qy, qz, Q.h))) continue;
      const dist = NEAR[0]; if (dist > mg) continue;
      // back to world: the surface point and Q's outward normal there
      const sx = S[oq] + mq[0] * NEAR[1] + mq[3] * NEAR[2] + mq[6] * NEAR[3], sy = S[oq + 1] + mq[1] * NEAR[1] + mq[4] * NEAR[2] + mq[7] * NEAR[3], sz = S[oq + 2] + mq[2] * NEAR[1] + mq[5] * NEAR[2] + mq[8] * NEAR[3];
      const ux = mq[0] * NEAR[4] + mq[3] * NEAR[5] + mq[6] * NEAR[6], uy = mq[1] * NEAR[4] + mq[4] * NEAR[5] + mq[7] * NEAR[6], uz = mq[2] * NEAR[4] + mq[5] * NEAR[5] + mq[8] * NEAR[6];
      const o = 10 * k; DREC[o] = dist;
      if (side === 1) { DREC[o + 1] = wx; DREC[o + 2] = wy; DREC[o + 3] = wz; DREC[o + 4] = sx; DREC[o + 5] = sy; DREC[o + 6] = sz; DREC[o + 7] = ux; DREC[o + 8] = uy; DREC[o + 9] = uz; }
      else { DREC[o + 1] = sx; DREC[o + 2] = sy; DREC[o + 3] = sz; DREC[o + 4] = wx; DREC[o + 5] = wy; DREC[o + 6] = wz; DREC[o + 7] = -ux; DREC[o + 8] = -uy; DREC[o + 9] = -uz; }
      k++;
    }
    if (P.shape === 'disc') k = this._rimThrough(P, Q, k, side);
    return k;
  }
  /** a disc's rim stepping right THROUGH a thin slab between two rim points (both outside it, one each side: a standing coin through a lying
   *  one, a coin edge through a card). For each slab axis of Q (a disc: its axis; a box: each of its three), each rim segment whose ends lie
   *  past opposite faces and whose crossing of Q's middle is inside Q's outline gives a contact there, out by the face on the side P's middle is. */
  _rimThrough(P, Q, k, side) {
    const S = P.S, op = P.off, mp = P.R, oq = Q.off, mq = Q.R, hq = Q.h, isD = Q.shape === 'disc';
    const sx = S[op] - S[oq], sy = S[op + 1] - S[oq + 1], sz = S[op + 2] - S[oq + 2];
    const cl = [mq[0] * sx + mq[1] * sy + mq[2] * sz, mq[3] * sx + mq[4] * sy + mq[5] * sz, mq[6] * sx + mq[7] * sy + mq[8] * sz];   // P's middle in Q's frame
    const loc = (i, f, out) => { const rr = RIMN[i % RIM_N], lx = P.r * rr[0], ly = f * P.h[1], lz = P.r * rr[1];
      const wx = S[op] + mp[0] * lx + mp[3] * ly + mp[6] * lz - S[oq], wy = S[op + 1] + mp[1] * lx + mp[4] * ly + mp[7] * lz - S[oq + 1], wz = S[op + 2] + mp[2] * lx + mp[5] * ly + mp[8] * lz - S[oq + 2];
      out[0] = mq[0] * wx + mq[1] * wy + mq[2] * wz; out[1] = mq[3] * wx + mq[4] * wy + mq[5] * wz; out[2] = mq[6] * wx + mq[7] * wy + mq[8] * wz; };
    for (let ax = 0; ax < 3; ax++) { if (isD && ax !== 1) continue; const h = hq[ax], a1 = (ax + 1) % 3, a2 = (ax + 2) % 3;
      for (const f of [-1, 1]) for (let i = 0; i < RIM_N && k < 192; i++) {
        loc(i, f, V1); loc(i + 1, f, V2); const y1 = V1[ax], y2 = V2[ax];
        if (!((y1 > h && y2 < -h) || (y1 < -h && y2 > h))) continue;
        const t = y1 / (y1 - y2), u = V1[a1] + (V2[a1] - V1[a1]) * t, v = V1[a2] + (V2[a2] - V1[a2]) * t;
        if (isD ? u * u + v * v >= Q.r * Q.r : (u < -hq[a1] || u > hq[a1] || v < -hq[a2] || v > hq[a2])) continue;
        const sg = cl[ax] < 0 ? -1 : 1, L = [0, 0, 0]; L[a1] = u; L[a2] = v;   // the crossing (on Q's middle), and its place on Q's face
        const cx = S[oq] + mq[0] * L[0] + mq[3] * L[1] + mq[6] * L[2], cy = S[oq + 1] + mq[1] * L[0] + mq[4] * L[1] + mq[7] * L[2], cz = S[oq + 2] + mq[2] * L[0] + mq[5] * L[1] + mq[8] * L[2];
        const nx = mq[3 * ax] * sg, ny = mq[3 * ax + 1] * sg, nz = mq[3 * ax + 2] * sg, fx = cx + nx * h, fy = cy + ny * h, fz = cz + nz * h;
        const o = 10 * k; DREC[o] = -h;
        if (side === 1) { DREC[o + 1] = cx; DREC[o + 2] = cy; DREC[o + 3] = cz; DREC[o + 4] = fx; DREC[o + 5] = fy; DREC[o + 6] = fz; DREC[o + 7] = nx; DREC[o + 8] = ny; DREC[o + 9] = nz; }
        else { DREC[o + 1] = fx; DREC[o + 2] = fy; DREC[o + 3] = fz; DREC[o + 4] = cx; DREC[o + 5] = cy; DREC[o + 6] = cz; DREC[o + 7] = -nx; DREC[o + 8] = -ny; DREC[o + 9] = -nz; }
        k++;
      } }
    return k;
  }
}

// disc helpers. RIM_PLANE: in-plane directions (cos, sin) round from the deepest rim point (exact Pythagorean pairs: 7-24-25 and the axes).
const RIM_PLANE = [[1, 0], [0.96, 0.28], [0.96, -0.28], [0, 1], [0, -1], [-1, 0]];
// RIMN: 24 points round a circle, every 15 degrees (cos 15 = sqrt((1 + sqrt(3)/2) / 2), then turned by products only, as the determinism
// lint asks). 24, not 12: at 12 (5 mm apart on a coin) a tilted coin's rim slid between the points into its neighbour by 0.86 mm.
const RIM_N = 24, C15 = Math.sqrt((1 + Math.sqrt(3) / 2) / 2), S15 = Math.sqrt((1 - Math.sqrt(3) / 2) / 2);
const RIMN = []; { let c = 1, s = 0; for (let i = 0; i < RIM_N; i++) { RIMN.push([c, s]); const c2 = c * C15 - s * S15; s = s * C15 + c * S15; c = c2; } }
const DREC = new Float64Array(1920), NEAR = new Float64Array(7), DD = new Float64Array(3);
/** DD = the disc's in-plane direction (its LOCAL frame, y = axis) toward a plane of normal n: -n with its axis part taken out (x if flat) */
function discDir(A, n) { const m = A.R, lx = -(m[0] * n[0] + m[1] * n[1] + m[2] * n[2]), lz = -(m[6] * n[0] + m[7] * n[1] + m[8] * n[2]), l = Math.sqrt(lx * lx + lz * lz);
  if (l < 1e-6) { DD[0] = 1; DD[1] = 0; DD[2] = 0; return DD; } DD[0] = lx / l; DD[1] = 0; DD[2] = lz / l; return DD; }
/** keep only the records (stride st, first number = signed distance) within `band` of the deepest one; compacts them, returns the count */
function nearDeepest(buf, st, k, band) { let dmin = Infinity; for (let p = 0; p < k; p++) if (buf[st * p] < dmin) dmin = buf[st * p];
  let m = 0; for (let p = 0; p < k; p++) { if (buf[st * p] > dmin + band) continue; if (m !== p) for (let j = 0; j < st; j++) buf[st * m + j] = buf[st * p + j]; m++; } return m; }
/** nearest place on a solid cylinder's surface (local: axis y, radius r, half-thickness hh) to local point p. NEAR = [signed distance
 *  (negative inside), surface point xyz, outward normal xyz]. Inside, a point within half the half-thickness of a face goes out by that face
 *  (stacked coins rest face on face) even when the rim is nearer; otherwise out by the nearer of face and rim. */
function cylNearest(px, py, pz, r, hh) {
  const rho = Math.sqrt(px * px + pz * pz), ay = py < 0 ? -py : py, sy = py < 0 ? -1 : 1;
  if (ay <= hh && rho <= r) {
    const dF = hh - ay, dR = r - rho;
    if (dF <= dR || dF < 0.5 * hh || rho < 1e-12) { NEAR[0] = -dF; NEAR[1] = px; NEAR[2] = sy * hh; NEAR[3] = pz; NEAR[4] = 0; NEAR[5] = sy; NEAR[6] = 0; return true; }
    const ux = px / rho, uz = pz / rho; NEAR[0] = -dR; NEAR[1] = ux * r; NEAR[2] = py; NEAR[3] = uz * r; NEAR[4] = ux; NEAR[5] = 0; NEAR[6] = uz; return true;
  }
  const s = rho > r ? r / rho : 1, qx = px * s, qy = ay > hh ? sy * hh : py, qz = pz * s;
  const ex = px - qx, ey = py - qy, ez = pz - qz, d = Math.sqrt(ex * ex + ey * ey + ez * ez); if (d < 1e-12) return false;
  NEAR[0] = d; NEAR[1] = qx; NEAR[2] = qy; NEAR[3] = qz; NEAR[4] = ex / d; NEAR[5] = ey / d; NEAR[6] = ez / d; return true;
}
/** nearest place on a solid box's surface (local, half extents h) to local point p: same NEAR layout. Inside: out by the nearest face. */
function boxNearest(px, py, pz, h) {
  const cx = px < -h[0] ? -h[0] : px > h[0] ? h[0] : px, cy = py < -h[1] ? -h[1] : py > h[1] ? h[1] : py, cz = pz < -h[2] ? -h[2] : pz > h[2] ? h[2] : pz;
  if (cx === px && cy === py && cz === pz) {
    const fx = h[0] - (px < 0 ? -px : px), fy = h[1] - (py < 0 ? -py : py), fz = h[2] - (pz < 0 ? -pz : pz);
    NEAR[1] = px; NEAR[2] = py; NEAR[3] = pz; NEAR[4] = 0; NEAR[5] = 0; NEAR[6] = 0;
    if (fx <= fy && fx <= fz) { const s = px < 0 ? -1 : 1; NEAR[0] = -fx; NEAR[1] = s * h[0]; NEAR[4] = s; }
    else if (fy <= fz) { const s = py < 0 ? -1 : 1; NEAR[0] = -fy; NEAR[2] = s * h[1]; NEAR[5] = s; }
    else { const s = pz < 0 ? -1 : 1; NEAR[0] = -fz; NEAR[3] = s * h[2]; NEAR[6] = s; }
    return true;
  }
  const ex = px - cx, ey = py - cy, ez = pz - cz, d = Math.sqrt(ex * ex + ey * ey + ez * ez);
  NEAR[0] = d; NEAR[1] = cx; NEAR[2] = cy; NEAR[3] = cz; NEAR[4] = ex / d; NEAR[5] = ey / d; NEAR[6] = ez / d; return true;
}

const VR = new Float64Array(3);
const SIGNS = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
const POLY = new Float64Array(48), POLY2 = new Float64Array(48), KEEP = new Float64Array(64);
/** Cut the k kept points (KEEP: -depth, x, y, z) to at most 4 that span the patch: the deepest, the farthest from it, then the two
 *  that make the biggest triangles on either side of that line. Deterministic (ties keep the first). Returns the count, in KEEP[0..]. */
function reduce4(k) {
  if (k <= 4) return k;
  let i0 = 0; for (let p = 1; p < k; p++) if (KEEP[4 * p] < KEEP[4 * i0]) i0 = p;
  const X = p => KEEP[4 * p + 1], Y = p => KEEP[4 * p + 2], Z = p => KEEP[4 * p + 3];
  let i1 = -1, bd = -1; for (let p = 0; p < k; p++) { const d = (X(p) - X(i0)) * (X(p) - X(i0)) + (Y(p) - Y(i0)) * (Y(p) - Y(i0)) + (Z(p) - Z(i0)) * (Z(p) - Z(i0)); if (d > bd) { bd = d; i1 = p; } }
  const ex = X(i1) - X(i0), ey = Y(i1) - Y(i0), ez = Z(i1) - Z(i0);
  // reference normal for the sign: any cross of the patch is fine; use the first big triangle's own normal
  let i2 = -1, i3 = -1, best = -1, nx = 0, ny = 0, nz = 0;
  for (let p = 0; p < k; p++) { const fx = X(p) - X(i0), fy = Y(p) - Y(i0), fz = Z(p) - Z(i0), cx = ey * fz - ez * fy, cy = ez * fx - ex * fz, cz = ex * fy - ey * fx, a = cx * cx + cy * cy + cz * cz; if (a > best) { best = a; i2 = p; nx = cx; ny = cy; nz = cz; } }
  best = 0; for (let p = 0; p < k; p++) { const fx = X(p) - X(i0), fy = Y(p) - Y(i0), fz = Z(p) - Z(i0), cx = ey * fz - ez * fy, cy = ez * fx - ex * fz, cz = ex * fy - ey * fx, a = -(cx * nx + cy * ny + cz * nz); if (a > best) { best = a; i3 = p; } }
  const pick = [i0, i1, i2]; if (i3 >= 0) pick.push(i3);
  const tmp = []; for (const p of pick) tmp.push(KEEP[4 * p], KEEP[4 * p + 1], KEEP[4 * p + 2], KEEP[4 * p + 3]);
  for (let q = 0; q < tmp.length; q++) KEEP[q] = tmp[q];
  return pick.length;
}

function qmul(ax, ay, az, aw, bx, by, bz, bw, out) {
  out[0] = aw * bx + ax * bw + ay * bz - az * by; out[1] = aw * by - ax * bz + ay * bw + az * bx;
  out[2] = aw * bz + ax * by - ay * bx + az * bw; out[3] = aw * bw - ax * bx - ay * by - az * bz; return out;
}
const WJ = new Float64Array(72), WW = new Float64Array(72), WK = new Float64Array(36), WRHS = new Float64Array(6), WC = new Float64Array(6);
/** solve the 6 x 6 system K x = r in place (x into r), Gaussian elimination with partial pivoting; false if singular */
function solve6(K, r) {
  for (let c = 0; c < 6; c++) { let p = c, best = K[6 * c + c] < 0 ? -K[6 * c + c] : K[6 * c + c];
    for (let i = c + 1; i < 6; i++) { const v = K[6 * i + c] < 0 ? -K[6 * i + c] : K[6 * i + c]; if (v > best) { best = v; p = i; } }
    if (best < 1e-300) return false;
    if (p !== c) { for (let j = 0; j < 6; j++) { const t = K[6 * c + j]; K[6 * c + j] = K[6 * p + j]; K[6 * p + j] = t; } const t = r[c]; r[c] = r[p]; r[p] = t; }
    const d = K[6 * c + c];
    for (let i = c + 1; i < 6; i++) { const f = K[6 * i + c] / d; if (f === 0) continue; for (let j = c; j < 6; j++) K[6 * i + j] -= f * K[6 * c + j]; r[i] -= f * r[c]; } }
  for (let c = 5; c >= 0; c--) { let v = r[c]; for (let j = c + 1; j < 6; j++) v -= K[6 * c + j] * r[j]; r[c] = v / K[6 * c + c]; }
  return true;
}

const WK2 = new Float64Array(36), WRHS2 = new Float64Array(6);
function limpRows(K, r) { for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) if (i >= 3 || j >= 3) K[6 * i + j] = i === j ? 1 : 0; r[3] = r[4] = r[5] = 0; }
const WQ = new Float64Array(4), WQ2 = new Float64Array(4), WR = new Float64Array(9), WU = new Float64Array(9), WP = new Float64Array(3), WPB = new Float64Array(3);

Object.assign(Rigid.prototype, {
  weld(a, b, o = {}) {
    if (this.finished) throw new Error('rigid.weld: add welds before finish()');
    const n = o.normal || [1, 0, 0], e = o.e1 || (Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]);
    const f = o.face || [0.01, 0.01], E = o.E ?? 1e9, G = o.G ?? E / 2.6, w1 = f[0], w2 = f[1];
    const A = w1 * w2, I1 = w1 * w2 * w2 * w2 / 12, I2 = w2 * w1 * w1 * w1 / 12, J = w1 * w2 * (w1 * w1 + w2 * w2) / 12;
    const wd = { a, b, at: o.at || [0, 0, 0], n: n.slice(), e1: e.slice(), face: [w1, w2], E, G, A, I1, I2, J, Z1: I1 / (w2 / 2), Z2: I2 / (w1 / 2), rT: 0.5 * Math.sqrt(w1 * w1 + w2 * w2),
      ft: o.ft ?? Infinity, fs: o.fs ?? Infinity, fc: o.fc ?? Infinity, mu: o.mu ?? 0, shearPeak: o.shearPeak ?? 1.5, name: o.name || '', tag: o.tag || '', L: o.L ?? null, kappa: o.kappa ?? 5 / 6,
      pa: new Float64Array(3), pb: new Float64Array(3), lu: new Float64Array(9), q0: new Float64Array(4), comp: new Float64Array(6), lam: new Float64Array(6),
      force: [0, 0, 0], moment: [0, 0, 0], sigma: 0, tau: 0, use: 0, broken: false, when: -1, off: -1,

      plastic: o.plastic || null, yieldT: -1, yieldF: 0, hinge: [0, 0],

      limp: !!o.limp, bendTau: o.bendTau ?? 0,   // bendTau (s, limp only): the rope's own internal friction takes the links' RELATIVE turning out with this time constant (0 = none)
      check: o.check || null };
    this.welds.push(wd); return wd;
  },

  joint(c) { if (this.finished) throw new Error('rigid.joint: add joints before finish()'); this.custom.push(c); return c; },
  press(body, o = {}) { const d = o.dir || [0, -1, 0], l = Math.sqrt(d[0] * d[0] + d[1] * d[1] + d[2] * d[2]);
    const p = { body, at: o.at || [0, 0, 0], dir: [d[0] / l, d[1] / l, d[2] / l], to: o.to || (() => 0), k: o.k ?? 1e6, mode: o.mode || 'push', lam: 0, sum: 0, force: 0, peak: 0, from: o.from ?? 0, stop: !!o.stopOnBreak };
    this.presses.push(p); return p; },
  /** never let these two touch (cut pieces whose boxes only stand in for wedge shapes: shards of one pane) */
  apartPair(a, b) { this.apart.add(a.uid < b.uid ? a.uid + ':' + b.uid : b.uid + ':' + a.uid); },
  /** total energy of the rigid bodies: kinetic + spin + height (J), for ledgers */
  energyTotal(g = 9.81) { let E = 0; for (const b of this.bodies) if (!b.fixed) E += b.energy(g) + b.mass * g * b.S[b.off + 1]; return E; },

  _attachWelds(w) {
    for (const b of this.bodies) b.welded = false; for (const wd of this.welds) { wd.a.welded = true; if (wd.b) wd.b.welded = true; }
    for (const c of this.custom) if (c.marks) for (const b of c.marks) b.welded = true;   // a custom joint's held part settles its contacts with the joints (joint-recipes round 2: the clamp)
    // the pairs JOINED TO EACH OTHER (a weld, or a custom joint between two different bodies: glue, a clamp onto its bench): only their own
    // touch is left out of the one grip budget (see _pairStatic). Jointed round 3, Dec 3: exempting every touch of a welded body let a
    // 0.5 g glued cap on each leg take the stool's feet out of the budget (slide 29.85 deg vs 21.80).
    this.joinedPairs = new Set(); const jk = (a, b) => a.uid < b.uid ? a.uid + ':' + b.uid : b.uid + ':' + a.uid;

    for (const c of this.custom) if (c.a && c.b && c.a !== c.b && c.a.uid != null && c.b.uid != null) this.joinedPairs.add(jk(c.a, c.b));
    for (const wd of this.welds) {
      const a = wd.a, b = wd.b, ia = a.init; rotM(ia, 3, WR);
      const at = wd.at, dx = at[0] - ia[0], dy = at[1] - ia[1], dz = at[2] - ia[2];
      wd.pa[0] = WR[0] * dx + WR[1] * dy + WR[2] * dz; wd.pa[1] = WR[3] * dx + WR[4] * dy + WR[5] * dz; wd.pa[2] = WR[6] * dx + WR[7] * dy + WR[8] * dz;
      // the weld's frame in A: n, e1, e2 = n x e1 (e1 made square to n)
      const n = wd.n, ln = Math.sqrt(n[0] * n[0] + n[1] * n[1] + n[2] * n[2]), nx = n[0] / ln, ny = n[1] / ln, nz = n[2] / ln;
      let ex = wd.e1[0], ey = wd.e1[1], ez = wd.e1[2]; const dn = ex * nx + ey * ny + ez * nz; ex -= dn * nx; ey -= dn * ny; ez -= dn * nz;
      const le = Math.sqrt(ex * ex + ey * ey + ez * ez); ex /= le; ey /= le; ez /= le;
      const fx = ny * ez - nz * ey, fy = nz * ex - nx * ez, fz = nx * ey - ny * ex, U = [nx, ny, nz, ex, ey, ez, fx, fy, fz];
      for (let k = 0; k < 3; k++) { const ux = U[3 * k], uy = U[3 * k + 1], uz = U[3 * k + 2];
        wd.lu[3 * k] = WR[0] * ux + WR[1] * uy + WR[2] * uz; wd.lu[3 * k + 1] = WR[3] * ux + WR[4] * uy + WR[5] * uz; wd.lu[3 * k + 2] = WR[6] * ux + WR[7] * uy + WR[8] * uz; }
      let L = wd.L;
      if (b) { const ib = b.init; rotM(ib, 3, WU); const ex2 = at[0] - ib[0], ey2 = at[1] - ib[1], ez2 = at[2] - ib[2];
        wd.pb[0] = WU[0] * ex2 + WU[1] * ey2 + WU[2] * ez2; wd.pb[1] = WU[3] * ex2 + WU[4] * ey2 + WU[5] * ez2; wd.pb[2] = WU[6] * ex2 + WU[7] * ey2 + WU[8] * ez2;
        qmul(-ia[3], -ia[4], -ia[5], ia[6], ib[3], ib[4], ib[5], ib[6], wd.q0);
        if (L == null) { const gx = ib[0] - ia[0], gy = ib[1] - ia[1], gz = ib[2] - ia[2]; L = Math.sqrt(gx * gx + gy * gy + gz * gz); } }
      else { wd.pb[0] = at[0]; wd.pb[1] = at[1]; wd.pb[2] = at[2]; wd.q0[0] = -ia[3]; wd.q0[1] = -ia[4]; wd.q0[2] = -ia[5]; wd.q0[3] = ia[6];
        if (L == null) L = 2 * Math.sqrt(dx * dx + dy * dy + dz * dz); }
      wd.Lc = L;
      const c = wd.comp; c[0] = L / (wd.E * wd.A); c[1] = c[2] = L / (wd.kappa * wd.G * wd.A); c[3] = L / (wd.G * wd.J); c[4] = L / (wd.E * wd.I1); c[5] = L / (wd.E * wd.I2);
      if (wd.limp) c[1] = c[2] = c[0];   // limp: the same axial give in every direction (see weld())
    }
    this._rebond(w.state);
  },
  _rebond(S) {   // which pairs an unbroken weld holds (from the state, so a scrub back un-breaks them)
    this.bonded.clear(); this.nBroken = 0;
    for (const wd of this.welds) { wd.broken = S[wd.off] > 0.5; wd.when = S[wd.off + 1]; if (wd.broken) this.nBroken++; if (wd.broken || !wd.b) continue;
      const k = wd.a.uid < wd.b.uid ? wd.a.uid + ':' + wd.b.uid : wd.b.uid + ':' + wd.a.uid; this.bonded.set(k, (this.bonded.get(k) || 0) + 1); }
    this.gracePairs = new Map(); for (const wd of this.welds) if (wd.broken && wd.b && wd.a.S[wd.off + wd.gs] > 0) { const k = wd.a.uid < wd.b.uid ? wd.a.uid + ':' + wd.b.uid : wd.b.uid + ':' + wd.a.uid; if (!this.gracePairs.has(k)) this.gracePairs.set(k, []); this.gracePairs.get(k).push(wd); }
  },
  _weldsBegin(h, t) { this._wh = h; for (const wd of this.welds) wd.lam.fill(0);   // _wh: the substep, for a limp weld's bend damping (_weldsVel)
    for (const p of this.presses) { p.lam = 0;
      // mode 'force': a load that is a pure function of time (N), pushed at the point each substep (a dead load, sand poured in a bucket)
      if (p.mode === 'force' && t >= p.from && !p.body.fixed && !(p.stop && this.nBroken)) { const F = p.to(t), bd = p.body, S = bd.S, o = bd.off; bd.toWorld(p.at, WP);
        const d = p.dir, im = h * h * F; this._push(bd, WP[0] - S[o], WP[1] - S[o + 1], WP[2] - S[o + 2], d[0] * im, d[1] * im, d[2] * im, 1); p.lam = F * h * h; } } },
  _solveWelds(h, t) {
    const ih2 = 1 / (h * h);
    // there and back (symmetric Gauss-Seidel), as the joints above do: a chain of welds settles far faster
    const nw = this.welds.length;
    for (let ii = 0; ii < 2 * nw; ii++) {
      const wd = this.welds[ii < nw ? ii : 2 * nw - 1 - ii];
      if (wd.broken) continue;
      const a = wd.a, b = wd.b, S = a.S, oa = a.off, m = a.R, lu = wd.lu;
      // ---- all six at once (Nov 21: axis by axis, a stick of 6 welded pieces sagged 20x too much; Gauss-Seidel between a weld's own
      // linear and angular rows converges slowly). Rows: 3 linear (the weld points meet along the weld frame n, e1, e2), 3 angular
      // (qB = qA q0 about n, e1, e2). K = J M^-1 J^T + alpha~ (6 x 6), solved exactly; dl = K^-1 (-C - alpha~ lam).
      a.toWorld(wd.pa, PA); if (b) b.toWorld(wd.pb, PB); else { PB[0] = wd.pb[0]; PB[1] = wd.pb[1]; PB[2] = wd.pb[2]; }
      const rAx = PA[0] - S[oa], rAy = PA[1] - S[oa + 1], rAz = PA[2] - S[oa + 2];
      let rBx = 0, rBy = 0, rBz = 0; if (b) { const ob = b.off; rBx = PB[0] - S[ob]; rBy = PB[1] - S[ob + 1]; rBz = PB[2] - S[ob + 2]; }
      const qa = oa + 3; qmul(S[qa], S[qa + 1], S[qa + 2], S[qa + 3], wd.q0[0], wd.q0[1], wd.q0[2], wd.q0[3], WQ);
      if (b) { const qb = b.off + 3; qmul(WQ[0], WQ[1], WQ[2], WQ[3], -S[qb], -S[qb + 1], -S[qb + 2], S[qb + 3], WQ2); } else { WQ2[0] = WQ[0]; WQ2[1] = WQ[1]; WQ2[2] = WQ[2]; WQ2[3] = WQ[3]; }
      const sg = WQ2[3] >= 0 ? 2 : -2, thx = WQ2[0] * sg, thy = WQ2[1] * sg, thz = WQ2[2] * sg;
      const J = WJ, Ca = WC;   // J: 6 rows x [linA(3) angA(3) linB(3) angB(3)]
      for (let k = 0; k < 3; k++) {
        const lx = lu[3 * k], ly = lu[3 * k + 1], lz = lu[3 * k + 2];
        const ux = m[0] * lx + m[3] * ly + m[6] * lz, uy = m[1] * lx + m[4] * ly + m[7] * lz, uz = m[2] * lx + m[5] * ly + m[8] * lz;
        let o = 12 * k; J[o] = ux; J[o + 1] = uy; J[o + 2] = uz; J[o + 3] = rAy * uz - rAz * uy; J[o + 4] = rAz * ux - rAx * uz; J[o + 5] = rAx * uy - rAy * ux;
        J[o + 6] = -ux; J[o + 7] = -uy; J[o + 8] = -uz; J[o + 9] = -(rBy * uz - rBz * uy); J[o + 10] = -(rBz * ux - rBx * uz); J[o + 11] = -(rBx * uy - rBy * ux);
        Ca[k] = (PA[0] - PB[0]) * ux + (PA[1] - PB[1]) * uy + (PA[2] - PB[2]) * uz;
        o = 12 * (k + 3); J[o] = 0; J[o + 1] = 0; J[o + 2] = 0; J[o + 3] = -ux; J[o + 4] = -uy; J[o + 5] = -uz;
        J[o + 6] = 0; J[o + 7] = 0; J[o + 8] = 0; J[o + 9] = ux; J[o + 10] = uy; J[o + 11] = uz;
        Ca[k + 3] = -(thx * ux + thy * uy + thz * uz);
      }
      if (wd.plastic) { Ca[4] += S[wd.off + 2]; Ca[5] += S[wd.off + 3]; }   // a yielded hinge keeps its bend (plastic weld)
      // M^-1 J^T for each row (W rows: 12 numbers)
      const aI = a.fixed ? 0 : a.invM, bI = !b || b.fixed ? 0 : b.invM, Wm = WW;
      for (let r = 0; r < 6; r++) { const o = 12 * r;
        Wm[o] = J[o] * aI; Wm[o + 1] = J[o + 1] * aI; Wm[o + 2] = J[o + 2] * aI;
        if (aI) { a.iI(J[o + 3], J[o + 4], J[o + 5], V1); Wm[o + 3] = V1[0]; Wm[o + 4] = V1[1]; Wm[o + 5] = V1[2]; } else { Wm[o + 3] = 0; Wm[o + 4] = 0; Wm[o + 5] = 0; }
        Wm[o + 6] = J[o + 6] * bI; Wm[o + 7] = J[o + 7] * bI; Wm[o + 8] = J[o + 8] * bI;
        if (bI) { b.iI(J[o + 9], J[o + 10], J[o + 11], V2); Wm[o + 9] = V2[0]; Wm[o + 10] = V2[1]; Wm[o + 11] = V2[2]; } else { Wm[o + 9] = 0; Wm[o + 10] = 0; Wm[o + 11] = 0; }
      }
      const K = WK, rhs = WRHS;
      for (let r = 0; r < 6; r++) { for (let c = 0; c < 6; c++) { let v = 0; for (let q = 0; q < 12; q++) v += J[12 * r + q] * Wm[12 * c + q]; K[6 * r + c] = v; }
        const al = wd.comp[r] * ih2; K[6 * r + r] += al; rhs[r] = -Ca[r] - al * wd.lam[r]; }
      if (wd.limp) { limpRows(K, rhs); WK2.set(K); WRHS2.set(rhs);   // a limp weld: the linear rows only (a ball joint)
        if (!solve6(K, rhs)) continue;
        if (wd.lam[0] + rhs[0] < 0) {   // it would push along the rope: pull only (the row lets go at zero; the side rows are solved with it at zero)
          K.set(WK2); rhs.set(WRHS2); for (let c = 0; c < 6; c++) K[c] = c === 0 ? 1 : 0; rhs[0] = -wd.lam[0]; if (!solve6(K, rhs)) continue; } }
      else if (!solve6(K, rhs)) continue;
      for (let r = 0; r < 6; r++) wd.lam[r] += rhs[r];
      // apply: dx = sum_r Wm[r] dl_r
      let ax = 0, ay = 0, az = 0, wx = 0, wy = 0, wz = 0, bx = 0, by = 0, bz = 0, vx = 0, vy = 0, vz = 0;
      for (let r = 0; r < 6; r++) { const d = rhs[r], o = 12 * r; ax += Wm[o] * d; ay += Wm[o + 1] * d; az += Wm[o + 2] * d; wx += Wm[o + 3] * d; wy += Wm[o + 4] * d; wz += Wm[o + 5] * d;
        bx += Wm[o + 6] * d; by += Wm[o + 7] * d; bz += Wm[o + 8] * d; vx += Wm[o + 9] * d; vy += Wm[o + 10] * d; vz += Wm[o + 11] * d; }
      if (aI) { S[oa] += ax; S[oa + 1] += ay; S[oa + 2] += az; qturn(S, qa, wx, wy, wz); a.sync(); }
      if (bI) { const ob = b.off; S[ob] += bx; S[ob + 1] += by; S[ob + 2] += bz; qturn(S, ob + 3, vx, vy, vz); b.sync(); }
    }
    for (const p of this.presses) {
      const bd = p.body; if (bd.fixed || t < p.from || p.mode === 'force' || (p.stop && this.nBroken)) continue;
      const S = bd.S, o = bd.off, d = p.dir; bd.toWorld(p.at, WP);
      const C = WP[0] * d[0] + WP[1] * d[1] + WP[2] * d[2] - p.to(t);   // < 0: the point is behind the crosshead (pushed forward)
      const rx = WP[0] - S[o], ry = WP[1] - S[o + 1], rz = WP[2] - S[o + 2], ws = this._w(bd, rx, ry, rz, d[0], d[1], d[2]), al = ih2 / p.k;
      let tot = p.lam + (-C - al * p.lam) / (ws + al);
      if (p.mode === 'push' && tot < 0) tot = 0; else if (p.mode === 'pull' && tot > 0) tot = 0;
      const dl = tot - p.lam; p.lam = tot; if (dl !== 0) this._push(bd, rx, ry, rz, d[0] * dl, d[1] * dl, d[2] * dl, 1);
    }
  },
  /** velocity pass for unbroken welds: the two pieces move as one (their relative velocity across the weld is taken out, the share
   *  wd.damp, default 1). Real glass, wood and brick ring at kHz, far above a game's substep: between substeps they ARE one piece. Only takes
   *  energy out, never puts it in. */
  _weldsVel() {
    const nw = this.welds.length;
    for (let ii = 0; ii < 2 * nw; ii++) {
      const wd = this.welds[ii < nw ? ii : 2 * nw - 1 - ii]; if (wd.broken) continue;
      const a = wd.a, b = wd.b, S = a.S, oa = a.off, f = wd.damp ?? 1; if (f <= 0) continue;
      const aI = a.fixed ? 0 : a.invM, bI = !b || b.fixed ? 0 : b.invM; if (!aI && !bI) continue;
      a.toWorld(wd.pa, PA); if (b) b.toWorld(wd.pb, PB); else { PB[0] = wd.pb[0]; PB[1] = wd.pb[1]; PB[2] = wd.pb[2]; }
      const rAx = PA[0] - S[oa], rAy = PA[1] - S[oa + 1], rAz = PA[2] - S[oa + 2];
      let rBx = 0, rBy = 0, rBz = 0, ob = 0; if (b) { ob = b.off; rBx = PB[0] - S[ob]; rBy = PB[1] - S[ob + 1]; rBz = PB[2] - S[ob + 2]; }
      // rows: world x, y, z (linear, at the weld point), world x, y, z (angular)
      const J = WJ, Wm = WW, K = WK, rhs = WRHS;
      for (let k = 0; k < 3; k++) { const ux = k === 0 ? 1 : 0, uy = k === 1 ? 1 : 0, uz = k === 2 ? 1 : 0;
        let o = 12 * k; J[o] = ux; J[o + 1] = uy; J[o + 2] = uz; J[o + 3] = rAy * uz - rAz * uy; J[o + 4] = rAz * ux - rAx * uz; J[o + 5] = rAx * uy - rAy * ux;
        J[o + 6] = -ux; J[o + 7] = -uy; J[o + 8] = -uz; J[o + 9] = -(rBy * uz - rBz * uy); J[o + 10] = -(rBz * ux - rBx * uz); J[o + 11] = -(rBx * uy - rBy * ux);
        o = 12 * (k + 3); J[o] = 0; J[o + 1] = 0; J[o + 2] = 0; J[o + 3] = ux; J[o + 4] = uy; J[o + 5] = uz; J[o + 6] = 0; J[o + 7] = 0; J[o + 8] = 0; J[o + 9] = -ux; J[o + 10] = -uy; J[o + 11] = -uz; }
      for (let r = 0; r < 6; r++) { const o = 12 * r;
        Wm[o] = J[o] * aI; Wm[o + 1] = J[o + 1] * aI; Wm[o + 2] = J[o + 2] * aI;
        if (aI) { a.iI(J[o + 3], J[o + 4], J[o + 5], V1); Wm[o + 3] = V1[0]; Wm[o + 4] = V1[1]; Wm[o + 5] = V1[2]; } else { Wm[o + 3] = 0; Wm[o + 4] = 0; Wm[o + 5] = 0; }
        Wm[o + 6] = J[o + 6] * bI; Wm[o + 7] = J[o + 7] * bI; Wm[o + 8] = J[o + 8] * bI;
        if (bI) { b.iI(J[o + 9], J[o + 10], J[o + 11], V2); Wm[o + 9] = V2[0]; Wm[o + 10] = V2[1]; Wm[o + 11] = V2[2]; } else { Wm[o + 9] = 0; Wm[o + 10] = 0; Wm[o + 11] = 0; } }
      // relative velocity J v
      for (let r = 0; r < 6; r++) { const o = 12 * r; let v = J[o] * S[oa + 7] + J[o + 1] * S[oa + 8] + J[o + 2] * S[oa + 9] + J[o + 3] * S[oa + 10] + J[o + 4] * S[oa + 11] + J[o + 5] * S[oa + 12];
        if (b) v += J[o + 6] * S[ob + 7] + J[o + 7] * S[ob + 8] + J[o + 8] * S[ob + 9] + J[o + 9] * S[ob + 10] + J[o + 10] * S[ob + 11] + J[o + 11] * S[ob + 12];
        rhs[r] = -f * v; for (let c = 0; c < 6; c++) { let q = 0; for (let z = 0; z < 12; z++) q += J[o + z] * Wm[12 * c + z]; K[6 * r + c] = q; } }
      // limp: a taut joint moves as one at its point; its RELATIVE turning (a kink travelling down the rope) is let die with bendTau (the
      // rope's own friction; a swing turns every piece together, so it loses nothing to this); a slack joint's point is left free
      if (wd.limp) { const fa = wd.bendTau > 0 && this._wh > 0 ? 1 - Math.exp(-this._wh / wd.bendTau) : 0; for (let r = 3; r < 6; r++) rhs[r] *= fa / f;
        if (!(wd.lam[0] > 0)) { for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) if (i < 3 || j < 3) K[6 * i + j] = i === j ? 1 : 0; rhs[0] = rhs[1] = rhs[2] = 0; }
        if (!fa) { if (!(wd.lam[0] > 0)) continue; limpRows(K, rhs); } }   // no bend damping: the linear rows only (as a ball joint)
      if (!solve6(K, rhs)) continue;
      for (let r = 0; r < 6; r++) { const d = rhs[r], o = 12 * r;
        if (aI) { S[oa + 7] += Wm[o] * d; S[oa + 8] += Wm[o + 1] * d; S[oa + 9] += Wm[o + 2] * d; S[oa + 10] += Wm[o + 3] * d; S[oa + 11] += Wm[o + 4] * d; S[oa + 12] += Wm[o + 5] * d; }
        if (bI) { S[ob + 7] += Wm[o + 6] * d; S[ob + 8] += Wm[o + 7] * d; S[ob + 9] += Wm[o + 8] * d; S[ob + 10] += Wm[o + 9] * d; S[ob + 11] += Wm[o + 10] * d; S[ob + 12] += Wm[o + 11] * d; } }
    }
  },
  _weldsEnd(h, t) {
    const ih2 = 1 / (h * h);
    for (const p of this.presses) { p.force = p.lam * ih2; if (p.force > p.peak) p.peak = p.force; }
    for (const wd of this.welds) {
      if (wd.broken) continue;
      const L = wd.lam, Fn = L[0] * ih2, F1 = L[1] * ih2, F2 = L[2] * ih2, Tq = L[3] * ih2, M1 = L[4] * ih2, M2 = L[5] * ih2;
      wd.force[0] = Fn; wd.force[1] = F1; wd.force[2] = F2; wd.moment[0] = Tq; wd.moment[1] = M1; wd.moment[2] = M2;
      const bend = Math.abs(M1) / wd.Z1 + Math.abs(M2) / wd.Z2, sig = Fn / wd.A + bend, crush = -Fn / wd.A;   // crushing straight on; bending failure is judged on its stretched face (the modulus of rupture is defined that way)
      const tau = wd.shearPeak * Math.sqrt(F1 * F1 + F2 * F2) / wd.A + Math.abs(Tq) * wd.rT / wd.J, grip = wd.fs + wd.mu * (Fn < 0 ? -Fn / wd.A : 0);
      wd.sigma = sig; wd.tau = tau;
      if (wd.limp) { wd.sigma = Math.sqrt(Fn * Fn + F1 * F1 + F2 * F2) / wd.A; wd.tau = 0; const u = wd.sigma / wd.ft; if (u > wd.use) wd.use = u;   // a rope link: its whole pull over its area (no moment, no shear of its own, never pushed)
        const own = wd.check ? wd.check(wd, t) : null;
        if (u > 1 || own) { const S = wd.a.S; S[wd.off] = 1; S[wd.off + 1] = t; wd.broken = true; wd.when = t; this.nBroken++; this._newBreak = 1;  if (wd.b) { S[wd.off + wd.gs] = GRACE_MAX; const gk = wd.a.uid < wd.b.uid ? wd.a.uid + ':' + wd.b.uid : wd.b.uid + ':' + wd.a.uid; if (!this.gracePairs) this.gracePairs = new Map(); if (!this.gracePairs.has(gk)) this.gracePairs.set(gk, []); this.gracePairs.get(gk).push(wd); }
          this.breaks.push({ t, name: wd.name, tag: wd.tag, why: own || 'tension', sigma: wd.sigma, tau: 0, Fn, M1: 0, M2: 0 });
          if (wd.b) { const k = wd.a.uid < wd.b.uid ? wd.a.uid + ':' + wd.b.uid : wd.b.uid + ':' + wd.a.uid; this.bonded.set(k, (this.bonded.get(k) || 1) - 1); } }
        continue; }
      let torn = null;
      if (wd.plastic) { const P = wd.plastic, S = wd.a.S, M = [M1, M2], c = [wd.comp[4], wd.comp[5]];
        if (wd.yieldT < 0 && bend >= P.fy) { wd.yieldT = t; }   // the outer fibre first reaches Fy (elastic stress M / Ze)
        for (let i = 0; i < 2; i++) { const th = Math.abs(S[wd.off + 2 + i]), My = P.Mp[i] + (P.Mu[i] - P.Mp[i]) * Math.min(1, th / P.thu), m = M[i];
          if (Math.abs(m) > My) { const sg = m > 0 ? 1 : -1; S[wd.off + 2 + i] += c[i] * (m - sg * My); }
          wd.hinge[i] = S[wd.off + 2 + i]; if (Math.abs(S[wd.off + 2 + i]) > P.thu) torn = 'rupture (the hinge turned ' + Math.abs(S[wd.off + 2 + i]).toFixed(3) + ' rad: outer fibre past its elongation)'; } }
      const u1 = (wd.plastic ? Math.max(0, Fn) / wd.A : sig) / wd.ft, u2 = crush / wd.fc, u3 = tau / grip, u = Math.max(u1, u2, u3); if (u > wd.use) wd.use = u;
      const own = (wd.check ? wd.check(wd, t) : null) || torn;
      if (u > 1 || own) {
        const S = wd.a.S; S[wd.off] = 1; S[wd.off + 1] = t; wd.broken = true; wd.when = t; this.nBroken++; this._newBreak = 1;  if (wd.b) { S[wd.off + wd.gs] = GRACE_MAX; const gk = wd.a.uid < wd.b.uid ? wd.a.uid + ':' + wd.b.uid : wd.b.uid + ':' + wd.a.uid; if (!this.gracePairs) this.gracePairs = new Map(); if (!this.gracePairs.has(gk)) this.gracePairs.set(gk, []); this.gracePairs.get(gk).push(wd); }
        this.breaks.push({ t, name: wd.name, tag: wd.tag, why: own || (u === u1 ? 'tension' : u === u3 ? 'shear' : 'crush'), sigma: sig, tau, Fn, M1, M2 });
        if (wd.b) { const k = wd.a.uid < wd.b.uid ? wd.a.uid + ':' + wd.b.uid : wd.b.uid + ':' + wd.a.uid; this.bonded.set(k, (this.bonded.get(k) || 1) - 1); }
      }
    }
  },
});
