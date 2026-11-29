
// Run: node break-test.mjs [weld|stick|pane|hit|pier|wall|tip|ledger|scrub|all]   (Node only; ~3-4 min for all under taskpolicy -b)
// Each test: the NEW welded pieces (physics/src/rigid.mjs welds via stock/breaking.mjs), the number the real formula gives for the same
// material, and the CONTROL: studio clay (STOCK.playdough at 'clay', the testing box's test lump) in the same world, pressed by the same
// kind of studio press, which must dent and stay ONE piece (real modelling clay is plastic: it does not snap, shatter or crack at these loads).
import { World } from '../../physics/src/index.mjs';
import { STOCK } from '../stock.mjs';
import { breakWorld, PREDICT, BREAK } from '../breaking.mjs';
import { pair } from '../touch.mjs';
import { take } from '../testbox.mjs';

const G = 9.81, out = {}, verdict = [];
const pass = (name, ok, why) => { verdict.push(`${ok ? 'PASS' : 'FAIL'}  ${name}: ${why}`); return ok; };
const f3 = (v, n = 3) => +(+v).toFixed(n);
const lump = (sx, sy, sz, at) => { const a = sx / 2, c = sz / 2, [x, y, z] = at; const V = [[-a, 0, -c], [a, 0, -c], [a, 0, c], [-a, 0, c], [-a, sy, -c], [a, sy, -c], [a, sy, c], [-a, sy, c]].flatMap(([p, q, r]) => [p + x, q + y, r + z]);
  return { positions: new Float32Array(V), index: new Uint32Array([0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7]) }; };

// ------------------------------------------------------------------------------------------------ THE CLAY CONTROL (same for every test)

// the way), and a rigid ram (a pine block, a one-way collider the clay feels) driven down by the SAME studio press (displacement mode) 15 mm
// into it. After: is the clay still one piece, and how deep is the dent.
function clayControl(w, B, x = 1.2) {
  const L = take('test lump'), [sx, sy, sz] = L.size;
  const ram = B.box({ size: [0.04, 0.04, 0.04], at: [x, L.lift + sy + 0.0205, 0], mass: 0.2, material: 'pine', touches: false });
  const col = B.R.collider(ram);
  const top = L.lift + sy + 0.0005;
  B.press(ram, { at: [0, -0.02, 0], dir: [0, -1, 0], to: t => -top + Math.min(0.015, 0.015 * Math.max(0, t - 0.3) / 0.8), k: 1e6, mode: 'both' });
  return { L, x, col, ram, make() {   // call after B.finish(), before w.finalize()
    const floor = w.plane({ n: [0, 1, 0], d: 0, friction: 0.6 });
    const c = STOCK.playdough(w, lump(sx, sy, sz, [x, L.lift, 0]), { dial: 'clay', colliders: [floor, col], cells: [10, 6, 10], radius: 0.001, substeps: 60, mass: 1500 * sx * sy * sz });
    STOCK.dent(c, { real: 'modelling clay' }); this.c = c; this.b0 = null; return c; },
    read() { return readClay(w, this.c, this); },
  };
}
/** the clay's top and how many pieces it is in: particles joined when nearer than 1.6 x their starting nearest-neighbour spacing */
function readClay(w, c, memo = {}) {
  const b = c.body, X = w.x; let cx = 0, cz = 0; for (let i = 0; i < b.n; i++) { cx += X[3 * (b.p0 + i)]; cz += X[3 * (b.p0 + i) + 2]; } cx /= b.n; cz /= b.n;
  let hi = -1e9; for (let i = 0; i < b.n; i++) { const q = 3 * (b.p0 + i); if (Math.abs(X[q] - cx) < 0.015 && Math.abs(X[q + 2] - cz) < 0.015) hi = Math.max(hi, X[q + 1]); }   // the top under the ram's middle
  const d = (i, j) => { const q = 3 * (b.p0 + i), r = 3 * (b.p0 + j); return Math.hypot(X[q] - X[r], X[q + 1] - X[r + 1], X[q + 2] - X[r + 2]); };
  if (!memo.d0) { let s = 0; for (let i = 0; i < b.n; i++) { let m = 1e9; for (let j = 0; j < b.n; j++) if (j !== i) m = Math.min(m, d(i, j)); s += m; } memo.d0 = s / b.n; }
  const par = Array.from({ length: b.n }, (_, i) => i), find = (i) => { while (par[i] !== i) i = par[i] = par[par[i]]; return i; };
  for (let i = 0; i < b.n; i++) for (let j = i + 1; j < b.n; j++) if (d(i, j) < 1.6 * memo.d0) par[find(i)] = find(j);
  const roots = new Set(); for (let i = 0; i < b.n; i++) roots.add(find(i));
  return { pieces: roots.size, top_mm: f3(hi * 1000, 1) };
}
const clayVerdict = (name, c0, c1) => pass(name + ' (clay control)', c1.pieces === 1 && c1.top_mm < c0.top_mm - 3, `the same press dents the clay ${f3(c0.top_mm - c1.top_mm, 1)} mm and it stays ${c1.pieces} piece (real clay is plastic: dents, never snaps)`);

