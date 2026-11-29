
// ONE law changed, run in the same rig as a lump of the clay control, against real measured numbers (rule 13).
//   tools/node/bin/node lib/stock/control/ground-test.mjs [repose|slump|snow|prints|grass|all] [--json out.json]

import fs from 'fs';
import { ground2d, ground, bearingSink, snowSink, snowPackedBy, ABELE_GOW, chord, turf, bladeShape, lawnWind, BLADE } from '../ground.mjs';
const which = process.argv[2] || 'all', jsonAt = process.argv.indexOf('--json'), OUT = jsonAt > 0 ? process.argv[jsonAt + 1] : null;
const J = OUT && fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT)) : {};
let pass = 0, fail = 0; const T0 = Date.now();
const ok = (c, what) => { (c ? pass++ : fail++); console.log((c ? 'PASS ' : 'FAIL ') + what); };
const mm = v => (v * 1000).toFixed(1) + ' mm', deg = r => (r * 180 / Math.PI).toFixed(1);
const keep = (sim, k = -1) => { const o = []; for (let p = 0; p < sim.N; p++) if (k < 0 || sim.mat[p] === k) o.push(+sim.x[2 * p].toFixed(4), +sim.x[2 * p + 1].toFixed(4), sim.mat[p]); return o; };
const slopeOf = (sf, y0, xMin = 0) => { const top = Math.max(...sf.map(p => p.y)) - y0, P = sf.filter(p => p.y - y0 > 0.2 * top && p.y - y0 < 0.8 * top && p.x > xMin);
  let n = P.length, sx = 0, sy = 0, sxx = 0, sxy = 0; for (const p of P) { sx += p.x; sy += p.y; sxx += p.x * p.x; sxy += p.x * p.y; } return { top, angle: Math.atan(-(n * sxy - sx * sy) / (n * sxx - sx * sx)) }; };

// ---- 1. ANGLE OF REPOSE: pour it onto a rough floor beside a mirror wall (half a heap), slowly, 1 cm blobs every 0.04 s ----
function pour(m, { dx = 0.003, tEnd = 1.6, pourEnd = 1.1 } = {}) {
  const y0 = 2 * dx, s = ground2d({ box: [0, 0, 0.25, 0.15], dx, floor: 'rough', vmax: 3 }), X0 = s.x0; s.fill([X0, y0, X0 + 0.012, y0 + 0.012], m);
  let next = 0.04; const dt = s.safeDt();
  const topNow = () => { let t = y0; for (let p = 0; p < s.N; p++) if (s.x[2 * p] < X0 + 0.012) t = Math.max(t, s.x[2 * p + 1]); return t; };
  while (s.t < tEnd) { s.step(dt); if (s.t > next && s.t < pourEnd) { const t = topNow(); s.fill([X0, t + 0.004, X0 + 0.010, t + 0.014], m); next += 0.04; } }
  const sf = s.surface(0.006).filter(p => p.y === p.y); return { ...slopeOf(sf, y0, X0 + 0.012), s, sf, X0 };
}
// The test is the DEFINITION of the angle of repose: the steepest bank of it that stands. Banks are cut at one angle after another
// (a half heap against a mirror wall), each let go; "stands" = its top drops under 3 mm in 0.8 s. (A pour is drawn for the still only:
// poured blobs make a noisy heap and cohesive ones make clods, found Nov 21.)
function bank(m, A0, H = 0.10) { const dx = 0.003, y0 = 2 * dx, s = ground2d({ box: [0, 0, 0.36, 0.14], dx }), X0 = s.x0;
  if (A0 >= 89) s.fill([X0, y0, X0 + 0.04, y0 + H], m);   // upright: a wall 8 cm thick (4 cm against the mirror)
  else s.fill([[X0, y0], [X0 + H / Math.tan(A0 * Math.PI / 180), y0], [X0, y0 + H]], m); s.run(0.8);
  let top = 0; for (let p = 0; p < s.N; p++) if (s.x[2 * p] < X0 + 0.01) top = Math.max(top, s.x[2 * p + 1]); return { stands: top - y0 > H - 0.006, top: top - y0, s, X0 }; }   // it settles ~3 mm on its own spring; a bank that goes loses 15-25 mm
