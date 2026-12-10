#!/usr/bin/env node
// selftest.mjs: does Studio 56 work on THIS computer? One PASS/SKIP/FAIL line per check, then a summary (about half a minute).
// The slim edition's 9 checks for the whole studio, plus the edition's own pages and a quick run of the recipe library, the math
// library, the dresser and the one box (14 checks).
//   node bin/selftest.mjs [--strict] [--list] [--allow-changed]      --record-mac FILE: (reference Mac only) save the results to FILE
// Node only, no network, no shell, paths via node:path/node:url: Windows, Linux, macOS. Child runs get a clean environment (no
// S56_SHELF, N, SUB...), and the starter runs in a temp folder, so nothing is written outside os.tmpdir().
// PROOF OF WORK: every check reports a tally; bin/selftest-mac.json keeps the reference's, and a missing or smaller tally FAILs.
// Tally 0 with no failure = SKIP. The clay run must match the reference's dent and kept depth within 0.1 mm and its world hash
// exactly (when the clay test prints one); the starter's nail lines (kg) and every number in its PASS rows must match too. Every file
// under bin/, lib/, starter/, handbook/, effects/, rules/ and onebox/ (not the record) must have the reference's sha256, or it is a NEW
// FAIL (--allow-changed names the files instead). The bookshelf's book pages are the one exception: the directory edition carries them
// as text, the GitHub edition with their pictures, so their bytes differ by edition; the check hashes the bookshelf's INDEX.json,
// README.md and licence, and counts every book page the index names (a missing page is a FAIL). Text files are hashed with CRLF read
// as LF (a Windows checkout). A FAIL the reference fails the same way (same detail) is KNOWN, any other is NEW;
// a reference check that did not run here is NEW; no record fails every check. Exit 1 on a NEW FAIL (--strict: any FAIL).
// THE EDITION'S PAGES: the top-level pages (README, SOURCES, LICENSE, AGENTS.md...), .claude-plugin/, skills/, commands/ and the book
// pages differ by edition, so the record keeps one set of hashes per edition ("pages": {"directory": ..., "github": ...}); the edition is
// "github" when AGENTS.md is there, else "directory". Recording one edition keeps the other edition's set already in the file.
// Python's __pycache__ folders are never hashed (Python writes them next to onebox/*.py on Linux and Windows; Claude, Dec 9 night CI).
// THE ONE BOX needs Python 3.8+: with no python3 / python / py on PATH that check is a SKIP, said (the box is the only Python part);
// it runs with BOX_MAX_LOAD=999 (one small build, under a second), so a busy computer does not turn a working box into a FAIL.
// The record guards nothing against someone who edits it: its own sha256 is printed on the first line, and a change to it shows
// in the repo's history (the git diff is the guard).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url)), LIB = path.join(ROOT, 'lib');
const A = process.argv.slice(2), STRICT = A.includes('--strict'), ALLOW = A.includes('--allow-changed'), RI = A.indexOf('--record-mac'), REC = RI >= 0 ? path.resolve(A[RI + 1] || '') : null;
const MACF = fileURLToPath(new URL('./selftest-mac.json', import.meta.url)), MACB = fs.existsSync(MACF) ? fs.readFileSync(MACF) : null, MAC = MACB && JSON.parse(MACB);
const lines = s => s.split(/\r?\n/), short = (s, n = 150) => (s.length > n ? s.slice(0, n - 3) + '...' : s);
const imp = f => import(pathToFileURL(path.join(LIB, ...f.split('/'))).href);
// files the computer itself writes into a folder (Finder, Explorer, Python): never part of the studio (checker round 2, fix 2)
const JUNK = new Set(['__pycache__', '.DS_Store', 'Thumbs.db', 'desktop.ini']);
const sha = b => createHash('sha256').update(b.includes(0) ? b : Buffer.from(b.toString('latin1').replace(/\r\n/g, '\n'), 'latin1')).digest('hex');
const DIRS = ['bin', 'lib', 'starter', 'handbook', 'effects', 'rules', 'onebox'];
const PAGE_DIRS = ['.claude-plugin', 'skills', 'commands'], EDITION = fs.existsSync(path.join(ROOT, 'AGENTS.md')) ? 'github' : 'directory';
const BOOKS = /^lib\/bookshelf\/(?!INDEX\.json$|README\.md$|LICENSE-GUTENBERG\.txt$)/;   // edition-dependent bytes (text or pictures)
const KEEP = ['PATH', 'SYSTEMROOT', 'WINDIR', 'TEMP', 'TMP', 'TMPDIR', 'LANG'], ENV = {};   // a clean environment: only what a process needs to start
for (const [k, v] of Object.entries(process.env)) if (KEEP.includes(k.toUpperCase())) ENV[k] = v;
let TMP;
function node(args, cwd = ROOT, timeout = 180000) {
  const r = spawnSync(process.execPath, args, { cwd, env: { ...ENV, HOME: TMP, USERPROFILE: TMP }, encoding: 'utf8', timeout, windowsHide: true });
  return { code: r.status, out: (r.stdout || '') + (r.stderr || '') + (r.error ? ' ' + r.error.message : '') };
}
const bin = n => path.join(ROOT, 'bin', n);
function tree() {   // every file under DIRS (not the record, not the book pages), '/' paths, sorted
  const out = {}, walk = d => { for (const e of fs.readdirSync(path.join(ROOT, d), { withFileTypes: true })) { const p = d + '/' + e.name; if (JUNK.has(e.name)) continue; if (BOOKS.test(p) && !e.isDirectory()) continue; e.isDirectory() ? walk(p) : p !== 'bin/selftest-mac.json' && (out[p] = sha(fs.readFileSync(path.join(ROOT, ...p.split('/'))))); } };
  for (const d of DIRS) if (fs.existsSync(path.join(ROOT, d))) walk(d);
  return Object.fromEntries(Object.entries(out).sort());
}
function bookPages() {   // every book page the bookshelf's index names: present, not empty, and its sha256 (for the edition's set)
  const f = path.join(LIB, 'bookshelf', 'INDEX.json'); if (!fs.existsSync(f)) return { n: 0, miss: ['lib/bookshelf/INDEX.json'], empty: [], sha: {} };
  const pages = [...new Set(JSON.parse(fs.readFileSync(f, 'utf8')).books.map(b => b.file))], sh = {}, empty = [];
  const miss = pages.filter(p => !fs.existsSync(path.join(ROOT, ...p.split('/'))));
  for (const p of pages) if (!miss.includes(p)) { const b = fs.readFileSync(path.join(ROOT, ...p.split('/'))); sh[p] = sha(b); if (b.length < 1024) empty.push(p); }
  return { n: pages.length, miss, empty, sha: sh };
}
function editionPages() {   // the top-level files and the plugin-only folders, '/' paths
  const out = {}, walk = d => { for (const e of fs.readdirSync(path.join(ROOT, d), { withFileTypes: true })) { const p = d + '/' + e.name; if (JUNK.has(e.name)) continue; e.isDirectory() ? walk(p) : (out[p] = sha(fs.readFileSync(path.join(ROOT, ...p.split('/'))))); } };
  for (const e of fs.readdirSync(ROOT, { withFileTypes: true })) if (e.isFile() && !e.name.startsWith('.git') && !JUNK.has(e.name)) out[e.name] = sha(fs.readFileSync(path.join(ROOT, e.name)));
  for (const d of PAGE_DIRS) if (fs.existsSync(path.join(ROOT, d))) walk(d);
  return out;
}
function python() {   // the one box's Python, if this computer has one: python3, python, then the Windows launcher py -3
  for (const [cmd, pre] of [['python3', []], ['python', []], ['py', ['-3']]]) {
    const r = spawnSync(cmd, [...pre, '-c', 'import sys; print(sys.version_info >= (3, 8))'], { env: ENV, encoding: 'utf8', timeout: 20000, windowsHide: true });
    if (r.status === 0 && /True/.test(r.stdout || '')) return [cmd, pre];
  }
  return null;
}
function findWord(w, re) {
  const r = node([bin('find.mjs'), w]), n = lines(r.out).filter(l => re.test(l)).length;
  const top = lines(r.out).filter(l => /\[(asked|same)/.test(l)).slice(0, 3).map(l => l.trim().split(/\s{2,}/)[0]);
  return { ok: r.code === 0 && n > 0, detail: `${n} line(s), exit ${r.code}` + (n ? '' : `; said "${lines(r.out)[0]}", top: ${top.join(', ') || 'none'}`), tally: { n } };
}

// each check returns { ok, detail, tally: { n }, vals? }; a FAIL's detail is how it failed (compared with the reference's)
let files = {}, pages = {};
const CHECKS = [
  ['files = the reference (sha256), every book page there', () => {
    files = tree(); const bk = bookPages();
    const m = (MAC && MAC.files) || {}, all = [...new Set([...Object.keys(files), ...Object.keys(m)])].sort();
    const ch = REC || !MAC ? [] : all.filter(f => files[f] !== m[f]).map(f => f + (!files[f] ? ' (missing)' : !m[f] ? ' (extra)' : ''));
    const n = Object.keys(files).length, ok = (!ch.length || ALLOW) && !bk.miss.length && !bk.empty.length;
    return { ok, detail: `${n} files hashed, ${bk.n - bk.miss.length} of ${bk.n} book pages there` + (bk.miss.length ? `; MISSING ${bk.miss.slice(0, 5).join(', ')}` : '') + (bk.empty.length ? `; EMPTY (under 1 KiB) ${bk.empty.slice(0, 5).join(', ')}` : '') + (ch.length ? `; changed since the reference: ${ch.slice(0, 20).join(', ')}${ch.length > 20 ? ` and ${ch.length - 20} more` : ''}` + (ALLOW ? ' (--allow-changed)' : '') : ''), tally: { n: n + bk.n } };
  }],
  [`the edition's pages and book pages = the reference (sha256)`, () => {
    const bk = bookPages(); pages = { ...editionPages(), ...bk.sha };
    const m = MAC && MAC.pages && MAC.pages[EDITION];
    if (REC || !MAC) return { ok: true, detail: `${EDITION} edition: ${Object.keys(pages).length} pages hashed`, tally: { n: 1 } };
    if (!m) return { ok: false, detail: `${EDITION} edition: the record has no page hashes for this edition (record it: --record-mac)`, tally: { n: 1 } };
    const all = [...new Set([...Object.keys(pages), ...Object.keys(m)])].sort();
    const ch = all.filter(f => pages[f] !== m[f]).map(f => f + (!pages[f] ? ' (missing)' : !m[f] ? ' (extra)' : ''));
    return { ok: !ch.length || ALLOW, detail: `${EDITION} edition: ${Object.keys(pages).length} pages hashed (top-level pages, ${PAGE_DIRS.join(', ')}, the ${Object.keys(bk.sha).length} book pages)` + (ch.length ? `; changed since the reference: ${ch.slice(0, 20).join(', ')}${ch.length > 20 ? ` and ${ch.length - 20} more` : ''}` + (ALLOW ? ' (--allow-changed)' : '') : ''), tally: { n: 1 } };
  }],
  ['engine fingerprint', async () => {
    // the box's own engine: dmath (same numbers as the workshop's cross test) + a small world: cape, rope, prop, chain, floor
    const P = await imp('physics/src/index.mjs'), a = new Float64Array(3000);
    for (let i = 0; i < 1000; i++) { const x = (i - 500) * 0.731; a[3 * i] = P.dsin(x); a[3 * i + 1] = P.dcos(x); a[3 * i + 2] = P.dexp(x * 0.01); }
    const w = new P.World({ gravity: [0, -9.81, 0], seed: 5, wind: { dir: [-1, 0, 0], strength: 1.5 } }), g = w.plane({ friction: 0.6 });
    const sp = w.driver('spine'), hi = w.driver('hitch'), pos = [], idx = [];
    for (let j = 0; j < 12; j++) for (let i = 0; i < 8; i++) pos.push(i / 7 * 0.6 - 0.3, 0.85 - j / 11 * 0.8, -0.4);
    for (let j = 0; j < 11; j++) for (let i = 0; i < 7; i++) { const q = i + 8 * j; idx.push(q, q + 8, q + 1, q + 1, q + 8, q + 9); }
    P.cape(w, { positions: new Float32Array(pos), index: new Uint32Array(idx), space: sp, pin: (x, y) => y > 0.84, colliders: [g] });
    P.rope(w, { from: sp, to: hi, length: 2, segments: 12, colliders: [g] });
    P.prop(w, { shape: 'box', size: [0.4, 0.4, 0.4], at: [2, 1.5, 0], spin: [1, 0, 2], colliders: [g] });
    P.chain(w, { root: sp, joints: [[0, 1, 0], [0, 1.15, 0], [0, 1.3, 0.03], [0, 1.45, 0.06]], stiffness: 0.4 });
    w.finalize();
    // the engine's dsin, never Math.sin: the machine's Math.sin rounds differently on Apple and Intel/AMD chips (first Windows run, Dec 9)
    const drive = k => { const t = (k + 1) / w.rate; sp.set([P.dsin(t), 0, 0], [0, 0, 0, 1]); hi.set([2 + 0.5 * P.dsin(1.7 * t), 0.4, 0], null); };
    const fp = { dmath: P.fnv1a([a]), world: [] };
    for (const t of [0.5, 2, 4]) { w.simulateTo(t, drive); fp.world.push(w.hash()); }
    return { ok: true, vals: { fp: JSON.stringify(fp) }, detail: JSON.stringify(fp), tally: { n: 1 + fp.world.length } };
  }],
  ['clay control: the reference dent and kept depth (and world hash, when printed)', () => {
    const r = node([path.join(LIB, 'stock', 'control', 'clay-control-test.mjs')], path.join(LIB, 'stock', 'control'), 300000);
    const d = +(r.out.match(/leaves a ([\d.]+) mm dent/) || [])[1], kept = +(r.out.match(/\(([\d.]+) mm kept\)/) || [])[1], h = (r.out.match(/world hash ([0-9a-f]+)/) || [])[1];
    const ok = r.code === 0 && d >= 22 && d <= 28 && kept > 0, vals = { dent: d, kept, ...(h ? { hash: h } : {}) };
    return { ok, vals, detail: `dent ${d || 'NOT printed'} mm, ${kept || '(not printed)'} mm kept, world hash ${h || '(not printed by this clay test)'}, exit ${r.code}`, tally: { n: (d ? 1 : 0) + (kept ? 1 : 0) + (h ? 1 : 0) } };
  }],
  ['find "hammer" names the hammer', () => findWord('hammer', /^\s+hammer\s.*workshop\.mjs.*\[asked: hammer\]/)],
  ['find "gum" reaches the glue through the synonym list', () => findWord('gum', /^\s+glue\s.*stock\.mjs.*\[same as "gum": glue\]/)],
  ['find "sofa" reaches the bookshelf\'s plans', () => findWord('sofa', /lib\/bookshelf\/.*\[(asked: sofa|same as "sofa": \w+)\]/)],
  ['starter in a folder with a space', () => {
    const p = path.join(TMP, 'my project'); fs.mkdirSync(p);
    const r = node([bin('starter.mjs')], p), want = ['wall-shelf.mjs', 'catalog.json', 'blueprints/furniture/wall-shelf.md', 'blueprints/furniture/wall-shelf.svg'];
    const miss = want.filter(f => !fs.existsSync(path.join(p, 'studio56', ...f.split('/')))), n = lines(r.out).filter(l => /^\s+PASS\s/.test(l)).length;
    const f = lines(r.out).filter(l => /^\s+FAIL\s/.test(l)).length, ok = r.code === 0 && !miss.length && n === 4 && !f;
    // the shelf's own numbers (the nail lines in kg, the loads and grips in N), recorded: a faked starter must reproduce every one
    const kg = w => +(r.out.match(new RegExp(w + ', 2 nails, [\\d.]+ kg of books \\(under the ([\\d.]+) kg')) || [])[1];
    const rows = lines(r.out).filter(l => /^\s+PASS\s/.test(l)).map(l => (l.match(/[\d.]+/g) || []).join(' ')).join(' / ');
    return { ok, vals: { pineLine: kg('pine'), oakLine: kg('oak'), rows }, detail: `exit ${r.code}; ${n} PASS, ${f} FAIL rows; nail lines pine ${kg('pine')} kg, oak ${kg('oak')} kg; files ${miss.length ? 'MISSING ' + miss.join(', ') : 'all 4 made'}`, tally: { n } };
  }],
  ['add.mjs --check on its shelf', () => {
    const r = node([bin('add.mjs'), '--check'], path.join(TMP, 'my project')), n = lines(r.out).filter(l => /^\s+found\s/.test(l)).length;
    const ok = r.code === 0 && /every piece is on the shelf/.test(r.out);
    return { ok, detail: `${n} searches found it, exit ${r.code}`, tally: { n } };
  }],
  ['blueprint into a folder with a space', async () => {
    const dir = path.join(TMP, 'blue prints'), { blueprint } = await imp('stock/blueprints/table.mjs');
    blueprint({ dir, slug: 'test-box', title: 'Self-test box', category: 'furniture', home: 'anywhere', kind: 'GENERIC', by: 'the self-test', what: 'A box.', parts: ['pine'], ruler: 0,
      draw: [{ hex: 0x9a7a4a, pts: [[0, 0, 0], [0.3, 0, 0], [0.3, 0.2, 0], [0, 0.2, 0], [0, 0, 0.2], [0.3, 0, 0.2], [0.3, 0.2, 0.2], [0, 0.2, 0.2]] }] });
    const f = e => path.join(dir, 'furniture', 'test-box.' + e), n = fs.existsSync(f('svg')) + (fs.existsSync(f('md')) && fs.readFileSync(f('md'), 'utf8').startsWith('# Blueprint: Self-test box'));
    return { ok: n === 2, detail: `${n} of 2 files written`, tally: { n } };
  }],
  ['a recipe: glue, built and pulled once (the reading vs its key)', () => {
    const r = node([bin('recipe.mjs'), 'glue', '--pull']), pk = (r.out.match(/peak ([\d.]+) N at/) || [])[1], key = (r.out.match(/key ([\d.]+) N ->/) || [])[1];
    const ok = r.code === 0 && !!pk && /audit clean=true -> PASS/.test(r.out) && /^VERDICT:/m.test(r.out);
    return { ok, vals: { peakN: pk ? +pk : null, keyN: key ? +key : null }, detail: `exit ${r.code}; peak ${pk || 'NOT printed'} N vs key ${key || '?'} N, ${/audit clean=true -> PASS/.test(r.out) ? 'the run PASSES its key' : 'the run did NOT pass'} (one rate: the full verdict is --sweep --pull)`, tally: { n: pk ? 1 : 0 } };
  }],
  ['the math library: its test (Newton cooling, exact answer, deterministic)', () => {
    const r = node([path.join(LIB, 'stock', 'control', 'mathlib-test.mjs')], path.join(LIB, 'stock', 'control')), n = lines(r.out).filter(l => /^PASS\s/.test(l)).length;
    const end = (r.out.match(/"end_C":([\d.]+)/) || [])[1];
    return { ok: r.code === 0 && /ALL PASS/.test(r.out), vals: { endC: end ? +end : null }, detail: `exit ${r.code}; ${n} PASS rows; steel ball ends at ${end || '?'} C`, tally: { n } };
  }],
  ['the dresser: its test', () => {
    const r = node([path.join(LIB, 'stock', 'control', 'dresser-test.mjs')], path.join(LIB, 'stock', 'control')), n = lines(r.out).filter(l => /^PASS\s/.test(l)).length;
    return { ok: r.code === 0 && /ALL PASS/.test(r.out), detail: `exit ${r.code}; ${n} PASS rows`, tally: { n } };
  }],
  ['the one box builds "chair" (Python)', () => {
    const py = python();
    if (!py) return { ok: true, noRun: true, detail: 'SKIPPED: no Python 3.8+ here (python3, python or py -3); the one box is the only part that needs it', tally: { n: 0 } };
    const r = spawnSync(py[0], [...py[1], path.join(ROOT, 'onebox', 'build.py'), 'chair'], { cwd: TMP, env: { ...ENV, HOME: TMP, USERPROFILE: TMP, BOX_MAX_LOAD: '999', PYTHONDONTWRITEBYTECODE: '1' }, encoding: 'utf8', timeout: 120000, windowsHide: true });
    let j = null; try { j = JSON.parse(r.stdout); } catch { /* said below */ }
    const ok = r.status === 0 && j && j.builder.kind === 'recipe' && j.builder.slug === 'chair' && j.build.ok && j.preview.parts.length > 0;
    return { ok, vals: j ? { slug: j.builder.slug, previewParts: j.preview.parts.length } : {}, detail: j ? `${py.join(' ').trim()}: builder ${j.builder.kind} ${j.builder.slug}, built ${j.build.ok}${j.build.error ? ' (' + short(j.build.error, 80) + ')' : ''}, ${j.parts.length} parts listed, ${j.preview.parts.length} in the preview, exit ${r.status}` : `${py.join(' ').trim()}: no JSON, exit ${r.status}: ${short((r.stderr || '').trim())}`, tally: { n: j ? 1 : 0 } };
  }],
];
if (A.includes('--list')) { console.log(CHECKS.map(c => c[0]).join('\n')); process.exit(0); }

TMP = fs.mkdtempSync(path.join(os.tmpdir(), 's56-selftest-'));
console.log(`Studio 56 self-test: node ${process.version}, ${process.platform} ${process.arch}` + (MAC ? `; reference recorded ${MAC.recorded} (${MAC.platform}), record sha256 ${sha(MACB)}` : '; NO Mac record') + (STRICT ? '; --strict' : ''));
const T0 = Date.now(), items = {}, known = [], fresh = [];
let pass = 0, skip = 0;
for (const [name, fn] of CHECKS) {
  const t0 = Date.now(); let r;
  try { r = await fn(); } catch (e) { r = { ok: false, detail: 'threw: ' + short(String(e && e.stack || e).split(/\r?\n/)[0]) }; }
  const m = MAC && MAC.items[name], t = r.tally ? r.tally.n : null;
  if (!REC && !r.noRun) {
    if (!MAC) { r.ok = false; r.detail += '; no Mac record: nothing compared'; }
    else if (m && m.tally && (t === null || t < m.tally.n)) { r.ok = false; r.detail += `; less work than the reference: ${t} vs ${m.tally.n}`; }
    for (const [k, v] of Object.entries((m && m.vals) || {})) {   // the reference's own numbers: dent/kept within 0.1 mm, anything else exact
      const got = (r.vals || {})[k], off = typeof v === 'number' ? !(Math.abs(got - v) <= 0.1) : got !== v;
      if (off) { r.ok = false; r.detail += `; ${k} ${got} vs the reference's ${v}`; }
    }
  }
  r.skip = r.ok && t === 0;
  if (r.noRun) { items[name] = { ok: true, skipped: r.detail }; skip++; console.log(`SKIP  ${name}  (${((Date.now() - t0) / 1000).toFixed(1)} s): ${r.detail}`); continue; }
  items[name] = { ok: r.ok, ...(r.ok ? {} : { sig: r.detail }), ...(r.tally ? { tally: r.tally } : {}), ...(r.vals ? { vals: r.vals } : {}) };
  let tag = '';
  if (!r.ok && !REC) {
    if (m && !m.ok && m.sig === items[name].sig) { tag = '  [KNOWN: the reference fails the same way]'; known.push(name); }
    else { tag = m ? (m.ok ? '  [NEW: the reference passes]' : '  [NEW: the reference fails differently]') : '  [NEW: no reference result]'; fresh.push(name); }
  }
  r.ok ? (r.skip ? skip++ : pass++) : 0;
  console.log(`${r.ok ? (r.skip ? 'SKIP' : 'PASS') : 'FAIL'}  ${name}  (${((Date.now() - t0) / 1000).toFixed(1)} s): ${r.detail}${tag}`);
}
for (const k of REC || !MAC ? [] : Object.keys(MAC.items)) if (!items[k]) { fresh.push(k); console.log(`FAIL  ${k}: in the reference, did NOT run here  [NEW]`); }
try { fs.rmSync(TMP, { recursive: true, force: true }); } catch { /* the OS clears it */ }
const n = CHECKS.length + fresh.filter(k => !items[k]).length, failed = n - pass - skip, sum = `${pass} PASS, ${skip} SKIP, ${failed} FAIL of ${n} checks in ${((Date.now() - T0) / 1000).toFixed(1)} s`;
if (REC) {
  const J = JSON.stringify, L = o => Object.entries(o).map(([k, v]) => J(k) + ':' + J(v)).join(',\n');
  // a SKIPPED check (no Python) is never recorded as the reference: record on a computer that runs every check
  if (Object.values(items).some(v => v.skipped)) { console.log(`SUMMARY: ${sum}; NOT recorded: a check was skipped here`); process.exit(1); }
  let old = {}; try { old = JSON.parse(fs.readFileSync(REC, 'utf8')); } catch { /* a new record */ }
  const pg = { ...(old.pages || {}), [EDITION]: pages };   // keep the other edition's page hashes
  if (old.files && J(old.files) !== J(files)) for (const k of Object.keys(pg)) if (k !== EDITION) delete pg[k];   // other files: its pages are stale too
  fs.writeFileSync(REC, `{"recorded":${J(new Date().toISOString().slice(0, 10))},"platform":${J(process.platform + ' ' + process.arch)},"node":${J(process.version)},\n"files":{\n${L(files)}},\n"pages":{\n${Object.entries(pg).map(([e, o]) => J(e) + ':{\n' + L(o) + '}').join(',\n')}},\n"items":{\n${L(items)}}}\n`);
  console.log(`SUMMARY: ${sum} (recorded to ${REC}; page hashes for: ${Object.keys(pg).join(', ')})`); process.exit(0);
}
console.log(`SUMMARY: ${sum}; ${known.length} KNOWN, ${fresh.length} NEW.`);
for (const k of known) console.log('  KNOWN FAIL: ' + k);
for (const k of fresh) console.log('  NEW FAIL: ' + k);
const bad = STRICT ? failed > 0 : fresh.length > 0;
console.log(bad ? 'RESULT: NOT OK, exit 1' : failed ? 'RESULT: OK apart from the known failures above, exit 0' : 'RESULT: ALL PASSED, exit 0');
process.exit(bad ? 1 : 0);
