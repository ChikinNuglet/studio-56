

//   MIX    pigment + binder at a PVC -> K and S per um per wavelength (Duncan's rule: K, S add by volume). The colour is NOT picked.
//   BRUSH  a stroke lays a film of real thickness with bristle ridges along the stroke; the ridges LEVEL by surface tension (Orchard 1962) while
//          the paint is wet, and stop when it skins: the marks that are left are the ones that outran the skin.
//   DRY    oil cures by oxidation (days-weeks), limewash by carbonation (weeks): the coat is its dry thickness from then on.
//   WEATHER per point and per year: the UV dose chalks the binder off the top (um/yr x dose); the wood under swells across the grain with each
//          wetting, the aged film cracks ALONG the grain once the strain passes its break strain; where a crack meets long wet time water gets
//          under and the film lifts and FLAKES, showing the older coat or bare wood, which greys in the sun. Limewash washes off where rain runs.
//   COLOUR at a point = Kubelka-Munk of whatever film is left, layer by layer, over whatever is under it (Rfilm, chalked top scattering more).
// ONE DIAL: the recipe ('red oxide oil' | 'white oil' | 'limewash' | anything added to paint-numbers RECIPES).
//   const job = paintJob({ w: 0.86, h: 1.86, cell: 0.002, along: 'v', ground: (u, v, out8) => ..., seed });
//   job.coat('red oxide oil', { yearsAgo: 60 }); ... job.weather({ years: 15, uv: (u,v) => 0..1, wet: (u,v) => 0..1 });
//   job.colour(u, v, out8)  -> reflectance spectrum (8 wavelengths, WL8), job.bare(u, v) -> 0..1 how much bare ground shows, job.at(u,v) -> layers
// STOCK.paint() (a recolour) stays as it is for cartoons; this is the real thing.
import { RECIPES, BINDERS, WEATHER, mixKS, Rfilm, orchardTau } from './paint-numbers.mjs';

function rng(seed) { let s = (seed >>> 0) || 1; return () => ((s = (Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x297a2d39) >>> 0) / 4294967296); }

/** UV/sun dose of a face over a year at latitude lat (deg), normal given as [east, up, north]: relative to a sun-tracking plate. Clear sky, hourly. */
export function sunDose([e, u, n], lat = 40) { const L = lat * Math.PI / 180; let s = 0, ref = 0;
  for (let d = 0; d < 365; d += 5) { const dec = 23.44 * Math.PI / 180 * Math.sin(2 * Math.PI * (284 + d) / 365);
    for (let h = -12; h < 12; h += 0.5) { const H = h * 15 * Math.PI / 180, sinEl = Math.sin(L) * Math.sin(dec) + Math.cos(L) * Math.cos(dec) * Math.cos(H); if (sinEl <= 0.02) continue;
      const el = Math.asin(sinEl), az = Math.atan2(-Math.sin(H) * Math.cos(dec), Math.cos(L) * Math.sin(dec) - Math.sin(L) * Math.cos(dec) * Math.cos(H));   // az from north, east positive
      const sd = [Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)], am = 1 / (sinEl + 0.50572 * Math.pow(6.07995 + el * 180 / Math.PI, -1.6364)), I = Math.pow(0.7, Math.pow(am, 0.678));   // Meinel's clear-sky beam (standard)
      s += I * Math.max(0, e * sd[0] + u * sd[1] + n * sd[2]); ref += I; } }
  return s / ref; }

