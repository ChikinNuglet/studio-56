

// ONE DIAL: the material name.   optics('pine') -> { albedo:[R,G,B], n, k?, F0:[R,G,B], roughness, absorb?:[R,G,B] per mm, kind, source, sure }
//   kind 'diffuse'   : matte stuff. albedo = diffuse reflectance per band (linear, 0..1). n = its surface's index (for the Fresnel glint).
//   kind 'coated'    : diffuse stuff under a clear coat (varnish, paint): albedo under the coat, n of the coat.
//   kind 'metal'     : no diffuse. F0 = reflectance straight on, from the measured complex index n + ik per band.
//   kind 'clear'     : glass, water, ice. n per band (dispersion), absorb = absorption coefficient per mm per band (Beer: T = exp(-absorb * mm)).
//   optics('sand', { wet: 1 }) -> albedo darkened by wet.mjs's Lekner & Dorf rule (the shelf's own wet-colour law), same as darken().
// LAMPS: lamp('led4000' | 'tungsten2700' | 'flame', { T }) -> { band:[R,G,B] relative power, normalised so the 3-band luminance is 1, lm, source, sure }

// SURE: 'sourced' (numbers from the named source), 'guess' (said plainly), 'mixed' (field by field in `source`). Sources in
// the studio research notes (not shipped) (tags O#). Roughness is ALWAYS a guess: no source gives a garage's surface finish.
import { planck } from './glow.mjs';
import { wetAlbedo } from './wet.mjs';
import { element } from './elements.mjs';

export const WL = [610, 550, 465];
export const BANDS = [[580, 640], [520, 580], [430, 500]]; // nm, band windows (ESTIMATE: camera-like R/G/B passbands, chosen so each holds its centre)
export const Y3 = [0.2126, 0.7152, 0.0722];

// ---------- helpers ----------
const lerpTable = (rows, nm) => {                        // rows [[nm, ...vals]], linear in wavelength
  for (let i = 0; i < rows.length - 1; i++) if (nm >= rows[i][0] && nm <= rows[i + 1][0]) {
    const t = (nm - rows[i][0]) / (rows[i + 1][0] - rows[i][0]); return rows[i].slice(1).map((v, j) => v + t * (rows[i + 1][j + 1] - v)); }
  return rows[nm < rows[0][0] ? 0 : rows.length - 1].slice(1);
};

export function labToBand(L, a, b) {
  const fy = (L + 16) / 116, fx = fy + a / 500, fz = fy - b / 200, e = 6 / 29;
  const inv = f => (f > e ? f ** 3 : 3 * e * e * (f - 4 / 29));
  const X = 0.95047 * inv(fx), Y = inv(fy), Z = 1.08883 * inv(fz);
  return [3.2406 * X - 1.5372 * Y - 0.4986 * Z, -0.9689 * X + 1.8758 * Y + 0.0415 * Z, 0.0557 * X - 0.2040 * Y + 1.0570 * Z]
    .map(v => +Math.max(0, Math.min(1, v)).toFixed(4));
}
/** reflectance straight on: dielectric n, or metal n + ik */
export const F0of = (n, k = 0) => ((n - 1) ** 2 + k * k) / ((n + 1) ** 2 + k * k);
/** Schlick's Fresnel at angle (cos of incidence) from F0 (standard approximation) */
export const fresnel = (F0, cos) => F0 + (1 - F0) * (1 - Math.max(0, Math.min(1, cos))) ** 5;
const absorbPerMm = (k, nm) => 4 * Math.PI * k / (nm * 1e-6);  // alpha = 4 pi k / lambda, lambda in mm -> 1/mm

// ---------- measured complex indices (wavelength nm, n, k) ----------
const FE = element('Fe').optical.nk.rows.map(r => r.slice());                                   // O3 Johnson & Christy 1974, iron (now in elements.mjs)
const CU = element('Cu').optical.nk.rows.filter(([nm]) => nm <= 659.5).map(r => r.slice());     // O4 Johnson & Christy 1972, copper (elements.mjs; its 704.5 nm row is RECALLED, left out here as before)
const BRASS = [[440, 1.191, 1.797], [460, 0.994, 1.883], [470, 0.900, 1.957], [500, 0.686, 2.250], [540, 0.549, 2.668], [550, 0.527, 2.765],
  [560, 0.505, 2.860], [600, 0.450, 3.253], [610, 0.452, 3.345], [620, 0.449, 3.434], [640, 0.444, 3.609]]; // O5 Querry 1985, Cu70 Zn30
