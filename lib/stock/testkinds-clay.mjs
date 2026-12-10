

import * as RECIPE from './recipe.mjs';
import { num, SINK_OK_MM } from './recipe.mjs';
import { MATERIALS } from './materials.mjs';
import { mpm, CLAY, clayMath } from './mpm.mjs';

const TOL_CAP = typeof RECIPE.TOL_CAP === 'number' ? RECIPE.TOL_CAP : 0.05;
const needTol = (t, where) => { if (!(t > 0)) throw new Error(`test: ${where} must be a share above 0`); if (t > TOL_CAP + 1e-12) throw new Error(`test: ${where} ${t} is over the cap ${TOL_CAP} (recipe.mjs TOL_CAP)`); return t; };
const get = (o, path) => path.split('.').reduce((q, k) => (q == null ? undefined : q[k]), o);

/** the clay part of a recipe: a playdough-form material with a "clay" block naming its CLAY row and its grid */
export function clayPart(rc, name) {
  const p = (rc.parts || []).find(q => q.name === name); if (!p) throw new Error(`test: no part "${name}"`);
  const M = MATERIALS[p.material]; if (!M || M.form !== 'playdough') throw new Error(`test: "${name}" must be a playdough-form material (materials.mjs), e.g. "modelling clay"`);
  if (!p.clay) throw new Error(`test: "${name}" needs a "clay" block: { "row": one of ${Object.keys(CLAY).join(' / ')}, "grid": {mm, is}, "slab": true|false }`);
  const row = CLAY[p.clay.row]; if (!row) throw new Error(`test: "${name}" clay row "${p.clay.row}" is not in mpm.mjs CLAY (${Object.keys(CLAY).join(', ')})`);
  if (Math.abs(row.density - M.density) > 1e-9) throw new Error(`test: "${name}": the clay row's density ${row.density} is not the material's ${M.density}`);
  const dx = num(p.clay.grid, name + '.clay.grid').si, size = num(p.size, name + '.size').si, at = num(p.at, name + '.at').si;
  return { p, M, row, dx, size, at, slab: p.clay.slab === true };
}
/** the floor under the clay: the recipe's world.floor, and HOW the clay meets it (the test says, with why): 'slip' | 'stick' */
function floorOf(rc, T) { if (!rc.world || !rc.world.floor) throw new Error('test: world.floor (where the board the clay sits on is)'); const y = num(rc.world.floor, 'world.floor').si;
  const mode = T.floor && T.floor.grip; if (mode !== 'slip' && mode !== 'stick') throw new Error('test: "floor": { "grip": "slip" | "stick", "why": "..." }: how the clay meets the board (no sticky frame unless the recipe asks, with why)');
  if (!T.floor.why) throw new Error('test: floor.why: say why the clay slips or sticks on its board'); return { y, mode }; }
function stepOf(rc, o, sim) { const W0 = rc.world || {}, ownSub = num(W0.substepHz, 'world.substepHz').si, minSub = num(W0.minSubstepHz, 'world.minSubstepHz').si, sub = o.substepHz ?? ownSub;
  if (sub < minSub - 1e-9 && !o.allowBelowMin) throw new Error(`test: substep ${sub} Hz is below the recipe's declared minimum ${minSub} Hz`);
  const cfl = sim.safeDt(); return { dt: Math.min(cfl, 1 / sub), cfl, sub, minSub, belowMin: sub < minSub - 1e-9, hz: o.hz ?? 60 }; }
/** the ledger: the clay's energy now vs at the start plus the tools' work. Free energy (a gain the tools did not pay for) fails the audit. */
function ledger(sim, e0) { const e = sim.energy(), tot = q => q.kinetic + q.elastic + q.gravity + q.plastic + (q.fracture || 0) + (q.contact || 0), gain = tot(e) - tot(e0) - e.toolWork;
  return { start_J: +tot(e0).toFixed(6), now_J: +tot(e).toFixed(6), plastic_J: +e.plastic.toFixed(6), fracture_J: +(e.fracture || 0).toFixed(6), contact_J: +(e.contact || 0).toFixed(6), toolWork_J: +e.toolWork.toFixed(6), unpaid_J: +gain.toFixed(6), clean: gain <= 1e-4 + 0.05 * Math.abs(e.toolWork) + 0.05 * Math.abs(e0.kinetic) }; }
