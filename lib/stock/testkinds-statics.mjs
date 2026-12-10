

import { MATERIALS } from './materials.mjs';
import { pair } from './touch.mjs';
import { pinShear, PEG_WOOD } from './fasteners.mjs';
import { BEARING, jointsOutside } from './benchcheck.mjs';

const RAD = Math.PI / 180, Z = [0, 0, 1];
const lab = (v, src, u = 'mm', is = 'OURS') => ({ [u]: v, is, src: 'testkinds-statics.mjs: ' + src });
const zAngle = b => { const q = b.quaternion(); return 2 * Math.atan2(q[2], q[3]); };   // a body's turn about world z (it starts square)
const speed = b => { const V = b.velocity(); return Math.sqrt(V[0] * V[0] + V[1] * V[1] + V[2] * V[2]); };
const partOf = (rc, n, w) => { const p = (rc.parts || []).find(q => q.name === n); if (!p) throw new Error(`recipe: test.${w} names no part "${n}"`); return p; };
const A36 = MATERIALS.steel.grades['A36 (angles, channels, plate)'];

// ---------------------------------------------------------------------------------------------------------- shared pieces
/** listen to every impulse the physics puts on one FIXED body (a bench part: a scale pan, a stop post). Chained onto R._push the way
 *  benchcheck.mjs benchMeter does (both see every push). acc() -> { F: [x, y, z], M: [about origin] } impulses since the last take(). */
function listen(R, body) {
  const a = { F: [0, 0, 0], M: [0, 0, 0] }, push0 = R._push;
  R._push = function (b, rx, ry, rz, px, py, pz, sg) { if (b === body) { const S = b.S, o = b.off, wx = S[o] + rx, wy = S[o + 1] + ry, wz = S[o + 2] + rz, fx = px * sg, fy = py * sg, fz = pz * sg;
      a.F[0] += fx; a.F[1] += fy; a.F[2] += fz; a.M[0] += wy * fz - wz * fy; a.M[1] += wz * fx - wx * fz; a.M[2] += wx * fy - wy * fx; }
    return push0.call(this, b, rx, ry, rz, px, py, pz, sg); };
  return { take(ih2) { const out = { F: a.F.map(v => v * ih2), M: a.M.map(v => v * ih2) }; a.F.fill(0); a.M.fill(0); return out; } };
}

/** BEARINGS: shaft stubs from a free body into bench posts, as ball joints on the body's axis (two of them: the body may only turn about
 *  the line through them). mounts: [{ post, at: world point }] (the body starts square, so its local point is at - its centre). Each ball
 *  joint pushes the body and pushes BACK on ITS post (the bench meter reads the post's load), and its stub shears past EC3 0.6 fu A
 *  (fasteners.mjs pinShear, one plane a stub, A36 steel): then they let go (state, scrub-safe). */
export function bearing(R, body, mounts, { centre, shaft, name }) {
  const pts = mounts.map(m => ({ post: m.post, l: [m.at[0] - centre[0], m.at[1] - centre[1], m.at[2] - centre[2]], w: m.at.slice(), lam: [0, 0, 0] }));
  const limit = pinShear({ d: shaft, planes: 1, fu: A36.Fu / 1e6 }), PA = new Float64Array(3);
  const j = R.joint({ kind: 'bearing', name: name || 'bearing', a: body, b: pts[0].post, stateInit: [0, -1], limit, most: 0, shaft_mm: shaft,
    begin() { for (const p of pts) p.lam.fill(0); },
    solve(R2) { const S = R2.world.state; if (S[this.off] > 0.5) return; const a = body, o = a.off, Sa = a.S;
      for (const p of pts) for (let k = 0; k < 3; k++) { const post = p.post, Sp = post.S, op = post.off; a.toWorld(p.l, PA); const C = PA[k] - p.w[k]; if (C === 0) continue;
        const rx = PA[0] - Sa[o], ry = PA[1] - Sa[o + 1], rz = PA[2] - Sa[o + 2], e = [0, 0, 0]; e[k] = 1;
        const w = R2._w(a, rx, ry, rz, e[0], e[1], e[2]); if (w <= 0) continue; const dl = -C / w; p.lam[k] += dl;
        R2._push(a, rx, ry, rz, e[0] * dl, e[1] * dl, e[2] * dl, 1);
        R2._push(post, PA[0] - Sp[op], PA[1] - Sp[op + 1], PA[2] - Sp[op + 2], e[0] * dl, e[1] * dl, e[2] * dl, -1); } },
    end(R2, h, t) { const S = R2.world.state; if (S[this.off] > 0.5) return; const ih2 = 1 / (h * h);
      for (const p of pts) { const F = Math.sqrt(p.lam[0] ** 2 + p.lam[1] ** 2 + p.lam[2] ** 2) * ih2; if (F > this.most) this.most = F;
        if (F > limit) { S[this.off] = 1; S[this.off + 1] = t; } } },
    get broken() { return R.world.state && this.off >= 0 ? R.world.state[this.off] > 0.5 : false; } });
  return j;
}

/** A GEAR MOTOR on a free body turning about world z (its bearing holds the rest): drives toward `speed` (rad/s, from t0) with no more than
 *  `torque` (its stall torque); before t0 it holds still (its brake). Its stator pushes the torque back on the post it is bolted to (a
 *  couple, read by the bench meter). work(h) = torque x the substep's turn (for the energy ledger). */
// ramp (s, optional; Dec 3, Three Legs): a SOFT START, the speed rising linearly from 0 over `ramp`. A speed step at t0 at a fine substep
// (19,200 Hz) jolted a pegged stool's sockets to 100+ N m in four frames and pulled its legs out; with a 0.5 s start they stay at 0.2% use.
export function gearMotor(R, body, post, { speed: w, torque, t0, name, ramp = 0 }) {
  const m = R.motor(body, { speed: t => (t < t0 ? 0 : ramp > 0 ? w * Math.min(1, (t - t0) / ramp) : w), torque });
  let turned = 0;
  R.joint({ kind: 'meter', name: (name || 'motor') + ' stator', a: body, b: body, stateInit: [], begin() {}, solve() {},
    end(R2, h) { const tau = m.lam / (h * h), d = 0.05, f = tau / (2 * d) * h * h;   // the stator's couple on the post: -tau about z (two pushes 2d apart)
      R2._push(post, 0, d, 0, -f, 0, 0, -1); R2._push(post, 0, -d, 0, f, 0, 0, -1); } });
  return { m, work: (h) => { const dth = R._dtheta(body, Z); turned += dth; return (m.lam / (h * h)) * dth; }, get turned() { return turned; } };
}

// ---------------------------------------------------------------------------------------------------------- weigh
const weigh = {
  words: 'weigh weight scale mass grams kilograms how heavy balance',
  build(ctx) { const { test, num, parts, specs, R, g } = ctx;
    const pan = parts[test.scale]; if (!pan || specs[test.scale].kind !== 'bench') throw new Error('recipe: test "weigh": "scale" must be a bench part (the scale pan, standing on the floor)');
    const names = test.build || Object.keys(parts).filter(n => specs[n].kind !== 'bench'), build = new Set(names.map(n => parts[n]));
    if (!names.length || names.some(n => !parts[n] || specs[n].kind === 'bench')) throw new Error('recipe: test "weigh": "build" lists the free parts that are weighed');
    const t0 = num(test.start, 'test.start').si, until = num(test.until, 'test.until').si, win = num(test.window, 'test.window').si;
    if (until - win < t0) throw new Error('recipe: test "weigh": the read window must start after test.start (the build has come to rest)');
    const ear = listen(R, pan), st = { firstTouch: -1, beforeMax: 0, sumF: 0, sumH: 0, n: 0, fastest: 0, other: [], rs: [] };
    R.joint({ kind: 'meter', name: 'scale pan load cell', a: pan, b: pan, stateInit: [], begin() {}, solve() {},
      end(R2, h, t) { const F = -ear.take(1 / (h * h)).F[1];   // the pan is pushed DOWN by what rests on it
        if (st.firstTouch < 0) { if (F > 1e-6) st.firstTouch = t; else st.beforeMax = Math.max(st.beforeMax, Math.abs(F)); }
        if (t >= until - win) { st.sumF += F * h; st.sumH += h; st.n++; for (const b of build) st.fastest = Math.max(st.fastest, speed(b));
          for (let i = 0; i < R2.nc; i++) { const c = R2.contacts[i]; if (!(c.ln > 0)) continue; const A = build.has(c.a), B = c.b ? build.has(c.b) : false;   // a contact that pushed this substep
            if ((c.a === pan && !build.has(c.b)) || (c.b === pan && !build.has(c.a))) { const o2 = c.a === pan ? c.b : c.a, nm = 'on the pan, not in build: ' + (o2 ? o2.name : '?'); if (!st.other.includes(nm)) st.other.push(nm); }   // round 2 (weigh-ballast): every body on the pan is weighed or refused
            if (A !== B) { const other = A ? c.b : c.a; if (other !== pan) { const nm = other ? other.name : 'the ground'; if (!st.other.includes(nm)) st.other.push(nm); } } } } } });
    ctx.constraints.push({ kind: 'scale pan (a bench part: the load cell reads every push on it, every substep)', scale: test.scale, weighs: names, window_s: win });
    return { t0, until, machine: {},
      frame() { return null; },
      read() { const F = st.sumH > 0 ? st.sumF / st.sumH : null, still = st.fastest <= ctx.SETTLE_V, jo = jointsOutside(R, build);   // round 3: a joint from the build to anything is a hidden hold
        return { got: F == null ? null : F / g, unit: 'g', event: 'the build landed on the pan (the reading rose from nothing) and lay still on it, touching nothing else, and nothing outside the build touched the pan, and nothing joins the build to anything else (glue, hinge, cable...)',
          happened: F != null && st.firstTouch >= 0 && st.beforeMax < 1e-6 && still && st.other.length === 0 && jo.length === 0 && F > 0,
          readout: { force_N: F == null ? null : +F.toFixed(4), grams: F == null ? null : +(F / g * 1000).toFixed(3), firstTouch_s: +st.firstTouch.toFixed(4), readingBeforeTouch_N: +st.beforeMax.toExponential(2),
            fastestInWindow_mm_s: +(st.fastest * 1000).toFixed(4), touchesOtherThanPan: st.other, jointsOutside: jo } }; } };
  },
};