const WATER = [[450, 1.337, 1.02e-9], [475, 1.336, 9.35e-10], [525, 1.334, 1.32e-9], [550, 1.333, 1.96e-9], [575, 1.333, 3.60e-9],
  [600, 1.332, 1.09e-8], [625, 1.332, 1.39e-8]];                                                 // O6 Hale & Querry 1973, 25 C
const GLASS_K = [[460, 1.669e-7], [470, 1.700e-7], [540, 1.988e-7], [550, 2.200e-7], [560, 2.529e-7], [600, 4.548e-7], [610, 5.217e-7], [620, 5.972e-7]]; // O7 Rubin 1985, clear soda-lime
const glassN = nm => { const l = nm / 1000; return 1.5130 - 0.003169 * l * l + 0.003962 / (l * l); };                    // O7 Rubin 1985 dispersion

const metal = (rows, rough, source) => { const nk = WL.map(l => lerpTable(rows, l));
  return { kind: 'metal', n: nk.map(v => +v[0].toFixed(3)), k: nk.map(v => +v[1].toFixed(3)), F0: nk.map(([n, k]) => +F0of(n, k).toFixed(3)), roughness: rough, source }; };
const clear = (nOf, kOf, rough, source) => { const n = WL.map(nOf), k = WL.map(kOf);
  return { kind: 'clear', n: n.map(v => +v.toFixed(4)), absorb: WL.map((l, i) => +absorbPerMm(k[i], l).toExponential(3)), F0: n.map(v => +F0of(v).toFixed(4)), roughness: rough, source }; };
const keep = a => a.map(v => +Math.min(0.84, Math.max(0.02, v)).toFixed(4));   // see round 6 note
const diffuse = (albedo, n, rough, source, kind = 'diffuse') => ({ kind, albedo, n, F0: [F0of(n), F0of(n), F0of(n)].map(v => +v.toFixed(4)), roughness: rough, source });

