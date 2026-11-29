
// The process (Linton 1955's two-stage tor idea, rebuilt as a field, our own code):
//  1. A block of granite is cut by an orthogonal JOINT set: vertical joints at spacing sx, sz (seeded jitter) and horizontal sheeting joints.
//  2. Water gets in along every joint and rots the rock inward (chemical weathering = diffusion from each joint face). Inside a block bounded
//     by faces at distances d_f, the share of sound rock left after weathering length L = 2 sqrt(D t) is the product of the 1-D diffusion
//     answers: sound(p) = PRODUCT_f erf(d_f / L). (Exact for diffusion into a box from its faces with the far faces far; the product is what
//     makes corners round first: a corner is eaten from 3 sides, an edge from 2, a face from 1.)
//  3. Rock with sound < THRESH (0.75) has become grus (loose sand) and is WASHED OUT. What is left = the corestones: rounded blocks, stacked.
//  4. With the grus gone the stones SETTLE straight down onto the one below (along each stone's centre line: the gap = the two rinds).
// Nothing here is a look dial: joint spacing + weathering length make the shape. Numbers: Chatilda's SPECS (granite joints); until then GUESS.
//   const T = tor({ at:[x,y,z], cols:3, rows:2, layers:3, sx:1.4, sz:1.6, sy:[0.9,1.1,1.4], L:0.33, seed })  -> SDF object { box, dist(p), stoneOf(p) }
export const APERTURE_K = +(process.env.TOR_APERTURE_K ?? 0.1);   // aperture of a secondary parting / an open sheet or vertical joint: GUESS (round 9; sweep 0.1 and 0.3)
export const SEC_SPACING = 0.13;
export const FROST_UF = +(process.env.FROST_UF ?? 0.97),    FROST_LH = +(process.env.FROST_LH ?? 0.012);   // ROUND 17: fresh-rock floor (GUESS) and Holocene rind length (GUESS; front ~1 cm)   // m, mean spacing of secondary horizontal joints on Dartmoor summit tors (Ehlen 1994, quoted in GCR vol. 14 'granite landforms'): SOURCED
export const THRESH = 0.75;   // rock turns to grus once ~25% of it has rotted. FITTED BY EYE (round 2 label, Grak): 0.5 rotted thin sheets away, 0.9 made hay bales, 0.75 looked like stone
export function erf(x) { const s = x < 0 ? -1 : 1; x = Math.abs(x); const t = 1 / (1 + 0.3275911 * x);   // Abramowitz & Stegun 7.1.26
  return s * (1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x)); }
const ERFINV_T = 0.8134;   // erfinv(0.75): the front sits 0.81 L in from a lone face
function rng(seed) { let s = (seed >>> 0) || 1; return () => ((s = (Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x297a2d39) >>> 0) / 4294967296); }

/** a stone: cell [x0,x1]x[y0,y1]x[z0,z1] with weathering length L, dropped by `drop` m. Optional rotation (loose boulders) */
// ROUND 2 (Grak 1): joints are not a perfect grid. Each block's frame turns a little (yaw +-5 deg, dip +-3 deg: the sourced sets are only
// "roughly at right angles"), its rot depth L varies x0.6-1.4 (how open its joints were), ~1 in 4 blocks carries an inner joint (a split) the water
// also got into, and the surface carries the differential weathering of its minerals: quartz grains stand proud ~1 mm, rotted feldspar/biotite
// clusters leave ~1 cm pits (granular disintegration). Relief amplitude GUESS; WHERE comes from the same grain mosaic the colour uses.
const H3 = (x, y, z, s) => { let h = (Math.imul(x | 0, 73856093) ^ Math.imul(y | 0, 19349663) ^ Math.imul(z | 0, 83492791) ^ Math.imul(s | 0, 2654435761)) >>> 0; h = Math.imul(h ^ (h >>> 13), 0x5bd1e995) >>> 0; h = (h ^ (h >>> 15)) >>> 0; return h / 4294967296; };   // ROUND 5 fix: the last xor made it signed (values -0.5..0.5): rounds 2-4's '30% quartz' was ~80% and the pits 68%
function cellNoise(p, size, seed) { const gx = Math.floor(p[0] / size), gy = Math.floor(p[1] / size), gz = Math.floor(p[2] / size); let best = 9, hb = 0, second = 9;
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) { const dx = (gx + a + H3(gx + a, gy + b, gz + c, seed)) * size - p[0], dy = (gy + b + H3(gx + a, gy + b, gz + c, seed + 1)) * size - p[1], dz = (gz + c + H3(gx + a, gy + b, gz + c, seed + 2)) * size - p[2], d2 = dx * dx + dy * dy + dz * dz;
    if (d2 < best) { second = best; best = d2; hb = H3(gx + a, gy + b, gz + c, seed + 3); } else if (d2 < second) second = d2; }
  return [hb, Math.sqrt(best) / size, Math.sqrt(second) / size]; }
