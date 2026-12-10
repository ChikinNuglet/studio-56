// Constraint error bounds and adapter contracts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { World, adapters as A, squash } from '../src/index.mjs';
import { capeSheet, sphereMesh, smallScene } from './scene.mjs';
import { quatAxisAngle } from '../src/vec.mjs';
import { tetVolume as tetVol } from '../src/constraints/tetvolume.mjs';

function hangingCape(substeps, o = {}) {
  const w = new World({ gravity: [0, -21.6, 0], seed: 3 });
  const spine = w.driver('spine');
  const cape = A.cape(w, { ...capeSheet(16, 24), space: spine, pin: (x, y) => y > 0.84, substeps, wind: 0, bend: 1.5, ...o });
  w.finalize();
  const drive = (k, ww) => spine.set([0, 1, 0], null);
  w.simulateTo(6, drive);
  return { w, cape };
}
const sag = ({ w, cape }) => { let m = Infinity; const b = cape.body; for (let i = b.p0; i < b.p0 + b.n; i++) m = Math.min(m, w.x[3 * i + 1]); return m; };

test('hanging cape: stretch error < 2%, and sag at 8 vs 16 substeps within 2% (XPBD invariance)', () => {
  const a = hangingCape(8), b = hangingCape(16);
  const ea = a.cape.groups.stretch.maxError(a.w.x), eb = b.cape.groups.stretch.maxError(b.w.x);
  console.log(`  stretch error 8 substeps ${(100 * ea).toFixed(3)}%, 16 substeps ${(100 * eb).toFixed(3)}%`);
  assert.ok(ea < 0.02 && eb < 0.02);
  const sa = 1 + 0.85 - sag(a), sb = 1 + 0.85 - sag(b);       // drop from the pin row to the lowest point
  console.log(`  hem drop 8: ${sa.toFixed(4)}  16: ${sb.toFixed(4)}`);
  assert.ok(Math.abs(sa - sb) / sb < 0.02, 'same sag within 2%');
});

test('pinned cape points stay glued to the shoulders exactly (no seam / floating gap)', () => {
  const S = smallScene();
  S.world.simulateTo(4, S.drive);
  S.world.poseDrivers(0);
  const b = S.cape.body, x = S.world.x, out = new Float64Array(3);
  let worst = 0;
  for (let i = 0; i < b.n; i++) {
    if (!S.cape.pinned[i]) continue;
    S.spine.apply(b.rest.subarray(3 * i, 3 * i + 3), out);
    worst = Math.max(worst, Math.hypot(out[0] - x[3 * (b.p0 + i)], out[1] - x[3 * (b.p0 + i) + 1], out[2] - x[3 * (b.p0 + i) + 2]));
  }
  assert.ok(worst < 1e-12, `pin error ${worst}`);
});

test('keepOut: cape particles never end a step inside the face sphere', () => {
  const S = smallScene({ whip: 0.6 });
  const w = S.world, b = S.cape.body, f = S.face;
  let worst = 0;
  for (let k = 0; k < 600; k++) {
    w.step(S.drive);
    w.poseDrivers(1 - 1e-12 > 0 ? 0 : 0); f.pose();
    for (let i = b.p0; i < b.p0 + b.n; i++) {
      if (w.w[i] === 0) continue;
      const d = Math.hypot(w.x[3 * i] - f.a[0], w.x[3 * i + 1] - f.a[1], w.x[3 * i + 2] - f.a[2]);
      worst = Math.max(worst, f.r + w.r[i] - d);
    }
  }
  assert.ok(worst < 0.03, `max penetration into the face keep-out ${worst}`);
});

test('dense cape skin reproduces the rest sheet exactly at rest', () => {
  const w = new World({ gravity: [0, -21.6, 0], seed: 1 });
  const spine = w.driver('spine');
  const sheet = capeSheet(20, 30);
  const cape = A.cape(w, { ...sheet, space: spine, pin: (x, y) => y > 0.84, wind: 0 });
  w.finalize(); w.begin((k) => spine.set([0, 0, 0]));
  const g = { position: new Float32Array(sheet.positions.length), normal: new Float32Array(sheet.positions.length), index: sheet.index };
  cape.write(g, { space: 'local' });
  let worst = 0; for (let i = 0; i < g.position.length; i++) worst = Math.max(worst, Math.abs(g.position[i] - sheet.positions[i]));
  assert.ok(worst < 1e-6, `rest skin error ${worst}`);
});

