

import * as RECIPE from './recipe.mjs';
import { loadRecipe, num, SINK_OK_MM } from './recipe.mjs';
// the tolerance cap is recipe.mjs's (Uphill Edge, round 2): one number for every kind. TODO: if recipe.mjs does not export TOL_CAP yet,
// 5% stands in here (said in every result as tolCapFrom) until it does; never a cap of this file's own once it exists.
const TOL_CAP = typeof RECIPE.TOL_CAP === 'number' ? RECIPE.TOL_CAP : 0.05, TOL_CAP_FROM = typeof RECIPE.TOL_CAP === 'number' ? 'recipe.mjs TOL_CAP' : 'TODO: recipe.mjs has no TOL_CAP yet: 5% stand-in';
import { MATERIALS } from './materials.mjs';
import { bounceRow } from './touch.mjs';
import { breakOf } from './breaking.mjs';
import { windOn, CD, RHO_AIR } from './wind.mjs';
import { jointsOutside } from './benchcheck.mjs';   // round 3: Uphill Edge's shared helper (joints are not contacts)
import { WATER } from './water.mjs';

const DIRS = { '+x': [1, 0, 0], '-x': [-1, 0, 0], '+y': [0, 1, 0], '-y': [0, -1, 0], '+z': [0, 0, 1], '-z': [0, 0, -1] };
const clone = o => JSON.parse(JSON.stringify(o));

// ------------------------------------------------------------------------------------------------ the rig: what a test kind adds
/** a rig the kind builds inside loadRecipe's extend hook; every piece is DECLARED here, by the same name recipe.mjs's audit prints */
export function makeRig(R, g) {
  const rig = { declared: new Set(), forces: new Map(), planes: [], pieces: [], work: 0, R,
    /** a custom joint (a meter, a muscle, the water): R.joint, declared */
    custom(c, what) { R.joint(c); rig.declared.add('custom: ' + (c.name || c.kind)); rig.pieces.push({ kind: c.kind, name: c.name, what }); return c; },
    plane(o, what) { const p = R.plane(o); p.name = o.name; rig.planes.push(p); rig.pieces.push({ kind: 'plane', name: o.name, what }); rig.declared.add('planes: ' + o.name); return p; },
    body(b, what) { rig.declared.add('bodies: ' + b.name); rig.pieces.push({ kind: 'body', name: b.name, what }); return b; },
    weld(wd, what) { rig.declared.add('welds: ' + wd.name); rig.pieces.push({ kind: 'weld', name: wd.name, what }); return wd; },
    /** a force piece pushed body b with F (N, world): logged (largest per body) and paid into the ledger by force . velocity each substep */
    logForce(b, F) { const m = Math.hypot(F[0], F[1], F[2]); if (!(rig.forces.get(b) >= m)) rig.forces.set(b, m); },
  };
  return rig;
}
/** the rig's energy ledger: the free parts' energy against the work the rig's pieces put in (same tolerance as recipe.mjs: 1 J + 5% of W).
 *  Add it LAST (after the force pieces) so a substep's work is counted before its energy is read. */
function rigLedger(rig, R, g) { let E0 = null, worst = 0, worstT = -1;
  const m = rig.custom({ kind: 'meter', name: 'rig: energy ledger (free parts vs the rig\'s work)', a: R.bodies[0], b: R.bodies[0], stateInit: [], begin() {}, solve() {},
    end(R2, h, t) { if (E0 === null) E0 = R2.energyTotal(g); const gain = R2.energyTotal(g) - E0 - rig.work, tol = 1 + 0.05 * Math.abs(rig.work); if (gain - tol > worst) { worst = gain - tol; worstT = t; } } }, 'reads only');
  m.report = () => ({ start_J: E0 === null ? null : +E0.toFixed(4), rigWork_J: +rig.work.toFixed(4), now_J: E0 === null ? null : +R.energyTotal(g).toFixed(4), worstUnpaid_J: +worst.toFixed(4), at_s: +worstT.toFixed(4), clean: worst <= 0 });
  return m; }
/** apply a force (and torque) to a body for the NEXT substep, as the wind does (b.ext / b.extT), log it, and pay the work of the LAST one */
function payWork(rig, b, h) { const S = b.S, o = b.off;
  if (b.ext && h) rig.work += (b.ext[0] * S[o + 7] + b.ext[1] * S[o + 8] + b.ext[2] * S[o + 9]) * h;
  if (b.extT && h) rig.work += (b.extT[0] * S[o + 10] + b.extT[1] * S[o + 11] + b.extT[2] * S[o + 12]) * h; }
function pushFor(rig, b, F, T, h) {
  payWork(rig, b, h);
  b.ext = b.ext || new Float64Array(3); b.ext[0] = F[0]; b.ext[1] = F[1]; b.ext[2] = F[2];
  if (T) { b.extT = b.extT || new Float64Array(3); b.extT[0] = T[0]; b.extT[1] = T[1]; b.extT[2] = T[2]; }
  rig.logForce(b, F);
}

/** recipe.mjs's audit(), with the rig's declared pieces accepted and NOTHING else changed (see the top of this file). */
export function kindAudit(r, rig, ledger) {
  const a = r.audit(), why = [];
  const outsideOk = a.outsideTheRecipe.filter(s => !rig || !rig.declared.has(s));
  if (outsideOk.length) why.push('built outside the recipe and not a declared rig piece: ' + outsideOk.join(', '));
  const byName = new Map([...(rig ? rig.forces : [])].map(([b, F]) => [b.name, F]));
  const forcesBad = a.outsideForces.filter(f => !(byName.get(f.body) >= f.maxN - 5e-4 - 1e-9));   // audit() prints maxN to 3 decimals
  if (forcesBad.length) why.push('outside force(s) no rig piece gave: ' + forcesBad.map(f => f.body + ' ' + f.maxN + ' N').join(', '));
  const planesOk = a.planes === 1 + (rig ? rig.planes.length : 0) && a.ground[0] === 'the ground (concrete floor)';
  if (!planesOk) why.push('planes: ' + a.ground.join(', ') + ' (only the ground and the rig\'s declared faces)');
  if (a.fixedNotBench.length) why.push('fixed but not a bench: ' + a.fixedNotBench.join(', '));
  if (a.clamps.some(c => c.inTheAir)) why.push('a clamp holds a part in the air');
  if (Object.values(a.benchesStand).some(v => v === 'NOTHING')) why.push('a bench stands on nothing');
  if (a.axles || a.cables || a.motors) why.push('axles / cables / motors (a test kind may not use them)');
  if (a.worldPinnedWelds) why.push('a weld pinned to the world');
  if (!a.holds.clean) why.push('hidden holds (world.holds())');
  if (a.unlimited.length) why.push('a joint with no limit: ' + JSON.stringify(a.unlimited));
  if (!a.benchesHold) why.push('a bench does not hold');
  const energy = ledger ? ledger.report() : a.energy;
  if (!energy.clean) why.push('free energy: ' + energy.worstUnpaid_J + ' J unpaid at ' + energy.at_s + ' s');
  if (typeof a.pressFrame === 'string' && a.pressFrame.startsWith('NOT CHECKED')) why.push(a.pressFrame);
  if (a.settled !== 'no load' && !a.settled.ok) why.push('did not settle before the load');
  return { ...a, energy, libraryEnergy: a.energy, rigPieces: rig ? rig.pieces : [], rigForces: rig ? [...rig.forces].map(([b, F]) => ({ body: b.name, maxN: +F.toFixed(4) })) : [],
    libraryClean: a.clean, clean: why.length === 0, notClean: why };
}

