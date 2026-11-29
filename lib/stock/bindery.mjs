
// appropriate dials, anything new should always get saved for easy access". Every new tool the three books needed lives here, each with ONE dial:
//   Bench            many sheets of paper/card/board/cloth in ONE engine body, so they can lie on each other, be glued, sewn and stapled.
//   leaf bending     paper bends by a law from two real strips (the testing box), not by a pick: bendingStiffness(gsm); calibrated per grid.
//   crease(dial)     the BONE FOLDER: a fold that stays. dial: 'soft fold' .. 'creased' .. 'scored' (how sharp).        CREASE_MARKS
//   PageContact      PAPER ON PAPER: pages of one book lie on each other in order, with friction and air on their open faces.
//   glueBlock(dial)  SETTING GLUE: glue that sets into one piece. dial: 'paste' .. 'PVA' .. 'hot melt' (how hard it sets). GLUE_MARKS
//   staple(dial)     a STAPLE through every fold, clinched. dial: size ('mini' .. 'saddle' .. 'office' .. 'heavy').   STAPLE_MARKS
//   grab()           take hold with a shelf hand without it sweeping in from the origin (a trap in STOCK.hand, fixed at the call).
// Which books use them: lib/stock/books/ (books.mjs: the magazine, the paperback, the hardback). The papers are on materials.mjs.
// Browser-safe (no files read here): the grid calibration is handed in with setBendCalibration() (books/bench.mjs loads books/cal.json).
import { DistanceGroup } from '../physics/src/constraints/distance.mjs';
import { ShapeMatchGroup } from '../physics/src/constraints/shapematch.mjs';
import { collideParticle } from '../physics/src/colliders.mjs';
import { World } from '../physics/src/index.mjs';
import { MATERIALS } from './materials.mjs';

export const G = 9.81;
export const earth = (seed = 56) => new World({ seed, gravity: [0, -G, 0] });

// ---------------------------------------------------------------------------------------------------------------------------------
// THE PAPERS (rule 13: looked up, not guessed). gsm = grams per square metre; cal = thickness (caliper), m.
// Bending stiffness B (N m) per paper is NOT typed in: it comes from TWO sourced droops in the testing box, through the elastica:
//   'paper strip' 80 g/m2, 10 cm held out, droops 0.28 of its length  ->  B80
//   'card strip' 300 g/m2, 20 cm held out, droops 0.18                 ->  B300
// and B for any other paper is the power law through those two points (stiffness grows with weight to the power fitted).
// The papers come off materials.mjs (gsm, cal = thickness, bindery: 'rigid' | 'cloth'); read lazily (materials.mjs imports stock.mjs, which imports this).
export const PAPERS = new Proxy({}, { get: (_, k) => { const m = MATERIALS[k]; return m && m.gsm ? { gsm: m.gsm, cal: m.cal ?? 0.0001, rigid: m.bindery === 'rigid', cloth: m.bindery === 'cloth', source: m.source } : undefined; },
  has: (_, k) => !!(MATERIALS[k] && MATERIALS[k].gsm), ownKeys: () => Object.keys(MATERIALS).filter(k => MATERIALS[k].gsm), getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }) });
const STRIP80 = { gsm: 80, L: 0.10, droop: 0.28 }, STRIP300 = { gsm: 300, L: 0.20, droop: 0.18 };   // = take('paper strip'), take('card strip') (testbox.mjs)

/** The elastica: a strip of length L, weight w per metre of its length, bending stiffness B, clamped level at one end. Returns tip drop / L.
 *  Solved by marching the bending moment from the free end (fixed point, small steps). Real beam physics, no fitting. */
export function elasticaDroop(L, wPerM, B, n = 200) {
  const ds = L / n; let th = new Float64Array(n + 1);
  for (let it = 0; it < 400; it++) {
    const x = new Float64Array(n + 1), y = new Float64Array(n + 1);
    for (let i = 1; i <= n; i++) { const a = 0.5 * (th[i - 1] + th[i]); x[i] = x[i - 1] + Math.cos(a) * ds; y[i] = y[i - 1] - Math.sin(a) * ds; }
    const M = new Float64Array(n + 1); for (let i = 0; i <= n; i++) { let m = 0; for (let j = i + 1; j <= n; j++) m += wPerM * ds * (0.5 * (x[j] + x[j - 1]) - x[i]); M[i] = m; }
    const nt = new Float64Array(n + 1); for (let i = 1; i <= n; i++) nt[i] = nt[i - 1] + 0.5 * (M[i - 1] + M[i]) / B * ds;
    let d = 0; for (let i = 0; i <= n; i++) { d = Math.max(d, Math.abs(nt[i] - th[i])); th[i] = th[i] + 0.5 * (nt[i] - th[i]); } if (d < 1e-9) break; }
  let y = 0; for (let i = 1; i <= n; i++) y -= Math.sin(0.5 * (th[i - 1] + th[i])) * ds; return -y / L;
}
/** B (N m) that makes a strip droop `droop` of its length. */
export function stiffnessFor(L, gsm, droop) { const w = gsm / 1000 * G; let lo = 1e-8, hi = 10;
  for (let i = 0; i < 80; i++) { const m = Math.sqrt(lo * hi); if (elasticaDroop(L, w, m) > droop) lo = m; else hi = m; } return Math.sqrt(lo * hi); }
let _B = null;
/** Bending stiffness of a paper by weight, from the two testing-box strips. */
export function bendingStiffness(gsm) { if (!_B) { const b80 = stiffnessFor(STRIP80.L, STRIP80.gsm, STRIP80.droop), b300 = stiffnessFor(STRIP300.L, STRIP300.gsm, STRIP300.droop);
    _B = { b80, b300, k: Math.log(b300 / b80) / Math.log(300 / 80) }; }
  return _B.b80 * Math.pow(gsm / 80, _B.k); }
