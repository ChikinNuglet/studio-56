#!/usr/bin/env node
// recipe.mjs: replay a recipe through the physics from nothing (the studio's recipe runner, pointed at the plugin's lib/).
//   node bin/recipe.mjs --list                                  every recipe in lib/recipes/ by its short name
//   node bin/recipe.mjs glue                                    load it: constraints + audit (no run)
//   node bin/recipe.mjs glue --pull                             one run at 60 Hz frames, the recipe's own substep
//   node bin/recipe.mjs glue --rates 30,60,120,240 --pull       frame rates (the substep stays the recipe's)
//   node bin/recipe.mjs glue --steps 600,1200,2400,4800 --pull  PHYSICS STEP sizes (substep Hz) at --hz frames (default 60)
//   node bin/recipe.mjs glue --sweep --pull                     both sweeps and the verdict on the declared minimum
//   a path works too (node bin/recipe.mjs ./my-recipe.json --pull); add --json for the whole result
// THE FULL TEST is --sweep --pull: its last line is VERDICT: PASS or FAIL. A lone --pull prints PASS/FAIL per run and then ends
// "VERDICT: FAIL not a full sweep" on purpose (one run is not the test).
import { readFileSync } from 'node:fs';
import { runRecipe, loadRecipe, num, loadTestKinds } from '../lib/stock/recipe.mjs';
// every line this runner prints goes through one door. Recipe text
// (name, untested, notes, key notes) can't start a line with VERDICT: any line that would is prefixed, line breaks of every kind split.
// The LAST line of a --pull run is ours alone: `VERDICT: PASS` or `VERDICT: FAIL <reason>` (reason = our own fixed words and numbers).
const rawOut = console.log.bind(console), rawErr = console.error.bind(console);
const clean = xs => xs.map(x => typeof x === 'string' ? x : String(x)).join(' ').split(/\r\n|[\r\n\v\f\u0085\u2028\u2029]/).map(l => /^[\s\u00a0\ufeff\u200b-\u200d\u2060]*verdict/i.test(l) ? '  (recipe text) ' + l : l).join('\n');
console.log = (...xs) => rawOut(clean(xs)); console.info = console.log; console.warn = (...xs) => rawErr(clean(xs)); console.error = console.warn;
const verdict = reason => rawOut(reason ? 'VERDICT: FAIL ' + reason : 'VERDICT: PASS');
if (process.argv.includes('--pull')) process.on('uncaughtException', e => { console.error(e && e.stack || e); verdict('run failed (an error stopped the run)'); process.exit(1); });
await loadTestKinds();   // test kinds (Dec 2): the statics are always there; this adds the dynamics
const a = process.argv.slice(2), LIB = new URL('../lib/recipes/', import.meta.url);
if (a.includes('--list')) { for (const r of JSON.parse(readFileSync(new URL('recipe-index.json', LIB), 'utf8'))) console.log(r.file.split('/').pop().replace(/\.json$/, '').padEnd(26) + ' ' + r.name); process.exit(0); }
const pos = a.filter((x, i) => !x.startsWith('--') && !['--hz', '--rates', '--steps'].includes(a[i - 1])), file = !pos[0] ? null : pos[0].endsWith('.json') ? pos[0] : new URL(pos[0] + '.json', LIB);
if (!file) { console.log('usage: node bin/recipe.mjs <name | recipe.json> [--list]  (the full test: <name> --sweep --pull) [--hz 60] [--rates 30,60,120,240] [--steps 600,1200,2400,4800,9600] [--sweep] [--pull] [--json]'); process.exit(1); }
const json = JSON.parse(readFileSync(file, 'utf8')), opt = k => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : null; };
const hz0 = Number(opt('--hz') || 60), sweep = a.includes('--sweep');
const rates = opt('--rates') ? opt('--rates').split(',').map(Number) : sweep ? [30, 60, 120, 240] : [];

