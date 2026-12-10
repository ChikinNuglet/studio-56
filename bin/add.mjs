#!/usr/bin/env node
// add.mjs: put a new piece on the shelf and link it to the synonym list, so a search for any same-meaning word finds it.
//   node bin/add.mjs --name "kettle (electric, 1.7 l)" --file studio56/kettle.mjs --how "kettle({ litres, watts })" \
//                    --kind "tool (dial: watts)" --words "kettle boil boiling water heater jug"
//   node bin/add.mjs --check          re-test every piece on the project shelf
// Every kind goes on the same shelf: a made thing or tool (--kind tool), a material (--kind material: its entry in studio56/materials.mjs,
// see bin/swatch.mjs), a handbook page (--kind "handbook page": studio56/handbook/<page>.md), a book (--kind book: studio56/bookshelf/).
// The project shelf is ./studio56/ (its list: ./studio56/catalog.json; S56_SHELF=dir to use another folder).
// What "linked" means: each word is one the synonym list knows, so the list carries a search from its same-meaning words to this piece.
// A word the list does not know reaches nothing past itself: add an everyday word for it that the list does know.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { PROJECT_CATALOG, SHELF_DIR, core, toks, stem, norm, find } from './find.mjs';

const args = process.argv.slice(2), opt = {};
for (let i = 0; i < args.length; i++) if (args[i].startsWith('--')) { const k = args[i].slice(2); opt[k] = args[i + 1] && !args[i + 1].startsWith('--') ? args[++i] : true; }
const C = core(), known = w => C.has(w) || C.has(stem(w));
const shelf = () => fs.existsSync(PROJECT_CATALOG) ? JSON.parse(fs.readFileSync(PROJECT_CATALOG, 'utf8')) : [];

/** search each linked word's same-meaning words; the piece must come back in the top 10 */
function reach(it) {
  const words = [...new Set(toks(it.name + ' ' + it.words))], linked = words.filter(known), missing = words.filter(w => !known(w)), tried = [];
  for (const w of linked.slice(0, 8)) {
    const syn = [...(C.get(w) || C.get(stem(w)) || [])].filter(s => !s.includes(' ') && !words.includes(s)).slice(0, 2);
    for (const s of syn) tried.push([s, w, find(s).slice(0, 10).some(h => h.it.name === it.name)]);
  }
  return { linked, missing, tried };
}
function report(it, r) {
  console.log(`${it.name}\n  linked to the synonym list: ${r.linked.join(', ') || 'none'}`);
  if (r.missing.length) console.log(`  not in the synonym list (reach only themselves): ${r.missing.join(', ')}`);
  for (const [s, w, ok] of r.tried) console.log(`  ${ok ? 'found ' : 'MISSED'} searching "${s}" (same as "${w}")`);
}

if (opt.check) {
  const list = shelf(); if (!list.length) { console.log('the project shelf is empty (' + PROJECT_CATALOG + ')'); process.exit(0); }
  let bad = 0; for (const it of list) { if (!fs.existsSync(path.resolve(path.dirname(PROJECT_CATALOG), '..', it.file))) { console.log(`MISSING FILE ${it.file} (${it.name})`); bad++; } const r = reach(it); report(it, r); if (toks(it.words).filter(known).length < 3) bad++; }
  console.log(bad ? `${bad} problem(s)` : 'every piece is on the shelf, its file exists, and the synonym list reaches it'); process.exit(bad ? 1 : 0);
}

for (const k of ['name', 'file', 'how', 'words']) if (!opt[k] || opt[k] === true) { console.error(`add.mjs: --${k} is needed (see the top of this file)`); process.exit(2); }
const file = path.relative(path.resolve(path.dirname(PROJECT_CATALOG), '..'), path.resolve(opt.file)).split(path.sep).join('/');   // stored with '/' so a shelf moves between Windows and Mac
if (!fs.existsSync(path.resolve(opt.file))) { console.error(`add.mjs: no file at ${opt.file}: make the piece first, then put it on the shelf`); process.exit(2); }
const PLUGIN = fileURLToPath(new URL('../', import.meta.url)), inside = (a, b) => !path.relative(b, a).startsWith('..') && !path.isAbsolute(path.relative(b, a));
if (inside(path.resolve(opt.file), PLUGIN)) { console.error(`add.mjs: ${opt.file} is inside the plugin, which updates replace. Save new pieces in the project's own shelf: ${SHELF_DIR}`); process.exit(2); }
if (!inside(path.resolve(opt.file), path.resolve(SHELF_DIR))) console.log(`note: ${opt.file} is outside the project shelf (${SHELF_DIR}); it is listed, but keep new pieces in the shelf folder`);
const it = { name: opt.name, kind: opt.kind && opt.kind !== true ? opt.kind : 'piece', file, how: opt.how, words: toks(opt.words).join(' ') };
const r = reach(it), given = toks(opt.words).filter(known);
if (given.length < 3 && !opt.force) {
  report(it, r);
  console.error('\nadd.mjs: fewer than 3 of your --words are in the synonym list. Add everyday words people would type for this (a plumber\'s word, a child\'s word), check them with: node bin/find.mjs --like <word>. --force to add anyway.');
  process.exit(1);
}
const list = shelf().filter(x => x.name !== it.name); list.push(it);
fs.mkdirSync(path.dirname(PROJECT_CATALOG), { recursive: true }); fs.writeFileSync(PROJECT_CATALOG, JSON.stringify(list, null, 1) + '\n');
report(it, reach(it));
console.log(`\non the shelf: ${PROJECT_CATALOG} (${list.length} project pieces)\n` + (/\.m?js$/.test(opt.file) ? `load it:  import { ... } from '${path.sep === '/' ? path.resolve(opt.file) : pathToFileURL(path.resolve(opt.file)).href}';` : `open it:  ${path.resolve(opt.file)}`));