test('rope: slack links within 1%, ends on their drivers, tension rises when pulled taut', () => {
  const w = new World({ gravity: [0, -21.6, 0], seed: 2 });
  const a = w.driver('a'), b = w.driver('b'), ground = w.plane({});
  const r = A.rope(w, { from: a, to: b, length: 2, segments: 16, colliders: [ground] });
  w.finalize();
  let gap = 1.2;
  const drive = (k, ww) => { a.set([0, 1, 0]); b.set([gap, 1, 0]); };
  w.simulateTo(3, drive);
  assert.ok(r.links.maxError(w.x) < 0.01, `slack link error ${r.links.maxError(w.x)}`);
  assert.equal(r.tension, 0);
  const tail = 3 * (r.body.p0 + r.n - 1);
  assert.ok(Math.abs(w.x[tail] - gap) < 1e-12, 'tow end on its hitch');
  gap = 2.5; w.simulateTo(5, drive);
  assert.equal(r.tension, 1);
  const len = r.length();
  console.log(`  taut rope length ${len.toFixed(4)} for rest 2 (drivers 2.5 apart)`);
  assert.ok(len < 2 * 1.02, 'taut rope does not stretch like rubber (< 2%)');
  const pts = r.polyline(null, 24); assert.equal(pts.length, 72);
  const fr = r.frames(pts); for (let j = 0; j < 24; j++) { const t = fr.subarray(9 * j, 9 * j + 3), n = fr.subarray(9 * j + 3, 9 * j + 6); assert.ok(Math.abs(t[0] * n[0] + t[1] * n[1] + t[2] * n[2]) < 1e-9); }
});

test('chain: bone lengths exact in the output, rotations unit, tip swings when the root moves', () => {
  const w = new World({ gravity: [0, -21.6, 0], seed: 4 });
  const root = w.driver('root');
  const ch = A.chain(w, { root, joints: [[0, 0, 0], [0, 0.1, 0], [0, 0.2, 0], [0, 0.3, 0]], stiffness: 0.3 });
  w.finalize();
  const drive = (k, ww) => { const t = (k + 1) / 60; root.set([Math.sin(t * 6), 1, 0]); };
  w.simulateTo(2.3, drive);
  const rots = ch.rotations(), pos = ch.positions(undefined, rots);
  for (let i = 0; i < 3; i++) {
    const L = Math.hypot(pos[3 * i + 3] - pos[3 * i], pos[3 * i + 4] - pos[3 * i + 1], pos[3 * i + 5] - pos[3 * i + 2]);
    assert.ok(Math.abs(L - 0.1) < 1e-12, `bone ${i} length ${L}`);
    const q = rots.subarray(4 * i, 4 * i + 4); assert.ok(Math.abs(Math.hypot(...q) - 1) < 1e-12);
  }
  assert.ok(ch.links.maxError(w.x) < 0.02, `raw particle bone error ${ch.links.maxError(w.x)}`);
  assert.ok(Math.abs(pos[9] - pos[0]) > 1e-3, 'tip lags behind the moving root');
});