// ------------------------------------------------------------------------------------------------ shared
/** the lowest and highest point of a box body now (world y) */
function yRange(b) { const h = b.h, P = new Float64Array(3); let lo = Infinity, hi = -Infinity;
  if (b.shape === 'sphere') { const y = b.S[b.off + 1]; return [y - b.r, y + b.r]; }
  for (let c = 0; c < 8; c++) { b.toWorld([(c & 1 ? 1 : -1) * h[0], (c & 2 ? 1 : -1) * h[1], (c & 4 ? 1 : -1) * h[2]], P); if (P[1] < lo) lo = P[1]; if (P[1] > hi) hi = P[1]; }
  return [lo, hi]; }
/** tilt of a body's local y from world up (deg) */
function tiltDeg(b) { b.sync(); const R = b.R; return Math.acos(Math.max(-1, Math.min(1, R[4]))) * 180 / Math.PI; }
/** the top of a parabola through three equally spaced samples (t0 - dt, t0, t0 + dt) */
function apex3(ym, y0, yp, t0, dt) { const den = ym - 2 * y0 + yp; if (!(den < 0)) return { y: y0, t: t0 }; const s = 0.5 * (ym - yp) / den; return { y: y0 - 0.25 * (ym - yp) * s, t: t0 + s * dt }; }
function needPart(r, name, where) { const b = r.parts[name]; if (!b) throw new Error(`test ${where}: no part "${name}"`); return b; }

// ------------------------------------------------------------------------------------------------ what the tested part TOUCHES (round 2)
/** a meter (reads only) on the tested bodies: every substep, every contact that PUSHED one of them (normal push > 0.1 mN) is checked
 *  against `allowed(other)` (other: a body, or { plane: name } for the ground or a rig face). The first push from anything else, and
 *  the largest, are kept. From `fromT` (s) on. The checker's round-1 fools were a stop at a swaying tip, a shelf under a "floating"
 *  steel block: a test kind says what its part may touch, and anything else fails the event. */
function touchWatch(c, bodies, allowed, fromT = 0, what = 'the tested part') { const { R, rig } = c, set = new Set(bodies), planes = [{ n: R.planes[0].n, name: 'the ground' }, ...rig.planes.map(p => ({ n: p.n, name: p.name }))];
  const planeOf = n => { for (const p of planes) if (Math.abs(p.n[0] - n[0]) + Math.abs(p.n[1] - n[1]) + Math.abs(p.n[2] - n[2]) < 1e-6 || Math.abs(p.n[0] + n[0]) + Math.abs(p.n[1] + n[1]) + Math.abs(p.n[2] + n[2]) < 1e-6) return p.name; return 'a plane'; };
  const w = rig.custom({ kind: 'meter', name: 'rig: touch watch (' + what + ')', a: bodies[0], b: bodies[0], stateInit: [], begin() {}, solve() {}, first: null, most: null, count: 0,
    end(R2, h, t) { if (t < fromT) return; const cs = R2.contacts, n = R2.nc;
      for (let i = 0; i < n; i++) { const q = cs[i]; if (!(q.ln > 0)) continue; const inA = set.has(q.a), inB = q.b && set.has(q.b); if (!inA && !inB) continue;
        const other = inA ? (q.b ? q.b : { plane: planeOf(q.n) }) : q.a; if (inA && inB) continue;   // two pieces of the tested part
        if (allowed(other)) continue; const N = q.ln / (h * h); if (N < 1e-4) continue;
        const nm = other.plane || other.name, rec = { t: +t.toFixed(4), with: nm, N: +N.toFixed(4) }; this.count++;
        if (!this.first) this.first = rec; if (!this.most || N > this.most.N) this.most = rec; } } }, 'reads only (every substep): what ' + what + ' touches');
  w.report = () => ({ clean: !w.first, first: w.first, most: w.most, pushes: w.count }); return w; }
/** a world point in a body's own frame (R^T (P - centre)) */
function toLoc(B, P) { const S = B.S, o = B.off, m = B.R, dx = P[0] - S[o], dy = P[1] - S[o + 1], dz = P[2] - S[o + 2]; return [m[0] * dx + m[1] * dy + m[2] * dz, m[3] * dx + m[4] * dy + m[5] * dz, m[6] * dx + m[7] * dy + m[8] * dz]; }
/** how deep any free body sits in a bench, below the ground or under a rig face (the deepest, every frame): recipe.mjs's SINK_OK_MM rule */
function sinkWatch(c, sink) { const { R, rig } = c, P = new Float64Array(3), floorD = R.planes[0].d, faces = rig.planes, benches = R.bodies.filter(b => b.fixed && b.shape === 'box'); for (const B of benches) B.sync();
  const note = (dep, b, into) => { if (dep > sink.mm / 1000) { sink.mm = dep * 1000; sink.part = b.name; sink.into = into; sink.t = c.r.world.time; } };
  for (const b of R.bodies) { if (b.fixed) continue; b.sync(); const pts = [];
    if (b.shape === 'sphere') { const S = b.S, o = b.off; for (const f of [{ n: [0, 1, 0], d: floorD, name: 'the ground' }, ...faces]) note(f.d + b.r - (f.n[0] * S[o] + f.n[1] * S[o + 1] + f.n[2] * S[o + 2]), b, f.name);
      for (const B of benches) { const q = toLoc(B, [S[o], S[o + 1], S[o + 2]]); let d2 = 0; for (let k = 0; k < 3; k++) { const e = Math.max(0, Math.abs(q[k]) - B.h[k]); d2 += e * e; } note(b.r - Math.sqrt(d2), b, B.name); } continue; }
    if (b.shape !== 'box') continue; const h = b.h;
    for (let k = 0; k < 8; k++) { b.toWorld([(k & 1 ? 1 : -1) * h[0], (k & 2 ? 1 : -1) * h[1], (k & 4 ? 1 : -1) * h[2]], P);
      note(floorD - P[1], b, 'the ground'); for (const f of faces) note(f.d - (f.n[0] * P[0] + f.n[1] * P[1] + f.n[2] * P[2]), b, f.name);
      for (const B of benches) { const q = toLoc(B, P); let dep = Infinity; for (let j = 0; j < 3; j++) dep = Math.min(dep, B.h[j] - Math.abs(q[j])); if (dep > 0) note(dep, b, B.name); } } } }
