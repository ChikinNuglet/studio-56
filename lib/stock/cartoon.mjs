

/** which band a value is in: 0 below cuts[0], k when cuts[k-1] <= v < cuts[k] */
export function bandOf(v, cuts) { let k = 0; while (k < cuts.length && v >= cuts[k]) k++; return k; }

// smoke: by how much it hides what is behind it (1 - see-through over the slice), 3 flat greys over the room's slate
export const SMOKE_CUTS = [0.10, 0.35, 0.70];
export const SMOKE_GREYS = ['#585a5b', '#403c39', '#272320'];   // warm greys, clearly apart from the room's cool slate (#39424a)
// flame: by the temperature of its glowing soot (C). Each band is painted glow() of its middle heat (glow.mjs, soot emissivity):
// 525 (Draper, first light) .. 800 dull red, 800-975 red-orange, 975-1125 orange, 1125+ yellow-white.
export const FLAME_CUTS = [525, 800, 975, 1125];
export const FLAME_TEMPS = [700, 900, 1050, 1300];
// steam: by how much cloud (drops) the light crosses: 2 whites
export const STEAM_CUTS = [0.10, 0.45];
export const STEAM_WHITES = ['#c9d0d4', '#e3e7e9'];

/** draw a code image as flat pixels + ink where the code changes. Row 0 is the bottom (the sim's j). */
export function paintCodes(ctx, codes, nx, ny, o) {
  const P = o.P, x0 = o.x0 || 0, y0 = o.y0 || 0, pal = o.palette, ink = o.ink || '#120a05';
  const outer = o.outer ?? Math.max(1, Math.round(P / 3)), inner = o.inner ?? 1, noInk = o.noInk || (() => false);
  const X = i => Math.round(x0 + i * P), Y = j => Math.round(y0 + (ny - 1 - j) * P);   // snapped to whole px: no seams between pixels
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const c = codes[i + nx * j]; if (!c || !pal[c]) continue; ctx.fillStyle = pal[c]; ctx.fillRect(X(i), Y(j), X(i + 1) - X(i), Y(j - 1) - Y(j)); }
  ctx.fillStyle = ink;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const c = codes[i + nx * j];
    // right edge and top edge of each pixel (each shared edge once); the far borders against "nothing"
    const r = i + 1 < nx ? codes[i + 1 + nx * j] : 0, t = j + 1 < ny ? codes[i + nx * (j + 1)] : 0;
    if (c !== r && !noInk(c, r)) { const w = (c && r) ? inner : outer; ctx.fillRect(X(i + 1) - w / 2, Y(j), w, Y(j - 1) - Y(j)); }
    if (c !== t && !noInk(c, t)) { const w = (c && t) ? inner : outer; ctx.fillRect(X(i), Y(j) - w / 2, X(i + 1) - X(i), w); }
    if (i === 0 && c && !noInk(c, 0)) ctx.fillRect(X(0) - outer / 2, Y(j), outer, Y(j - 1) - Y(j));
    if (j === 0 && c && !noInk(c, 0)) ctx.fillRect(X(i), Y(-1) - outer / 2, X(i + 1) - X(i), outer); }
}
