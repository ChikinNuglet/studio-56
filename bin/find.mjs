#!/usr/bin/env node
// find.mjs: find anything in Studio 56 by a word, through the synonym list.
//   node bin/find.mjs hammer quilt sofa        one word at a time
//   node bin/find.mjs --list                   everything, by kind
//   node bin/find.mjs --like sofa              what the synonym list gives for a word
//   node bin/find.mjs --root                   the plugin's folder (for import lines)
//   node bin/find.mjs --in handbook duck       look in one place only: pieces, materials, stock, handbook, bookshelf, project
// Every word goes through the synonym list (lib/words/, the Wordset dictionary: 71,056 words, 120,945 links), so "sofa"
// reaches the couch, "glue" the paste, "clamp" the bolt. A word that finds nothing is a finding: build the thing from the
// substances and materials, and say it was missing. Never fake it.
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
const ROOT = new URL('../', import.meta.url);
// Every place is searched at once: the plugin's pieces, tools and materials (lib/stock/catalog.json, the swatch book's materials too),
// its handbook pages (handbook/), its bookshelf of real plans (lib/bookshelf/INDEX.json), and the PROJECT's own shelf
// (./studio56/: catalog.json from bin/add.mjs, words.json from bin/words.mjs). New things always go in the project, never the plugin.
export const SHELF_DIR = process.env.S56_SHELF || process.cwd() + '/studio56';
export const PROJECT_CATALOG = SHELF_DIR + '/catalog.json', PROJECT_WORDS = SHELF_DIR + '/words.json';
const readJSON = u => JSON.parse(fs.readFileSync(u, 'utf8'));
let BOOKS = null;
const bookshelf = () => BOOKS ??= fs.existsSync(new URL('lib/bookshelf/INDEX.json', ROOT)) ? readJSON(new URL('lib/bookshelf/INDEX.json', ROOT)).plans.map(p => ({
  name: `${p.heading} (${p.book}, ${p.year})`, kind: `plan (bookshelf: ${p.subject}, ${p.type})`, file: p.file,
  how: `open the book and find the heading "${p.heading}"; ${p.licence}`, words: `${p.plan} ${p.heading} ${p.subject} ${p.type}` })) : [];
const loadItems = () => [...readJSON(new URL('lib/stock/catalog.json', ROOT)), ...bookshelf(),
  ...(fs.existsSync(PROJECT_CATALOG) ? readJSON(PROJECT_CATALOG).map(it => ({ ...it, shelf: 'project' })) : [])];
