#!/usr/bin/env node
// duck-it-picture.mjs: the picture on the "duck it" handbook page, made IN the studio (nothing drawn by hand, nothing generated).
//   node <plugin>/handbook/duck-it-picture.mjs     -> ./studio56/handbook/duck-it.svg in YOUR project (never written into the plugin)
//   (the plugin ships only the PNG still of it, handbook/duck-it.png: the directory takes no SVG files)
// It runs the starter wall shelf (shelf pieces only: pine from the material list, the engine's rigid props, two 8d nails whose grip is
// the Wood Handbook formula) WHOLE, twice: loaded a little under the line the nails should hold, and a little over. Every shape in the
// picture is drawn from where the physics put the pieces at that moment (side view, at 0, 1, 1.5, 1.75, 2 and 3 s). No knob is turned between runs:
// only the load changes, and the picture shows what happened.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const ROOT = fileURLToPath(new URL('../', import.meta.url)).replace(/[\\/]$/, ''), S56 = path.sep === '/' ? ROOT : pathToFileURL(ROOT).href;   // import lines: a file URL on Windows
const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 's56-')), 'wall-shelf.mjs');
fs.writeFileSync(tmp, fs.readFileSync(path.join(ROOT, 'starter/wall-shelf.mjs'), 'utf8').replaceAll('__S56__', S56));
const { wallShelf } = await import(pathToFileURL(tmp).href);

const probe = wallShelf({ wood: 'pine', nails: 2, kg: 1, seconds: 0.5 }), line = probe.gripN / 9.81 - (probe.weighsN / 9.81 - 1);
const runs = [['under', +(0.8 * line).toFixed(1)], ['over', +(1.25 * line).toFixed(1)]].map(([label, kg]) => {
  const shots = []; const r = wallShelf({ wood: 'pine', nails: 2, kg, watch: (t, p) => { if ([0, 1, 1.5, 1.75, 2, 3].some(s => Math.abs(s - t) < 1e-6)) shots.push([t, p]); } });
  return { label, kg, r, shots };
});

// side view: depth (z) across, height (y) up. 1 px = 2.5 mm. Only what the run has is drawn: the cleat (held by the hand pin, shown as
// hatching) and the board (the books are part of its weight in the engine, so the board is drawn darker, not as a separate box).
const S = 360, ink = '#120a05', W = 1000, H = 620, cellW = 156, cellH = 170, x0 = 40, y0 = 160;
const hull = pts => { const p = pts.map(([, y, z]) => [z, y]).sort((a, b) => a[0] - b[0] || a[1] - b[1]); const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], hi = []; for (const q of p) { while (lo.length > 1 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (const q of p.slice().reverse()) { while (hi.length > 1 && cr(hi[hi.length - 2], hi[hi.length - 1], q) <= 0) hi.pop(); hi.push(q); } return lo.slice(0, -1).concat(hi.slice(0, -1)); };
const out = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="Helvetica, Arial, sans-serif">`,
  `<defs><pattern id="pin" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="6" stroke="${ink}" stroke-width="1.2"/></pattern>`,
  `<clipPath id="c"><rect width="${cellW - 16}" height="${cellH}"/></clipPath></defs>`,
  `<rect width="${W}" height="${H}" fill="#f6f1e7"/>`,
  `<text x="30" y="44" font-size="26" font-weight="700" fill="${ink}">Duck it: build it from the shelf, run it whole, look</text>`,
  `<text x="30" y="74" font-size="15" fill="#4a3f33">The starter wall shelf, built from shelf pieces: a pine cleat held to the wall, a pine board under it, two 8d nails</text>`,
  `<text x="30" y="94" font-size="15" fill="#4a3f33">(their grip is the Wood Handbook formula). Same build in both rows; only the weight of books differs. Every shape is</text>`,
  `<text x="30" y="114" font-size="15" fill="#4a3f33">where the physics put it at that moment, seen from the side. Nothing was tuned between the runs.</text>`];
runs.forEach((run, row) => {
  const top = y0 + row * (cellH + 60);
  out.push(`<text x="30" y="${top - 12}" font-size="16" font-weight="700" fill="${ink}">${run.kg} kg of books, ${run.label} the ${line.toFixed(1)} kg the nails should hold: ${run.r.held ? 'it held' : 'the nails pulled out and it fell'}</text>`);
  run.shots.forEach(([t, p], col) => {
    const cx = x0 + col * cellW, X = z => 70 + z * S, Y = y => 40 + (1.24 - y) * S;
    out.push(`<g transform="translate(${cx},${top})"><rect width="${cellW - 16}" height="${cellH}" fill="#fffdf8" stroke="#d9cfbf"/><g clip-path="url(#c)">`);
    const poly = (name, fill) => `<polygon points="${hull(p[name]).map(([z, y]) => X(z).toFixed(1) + ',' + Y(y).toFixed(1)).join(' ')}" fill="${fill}" stroke="${ink}" stroke-width="2"/>`;
    out.push(poly('board', '#a8743e'), poly('cleat', '#e0b77c'), poly('cleat', 'url(#pin)'));
    out.push(`</g><text x="8" y="${cellH - 8}" font-size="13" fill="#4a3f33">${t.toFixed(2)} s</text></g>`);
  });
});
out.push(`<rect x="30" y="${H - 52}" width="16" height="12" fill="#e0b77c" stroke="${ink}"/><rect x="30" y="${H - 52}" width="16" height="12" fill="url(#pin)"/><text x="52" y="${H - 42}" font-size="13" fill="#4a3f33">cleat (held to the wall by the hand pin)</text>`,
  `<rect x="330" y="${H - 52}" width="16" height="12" fill="#a8743e" stroke="${ink}"/><text x="352" y="${H - 42}" font-size="13" fill="#4a3f33">board, with the books' weight in it (one rigid piece in the engine)</text>`,
  `<text x="30" y="${H - 16}" font-size="15" fill="#4a3f33">The picture tells you what you need: under the line nothing moves; over it the nails let go. Made by handbook/duck-it-picture.mjs.</text>`, '</svg>');
const dest = process.argv.includes('--ship') ? path.join(ROOT, 'handbook') : path.resolve(process.env.S56_SHELF || 'studio56', 'handbook');
fs.mkdirSync(dest, { recursive: true }); fs.writeFileSync(path.join(dest, 'duck-it.svg'), out.join('\n'));
console.log(runs.map(r => `${r.label}: ${r.kg} kg -> ${r.r.held ? 'held' : 'fell'} (dropped ${r.r.fellM} m), ${r.shots.length} shots`).join('\n'), '\nwrote ' + path.join(dest, 'duck-it.svg'));