// ROUND 5 (Grak 2, "golf-ball pits"): a pit is where a weak cluster (biotite/feldspar) rotted out and the hollow then held water and grew
// (granular disintegration feeds itself). Pits START at different times and grow at different speeds, so their sizes spread (log-normal), the
// big ones merge, and some are pans. Three seeding scales (2 / 5 / 10 cm cells, 35 / 18 / 5% of cells seeded), radius = cell x 0.42 x e^(0.55 N)
// (<= 0.95 cell), depth 0.3 r, soft rim (first crop: 0.45 r hard-rimmed bowls read as moon craters). All GUESS; what makes the spread is the growth story, not a dial for "size CV".
export const PIT_SCALES = [[0.02, 0.35, 41], [0.05, 0.18, 51], [0.10, 0.05, 61]];
export function pitAt(p, sc, prob, seed, out) {   // the deepest pit of one scale at p: -> depth (m, <= 0); out (optional) gets [cx,cy,cz,r]
  const gx = Math.floor(p[0] / sc), gy = Math.floor(p[1] / sc), gz = Math.floor(p[2] / sc); let best = 0;
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) { const i = gx + a, j = gy + b, k = gz + c;
    if (H3(i, j, k, seed) >= prob) continue;
    const nn = H3(i, j, k, seed + 4) + H3(i, j, k, seed + 5) + H3(i, j, k, seed + 6) - 1.5, r = Math.min(0.95, 0.42 * Math.exp(0.55 * nn * 2)) * sc;   // ~N(0,1) from 3 uniforms
    const dx = (i + H3(i, j, k, seed + 1)) * sc - p[0], dy = (j + H3(i, j, k, seed + 2)) * sc - p[1], dz = (k + H3(i, j, k, seed + 3)) * sc - p[2], d2 = dx * dx + dy * dy + dz * dz;
    if (d2 >= r * r) continue; const q = 1 - d2 / (r * r), dep = -0.3 * r * q * q; /* a soft-rimmed bowl (the rim crumbles first): no crater lip */ if (dep < best) { best = dep; if (out) { out[0] = p[0] + dx; out[1] = p[1] + dy; out[2] = p[2] + dz; out[3] = r; } } }
  return best; }
export function relief(p) {   // metres the surface stands out (+) or is eaten in (-) by its minerals
  const [g, d1] = cellNoise(p, 0.004, 11), quartz = g < 0.30 ? 0.0009 * (1 - d1) : 0;          // quartz grains (30%) proud ~1 mm
  let pit = 0; for (const [sc, pr, sd] of PIT_SCALES) pit = Math.min(pit, pitAt(p, sc, pr, sd));   // overlapping pits merge (the deepest wins)
  const [k, f1] = cellNoise(p, 0.12, 31), lump = (k - 0.5) * 0.012 * (1 - f1 * 0.5);             // decimetre lumps: uneven rot of the rind
  return quartz + pit + lump; }
function local(s, p) { const x = p[0] - s.m[0], y = p[1] + s.drop - s.m[1], z = p[2] - s.m[2], c = s.rot[0], sn = s.rot[1], ct = s.rot[2], st = s.rot[3];
  const x1 = c * x - sn * z, z1 = sn * x + c * z, y1 = ct * y - st * x1, x2 = st * y + ct * x1; return [x2 + s.m[0], y1 + s.m[1], z1 + s.m[2]]; }