export const stiffnessLaw = () => (bendingStiffness(80), { ..._B });

// ---------------------------------------------------------------------------------------------------------------------------------
// THE LEAF and the SIM's bending number. The leaf's bending links are XPBD distance links (Mueller's cloth bending, the cape's way). Their
// compliance is found by holding a strip OF THE BOOK'S OWN GRID out level in the engine and matching the elastica's droop for that paper
// (calibrate.mjs writes CAL below). The engine's stiffness depends on the cell size and substeps (as the clay's did), so CAL is per grid.
export const CAL = {};   // `${gsm}|${cell mm}|${substeps}` -> the engine's bending compliance on that grid (books/calibrate.mjs makes it)
export function setBendCalibration(c) { Object.assign(CAL, c); }
export function bendCompliance(gsm, cell, substeps) {
  const key = `${gsm}|${(cell * 1000).toFixed(1)}|${substeps}`; if (key in CAL) return CAL[key];
  throw new Error('bindery: no calibrated bending for ' + key + ' (run calibrate.mjs). Have: ' + Object.keys(CAL).join(', '));
}

// ---------------------------------------------------------------------------------------------------------------------------------
// THE BENCH: collects every sheet of one book into one body.
//   const bench = new Bench(world, { substeps, cell })
//   bench.sheet({ name, paper, cols: [[x,y], ...], rows: [z...], creases: [col...], hinges: {col: compliance}, extraKg: (c, r) => kg, leaves: [{ name, cols: [...] }] })
//   bench.order([leafName, ...])   the leaves bottom to top, as they lie in the closed book (for paper touching paper)
//   const book = bench.finish({ colliders })   one body; book.slice(sheet, c0, c1) -> stuff for STOCK.glue / hand / pin / sew
export class Bench {
  constructor(world, o = {}) { this.world = world; this.substeps = o.substeps ?? 40; this.cell = o.cell; this.sheets = []; this.n = 0; this.stack = []; this.pairs = []; this.later = []; }
  /** A sheet of paper (or card, or board, or cloth) lying in its finished place. cols: the sheet's line across, in x-y; rows: z along its height. */
  sheet(s) { const C = s.cols.length, R = s.rows.length, P = PAPERS[s.paper]; if (!P) throw new Error('bench: no paper ' + s.paper);
    const sh = { ...s, C, R, P, off: this.n, id: this.sheets.length }; this.sheets.push(sh); this.n += C * R; return sh; }
  order(names) { this.stack = names; }
  finish(o = {}) {
    const w = this.world, n = this.n, rest = new Float64Array(3 * n), mass = new Float64Array(n);
    const at = o.at || [0, 0, 0], turn = o.turn || null;      // where the book is put down, and how it is turned (a rotation of [x,y,z])
    const place = (x, y, z) => { let p = [x, y, z]; if (turn) p = turn(p); return [p[0] + at[0], p[1] + at[1], p[2] + at[2]]; };
    for (const sh of this.sheets) { const { C, R } = sh;
      // each column's share of the sheet's width, along the sheet's own line (its unfolded width)
      const seg = []; for (let c = 0; c < C - 1; c++) seg.push(Math.hypot(sh.cols[c + 1][0] - sh.cols[c][0], sh.cols[c + 1][1] - sh.cols[c][1]));
      const rseg = []; for (let r = 0; r < R - 1; r++) rseg.push(sh.rows[r + 1] - sh.rows[r]);
      sh.width = seg.reduce((a, b) => a + b, 0); sh.height = rseg.reduce((a, b) => a + b, 0); sh.kg = 0; const lump = 0.25 * (this.cell || sh.width / C);
      for (let c = 0; c < C; c++) for (let r = 0; r < R; r++) { const i = sh.off + c * R + r, q = place(sh.cols[c][0], sh.cols[c][1], sh.rows[r]);
        rest[3 * i] = q[0]; rest[3 * i + 1] = q[1]; rest[3 * i + 2] = q[2];
        const wc = Math.max(0.5 * ((seg[c - 1] || 0) + (seg[c] || 0)), lump), hr = 0.5 * ((rseg[r - 1] || 0) + (rseg[r] || 0));
        mass[i] = sh.P.gsm / 1000 * wc * hr; }
      // LUMPED MASS (Nov 20): a fold or spine point stands for under a millimetre of paper and weighed 1/20 of its neighbours; such light points
      // between rigid links jitter in the solver. Every point carries at least a quarter cell; the sheet is then weighed back to its true weight.
      let raw = 0; for (let c = 0; c < C; c++) for (let r = 0; r < R; r++) raw += mass[sh.off + c * R + r];
      const kgTrue = sh.P.gsm / 1000 * sh.width * sh.height, f = kgTrue / raw;
      for (let c = 0; c < C; c++) for (let r = 0; r < R; r++) { const i = sh.off + c * R + r, hr = 0.5 * ((rseg[r - 1] || 0) + (rseg[r] || 0)), wc = 0.5 * ((seg[c - 1] || 0) + (seg[c] || 0));
        mass[i] = mass[i] * f + (sh.extraKg ? sh.extraKg(c, r, wc * hr) : 0); sh.kg += mass[i]; } }
    const body = w.addBody({ kind: 'book', name: o.name || 'book', n, rest, invMass: mass.map(m => 1 / m), radius: o.radius ?? 0.0001,
      substeps: this.substeps, colliders: o.colliders || [], drag: o.drag ?? 0.2, gravity: 1, vmax: 30 });
    const p0 = body.p0, id = (sh, c, r) => p0 + sh.off + c * sh.R + r;
    const book = { body, bench: this, sheets: this.sheets, kg: mass.reduce((a, b) => a + b, 0), id, mass,
      sheet: name => { const s = this.sheets.find(q => q.name === name); if (!s) throw new Error('bench: no sheet ' + name); return s; },
      /** stuff for the shelf's tools: the columns c0..c1 (inclusive) of one sheet, as one contiguous run of points */
      slice: (sh, c0 = 0, c1 = sh.C - 1) => ({ body: { p0: p0 + sh.off + c0 * sh.R, n: (c1 - c0 + 1) * sh.R, groups: body.groups, substeps: body.substeps } }),
      all: () => ({ body }) };
    // STRETCH (paper barely stretches) and BENDING (calibrated), per sheet
    const sIds = [], sLen = [], groups = new Map();
    const L = (a, b) => Math.hypot(rest[3 * a] - rest[3 * b], rest[3 * a + 1] - rest[3 * b + 1], rest[3 * a + 2] - rest[3 * b + 2]);
    const bend = (comp, a, b) => { if (!groups.has(comp)) groups.set(comp, { ids: [], len: [] }); const g = groups.get(comp); g.ids.push(a, b); g.len.push(L(a, b)); };
    for (const sh of this.sheets) { const { C, R } = sh, rigid = sh.P.rigid;
      const flat = rigid ? 0 : (sh.P.cloth ? (sh.clothBend ?? 1e-3) : (sh.bendComp ?? bendCompliance(sh.P.gsm, this.cell, this.substeps)));
      for (let c = 0; c < C; c++) for (let r = 0; r < R; r++) { const a = id(sh, c, r);
        if (c < C - 1) { sIds.push(a, id(sh, c + 1, r)); } if (r < R - 1) { sIds.push(a, id(sh, c, r + 1)); }
        if (c < C - 1 && r < R - 1) { sIds.push(a, id(sh, c + 1, r + 1), id(sh, c + 1, r), id(sh, c, r + 1)); }
        if (c > 0 && c < C - 1) { const k = (sh.creases || []).includes(c) ? (sh.creaseComp ?? CREASE) : (sh.hinges && c in sh.hinges ? sh.hinges[c] : flat); bend(k, id(sh, c - 1, r), id(sh, c + 1, r)); }
        if (r > 0 && r < R - 1) { const k = sh.hinges && c in sh.hinges ? sh.hinges[c] : flat; bend(k, id(sh, c, r - 1), id(sh, c, r + 1)); }   // along a fold's own line paper stays as stiff as it was
        if (rigid && !(sh.hinges && c in sh.hinges) && c > 0 && c < C - 1 && r > 0 && r < R - 1) {    bend(0, id(sh, c - 1, r - 1), id(sh, c + 1, r + 1)); bend(0, id(sh, c - 1, r + 1), id(sh, c + 1, r - 1)); } }
      // LONG LINKS (the binder's fix for a slow solver, Nov 20): Mueller's bending links only reach two cells, so a stiff sheet is as stiff as
      // the solver has time to make it (Dog-Eared: stiffness came from substeps, not the dial). Links from every point to every point further
      // along the same row or column of the same flat panel (never across a fold or a hinge) carry the bending through in one pass;
      // their one compliance is what calibrate.mjs sets against the real strip.
      if (!sh.P.cloth && sh.long !== false) { const cuts = new Set([...(sh.creases || []), ...Object.keys(sh.hinges || {}).map(Number)]);
        for (let r = 0; r < R; r++) for (let a = 0; a < C; a++) for (let b = a + 3; b < C; b++) { let cut = false; for (let q = a + 1; q < b; q++) if (cuts.has(q)) cut = true; if (cut) break; bend(flat, id(sh, a, r), id(sh, b, r)); }
        for (let c = 0; c < C; c++) { if (cuts.has(c)) continue; for (let a = 0; a < R; a++) for (let b = a + 3; b < R; b++) bend(flat, id(sh, c, a), id(sh, c, b)); } } }
    for (let i = 0; i < sIds.length; i += 2) sLen.push(L(sIds[i], sIds[i + 1]));
    body.groups.push(new DistanceGroup(new Int32Array(sIds), new Float64Array(sLen), o.stretch ?? 1e-9, { name: 'paper stretch' }));
    for (const [comp, g] of groups) body.groups.push(new DistanceGroup(new Int32Array(g.ids), new Float64Array(g.len), comp, { name: 'paper bend ' + comp }));
    book.bendGroups = [...body.groups].filter(g => g.name && g.name.startsWith('paper bend'));
    // PAPER ON PAPER, in the closed book's order
    if (this.stack.length) { const leaves = this.stack.map(nm => { for (const sh of this.sheets) for (const lf of (sh.leaves || [])) if (lf.name === nm) return { sh, ...lf }; throw new Error('bench: no leaf ' + nm); });
      book.leaves = leaves; book.contact = new PageContact(book, leaves, o); }
    /** Put paper-on-paper last in the solve, after every glue, seam and staple added since (else glue pulls a page back through its neighbour). */
    book.contactLast = () => { const g = body.groups, i = g.indexOf(book.contact); if (i >= 0) { g.splice(i, 1); g.push(book.contact); }
      // two points a set glue block holds together are not ALSO pushed apart by the contact (the two fought and blew the spine apart, Nov 20)
      const glued = new Set(); for (const q of g) { if (q.glueBlock && q.enabled) for (const a of q.ids) glued.add(a); } /* pair glue keeps contact: one glued pair can swing through its neighbour */ if (book.contact) book.contact.glued = glued; };
    return book;
  }
}
export const CREASE = 3e-3;      // a creased fold is soft (the fibres are broken along it): the bone-folder mark, set by the fold test (books/tests.mjs fold)
/** THE CREASE DIAL: how sharp the fold is made. A sharper crease is weaker across the fold and remembers its shape harder.
 *  'creased' is TESTED (a sheet folded by hand and creased stays 16 degrees open; not creased it springs back flat). The others are picks either side. */

