

import { MATERIALS } from './materials.mjs';
import { pinShear } from './fasteners.mjs';
import { jointsOutside, clauses } from './benchcheck.mjs';
import * as BRK from './breaking.mjs';
import { RHO_AIR, CD } from './wind.mjs';

const partOf = (rc, n, w) => { const p = (rc.parts || []).find(q => q.name === n); if (!p) throw new Error(`recipe: test "hang": "${w}" names no part "${n}"`); return p; };
const A36 = MATERIALS.steel.grades['A36 (angles, channels, plate)'];
const V3 = () => new Float64Array(3);

export const KNOTS = {
  bowline: { share: 0.62, is: 'SOURCED', src: 'Simon, Dekys, Palcek, Acta Physica Polonica A 138 (2020) 404 (CC BY 4.0): figure eight loop 66.45% at the mean rope (sec. 3.3.1), bowline group 4.64 +- 1.53 points lower (sec. 3.3.7) = 61.8%; EN 1891 kernmantle ropes, not hemp' },
};

/** A TIE between a rope end and another body (a bench's hook, a weight's eye). la / lb: local points (m), loop: the taut length (m),
 *  limit: N. A custom joint (rigid.joint): tension only, scrub-safe state [broken, when]. Reads force (N, the last substep) and most. */
export function tie(R, a, b, { la, lb, loop, limit, name, what }) {
  if (!(limit > 0 && limit < Infinity)) throw new Error(`hang: tie "${name}" needs a limit (N): a tie with no limit is not on the shelf`);
  const PA = V3(), PB = V3();
  const j = R.joint({ kind: 'tie', name, a, b, stateInit: [0, -1], lam: 0, force: 0, most: 0, limit, loop, what, la, lb,
    begin() { this.lam = 0; },
    solve(R2) { const S = R2.world.state; if (S[this.off] > 0.5) return;
      a.toWorld(la, PA); b.toWorld(lb, PB); const dx = PB[0] - PA[0], dy = PB[1] - PA[1], dz = PB[2] - PA[2], d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (d < 1e-12) return; const ux = dx / d, uy = dy / d, uz = dz / d, C = d - loop;   // C > 0: pulled out past its loop (taut)
      const Sa = a.S, oa = a.off, Sb = b.S, ob = b.off, rax = PA[0] - Sa[oa], ray = PA[1] - Sa[oa + 1], raz = PA[2] - Sa[oa + 2], rbx = PB[0] - Sb[ob], rby = PB[1] - Sb[ob + 1], rbz = PB[2] - Sb[ob + 2];
      const wsum = R2._w(a, rax, ray, raz, ux, uy, uz) + R2._w(b, rbx, rby, rbz, ux, uy, uz); if (wsum <= 0) return;
      let dl = -C / wsum, tot = this.lam + dl; if (tot > 0) { tot = 0; dl = -this.lam; }   // it only pulls (a slack rope pushes nothing)
      this.lam = tot; if (dl === 0) return;
      R2._push(a, rax, ray, raz, ux * dl, uy * dl, uz * dl, -1); R2._push(b, rbx, rby, rbz, ux * dl, uy * dl, uz * dl, 1); },
    end(R2, h, t) { const S = R2.world.state; if (S[this.off] > 0.5) { this.force = 0; return; }
      this.force = -this.lam / (h * h); if (this.force > this.most) this.most = this.force;
      if (this.force > limit) { S[this.off] = 1; S[this.off + 1] = t; } },
    get broken() { return R.world.state && this.off >= 0 ? R.world.state[this.off] > 0.5 : false; },
    gap() { a.toWorld(la, PA); b.toWorld(lb, PB); return Math.hypot(PB[0] - PA[0], PB[1] - PA[1], PB[2] - PA[2]); } });
  return j;
}

/** the limit of a tie on a hanging part: a knot (rope) or a shackle (anything else). spec: test.top / test.bottom */
function tieLimit(bm, spec, where, num) {
  if (!spec || !spec.tie) throw new Error(`recipe: test "hang": ${where}.tie: "bowline" (a rope) or "shackle" (a bar, with "pin" {mm})`);
  if (bm.numbers.kind === 'rope') { const k = KNOTS[spec.tie]; if (!k) throw new Error(`recipe: test "hang": ${where}.tie "${spec.tie}": a rope is tied with a knot on the shelf (KNOTS: ${Object.keys(KNOTS).join(', ')})`);
    const mat = bm.material.replace(/ \(.*\)$/, ''), dMm = Math.round(bm.numbers.ropeD * 1000), R0 = BRK.ropeBreakN(mat, dMm);
    return { N: k.share * R0, what: `${spec.tie} in ${dMm} mm ${mat}: ${k.share} x ${R0.toFixed(0)} N (${k.is}: ${k.src}; rope: breaking.mjs ropeBreakN, FAO row)` }; }
  if (spec.tie !== 'shackle') throw new Error(`recipe: test "hang": ${where}.tie "${spec.tie}": a ${bm.material} is not a rope (no knot holds in it): hang it by a "shackle" through an eye, with "pin" {mm}`);
  const d = num(spec.pin, 'test.' + where + '.pin'); if (d.unit !== 'mm') throw new Error(`recipe: test "hang": ${where}.pin in mm`);
  return { N: pinShear({ d: d.raw, planes: 2, fu: A36.Fu / 1e6 }), what: `steel shackle, ${d.raw} mm pin (${d.is}), double shear 0.6 fu A (fasteners.mjs pinShear, EC3; A36 fu)` };
}

