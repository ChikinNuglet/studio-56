// dresser.mjs: the Studio 56 dresser CORE. Two jobs, no API, no timer:
//  1. MATERIAL: a word -> the nearest FINISHED studio material (one in lib/stock/materials.mjs that has its own entry on the optics shelf,
//     lib/stock/optics.mjs), reached through the synonym list (lib/words, read by bin/find.mjs) and the catalog's material words; and its
//     colour (the optics albedo as sRGB; a metal by its own F0 deepened F0^3, brightness kept: an ESTIMATE for a drawn look, said).
//  2. THE SOURCED DRAWING LOG: a page per piece the studio knows how to draw: its source (a free reference: Wikipedia, CC BY-SA 4.0,
//     fetched by its public API, the revision pinned), the licence, the revision id, the numbers read out of it, and the nearest finished
//     material the source names. A page that exists is reused, never refetched; a fetch happens only when asked (--fetch).
// Pages and fetched articles go in the PROJECT, never the plugin: ./studio56/drawn/<piece>.json and ./studio56/refs/ (S56_SHELF=dir moves it).
import fs from 'node:fs';
import { MATERIALS } from '../stock/materials.mjs';
import { OPTICS, ALIAS, optics } from '../stock/optics.mjs';
import { core, norm, toks, stem } from '../../bin/find.mjs';

const ROOT = new URL('../../', import.meta.url);
export const SHELF_DIR = process.env.S56_SHELF || process.cwd() + '/studio56';
export const LICENCE = 'CC BY-SA 4.0 (Wikipedia article text: credit the article, keep share-alike if the page ships)';
export const LOOKUPS = JSON.parse(fs.readFileSync(new URL('lookups.json', import.meta.url), 'utf8'));

const enc = v => Math.round(255 * Math.max(0, Math.min(1, v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055)));
const metalLook = o => { if (o.kind !== 'metal') return o.albedo || o.F0; const c = o.F0.map(v => v ** 3), k = Math.max(...o.F0) / Math.max(...c); return c.map(v => v * k); };
/** the optics entry's colour as #rrggbb */
export const hexOf = key => '#' + metalLook(optics(key)).map(enc).map(x => x.toString(16).padStart(2, '0')).join('');

let FIN = null;
/** FINISHED materials: name -> { optics key, sure }. Finished = in materials.mjs AND on the optics shelf (by its own name or an alias). */
export function finished() {
  if (FIN) return FIN; FIN = {};
  for (const n of Object.keys(MATERIALS)) { const k = OPTICS[n] ? n : ALIAS[n]; if (k && OPTICS[k]) FIN[n] = { optics: k, sure: OPTICS[k].sure || '' }; }
  return FIN;
}
const lowFin = () => Object.fromEntries(Object.keys(finished()).map(n => [n.toLowerCase(), n]));
let CAT = null;
/** the catalog's material entries (lib/stock/catalog.json, kind "material (...)", from materials.mjs), by lower-case name */
export function catalogMaterials() {
  if (CAT) return CAT; CAT = {};
  for (const x of JSON.parse(fs.readFileSync(new URL('lib/stock/catalog.json', ROOT), 'utf8')))
    if (x.kind.startsWith('material (') && x.file.endsWith('materials.mjs')) CAT[x.name.toLowerCase()] = x;
  return CAT;
}
const CSTOP = new Set('a an the of and or with in on into to for by from its it is as so not but one two very about under over long than they them barely easily made make solid wire playdough rod'.split(' '));
const ctoks = s => new Set(toks(String(s).replace(/-/g, ' ')).filter(t => !CSTOP.has(t) && t.length > 2).map(stem));
// what a word reaches: its own forms, and the synonym list's words for it KEPT WHOLE (a phrase like "rolling paper" stays one phrase, never a
// loose "paper": the studio's word core learned that on Dec 5). stems: also each reached word's stem (the first hop matches stems).
const reachOf = (w, stems) => { const C = core(), out = new Set(), add = x => { out.add(x); if (stems) out.add(stem(x)); };
  for (const t of toks(w)) { add(t); add(stem(t)); }
  for (const f of new Set([norm(w), stem(norm(w))])) for (const s of C.get(f) || []) add(s);
  return out; };