// With the hand fixed and the sheet's two halves touching (leaves + order), a crease() stiffer than ~1e-2 on a free sheet is not stable at 30
// substeps (the sheet thrashed and walked off); 3e-2 and softer all lie folded at 3-6 deg under their own weight. So: 'creased' 3e-2 TESTED
// (6 deg), the others picks. Sheets built already folded (bench.sheet creases, the books) use CREASE below and are not affected.
export const CREASE_MARKS = { 'soft fold': { at: 0, comp: 1, note: 'folded by hand, not pressed: a pick (lies at 3 deg in the fold test; gravity does most of it)' }, 'creased': { at: 0.5, comp: 3e-2, tested: true, note: 'bone folder: stays folded, 6 deg open (books/tests.json fold)' },
  'scored': { at: 1, comp: 1.5e-2, note: 'card scored before folding: a pick; 1e-2 and stiffer is unstable on a free sheet at 30 substeps' } };
export const creaseDial = d => { if (typeof d === 'string') return CREASE_MARKS[d].comp; const k = Math.max(0, Math.min(1, d)); return Math.exp(Math.log(1) + (Math.log(1.5e-2) - Math.log(1)) * k); };

/** THE BONE FOLDER: make the fold at sheet column c (and its two neighbours) stay as it lies NOW. Like dent() for clay: the bending links
 *  centred there forget flat and keep this shape. Call from drive() once the sheet has been folded by a hand. Returns links changed. */