const hang = {
  hangs: true,   // recipe.mjs builds a beam "along": "y" (and a rope with no pull) only under a kind that says this
  words: 'hang hanging dead weight hung weight rope stretch elongation extension how far does a rope stretch hang a weight from a rope knot hook bowline jack lowered creep sag of a rope E A Hooke',
  /** the jack: a steel base standing on the floor under the weight, its top `stroke` below the weight's bottom (the screw jack's ram
   *  stands on it). Added to the recipe as a bench part, so the loader checks it stands and overlaps nothing. */
  expand(rc) { const t = rc.test, wP = partOf(rc, t.weight, 'weight'), j = t.jack || {};
    if (!rc.world || !rc.world.floor) throw new Error('recipe: test "hang": say where the floor is (world.floor): the jack stands on it');
    if (!j.stroke || j.stroke.mm == null) throw new Error('recipe: test "hang": jack.stroke {mm}: how far the jack\'s base sits under the weight');
    const fl = rc.world.floor.mm, S = wP.size.mm, A = wP.at.mm, bot = A[1] - S[1] / 2, top = bot - j.stroke.mm, hgt = top - fl;
    if (!(hgt >= 10)) throw new Error(`recipe: test "hang": the weight's bottom must be at least jack.stroke + 10 mm above the floor (the jack's base is ${hgt.toFixed(1)} mm tall)`);
    const src = 'testkinds-hang.mjs: the screw jack\'s base, standing on the floor under the weight, its top jack.stroke below it';
    rc.parts.push({ name: 'jack base', kind: 'bench', material: 'steel', shape: 'box', why: 'the base the screw jack stands on: its ram holds the weight up at the start and lowers it onto the rope',
      size: { mm: [S[0] + 40, hgt, S[2] + 40], is: 'OURS', src }, at: { mm: [A[0], fl + hgt / 2, A[2]], is: 'OURS', src } });
    return rc; },
  build(ctx) { const { test: t, R, parts, specs, beams, num, g, constraints, SETTLE_V } = ctx;
    const bm = beams && beams[t.rope]; if (!bm || bm.along !== 'y') throw new Error('recipe: test "hang": "rope" must name a part built "beam": { "along": "y" } (it hangs down y)');
    const top = parts[t.from], fs = specs[t.from]; if (!top || !fs || fs.kind !== 'bench') throw new Error('recipe: test "hang": "from" must be a bench part above the rope (the hook it hangs from)');
    const wt = parts[t.weight], ws = specs[t.weight]; if (!wt || !ws || ws.kind === 'bench' || ws.beam) throw new Error('recipe: test "hang": "weight" must be a free part that is not a beam (the dead weight)');
    const n = bm.pieces.length, P0 = bm.pieces[0], PN = bm.pieces[n - 1], seg = bm.seg, tol = 0.5e-3;
    const cBot = [bm.at[0], bm.at[1] - bm.len / 2 + seg / 2, bm.at[2]], cTop = [bm.at[0], bm.at[1] + bm.len / 2 - seg / 2, bm.at[2]];
    // the top hook: on the bench part's bottom face, straight above the top piece's centre; the rope must hang clear of it
    const fBot = fs.at[1] - fs.size[1] / 2;
    if ([0, 2].some(k => Math.abs(cTop[k] - fs.at[k]) > fs.size[k] / 2)) throw new Error(`recipe: test "hang": the rope is not under "${t.from}" (its hook is on that part's bottom face, straight above the rope)`);
    if (!(fBot - (bm.at[1] + bm.len / 2) >= 1e-3 - 1e-9)) throw new Error(`recipe: test "hang": the rope's top must hang at least 1 mm under "${t.from}" (the knot's loop; the half piece above the tie is the knot): ${((fBot - (bm.at[1] + bm.len / 2)) * 1000).toFixed(2)} mm`);
    // the bottom eye: on the weight's top face centre, straight under the rope (within the studio's 0.5 mm), clear of it by 1 mm
    const wTop = ws.at[1] + ws.size[1] / 2;
    if ([0, 2].some(k => Math.abs(ws.at[k] - cBot[k]) > tol)) throw new Error(`recipe: test "hang": the weight's centre must be straight under the rope (within ${tol * 1000} mm in x and z)`);
    if (!((bm.at[1] - bm.len / 2) - wTop >= 1e-3 - 1e-9)) throw new Error('recipe: test "hang": the rope\'s bottom must start at least 1 mm above the weight (the bottom knot\'s loop)');
    const slack = num(t.bottom && t.bottom.slack, 'test.bottom.slack').si; if (!(slack > 0)) throw new Error('recipe: test "hang": bottom.slack must be above 0: the weight starts on the jack with its knot loose, so the rope carries none of it until it is lowered');
    const limTop = tieLimit(bm, t.top, 'top', num), limBot = tieLimit(bm, t.bottom, 'bottom', num);
    const hookTop = [cTop[0], fBot, cTop[2]], hookBot = [ws.at[0], wTop, ws.at[2]];
    const loopTop = fBot - cTop[1], loopBot = (cBot[1] - wTop) + slack;
    const tTop = tie(R, PN, top, { la: [0, 0, 0], lb: [hookTop[0] - fs.at[0], hookTop[1] - fs.at[1], hookTop[2] - fs.at[2]], loop: loopTop, limit: limTop.N, name: 'top tie (' + t.top.tie + ')', what: limTop.what });
    const tBot = tie(R, P0, wt, { la: [0, 0, 0], lb: [0, ws.size[1] / 2, 0], loop: loopBot, limit: limBot.N, name: 'bottom tie (' + t.bottom.tie + ')', what: limBot.what });
    // THE JACK: a screw jack's ram under the weight's bottom centre (rigid.press, push only, through its own stiffness, from step 0). At
    // the start it carries the weight (pre-set by m g / k so the weight starts at rest on it), then lowers at `speed` for `travel` and stops.
    const J = t.jack || {}, v = num(J.speed, 'test.jack.speed').si, travel = num(J.travel, 'test.jack.travel').si, kc = num(J.cell, 'test.jack.cell').si;
    const t0 = num(t.start, 'test.start').si, until = num(t.until, 'test.until').si, win = num(t.window, 'test.window').si;
    if (!(v > 0) || !(travel > slack)) throw new Error('recipe: test "hang": jack.speed above 0 and jack.travel more than the slack (it has to lower the weight onto the rope and past it)');
    if (until - win < t0 + travel / v) throw new Error(`recipe: test "hang": the read window (${(until - win).toFixed(3)} s on) must start after the jack has finished lowering (${(t0 + travel / v).toFixed(3)} s): the weight is read hanging, not being let down`);
    const mg = ws.mass * g, yb0 = ws.at[1] - ws.size[1] / 2, pre = mg / kc, ram = tt => yb0 + pre - v * Math.min(Math.max(0, tt - t0), travel / v);
    const jack = R.press(wt, { at: [0, -ws.size[1] / 2, 0], dir: [0, 1, 0], to: ram, k: kc, mode: 'push', from: 0 });
    // the meter: everything read off the bodies, every substep
    const hung = new Set([wt, ...bm.pieces]), P = V3(), Q = V3(), Vv = V3();
    const st = { at0: null, n: 0, sH: 0, sY: 0, sGauge: 0, sTie: 0, jackMax: 0, fastest: 0, swing: 0, touches: [], ropeFastest: 0, lastT: -1, jackGone: -1 };
    const gauge = () => { P0.toWorld([0, 0, 0], P); PN.toWorld([0, 0, 0], Q); return Math.hypot(Q[0] - P[0], Q[1] - P[1], Q[2] - P[2]); };
    R.joint({ kind: 'meter', name: 'hang meter (the weight, the rope, the jack)', a: wt, b: wt, stateInit: [], begin() {}, solve() {},
      end(R2, h, tt) { st.lastT = tt; if (tt < t0) return; const y = wt.position()[1];
        if (!st.at0) st.at0 = { t: tt, y, x: wt.position()[0], z: wt.position()[2], gap: tBot.gap(), gauge: gauge(), tieBot: tBot.force, tieTop: tTop.force, jack: jack.force };
        if (st.jackGone < 0 && jack.force === 0) st.jackGone = tt;
        if (tt < until - win - 1e-12) return;
        st.n++; st.sH += h; st.sY += y * h; st.sGauge += gauge() * h; st.sTie += tBot.force * h; st.jackMax = Math.max(st.jackMax, jack.force);
        wt.velocity(Vv); st.fastest = Math.max(st.fastest, Math.hypot(Vv[0], Vv[1], Vv[2]));
        for (const b of bm.pieces) { b.velocity(Vv); st.ropeFastest = Math.max(st.ropeFastest, Math.hypot(Vv[0], Vv[1], Vv[2])); }
        const p = wt.position(); st.swing = Math.max(st.swing, Math.hypot(p[0] - st.at0.x, p[2] - st.at0.z));
        for (let i = 0; i < R2.nc; i++) { const c = R2.contacts[i]; if (!(c.ln > 0)) continue; const A = hung.has(c.a), B = c.b ? hung.has(c.b) : false;
          if (A !== B) { const o2 = A ? c.b : c.a, nm = (A ? c.a.name : c.b.name) + ' touches ' + (o2 ? o2.name : 'the ground'); if (!st.touches.includes(nm)) st.touches.push(nm); } } } });
    constraints.push({ kind: 'hang (a rope hung from a bench by a tie at its top piece\'s centre; a dead weight tied to its bottom piece\'s centre by a tie that starts slack; a screw jack lowers the weight onto it)',
      rope: t.rope, from: t.from, weight: t.weight, weight_kg: +ws.mass.toFixed(6), pieces: n, gauge_mm: +((n - 1) * seg * 1000).toFixed(3),
      ties: [{ name: tTop.name, loop_mm: +(loopTop * 1000).toFixed(3), limit_N: +limTop.N.toFixed(1), limit: limTop.what, only: 'tension (it never pushes; sideways it swings)' },
        { name: tBot.name, loop_mm: +(loopBot * 1000).toFixed(3), slack_mm: +(slack * 1000).toFixed(3), limit_N: +limBot.N.toFixed(1), limit: limBot.what, only: 'tension (it never pushes; sideways it swings)' }],
      jack: { speed_mm_s: v * 1000, travel_mm: travel * 1000, cell_N_per_mm: kc / 1000, from_s: t0, reacts: 'the press reacts on the world under the jack base (the base is a bench part standing on the floor); its push is read, not metered on the base' },
      labels: { knots: 'KNOTS in testkinds-hang.mjs (SOURCED share: Simon et al. 2020, CC BY 4.0) x breaking.mjs ropeBreakN (FAO)', shackle: 'fasteners.mjs pinShear (EC3), A36 fu' } });
    const ties = new Set([tTop, tBot]);
    return { t0, until, machine: {}, tail: 0,
      work(h, tt) { return tt > t0 && tt <= t0 + travel / v + h ? -jack.force * v * h : 0; },   // the jack's ram moving down under the weight: work taken OUT (negative)
      frame() { return null; },
      read() { const a0 = st.at0, ok = a0 && st.sH > 0, yM = ok ? st.sY / st.sH : null, gM = ok ? st.sGauge / st.sH : null;
        const slack0 = ok ? loopBot - a0.gap : null, drop = ok ? a0.y - yM : null, stretch = ok ? drop - slack0 : null;
        const jo = jointsOutside(R, hung, { own: ties }), breaks = [...bm.welds.filter(q => q.broken).map(q => q.name), ...[tTop, tBot].filter(q => q.broken).map(q => q.name)];
        const c = clauses({
          'the run reached the read window': ok === true,
          'the weight started on the jack (the jack carried at least 99% of its weight at the start)': !!(ok && a0.jack >= 0.99 * mg),
          'the bottom tie was slack at the start (the rope carried none of the weight)': !!(ok && slack0 > 0 && a0.tieBot === 0),
          'the jack let go: it pushed nothing in the read window': !!(ok && st.jackMax === 0),
          'the bottom tie carried the weight in the window (its mean pull within 1% of the weight\'s own m g: nothing else shares the load)': !!(ok && Math.abs(st.sTie / st.sH - mg) <= 0.01 * mg),
          'the weight hung still (slower than the settle limit in the window)': !!(ok && st.fastest <= SETTLE_V),
          'the weight and the rope touched nothing else (the touch watch)': st.touches.length === 0,
          'nothing else holds the weight or the rope (jointsOutside)': jo.length === 0,
          'the rope and both ties held (nothing broke)': breaks.length === 0,
          'the weight went down more than the slack (a stretch to read)': !!(ok && stretch > 0) });
        return { got: ok && stretch > 0 ? stretch : null, unit: 'mm',
          event: 'the jack lowered the weight onto the rope and fell away; the weight hung still from the rope alone, touching nothing, held by nothing else, with the rope and its ties whole: the stretch is how far it went down past the slack',
          happened: c.happened, voidedBy: c.voidedBy,
          readout: { stretch_mm: stretch == null ? null : +(stretch * 1000).toFixed(6), drop_mm: drop == null ? null : +(drop * 1000).toFixed(6), slackAtStart_mm: slack0 == null ? null : +(slack0 * 1000).toFixed(6),
            gaugeAtStart_mm: ok ? +(a0.gauge * 1000).toFixed(6) : null, gaugeStretch_mm: ok ? +((gM - a0.gauge) * 1000).toFixed(6) : null,
            bottomTieInWindow_N: ok ? +(st.sTie / st.sH).toFixed(5) : null, bottomTieAtStart_N: ok ? a0.tieBot : null, topTieAtStart_N: ok ? +a0.tieTop.toFixed(5) : null, jackAtStart_N: ok ? +a0.jack.toFixed(5) : null,
            jackLetGo_s: +st.jackGone.toFixed(4), jackMostInWindow_N: +st.jackMax.toFixed(6), fastestInWindow_mm_s: +(st.fastest * 1000).toFixed(5), ropeFastestInWindow_mm_s: +(st.ropeFastest * 1000).toFixed(5),
            swing_mm: +(st.swing * 1000).toFixed(5), windowSubsteps: st.n, touches: st.touches, jointsOutside: jo, breaks, tieMost_N: { top: +tTop.most.toFixed(3), bottom: +tBot.most.toFixed(3) } } }; } };
  },
};

