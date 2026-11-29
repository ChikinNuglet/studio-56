// spectral.mjs: LIGHT AS A SPECTRUM, COLOUR ONLY AT THE CAMERA (team Oxbow, Nov 27 2026; home: rust-and-colour; GENERIC, reuse anywhere).

// (each sample stands for its 10 nm bin). Every material answers per wavelength: metals by exact Fresnel from measured n + ik, paints and
// powders by their reflectance curves (Kubelka-Munk where layered), clear films by Beer absorption. NOTHING here is an RGB colour.
// Only the camera (camera(), at the very end) turns a spectrum into XYZ with the CIE 1931 curves, then sRGB, then a named tone curve.
//
//   import { WLS, NW, lampSpectrum, NK, nkAt, fresnelConductor, fresnelDielectric, curve, KM, spectrumToXYZ, xyzToLinearSRGB, srgbGamma,
//            aces, camera, toLab } from './spectral.mjs';
//   lampSpectrum('led4000' | 'led6500' | 'tungsten2700' | 'D65', lm) -> Float64Array(NW) of spectral power in W/nm-bin, scaled so 683 x sum(ybar x P) = lm
//   fresnelConductor(n, k, cos, nOutside = 1) -> unpolarised reflectance (exact, Born & Wolf)
//   curve(rows) -> Float64Array(NW) from [[nm, value], ...] (linear in nm, held flat past the ends, said where used)
//   spectrumToXYZ(S) -> [X, Y, Z] with the CIE 1931 2-degree curves integrated over each 10 nm bin
//
// SOURCES (status per item):
//   CIE 1931 2-degree x/y/z-bar: Wyman, Sloan & Shirley 2013 multi-lobe fit (the same one glow.mjs uses; RECALLED, checked in
//     control/spectral-test.mjs against sky-numbers.mjs CMF at 8 wavelengths and against the D65 white point).
//   D65: CIE standard illuminant D65 at 10 nm (RECALLED table; checked: its white point through the CMF lands on x 0.3127, y 0.3290).
//   LED-B3 / LED-B5: CIE 015:2018 table, COPIED from optics.mjs (O15) so this file can read the whole curve (optics.mjs keeps it private).
//     Outside the table's 420-680 nm: tapered linearly to 0 at 400 nm and 760 nm (GUESS: a phosphor white has little light there).
//   Tungsten 2700 K: Planck (glow.mjs).
//   Iron n + ik: Johnson & Christy 1974 (read from elements.mjs Fe, was optics.mjs O3). Copper n + ik: Johnson & Christy 1972 (elements.mjs Cu) plus the
//     704.5 nm row (n 0.21, k 4.205: RECALLED from the same table). Both held flat outside their rows (413-659 / 413-704 nm): said.
//   sRGB / XYZ matrix: IEC 61966-2-1 (sky-numbers.mjs xyzToLinearSRGB). ACES fit: three.js ACESFilmicToneMapping (Hill's fit), RECALLED,

import { planck } from './glow.mjs';
import { element } from './elements.mjs';

export const WLS = Array.from({ length: 36 }, (_, i) => 380 + 10 * i);   // bin centres 380..730 nm
export const NW = WLS.length, DL = 10;

// ---------- the eye's curves (CIE 1931 2 deg, Wyman-Sloan-Shirley 2013 fit) ----------
const lobe = (l, m, a, b) => Math.exp(-0.5 * ((l - m) / (l < m ? a : b)) ** 2);
export const cmf = l => [1.056 * lobe(l, 599.8, 37.9, 31.0) + 0.362 * lobe(l, 442.0, 16.0, 26.7) - 0.065 * lobe(l, 501.1, 20.4, 26.2),
  0.821 * lobe(l, 568.8, 46.9, 40.5) + 0.286 * lobe(l, 530.9, 16.3, 31.1), 1.217 * lobe(l, 437.0, 11.8, 36.0) + 0.681 * lobe(l, 459.0, 26.0, 13.8)];