export function crease(world, book, sh, c, dial = 'creased') { const comp = creaseDial(dial); let k = 0; const x = world.x, p0 = book.body.p0 + sh.off, R = sh.R;
  const colOf = i => { const l = i - p0; return l >= 0 && l < sh.C * R ? [Math.floor(l / R), l % R] : null; };
  // every bending link of this sheet that crosses the fold line (or is centred on it): the fibres there are broken. It forgets flat,
  // keeps the shape it has now, and it is weak (it moves to the crease group).
  const crosses = (a, b) => { const A = colOf(a), B = colOf(b); if (!A || !B || A[1] !== B[1]) return false; const lo = Math.min(A[0], B[0]), hi = Math.max(A[0], B[0]); return lo < c + 1 && hi > c - 1 && lo !== hi && (lo <= c && hi >= c); };
  if (!book._creaseGroup) { book._creaseGroup = new DistanceGroup(new Int32Array(0), new Float64Array(0), comp, { name: 'creases' }); book.body.groups.push(book._creaseGroup); }
  const ids = Array.from(book._creaseGroup.ids), len = Array.from(book._creaseGroup.rest);
  for (const g of book.bendGroups) { const keepI = [], keepL = [];
    for (let i = 0; i < g.rest.length; i++) { const a = g.ids[2 * i], b = g.ids[2 * i + 1];

      // sheet is two panels, and a folded-flat sheet left those links a millimetre long, end over end; they flipped and the sheet was flung
      // 1.5 m the moment the flat hand let go. Only the short links at the fold become the crease.
      if (crosses(a, b)) { const A = colOf(a), B = colOf(b); if (Math.abs(A[0] - B[0]) > 2) { k++; continue; } ids.push(a, b); len.push(Math.hypot(x[3 * a] - x[3 * b], x[3 * a + 1] - x[3 * b + 1], x[3 * a + 2] - x[3 * b + 2])); k++; } else { keepI.push(a, b); keepL.push(g.rest[i]); } }
    g.ids = new Int32Array(keepI); g.rest = new Float64Array(keepL); }
  book._creaseGroup.ids = new Int32Array(ids); book._creaseGroup.rest = new Float64Array(len); return k; }