// ---------------------------------------------------------------------------------------------------------- bend / break
/** the three-point rig of pine-beam.json, built round any "beam" part (a solid rectangular section along x): a steel knife on a block at
 *  one end (the pin), a FREE steel rocker link on a block at the other (it tilts as the end slides), a crosshead pushing down at midspan. */
function expandBeam(rc, kindName) {
  const t = rc.test, p = partOf(rc, t.on, 'on'); if (!p.beam) throw new Error(`recipe: test "${kindName}": part "${t.on}" must be a "beam" (see FORMAT.md)`);
  const S = p.size.mm, A = p.at.mm, L = t.span && t.span.mm; if (!(L > 0)) throw new Error(`recipe: test "${kindName}": "span" {mm} between the supports`);
  const h = S[1], b = S[2], yb = A[1] - h / 2, zW = b + 40, nseg = p.beam.segments.count, seg = S[0] / nseg;
  if (S[0] < L + 10) throw new Error(`recipe: test "${kindName}": the beam (${S[0]} mm) must overhang both supports (span ${L} mm)`);
  if (yb < 80) throw new Error(`recipe: test "${kindName}": lift the beam: its bottom must be at least 80 mm above the floor (the rocker stands 60 mm)`);
  for (const sx of [-L / 2, L / 2]) { const u = sx - (A[0] - S[0] / 2), toWeld = Math.abs(u / seg - Math.round(u / seg)) * seg; if (toWeld < 10) throw new Error(`recipe: test "${kindName}": a support sits ${toWeld.toFixed(1)} mm from a weld between beam pieces: put each support under a piece's middle (a roller under a weld catches both corners)`); }
  const src = 'the three-point rig (as recipes/pine-beam.json: Dec 2, the builder)';
  rc.parts.push(
    { name: 'pin block', kind: 'bench', material: 'steel', shape: 'box', why: 'the pin end base', size: lab([40, yb - 10, zW], src), at: lab([A[0] - L / 2, (yb - 10) / 2, A[2]], src) },
    { name: 'pin knife', kind: 'bench', material: 'steel', shape: 'box', why: 'the pin: a 4 mm knife edge (narrow: the span stays put as the beam tilts)', size: lab([4, 10, zW], src), at: lab([A[0] - L / 2, yb - 5, A[2]], src) },
    { name: 'rocker block', kind: 'bench', material: 'steel', shape: 'box', why: 'the rocker end base', size: lab([40, yb - 60, zW], src), at: lab([A[0] + L / 2, (yb - 60) / 2, A[2]], src) },
    { name: 'rocker link', material: 'steel', shape: 'box', why: 'a FREE 4 x 60 mm steel link standing on its block: it tilts as the beam end slides (a rocker bearing); nothing holds it', size: lab([4, 60, zW], src), at: lab([A[0] + L / 2, yb - 30, A[2]], src) });
  rc.load = { kind: 'push', on: t.on, toward: '-y', at: lab([0, h / 2, 0], 'the top face at midspan'), speed: t.speed, start: t.start, cell: t.cell, until: t.until, reactsOn: 'floor',
    reactsWhy: 'the testing machine stands on the floor beside the rig and pushes down between the supports' };
  if (kindName === 'bend') { if (!t.load) throw new Error('recipe: test "bend": "load" {N}: the load the sag is read at'); p.beam.readSagAt = { N: [t.load.N], is: t.load.is, src: 'test.load' }; }
  return rc;
}
const sagFit = (q, Fk) => { if (!q || q.n < 3) return null; const den = q.n * q.sFF - q.sF * q.sF; if (den <= 0) return null; const b = (q.n * q.sFS - q.sF * q.sS) / den; return (q.sS - b * q.sF) / q.n + b * Fk; };
// round 2 (bend-prop-gap2, bend-prop-free): the two supports must carry what the crosshead pushes. Listen to the pin knife and the rocker
// block (the rocker link stands on it); their rise over their settled load (beam + link weight, read in the 50 ms before the push) is
// summed beside the push, substep by substep, while the read is taken. A prop under the beam takes its share and the sums part.
function supportMeter(R, parts, load, inRead) {
  const ears = [listen(R, parts['pin knife']), listen(R, parts['rocker block'])], st = { base: 0, baseH: 0, R: 0, P: 0, n: 0 };
  R.joint({ kind: 'meter', name: 'support reactions', a: parts['pin knife'], b: parts['pin knife'], stateInit: [], begin() {}, solve() {},
    end(R2, h, t) { const ih2 = 1 / (h * h), Rs = -(ears[0].take(ih2).F[1] + ears[1].take(ih2).F[1]);
      if (t < load.t0) { if (t >= load.t0 - 0.05) { st.base += Rs * h; st.baseH += h; } return; }
      const P = Math.max(0, load.sign * load.press.force); if (inRead(P)) { st.R += (Rs - st.base / (st.baseH || 1)) * h; st.P += P * h; st.n++; } } });
  return { report() { return { supportsCarry_share: st.P > 0 ? +(st.R / st.P).toFixed(4) : null, readSubsteps: st.n }; }, ok() { return st.P > 0 && st.n >= 3 && Math.abs(st.R / st.P - 1) <= 0.02; } };
}
const rigBreaksOf = r => r.R.breaks.filter(b => r.load.beam.welds.some(q => q.name === b.name) && (b.why === 'shear' || b.why === 'crush')).map(b => b.name + ' (' + b.why + ' at ' + b.t.toFixed(3) + ' s)');
const bend = {
  words: 'bend bending sag deflection deflect flex stiffness three point bend beam joist span',
  expand: rc => expandBeam(rc, 'bend'),
  build(ctx) { const { test, num, load, R, parts } = ctx, P = num(test.load, 'test.load').si, sup = supportMeter(R, parts, load, F => F >= 0.5 * P && F <= 1.5 * P);
    return { t0: load.t0, until: load.until, machine: {},
      frame(r) { return r.load.meter.peak >= 1.6 * P || r.R.breaks.length ? 'done' : null; },
      read(r) { const B = r.load.beam.meter || {}, q = B.sagAt && B.sagAt[P], s = sagFit(q, P), rb = rigBreaksOf(r), peak = r.load.meter.peak, jo = jointsOutside(R, r.load.beam.pieces);
        return { got: s, unit: 'mm', event: 'the crosshead carried the beam through ' + P + ' N (half to one and a half times it, every substep fitted) before anything broke, and the two supports carried what it pushed (within 2%)',
          happened: s != null && peak >= 1.5 * P && !!q && q.n >= 3 && rb.length === 0 && !(B.broke && B.lastF < 1.5 * P) && sup.ok() && jo.length === 0,
          readout: { jointsOutside: jo, ...sup.report(), sag_mm: s == null ? null : +(s * 1000).toFixed(4), peak_N: +peak.toFixed(1), fitSubsteps: q ? q.n : 0, broken: r.load.beam.welds.filter(w => w.broken).map(w => w.name), rigBreaks: rb } }; } };
  },
};
const brk = {
  words: 'break breaks snap snapped rupture modulus of rupture MOR yield plastic hinge fail strength how strong beam',
  expand: rc => expandBeam(rc, 'break'),
  build(ctx) { const { load, R, parts } = ctx, bm = load.beam, sup = supportMeter(R, parts, load, () => !(bm.meter && bm.meter.hinge) && !R.breaks.length);
    return { t0: load.t0, until: load.until, machine: {},
      frame(r) { const B = bm.meter; if (r.R.breaks.length) return 'done'; if (bm.ductile && B && B.hinge && B.lastS > B.hinge.sag + 0.005) return 'done'; return null; },
      read(r) { const B = bm.meter || {}, rb = rigBreaksOf(r), jo = jointsOutside(R, bm.pieces);
        if (bm.ductile) { const H = B.hinge; return { got: H ? H.F : null, unit: 'N', event: 'a full plastic hinge formed at midspan (the bar stopped carrying more moment at Fy x Zp and bent on, 5 mm past it)',
          happened: !!H && B.lastS > H.sag + 0.004 && rb.length === 0 && sup.ok() && jo.length === 0, readout: { jointsOutside: jo, ...sup.report(), plasticHinge_N: H ? +H.F.toFixed(1) : null, firstYield_N: B.firstYield ? +B.firstYield.F.toFixed(1) : null, sag_mm: +((B.lastS || 0) * 1000).toFixed(2), rigBreaks: rb } }; }
        const snap = r.R.breaks.find(b => bm.welds.some(q => q.name === b.name));
        return { got: snap ? r.load.meter.peak : null, unit: 'N', event: 'the beam SNAPPED in bending (a weld between its pieces broke in tension: M/Ze past MOR)',
          happened: !!snap && snap.why === 'tension' && rb.length === 0 && sup.ok() && jo.length === 0, readout: { jointsOutside: jo, ...sup.report(), snap_N: +r.load.meter.peak.toFixed(1), where: snap ? snap.name : null, why: snap ? snap.why : null, at_s: snap ? +snap.t.toFixed(4) : null, rigBreaks: rb } }; } };
  },
};