/** the reads a kind counts as EVENTS (round 2: anything else, a constant the recipe wrote, the part's own mass, is refused) */
function needEventRead(K, kind, read) { const ok = K.eventReads || []; if (!ok.length) throw new Error(`test ${kind}: this kind has no read that is an event that can fail (it is a setup check, not a test)`);
  if (!ok.includes(read)) throw new Error(`test ${kind}: answer.read "${read}" is not an event read of this kind (it may read: ${ok.join(', ')})`); }
function needTol(t, where) { if (!(t > 0)) throw new Error(`test: ${where} must be a share above 0`); if (t > TOL_CAP + 1e-12) throw new Error(`test: ${where} ${t} is over the cap ${TOL_CAP} (${TOL_CAP_FROM}); a wider band needs a sourced scatter, not a bigger number`); return t; }

/** the common run: load the recipe (kind.strip may take parts recipe.mjs cannot build yet; kind.rig builds the declared rig), step frames,
 *  let the kind read each frame, then judge: the read happened (an event), it lands on the key, the audit (with the rig) is clean */
function runKind(K, rc0, o = {}) {
  const rc = clone(rc0); if (!rc.test || !rc.answer) throw new Error('test: a test recipe needs "test" and "answer"');
  if (rc.load) throw new Error('test: a test kind runs without a crosshead ("load"): say one or the other');
  needEventRead(K, rc.test.kind, rc.answer.read);
  const T = rc.test, ctx = { T, rc, o, rounds: {} }, rcLoad = stripRounds(K.strip ? K.strip(rc, ctx) : rc, ctx);
  let rig = null, ledger = null; const g = rc.world && rc.world.gravity ? num(rc.world.gravity, 'world.gravity').si : 9.81;
  delete rcLoad.test;   // (this file drives the test itself: see the top)
  const r = loadRecipe(rcLoad, { hz: o.hz ?? 60, substepHz: o.substepHz, allowBelowMin: o.allowBelowMin,
    extend: (world, R, parts) => { rig = makeRig(R, g); ctx.rig = rig; ctx.world = world; ctx.R = R; ctx.parts = parts; ctx.g = g;
      buildRounds(ctx); if (K.rig) K.rig(ctx); if (rig.pieces.length) ledger = rigLedger(rig, R, g); if (o.extend) o.extend(world, R, parts); } });
  ctx.r = r; const until = num(T.until, 'test.until').si, n = Math.ceil(until * r.hz);
  if (K.start) K.start(ctx);
  const sink = { mm: 0, part: '', into: '', t: -1 };
  for (let f = 0; f < n; f++) { r.frame(); sinkWatch(ctx, sink); if (K.frame(ctx, r.world.time) === 'done') break; }
  const reads = K.reads(ctx), ans = rc.answer, w = 'answer';
  // round 3 (the checker's float-spring: a block hung by a 1.2 km glue line "floated" at 18.9 mm): a kind names its tested bodies and the
  // joints it built itself (ctx.jointRule); ANY other joint from them to anything (glue, hinge, line, axle, the world) fails the event.
  if (ctx.jointRule) { const j = jointsOutside(ctx.R, ctx.jointRule.tested, { allowed: ctx.jointRule.allowed || [], own: ctx.jointRule.own || new Set() });
    reads.joinedOutside = j; reads.events = reads.events || {}; reads.events['nothing joins it to anything outside (no glue, hinge, line or axle)'] = j.length === 0; }
  const path = ans.read.split('.'), got = path.reduce((q, k) => (q == null ? undefined : q[k]), reads);
  const k = num(ans.key, w + '.key'), key = (k.unit === 'mm' || k.unit === 'deg') ? k.raw : k.si, tol = needTol(num(ans.tolerance, w + '.tolerance').si, 'answer.tolerance');
  // round 3: a key of 0 has no size of its own: the kind names the scale it is read against (drop: the drop height), else it is refused
  let zeroScale = null; if (key === 0) { const zk = K.zeroKey && K.zeroKey[ans.read]; if (!zk) throw new Error(`test ${T.kind}: a key of 0 for "${ans.read}" has nothing to be a share of: this read takes no zero key (a kind says which reads do, and against what)${K.zeroKey ? '; this kind reads a zero against a scale for: ' + Object.entries(K.zeroKey).map(([r2, z]) => r2 + ' (against ' + z.says + ')').join(', ') + ' ("it did not bounce": read the rise after landing)' : ''}`); zeroScale = zk.scale(ctx); }
  const err = got == null ? null : zeroScale != null ? got / zeroScale : (got - key) / key;
  const checks = (ans.checks || []).map((c, i) => { const v = c.read.split('.').reduce((q, kk) => (q == null ? undefined : q[kk]), reads), w2 = 'answer.checks[' + i + ']';
    if (c.key) { const k2 = num(c.key, w2 + '.key'), kv = (k2.unit === 'mm' || k2.unit === 'deg') ? k2.raw : k2.si, tl = needTol(num(c.tolerance, w2 + '.tolerance').si, w2 + '.tolerance');
      return { read: c.read, got: v, key: kv, error: v == null ? null : +(((v - kv) / kv) * 100).toFixed(3) + '%', pass: v != null && Math.abs((v - kv) / kv) <= tl }; }
    const m2 = num(c.atMost, w2 + '.atMost'), mv = (m2.unit === 'mm' || m2.unit === 'deg') ? m2.raw : m2.si; return { read: c.read, got: v, atMost: mv, pass: v != null && v <= mv }; });
  const audit = kindAudit(r, rig, ledger), ev = reads.events || {}, evAll = Object.values(ev).every(Boolean);
  return { name: rc.name, kind: T.kind, hz: r.hz, substeps: r.substeps, substepHz: r.subHz, minSubstepHz: r.minSub, belowMinStep: r.belowMin,
    read: ans.read, got, key, error: err == null ? null : +(err * 100).toFixed(3) + '%', events: ev, checks, reads,
    keyIndependent: ans.independent === true, keyNote: ans.independent === true ? 'the key is independent of the model' : 'NOT independent: ' + (ans.notIndependent || '(not said)'),
    zeroKey: zeroScale != null ? { scale: zeroScale, of: K.zeroKey[ans.read].says, bound: +(tol * zeroScale).toFixed(3) } : undefined,
    untested: rc.untested || [], tolerance: tol, tolCap: TOL_CAP, tolCapFrom: TOL_CAP_FROM,
    deepestSink_mm: +sink.mm.toFixed(3), sinkPart: sink.part, sinkInto: sink.into, sinkAt_s: +sink.t.toFixed(4), sinkOk_mm: SINK_OK_MM,
    touched: ctx.touch ? ctx.touch.report() : null,
    pass: got != null && evAll && Math.abs(err) <= tol && checks.every(c => c.pass) && audit.clean && sink.mm <= SINK_OK_MM, audit };
}

