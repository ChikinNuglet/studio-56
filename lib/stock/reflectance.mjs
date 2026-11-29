// reflectance.mjs: REFLECTANCE CURVES AT 36 WAVELENGTHS, EACH WITH ITS LABEL (team Thirty-Six Lanes, Nov 27 2026; home: full-spectrum; GENERIC).

// The curves the 8-wavelength shelf (optics.mjs WL8, 40 nm apart) could not hold: a green leaf's chlorophyll trough at ~675 nm and its red edge
// from ~690 nm fall BETWEEN the 8 samples. Every curve says SOURCED (which table, which sample), RECALLED (from memory, shape only) or GUESS.
// Nothing here was fitted to a photo or to the look.
//
//   import { refl, CURVES, peatFromMunsell } from './reflectance.mjs';
//   refl('grass leaf') -> Float64Array(36) on spectral.mjs WLS (380..730 nm, 10 nm bins). CURVES[name] = { rows | R, label, source }
//
// WHAT WAS LOOKED FOR AND NOT READ (GAPs, logged): measured visible spectra of granite, crustose lichens, grass and peat sit in the USGS
// spectral library splib07 (ASCII only inside a zip: a download), the ECOSTRESS library (plot + file download per spectrum), SPECCHIO (the
// Kuusinen 2020 boreal lichens; a download), and papers behind paywalls (Satterwhite et al. 1985 RSE 18:105 lichens on granite; Bechtel et al.
// 2002 RSE 82:389; Grandmaison & Laflamme 1986 peat at 650 nm). The Buffalo lab's Greenland crust-on-gneiss spectra are plots only (JPG).

// grass is the RECALLED textbook leaf, anchored on the shelf's own 8 points; granite and lichens stay the shelf's 8-point curves, resampled.
import { WLS, NW, spectrumToXYZ, lampSpectrum, toLab } from './spectral.mjs';

const lerpRows = (rows, l) => { if (l <= rows[0][0]) return rows[0][1]; for (let i = 0; i < rows.length - 1; i++) if (l <= rows[i + 1][0]) {
  const t = (l - rows[i][0]) / (rows[i + 1][0] - rows[i][0]); return rows[i][1] + t * (rows[i + 1][1] - rows[i][1]); } return rows[rows.length - 1][1]; };
const onBins = rows => Float64Array.from(WLS, l => lerpRows(rows, l));

/** Munsell value -> luminous reflectance Y (0..1): ASTM D1535 quintic (RECALLED; the same one spectral.mjs munsellValue inverts). */
export const munsellY = V => (1.1914 * V - 0.22533 * V * V + 0.23352 * V ** 3 - 0.020484 * V ** 4 + 0.00081939 * V ** 5) / 100;
/**
 * A dark organic soil's curve from its Munsell colour: shape R(l) = a (l / 560)^p (a smooth rise to the red: humified organic matter, RECALLED
 * shape, no trough or peak in the visible), with a and p solved so that under D65 its L* = the Munsell value's (ASTM D1535) and its C* = the
 * chroma x CPS. CPS = C*ab per Munsell chroma step at low value: ~4 (RECALLED approximation of the renotation; illuminant C there, D65 here: said).
 * Returns { R, lab, a, p }. The hue then falls where the shape puts it (reported, not set).
 */
export function peatFromMunsell(V, chroma, CPS = 4) {
  const Lt = 116 * Math.cbrt(munsellY(V)) - 16, Ct = chroma * CPS; let best = null;
  for (let p = 0; p <= 8; p += 0.01) { const shape = Float64Array.from(WLS, l => (l / 560) ** p); let lo = 1e-4, hi = 1;
    for (let k = 0; k < 40; k++) { const m = (lo + hi) / 2; if (toLab(shape.map(v => v * m)).L < Lt) lo = m; else hi = m; }
    const R = shape.map(v => v * lo), lab = toLab(R), e = Math.abs(lab.C - Ct); if (!best || e < best.e) best = { e, R, lab, a: lo, p }; }
  return best;
}