/** the audit for a clay run: no point left the grid, no point under the floor deeper than SINK_OK_MM, the energy ledger, the tools declared */
// a clay point may sit up to SINK_OK_MM + a quarter grid cell under the board (the points are a quarter cell from their own edge); deeper = through
function auditOf(sim, e0, fy, tools) { const b = sim.bounds(), sink = Math.max(0, (fy - b[1]) * 1000), lost = !(isFinite(b[0]) && isFinite(b[4])), L = ledger(sim, e0), why = [];
  if (lost) why.push('clay points left the grid'); if (sink > SINK_OK_MM + sim.dx * 250) why.push('clay went through the floor (' + sink.toFixed(3) + ' mm)'); if (!L.clean) why.push('free energy: ' + L.unpaid_J + ' J unpaid');
  return { clean: why.length === 0, notClean: why, energy: L, sink_mm: +sink.toFixed(4), tools: tools.map(t => ({ name: t.name, shape: t.shape, grip: t.grip, mostForce_N: +t.mostForce.toFixed(4) })),
    says: 'the clay is MPM points (stock/mpm.mjs); the only things that push it are the floor and the declared tools; nothing moves a point by hand' }; }
function judge(K, rc, reads, ctx) {
  const ans = rc.answer; if (!K.eventReads.includes(ans.read)) throw new Error(`test ${rc.test.kind}: answer.read "${ans.read}" is not an event read of this kind (${K.eventReads.join(', ')})`);
  const k = num(ans.key, 'answer.key'), key = k.unit === 'mm' ? k.raw : k.unit === 'kPa' ? k.raw : k.si, tol = needTol(num(ans.tolerance, 'answer.tolerance').si, 'answer.tolerance'), got = get(reads, ans.read);
  let zeroScale = null; if (key === 0) { const zk = K.zeroKey && K.zeroKey[ans.read]; if (!zk) throw new Error(`test ${rc.test.kind}: a key of 0 for "${ans.read}" has nothing to be a share of (zero keys: ${Object.keys(K.zeroKey || {}).join(', ') || 'none'})`); zeroScale = zk.scale(ctx); }
  const err = got == null ? null : zeroScale != null ? got / zeroScale : (got - key) / key;
  const checks = (ans.checks || []).map((c, i) => { const v = get(reads, c.read), w2 = 'answer.checks[' + i + ']', val = q => { const n = num(q, w2); return (n.unit === 'mm' || n.unit === 'kPa') ? n.raw : n.si; };
    if (c.key) { const kv = val(c.key), tl = needTol(num(c.tolerance, w2 + '.tolerance').si, w2 + '.tolerance'); return { read: c.read, got: v, key: kv, error: v == null ? null : +(((v - kv) / kv) * 100).toFixed(3) + '%', pass: v != null && Math.abs((v - kv) / kv) <= tl }; }
    const lo = c.atLeast ? val(c.atLeast) : -Infinity, hi = c.atMost ? val(c.atMost) : Infinity; if (!c.atLeast && !c.atMost) throw new Error(`${w2}: key + tolerance, or atLeast / atMost`);
    return { read: c.read, got: v, ...(c.atLeast ? { atLeast: lo } : {}), ...(c.atMost ? { atMost: hi } : {}), why: c.why || '', pass: v != null && v >= lo && v <= hi }; });
  const ev = reads.events || {}, evAll = Object.values(ev).every(Boolean), audit = ctx.audit;
  const voidedBy = Object.entries(ev).filter(([, ok]) => !ok).map(([n]) => n);
  const failedBy = [...voidedBy.map(v => 'event: ' + v), ...(got == null ? ['no reading'] : Math.abs(err) <= tol ? [] : ['off the key: ' + (err * 100).toFixed(3) + '% > ' + (tol * 100).toFixed(1) + '%']), ...checks.filter(c => !c.pass).map(c => 'check ' + c.read), ...audit.notClean.map(n => 'audit: ' + n)];
  return { name: rc.name, kind: rc.test.kind, hz: ctx.st.hz, substeps: Math.max(1, Math.ceil(1 / ctx.st.hz / ctx.st.dt - 1e-9)), substepHz: ctx.st.sub, minSubstepHz: ctx.st.minSub, belowMinStep: ctx.st.belowMin,
    mpmStep_s: ctx.st.dt, cflStep_s: ctx.st.cfl, grid_mm: ctx.sim.dx * 1000, points: ctx.sim.N,
    read: ans.read, got, key, error: err == null ? null : +(err * 100).toFixed(3) + '%', events: ev, checks, reads,
    keyIndependent: ans.independent === true, keyNote: ans.independent === true ? 'the key is independent of the model' : 'NOT independent: ' + (ans.notIndependent || '(not said)'),
    zeroKey: zeroScale != null ? { scale: zeroScale, of: K.zeroKey[ans.read].says, bound: +(tol * zeroScale).toFixed(4) } : undefined,
    untested: rc.untested || [], tolerance: tol, tolCap: TOL_CAP, deepestSink_mm: audit.sink_mm ?? 0, voidedBy, failedBy,
    pass: got != null && evAll && Math.abs(err) <= tol && checks.every(c => c.pass) && audit.clean, audit };
}

