// stone.mjs: GRANITE BLOCKS, GROWN THE MOOR'S WAY, SPLIT BY HAND (team The Ring Counters, Nov 27 2026; home: resource-loop; GENERIC).

//
// HOW IT IS MADE, step for step:
//   1. GROW THE CORESTONES the moor's way: the photoreal-landscape tor recipe (render/tor.mjs, team The Clay Render; imported READ-ONLY, the
//      moor scene and its placed rocks are not touched). A joint-bounded cell of granite rots inward from every joint face (sound = product of
//      erf(d / L)); what stays sound past THRESH is the corestone, rounded at its corners, its surface carrying the minerals' own relief
//      (quartz proud, feldspar pits). tor.mjs boulder() is exactly one such loose stone. Sizes: tor.mjs's OWN defaults and spreads (cell
//      1.4 x 1.6 m x0.7-1.3, sheets 1.0 / 1.2 / 1.5 m x0.8-1.2, weathering length 0.33 m x0.6-1.4: GUESS / SPECS labels there). A first try
//      with 0.9-1.6 m cells and the moor's 0.73 m primary sheets rotted right through (a 1 m cell at L 0.38 has no sound core left): the
//      moor's stones are big, and so the mason works big moorstones down (splitting surface boulders = how moorstone was got: RECALLED).
//   2. SPLIT IT BY PLUG AND FEATHER: the mason drills a row of holes along a line, drives the wedges, and the stone opens along that plane.
//      Granite splits easiest along its RIFT, then its GRAIN, hardest across (the "hardway"): RECALLED quarrymen's terms. So the cuts go in a
//      seeded rift frame, planes a few degrees off true (GUESS +-3 deg), each split face keeping half of every drill hole (holes ~25 mm,
//      every 10-15 cm, ~0.1 m deep: GUESS, the half-holes are what hand-split granite shows: RECALLED).
//   3. Pieces that are mostly rotten rind (under 35% sound: GUESS) are spalls: they are not fed to the pile.
//   4. Every block keeps its corestone's recipe and its own cuts: its shape is RECOMPUTED from them (blockField / blockMesh), never stored.
//
//   import { corestone, splitCore, blockField, blockMesh, stoneColour } from '<stock>/stone.mjs';
//   const core = corestone({ seed: 4 });  const blocks = splitCore(core, { seed: 9, course: 0.3 });   // -> pile items (piles.mjs)
//   const m = blockMesh(blocks[0], 20);    // -> { P, I, C } metres, centred on the block, C = per-vertex colour from the grain mosaic
import { boulder, THRESH } from './tor.mjs';
import { MATERIALS } from './materials.mjs';