/** per-bin CMF: the curve averaged over each 10 nm bin at 1 nm (so a bin's weight is mean x 10 nm) */
export const CMFB = WLS.map(c => { const s = [0, 0, 0]; for (let l = c - 4.5; l <= c + 4.5; l += 1) cmf(l).forEach((v, i) => s[i] += v / 10); return s; });
/** X, Y, Z of a spectral power (or radiance) array: sum over bins of S x cmf x 10 nm. (No 683 here: relative units, the camera scales.) */
export const spectrumToXYZ = S => { let X = 0, Y = 0, Z = 0; for (let i = 0; i < NW; i++) { X += S[i] * CMFB[i][0]; Y += S[i] * CMFB[i][1]; Z += S[i] * CMFB[i][2]; } return [X * DL, Y * DL, Z * DL]; };
export const xyzToLinearSRGB = ([X, Y, Z]) => [3.2406 * X - 1.5372 * Y - 0.4986 * Z, -0.9689 * X + 1.8758 * Y + 0.0415 * Z, 0.0557 * X - 0.2040 * Y + 1.0570 * Z];
export const srgbGamma = v => { v = Math.max(0, Math.min(1, v)); return v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055; };

// ---------- light sources ----------
const D65_10 = [49.98, 54.65, 82.75, 91.49, 93.43, 86.68, 104.86, 117.01, 117.81, 114.86, 115.92, 108.81, 109.35, 107.80, 104.79, 107.69, 104.41,
  104.05, 100.00, 96.33, 95.79, 88.69, 90.01, 89.60, 87.70, 83.29, 83.70, 80.03, 80.21, 82.28, 78.28, 69.72, 71.61, 74.35, 61.60, 69.89]; // 380..730
const LED_B3 = [1.20, 2.37, 4.24, 7.17, 12.11, 17.70, 18.87, 14.58, 9.90, 7.53, 6.02, 5.11, 5.17, 5.82, 6.77, 7.88, 8.94, 9.82, 10.52, 11.06, 11.51,
  11.93, 12.37, 12.83, 13.31, 13.79, 14.26, 14.68, 15.08, 15.42, 15.72, 15.97, 16.18, 16.37, 16.50, 16.55, 16.50, 16.32, 16.00, 15.54, 14.96,
  14.27, 13.48, 12.62, 11.71, 10.78, 9.85, 8.93, 8.04, 7.20, 6.42, 5.69, 5.02];   // 420..680 step 5 (copied from optics.mjs, O15)
const LED_B5 = [1.67, 3.30, 5.94, 9.92, 16.15, 25.15, 32.34, 31.18, 23.46, 16.39, 12.08, 9.08, 7.21, 6.48, 6.49, 7.05, 8.10, 9.45, 10.88, 12.22,
  13.38, 14.29, 14.98, 15.48, 15.81, 16.01, 16.10, 16.13, 16.10, 15.98, 15.77, 15.50, 15.15, 14.76, 14.31, 13.79, 13.22, 12.59, 11.91, 11.20,
  10.47, 9.73, 9.00, 8.27, 7.57, 6.90, 6.25, 5.65, 5.08, 4.55, 4.06, 3.61, 3.22];
const led = T => l => l < 400 ? 0 : l < 420 ? T[0] * (l - 400) / 20 : l <= 680 ? T[Math.round((l - 420) / 5)] : l < 760 ? T[T.length - 1] * (760 - l) / 80 : 0;
const SHAPES = { led4000: led(LED_B3), led6500: led(LED_B5), tungsten2700: l => planck(l, 2700), D65: l => D65_10[Math.round((l - 380) / 10)] ?? 70 };
/** a lamp's spectral power per 10 nm bin, scaled so its luminous flux is `lm` (683 lm/W x the eye's y-bar). Same names as optics.mjs lamp(). */
export function lampSpectrum(name, lm = 1) {
  const f = SHAPES[name]; if (!f) throw new Error('lampSpectrum: no ' + name);
  const P = Float64Array.from(WLS, l => f(l)); const Y = spectrumToXYZ(P)[1] * 683; return P.map(v => v * lm / Y);
}