const minDecl = json.world && json.world.minSubstepHz ? num(json.world.minSubstepHz, 'world.minSubstepHz').si : 0;
const steps = opt('--steps') ? opt('--steps').split(',').map(Number) : sweep ? [...new Set([600, 1200, 2400, 4800, 9600, ...(minDecl ? [minDecl, 2 * minDecl, 8 * minDecl] : [])])].sort((x, y) => x - y) : [];
if (!a.includes('--pull')) { const r = loadRecipe(json, { hz: hz0 }), au = r.audit(); console.log(JSON.stringify({ constraints: r.constraints, audit: au }, null, 1));
  console.log('BUILD ONLY: the parts, joints and labels were built and checked; nothing was run. The audit\'s settle and motion checks are read by a run, so before one they say "did not settle" (ok: false): that is not a failure. Run it: --pull (one run), --sweep --pull (the full test).'); process.exit(0); }
const tol = num(json.answer.tolerance, 'answer.tolerance').si, minSub = num(json.world.minSubstepHz, 'world.minSubstepHz').si;
// round 2 (the checker): the dynamics kinds (testkinds-dynamics.mjs runKind) return read / got / key / events, not a peak: print those
const isDyn = r => !r.test && r.kind && 'events' in r, gotOf = r => (r.test || isDyn(r)) ? r.got : r.peak_N, keyOf = r => (r.test || isDyn(r)) ? r.key : r.answer_N;
const head = r => `  ${r.hz} Hz frames, substep ${r.substepHz} Hz (${r.substeps}/frame)${r.belowMinStep ? ' [BELOW the declared minimum]' : ''}: `;
const dynLine = r => head(r) + `TEST ${r.kind}: read ${r.read} = ${r.got} vs key ${r.key} -> ${r.error} (tolerance ${r.tolerance}, cap ${r.tolCap}); events ${JSON.stringify(r.events)}; checks ${JSON.stringify((r.checks || []).map(c => [c.read, c.got, c.pass]))}; deepest sink ${r.deepestSink_mm} mm; audit clean=${r.audit && r.audit.clean} -> ${r.pass === true ? 'PASS' : r.pass === 'self-test' ? 'SELF-TEST (not a pass)' : 'FAIL'}`;
const line = r => isDyn(r) ? dynLine(r) : r.test ? (r.selfTest ? '  [' + r.selfTest.toUpperCase() + ']\n' : '') + `  ${r.hz} Hz frames, substep ${r.substepHz} Hz (${r.substeps}/frame)${r.belowMinStep ? ' [BELOW the declared minimum]' : ''}: TEST ${r.test}: read ${r.got} ${r.unit} vs key ${r.key} ${r.unit} -> ${r.error}; event ${r.happened ? 'HAPPENED' : 'DID NOT HAPPEN'} (${r.event}); stopped ${r.stoppedAt_s} s; deepest sink ${r.deepestSink_mm} mm${r.sinkPart ? ' (' + r.sinkPart + ' into ' + r.sinkInto + ')' : ''}; audit clean=${r.audit.clean} -> ${r.pass === true ? 'PASS' : r.pass === 'self-test' ? 'SELF-TEST (not a pass)' : 'FAIL'}` + (r.checks || []).map(c => `\n      check ${c.read}: ${c.got} vs ${c.key ?? ('at most ' + c.atMost)}${c.error ? ' (' + c.error + ')' : ''} ${c.pass ? 'ok' : 'FAILS'}`).join('')
  : `  ${r.hz} Hz frames, substep ${r.substepHz} Hz (${r.substeps}/frame)${r.belowMinStep ? ' [BELOW the declared minimum]' : ''}: peak ${r.peak_N} N at ${r.peakAt_s} s; ${r.failed ? r.how + ' at ' + r.failAt_s + ' s' : 'DID NOT FAIL'}; key ${r.answer_N} N -> ${r.error}; deepest sink ${r.deepestSink_mm} mm${r.sinkPart ? ' (' + r.sinkPart + ' into ' + r.sinkInto + ')' : ''}; audit clean=${r.audit.clean} -> ${r.pass === true ? 'PASS' : r.pass === 'self-test' ? 'SELF-TEST (not a pass)' : 'FAIL'}` + (r.checks || []).map(c => `\n      check ${c.read}: ${c.got} vs ${c.key ?? ('at most ' + c.atMost)}${c.error ? ' (' + c.error + ')' : ''} ${c.pass ? 'ok' : 'FAILS'}${c.converges ? '; the model alone: ' + c.converges : ''}`).join('');

