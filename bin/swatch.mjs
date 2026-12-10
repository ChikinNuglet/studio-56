#!/usr/bin/env node
// swatch.mjs: THE SWATCH BOOK. Every material the studio can build with, one swatch each: its weight with the unit, its colour (only if
// the studio has a measured colour for it), how it is made, and where every number came from. The page is built from the material
// list and the light list (lib/stock/materials.mjs, optics.mjs); nothing on it is typed by hand.
//   node bin/swatch.mjs                 -> ./studio56/swatch-book.md + swatch-book.html (the plugin's materials + the project's)
//   node bin/swatch.mjs pine            one material, in full
// ADD A MATERIAL (it goes in the PROJECT, never the plugin): put it in ./studio56/materials.mjs,
//   import { MATERIALS } from '<plugin folder>/lib/stock/materials.mjs';
//   Object.assign(MATERIALS, { 'cherry': { form: 'solid', density: 560, sg: 0.47, source: 'USDA Wood Handbook table 5-3a: black cherry SG 0.47 ...', checked: '...' } });
// import that file before make(world, 'cherry', shape), then: node bin/add.mjs --kind material --file studio56/materials.mjs --name cherry ...
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { SHELF_DIR } from './find.mjs';
const { MATERIALS } = await import('../lib/stock/materials.mjs');
const { optics } = await import('../lib/stock/optics.mjs');
const plugin = new Set(Object.keys(MATERIALS)), projFile = path.join(SHELF_DIR, 'materials.mjs');
if (fs.existsSync(projFile)) await import(pathToFileURL(path.resolve(projFile)).href);
const srgb = c => { c = Math.max(0, Math.min(1, c)); return Math.round(255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055)); };
const colourOf = name => { try { const o = optics(name); const a = o && (o.albedo || o.F0); return a ? '#' + a.map(v => srgb(v).toString(16).padStart(2, '0')).join('') : null; } catch { return null; } };
const weight = m => m.density ? `${m.density} kg/m3` : m.gsm ? `${m.gsm} g/m2` : m.layers ? 'layered' : 'no weight yet';
const rows = Object.entries(MATERIALS).map(([name, m]) => ({ name, m, where: plugin.has(name) ? 'plugin' : 'project', colour: colourOf(name) }));
const one = process.argv[2];
if (one) { const r = rows.find(r => r.name === one); if (!r) { console.error(`no material "${one}" (node bin/find.mjs --in materials ${one})`); process.exit(1); }
  console.log(`${r.name} (${r.where})\n  form: ${r.m.form}   weight: ${weight(r.m)}   colour: ${r.colour || 'no measured colour yet'}\n  made: ${r.m.made || '-'}\n  source: ${r.m.source || 'NONE: a finding'}\n  checked: ${r.m.checked || '-'}`); process.exit(0); }
const forms = [...new Set(rows.map(r => r.m.form))];
const md = [`# The swatch book (${rows.length} materials: ${rows.filter(r => r.where === 'plugin').length} from the plugin, ${rows.filter(r => r.where === 'project').length} from this project)`, '',
  'Built by `node bin/swatch.mjs` from the material list and the light list. A colour is shown only where the studio has a measured one.', ''];
const html = [`<!doctype html><meta charset="utf-8"><title>Swatch book</title><style>body{font:14px/1.4 Helvetica,Arial,sans-serif;background:#f6f1e7;color:#120a05;margin:24px}
.s{display:inline-block;width:250px;vertical-align:top;margin:6px;padding:10px;background:#fffdf8;border:1px solid #d9cfbf}.c{height:46px;border:2px solid #120a05;margin-bottom:6px}
.n{background:repeating-linear-gradient(45deg,#eee,#eee 6px,#fff 6px,#fff 12px)}small{color:#5a4d40}</style><h1>The swatch book</h1><p>${md[2]}</p>`];
for (const f of forms) {
  md.push(`## ${f}`, '', '| material | weight | colour | from | source |', '|---|---|---|---|---|'); html.push(`<h2>${f}</h2>`);
  for (const r of rows.filter(r => r.m.form === f)) {
    md.push(`| ${r.name} | ${weight(r.m)} | ${r.colour || 'not measured'} | ${r.where} | ${(r.m.source || 'NONE').replace(/\|/g, '/')} |`);
    html.push(`<div class="s"><div class="c ${r.colour ? '' : 'n'}" style="${r.colour ? 'background:' + r.colour : ''}"></div><b>${r.name}</b> <small>(${r.where})</small><br>${weight(r.m)}${r.colour ? '' : ' · colour not measured'}<br><small>${(r.m.source || 'no source: a finding').replace(/</g, '&lt;').slice(0, 220)}</small></div>`);
  }
  md.push('');
}
fs.mkdirSync(SHELF_DIR, { recursive: true });
fs.writeFileSync(path.join(SHELF_DIR, 'swatch-book.md'), md.join('\n')); fs.writeFileSync(path.join(SHELF_DIR, 'swatch-book.html'), html.join('\n'));
const noSource = rows.filter(r => !r.m.source).map(r => r.name);
console.log(`swatch book: ${rows.length} materials (${rows.filter(r => r.colour).length} with a measured colour) -> ${path.join(SHELF_DIR, 'swatch-book.md')} + .html` + (noSource.length ? `\nno source (findings): ${noSource.join(', ')}` : '\nevery material has a source'));