// ---------- THE MATERIALS (names match materials.mjs where it has them) ----------
export const OPTICS = {
  // ---- the first six (posted to the board first) ----
  'concrete': { ...diffuse([0.33, 0.32, 0.29], 1.5, 0.9, 'albedo: O1 Levinson & Akbari 2002 (smooth new mixes 0.41-0.77 solar, mean 0.59; weathering, soiling and abrasion LOWER it; grey cement below white) and O2 Oke (concrete 0.10-0.35, aged/urban). An old, dusty, oil-stained garage slab: GUESS 0.32 grey-luminance, inside both ranges; the slight warm lean (grey cement is faintly yellow) GUESS. n 1.5 GUESS (silicate, like glass/quartz). Wet: optics(name,{wet}) -> Levinson measured a mean drop of 0.23 on wetting, the shelf rule (wet.mjs) gives only ~0.14 here: the shelf rule is the gentler one, a known mismatch, said so'), sure: 'mixed' },
  'pine': { ...diffuse(labToBand(72, 7, 20), 1.53, 0.7, 'albedo: CIELAB L* 72, a* 7, b* 20 = middle of O8 Esteves et al. 2008 untreated Pinus pinaster (L* 67.3-76.1, a* 6.9-7.6, b* 16.3-24.1; sapwood yellowish). n 1.53: O9 cellulose cell-wall index (~1.53-1.56). roughness GUESS (sawn, unsanded)'), sure: 'sourced' },
  'pine varnished': { ...diffuse(labToBand(64, 10, 30), 1.50, 0.25, 'albedo under the coat: GUESS (pine darkens and yellows under a varnish; the shift from raw pine is a guess, not measured). Coat n 1.50: O10 polyurethane/alkyd varnish ~1.48-1.52. roughness GUESS (satin)', 'coated'), sure: 'guess' },
  'plywood': { ...diffuse(labToBand(74, 6, 22), 1.53, 0.7, 'face veneer of softwood ply: GUESS = pine (O8) a touch lighter (rotary-cut face is mostly sapwood); n O9; roughness GUESS'), sure: 'guess' },
  'hardboard': { ...diffuse(labToBand(42, 9, 20), 1.53, 0.55, 'tempered hardboard (pegboard), raw brown: GUESS colour (no measured CIELAB found); n O9 (it is wood fibre); roughness GUESS (smooth pressed face)'), sure: 'guess' },
  'steel': { ...metal(FE, 0.45, 'n + ik of IRON, O3 Johnson & Christy 1974 (polished, in vacuum). Workshop mild steel is iron with a thin oxide and scratches: F0 ~0.56 is the polished upper bound; roughness 0.45 GUESS (brushed / mill scale)'), sure: 'mixed' },
  'steel painted': { ...diffuse(labToBand(52, -1, 2), 1.50, 0.45, 'grey enamel on steel shelving: colour GUESS (a common mid-grey); paint binder n 1.50 (O10 class); roughness GUESS (semi-gloss)', 'coated'), sure: 'guess' },
  'glass': { ...clear(glassN, l => lerpTable(GLASS_K, l)[0], 0.0, 'clear soda-lime float glass: n from O7 Rubin 1985 Cauchy fit (1.522 / 1.525 / 1.531), k from Rubin\'s table -> absorb 4 pi k / lambda (the iron-green: red absorbs most, so the edge of a pane looks green). Straight-on reflection 4.3% per face (that is the window showing the room back at night)'), sure: 'sourced' },
  'printer paper': { ...diffuse(labToBand(94.2, 2.3, -8.1), 1.53, 0.95, 'albedo: O11 an 80 g/m2 copy paper datasheet, CIELAB on white backing L* 94.2, a* 2.3, b* -8.1 (the blue-white is optical brightener glowing under UV in daylight). Under LED/tungsten (little UV) the brightener barely glows: use \'printer paper lamplit\' for the room. n O9 cellulose. roughness GUESS (matte)'), sure: 'sourced' },
  'printer paper lamplit': { ...diffuse(labToBand(93.5, 0.5, -1.5), 1.53, 0.95, 'GUESS: O11 paper with the brightener\'s blue taken out (no UV in the room\'s lamps); lightness kept'), sure: 'guess' },

  // ---- the rest ----
  'brass': { ...metal(BRASS, 0.3, 'n + ik of 70/30 yellow brass, O5 Querry 1985 (via refractiveindex.info). roughness GUESS (handled, a little dull)'), sure: 'sourced' },
  'copper': { ...metal(CU, 0.3, 'n + ik of copper, O4 Johnson & Christy 1972. Fresh copper; real wire tarnishes darker (not modelled). roughness GUESS'), sure: 'sourced' },
  'water': { ...clear(l => lerpTable(WATER, l)[0], l => lerpTable(WATER, l)[1], 0.0, 'pure water, O6 Hale & Querry 1973: n 1.332 / 1.333 / 1.336; k -> absorb ~2.5e-4 / 4.5e-5 / 2.6e-5 per mm (a metre of water eats a fifth of the red: why deep water is blue; a 2 cm tank shows nothing). Muddy water: scatter from the silt, NOT here (GAP: use soil albedo mixed in)'), sure: 'sourced' },
  'ice': { ...clear(() => 1.31, () => 0, 0.05, 'ice n 1.31: O12 (well-known value for ice Ih at visible wavelengths, 1.309-1.311). Absorption taken as water\'s order (tiny at a cube\'s size): set 0. Real cubes are cloudy with trapped air (not modelled)'), sure: 'mixed' },
  'cotton': { ...diffuse(labToBand(90, 0, 4), 1.53, 1.0, 'bleached white cotton: colour GUESS (near-white, faintly warm); n of cellulose O9; a flag\'s dye would change albedo (dial it per flag)'), sure: 'guess' },
  'modelling clay': { ...diffuse(labToBand(52, -2, 14), 1.5, 0.6, 'army clay (oil-based plastilina, greyish olive-brown): colour GUESS from what such clay looks like, no measurement found; n 1.5 GUESS (wax/oil + mineral filler); roughness GUESS (thumbed)'), sure: 'guess' },
  'oobleck': { ...diffuse(labToBand(88, 0, 5), 1.333, 0.15, 'cornstarch in water (~55% starch by mass, oobleck.mjs classic): white because starch grains (n ~1.53, O13) in water (1.333) scatter strongly; lightness GUESS; its surface is wet, so the glint is water\'s (n 1.333) and glossy (roughness GUESS)'), sure: 'mixed' },
  'sand': { ...diffuse(labToBand(66, 4, 18), 1.54, 0.9, 'dry quartz sand: O2 Oke dry sand albedo ~0.35-0.45 (from memory of the table); colour picked as a CIELAB inside it (luminance ~0.35, GUESS hue); quartz n 1.54 (O12 well-known). Damp/wet: optics(\'sand\', { wet }) by the shelf rule'), sure: 'mixed' },
  'soil': { ...diffuse(labToBand(40, 6, 15), 1.5, 0.95, 'dry garden soil: O2 Oke dark soil albedo ~0.10-0.25 (from memory); CIELAB GUESS inside it; mud = optics(\'soil\', { wet: 1 })'), sure: 'mixed' },
  'paraffin wax': { ...diffuse(labToBand(88, 0, 7), 1.43, 0.35, 'candle / block wax: n 1.43 (O12 well-known, 1.43-1.44); milky because crystallites scatter: lightness GUESS; light goes in and spreads (subsurface) - a renderer may give it a little translucency (GUESS)'), sure: 'mixed' },
  'ash': { ...diffuse(labToBand(62, 0, 2), 1.5, 1.0, 'paper ash (pale grey mineral ash + leftover char): colour GUESS'), sure: 'guess' },
  'char': { ...diffuse([0.04, 0.04, 0.04], 1.95, 0.9, 'charred paper / wood: albedo ~0.04 (O14: carbon is black; soot/charcoal reflect a few per cent; the number is a GUESS inside that); n of carbon O14'), sure: 'mixed' },
  'soot': { ...diffuse([0.03, 0.03, 0.03], 1.95, 1.0, 'a soot deposit: O14 Bond & Bergstrom 2006 soot index m = 1.95 - 0.79i at 550 nm; a fluffy deposit reflects ~3% (GUESS inside "black")'), sure: 'mixed' },

  // keep(): no real pigment reflects 0 (body reflectance floor 0.02, GUESS) and ink can't beat its paper (cap 0.84 = lamplit paper).
  // RAL Classic CIELAB (O18, via Wikipedia's RAL table, which calls them approximations; the fan deck is binding). n ~1.49-1.54 (O19 memory).
  'plastic red': { ...diffuse(keep(labToBand(40.511, 59.32, 47.967)), 1.52, 0.35, 'colour: O18 RAL 3020 traffic red (L* 40.5 a* 59.3 b* 48.0); n O19 (moulded PP/ABS, memory); roughness GUESS (satin moulded). Clipped where outside the 3-band gamut'), sure: 'mixed' },
  'plastic blue': { ...diffuse(keep(labToBand(48.193, -13.907, -36.485)), 1.52, 0.35, 'colour: O18 RAL 5015 sky blue (48.2 / -13.9 / -36.5); n O19; roughness GUESS'), sure: 'mixed' },
  'plastic green': { ...diffuse(keep(labToBand(57.587, -35.153, 42.334)), 1.52, 0.35, 'colour: O18 RAL 6018 yellow green (57.6 / -35.2 / 42.3); n O19; roughness GUESS'), sure: 'mixed' },
  'plastic yellow': { ...diffuse(keep(labToBand(77.72, 11.334, 93.913)), 1.52, 0.35, 'colour: O18 RAL 1023 traffic yellow (77.7 / 11.3 / 93.9: clipped in blue, deeper than sRGB holds); n O19; roughness GUESS'), sure: 'mixed' },
  'plastic white': { ...diffuse(keep(labToBand(80.047, -1.207, 1.387)), 1.52, 0.3, 'colour: O18 RAL 7035 light grey, the usual off-white of a jug or case (80.0 / -1.2 / 1.4); n O19; roughness GUESS. A translucent HDPE jug also passes light: GAP, not modelled'), sure: 'mixed' },
  // ENAMEL (gloss paint on wood or metal; card-game-2 pass 2, Nov 27): the RAL paint colour standard (O18, the same rows as the plastics above:
  // RAL IS a paint standard), under a glossy alkyd coat (n 1.50, O10). Roughness 0.15 GUESS (gloss enamel). GENERIC.
  'enamel red': { ...diffuse(keep(labToBand(40.511, 59.32, 47.967)), 1.50, 0.15, 'gloss enamel, RAL 3020 traffic red (O18); coat n O10; roughness GUESS', 'coated'), sure: 'mixed' },
  'enamel blue': { ...diffuse(keep(labToBand(48.193, -13.907, -36.485)), 1.50, 0.15, 'gloss enamel, RAL 5015 sky blue (O18); coat n O10; roughness GUESS', 'coated'), sure: 'mixed' },
  'enamel yellow': { ...diffuse(keep(labToBand(77.72, 11.334, 93.913)), 1.50, 0.15, 'gloss enamel, RAL 1023 traffic yellow (O18, clipped in blue); coat n O10; roughness GUESS', 'coated'), sure: 'mixed' },
  'enamel green': { ...diffuse(keep(labToBand(57.587, -35.153, 42.334)), 1.50, 0.15, 'gloss enamel, RAL 6018 yellow green (O18); coat n O10; roughness GUESS', 'coated'), sure: 'mixed' },
  'cotton red': { ...diffuse(keep(labToBand(38, 42, 22)), 1.53, 1.0, 'a red shop rag: GUESS (no measured dyed-cotton colour found); duller and darker than RAL 3020 because the weave shadows itself (GUESS reasoning)'), sure: 'guess' },
  'cotton blue': { ...diffuse(keep(labToBand(36, -2, -28)), 1.53, 1.0, 'a blue shop rag: GUESS'), sure: 'guess' },
  'cardboard': { ...diffuse(keep(labToBand(60, 8, 27)), 1.53, 0.9, 'unbleached kraft corrugated: GUESS colour (no measured kraftliner CIELAB found; ISO 5631 is the method; kraftliner = virgin unbleached pulp, testliner = recycled, both brown); n O9 cellulose'), sure: 'guess' },
  'ink black': { ...diffuse(keep(labToBand(16, 0, 0)), 1.5, 0.5, 'printed solid black on a label: O20 ISO 12647-2:2004 solid K on paper type 1, L* 16 a* 0 b* 0 (memory: the standard is paywalled, not re-read)'), sure: 'mixed' },
  'ink cyan': { ...diffuse(keep(labToBand(55, -37, -50)), 1.5, 0.5, 'O20 solid C, 55 / -37 / -50 (memory)'), sure: 'mixed' },
  'ink magenta': { ...diffuse(keep(labToBand(48, 74, -3)), 1.5, 0.5, 'O20 solid M, 48 / 74 / -3 (memory)'), sure: 'mixed' },
  // BLUEPRINT PAPER (cyanotype; team The Lorentz Spiral, Nov 28 2026, for the Studio 56 hall's rolled-up blueprint): paper coated with ferric ammonium
  // citrate + potassium ferricyanide; where light reaches it the coat becomes Prussian blue (Herschel 1842, RECALLED). 'blueprint paper' = the
  // exposed blue ground; the unexposed lines are the paper itself ('printer paper lamplit'). Colour RECALLED, NOT measured (GAP logged:
  // a measured reflectance curve of a washed cyanotype / Prussian blue on paper).
  'blueprint paper': { ...diffuse(keep(labToBand(34, 2, -38)), 1.53, 0.9, 'cyanotype ground (Prussian blue in paper fibres): L* 34 a* 2 b* -38, RECALLED from memory of cyanotype prints (deep blue, a touch of red, dark); NOT a measured curve'), sure: 'guess' },
  'ink yellow': { ...diffuse(keep(labToBand(89, -5, 93)), 1.5, 0.5, 'O20 solid Y, 89 / -5 / 93 (memory)'), sure: 'mixed' },
  // CAUTION TAPE (team of one 'Work In Progress', Nov 28 2026: the yellow ground of barricade tape = a solid process yellow on
  // polyethylene film ('polyethylene film' in materials.mjs). The colour is the shelf's 'ink yellow' (O20 solid Y, memory: NOT a measured tape;
  // a GAP logged: a measured reflectance of yellow barricade tape). Its glint is the film's (n 1.51, RECALLED); the film is smoother than paper,
  // so a lower roughness (0.3: GUESS). The black print on it = 'ink black' (same entry as on labels).
  'caution yellow print': { ...diffuse(keep(labToBand(89, -5, 93)), 1.51, 0.3, 'ground: O20 solid Y 89 / -5 / 93 (the shelf\'s ink yellow, memory) on PE film; n 1.51 RECALLED (polyethylene); roughness GUESS (a glossy film)', 'coated'), sure: 'mixed' },
  // a printed label = 'printer paper lamplit' where blank + an ink entry where printed (the ink numbers are measured ON paper)
};