// ---------- measured complex indices ----------
// n + ik now live in elements.mjs (Fe, Cu .optical.nk; Nov 27, element table). Same rows as before.
export const NK = { iron: element('Fe').optical.nk.rows.map(r => r.slice()), copper: element('Cu').optical.nk.rows.map(r => r.slice()) };
const lerpRows = (rows, x) => { if (x <= rows[0][0]) return rows[0].slice(1); for (let i = 0; i < rows.length - 1; i++) if (x <= rows[i + 1][0]) {
  const t = (x - rows[i][0]) / (rows[i + 1][0] - rows[i][0]); return rows[i].slice(1).map((v, j) => v + t * (rows[i + 1][j + 1] - v)); } return rows[rows.length - 1].slice(1); };
/** n + ik of a metal at every bin: [{n, k}] */
export const nkAt = name => WLS.map(l => { const [n, k] = lerpRows(NK[name], l); return { n, k }; });

/** exact unpolarised Fresnel reflectance of a conductor (n + ik) seen from a dielectric of index n0, at cos of the angle of incidence */
export function fresnelConductor(n, k, cos, n0 = 1) {
  const c = Math.max(1e-6, Math.min(1, cos)), s2 = 1 - c * c, N = n / n0, K = k / n0;
  const a = N * N - K * K - s2, b = Math.sqrt(a * a + 4 * N * N * K * K), A2 = (b + a) / 2, B2 = (b - a) / 2, A = Math.sqrt(Math.max(0, A2));
  const Rs = (A2 + B2 - 2 * A * c + c * c) / (A2 + B2 + 2 * A * c + c * c);
  const Rp = Rs * (A2 + B2 - 2 * A * s2 / c + s2 * s2 / (c * c)) / (A2 + B2 + 2 * A * s2 / c + s2 * s2 / (c * c));
  return (Rs + Rp) / 2;
}
/** dielectric Fresnel, unpolarised, from index n1 into n2 at cos(theta_i). Returns 1 on total internal reflection. */
export function fresnelDielectric(n1, n2, cos) {
  const ci = Math.max(0, Math.min(1, cos)), st2 = (n1 / n2) ** 2 * (1 - ci * ci); if (st2 >= 1) return 1; const ct = Math.sqrt(1 - st2);
  const rs = (n1 * ci - n2 * ct) / (n1 * ci + n2 * ct), rp = (n1 * ct - n2 * ci) / (n1 * ct + n2 * ci); return (rs * rs + rp * rp) / 2;
}

// ---------- curves and layers ----------
/** a reflectance (or any) curve on the bins from [[nm, v], ...] (linear; flat past the ends) */
export const curve = rows => Float64Array.from(WLS, l => lerpRows(rows, l)[0]);
/** Kubelka-Munk: R-infinity from K/S; K/S from R-infinity; a layer of thickness X (S per unit length) over a ground of reflectance Rg */
export const KM = {
  Rinf: ks => 1 + ks - Math.sqrt(ks * ks + 2 * ks),
  ks: R => (1 - R) ** 2 / (2 * R),
  layer(K, S, X, Rg) { if (S * X < 1e-9) return Rg; const a = 1 + K / S, b = Math.sqrt(a * a - 1), c = 1 / Math.tanh(b * S * X);
    return (1 - Rg * (a - b * c)) / (a - Rg + b * c); },
};