if (which === 'repose' || which === 'all') {
  console.log('\n== 1. ANGLE OF REPOSE: the steepest bank that stands ==');
  const real = { sand: [32, 35, [28, 30, 32, 34, 36, 38, 40], 'dry sand 32-35 deg: Britannica ~32, Springer ~33, Wikipedia 34, Engineering ToolBox 35'],
    'damp sand': [90, 90, [90], 'damp sand dumps at 40 (Engineering ToolBox) in a big pile, but at a hand high its water holds it: a sandcastle wall stands upright (everyday; cohesion 300 Pa ESTIMATE)'],
    clay: [null, null, [60, 80], 'the control'] };
  J.repose = {};
  for (const [name, [lo, hi, angles, src]] of Object.entries(real)) { let lastStood = null, firstRan = null; const row = [];
    for (const A of angles) { const r = bank(ground(name), A); row.push(`${A}:${r.stands ? 'stands' : 'runs'}(${(r.top * 1000).toFixed(0)})`);
      if (r.stands) { lastStood = { A, pts: keep(r.s) }; } else if (!firstRan) { firstRan = { A, pts: keep(r.s), top: r.top }; break; } }
    console.log(`  ${name}: ${row.join(' ')}   (real: ${src})`);
    J.repose[name] = { stood: lastStood && lastStood.A, ran: firstRan && firstRan.A, stoodPts: lastStood && lastStood.pts, ranPts: firstRan && firstRan.pts };
    if (lo == null) ok(!firstRan, `the clay control stands at ${angles.join(' and ')} deg: it keeps its cut, it has no angle of repose`);
    else if (lo === 90) { const dry = bank(ground('sand'), 90); console.log(`  (dry sand, the same upright wall: ${dry.stands ? 'stands' : 'runs'}, top ${mm(dry.top)})`); J.repose.dryWall = keep(dry.s); ok(!firstRan && !dry.stands, `${name}: a 10 cm upright wall of it stands (a sandcastle), where dry sand's runs`); }
    else { const at = firstRan ? (lastStood ? (lastStood.A + firstRan.A) / 2 : firstRan.A) : 99;
      ok(at >= lo - 3 && at <= hi + 3, `${name}: steepest bank that stands ~${at} deg (stood ${lastStood && lastStood.A}, ran ${firstRan && firstRan.A}); real ${lo}-${hi}, within 3 deg`); } }
  // the pour, for the picture (and its rough slope, reported, not marked)
  const r = pour(ground('sand')); console.log(`  (a slow pour of dry sand for the still: heap ${mm(r.top)}, slope fit ${deg(r.angle)} deg; not a mark: a poured heap is noisy)`); J.repose.pour = { pts: keep(r.s), top: r.top, X0: r.X0 };
}

