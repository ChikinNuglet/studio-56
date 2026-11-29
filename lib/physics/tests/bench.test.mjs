// Performance gate (design section 10): worst-case scene must stay under 3.0 ms per frame (solve + skin + normals).
// Best of 3 runs, so a busy machine doesn't fail it by accident. Report printed with the test output.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runBench } from './bench.mjs';

// S56_BENCH=skip turns the gate off (a throttled run, e.g. under `taskpolicy -b`, measures the efficiency cores, not the game).
test('worst-case scene: frame median under 3.0 ms', { skip: process.env.S56_BENCH === 'skip' && 'S56_BENCH=skip' }, () => {
  let best = null;
  for (let i = 0; i < 3; i++) {
    const r = runBench({ steps: 600, quiet: true });
    if (!best || r.frameMedian < best.frameMedian) best = r;
    if (best.frameMedian < 2.5) break;
  }
  console.log(`  solve ${best.solveMedian.toFixed(3)} ms (p95 ${best.solveP95.toFixed(3)}), render ${best.renderMedian.toFixed(3)} ms, frame ${best.frameMedian.toFixed(3)} ms; ${best.particles} particles; checkpoint ${best.snapshotKB.toFixed(1)} KB`);
  assert.ok(best.frameMedian < 3.0, `frame median ${best.frameMedian.toFixed(3)} ms > 3.0 ms`);
});