const legE = m => (MATERIALS[m] && MATERIALS[m].E) || (PEG_WOOD[m] && PEG_WOOD[m].EL && PEG_WOOD[m].EL.GPa * 1e9) || null;
const roundLeg = s => s.shape === 'rod' && s.rodAxis && s.rodAxis[1] !== 0;
const sit = {
  words: 'sit sitting seat stool chair bench load hold weight on it carry hold up stand legs',
  build(ctx) { const { test, num, parts, specs, R, g, floorY } = ctx;
    const W = parts[test.weight], seat = parts[test.seat], legs = (test.legs || []).map(n => parts[n]);
    if (!W || !seat || !legs.length || legs.some(l => !l)) throw new Error('recipe: test "sit": name the "weight" piece, the "seat" and the "legs" (parts)');
    for (const n of [test.weight, test.seat, ...test.legs]) if (specs[n].kind === 'bench') throw new Error(`recipe: test "sit": "${n}" is a bench part: the build must stand on its own legs`);
    const t0 = num(test.start, 'test.start').si, hold = num(test.hold, 'test.hold').si, win = Math.min(0.2, hold / 2), until = t0 + hold;

    const G = test.build != null ? buildGroup(ctx, 'sit', { allowOther: [test.weight] }) : null;
    if (G) { if (G.set.has(W)) throw new Error('recipe: test "sit": the weight is set on the build, not part of it: leave it out of "build"');
      for (const n of [test.seat, ...test.legs]) if (!G.names.includes(n)) throw new Error(`recipe: test "sit": "build" must hold the seat and every leg ("${n}" is missing)`); }
    const legSet = new Set(legs), st = { F: legs.map(() => 0), H: 0, ws: 0, legStart: null, seatTilt: 0, legMove: 0, fastest: 0 };
    R.joint({ kind: 'meter', name: 'sit: leg feet and the weight', a: seat, b: seat, stateInit: [], begin() {}, solve() {},
      end(R2, h, t) { const guard = R2.custom.find(c => c.kind === 'floor' && c.took), took = guard ? guard.took : null;   // the floor is its frame contacts AND the guard's every-substep push (benchcheck floorGuard)
        if (t < until - win) { if (took) took.clear(); return; } const ih2 = 1 / (h * h);
        if (took) { legs.forEach((l, i) => { st.F[i] += (took.get(l) || 0) * ih2 * h; }); took.clear(); }
        for (let i = 0; i < R2.nc; i++) { const c = R2.contacts[i]; if (!c.b && legSet.has(c.a)) st.F[legs.indexOf(c.a)] += c.ln * ih2 * h;
          if ((c.a === W && c.b === seat) || (c.a === seat && c.b === W)) st.ws += c.ln * ih2 * h; }
        st.H += h; st.fastest = Math.max(st.fastest, speed(W), speed(seat)); } });
    const mass = n => parts[n].mass;
    ctx.constraints.push({ kind: 'sit: a weight piece rests on the seat for the hold; each leg\'s push on the floor read every substep', weight: test.weight, weight_kg: +mass(test.weight).toFixed(4), hold_s: hold });
    return { t0, until, machine: {},
      frame(r) { const t = r.world.time; if (t < t0) return null;
        if (!st.legStart) st.legStart = legs.map(l => [...l.position()]);
        const tilt = Math.abs(zAngle(seat)) / RAD, q = seat.quaternion(), tx = 2 * Math.abs(Math.asin(Math.max(-1, Math.min(1, q[0])))) / RAD; st.seatTilt = Math.max(st.seatTilt, tilt, tx);
        legs.forEach((l, i) => { const p = l.position(), s = st.legStart[i]; st.legMove = Math.max(st.legMove, Math.hypot(p[0] - s[0], p[2] - s[2])); }); return null; },
      read(r) { const H = st.H || 1, F = st.F.map(v => v / H), mean = F.reduce((a, b) => a + b, 0) / F.length, ws = st.ws / H;
        const Aleg = test.legs.map(n => roundLeg(specs[n]) ? Math.PI * specs[n].size[0] ** 2 / 4 : specs[n].size[0] * specs[n].size[2]), sig = Math.max(...F.map((f, i) => f / Aleg[i]));
        const crush = BEARING[specs[test.legs[0]].material] ? BEARING[specs[test.legs[0]].material].par.MPa * 1e6 : null;
        const all = (mass(test.weight) + (G ? G.names.reduce((a, n) => a + mass(n), 0) : mass(test.seat) + test.legs.reduce((a, n) => a + mass(n), 0))) * g, legsSum = F.reduce((a, b) => a + b, 0), carried = legsSum / all;   // the legs must carry ALL of it (a hidden prop under the seat: Dec 2 fool)
        // round 2 (sit-7mm): each leg under its Euler load. A leg glued under a seat with no stretchers is a free-standing post: K = 2
        // (fixed at the floor at best, free to sway at the top: the seat sways with it). K = 1 only if the recipe builds the bracing (test.braced
        // names the stretcher parts, each of which must exist). P_cr = pi^2 E I / (K L)^2, I the weaker axis of the leg's section.
        // round 3 (sit-braced-seat, sit-braced-loose): a stretcher counts only if it is a FREE part, not the seat, not a leg, joined (glue, peg...)
        // to at least two legs. Otherwise K = 2.
        // round 4 (sit-stretchers-feet-soft: two real stretchers glued at the FEET, both along x, bought K = 1): a stretcher braces a leg only
        // ALONG ITS OWN AXIS (x or z) and only BELOW it. Per leg and per direction: the leg above its highest stretcher in that direction is a
        // post fixed at the stretcher and free to sway at the seat, so its effective length is Le = 2 (L - h), h = the stretcher's height up
        // the leg (centre); no stretcher in that direction: Le = 2 L. K = 2 is the fixed-free Euler column (Timoshenko & Gere, Theory of
        // Elastic Stability, 1961, ch. 2; AISC 360 Commentary Table C-A-7.1, theoretical K = 2.0). Treating the stretcher joint as a fixed
        // point is OUR simplification (a rule, not a source); it gives K = 1 over the whole leg only for stretchers at mid-height, both ways.
        // The leg's Euler load is the WORSE direction. I for sway along x uses the leg's x thickness, along z its z thickness.
        const legB = new Set(legs), joinedTo = n => { const b = parts[n], L2 = new Set(); for (const w of r.R.welds) { if (w.a === b && legB.has(w.b)) L2.add(w.b); if (w.b === b && legB.has(w.a)) L2.add(w.a); }
          for (const c of r.R.custom) { if (c.a === b && legB.has(c.b)) L2.add(c.b); if (c.b === b && legB.has(c.a)) L2.add(c.a); } return L2; };
        const stretchers = (Array.isArray(test.braced) ? test.braced : []).map(n => { const okPart = !!parts[n] && specs[n].kind !== 'bench' && n !== test.seat && n !== test.weight && !test.legs.includes(n);
          const J = okPart ? joinedTo(n) : new Set(), S = okPart ? specs[n].size : [0, 0, 0], axis = S[0] >= S[2] ? 0 : 2, flat = S[axis] > S[1];
          return { n, ok: okPart && J.size >= 2 && flat, along: okPart ? (axis === 0 ? 'x' : 'z') : null, legs: J }; });
        const good = stretchers.filter(x => x.ok);
        const jo = jointsOutside(r.R, [W, seat, ...legs, ...good.map(x => parts[x.n]), ...(G ? G.bodies : [])]);
        const legLe = test.legs.map((n, i) => { const L = specs[n].size[1], foot = legs[i].position()[1] - L / 2, Le = {};
          for (const [d, ax] of [['x', 0], ['z', 2]]) { let h = 0; for (const x of good) if (x.along === d && x.legs.has(legs[i])) h = Math.max(h, Math.min(L, Math.max(0, parts[x.n].position()[1] - foot)));
            Le[d] = 2 * (L - h); } return Le; });
        const Pcr = test.legs.map((n, i) => { const S = specs[n].size, E = legE(specs[n].material); if (!E) return 0;
          const Ix = roundLeg(specs[n]) ? Math.PI * S[0] ** 4 / 64 : S[2] * S[0] ** 3 / 12, Iz = roundLeg(specs[n]) ? Ix : S[0] * S[2] ** 3 / 12, Le = legLe[i];
          return Math.min(Math.PI * Math.PI * E * Ix / Le.x ** 2, Math.PI * Math.PI * E * Iz / Le.z ** 2); });
        const K = +Math.max(...legLe.map((Le, i) => Math.max(Le.x, Le.z) / specs[test.legs[i]].size[1])).toFixed(3);
        const buckles = F.some((f, i) => !(f < Pcr[i]));
        const ok = !buckles && jo.length === 0 && Math.abs(carried - 1) < 0.02 && r.R.breaks.length === 0 && st.legMove < 1e-3 && st.seatTilt < 1 && Math.abs(ws / (mass(test.weight) * g) - 1) < 0.1 && st.fastest <= ctx.SETTLE_V && crush != null && sig < crush;

        const voidedBy = [...(buckles ? ['buckles: a leg\'s push reached its Euler load (' + F.map((f, i) => f.toFixed(1) + ' / ' + Pcr[i].toFixed(1) + ' N').join(', ') + ')'] : []), ...jo.map(j => 'jointsOutside: ' + j.name + ' (' + j.between.join(' <-> ') + ')'),
          ...(Math.abs(carried - 1) < 0.02 ? [] : ['carried: the legs carried ' + (carried * 100).toFixed(2) + '% of the build (needs 98-102%)']), ...(r.R.breaks.length ? ['breaks: ' + r.R.breaks.map(b => b.name).join(', ')] : []),
          ...(st.legMove < 1e-3 ? [] : ['a leg moved ' + (st.legMove * 1000).toFixed(3) + ' mm']), ...(st.seatTilt < 1 ? [] : ['the seat tilted ' + st.seatTilt.toFixed(3) + ' deg']),
          ...(Math.abs(ws / (mass(test.weight) * g) - 1) < 0.1 ? [] : ['the weight\'s push on the seat is ' + (ws / (mass(test.weight) * g) * 100).toFixed(1) + '% of its weight']), ...(st.fastest <= ctx.SETTLE_V ? [] : ['not still: ' + (st.fastest * 1000).toFixed(3) + ' mm/s']),
          ...(crush == null ? ['no crushing strength on the shelf for the legs\' wood'] : sig < crush ? [] : ['a leg crushed along the grain'])];
        return { got: mean, unit: 'N', event: 'the weight sat on the seat for the whole hold and the legs carried all of it (their pushes on the floor sum to the build\'s weight within 2%): nothing broke, no leg moved 1 mm, the seat stayed level within 1 deg, the legs\' stress stayed under crushing along the grain and each leg\'s push under its Euler buckling load (K = 2 unbraced)',
          happened: ok, readout: { voidedBy, legEuler_N: Pcr.map(v => +v.toFixed(1)), K, legLe_mm: legLe.map(Le => ({ x: +(Le.x * 1000).toFixed(1), z: +(Le.z * 1000).toFixed(1) })), stretchers: stretchers.map(x => ({ n: x.n, ok: x.ok, along: x.along, legs: x.legs.size })), jointsOutside: jo, legsCarry_share: +carried.toFixed(4), legs_N: F.map(v => +v.toFixed(3)), mean_N: +mean.toFixed(3), spread_pct: +((Math.max(...F) - Math.min(...F)) / mean * 100).toFixed(3), weightOnSeat_N: +ws.toFixed(3),
            legStress_MPa: +(sig / 1e6).toFixed(4), crushAlongGrain_MPa: crush ? crush / 1e6 : null, breaks: r.R.breaks.map(b => b.name), legMoved_mm: +(st.legMove * 1000).toFixed(4), seatTilt_deg: +st.seatTilt.toFixed(4), fastest_mm_s: +(st.fastest * 1000).toFixed(4) } }; } };
  },
};