const RHO = RHO_AIR;
function boxSeen(S, b, v) {   // area of a box (half-sizes b.h) seen from direction v (world), b's rotation in S
  const sp = Math.hypot(v[0], v[1], v[2]); if (sp < 1e-12) return 0; const m = new Float64Array(9); QM(S, b.off + 3, m); const h = b.h;
  let A = 0; for (let k = 0; k < 3; k++) { const ax = [m[3 * k], m[3 * k + 1], m[3 * k + 2]], c = Math.abs(ax[0] * v[0] + ax[1] * v[1] + ax[2] * v[2]) / sp;
    const o = [0, 1, 2].filter(q => q !== k); A += c * 4 * h[o[0]] * h[o[1]]; } return A; }
function QM(q, o, m) { const x = q[o], y = q[o + 1], z = q[o + 2], w = q[o + 3], x2 = x + x, y2 = y + y, z2 = z + z;   // as rigid.mjs rotM (column-major)
  const xx = x * x2, xy = x * y2, xz = x * z2, yy = y * y2, yz = y * z2, zz = z * z2, wx = w * x2, wy = w * y2, wz = w * z2;
  m[0] = 1 - (yy + zz); m[1] = xy + wz; m[2] = xz - wy; m[3] = xy - wz; m[4] = 1 - (xx + zz); m[5] = yz + wx; m[6] = xz + wy; m[7] = yz - wx; m[8] = 1 - (xx + yy); }
