// sewing-test.mjs (Nov 19): two pieces of cotton, the top one hung by its top edge, the second sewn under it along a 2 cm seam,
// and a weight hung on the second. A real 2 cm lockstitch seam at 2.5 mm stitches holds about 146 N (73 N/cm); heavier, it rips.
import { World } from '../../physics/src/index.mjs';
import { STOCK } from '../stock.mjs';
import { MATERIALS } from '../materials.mjs';
import { sewingMachine } from '../sewing.mjs';
function panel(w, h, y0, n = 10) { const P = [], I = [], nx = n, ny = Math.round(n * h / w);   // a vertical sheet in x-y, top edge at y0
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) P.push(-w / 2 + w * i / nx, y0 - h * j / ny, 0);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1; I.push(a, b, d, a, d, c); }
  return { positions: new Float32Array(P), index: new Uint32Array(I) }; }
function test(seamCm) {
  const w = new World({ seed: 1, gravity: [0, -9.81, 0] }), cot = MATERIALS.cotton;
  const top = STOCK.fabric(w, panel(0.2, 0.2, 1.0), { dial: cot.dial, coarse: null, pin: (x, y) => y > 0.999, density: cot.gsm / 1000, radius: 0.002, substeps: 40, wind: 0 });
  const bot = STOCK.fabric(w, panel(0.2, 0.2, 0.82), { dial: cot.dial, coarse: null, pin: () => false, density: cot.gsm / 1000, radius: 0.002, substeps: 40, wind: 0 });   // overlaps the top piece by 2 cm
  const botPins = bot.body.groups.find(g => g.type === 'attach'); if (botPins) botPins.enabled = 0;
  w.finalize(); w.begin(() => {});
  { const bb = bot.body; let sum = 0, n = 0; for (let i = bb.p0; i < bb.p0 + bb.n; i++) if (w.w[i] > 0) { sum += w.w[i]; n++; } for (let i = bb.p0; i < bb.p0 + bb.n; i++) if (w.w[i] === 0) w.w[i] = sum / n; }   // the cloth pins its top row by default: this piece hangs from nothing but the seam
  const m = sewingMachine({ stitch: 2.5 }), seam = m.sew(w, top, bot, [-seamCm / 200, 0.81, 0], [seamCm / 200, 0.81, 0], { reach: 0.012 });
  // THE PULL TESTER (like ASTM D1683's grab test): the second piece's bottom edge is gripped and drawn down slowly, 2 cm a second.
  const b = bot.body; let low = 1e9; for (let i = 0; i < b.n; i++) low = Math.min(low, b.rest[3 * i + 1]); const row = []; for (let i = 0; i < b.n; i++) if (b.rest[3 * i + 1] < low + 1e-6) row.push(b.p0 + i);
  const grip = { type: 'grip', name: 'grip', y: 0, solve(W) { for (const i of row) { W.x[3 * i + 1] = low - this.y; W.w[i] = 0; } } }; b.groups.unshift(grip);
  const rows = []; let firstBreak = null;
  for (let t = 0.05; t <= 3; t += 0.05) { grip.y = Math.max(0, (t - 0.5) * 0.02); w.simulateTo(t, () => {}); const r = seam.report();
    if (r.broken && firstBreak == null) firstBreak = { t: +t.toFixed(2), pulledMm: +(grip.y * 1000).toFixed(1), pullN: r.mostPullN };
    if (r.broken === r.stitches) break; }
  const r = seam.report();
  return { seamCm, strengthN: r.strengthN, stitchesInSim: r.stitches, realStitches: r.realStitches, firstStitchGave: firstBreak, allGone: r.broken === r.stitches, broken: r.broken };
}
for (const cm of [2, 10, 20]) console.log(JSON.stringify(test(cm)));