// ------------------------------------------------------------------------------------------------ 0. A WELD READS THE REAL LOAD
export function weld() {
  const w = new World({ seed: 1, gravity: [0, -G, 0] }), B = breakWorld(w, { substeps: 20 });
  const bar = B.box({ size: [0.2, 0.02, 0.02], at: [0.1, 1, 0], mass: 1, material: 'pine' });
  const wd = B.weld(bar, null, 'pine', { at: [0, 1, 0], normal: [-1, 0, 0], e1: [0, 1, 0], face: [0.02, 0.02] });
  const top = B.box({ size: [0.02, 0.1, 0.02], at: [0.5, 1, 0], mass: 0, material: 'pine' }), low = B.box({ size: [0.02, 0.1, 0.02], at: [0.5, 0.9, 0], mass: 2, material: 'pine' });
  const wt = B.weld(top, low, 'pine', { at: [0.5, 0.95, 0], normal: [0, -1, 0], e1: [1, 0, 0], face: [0.02, 0.02] });
  B.finish(); w.finalize(); w.begin(); w.simulateTo(1);
  const EI = BREAK.pine.E * 0.02 ** 4 / 12, sag = 9.81 * 0.1 * 0.2 / EI * 0.1;   // the joint's turn (M L / E I, L = 0.2) times the half length
  const r = { test: 'weld', cantileverMoment: f3(wd.moment[2], 4), want: f3(9.81 * 0.1, 4), hangTension: f3(wt.force[0], 3), wantT: f3(2 * 9.81, 3), sag_mm: f3((1 - bar.position()[1]) * 1000, 4), wantSag_mm: f3(sag * 1000, 4) };
  out.weld = r;
  pass('a weld reads the bending moment', Math.abs(r.cantileverMoment - r.want) < 0.001 * r.want + 1e-4, `${r.cantileverMoment} N m vs m g L/2 = ${r.want}`);
  pass('a weld reads the pull', Math.abs(r.hangTension - r.wantT) < 0.01, `${r.hangTension} N vs 2 kg x g = ${r.wantT}`);
  pass('a weld bends as stiff as the wood', Math.abs(r.sag_mm - r.wantSag_mm) < 0.15 * r.wantSag_mm, `${r.sag_mm} mm vs M L / E I = ${r.wantSag_mm} mm`);
}