/** a tie's limit on any hanging part: a rope (beam, rope row) is knotted (KNOTS x ropeBreakN); a bar is hung by a shackle (pin double shear) */
function tieLimitAny(bm, matName, spec, where, num) {
  if (bm) return tieLimit(bm, spec, where, num);
  if (!spec || spec.tie !== 'shackle') throw new Error(`recipe: test "swing": ${where}.tie: a ${matName} rod is not a rope: hang it by a "shackle" through an eye, with "pin" {mm}`);
  const d = num(spec.pin, 'test.' + where + '.pin'); if (d.unit !== 'mm') throw new Error(`recipe: test "swing": ${where}.pin in mm`);
  return { N: pinShear({ d: d.raw, planes: 2, fu: A36.Fu / 1e6 }), what: `steel shackle, ${d.raw} mm pin (${d.is}), double shear 0.6 fu A (fasteners.mjs pinShear, EC3; A36 fu)` };
}
const swing = {
  hangs: true,   // recipe.mjs builds a beam "along": "y" (and a rope with no pull) under this kind too
  words: 'swing swings pendulum period of a pendulum how long does a swing take one push swing rope swing seat child on a swing pull back and let go release angle crossings timing a swing simple pendulum physical pendulum rod pendulum amplitude decay damping 2 pi root L over g',
  build(ctx) { const { test: t, R, parts, specs, beams, num, g, constraints, SETTLE_V } = ctx;
    const W = 'recipe: test "swing": ';
    const bm = beams && beams[t.rope] ? beams[t.rope] : null, rs = specs[t.rope];
    if (!rs) throw new Error(W + '"rope" names no part');
    if (bm && bm.along !== 'y') throw new Error(W + '"rope" must be a beam built "along": "y" (it hangs down y), or a plain free box (a rod)');
    if (!bm && (rs.kind === 'bench' || rs.shape !== 'box' || !(rs.size[1] > rs.size[0] && rs.size[1] > rs.size[2]))) throw new Error(W + 'a rod (a "rope" that is not a beam) must be a free box, longest along y');
    const top = parts[t.from], fs = specs[t.from]; if (!top || !fs || fs.kind !== 'bench') throw new Error(W + '"from" must be a bench part above the rope (the hook it hangs from)');
    const wt = t.weight ? parts[t.weight] : null, ws = t.weight ? specs[t.weight] : null;
    if (t.weight && (!wt || !ws || ws.kind === 'bench' || ws.beam || ws.shape !== 'box')) throw new Error(W + '"weight" must be a free box that is not a beam');
    if (bm && !wt) throw new Error(W + 'a rope pendulum needs a "weight" (a rope alone is a hanging chain, not this kind\'s pendulum)');
    const ropeBodies = bm ? bm.pieces : [parts[t.rope]], hungList = [...ropeBodies, ...(wt ? [wt] : [])], hung = new Set(hungList), tol = 0.5e-3;
    const at = bm ? bm.at : rs.at, len = bm ? bm.len : rs.size[1], seg = bm ? bm.seg : rs.size[1];
    const cTop = bm ? [at[0], at[1] + len / 2 - seg / 2, at[2]] : [at[0], at[1] + len / 2, at[2]];   // the top tie's point on the rope (a rope: its top piece's centre; a rod: its top face's centre)
    const cBot = bm ? [at[0], at[1] - len / 2 + seg / 2, at[2]] : [at[0], at[1] - len / 2, at[2]];
    const fBot = fs.at[1] - fs.size[1] / 2;
    if ([0, 2].some(k => Math.abs(cTop[k] - fs.at[k]) > fs.size[k] / 2)) throw new Error(W + `the rope is not under "${t.from}" (its hook is on that part's bottom face, straight above the rope)`);
    if (!(fBot - (at[1] + len / 2) >= 1e-3 - 1e-9)) throw new Error(W + `the rope's top must hang at least 1 mm under "${t.from}" (the knot's or shackle's loop)`);
    const hook = [cTop[0], fBot, cTop[2]], loopTop = fBot - cTop[1];
    const limTop = tieLimitAny(bm, rs.material, t.top, 'top', num);
    let limBot = null, loopBot = 0, wTop = 0;
    if (wt) { wTop = ws.at[1] + ws.size[1] / 2;
      if ([0, 2].some(k => Math.abs(ws.at[k] - cBot[k]) > tol)) throw new Error(W + `the weight's centre must be straight under the rope (within ${tol * 1000} mm in x and z): the rope's line goes through the weight`);
      if (!((at[1] - len / 2) - wTop >= 1e-3 - 1e-9)) throw new Error(W + 'the rope\'s bottom must hang at least 1 mm above the weight (the bottom knot\'s loop)');
      limBot = tieLimitAny(bm, rs.material, t.bottom, 'bottom', num); loopBot = cBot[1] - wTop; }
    // THE START POSE: release.angle about z through the hook, toward +x
    const Rl = t.release || {}, ang = num(Rl.angle, 'test.release.angle'); if (ang.unit !== 'deg') throw new Error(W + 'release.angle in deg');
    const th = ang.si; if (!(th > 0 && th <= 60 * Math.PI / 180 + 1e-12)) throw new Error(W + 'release.angle must be above 0 and at most 60 deg (a rope past that goes slack at the ends of the swing; this kind keeps it taut)');
    const c = Math.cos(th), s = Math.sin(th), qr = [0, 0, Math.sin(th / 2), Math.cos(th / 2)];
    const turn = P => { const dx = P[0] - hook[0], dy = P[1] - hook[1]; return [hook[0] + c * dx - s * dy, hook[1] + s * dx + c * dy, P[2]]; };
    const turnDir = d => [c * d[0] - s * d[1], s * d[0] + c * d[1], d[2]];
    const qmul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
    for (const b of hungList) { const p = turn(b.init.slice(0, 3)), q = qmul(qr, b.init.slice(3, 7)); b.init[0] = p[0]; b.init[1] = p[1]; b.init[2] = p[2]; for (let k = 0; k < 4; k++) b.init[3 + k] = q[k]; }
    for (const wd of R.welds) { const ia = hung.has(wd.a), ib = wd.b ? hung.has(wd.b) : false; if (!ia && !ib) continue;
      if (ia !== ib) throw new Error(W + `weld "${wd.name}" joins a hanging body to one that does not hang: nothing but the ties holds the swing`);
      const p = turn(wd.at); wd.at = p; wd.n = turnDir(wd.n); wd.e1 = turnDir(wd.e1); }
    // the turned set must clear every bench part (axis-aligned boxes of the turned bodies' corners vs the bench boxes, 1 mm room)
    const corners = b => { const m = new Float64Array(9); QM(b.init, 3, m); const out = []; for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) { const l = [sx * b.h[0], sy * b.h[1], sz * b.h[2]]; out.push([b.init[0] + m[0] * l[0] + m[3] * l[1] + m[6] * l[2], b.init[1] + m[1] * l[0] + m[4] * l[1] + m[7] * l[2], b.init[2] + m[2] * l[0] + m[5] * l[1] + m[8] * l[2]]); } return out; };
    const swinger = wt || ropeBodies[0], swS = wt ? ws : rs;
    const relName = Rl.from, relS = specs[relName]; if (!relS || relS.kind !== 'bench') throw new Error(W + 'release.from must be a bench part on the +x side (the post the release line is tied to)');
    for (const [nm, sp] of Object.entries(specs)) { if (sp.kind !== 'bench') continue;
      for (const b of hungList) {
        const C = corners(b), lo = [0, 1, 2].map(k => Math.min(...C.map(p => p[k]))), hi = [0, 1, 2].map(k => Math.max(...C.map(p => p[k])));
        if ([0, 1, 2].every(k => lo[k] < sp.at[k] + sp.size[k] / 2 + 1e-3 && hi[k] > sp.at[k] - sp.size[k] / 2 - 1e-3)) throw new Error(W + `turned to ${ang.raw} deg, "${b.name}" comes within 1 mm of bench part "${nm}": give the swing room`); } }
    // THE RELEASE LINE: horizontal from the swinging body's centre to the release post's -x face
    const sc = swinger.init.slice(0, 3), face = relS.at[0] - relS.size[0] / 2;
    if ([1, 2].some(k => Math.abs(sc[k] - relS.at[k]) > relS.size[k] / 2)) throw new Error(W + `the release line runs level from "${swinger.name}"'s centre (y ${(sc[1] * 1000).toFixed(1)} mm, z ${(sc[2] * 1000).toFixed(1)} mm, turned) to the -x face of "${relName}": that face does not reach there`);
    const Cw = corners(swinger), xMax = Math.max(...Cw.map(p => p[0])); if (!(face - xMax >= 5e-3 - 1e-9)) throw new Error(W + `"${relName}"'s -x face must stand at least 5 mm clear of "${swinger.name}" turned to the start (it is ${((face - xMax) * 1000).toFixed(2)} mm)`);
    const relLimit = tieLimitAny(bm, rs.material, Rl, 'release', num), relLoop = face - sc[0];
    const tRel = num(Rl.at, 'test.release.at').si, until = num(t.until, 'test.until').si, nSw = num(t.swings, 'test.swings').si;
    if (!(Number.isInteger(nSw) && nSw >= 2 && nSw <= 20)) throw new Error(W + 'swings {count}: a whole number of full swings to average over, 2 to 20');
    if (!(tRel >= 0.1)) throw new Error(W + 'release.at must be at least 0.1 s: the rope takes up its stretch on the release line first');
    if (!(until > tRel)) throw new Error(W + 'until must be after release.at');
    // THE TIES (each holds the rope END PIECE'S CENTRE, as hang; a rod: its top face's centre)
    const lTop = bm ? [0, 0, 0] : [0, rs.size[1] / 2, 0], PN = ropeBodies[ropeBodies.length - 1], P0 = ropeBodies[0];
    const tTop = tie(R, PN, top, { la: lTop, lb: [hook[0] - fs.at[0], hook[1] - fs.at[1], hook[2] - fs.at[2]], loop: loopTop, limit: limTop.N, name: 'top tie (' + t.top.tie + ')', what: limTop.what });
    const tBot = wt ? tie(R, P0, wt, { la: [0, 0, 0], lb: [0, ws.size[1] / 2, 0], loop: loopBot, limit: limBot.N, name: 'bottom tie (' + t.bottom.tie + ')', what: limBot.what }) : null;
    const tRelTie = tie(R, swinger, parts[relName], { la: [0, 0, 0], lb: [face - relS.at[0], sc[1] - relS.at[1], sc[2] - relS.at[2]], loop: relLoop, limit: relLimit.N, name: 'release line (' + Rl.tie + ')', what: relLimit.what });
    // THE AIR: drag on every hanging body (see the header)
    const ropeD = bm && bm.numbers.kind === 'rope' ? bm.numbers.ropeD : null, ext = new Map(hungList.map(b => [b, new Float64Array(3)]));
    for (const b of hungList) b.ext = ext.get(b);
    let dragW = 0, dragMost = 0;
    // THE STEADYING HAND (FUDGE, before the cut ONLY): while the line holds it, every hanging body's motion is damped, F = -m v / 0.05 s
    // (a real hemp rope's own internal friction kills its wobble in moments; the limp rope's ball joints have none, and the first run's
    // rope still rang at 157 mm/s after 0.5 s). It pushes only against motion (nothing at rest: it cannot HOLD anything), takes energy
    // out only, and is OFF from the cut on: the swing, its period and its decay never feel it. Named in constraints and machine.forces.
    const TAU_HOLD = 0.05;
    const airOn = (R2, tt) => { const S = R2.world.state, V = V3(), m = new Float64Array(9); dragW = 0; const held = tt < tRel - 1e-12;
      for (const b of hungList) { b.velocity(V); const sp = Math.hypot(V[0], V[1], V[2]), F = ext.get(b); if (sp < 1e-12) { F[0] = F[1] = F[2] = 0; continue; }
        if (held) { const k2 = b.mass / TAU_HOLD; F[0] = -k2 * V[0]; F[1] = -k2 * V[1]; F[2] = -k2 * V[2]; dragW -= k2 * sp * sp; continue; }
        let A, Cd; if (ropeD && b !== wt) { QM(S, b.off + 3, m); const ca = Math.abs(m[3] * V[0] + m[4] * V[1] + m[5] * V[2]) / sp; A = ropeD * seg * Math.sqrt(Math.max(0, 1 - ca * ca)); Cd = CD.cylinder; }
        else { A = boxSeen(S, b, V); Cd = CD.cube; }
        const f = 0.5 * RHO * Cd * A * sp; F[0] = -f * V[0]; F[1] = -f * V[1]; F[2] = -f * V[2]; dragMost = Math.max(dragMost, f * sp); dragW -= f * sp * sp; } };
    // the meter: everything read off the bodies, every substep
    const P = V3(), Vv = V3(), x0 = hook[0];
    const st = { rel: null, cut: -1, cross: [], amp: [], curMax: 0, lastU: null, lastT: -1, minTop: Infinity, minBot: Infinity, touches: [], plane: 0, fastestAtRel: 0, done: false, relMost: 0, preFast: Infinity };
    const angOf = () => { const p = swinger.position(P); return Math.atan2(p[0] - x0, hook[1] - p[1]); };
    const comLen = () => { let M = 0, x = 0, y = 0; for (const b of hungList) { const p = b.position(P); M += b.mass; x += b.mass * p[0]; y += b.mass * p[1]; } return Math.hypot(x / M - hook[0], y / M - hook[1]); };
    R.joint({ kind: 'meter', name: 'swing meter (the release, the crossings, the air)', a: swinger, b: swinger, stateInit: [],
      begin(R2, h, tt) { if (tt >= tRel - 1e-12 && st.cut < 0) { const S = R2.world.state; S[tRelTie.off] = 1; S[tRelTie.off + 1] = tt; st.cut = tt; } },   // the cut: the line stops pulling (it never pushed)
      solve() {},
      end(R2, h, tt) { airOn(R2, tt); st.lastT = tt; if (tt < tRel - 1e-12) { st.relMost = Math.max(st.relMost, tRelTie.force); let f = 0; for (const b of hungList) { b.velocity(Vv); f = Math.max(f, Math.hypot(Vv[0], Vv[1], Vv[2])); } st.preFast = f; return; }
        const p = swinger.position(P);
        if (!st.rel) { const f = st.preFast;   // the substep before the cut: still on the line
          st.rel = { t: tt, angle: angOf(), len: comLen(), z: p[2], relLine: st.relMost, fastest: f, pose: Object.fromEntries(hungList.map(b => [b.name, Array.from(b.position()).map(v => +(v * 1000).toFixed(3))])) }; }
        if (st.done) return;
        st.minTop = Math.min(st.minTop, tTop.force); if (tBot) st.minBot = Math.min(st.minBot, tBot.force);
        st.plane = Math.max(st.plane, Math.abs(p[2] - st.rel.z)); const a = Math.abs(angOf()); if (a > st.curMax) st.curMax = a;
        const u = p[0] - x0;
        if (st.lastU != null && ((st.lastU > 0 && u <= 0) || (st.lastU < 0 && u >= 0))) { st.amp.push(st.curMax); st.curMax = 0;
          if (st.lastU > 0) { const tc = tt - h * (u / (u - st.lastU)); st.cross.push(tc); if (st.cross.length >= nSw + 1) st.done = true; } }
        st.lastU = u;
        for (let i = 0; i < R2.nc; i++) { const c2 = R2.contacts[i]; if (!(c2.ln > 0)) continue; const A = hung.has(c2.a), B = c2.b ? hung.has(c2.b) : false;
          if (A !== B) { const o2 = A ? c2.b : c2.a, nm = (A ? c2.a.name : c2.b.name) + ' touches ' + (o2 ? o2.name : 'the ground'); if (!st.touches.includes(nm)) st.touches.push(nm); } } } });
    constraints.push({ kind: 'swing (a pendulum: a rope or rod hung from a bench by a tie, a weight tied under it; the plumb parts turned about the hook to the release angle, held there by a level release line to a bench post, the line cut at release; still air drags every hanging body)',
      rope: t.rope, rod: !bm, limp: !!(bm && bm.limp), from: t.from, weight: t.weight || null, release: { angle_deg: ang.raw, angleIs: ang.is, from: relName, at_s: tRel, line: { loop_mm: +(relLoop * 1000).toFixed(3), limit_N: +relLimit.N.toFixed(1), limit: relLimit.what } },
      hook_mm: hook.map(v => +(v * 1000).toFixed(3)), swings: nSw,
      ties: [{ name: tTop.name, loop_mm: +(loopTop * 1000).toFixed(3), limit_N: +limTop.N.toFixed(1), limit: limTop.what, only: 'tension (it never pushes; sideways it swings)' },
        ...(tBot ? [{ name: tBot.name, loop_mm: +(loopBot * 1000).toFixed(3), limit_N: +limBot.N.toFixed(1), limit: limBot.what, only: 'tension' }] : [])],
      air: { rho_kg_m3: RHO, Cd: { box: CD.cube, ropePiece: ropeD ? CD.cylinder : null }, labels: 'wind.mjs RHO_AIR (dry air 20 C), CD.cube (Wikipedia table; Engineering ToolBox 0.8), CD.cylinder (RECALLED); FUDGE: one force at each body\'s centre' },
      steadying: { before_s: tRel, F: '-m v / 0.05 s on every hanging body, ONLY while the release line holds (FUDGE: a real rope\'s internal friction; off from the cut, so the swing never feels it; zero at rest, so it holds nothing)' } });
    const ties = new Set([tTop, tRelTie, ...(tBot ? [tBot] : [])]);
    return { t0: tRel, until, machine: { forces: hungList }, tail: 0,
      work(h) { return dragW * h; },   // the air's drag x the bodies' speed (taken OUT, negative)
      frame() { return st.done ? 'done' : null; },
      read() { const n = st.cross.length - 1, ok = !!st.rel && n >= nSw, per = ok ? (st.cross[nSw] - st.cross[0]) / nSw : null;
        const periods = st.cross.slice(1).map((v, i) => +(v - st.cross[i]).toFixed(6)), amps = st.amp.map(v => +(v * 180 / Math.PI).toFixed(4));
        const first = amps.length ? amps[0] : null, last = amps.length ? amps[amps.length - 1] : null, halfSw = amps.length;
        const decay = amps.length >= 3 ? (amps[0] - amps[amps.length - 1]) / ((amps.length - 1) / 2) : null;
        const jo = jointsOutside(R, hung, { own: ties }), breaks = [...(bm ? bm.welds.filter(q => q.broken).map(q => q.name) : []), ...[tTop, tBot].filter(q => q && q.broken).map(q => q.name)];
        const cutOk = st.cut >= 0 && Math.abs(st.cut - tRel) < 1e-6 + 1 / 1000, relHeld = st.relMost > 0;
        const c2 = clauses({
          'the release line held the swing at its start angle (it carried a pull before the release)': relHeld,
          'the release line was cut at release.at (no push: it only ever pulled)': cutOk,
          'everything hanging was still at the release (slower than the settle limit)': !!(st.rel && st.rel.fastest <= SETTLE_V),
          [`it swung ${nSw} full swings (${nSw + 1} crossings of the plumb line, the same way) before the run ended`]: ok,
          'the rope stayed taut every substep of the swings (its top tie always pulled)': !!(st.rel && st.minTop > 0),
          ...(tBot ? { 'the weight stayed hung every substep (its tie always pulled)': !!(st.rel && st.minBot > 0) } : {}),
          'it lost swing to the air and the joints, never gained (the last half swing no bigger than the first)': !!(first != null && last <= first + 1e-9),
          'it kept swinging (the last counted half swing at least half the first: not stopped dead)': !!(first != null && last >= 0.5 * first),
          'what hangs touched nothing else (the touch watch)': st.touches.length === 0,
          'nothing else holds what hangs (jointsOutside)': jo.length === 0,
          'the rope and its ties held (nothing broke)': breaks.length === 0 });
        return { got: ok && per > 0 ? per : null, unit: 's',
          event: `released from rest at the start angle (the release line cut, no push), it swung ${nSw} full swings on the rope alone in still air, touching nothing, held by nothing else, the rope taut and whole: the period is the time between same-way crossings of the plumb line under the hook, averaged`,
          happened: c2.happened, voidedBy: c2.voidedBy,
          readout: { period_s: per == null ? null : +per.toFixed(6), periods_s: periods, crossings_s: st.cross.map(v => +v.toFixed(6)),
            releaseAngle_deg: st.rel ? +(st.rel.angle * 180 / Math.PI).toFixed(4) : null, releaseAngleDeclared_deg: ang.raw, pendulumLengthAtRelease_mm: st.rel ? +(st.rel.len * 1000).toFixed(3) : null,
            halfSwingAmplitudes_deg: amps, decayPerSwing_deg: decay == null ? null : +decay.toFixed(5), decayPerSwing_share: decay == null || !first ? null : +(decay / first).toFixed(6),
            releaseLineBefore_N: +st.relMost.toFixed(4), cutAt_s: +st.cut.toFixed(6), fastestAtRelease_mm_s: st.rel ? +(st.rel.fastest * 1000).toFixed(5) : null,
            topTieLeast_N: st.rel ? +st.minTop.toFixed(4) : null, bottomTieLeast_N: tBot && st.rel ? +st.minBot.toFixed(4) : null, outOfPlane_mm: +(st.plane * 1000).toFixed(5),
            airDragMost_W: +dragMost.toFixed(6), startPose_mm: st.rel ? st.rel.pose : null, touches: st.touches, jointsOutside: jo, breaks,
            tieMost_N: { top: +tTop.most.toFixed(3), bottom: tBot ? +tBot.most.toFixed(3) : null, releaseLine: +tRelTie.most.toFixed(3) } } }; } };
  },
};

export const KINDS = { hang, swing };
