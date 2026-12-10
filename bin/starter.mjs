#!/usr/bin/env node
// starter.mjs: load the starter blueprint in one step.
//   node bin/starter.mjs            (from your project folder)
// It puts a wall shelf in ./studio56/ (a pine cleat, a nailed board, books), runs its test (holds just under the Wood Handbook line,
// lets go just over it), draws its blueprint on the blueprint table, and puts it on the shelf linked to the synonym list.
// Rerun any time; --force replaces an edited copy.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
const ROOT = fileURLToPath(new URL('../', import.meta.url)).replace(/[\\/]$/, '');
// what goes in the piece's import lines: the plain folder on Mac/Linux (as before), a file URL on Windows (an import cannot take C:\...)
const S56 = path.sep === '/' ? ROOT : pathToFileURL(ROOT).href, imp = p => path.sep === '/' ? p : pathToFileURL(p).href;
const shelf = path.resolve(process.env.S56_SHELF || 'studio56'), file = path.join(shelf, 'wall-shelf.mjs');
// refuse BEFORE writing anything when the shelf would land inside the plugin (an update replaces the plugin folder, and add.mjs would
// refuse later anyway, after three files were already written there)
const real = p => { try { return fs.realpathSync.native(p); } catch { return path.resolve(p); } };
const within = (p, dir) => { const r = path.relative(dir, p); return r === '' || (!r.startsWith('..') && !path.isAbsolute(r)); };
let probe = shelf; while (!fs.existsSync(probe) && path.dirname(probe) !== probe) probe = path.dirname(probe);
if (within(real(probe), real(ROOT)) || within(shelf, ROOT)) {
  console.error(`starter.mjs: ${shelf} is inside the Studio 56 folder (${ROOT}), which updates replace. Nothing was written.\n` +
    `Run it from a project folder of your own: mkdir -p ../my-project && cd ../my-project && node ${path.relative(path.resolve('../my-project'), path.join(ROOT, 'bin/starter.mjs'))}`);
  process.exit(2);
}
const src = fs.readFileSync(path.join(ROOT, 'starter/wall-shelf.mjs'), 'utf8').replaceAll('__S56__', S56);
fs.mkdirSync(shelf, { recursive: true });
if (fs.existsSync(file) && fs.readFileSync(file, 'utf8') !== src && !process.argv.includes('--force')) console.log(`1. kept your edited ${file} (--force replaces it)`);
else { fs.writeFileSync(file, src); console.log(`1. made the piece: ${file}`); }

const piece = await import(pathToFileURL(file).href);
const rows = piece.test(); console.log('2. its test, like the real world:'); for (const r of rows) console.log('   ' + r.line);

const { blueprint } = await import(pathToFileURL(path.join(ROOT, 'lib/stock/blueprints/table.mjs')).href);
const pine = rows[0].line.match(/the ([\d.]+) kg the nails should hold/)[1];
const md = blueprint({
  dir: path.join(shelf, 'blueprints'), slug: 'wall-shelf', title: 'Wall shelf (pine cleat, nailed board)', category: 'furniture', home: 'any wall',
  kind: 'GENERIC', by: 'the Studio 56 starter', what: 'A 600 mm shelf: a cleat held to the wall, a board nailed up under it, books on top.',
  parts: ['pine (material list: real density, specific gravity)', 'rigid props (physics engine pile)', '8d nail x2 (workshop fasteners, Wood Handbook grip)', 'hand pin (holds the cleat to the wall)'],
  sizes: ['cleat 600 x 19 x 45 mm', 'board 600 x 19 x 200 mm', '8d common nails, 3.3 x 63.5 mm, driven up through the board into the cleat'],
  steps: ['Hold the cleat to the wall (level, 1.2 m up).', 'Lay the board under it, front edges flush.', 'Drive two 8d nails up through the board into the cleat, 500 mm apart.', 'Load the books slowly.'],
  how: 'The nails hold the board up by friction: the wood fibres they pushed aside squeeze their shanks. Their grip is the Wood Handbook pull-out formula, so it comes from the wood: oak grips harder than pine.',
  test: [...rows.map(r => r.line), `pine: about ${pine} kg of books is the most two nails should hold`],
  sources: ['USDA Forest Products Laboratory, Wood Handbook (FPL-GTR-282), nail withdrawal: p = 54.12 G^2.5 D L'],
  notChecked: ['the board bending or splitting (only the nails letting go is tested)', 'how the cleat is fixed to a real wall (the wall here just holds it)'],
  draw: piece.drawing(), ruler: 0,
});
console.log(`3. its blueprint: ${md} (+ wall-shelf.svg beside it)`);

const r = spawnSync(process.execPath, [path.join(ROOT, 'bin/add.mjs'), '--name', 'wall shelf (pine cleat, nailed board; the starter)', '--file', path.relative(process.cwd(), file),
  '--how', 'wallShelf({ wood, nails, kg }) -> { held, gripN, weighsN }; test()', '--kind', 'made thing (dials: wood, nails, kg)',
  '--words', 'shelf shelving bookshelf ledge bracket cleat board plank nail books wall mount'], { encoding: 'utf8', env: { ...process.env, S56_SHELF: shelf } });
console.log('4. on the shelf, linked to the synonym list:\n' + r.stdout.split('\n').map(l => '   ' + l).join('\n').trimEnd());
if (r.status) { console.error(r.stderr); process.exit(r.status); }
console.log(`\nload it:   import { wallShelf } from '${imp(file)}';\nchange it: copy it to a new file, change a dial or a part, rerun its test, and put it on the shelf with bin/add.mjs.`);