// ------------------------------------------------------------------------------------------------ 1. A PINE STICK SNAPS AT ITS MOR
// Three-point bend, the way MOR is measured: a 12 x 12 mm pine stick, 0.36 m long, on two round supports 0.30 m apart (10 mm steel-rod
// stand-ins), a load at the middle that grows 200 N/s (a dead load, like sand into a bucket hung there) and lets go when it snaps.
export function stick() {
  const w = new World({ seed: 1, gravity: [0, -G, 0] }), B = breakWorld(w, { substeps: 60 });
  B.floor('pine'); const L = 0.30, b = 0.012, h = 0.012, y = 0.2, rate = 200;
  const s = B.stick({ len: 0.36, b, h, at: [0, y, 0], segs: 6 });
  for (const x of [-L / 2, L / 2]) B.R.sphere({ r: 0.005, at: [x, y - h / 2 - 0.005 - 0.0001, 0], mass: 0, material: 'pine' });
  const p = B.press(s.pieces[2], { at: [s.seg / 2, h / 2, 0], dir: [0, -1, 0], to: t => rate * (t - 0.3), mode: 'force', from: 0.3, stopOnBreak: true });
  const cc = clayControl(w, B); B.finish(); cc.make(); w.finalize(); w.begin();
  w.simulateTo(0.3); const c0 = cc.read(); let first = null;
  for (let f = 19; f <= 60 * 3 && !first; f++) { w.simulateTo(f / 60); if (B.R.breaks.length) first = B.R.breaks[0]; }
  w.simulateTo(2.2); const c1 = cc.read();
  const P = PREDICT.threePoint({ b, h, L, ft: BREAK.pine.ft }), load = first ? rate * (first.t - 0.3) : null;
  const r = { test: 'stick', predicted_N: f3(P, 1), snappedAt_N: load && f3(load, 1), ratio: load && f3(load / P, 3), where: first && first.name, why: first && first.why, sigma_MPa: first && f3(first.sigma / 1e6, 1), CLAY: { before: c0, after: c1 } };
  out.stick = r;
  pass('pine stick snaps at its MOR', !!first && first.name === 'stick-joint2' && first.why === 'tension' && Math.abs(r.ratio - 1) < 0.05, `snapped at ${r.snappedAt_N} N in the middle (${r.why}); 4 MOR Z / L = ${r.predicted_N} N (ratio ${r.ratio})`);
  clayVerdict('stick', c0, c1);
}

// ------------------------------------------------------------------------------------------------ 2. A GLASS PANE BREAKS UNDER A LOAD ON ITS MIDDLE
// 250 x 250 x 3 mm annealed glass in a frame (simply supported), a load on its middle growing 200 N/s. Real formula: a simply supported
// plate (Timoshenko / Roark, same area circle) at the first weld's radius, glass at 45 MPa.
export function pane() {
  const w = new World({ seed: 1, gravity: [0, -G, 0] }), B = breakWorld(w, { substeps: 60 });
  B.floor('pine'); const s = 0.25, t = 0.003, rate = 200;
  const pn = B.pane({ w: s, h: s, t, at: [0, 0.5, 0] });
  const p = B.press(pn.hub.body, { at: [0, 0, t / 2], dir: [0, 0, -1], to: tt => rate * (tt - 0.3), mode: 'force', from: 0.3, stopOnBreak: true });
  const cc = clayControl(w, B); B.finish(); cc.make(); w.finalize(); w.begin();
  w.simulateTo(0.3); const c0 = cc.read(); let first = null, z100 = null, z200 = null;
  for (let f = 19; f <= 60 * 3 && !first; f++) { w.simulateTo(f / 60); if (z100 == null && rate * (f / 60 - 0.3) >= 100) z100 = -pn.hub.body.position()[2]; if (z200 == null && rate * (f / 60 - 0.3) >= 200) z200 = -pn.hub.body.position()[2]; if (B.R.breaks.length) first = B.R.breaks[0]; }
  w.simulateTo(2.2); const c1 = cc.read();
  const pr = PREDICT.pane({ s, t, E: BREAK.glass.E, nu: BREAK.glass.nu, ft: BREAK.glass.ft, r0: pn.rings[0], r1: pn.rings[1] }), load = first ? rate * (first.t - 0.3) : null;
  const k = 100 / (z200 - z100);   // the slope from 100 to 200 N (the first 0.2 mm is the pane seating against its stops)
  const r = { test: 'pane', predicted_N: f3(pr.P, 1), brokeAt_N: load && f3(load, 1), ratio: load && f3(load / pr.P, 3), first: first && first.tag, plateStiffness_Npm: f3(pr.k, 0), simStiffness_Npm: f3(k, 0), stiffRatio: f3(k / pr.k, 3), pieces: pn.pieces.length, welds: pn.welds.length, CLAY: { before: c0, after: c1 } };
  out.pane = r;
  pass('glass pane breaks near the plate formula', !!first && Math.abs(r.ratio - 1) < 0.25, `broke at ${r.brokeAt_N} N; plate theory at 45 MPa says ${r.predicted_N} N (ratio ${r.ratio}; first to go: a ${r.first} weld; theory says ${pr.first})`);
  pass('glass pane is as stiff as the plate formula', Math.abs(r.stiffRatio - 1) < 0.25, `${r.simStiffness_Npm} N/m vs 16 pi D (1+nu) / a^2 (3+nu) = ${r.plateStiffness_Npm} N/m (ratio ${r.stiffRatio})`);
  clayVerdict('pane', c0, c1);
  return { pr, k, load };
}