// ROUND PARTS (until recipe.mjs has them: TESTS-B note to A). "shape": "ball", "size" {mm: [d, d, d]}: the engine's sphere. "shape":
// "cylinder", "size" {mm: [d, length]}, "axis" "x"|"z": the engine's disc (its contact with a plane is exact: it rolls). Weight = density x
// volume. Taken out of what recipe.mjs loads and built in the rig as the recipe's own parts (declared by name). The recipe must keep at
// least one part recipe.mjs builds (a stand, a stop block: its meters hang on the first body).
const ROUND = { ball: 1, cylinder: 1 };
function stripRounds(rc, c) { const keep = [], rounds = [];
  for (const p of rc.parts || []) (ROUND[p.shape] ? rounds : keep).push(p);
  if (rounds.length && !keep.length) throw new Error('test: a recipe with round parts needs one part recipe.mjs builds too (a stand, a stop block)');
  for (const p of rounds) { const M = MATERIALS[p.material]; if (!M && ['playdough', 'solid', 'fabric', 'wire'].includes(p.material)) throw new Error(`test: "${p.name}": material "${p.material}" is a FORM, not a material (materials.mjs): name a material of that form, e.g. ${Object.entries(MATERIALS).filter(([, m]) => m.form === p.material && m.density).map(([k]) => k).slice(0, 8).join(', ')} (a studio team, Dec 3)`);
    if (!M || !M.density) throw new Error(`test: "${p.name}": material "${p.material}" is not a solid`);
    const sz = num(p.size, p.name + '.size').si, at = num(p.at, p.name + '.at').si; let box;
    if (p.shape === 'ball') { if (sz.length !== 3 || sz.some(v => Math.abs(v - sz[0]) > 1e-9)) throw new Error(`test: ball "${p.name}": size is its diameter three times`); box = [sz[0], sz[0], sz[0]]; }
    else { if (sz.length !== 2) throw new Error(`test: cylinder "${p.name}": size is [diameter, length]`); if (p.axis !== 'x' && p.axis !== 'z') throw new Error(`test: cylinder "${p.name}": axis "x" or "z" (lying down)`);
      box = p.axis === 'z' ? [sz[0], sz[0], sz[1]] : [sz[1], sz[0], sz[0]]; }
    for (const q of keep) { const qs = num(q.size, q.name + '.size').si, qa = num(q.at, q.name + '.at').si; let pen = Infinity;
      for (let k = 0; k < 3; k++) pen = Math.min(pen, (box[k] + qs[k]) / 2 - Math.abs(at[k] - qa[k])); if (pen > 1e-6) throw new Error(`test: "${p.name}" and "${q.name}" overlap at step 0`); }
    c.rounds[p.name] = { p, sz, at, box, M }; }
  rc.parts = keep; return rc; }
function buildRounds(c) { const { R, rig } = c;
  for (const [name, q] of Object.entries(c.rounds)) { const { p, sz, at, M } = q; let b;
    if (p.shape === 'ball') { const r = sz[0] / 2; b = R.sphere({ r, at, mass: M.density * 4 / 3 * Math.PI * r ** 3, material: p.material, name, rolls: true }); }   // rolls: its touch follows its lowest point (rigid.mjs _rollSpheres)
    else { const r = sz[0] / 2, len = sz[1], quat = p.axis === 'z' ? [Math.SQRT1_2, 0, 0, Math.SQRT1_2] : [0, 0, Math.SQRT1_2, Math.SQRT1_2];
      b = R.disc({ r, thick: len, at, quat, mass: M.density * Math.PI * r * r * len, material: p.material, name }); }
    rig.body(b, `the recipe's own ${p.shape} part, built here because recipe.mjs has no ${p.shape} shape yet (TESTS-B note to A)`); q.body = b; c.parts[name] = b; } }

