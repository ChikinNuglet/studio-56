// gaslight.mjs: THE COLOUR OF A GAS TUBE FROM ITS EMISSION LINES (team Lit From Inside, Nov 27 2026; GENERIC, reuse anywhere: signs, lane lines,

// discharge gives light only at its gas's own lines; their sum through the eye's CIE 1931 curves (spectral.mjs cmf, Wyman-Sloan-Shirley 2013 fit)
// is the tube's colour. Only the line lists are new here.
//   import { gasRGB, GASES } from '../stock/gaslight.mjs';
//   gasRGB('neon')  -> { rgb: [r, g, b] linear sRGB, max channel 1 (hue-kept: draw the core at this, never white), hue, xy }
// LINES: read from elements.mjs (Nov 27): wavelengths checked against NIST strong-lines pages (agree to 0.1 nm); relative weights FROM MEMORY.
//   neon: copied from the shelf's neon.mjs.   mercury-argon ("blue neon": argon carries the discharge, the mercury vapour gives the light; argon's

// Phosphor-coated tubes (greens, whites) are a GAP: no phosphor spectra on the shelf.
import { cmf, xyzToLinearSRGB } from './spectral.mjs';
import { element } from './elements.mjs';

// LINES now live in elements.mjs (Ne, He, Ar, Hg .lines.tube; Nov 27, element table: wavelengths checked against NIST strong lines, weights
// still RECALLED). A tube's MIX is a tube property and stays here: mercury-argon = mercury's lines + argon's two red lines at a trace weight.
const tube = sym => element(sym).lines.tube.map(r => r.slice());
const arTrace = element('Ar').lines.tube.filter(([nm]) => nm === 696.5 || nm === 706.7).map(([nm]) => [nm, 0.02]);   // 0.02: argon barely shows beside Hg (RECALLED weight)
export const GASES = { neon: tube('Ne'), 'mercury-argon': [...tube('Hg'), ...arTrace], helium: tube('He'), argon: tube('Ar') };

export function hueOf([r, g, b]) { const M = Math.max(r, g, b), m = Math.min(r, g, b); if (M === m) return 0; const d = M - m;
  const h = M === r ? ((g - b) / d) % 6 : M === g ? (b - r) / d + 2 : (r - g) / d + 4; return (h * 60 + 360) % 360; }

/** colour of a tube of `gas` (a key of GASES, or your own [[nm, weight], ...]) */
export function gasRGB(gas) {
  const L = typeof gas === 'string' ? GASES[gas] : gas; let X = 0, Y = 0, Z = 0;
  for (const [l, w] of L) { const c = cmf(l); X += w * c[0]; Y += w * c[1]; Z += w * c[2]; }
  const lin = xyzToLinearSRGB([X, Y, Z]).map(v => Math.max(0, v)), m = Math.max(...lin), rgb = lin.map(v => v / m);
  return { rgb, hue: hueOf(rgb), xy: [X / (X + Y + Z), Y / (X + Y + Z)] };
}