// ------------------------------------------------------------------------------------------------ 3. A BALL BREAKS THE PANE AT A REAL IMPACT ENERGY
// The EN 356 ball (4.11 kg steel; heavy next to the 0.47 kg pane, so the hit is close to quasi-static) thrown flat at the pane's middle.
// Bisection on its energy: the lowest that breaks. Real formula: E = P^2 / 2k with P and k from the plate (Timoshenko) and glass at 45 MPa.
// The clay control: the test lump dropped from the height that gives it the same energy, onto the same floor: it squashes, one piece.
function hitOnce(E, m = 4.11, frames = 12) {
  const w = new World({ seed: 1, gravity: [0, -G, 0] }), B = breakWorld(w, { substeps: 60 }), s = 0.25, t = 0.003, y0 = 0.5;
  const r = Math.cbrt(m / (7850 * 4 / 3 * Math.PI)), v = Math.sqrt(2 * E / m);
  const pn = B.pane({ w: s, h: s, t, at: [0, y0, 0] });
  const ball = B.ball({ r, at: [0, y0, t / 2 + r + 0.002], v: [0, 0, -v], material: 'steel', mass: m });
  B.finish(); w.finalize(); w.begin();
  const E0 = B.R.energyTotal(G);
  for (let f = 1; f <= frames; f++) w.simulateTo(f / 60);
  return { broken: B.R.breaks.length, E0, E1: B.R.energyTotal(G), pieces: pn.pieces.length, hash: w.hash(), w, B, pn };
}
export function hit() {
  let lo = 0.1, hi = 0.6;
  for (let i = 0; i < 6; i++) { const mid = (lo + hi) / 2; if (hitOnce(mid).broken) hi = mid; else lo = mid; }
  const pr = PREDICT.pane({ s: 0.25, t: 0.003, E: BREAK.glass.E, nu: BREAK.glass.nu, ft: BREAK.glass.ft, r0: 0.016, r1: 0.045 });
  // the same energy into the clay control: the lump dropped from h = E / (m g)
  const L = take('test lump'), [sx, sy, sz] = L.size, mc = 1500 * sx * sy * sz, hDrop = hi / (mc * G);
  const w = new World({ seed: 1, gravity: [0, -G, 0] }), floor = w.plane({ n: [0, 1, 0], d: 0, friction: 0.6 });
  const c = STOCK.playdough(w, lump(sx, sy, sz, [0, L.lift + hDrop, 0]), { dial: 'clay', colliders: [floor], cells: [10, 6, 10], radius: 0.001, substeps: 60, mass: mc });
  STOCK.dent(c, { real: 'modelling clay' }); const memo = {}; w.finalize(); w.begin(); readClay(w, c, memo); w.simulateTo(1.0);
  const after = readClay(w, c, memo);
  const r = { test: 'hit', ball_kg: 4.11, breaksAbove_J: f3(hi, 3), survivesBelow_J: f3(lo, 3), predicted_J: f3(pr.E, 3), ratio: f3((lo + hi) / 2 / pr.E, 3), CLAY: { dropped_mm: f3(hDrop * 1000, 1), pieces: after.pieces, top_mm: after.top_mm } };
  out.hit = r;
  pass('a ball breaks the pane at a real impact energy', Math.abs(r.ratio - 1) < 0.25, `breaks between ${r.survivesBelow_J} and ${r.breaksAbove_J} J; plate theory P^2 / 2k = ${r.predicted_J} J (ratio ${r.ratio})`);
  pass('hit (clay control)', after.pieces === 1, `the clay given the same ${r.breaksAbove_J} J (dropped ${r.CLAY.dropped_mm} mm) lands in ${after.pieces} piece, top ${after.top_mm} mm (was ${f3((L.lift + sy) * 1000, 1)})`);
}

