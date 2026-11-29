// wet-test.mjs (team The Wringer, builder, Nov 21 2026): things getting WET, against real numbers, with a DRY COPY and the CLAY CONTROL beside

//   tools/node/bin/node lib/stock/control/wet-test.mjs
import fs from 'fs';
import { World, Collider, PLANE } from '../../physics/src/index.mjs';
import { make, MATERIALS } from '../materials.mjs';
import { paper } from '../paper.mjs';
import { elasticaDroop, bendingStiffness } from '../bindery.mjs';
import { wireLoad } from '../electric.mjs';
import { drip, WATER } from '../water.mjs';
import { take } from '../testbox.mjs';
import { limpDroop, ABSORB, soak, bodyKg, darken, wetAlbedo, evaporation, dryTime, swell, film, filmFlux, WET_LOOK, TearGroup, wetPaper, wetLinks } from '../wet.mjs';

const G = 9.81, OUT = {}, log = (k, v) => { OUT[k] = v; console.log(k.padEnd(14), JSON.stringify(v)); }, r3 = v => +(+v).toFixed(3);
const earth = () => new World({ seed: 21, gravity: [0, -G, 0] });

// a towel hanging in the camera's plane: a single-layer grid in x (width) and y (down from the line), z = 0
function vsheet(w, h, nx, top = 1.6) { const ny = Math.round(nx * h / w), P = [], I = [];
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) P.push(-w / 2 + w * i / nx, top - h * j / ny, 0);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1; I.push(a, b, d, a, d, c); }
  return { positions: new Float32Array(P), index: new Uint32Array(I), nx, ny }; }

// ================================ 1. THE TOWEL: does it carry its real weight of water? =================================
const BOX = take('bath towel'), [TW, TH] = BOX.size, gsm = MATERIALS[BOX.material].gsm, kgDry = gsm / 1000 * TW * TH, holds = ABSORB['cotton terry'].holds;
{ const res = {};
  for (const [label, name, w] of [['towel dry', 'cotton terry', 0], ['towel soaked', 'cotton terry', 1], ['clay control', 'modelling clay', 1]]) {
    const world = earth(); let thing;
    if (name === 'modelling clay') { const s = { positions: new Float32Array([-0.05, 0, -0.05, 0.05, 0, -0.05, 0.05, 0, 0.05, -0.05, 0, 0.05, -0.05, 0.1, -0.05, 0.05, 0.1, -0.05, 0.05, 0.1, 0.05, -0.05, 0.1, 0.05]),
      index: new Uint32Array([0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7]) }; thing = make(world, name, s); }
    else thing = make(world, name, vsheet(TW, TH, 10), { coarse: null });
    world.finalize(); const before = bodyKg(world, thing); soak(world, thing, w, name); const after = bodyKg(world, thing);
    res[label] = { engineKgDry: r3(before), engineKg: r3(after), expect: r3(name === 'modelling clay' ? before : kgDry * (1 + holds * w)) }; }
  res.real = { kgDry: r3(kgDry), soakedKg: r3(kgDry * (1 + holds)), range: ABSORB['cotton terry'].range.map(h => r3(kgDry * (1 + h))), note: '0.7 x 1.4 m bath towel at 550 g/m2; holds 2.84-4.0 g/g (patents)' };
  log('towelWeight', res); }