// ROUND 5 (Grak 2, "loaves"): the faces that make a slab are the SHEET JOINTS, and sheet joints are wavy (LOOKS: +-20-30% of the slab), dip
// together (the stack leans) and are shared: one slab's top is the next one's bottom. Each joint is a surface y = level + wave(x,z) + dip.
// The rot is not the same from every face: the joint BELOW a slab holds water (it wicks in and sits there), the top dries first, so the
// bottom rots deeper (L x 1.45) and the top less (x 0.75): the upper edge is left standing out as a LIP over an undercut (GUESS factors, the
// direction is the wet-time story of process/rock.mjs). Tight secondary PARTINGS parallel to the sheets (every 12-35 cm) rot only a few cm in
// from the side faces: the horizontal RUNNELS (LOOKS). Their depth/spacing GUESS.
function stoneSound(s, p0) { if (s.sh) p0 = [p0[0] - s.sh[0], p0[1], p0[2] - s.sh[1]];
  const p = s.rot ? local(s, p0) : [p0[0], p0[1] + s.drop, p0[2]], x = p[0], y = p[1], z = p[2];
  const yb = s.c[1] + (s.jb ? s.jb(x, z) : 0), yt = s.c[4] + (s.jt ? s.jt(x, z) : 0);
  if (x <= s.c[0] || x >= s.c[3] || y <= yb || y >= yt || z <= s.c[2] || z >= s.c[5]) return 0;
  // ROUND 6 (Grak's audit: the lip factors x1.45 bottom / x0.75 top were GUESSES, and the one source I could read points the other way: Dartmoor
  // summit tors have "rounded upper portions and significantly more angular basal portions" (GCR vol. 14, granite landforms, Great Staple Tor).
  // No source I could read gives a rounding radius per slab thickness: GAP (SOURCES.md). So a sheet face rots with the SAME L as a vertical
  // joint face (no typed factor); the top layers already rot more (L x (1 + 0.08 layer): their longer exposure).
  const Lb = s.L, Lt = s.L;
  let u = erf((x - s.c[0]) / s.L) * erf((s.c[3] - x) / s.L) * erf((y - yb) / Lb) * erf((yt - y) / Lt) * erf((z - s.c[2]) / s.L) * erf((s.c[5] - z) / s.L);
  if (s.split) { const sd = (x - s.m[0]) * s.split[0] + (y - s.m[1]) * s.split[1] + (z - s.m[2]) * s.split[2] - s.split[3]; u *= erf(Math.abs(sd) / (s.L * 0.45)); }   // the inner joint rots in too, more narrowly
  // ROUND 9 (rounding by water): a joint rots as far in as the water it passes lets it. Flow through a crack goes as aperture CUBED (the cubic
  // law: laminar flow between parallel plates, q = (rho g a^3 / 12 mu) J per unit width: textbook physics, Snow 1969; Witherspoon et al. 1980,
  // Water Resources Research 16, 1016). Taking the rind depth as proportional to the water passed (the brief's rule), a secondary parting with
  // aperture k x that of the open sheet/vertical joints rots to L x k^3: it is a JOINT like the others (it splits the sheet), just a tight one.
  // k is GUESS (no aperture or ratio found: GAP): APERTURE_K, overridable for the sweep with TOR_APERTURE_K.
  if (s.part) { const Lp = s.L * APERTURE_K ** 3; if (Lp > 1e-5) { const f = (y - yb) / (yt - yb);
    for (const [fk] of s.part) { const dy = Math.abs(f - fk) * (yt - yb); if (dy < 3 * Lp) u *= erf(dy / Lp); } } }

  // acting recurrently throughout Pleistocene times"). Once stripped, every exposed sheet is split into plates by its partings. In the cold
  // stages ice wedges open the cracks; a plate column whose rock is no longer fresh (rotted fraction > 1 - FROST_UF: the deep-weathering rind)
  // is frost-shattered and falls away as clitter; fresh rock stays. The plate breaks WHOLE between its partings, so what is left is bounded by
  // parting planes (flat tops) and steep break faces (sharp arrises), not by the rind's rounded isosurface. Frost is not rate-limited here:
  // cycles x opening per cycle (GUESS, see SOURCES/GAPS) exceed the rind thickness many times over within one cold stage. Then the Holocene
  // (11.7 kyr) grows a fresh rind of depth FROST_LH on the new faces: that rounds the new arrises at that scale only.
  if (s.frost) { const hs = erf((x - s.c[0]) / s.L) * erf((s.c[3] - x) / s.L) * erf((z - s.c[2]) / s.L) * erf((s.c[5] - z) / s.L);
    const f = (y - yb) / (yt - yb); let flo = 0, fhi = 1; if (s.part) for (const [fk] of s.part) { if (fk <= f && fk > flo) flo = fk; if (fk > f && fk < fhi) fhi = fk; }
    const ym = yb + (flo + fhi) / 2 * (yt - yb), uc = hs * erf((ym - yb) / Lb) * erf((yt - ym) / Lt), w = FROST_LH * 1.5 / s.L;
    u = Math.min(u, THRESH + 0.3 * erf((uc - FROST_UF) / w)); }
  if (u > Math.max(0.4, THRESH - 0.035 / s.L) && u < THRESH + 0.035 / s.L && s.relief !== false) u += relief(p0) * 0.58 / s.L * 1.6;   // mm of relief -> sound-field units (front slope ~0.58/L x the other factors). ROUND 5 speed: relief (<= ~3.5 cm) moves u by <= 0.035/L, so it only matters that close to the 0.75 surface (and u > 0.4 as before)
  return u; }