// Each entry ALSO carries `spectrum`: diffuse reflectance at the 8 wavelengths of stock/sky-numbers.mjs WL8 (420..700 nm, 40 nm apart), for the
// spectral renderer; `albedo` (3 bands) is read off that spectrum, so the two never disagree. Leaves carry `transmit` too (light through a blade).

export const WL8 = [420, 460, 500, 540, 580, 620, 660, 700];
const at8 = (s, nm) => lerpTable(WL8.map((l, i) => [l, s[i]]), nm)[0];
const spectral = (s, n, rough, source, sure, extra = {}) => ({ ...diffuse(WL.map(l => +at8(s, l).toFixed(4)), n, rough, source), spectrum: s, ...extra, sure });
Object.assign(OPTICS, {
  // granite: whole rock, and its grains (the grains are for close-ups: a seeded mosaic at modal %, SPECS-processes P1). Consistency check: the
  // grains averaged at their modal % (qtz .30, Kfs .35, pl .27, bt .08) give 0.36 at 580 nm vs the whole rock's 0.34 (6% apart; a real face shades its own grains). Said so: they were set to roughly agree.
  'granite': spectral([0.26, 0.29, 0.31, 0.33, 0.34, 0.35, 0.36, 0.37], 1.54, 0.7, 'fresh grey biotite granite, whole rock: M1 lab spectra of granites (USGS/ASTER libraries) sit ~0.25-0.40 across the visible, rising gently to the red (RECALLED range; the exact curve is a GUESS inside it). n: M2 quartz 1.544 / feldspar 1.52-1.56 (well known)', 'mixed'),
  'quartz grain': spectral([0.17, 0.17, 0.18, 0.18, 0.18, 0.18, 0.19, 0.19], 1.544, 0.4, 'quartz in a rock face: clear crystal, looks smoky grey because you see into the dark rock behind it: GUESS 0.18 flat; n M2', 'mixed'),
  'k-feldspar': spectral([0.36, 0.40, 0.43, 0.45, 0.48, 0.51, 0.53, 0.54], 1.52, 0.5, 'orthoclase/microcline, cream-pink (hematite dust inside it): GUESS curve, pink lean RECALLED (M1); n M2', 'guess'),
  'plagioclase': spectral([0.42, 0.45, 0.47, 0.48, 0.49, 0.49, 0.50, 0.50], 1.55, 0.5, 'plagioclase, chalky white: GUESS, flat-white shape RECALLED (M1); n M2', 'guess'),
  'biotite': spectral([0.05, 0.05, 0.05, 0.06, 0.06, 0.07, 0.07, 0.08], 1.62, 0.2, 'black mica, glossy cleavage flakes: dark ~0.05-0.08 RECALLED (M1); n ~1.60-1.65 (M2); roughness GUESS (flakes glint)', 'mixed'),
  'iron stain': spectral([0.05, 0.07, 0.12, 0.20, 0.30, 0.36, 0.40, 0.42], 2.2, 0.9, 'goethite/limonite, the weathering rind\'s colour (iron from biotite): the steep rise 480-600 nm is goethite\'s RECALLED shape (M3 USGS splib goethite); magnitudes GUESS. Use as a film MIXED over granite by the rind dial, never alone', 'mixed'),
  'lichen grey': spectral([0.30, 0.35, 0.38, 0.40, 0.42, 0.43, 0.44, 0.45], 1.5, 0.95, 'grey-white crustose lichen (coastal Ochrolechia/Lecanora/Pertusaria type): pale, a little warm: GUESS (M4: no measured spectrum found today)', 'guess'),
  'lichen orange': spectral([0.04, 0.05, 0.07, 0.16, 0.35, 0.45, 0.48, 0.50], 1.5, 0.9, 'orange Xanthoria/Caloplaca: the pigment parietin absorbs the blue-green (strong below ~500 nm, RECALLED M4b), so reflectance jumps between 520 and 600: shape recalled, values GUESS', 'mixed'),
  'cyano film': spectral([0.04, 0.04, 0.045, 0.05, 0.05, 0.055, 0.06, 0.06], 1.4, 0.6, 'the black rain streaks ("Tintenstriche"): cyanobacteria (Gloeocapsa etc.) in dark sheaths where water runs: near-black GUESS (M5 recalled: they are what makes the streaks black)', 'guess'),
  'algae film': spectral([0.04, 0.05, 0.07, 0.11, 0.08, 0.06, 0.05, 0.15], 1.4, 0.7, 'green algal film (bothy foot, damp joints): chlorophyll shape (blue + red absorbed, green bump, red edge from ~690) RECALLED (M6); values GUESS', 'mixed'),
  'grass leaf': spectral([0.04, 0.045, 0.06, 0.12, 0.10, 0.07, 0.05, 0.20], 1.45, 0.45, 'a live green blade, upper side: the textbook leaf spectrum (M6 PROSPECT/LOPEX-type: ~5% blue, ~12% green peak at 550, ~5% at the 670 chlorophyll dip, the red edge rising past 690) RECALLED; n 1.45 (M6 leaf cuticle wax ~1.4-1.5); roughness GUESS (waxy, a sheen)', 'mixed', { transmit: [0.01, 0.02, 0.04, 0.12, 0.09, 0.05, 0.03, 0.22] }),
  'dry grass': spectral([0.10, 0.14, 0.18, 0.24, 0.29, 0.33, 0.36, 0.38], 1.45, 0.6, 'senescent/dead grass, straw: chlorophyll gone, smooth rise to the red RECALLED shape (M6b); values GUESS', 'mixed', { transmit: [0.05, 0.08, 0.11, 0.15, 0.19, 0.22, 0.24, 0.26] }),
  'slate': spectral([0.10, 0.10, 0.10, 0.10, 0.10, 0.10, 0.10, 0.11], 1.55, 0.5, 'roofing slate, blue-grey-black, cleaved: ~0.10 GUESS (dark, near-neutral); n GUESS (silicate); roughness GUESS (cleaved, dull sheen)', 'guess'),
  'lime mortar': spectral([0.45, 0.50, 0.53, 0.55, 0.56, 0.57, 0.58, 0.58], 1.55, 0.95, 'lime + local sand, set (calcite binder): GUESS (paler than the sand, darker than limewash); n calcite ~1.49-1.66 (M7)', 'guess'),
  'limewash': spectral([0.80, 0.84, 0.86, 0.87, 0.87, 0.88, 0.88, 0.88], 1.57, 1.0, 'fresh limewash = fine calcite crystals (carbonated slaked lime): very white, faintly warm: calcite powder reflects ~0.85-0.95 (M7 RECALLED); a few coats over stone, value GUESS inside that. Weathered = thinner film over the stone: paint-numbers.mjs', 'mixed'),
  'weathered wood': spectral([0.20, 0.22, 0.24, 0.25, 0.26, 0.27, 0.28, 0.28], 1.53, 0.85, 'bare softwood after years of sun and rain: lignin broken by UV and washed out, cellulose left, grey from fungi/dirt (M8 Williams, Wood Handbook ch.16, RECALLED); silver-grey ~L* 55 GUESS', 'mixed'),
  'rust': spectral([0.04, 0.05, 0.06, 0.09, 0.15, 0.22, 0.26, 0.28], 2.3, 0.9, 'iron rust (lepidocrocite + goethite, orange-brown): the iron-oxide absorption edge RECALLED (M3); values GUESS. Rust run-off on stone = this mixed thin over the stone', 'mixed'),
});
// other names people will reach for (room.mjs, materials.mjs) -> the entry here
export const ALIAS = { 'sand dry': 'sand', 'dry sand': 'sand', 'paper': 'printer paper lamplit', 'mild steel': 'steel', 'army clay': 'modelling clay',
  'clay': 'modelling clay', 'rag': 'cotton red', 'kraft': 'cardboard', 'label': 'printer paper lamplit', 'rock': 'granite', 'lichen': 'lichen grey', 'grass': 'grass leaf', 'straw': 'dry grass', 'whitewash': 'limewash', 'mortar': 'lime mortar', 'grey wood': 'weathered wood', 'wax': 'paraffin wax', 'pegboard': 'hardboard', 'mud': 'soil', 'varnished pine': 'pine varnished' };