// ------------------------------------------------------------------------------------------------ 4. A BRICK PIER CRACKS AT ITS BASE JOINT
// One brick wide (UK 215 x 102.5 x 65, 10 mm lime joints), 10 courses, stack bonded on a footing, pushed sideways at the top course by a
// load growing 100 N/s. Real formula: a cantilever's base bed joint opens when F H / Z - W / A = the mortar's flexural bond strength.
export function pier() {
  const w = new World({ seed: 1, gravity: [0, -G, 0] }), B = breakWorld(w, { substeps: 40 });
  B.floor('pine'); const nc = 10, rate = 100;
  const wl = B.wall({ bricks: 1, courses: nc, at: [0, 0.1, 0], bond: 'stack' });
  for (const c of wl.cells[nc - 1]) B.press(c, { at: [0, 0, 0], dir: [1, 0, 0], to: t => rate * (t - 0.3) / 2, mode: 'force', from: 0.3, stopOnBreak: true });
  const cc = clayControl(w, B); B.finish(); cc.make(); w.finalize(); w.begin();
  w.simulateTo(0.3); const c0 = cc.read(); let first = null;
  for (let f = 19; f <= 60 * 3 && !first; f++) { w.simulateTo(f / 60); if (B.R.breaks.length) first = B.R.breaks[0]; }
  w.simulateTo(2.2); const c1 = cc.read();
  const W = wl.cells.flat().reduce((a, c) => a + c.mass, 0) * G, H = (nc - 0.5) * wl.cp;
  const P = PREDICT.pierCrack({ l: 0.215, d: wl.BD, H, W, ft: BREAK['lime mortar'].ft }), load = first ? rate * (first.t - 0.3) : null;
  const r = { test: 'pier', predicted_N: f3(P, 1), crackedAt_N: load && f3(load, 1), ratio: load && f3(load / P, 3), where: first && first.tag, why: first && first.why, CLAY: { before: c0, after: c1 } };
  out.pier = r;
  pass('brick pier cracks at the base mortar joint', !!first && first.tag === 'base' && Math.abs(r.ratio - 1) < 0.15, `cracked at ${r.crackedAt_N} N at the ${r.where} joint (${r.why}); (f_bond + W/A) Z / H = ${r.predicted_N} N (ratio ${r.ratio})`);
  clayVerdict('pier', c0, c1);
}

