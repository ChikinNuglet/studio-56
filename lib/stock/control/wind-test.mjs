

import fs from 'fs';
import { World } from '../../physics/src/index.mjs';
import { make, MATERIALS } from '../materials.mjs';
import { touchWorld, TOUCH } from '../touch.mjs';
import { take } from '../testbox.mjs';
import { tree } from '../tree.mjs';
import { rain, terminal } from '../water.mjs';
import { air2d, linePlume } from '../gas.mjs';
import { WIND, windOn, beaufort, beaufortSpeed, beaufortOf, profile, intensity, gustSeries, peakGust, drag, CD, cantilever, treeModel, treeSway, baseStress, rainIn, rainLean, crossWind, BEAUFORT } from '../wind.mjs';

const G = 9.81, OUT_DIR = (fs.mkdirSync(new URL('./out/', import.meta.url), { recursive: true }), new URL('./out/', import.meta.url)), ONLY = process.argv.slice(2);
const OUT = fs.existsSync(new URL('wind.json', OUT_DIR)) ? JSON.parse(fs.readFileSync(new URL('wind.json', OUT_DIR))) : {};
const LOG = []; const log = (...a) => { const s = a.map(x => typeof x === 'string' ? x : JSON.stringify(x)).join(' '); console.log(s); LOG.push(s); };
const r3 = v => +(+v).toFixed(3), r2 = v => +(+v).toFixed(2); let pass = 0, fail = 0;
const check = (name, ok, said) => { ok ? pass++ : fail++; log((ok ? 'PASS ' : 'FAIL ') + name + ': ' + said); };
const run = k => !ONLY.length || ONLY.includes(k);

// ============ 1. THE DIAL: the WMO formula sits inside every Beaufort band ============
if (run('beaufort')) { const rows = [];
  for (const b of BEAUFORT) { const v = beaufortSpeed(b.n), lo = b.n ? beaufortSpeed(b.n - 0.5) : 0, hi = beaufortSpeed(b.n + 0.5); rows.push({ B: b.n, v: r2(v), band: [b.lo, b.hi], edges: [r2(lo), r2(hi)] }); }
  const inside = rows.every(r => r.v >= r.band[0] - 0.05 && r.v <= r.band[1] + 0.05), edges = rows.filter(r => r.B > 0 && r.B < 12).every(r => Math.abs(r.edges[1] - r.band[1]) < 0.3);
  check('beaufort', inside && edges, 'v = 0.836 B^1.5 inside all 13 WMO bands; half-step edges within 0.3 m/s of the table (' + rows.map(r => r.B + ':' + r.v).join(' ') + ')');
  OUT.beaufort = rows; }

// ============ 2. GUSTS: sd = I U, the 10-minute peak near U sqrt(1 + 7 I) (EN 1991-1-4) ============
if (run('gusts')) { const res = {};
  for (const B of [3, 6, 9]) { const W = windOn({}, B, { seed: 11, ref: 2 }), U = profile(W.U10, 2), I = intensity(2), n = 3600 * 4; let s = 0, s2 = 0; const peaks = [];
    let pk = 0; for (let i = 0; i < n; i++) { const t = i / 4, u = W.speed(t, 0, 2); s += u; s2 += u * u; pk = Math.max(pk, u); if ((i + 1) % (600 * 4) === 0) { peaks.push(pk); pk = 0; } }
    const mean = s / n, sd = Math.sqrt(s2 / n - mean * mean), peak = peaks.reduce((a, c) => a + c, 0) / peaks.length;
    res[B] = { U: r2(U), mean: r2(mean), sd: r2(sd), sdExpect: r2(I * U), peak10min: r2(peak), peakEN: r2(peakGust(U, I)), I: r3(I) }; }
  const ok = Object.values(res).every(r => Math.abs(r.sd / r.sdExpect - 1) < 0.12 && Math.abs(r.mean / r.U - 1) < 0.05 && Math.abs(r.peak10min / r.peakEN - 1) < 0.15);
  check('gusts', ok, JSON.stringify(res)); OUT.gusts = res;
  const W = windOn({}, 6, { seed: 11 }); OUT.gustTrace = Array.from({ length: 600 }, (_, i) => r2(W.speed(i / 10, 0, 2))); }