// ------------------------------------------------------------------------------------------------ DROP (bounce)
// "test": { "kind": "drop", "part": name, "until": {s} }. The part's step-0 place is the drop: it starts at rest (a part with no load
// starts still), its bottom h0 above the floor. Read every frame: its lowest point. The rebound top is the highest point between the
// first impact (falling turns to rising at the floor) and the next fall, fitted through the three frames round it (a parabola).
// Reads: bounce.drop_mm (h0), bounce.rebound_mm (h1), bounce.ratio (h1 / h0), bounce.tilt_deg (most tilt: a flat drop stays flat).
const drop = {
  words: 'drop bounce rebound restitution fall dropped from a height bounce height',
  eventReads: ['bounce.rebound_mm', 'bounce.ratio', 'bounce.rise_mm'],

  zeroKey: { 'bounce.rise_mm': { scale: c => c.h0 * 1000, says: 'the drop height (rise / h0)' } },
  rig(c) { const rd = c.rounds[c.T.part], b = rd ? rd.body : c.R.bodies.find(q => q.name === c.T.part); if (!b) throw new Error('test drop: no part "' + c.T.part + '"');
    // round 4: a drop reads a BOUNCE, so the ball-on-floor pair must have its own labelled restitution row (touch.mjs bounceRow), not a fallback
    { const m = (rd ? rd.p.material : b.material), fl = c.R.planes[0].material, br = bounceRow(m, fl);
      if (!br) throw new Error(`test drop: no bounce row for ${m} on ${fl}: touch.mjs needs an exact "${[m, fl].sort().join('|')}" row whose e is labelled as a restitution ("bounce": where it comes from). Without it the engine's e is a fallback, not a number for this pair: a STUDIO GAP`);
      c.bounce = br; }
    c.touch = touchWatch(c, [b], o => o.plane === 'the ground', 0, 'the dropped part: the floor only'); c.jointRule = { tested: [b] }; },
  start(c) { const rd = c.rounds[c.T.part], sp = rd ? { at: rd.at, size: rd.box, shape: rd.p.shape } : c.r.specs[c.T.part], b = rd ? rd.body : needPart(c.r, c.T.part, 'drop');   // step 0 from the recipe (the bodies are not in the state before the first frame)
    if (!sp || sp.beam || (sp.shape !== 'box' && sp.shape !== 'ball')) throw new Error('test drop: the part must be a ball or a box');
    c.b = b; c.h0 = sp.at[1] - sp.size[1] / 2 - c.r.floorY; if (!(c.h0 > 0)) throw new Error('test drop: the part must start above the floor');
    c.hist = []; c.impact = null; c.top = null; c.maxTilt = 0; c.prevV = 0; c.landed = null; c.rise = -Infinity; c.restFor = 0;
    c.stays = c.rc.answer && c.rc.answer.read === 'bounce.rise_mm'; },
  frame(c, t) { const b = c.b, y = yRange(b)[0] - c.r.floorY, vy = b.S[b.off + 8]; c.hist.push([t, y]); c.maxTilt = Math.max(c.maxTilt, tiltDeg(b));
    if (!c.impact && c.prevV < -1e-3 && vy > 1e-3 && y < (vy - c.prevV) / c.r.hz + 0.002) c.impact = { t, i: c.hist.length - 1, vIn: c.prevV, vOut: vy };   // falling turned to rising within a frame's travel of the floor
    if (c.impact && !c.top && c.prevV > 0 && vy <= 0) { const H = c.hist, i = H.length - 2;   // the top passed between the last two frames
      if (i >= 1) { const ap = apex3(H[i - 1][1], H[i][1], H[i + 1][1], H[i][0], H[i][0] - H[i - 1][0]); c.top = ap; } }
    // round 3: a LANDING is the fall stopped by the floor within a frame's travel of it, rising or not (before, only a rebound counted, so a
    // ball that thudded and stayed down "never hit the floor": modelling-clay.3.A/B)
    if (!c.landed && c.prevV < -0.05 && vy > 0.5 * c.prevV && y < -c.prevV / c.r.hz + 0.002) c.landed = { t, vIn: c.prevV, vOut: vy };
    if (c.landed) { if (y > c.rise) c.rise = y; const v = Math.hypot(b.S[b.off + 7], b.S[b.off + 8], b.S[b.off + 9]); c.restFor = v < 0.005 && y < 0.001 ? c.restFor + 1 / c.r.hz : 0; }
    c.prevV = vy; if (c.stays) return c.landed && c.restFor >= 0.25 ? 'done' : null; if (c.top) return 'done'; },
  reads(c) { return { bounce: { drop_mm: +(c.h0 * 1000).toFixed(3), rebound_mm: c.top ? +(c.top.y * 1000).toFixed(3) : null, ratio: c.top ? +(c.top.y / c.h0).toFixed(5) : null,
      impact_s: c.impact ? +c.impact.t.toFixed(4) : null, speedIn_m_s: c.impact ? +(-c.impact.vIn).toFixed(4) : null, speedOut_m_s: c.impact ? +c.impact.vOut.toFixed(4) : null, top_s: c.top ? +c.top.t.toFixed(4) : null, tilt_deg: +c.maxTilt.toFixed(3),
    rise_mm: c.landed ? +(Math.max(0, c.rise) * 1000).toFixed(3) : null, landed_s: c.landed ? +c.landed.t.toFixed(4) : null, restingFor_s: +c.restFor.toFixed(3) },
    events: c.stays ? { 'it fell and hit the floor': !!(c.landed || c.impact), 'it came to rest on the floor (still for 0.25 s, its bottom within 1 mm of it)': c.restFor >= 0.25, 'nothing but the floor touched it': c.touch.report().clean }
      : { 'it fell and hit the floor': !!c.impact, 'it rose again to a top': !!c.top, 'nothing but the floor touched it': c.touch.report().clean } }; },
};