const PLACES = { pieces: it => !/^(material|plan|handbook)/.test(it.kind) && !it.shelf, materials: it => /^material/.test(it.kind), handbook: it => /^handbook/.test(it.kind),
  bookshelf: it => /^plan \(bookshelf/.test(it.kind) || /^book/.test(it.kind), stock: it => /grove|stone|crystal|steel|timedial|tree/.test(it.file) || /^stock/.test(it.kind), project: it => it.shelf === 'project' };
const STOP = new Set('a an the and or of to in on at for with by from that this it its is are was were be as into than then so but not no do does did what which who how why when where his her their our your my i you he she we they them him me us thing things something anything some any one two big small little very just like kind sort'.split(' '));
const W_DIRECT = 3.0, W_CORE = 1.2;

export const norm = w => w.toLowerCase().replace(/[^a-z' -]/g, '').trim();
export function stem(w) {
  for (const [suf, rep] of [['ies', 'y'], ['sses', 'ss'], ['ing', ''], ['ed', ''], ['es', ''], ['s', '']])
    if (w.length > suf.length + 2 && w.endsWith(suf) && !w.endsWith('ss')) return w.slice(0, -suf.length) + rep;
  return w;
}
export const toks = s => (String(s).toLowerCase().match(/[a-z']+/g) || []).filter(t => t.length > 1 && !STOP.has(t));

let CORE = null;
/** forget the loaded list (after bin/words.mjs saves new words) */
export const reloadWords = () => { CORE = null; };
/** the synonym list: word -> same-meaning words, both directions */
export function core() {
  if (CORE) return CORE;
  const raw = JSON.parse(fs.readFileSync(new URL('lib/words/wordset-synonyms.json', ROOT), 'utf8')); CORE = new Map();
  const link = (a, b) => { if (!CORE.has(a)) CORE.set(a, new Set()); CORE.get(a).add(b); };
  for (const [w, syns] of Object.entries(raw)) { const a = norm(w); for (const s of syns || []) { const b = norm(s); if (!a || !b || a === b) continue; link(a, b); link(b, a); } }
  if (fs.existsSync(PROJECT_WORDS)) for (const [w, syns] of Object.entries(readJSON(PROJECT_WORDS))) {   // the project's own words (bin/words.mjs)
    const a = norm(w); for (const s of syns || []) { const b = norm(s); if (!a || !b || a === b) continue; link(a, b); link(b, a); } }
  return CORE;
}
/** every word the ask reaches: Map word -> [weight, how] */
export function expand(words) {
  const out = new Map(), C = core();
  const put = (w, wt, how) => { const t0 = toks(w); for (const t of new Set([...t0, ...t0.map(stem)])) if (t && (!out.has(t) || out.get(t)[0] < wt)) out.set(t, [wt, how]); };
  for (let w of words) {
    w = norm(w); if (!w || STOP.has(w)) continue;
    put(w, W_DIRECT, 'asked');
    for (const f of new Set([w, stem(w)])) for (const s of C.get(f) || []) put(s, W_CORE, `same as "${w}"`);
  }
  return out;
}
export function find(word, place = null) {
  const reach = expand([word]), hits = [], items = loadItems().filter(it => !place || PLACES[place](it));
  for (const it of items) {
    const t0 = toks(it.name + ' ' + it.words), all = new Set([...t0, ...t0.map(stem)]);
    let best = null; for (const t of all) if (reach.has(t)) { const [wt, how] = reach.get(t); if (!best || wt > best[0] || (wt === best[0] && t > best[1])) best = [wt, t, how]; }
    if (best) hits.push({ best, it, named: toks(it.name).some(x => reach.has(x)) });
  }
  hits.sort((a, b) => (b.best[0] - a.best[0]) || (b.named - a.named));   // a thing NAMED by the word beats one that only mentions it
  return hits;
}

let args = process.argv.slice(2), place = null;
if (args[0] === '--in') { place = args[1]; args = args.slice(2); if (!PLACES[place]) { console.error(`--in takes one of: ${Object.keys(PLACES).join(', ')}`); process.exit(2); } }
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {   // "am I being run", as file URLs: holds on Windows too
  if (args[0] === '--root') console.log(fileURLToPath(new URL('.', ROOT)).replace(/[\\/]$/, ''));
  else if (!args.length || args[0] === '--list') {
    const by = new Map(), items = loadItems();
    for (const it of items) { const k = it.kind.split(/[ ·(;]/)[0]; if (!by.has(k)) by.set(k, []); by.get(k).push(it.name.split(':')[0]); }
    for (const [k, v] of by) console.log(`${k}: ${v.join(', ')}`);
  } else if (args[0] === '--like') {
    const w = norm(args.slice(1).join(' ')), C = core();
    console.log(`${w}\n  same as: ${[...new Set([...(C.get(w) || []), ...(C.get(stem(w)) || [])])].sort().slice(0, 30).join(', ') || 'nothing in the synonym list'}`);
  } else for (const w of args) {
    const hits = find(w, place), books = hits.filter(h => /^plan \(bookshelf/.test(h.it.kind)), shelf = hits.filter(h => !books.includes(h));
    console.log(`${w}:` + (hits.length ? '' : '  nothing in Studio 56 (a finding: build it from the substances and materials, and say it was missing)'));
    const show = ({ best: [, t, how], it }) => console.log(`  ${it.name.slice(0, 64).padEnd(64)}  ${it.file}   [${how}: ${t}]${it.shelf ? '  (project)' : ''}\n      ${it.kind.split(' · ')[0]}: ${it.how}`);
    shelf.slice(0, 8).forEach(show);
    if (books.length) { console.log(`  on the bookshelf (${books.length} plans; --in bookshelf for more):`); books.slice(0, place === 'bookshelf' ? 12 : 3).forEach(show); }
  }
}