// ================================ 2. THE TOWEL IN THE WIND (5 m/s, steady), pinned along its top edge =================================
// Real balance for a flat plate hinged at the top: the wind's push on it (0.5 rho Cd v^2 A, Cd 1.17 a flat plate, the same constant fire.mjs uses)
// against its weight: tan(angle) = push / (m g). A heavy wet towel hangs much nearer straight down.
{ const v = BOX.wind, rhoAir = 1.204, Cd = 1.17, coef = 0.5 * rhoAir * Cd * v, A = TW * TH, res = {}, frames = {};
  const predict = kg => Math.atan(0.5 * rhoAir * Cd * v * v * A / (kg * G)) * 180 / Math.PI;
  const run = (label, name, w, o) => { const world = earth(), top = 1.6;
    const thing = make(world, name, vsheet(TW, TH, 10, top), { coarse: null, pin: (x, y) => y > top - 1e-4, wind: coef, drag: 0, gravity: 1, bend: 2, substeps: 16, ...o });
    world.setWind({ dir: [0, 0, 1], strength: v, base: 1, swirl: 0 });   // square on to the towel (it hangs in x-y): it swings out along z world.windOpts.terms.forEach(t => { t.a = 0; });
    world.finalize(); if (o && o.naive) { const b = thing.body; for (let i = 0; i < b.n; i++) world.w[b.p0 + i] /= (1 + holds * w); } else soak(world, thing, w, name);
    const b = thing.body, nx = 10, ny = 20, ang = [], snaps = [];
    world.begin(() => {}); for (let s = 1; s <= 32; s++) { world.simulateTo(s * 0.5, () => {});
      let bx = 0, by = 0; for (let i = 0; i <= nx; i++) { const o3 = 3 * (b.p0 + ny * (nx + 1) + i); bx += world.x[o3 + 2]; by += world.x[o3 + 1]; } bx /= nx + 1; by /= nx + 1;
      if (s > 12) ang.push(Math.atan2(bx, top - by) * 180 / Math.PI);
      if (s === 32) { const col = []; for (let j = 0; j <= ny; j++) { const o3 = 3 * (b.p0 + j * (nx + 1) + nx / 2); col.push([r3(world.x[o3 + 2]), r3(world.x[o3 + 1])]); } snaps.push(col); } }
    const mean = ang.reduce((a, c) => a + c, 0) / ang.length, kg = bodyKg(world, thing) + (kgDry * (1 + holds * w)) * (nx + 1) / ((nx + 1) * (ny + 1));
    res[label] = { angleDeg: +mean.toFixed(1), swingDeg: +(Math.max(...ang) - Math.min(...ang)).toFixed(1), predictDeg: +predict(kgDry * (1 + holds * w)).toFixed(1), kg: r3(kgDry * (1 + holds * w)) };
    frames[label] = snaps[0]; };
  run('dry', 'cotton terry', 0); run('soaked', 'cotton terry', 1);
  // THE FINDING: the shelf fabric's own settings (air drag 0.92 pulling velocity toward the wind, gravity 0.74) do not know weight.
  // Heavier by mass alone ('naive'), it still blows like a dry towel. soak() scales those two with the weight.
  const stock = { wind: 3, drag: 0.92, gravity: 0.74 };
  run('stock dry', 'cotton terry', 0, stock); run('stock naive soaked', 'cotton terry', 1, { ...stock, naive: true }); run('stock soak()', 'cotton terry', 1, stock);
  log('towelWind', res); OUT.towelShapes = frames; }

// ================================ 3. ON THE LINE: a 3 m clothesline, dry towel vs soaked (wireLoad, electric.mjs) =================================
{ const line = { span: 3, sag: 0.02, kgPerM: 0.02, EA: 3e5 };   // ESTIMATE: a 4 mm plastic-coated washing line (not looked up: logged)
  log('clothesline', { line, dry: wireLoad(line, kgDry), soaked: wireLoad(line, kgDry * (1 + holds)), spun: wireLoad(line, kgDry * (1 + ABSORB['cotton terry'].spun)) }); }