/** what a diffuse-only bake should bounce: albedo, or for a metal its F0 (a rough metal sends back about F0, all of it glossy: ESTIMATE) */
export const bounceAlbedo = (name, o) => { const m = optics(name, o); return m.albedo || m.F0; };
/** the dial: optics(name, { wet }) */
export function optics(name, { wet = 0 } = {}) {
  const o = OPTICS[name] || OPTICS[ALIAS[name]]; if (!o) throw new Error(`optics: no material '${name}' (have: ${Object.keys(OPTICS).join(', ')})`);
  if (!wet || !o.albedo) return o;
  const w = Math.max(0, Math.min(1, wet));
  return { ...o, albedo: o.albedo.map(A => +(A + (wetAlbedo(A) - A) * w).toFixed(4)), roughness: o.roughness * (1 - w) + 0.1 * w, wet: w };
}

// ---------- LAMPS ----------
// CIE LED-B3 (phosphor-converted white LED, CIE 015:2018 table 12.1, ~4100 K): the measured-white-LED spectrum the plan asked for (O15). 5 nm steps 420-680.
const LED_B3 = [1.20, 2.37, 4.24, 7.17, 12.11, 17.70, 18.87, 14.58, 9.90, 7.53, 6.02, 5.11, 5.17, 5.82, 6.77, 7.88, 8.94, 9.82, 10.52, 11.06, 11.51,
  11.93, 12.37, 12.83, 13.31, 13.79, 14.26, 14.68, 15.08, 15.42, 15.72, 15.97, 16.18, 16.37, 16.50, 16.55, 16.50, 16.32, 16.00, 15.54, 14.96,
  14.27, 13.48, 12.62, 11.71, 10.78, 9.85, 8.93, 8.04, 7.20, 6.42, 5.69, 5.02];
