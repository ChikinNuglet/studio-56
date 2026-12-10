// Performance bench for the design's worst-case scene: 10 capes + 2 ropes + 20 props + 1 dough blob, all active.
// Reports the median solve time per step and the render-side time (dense skinning + normals) per frame.
// Run directly (`node tests/bench.mjs`) for a report, or via `node --test` (bench.test.mjs) for the 3.0 ms gate.

import { pathToFileURL } from 'node:url';
import { bigScene } from './scene.mjs';

export function runBench({ steps = 600, warm = 120, quiet = false } = {}) {
  const S = bigScene();
  const w = S.world;
  w.simulateTo(warm / 60, S.drive);
  const solve = [], render = [];
  const capeGeo = S.capes.map(() => ({ position: new Float32Array(S.sheet.positions.length), normal: new Float32Array(S.sheet.positions.length), index: S.sheet.index }));
  const blobGeo = S.blob ? { position: new Float32Array(S.blob.lock.length * 3), normal: new Float32Array(S.blob.lock.length * 3), index: null } : null;
  if (blobGeo) blobGeo.index = S.blobMesh.index;
  const tub = new Float64Array(3 * 32);
  for (let i = 0; i < steps; i++) {
    const t0 = performance.now();
    w.step(S.drive);
    const t1 = performance.now();
    S.capes.forEach((c, j) => c.write(capeGeo[j]));
    if (S.blob) S.blob.write(blobGeo);
    S.ropes.forEach(r => r.polyline(tub, 32));
    const m = new Float64Array(16); S.props.forEach(p => p.matrix(m));
    const t2 = performance.now();
    solve.push(t1 - t0); render.push(t2 - t1);
  }
  const med = (a) => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1]; };
  const p95 = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length * 0.95)]; };
  const r = {
    particles: w.nParticles, bodies: w.bodies.length,
    solveMedian: med(solve), solveP95: p95(solve), renderMedian: med(render), renderP95: p95(render),
    frameMedian: med(solve.map((s, i) => s + render[i])),
    snapshotKB: (w.snapshotSize() * 8) / 1024,
  };
  if (!quiet) {
    console.log(`s56phys bench: ${r.particles} particles in ${r.bodies} bodies (10 capes, 2 ropes, 20 props, 1 dough blob)`);
    console.log(`  solve  median ${r.solveMedian.toFixed(3)} ms  p95 ${r.solveP95.toFixed(3)} ms`);
    console.log(`  render median ${r.renderMedian.toFixed(3)} ms  p95 ${r.renderP95.toFixed(3)} ms  (skin + normals, no GPU upload / shadeN)`);
    console.log(`  frame  median ${r.frameMedian.toFixed(3)} ms  (budget 3.0 ms)`);
    console.log(`  one checkpoint ${r.snapshotKB.toFixed(1)} KB`);
  }
  return r;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) runBench();   // Windows-safe "am I being run"
