

// from a little way off is runs of ink with spaces between (words), lines in clauses (an indented first line, a short last one, a gap after).
// That is what makes a page read as PRINT and not as stripes. Lay each run as a thin strip of ink (an instanced flat box / plane) on the paper.
//
// ONE DIAL, `size`, on real type: the ink height of a line and the space between lines, as a person reads it.
//   'fine'   : fine print / legal terms: 1.4 mm x-height on 2.2 mm lines (6-7 pt). The terms nobody reads.
//   'book'   : book text: 2.4 mm on 4.2 mm lines (10-11 pt).
//   'poster' : notice / sign: 9 mm on 15 mm lines.
// `scale` = how many metres one real metre of paper is at (a 34 m page standing for a 24 cm page: scale = 34 / 0.24 = 142).
// Numbers: point sizes are the printer's (1 pt = 0.353 mm); x-height ~0.5 of the point size, leading ~1.2x. Word lengths: English averages
// ~5 letters a word, letters ~0.5 em wide, so a word runs ~1.3-4 x-heights, a space ~0.6 x-height. Not checked: any real type's metrics.
//
//   import { fineprint } from '../../assets3d/stock/fineprint.mjs';
//   const P = fineprint({ size: 'fine', scale: 142 });
//   P.lines(lengthAlong, lengthAcross) -> [{ at, words: [[a, b], ...] }]  (at: along the stack, a..b: along the line), all in metres at scale
//   P.words(k, W) -> [[a, b], ...]  one line's words (seeded by k: the same line always reads the same)
//   P.ink -> { h }  the ink height to draw each word strip at
export const SIZES = {
  fine: { x: 0.0014, lead: 0.0022 },
  book: { x: 0.0024, lead: 0.0042 },
  poster: { x: 0.009, lead: 0.015 },
};
export function fineprint({ size = 'fine', scale = 1, clause = 9, margin = 0 } = {}) {
  const S = SIZES[size] || SIZES.fine, x = S.x * scale, lead = S.lead * scale;
  const wMin = 1.3 * x, wMax = 4.4 * x, sp = 0.6 * x;
  function words(k, W) { let h = ((k + 1) * 2654435761) % 4294967296; const r = () => (h = (h * 1103515245 + 12345) % 2147483648) / 2147483648;
    const out = []; let a = (k % clause === 0) ? sp * 4 : 0; const end = (k % clause === clause - 1) ? W * (0.3 + 0.4 * r()) : W;
    while (a < end) { const w = Math.min(end - a, wMin + (wMax - wMin) * r() * r()); if (w > wMin * 0.5) out.push([a, a + w]); a += w + sp; } return out; }
  function lines(along, across) { const out = []; let k = 0; for (let at = margin + lead; at < along - margin; at += lead, k++) { if (k % (clause + 1) === clause) continue; out.push({ at, words: words(k, across) }); } return out; }
  return { words, lines, ink: { h: x }, lead, size, scale };
}
