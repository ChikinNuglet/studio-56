
// Data + the small closed-form laws only. The scattering integral (sky colour, aerial perspective) lives in stock/sky.mjs (Clyde).
// ONE DIAL per law: air pressure, aerosol optical depth, ozone column, sun elevation. Every number: source tag S# (the studio research notes (not shipped)).
//   import { WL8, SUN_TOA, tauRayleigh, betaRayleigh, AEROSOL, tauAerosol, OZONE_XS, tauOzone, airmass, ozoneAirmass, sunAtGround, CMF, xyzToLinearSRGB } from './sky-numbers.mjs';

/** the 8 wavelengths the spectral renderer carries (nm). 40 nm apart: coarse, but white comes out right (S7 check: the top-of-air sun lands at xy 0.324, 0.331) */
export const WL8 = [420, 460, 500, 540, 580, 620, 660, 700];

/** S1 extraterrestrial sun, W m^-2 nm^-1: ASTM G-173 ETR column, mean over [nm, nm+10] (as tabulated in S1b Bruneton 2017's demo, checked Nov 25) */
export const SUN_TOA = { 420: 1.6887, 460: 2.02042, 500: 1.91686, 540: 1.85149, 580: 1.8147, 620: 1.68194, 660: 1.55622, 700: 1.41018 };
/** S1c the sun's angular diameter, degrees (0.53: so a shadow edge's blur = 0.0093 x the distance from caster to shadow) */
export const SUN_DIAMETER_DEG = 0.533;

/** S2 Bucholtz 1995 (Appl. Opt. 34, 2765), Rayleigh optical depth of the whole US-Standard-1962 column at sea level (1013.25 hPa), lambda in nm.
 * Includes the King (depolarisation) factor. Scale it by pressure: tau x p / 1013.25. */
export function tauRayleigh(nm, p_hPa = 1013.25) {
  const x = nm / 1000;
  const [A, B, C, D] = x <= 0.5 ? [6.50362e-3, 3.55212, 1.35579, 0.11563] : [8.64627e-3, 3.99668, 1.10298e-3, 2.71393e-2];
  return A * x ** -(B + C * x + D / x) * p_hPa / 1013.25;
}
/** S3 Rayleigh scale height, m (8 km: the standard exponential-atmosphere stand-in; real air at 14 C gives RT/Mg = 8.4 km) */
export const H_RAYLEIGH = 8000;
/** scattering coefficient at height z (m^-1): the column spread over an exponential profile, so its integral IS Bucholtz's tau */
export const betaRayleigh = (nm, z = 0, p_hPa = 1013.25) => tauRayleigh(nm, p_hPa) / H_RAYLEIGH * Math.exp(-z / H_RAYLEIGH);
/** S2b Rayleigh phase with depolarisation (rho_n 0.0279, Young 1980/Bucholtz): p(cos) per steradian */
export function phaseRayleigh(cos, rho = 0.0279) {
  const g = rho / (2 - rho);
  return 3 / (16 * Math.PI * (1 + 2 * g)) * ((1 + 3 * g) + (1 - g) * cos * cos);
}

/** S4 coastal maritime aerosol. tau500 0.10: between S4 Smirnov 2002's clean Pacific mean 0.07 and its Atlantic 0.14, and S4b the Maritime Aerosol
 * Network global-ocean mean 0.11 (Smirnov 2009). alpha 0.6 = S4b's mean Angstrom exponent (S4 gives 0.3-0.7 for clean sites). A coast is not open
 * ocean: 0.10 is a CHOICE inside the measured range (said so). g, omega, H: S5 OPAC maritime clean (Hess, Koepke & Schult 1998) RECALLED, not re-checked. */
export const AEROSOL = { tau500: 0.10, alpha: 0.6, g: 0.75, omega: 0.99, H: 1000,
  sure: { tau500: 'sourced range, value chosen', alpha: 'sourced', g: 'recalled', omega: 'recalled', H: 'recalled' } };
export const tauAerosol = (nm, a = AEROSOL) => a.tau500 * (nm / 500) ** -a.alpha;          // Angstrom's law
export const betaAerosol = (nm, z = 0, a = AEROSOL) => tauAerosol(nm, a) / a.H * Math.exp(-z / a.H); // EXTINCTION; scattering = omega x this
/** Henyey-Greenstein phase per steradian (aerosol forward peak) */
export const phaseHG = (cos, g = AEROSOL.g) => (1 - g * g) / (4 * Math.PI * (1 + g * g - 2 * g * cos) ** 1.5);

/** S6 ozone absorption cross-section, m^2 per molecule: Serdyuchenko/Gorshelev 2014 (IUP Bremen) at 233 K, mean over [nm, nm+10] (as tabulated in S1b).
 * The Chappuis band: it eats the orange-yellow (peak ~600 nm) and is why a low sun is not pure orange and the twilight sky stays blue. */