// ================================ 4. PAPER: limp, weak, and it cockles =================================
const P = ABSORB['printer paper'];
{ // (a) held out level: the testing box's paper strip, the elastica with the bindery's real bending law
  const s = take('paper strip'), B = bendingStiffness(s.gsm ?? 80), wDry = 0.080 * G, wWet = 0.080 * (1 + P.holds) * G;
  log('paperDroop', { real: s.realDroop, dryBindery: r3(elasticaDroop(s.length, wDry, B)), dry: r3(limpDroop(s.length, wDry, B)), wet: r3(limpDroop(s.length, wWet, B * P.stiffWet)), wetWeightOnly: r3(limpDroop(s.length, wWet, B)), clayControl: 'holds 0: its strip droops the same wet',  note: 'wet: stiffness x0.05 (estimate = strength ratio), weight x2.2' });
  OUT.stripShapes = { dry: limpDroop(s.length, wDry, B, 40, 300000, true).filter((_, i) => i % 4 === 0), wet: limpDroop(s.length, wWet, B * P.stiffWet, 40, 300000, true).filter((_, i) => i % 4 === 0) }; }
{ // (b) a 15 mm strip (the ISO 1924 tensile width) holding a bucket that fills with water; when does it tear?
  const TS = take('tear strip'), strip = (name, wet) => { const world = earth(), rows = 11, L = TS.length, W = TS.width, n = 2 * rows, rest = new Float64Array(3 * n), inv = new Float64Array(n);
    const pm = 0.080 * L * W / n; for (let j = 0; j < rows; j++) for (let c = 0; c < 2; c++) { const i = 2 * j + c; rest[3 * i] = c * W; rest[3 * i + 1] = 1 - L * j / (rows - 1); inv[i] = j === 0 ? 0 : 1 / pm; }
    const body = world.addBody({ kind: 'strip', name: 'strip', n, rest, invMass: inv, radius: 0.0005, substeps: 128, colliders: [], drag: 0.3, gravity: 1 }), p0 = body.p0;
    const ids = [], len = [], str = [], S = 25 * 80 * W;   // tensile index across the grain 25 N m/g (bindery.mjs, an 80 gsm listing) x gsm x width = 30 N
    for (let j = 0; j < rows - 1; j++) for (let c = 0; c < 2; c++) { ids.push(p0 + 2 * j + c, p0 + 2 * (j + 1) + c); len.push(L / (rows - 1)); str.push(S / 2); }
    for (let j = 0; j < rows; j++) { ids.push(p0 + 2 * j, p0 + 2 * j + 1); len.push(W); str.push(Infinity); }
    const comp = (L / (rows - 1)) / (5000 * 80 * W / 2);   // ESTIMATE: tensile stiffness index ~5 kN m/g (not looked up)
    const tg = new TearGroup(new Int32Array(ids), len, str, comp); body.groups.push(tg); world.finalize(); if (wet) tg.wet(name, 1);
    const expect = S * (wet ? (ABSORB[name].strengthWet ?? 1) : 1) / G, rate = expect / 4, b0 = p0 + 2 * (rows - 1); let tornAt = null, kg = 0;
    world.begin(() => {}); for (let k = 1; k <= 600 && tornAt === null; k++) { kg = 0.002 + rate * k / 60; world.w[b0] = world.w[b0 + 1] = 2 / kg;
      world.simulateTo(k / 60, () => {}); if (tg.torn.some(t => t)) tornAt = kg; }
    return { tornAtKg: tornAt === null ? null : r3(tornAt), expectKg: r3(expect) }; };
  log('paperTear', { dry: strip('printer paper', false), wet: strip('printer paper', true), clayControlWet: strip('modelling clay', true), note: 'clay control: same strip, the clay\'s water numbers (holds 0): wetting must change nothing' }); }
{ // (c) a sheet lying on the table, a 6 cm circle of water in its middle: the wet fibres grow 1% and go soft, the dry ring holds them in -> it cockles
  // layer 1 mm (the roll's default 3 mm makes the sheet 30x too thick to bend, and a 3 mm-thick sheet does not buckle at 1%: found Nov 21);
  // a real sheet is never perfectly flat: every copy (dry, wet, clay) is made with the same 0.5 mm rise in the middle, so the wet one has a way to go.
  const sheet = (name, wet) => { const world = earth(), floor = new Collider(PLANE, { n: [0, 1, 0], d: -0.0016, friction: 0.5 });
    const Pp = paper(world, { size: [0.2, 0.15], dial: 'paper', colliders: [floor], seed: 4, substeps: 24, layer: 0.001 }); const tg = wetPaper(Pp);
    { const rr = Pp.body.rest; for (let i = 0; i < Pp.body.n; i++) { const d = Math.hypot(rr[3 * i] - 0.1, rr[3 * i + 2]); if (d < 0.03) rr[3 * i + 1] += 0.0005 * Math.cos(d / 0.03 * Math.PI / 2) ** 2; } }
    world.finalize();
    const R = 0.03, cx = 0.1, wetAt = (x, y, z) => (wet ? Math.max(0, Math.min(1, (R - Math.hypot(x - cx, z)) / 0.004)) : 0);
    world.begin(() => {}); wetLinks(world, tg, name, wetAt); world.simulateTo(2.0, () => {});
    const top = Pp.top(world); let inMax = -1, outMax = -1; const prof = [];
    for (let q = 0; q < top.length / 3; q++) { const x = top[3 * q], y = top[3 * q + 1], z = top[3 * q + 2]; if (Math.hypot(x - cx, z) < R) inMax = Math.max(inMax, y); else outMax = Math.max(outMax, y); }
    const nx = Pp.nx, nz = Pp.nz, mid = Math.round(nz / 2); for (let i = 0; i <= nx; i++) { const q = mid * (nx + 1) + i; prof.push([r3(top[3 * q]), +(top[3 * q + 1] * 1000).toFixed(2)]); }
    return { bumpMm: +(inMax * 1000).toFixed(2), restMm: +(outMax * 1000).toFixed(2), profile: prof }; };
  const L = 0.06, est = (2 / Math.PI) * L * Math.sqrt(P.grow);
  const res = { dry: sheet('printer paper', false), wet: sheet('printer paper', true), clayControl: sheet('modelling clay', true), estimateMm: +(est * 1000).toFixed(2),
    note: 'estimate: the 1% extra length of a 6 cm span taken up as one half-sine bump, A = (2/pi) L sqrt(grow). No measured cockle height was found.' };
  log('paperCockle', { dry: res.dry.bumpMm, wet: res.wet.bumpMm, wetRing: res.wet.restMm, clay: res.clayControl.bumpMm, estimateMm: res.estimateMm }); OUT.cockle = res; }

