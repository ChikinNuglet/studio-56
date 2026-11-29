
// nothing wanders off its pins, props come to rest, kinetic energy stays bounded.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { smallScene } from './scene.mjs';

test('5 minutes of whipping + teleports: no NaN, bounded energy, nothing flies away', () => {
  const S = smallScene({ whip: 0.6, teleportEvery: 7, speed: 9 });
  const w = S.world, n = w.nParticles;
  let maxKE = 0, maxCapeDist = 0, maxRopeStretch = 0, nanEvents = 0, steps = 0;
  const capeBody = S.cape.body, pinRow = [];
  for (let i = 0; i < capeBody.n; i++) if (S.cape.pinned[i]) pinRow.push(capeBody.p0 + i);
  const SECONDS = 300;
  for (let k = 0; k < SECONDS * 60; k++) {
    w.step(S.drive); steps++;
    for (const e of w.events) if (e.type === 'nan') nanEvents++;
    if (k % 30 !== 0) continue;
    // kinetic energy per unit mass, cape + rope + dough (props are kicked on purpose)
    let ke = 0;
    for (let i = 0; i < n; i++) { if (w.w[i] === 0) continue; const o = 3 * i; ke += 0.5 * (w.v[o] ** 2 + w.v[o + 1] ** 2 + w.v[o + 2] ** 2); }
    maxKE = Math.max(maxKE, ke / n);
    for (let i = 0; i < capeBody.n; i++) {
      const o = 3 * (capeBody.p0 + i);
      let best = Infinity;
      for (const p of pinRow) { const q = 3 * p; best = Math.min(best, Math.hypot(w.x[o] - w.x[q], w.x[o + 1] - w.x[q + 1], w.x[o + 2] - w.x[q + 2])); }
      maxCapeDist = Math.max(maxCapeDist, best);
    }
    if (S.tow.tension === 0) maxRopeStretch = Math.max(maxRopeStretch, S.tow.length() / 2.4 - 1);
    for (let i = 0; i < 3 * n; i++) assert.ok(Number.isFinite(w.x[i]) && Number.isFinite(w.v[i]), `non-finite at step ${k}`);
  }
  console.log(`  ${steps} steps; max KE/particle ${maxKE.toFixed(2)}; cape max dist from a pin ${maxCapeDist.toFixed(3)}; rope max stretch (slack) ${(100 * maxRopeStretch).toFixed(2)}%`);
  assert.equal(nanEvents, 0, 'no NaN resets');
  assert.ok(maxCapeDist < 2.0, 'no cape particle more than 2 units from its pins');
  assert.ok(maxKE < 400, `energy bounded (${maxKE})`);
  assert.ok(maxRopeStretch < 0.05, `slack rope stretch < 5% (${maxRopeStretch})`);
  // props settled: the crates were kicked at ~1 s and must be at rest after 5 minutes
  for (const p of S.crates.props) assert.ok(p.energy() < 1e-3, `crate at rest (KE ${p.energy()})`);
  assert.ok(S.can.energy() < 1e-3, `can at rest (KE ${S.can.energy()})`);
});

test('a hanging cape with no motion settles (energy decays to ~0)', () => {
  const S = smallScene({ whip: 0, speed: 0 });
  const w = S.world;
  const still = (k, ww) => { S.drive(-1, ww); };     // hold the t=0 pose forever
  w.simulateTo(0, still);
  w.setWind(null);
  for (let k = 0; k < 600; k++) w.step(still);
  let ke = 0; const b = S.cape.body;
  for (let i = b.p0; i < b.p0 + b.n; i++) ke += 0.5 * (w.v[3 * i] ** 2 + w.v[3 * i + 1] ** 2 + w.v[3 * i + 2] ** 2);
  assert.ok(ke < 1e-3, `cape KE after 10 s still: ${ke}`);
});
