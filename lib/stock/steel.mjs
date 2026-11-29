// steel.mjs: A HEAT OF STEEL FROM A REAL RECIPE, AND EVERY PIECE DRAWN FROM IT ITS OWN (team The Ring Counters, Nov 27 2026; home:

// its own pattern. Copy the recipe, not the result."
//
// HOW A STEELMAKER DOES IT, and how this does it:
//   1. THE GRADE is the recipe: mass-fraction RANGES per element (a standard says what a grade may hold). GRADES below.
//   2. THE HEAT (one melt): the ladle analysis lands somewhere inside each range, plus the tramp elements scrap always brings (copper, nickel,
//      chromium, tin). Iron is the balance. Masses -> moles -> atoms come from elements.mjs (CIAAW weights), never typed here.
//   3. EACH PIECE drawn from the heat (a nail, a strap) is its own: the melt is never perfectly even (segregation: a few % of each element
//      from piece to piece, more for sulphur and phosphorus, which gather where the steel froze last), and its own scatter of manganese
//      sulphide inclusions, strung out along the drawing direction. Those inclusions are where its rust pits start (rust.mjs + pitSites()).
//   4. The furnace itself is NOT simulated (GAP): a heat here is its recipe and its scatter, which is what every later step needs.
//
//   import { GRADES, melt, drawPiece, pitSites } from '<stock>/steel.mjs';
//   const heat = melt({ grade: 'SAE 1010', kg: 40, seed: 3 });     // -> { id, aim (mass fractions), atomsPerKg, recipe (shown only through isLocked) }
//   const nail = drawPiece(heat, { shape: 'nail', size: '8d nail', seed: 17 });   // -> a pile item (piles.mjs): kind 'nail', its own analysis + inclusions
//
// LABELS: grade ranges SAE J403 (1010: C 0.08-0.13, Mn 0.30-0.60, P <= 0.030, S <= 0.050): RECALLED, not re-read today. Residual (tramp)
// levels for scrap-route low-carbon steel (Cu 0.05-0.30, Ni 0.03-0.12, Cr 0.03-0.12, Sn 0.005-0.02, Si 0.05-0.20): RECALLED as typical, ranges
// GUESS. Segregation per piece (C, Mn 3%, Si 3%, P and S 10%): GUESS. MnS inclusions per mm3 (~0.02 per mm3 per 0.01% S, counting those over 20 um, 20-150 um long,
// aspect 3-12 after drawing): GUESS (counts at that size vary by orders of magnitude between steels). Nails draw from wire rod, so grade 1010
// (low-carbon wire, RECALLED). Density: materials.mjs steel (7850).
import { molarMass, isLocked } from './elements.mjs';
import { MATERIALS } from './materials.mjs';
import { SIZES } from './fasteners.mjs';
import { section } from './sections.mjs';

export const GRADES = {
  'SAE 1010': { what: 'plain low-carbon steel: wire rod for nails, strip, light straps; soft, bends without cracking, rusts readily',
    ranges: { C: [0.08, 0.13], Mn: [0.30, 0.60], P: [0.005, 0.030], S: [0.005, 0.050] },
    tramp: { Si: [0.05, 0.20], Cu: [0.05, 0.30], Ni: [0.03, 0.12], Cr: [0.03, 0.12], Sn: [0.005, 0.02] },
    source: 'SAE J403 chemical composition of SAE carbon steels, 1010 row (RECALLED, not re-read Nov 27); tramp levels RECALLED typical, ranges GUESS' },
};
const SEG = { C: 0.03, Mn: 0.03, Si: 0.03, P: 0.10, S: 0.10, Cu: 0.02, Ni: 0.02, Cr: 0.02, Sn: 0.04 };   // GUESS (see header)

