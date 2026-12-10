// dresser-test.mjs: the dresser core, offline. A word reaches a finished material and its colour; the drawing log writes a page from an
// article (a fixture here, no network), then REUSES it and never fetches again.   node lib/stock/control/dresser-test.mjs
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { nearestMaterial, finished, page } from '../../dresser/dresser.mjs';
let fails = 0; const ok = (name, cond, info) => { console.log((cond ? 'PASS ' : 'FAIL ') + name + ' ' + JSON.stringify(info)); if (!cond) fails++; };
const F = finished();
ok('finished materials: on the materials shelf AND the optics shelf', Object.keys(F).length > 10, { finished: Object.keys(F).length });
for (const [w, want] of [["oak", "pine"], ["pine", "pine"], ["lumber", "pine"], ["brass", "brass"], ["steel", "steel"], ["denim", "cotton"], ["leather", "printer paper"], ["rope", "cotton"], ["glass", "glass"], ["cardboard", "cardboard"], ["wool", "cotton"], ["cotton", "cotton"]]) { const r = nearestMaterial(w);
  ok(`"${w}" -> ${want}`, r && r.material === want && /^#[0-9a-f]{6}$/.test(r.colour), r && { material: r.material, colour: r.colour, how: r.how }); }
ok('a word that reaches nothing says so (null)', nearestMaterial('zzzz') === null, null);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 's56-dresser-')); let calls = 0;
const ART = { query: { pages: { 1: { title: 'Button', revisions: [{ revid: 123, timestamp: '2026-01-01T00:00:00Z' }],
  extract: 'Buttons are most often made of plastic but may be made of metal, wood or seashell. A shirt button is 16 lignes (10.16 mm) and a jacket button 32 lignes (20.32 mm).' } } } };
const get = async () => { calls++; return ART; };
const no = await page('buttons', { dir, get });
ok('no page and no --fetch: nothing is fetched, it says how', no.missing && calls === 0, { missing: no.missing });
const p1 = await page('buttons', { dir, fetch: true, get });
ok('a fetched page: source, licence, revision id, numbers', p1.new && p1.source[0].revid === 123 && /CC BY-SA/.test(p1.source[0].licence) && p1.numbers.shirt_button_mm === 10.16 && p1.numbers.jacket_button_mm === 20.32,
  { numbers: p1.numbers, made_of: p1.made_of_per_source, material: p1.material && p1.material.name });
const p2 = await page('buttons', { dir, fetch: true, get });
ok('the page is reused, never refetched', p2.reused === true && calls === 1, { calls });
fs.rmSync(dir, { recursive: true, force: true });
console.log(fails ? `${fails} FAILED` : 'ALL PASS'); process.exit(fails ? 1 : 0);
