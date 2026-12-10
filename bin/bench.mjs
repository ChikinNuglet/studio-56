#!/usr/bin/env node
// bench.mjs: run Studio 56's test bench (one test per shelf piece) and the physics engine's tests.
//   node bin/bench.mjs            every test (a few minutes; break and ground are the slow ones)
//   node bin/bench.mjs water wind only the tests whose names contain these words
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
const CONTROL = fileURLToPath(new URL('../lib/stock/control/', import.meta.url)), PHYS = fileURLToPath(new URL('../lib/physics/', import.meta.url));
const only = process.argv.slice(2);
const tests = fs.readdirSync(CONTROL).filter(f => f.endsWith('-test.mjs') && (!only.length || only.some(w => f.includes(w)))).sort();
let failed = 0;
for (const t of tests) {
  const t0 = Date.now(), r = spawnSync(process.execPath, [t], { cwd: CONTROL, encoding: 'utf8' });
  const out = (r.stdout || '') + (r.stderr || ''), fails = (out.match(/\bFAIL\b/g) || []).length, ok = r.status === 0 && !fails;
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${t.padEnd(26)} ${((Date.now() - t0) / 1000).toFixed(1)} s${fails ? `  (${fails} FAIL lines)` : ''}${r.status ? `  exit ${r.status}` : ''}`);
}
if (!only.length) {
  const r = spawnSync(process.execPath, ['--test', ...fs.readdirSync(PHYS + 'tests').filter(f => f.endsWith('.test.mjs')).map(f => 'tests/' + f)],
    { cwd: PHYS, encoding: 'utf8', env: { ...process.env, S56_BENCH: 'skip' } });
  if (r.status) failed++;
  console.log(`${r.status ? 'FAIL' : 'ok  '} physics engine tests`);
}
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