const TABLE = { top: 220, size: [600, 20, 300], post: [120, 40], shaft: 12, ramp: 0.5 };   // mm (ramp: s, the motor's soft start), OURS: a bench tilt table
// OURS: the uphill-edge share is judged over the last 1/30 s of substeps (the table turns 0.07 deg in it at 2 deg/s); a slide STARTS when
// the footing slips faster than SLIP_V (the settle limit: the engine's static friction creeps a few tenths of a mm at fine frame rates,
// a real slide accelerates at ~1 m/s2 and passes 5 mm/s in ~5 ms), the creep before it is reported
const WINDOW = 1 / 30, SLIP_V = 0.005;
function expandTable(rc, kindName) {
  const t = rc.test, src = 'the tilt table (' + kindName + ')', [lx, ty, lz] = TABLE.size, yc = TABLE.top - ty / 2, zp = lz / 2 + 10 + TABLE.post[1] / 2;

  { const on = (rc.parts || []).find(q => q.name === t.on); if (on && on.at && on.size && on.at.mm && on.size.mm) { const A = on.at.mm, Sz = on.size.mm, bot = A[1] - Sz[1] / 2;
    if (Math.abs(bot - TABLE.top) > 0.5) throw new Error(`recipe: test "${kindName}": "${t.on}" must start RESTING on the tilt table: its bottom at the table top, ${TABLE.top} mm (so its centre y = ${TABLE.top} + half its height = ${TABLE.top + Sz[1] / 2} mm), not ${bot} mm. A part let go above the board falls onto it and, at coarse frame rates, into it`);
    if (Math.abs(A[0]) + Sz[0] / 2 > TABLE.size[0] / 2 || Math.abs(A[2]) + Sz[2] / 2 > TABLE.size[2] / 2) throw new Error(`recipe: test "${kindName}": "${t.on}" must lie wholly on the ${TABLE.size[0]} x ${TABLE.size[2]} mm table (centred on x 0, z 0)`); } }
  const surface = t.surface || 'pine'; if (!MATERIALS[surface] || !MATERIALS[surface].density) throw new Error(`recipe: test "${kindName}": surface "${surface}" is not a solid on the shelf`);
  rc.parts.push(
    { name: 'tilt table', material: surface, shape: 'box', grain: 'x', why: 'a ' + surface + ' board turned slowly about its middle (z) by a gear motor on two bearings: the floor of the test, tilting', size: lab([lx, ty, lz], src), at: lab([0, yc, 0], src + ': its top at ' + TABLE.top + ' mm') },
    { name: 'bearing post -z', kind: 'bench', material: 'steel', shape: 'box', why: 'holds the table\'s shaft stub and the gear motor', size: lab([TABLE.post[0], yc + 20, TABLE.post[1]], src), at: lab([0, (yc + 20) / 2, -zp], src) },
    { name: 'bearing post +z', kind: 'bench', material: 'steel', shape: 'box', why: 'holds the table\'s other shaft stub', size: lab([TABLE.post[0], yc + 20, TABLE.post[1]], src), at: lab([0, (yc + 20) / 2, zp], src) });
  return rc;
}
/** round 2 (the checker's tilt-metres fool: the block written in metres skipped the mm-only check in expand): the same rule on the LOADED
 *  numbers (specs: SI, any unit the recipe wrote, any shape: every part's size is its box), for EVERY free part, not only "on": each must
 *  start resting on the table (its bottom at the table top within 0.5 mm, wholly on it) or on a free part that does (stacked). */
function restsOnTable(specs, kindName) {
  const T = TABLE, top = T.top / 1000, tol = 0.0005, free = Object.entries(specs).filter(([n, s]) => s.kind !== 'bench' && n !== 'tilt table');
  const box = s => ({ x0: s.at[0] - s.size[0] / 2, x1: s.at[0] + s.size[0] / 2, z0: s.at[2] - s.size[2] / 2, z1: s.at[2] + s.size[2] / 2, bot: s.at[1] - s.size[1] / 2, top: s.at[1] + s.size[1] / 2 });
  const ok = new Set(); let grew = true;
  while (grew) { grew = false; for (const [n, s] of free) { if (ok.has(n)) continue; const b = box(s);
    const onTable = Math.abs(b.bot - top) <= tol && Math.abs(b.x0) <= T.size[0] / 2000 + 1e-9 && Math.abs(b.x1) <= T.size[0] / 2000 + 1e-9 && Math.abs(b.z0) <= T.size[2] / 2000 + 1e-9 && Math.abs(b.z1) <= T.size[2] / 2000 + 1e-9;
    const onPart = [...ok].some(m => { const c = box(specs[m]); return Math.abs(b.bot - c.top) <= tol && b.x0 >= c.x0 - 1e-9 && b.x1 <= c.x1 + 1e-9 && b.z0 >= c.z0 - 1e-9 && b.z1 <= c.z1 + 1e-9; });
    if (onTable || onPart) { ok.add(n); grew = true; } } }
  for (const [n, s] of free) if (!ok.has(n)) { const b = box(s);
    throw new Error(`recipe: test "${kindName}": "${n}" must start RESTING on the tilt table (or on a part that does): its bottom at the table top, ${T.top} mm (centre y = ${(T.top + s.size[1] * 500).toFixed(3)} mm), wholly on the ${T.size[0]} x ${T.size[2]} mm table; it is at bottom ${(b.bot * 1000).toFixed(3)} mm. A part let go above the board falls onto it and, at coarse frame rates, into it`); }
}