const ledB3 = nm => LED_B3[Math.round((nm - 420) / 5)];

const LED_B5 = [1.67, 3.30, 5.94, 9.92, 16.15, 25.15, 32.34, 31.18, 23.46, 16.39, 12.08, 9.08, 7.21, 6.48, 6.49, 7.05, 8.10, 9.45, 10.88, 12.22,
  13.38, 14.29, 14.98, 15.48, 15.81, 16.01, 16.10, 16.13, 16.10, 15.98, 15.77, 15.50, 15.15, 14.76, 14.31, 13.79, 13.22, 12.59, 11.91, 11.20,
  10.47, 9.73, 9.00, 8.27, 7.57, 6.90, 6.25, 5.65, 5.08, 4.55, 4.06, 3.61, 3.22];
const ledB5 = nm => LED_B5[Math.round((nm - 420) / 5)];
const bandMeans = f => BANDS.map(([a, b]) => { let s = 0, c = 0; for (let l = a; l <= b; l += 5) { s += f(l); c++; } return s / c; });
const norm = v => { const y = v.reduce((s, x, i) => s + x * Y3[i], 0); return v.map(x => +(x / y).toFixed(4)); };
/** a spectrum's 3-band colour, luminance 1 */
export const bandOf = f => norm(bandMeans(f));