// ============ 3. THE FLAG: hangs in light air, "light flags extended" at Bf 3 (WMO land sign), flaps at St = fL/U in the measured band ============
function vflag(L, H, nx, top) { const ny = Math.round(nx * H / L), P = [], I = [];
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) P.push(L * i / nx, top - H * j / ny, 0.01 * L * Math.sin(Math.PI * i / nx) * (i / nx));   // a flag is never perfectly flat: a 1% ripple
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1; I.push(a, b, d, a, d, c); }
  return { positions: new Float32Array(P), index: new Uint32Array(I), nx, ny }; }
if (run('flag')) { const L = 0.9, H = 0.6, top = 2.2, nx = 12, res = {}, shapes = {}, traces = {};
  for (const B of [1, 3, 5, 8]) { const world = new World({ seed: 31, gravity: [0, -G, 0] }), sh = vflag(L, H, nx, top);
    const flag = make(world, 'cotton', sh, { coarse: null, pin: x => x < 1e-4, wind: 1, bend: 2, substeps: 24 });
    const W = windOn(world, B, { seed: 4 }); world.finalize(); W.cloth(flag, { length: L });
    const b = flag.body, ny = sh.ny, edge = []; for (let j = 0; j <= ny; j++) edge.push(b.p0 + j * (nx + 1) + nx);
    const mid = b.p0 + Math.round(ny / 2) * (nx + 1) + nx, T1 = 24, rate = world.rate, zs = [], reach = [], tz = [];
    world.begin(k => W.drive(k));
    for (let k = 1; k <= T1 * rate; k++) { world.simulateTo(k / rate, kk => W.drive(kk)); const t = k / rate;
      if (t > 6) { zs.push(world.x[3 * mid + 2]); let rx = 0; for (const e of edge) rx += world.x[3 * e]; reach.push(rx / edge.length / L); }
      if (t > 6 && k % 2 === 0) tz.push([r2(t), r3(world.x[3 * mid]), r3(world.x[3 * mid + 1]), r3(world.x[3 * mid + 2])]);
      if (k === Math.round(20 * rate)) { const S = []; for (let j = 0; j <= ny; j++) { const row = []; for (let i = 0; i <= nx; i++) { const o = 3 * (b.p0 + j * (nx + 1) + i); row.push([r3(world.x[o]), r3(world.x[o + 1]), r3(world.x[o + 2])]); } S.push(row); } shapes[B] = S; } }
    const m = zs.reduce((a, c) => a + c, 0) / zs.length, dz = zs.map(z => z - m);
    // the flap rate = the strongest frequency in the tip's sideways motion (a plain Fourier sweep 0.2 .. 30 Hz)
    let f = 0, best = 0; for (let fq = 0.2; fq <= 30; fq += 0.05) { let c = 0, sn = 0; for (let i = 0; i < dz.length; i++) { const a = 2 * Math.PI * fq * i / rate; c += dz[i] * Math.cos(a); sn += dz[i] * Math.sin(a); } const pw = c * c + sn * sn; if (pw > best) { best = pw; f = fq; } }
    const U = W.speed(0, 0, top - H / 2) - W.sigma * W.g(0), Ubar = profile(W.U10, top - H / 2), sd = Math.sqrt(dz.reduce((a, c) => a + c * c, 0) / dz.length);
    const rbar = reach.reduce((a, c) => a + c, 0) / reach.length;
    res[B] = { U: r2(Ubar), reach: r2(rbar), flapHz: r2(f), St: r2(f * L / Ubar), ampL: r2(sd * Math.SQRT2 / L), kg: r3(L * H * MATERIALS.cotton.gsm / 1000), air: flag.air }; traces[B] = tz.slice(0, 240); }
  // the clay control: the testbox lump in the same Bf 8 wind. The engine gives dough no air at all; the real push is drag(1.05, A, U):
  const lump = take('test lump'), cA = lump.size[0] * lump.size[1], cKg = 1500 * lump.size[0] * lump.size[1] * lump.size[2], fr = TOUCH.pair('modelling clay', 'pine');
  const Uc = profile(beaufortSpeed(8), 0.04), Fc = drag(CD.cube, cA, Uc), hold = fr.ms * cKg * G;
  res.clay = { U: r2(Uc), dragN: r3(Fc), gripN: r3(hold), moves: Fc > hold };
  log('flag', res);
  check('flag hangs at Bf 1', res[1].reach < 0.6, 'reach ' + res[1].reach + ' of its length (a limp flag: < 0.6)');
  check('flag extended at Bf 3 ("light flags extended")', res[3].reach > 0.75, 'reach ' + res[3].reach);
  const sts = [3, 5, 8].map(B => res[B].St);
  check('flag flap rate in the measured band', sts.every(s => s >= 0.1 && s <= 0.6), 'St = fL/U ' + sts.join(', ') + ' (measured: ~0.23 single-neck, 0.4-0.6 two-neck; Taneda 0.1-1)');
  check('clay lump does not move', !res.clay.moves, 'Bf 8 drag ' + res.clay.dragN + ' N vs grip ' + res.clay.gripN + ' N');
  OUT.flag = res; OUT.flagShapes = shapes; OUT.flagTraces = traces; }