// ------------------------------------------------------------------------------------------------ 5. A BRICK WALL CRACKS ALONG THE MORTAR FIRST
// 4 bricks x 8 courses in running bond, lime mortar, on a footing in two halves; the right half SETTLES 2 mm/s (a sinking foundation, the
// commonest way real walls crack). Real: lime mortar (0.1 MPa bond) is ~30x weaker than the brick (3.4 MPa MOR), so the wall cracks along
// its joints in a stair-step climbing away from the sinking end, and the bricks stay whole.
export function wall(mortar = 'lime mortar') {
  const w = new World({ seed: 1, gravity: [0, -G, 0] }), B = breakWorld(w, { substeps: 30 }), nc = 8, sink = 0.002;
  B.floor('pine'); const y0 = 0.12, wl = B.wall({ bricks: 4, courses: nc, at: [-0.45, y0, 0], mortar, split: 4 });
  const f2 = wl.footing2, fy = y0 - 0.05, fx = f2.init[0];
  B.press(f2, { dir: [0, -1, 0], to: t => -fy + sink * Math.max(0, t - 0.3), k: 1e10, mode: 'both' });
  B.press(f2, { dir: [1, 0, 0], to: () => fx, k: 1e10, mode: 'both' }); B.press(f2, { dir: [0, 0, 1], to: () => 0, k: 1e10, mode: 'both' });
  const cc = clayControl(w, B); B.finish(); cc.make(); w.finalize(); w.begin();
  w.simulateTo(0.3); const c0 = cc.read(); w.simulateTo(3.3); const c1 = cc.read();
  const order = B.R.breaks.map(b => b.tag), firstBrick = order.indexOf('brick'), mortarFirst = firstBrick < 0 ? order.length : firstBrick;
  const rows = B.R.welds.filter(x => x.broken).map(x => Math.floor((x.at[1] - y0) / wl.cp + 0.01)), highest = Math.max(...rows);
  const r = { test: 'wall', mortar, sank_mm: f3((fy - f2.position()[1]) * 1000, 2), breaks: order.length, bricksBroken: order.filter(t => t === 'brick').length, mortarBeforeFirstBrick: mortarFirst, crackReachesCourse: highest + 1,
    firstCrack_s: B.R.breaks.length ? f3(B.R.breaks[0].t, 3) : null, order: order.slice(0, 24).join(' '), CLAY: { before: c0, after: c1 } };
  out.wall = r;
  pass('brick wall cracks along the mortar, not the bricks', r.breaks >= 8 && r.bricksBroken === 0, `the footing sank ${r.sank_mm} mm: ${r.breaks} mortar joints opened, ${r.bricksBroken} bricks broke`);
  pass('the crack climbs (a stair-step)', r.crackReachesCourse >= 5, `the crack reaches course ${r.crackReachesCourse} of ${nc}`);
  clayVerdict('wall', c0, c1);
}

// ------------------------------------------------------------------------------------------------ 6. THINGS TOPPLE PAST THEIR BASE
// A pine board on an axle tilted 1 deg/s by a motor; on it (pine on pine, mu_s 0.40 from touch.mjs): a tall block 5 x 20 cm, a stack of four
// 5 cm cubes (20 cm, not glued), a squat block 15 x 5 cm. Real: a box tips at atan(b / h) if mu > b / h, else it slides first at atan(mu).
export function tip() {
  const w = new World({ seed: 1, gravity: [0, -G, 0] }), B = breakWorld(w, { substeps: 20 }), rad = Math.PI / 180, degps = 1;
  B.floor('pine'); const bh = 0.03, y0 = 0.4;
  const board = B.box({ size: [0.9, bh, 0.25], at: [0, y0, 0], mass: 5, material: 'pine' });
  B.R.axle(board, { axis: [0, 0, 1] }); B.R.motor(board, { speed: t => (t < 0.5 ? 0 : degps * rad), torque: 500 });
  const top = y0 + bh / 2, things = [];
  const blk = (name, x, size) => { const b = B.box({ size, at: [x, top + size[1] / 2 + 0.0003, 0], material: 'pine' }); things.push({ name, b, size, x0: x }); };
  blk('tall', -0.25, [0.05, 0.2, 0.08]); blk('squat', 0.25, [0.15, 0.05, 0.08]);
  const stack = []; for (let i = 0; i < 4; i++) stack.push(B.box({ size: [0.05, 0.05, 0.08], at: [0.0, top + 0.025 + i * 0.0503 + 0.0003, 0], material: 'pine' }));
  things.push({ name: 'stack', b: stack[0], x0: 0 });
  const cc = clayControl(w, B); B.finish(); cc.make(); w.finalize(); w.begin();
  const ang = (b) => { const q = b.quaternion(); return 2 * Math.atan2(q[2], q[3]) / rad; }, res = {};
  w.simulateTo(0.3); const c0 = cc.read();
  for (let f = 1; f <= 60 * 30; f++) { w.simulateTo(f / 60); const A = B.R.angle(board) / rad;
    for (const t of things) { if (res[t.name + ' tips'] == null && Math.abs(ang(t.b) - A) > 0.5) res[t.name + ' tips'] = f3(A, 2);
      const P = t.b.position(), along = P[0] * Math.cos(A * rad) + (P[1] - y0) * Math.sin(A * rad); if (res[t.name + ' slides'] == null && Math.abs(along - t.x0) > 0.003) res[t.name + ' slides'] = f3(A, 2); }
    if (A > 28) break; }
  const c1 = cc.read(), mu = pair('pine', 'pine').ms, T = PREDICT.tip({ b: 0.05, h: 0.2, mu }), S = PREDICT.tip({ b: 0.15, h: 0.05, mu });
  const r = { test: 'tip', ...res, predictTallTip: f3(T.tip, 2), predictSquatSlide: f3(S.slide, 2), CLAY: { before: c0, after: c1 } };
  out.tip = r;
  pass('a tall block topples at atan(b/h)', Math.abs(res['tall tips'] - T.tip) < 0.75 && !(res['tall slides'] < res['tall tips']), `tips at ${res['tall tips']} deg (first slid at ${res['tall slides'] ?? 'never'}); atan(5/20) = ${r.predictTallTip}`);
  pass('a stack of four topples together at atan(b/h)', Math.abs(res['stack tips'] - T.tip) < 0.75, `tips at ${res['stack tips']} deg; atan(5/20) = ${r.predictTallTip}`);
  pass('a squat block slides first, at atan(mu)', Math.abs(res['squat slides'] - S.slide) < 1.0 && !(res['squat tips'] < res['squat slides']), `slides at ${res['squat slides']} deg; atan(0.40) = ${r.predictSquatSlide}; would only tip at ${f3(S.tip, 1)}`);
  clayVerdict('tip', c0, c1);
}

