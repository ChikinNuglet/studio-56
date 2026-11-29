
// ONE DIAL: the sun's elevation (deg). Everything else (the warm low sun, the blue sky, the pale horizon, far hills going blue-grey) falls out of
// Rayleigh scattering by air, Mie scattering by sea-salt aerosol and ozone's Chappuis absorption along real path lengths through a round Earth.
//
//   import { atmosphere, WL8, toSRGB } from '<stock>/sky.mjs';
//   const A = atmosphere({ sunElev: 10, sunAz: 215, h0: 100 });   // deg, deg (0 = +z, clockwise to +x), observer height m
//   A.sun          -> Float64Array(8) sun radiance-integral at the observer: irradiance on a plane facing the sun, W/m2/nm per wavelength
//   A.sky(d)       -> Float64Array(8) sky radiance (W/m2/sr/nm) looking along unit d = [x,y,z] (y up), from a precomputed table
//   A.haze(p, d, t, L) -> applies aerial perspective IN PLACE to radiance L (8) seen at distance t m from point p along d: L*T + in-scatter
//   A.sunDir, A.sunCone (radius, rad)
// Spectral: 8 wavelengths 420..700 nm (WL8) by default; atmosphere({ wls }) carries any list (36: stock/spectral.mjs WLS), Nov 27.
// Spectral: 8 wavelengths 420..700 nm (WL8). CIE 1931 2-deg matching at those 8 -> XYZ -> linear sRGB (toSRGB). 40 nm steps integrate the CIE
// functions to within 0.5% (y-bar: 106.3 vs 106.86; z-bar 104.4 vs 106.77).
// METHOD: single scattering integrated along each view ray (Rayleigh phase + Henyey-Greenstein for aerosol) PLUS multiple scattering by the
// isotropic second-order estimate of Hillaire 2020 ("A Scalable and Production Ready Sky and Atmosphere Rendering Technique": L_2/(1 - f_ms)),
// rebuilt here from the method's description in our own code. Ground under the sky = sea + land, albedo GROUND_ALBEDO.
// NUMBERS: `NUM` below. Each says SOURCED / RECALLED (a standard value written from memory, to be checked against Chatilda's SPECS-light.md) /
// GUESS. When SPECS-light.md lands, its numbers replace these (atmosphere({ num: {...} }) overrides any field).
// NOT IN IT: polarisation, clouds, Earth curvature of the SUN angle inside the scene (the sun is the same direction everywhere: at 40 km that is
// 0.36 deg off, said), the ground's colour in the second order (one albedo), refraction near the horizon.

export const WL8 = [420, 460, 500, 540, 580, 620, 660, 700];
// CIE 1931 2-deg colour matching functions at WL8 (RECALLED from the standard table, 4 decimals)
export const CIE = {
  x: [0.1344, 0.2908, 0.0049, 0.2904, 0.9163, 0.8544, 0.1649, 0.0114],
  y: [0.0040, 0.0600, 0.3230, 0.9540, 0.8700, 0.3810, 0.0610, 0.0041],
  z: [0.6456, 1.6692, 0.2720, 0.0203, 0.0017, 0.0002, 0.0000, 0.0000] };
const DL = 40;   // nm per sample

export const NUM = {
  sunTOA: [1.72, 2.07, 1.92, 1.86, 1.83, 1.71, 1.56, 1.42],   // W/m2/nm, extraterrestrial (RECALLED: ASTM E-490 / Thuillier, ~10 nm smoothed)
  rayleighTau: null,          // computed: Bucholtz 1995 style power law tau = A lambda^-(B + C lambda + D/lambda) (RECALLED coefficients, below)
  HR: 8000, HA: 1200,         // m, scale heights: Rayleigh (RECALLED, standard), maritime aerosol boundary layer (GUESS, plan says ~1.2 km)
  aerTau550: 0.08, angstrom: 0.5, aerOmega: 0.98, aerG: 0.72,   // clean maritime: AOD 0.06-0.10, alpha 0.3-0.7 (RECALLED, AERONET maritime sites); omega, g RECALLED
  o3DU: 300,                  // Dobson units, total ozone (RECALLED, mid-latitude typical)
  o3Sigma: [3e-23, 2.5e-22, 1.3e-21, 2.9e-21, 4.6e-21, 4.3e-21, 2.2e-21, 1.0e-21],   // cm2/molecule, Chappuis band (RECALLED shape, peak ~4.8e-21 near 600 nm)
  groundAlbedo: 0.10,         // under the sky: sea ~0.06, pasture ~0.2 (GUESS blend)
};
const R_E = 6371e3, TOP = 100e3;