// ---------- the camera (the ONLY place a spectrum becomes a colour) ----------
/** three.js ACESFilmicToneMapping (Hill's RRT+ODT fit), on linear sRGB already scaled by exposure */
export function aces([r, g, b]) {
  r /= 0.6; g /= 0.6; b /= 0.6;
  const i = [0.59719 * r + 0.35458 * g + 0.04823 * b, 0.07600 * r + 0.90834 * g + 0.01566 * b, 0.02840 * r + 0.13383 * g + 0.83777 * b];
  const f = v => (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.4329510) + 0.238081), o = i.map(f);
  return [1.60475 * o[0] - 0.53108 * o[1] - 0.07367 * o[2], -0.10208 * o[0] + 1.10813 * o[1] - 0.00605 * o[2], -0.00327 * o[0] - 0.07276 * o[1] + 1.07602 * o[2]].map(v => Math.max(0, Math.min(1, v)));
}
/**
 * CAMERA: an image of spectral radiance (Float32Array, NW per pixel) -> 8-bit sRGB.
 * opts: { exposure: 'meter' | number, key: 0.18 (the meter puts the frame's log-average luminance here), curve: 'aces' | 'clip',
 *         awb: 0 (none) .. 1 (full grey-world; the page uses 0.75) }
 * Returns { rgb: Uint8ClampedArray, linear: Float32Array (linear sRGB before the curve), exposure, gains }.
 */
export function camera(img, npx, { exposure = 'meter', key = 0.18, curve = 'aces', awb = 0, bands = false } = {}) {
  const lin = new Float32Array(npx * 3); let logSum = 0; const mean = [0, 0, 0];
  for (let p = 0; p < npx; p++) {   // bands: an old 3-band image, its channels read straight as linear sRGB (the page's way), Y by Rec.709 weights
    const c = bands ? Array.from(img.subarray(3 * p, 3 * p + 3)) : xyzToLinearSRGB(spectrumToXYZ(img.subarray(p * NW, p * NW + NW))), Yl = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    for (let j = 0; j < 3; j++) { lin[3 * p + j] = c[j]; mean[j] += Math.max(0, c[j]) / npx; } logSum += Math.log(1e-6 + Math.max(0, Yl)); }
  let gains = [1, 1, 1];
  if (awb > 0) { const grey = (mean[0] + mean[1] + mean[2]) / 3; gains = mean.map(m => (grey / Math.max(1e-9, m)) ** awb);
    const keepY = (0.2126 * mean[0] + 0.7152 * mean[1] + 0.0722 * mean[2]) / (0.2126 * mean[0] * gains[0] + 0.7152 * mean[1] * gains[1] + 0.0722 * mean[2] * gains[2]); gains = gains.map(g => g * keepY); }
  const ex = exposure === 'meter' ? key / Math.exp(logSum / npx) : exposure;
  const rgb = new Uint8ClampedArray(npx * 3);
  for (let p = 0; p < npx; p++) { const c = [0, 1, 2].map(j => lin[3 * p + j] * gains[j] * ex), t = curve === 'aces' ? aces(c) : c.map(v => Math.max(0, Math.min(1, v)));
    for (let j = 0; j < 3; j++) rgb[3 * p + j] = Math.round(255 * srgbGamma(t[j])); }
  return { rgb, linear: lin, exposure: ex, gains };
}
/** CIELAB of a reflectance spectrum under an illuminant (default D65), white = the illuminant itself */
export function toLab(R, light = lampSpectrum('D65', 1)) {
  const W = spectrumToXYZ(light), C = spectrumToXYZ(R.map((r, i) => r * light[i])), f = t => t > (6 / 29) ** 3 ? Math.cbrt(t) : t / (3 * (6 / 29) ** 2) + 4 / 29;
  const [fx, fy, fz] = [0, 1, 2].map(i => f(C[i] / W[i])); const L = 116 * fy - 16, a = 500 * (fx - fy), b = 200 * (fy - fz);
  return { L, a, b, C: Math.hypot(a, b), h: (Math.atan2(b, a) * 180 / Math.PI + 360) % 360, Y: C[1] / W[1] };
}
/** Munsell value from luminous reflectance Y (0..1): inverts ASTM D1535's quintic (RECALLED). For checking against Munsell keys. */
export function munsellValue(Y) { const f = V => 1.1914 * V - 0.22533 * V * V + 0.23352 * V ** 3 - 0.020484 * V ** 4 + 0.00081939 * V ** 5; let lo = 0, hi = 10;
  for (let i = 0; i < 50; i++) { const m = (lo + hi) / 2; if (f(m) < Y * 100) lo = m; else hi = m; } return (lo + hi) / 2; }
