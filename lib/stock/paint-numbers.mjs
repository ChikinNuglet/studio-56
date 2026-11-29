
// home: photoreal-landscape; GENERIC). The numbers stock/paint.mjs (mix -> brush -> dry -> weather) reads. Sources P4.# in
// the studio research notes (not shipped) section 4. Status per number: sourced / recalled / guess. Not tuned to any photo.
// ONE DIAL: the recipe name. PAINT.recipes['red oxide oil'] -> { pigment, pvc, binder, coat, dry, weather }.
//   import { WL8, PIGMENTS, BINDERS, RECIPES, mixKS, Rinf, Rfilm, orchardTau } from './paint-numbers.mjs';
// Colour is never picked: it is Kubelka-Munk of the film (K absorption, S scattering, per um of dry film, per wavelength) over whatever is under it.

export const WL8 = [420, 460, 500, 540, 580, 620, 660, 700];
const KS_from_R = R => (1 - R) ** 2 / (2 * R);           // Kubelka-Munk: K/S of an opaque layer from its reflectance R-infinity

// PIGMENTS at their reference PVC in linseed oil: S per um of dry film (scattering), K/S from the masstone reflectance.
// The masstone CURVES are the pigments' recalled shapes; the S magnitudes are GUESSES from hiding (a white coat ~50 um hides a black ground
// to ~98%: S x X ~ 12 -> S ~ 0.25 /um), said plainly. Hematite scatters more than rutile per volume in red (n ~3.0 vs 2.7, small grains): GUESS.
export const PIGMENTS = {
  'titanium white': { refPVC: 0.18, n: 2.7, // rutile TiO2 (P4.1 n 2.6-2.9, recalled). Absorbs below ~410 nm: a warm cast at 420
    S: [0.33, 0.30, 0.28, 0.26, 0.24, 0.23, 0.21, 0.20],
    KS: [0.06, 0.010, 0.003, 0.002, 0.002, 0.002, 0.002, 0.002], sure: 'n recalled; absorption edge recalled; S, K/S magnitudes GUESS' },
  'red iron oxide': { refPVC: 0.15, n: 3.0, // synthetic hematite Fe2O3 (P4.2): absorbs everything below ~580 nm, the red edge 580-620
    S: [0.30, 0.30, 0.31, 0.32, 0.34, 0.36, 0.37, 0.38],
    KS: [0.05, 0.05, 0.05, 0.055, 0.09, 0.22, 0.30, 0.33].map(KS_from_R), sure: 'masstone shape recalled (hematite edge); values GUESS' },
  'carbon black': { refPVC: 0.08, n: 1.8, // lamp/bone black (soot): absorbs flat across the visible (no edge); a tiny loading hides any ground. ADDED Nov 26
    // (The Clay Render, round 5: the bothy's cast-iron gutter + downpipe). Masstone R ~0.03-0.04 flat (recalled: black paints read 0.03-0.05); S GUESS.
    S: [0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05],
    KS: [0.035, 0.034, 0.034, 0.034, 0.035, 0.035, 0.036, 0.037].map(KS_from_R), sure: 'flat masstone recalled; values GUESS' },
  'lime': { refPVC: 1.0, n: 1.6, // limewash: after carbonation the whole film IS calcite crystals in air (no binder left): high PVC by nature
    S: [0.12, 0.11, 0.11, 0.10, 0.10, 0.10, 0.09, 0.09],
    KS: [0.80, 0.84, 0.86, 0.87, 0.87, 0.88, 0.88, 0.88].map(KS_from_R), sure: 'R-inf from calcite whiteness (recalled ~0.85-0.95); S GUESS' },
};
// BINDERS: what holds the pigment. n, how it yellows, how it dries.
export const BINDERS = {
  'linseed oil': { n: 1.48, // P4.3 cured linseed film ~1.48 (recalled)
    yellowKS: [0.020, 0.008, 0.003, 0.001, 0, 0, 0, 0], // K/S added per um of oil after ageing (linseed yellows, worst out of the light): GUESS
    touchDryDays: [1, 3], cureDays: [14, 60], volumeSolids: 0.85, sure: 'dry times recalled (P4.4, cold/damp = slower), solids GUESS (raw-oil paints carry little solvent)' },
  'water (limewash)': { n: 1.0, carbonationDays: [7, 60], volumeSolids: 0.25, sure: 'sets by CO2 from the air: Ca(OH)2 + CO2 -> CaCO3 (chemistry); weeks (recalled); solids GUESS (thin as milk)' },
};
// RECIPES: the scene's three. Coats are DRY film thickness per coat.
export const RECIPES = {
  'red oxide oil': { pigment: 'red iron oxide', pvc: 0.30, binder: 'linseed oil', coatUm: [25, 40], coats: 4, // the door (4 coats over ~100 years)
    brush: { ridgeWavelengthMm: [1, 2], ridgeAmpUm: [5, 15] }, sure: 'PVC: oil house paints ~25-40%, under CPVC ~50% (P4.5 recalled); coat thickness recalled (P4.6); brush ridges recalled range' },
  'white oil': { pigment: 'titanium white', pvc: 0.20, binder: 'linseed oil', coatUm: [25, 40], coats: 3, // the window frame
    brush: { ridgeWavelengthMm: [1, 2], ridgeAmpUm: [5, 15] }, sure: 'as above' },
  'black oil': { pigment: 'carbon black', pvc: 0.10, binder: 'linseed oil', coatUm: [25, 40], coats: 3, // cast-iron rainwater goods (gutters, downpipes): ADDED Nov 26
    brush: { ridgeWavelengthMm: [1, 2], ridgeAmpUm: [5, 15] }, sure: 'black oil paint on iron: low PVC (carbon black hides at a few %), coats as the oils above (recalled); PVC GUESS' },
  'limewash': { pigment: 'lime', pvc: 1.0, binder: 'water (limewash)', coatUm: [10, 30], coats: 5, // the front wall, renewed every few years
    brush: { ridgeWavelengthMm: [2, 5], ridgeAmpUm: [2, 5] }, renewYears: [1, 5], sure: 'thin coats, many of them, renewed every 1-5 years (P4.7 recalled practice); thickness GUESS' },
};
// WEATHER: how the film dies. Rates per year on the worst (sun + rain) face; scale by the face's own UV dose and wet time.
export const WEATHER = {
  chalkUmPerYear: [2, 10],        // binder eroded by UV, pigment left loose on top (P4.8 recalled range for exterior oil/alkyd; sun face high end)
  chalkLightens: 'the loose pigment scatters in air (no binder round it): S up, film matte (roughness -> 1). Model it as a top layer with S x 1.5: GUESS',
  crackStrainPct: [1, 3],          // aged linseed film breaks at ~1-3% strain (P4.9 recalled: old oil films are brittle); wood swells more than that across the grain
  crackAlong: 'the GRAIN: wood swells ~10x more across the grain than along it (P5), so the film is stretched across the grain and splits ALONG it',
  flakeNeeds: 'a crack + long wet time behind it (water gets under, the wood swells, adhesion goes): where the flow map is wettest',
  limewashErodeUmPerYear: [5, 20], // washes off where rain runs (P4.7: why it is renewed every few years): GUESS range from that renewal interval
};