const EDGE_TOL = 0.001, GROUP_DRIFT = 0.001;
export function buildGroup(ctx, kindName, { allowOther = [] } = {}) {
  const { test, parts, specs, joints } = ctx, names = test.build;
  if (!Array.isArray(names) || !names.length || names.some(n => typeof n !== 'string')) throw new Error(`recipe: test "${kindName}": "build" is a list of the build's part names`);
  if (new Set(names).size !== names.length) throw new Error(`recipe: test "${kindName}": "build" names a part twice`);
  for (const n of names) { if (!parts[n]) throw new Error(`recipe: test "${kindName}": "build" names no part "${n}"`);
    if (n === 'tilt table') throw new Error(`recipe: test "${kindName}": the tilt table can't be part of the build (it is the test's floor)`);
    if (specs[n].kind === 'bench') throw new Error(`recipe: test "${kindName}": "${n}" is a bench part: a build is free parts (a bench in it would be a hidden post)`); }
  const inB = new Set(names), allow = new Set(allowOther);
  for (const [n, s] of Object.entries(specs)) if (s.kind !== 'bench' && n !== 'tilt table' && !inB.has(n) && !allow.has(n)) throw new Error(`recipe: test "${kindName}": "${n}" is a free part outside the build: name it in "build" or take it out (the test carries the build alone)`);
  // ONE piece: the recipe's own joints between members (any kind: glue, nail, screw, peg, stitch, hinge...) must connect every member
  const adj = new Map(names.map(n => [n, []])), inside = [];
  for (const j of joints || []) { const [a, b] = j.between || []; if (inB.has(a) && inB.has(b) && a !== b) { adj.get(a).push(b); adj.get(b).push(a); inside.push(j); } }
  const seen = new Set([names[0]]), todo = [names[0]]; while (todo.length) for (const m of adj.get(todo.pop())) if (!seen.has(m)) { seen.add(m); todo.push(m); }
  const lone = names.filter(n => !seen.has(n));
  if (lone.length) throw new Error(`recipe: test "${kindName}": the build is not one piece: ${lone.map(n => '"' + n + '"').join(', ')} ${lone.length > 1 ? 'are' : 'is'} not joined (by the recipe's joints) to "${names[0]}". A build is parts and the joints between them; a loose part rides on it and is not part of it`);
  return { names, bodies: names.map(n => parts[n]), set: new Set(names.map(n => parts[n])), inside };
}
function groupOnTable(specs, names, kindName) {
  const T = TABLE, top = T.top / 1000, tol = 0.0005; let resting = 0;
  for (const n of names) { const s = specs[n], x0 = s.at[0] - s.size[0] / 2, x1 = s.at[0] + s.size[0] / 2, z0 = s.at[2] - s.size[2] / 2, z1 = s.at[2] + s.size[2] / 2, bot = s.at[1] - s.size[1] / 2;
    if (Math.max(Math.abs(x0), Math.abs(x1)) > T.size[0] / 2000 + 1e-9 || Math.max(Math.abs(z0), Math.abs(z1)) > T.size[2] / 2000 + 1e-9) throw new Error(`recipe: test "${kindName}": "${n}" must lie wholly over the ${T.size[0]} x ${T.size[2]} mm table (centred on x 0, z 0): a member past its edge could reach past the board`);
    if (bot < top - tol) throw new Error(`recipe: test "${kindName}": "${n}" starts below the table top (${T.top} mm): bottom at ${(bot * 1000).toFixed(3)} mm`);
    if (Math.abs(bot - top) <= tol) resting++; }
  if (!resting) throw new Error(`recipe: test "${kindName}": no member of the build starts RESTING on the tilt table (its bottom at ${T.top} mm): a build let go above the board falls onto it`);
}
function groupTable(ctx, kindName) {
  const { test, num, parts, specs, R } = ctx, table = parts['tilt table'];
  if (test.on != null) throw new Error(`recipe: test "${kindName}": "on" (one part) or "build" (a jointed build), not both`);
  const G = buildGroup(ctx, kindName); groupOnTable(specs, G.names, kindName);
  const t0 = num(test.start, 'test.start').si, until = num(test.until, 'test.until').si, rate = num(test.rate, 'test.rate').si, Tq = num(test.motor, 'test.motor').si;
  const zp = TABLE.size[2] / 2 + 10 + TABLE.post[1] / 2, yc = (TABLE.top - TABLE.size[1] / 2) / 1000;
  const b1 = bearing(R, table, [{ post: parts['bearing post -z'], at: [0, yc, -zp / 1000] }, { post: parts['bearing post +z'], at: [0, yc, zp / 1000] }], { centre: [0, yc, 0], shaft: TABLE.shaft, name: 'table bearings' });
  const gm = gearMotor(R, table, parts['bearing post -z'], { speed: rate, torque: Tq, t0, name: 'table motor', ramp: TABLE.ramp });
  ctx.constraints.push({ kind: 'tilt table: a free board on two shaft stubs (ball joints on its axis, each pushing back on its bench post; a stub shears past EC3 0.6 fu A), turned by a gear motor (stall torque, its couple on the post)', rate_deg_s: rate / RAD, motor_Nm: Tq, shaft_mm: TABLE.shaft, shaftShear_N: +b1.limit.toFixed(0), surface: specs['tilt table'].material });
  const M = G.bodies.reduce((a, b) => a + b.mass, 0);
  ctx.constraints.push({ kind: kindName + ' of a BUILD: ' + G.names.length + ' parts joined by ' + G.inside.length + ' of the recipe\'s joints, read as one (combined weight line, the whole footing, the least-turned member); any joint or touch to anything but the table voids it', build: G.names, joints: G.inside.map(j => j.name || j.kind), mass_kg: +M.toFixed(5) });
  const st = { tipAt: null, slideAt: null, liftAt: null, maxRel: 0, maxAlong: 0, lastA: 0, q: [], rel0: null, piv: null, px: null, pt: 0, creep: 0, done: false, touch: new Map(), drift: 0, driftWho: '', anchor: null, com0: null };
  const isM = b => G.set.has(b), P3 = new Float64Array(3), P4 = new Float64Array(3);
  const guardOf = R2 => { const gd = R2.custom.find(c => c.kind === 'floor' && c.took); return gd ? gd.took : null; };
  // the build's footing (every member-table contact) and the touch watch (every member contact with anything but a member or the table), every substep
  R.joint({ kind: 'meter', name: kindName + ' build footing meter', a: G.bodies[0], b: G.bodies[0], stateInit: [], begin() {}, solve() {},
    end(R2, h, t) { const pts = []; let lo = Infinity;
      for (let i = 0; i < R2.nc; i++) { const c = R2.contacts[i], ia = isM(c.a), ib = c.b != null && isM(c.b);
        if (ia && ib) continue;   // the build touching itself
        const lx = ia && c.b === table ? c.lb[0] : ib && c.a === table ? c.la[0] : null;
        if (lx !== null) { if (c.ln > 0) pts.push([lx, c.ln]); lo = Math.min(lo, lx); continue; }
        if ((ia || ib) && !st.done && c.ln > 0) { const me = ia ? c.a : c.b, other = ia ? c.b : c.a, k = me.name + ' on ' + (other ? other.name || 'a body' : 'the floor');
          const e = st.touch.get(k) || { first_s: +t.toFixed(4), N: 0 }; e.N = Math.max(e.N, c.ln / (h * h) * h); st.touch.set(k, e); } }
      const took = guardOf(R2); if (took && !st.done) for (const b of G.bodies) if ((took.get(b) || 0) > 0 && !st.touch.has(b.name + ' on the floor (guard)')) st.touch.set(b.name + ' on the floor (guard)', { first_s: +t.toFixed(4), N: null });
      let up = 0, tot = 0; for (const [x, ln] of pts) { tot += ln; if (x > lo + EDGE_TOL) up += ln; }
      st.footN = (st.footN || 0) * 0.999 + 0.001 * tot / (h * h) / (M * ctx.g * Math.cos(zAngle(table)));   // the footing's push over the build's weight across the table (diagnostic)
      st.q.push([t, up, tot]); while (st.q.length && st.q[0][0] <= t - WINDOW) st.q.shift();
      if (t >= t0 && st.liftAt === null) { let U = 0, T2 = 0; for (const e of st.q) { U += e[1]; T2 += e[2]; } if (T2 > 0 && t - st.q[0][0] >= WINDOW - h * 1.5 && U / T2 < 0.002) st.liftAt = { A: zAngle(table), t }; } } });
  // table-frame x of a world point
  const tx = (P, A) => { const T = table.position(), dx = P[0] - T[0], dy = P[1] - T[1]; return dx * Math.cos(A) + dy * Math.sin(A); };
  // a member's downhill bottom edge: from its loaded box (specs, world-square at step 0), carried in the member's own frame (a rod's engine
  // frame need not be the world's), so it rides with the member
  const toLocal = (b, w) => { const p = b.position(), Rm = b.R, d = [w[0] - p[0], w[1] - p[1], w[2] - p[2]]; return [Rm[0] * d[0] + Rm[1] * d[1] + Rm[2] * d[2], Rm[3] * d[0] + Rm[4] * d[1] + Rm[5] * d[2], Rm[6] * d[0] + Rm[7] * d[1] + Rm[8] * d[2]]; };
  const cornerL = new Map(), corner = b => b.toWorld(cornerL.get(b), P3);
  const inAnchor = (b, out) => { const a = G.bodies[0], p = b.position(), q = a.position(), Rm = a.R, d = [p[0] - q[0], p[1] - q[1], p[2] - q[2]];   // b's centre in the anchor member's frame
    out[0] = Rm[0] * d[0] + Rm[1] * d[1] + Rm[2] * d[2]; out[1] = Rm[3] * d[0] + Rm[4] * d[1] + Rm[5] * d[2]; out[2] = Rm[6] * d[0] + Rm[7] * d[1] + Rm[8] * d[2]; return out; };
  return { t0, until, work: h => gm.work(h), machine: { motors: [gm.m] },
    frame(r) { const t = r.world.time; if (t < t0) return null; const A = zAngle(table); st.lastA = A;
      if (st.rel0 === null) { st.rel0 = G.bodies.map(b => zAngle(b) - A); st.anchor = G.bodies.map(b => [...inAnchor(b, P4)]);
        // the pivot feet: the members resting on the table (their loaded box's bottom at its top) whose downhill bottom edge is furthest downhill
        const feet = G.names.map((n, i) => ({ n, i, b: G.bodies[i], s: specs[n] })).filter(f => Math.abs(f.s.at[1] - f.s.size[1] / 2 - TABLE.top / 1000) <= 0.0005);
        for (const f of feet) cornerL.set(f.b, toLocal(f.b, [f.s.at[0] - f.s.size[0] / 2, f.s.at[1] - f.s.size[1] / 2, f.s.at[2]]));
        const xs = feet.map(f => tx(corner(f.b), A)), lo = Math.min(...xs);
        st.piv = feet.map((f, k) => ({ b: f.b, i: f.i, x0: xs[k] })).filter(p => p.x0 <= lo + EDGE_TOL);
        let mx = 0, my = 0; for (const b of G.bodies) { const p = b.position(); mx += b.mass * p[0]; my += b.mass * p[1]; }
        st.com0 = { x_mm: +(mx / M * 1000).toFixed(3), aboveTable_mm: +((my / M - TABLE.top / 1000) * 1000).toFixed(3), downhillEdge_mm: +(lo * 1000).toFixed(3), pivots: st.piv.map(p => p.b.name) }; }
      const rels = G.bodies.map((b, i) => Math.abs(zAngle(b) - A - st.rel0[i]) / RAD), rel = Math.min(...rels);
      st.maxRel = Math.max(st.maxRel, rel);
      if (st.tipAt === null && rel > 0.5) st.tipAt = { A, t };
      if (!st.done) G.bodies.forEach((b, i) => { const p = inAnchor(b, P4), s = st.anchor[i], d = Math.hypot(p[0] - s[0], p[1] - s[1], p[2] - s[2]); if (d > st.drift) { st.drift = d; st.driftWho = b.name; } });
      // slip speed over a FULL last WINDOW (1/30 s) of frames, the same time at every frame rate (frame-to-frame at 240 Hz read a 0.05 mm
      // settling jitter of three pegged feet as 5 mm/s at 0.02 deg; a real slide passes 5 mm/s in ~5 ms and keeps going, so it still shows)
      const xs = st.piv.map(p => tx(corner(p.b), A)); let along = 0; xs.forEach((x, k) => { along = Math.max(along, Math.abs(x - st.piv[k].x0)); });
      st.hist = st.hist || []; st.hist.push({ t, xs }); while (st.hist.length > 2 && st.hist[1].t <= t - WINDOW + 1e-9) st.hist.shift();
      const h0 = st.hist[0]; let vs = 0; if (t - h0.t >= WINDOW - 1e-9) xs.forEach((x, k) => { vs = Math.max(vs, Math.abs(x - h0.xs[k]) / (t - h0.t)); });
      st.maxAlong = Math.max(st.maxAlong, along); if (st.liftAt === null) st.alongBeforeRead = Math.max(st.alongBeforeRead || 0, along);
      if (st.slideAt === null) { if (vs > SLIP_V) st.slideAt = { A, rel, t, creep: along, footN: st.footN }; else st.creep = Math.max(st.creep, along); }
      if (kindName === 'tip' && st.tipAt && st.maxRel > 20) { st.done = true; return 'done'; }
      if (kindName === 'slide' && st.slideAt && st.maxAlong > 0.01) { st.done = true; return 'done'; }
      if (A > 45 * RAD) { st.done = true; return 'done'; } return null; },
    read(r) { const jo = jointsOutside(R, G.bodies), first = st.tipAt && (!st.slideAt || st.tipAt.t <= st.slideAt.t) ? 'tip' : st.slideAt ? 'slide' : null, on = kindName === 'tip' ? st.liftAt : st.slideAt;
      const gave = G.inside.filter(j => j.engine && (j.engine.out || j.engine.snapped || j.engine.broken)).map(j => j.name || j.kind);
      const touches = [...st.touch].map(([k, v]) => ({ touch: k, ...v }));
      const voidedBy = [];
      if (!on) voidedBy.push(kindName === 'tip' ? 'never toppled: the uphill footing never went light' + (st.slideAt ? ' (it slid at ' + (st.slideAt.A / RAD).toFixed(2) + ' deg)' : '') : 'never slid' + (st.tipAt ? ' (it turned 0.5 deg at ' + (st.tipAt.A / RAD).toFixed(2) + ' deg)' : ''));
      else if (first !== kindName) voidedBy.push(kindName === 'tip' ? 'slid first (the pivot feet moved along the table before the build turned 0.5 deg)' : 'tipped first');
      if (kindName === 'tip' && on && !(st.maxRel > 20)) voidedBy.push('the whole build did not turn past 20 deg (least-turned member ' + st.maxRel.toFixed(2) + ' deg)');
      if (kindName === 'tip' && on && st.tipAt && st.liftAt.t > st.tipAt.t) voidedBy.push('it turned before its uphill footing went light');
      if (kindName === 'tip' && (st.alongBeforeRead || 0) > 0.001) voidedBy.push('its pivot feet moved ' + (st.alongBeforeRead * 1000).toFixed(2) + ' mm along the table before the read (over 1 mm: a creeping build is not read as a tip)');
      if (kindName === 'slide' && on && !(st.maxAlong > 0.01)) voidedBy.push('slid under 10 mm');
      if (b1.broken) voidedBy.push('rig: the table bearings sheared');
      if (r.R.breaks.length) voidedBy.push('breaks: ' + r.R.breaks.map(b => b.name).join(', '));
      if (gave.length) voidedBy.push('joints gave: ' + gave.join(', '));
      if (st.drift > GROUP_DRIFT) voidedBy.push('a joint yielded: ' + st.driftWho + ' moved ' + (st.drift * 1000).toFixed(2) + ' mm in the build');
      for (const j of jo) voidedBy.push('jointsOutside: ' + j.name + ' (' + j.between.join(' <-> ') + ')');
      for (const x of touches) voidedBy.push('touch: ' + x.touch + ' at ' + x.first_s + ' s');
      return { got: on ? on.A : null, unit: 'deg', event: kindName === 'tip' ? 'the BUILD TOPPLED as one: its footing on the table went light everywhere but its downhill edge (its combined weight line reached that edge; read there), then every member turned on past 20 deg, before its pivot feet slid 1 mm; every joint held, nothing but the table touched it' : 'the BUILD SLID as one: its pivot feet slipped along the table faster than ' + SLIP_V * 1000 + ' mm/s (read there) and on past 10 mm before it turned 0.5 deg; every joint held, nothing but the table touched it',
        happened: voidedBy.length === 0,
        readout: { voidedBy, build: G.names, mass_kg: +M.toFixed(5), atStart: st.com0, uphillEdgeFreeAt_deg: st.liftAt ? +(st.liftAt.A / RAD).toFixed(3) : null, turned05At_deg: st.tipAt ? +(st.tipAt.A / RAD).toFixed(3) : null, slidesAt_deg: st.slideAt ? +(st.slideAt.A / RAD).toFixed(3) : null, first, creepBeforeSlide_mm: +((st.slideAt ? st.slideAt.creep : st.creep) * 1000).toFixed(3), footingOverWeightAtSlide: st.slideAt ? +(+st.slideAt.footN).toFixed(4) : null, pivotMovedBeforeRead_mm: +((st.alongBeforeRead || 0) * 1000).toFixed(3), leastTurned_deg: +st.maxRel.toFixed(2), maxSlide_mm: +(st.maxAlong * 1000).toFixed(2),
          drift_mm: +(st.drift * 1000).toFixed(4), driftWho: st.driftWho, jointsGave: gave, breaks: r.R.breaks.map(b => b.name), jointsOutside: jo, touches, tableAt_deg: +(st.lastA / RAD).toFixed(3), motorTurned_deg: +(gm.turned / RAD).toFixed(3), bearingMost_N: +b1.most.toFixed(1), bearingBroken: b1.broken } }; } };
}
function tableKind(kindName) {
  return {
    words: kindName === 'tip' ? 'tip tips tipping topple topples tip over fall over tilt angle stable stability center of mass base' : 'slide slides sliding slip slips friction angle of repose tilt incline ramp',
    expand: rc => expandTable(rc, kindName),
    build(ctx) {

      if (kindName === 'slide' && ctx.test.build != null) throw new Error('recipe: test.build with slide is refused: a build\'s slide reads early while its joints share the weight unevenly (a known gap in the studio: "slide of a tall pegged build reads early"). Slide one part with test.on, or use tip / sit for the build');
      if (ctx.test.build != null) return groupTable(ctx, kindName);
      const { test, num, parts, specs, R } = ctx, table = parts['tilt table'], thing = parts[test.on];
      if (!thing || specs[test.on].kind === 'bench') throw new Error(`recipe: test "${kindName}": "on" names the free part on the table`);
      restsOnTable(specs, kindName);
      const t0 = num(test.start, 'test.start').si, until = num(test.until, 'test.until').si, rate = num(test.rate, 'test.rate').si, Tq = num(test.motor, 'test.motor').si;
      const zp = TABLE.size[2] / 2 + 10 + TABLE.post[1] / 2, yc = (TABLE.top - TABLE.size[1] / 2) / 1000;
      const b1 = bearing(R, table, [{ post: parts['bearing post -z'], at: [0, yc, -zp / 1000] }, { post: parts['bearing post +z'], at: [0, yc, zp / 1000] }], { centre: [0, yc, 0], shaft: TABLE.shaft, name: 'table bearings' });
      const gm = gearMotor(R, table, parts['bearing post -z'], { speed: rate, torque: Tq, t0, name: 'table motor', ramp: TABLE.ramp });
      ctx.constraints.push({ kind: 'tilt table: a free board on two shaft stubs (ball joints on its axis, each pushing back on its bench post; a stub shears past EC3 0.6 fu A), turned by a gear motor (stall torque, its couple on the post)', rate_deg_s: rate / RAD, motor_Nm: Tq, shaft_mm: TABLE.shaft, shaftShear_N: +b1.limit.toFixed(0), surface: specs['tilt table'].material });
      const st = { x0: null, tipAt: null, slideAt: null, liftAt: null, maxRel: 0, maxAlong: 0, lastA: 0, q: [], px: null, pt: 0, creep: 0 };
      // the uphill (+x: the motor turns +z, so the +x end rises) half of the thing's footing, read every substep: the thing is on the point of
      // toppling when its weight line reaches the downhill edge, i.e. when the uphill side carries nothing (the moment balance; before its
      // fall has started, so the reading does not wait for a slow fall to build up)
      R.joint({ kind: 'meter', name: kindName + ' footing meter', a: thing, b: thing, stateInit: [], begin() {}, solve() {},
        end(R2, h, t) { let up = 0, tot = 0; for (let i = 0; i < R2.nc; i++) { const c = R2.contacts[i]; if (!(c.ln > 0)) continue; const lx = c.a === thing && c.b === table ? c.la[0] : c.b === thing && c.a === table ? c.lb[0] : null;
          if (lx === null) continue; tot += c.ln; if (lx > 1e-6) up += c.ln; }
          // over the last WINDOW seconds of substeps (the same time at every frame rate and step): the uphill share of the footing's push
          st.q.push([t, up, tot]); while (st.q.length && st.q[0][0] <= t - WINDOW) st.q.shift();
          if (t >= t0 && st.liftAt === null) { let U = 0, T2 = 0; for (const e of st.q) { U += e[1]; T2 += e[2]; } if (T2 > 0 && t - st.q[0][0] >= WINDOW - h * 1.5 && U / T2 < 0.002) st.liftAt = { A: zAngle(table), t }; } } });
      // the thing's DOWNHILL bottom edge, in the table's frame: a block that tips pivots on it (it stays put), a block that slides takes it along
      const hx = thing.h ? thing.h[0] : 0, hy = thing.h ? thing.h[1] : (thing.r || 0), P3 = new Float64Array(3);
      const local = () => { const A = zAngle(table), P = thing.toWorld([-hx, -hy, 0], P3), T = table.position(), dx = P[0] - T[0], dy = P[1] - T[1]; return { A, x: dx * Math.cos(A) + dy * Math.sin(A), rel: zAngle(thing) - A }; };
      return { t0, until, work: h => gm.work(h), machine: { motors: [gm.m] },
        frame(r) { if (r.world.time < t0) return null; const L = local(); st.lastA = L.A; if (st.x0 === null) { st.x0 = L.x; st.rel0 = L.rel; }
          const rel = Math.abs(L.rel - st.rel0) / RAD, along = Math.abs(L.x - st.x0); st.maxRel = Math.max(st.maxRel, rel); st.maxAlong = Math.max(st.maxAlong, along);
          if (st.tipAt === null && rel > 0.5) st.tipAt = { A: L.A, along, t: r.world.time };
          const vs = st.px === null ? 0 : Math.abs(L.x - st.px) / (r.world.time - st.pt); st.px = L.x; st.pt = r.world.time;
          if (st.slideAt === null) { if (vs > SLIP_V) st.slideAt = { A: L.A, rel, t: r.world.time, creep: along }; else st.creep = Math.max(st.creep, along); }
          if (kindName === 'tip' && st.tipAt && st.maxRel > 20) return 'done';
          if (kindName === 'slide' && st.slideAt && st.maxAlong > 0.01) return 'done';
          return L.A > 45 * RAD ? 'done' : null; },
        read(r) { const jo = jointsOutside(R, [thing]), first = st.tipAt && (!st.slideAt || st.tipAt.t <= st.slideAt.t) ? 'tip' : st.slideAt ? 'slide' : null, on = kindName === 'tip' ? st.liftAt : st.slideAt;
          return { got: on ? on.A : null, unit: 'deg', event: kindName === 'tip' ? 'it TOPPLED: its uphill edge stopped carrying anything (under 0.2% of its footing load over a frame: its weight line reached the downhill edge; read there), then it turned on over its edge past 20 deg, before it slid 1 mm' : 'it SLID: its footing slipped along the table faster than ' + SLIP_V * 1000 + ' mm/s (read there; slow creep before it is not a slide) and on past 10 mm, before it turned 0.5 deg against it',
            happened: !!on && first === kindName && (kindName === 'tip' ? st.maxRel > 20 && !!st.tipAt && st.liftAt.t <= st.tipAt.t : st.maxAlong > 0.01) && !b1.broken && r.R.breaks.length === 0 && jo.length === 0,
            readout: { uphillEdgeFreeAt_deg: st.liftAt ? +(st.liftAt.A / RAD).toFixed(3) : null, turned05At_deg: st.tipAt ? +(st.tipAt.A / RAD).toFixed(3) : null, slidesAt_deg: st.slideAt ? +(st.slideAt.A / RAD).toFixed(3) : null, first, creepBeforeSlide_mm: +((st.slideAt ? st.slideAt.creep : st.creep) * 1000).toFixed(3), maxTurnOnTable_deg: +st.maxRel.toFixed(2), maxSlide_mm: +(st.maxAlong * 1000).toFixed(2),
              breaks: r.R.breaks.map(b => b.name), jointsOutside: jo, tableAt_deg: +(st.lastA / RAD).toFixed(3), motorTurned_deg: +(gm.turned / RAD).toFixed(3), bearingMost_N: +b1.most.toFixed(1), bearingBroken: b1.broken } }; } };
    },
  };
}