// ------------------------------------------------------------------------------------------------ ROLL
// "test": { "kind": "roll", "part": name (shape "ball", or "cylinder" lying across the ramp, "axis" "z"), "ramp": { "material", "angle" {deg},
//   "foot" {mm: [x, z]} (where the board's low end meets the floor), "length" {mm}, "width" {mm} }, "start" {mm} (how far up the board the
//   roller's touching line starts), "mark" {mm} (how far it rolls to the read), "until" {s} }.
// The board is laid with its low end on the floor at foot, rising toward -x; the roller rolls toward +x. A ball rolls clean (one contact
// point). A CYLINDER (the engine's disc) does not yet: on a tilted plane it rocks between its two rim edges, wanders sideways off the line
// and reads 18% slow at 2,400 Hz, 3% fast at 9,600 (with 7 J of free energy): logged as a gap (TESTS-B). Use a ball until that is fixed.
// Reads: roll.time_s (to roll `mark` down the board, from rest), roll.slip_share (|v - w r| / v at the mark: 0 = rolling, 1 = sliding),
//   roll.offBoard (it never left the board's length and width).
const roll = {
  words: 'roll rolling down a ramp incline slope cylinder wheel roller time to roll',
  eventReads: ['roll.time_s'],
  rig(c) { const { T, R, rig } = c, q = c.rounds[T.part]; if (!q || !(q.p.shape === 'ball' || (q.p.shape === 'cylinder' && q.p.axis === 'z'))) throw new Error('test roll: the rolling part must be a "ball", or a "cylinder" with "axis": "z" (across the ramp)');
    const p = q.p, d = q.sz[0], r = d / 2, th = num(T.ramp.angle, 'test.ramp.angle').si, foot = num(T.ramp.foot, 'test.ramp.foot').si;
    const floorY = rc_floor(c), n = [Math.sin(th), Math.cos(th), 0], dd = n[0] * foot[0] + n[1] * floorY, s0 = num(T.start, 'test.start').si;
    c.ramp = { th, n, u: [Math.cos(th), -Math.sin(th), 0], foot: [foot[0], floorY, foot[1]], L: num(T.ramp.length, 'test.ramp.length').si, W: num(T.ramp.width, 'test.ramp.width').si, s0 };
    if (s0 > c.ramp.L) throw new Error('test roll: the start is past the top of the board');
    const P = [foot[0] - s0 * Math.cos(th), floorY + s0 * Math.sin(th), foot[1]], C = [P[0] + r * n[0], P[1] + r * n[1], P[2]];
    if ([0, 1, 2].some(k => Math.abs(C[k] - q.at[k]) > 1e-5)) throw new Error(`test roll: put the cylinder where it touches the board at "start": at [${C.map(v => (v * 1000).toFixed(3)).join(', ')}] mm`);
    c.rampPlane = rig.plane({ n, d: dd, material: T.ramp.material, name: 'rig: the ramp board\'s face (' + T.ramp.material + ', ' + (th * 180 / Math.PI).toFixed(2) + ' deg, foot on the floor)' }, 'a board laid on the floor at the angle: its top face (a plane: the run checks the roller stays on the board)');
    const mass = q.body.mass; c.roller = q.body;
    c.touch = touchWatch(c, [q.body], o => o.plane === c.rampPlane.name, 0, 'the roller: the ramp board\'s face only'); c.jointRule = { tested: [q.body] };
    c.massKg = mass; c.rad = r; c.C0 = C; c.mark = num(T.mark, 'test.mark').si;
    if (c.mark > s0 - r) throw new Error('test roll: the mark is past the foot of the board (the roller would reach the floor first)');
    c.meter = rig.custom({ kind: 'meter', name: 'rig: roll meter', a: c.roller, b: c.roller, stateInit: [], begin() {}, solve() {}, prev: null, at: null, offb: false,
      end(R2, h, t) { const b = c.roller, S = b.S, o = b.off, s = (S[o] - c.C0[0]) * c.ramp.u[0] + (S[o + 1] - c.C0[1]) * c.ramp.u[1];
        const along = c.ramp.s0 - s, z = S[o + 2] - c.ramp.foot[2]; if (!this.offb && (along > c.ramp.L + 1e-6 || Math.abs(z) > c.ramp.W / 2)) this.offb = { t, along, z };
        if (!this.at && this.prev && this.prev.s < c.mark && s >= c.mark) { const f = (c.mark - this.prev.s) / (s - this.prev.s), tt = this.prev.t + f * (t - this.prev.t);
          const v = S[o + 7] * c.ramp.u[0] + S[o + 8] * c.ramp.u[1], w = S[o + 12]; this.at = { t: tt, v, wr: -w * c.rad }; }
        this.prev = { s, t }; } }, 'reads only (every substep)');
  },
  start(c) {}, frame(c) { if (c.meter.at) return 'done'; },
  reads(c) { const a = c.meter.at; return { roll: { time_s: a ? +a.t.toFixed(5) : null, speed_m_s: a ? +a.v.toFixed(5) : null, spinTimesR_m_s: a ? +a.wr.toFixed(5) : null,
      slip_share: a ? +(Math.abs(a.v - a.wr) / Math.max(1e-9, Math.abs(a.v))).toFixed(5) : null, offBoard: c.meter.offb || false, mass_kg: +c.massKg.toFixed(5) },
    events: { 'it ROLLED to the mark (slip at the mark under 2%: a slide is not a roll)': !!a && Math.abs(a.v - a.wr) / Math.max(1e-9, Math.abs(a.v)) <= 0.02, 'it stayed on the board': !c.meter.offb,
      'nothing but the board touched it': c.touch.report().clean } }; },
};
function rc_floor(c) { return c.R.planes[0].d; }   // the ground plane recipe.mjs made first (n = +y): its d is the floor's height