function rng(seed) { let s = (seed >>> 0) || 1; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const gauss = r => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
const r5 = x => +x.toPrecision(5);

/** mass fractions (%) -> atoms per kg of each element (elements.mjs weights) */
export function atomsPerKg(wt) { const NA = 6.02214076e23, o = {}; for (const [el, pct] of Object.entries(wt)) o[el] = r5(pct / 100 * 1000 / molarMass(el) * NA); return o; }
const withFe = wt => { const s = Object.values(wt).reduce((a, b) => a + b, 0); return { Fe: r5(100 - s), ...wt }; };

/** one melt: the ladle analysis lands inside the grade */
export function melt({ grade = 'SAE 1010', kg = 40, seed = 1 } = {}) {
  const G = GRADES[grade], r = rng(seed * 2654435761), aim = {};
  for (const [el, [lo, hi]] of Object.entries({ ...G.ranges, ...G.tramp })) aim[el] = r5(lo + (hi - lo) * (0.15 + 0.7 * r()));
  const wt = withFe(aim), recipe = { name: grade + ' steel', steps: ['melt scrap and pig iron', 'take the carbon down to the grade', 'add manganese', 'pour and roll to rod', 'draw to wire'], wt };
  const lock = isLocked([recipe.name, ...Object.keys(wt)]);   // THE LOCK LIST: steel is not locked; checked anyway before any recipe is shown
  return { id: 'heat-' + grade.replace(/\W+/g, '') + '-' + seed, grade, seed, kg, wt, atomsPerKg: atomsPerKg(wt), recipe: lock.locked ? { hidden: lock.category } : recipe, locked: lock.locked, source: G.source }; }

/** shapes a heat can be drawn into: nail (fasteners.mjs SIZES) or strap (sections.mjs flat bar) */
function shapeOf(shape, size, len) {
  if (shape === 'nail') { const n = SIZES[size || '8d nail']; return { size: { d: n.d / 1000, len: n.len / 1000 }, vol: Math.PI * (n.d / 2000) ** 2 * n.len / 1000 + Math.PI * (n.d * 1.4 / 1000) ** 2 * 0.0008 }; }   // shank + a head ~2.8 d across, 0.8 mm thick (common nail, GUESS)
  if (shape === 'strap') { const s = section('FB', size || '25x6'); const L = len || 0.4; return { size: { w: s.b / 1000, t: (s.t ?? s.tf ?? s.d) / 1000, len: L }, vol: s.A / 1e6 * L, sec: s.name }; }
  throw new Error('steel: no shape ' + shape); }

/** a piece of the heat: its own analysis (segregation), its own inclusions; ready to feed a pile */
export function drawPiece(heat, { shape = 'nail', size, len, seed = 1, by = 'wire mill' } = {}) {
  const r = rng(seed * 40503 + heat.seed), wt = {};
  for (const [el, v] of Object.entries(heat.wt)) if (el !== 'Fe') wt[el] = r5(Math.max(0, v * (1 + (SEG[el] || 0.03) * gauss(r))));
  const full = withFe(wt), sh = shapeOf(shape, size, len), volMm3 = sh.vol * 1e9, kg = sh.vol * MATERIALS.steel.density;
  const lam = volMm3 * 0.02 * (wt.S / 0.01), n = Math.min(400, Math.round(lam + Math.sqrt(lam) * gauss(r))), inc = [];
  for (let i = 0; i < Math.max(0, n); i++) inc.push([+r().toFixed(4), +(r() * 6.2832).toFixed(3), +Math.sqrt(r()).toFixed(3), Math.round(20 + 130 * r() ** 2), +(3 + 9 * r()).toFixed(1)]);   // [s along 0..1, angle, radial 0 axis..1 surface, length um, aspect]
  const grain = +(8 + 0.5 * gauss(r)).toFixed(2);   // ASTM grain size number of the ferrite (GUESS ~8 for drawn low-carbon wire)
  return { kind: shape, seed, recipe: { made: 'drawn from one heat (steel.mjs)', heat: { id: heat.id, grade: heat.grade, wt: heat.wt, seed: heat.seed }, shape, size: size || (shape === 'nail' ? '8d nail' : '25x6'), sec: sh.sec },
    history: [{ ev: 'melted', heat: heat.id }, { ev: shape === 'nail' ? 'drawn and headed' : 'rolled and cut', by }],
    size: sh.size, kg: +kg.toPrecision(4), wt: full, atoms: Object.fromEntries(Object.entries(atomsPerKg(full)).map(([k, v]) => [k, r5(v * kg)])),
    look: { inclusions: inc, grain } }; }

/** where rust pits start: inclusions within `depth` (0..1 of the radius) of the surface -> [{ s, ang, size }] (MnS sites: RECALLED as the
 *  usual pit starters in carbon steel) */
export function pitSites(piece, depth = 0.85) { return piece.look.inclusions.filter(i => i[2] >= depth).map(i => ({ s: i[0], ang: i[1], um: i[3] })); }
/** how much faster this piece rusts than the heat's average, from its own analysis: S up (worse), Cu, Ni, Cr, P up (better, the weathering-
 *  steel elements): directions RECALLED, sizes GUESS */
export function rustFactor(piece, heat) { const d = el => (piece.wt[el] - heat.wt[el]) / Math.max(1e-6, heat.wt[el]);
  const volMm3 = piece.kg / MATERIALS.steel.density * 1e9, expPits = Math.min(400, volMm3 * 0.02 * heat.wt.S / 0.01) * (1 - 0.85 ** 2);   // the heat's average pit count for this size: a piece rusts faster only if it has MORE than that
  return +(Math.exp(0.25 * d('S') - 0.15 * d('Cu') - 0.05 * d('Ni') - 0.05 * d('Cr') - 0.08 * d('P')) * Math.max(0.8, 1 + 0.01 * (pitSites(piece).length - expPits))).toFixed(4); }
export const STEEL = { GRADES, melt, drawPiece, pitSites, rustFactor, atomsPerKg };
