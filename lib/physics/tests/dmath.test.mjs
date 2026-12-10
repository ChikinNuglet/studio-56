import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dsin, dcos, dexp, mulberry32, stream, fnv1a } from '../src/dmath.mjs';
import { extractRotation } from '../src/polar.mjs';
import { quatAxisAngle, quatToMat3 } from '../src/vec.mjs';

test('dsin/dcos match Math.sin/cos to ~1e-15 over [-1e4, 1e4]', () => {
  const r = mulberry32(1);
  let worst = 0;
  for (let i = 0; i < 200000; i++) {
    const x = (r() * 2 - 1) * (i < 100000 ? 10 : 1e4);
    const es = Math.abs(dsin(x) - Math.sin(x)), ec = Math.abs(dcos(x) - Math.cos(x));
    worst = Math.max(worst, es, ec);
  }
  console.log('  dsin/dcos worst abs error vs Math', worst);
  assert.ok(worst < 1e-15, `worst abs error ${worst}`);
  // exact special values
  assert.equal(dsin(0), 0); assert.equal(dcos(0), 1); assert.ok(Number.isNaN(dsin(NaN)));
});

test('dexp matches Math.exp to 2 ulp-ish relative over [-700, 700]', () => {
  const r = mulberry32(2);
  let worst = 0;
  for (let i = 0; i < 100000; i++) {
    const x = (r() * 2 - 1) * (i < 50000 ? 5 : 700);
    const e = Math.abs(dexp(x) - Math.exp(x)) / Math.exp(x);
    worst = Math.max(worst, e);
  }
  assert.ok(worst < 1e-15, `worst rel error ${worst}`);
  assert.equal(dexp(0), 1);
});

test('dmath values are fixed bit patterns (same in every engine)', () => {
  // golden hash of 1000 values: if this changes, Node/Chromium/Safari would disagree with recorded replays
  const a = new Float64Array(3000);
  for (let i = 0; i < 1000; i++) { const x = (i - 500) * 0.731; a[3 * i] = dsin(x); a[3 * i + 1] = dcos(x); a[3 * i + 2] = dexp(x * 0.01); }
  const h = fnv1a([a]);
  assert.equal(h, '21ea64b2');
  console.log('  dmath golden hash', h);
});

test('named rng streams are independent and repeatable', () => {
  const a1 = stream(5, 'wind'), a2 = stream(5, 'wind'), b = stream(5, 'props'), c = stream(6, 'wind');
  const s1 = [a1(), a1(), a1()], s2 = [a2(), a2(), a2()];
  assert.deepEqual(s1, s2);
  assert.notDeepEqual(s1, [b(), b(), b()]);
  assert.notDeepEqual(s1, [c(), c(), c()]);
  for (const v of s1) assert.ok(v >= 0 && v < 1);
});

test('polar rotation extraction recovers a rotation from a stretched one', () => {
  const q = new Float64Array(4), R = new Float64Array(9);
  quatAxisAngle(0.3, 1, -0.2, 1.1, q);
  quatToMat3(q, 0, R);
  const A = new Float64Array(9);   // R * diag(1.3, 0.8, 1.1)
  const s = [1.3, 0.8, 1.1];
  for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) A[3 * c + r] = R[3 * c + r] * s[c];
  const g = new Float64Array([0, 0, 0, 1]);
  extractRotation(A, g, 0, 20);
  const R2 = new Float64Array(9); quatToMat3(g, 0, R2);
  for (let i = 0; i < 9; i++) assert.ok(Math.abs(R2[i] - R[i]) < 1e-7, `R[${i}] ${R2[i]} vs ${R[i]}`);
});
