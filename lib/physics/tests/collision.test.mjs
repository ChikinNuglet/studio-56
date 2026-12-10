// Nothing tunnels through the ground (or thin platforms) at game speeds.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { World, adapters as A } from '../src/index.mjs';
import { capeSheet, smallScene } from './scene.mjs';

const lowest = (w, b) => { let m = Infinity; for (let i = b.p0; i < b.p0 + b.n; i++) m = Math.min(m, w.x[3 * i + 1] - w.r[i]); return m; };

test('props thrown down at up to 80 units/s never end a step below the ground', () => {
  for (const vy of [-10, -30, -60, -80]) {
    const w = new World({ gravity: [0, -21.6, 0], seed: 1 });
    const ground = w.plane({ friction: 0.5 });
    const c = A.prop(w, { size: [0.4, 0.4, 0.4], at: [0, 3, 0], v: [15, vy, 0], spin: [4, 0, 9], colliders: [ground] });
    w.finalize();
    let worst = Infinity;
    for (let k = 0; k < 180; k++) { w.step(null); worst = Math.min(worst, lowest(w, c.body)); }
    assert.ok(worst > -1e-9, `vy ${vy}: lowest point ${worst}`);
  }
});

test('a prop at 60 units/s does not pass through a 10 cm thick platform', () => {
  const w = new World({ gravity: [0, -21.6, 0], seed: 2 });
  const ground = w.plane({});
  const deck = w.box({ c: [0, 1, 0], half: [2, 0.05, 2], friction: 0.5 });
  const c = A.prop(w, { size: [0.3, 0.3, 0.3], at: [0, 4, 0], v: [0, -60, 0], colliders: [ground, deck] });
  w.finalize();
  for (let k = 0; k < 120; k++) w.step(null);
  const y = c.position()[1];
  assert.ok(y > 1.05, `crate rests on the platform (y ${y})`);
});

test('cape on a runner at 8–20 units/s with jumps never ends a step below the ground', () => {
  for (const speed of [8, 14, 20]) {
    const S = smallScene({ speed, whip: 0.4 });
    let worst = Infinity;
    for (let k = 0; k < 600; k++) { S.world.step(S.drive); worst = Math.min(worst, lowest(S.world, S.cape.body)); }
    assert.ok(worst > -1e-9, `speed ${speed}: lowest cape point ${worst}`);
  }
});

test('rope dragged along the ground at 20 units/s stays above it', () => {
  const w = new World({ gravity: [0, -21.6, 0], seed: 3 });
  const ground = w.plane({ friction: 0.8 });
  const a = w.driver('a'), b = w.driver('b');
  const r = A.rope(w, { from: a, to: b, length: 3, segments: 24, colliders: [ground] });
  w.finalize();
  const drive = (k) => { const t = (k + 1) / 60; a.set([20 * t, 0.05, 0]); b.set([20 * t + 1.5, 0.3, 0]); };
  let worst = Infinity;
  for (let k = 0; k < 300; k++) { w.step(drive); worst = Math.min(worst, lowest(w, r.body)); }
  assert.ok(worst > -1e-9, `lowest rope point ${worst}`);
});

test('a fast swinging body capsule pushes the cape out (no particle ends a step deep inside it)', () => {
  const w = new World({ gravity: [0, -21.6, 0], seed: 4 });
  const spine = w.driver('spine');
  const cap = w.capsule({ driver: spine, a: [0, 0.3, 0], b: [0, 0.75, 0], r: 0.38 });
  const cape = A.cape(w, { ...capeSheet(16, 24), space: spine, pin: (x, y) => y > 0.84, colliders: [cap], wind: 0 });
  w.finalize();
  const drive = (k) => { const t = (k + 1) / 60, h = 1.2 * Math.sin(t * 9) / 2; spine.set([0, 1, 0], [0, Math.sin(h), 0, Math.cos(h)]); };
  let worst = 0;
  for (let k = 0; k < 300; k++) {
    w.step(drive); w.poseDrivers(0); cap.pose();
    for (let i = cape.body.p0; i < cape.body.p0 + cape.body.n; i++) {
      if (w.w[i] === 0) continue;
      const o = 3 * i, A0 = cap.a, B0 = cap.b;
      const abx = B0[0] - A0[0], aby = B0[1] - A0[1], abz = B0[2] - A0[2];
      let t = ((w.x[o] - A0[0]) * abx + (w.x[o + 1] - A0[1]) * aby + (w.x[o + 2] - A0[2]) * abz) / (abx * abx + aby * aby + abz * abz);
      t = Math.max(0, Math.min(1, t));
      const d = Math.hypot(w.x[o] - A0[0] - abx * t, w.x[o + 1] - A0[1] - aby * t, w.x[o + 2] - A0[2] - abz * t);
      worst = Math.max(worst, cap.r + w.r[i] - d);
    }
  }
  assert.ok(worst < 0.05, `max penetration into the body ${worst}`);
});