// ---------------------------------------------------------------------------------------------------------------------------------
// PAGES TOUCHING PAGES. Leaves of one book, bottom to top. Two neighbouring leaves may part, but never pass through each other: the upper
// one stays at least half their two thicknesses above the lower one, measured along the lower one's own face. Paper-on-paper friction
// (static 0.4: plain paper on paper is commonly given 0.4-0.6; the low end, NOT measured here). And air: a leaf open to the air on a side
// (its neighbour more than 4 mm away, or nothing there) feels drag on that side, flat-plate drag 0.5 rho Cd A v^2, rho 1.2 kg/m3, Cd 1.17
// (a flat plate face-on, standard tables). A closed book's inside leaves feel no air, so a book falls like a book and a page floats like a page.
export class PageContact {
  constructor(book, leaves, o = {}) { this.type = 'pagecontact'; this.name = 'paper on paper'; this.enabled = 1; this.book = book; this.leaves = leaves;
    this.mu = o.mu ?? 0.4; this.parallel = o.parallel ?? 0; this.shockFrom = o.shockFrom ?? 1;   /* shockFrom: the shock pass starts this many columns out from the spine. At the spine column a cover being opened turns about the very points the pass shoved by the full overlap every pass: the magazine snapped to 30 m/s (Nov 20, library builder). Lifting only pages lying parallel there did NOT fix it (tried). Cost, measured: magazine rest creep 0.03 -> 0.16 mm/s, hardback 0.26 -> 0.73 mm/s, magazine drop min leaf gap +0.09 -> -0.32 mm */   /* parallel: cos of the angle under which a page counts as resting for the shock pass (0 = off, the old way) */ this.air = o.air ?? (0.5 * 1.2 * 1.17); this.open = o.open ?? 0.004;
    const p0 = book.body.p0; this.L = leaves.map(lf => ({ ids: lf.cols.map(c => Array.from({ length: lf.sh.R }, (_, r) => p0 + lf.sh.off + c * lf.sh.R + r)), cal: lf.sh.P.cal, sign: 1, gsm: lf.sh.P.gsm + (lf.extraGsm || 0), noAir: lf.sh.P.rigid || lf.sh.P.cloth }));
    this.R = leaves[0].sh.R; this.K = Math.min(...leaves.map(l => l.cols.length));
    this.N = this.L.map(l => new Float64Array(3 * l.ids.length * this.R)); this.gapLo = this.L.map(l => new Float64Array(l.ids.length * this.R).fill(1)); this.gapHi = this.L.map(l => new Float64Array(l.ids.length * this.R).fill(1));
    // which way is "up" for each leaf, from where they lie at rest (toward the next leaf)
    const x = book.body.rest, pp = i => [x[3 * (i - p0)], x[3 * (i - p0) + 1], x[3 * (i - p0) + 2]];
    this._normals((i) => pp(i)); this.L.forEach((l, k) => { const nb = this.L[k + 1] || this.L[k - 1], sgn = k + 1 < this.L.length ? 1 : -1; const kk = Math.min(1, l.ids.length - 1), r = this.R >> 1;
      const a = pp(l.ids[kk][r]), b = pp(nb.ids[kk][r]), n = this.N[k].subarray(3 * (kk * this.R + r)); const d = (b[0] - a[0]) * n[0] + (b[1] - a[1]) * n[1] + (b[2] - a[2]) * n[2]; l.sign = (d >= 0 ? 1 : -1) * sgn; });
    this._normals((i) => pp(i));
    book.body.groups.push(this); }
  _normals(get) { const R = this.R;
    for (let k = 0; k < this.L.length; k++) { const l = this.L[k], C = l.ids.length, N = this.N[k];
      for (let c = 0; c < C; c++) for (let r = 0; r < R; r++) { const a = get(l.ids[Math.max(0, c - 1)][r]), b = get(l.ids[Math.min(C - 1, c + 1)][r]), d = get(l.ids[c][Math.max(0, r - 1)]), e = get(l.ids[c][Math.min(R - 1, r + 1)]);
        const tx = b[0] - a[0], ty = b[1] - a[1], tz = b[2] - a[2], ux = e[0] - d[0], uy = e[1] - d[1], uz = e[2] - d[2];
        let nx = ty * uz - tz * uy, ny = tz * ux - tx * uz, nz = tx * uy - ty * ux; const L = Math.hypot(nx, ny, nz) || 1, s = l.sign / L; const q = 3 * (c * R + r); N[q] = nx * s; N[q + 1] = ny * s; N[q + 2] = nz * s; } } }
  solve(W) { if (!this.enabled) return; const x = W.x, p = W.p, w = W.w, R = this.R, mu = this.mu;
    const get = i => [x[3 * i], x[3 * i + 1], x[3 * i + 2]]; this._normals(get);
    for (const g of this.gapLo) g.fill(1); for (const g of this.gapHi) g.fill(1);
    // A STACK NEEDS MORE THAN ONE PASS (found Nov 20: 96 leaves in one pass a substep sank a 10 mm paperback to 4 mm). Three passes: up the
    // stack and down it, shared by weight (friction on the first), then once up the stack moving only the upper leaf (shock propagation,
    // the usual trick for resting stacks), so what lies on the table is never pushed into what is under it.
    const G = this.glued, C0 = this.from ?? 0, reach2 = (0.6 * (this.book.bench.cell || 0.02)) ** 2;
    const pair = (k, mode) => { if (this.skip && this.skip.has(k)) return; const A = this.L[k], B = this.L[k + 1], N = this.N[k], gap = 0.5 * (A.cal + B.cal), K = Math.min(A.ids.length, B.ids.length);
      for (let c = C0; c < K; c++) for (let r = 0; r < R; r++) { const a = A.ids[c][r], b = B.ids[c][r]; if (G && G.has(a) && G.has(b)) { if (mode === 2 && this.chain && this.sup[c * R + r]) this.sup2[c * R + r] = 1; if (mode === 0) { this.gapHi[k][c * R + r] = 0; this.gapLo[k + 1][c * R + r] = 0; } continue; } let wa = w[a], wb = w[b]; const q = 3 * (c * R + r), nx = N[q], ny = N[q + 1], nz = N[q + 2]; if (mode === 2) { if (!wb || ny < 0.7 || c < this.shockFrom) continue; if (this.parallel) { const NB = this.N[k + 1]; if (nx * NB[q] + ny * NB[q + 1] + nz * NB[q + 2] < this.parallel) continue; } wa = 0; }    const ws = wa + wb;   /* the shock pass only where the upper page really lies ON the lower one (face up): it is for resting stacks, and anywhere else it kicked held pages (Nov 20) */
        const oa = 3 * a, ob = 3 * b, d = (x[ob] - x[oa]) * nx + (x[ob + 1] - x[oa + 1]) * ny + (x[ob + 2] - x[oa + 2]) * nz;
        if (mode === 2 && this.chain) { const j = c * R + r; if (!this.sup[j]) continue; if (d < gap * 1.5) this.sup2[j] = 1; }
        if (mode === 0) { this.gapHi[k][c * R + r] = d; this.gapLo[k + 1][c * R + r] = d; }
        if (d >= gap || ws === 0) continue;
        // only where the two pages actually lie over each other: a page turned over the spine lies on the OTHER side, its point far along from
        // this one, and must not be pushed back through (Nov 20: the first open blew up here)
        { const ex = x[ob] - x[oa] - d * nx, ey = x[ob + 1] - x[oa + 1] - d * ny, ez = x[ob + 2] - x[oa + 2] - d * nz; if (ex * ex + ey * ey + ez * ez > reach2) continue; }

        const pen = mode === 2 && this.shockMax ? Math.min(gap - d, this.shockMax) : gap - d, sa = pen * wa / ws, sb = pen * wb / ws;
        x[oa] -= nx * sa; x[oa + 1] -= ny * sa; x[oa + 2] -= nz * sa; x[ob] += nx * sb; x[ob + 1] += ny * sb; x[ob + 2] += nz * sb;
        if (mode !== 0) continue;
        // friction: take away the two leaves' sliding past each other this substep, up to mu x how hard they were pressed
        const rx = (x[ob] - p[ob]) - (x[oa] - p[oa]), ry = (x[ob + 1] - p[ob + 1]) - (x[oa + 1] - p[oa + 1]), rz = (x[ob + 2] - p[ob + 2]) - (x[oa + 2] - p[oa + 2]);
        const rn = rx * nx + ry * ny + rz * nz, tx = rx - rn * nx, ty = ry - rn * ny, tz = rz - rn * nz, tl = Math.hypot(tx, ty, tz); if (tl < 1e-12) continue;
        const f = Math.min(1, mu * pen / tl), fa = f * wa / ws, fb = f * wb / ws;
        x[oa] += tx * fa; x[oa + 1] += ty * fa; x[oa + 2] += tz * fa; x[ob] -= tx * fb; x[ob + 1] -= ty * fb; x[ob + 2] -= tz * fb; } };
    const nL = this.L.length - 1;
    // the table first: the engine collides AFTER the groups, so a falling book's bottom page was put back on the table only after the pages
    // above had been fitted to where it had sunk to, and they were then shoved up at the speed it landed (a bounce out of nothing, Nov 20)
    const cols = this.book.body.colliders, b0 = this.book.body.p0, b1 = b0 + this.book.body.n, r = W.r; if (!this.touch || this.touch.length !== b1 - b0) this.touch = new Uint8Array(b1 - b0); for (let i = 0; i < this.touch.length; i++) if (this.touch[i]) this.touch[i]--;
    if (cols.length) for (let i = b0; i < b1; i++) { if (w[i] === 0) continue; for (const cc of cols) if (collideParticle(x, p, i, r[i], cc)) this.touch[i - b0] = 60; }   /* touch: this point lay on the table within the last 60 substeps (the support chain's footing) */
    for (let k = 0; k < nL; k++) pair(k, 0); for (let k = nL - 1; k >= 0; k--) pair(k, 1);
    // leaf below is itself resting (the bottom leaf: touching the table in the last 60 substeps, or, with no table, under 5 cm/s; any other: it was reached by the chain and lies within 1.5 page
    // thicknesses of its own lower neighbour). A half being lifted, turned or swung over is off the chain, so it is never shoved: before this, the
    // shove ran up the lifted half of the hardback and blew it apart when it was opened. A landing book joins the chain the moment it touches (waiting until it was still let the stack squash and then kicked it over: the paperback landed upside down).
    // OFF unless book.contact.chain = true (the hardback's spec turns it on). On the magazine and paperback it made drops land badly (a landing
    // stack opens gaps wider than 1.5 pages for a moment, the chain broke there, the shove went lopsided and the paperback tumbled over).
    if (!this.noShock && !this.chain) for (let k = 0; k < nL; k++) pair(k, 2);
    else if (!this.noShock) { const L0 = this.L[0], V = W.v, n0 = L0.ids.length * R; if (!this.sup || this.sup.length < n0) { this.sup = new Uint8Array(4096); this.sup2 = new Uint8Array(4096); }
      this.sup.fill(0); for (let c = 0; c < L0.ids.length; c++) for (let r = 0; r < R; r++) { const id = L0.ids[c][r], o = 3 * id; if (this.touch[id - b0] || (!cols.length && V[o] * V[o] + V[o + 1] * V[o + 1] + V[o + 2] * V[o + 2] < 0.0025)) this.sup[c * R + r] = 1; }
      for (let k = 0; k < nL; k++) { this.sup2.fill(0); pair(k, 2); const t = this.sup; this.sup = this.sup2; this.sup2 = t; } }
    // AIR on the open sides of each leaf
    const sdt = W.sdt, air = this.air, open = this.open;
    for (let k = 0; k < this.L.length; k++) { const l = this.L[k], N = this.N[k], C = l.ids.length, lo = this.gapLo[k], hi = this.gapHi[k], areaKg = 1 / (l.gsm / 1000); if (l.noAir) continue;   // boards and their cloth: no air (a cased book's sides; air on the thin cloth alone tipped a falling hardback, Nov 20)
      for (let c = 0; c < C; c++) for (let r = 0; r < R; r++) { const j = c * R + r, i = l.ids[c][r], o3 = 3 * i, q = 3 * j, nx = N[q], ny = N[q + 1], nz = N[q + 2], wi = w[i]; if (!wi) continue;
        const vn = ((x[o3] - p[o3]) * nx + (x[o3 + 1] - p[o3 + 1]) * ny + (x[o3 + 2] - p[o3 + 2]) * nz) / sdt;
        // the air pushes on the face that LEADS (moving toward its upper side: the upper face), and only if that side is open to the air
        const e = vn > 0 ? ((k === this.L.length - 1 || hi[j] > open) ? 1 : 0) : ((k === 0 || lo[j] > open) ? 1 : 0); if (!e) continue;
        // drag force per area / areal mass -> deceleration; area of this point = its mass / gsm
        let dv = e * air * vn * Math.abs(vn) * (areaKg) * sdt; if (Math.abs(dv) > Math.abs(vn)) dv = vn;
        x[o3] -= nx * dv * sdt; x[o3 + 1] -= ny * dv * sdt; x[o3 + 2] -= nz * dv * sdt; } } }
  /** The smallest gap between neighbouring leaves now (negative = passed through) and how many points are touching. */
  report(world) { this.solveCheck = true; let min = Infinity; for (let k = 0; k < this.L.length - 1; k++) for (const d of this.gapHi[k]) if (d < min) min = d; return { minGapMm: +(min * 1000).toFixed(3) }; }
}

