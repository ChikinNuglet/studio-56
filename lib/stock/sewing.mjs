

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

/** THE THREAD a seam is sewn with (round 2, Dec 2: the checker caught a "cotton" seam whose numbers are a core-spun POLYESTER thread's).
 *  A seam names its thread; only a thread with a sourced seam table is on the shelf. 100% cotton sewing thread: no seam table found (GAP). */
export const THREADS = { 'T-24 core-spun polyester/cotton': { lb: 2.8, is: 'SOURCED', src: 'American & Efird seam-engineering bulletin: T-24 core-spun (polyester core, cotton wrap) 2.8 lb; the seamStrengthPerCm table is for this thread' },

  'cotton tex 40 (soft)': { lb: 1.8, is: 'SOURCED', src: 'A-A-52094 Thread, Cotton, Table I (Type I/II machine thread, soft and glazed finish): tex 40, ticket 50, 3 ply, breaking strength 1.8 lb MINIMUM' },
  'cotton tex 40 (mercerized)': { lb: 2.6, is: 'SOURCED', src: 'A-A-52094 Thread, Cotton, Table II (Type III machine thread, mercerized finish): tex 40, ticket 0, 3 ply, breaking strength 2.6 lb MINIMUM' } };
/** names the teddy runs used for the T-24 thread (they all mean the one sourced row; any other name is refused) */
export const THREAD_NAMES = { 'T-24': 'T-24 core-spun polyester/cotton', 'T-24 core-spun': 'T-24 core-spun polyester/cotton' };
export const threadOf = name => { const k = THREADS[name] ? name : THREAD_NAMES[name]; return k ? { name: k, ...THREADS[k] } : null; };
/** seam strength per cm for a stitch length and a thread on the shelf: A&E 301 lockstitch, scaled by the thread's strength (A&E: SPI x lb x 1.5) */
export function seamPerCm(stitchMm, thread = 'T-24 core-spun polyester/cotton') { const t = threadOf(thread); if (!t) throw new Error(`sewing: thread "${thread}" not on the shelf`); return seamStrengthPerCm(stitchMm) * t.lb / THREADS['T-24 core-spun polyester/cotton'].lb; }
export function stitchRigid(R, a, b, o) {
  const TH = threadOf(o.thread); if (!TH) throw new Error(`sewing.stitchRigid: thread "${o.thread}" has no sourced seam strength on the shelf (THREADS: ${Object.keys(THREADS).join(', ')}; also the names ${Object.keys(THREAD_NAMES).join(', ')})`);
  const L = Math.hypot(o.to[0] - o.from[0], o.to[1] - o.from[1], o.to[2] - o.from[2]), n = Math.max(1, Math.round(L * 1000 / o.stitch)), per = seamPerCm(o.stitch, TH.name) * o.stitch / 10;   // Dec 2: by the thread's own strength
  const e1 = [0, 1, 2].map(k => (o.to[k] - o.from[k]) / L), at = [0, 1, 2].map(k => (o.from[k] + o.to[k]) / 2), wRow = o.stitch / 1000, Lst = 0.001;
  const kStitch = per / 0.001, G = n * kStitch * Lst / (L * wRow);   // the row's shear stiffness = n stitches each per / 1 mm
  const st = []; for (let i = 0; i < n; i++) st.push({ x: (i + 0.5) * L / n - L / 2, broken: false, when: -1, most: 0, force: 0 });
  const j = { kind: 'stitch', name: o.name || 'seam', thread: TH.name, threadSrc: TH.src, a, b, stitches: st, perStitch: per, strength: per * n, n, stitchMm: o.stitch, weld: null,
    get broken() { return st.filter(s => s.broken).length; }, get out() { return this.weld ? this.weld.broken : false; },
    get when() { return this.weld && this.weld.broken ? this.weld.when : -1; },
    get first() { let w = Infinity; for (const s of st) if (s.broken) w = Math.min(w, s.when); return w === Infinity ? -1 : w; } };
  // the bolt-group share, every substep after the bond's force is known; returns a reason when the last stitch has gone
  const check = (wd, t) => {
    const Fn = wd.force[0], F1 = wd.force[1], F2 = wd.force[2], Tq = wd.moment[0], M2 = wd.moment[2];
    for (;;) { const alive = st.filter(s => !s.broken), na = alive.length; if (!na) return `all ${n} stitches snapped`;
      let c = 0; for (const s of alive) c += s.x; c /= na; let I = 0; for (const s of alive) I += (s.x - c) * (s.x - c);
      const Tc = Tq - c * F2, Mc = M2 + c * Fn; let worst = null, wf = 0;
      for (const s of alive) { const d = s.x - c, s2 = F2 / na + (I > 0 ? Tc * d / I : 0), sn = Fn / na + (I > 0 ? Mc * d / I : 0), f = Math.sqrt((F1 / na) ** 2 + s2 * s2 + Math.max(0, sn) ** 2);
        s.force = f; if (f > s.most) s.most = f; if (f > wf) { wf = f; worst = s; } }
      if (wf <= per) return null; worst.broken = true; worst.when = t; } };
  j.weld = R.weld(a, b, { at, normal: o.normal, e1, face: [L, wRow], E: 2.6 * G, G, L: Lst, ft: Infinity, fs: Infinity, shearPeak: 1, name: j.name, tag: 'seam', check });
  return j;
}