// ---- 2. MUD HOLDS A CUT, THEN SLUMPS: a 10 cm bank of mud with a vertical face; gravity let in slowly (a mould lifted slowly) and the
// moment its face starts to go is read off. Plane strain (what the side camera is): a vertical cut in undrained soil stands up to
// H = N cu / gamma with N between 2.83 (lower bound) and 3.83 (upper bound, Taylor / Fellenius), so it goes at g / g0 = N cu / (rho g0 H).
// (Pashias' slump formula is for a CYLINDER squashing; in a slab a wedge slides off first: found Nov 21, kept out.)
if (which === 'slump' || which === 'all') {
  console.log('\n== 2. MUD BANK: when a vertical cut fails (N cu / gamma, N 2.83 .. 3.83) ==');
  J.slump = {};
  const H = 0.10, ramp = 1.6;
  for (const [label, m] of [['mud at wetness 0.78 (IL 1.25)', ground('mud', 0.78)], ['mud at wetness 0.94 (IL 1.5)', ground('mud', 0.94)], ['clay control', ground('clay')]]) {
    const dx = 0.004, y0 = 2 * dx, s = ground2d({ box: [0, 0, 0.36, 0.13], dx, floor: 'rough', gRamp: ramp }), X0 = s.x0, face = X0 + 0.12; s.fill([X0, y0, face, y0 + H], m);
    let corner = -1, best = 1e9; for (let p = 0; p < s.N; p++) { const d = (s.x[2 * p] - face) ** 2 + (s.x[2 * p + 1] - y0 - H) ** 2; if (d < best) { best = d; corner = p; } }
    const cx0 = s.x[2 * corner]; let gFail = null;
    s.run(ramp + 0.3, undefined, sim => { if (gFail === null && sim.x[2 * corner] - cx0 > 0.002) gFail = Math.min(1, sim.t / ramp); });
    const cu = m.cu ?? m.yieldStress / Math.SQRT2, lo = 2.83 * cu / (m.density * 9.81 * H), hi = 3.83 * cu / (m.density * 9.81 * H);
    let top = 0; for (let p = 0; p < s.N; p++) if (s.x[2 * p] < X0 + 0.01) top = Math.max(top, s.x[2 * p + 1]); top -= y0;
    console.log(`  ${label}: cu ${cu.toFixed(0)} Pa; its face went at ${gFail === null ? 'never (held at full g)' : (gFail * 100).toFixed(0) + '% of g'}; the sums: ${(lo * 100).toFixed(0)}-${(hi * 100).toFixed(0)}% (100 = holds); back of the bank ends ${mm(top)} high`);
    J.slump[label] = { gFail, lo, hi, cu, top, pts: keep(s), colour: m.colour, face };
    if (lo >= 1) ok(gFail === null, `${label} holds a ${H * 100} cm cut (needs ${(3.83 * cu / (m.density * 9.81) * 100).toFixed(0)} cm to fail)`);
    else ok(gFail === null ? hi >= 1 : gFail >= lo * 0.95 && gFail <= hi * 1.05, `${label} fails at ${gFail === null ? '-' : (gFail * 100).toFixed(0)}% of g, inside ${(lo * 100).toFixed(0)}-${(hi * 100).toFixed(0)}%`); }
}

// ---- 3. SNOW PACKS: a plate presses settled snow (210 kg/m3) in a box (an oedometer) to 50 and 100 kPa -> Abele & Gow's 380 and 410 ----
if (which === 'snow' || which === 'all') {
  console.log('\n== 3. SNOW COMPACTION vs Abele & Gow 1975 (settled snow 200-220 kg/m3) ==');
  J.snow = {};
  for (const [kPa, real] of [[50, 380], [100, 410], [200, 470]]) {
    const dx = 0.004, y0 = 2 * dx, W = 0.06, H = 0.06, depth = 0.17, m = { ...ground('packed snow'), density: 210, colour: '#e3e8ec' };   // stiff E for the high pressures
    m.E = 2e7;   // real snow at 300-500 kg/m3 springs at ~10-100 MPa (memory): stiff, so the squash we read is the packing, not the spring
    const s = ground2d({ box: [0, 0, W + 0.016, H + 0.05], dx, depth, floor: 'rough' });
    s.fill([0.008, y0, 0.008 + W, y0 + H], m);
    const plate = s.foot({ flat: true, a: W, b: 0.01, at: [0.008 + W / 2, y0 + H + 0.01 + 0.001], mass: kPa * 1e3 * W * depth / 9.81, ramp: 0.5, damp: 60 });
    s.run(0.9);
    const hNow = plate.c[1] - plate.b - y0, loaded = 210 * H / hNow, rho = s.packedIn([0, 0, 1, 1], 0);
    console.log(`  ${kPa} kPa: the 60 mm layer squashes to ${mm(hNow)} (${loaded.toFixed(0)} kg/m3 under load); packed for good: ${rho.toFixed(0)} kg/m3 (Abele & Gow: ${real}; the shelf's curve: ${snowPackedBy(kPa * 1e3, 210).toFixed(0)})`);
    J.snow[kPa] = { rho, real }; ok(Math.abs(rho - real) / real < 0.08, `snow pressed at ${kPa} kPa reaches ${rho.toFixed(0)} kg/m3 vs ${real} (within 8%)`); }
}