// ---------------------------------------------------------------------------------------------------------------------------------
// A STAPLE (saddle stitch): steel wire pushed through every sheet's fold at one place and clinched inside. Each sheet hangs on the staple's
// crown by the strip of paper between its two legs; that strip breaks if pulled harder than the paper's tensile strength across it:
//   strength = tensile index x gsm x crown width. Tensile index 25 N m/g across the grain (an 80 gsm copy paper listing, GeM: MD 40, CD 25;
//   tender minimums 4.4-4.5 kN/m MD); crown 12.7 mm (a 1/2 in saddle-stitch crown). So 33 N for a 105 gsm sheet. (Nov 20: first written
//   with the Elmendorf TEAR index, 4.5 mN m2/g = 0.95 N: that is the force to keep a started tear running, not to pull a strip apart, and it
//   let one shake rip every sheet out. Fixed to the strip's tensile strength; the tear index is kept below for a page torn from its edge.)
// The wire does not break first. Weight: 25-gauge saddle wire, 0.455 mm, ~25 mm of it (crown and two legs): 32 mg, steel 7850 kg/m3.
export const TENSILE_INDEX_CD = 25, CROWN = 0.0127;
/** THE STAPLE DIAL: size. crown = width across the top (m), wire = diameter (m), legs = leg length (m). Strength = the strip of paper between the
 *  legs (tensile index x gsm x crown). Weight = steel 7850 kg/m3 x wire x (crown + 2 legs). Sizes: the common ones sold (crown/leg in inches). */