test('props: rigid crates keep their shape, matrices orthonormal, they settle on the ground', () => {
  const w = new World({ gravity: [0, -21.6, 0], seed: 5 });
  const ground = w.plane({ friction: 0.6 });
  const q = new Float64Array(4); quatAxisAngle(1, 1, 0, 0.7, q);
  const c = A.prop(w, { shape: 'box', size: [0.5, 0.4, 0.6], at: [0, 2, 0], quat: Array.from(q), v: [2, 3, 0], spin: [2, 5, -3], colliders: [ground] });
  w.finalize();
  w.simulateTo(6, null);
  const m = c.matrix();
  for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) {
    const d = m[4 * a] * m[4 * b] + m[4 * a + 1] * m[4 * b + 1] + m[4 * a + 2] * m[4 * b + 2];
    assert.ok(Math.abs(d - (a === b ? 1 : 0)) < 1e-9, 'orthonormal');
  }
  // rigidity: particle distances equal rest distances
  const g = c.group; let worst = 0;
  for (let i = 0; i < g.ids.length; i++) for (let j = i + 1; j < g.ids.length; j++) {
    const a = 3 * g.ids[i], b = 3 * g.ids[j];
    const d = Math.hypot(w.x[a] - w.x[b], w.x[a + 1] - w.x[b + 1], w.x[a + 2] - w.x[b + 2]);
    const r = Math.hypot(g.rel[3 * i] - g.rel[3 * j], g.rel[3 * i + 1] - g.rel[3 * j + 1], g.rel[3 * i + 2] - g.rel[3 * j + 2]);
    worst = Math.max(worst, Math.abs(d - r) / r);
  }
  assert.ok(worst < 0.01, `rigidity error ${worst}`);
  assert.ok(c.energy() < 1e-4, `settled (KE ${c.energy()})`);
  const y = c.position()[1];
  assert.ok(y > 0.19 && y < 0.31, `resting on a face (centre height ${y})`);
});

test('pile: crates knock each other but never sink into each other (overlap < 3 cm)', () => {
  const w = new World({ gravity: [0, -21.6, 0], seed: 6 });
  const ground = w.plane({ friction: 0.6 });
  const specs = []; for (let i = 0; i < 6; i++) specs.push({ size: [0.5, 0.5, 0.5], at: [i % 3 * 0.52, 0.25 + Math.floor(i / 3) * 0.51, 0] });
  specs.push({ size: [0.5, 0.5, 0.5], at: [-2, 0.6, 0], v: [9, 1, 0], spin: [0, 0, -3] });   // the bowling crate
  const P = A.pile(w, specs, { colliders: [ground] });
  w.finalize();
  let worst = 0;
  for (let k = 0; k < 240; k++) {
    w.step(null);
    for (let a = 0; a < P.props.length; a++) for (const id of P.props[a].ids) for (let b = 0; b < P.props.length; b++) {
      if (a === b) continue;
      const M = P.props[b].matrix(), c = [M[12], M[13], M[14]], dx = w.x[3 * id] - c[0], dy = w.x[3 * id + 1] - c[1], dz = w.x[3 * id + 2] - c[2];
      const lx = Math.abs(M[0] * dx + M[1] * dy + M[2] * dz), ly = Math.abs(M[4] * dx + M[5] * dy + M[6] * dz), lz = Math.abs(M[8] * dx + M[9] * dy + M[10] * dz);
      const h = 0.25 + w.r[id];
      if (lx < h && ly < h && lz < h) worst = Math.max(worst, Math.min(h - lx, h - ly, h - lz));
    }
  }
  assert.ok(worst < 0.03, `max crate-crate overlap ${worst}`);
  // crates have friction against each other now (Nov 2), so a 9 u/s crate shoves the 6-crate wall and bounces off
  const moved = P.props.slice(0, 6).some((p, i) => Math.abs(p.position()[0] - specs[i].at[0]) > 0.03);
  assert.ok(moved, 'the pile moved');
  assert.ok(P.props[6].position()[0] < -0.3, 'the bowling crate bounced back');
});

test('pile at rest: a 3-2-1 crate pyramid stands for 5 s (no creep, no sinking into each other)', () => {
  // Nov 2 look strips: without prop-prop friction the upper crates crept sideways, slid down and ended up inside the
  // bottom row. Now: shock propagation + friction between props.
  const w = new World({ gravity: [0, -21.6, 0], seed: 21 }); const ground = w.plane({ friction: 0.6 });
  const c = 0.47, specs = [];
  for (let row = 0; row < 3; row++) for (let i = 0; i < 3 - row; i++) specs.push({ size: [c, c, c], at: [i * c * 1.04 + row * c * 0.52, c / 2 + row * c * 1.01, (i % 2) * 0.05 * c] });
  const P = A.pile(w, specs, { colliders: [ground] }); w.finalize();
  for (let k = 0; k < 300; k++) w.step(null);
  P.props.forEach((p, i) => {
    const q = p.position(), d = Math.hypot(q[0] - specs[i].at[0], q[1] - specs[i].at[1], q[2] - specs[i].at[2]);
    assert.ok(d < 0.02, `crate ${i} moved ${d.toFixed(3)} at rest`);
  });
});