// ---------------------------------------------------------------------------------------------------------- turn: a gear pair
// test: { kind: "turn", module {mm}, pinion {count}, wheel {count}, thick {mm}, at {mm} (the pinion's centre), speed {rad/s} (the motor),
// motor {N m} (its stall torque), arm {mm} (half length of the balanced steel arm on the wheel), shaft {mm}, start {s}, until {s} }
function gearGeom(t) { const m = t.module.mm, z1 = t.pinion.count, z2 = t.wheel.count, th = t.thick.mm, at = t.at.mm, arm = t.arm.mm;
  const r1 = m * z1 / 2, r2 = m * z2 / 2, wx = at[0] + r1 + r2; return { m, z1, z2, th, at, arm, r1, r2, wx, wy: at[1], z: at[2] }; }
const turn = {
  // round 2 (the checker's turn-13-52): rigid.mjs R.gear holds any ratio ra:rb it is handed, so this kind proves the ENGINE's gear and the
  // rig's readings, not a build: nothing in the recipe makes the teeth. It runs only with test.selfTest and its result says so (recipe.mjs
  // SELF_TEST). Why not build the gears from parts: the engine has no teeth to build them from (a gear is a disc plus a constraint), so a
  // "built" gear would still be the same constraint with the numbers moved into parts: the same claim, better hidden.
  selfTest: true,
  words: 'turn turns gear gears gear ratio spur pinion wheel torque motor drive transmission speed reduction mechanism',
  expand(rc) { const t = rc.test, G = gearGeom(t), src = 'the gear rig (turn)', zF = G.z - G.th / 2 - 2 - 20, zArm = G.z + G.th / 2 + 1 + 3;
    if (G.at[1] < Math.max(G.r2, G.arm) + 40) throw new Error('recipe: test "turn": raise "at": the wheel and its arm must clear the floor');
    // Dec 2 first run: two 40 x 20 mm posts and a 20 mm stop slid, tipped and lifted at stall (the bench rule: a free post must stand).
    // One gear frame (a gearbox's housing) holds both stubs and the motor; the stop is a wide block.
    const fx0 = G.at[0] - 60, fx1 = G.wx + 60, sx = G.wx + 0.15 * G.arm * 0.98, sh = G.wy - 0.87 * G.arm * 0.98;
    rc.parts.push(
      { name: 'gear frame', kind: 'bench', material: 'steel', shape: 'box', why: 'the housing: both gears\' shaft stubs and the gear motor bolt to it', size: lab([fx1 - fx0, G.wy + 30, 40], src), at: lab([(fx0 + fx1) / 2, (G.wy + 30) / 2, zF], src) },
      // the stop: in the arm's plane, its inner top corner 80 deg below the wheel's axle (the arm's tip swings down onto it after ~76 deg)
      { name: 'stop post', kind: 'bench', material: 'steel', shape: 'box', why: 'the stop the arm stalls against (its load cell is the bench meter)', size: lab([80, sh, 40], src),
        at: lab([sx + 40, sh / 2, zArm + 10], src) });
    return rc; },
  build(ctx) { const { test, num, R, parts } = ctx, G = gearGeom(test), mm = 1e-3, rho = MATERIALS.steel.density, th = G.th * mm, zArm = (G.z + G.th / 2 + 1 + 3) * mm;
    const gear = (name, r, x) => { const mass = rho * Math.PI * r * r * th, I = [mass * (3 * r * r + th * th) / 12, mass * (3 * r * r + th * th) / 12, mass * r * r / 2];
      return R.box({ size: [2 * r, 2 * r, th], at: [x, G.wy * mm, G.z * mm], mass, inertia: I, material: 'steel', touches: false, name }); };
    const pin = gear('pinion (' + G.z1 + ' teeth)', G.r1 * mm, G.at[0] * mm), whl = gear('wheel (' + G.z2 + ' teeth)', G.r2 * mm, G.wx * mm);
    const armT = 12, armW = 6, armM = rho * 2 * G.arm * mm * armT * mm * armW * mm;
    const arm = R.box({ size: [2 * G.arm * mm, armT * mm, armW * mm], at: [G.wx * mm, G.wy * mm, zArm], mass: armM, material: 'steel', name: 'wheel arm' });
    R.weld(whl, arm, { at: [G.wx * mm, G.wy * mm, (G.z + G.th / 2) * mm], normal: [0, 0, 1], e1: [1, 0, 0], face: [0.02, 0.02], E: MATERIALS.steel.E, G: MATERIALS.steel.E / 2.6, ft: A36.Fu, fs: 0.6 * A36.Fu, L: ((G.th + armW) / 2 + 1) * mm, name: 'arm hub (bolted to the wheel)', tag: 'steel' });
    const t0 = num(test.start, 'test.start').si, until = num(test.until, 'test.until').si, w = num(test.speed, 'test.speed').si, Tq = num(test.motor, 'test.motor').si, sh = num(test.shaft, 'test.shaft').si * 1000;
    const stub = (post, x) => [-1, 1].map(s => ({ post, at: [x * mm, G.wy * mm, G.z * mm + s * th / 2] }));   // a stub shaft from the post through the gear: held at both faces
    const bP = bearing(R, pin, stub(parts['gear frame'], G.at[0]), { centre: [G.at[0] * mm, G.wy * mm, G.z * mm], shaft: sh, name: 'pinion bearing' });
    const bW = bearing(R, whl, stub(parts['gear frame'], G.wx), { centre: [G.wx * mm, G.wy * mm, G.z * mm], shaft: sh, name: 'wheel bearing' });
    const mesh = R.gear(pin, whl, { ra: G.r1 * mm, rb: G.r2 * mm });
    const gm = gearMotor(R, pin, parts['gear frame'], { speed: w, torque: Tq, t0, name: 'gear motor' });
    const ear = listen(R, parts['stop post']), st = { th1: 0, th2: 0, at1: null, touch: -1, stallSum: 0, stallH: 0, stallStart: -1, inStall: [] };
    R.joint({ kind: 'meter', name: 'turn meter', a: pin, b: pin, stateInit: [], begin() {}, solve() {},
      end(R2, h, t) { st.th1 += R2._dtheta(pin, Z); st.th2 += R2._dtheta(whl, Z); const L = ear.take(1 / (h * h)), cx = G.wx * mm, cy = G.wy * mm;
        const Mz = L.M[2] - (cx * L.F[1] - cy * L.F[0]), F = Math.hypot(L.F[0], L.F[1]);   // the push on the stop, its moment about the wheel's axle
        if (st.touch < 0 && F > 1e-3) st.touch = t;
        if (st.at1 === null && Math.abs(st.th1) >= Math.PI / 2) st.at1 = { th1: st.th1, th2: st.th2, t, touched: st.touch >= 0 };
        const om = Math.abs(whl.spin()[2]), atLim = Math.abs(gm.m.lam / (h * h)) >= 0.99 * Tq;
        if (st.touch >= 0 && om < 0.01 && atLim) { if (st.stallStart < 0) st.stallStart = t; if (t - st.stallStart >= 0.1) { st.stallSum += Math.abs(Mz) * h; st.stallH += h; } } else { st.stallStart = -1; st.stallSum = 0; st.stallH = 0; } } });
    ctx.constraints.push({ kind: 'gear pair: two steel gears (touch only through the mesh: no slip at the pitch circles) on shaft stubs into one bench gear frame; a gear motor (stall torque) on the pinion; a balanced steel arm bolted to the wheel stalls on a stop post', module_mm: G.m, teeth: [G.z1, G.z2], pitchRadii_mm: [G.r1, G.r2], motor_Nm: Tq, speed_rad_s: w, shaftShear_N: +bP.limit.toFixed(0), meshLoss: 'NONE in the engine (rigid.mjs gear: no slip, no friction): see untested' });
    return { t0, until, work: h => gm.work(h), machine: { motors: [gm.m], gears: [mesh] },
      frame() { return st.stallH >= 0.2 ? 'done' : null; },
      read() { const a = st.at1, ratio = a ? Math.abs(a.th2 / a.th1) : null, tq = st.stallH > 0 ? st.stallSum / st.stallH : null;
        return { got: ratio, unit: 'ratio', event: 'the motor turned the pinion a quarter turn with the wheel running free (read there), then the arm stalled on the stop with the motor at its stall torque for 0.2 s',
          happened: !!a && !a.touched && tq != null && !bP.broken && !bW.broken,
          readout: { ratio: ratio == null ? null : +ratio.toFixed(5), inputTurns: a ? +(a.th1 / (2 * Math.PI)).toFixed(4) : null, outputTurns: a ? +(a.th2 / (2 * Math.PI)).toFixed(4) : null, sameWay: a ? a.th1 * a.th2 > 0 : null,
            stallTorque_Nm: tq == null ? null : +tq.toFixed(4), torqueRatio: tq == null ? null : +(tq / Tq).toFixed(4), touched_s: +st.touch.toFixed(4), meshForce_N: +mesh.force.toFixed(2),
            bearingMost_N: [+bP.most.toFixed(1), +bW.most.toFixed(1)] } }; } };
  },
};

