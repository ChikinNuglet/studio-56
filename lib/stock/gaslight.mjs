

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