test('toss: pure function of time, bounces get lower, comes to rest on the ground', () => {
  const T = A.toss({ t: 1, at: [0, 1, 0], v: [3, 6, 0], spin: [0, 0, -6], height: 0.25 });
  const a = T.at(2.345), b = T.at(2.345);
  assert.deepEqual(Array.from(a), Array.from(b));
  const bt = T.bounces; assert.ok(bt.length >= 2);
  const peaks = []; for (let i = 0; i + 1 < bt.length; i++) peaks.push(T.pose((bt[i] + bt[i + 1]) / 2).pos[1]);
  for (let i = 1; i < peaks.length; i++) assert.ok(peaks[i] < peaks[i - 1]);
  const end = T.pose(30).pos; assert.ok(Math.abs(end[1] - 0.25) < 1e-12);
  for (let t = 0; t < 10; t += 0.01) assert.ok(T.pose(t).pos[1] >= 0.25 - 1e-9, 'never below the ground');
});

test('dough cage: rest skin exact, volume kept on landing, face-locked vertices move rigidly', () => {
  const w = new World({ gravity: [0, -21.6, 0], seed: 8 });
  const ground = w.plane({ friction: 0.5 });
  const sph = sphereMesh(0.5, 40, 28);
  const isFace = (x, y, z) => (z > 0.3 && y > -0.05 ? 1 : 0);
  const blob = A.dough(w, { ...sph, at: [0, 1.6, 0], cells: [4, 4, 4], colliders: [ground], stiffness: 0.2, lock: isFace });
  w.finalize(); w.begin(null);
  const nv = sph.positions.length / 3;
  const g = { position: new Float32Array(3 * nv), normal: new Float32Array(3 * nv), index: sph.index };
  blob.write(g, { space: 'world' });
  let worst = 0; for (let v = 0; v < nv; v++) for (let k = 0; k < 3; k++) worst = Math.max(worst, Math.abs(g.position[3 * v + k] - (sph.positions[3 * v + k] + [0, 1.6, 0][k])));
  assert.ok(worst < 1e-6, `rest skin error ${worst}`);
  // land and squish
  const faceIds = []; for (let v = 0; v < nv; v++) if (blob.lock[v] > 0) faceIds.push(v);
  let maxVol = 0, minY = Infinity, maxTotal = 0;
  const V = blob.groups.volume, total = (x) => { let s = 0; for (let i = 0; i < V.rest.length; i++) s += tetVol(x, V.ids, i); return s; };
  const V0 = V.rest.reduce((a, b) => a + b, 0);
  for (let k = 0; k < 120; k++) {
    w.step(null);
    maxVol = Math.max(maxVol, blob.groups.volume.maxError(w.x));
    maxTotal = Math.max(maxTotal, Math.abs(total(w.x) / V0 - 1));
    blob.write(g, { space: 'world' });
    // rigid face: pairwise distances of a few face vertices unchanged
    for (let a = 0; a < faceIds.length; a += 37) for (let b = a + 11; b < faceIds.length; b += 53) {
      const p = faceIds[a], q = faceIds[b];
      const d = Math.hypot(g.position[3 * p] - g.position[3 * q], g.position[3 * p + 1] - g.position[3 * q + 1], g.position[3 * p + 2] - g.position[3 * q + 2]);
      const r = Math.hypot(sph.positions[3 * p] - sph.positions[3 * q], sph.positions[3 * p + 1] - sph.positions[3 * q + 1], sph.positions[3 * p + 2] - sph.positions[3 * q + 2]);
      assert.ok(Math.abs(d - r) < 1e-5, `face warped by ${Math.abs(d - r)}`);
    }
    for (let i = blob.body.p0; i < blob.body.p0 + blob.body.n; i++) minY = Math.min(minY, w.x[3 * i + 1]);
  }
  console.log(`  dough: total volume error during landing ${(100 * maxTotal).toFixed(2)}%, worst single tet ${(100 * maxVol).toFixed(2)}%`);
  assert.ok(maxTotal < 0.05, 'total volume within 5% even on the impact frame');
  for (let k = 0; k < 120; k++) w.step(null);
  const settled = Math.abs(total(w.x) / V0 - 1);
  console.log(`  dough: total volume error once settled ${(100 * settled).toFixed(3)}%`);
  assert.ok(settled < 0.01, 'settled volume within 1%');
  assert.ok(minY > -1e-9, 'cage never below the ground');
});

