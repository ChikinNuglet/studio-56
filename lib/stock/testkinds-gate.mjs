

import { RHO_AIR, CD } from './wind.mjs';
import { jointsOutside, clauses } from './benchcheck.mjs';

const V3 = () => new Float64Array(3);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const rotAbout = (v, u, c, s) => { const k = cross(u, v), d = dot(u, v); return [v[0] * c + k[0] * s + u[0] * d * (1 - c), v[1] * c + k[1] * s + u[1] * d * (1 - c), v[2] * c + k[2] * s + u[2] * d * (1 - c)]; };
const qmul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
function QM(q, o, m) { const x = q[o], y = q[o + 1], z = q[o + 2], w = q[o + 3], x2 = x + x, y2 = y + y, z2 = z + z;   // as rigid.mjs rotM (column-major)
  const xx = x * x2, xy = x * y2, xz = x * z2, yy = y * y2, yz = y * z2, zz = z * z2, wx = w * x2, wy = w * y2, wz = w * z2;
  m[0] = 1 - (yy + zz); m[1] = xy + wz; m[2] = xz - wy; m[3] = xy - wz; m[4] = 1 - (xx + zz); m[5] = yz + wx; m[6] = xz + wy; m[7] = yz - wx; m[8] = 1 - (xx + yy); return m; }
const mv = (m, l) => [m[0] * l[0] + m[3] * l[1] + m[6] * l[2], m[1] * l[0] + m[4] * l[1] + m[7] * l[2], m[2] * l[0] + m[5] * l[1] + m[8] * l[2]];
const mtv = (m, v) => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];
function cornersOf(b) { const m = new Float64Array(9); QM(b.init, 3, m); const out = [];
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) { const w = mv(m, [sx * b.h[0], sy * b.h[1], sz * b.h[2]]); out.push([b.init[0] + w[0], b.init[1] + w[1], b.init[2] + w[2]]); }
  return out; }
const boxOf = C => ({ lo: [0, 1, 2].map(k => Math.min(...C.map(p => p[k]))), hi: [0, 1, 2].map(k => Math.max(...C.map(p => p[k]))) });
// joint kinds that keep everything in body-local frames taken from b.init (or welds, turned here): safe to turn with the set
const TURNS = new Set(['glue', 'nail', 'screw', 'hinge', 'latch', 'mortar']);
const OUTCOMES = ['latched', 'bounced', 'stopped'];