/** a word -> { material, how, colour, optics, sure } (the nearest finished material), or null if nothing reaches one */
export function nearestMaterial(word) {
  const F = finished(), LF = lowFin(), C = catalogMaterials(), w = String(word).toLowerCase().trim();
  const done = (lname, how) => { const n = LF[lname]; return { word: w, material: n, how, colour: hexOf(F[n].optics), optics: F[n].optics, sure: F[n].sure }; };
  if (LF[w]) return done(w, `"${w}" is a finished studio material`);
  const reach = reachOf(w, true);
  let item = C[w], best = null;
  if (!item) {   // (a) the word, or a same-meaning word, is a word of a catalog material's NAME; (b) the literal word is in a FINISHED one's description
    for (const [n, it] of Object.entries(C)) {
      const nt = ctoks(n), sw = stem(w), score = (nt.has(sw) || (nt.size === 1 && [...nt].some(x => reach.has(x)))) ? 3 : (LF[n] && ctoks(it.words).has(sw) ? 2 : 0);
      if (score && (!best || score > best[0] || (score === best[0] && LF[n] && !LF[best[1]]))) best = [score, n];
    }
    if (best) item = C[best[1]];
    if (item && LF[item.name.toLowerCase()]) return done(item.name.toLowerCase(), `"${w}" -> the catalog's "${item.name}" ` + (best[0] === 3 ? '(its name)' : '(the word is in its description)'));
  }
  if (!item) return null;
  const n = item.name.toLowerCase();
  if (LF[n]) return done(n, `"${w}" is the catalog material "${n}"`);
  // hop 2: a material that is not finished -> the finished one whose catalog description shares the most words (each through the synonym list)
  const mine = new Set([...ctoks(item.words)].filter(x => !ctoks(n).has(x))), mineE = new Set();
  for (const t of [...mine, ...ctoks(n)]) for (const x of reachOf(t, false)) mineE.add(x);
  let top = null;
  for (const f of Object.keys(LF)) {
    if (!C[f]) continue;
    const theirs = new Set([...ctoks(C[f].words), ...ctoks(f)]), shared = [...mine].filter(x => theirs.has(x)).sort();
    const named = [...ctoks(f)].filter(x => mine.has(x) || mineE.has(x)).sort(), form = C[f].kind === item.kind ? 1 : 0;
    const score = shared.length + 3 * named.length + form;
    if (!top || score > top[0]) top = [score, f, shared.slice(0, 6), named, form];
  }
  if (!top || top[0] < 3) return null;   // one shared word plus the same form is not "nearest"
  return done(top[1], `"${w}" -> the catalog's "${n}" (not finished: no optics entry) -> nearest finished "${LF[top[1]]}" ` +
    (top[3].length ? `(its description, through the synonym list, names it: ${top[3].join(', ')})` : `(shared description words: ${top[2].join(', ')}${top[4] ? '; same form' : ''})`));
}

const MATWORDS = ['cotton', 'linen', 'wool', 'felt', 'silk', 'leather', 'canvas', 'cloth', 'sailcloth', 'paper', 'wood', 'bone', 'metal', 'brass',
  'steel', 'copper', 'tin', 'iron', 'aluminium', 'aluminum', 'plastic', 'fibreglass', 'fiberglass', 'glass', 'wax', 'acrylic', 'tweed'];
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** material words in the order a text first names them */
export function materialsIn(text) {
  const low = ' ' + String(text).toLowerCase() + ' ', got = new Map();
  for (const m of [...MATWORDS, ...Object.keys(catalogMaterials()).filter(m => !m.includes(' '))]) { const p = low.search(new RegExp('\\b' + esc(m) + '\\b')); if (p >= 0 && !got.has(m)) got.set(m, p); }
  return [...got].sort((a, b) => a[1] - b[1] || (a[0] < b[0] ? -1 : 1)).map(x => x[0]);
}
export const sentences = (text, words) => String(text).split(/(?<=[.!?])\s+/).filter(s => words.some(w => new RegExp('\\b' + esc(w)).test(s.toLowerCase()))).map(s => s.trim().replace(/\n/g, ' '));