/** Rayleigh optical depth at sea level, lambda nm (Bucholtz 1995 fit form; coefficients RECALLED for 0.2-0.5 um / >0.5 um) */
export function rayleighTau(nm) { const l = nm / 1000; const [A, B, C, D] = l < 0.5 ? [6.50362e-3, 3.55212, 1.35579, 0.11563] : [8.64627e-3, 3.99668, 1.10298e-3, 2.71393e-2];
  return A * Math.pow(l, -(B + C * l + D / l)); }

export function toXYZ(L) { let X = 0, Y = 0, Z = 0; for (let i = 0; i < 8; i++) { X += L[i] * CIE.x[i]; Y += L[i] * CIE.y[i]; Z += L[i] * CIE.z[i]; } return [X * DL, Y * DL, Z * DL]; }
export function xyzToLinSRGB([X, Y, Z]) { return [3.2406 * X - 1.5372 * Y - 0.4986 * Z, -0.9689 * X + 1.8758 * Y + 0.0415 * Z, 0.0557 * X - 0.2040 * Y + 1.0570 * Z]; }
/** a reflectance spectrum's sRGB under a given white (for checks) */
export const toSRGB = L => xyzToLinSRGB(toXYZ(L));

const hgPhase = (c, g) => (1 - g * g) / (4 * Math.PI * Math.pow(1 + g * g - 2 * g * c, 1.5));
const rayPhase = c => 3 / (16 * Math.PI) * (1 + c * c);

