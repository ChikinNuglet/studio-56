// recipe-library-test.mjs: the recipe library loads from the plugin and one recipe runs to its answer key.
// Every recipe in lib/recipes/recipe-index.json is there and loads (parts, joints, load, labels: the engine refuses a bad one), and
// the PVA glue lap joint is pulled apart at 60 Hz frames and must PASS against its key.   node lib/stock/control/recipe-library-test.mjs
import fs from 'node:fs';
import { loadRecipe, runRecipe, loadTestKinds, readIndex } from '../recipe.mjs';
let fails = 0; const ok = (name, cond, info) => { console.log((cond ? 'PASS ' : 'FAIL ') + name + ' ' + JSON.stringify(info)); if (!cond) fails++; };
await loadTestKinds();
const LIB = new URL('../../recipes/', import.meta.url), idx = JSON.parse(fs.readFileSync(new URL('recipe-index.json', LIB), 'utf8'));
ok('the engine finds the same index (readIndex)', readIndex().length === idx.length, { index: idx.length, readIndex: readIndex().length });
const missing = idx.filter(r => !fs.existsSync(new URL(r.file.split('/').pop(), LIB)));
ok('every recipe in the index is in lib/recipes', idx.length >= 100 && !missing.length, { recipes: idx.length, missing: missing.map(r => r.file) });
const bad = [];
for (const r of idx) { try { loadRecipe(JSON.parse(fs.readFileSync(new URL(r.file.split('/').pop(), LIB), 'utf8')), { hz: 60 }); } catch (e) { bad.push(r.file + ': ' + String(e.message).slice(0, 120)); } }
ok('every recipe loads: parts, joints, load and every label pass the engine', !bad.length, { bad });
const glue = JSON.parse(fs.readFileSync(new URL('glue.json', LIB), 'utf8')), t0 = Date.now(), r = runRecipe(glue, { hz: 60 });
ok('glue lap joint: pulled apart, reading on its key (one run, 60 Hz frames)', r.pass === true, { peak_N: r.peak_N, key_N: r.answer_N, error: r.error, wall_s: (Date.now() - t0) / 1000 });
console.log(fails ? `${fails} FAILED` : 'ALL PASS'); process.exit(fails ? 1 : 0);