function rng(seed) { let s = (seed >>> 0) || 1; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const r3 = x => Math.round(x * 1000) / 1000;

/** one loose corestone: its recipe (the tor cell) */
export function corestone({ seed = 1 } = {}) { const r = rng(seed * 7 + 1);
  const size = [r3(1.4 * (0.7 + 0.6 * r())), r3([1.0, 1.2, 1.5][Math.floor(r() * 3)] * (0.8 + 0.4 * r())), r3(1.6 * (0.7 + 0.6 * r()))], L = r3(0.33 * (0.6 + 0.8 * r()));
  return { seed, size, L, rift: r3(r() * Math.PI), from: 'tor.mjs boulder()' }; }
const bodyOf = core => boulder({ size: core.size, L: core.L, at: [0, 0, 0], yaw: 0, tilt: 0, sink: 0, id: core.seed });

/** the mason splits a corestone into courses and blocks -> block items */
export function splitCore(core, { seed = 1, course = 0.3, len = [0.32, 0.55], by = 'mason' } = {}) {
  const r = rng(seed * 104729 + core.seed), B = bodyOf(core), c = B.centre, [w, h, d] = core.size, out = [], cr = Math.cos(core.rift), sr = Math.sin(core.rift);
  const tilt = () => r3((r() - 0.5) * 0.105);   // +-3 deg
  const cuts = (span, step) => { const xs = [-span / 2 - 0.05]; let x = -span / 2 + step[0] * 0.6 + r() * 0.1; while (x < span / 2 - 0.12) { xs.push(r3(x)); x += step[0] + (step[1] - step[0]) * r(); } xs.push(span / 2 + 0.05); return xs; };
  const ys = [-h / 2 - 0.05]; for (let y = -h / 2 + course * (0.9 + 0.3 * r()); y < h / 2 - 0.1; y += course * (0.85 + 0.3 * r())) ys.push(r3(y)); ys.push(h / 2 + 0.05);   // the rift: courses
  const span = Math.hypot(w, d), xs = cuts(span, len), zs = cuts(span, [0.28, 0.45]);   // the grain, then the hardway
  for (let a = 0; a + 1 < xs.length; a++) for (let b = 0; b + 1 < ys.length; b++) for (let e = 0; e + 1 < zs.length; e++) {
    const cut = { x: [xs[a], xs[a + 1]], y: [ys[b], ys[b + 1]], z: [zs[e], zs[e + 1]], t: [tilt(), tilt(), tilt(), tilt(), tilt(), tilt()] };
    const it = { kind: 'block', seed: (seed * 7919 + out.length * 131 + core.seed * 31) >>> 0, edged: false,
      recipe: { made: 'split from one corestone by plug and feather (stone.mjs)', core, cut, feather: { every: r3(0.10 + 0.05 * r()), d: 0.025, deep: 0.10, edge: Math.floor(r() * 4) } },
      history: [{ ev: 'grown', by: 'the tor recipe (joints + weathering length ' + core.L + ' m)' }, { ev: 'split', by, from: 'corestone ' + core.seed }], size: {}, kg: 0, look: { grain: (seed * 31 + out.length) >>> 0 } };
    // how much of the box is sound rock, and its real bounds: sample it (Monte Carlo, 2500 points)
    const f = blockField(it, B), bx = [cut.x, cut.y, cut.z]; let n = 0, inside = 0; const lo = [9, 9, 9], hi = [-9, -9, -9];
    for (let k = 0; k < 2500; k++) { const p = bx.map(([u0, u1]) => u0 + (u1 - u0) * r()); n++; if (f(p) > 0) { inside++; for (let q = 0; q < 3; q++) { lo[q] = Math.min(lo[q], p[q]); hi[q] = Math.max(hi[q], p[q]); } } }
    const boxVol = bx.reduce((v, [u0, u1]) => v * (u1 - u0), 1), vol = boxVol * inside / n, frac = inside / n;
    if (frac < 0.35 || vol < 0.012) continue;   // a spall
    it.size = { len: r3(hi[0] - lo[0]), h: r3(hi[1] - lo[1]), w: r3(hi[2] - lo[2]), vol: r3(vol) }; it.kg = Math.round(vol * MATERIALS.granite.density); it.look.centre = lo.map((v, q) => r3((v + hi[q]) / 2));
    it.look.weatheredShare = r3(1 - frac); out.push(it); }
  return out; }

/** > 0 inside the block (rift-frame coordinates, metres). Corestone soundness past THRESH, inside every split plane, outside the drill holes. */
export function blockField(it, B = bodyOf(it.recipe.core)) { const { core, cut, feather } = it.recipe, cr = Math.cos(core.rift), sr = Math.sin(core.rift);
  const pl = [['x', 0, -1], ['x', 1, 1], ['y', 0, -1], ['y', 1, 1], ['z', 0, -1], ['z', 1, 1]];
  return p => { const [x, y, z] = p;
    for (let i = 0; i < 6; i++) { const [ax, end, sg] = pl[i], t = cut.t[i], o = cut[ax][end];   // a split plane, tilted a little about the other axes
      const v = ax === 'x' ? x + t * y : ax === 'y' ? y + t * x : z + t * y; if (sg * (v - o) > 0) return -1; }
    // half drill holes along the top edge of the face named by feather.edge (the side the mason drilled from)
    const fe = feather.edge, ax = fe < 2 ? 'x' : 'z', o = cut[ax][fe % 2], v = ax === 'x' ? x : z;
    if (Math.abs(v - o) < feather.d / 2 && y > cut.y[1] - feather.deep) { const along = ax === 'x' ? z : x, k = Math.round(along / feather.every) * feather.every; if (Math.hypot(v - o, along - k) < feather.d / 2) return -1; }
    const q = [cr * x - sr * z, y, sr * x + cr * z];   // rift frame -> the corestone's own frame
    return B.field([q[0] + B.centre[0], q[1] + B.centre[1], q[2] + B.centre[2]]) - THRESH; }; }

// grain mosaic colour: optics.mjs albedos of the four minerals at the moor's modal % (quartz 30, k-feldspar 35, plagioclase 27, biotite 8:
// SPECS-processes P1 via real.mjs); megacrysts ~7% (4.5 cm cells). Albedos passed in so a page needs no optics import.
const H3 = (x, y, z, s) => { let h = (Math.imul(x | 0, 73856093) ^ Math.imul(y | 0, 19349663) ^ Math.imul(z | 0, 83492791) ^ Math.imul(s | 0, 2654435761)) >>> 0; h = Math.imul(h ^ (h >>> 13), 0x5bd1e995) >>> 0; return ((h ^ (h >>> 15)) >>> 0) / 4294967296; };
export function stoneColour(p, seed, A) { const g = 0.006, i = Math.floor(p[0] / g), j = Math.floor(p[1] / g), k = Math.floor(p[2] / g), h = H3(i, j, k, seed);
  const m = H3(Math.floor(p[0] / 0.045), Math.floor(p[1] / 0.045), Math.floor(p[2] / 0.045), seed + 9);
  if (m < 0.07) return A.kfeldspar; return h < 0.30 ? A.quartz : h < 0.65 ? A.kfeldspar : h < 0.92 ? A.plagioclase : A.biotite; }

/** a block's mesh, recomputed from its recipe: a star-shaped surface found by marching out from its centre on a cube-sphere grid */
export function blockMesh(it, N = 18, A = null) { const B = bodyOf(it.recipe.core), f = blockField(it, B), c = it.look.centre, P = [], I = [], C = [], tag = [];
  const dirs = []; for (let fc = 0; fc < 6; fc++) for (let a = 0; a <= N; a++) for (let b = 0; b <= N; b++) { const u = -1 + 2 * a / N, v = -1 + 2 * b / N, ax = fc >> 1, sg = fc & 1 ? 1 : -1, d = [0, 0, 0];
    d[ax] = sg; d[(ax + 1) % 3] = u * (sg > 0 ? 1 : -1); d[(ax + 2) % 3] = v; const l = Math.hypot(...d); dirs.push([d[0] / l, d[1] / l, d[2] / l]); }
  for (const d of dirs) { let r0 = 0, r1 = 0.02; while (r1 < 0.9 && f([c[0] + d[0] * r1, c[1] + d[1] * r1, c[2] + d[2] * r1]) > 0) { r0 = r1; r1 += 0.012; }
    for (let k = 0; k < 7; k++) { const m = (r0 + r1) / 2; if (f([c[0] + d[0] * m, c[1] + d[1] * m, c[2] + d[2] * m]) > 0) r0 = m; else r1 = m; }
    const p = [d[0] * r0, d[1] * r0, d[2] * r0]; P.push(...p.map(r3)); if (A) { const acc = [0, 0, 0], K = 8; for (let k = 0; k < K; k++) { const o = [(k & 1) * 0.006, (k >> 1 & 1) * 0.006, (k >> 2) * 0.006], g = stoneColour([p[0] + c[0] + o[0], p[1] + c[1] + o[1], p[2] + c[2] + o[2]], it.look.grain, A); for (let q = 0; q < 3; q++) acc[q] += g[q] / K; } C.push(...acc); } }   // a vertex stands for ~1-2 cm of surface: the mean of 8 grains under it (one grain per vertex aliased into cow-print; 27 smoothed it to plaster)
  const S = N + 1; for (let fc = 0; fc < 6; fc++) for (let a = 0; a < N; a++) for (let b = 0; b < N; b++) { const o = fc * S * S + a * S + b; I.push(o, o + S, o + 1, o + 1, o + S, o + S + 1); }
  return { P, I, C }; }
export const STONE = { corestone, splitCore, blockField, blockMesh, stoneColour };