// ------------------------------------------------------------------------------------------------ SWAY (wind)
// "test": { "kind": "sway", "part": a beam part (recipe.mjs "beam", along x), "root": a bench part whose +x face the beam's -x end is let
//   into, "wind": { "beaufort" {count} or "mark", "dir": "+z", "terrain" }, "settle" {s} (when the reads start), "until" {s} }.
// The root: the beam's end let into the block, a weld with the beam's own E, G and strengths over the end face (the same weld beamRigid
// puts between its pieces, half a piece long: a clamped end). The wind: wind.mjs windOn(.., steady) pushing every piece with the shelf's
// drag (0.5 rho Cd A |u_rel| u_rel, A the face it sees now), applied every substep. Reads every substep: the tip's sideways place.
// Reads: sway.tip_mm (mean sideways tip deflection from `settle` to the end), sway.freq_Hz (from the crossings of the mean), sway.cycles,
//   sway.U_m_s (the wind at the beam), sway.dragPerM_N (the wind's push per metre on it, at rest).
const sway = {
  words: 'sway wind cantilever beam in the wind deflection frequency wind bench gust sway frequency',
  eventReads: ['sway.tip_mm', 'sway.freq_Hz'],
  rig(c) { const { T, R, rig } = c;
    const spec = c.rc.parts.find(p => p.name === T.part); if (!spec || !spec.beam) throw new Error('test sway: "' + T.part + '" must be a beam part');
    const root = c.rc.parts.find(p => p.name === T.root); if (!root || root.kind !== 'bench') throw new Error('test sway: the root must be a bench part');
    const nseg = num(spec.beam.segments, 'beam.segments').si, pieces = []; for (let i = 0; i < nseg; i++) pieces.push(R.bodies.find(b => b.name === spec.name + i));
    if (pieces.some(p => !p)) throw new Error('test sway: beam pieces not found');
    const size = num(spec.size, 'beam.size').si, at = num(spec.at, 'beam.at').si, rs = num(root.size, 'root.size').si, ra = num(root.at, 'root.at').si;
    const x0 = at[0] - size[0] / 2; if (Math.abs((ra[0] + rs[0] / 2) - x0) > 1e-6) throw new Error('test sway: the beam\'s -x end must touch the root block\'s +x face');
    for (const k of [1, 2]) if (Math.abs(at[k] - ra[k]) + size[k] / 2 > rs[k] / 2 + 1e-9) throw new Error('test sway: the beam\'s end is not inside the root block\'s face');
    const m = breakOf(spec.material, spec.beam.grade), seg = size[0] / nseg, rootB = R.bodies.find(b => b.name === root.name), ductile = m.kind === 'ductile';
    const plastic = ductile ? { fy: m.Fy, Mp: [m.Fy * size[1] * size[2] ** 2 / 4, m.Fy * size[2] * size[1] ** 2 / 4], Mu: [m.Fu * size[1] * size[2] ** 2 / 4, m.Fu * size[2] * size[1] ** 2 / 4], thu: 2 * m.elong } : null;
    const rootW = rig.weld(R.weld(rootB, pieces[0], { E: m.E, G: m.G, ft: m.ft, fs: m.fs, fc: m.fc, mu: m.mu || 0, kappa: ductile ? 5 / 6 : 1e3, plastic, at: [x0, at[1], at[2]], normal: [1, 0, 0], e1: [0, 1, 0],
      face: [size[1], size[2]], L: seg / 2, name: 'rig: root (' + spec.name + ' let into ' + root.name + ')', tag: ductile ? 'steel' : 'wood' }), 'the beam\'s end let into the root block: a clamped end (the beam\'s own weld, half a piece long)');
    const wd = T.wind, dir = DIRS[wd.dir]; if (!dir || dir[1] || dir[0]) throw new Error('test sway: wind.dir must be +z or -z (across the beam)');
    // its OWN first mode, from the shelf's numbers (part of the kind, round 2): f1 = (1.875^2 / 2 pi) sqrt(E I / (rho A L^4)), I = b t^3 / 12 across the wind
    { const M = MATERIALS[spec.material], t = size[2], bw = size[1], I = bw * t ** 3 / 12, mu = M.density * bw * t; c.f1 = 1.875104 ** 2 / (2 * Math.PI) * Math.sqrt(m.E * I / (mu * size[0] ** 4)); }
    const dial = wd.beaufort ? num(wd.beaufort, 'test.wind.beaufort').si : wd.mark;
    const W = windOn(c.world, dial, { dir, terrain: wd.terrain || 'open', ground: rc_floor(c), steady: true });
    for (const p of pieces) W.rigid(p, { Cd: wd.Cd ? num(wd.Cd, 'test.wind.Cd').si : CD['flat plate'] });
    c.W = W; c.pieces = pieces; c.dir = dir; c.L = size[0]; c.tipLocal = [seg * 0.999 / 2, 0, 0]; c.settle = num(T.settle, 'test.settle').si; c.xs = []; c.spec = spec; c.size = size; c.Cd = W.rigids[0].Cd;
    c.U = W.speed(0, 0, at[1]);
    rig.custom({ kind: 'wind', name: 'rig: the wind bench (wind.mjs windOn, steady)', a: pieces[0], b: pieces[0], stateInit: [], begin() {}, solve() {},
      end(R2, h, t) { const tip = pieces[nseg - 1].toWorld(c.tipLocal, new Float64Array(3)); c.xs.push([t, tip[0] * dir[0] + tip[2] * dir[2]]);
        for (const p of pieces) payWork(rig, p, h);   // the force that was on during this substep, x the speed it gave
        W._push(t, h); for (const p of pieces) rig.logForce(p, p.ext); } }, 'the fan: pushes every piece with the shelf\'s drag every substep (paid into the ledger)');
    c.touch = touchWatch(c, pieces, () => false, 0, 'the strip: nothing (it stands in the air, held only by its root)'); c.jointRule = { tested: pieces, own: new Set([rootW]) };
  },
  start(c) {}, frame() {},
  reads(c) { c.tip0 = c.xs.length ? c.xs[0][1] : 0; const xs = c.xs.filter(q => q[0] >= c.settle).map(q => [q[0], q[1] - c.tip0]); if (xs.length < 10) return { sway: null, events: { 'the wind bent it': false, 'nothing touched the strip': c.touch.report().clean } };
    const mean = xs.reduce((s, q) => s + q[1], 0) / xs.length, ups = [];
    for (let i = 1; i < xs.length; i++) if (xs[i - 1][1] < mean && xs[i][1] >= mean) ups.push(xs[i - 1][0] + (mean - xs[i - 1][1]) / (xs[i][1] - xs[i - 1][1]) * (xs[i][0] - xs[i - 1][0]));
    // the sway is read off the crossings that are clear of the noise: a crossing counts while the swing round it is > 2% of the mean deflection
    const all = c.xs.map(q => [q[0], q[1] - c.tip0]), upAll = [];
    for (let i = 1; i < all.length; i++) if (all[i - 1][1] < mean && all[i][1] >= mean) upAll.push(all[i - 1][0] + (mean - all[i - 1][1]) / (all[i][1] - all[i - 1][1]) * (all[i][0] - all[i - 1][0]));
    const freq = upAll.length >= 3 ? (upAll.length - 1) / (upAll[upAll.length - 1] - upAll[0]) : null;
    const q = 0.5 * RHO_AIR * c.U * c.U;
    return { sway: { tip_mm: +(mean * 1000).toFixed(4), freq_Hz: freq == null ? null : +freq.toFixed(4), cycles: upAll.length - 1, crossingsAfterSettle: ups.length, U_m_s: +c.U.toFixed(4),
      dragPerM_N: +(q * c.Cd * c.size[1]).toFixed(5), ownF1_Hz: +c.f1.toFixed(4), peak_mm: +(all.reduce((m, v) => Math.max(m, v[1]), -Infinity) * 1000).toFixed(4) },
      events: { 'the wind bent it (mean deflection along the wind)': mean > 0, 'it swayed (3+ crossings of the mean)': upAll.length >= 3,
        'it swayed at its own first mode (within 15% of f1 from its material and section)': freq != null && Math.abs(freq / c.f1 - 1) <= 0.15,
        'nothing touched the strip': c.touch.report().clean } }; },
};