test('dough surface mode (water balloon) and cluster mode build and stay finite', () => {
  for (const mode of ['surface', 'cluster']) {
    const w = new World({ gravity: [0, -21.6, 0], seed: 9 });
    const ground = w.plane({});
    const sph = sphereMesh(0.3, 16, 10);
    const d = A.dough(w, { ...sph, mode, at: [0, 1, 0], cells: [3, 3, 3], colliders: [ground] });
    w.finalize(); w.simulateTo(3, null);
    const g = { position: new Float32Array(sph.positions.length), normal: new Float32Array(sph.positions.length), index: sph.index };
    d.write(g);
    for (const v of g.position) assert.ok(Number.isFinite(v), mode);
    const v = d.vertices(); let lo = Infinity, hi = -Infinity;
    for (let i = 1; i < v.length; i += 3) { lo = Math.min(lo, v[i]); hi = Math.max(hi, v[i]); }
    assert.ok(lo > -0.05 && hi < 0.75, `${mode} landed and rests on the ground (y ${lo.toFixed(3)}..${hi.toFixed(3)})`);
  }
});

test('squash spring: capped, settles, saved in state', () => {
  const w = new World({ gravity: [0, -21.6, 0], seed: 1 });
  const s = squash(w, { impacts: [{ t: 0.5, size: 3 }], cap: 0.12 });
  w.finalize();
  let m = 0; for (let k = 0; k < 120; k++) { w.step(null); m = Math.max(m, Math.abs(s.value)); }
  assert.ok(m <= 0.12 + 1e-12 && m > 0.05, `peak ${m}`);
  const sc = s.scale(); assert.ok(Math.abs(sc[0] * sc[0] * sc[1] - 1) < 1e-12, 'volume kept');
  for (let k = 0; k < 240; k++) w.step(null);
  assert.ok(Math.abs(s.value) < 1e-3);
});

test('chainFromRig: a rig.mjs-style chain (plain data) becomes a physics chain with matching bone names', () => {
  const w = new World({ gravity: [0, -21.6, 0], seed: 12 });
  const head = w.driver('head');
  // shaped like rig.mjs skeletonSpec output: anchor 'head' at [0, 1.8, 0]; chain path in figure coords
  const rigChain = { name: 'ear', anchor: 'head', names: ['ear1', 'ear2', 'ear3'], path: [[-0.09, 1.96, 0], [-0.12, 2.05, 0], [-0.15, 2.14, 0], [-0.18, 2.23, 0]], r: [0.05, 0.02] };
  const bones = [{ name: 'head', local: [0, 0.2, 0] }, { name: 'ear1', local: [-0.09, 0.16, 0] }];
  const ch = A.chainFromRig(w, rigChain, bones, head, { stiffness: 0.5 });
  w.finalize();
  w.simulateTo(1.5, (k) => { const t = (k + 1) / 60; head.set([Math.sin(5 * t) * 0.3, 1.8, 0]); });
  assert.deepEqual(ch.names, ['ear1', 'ear2', 'ear3']);
  const rots = ch.rotations(); assert.equal(rots.length, 12);
  const pos = ch.positions(undefined, rots);
  assert.ok(Math.abs(pos[0] - (head.pos[0] - 0.09)) < 1e-12 && Math.abs(pos[1] - 1.96) < 1e-12, 'root joint sits on the anchor offset');
});
