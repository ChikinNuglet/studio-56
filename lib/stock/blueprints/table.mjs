
// "use the blueprint table to design the factory, save the blueprints in the book, do not generate assets, create them using studio 56").
// GENERIC (a tool; reuse anywhere). Where a design is drawn BEFORE it is built, and filed in the BOOK after.
//
//   import { blueprint, writeBook, CATEGORIES } from '<stock>/blueprints/table.mjs';
//   blueprint({ slug, title, category, home, kind: 'GENERIC' | 'UNIQUE', by, what, parts: ['shelf name ...'], sizes: [...], steps: [...],
//               how, test, sources: [...], notChecked: [...], draw: [{ m, hex, pts: [[s, n, y], ...] }...], views?: [label1, label2 | null] })
//     -> writes <category>/<slug>.md and <category>/<slug>.svg (side view + front view, drawn from the pieces' real corners:
//        side = looking across (s along, y up), front = looking along (n across, y up); flat colour, dark ink, no white lines)
//   writeBook()  -> BOOK.md (the book, by category) + BOOK.html (the same, for tools/bookshelf.py: one heading a blueprint)
// Each blueprint says: its CATEGORY, its HOME (the room or level it was made for), GENERIC or UNIQUE, the parts list of
// stock assets by their SHELF NAMES, the steps, the sketch, how it works, and its test with numbers.
import fs from 'fs';
const HERE = new URL('./', import.meta.url);
export const CATEGORIES = {   // the book's chapters, like the other books on the shelf
  tools: 'Tools (calculators, jigs, the workshop\'s own instruments)', structure: 'Structure (walls, floors, frames, trusses, stairs: the pieces a building is made of)',
  buildings: 'Buildings (whole buildings, their plans and sections)', machines: 'Machines (things that move and do a job)', furniture: 'Furniture',
  textiles: 'Textiles', 'paper-and-books': 'Paper and books',
};
export const WAITING = [];   // blueprints drawn elsewhere and not yet in the book: one line each
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
function hull(P) { if (P.length < 3) return P; const p = P.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), lo = [], up = [];
  for (const q of p) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (const q of p.reverse()) { while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); } up.pop(); lo.pop(); return lo.concat(up); }