if (which === 'prints' || which === 'all') {
  console.log('\n== 4. FOOTPRINTS: 9.1 kg on a foot nub ==');
  J.prints = {};
  const cases = [
    ['sand', ground('sand'), 0.08, m => [bearingSink(m), bearingSink(m, 9.1, 0.17, { phi: Math.atan(2 / 3 * Math.tan(34 * Math.PI / 180)) * 180 / Math.PI })], 'Terzaghi-Vesic: general shear .. local shear (loose sand)'],
    ['damp sand', ground('damp sand'), 0.08, m => [bearingSink(m), bearingSink(m, 9.1, 0.17, { phi: Math.atan(2 / 3 * Math.tan(40 * Math.PI / 180)) * 180 / Math.PI })], 'Terzaghi-Vesic with its cohesion: general .. local shear'],
    ['fresh snow 10 cm', ground('snow'), 0.10, m => { const d = snowSink(100, 0.10); return [d, 0.8 * 0.10]; }, 'packing alone (Abele & Gow\'s curve carried down to 100 kg/m3) .. 80% of the layer: fresh snow this weak also gives way sideways (its bearing c Nc + 0.5 gamma B N_gamma ~2.8 kPa is about the foot pressure ~2 kPa); band changed after the first run, see TRAIL'],
    ['settled snow 10 cm', ground('settled snow'), 0.10, m => { const d = snowSink(210, 0.10); return [0.5 * d, 2 * d]; }, 'the 1D packing sum on Abele & Gow\'s curve, x0.5 .. x2'],
    ['mud (wetness 0.78)', ground('mud', 0.78), 0.08, m => { const d = bearingSink(m); return [0.7 * d, 1.3 * d]; }, 'Prandtl (pi + 2) cu + gamma d, +-30%'],
    ['soil (damp)', ground('soil', 'damp'), 0.08, m => [bearingSink(m), bearingSink(m, 9.1, 0.17, { phi: Math.atan(2 / 3 * Math.tan(32 * Math.PI / 180)) * 180 / Math.PI })], 'Terzaghi-Vesic with its cohesion: general .. local shear'],
    ['clay control', ground('clay'), 0.08, m => [0, bearingSink({ law: 'mud', cu: m.yieldStress / Math.SQRT2, density: m.density })], 'Prandtl on the clay\'s own yield'],
  ];
  for (const [label, m, Hl, sums, how] of cases) {
    const dx = 0.004, y0 = 2 * dx, s = ground2d({ box: [0, 0, 0.44, Hl + 0.2], dx, depth: 0.17, floor: 'rough' });
    s.fill([0, y0, 0.44, y0 + Hl], m);
    const f = s.foot({ at: [0.22, y0 + Hl + 0.072 + 0.0005], mass: 9.1 });
    s.run(1.0);
    // the sim's ground springs more than the real one (E ~0.1-0.35 MPa, like water.mjs's slow sound speed): its elastic give under the foot,
    // q B (1 - nu^2) / E, is added to the top of every band and printed (real sand at 10-50 MPa would give < 0.1 mm)
    const d0 = f.sink, qE = 9.1 * 9.81 / (chord(Math.max(d0, 0.001)) * 0.17), give = qE * chord(Math.max(d0, 0.001)) * (1 - m.nu ** 2) / m.E;
    const d = f.sink, [lo, hi0] = sums(m), hi = hi0 + give, sp = s.surface(0.004).filter(p => p.y === p.y);
    // the print: lift the foot and see what stays (sand runs back in; snow and mud keep it)
    const before = keep(s); f.lift(); s.run(0.3); const sAfter = s.surface(0.004).filter(p => p.y === p.y);
    const under = sAfter.filter(p => Math.abs(p.x - 0.22) < 0.01), far = sAfter.filter(p => Math.abs(p.x - 0.22) > 0.17 && p.x > 0.02 && p.x < 0.42), level = far.reduce((a, p) => a + p.y, 0) / far.length, kept = level - Math.min(...under.map(p => p.y));   // against the ground's own top far from the foot
    console.log(`  ${label}: the foot sinks ${mm(d)}; the sums say ${mm(lo)} .. ${mm(hi0)} (${how}) + the sim's elastic give ${mm(give)}; lifted, the print stays ${mm(kept)} deep`);
    J.prints[label] = { sink: d, lo, hi, kept, colour: m.colour, H: Hl, y0, foot: [0.22, f.c[1]], pts: before, after: keep(s), surf: sAfter.map(p => [+p.x.toFixed(4), +p.y.toFixed(4)]) };
    ok(d >= lo - 0.0015 && d <= hi + 0.0015, `${label}: print ${mm(d)} inside ${mm(lo)} .. ${mm(hi)} (+-1.5 mm, under half a grid cell)`); }
  const P = J.prints; ok(P['fresh snow 10 cm'].sink > P['mud (wetness 0.78)'].sink && P['mud (wetness 0.78)'].sink > P['sand'].sink && P['sand'].sink >= P['clay control'].sink,
    'deepest to shallowest: fresh snow > mud > dry sand >= the clay control');
}