// ---------------------------------------------------------------------------------------------------------- lift: a lever
// test: { kind: "lift", lever: part, weight: part, effort {mm} (the point on the lever the crosshead pushes down, lever-local), speed, start,
// cell, until, rise {mm} (how far the weight must lift) }. The lever lies on a bench knife (the fulcrum) and rests its load end on a bench
// rest; the crosshead pushes the long end down until the weight lifts off.
const lift = {
  words: 'lift lifts lever crowbar pry fulcrum mechanical advantage effort load pulley block and tackle hoist raise',
  expand(rc) { const t = rc.test; partOf(rc, t.lever, 'lever'); partOf(rc, t.weight, 'weight');
    rc.load = { kind: 'push', on: t.lever, toward: '-y', at: t.effort, speed: t.speed, start: t.start, cell: t.cell, until: t.until, touch: true, reactsOn: 'floor', reactsWhy: 'a testing machine standing on the floor pushes the lever\'s long end down' };
    return rc; },
  build(ctx) { const { test, num, parts, load } = ctx, Wb = parts[test.weight], rise = num(test.rise, 'test.rise').si;
    const st = { y0: null, at: null, buf: [] };
    ctx.R.joint({ kind: 'meter', name: 'lift meter', a: Wb, b: Wb, stateInit: [], begin() {}, solve() {},
      end(R2, h, t) { const F = Math.max(0, load.sign * load.press.force); st.buf.push([t, F]); while (st.buf.length && st.buf[0][0] < t - 0.02) st.buf.shift();
        if (t < load.t0) { st.y0 = Wb.position()[1]; return; } if (st.at === null && Wb.position()[1] - st.y0 >= rise) st.at = { t, F: st.buf.reduce((s, e) => s + e[1], 0) / st.buf.length }; } });
    return { t0: load.t0, until: load.until, machine: {},
      frame(r) { return st.at && r.world.time > st.at.t + 0.05 ? 'done' : null; },
      read(r) { return { got: st.at ? st.at.F : null, unit: 'N', event: 'the weight LIFTED ' + (rise * 1000) + ' mm off its rest while the crosshead pushed the lever (the push read there, averaged over the last 20 ms)',
        happened: !!st.at && r.R.breaks.length === 0, readout: { push_N: st.at ? +st.at.F.toFixed(3) : null, at_s: st.at ? +st.at.t.toFixed(4) : null, peak_N: +load.meter.peak.toFixed(3), weightRose_mm: st.y0 == null ? null : +((Wb.position()[1] - st.y0) * 1000).toFixed(3) } }; } };
  },
};

export const KINDS = { weigh, bend, break: brk, sit, tip: tableKind('tip'), slide: tableKind('slide'), turn, lift };
export const TESTKINDS_STATICS = { KINDS, bearing, gearMotor, TABLE };