const close = {
  words: 'close shut closing a gate swing a gate shut push a gate shut gate closes door closes slam gently close latch latches catch click shut push open gate hinged leaf open angle closing speed did it latch bounced back stopped short thumb latch',
  build(ctx) { const { rc, test: t, R, parts, specs, joints, constraints, num, SETTLE_V } = ctx;
    const W = 'recipe: test "close": ';
    // ---- the leaf and the hinge it swings on
    const leafName = t.leaf, leaf = parts[leafName], ls = specs[leafName];
    if (!leaf || !ls) throw new Error(W + '"leaf" names no part');
    if (ls.kind === 'bench' || ls.shape !== 'box' || ls.beam) throw new Error(W + 'the leaf must be a free box (not a bench, not a beam)');
    const hinges = joints.filter(j => j.kind === 'hinge' && j.between[1] === leafName && specs[j.between[0]].kind === 'bench');
    const hj = t.hinge ? hinges.find(j => j.name === t.hinge) : hinges.length === 1 ? hinges[0] : null;
    if (!hj) throw new Error(W + (hinges.length ? `"hinge" must name one of the leaf's hinges to a bench post: ${hinges.map(j => j.name).join(', ')}` : 'the leaf hangs on no "hinge" joint from a bench part (between: [post, leaf])'));
    const hrc = (rc.joints || []).find(q => q.kind === 'hinge' && (q.name || q.size) === hj.name && q.between[1] === leafName);
    const u = { '+y': [0, 1, 0], '-y': [0, -1, 0] }[hrc && hrc.axis];
    if (!u) throw new Error(W + 'the hinge\'s pin must be upright ("axis": "+y" or "-y"): then the leaf\'s weight has no turn about it and only the push, the pin\'s friction and the air move it (a sloped, self-closing hinge is not on the shelf: say so in "untested")');
    const pin = num(hrc.at, 'hinge.at').si[0], post = specs[hj.between[0]];
    // ---- THE GATE SET: the leaf + every free part joined to it by a recipe joint, not through this hinge, never into a bench part
    const setN = new Set([leafName]); let grew = true;
    while (grew) { grew = false; for (const jn of rc.joints || []) { if (jn === hrc || !jn.between) continue; const bw = jn.between.filter(n => specs[n]);
      if (!bw.some(n => setN.has(n))) continue;
      if (!TURNS.has(jn.kind)) throw new Error(W + `joint "${jn.name || jn.kind}" (${jn.kind}) rides on the gate: only ${[...TURNS].join(', ')} are checked to turn with it`);
      for (const n of bw) if (!setN.has(n) && specs[n].kind !== 'bench') { setN.add(n); grew = true; } } }
    for (const jn of rc.joints || []) { if (jn === hrc || !jn.between || jn.kind === 'latch' || jn.kind === 'hinge') continue; const bw = jn.between.filter(n => specs[n]);
      if (bw.some(n => setN.has(n)) && bw.some(n => specs[n].kind === 'bench')) throw new Error(W + `joint "${jn.name || jn.kind}" (${jn.kind}) fixes the gate to a bench part: it could not swing (only its hinge and a latch may join it to the posts)`); }
    const setB = [...setN].map(n => parts[n]), inSet = new Set(setB);
    for (const n of setN) if (specs[n].beam) throw new Error(W + `"${n}" is a beam: a beam's pieces are not turned with the gate here`);
    // ---- the closed geometry: the arm (pin line -> leaf centre, square to the pin), the far edge, the face
    const cl = ls.at.map((v, k) => v - pin[k]), arm0 = [cl[0] - dot(cl, u) * u[0], cl[1] - dot(cl, u) * u[1], cl[2] - dot(cl, u) * u[2]], aL = Math.hypot(...arm0);
    if (!(aL > 1e-3)) throw new Error(W + 'the leaf\'s centre is on the pin line');
    // the arm: the leaf's long side square to the pin (x or z), signed from the pin to its centre. The pin sits on a FACE line, a little off
    // the leaf's mid-plane (half its thickness): that offset is left out of the arm and of r (said in FORMAT.md)
    const iu = u.findIndex(v => v !== 0), ia = [0, 2].filter(k => k !== iu).sort((p, q) => Math.abs(arm0[q]) - Math.abs(arm0[p]))[0], ah = [0, 0, 0]; ah[ia] = Math.sign(arm0[ia]);
    if (!(Math.abs(arm0[ia]) > 0.9 * aL)) throw new Error(W + 'the leaf must stand square: its centre straight out from the pin along x or z');
    const ith = 3 - ia - iu, r0 = (ls.at[ia] - ls.size[ia] / 2 - pin[ia]) * ah[ia], r1 = (ls.at[ia] + ls.size[ia] / 2 - pin[ia]) * ah[ia], H = ls.size[iu];
    if (!(ls.size[ith] < ls.size[ia] && ls.size[ith] < ls.size[iu])) throw new Error(W + 'the leaf\'s thin side must be square to both the pin and its arm (a gate or a door)');
    if (!(r0 >= -1e-9)) throw new Error(W + 'the leaf reaches back past its pin line');
    // ---- THE OPEN POSE: turn the set about the pin line
    const op = t.open || {}, ang = num(op.angle, 'test.open.angle'); if (ang.unit !== 'deg') throw new Error(W + 'open.angle in deg');
    const th0 = ang.si; if (!(th0 > 0 && th0 <= Math.PI / 2 + 1e-12)) throw new Error(W + 'open.angle must be above 0 and at most 90 deg');
    const tw = { '+x': [1, 0, 0], '-x': [-1, 0, 0], '+z': [0, 0, 1], '-z': [0, 0, -1] }[op.toward];
    const tang = cross(u, ah);   // where the far edge goes for a + turn about u
    if (!tw || Math.abs(dot(tw, tang)) < 0.999) throw new Error(W + `open.toward: the way the leaf's far edge goes as it opens, square to its face ("${['+x', '-x', '+z', '-z'].filter(k => Math.abs(dot({ '+x': [1, 0, 0], '-x': [-1, 0, 0], '+z': [0, 0, 1], '-z': [0, 0, -1] }[k], tang)) > 0.999).join('" or "')}")`);
    const sg = Math.sign(dot(tw, tang)), phi = sg * th0, c = Math.cos(phi), s = Math.sin(phi), qr = [u[0] * Math.sin(phi / 2), u[1] * Math.sin(phi / 2), u[2] * Math.sin(phi / 2), Math.cos(phi / 2)];
    const turnP = p => { const d = rotAbout([p[0] - pin[0], p[1] - pin[1], p[2] - pin[2]], u, c, s); return [pin[0] + d[0], pin[1] + d[1], pin[2] + d[2]]; };
    const qShut = leaf.init.slice(3, 7);
    const pose0 = {};
    for (const b of setB) { const p = turnP(b.init.slice(0, 3)), q = qmul(qr, b.init.slice(3, 7)); b.init[0] = p[0]; b.init[1] = p[1]; b.init[2] = p[2]; for (let k = 0; k < 4; k++) b.init[3 + k] = q[k]; pose0[b.name] = p.map(v => +(v * 1000).toFixed(3)); }
    for (const wd of R.welds) { const ia2 = inSet.has(wd.a), ib2 = wd.b ? inSet.has(wd.b) : false; if (!ia2 && !ib2) continue;
      if (ia2 !== ib2) throw new Error(W + `weld "${wd.name}" joins the gate to something that does not swing with it`);
      wd.at = turnP(wd.at); wd.n = rotAbout(wd.n, u, c, s); wd.e1 = rotAbout(wd.e1, u, c, s); }
    // the turned set must clear every bench part and every free part outside it by 1 mm (boxes round the turned corners: conservative)
    const others = R.bodies.filter(b => !inSet.has(b) && b.shape === 'box');
    for (const b of setB) { const A = boxOf(cornersOf(b));
      for (const o2 of others) { const B = boxOf(cornersOf(o2));
        if ([0, 1, 2].every(k => A.lo[k] < B.hi[k] + 1e-3 && A.hi[k] > B.lo[k] - 1e-3)) throw new Error(W + `opened ${ang.raw} deg toward ${op.toward}, "${b.name}" comes within 1 mm of "${o2.name}": give the gate room (butt hinges on one face open to that side only)`); } }
    // ---- THE HAND
    const P0 = t.push || {}, F = num(P0.force, 'test.push.force'), over = num(P0.over, 'test.push.over'), atL = num(P0.at, 'test.push.at').si;
    if (F.unit !== 'N' || !(F.si > 0)) throw new Error(W + 'push.force in N, above 0 (a hand pushes)');
    if (over.unit !== 'mm' || !(over.si > 0)) throw new Error(W + 'push.over in mm, above 0');
    if ([0, 1, 2].some(k => Math.abs(atL[k]) > ls.size[k] / 2 + 1e-9)) throw new Error(W + 'push.at is outside the leaf (leaf-local mm)');
    const faceSign = Math.sign(atL[ith]); if (!(Math.abs(Math.abs(atL[ith]) - ls.size[ith] / 2) < 1e-8)) throw new Error(W + 'push.at must be ON a face of the leaf (its thin side\'s local coordinate at +/- half the thickness): a hand pushes a face, not the air');
    const nLoc = [0, 0, 0]; nLoc[ith] = faceSign;   // that face's outward normal, leaf-local (the shut leaf is square: local = world there)
    if (!(dot(nLoc, tw) > 0.999)) throw new Error(W + `push.at must be on the face that leads as the gate OPENS (toward ${op.toward}): the hand stands on the open side and pushes it shut`);
    const rP = (atL[ia] + ls.at[ia] - pin[ia]) * ah[ia];
    if (!(rP > 0.05 * r1)) throw new Error(W + 'push.at is too close to the pin line (under 5% of the leaf\'s reach)');
    if (!(over.si <= rP * th0 + 1e-9)) throw new Error(W + `push.over (${over.raw} mm) is longer than that point's whole path to shut (${(rP * th0 * 1000).toFixed(1)} mm): the hand lets go before the gate is shut`);
    const t0 = num(t.start, 'test.start').si, until = num(t.until, 'test.until').si;
    const ra = num(t.readAt, 'test.readAt'); if (ra.unit !== 'deg') throw new Error(W + 'readAt in deg');
    if (!(ra.si >= 0 && ra.si < th0)) throw new Error(W + 'readAt must be at least 0 and less than open.angle (an angle the leaf passes on its way shut)');
    if (!OUTCOMES.includes(t.expect)) throw new Error(W + `expect: ${OUTCOMES.map(x => '"' + x + '"').join(', ')} (what the bodies will do, said BEFORE the run)`);
    const hold = t.hold ? num(t.hold, 'test.hold').si : 0.5; if (!(hold >= 0.2)) throw new Error(W + 'hold must be at least 0.2 s');
    const latches = joints.filter(j => j.kind === 'latch' && (j.between || []).some(n => setN.has(n)));
    if (t.expect === 'latched' && !latches.length) throw new Error(W + 'expect "latched" with no "latch" joint on the gate');
    const stops = (t.stops || []).map(n => { const sp = specs[n]; if (!sp || sp.kind !== 'bench') throw new Error(W + `stops: "${n}" is not a bench part`); return parts[n]; });

    const latchPosts = (rc.joints || []).filter(q => q.kind === 'latch' && (q.between || []).some(n => setN.has(n))).flatMap(q => [q.post, ...(q.between || [])]).filter(n => n && specs[n] && specs[n].kind === 'bench');
    const touchOk = new Set([...stops, ...latchPosts.map(n => parts[n])]);
    // ---- the leaf's angle from shut (+ = open), off its pose; its spin about the pin
    const mS = new Float64Array(9); QM(qShut, 0, mS); const armLoc = mtv(mS, ah);
    const m = new Float64Array(9), Pw = V3(), Vw = V3(), Ww = V3();
    const angNow = () => { QM(leaf.S, leaf.off + 3, m); const a = mv(m, armLoc), k = cross(ah, a); return sg * Math.atan2(dot(k, u), dot(ah, a)); };
    const spinNow = () => { leaf.spin(Ww); return dot(Ww, u); };   // rad/s about u (sg * it > 0 opening)
    const rho = RHO_AIR, Cd = CD['flat plate'], kF = 0.5 * rho * Cd * H * (r1 ** 3 - r0 ** 3) / 3, kM = 0.5 * rho * Cd * H * (r1 ** 4 - r0 ** 4) / 4;
    leaf.ext = V3(); leaf.extT = V3();
    const st = { hand: false, handDone: false, arc: 0, handW: 0, handOff: -1, airW: 0, airMost: 0, th0: null, fastest0: null, read: null, minTh: Infinity, minT: -1, back: 0, cameBack: false,
      latchedAt: -1, touchedStop: -1, touches: [], restSince: -1, done: false, frictionW: 0, tLast: -1, last: null, heldOpenAfter: 0 };
    const latchState = () => latches.map(j => { const e = j.engine || {}; return { name: j.name, latched: !!e.latched, latchedAt: e.latchedAt ?? -1, touchedAt: e.touchedAt ?? -1, out: !!e.out }; });
    const old = { Fh: [0, 0, 0], Th: [0, 0, 0], FA: [0, 0, 0], TA: [0, 0, 0] }, step = { hand: 0, air: 0 };
    R.joint({ kind: 'meter', name: 'close meter (the hand, the air, the angle, the outcome)', a: leaf, b: leaf, stateInit: [],
      begin() {}, solve() {},
      end(R2, h, tt) {
        const th = angNow(), w = spinNow(), wc = -sg * w;   // wc > 0: closing
        leaf.position(Pw); leaf.velocity(Vw); leaf.spin(Ww);
        // the work the forces set at the end of the LAST substep did over THIS one (they acted during it): force . v + torque . w, x h.
        // This meter's end() runs before the energy ledger's (it is built first), so work(h) below hands the ledger this substep's work.
        step.hand = (dot(old.Fh, Vw) + dot(old.Th, Ww)) * h; step.air = (dot(old.FA, Vw) + dot(old.TA, Ww)) * h; st.handW += step.hand; st.airW += step.air;
        st.frictionW += Math.abs((hj.engine.frictionTorque || 0) * w) * h;   // the pin's friction work, read off the hinge (for the key)
        if (tt < t0 - 1e-12) { leaf.ext.fill(0); leaf.extT.fill(0); return; }
        if (st.th0 == null) { let f = 0; for (const b of setB) { b.velocity(Vw); f = Math.max(f, Math.hypot(Vw[0], Vw[1], Vw[2])); } st.th0 = th; st.fastest0 = f; st.hand = true; leaf.velocity(Vw); }
        QM(leaf.S, leaf.off + 3, m);
        // the hand's path so far: its point's speed x h
        let vPn = 0;
        if (st.hand) { const rw = mv(m, atL), vP = [Vw[0] + Ww[1] * rw[2] - Ww[2] * rw[1], Vw[1] + Ww[2] * rw[0] - Ww[0] * rw[2], Vw[2] + Ww[0] * rw[1] - Ww[1] * rw[0]];
          vPn = Math.hypot(vP[0], vP[1], vP[2]); st.arc += vPn * h; if (st.arc >= over.si * (1 - 1e-9) || st.lastPush) { st.hand = false; st.handDone = true; st.handOff = tt; } }
        // the forces for the next substep: the hand (square into its face, at its point) and the air. The hand's LAST substep pushes only for
        // the part of it its path has left (force x the share of the substep's path still to go: so its work is F d, not F (d + a step))
        const Fh = [0, 0, 0], Th = [0, 0, 0];
        if (st.hand) { const left = over.si - st.arc, ahead = vPn * h, sc = ahead > left ? Math.max(0, left / ahead) : 1; if (sc < 1) st.lastPush = true;
          const nw = mv(m, nLoc), rw = mv(m, atL); for (let k = 0; k < 3; k++) Fh[k] = -F.si * sc * nw[k]; const tq = cross(rw, Fh); for (let k = 0; k < 3; k++) Th[k] = tq[k]; }
        const a = mv(m, armLoc), tg = cross(u, a), fA = -kF * w * Math.abs(w), MA = -kM * w * Math.abs(w);   // the air: force along tg (+ = a + turn), turn about u
        const FA = [fA * tg[0], fA * tg[1], fA * tg[2]], rc0 = [Pw[0] - pin[0], Pw[1] - pin[1], Pw[2] - pin[2]], rxF = cross(rc0, FA);
        const TA = [MA * u[0] - rxF[0], MA * u[1] - rxF[1], MA * u[2] - rxF[2]];   // about the centre = about the pin minus (centre - pin) x F
        for (let k = 0; k < 3; k++) { leaf.ext[k] = Fh[k] + FA[k]; leaf.extT[k] = Th[k] + TA[k]; }
        old.Fh = Fh; old.Th = Th; old.FA = FA; old.TA = TA;
        st.airMost = Math.max(st.airMost, Math.abs(MA * w));
        // the read: the first time the leaf passes readAt on its way shut (interpolated inside the substep)
        if (st.read == null && st.last && st.last.th > ra.si && th <= ra.si) { const f = (st.last.th - ra.si) / (st.last.th - th), wcI = st.last.wc + f * (wc - st.last.wc);
          st.read = { t: st.last.t + f * (tt - st.last.t), v: wcI * r1, w: wcI, handOn: st.hand, arc_mm: st.arc * 1000, handW: st.handW, airW: st.airW, frictionW: st.frictionW, latch: latchState() }; }
        if (th < st.minTh) { st.minTh = th; st.minT = tt; }
        if (st.handDone && th - st.minTh >= Math.PI / 180) st.cameBack = true;
        const ls2 = latchState();
        if (st.latchedAt < 0 && ls2.some(q => q.latched)) st.latchedAt = tt;
        if (st.latchedAt >= 0 && th > ra.si) st.heldOpenAfter = Math.max(st.heldOpenAfter, th);
        for (let i = 0; i < R2.nc; i++) { const c2 = R2.contacts[i]; if (!(c2.ln > 0)) continue; const A = inSet.has(c2.a), B = c2.b ? inSet.has(c2.b) : false; if (A === B) continue;
          const o2 = A ? c2.b : c2.a; if (o2 && touchOk.has(o2)) { if (st.touchedStop < 0 && stops.includes(o2)) st.touchedStop = tt; continue; }
          const nm = (A ? c2.a.name : c2.b.name) + ' touches ' + (o2 ? o2.name : 'the ground'); if (!st.touches.includes(nm)) st.touches.push(nm); }
        // at rest (the hand gone, the far edge slower than the settle limit) for 0.3 s, or latched and held `hold` s: done
        if (st.handDone && Math.abs(w) * r1 <= SETTLE_V) { if (st.restSince < 0) st.restSince = tt; } else st.restSince = -1;
        if (!st.done && ((st.latchedAt >= 0 && tt - st.latchedAt >= hold) || (st.latchedAt < 0 && st.restSince >= 0 && tt - st.restSince >= 0.3))) st.done = true;
        st.last = { t: tt, th, wc }; st.tLast = tt; } });
    constraints.push({ kind: 'close (a hinged leaf turned OPEN about its pin by the kind, then pushed shut by a hand: a constant push square to its face at a point, let go after a set path; still air on the leaf; the outcome read off the bodies)',
      leaf: leafName, hinge: hj.name, post: hj.between[0], gateSet: [...setN], open: { angle_deg: ang.raw, angleIs: ang.is, toward: op.toward, src: op.src || null },
      push: { force_N: F.raw, forceIs: F.is, over_mm: over.raw, overIs: over.is, at_mm_leafLocal: P0.at.mm, reach_mm: +(rP * 1000).toFixed(3), work_J: +(F.si * over.si).toFixed(6), src: P0.src || null },
      air: { rho_kg_m3: rho, Cd90: Cd, H_mm: +(H * 1000).toFixed(3), r0_mm: +(r0 * 1000).toFixed(3), r1_mm: +(r1 * 1000).toFixed(3), labels: 'wind.mjs RHO_AIR, CD["flat plate"] (Hoerner, SOURCED there); strip theory about the pin (THEORY); quasi-steady (FUDGE)' },
      readAt_deg: ra.raw, expect: t.expect, latches: latches.map(j => j.name), stops: t.stops || [] });
    const own = new Set([hj.engine, ...latches.map(j => j.engine)]);
    return { t0, until, machine: { forces: [leaf] }, tail: 0.05,
      work() { return step.hand + step.air; },   // this substep's work by the hand (+) and the air (-), booked by the meter above
      frame() { return st.done ? 'done' : null; },
      read() {
        const thEnd = angNow(), ls3 = latchState(), latchedNow = ls3.some(q => q.latched), everLatched = st.latchedAt >= 0;
        const reachedKeeper = ls3.some(q => q.touchedAt >= 0) || st.touchedStop >= 0;
        const outcome = everLatched ? (latchedNow && st.heldOpenAfter === 0 && st.tLast - st.latchedAt >= hold - 1e-9 ? 'latched' : 'latched, then let go') : st.cameBack ? (reachedKeeper ? 'bounced' : 'came back without reaching the keeper') : 'stopped';
        const jo = jointsOutside(R, setB, { own }), deg = v => v == null ? null : +(v * 180 / Math.PI).toFixed(4);
        const firstTouch = Math.min(...ls3.map(q => q.touchedAt).filter(v => v >= 0), st.touchedStop >= 0 ? st.touchedStop : Infinity);
        const c2 = clauses({
          'the gate stood still open before the hand (every part of it slower than the settle limit at test.start)': st.fastest0 != null && st.fastest0 <= SETTLE_V,
          [`it stood open at the declared angle (read ${deg(st.th0)} deg vs ${ang.raw} deg, within 0.5 deg)`]: st.th0 != null && Math.abs(st.th0 - th0) <= 0.5 * Math.PI / 180,
          [`the hand let go after its ${over.raw} mm (it did not hold the gate shut)`]: st.handDone,
          [`it passed ${ra.raw} deg from shut on its way shut (the read)`]: st.read != null,
          'nothing met the latch or the stop before the read (the speed read is the swing alone)': st.read == null || !(firstTouch < st.read.t),
          [`it did what the recipe said it would: "${t.expect}" (it ${outcome})`]: outcome === t.expect,
          'the gate touched nothing but its stop and its keeper (the touch watch)': st.touches.length === 0,
          'nothing but its hinge and its latch joins the gate to anything else (jointsOutside)': jo.length === 0,
          'its hinge held (no knuckle out)': !hj.engine.knuckles.some((k, i) => hj.engine.knuckleState(i).out),
          'its latch did not break': !ls3.some(q => q.out) });
        return { got: st.read ? st.read.v : null, unit: 'm/s',
          event: `stood open ${ang.raw} deg, still; a hand pushed it shut (${F.raw} N square to its face for ${over.raw} mm, then let go); the far edge's closing speed read off the leaf as it passed ${ra.raw} deg from shut; then it ${t.expect}, read off the bodies`,
          happened: c2.happened, voidedBy: c2.voidedBy,
          readout: { outcome, expect: t.expect, closingSpeed_m_s: st.read ? +st.read.v.toFixed(6) : null, spinAtRead_rad_s: st.read ? +st.read.w.toFixed(6) : null, readAt_s: st.read ? +st.read.t.toFixed(5) : null,
            startAngle_deg: deg(st.th0), startAngleDeclared_deg: ang.raw, fastestAtStart_mm_s: st.fastest0 == null ? null : +(st.fastest0 * 1000).toFixed(4), startPose_mm: pose0,
            hand: { force_N: F.raw, path_mm: +(st.arc * 1000).toFixed(3), letGoAt_s: +st.handOff.toFixed(5), work_J: +st.handW.toFixed(6), workAtRead_J: st.read ? +st.read.handW.toFixed(6) : null },
            air: { work_J: +st.airW.toFixed(6), workAtRead_J: st.read ? +st.read.airW.toFixed(6) : null, mostPower_W: +st.airMost.toFixed(6) },
            pinFriction: { work_J: +st.frictionW.toFixed(6), workAtRead_J: st.read ? +st.read.frictionW.toFixed(6) : null, note: 'read off the hinge (its friction torque x the leaf\'s turn rate), for the key; the hinge does the friction itself' },
            shuttest_deg: deg(st.minTh), shuttestAt_s: +st.minT.toFixed(5), endAngle_deg: deg(thEnd), cameBack: st.cameBack, latchedAt_s: st.latchedAt >= 0 ? +st.latchedAt.toFixed(5) : null,
            openedAfterLatch_deg: st.heldOpenAfter ? deg(st.heldOpenAfter) : 0, latches: ls3, touchedStopAt_s: st.touchedStop >= 0 ? +st.touchedStop.toFixed(5) : null, latchAtRead: st.read ? st.read.latch : null,
            touches: st.touches, jointsOutside: jo, voidedBy: c2.voidedBy } }; } };
  },
};

export const KINDS = { close };