export const LAMPS = {
  led4000: { band: bandOf(ledB3), lm: 4000, source: 'spectrum: O15 CIE LED-B3 (measured-type phosphor white, ~4100 K). Output: a 4-ft LED shop light ~4000 lm (PLAN; the common rating on such fixtures, GUESS which product)', sure: 'mixed' },
  led6500: { band: bandOf(ledB5), lm: 450, source: 'spectrum: O15 CIE LED-B5 (cool phosphor white). 450 lm = a 40 W-equivalent (stock/electric.mjs led(\'40W-eq\'))', sure: 'mixed' },
  tungsten2700: { band: bandOf(l => planck(l, 2700)), lm: 800, source: 'spectrum: Planck at 2700 K (a filament IS close to a blackbody; glow.mjs planck). 800 lm = a "60 W-equivalent" bulb (O16 US ENERGY STAR / FTC lumen equivalence). If the clamp lamp is a 2700 K LED bulb instead, its spectrum is NOT Planck: say which', sure: 'sourced' },
  flame: { band: null, lm: null, source: 'colour: Planck at the soot temperature (glow.mjs; flame soot glows ~1200-1400 C, GUESS which) x soot emissivity; power: fire.mjs heat release x radiant fraction 0.3. A candle is ~12-13 lm (O17: the old candela was about one candle\'s intensity, x 4 pi)', sure: 'mixed' },
};
/** lamp(name) ; lamp('flame', { T: C, soot: true }) */
export function lamp(name, { T = 1300, soot = true } = {}) {
  if (name === 'flame') { const TK = T + 273.15; return { ...LAMPS.flame, band: bandOf(l => planck(l, TK) * (soot ? (555 / l) ** 1.39 : 1)), T }; }
  const L = LAMPS[name]; if (!L) throw new Error(`lamp: no '${name}'`); return L;
}