// ================================ 5. WOOD: darker, and wider across the grain =================================
{ const pine = '#c89b63', board = { T: 0.140, R: 0.019 }, a = ABSORB['pine'];
  log('wood', { dry: pine, wet: darken(pine, 1), damp: darken(pine, 0.5), albedo: { dry: 0.5, wet: r3(wetAlbedo(0.5)) },
    swellTo29mm: { T: +(swell('pine', board, a.mc0, 0.29).T * 1000).toFixed(2), R: +(swell('pine', board, a.mc0, 0.29).R * 1000).toFixed(2) },
    soakedPast: { note: 'past 29% (FSP) the water fills the cells and the board grows no more', T: +(swell('pine', board, a.mc0, 1.0).T * 1000).toFixed(2) },
    clayControl: { swell: 0, colourFilmOnly: darken('#b9a27a', 1) } }); }

// ================================ 6. DRYING (20 C, 50% RH; still air, and a 2 m/s breeze on the line) =================================
{ const still = { T: 20, RH: 0.5, v: 0 }, breeze = { T: 20, RH: 0.5, v: 2 }, h = s => +(s / 3600).toFixed(2), area = 2 * TW * TH;
  const tw = w => ({ kgDry, kgWater: kgDry * holds * w, area });
  const A4 = 0.21 * 0.297, pDry = 0.080 * A4;
  log('drying', { evapKgM2h: { still: r3(evaporation(still) * 3600), breeze: r3(evaporation(breeze) * 3600) },
    towelHours: { soakedStill: h(dryTime(tw(1), still)), soakedBreeze: h(dryTime(tw(1), breeze)), wrungStill: h(dryTime(tw(0.5), still)), spunStill: h(dryTime(tw(0.18), still)), spunBreeze: h(dryTime(tw(0.18), breeze)) },
    paperA4Min: +(dryTime({ kgDry: pDry, kgWater: pDry * P.holds, area: 2 * A4 }, still, undefined, 1) / 60).toFixed(1),
    note: 'no measured towel or page drying time found to check against (logged)' });
  // the curve for the still: towel spun, in a breeze, every 10 min
  const st = tw(0.18), curve = []; for (let t = 0; t <= 3600; t += 120) { curve.push([t / 3600, r3(st.kgWater)]); for (let k = 0; k < 12; k++) { const E = evaporation(breeze); const crit = 0.1 * kgDry; st.kgWater = Math.max(0, st.kgWater - E * area * (st.kgWater > crit ? 1 : st.kgWater / crit) * 10); } }
  OUT.dryCurve = curve; }

fs.writeFileSync((fs.mkdirSync(new URL('./out/', import.meta.url), { recursive: true }), new URL('./out/wet.json', import.meta.url)), JSON.stringify(OUT));
console.log('wrote control/out/wet.json');