const today = () => new Date().toISOString().slice(0, 10);
const slug = t => t.replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '');
/** one Wikipedia article: plain text + its revision id. Kept in ./studio56/refs/ and reused; fetched (once) only when fetch is true. */
export async function ref(title, { dir = SHELF_DIR, fetch: may = false, get = null } = {}) {
  const f = `${dir}/refs/${slug(title)}.json`;
  if (fs.existsSync(f)) return JSON.parse(fs.readFileSync(f, 'utf8'));
  if (!may) return null;
  const url = 'https://en.wikipedia.org/w/api.php?action=query&format=json&redirects=1&prop=extracts|revisions&explaintext=1&rvprop=ids|timestamp&titles=' + encodeURIComponent(title);
  let p = null;
  for (const wait of [0, 15, 40]) {
    if (wait) await new Promise(r => setTimeout(r, wait * 1000));
    try { const raw = get ? await get(url, title) : await (await fetch(url, { headers: { 'User-Agent': 'studio56-reference-lookup/1.0 (local, no account)' } })).json();
      p = Object.values(raw.query.pages)[0]; break; } catch (e) { p = null; }
  }
  if (!p || !p.extract) return null;
  const rv = p.revisions[0];
  const out = { title: p.title, asked: title, revid: rv.revid, timestamp: rv.timestamp, fetched: today(), url: `https://en.wikipedia.org/w/index.php?oldid=${rv.revid}`, licence: LICENCE, text: p.extract };
  fs.mkdirSync(`${dir}/refs`, { recursive: true }); fs.writeFileSync(f, JSON.stringify(out, null, 1)); return out;
}

/** the log page for a piece: reused if it is there; else (only with fetch) looked up, written, and marked new.
 *  def = a lookup (LOOKUPS[piece] or your own { ref, about: [...], words, also?, made_about?, nums?: { name: { regex, times, article? } } }) */
export async function page(piece, { dir = SHELF_DIR, fetch: may = false, def = null, get = null } = {}) {
  const f = `${dir}/drawn/${slug(piece)}.json`;
  if (fs.existsSync(f)) return { ...JSON.parse(fs.readFileSync(f, 'utf8')), reused: true };
  const d = def || LOOKUPS[piece];
  if (!d) return { piece, missing: `no lookup for "${piece}": give one (--ref "<article title>" --about "word,word")` };
  if (!may) return { piece, missing: `no page yet for "${piece}": run again with --fetch to look it up (one request to en.wikipedia.org, kept)` };
  const src = await ref(d.ref, { dir, fetch: true, get }), also = d.also ? await ref(d.also, { dir, fetch: true, get }) : null;
  if (!src) return { piece, missing: `the article "${d.ref}" could not be fetched (offline?)` };
  const numbers = {}, quotes = [];
  for (const [name, n] of Object.entries(d.nums || {})) {
    const art = n.article ? also : src, m = art && new RegExp(n.regex).exec(art.text);
    if (m) { numbers[name] = Math.round(parseFloat(m[1]) * n.times * 100) / 100; quotes.push({ from: art.title, revid: art.revid, says: m[0].slice(0, 120) }); }
  }
  const madeText = also && d.made_about ? sentences(also.text, d.made_about).join(' ') : sentences(src.text, d.about).join(' ');
  const madeOf = materialsIn(madeText);
  let material = null; for (const w of madeOf) { material = nearestMaterial(w); if (material) break; }
  const pg = { piece, words: d.words, source: [src, also].filter(Boolean).map(a => ({ title: a.title, url: a.url, revid: a.revid, revision_time: a.timestamp, licence: a.licence, fetched: a.fetched })),
    numbers, number_quotes: quotes, source_says: sentences(src.text, d.about).slice(0, 3).map(s => s.slice(0, 240)),
    made_of_per_source: madeOf, made_of_from: (also && d.made_about ? also : src).title + ' r' + (also && d.made_about ? also : src).revid,
    material: material ? { name: material.material, how: material.how, colour: material.colour, optics: material.optics, sure: material.sure } : null,
    gaps: [...(material ? [] : ['no finished studio material reached from what the source names: ' + (madeOf.join(', ') || 'nothing')]),
           ...Object.keys(d.nums || {}).filter(k => !(k in numbers)).map(k => `number "${k}" not found in the article (its text changed?)`)],
    written: today(), by: 'the Studio 56 dresser (lib/dresser/dresser.mjs)' };
  fs.mkdirSync(`${dir}/drawn`, { recursive: true }); fs.writeFileSync(f, JSON.stringify(pg, null, 1) + '\n');
  return { ...pg, reused: false, new: true };
}
