#!/usr/bin/env node
// dresser.mjs: the Studio 56 dresser core from the command line (lib/dresser/dresser.mjs).
//   node bin/dresser.mjs material oak tweed brass     each word -> the nearest finished studio material, how it was reached, its colour
//   node bin/dresser.mjs finished                     every finished material (materials.mjs + an optics entry) and its colour
//   node bin/dresser.mjs lookups                      the pieces the studio already knows how to look up
//   node bin/dresser.mjs page buttons                 the drawing-log page for a piece (./studio56/drawn/), if it is there
//   node bin/dresser.mjs page buttons --fetch         look it up (once, kept) if it is not: one request to en.wikipedia.org
//   node bin/dresser.mjs page anvil --ref "Anvil" --about "steel,iron,horn" --fetch   a piece of your own
import { nearestMaterial, finished, hexOf, LOOKUPS, page } from '../lib/dresser/dresser.mjs';
const a = process.argv.slice(2), opt = k => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : null; };
const cmd = a[0];
if (cmd === 'material') {
  for (const w of a.slice(1)) { const r = nearestMaterial(w);
    console.log(r ? `${w}: ${r.material}  ${r.colour}  (optics "${r.optics}", ${r.sure || 'unlabelled'})\n    ${r.how}` : `${w}: nothing on the shelf reaches a finished material (a gap: say it, don't fake it)`); }
} else if (cmd === 'finished') {
  for (const [n, f] of Object.entries(finished())) console.log(`${n.padEnd(28)} ${hexOf(f.optics)}  optics "${f.optics}" (${f.sure || 'unlabelled'})`);
} else if (cmd === 'lookups') {
  for (const [k, d] of Object.entries(LOOKUPS)) console.log(`${k.padEnd(14)} Wikipedia "${d.ref}"${d.also ? ' + "' + d.also + '"' : ''}${d.nums ? '; numbers: ' + Object.keys(d.nums).join(', ') : ''}`);
} else if (cmd === 'page' && a[1]) {
  const def = opt('--ref') ? { ref: opt('--ref'), about: (opt('--about') || a[1]).split(',').map(s => s.trim()), words: a[1] } : null;
  const pg = await page(a[1], { fetch: a.includes('--fetch'), def });
  console.log(JSON.stringify(pg, null, 1));
  if (pg.missing) process.exit(1);
} else {
  console.log('usage: node bin/dresser.mjs material <word> ... | finished | lookups | page <piece> [--fetch] [--ref "Article" --about "w1,w2"]');
  process.exit(cmd ? 1 : 0);
}