/** ROUND 18: which plate of which sheet a point belongs to (same coordinates as stoneSound): -> plate index (0 = lowest) or -1 outside */
export function plateOf(s, p0) { if (s.sh) p0 = [p0[0] - s.sh[0], p0[1], p0[2] - s.sh[1]];
  const p = s.rot ? local(s, p0) : [p0[0], p0[1] + s.drop, p0[2]], x = p[0], y = p[1], z = p[2];
  const yb = s.c[1] + (s.jb ? s.jb(x, z) : 0), yt = s.c[4] + (s.jt ? s.jt(x, z) : 0); if (y <= yb || y >= yt) return -1;
  const f = (y - yb) / (yt - yb); let k = 0; if (s.part) for (const [fk] of s.part) if (fk <= f) k++; return k; }
function stoneBound(s, p, uKnown) { // eslint-disable-line   // a lower bound on the distance to this stone's surface
  const dm = s.L * ERFINV_T, P0 = p; if (s.sh) p = [p[0] - s.sh[0], p[1], p[2] - s.sh[1]]; const q = s.rot ? local(s, p) : [p[0], p[1] + s.drop, p[2]], y = q[1]; p = q;
  const A = s.amp || 0, qx = Math.max(s.c[0] + dm - p[0], p[0] - s.c[3] + dm), qy = Math.max(s.c[1] - A + dm - y, y - s.c[4] - A + dm), qz = Math.max(s.c[2] + dm - p[2], p[2] - s.c[5] + dm);
  const box = Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - 0.02;   // relief can stand ~2 cm proud
  const u = uKnown ?? stoneSound(s, P0), lip = (THRESH - u) / (s.frost ? Math.max(8 / s.L, 0.6 / FROST_LH) : 8 / s.L);   // (the frost cut is steeper: its own bound)   // (ROUND 5 speed: dist() hands in the u it already has)   // a steeper bound: the relief adds slope
  return Math.max(box, lip);
}