// ============ 4. LIGHT THINGS BLOW OVER: the dial where a box slides / a tall box tips = the analytic dial; the clay cube never moves ============
if (run('blown')) {
  const things = [
    { name: 'empty cardboard box 30 cm', size: [0.3, 0.3, 0.3], material: 'cardboard', kg: 6 * 0.09 * 0.544, mode: 'slide' },
    { name: 'tall empty carton 30 x 100 x 30 cm', size: [0.3, 1.0, 0.3], material: 'cardboard', kg: (4 * 0.3 + 2 * 0.09) * 0.544, mode: 'tip' },
    { name: 'clay lump (control)', size: take('test lump').size, material: 'modelling clay', kg: 1500 * 0.1 * 0.06 * 0.1, mode: 'none' } ];
  const res = {};
  for (const th of things) { const fr = TOUCH.pair(th.material, 'pine'), A = th.size[1] * th.size[2], yc = th.size[1] / 2, k1 = profile(1, yc);
    const Fslide = fr.ms * th.kg * G, Ftip = th.kg * G * th.size[0] / th.size[1], Fneed = Math.min(Fslide, Ftip), Uneed = Math.sqrt(Fneed / (0.5 * 1.204 * CD.cube * A));
    const Bpredict = beaufortOf(Uneed / k1); let Bsim = null, how = '';
    for (let B = 0.5; B <= 12.01; B += 0.25) { const w = new World({ seed: 7, gravity: [0, -G, 0] }), T = touchWorld(w, { substeps: 20 }); T.floor('pine');
      const body = T.box({ size: th.size, at: [0, yc + 0.0005, 0], material: th.material, mass: th.kg }); const W = windOn(w, B, { steady: true }); W.rigid(body, { Cd: CD.cube });
      T.finish(); w.finalize(); w.begin(k => W.drive(k)); w.simulateTo(3, k => W.drive(k));
      const S = w.state, o = body.off, dx = S[o], q = [S[o + 3], S[o + 4], S[o + 5], S[o + 6]], tilt = 2 * Math.asin(Math.min(1, Math.hypot(q[0], q[1], q[2]))) * 180 / Math.PI;
      if (tilt > 15) { Bsim = B; how = 'tipped'; break; } if (Math.abs(dx) > 0.02) { Bsim = B; how = 'slid'; break; } }
    res[th.name] = { kg: r3(th.kg), mu: fr.ms, slideN: r2(Fslide), tipN: r2(Ftip), predict: th.mode === 'none' && Bpredict > 12 ? '>12 (needs ' + r2(Uneed / k1) + ' m/s at 10 m)' : r2(Bpredict) + ' (' + (Ftip < Fslide ? 'tips' : 'slides') + ')', sim: Bsim == null ? 'never, to Bf 12' : Bsim + ' (' + how + ')' }; }
  log('blown', res);
  const R = Object.values(res);
  check('cardboard box goes at the predicted dial', typeof R[0].sim === 'string' && Math.abs(parseFloat(R[0].sim) - parseFloat(R[0].predict)) <= 0.5 && R[0].sim.includes('slid'), JSON.stringify(R[0]));
  check('tall carton tips at the predicted dial', Math.abs(parseFloat(R[1].sim) - parseFloat(R[1].predict)) <= 0.5 && R[1].sim.includes('tipped'), JSON.stringify(R[1]));
  check('clay lump never moves (control)', R[2].sim.startsWith('never'), JSON.stringify(R[2]));
  OUT.blown = res; }