export const STAPLE_MARKS = { 'mini': { at: 0, crown: 0.0064, wire: 0.0004, legs: 0.004, note: 'no. 10 mini stapler: 1/4 in crown' },
  'saddle': { at: 0.4, crown: 0.0127, wire: 0.000455, legs: 0.006, note: '25 gauge saddle-stitch wire, 1/2 in crown: the magazine (tested)', tested: true },
  'office': { at: 0.7, crown: 0.0127, wire: 0.0006, legs: 0.0064, note: '26/6 office staple, 1/2 in crown, 1/4 in legs' },
  'heavy': { at: 1, crown: 0.0127, wire: 0.0009, legs: 0.013, note: '23/13 heavy duty: 1/2 in legs, for thick stacks' } };
export const stapleKg = m => 7850 * Math.PI * (m.wire / 2) ** 2 * (m.crown + 2 * m.legs);
// how much a staple gives under load: the paper round the legs crushes and the wire bends, ~0.1 mm a newton (an ESTIMATE, not measured;
// a rigid staple fought the pages' contact at the fold and blew the magazine apart the first time it was opened, Nov 20)
export const STAPLE_GIVE = 1e-4;
export const TEAR_INDEX = 0.0045;   // N per (g/m2): Elmendorf tear (an 80 gsm A4 copy paper's spec sheet, ISO 1974); not used by the staple
export const STAPLE_KG = 7850 * Math.PI * (0.000455 / 2) ** 2 * 0.025;
class StapleGroup { constructor() { this.type = 'staple'; this.name = 'staple'; this.legs = []; this.enabled = 1; }
  solve(W) { if (!this.enabled) return; const x = W.x, w = W.w, inv = W.invSdt2;
    for (const s of this.legs) { if (s.torn) continue; const oa = 3 * s.a, ob = 3 * s.b, ws = w[s.a] + w[s.b]; if (!ws) continue;
      const dx = x[oa] - x[ob], dy = x[oa + 1] - x[ob + 1], dz = x[oa + 2] - x[ob + 2], d = Math.hypot(dx, dy, dz), C = d - s.L; if (C <= 0 || d < 1e-12) continue;
      const alpha = STAPLE_GIVE * inv, lam = C / (ws + alpha), pull = lam * inv; if (pull > s.most) s.most = pull; if (pull > s.strength) { s.torn = 1; continue; }
      const k = lam / d; x[oa] -= dx * k * w[s.a]; x[oa + 1] -= dy * k * w[s.a]; x[oa + 2] -= dz * k * w[s.a]; x[ob] += dx * k * w[s.b]; x[ob + 1] += dy * k * w[s.b]; x[ob + 2] += dz * k * w[s.b]; } } }