export function tor(o) {
  const r = rng(o.seed ?? 7), [X, Y, Z] = o.at, cols = o.cols ?? 3, rows = o.rows ?? 2, sx = o.sx ?? 1.4, sz = o.sz ?? 1.6, sy = o.sy ?? [1.0, 1.2, 1.5];
  const xs = [X - cols * sx / 2]; for (let i = 0; i < cols; i++) xs.push(xs[i] + sx * (o.cell ? 1 : 0.7 + 0.6 * r()));   // o.cell: exact cells (ROUND 8 moor: the joints were already cut)
  const zs = [Z - rows * sz / 2]; for (let i = 0; i < rows; i++) zs.push(zs[i] + sz * (o.cell ? 1 : 0.7 + 0.6 * r()));
  const stones = [], columns = [];
  // ROUND 5: the sheet joints. One dip for the whole tor (the sheets follow the old land surface: 5-9 deg, GUESS) + each joint's own waves
  // (3 sines, wavelengths 1.2-3.5 m, each 0.2-0.35 x (0.2 of the first slab) so the peak sum is ~0.15-0.2 of a slab: LOOKED +-20-30%). jf(col, level) -> a function y-offset(x,z).
  const r5 = rng((o.seed ?? 7) * 31 + 5), dipA = (5 + 4 * r5()) * Math.PI / 180, dipD = r5() * 2 * Math.PI, tdx = Math.tan(dipA) * Math.cos(dipD), tdz = Math.tan(dipA) * Math.sin(dipD);
  const jcache = new Map(), jf = (key, amp) => { if (jcache.has(key)) return jcache.get(key); const rj = rng((o.seed ?? 7) * 977 + key * 131 + 3), w = [];
    for (let i = 0; i < 3; i++) { const lam = 1.2 + 2.3 * rj(), th = rj() * 2 * Math.PI; w.push([Math.cos(th) * 2 * Math.PI / lam, Math.sin(th) * 2 * Math.PI / lam, rj() * 6.283, amp * (0.2 + 0.15 * rj())]); }
    const f = (x, z) => (x - X) * tdx + (z - Z) * tdz + w[0][3] * Math.sin(w[0][0] * x + w[0][1] * z + w[0][2]) + w[1][3] * Math.sin(w[1][0] * x + w[1][1] * z + w[1][2]) + w[2][3] * Math.sin(w[2][0] * x + w[2][1] * z + w[2][2]);
    jcache.set(key, f); return f; };
  const halfW = Math.max(cols * sx, rows * sz) * 0.75, dipMax = Math.tan(dipA) * halfW;
  // the stack LEANS: each layer settled a little further toward the dip direction as the grus under its low side washed out (3-7 cm a layer, GUESS)
  const leanStep = 0.03 + 0.04 * r5();   // (own random stream: the round-4 layout of every block is kept)
  for (let i = 0; i < cols; i++) for (let k = 0; k < rows; k++) {
    const cx = (xs[i] + xs[i + 1]) / 2, cz = (zs[k] + zs[k + 1]) / 2, dd = Math.hypot((cx - X) / (cols * sx / 2 + 0.3), (cz - Z) / (rows * sz / 2 + 0.3));
    const nLay = o.sheets ? o.sheets.length : Math.max(1, Math.round((o.layers ?? 3) * (1 - 0.6 * dd * dd) + (r() - 0.5)));   // a dome: fewer layers out at the edge (ROUND 8: o.sheets = the moor's own surviving sheets, one column)
    const col = []; let y = Y, drop = 0, prevTop = 0;
    for (let l = 0; l < nLay; l++) { const h = o.sheets ? o.sheets[l] : sy[Math.min(l, sy.length - 1)] * (0.8 + 0.4 * r()), L = o.Ls ? o.Ls[l] : (o.L ?? 0.33) * (0.6 + 0.8 * r()) * (1 + 0.08 * l);   // higher = more exposed, a little more rotted
      const dm = L * ERFINV_T; if (l > 0) drop += prevTop + dm;   // settle onto the one below (its top rind + my bottom rind)
      const j = () => (r() - 0.5) * 0.16;   // a joint is not a perfect plane: each face of each block wanders +-8 cm (GUESS)
      const s = { c: [xs[i] + Math.abs(j()), y, zs[k] + Math.abs(j()), xs[i + 1] - Math.abs(j()), y + h, zs[k + 1] - Math.abs(j())], L, drop, id: stones.length, col: columns.length, layer: l };
      s.m = [(s.c[0] + s.c[3]) / 2, (s.c[1] + s.c[4]) / 2, (s.c[2] + s.c[5]) / 2]; { const yw = (r() - 0.5) * 0.17, dp = (r() - 0.5) * 0.10; s.rot = [Math.cos(yw), Math.sin(yw), Math.cos(dp), Math.sin(dp)]; }
      if (r() < 0.25) { const a = r() * Math.PI, b = (r() - 0.5) * 1.2, n = [Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b)]; s.split = [...n, (r() - 0.5) * 0.4]; }
      const sjA = 0.2 * (o.sheets ? o.sheets.reduce((a, b) => a + b, 0) / o.sheets.length : (sy[0] ?? 1.4));   // joint wave amplitude ~0.2 of a slab (LOOKED band)
      s.jb = jf(columns.length * 16 + l, sjA); s.jt = jf(columns.length * 16 + l + 1, sjA); s.amp = sjA * 1.0 + dipMax + 0.05;
      if (l > 0) s.sh = [l * leanStep * Math.cos(dipD), l * leanStep * Math.sin(dipD)];
      s.part = []; for (let f = -Math.log(1 - r5()) * SEC_SPACING / h; f < 1; f += -Math.log(1 - r5()) * SEC_SPACING / h) s.part.push([f, 0.03 + 0.06 * r5(), 0.025 + 0.025 * r5()]);
      // ROUND 6: secondary horizontal joints where the source puts them: MEAN SPACING 13 cm (Ehlen 1994, Dartmoor summit tors, via GCR vol. 14:
      // SOURCED); placed as a Poisson process along the slab (exponential gaps: the neutral assumption, GUESS: no spacing distribution found).
      // Their depth (2-5 cm) and width stay GUESS (GAP: not found).
      if (o.frost) s.frost = true;
      stones.push(s); col.push(s); y += h; prevTop = dm; }
    columns.push({ x0: xs[i], x1: xs[i + 1], z0: zs[k], z1: zs[k + 1], stones: col }); }
  const Lmin = Math.min(...stones.map(s => s.L));
  let top = -1e9; for (const s of stones) top = Math.max(top, s.c[4] - s.drop + s.amp);
  const shMax = (stones.reduce((m, s) => Math.max(m, s.layer), 0)) * leanStep;
  const box = [xs[0] - shMax, Y - 0.2 - dipMax, zs[0] - shMax, xs[cols] + shMax, top + 0.05, zs[rows] + shMax];
  // a leaning stone can lean past its own column's joint plane by up to shMax: look it up in its own column with the shift taken out, and
  // check the neighbours too (the lean is small, so the neighbouring column is the only other candidate)
  const colAt = (x, z) => { for (const c of columns) if (x >= c.x0 && x < c.x1 && z >= c.z0 && z < c.z1) return c; return null; };
  const colsNear = p => { const out = []; for (const c of columns) if (p[0] >= c.x0 - shMax && p[0] < c.x1 + shMax && p[2] >= c.z0 - shMax && p[2] < c.z1 + shMax) out.push(c); return out; };
  const colOf = p => colAt(p[0], p[2]);
  function dist(p) { const cs = colsNear(p); if (!cs.length) return 0.05;
    let d = Math.max(0.02, 0.6 * Lmin * ERFINV_T - 0.04);   // columns NOT near enough to be in cs are >= shMax away, so their stones are at least most of a (thinnest) rind off.
    // (ROUND 5 fix: the first version took the joint-plane distance minus the lean, which went NEGATIVE on the 5-layer tor B: the tracer stopped on
    // empty air and tor B rendered as a black box in the first round-5 final.)
    for (const c of cs) for (const s of c.stones) { const u = stoneSound(s, p); if (u > THRESH) { return -0.001 * (u - THRESH); } d = Math.min(d, stoneBound(s, p, u)); }
    return d; }
  function stoneOf(p) { let best = null, bu = -1; for (const c of colsNear(p)) for (const s of c.stones) { const u = stoneSound(s, p); if (u > bu) { bu = u; best = s; } } return best; }
  const field = p => { let u = 0; for (const c of colsNear(p)) for (const s of c.stones) u = Math.max(u, stoneSound(s, p)); return u; };
  return { box, dist, field, stoneOf, stones, kind: 'tor', maxSteps: 500 };
}