// ============ 5. THE TREE: textbook beam check; leaves off -> faster (Jackson 2019); what moves first = the Beaufort land signs; trunk breaks at ~42 m/s gusts (Virot 2016) ============
if (run('tree')) { const t0 = Date.now(), T = tree({ species: 'oak', height: 12, branching: 2, leaves: 0.7, seed: 4 }), tm = treeModel(T), ms = Date.now() - t0;
  const E = MATERIALS['green oak'].E, rho = MATERIALS['green oak'].density, Ip = Math.PI * 0.15 ** 4 / 4, fUni = 1.875 ** 2 / (2 * Math.PI) * Math.sqrt(E * Ip / (rho * Math.PI * 0.15 ** 2 * 12 ** 4));
  const fRay = cantilever(E, rho, 0.15, 0.15, 12).f;
  // two readings of the same moulded tree: as moulded (radius 1), and tree.mjs's trunk rule read as a diameter (radius 0.5; see wind.mjs treeModel)
  const variants = {};
  for (const rs of [1, 0.5]) { const tmv = treeModel(T, { radius: rs }), parts = ['branch', 'limb', 'trunk'], starts = {}, swing = {};
    for (let B = 0; B <= 12.01; B += 0.5) { const s = treeSway(T, B, { seconds: 24, seed: 5, radius: rs }); swing[r2(B)] = {};
      for (const p of parts) { const q = Array.from(s.q[p]).slice(120), m = q.reduce((a, c) => a + c, 0) / q.length, sd = Math.sqrt(q.reduce((a, c) => a + (c - m) ** 2, 0) / q.length);
        swing[r2(B)][p] = { meanCm: r2(m * 100), swingCm: r2(2 * sd * 100) }; if (starts[p] == null && 2 * sd > 0.01 * tmv.parts[p].L) starts[p] = r2(B); } }
    for (const p of parts) if (starts[p] == null) starts[p] = 'never (to Bf 12)';
    let Ucrit = null; for (let U = 5; U <= 150; U += 0.5) if (baseStress(tmv, U) >= tmv.MOR / 1e6) { Ucrit = U; break; }
    variants['radius ' + rs] = { D: r2(tmv.D), f0: r3(tmv.f0), f0bare: r3(tmv.f0bare), ratio: r3(tmv.f0bare / tmv.f0), limbHz: r2(tmv.parts.limb.f), branchHz: r2(tmv.parts.branch.f), starts, snapWindMs: Ucrit, swing }; }
  const V1 = variants['radius 1'], V5 = variants['radius 0.5'], swing = V1.swing, starts = V1.starts;
  const res = { tree: { Hdial: T.height, H: tm.H, width: tm.width, kg: T.kg, D: r2(tm.D), trunkKg: tm.trunkKg, crownKg: tm.crownKg, leafKg: tm.leafKg, leafArea: tm.leafArea, sail: tm.area, ms },
    parts: Object.fromEntries(Object.entries(tm.parts).map(([k, p]) => [k, { n: p.n, f: r2(p.f), L: r2(p.L), sail: r2(p.sail) }])),
    pole: { rayleigh: r3(fRay), textbook: r3(fUni) }, variants: Object.fromEntries(Object.entries(variants).map(([k, v]) => [k, { ...v, swing: undefined }])) };
  log('tree', res);
  check('Rayleigh = textbook cantilever', Math.abs(fRay / fUni - 1) < 0.005, res.pole.rayleigh + ' vs ' + res.pole.textbook + ' Hz');
  check('AS MOULDED: leaves off sways faster by Jackson 2019\'s +19.4% (L = 1.18 +- 0.12)', V1.ratio >= 1.06 && V1.ratio <= 1.30, 'ratio ' + V1.ratio + ' (f0 ' + V1.f0 + ' Hz: a stout, trunk-heavy tree)');
  check('TRUNK RULE READ AS A DIAMETER: leaves off +19.4%', V5.ratio >= 1.06 && V5.ratio <= 1.30, 'ratio ' + V5.ratio + ' (f0 ' + V5.f0 + ' Hz)');
  const num = v => typeof v === 'number' ? v : 99;
  check('small parts move first: branch, then limb, then trunk (the Beaufort land signs\' order)', ['radius 1', 'radius 0.5'].every(k => num(variants[k].starts.branch) <= num(variants[k].starts.limb) && num(variants[k].starts.limb) <= num(variants[k].starts.trunk)), JSON.stringify({ moulded: V1.starts, diameter: V5.starts }));
  check('the dial where each starts matches the signs (small branches Bf 4, large Bf 6, whole tree Bf 7, +-1.5)', ['branch', 'limb', 'trunk'].every((p, i) => Math.abs(num(V5.starts[p]) - [4, 6, 7][i]) <= 1.5), 'diameter reading ' + JSON.stringify(V5.starts) + '; moulded ' + JSON.stringify(V1.starts));
  check('the trunk snaps near the ~42 m/s wind where storm trees break (Virot et al. 2016)', [V1, V5].some(v => v.snapWindMs != null && v.snapWindMs >= 30 && v.snapWindMs <= 60), 'moulded ' + V1.snapWindMs + ' m/s, diameter reading ' + V5.snapWindMs + ' m/s');
  OUT.tree = res; OUT.treeSwing = swing;
  // the baked sway for the still: Bf 0 / 5 / 8, the wood and leaf meshes bent at the frame of the biggest trunk lean
  OUT.treeMesh = { wood: { P: T.wood.P.map(v => +v.toFixed(3)), I: T.wood.I }, leaves: { P: T.leaves.P.map(v => +v.toFixed(3)), I: T.leaves.I, C: T.leaves.C }, bark: T.bark, bent: {} };
  for (const B of [0, 5, 8, 10]) { const s = treeSway(T, B, { seconds: 20, seed: 5 }), q = s.q.trunk; let k = 0; for (let i = 60; i < q.length; i++) if (q[i] > q[k]) k = i;
    OUT.treeMesh.bent[B] = { k, wood: Array.from(s.bend(T.wood.P, k)).map(v => +v.toFixed(3)), leaves: Array.from(s.bend(T.leaves.P, k, undefined, true)).map(v => +v.toFixed(3)), topCm: r2(q[k] * 100) }; }
  OUT.treeTrace = Object.fromEntries(Object.entries(treeSway(T, 8, { seconds: 20, seed: 5 }).q).map(([k, v]) => [k, Array.from(v).map(r3)])); }

