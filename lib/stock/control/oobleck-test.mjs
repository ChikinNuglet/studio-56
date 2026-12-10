// oobleck-test.mjs (Nov 19): does Studio 56's oobleck do what real oobleck does? Three tests, each beside modelling clay (the control):
//  1. SLUMP: a 10 cm cube left alone for 2 s. Real oobleck slumps into a puddle; clay keeps its shape.
//  2. SLOW: a 1 kg ball set down on top, no speed. Real oobleck lets it sink in; clay holds it near the top.
//  3. FAST: the same ball hitting at 4 m/s. Real oobleck jams and stops it near the top (then lets it sink once it stops).
import { World, Collider, PLANE } from '../../physics/src/index.mjs';
import { STOCK } from '../stock.mjs';
import { oobleck } from '../oobleck.mjs';
import { box } from '../materials.mjs';
import { take } from '../testbox.mjs';   // every size and weight comes out of the testing box
const LUMP = take('test lump'), TUB = take('oobleck tub'), BALL = take('army ball'), SPEED = take('press speeds');
const S = LUMP.size[0], N = 10, SUB = +(process.env.SUB || 60);
function run(kind, test, dial) {
  const w = new World({ seed: 1, gravity: [0, -9.81, 0] }), floor = new Collider(PLANE, { n: [0, 1, 0], d: 0, friction: 0.8 });
  const walls = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]].map(n => new Collider(PLANE, { n, d: -TUB.half, friction: 0.3 }));   // a tub: 14 cm across
  const cols = test === 'slump' ? [floor] : [floor, ...walls], lump = box([S, S * 0.6, S], [0, S * 0.3 + 0.01, 0])   /* made 1 cm up: the cage sticks out ~3 mm past the shape, and a cage born inside the floor is thrown out of it */, opts = { colliders: cols, cells: [N, 6, N], radius: 0.001, substeps: SUB };
  const thing = kind === 'clay' ? STOCK.playdough(w, lump, { ...opts, dial: 'clay', mass: 1500 * S * S * 0.6 * S }) : oobleck(w, lump, { ...opts, dial });
  if (kind === 'clay') STOCK.dent(thing, { real: 'modelling clay' });
  const R = BALL.r; let top = -1e9; for (let i = 0; i < thing.body.n; i++) top = Math.max(top, thing.body.rest[3 * i + 1]);
  if (test === 'slump') { w.finalize(); w.begin(() => {}); const rows = [];
    for (const t of [0.05, 0.1, 0.2, 0.5, 1, 2]) { w.simulateTo(t, () => {}); const b = thing.body; let hi = -1e9; for (let i = 0; i < b.n; i++) hi = Math.max(hi, w.x[3 * (b.p0 + i) + 1]); rows.push(+(hi * 1000).toFixed(1)); }
    return { kind: kind + (dial ? ' ' + dial : ''), test, 'heightMm@0.05..2s': rows }; }
  // THE PRESS (the clay control's method, control-test.mjs): a 1-inch ball pushed down into the surface at a set speed; we read how hard it pushes back.
  const b = thing.body, c = [0, top + R + 0.002, 0], speed = test === 'fast' ? SPEED.fast : SPEED.slow; let F = 0, on = true, settled = 0;
  b.groups.push({ type: 'press', name: 'press', solve(W) { if (!on) return; const x = W.x, wt = W.w, sdt = W.sdt; let imp = 0;
    for (let i = b.p0; i < b.p0 + b.n; i++) { const q = 3 * i, dx = x[q] - c[0], dy = x[q + 1] - c[1], dz = x[q + 2] - c[2], d = Math.hypot(dx, dy, dz), pen = R - d; if (pen <= 0 || d < 1e-12 || !wt[i]) continue;
      x[q] += dx / d * pen; x[q + 1] += dy / d * pen; x[q + 2] += dz / d * pen; imp += (1 / wt[i]) * pen * (-dy / d); }
    F += imp / (sdt * sdt); } });
  w.finalize(); w.begin(() => {}); w.simulateTo(0.4, () => {});   // let it settle first (oobleck slumps a little meanwhile)
  { let hi = -1e9; for (let i = 0; i < b.n; i++) hi = Math.max(hi, w.x[3 * (b.p0 + i) + 1]); c[1] = hi + R + 0.001; settled = hi; }
  const fps = w.rate, out = {}; let t = 0.4, depth = 0, want = [0.005, 0.01, 0.015, 0.02];
  for (let k = 0; depth < 0.021; k++) { t += 1 / fps; depth = Math.min(0.021, speed * (t - 0.4)); c[1] = settled + R + 0.001 - depth; F = 0; w.simulateTo(t, () => {});
    const f = F / b.substeps; for (const d of want) if (depth >= d && out[d] == null) out[d] = Math.round(f); }
  // then HOLD still for half a second: does the push-back stay (clay) or melt away (oobleck lets go once you stop)?
  let held = 0; for (let k = 0; k < fps / 2; k++) { t += 1 / fps; F = 0; w.simulateTo(t, () => {}); held = F / b.substeps; }
  return { kind: kind + (dial ? ' ' + dial : ''), test: test + ' (' + speed + ' m/s)', pushBackN_at_5_10_15_20mm: want.map(d => out[d]), afterHoldingStillN: Math.round(held) };
}
for (const test of ['slump', 'slow', 'fast']) for (const [k, d] of [['clay'], ['oobleck', 'classic'], ['oobleck', 'watery'], ['oobleck', 'thick']]) console.log(JSON.stringify(run(k, test, d)));