/** one loose corestone that rolled off a tor: a single cell, turned (yaw, tilt), sitting on the ground, sunk `sink` of its height */
export function boulder(o) {
  const [w, h, d] = o.size, L = o.L ?? 0.3, yaw = o.yaw ?? 0, tilt = o.tilt ?? 0, cy = Math.cos(yaw), sy = Math.sin(yaw), ct = Math.cos(tilt), st = Math.sin(tilt);
  const s = { c: [-w / 2, -h / 2, -d / 2, w / 2, h / 2, d / 2], L, drop: 0, id: o.id ?? 0 };
  const dm = L * ERFINV_T, rest = h / 2 - dm, c = [o.at[0], o.at[1] + rest - (o.sink ?? 0.15) * (h - 2 * dm), o.at[2]];
  const toLocal = p => { const x = p[0] - c[0], y = p[1] - c[1], z = p[2] - c[2], x1 = cy * x - sy * z, z1 = sy * x + cy * z; return [x1, ct * y - st * z1, st * y + ct * z1]; };
  const R = Math.hypot(w, h, d) / 2;
  return { box: [c[0] - R, c[1] - R, c[2] - R, c[0] + R, c[1] + R, c[2] + R], kind: 'tor', stones: [s], maxSteps: 300,
    dist(p) { const q = toLocal(p), u = stoneSound(s, q); if (u > THRESH) return -0.001; return stoneBound(s, q, u); },
    field(p) { return stoneSound(s, toLocal(p)); }, stoneOf() { return s; }, toLocal, centre: c };
}