// ------------------------------------------------------------------------------------------------ PRESS and CRACK (a platen squash)
// "test": { "kind": "clay-press" | "clay-crack", "part": clay name, "floor": { "grip", "why" }, "platen": { "speed": {mm/s}, "to": {mm} (the
//   gap to stop at: the clay's height then), "hold": {s}, "lift": {mm}, "grip": "slip" | "stick" }, "until": {s} }
// The platen is a hard flat plate wider than the clay, its face on the clay's top at step 0, driven down at the speed (a testing machine's
// crosshead), held, lifted. The clay part is a box; "slab": true makes it a slab one grid cell thick that cannot move along z (plane strain).
function runPlaten(K, rc, o) {
  const T = rc.test, c = clayPart(rc, T.part), fl = floorOf(rc, T), P = T.platen || {}; if (!c.slab) throw new Error('test: clay-press / clay-crack run a slab ("slab": true): plane strain, the hand formula it is keyed on');
  const speed = num(P.speed, 'test.platen.speed').si, to = num(P.to, 'test.platen.to').si, hold = num(P.hold, 'test.platen.hold').si, lift = num(P.lift, 'test.platen.lift').si, liftSpeed = P.liftSpeed ? num(P.liftSpeed, 'test.platen.liftSpeed').si : null, until = num(T.until, 'test.until').si;
  const dx = c.dx, [w, h] = c.size, x0 = c.at[0] - w / 2, y0 = c.at[1] - h / 2; if (Math.abs(y0 - fl.y) > 1e-6) throw new Error(`test: the clay must sit on the floor (its bottom ${(y0 * 1000).toFixed(3)} mm, the floor ${(fl.y * 1000).toFixed(3)} mm)`);
  if (!(to > 0 && to < h)) throw new Error('test: platen.to is the gap to squash to: above 0, below the clay\'s height');
  const spread = w * h / to - w + 6 * dx, drop = 3.37 * dx, B = [x0 - spread, fl.y - 2 * dx - drop, -2 * dx, x0 + w + spread, fl.y + h + lift + 6 * dx, 2 * dx];
  const sim = mpm({ box: B, dx, clay: c.p.clay.row, floor: fl.mode, sides: 'slip', thin: 'z', skin: dx });
  if (Math.abs(sim.floorY + drop - fl.y) > 1e-9) throw new Error('mpm grid: the floor is off its own place');
  // The board is a hard plate like the platen (the same contact on both faces of the slab), its top at the floor; the grid's own floor sits
  // 3.37 cells lower, out of the clay's reach (off the node rows: a face on a node row holds that row in full).
  const board = sim.tool({ name: 'board', shape: 'box', size: [w + 2 * spread, 0.02, 0.02], at: [c.at[0], fl.y - 0.01, 0], v: [0, 0, 0], grip: fl.mode === 'stick' ? 'stick' : 'slip' });
  sim.fill([x0, fl.y, -dx / 2, x0 + w, fl.y + h, dx / 2]);
  // h0 from the clay's own points (round 3, Dec 3): fill puts points on a half-cell lattice dx/4 in from the box edge and keeps adding rows
  // while under the top, so a 16 mm slab at dx 1.25 is 16.25 mm of clay. The platen starts on THAT top, and every height share is of it.
  // A size off the lattice is said out loud (reads.press.sizeNote), not silently grown.
  const hc = () => { const b = sim.bounds(); return b[4] - b[1] + dx / 2; }, hc0 = hc();
  const sizeNote = Math.abs(hc0 - h) > 1e-9 ? `the recipe says ${(h * 1000).toFixed(3)} mm tall; on the dx ${(dx * 1000).toFixed(3)} mm lattice the clay is ${(hc0 * 1000).toFixed(4)} mm (heights and shares are of the clay)` : null;
  if (sizeNote) console.warn('clay-press: ' + sizeNote);
  if (!(to < hc0)) throw new Error('test: platen.to must be below the clay\'s own height');
  const V = sim.N * (dx / 2) ** 3;   // the slab's volume: V / gap is its width x its thickness, the area the platen presses
  const plate = sim.tool({ name: 'platen', shape: 'box', size: [w + 2 * spread, 0.02, 0.02], at: [c.at[0], fl.y + hc0 + 0.01, 0], v: [0, -speed, 0], grip: P.grip || 'slip' });
  const st = stepOf(rc, o, sim), e0 = sim.energy();
  // The flow section: the narrowest width of the slab (rows one cell tall, + dx/2, the width a row of points stands for) x its thickness (dx).
  // A slab squashed between two slick faces can flow with one face sliding and the other still (a trapezoid): a rigid-plastic squash has no
  // one velocity field (Hill 1950, RECALLED), and the MPM picks one. The push F crosses every row; the clay flows (at 2k) where it is narrowest,
  // so F / that section is its flow pressure. F * gap / V (the mean section) is read too: it is low by the trapezoid's spread (CLAY-A.md).
  const section = () => { const x = sim.x, b = sim.bounds(), rows = Math.max(1, Math.round((b[4] - b[1]) / dx)), lo = new Float64Array(rows).fill(Infinity), hi = new Float64Array(rows).fill(-Infinity);
    for (let p = 0; p < sim.N; p++) { const r = Math.min(rows - 1, Math.floor((x[3 * p + 1] - b[1]) / dx)); if (x[3 * p] < lo[r]) lo[r] = x[3 * p]; if (x[3 * p] > hi[r]) hi[r] = x[3 * p]; }
    let w = Infinity; for (let r = 0; r < rows; r++) if (hi[r] > lo[r]) w = Math.min(w, hi[r] - lo[r] + dx / 2); return w * dx; };
  // The shape (round 2, A1): each row's width (one cell tall) at the end of the hold, against the rectangle the slick squash should be
  // (V / the clay's own height then / thickness: round 3, not the platen gap). Read; the hardening recipe keys it atMost 0.05 (CLAY-A.md).
  const rowsNow = () => { const x = sim.x, b = sim.bounds(), R = Math.max(1, Math.round((b[4] - b[1]) / dx)), lo = new Float64Array(R).fill(Infinity), hi = new Float64Array(R).fill(-Infinity);
    for (let p = 0; p < sim.N; p++) { const r = Math.min(R - 1, Math.floor((x[3 * p + 1] - b[1]) / dx)); if (x[3 * p] < lo[r]) lo[r] = x[3 * p]; if (x[3 * p] > hi[r]) hi[r] = x[3 * p]; }
    const ws = []; for (let r = 0; r < R; r++) if (hi[r] > lo[r]) ws.push(hi[r] - lo[r] + dx / 2); const rect = V / hc() / dx;
    const inner = ws.slice(1, -1);   /* round 5: rows not against a face (the face rows are where the contact stops points: Hard Poke fool 1) */
    return { rows_mm: ws.map(q => +(q * 1000).toFixed(2)), rectangle_mm: +(rect * 1000).toFixed(3), spread_share: +Math.max(...ws.map(q => Math.abs(q / rect - 1))).toFixed(4),
      innerSpread_share: inner.length ? +Math.max(...inner.map(q => Math.abs(q / rect - 1))).toFixed(4) : null }; };
  let shapeAt = null;
  let phase = 'push', tHold = 0, pAcc = 0, pPts = 0, pMean = 0, pN = 0, fvWork = 0, hPushed = null, crackAt = null, pushedOK = false, gapEnd = null;
  const nSteps = Math.ceil(until / st.dt);
  for (let i = 0; i < nSteps; i++) {
    const vNow = [plate.v[0], plate.v[1], plate.v[2], board.v[0], board.v[1], board.v[2]]; sim.step(st.dt); const gap = plate.c[1] - 0.01 - fl.y;
    fvWork += -(plate.force[0] * vNow[0] + plate.force[1] * vNow[1] + plate.force[2] * vNow[2] + board.force[0] * vNow[3] + board.force[1] * vNow[4] + board.force[2] * vNow[5]) * st.dt;   /* fool 2: force x the tool's speed, summed here, vs the tools' booked work */
    if (!crackAt && sim.cracks().count) crackAt = { gap, share: gap / hc0, t: sim.t };   // (cracks() is cheap until something cracks)
    if (o.trace && i % 500 === 0) o.trace({ t: sim.t, gap, p: plate.force[1] * gap / V, phase, cracks: sim.cracks().count, sim, V });
    if (phase === 'push') { if (gap <= h - (h - to) / 2) {   /* the read window, gap 14 -> 12 for a 16 -> 12 recipe: in recipe gaps, as the hand keys are averaged */ const sec = section(); pAcc += plate.force[1] / sec; pPts += plate.forcePoints[1] / sec; pMean += plate.force[1] * gap / V; pN++; }   // the platen's push over the slab's flow section
      if (gap <= to) { plate.v.fill(0); phase = 'hold'; tHold = sim.t; pushedOK = true; gapEnd = gap; } }
    else if (phase === 'hold') { if (sim.t - tHold >= hold) { hPushed = hc(); shapeAt = rowsNow(); plate.v[1] = liftSpeed ?? speed; phase = 'lift'; } }
    else if (phase === 'lift') { if (gap >= to + lift) { plate.away(); phase = 'rest'; tHold = sim.t; } }
    else if (phase === 'rest' && sim.t - tHold >= hold) break; }
  const hAfter = hc(), cr = sim.cracks(), aud = auditOf(sim, e0, fl.y, [plate, board]), squash = hc0 - (hPushed ?? hc0);
  const reads = { press: { p_kPa: pN ? +(pAcc / pN / 1000).toFixed(4) : null, pPoints_kPa: pN ? +(pPts / pN / 1000).toFixed(4) : null, pMeanSection_kPa: pN ? +(pMean / pN / 1000).toFixed(4) : null, twoK_kPa: +(2 * sim.law.flowStress / Math.sqrt(3) / 1000).toFixed(4), height0_mm: +(hc0 * 1000).toFixed(3), heightPushed_mm: hPushed ? +(hPushed * 1000).toFixed(3) : null,
      heightAfter_mm: +(hAfter * 1000).toFixed(3), recovery_mm: hPushed ? +((hAfter - hPushed) * 1000).toFixed(4) : null, kept_share: hPushed && squash > 0 ? +((hc0 - hAfter) / squash).toFixed(4) : null, mostForce_N: +plate.mostForce.toFixed(4), plastic_J: +sim.energy().plastic.toFixed(6), ...(sizeNote ? { sizeNote } : {}) },
    shape: shapeAt || { rows_mm: null, rectangle_mm: null, spread_share: null, innerSpread_share: null },
    crack: { height_share: crackAt ? +crackAt.share.toFixed(5) : null, at_gap_mm: crackAt ? +(crackAt.gap * 1000).toFixed(3) : null, share: +cr.share.toFixed(5), count: cr.count, first_s: cr.first_s, where_mm: cr.firstAt ? cr.firstAt.map(q => +(q * 1000).toFixed(2)) : null, along_mm: +(cr.along_m * 1000).toFixed(2), firstStrain: cr.firstStrain },
    contact: { on: sim.pointContact, deepestPlaten_dx: +(plate.deepest / dx).toFixed(4), deepestBoard_dx: +(board.deepest / dx).toFixed(4), maxAlong_mps: sim.contactMaxAlong, dissipated_J: +(sim.energy().contact || 0).toFixed(6),
      forceTimesSpeed_J: +fvWork.toFixed(6), toolWork_J: +(plate.workOnClay + board.workOnClay).toFixed(6) },
    law: { row: c.p.clay.row, flowStress_kPa: sim.law.flowStress / 1000, E_MPa: sim.law.E / 1e6, nu: sim.law.nu, crackStrain: sim.law.crackStrain } };
  const flowed = reads.press.plastic_J > 0, lifted = phase === 'rest';
  reads.events = K.events(reads, { pushedOK, flowed, lifted, crackAt, keyRead: rc.answer && rc.answer.read });
  return judge(K, rc, reads, { sim, st, audit: aud });
}
const clayPress = { words: 'press squash flatten clay platen squeeze modelling clay plasticine flow stress keeps the shape',
  eventReads: ['press.p_kPa', 'press.kept_share'],
  events: (r, s) => ({ 'the platen squashed the clay to its gap': s.pushedOK, 'the clay flowed (plastic work done)': s.flowed, 'the platen lifted off and the clay was left alone': s.lifted }), run: (rc, o) => runPlaten(clayPress, rc, o) };