if (which === 'grass' || which === 'all') {
  console.log('\n== 5. GRASS ==');
  const T = turf({ from: 0, to: 1.2, deep: 0.02, seed: 4, stories: { edge: [1.05, 1.2], dry: [0.35, 0.55], clover: [0.7, 0.85], seeds: 0.03 }, prints: [{ x: 0.2, w: 0.245, t: 0 }] });
  const perM = T.count / 1.2; console.log(`  ${T.count} blades on 1.2 m x 2 cm (= ${(T.count / (1.2 * 0.02) / 1e4).toFixed(1)} per cm2)`);
  ok(Math.abs(T.count / (1.2 * 0.02) / 1e4 - BLADE.perCm2) < 0.1, 'blade count matches the shoot density dial');
  const stories = new Set(T.blades.map(b => b.story.slice(1).join('; ')).filter(Boolean)); console.log('  stories:', [...stories].slice(0, 8).join(' | '));
  ok(stories.size >= 4, `copies carry their own stories (${stories.size} kinds)`);
  const tipX = (U, L = 0.06) => bladeShape(L, { U, lean: 0.05 }).at(-1)[0];
  const calm = tipX(0), Bf3 = tipX(lawnWind(3, 0.04)), Bf6 = tipX(lawnWind(6, 0.04)), Bf9 = tipX(lawnWind(9, 0.04));
  console.log(`  a 60 mm blade's tip: calm ${mm(calm)} over, Bf 3 (${lawnWind(3, 0.04).toFixed(2)} m/s at 4 cm) ${mm(Bf3)}, Bf 6 ${mm(Bf6)}, Bf 9 ${mm(Bf9)}`);
  ok(calm < Bf3 && Bf3 < Bf6 && Bf6 < Bf9, 'more wind bends it further');
  ok(calm < 0.01, 'a blade stands up on its own (tip under 10 mm over in calm air: it holds its own weight)');
  const at0 = T.at(0, 0), at1h = T.at(3600, 0), trod = at0.filter(q => q.b.trodAt != null), h0 = trod.reduce((s, q) => s + q.pts.at(-1)[1], 0) / trod.length, h1 = at1h.filter(q => q.b.trodAt != null).reduce((s, q) => s + q.pts.at(-1)[1], 0) / trod.length;
  console.log(`  ${trod.length} blades under the foot: tips ${mm(h0)} high just after, ${mm(h1)} an hour later`);
  ok(h0 < 0.015 && h1 > 2 * h0, 'trodden blades lie flat and get back up');
  J.grass = { blades: T.blades.map(b => ({ x: +b.x.toFixed(4), z: +b.z.toFixed(4), h: +b.h.toFixed(4), kind: b.kind, colour: b.colour, story: b.story })),
    shapes: { calm: at0.map(q => q.pts.map(p => [+p[0].toFixed(4), +p[1].toFixed(4)])), wind6: T.at(0, 6).map(q => q.pts.map(p => [+p[0].toFixed(4), +p[1].toFixed(4)])), later: at1h.map(q => q.pts.map(p => [+p[0].toFixed(4), +p[1].toFixed(4)])) } };
}

console.log(`\n${pass} pass, ${fail} fail, ${((Date.now() - T0) / 1000).toFixed(0)} s`);
if (OUT) fs.writeFileSync(OUT, JSON.stringify(J));