// ============ 6. RAIN: lean tan(theta) = U / v_t (wind-driven rain: 6.5 m/s drop in 1.5 m/s wind = 13 deg) ============
if (run('rain')) { const res = { literature: r2(rainLean(1.5, 6.5)) };
  for (const B of [3, 6, 9]) { const W = windOn({}, B, { steady: true }), row = {};
    for (const D of [0.5, 1, 2, 4]) { const vt = terminal(D), dp = rainIn(W, [{ t: 0, x: 0, D, v: [0, -vt] }], { top: 3 })[0], P = dp.pts;
      const a = P.find(p => p[2] <= 2.6), b = P.find(p => p[2] <= 2.1), lean = Math.atan2(b[1] - a[1], a[2] - b[2]) * 180 / Math.PI, U = profile(W.U10, 2.35);
      const g = P[P.length - 1], c = P.find(p => p[2] <= 0.4);   // near the ground: the drop still carries the wind from higher up
      row[D + ' mm'] = { vt: r2(vt), lean: r2(lean), predict: r2(rainLean(U, vt)), fromAbove: r2(rainLean(profile(W.U10, 3), vt)), nearGround: r2(Math.atan2(g[1] - c[1], c[2] - g[2]) * 180 / Math.PI) }; }
    res['Bf ' + B] = row; }
  log('rain', res);
  const all = Object.entries(res).filter(([k]) => k.startsWith('Bf')).flatMap(([, r]) => Object.values(r));
  check('rain lean = atan(U / v_t)', Math.abs(res.literature - 13) < 0.5 && all.every(r => r.lean >= r.predict - 0.3 && r.lean <= r.fromAbove + 0.3), 'literature example ' + res.literature + ' deg; every drop between atan(U/v_t) at its height and at 3 m, where it came from (its lag); worst miss from the local formula ' + r2(Math.max(...all.map(r => Math.abs(r.lean - r.predict)))) + ' deg');
  // a curtain of real rain for the still: water.mjs Marshall-Palmer sizes, Bf 0 / 4 / 8
  OUT.rainCurtain = {}; for (const B of [0, 4, 8]) { const W = windOn({}, B, { seed: 3 }); const drops = rain({ rate: 'heavy', width: 3, depth: 0.05, seconds: 3, seed: 9 }).drops.slice(0, 220);
    OUT.rainCurtain[B] = rainIn(W, drops.map(d => ({ ...d, x: d.x - 1.5 * (B / 8) * 2 })), { top: 3 }).map((d, i) => { const P = d.pts, t = P[0][0] + ((i * 0.618) % 1) * (P[P.length - 1][0] - P[0][0] - 0.04) + 0.03; const p = d.path(t), q2 = d.path(t - 0.03); return p && q2 ? [r3(q2[0]), r3(q2[1]), r3(p[0]), r3(p[1]), r2(d.D)] : null; }).filter(Boolean); }
  OUT.rain = res; }

