
//  1. its WEIGHT: the table's area x 7850 kg/m3 matches the weight in its own name (W8x31 = 31 lb/ft) or the supplier's kg/m (within 3%)
//  2. its SHAPE: the plain boxes it is drawn from (schematic: no fillets, square flanges) hold the table's area within 12%
//  3. in the ENGINE: a 0.3 m piece made of 'steel' weighs area x length x 7850, dropped on a floor it stays put and stays sane
// Run: tools/node/bin/node lib/stock/control/sections-test.mjs
import { World, Collider, PLANE } from '../../physics/src/index.mjs';
import { SECTIONS, section, sectionMesh, hardware, HARDWARE } from '../sections.mjs';
import { make, volumeOf } from '../materials.mjs';
const LBFT = 1.48816, out = [];   // 1 lb/ft = 1.48816 kg/m
for (const kind of Object.keys(SECTIONS)) for (const mark of Object.keys(SECTIONS[kind].marks)) {
  const s = section(kind, mark), r = { name: s.name, kgm: s.kgm };
  if (kind === 'PL') { r.ok = s.t > 0; out.push(r); continue; }
  const named = s.lbPerFt ? s.lbPerFt * LBFT : s.kgmTable; if (named) { r.named = +named.toFixed(3); r.weightOff = +((s.kgm - named) / named * 100).toFixed(2); }
  const boxA = s.rects().reduce((a, q) => a + q[2] * q[3], 0); r.shapeOff = +((boxA - s.A) / s.A * 100).toFixed(2);
  const w = new World({ seed: 1, gravity: [0, -9.81, 0] }), floor = new Collider(PLANE, { n: [0, 1, 0], d: 0, friction: 0.6 });
  const mesh = sectionMesh(s, 0.3), lift = Math.max(s.d || s.t, s.b || 0) / 2000 + 0.01; for (let i = 1; i < mesh.positions.length; i += 3) mesh.positions[i] += lift;
  const t = make(w, 'steel', mesh, { colliders: [floor] }); w.finalize(); w.begin(() => {}); w.simulateTo(1, () => {});
  const b = t.body; let minY = 1e9, bad = false; for (let i = 0; i < b.n; i++) { const y = w.x[3 * (b.p0 + i) + 1]; if (y !== y) bad = true; minY = Math.min(minY, y); }
  r.kg = +t.kg.toFixed(4); r.expectKg = +(boxA * 1e-6 * 0.3 * 7850).toFixed(4); r.lowest = +minY.toFixed(4);
  r.ok = (named == null || Math.abs(r.weightOff) < 3) && Math.abs(r.shapeOff) < 12 && Math.abs(r.kg - r.expectKg) < 1e-3 + r.expectKg * 0.01 && !bad && minY > -0.01;
  out.push(r); }
for (const h of Object.keys(HARDWARE)) { const x = hardware(h); out.push({ name: 'hardware ' + h + ' ' + x.mark, ok: !!x.source }); }
// dial: 0 is the smallest, 1 the largest, a mark by name or without its letters
const dial = [section('W', 0).name, section('W', 1).name, section('L', 'L20x20x3').name, section('C', '6x8.2').name];
out.push({ name: 'dial', got: dial, ok: dial.join() === 'W8x13,W12x106,L20x20x3,C6x8.2' });
for (const r of out) console.log(JSON.stringify(r));
console.log(out.filter(r => r.ok).length + ' of ' + out.length + ' ok');
