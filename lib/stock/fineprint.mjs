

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
