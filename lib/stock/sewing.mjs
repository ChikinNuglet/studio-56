
// Until now the shelf said, straight: "thread (sewing an edge to an edge)" was missing. This is it.
//
// WHAT A SEWING MACHINE DOES (looked up, rule 13): a LOCKSTITCH. The needle pushes a loop of the top thread down through both cloths; a
// hook under the plate catches the loop and carries it round the bobbin, so the top thread and the bobbin thread lock together inside the
// cloth at every stitch (US patents 4284017, 4669401: "the lockstitch is formed between the bobbin thread ... and the needle thread").
// The feed dogs then move the cloth on by one stitch length. Home machines default to about 2.5 mm a stitch (about 10 a inch).
// HOW STRONG A SEAM IS: the thread and the stitches per inch decide it. A 301 lockstitch seam goes from about 25 lb at 6 stitches an inch
// to about 50 lb at 12 (a thread supplier's estimate for a superimposed seam, in a 1-inch grab test, ASTM D1683). Pulled harder than that,
// the seam gives: the thread snaps, stitch by stitch, from where the pull is worst.
//   seam strength per cm = (25 + 25 * (spi - 6) / 6) lb  x 4.448 N/lb / 2.54 cm      (6 spi: 44 N/cm, 10 spi: 73 N/cm, 12 spi: 88 N/cm)
// NOT CHECKED: those numbers are one supplier's estimate, for one thread; real seams vary with thread, cloth and needle (logged).
//
//   const machine = sewingMachine({ stitch: 2.5 })                     the machine, set to a stitch length (mm)
//   const seam = machine.sew(world, a, b, from, to, { reach })         sew cloth a to cloth b along the line from -> to (where they lie
//                                                                      together now). a may be b (a hem, a fold sewn down, a tube closed).
//   seam.report() -> { stitches, cm, strengthN, mostPullN, broken }    before world.finalize()? no: after the cloths are made, from drive()
//                                                                      once they lie where they should be sewn (like pin and glue).
const LB = 4.448, IN = 2.54;
export function seamStrengthPerCm(stitchMm) { const spi = 25.4 / stitchMm; return (25 + 25 * (spi - 6) / 6) * LB / IN; }

class SeamGroup {
  constructor() { this.type = 'seam'; this.name = 'seam'; this.st = []; this.enabled = 1; }
  solve(W) { if (!this.enabled) return; const x = W.x, w = W.w, inv = W.invSdt2;
    for (const s of this.st) { if (s.broken) continue; const oa = 3 * s.a, ob = 3 * s.b, ws = w[s.a] + w[s.b]; if (!ws) continue;
      const dx = x[oa] - x[ob], dy = x[oa + 1] - x[ob + 1], dz = x[oa + 2] - x[ob + 2], d = Math.hypot(dx, dy, dz), C = d - s.L; if (C <= 0 || d < 1e-12) continue;   // thread only pulls (a loose seam does not push)
      const pull = C / ws * inv; if (pull > s.most) s.most = pull;
      if (pull > s.strength) { s.broken = 1; continue; }                                                    // the thread snaps here
      const k = C / ws / d; x[oa] -= dx * k * w[s.a]; x[oa + 1] -= dy * k * w[s.a]; x[oa + 2] -= dz * k * w[s.a]; x[ob] += dx * k * w[s.b]; x[ob + 1] += dy * k * w[s.b]; x[ob + 2] += dz * k * w[s.b]; } }
}
export function sewingMachine(o = {}) {
  const stitch = o.stitch ?? 2.5, perCm = seamStrengthPerCm(stitch);
  return { stitch, perCm,
    /** Sew cloth a to cloth b along from -> to. Every point of a within `reach` of the seam line is stitched to the nearest point of b
     *  (and the other way), keeping the gap they have now. Each stitch carries the seam strength of its share of the seam's length. */
    sew(world, a, b, from, to, so = {}) {
      const A = a.body, B = b.body, reach = so.reach ?? 0.012, g = new SeamGroup(), x = world.x;
      const L = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]) || 1e-9, u = [(to[0] - from[0]) / L, (to[1] - from[1]) / L, (to[2] - from[2]) / L];
      const near = (i) => { const q = 3 * i, px = x[q] - from[0], py = x[q + 1] - from[1], pz = x[q + 2] - from[2], t = px * u[0] + py * u[1] + pz * u[2]; if (t < -reach || t > L + reach) return null;
        const d = Math.hypot(px - t * u[0], py - t * u[1], pz - t * u[2]); return d <= reach ? t : null; };
      const along = (body) => { const out = []; for (let i = body.p0; i < body.p0 + body.n; i++) { const t = near(i); if (t != null) out.push([i, t]); } return out; };
      const pa = along(A), pb = along(B), seen = new Set();
      const link = (p, others) => { for (const [i, t] of p) { let best = null, bd = 1e9; for (const [j] of others) { if (j === i) continue; const d = Math.hypot(x[3 * i] - x[3 * j], x[3 * i + 1] - x[3 * j + 1], x[3 * i + 2] - x[3 * j + 2]); if (d < bd) { bd = d; best = j; } }
        if (best == null || bd > 2 * reach) continue; const key = Math.min(i, best) + ':' + Math.max(i, best); if (seen.has(key)) continue; seen.add(key); g.st.push({ a: i, b: best, L: bd, t, strength: 0, most: 0, broken: 0 }); } };
      link(pa, pb); if (A !== B) link(pb, pa);
      const share = (L * 100) / Math.max(1, g.st.length); for (const s of g.st) s.strength = perCm * share;   // each stitch here stands for share cm of real stitches
      B.groups.push(g);
      return { group: g, stitches: g.st.length, realStitches: Math.round(L * 1000 / stitch), cm: +(L * 100).toFixed(1), strengthN: Math.round(perCm * L * 100),
        report() { const st = g.st; return { stitches: st.length, realStitches: Math.round(L * 1000 / stitch), cm: +(L * 100).toFixed(1), strengthN: Math.round(perCm * L * 100), mostPullN: Math.round(st.reduce((m, s) => Math.max(m, s.most), 0)), broken: st.filter(s => s.broken).length }; },
        unpick() { g.st.length = 0; } }; },
  };
}