// ------------------------------------------------------------------------------------------------ 7. NO ENERGY IS MADE WHEN THINGS BREAK

// body after the break must not exceed what the ball brought.
export function ledger() {
  const a = hitOnce(0.5, 4.11, 30);
  const r = { test: 'ledger', broken: a.broken, before_J: f3(a.E0, 4), after_J: f3(a.E1, 4) };
  out.ledger = r;
  pass('breaking makes no energy', a.broken > 0 && a.E1 <= a.E0 + 1e-6, `${a.broken} welds broke; energy ${r.before_J} J before, ${r.after_J} J after (gravity included)`);
}

// ------------------------------------------------------------------------------------------------ 8. SAME EVERY TIME, AND SCRUBBABLE
export function scrub() {
  const a = hitOnce(0.5, 4.11, 30), b = hitOnce(0.5, 4.11, 30);
  const w = a.w; w.simulateTo(0.1); w.simulateTo(0.5); const back = w.hash(); w.simulateTo(0.2); w.simulateTo(0.5); const again = w.hash();
  const r = { test: 'scrub', runA: a.hash, runB: b.hash, scrubbed: back === again };
  out.scrub = r;
  pass('the same break every run', a.hash === b.hash, `two runs hash ${a.hash} / ${b.hash}`);
  pass('scrubbing back un-breaks and re-breaks the same', back === again, `0.5 s -> 0.2 s -> 0.5 s gives the same hash`);
}

const ALL = { weld, stick, pane, hit, pier, wall, tip, ledger, scrub };
if (import.meta.url === `file://${process.argv[1]}`) {
  const which = process.argv[2] || 'all';
  for (const [k, f] of Object.entries(ALL)) if (which === 'all' || which === k) { const t0 = Date.now(); f(); console.log(JSON.stringify({ ...out[k], seconds: f3((Date.now() - t0) / 1000, 1) })); }
  console.log(verdict.join('\n'));
  console.log(`${verdict.filter(v => v.startsWith('PASS')).length}/${verdict.length} pass`);
}