export const OZONE_XS = { 420: 5.52e-27, 460: 3.669e-26, 500: 1.48e-25, 540: 3.091e-25, 580: 4.398e-25, 620: 3.74e-25, 660: 1.852e-25, 700: 7.455e-26 };
export const DOBSON = 2.687e20;                 // molecules m^-2 per Dobson unit (S6b, definition)
export const OZONE_DU = 300;                    // S6c a mid-latitude autumn column, ~300 DU (climatology range ~270-350: value chosen inside it)
export const tauOzone = (nm, DU = OZONE_DU) => OZONE_XS[nm] * DU * DOBSON;
/** ozone sits in a layer ~10-40 km (peak ~22 km): Bruneton's tent profile (S1b) = 0 below 10 km, rising to a peak at 25 km, 0 at 40 km */
export const ozoneProfile = z => (z < 10000 || z > 40000) ? 0 : (z < 25000 ? (z - 10000) / 15000 : (40000 - z) / 15000);
export const OZONE_PEAK_DENSITY = DU => DU * DOBSON / 15000;   // m^-3 at 25 km, so the tent's integral is the column

/** S7 Kasten & Young 1989 relative airmass (elevation in degrees; works to the horizon). 10 deg -> 5.586 */
export const airmass = elevDeg => { const z = 90 - elevDeg; return 1 / (Math.cos(z * Math.PI / 180) + 0.50572 * (96.07995 - z) ** -1.6364); };
/** ozone's own airmass: a thin shell at h km above a 6371 km Earth (geometry, no fit). 10 deg, 22 km -> 5.21 */
export const ozoneAirmass = (elevDeg, hKm = 22) => 1 / Math.sqrt(1 - (Math.cos(elevDeg * Math.PI / 180) / (1 + hKm / 6371)) ** 2);

/** the direct sun reaching the ground: SUN_TOA x Beer-Lambert through the slant path (W m^-2 nm^-1, normal to the beam) */
export function sunAtGround(elevDeg, { p_hPa = 1001, aerosol = AEROSOL, DU = OZONE_DU } = {}) {
  const m = airmass(elevDeg), mo = ozoneAirmass(elevDeg);
  const out = {}; for (const l of WL8) out[l] = SUN_TOA[l] * Math.exp(-m * (tauRayleigh(l, p_hPa) + tauAerosol(l, aerosol)) - mo * tauOzone(l, DU));
  return out;
}

/** S8 CIE 1931 2-degree colour matching functions at WL8 (x-bar, y-bar, z-bar), from the CIE table (values well known, checked against memory twice) */
export const CMF = { 420: [0.13438, 0.0040, 0.64560], 460: [0.29080, 0.0600, 1.66920], 500: [0.00490, 0.3230, 0.27200], 540: [0.29040, 0.9540, 0.02030],
  580: [0.91630, 0.8700, 0.00165], 620: [0.85445, 0.3810, 0.00019], 660: [0.16490, 0.0610, 0.00001], 700: [0.01136, 0.0041, 0.0] };
/** S9 IEC 61966-2-1 sRGB: XYZ (D65) -> linear sRGB */
export const xyzToLinearSRGB = ([X, Y, Z]) => [3.2406 * X - 1.5372 * Y - 0.4986 * Z, -0.9689 * X + 1.8758 * Y + 0.0415 * Z, 0.0557 * X - 0.2040 * Y + 1.0570 * Z];
/** a spectrum {nm: value} -> XYZ by the 8-sample sum (x 40 nm) */
export const spectrumToXYZ = s => WL8.reduce((a, l) => a.map((v, i) => v + s[l] * CMF[l][i] * 40), [0, 0, 0]);
/** S10 the eye adapts: white-balance by dividing by the XYZ of the light you call white (the sky+sun on a white card, NOT a fitted number) */

/** what to expect (computed Nov 25 from the numbers above; Grak's sphere check): */
export const EXPECT = {
  sunTransmission10deg: { 420: 0.105, 460: 0.179, 500: 0.244, 540: 0.289, 580: 0.324, 620: 0.376, 660: 0.447, 700: 0.502 },
  sunXY_TOA: [0.3244, 0.3312], sunXY_10deg: [0.3888, 0.3870],          // ~3800 K-looking beam at 10 deg: the warmth is the blue scattered out
  luminanceKept10deg: 0.307,                                          // the beam keeps ~31% of its luminance through 5.6 airmasses
  visibilityKm: 36.8,                                                 // Koschmieder 3.912 / surface extinction at 550 nm (matches STUDIO-CHECK's assumed 30-40 km)
};

/** the same numbers in the shape stock/sky.mjs's atmosphere({ num }) takes (Clyde's NUM): atmosphere({ sunElev: 10, num: SKY_NUM }) */
export const SKY_NUM = {
  sunTOA: WL8.map(l => SUN_TOA[l]),                               // S1 sourced
  HR: H_RAYLEIGH, HA: AEROSOL.H,                                  // S3, S5 (aerosol 1.0 km, OPAC; recalled)
  aerTau550: +tauAerosol(550).toFixed(4), angstrom: AEROSOL.alpha, // 0.0944 at 550 = 0.10 at 500 by Angstrom 0.6 (S4/S4b)
  aerOmega: AEROSOL.omega, aerG: AEROSOL.g,                       // S5 recalled
  o3DU: OZONE_DU, o3Sigma: WL8.map(l => OZONE_XS[l] * 1e4),        // S6 sourced, converted m^2 -> cm^2
};