export function paintJob({ w, h, cell = 0.002, along = 'v', ground, seed = 1 }) {
  const nx = Math.max(1, Math.round(w / cell)), ny = Math.max(1, Math.round(h / cell)), N = nx * ny, r = rng(seed);
  const coats = [];                       // [{ recipe, K, S, X: Float32Array (um per cell), chalk, gone: Uint8Array (flaked/washed off here) }]
  const crack = new Float32Array(N);      // crack opening 0..1 (cracks run along the grain)
  const greyed = new Float32Array(N);     // years the ground (wood) has sat bare in the sun
  const topAt = c => { for (let L = coats.length - 1; L >= 0; L--) if (!coats[L].gone[c]) return L; return -1; };
  const idx = (u, v) => Math.min(ny - 1, Math.max(0, Math.floor(v / cell))) * nx + Math.min(nx - 1, Math.max(0, Math.floor(u / cell)));
  const job = { nx, ny, cell, coats, crack, greyed,
    /** MIX + BRUSH + DRY one coat */
    coat(name, { yearsAgo = 0, strokes = 'along' } = {}) {
      const R = RECIPES[name], { K, S } = mixKS(name, { agedYears: yearsAgo }), B = BINDERS[R.binder], X = new Float32Array(N), chalk = new Float32Array(N);
      const dry = R.coatUm[0] + r() * (R.coatUm[1] - R.coatUm[0]), wet = dry / (B.volumeSolids || 0.8);
      // the ridges: bristles leave a ripple of wavelength lam across the stroke; Orchard levelling while wet: tau = 3 eta lam^4/(16 pi^4 sigma h^3);
      // the paint skins in ~1 h (oil, GUESS) while its viscosity climbs ~10x: amplitude left = amp0 x exp(-integral dt/tau)
      const lam = (R.brush.ridgeWavelengthMm[0] + r() * (R.brush.ridgeWavelengthMm[1] - R.brush.ridgeWavelengthMm[0])) * 1e-3, amp0 = (R.brush.ridgeAmpUm[0] + r() * (R.brush.ridgeAmpUm[1] - R.brush.ridgeAmpUm[0]));
      let decay = 0; for (let t = 0; t < 3600; t += 30) { const eta = 5 * Math.pow(10, t / 3600); decay += 30 / orchardTau({ eta, lam, h: wet * 1e-6 }); }
      const ampLeft = amp0 * Math.exp(-decay);
      const strokeW = 0.05, nStroke = Math.ceil((along === 'v' ? w : h) / strokeW) + 1, ph = Array.from({ length: nStroke }, () => r() * 2 * Math.PI), load = Array.from({ length: nStroke }, () => 0.85 + 0.3 * r());
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = along === 'v' ? i * cell : j * cell, s = Math.floor(a / strokeW);   // across the stroke
        const across = along === 'v' ? i * cell : j * cell, alongP = along === 'v' ? j * cell : i * cell;
        const runOut = 1 - 0.25 * ((alongP % 0.6) / 0.6);                // the brush empties along a ~60 cm stroke (GUESS)
        X[j * nx + i] = Math.max(0, dry * load[s] * runOut + ampLeft * Math.sin(2 * Math.PI * across / lam + ph[s])); }
      coats.push({ recipe: name, K, S, X, chalk, gone: new Uint8Array(N), yearsAgo, ridge: ampLeft, lam }); crack.fill(0); return job; },   // a new coat bridges the old cracks
    /** WEATHER the top of the stack for `years` (uv, wet: functions of (u, v) -> 0..1) */
    weather({ years, uv = () => 1, wet = () => 0.3, swellPctPerYear = 2.5 }) {
      if (!coats.length) return job;
      const chalkRate = (WEATHER.chalkUmPerYear[0] + WEATHER.chalkUmPerYear[1]) / 2, breakAt = (WEATHER.crackStrainPct[0] + WEATHER.crackStrainPct[1]) / 2, limeRate = (WEATHER.limewashErodeUmPerYear[0] + WEATHER.limewashErodeUmPerYear[1]) / 2;
      const grainSeed = rng(seed * 7 + 3), crackLines = [];                         // where the cracks start: seeded positions across the grain
      for (let k = 0; k < (along === 'v' ? w : h) / 0.004; k++) crackLines.push(grainSeed());
      const top0 = coats.length - 1;
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const c = j * nx + i, u = (i + 0.5) * cell, v = (j + 0.5) * cell, d = uv(u, v), wt = wet(u, v);
        let yrs = years;
        for (let L = topAt(c); L >= 0 && yrs > 0; L = topAt(c)) { const C = coats[L];
          if (C.recipe === 'limewash') { const rate = limeRate * (0.2 + 1.6 * wt), gone = rate * yrs; if (C.X[c] > gone) { C.X[c] -= gone; yrs = 0; } else { yrs -= C.X[c] / rate; C.X[c] = 0; C.gone[c] = 1; } continue; }
          // chalking eats the binder off the top at chalkRate x dose (dose 1 = the worst, sun-facing face); the loose chalk washes off, ~8 um stays (GUESS)
          // iron oxide shields its binder from UV (hematite absorbs it): the slow end of the range; rutile white chalks mid-range (RECALLED: why barn-red lasts)
          const pr = RECIPES[C.recipe].pigment === 'red iron oxide' ? WEATHER.chalkUmPerYear[0] : chalkRate, rate = pr * d; if (rate > 0 && C.X[c] / rate < yrs) { yrs -= C.X[c] / rate; C.X[c] = 0; C.gone[c] = 1; continue; }   // eaten through: the next coat down takes the rest of the years
          C.X[c] -= rate * yrs; C.chalk[c] = Math.min(C.X[c], C.chalk[c] + Math.min(rate * yrs, 8));
          // cracking along the grain: the aged film (brittle after ~5 yr: GUESS) under the wood's swelling across the grain each wet season
          const across = along === 'v' ? u : v, k = Math.floor(across / 0.004), near = Math.abs(across / 0.004 - k - crackLines[k % crackLines.length]);
          const strain = swellPctPerYear * (0.4 + wt), brittle = Math.min(1, yrs / 5);
          if (strain * brittle > breakAt && near < 0.12 + 0.25 * wt) crack[c] = Math.min(1, crack[c] + 0.5 * brittle);
          // flaking: a crack + long wet time behind it -> the film lets go (GUESS rate); older coats under it are brittle too
          const flakeP = crack[c] > 0 ? wt * wt * yrs / 8 : 0, h2 = Math.sin(i * 12.9898 + j * 78.233 + L * 3.1) * 43758.5453, rnd = h2 - Math.floor(h2);
          if (rnd < flakeP * (1 - near)) { C.gone[c] = 1; yrs *= 0.5; continue; }   // flaked: the coat under it is exposed for (about) the rest of the time
          yrs = 0; }
        if (topAt(c) < 0) greyed[c] += years * d; }
      // flakes grow as patches along the grain: a flaked cell takes its cracked, wet neighbour with it (3 passes)
      const C = coats[top0];
      for (let pass = 0; pass < 3; pass++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const c = j * nx + i; if (!C.gone[c]) continue;
        for (const o of along === 'v' ? [nx, -nx] : [1, -1]) if (crack[c + o] > 0.3 && !C.gone[c + o] && wet((i + 0.5) * cell, (j + 0.5) * cell) > 0.35) C.gone[c + o] = 1; }
      return job; },
    /** COLOUR: Kubelka-Munk, bottom to top. ground(u, v, out8, greyedYears) gives what is under the first coat. */
    colour(u, v, out) { const c = idx(u, v); ground(u, v, out, greyed[c]); const top = topAt(c);
      for (let L = 0; L <= top; L++) { const C = coats[L]; if (C.gone[c]) continue; const X = C.X[c], ch = C.chalk[c];
        for (let i = 0; i < 8; i++) { let R = Rfilm(C.K[i], C.S[i], Math.max(0, X - ch), out[i]); if (ch > 0) R = Rfilm(C.K[i] * 0.6, C.S[i] * 1.5, ch, R); out[i] = R; } }   // the chalk: pigment in air, scatters more (WEATHER note: GUESS)
      if (crack[c] > 0.6 && top >= 0) for (let i = 0; i < 8; i++) out[i] *= 0.75;   // an open crack: a dark line (dirt in it)
      return out; },
    bare: (u, v) => topAt(idx(u, v)) < 0 ? 1 : 0,
    rough: (u, v) => { const c = idx(u, v), top = topAt(c); if (top < 0) return 1; return coats[top].chalk[c] > 2 ? 0.9 : 0.35; },
    at: (u, v) => { const c = idx(u, v); return coats.map(C => ({ recipe: C.recipe, um: C.gone[c] ? 0 : +C.X[c].toFixed(1), chalk: +C.chalk[c].toFixed(1) })); } };
  return job;
}
export const PAINT = { paintJob, sunDose };