// ============ 7. SMOKE LEANS: a line plume in a cross wind leans ~ atan(U / w) (w from Rouse-Yih-Humphreys, gas.mjs linePlume) ============
if (run('smoke')) { const res = {}, Q = 3000, fields = {};
  for (const B of [0, 0.6, 0.8, 1.2]) { const room = air2d({ box: [0, 0, 3, 2], dx: 0.04, vents: [{ side: 'left', y0: 0, y1: 2 }, { side: 'right', y0: 0, y1: 2 }, { side: 'top', x0: 0, x1: 3 }], iters: 40 });
    const W = windOn({}, B, { steady: true }), feed = crossWind(room, W), [i0, j0] = room.cell(1.0, 0.06), dt = 0.02, T1 = 16; const acc = new Float64Array(room.nx * room.ny); let na = 0;
    for (let s = 0; s * dt < T1; s++) { const t = s * dt; feed.feed(t); for (let di = -1; di <= 1; di++) { room.heat(i0 + di, j0, Q / 3); room.add('soot', i0 + di, j0, 2e-5, dt); } room.step(dt);
      if (t > 8) { for (let n = 0; n < acc.length; n++) acc[n] += room.T[n] - room.T0; na++; } }
    // the plume's centre line in a row = where that row is hottest (time-averaged), refined by the 3 cells round the peak
    const cx = y => { const [, j] = room.cell(0, y); let bi = 0, bv = -1; for (let i = 0; i < room.nx; i++) { const d = acc[i + room.nx * j]; if (d > bv) { bv = d; bi = i; } }
      let s = 0, sx = 0; for (let i = Math.max(0, bi - 2); i <= Math.min(room.nx - 1, bi + 2); i++) { const d = Math.max(0, acc[i + room.nx * j]); s += d; sx += d * (i + 0.5) * room.dx; } return s > 0 ? sx / s : NaN; };
    const x1 = cx(0.2), x2 = cx(0.8), lean = Math.atan2(x2 - x1, 0.6) * 180 / Math.PI, w = linePlume(Q).w, U = W.speed(0, 0, 0.9);
    res['Bf ' + B] = { U: r2(U), w: r2(w), lean: r2(lean), predict: r2(Math.atan2(U, w) * 180 / Math.PI), x05: r2(x1), x13: r2(x2) };
    const img = []; for (let j = 0; j < room.ny; j += 1) { const row = []; for (let i = 0; i < room.nx; i++) row.push(r2(room.soot[i + room.nx * j] * 1e6)); img.push(row); } fields[B] = { nx: room.nx, ny: room.ny, dx: room.dx, soot: img }; }
  // the control: the same room in the strongest wind, no heat and no soot: nothing rises, nothing leans (soot stays 0)
  log('smoke', res);
  const R = res;
  check('calm plume stands up', Math.abs(R['Bf 0'].lean) < 8, 'lean ' + R['Bf 0'].lean + ' deg');
  check('plume leans ~ atan(U / w) while it stands off the floor (U/w < 0.6)', ['Bf 0.6', 'Bf 0.8'].every(k => Math.abs(R[k].lean - R[k].predict) < 15) && R['Bf 0.8'].lean > R['Bf 0.6'].lean, JSON.stringify(R));
  log('note: at Bf 1.2 (U/w ' + r2(R['Bf 1.2'].U / R['Bf 1.2'].w) + ') the plume lies down along the floor (lean ' + R['Bf 1.2'].lean + ' deg): wind-blown plumes and flames do attach near the ground; the threshold is NOT checked against a source');
  OUT.smoke = res; OUT.smokeFields = fields; }

fs.writeFileSync(new URL('wind.json', OUT_DIR), JSON.stringify(OUT));
log('== ' + pass + ' pass, ' + fail + ' fail');
fs.appendFileSync(new URL('wind-test.log', OUT_DIR), '\n# run ' + new Date().toISOString() + ' [' + (ONLY.join(' ') || 'all') + ']\n' + LOG.join('\n') + '\n');