export const CURVES = {
  // ---- GRASS (live blade, upper side) ----
  'grass leaf': { label: 'RECALLED', rows: [[380, 0.045], [400, 0.043], [420, 0.04], [440, 0.042], [460, 0.045], [480, 0.048], [500, 0.06], [520, 0.09],
      [540, 0.12], [550, 0.125], [560, 0.12], [570, 0.11], [580, 0.10], [600, 0.085], [620, 0.07], [640, 0.06], [660, 0.05], [670, 0.045], [680, 0.045],
      [690, 0.09], [700, 0.20], [710, 0.30], [720, 0.38], [730, 0.43]],
    source: "the textbook green-leaf curve (LOPEX/PROSPECT-type: chlorophyll a+b absorb the blue and the red, a green bump at ~550 nm, the deepest red trough at 670-680 nm, the red edge rising steeply from ~690 nm): SHAPE RECALLED. Its values at the shelf's 8 points (420..700) are the shelf's own (optics.mjs 'grass leaf', M6), kept; only the bins between them are new. SOURCED numbers: GAP (USGS splib07 Lawn_Grass_GDS91 exists, ASCII only in a zip)" },
  'grass leaf transmit': { label: 'RECALLED', rows: [[380, 0.005], [400, 0.006], [420, 0.01], [460, 0.02], [500, 0.04], [520, 0.09], [540, 0.12], [550, 0.125],
      [560, 0.12], [580, 0.09], [600, 0.07], [620, 0.05], [640, 0.04], [660, 0.03], [670, 0.025], [680, 0.03], [690, 0.08], [700, 0.22], [710, 0.32], [720, 0.40], [730, 0.45]],
    source: 'light through a blade: same chlorophyll shape as the reflectance (RECALLED); the shelf transmit values kept at its 8 points' },
  'dry grass': { label: 'RECALLED', rows: [[380, 0.07], [400, 0.08], [420, 0.10], [460, 0.14], [500, 0.18], [540, 0.24], [580, 0.29], [620, 0.33], [660, 0.36], [700, 0.38], [730, 0.40]],
    source: 'senescent grass, straw: no chlorophyll, a smooth rise to the red (shelf dry grass M6b, its 8 points kept; 380-400 and 730 extended on the same slope: RECALLED shape)' },
  'dry grass transmit': { label: 'RECALLED', rows: [[380, 0.03], [400, 0.04], [420, 0.05], [460, 0.08], [500, 0.11], [540, 0.15], [580, 0.19], [620, 0.22], [660, 0.24], [700, 0.26], [730, 0.27]],
    source: 'shelf dry grass transmit, its 8 points kept, ends extended on its slope (RECALLED shape)' },
  // ---- PEAT (the moor's soil) ----
  // SOURCED COLOURS: USDA NRCS Official Soil Series Descriptions (read Nov 27 2026, public pages):
  //   CARLISLE (Euic, mesic Typic Haplosaprists; Rev. 04/2025): Oa1 0-20 cm "black (10YR 2/1) broken face and rubbed muck (sapric material)", moist.
  //   GREENWOOD (Dysic, frigid Typic Haplohemists; Rev. 11/2004): Oi 0-6 in "brown (7.5YR 4/4) peat (fibric material)", moist, sphagnum.
  // The moor's soil under grazed turf = humified (sapric) peat, the surface horizon you see where the turf breaks: CARLISLE Oa1. The fibric
  // sphagnum peat is on the shelf too, for a bog. Both are MOIST colours: so the moor's old 'soil at wetness 0.3' is replaced, not re-wetted.
  'peat': { label: 'SOURCED colour + RECALLED shape', munsell: [2, 1], source: 'USDA OSD CARLISLE Oa1, 10YR 2/1 moist (sapric peat/muck); carried onto peatFromMunsell (ASTM D1535 value RECALLED; C* 4 per chroma step RECALLED; shape RECALLED)' },
  'peat fibric': { label: 'SOURCED colour + RECALLED shape', munsell: [4, 4], source: 'USDA OSD GREENWOOD Oi, 7.5YR 4/4 moist (fibric sphagnum peat); peatFromMunsell as above' },
  // ---- ENAMEL over copper (magnet wire) ----
  'enamel red film T25': { label: 'THEORY', rows: [[380, 0.06], [400, 0.06], [450, 0.03], [500, 0.01], [550, 0.02], [580, 0.10], [600, 0.40], [620, 0.70], [650, 0.85], [700, 0.88], [730, 0.88]],
    source: 'transmission of a 25 um free film of red-dyed wire enamel: GUESS shape (a red dye passes > 600 nm, absorbs the rest), the numbers team Oxbow used (rust-and-colour coil-scene.mjs T25.red). No measured magnet-wire enamel curve found: THEORY. Absorption alpha = -ln(T / 0.89) / 25 per um (0.89 = its two faces). Film n 1.65, 32 um (IEC 60317 grade 2 build, RECALLED order)' },
};
for (const [k, c] of Object.entries(CURVES)) if (c.munsell) { const f = peatFromMunsell(...c.munsell); c.R = f.R; c.fit = { L: +f.lab.L.toFixed(2), C: +f.lab.C.toFixed(2), h: +f.lab.h.toFixed(1), a: +f.a.toFixed(5), p: +f.p.toFixed(2) }; }

/** a named curve on the 36 bins */
export function refl(name) { const c = CURVES[name]; if (!c) throw new Error('reflectance: no ' + name); return c.R ? Float64Array.from(c.R) : onBins(c.rows); }
/** red enamel's absorption per um on the 36 bins (THEORY) */
export const enamelAlpha = (name = 'enamel red film T25') => refl(name).map(t => -Math.log(Math.max(1e-3, Math.min(0.89, t)) / 0.89) / 25);