const why = r => { if (r.pass === true) return ''; const rs = r.failedBy || [...(r.audit && r.audit.clean === false ? (r.audit.notClean || ['audit not clean (no notClean list)']).map(n => 'audit: ' + n) : []), ...(r.notClean || []).map(n => 'not clean: ' + n)];
  return rs.length ? '\n      FAILED BECAUSE: ' + rs.join(' | ') : ''; };
function go(list, label, mk) { if (!list.length) return null; console.log(`${json.name}\n ${label}`); const rows = [];
  for (const v of list) { const t0 = Date.now(), r = runRecipe(json, mk(v)); r.wall_s = (Date.now() - t0) / 1000; rows.push(r); console.log(a.includes('--json') ? JSON.stringify(r, null, 1) : line(r) + why(r)); }
  const ok = rows.filter(r => !r.belowMinStep), p = ok.map(gotOf).filter(v => v != null), spread = p.length ? (Math.max(...p) - Math.min(...p)) / Math.abs(keyOf(ok[0])) * 100 : NaN;
  console.log(`  spread over the runs at or above the declared minimum (${minSub} Hz substep): ${p.join(' / ')} ${ok[0] && ok[0].test ? ok[0].unit : ok[0] && isDyn(ok[0]) ? '(' + ok[0].read + ')' : 'N'} = ${spread.toFixed(3)}% of the key; all of them pass: ${ok.some(r => r.pass === 'self-test') ? 'SELF-TEST ONLY (not a build test, not a pass)' : ok.every(r => r.pass === true)}`);
  return { rows, ok, spread }; }
const single = !rates.length && !steps.length;
const R1 = go(single ? [hz0] : rates, 'FRAME RATES (substep = the recipe\'s own)', hz => ({ hz }));
const R2 = go(steps, `PHYSICS STEPS at ${hz0} Hz frames`, s => ({ hz: hz0, substepHz: s, allowBelowMin: true }));
const first = (R1 || R2).rows[0];
console.log(`  key: ${first.keyNote}`); for (const u of first.untested) console.log(`  NOT TESTED: ${u}`);
if (first.audit && first.audit.unlimited && first.audit.unlimited.length) console.log(`  joints with NO LIMIT in some direction: ${JSON.stringify(first.audit.unlimited)}`);
if (R2) { const atMin = R2.rows.filter(r => Math.abs(r.substepHz - minSub) < 1e-6), below = R2.rows.filter(r => r.belowMinStep);
  console.log(`  declared minimum ${minSub} Hz: ${atMin.length ? (atMin.every(r => r.pass === true) ? 'HOLDS (passes at the minimum, spread ' + R2.spread.toFixed(3) + '% at and above it)' : 'DOES NOT HOLD at the minimum') : 'not in this sweep'}` +
    (below.length ? `; below it: ${below.map(r => r.substepHz + ' Hz ' + (r.pass === true ? 'passes too (the minimum could go lower)' : 'fails')).join(', ')}` : '')); }
// round 4: the one machine verdict, from the rows, never from the printed text.
{ const why = [];
  if (!R1 || !R2) why.push('not a full sweep (run with --sweep: rates and steps)');
  const all = [...(R1 ? R1.ok : []), ...(R2 ? R2.ok : [])];
  if (all.some(r => r.pass === 'self-test' || r.selfTest)) why.push('engine self-test (does not test a build)');
  if (R1 && !(R1.ok.length && R1.ok.every(r => r.pass === true))) why.push('a frame-rate run failed');
  if (R2 && !(R2.ok.length && R2.ok.every(r => r.pass === true))) why.push('a physics-step run at or above the minimum failed');
  const atMin = R2 ? R2.rows.filter(r => Math.abs(r.substepHz - minSub) < 1e-6) : [];
  if (R2 && !(atMin.length && atMin.every(r => r.pass === true))) why.push('the declared minimum does not hold');
  if (all.some(r => !(r.audit && r.audit.clean === true))) why.push('the audit is not clean');
  if (first.audit && first.audit.unlimited && first.audit.unlimited.length) why.push('joints with no limit in some direction');
  verdict(why.length ? why.join('; ') : null); }