/** Duncan's mixing rule: K and S add by volume fraction. Film = pigment at PVC + binder (binder's yellowing K, no S). Returns {K:[], S:[]} per um */
export function mixKS(recipeName, { agedYears = 0 } = {}) {
  const R = RECIPES[recipeName], P = PIGMENTS[R.pigment], B = BINDERS[R.binder], f = R.pvc / P.refPVC;
  const S = P.S.map(s => s * f), K = P.KS.map((ks, i) => ks * P.S[i] * f + (B.yellowKS ? B.yellowKS[i] * (1 - R.pvc) * Math.min(1, agedYears / 10) * P.S[i] : 0));
  return { K, S };
}
/** reflectance of an infinitely thick layer */
export const Rinf = (K, S) => { const a = 1 + K / S; return a - Math.sqrt(a * a - 1); };
/** Kubelka-Munk film of thickness X um over a ground of reflectance Rg (one wavelength) */
export function Rfilm(K, S, X, Rg) {
  if (X <= 0) return Rg; const a = 1 + K / S, b = Math.sqrt(a * a - 1), c = 1 / Math.tanh(b * S * X);
  return (1 - Rg * (a - b * c)) / (a - Rg + b * c);
}
/** Orchard 1962 levelling: a brush ridge of wavelength lam decays as exp(-t/tau), tau = 3 eta lam^4 / (16 pi^4 sigma h^3). SI units. */
export const orchardTau = ({ eta, lam, sigma = 0.03, h }) => 3 * eta * lam ** 4 / (16 * Math.PI ** 4 * sigma * h ** 3);
// Orchard numbers (P4.10): sigma ~0.03 N/m (oil paint surface tension, recalled), wet film h 40-80 um, brush ridge 1-2 mm, low-shear viscosity of a
// thixotropic oil paint 2-50 Pa s and RISING as it skins (recalled range). E.g. eta 10, lam 1.5 mm, h 60 um -> tau ~ 30 s: most marks level, but the
// paint thickens within minutes, so the long-wavelength marks (lam^4!) stay. That is why brush marks survive: no dial, the fourth power.
