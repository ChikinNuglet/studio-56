// Same seed + same song time -> bit-identical state: repeat runs, scrubbing forwards and backwards, restoring from
// serialized checkpoints, live play with hitches.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { smallScene, bigScene } from './scene.mjs';

const hashesEverySecond = (S, seconds) => {
  const out = [];
  for (let t = 1; t <= seconds; t++) { S.world.simulateTo(t, S.drive); out.push(S.world.hash()); }
  return out;
};

test('two runs with the same seed give identical hashes every second for 20 s', () => {
  const a = hashesEverySecond(smallScene({ teleportEvery: 3 }), 20);
  const b = hashesEverySecond(smallScene({ teleportEvery: 3 }), 20);
  assert.deepEqual(a, b);
  assert.equal(new Set(a).size, a.length, 'state should change every second');
});

test('a different seed gives a different wind (and different state)', () => {
  const a = smallScene({ seed: 1 }), b = smallScene({ seed: 2 });
  a.world.simulateTo(3, a.drive); b.world.simulateTo(3, b.drive);
  assert.notEqual(a.world.hash(), b.world.hash());
  assert.notDeepEqual(Array.from(a.world.wind(2, 0, 0, 0)), Array.from(b.world.wind(2, 0, 0, 0)));
});

test('simulateTo jumps forwards and backwards match a straight run bit for bit', () => {
  const ref = smallScene({ teleportEvery: 2.5 });
  const refHash = {};
  for (const t of [0.5, 5.0, 9.99, 17.3, 23.0]) { ref.world.simulateTo(t, ref.drive); refHash[t] = ref.world.hash(); }

  const S = smallScene({ teleportEvery: 2.5 });
  const w = S.world;
  w.simulateTo(30, S.drive);                 // far ahead
  w.simulateTo(5.0, S.drive);  assert.equal(w.hash(), refHash[5.0], 'back to 5.0');
  w.simulateTo(17.3, S.drive); assert.equal(w.hash(), refHash[17.3], 'forward to 17.3');
  w.simulateTo(0.5, S.drive);  assert.equal(w.hash(), refHash[0.5], 'back to 0.5');
  w.simulateTo(23.0, S.drive); assert.equal(w.hash(), refHash[23.0], 'forward to 23.0');
  w.simulateTo(9.99, S.drive); assert.equal(w.hash(), refHash[9.99], 'back to 9.99');
  // random scrubbing
  const r = w.rng('scrub-test');
  for (let i = 0; i < 8; i++) {
    const t = Math.round(r() * 23 * 60) / 60;
    w.simulateTo(t, S.drive);
    const R = smallScene({ teleportEvery: 2.5 }); R.world.simulateTo(t, R.drive);
    assert.equal(w.hash(), R.world.hash(), `scrub to ${t}`);
  }
});

test('checkpoints survive serialization: a fresh world loaded from bytes continues identically', () => {
  const A = smallScene();
  A.world.bake(0, 12, A.drive);
  const bytes = A.world.serializeCheckpoints();
  A.world.simulateTo(14.25, A.drive);
  const B = smallScene();
  B.world.loadCheckpoints(bytes);
  B.world.simulateTo(14.25, B.drive);
  assert.equal(B.world.hash(), A.world.hash());
  assert.ok(B.world.checkpoints.length >= 12);
});

test('live play with hitches (at most 4 steps per frame) ends bit-identical to a straight run', () => {
  const A = smallScene(), B = smallScene();
  A.world.simulateTo(6, A.drive);
  // frames at irregular times, some far apart (hitches)
  const r = B.world.rng('frames');
  let t = 0;
  while (t < 6) { t = Math.min(6, t + (r() < 0.1 ? 0.2 : 1 / 60)); B.world.play(t, B.drive, 4); }
  while (B.world.k < A.world.k) B.world.play(6, B.drive, 4);
  assert.equal(B.world.hash(), A.world.hash());
});

test('worst-case scene is deterministic too (10 capes, 2 ropes, 20 props, dough)', () => {
  const a = bigScene(), b = bigScene();
  a.world.simulateTo(4, a.drive);
  b.world.simulateTo(2, b.drive); b.world.simulateTo(1, b.drive); b.world.simulateTo(4, b.drive);
  assert.equal(a.world.hash(), b.world.hash());
});

test('checkpoint memory policy keeps near ones every second, far ones every 5 s, under the cap', () => {
  const S = smallScene(); const w = S.world;
  w.simulateTo(100, S.drive);
  const ks = w.checkpoints.map(c => c.k / 60);
  for (const s of ks) assert.ok(s === 0 || s >= 70 || s % 5 === 0, `unexpected checkpoint at ${s}s`);
  assert.ok(w.checkpointBytes() <= w.capBytes);
  console.log(`  ${w.checkpoints.length} checkpoints, ${(w.checkpointBytes() / 1024).toFixed(0)} KB, ${(w.snapshotSize() * 8 / 1024).toFixed(1)} KB each`);
});
