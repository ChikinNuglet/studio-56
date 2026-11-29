// rigid.mjs (team Face to Face, Nov 21 2026): solid things that touch stay deterministic and scrubbable like the rest of the engine.
// The real-number tests (books, plank on slats, ramp, gears, cable, drop) are in ../stock/control/touch-test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { World, Rigid } from '../src/index.mjs';

function scene(seed = 1) {
  const w = new World({ seed, gravity: [0, -9.81, 0] }), R = new Rigid(w, { substeps: 12 });
  R.plane({ friction: 0.5 });
  const bs = [];
  for (let i = 0; i < 6; i++) bs.push(R.box({ size: [0.3 - 0.02 * i, 0.04, 0.2], mass: 0.5 + 0.1 * i, at: [0.01 * i, 0.021 + 0.0405 * i, 0], friction: 0.5 }));
  bs.push(R.box({ size: [0.1, 0.1, 0.1], mass: 1, at: [0.6, 0.5, 0], quat: [0.2, 0.1, 0, Math.sqrt(1 - 0.05)], spin: [3, 1, 2], bounce: 0.3 }));
  const g1 = R.box({ size: [0.02, 0.02, 0.01], mass: 0.02, at: [-1, 0.3, 0], touches: false }), g2 = R.box({ size: [0.04, 0.04, 0.01], mass: 0.08, at: [-0.97, 0.3, 0], touches: false });
  R.axle(g1); R.axle(g2); R.gear(g1, g2, { ra: 0.01, rb: 0.02 }); R.motor(g1, { speed: 3, torque: 1 });
  const wt = R.box({ size: [0.05, 0.05, 0.05], mass: 1, at: [-2, 1, 0] }); R.cable(wt, [0, 0.025, 0], null, [-2.2, 2, 0], { length: 1.2, EA: 1.5e5 });
  R.finish(); w.finalize(); w.begin();
  return { w, R, bs };
}
test('rigid: same run, same bits', () => {
  const a = scene(), b = scene();
  a.w.simulateTo(3); b.w.simulateTo(3);
  assert.equal(a.w.hash(), b.w.hash());
});
test('rigid: scrubbing back and forth matches a straight run', () => {
  const a = scene(), b = scene();
  a.w.simulateTo(4);
  b.w.simulateTo(2.5); b.w.simulateTo(1.2); b.w.simulateTo(4);
  assert.equal(a.w.hash(), b.w.hash());
});
test('rigid: a stack stands, nothing NaN', () => {
  const { w, bs } = scene(); w.simulateTo(1); const p = bs.slice(0, 6).map(b => Array.from(b.position())); w.simulateTo(5);
  bs.slice(0, 6).forEach((b, i) => { const q = b.position(); assert.ok(Math.hypot(q[0] - p[i][0], q[1] - p[i][1], q[2] - p[i][2]) < 1e-3); });
  for (const v of w.state) assert.ok(Number.isFinite(v));
});