export function sketch(draw, title, labels = ['SIDE (looking across)', 'FRONT (looking along)'], ruler = 0.188) {
  const views = [[labels[0], p => [p[0], p[2]], p => p[1]], [labels[1], p => [p[1], p[2]], p => -p[0]]].filter(v => v[0]);
  const W = 1000, H = 520, pad = 40, gap = 60, out = [];
  const all = draw.flatMap(d => d.pts), ext = views.map(([, f]) => { const xs = all.map(p => f(p)[0]), ys = all.map(p => f(p)[1]); return [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]; });
  const wv = views.length > 1 ? (W - 2 * pad - gap) / 2 : W - 2 * pad, hv = H - 2 * pad - 50, sc = Math.min(...ext.map(e => Math.min(wv / Math.max(1e-6, e[1] - e[0]), hv / Math.max(1e-6, e[3] - e[2]))));
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="#efe7d3"/>`,
    `<text x="${pad}" y="26" font-family="monospace" font-size="16" fill="#120a05">${esc(title)}</text>`);
  views.forEach(([label, f, depth], vi) => { const e = ext[vi], ox = pad + vi * (wv + gap) + (wv - (e[1] - e[0]) * sc) / 2, oy = H - pad - 30;
    const X = v => (ox + (v - e[0]) * sc).toFixed(1), Y = v => (oy - (v - e[2]) * sc).toFixed(1);
    const items = draw.map(d => ({ d, z: Math.max(...d.pts.map(depth)) })).sort((a, b) => a.z - b.z);   // far first
    for (const { d } of items) { const h = hull(d.pts.map(f)); if (h.length < 2) continue; const lw = Math.max(0.6, Math.min(2.2, sc * 0.012));
      out.push(`<polygon points="${h.map(q => X(q[0]) + ',' + Y(q[1])).join(' ')}" fill="#${d.hex.toString(16).padStart(6, '0')}" stroke="#120a05" stroke-width="${lw.toFixed(2)}" stroke-linejoin="round"/>`); }
    out.push(`<text x="${(ox).toFixed(0)}" y="${H - 14}" font-family="monospace" font-size="12" fill="#3c566a">${label}</text>`);
    const one = sc * 1; if (vi === 0) { out.push(`<line x1="${pad}" y1="${H - 34}" x2="${(pad + one).toFixed(1)}" y2="${H - 34}" stroke="#3c566a" stroke-width="3"/><text x="${(pad + one + 6).toFixed(0)}" y="${H - 30}" font-family="monospace" font-size="11" fill="#3c566a">1 m</text>`);
      const ph = ruler * sc; if (ruler) out.push(`<rect x="${(W / 2 - 14).toFixed(0)}" y="${(H - 40 - ph).toFixed(1)}" width="${(ph * 1.05).toFixed(1)}" height="${ph.toFixed(1)}" rx="${(ph * 0.45).toFixed(1)}" fill="#c9c9c9" stroke="#120a05" stroke-width="1.5"/><text x="${(W / 2 + ph + 2).toFixed(0)}" y="${H - 42}" font-family="monospace" font-size="11" fill="#3c566a">figure ${ruler} m (the ruler)</text>`); } });
  out.push('</svg>'); return out.join('\n');
}
export function blueprint(b) {
  if (!CATEGORIES[b.category]) throw new Error('blueprint: category must be one of ' + Object.keys(CATEGORIES).join(', '));
  if (!/^(GENERIC|UNIQUE)$/.test(b.kind)) throw new Error('blueprint: kind is GENERIC or UNIQUE');
  const dir = b.dir ? new URL((b.dir.endsWith('/') ? b.dir : b.dir + '/') + b.category + '/', 'file://' + (b.dir.startsWith('/') ? '' : process.cwd() + '/')) : new URL(b.category + '/', HERE); fs.mkdirSync(dir, { recursive: true });
  const L = [`# Blueprint: ${b.title}`, '', `**Category:** ${b.category} · **${b.kind}** (${b.kind === 'GENERIC' ? 'a stock piece or tool: reuse anywhere' : 'a design: its home only'}) · **Home:** ${b.home}`, `Drawn by ${b.by} on the blueprint table (lib/stock/blueprints/table.mjs).`, '', '## What it is', b.what, ''];
  if (b.parts) L.push('## Parts (stock, by their shelf names)', ...b.parts.map(p => '- ' + p), '');
  if (b.sizes) L.push('## Sizes', ...b.sizes.map(p => '- ' + p), '');
  if (b.steps) L.push('## How it is made, step by step', ...b.steps.map((p, i) => `${i + 1}. ${p}`), '');
  if (b.draw && b.draw.length) { fs.writeFileSync(new URL(b.slug + '.svg', dir), sketch(b.draw, b.title, b.views, b.ruler ?? 0.188)); L.push('## Sketch', `![${b.title}: side and front](${b.slug}.svg)`, ''); }
  if (b.how) L.push('## How it works', b.how, '');
  if (b.test) L.push('## Its test (numbers)', ...[].concat(b.test).map(p => '- ' + p), '');
  if (b.sources) L.push('## Sources', ...b.sources.map(p => '- ' + p), '');
  if (b.notChecked) L.push('## NOT checked', ...b.notChecked.map(p => '- ' + p), '');
  fs.writeFileSync(new URL(b.slug + '.md', dir), L.join('\n')); return new URL(b.slug + '.md', dir).pathname;
}
export function writeBook() {
  const md = ['# THE BLUEPRINT BOOK (Studio 56)', '', 'The studio\'s own book on the shelf: every design drawn on the blueprint table (`table.mjs`), filed by category like the other books.',
    'Made by `writeBook()`; do not edit by hand. Find anything: `node bin/find.mjs <word>`.', ''],
    html = ['<!doctype html><html><head><meta charset="utf-8"><title>The Blueprint Book (Studio 56)</title></head><body><h1>The Blueprint Book (Studio 56)</h1>'];
  for (const [cat, title] of Object.entries(CATEGORIES)) { const dir = new URL(cat + '/', HERE); if (!fs.existsSync(dir)) continue;
    const files = fs.readdirSync(dir).filter(f => f.endsWith('.md')).sort(); if (!files.length) continue; md.push('## ' + title, ''); html.push(`<h2 id="${cat}">${esc(title)}</h2>`);
    for (const f of files) { const s = fs.readFileSync(new URL(f, dir), 'utf8'), t = (s.match(/^# Blueprint: (.*)$/m) || [])[1] || f, meta = (s.match(/^\*\*Category:\*\*.*$/m) || [''])[0], what = ((s.split('## What it is')[1] || '').trim().split('\n')[0] || '');
      md.push(`- [${t}](${cat}/${f}) — ${meta.replace(/\*\*/g, '').replace(/^Category: [^·]*· /, '')}`); html.push(`<h3 id="${cat}-${f.replace(/\.md$/, '')}">${esc(t)}</h3><p>${esc(what)}</p>`); }
    md.push(''); }
  if (WAITING.length) md.push('## Waiting to be filed', '', ...WAITING.map(w => '- ' + w), '');
  html.push('</body></html>'); fs.writeFileSync(new URL('BOOK.md', HERE), md.join('\n')); fs.writeFileSync(new URL('BOOK.html', HERE), html.join('\n'));
}