/** Staple through the folds at row r of the given folded sheets (outermost first). From drive(), once they lie pressed together. */
export function staple(world, book, sheets, foldCol, r, size = 'saddle') { const g = new StapleGroup(), x = world.x, S = STAPLE_MARKS[size] || STAPLE_MARKS.saddle;
  for (let s = 0; s < sheets.length - 1; s++) { const a = book.id(sheets[s], foldCol(sheets[s]), r), b = book.id(sheets[s + 1], foldCol(sheets[s + 1]), r);
    g.legs.push({ a, b, L: Math.hypot(x[3 * a] - x[3 * b], x[3 * a + 1] - x[3 * b + 1], x[3 * a + 2] - x[3 * b + 2]) + 0.0002, strength: TENSILE_INDEX_CD * Math.min(sheets[s].P.gsm, sheets[s + 1].P.gsm) * S.crown, most: 0, torn: 0 }); }
  book.body.groups.push(g); return { group: g, report: () => ({ legs: g.legs.length, torn: g.legs.filter(l => l.torn).length, mostN: +Math.max(0, ...g.legs.map(l => l.most)).toFixed(3), tearN: +g.legs[0].strength.toFixed(3) }) }; }

// ---------------------------------------------------------------------------------------------------------------------------------
// A GLUE BLOCK (Nov 20): glue that SETS into one hard piece. STOCK.glue holds pairs of points at their distance; a perfect-bound spine
// is 96 leaf edges side by side in a 0.5 mm film of hot glue, and as pairs it is a deck of cards that racks (tried: it sank 9 mm and then
// blew apart). Set glue is one solid strip: here the engine's own shape matching (Mueller 2005) over every glued point in one row of the
// spine, so each slice of the block keeps its shape and only bends between rows (a real glued spine flexes along its length a little).
// Made before world.finalize() (it needs saved state), set at the bench from drive(): g.set().  stiffness 1 = hard set.
/** THE SETTING GLUE DIAL: how hard it sets. Ranked from bookbinding practice (hot-melt EVA sets hard in seconds: perfect binding; PVA dries
 *  flexible: case binding spines; wheat-starch paste stays the most flexible and can be undone). The numbers are the shape-matching stiffness per
 *  solve: 'hot melt' (1) is TESTED (the paperback springs half shut on it, books/tests.json); the others are picks in that order, NOT measured moduli. */
export const GLUE_MARKS = { 'paste': { at: 0, stiffness: 0.3 }, 'PVA': { at: 0.5, stiffness: 0.6 }, 'hot melt': { at: 1, stiffness: 1, tested: true } };
export const glueDial = d => typeof d === 'string' ? GLUE_MARKS[d].stiffness : 0.3 + 0.7 * Math.max(0, Math.min(1, d));
export function glueBlock(world, book, rowsOfIds, o = {}) { if (o.dial != null) o = { ...o, stiffness: glueDial(o.dial) }; const groups = rowsOfIds.map((ids, r) => { const rest = new Float64Array(3 * ids.length), m = new Float64Array(ids.length);
    ids.forEach((id, i) => { const q = 3 * (id - book.body.p0); rest[3 * i] = book.body.rest[q]; rest[3 * i + 1] = book.body.rest[q + 1]; rest[3 * i + 2] = book.body.rest[q + 2]; m[i] = book.mass[id - book.body.p0]; });
    const g = new ShapeMatchGroup(new Int32Array(ids), rest, m, world.allocState([0, 0, 0, 1]), { stiffness: o.stiffness ?? 1, name: 'glue block row ' + r }); g.glueBlock = true; g.enabled = 0;
    const solve = g.solve.bind(g); g.solve = (W, j) => { if (g.enabled) solve(W, j); }; book.body.groups.push(g); return g; });
  return { groups, count: groups.reduce((a, g) => a + g.ids.length, 0), set() { for (const g of groups) g.enabled = 1; return this.count; } }; }

/** Take hold with a shelf hand, NOW, without the hand first sweeping in from where its driver last was. TRAP (Nov 20): STOCK.hand's grip()
 *  sets where the hand IS this step, but the engine slides a driver from its previous pose over the step, and a new hand's previous pose is
 *  the origin: the held points were dragged in from (0,0,0) and the book blew apart. This puts the previous pose where the hand takes hold. */

// until the hand's first step is solved. grip-then-stay in the same step sent every held point to the origin (the hardback held by its spine
// was yanked 0.4 m: "blows apart"; the lower hand in the open test dragged the book round). grab() now also puts the pose itself where the hand takes hold.
export function grab(h, W, pick) { const n = h.grip(W, pick); const d = h.driver; d.prev[0] = h.centre[0]; d.prev[1] = h.centre[1]; d.prev[2] = h.centre[2]; d.prev[3] = 0; d.prev[4] = 0; d.prev[5] = 0; d.prev[6] = 1; d.prev[7] = 1;
  d.pos[0] = h.centre[0]; d.pos[1] = h.centre[1]; d.pos[2] = h.centre[2]; d.q[0] = 0; d.q[1] = 0; d.q[2] = 0; d.q[3] = 1; d.m.fill(0); d.m[0] = d.m[4] = d.m[8] = 1; return n; }

// handy for tests
export function speed(world, book) { let m = 0; const b = book.body; for (let i = b.p0; i < b.p0 + b.n; i++) m = Math.max(m, Math.hypot(world.v[3 * i], world.v[3 * i + 1], world.v[3 * i + 2])); return m; }
export function run(world, T, drive = () => {}) { const d = (k, w) => drive((k + 1) / world.rate, w); if (!world.begun) world.begin(() => {}); world.simulateTo(T, d); }
export function snap(world, book) { const b = book.body; return Array.from(world.x.subarray(3 * b.p0, 3 * (b.p0 + b.n)), v => Math.round(v * 1e5) / 1e5); }