const clayCrack = { words: 'crack cracks split cold clay squash too far edge crack strain to crack modelling clay plasticine',
  eventReads: ['crack.height_share', 'crack.share'],
  zeroKey: { 'crack.share': { scale: () => 1, says: 'all of the clay (the cracked share of its points)' } },
  events: (r, s) => ({ 'the platen squashed the clay to its gap': s.pushedOK, 'the clay flowed (plastic work done)': s.flowed,
    ...(s.keyRead === 'crack.height_share' ? { 'a crack began (a point passed its strain to crack)': r.crack.count > 0 } : {}) }), run: (rc, o) => runPlaten(clayCrack, rc, o) };

// ------------------------------------------------------------------------------------------------ DROP (the squash on landing)
// "test": { "kind": "clay-drop", "part": ball name, "floor": { "grip", "why" }, "until": {s} }. The part is a "ball" (size its diameter three
// times), its bottom h0 above the floor at step 0, starting still. The fall in air is not stepped: it lands at v = sqrt(2 g h0) (no air drag,
// as the rigid drop kind; the drag on a 50 mm clay ball over 1 m is under 1%: said in untested). Only a quarter of the ball is stepped (two
// mirror planes through its centre: it lands straight, so its two halves do the same): the reads are for the whole ball.
const clayDrop = { words: 'drop clay ball squash flat spot thud no bounce modelling clay plasticine dropped',
  eventReads: ['bounce.rise_mm', 'squash.flat_mm', 'squash.plastic_share'],
  zeroKey: { 'bounce.rise_mm': { scale: c => c.h0 * 1000, says: 'the drop height (rise / h0)' } },
  run(rc, o) { const T = rc.test, c = clayPart(rc, T.part), fl = floorOf(rc, T); if (c.p.shape !== 'ball' || !(c.size[0] === c.size[1] && c.size[1] === c.size[2])) throw new Error('test clay-drop: the part is a "ball", size its diameter three times');
    if (c.slab) throw new Error('test clay-drop: a ball is not a slab'); const g = rc.world.gravity ? num(rc.world.gravity, 'world.gravity').si : 9.81, until = num(T.until, 'test.until').si;
    const dx = c.dx, R = c.size[0] / 2, h0 = c.at[1] - R - fl.y; if (!(h0 > 0)) throw new Error('test clay-drop: the ball must start above the floor');
    const reach = 2.2 * R, B = [c.at[0] - 2 * dx, fl.y - 2 * dx, c.at[2] - 2 * dx, c.at[0] + reach, fl.y + 2 * R + 6 * dx, c.at[2] + reach];
    const sim = mpm({ box: B, dx, clay: c.p.clay.row, floor: fl.mode, sides: 'slip', mirror: ['x', 'z'], gravity: -g, skin: dx });
    const cc = [c.at[0], fl.y + R + 0.25 * dx, c.at[2]];   // just above the floor: the fall itself is the formula's
    sim.fillBall(cc, R, (x, y, z) => x >= cc[0] && z >= cc[2]); const v0 = -Math.sqrt(2 * g * h0); for (let p = 0; p < sim.N; p++) sim.v[3 * p + 1] = v0;
    const m = 4 * sim.N * sim.pointMass, st = stepOf(rc, o, sim), e0 = sim.energy(), b0 = sim.bounds(), hb0 = b0[4] - b0[1] + dx / 2;
    const com = () => { let s = 0; for (let p = 0; p < sim.N; p++) s += sim.x[3 * p + 1]; return s / sim.N; };
    let low = Infinity, rise = 0, lift = 0, still = 0, landed = false, t0 = null, peakKE = 0; const n = Math.ceil(until / st.dt);
    for (let i = 0; i < n; i++) { sim.step(st.dt); const y = com(); if (y < low) low = y; else rise = Math.max(rise, y - low); if (landed) lift = Math.max(lift, sim.bounds()[1] - fl.y);   // its bottom off the floor: the bounce
      let vy = 0; for (let p = 0; p < sim.N; p++) vy += sim.v[3 * p + 1]; vy /= sim.N; if (!landed && vy > 0.5 * v0) { landed = true; t0 = sim.t; }   // its fall was stopped: half its speed gone
      if (landed && i % 20 === 0) { let k2 = 0; for (let p = 0; p < 3 * sim.N; p++) k2 += sim.v[p] ** 2; const KE = 0.5 * sim.pointMass * 4 * k2; still = KE < 0.005 * 0.5 * m * v0 * v0 ? still + 20 * st.dt : 0; if (still >= 0.005) break; } }
    const e = sim.energy(), b = sim.bounds(), hb = b[4] - b[1] + dx / 2, W = m * g * h0, aud = auditOf(sim, e0, fl.y, []);
    const lost = (W + 4 * (e0.gravity - e.gravity) - 4 * (e.plastic + e.elastic + e.kinetic)) / W;
    const reads = { bounce: { drop_mm: +(h0 * 1000).toFixed(3), rise_mm: +(Math.max(0, lift) * 1000).toFixed(4), comRise_mm: +(rise * 1000).toFixed(4) },   // rise = its bottom's highest above the floor after landing (as the rigid drop kind); comRise = its middle coming back up as the squash springs back a little (not a bounce)
      squash: { flat_mm: +((hb0 - hb) * 1000).toFixed(3), height0_mm: +(hb0 * 1000).toFixed(3), height_mm: +(hb * 1000).toFixed(3), width_mm: +(2 * (b[3] - cc[0] + dx / 4) * 1000).toFixed(3),
        plastic_share: +(4 * e.plastic / W).toFixed(4), elastic_share: +(4 * e.elastic / W).toFixed(4), moving_share: +(4 * e.kinetic / W).toFixed(4), lost_share: +lost.toFixed(4), mass_kg: +m.toFixed(6),
        bandLow_mm: +(clayMath.flatSpot(m, h0, R, sim.law.flowStress, 3, g) * 1000).toFixed(3), bandHigh_mm: +(clayMath.flatSpot(m, h0, R, sim.law.flowStress, 1, g) * 1000).toFixed(3) },
      crack: { share: +sim.cracks().share.toFixed(5) } };
    reads.events = { 'it landed (its fall was stopped by the floor)': landed, 'it came to rest (moving energy under 0.5% of the landing\'s for 5 ms)': still >= 0.005, 'the clay flowed (plastic work done)': e.plastic > 0 };
    return judge(clayDrop, rc, reads, { sim, st, audit: aud, h0 }); } };

export const KINDS = { 'clay-press': clayPress, 'clay-crack': clayCrack, 'clay-drop': clayDrop };
export const TESTKINDS_CLAY = { KINDS, clayPart };
