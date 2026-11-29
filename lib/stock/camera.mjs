// camera.mjs: THE CAMERA STAGE, one named pipeline from light to a picture (team Thirty-Six Lanes, Nov 27 2026; home: full-spectrum; GENERIC).

// the picture's colour can be split cleanly into what the WORLD did (the spectrum) and what the CAMERA did (balance + tone curve).
//
// STAGE 'phone-1' (the order is the point):
//   1. spectrum -> CIE 1931 2-degree XYZ                       (stock/spectral.mjs spectrumToXYZ; or a renderer's own XYZ image)
//   2. white balance: 'bradford' | 'vonkries' | 'off'          the light you call white -> D65, at the same luminance
//        bradford: the linear Bradford cone matrix (Lam 1985, as used in ICC/CIECAM97s; matrix RECALLED, checked below: D65 -> D65 is identity)
//        vonkries: a diagonal in XYZ (the old way: X and Z scaled by D65/white); off: nothing (the camera keeps the light's own colour)
//        The WHITE is the scene's own light, never a picked tint: the moor = a white card lying flat in its sun + sky (tone.mjs whiteCard);
//        the garage = the lamps' light falling on the coil, summed per lamp (each lamp's spectrum x its illuminance there).
//   3. XYZ -> linear sRGB (IEC 61966-2-1)
//   4. exposure (one number for a whole sheet, said on it) then the tone curve 'aces' = three.js ACESFilmicToneMapping (Hill's fit, per
//      channel; the same curve the Lit Garage page runs, so page and Node stills share it) or 'clip'
//   5. sRGB encode, 8 bit.
//   import { STAGE, wbMatrix, wbMatrixRGB, develop, whiteOf } from './camera.mjs';
import { spectrumToXYZ, xyzToLinearSRGB, srgbGamma, aces } from './spectral.mjs';

export const STAGE = 'phone-1: XYZ (CIE 1931) -> white balance (Bradford | von Kries | off, to D65) -> linear sRGB -> exposure -> ACES (three.js Hill fit) -> sRGB';
export const D65 = [0.95047, 1, 1.08883];
const BRAD = [[0.8951, 0.2664, -0.1614], [-0.7502, 1.7135, 0.0367], [0.0389, -0.0685, 1.0296]];
const mm = (A, B) => A.map(r => B[0].map((_, j) => r.reduce((s, v, k) => s + v * B[k][j], 0)));
const mv = (A, v) => A.map(r => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]);
function inv3(m) { const [a, b, c] = m[0], [d, e, f] = m[1], [g, h, i] = m[2], A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g, det = a * A + b * B + c * C;
  return [[A / det, -(b * i - c * h) / det, (b * f - c * e) / det], [B / det, (a * i - c * g) / det, -(a * f - c * d) / det], [C / det, -(a * h - b * g) / det, (a * e - b * d) / det]]; }
const M_RGB2XYZ = inv3([[3.2406, -1.5372, -0.4986], [-0.9689, 1.8758, 0.0415], [0.0557, -0.2040, 1.0570]]), M_XYZ2RGB = [[3.2406, -1.5372, -0.4986], [-0.9689, 1.8758, 0.0415], [0.0557, -0.2040, 1.0570]];

/** the 3x3 (in XYZ) that takes the colour of `white` (XYZ, any scale) to D65 at the same luminance. method 'bradford' | 'vonkries' | 'off' */
export function wbMatrix(white, method = 'bradford') {
  if (method === 'off' || !white) return [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  const w = white.map(v => v / white[1]);
  if (method === 'vonkries') return [[D65[0] / w[0], 0, 0], [0, 1, 0], [0, 0, D65[2] / w[2]]];
  const s = mv(BRAD, w), d = mv(BRAD, D65), G = [[d[0] / s[0], 0, 0], [0, d[1] / s[1], 0], [0, 0, d[2] / s[2]]];
  return mm(inv3(BRAD), mm(G, BRAD));
}
/** the same balance as a 3x3 acting on LINEAR sRGB (for a GPU page: rgb' = M rgb). Row-major. */
export const wbMatrixRGB = (white, method = 'bradford') => mm(M_XYZ2RGB, mm(wbMatrix(white, method), M_RGB2XYZ));
/** XYZ of a light given as a spectrum (36 bins) */
export const whiteOf = S => spectrumToXYZ(S);

/**
 * develop an XYZ image (Float32Array, `stride` floats per pixel, X Y Z first) into 8-bit sRGB through STAGE.
 * o: { wb: 'bradford' | 'vonkries' | 'off', white: XYZ, exposure: number | 'meter', key: 0.18, curve: 'aces' | 'clip' }
 * Returns { rgb: Uint8ClampedArray (3 per px), exposure, M }
 */
export function develop(img, npx, { stride = 4, wb = 'bradford', white = null, exposure = 'meter', key = 0.18, curve = 'aces' } = {}) {
  const M = wbMatrix(white, white ? wb : 'off');
  let ex = exposure; if (ex === 'meter') { let ls = 0; for (let p = 0; p < npx; p++) ls += Math.log(1e-6 + Math.max(0, img[p * stride + 1])); ex = key / Math.exp(ls / npx); }
  const rgb = new Uint8ClampedArray(npx * 3);
  for (let p = 0; p < npx; p++) { const x = [img[p * stride], img[p * stride + 1], img[p * stride + 2]], c = xyzToLinearSRGB(mv(M, x)).map(v => Math.max(0, v) * ex);
    const t = curve === 'aces' ? aces(c) : c.map(v => Math.min(1, v)); for (let j = 0; j < 3; j++) rgb[3 * p + j] = Math.round(255 * srgbGamma(t[j])); }
  return { rgb, exposure: ex, M };
}
/** self-check: D65 balanced to D65 is the identity; a 2856 K white comes out grey */
export function check() { const I = wbMatrix(D65); const id = I.every((r, i) => r.every((v, j) => Math.abs(v - (i === j ? 1 : 0)) < 1e-9));
  const A = [1.09850, 1, 0.35585], g = xyzToLinearSRGB(mv(wbMatrix(A), A)); return { identity: id, illuminantA_to_rgb: g.map(v => +v.toFixed(4)) }; }
