// The cape behaves like a cape: trails when running, flares on jumps, settles, flutters in wind.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { World, adapters as A } from '../src/index.mjs';
import { capeSheet } from './scene.mjs';

function rig(seed = 1, wind = null) {
  const w = new World({ gravity: [0, -21.6, 0], seed, wind });
  const spine = w.driver('spine'), ground = w.plane({});
  const body = w.capsule({ driver: spine, a: [0, 0.3, 0], b: [0, 0.75, 0], r: 0.38, friction: 0.1 });
  const cape = A.cape(w, { ...capeSheet(16, 24), space: spine, pin: (x, y) => y > 0.84, colliders: [body, ground], planar: 0.002 });
  w.finalize();
  return { w, spine, cape };
}
const FACE_X = [0, Math.SQRT1_2, 0, Math.SQRT1_2];
const hem = (w, cape) => {      // mean position of the bottom row (world)
  const b = cape.body; let x = 0, y = 0, n = 0, lo = Infinity;
  for (let i = b.p0; i < b.p0 + b.n; i++) lo = Math.min(lo, b.rest[3 * (i - b.p0) + 1]);
  for (let i = b.p0; i < b.p0 + b.n; i++) if (b.rest[3 * (i - b.p0) + 1] <= lo + 1e-9) { x += w.x[3 * i]; y += w.x[3 * i + 1]; n++; }
  return [x / n, y / n];
};

test('running: the hem trails behind (opposite to the run direction)', () => {
  const { w, spine, cape } = rig();
  w.simulateTo(2, (k) => spine.set([8 * (k + 1) / 60, 0, 0], FACE_X));
  const [hx] = hem(w, cape), px = 8 * w.k / 60;
  console.log(`  hem trails ${(px - hx).toFixed(3)} units behind the shoulders at 8 u/s`);
  assert.ok(px - hx > 0.1);
});

test('running jump: the trailing hem flares up while it falls (and drops back after landing)', () => {
  const { w, spine, cape } = rig();
  const y = (t) => (t > 3 && t < 3.7 ? 4.2 * (t - 3) - 6 * (t - 3) * (t - 3) : 0);
  const drive = (k) => { const t = (k + 1) / 60; spine.set([8 * t, y(t), 0], FACE_X); };
  const rel = (t) => { w.simulateTo(t, drive); return hem(w, cape)[1] - y(w.k / 60); };
  const flat = rel(2.95), fall = rel(3.6), after = rel(5.5);
  console.log(`  hem height above the base: running ${flat.toFixed(3)}, falling ${fall.toFixed(3)}, after landing ${after.toFixed(3)}`);
  assert.ok(fall > flat + 0.05, 'hem flares up relative to the body while falling');
  assert.ok(Math.abs(after - flat) < 0.05, 'settles back to the running shape');
});

test('wind: a still figure in seeded wind flutters (hem keeps moving), no wind settles', () => {
  const still = (S) => (k) => S.spine.set([0, 0, 0], FACE_X);
  const a = rig(1, { dir: [-1, 0, 0], strength: 3 }), b = rig(1, null);
  a.w.simulateTo(3, still(a)); b.w.simulateTo(3, still(b));
  let va = 0, vb = 0;
  for (let k = 0; k < 120; k++) {
    a.w.step(still(a)); b.w.step(still(b));
    const p = a.cape.body.p0 + a.cape.body.n - 1, q = b.cape.body.p0 + b.cape.body.n - 1;
    va += Math.hypot(a.w.v[3 * p], a.w.v[3 * p + 1]); vb += Math.hypot(b.w.v[3 * q], b.w.v[3 * q + 1]);
  }
  assert.ok(va / 120 > 0.05, `flutter speed ${va / 120}`);
  assert.ok(vb / 120 < 0.01, `still speed ${vb / 120}`);
});