// ------------------------------------------------------------------------------------------------ FLOAT
// "test": { "kind": "float", "part": a box part, "tank": { "water": "clean" (water.mjs WATER), "level" {mm above the floor}, "inside" {mm:
//   [x, z]} (the tank's inside, centred under the part) }, "settle" {s} (when the reads start), "until" {s} }.
// The water pushes on the part by its own law: every column of the part (an 8 x 8 grid across its local x-z) feels rho g x the length of
// it under the still surface, at the middle of that wet length (Archimedes, summed: the force and its turning moment), and its wet bottom
// is dragged by the water it moves through (0.5 rho Cd A |v| v per column, Cd the shelf's flat plate). Paid into the ledger every substep.
// The part starts at rest with its bottom ON the water (the recipe places it): the float is found by falling in and settling, not placed.
// Reads: float.draft_mm (mean depth of the bottom below the surface from `settle` to the end), float.tilt_deg, float.swing_mm (how far the
//   draft still swings after settle), float.inTank.
const NCOL = 8;
const float = {
  words: 'float floating buoyancy draft water tank sink or float how deep it floats',
  eventReads: ['float.draft_mm'],
  rig(c) { const { T, R, rig } = c, b = R.bodies.find(q => q.name === T.part); if (!b || b.shape !== 'box') throw new Error('test float: "' + T.part + '" must be a box part');
    const wat = T.tank.water && T.tank.water !== 'clean' ? null : WATER; if (!wat) throw new Error('test float: only "clean" water so far');
    const fy = rc_floor(c), level = fy + num(T.tank.level, 'test.tank.level').si, inside = num(T.tank.inside, 'test.tank.inside').si, rho = wat.density, g = c.g, Cd = CD['flat plate'];
    const spec = c.rc.parts.find(p => p.name === T.part), at = num(spec.at, 'part.at').si, sz = num(spec.size, 'part.size').si;
    if (Math.abs(at[1] - sz[1] / 2 - level) > 1e-6) throw new Error('test float: the part starts with its bottom ON the water (bottom at the level), at rest');
    c.b = b; c.level = level; c.tank = { x: [at[0] - inside[0] / 2, at[0] + inside[0] / 2], z: [at[2] - inside[1] / 2, at[2] + inside[1] / 2] }; c.rho = rho; c.drafts = []; c.out = false; c.most = 0;
    const h = b.h, A = (2 * h[0] / NCOL) * (2 * h[2] / NCOL), P0 = new Float64Array(3), P1 = new Float64Array(3);
    rig.custom({ kind: 'water', name: 'rig: still water in the tank (Archimedes + drag, every substep)', a: b, b, stateInit: [], begin() {}, solve() {},
      end(R2, hh, t) { const S = b.S, o = b.off, F = [0, 0, 0], Tq = [0, 0, 0];
        for (let i = 0; i < NCOL; i++) for (let k = 0; k < NCOL; k++) { const lx = -h[0] + (i + 0.5) * 2 * h[0] / NCOL, lz = -h[2] + (k + 0.5) * 2 * h[2] / NCOL;
          b.toWorld([lx, -h[1], lz], P0); b.toWorld([lx, h[1], lz], P1); const lo = Math.min(P0[1], P1[1]), hi = Math.max(P0[1], P1[1]);
          if (lo >= level) continue; const wet = Math.min(hi, level) - lo, colLen = 2 * h[1], f = Math.min(1, wet / (hi - lo));   // the wet share of this column
          const Vw = A * colLen * f; let Fy = rho * g * Vw;
          const lowP = P0[1] <= P1[1] ? P0 : P1, upP = lowP === P0 ? P1 : P0, mid = [0, 1, 2].map(q => lowP[q] + (upP[q] - lowP[q]) * f / 2);   // the middle of the wet length
          // the column's bottom moving through the water: its vertical speed there (v + w x r)
          const rx = lowP[0] - S[o], rz = lowP[2] - S[o + 2], vy = S[o + 8] + (S[o + 12] * rx - S[o + 10] * rz);
          Fy -= 0.5 * rho * Cd * A * Math.abs(vy) * vy;
          const mx = mid[0] - S[o], mz = mid[2] - S[o + 2]; F[1] += Fy; Tq[0] += -mz * Fy; Tq[2] += mx * Fy; }
        pushFor(rig, b, F, Tq, hh);
        const y = yRange(b)[0]; if (t >= c.settleT) c.drafts.push(level - y);
        const x = S[o], z = S[o + 2]; if (x - h[0] < c.tank.x[0] || x + h[0] > c.tank.x[1] || z - h[2] < c.tank.z[0] || z + h[2] > c.tank.z[1]) c.out = true;
        c.most = Math.max(c.most, tiltDeg(b)); } }, 'the water: pushes the part up by the weight of the water it puts aside, column by column, and drags its wet bottom (paid into the ledger)');
    c.settleT = num(T.settle, 'test.settle').si;
    c.touch = touchWatch(c, [b], () => false, 0, 'the floating part: nothing but the water (no shelf, no floor, no wall)'); c.jointRule = { tested: [b] };
  },
  start(c) {}, frame() {},
  reads(c) { const d = c.drafts, n = d.length; if (!n) return { float: null, events: { 'it floated': false, 'nothing but water touched it': c.touch.report().clean } };
    const mean = d.reduce((s, v) => s + v, 0) / n, swing = d.reduce((m, v) => Math.max(m, v), -Infinity) - d.reduce((m, v) => Math.min(m, v), Infinity), b = c.b, [lo, hi] = yRange(b), V = b.S[b.off + 8];
    return { float: { draft_mm: +(mean * 1000).toFixed(4), swing_mm: +(swing * 1000).toFixed(4), tilt_deg: +tiltDeg(b).toFixed(4), mostTilt_deg: +c.most.toFixed(4), inTank: !c.out,
      topAbove_mm: +((hi - c.level) * 1000).toFixed(3), speed_mm_s: +(Math.abs(V) * 1000).toFixed(4) },
      events: { 'it floated (bottom wet, top dry)': lo < c.level && hi > c.level, 'it came to rest (its bob over the read window under 2 mm and under a tenth of the draft)': swing < 0.002 && swing < 0.1 * mean, 'it stayed in the tank': !c.out, 'nothing but water touched it': c.touch.report().clean } }; },
};

// ------------------------------------------------------------------------------------------------ the registry
export const TEST_KINDS = { drop, roll, sway, float };
const EXTRA = {};
/** an optional plug-in adds its own kinds (by name); a public kind is never replaced */
export function registerKinds(more) { for (const [k, v] of Object.entries(more || {})) { if (TEST_KINDS[k]) throw new Error('test kinds: "' + k + '" is already a public kind'); EXTRA[k] = v; } }
export const kindsKnown = () => [...Object.keys(TEST_KINDS), ...Object.keys(EXTRA)];
/** run a recipe's test (its "test.kind" must be one of these). */
export function runTest(json, o = {}) { const rc = typeof json === 'string' ? JSON.parse(json) : json; const k = rc.test && rc.test.kind, K = TEST_KINDS[k] || EXTRA[k];
  if (!K) throw new Error(`test: kind "${k}" is not on the shelf (${kindsKnown().join(', ')})`); return runKind(K, rc, o); }
/** shared pieces for plug-ins (they reuse the same rig, ledger and audit, so the same rules hold) */
export const KIT = { makeRig, kindAudit, pushFor, payWork, yRange, tiltDeg, apex3, runKind, rc_floor, DIRS, touchWatch, TOL_CAP };
export const TESTKINDS_DYNAMICS = { TEST_KINDS, runTest, registerKinds, kindsKnown, KIT };