export function atmosphere(o = {}) {
  const N = { ...NUM, ...(o.num || {}) };
  // FULL SPECTRUM (team Thirty-Six Lanes, Nov 27 2026): o.wls = the wavelengths to carry (nm). Default WL8 = byte-identical to before.
  // Rayleigh and the aerosol are LAWS of wavelength (computed exactly at each nm). The two TABLES (sunTOA, o3Sigma: 8 sourced points) are
  // RESAMPLED: linear in nm between the 8 points; past 700 nm the ozone keeps falling on its 660-700 slope (to 0); below 420 nm the ozone
  // falls linearly to 0 at 380 nm (the Chappuis band starts ~400 nm: RECALLED); the sun past either end follows a 5778 K Planck curve
  // scaled to the end point (THEORY: the real sun under 420 nm is lower still, its Fraunhofer H and K lines at 393/397 nm: RECALLED).
  const WL = o.wls || WL8, NW = WL.length;
  if (WL !== WL8) { const P = l => { const c2 = 1.4388e7; return 1 / (l ** 5 * (Math.exp(c2 / (l * 5778)) - 1)); };
    const lerp8 = (t, l) => { for (let i = 0; i < 7; i++) if (l <= WL8[i + 1]) { const f = (l - WL8[i]) / 40; return t[i] + f * (t[i + 1] - t[i]); } return t[7]; };
    const sun = l => l < 420 ? N.sunTOA[0] * P(l) / P(420) : l > 700 ? N.sunTOA[7] * P(l) / P(700) : lerp8(N.sunTOA, l);
    const o3 = l => l < 420 ? Math.max(0, N.o3Sigma[0] * (l - 380) / 40) : l > 700 ? Math.max(0, N.o3Sigma[7] + (N.o3Sigma[7] - N.o3Sigma[6]) * (l - 700) / 40) : lerp8(N.o3Sigma, l);
    N.sunTOA = WL.map(sun); N.o3Sigma = WL.map(o3); }
  const sunElev = (o.sunElev ?? 10) * Math.PI / 180, sunAz = (o.sunAz ?? 215) * Math.PI / 180, h0 = o.h0 ?? 100;
  const sunDir = [Math.cos(sunElev) * Math.sin(sunAz), Math.sin(sunElev), Math.cos(sunElev) * Math.cos(sunAz)];
  const tauR = WL.map(rayleighTau), tauA = WL.map(l => N.aerTau550 * Math.pow(l / 550, -N.angstrom));
  const tauO = N.o3Sigma.map(s => s * N.o3DU * 2.687e16);
  const bR0 = tauR.map(t => t / N.HR), bA0 = tauA.map(t => t / N.HA);                 // extinction per m at sea level
  // ozone: a tent between 10 and 40 km peaking at 25 km, normalised to its column
  const o3prof = h => h < 10e3 || h > 40e3 ? 0 : (h < 25e3 ? (h - 10e3) / 15e3 : (40e3 - h) / 15e3) / 15e3;
  const ext = (h, out) => { const r = Math.exp(-h / N.HR), a = Math.exp(-h / N.HA), oz = o3prof(h);
    for (let i = 0; i < NW; i++) out[i] = bR0[i] * r + bA0[i] * a + tauO[i] * oz; return out; };
  // ray from altitude h, direction cos-zenith mu: length to the top of the air, or -1 if it hits the ground
  const toTop = (h, mu) => { const r = R_E + h, b = r * mu, c = r * r - (R_E + TOP) ** 2; return -b + Math.sqrt(b * b - c); };
  const toGround = (h, mu) => { if (mu >= 0) return -1; const r = R_E + h, b = r * mu, c = r * r - R_E * R_E, D = b * b - c; return D < 0 ? -1 : -b - Math.sqrt(D); };
  const altAt = (h, mu, s) => Math.sqrt((R_E + h) ** 2 + s * s + 2 * (R_E + h) * s * mu) - R_E;
  const e8 = new Float64Array(NW);
  /** optical depth (8) from altitude h toward cos-zenith mu, to the top of the air (Infinity if the Earth is in the way) */
  function opticalDepth(h, mu, out = new Float64Array(NW), n = 40) {
    if (toGround(h, mu) > 0) { out.fill(Infinity); return out; }
    const L = toTop(h, mu); out.fill(0);
    for (let k = 0; k < n; k++) { const s0 = L * (k / n) ** 2, s1 = L * ((k + 1) / n) ** 2, hs = altAt(h, mu, (s0 + s1) / 2); ext(hs, e8); for (let i = 0; i < NW; i++) out[i] += e8[i] * (s1 - s0); }
    return out;
  }
  // sun transmittance by altitude (sun direction is fixed): 1-D table, 0..TOP
  const NH = 256, hOf = k => TOP * (k / (NH - 1)) ** 3, sunOD = Array.from({ length: NH }, (_, k) => { const h = hOf(k);
    return opticalDepth(h, Math.sin(sunElev) * 0 + sunDir[1], new Float64Array(NW), 64); });
  const sunT = (h, out) => { const u = Math.cbrt(Math.max(0, Math.min(1, h / TOP))) * (NH - 1), k = Math.min(NH - 2, Math.floor(u)), f = u - k;
    for (let i = 0; i < NW; i++) { const a = sunOD[k][i], b = sunOD[k + 1][i]; out[i] = Math.exp(-(a + (b - a) * f)); } return out; };

  // ---- multiple scattering (Hillaire 2020 isotropic estimate): Psi(h) per wavelength ----
  const sT = new Float64Array(NW), ex = new Float64Array(NW);
  function singleAlong(h, mu, cosSun, steps, wantMs, Lout, fOut) {    // integrate along a ray; returns radiance (single) and the f_ms integrand
    const tg = toGround(h, mu), L = tg > 0 ? tg : toTop(h, mu), T = new Float64Array(NW).fill(1);
    Lout.fill(0); if (fOut) fOut.fill(0);
    for (let k = 0; k < steps; k++) { const s0 = L * (k / steps) ** 2, s1 = L * ((k + 1) / steps) ** 2, ds = s1 - s0, hs = altAt(h, mu, (s0 + s1) / 2);
      ext(hs, ex); sunT(hs, sT); const r = Math.exp(-hs / N.HR), a = Math.exp(-hs / N.HA), pR = rayPhase(cosSun), pA = hgPhase(cosSun, N.aerG);
      for (let i = 0; i < NW; i++) { const sR = bR0[i] * r, sA = bA0[i] * a * N.aerOmega, tr = Math.exp(-ex[i] * ds), w = T[i] * (1 - tr) / Math.max(ex[i], 1e-12);
        Lout[i] += w * (sR * pR + sA * pA) * sT[i] * N.sunTOA[i];
        if (wantMs) Lout[i] += w * (sR + sA) * (ms[MSidx(hs)][i]) ;
        if (fOut) fOut[i] += w * (sR + sA) / (4 * Math.PI);
        T[i] *= tr; } }
    if (tg > 0) { const hg = 0; sunT(hg, sT); const mus = Math.max(0, sunDir[1]);   // ground bounce (Lambert, one albedo)
      for (let i = 0; i < NW; i++) { Lout[i] += T[i] * N.groundAlbedo / Math.PI * mus * sT[i] * N.sunTOA[i]; if (fOut) fOut[i] += 0; } }
    return T;
  }
  const NMS = 24, MSidx = h => Math.min(NMS - 1, Math.round(Math.sqrt(Math.max(0, h) / TOP) * (NMS - 1)));
  const ms = Array.from({ length: NMS }, () => new Float64Array(NW));
  { const dirs = 64, Ls = new Float64Array(NW), fs = new Float64Array(NW);
    for (let j = 0; j < NMS; j++) { const h = TOP * (j / (NMS - 1)) ** 2 + 1, L2 = new Float64Array(NW), F = new Float64Array(NW);
      for (let d = 0; d < dirs; d++) { const mu = 1 - 2 * (d + 0.5) / dirs, phi = d * 2.39996, st = Math.sqrt(1 - mu * mu);
        const dir = [st * Math.cos(phi), mu, st * Math.sin(phi)], cosS = dir[0] * sunDir[0] + dir[1] * sunDir[1] + dir[2] * sunDir[2];
        singleAlong(h, mu, cosS, 24, false, Ls, fs);
        for (let i = 0; i < NW; i++) { L2[i] += Ls[i] / dirs; F[i] += fs[i] * 4 * Math.PI / dirs; } }
      for (let i = 0; i < NW; i++) ms[j][i] = L2[i] / (1 - Math.min(0.95, F[i])); } }   // Hillaire: Psi = L2/(1-f_ms); L2 is ALREADY the sphere average (= integral x 1/4pi). Round 2 fix: an extra /4pi here made multiple scattering 12.6x too weak (the dark, yellow horizon Grak found)

  // ---- sky radiance table, observer at h0 ----
  const NA = 96, NE = 64;   // azimuth x elevation (elevation spaced finer near the horizon: e = (u^2) * 90 deg)
  const table = new Float64Array(NA * NE * NW), Lt = new Float64Array(NW);
  const elOf = k => -4 + 94 * (k / (NE - 1)) ** 2;   // deg, -4..90
  for (let a = 0; a < NA; a++) for (let k = 0; k < NE; k++) { const az = 2 * Math.PI * a / NA, el = elOf(k) * Math.PI / 180;
    const dir = [Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)], cosS = dir[0] * sunDir[0] + dir[1] * sunDir[1] + dir[2] * sunDir[2];
    singleAlong(h0, Math.sin(el), cosS, 48, true, Lt, null); table.set(Lt, (a * NE + k) * NW); }
  const sky = (d, out = new Float64Array(NW)) => {
    const el = Math.asin(Math.max(-1, Math.min(1, d[1]))) * 180 / Math.PI, az = (Math.atan2(d[0], d[2]) + 2 * Math.PI) % (2 * Math.PI);
    const ua = az / (2 * Math.PI) * NA, a0 = Math.floor(ua) % NA, a1 = (a0 + 1) % NA, fa = ua - Math.floor(ua);
    const ue = Math.sqrt(Math.max(0, (Math.max(-4, el) + 4) / 94)) * (NE - 1), k0 = Math.min(NE - 2, Math.floor(ue)), fe = ue - k0;
    for (let i = 0; i < NW; i++) { const v00 = table[(a0 * NE + k0) * NW + i], v01 = table[(a0 * NE + k0 + 1) * NW + i], v10 = table[(a1 * NE + k0) * NW + i], v11 = table[(a1 * NE + k0 + 1) * NW + i];
      out[i] = (v00 * (1 - fe) + v01 * fe) * (1 - fa) + (v10 * (1 - fe) + v11 * fe) * fa; } return out; };

  // ---- the sun at the observer ----
  const sun = new Float64Array(NW); sunT(h0, sun); for (let i = 0; i < NW; i++) sun[i] *= N.sunTOA[i];
  const sunAt = (h, out = new Float64Array(NW)) => { sunT(h, out); for (let i = 0; i < NW; i++) out[i] *= N.sunTOA[i]; return out; };

  // ---- aerial perspective: from the eye at point p (y = height above sea, m) along d for t metres ----
  const hz = new Float64Array(NW), hT = new Float64Array(NW);
  function haze(p, d, t, L, steps = 6) {
    const cosS = d[0] * sunDir[0] + d[1] * sunDir[1] + d[2] * sunDir[2], pR = rayPhase(cosS), pA = hgPhase(cosS, N.aerG);
    hT.fill(1); const add = new Float64Array(NW);
    for (let k = 0; k < steps; k++) { const s0 = t * k / steps, s1 = t * (k + 1) / steps, ds = s1 - s0, sm = (s0 + s1) / 2;
      const hs = Math.max(0, p[1] + d[1] * sm + sm * sm / (2 * R_E)); ext(hs, ex); sunT(hs, sT); const r = Math.exp(-hs / N.HR), a = Math.exp(-hs / N.HA), msv = ms[MSidx(hs)];
      for (let i = 0; i < NW; i++) { const sR = bR0[i] * r, sA = bA0[i] * a * N.aerOmega, tr = Math.exp(-ex[i] * ds), w = hT[i] * (1 - tr) / Math.max(ex[i], 1e-12);
        add[i] += w * ((sR * pR + sA * pA) * sT[i] * N.sunTOA[i] + (sR + sA) * msv[i]); hT[i] *= tr; } }
    for (let i = 0; i < NW; i++) L[i] = L[i] * hT[i] + add[i];
    return L;
  }
  return { N, wls: WL, sunDir, sun, sunAt, sky, haze, opticalDepth, tauR, tauA, tauO, sunCone: 0.2665 * Math.PI / 180, h0, ms };
}
