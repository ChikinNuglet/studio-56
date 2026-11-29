

//
// ONE DIAL: the Beaufort number, 0 calm .. 3 gentle breeze .. 5 fresh breeze .. 8 gale .. 10 storm .. 12 hurricane (fractions allowed).
// Everything else comes from real air: the speed from the WMO formula, how it slows near the ground from the log law, its gusts from a
// measured turbulence spectrum, and its PUSH from drag, F = 0.5 rho Cd A U^2. Nothing is pushed by a made-up number.
//
//   import { windOn, beaufort, drag, CD, treeSway, rainIn, crossWind } from '<stock>/wind.mjs';
//   const W = windOn(world, 'gale', { dir: [1, 0, 0], terrain: 'open', seed: 3 });   // installs the wind in that World (before or after finalize)
//   const flag = make(world, 'cotton', sheet, { coarse: null, pin, wind: 1 });       // fabric MUST be made with wind: 1 (keeps its triangles)
//   W.cloth(flag);                       // real drag on it: no fake air drag, true gravity (works with wet.mjs soak() after it)
//   const box = T.box({...}); W.rigid(box, { Cd: 1.05 });   // a touch.mjs rigid box gets pushed (slides, tips, blows over)
//   world.simulateTo(t, k => W.drive(k));                     // call W.drive(k) inside your drive every frame
//   W.speed(t, x, y)                     // the wind (m/s, along dir) at song time t, at x along the wind, y metres above the ground
//   treeSway(tree({...}), 'storm')       // a moulded tree's sway (bend at the top over time) + bend(P, q) for its mesh
//   rainIn(W, rain({...}))               // drops that catch the wind with their own lag;  crossWind(room, W) feeds a gas.mjs room
//
// NOT CHANGED: the engine (physics/src/world.mjs). windOn() replaces wind() on that one World object only (the instance), and sets each

import { MATERIALS } from './materials.mjs';

export const RHO_AIR = 1.204;            // kg/m3, dry air at 20 C (the shelf's AIR.rho20 in gas.mjs)
export const WIND_SOURCE = 'the studio research notes (not shipped)';

// ---- THE BEAUFORT SCALE (WMO; m/s bands from the MeteoSwiss WMO-based table, Nov 2023). Land signs paraphrased short. ----
export const BEAUFORT = [
  { n: 0, name: 'calm', lo: 0.0, hi: 0.2, land: 'smoke rises straight up' },
  { n: 1, name: 'light air', lo: 0.3, hi: 1.5, land: 'smoke drifts; vanes do not turn' },
  { n: 2, name: 'light breeze', lo: 1.6, hi: 3.3, land: 'wind felt on the face, leaves rustle, vanes turn' },
  { n: 3, name: 'gentle breeze', lo: 3.4, hi: 5.4, land: 'leaves and small twigs always moving, light flags extended' },
  { n: 4, name: 'moderate breeze', lo: 5.5, hi: 7.9, land: 'dust and loose paper lift, small branches move' },
  { n: 5, name: 'fresh breeze', lo: 8.0, hi: 10.7, land: 'small trees in leaf begin to sway' },
  { n: 6, name: 'strong breeze', lo: 10.8, hi: 13.8, land: 'large branches move, wires whistle, umbrellas hard to use' },
  { n: 7, name: 'near gale', lo: 13.9, hi: 17.1, land: 'whole trees in motion, hard to walk against' },
  { n: 8, name: 'gale', lo: 17.2, hi: 20.7, land: 'twigs break off trees, walking is hard' },
  { n: 9, name: 'strong gale', lo: 20.8, hi: 24.4, land: 'slight damage to buildings, tiles blown off' },
  { n: 10, name: 'storm', lo: 24.5, hi: 28.4, land: 'trees uprooted, considerable damage' },
  { n: 11, name: 'violent storm', lo: 28.5, hi: 32.6, land: 'widespread damage' },
  { n: 12, name: 'hurricane force', lo: 32.7, hi: Infinity, land: 'devastation' },
];
export const MARKS = { calm: 0, 'light air': 1, 'light breeze': 2, breeze: 3, 'gentle breeze': 3, 'moderate breeze': 4, 'fresh breeze': 5,
  'strong breeze': 6, 'near gale': 7, gale: 8, 'strong gale': 9, storm: 10, 'violent storm': 11, hurricane: 12 };
/** the WMO empirical relation: v = 0.836 B^(3/2) m/s, at 10 m above open ground */
export const beaufortSpeed = B => 0.836 * Math.pow(Math.max(0, B), 1.5);
export const beaufortOf = v => Math.pow(Math.max(0, v) / 0.836, 2 / 3);
/** THE DIAL: a number 0..12 or a mark name -> { B, U10 (m/s at 10 m), name, land } */
export function beaufort(d) {
  const B = typeof d === 'number' ? Math.max(0, Math.min(12, d)) : MARKS[d];
  if (B == null) throw new Error('wind: no mark "' + d + '". Marks: ' + Object.keys(MARKS).join(', '));
  const row = BEAUFORT[Math.min(12, Math.round(B))]; return { B, U10: beaufortSpeed(B), name: row.name, land: row.land };
}

// ---- THE GROUND SLOWS IT (log law). z0 = roughness length; zmin = below it the speed is held (EN 1991-1-4 terrain categories, RECALLED). ----
export const TERRAIN = {
  sea: { z0: 0.003, zmin: 1, note: 'sea, lakes (EN cat 0)' },
  open: { z0: 0.05, zmin: 2, note: 'open country, grass, few obstacles (EN cat II)' },
  village: { z0: 0.3, zmin: 5, note: 'villages, suburbs, hedges and trees (EN cat III)' },
  town: { z0: 1.0, zmin: 10, note: 'town centres, 15% covered by buildings (EN cat IV)' },
};
const terr = t => (typeof t === 'object' ? t : TERRAIN[t || 'open']);
/** mean wind (m/s) at height z (m) when the 10 m wind is U10 over open country (the Beaufort reference) */
export function profile(U10, z, terrain = 'open') {
  const T = terr(terrain), ref = TERRAIN.open, zz = Math.max(z, T.zmin);
  // carry the 10 m open-country wind up to 60 m (where terrains roughly agree; a simple blending height, ESTIMATE), then down over this terrain
  const Ug = U10 * Math.log(60 / ref.z0) / Math.log(10 / ref.z0);
  return Ug * Math.log(zz / T.z0) / Math.log(60 / T.z0);
}
/** turbulence intensity I = sigma_u / U = 1 / ln(z / z0) (EN 1991-1-4, k_I = 1, flat ground) */
export const intensity = (z, terrain = 'open') => { const T = terr(terrain); return 1 / Math.log(Math.max(z, T.zmin) / T.z0); };
/** gust length scale L(z) = 300 (z / 200)^(0.67 + 0.05 ln z0) m (EN 1991-1-4 Annex B, RECALLED) */
export const lengthScale = (z, terrain = 'open') => { const T = terr(terrain); return 300 * Math.pow(Math.max(z, T.zmin) / 200, 0.67 + 0.05 * Math.log(T.z0)); };
/** the gust spectrum, f S(f) / sigma^2 = 6.8 x / (1 + 10.2 x)^(5/3), x = f L / U (EN 1991-1-4 Annex B, a Kaimal / von Karman shape) */
export const spectrum = (f, U, L) => { const x = f * L / U; return 6.8 * x / Math.pow(1 + 10.2 * x, 5 / 3); };
/** the peak gust over 10 minutes, from the peak velocity pressure q_p = (1 + 7 I) q_mean (EN 1991-1-4 4.5) */
export const peakGust = (U, I) => U * Math.sqrt(1 + 7 * I);

// ---- DRAG ----
/** drag coefficients (reference area = the face the wind sees). Sources in RESEARCH.md. */
export const CD = {
  'flat plate': 1.17,       // square plate face-on (Hoerner, as quoted by Wikipedia and Engineering ToolBox; NASA's sheet says 1.28)
  cube: 1.05,               // face-on (Wikipedia's table; Engineering ToolBox lists 0.8: the sources disagree)
  sphere: 0.47,             // rough or turbulent (Wikipedia; NASA gives a 0.07-0.5 range by Reynolds number)
  cylinder: 1.2,            // long round post across the wind, subcritical (RECALLED, not re-found)
  flag: 0.25,               // a flapping flag's MEAN drag on its area, 0.15-0.35 (paper flags, arXiv 2602.06237): not used as an input, a check
  crown: 0.5,               // a tree crown on its frontal area at low wind before it streamlines (ESTIMATE; see treeSway)
};
/** drag force (N): 0.5 rho Cd A U^2 */
export const drag = (Cd, A, U, rho = RHO_AIR) => 0.5 * rho * Cd * A * U * Math.abs(U);

// ---- GUSTS: a seeded sum of waves with the measured spectrum, carried downwind at the mean speed (Taylor's frozen turbulence) ----
const rngOf = seed => { let s = (Math.abs(Math.floor(seed * 9301 + 49297)) % 233280) || 1; return () => (s = (s * 16807) % 2147483647) / 2147483647; };
/** unit-variance gust series g(t) (mean 0, sd 1), shaped for mean speed U at height z. Deterministic by seed. */
export function gustSeries(U, z, terrain = 'open', seed = 1, n = 40) {
  const L = lengthScale(z, terrain), r = rngOf(seed), f0 = 1 / 1200, f1 = 3, waves = []; let v = 0;
  for (let i = 0; i < n; i++) { const fa = f0 * Math.pow(f1 / f0, i / n), fb = f0 * Math.pow(f1 / f0, (i + 1) / n), f = Math.sqrt(fa * fb), df = fb - fa;
    const varI = spectrum(f, Math.max(U, 0.1), L) / f * df; waves.push({ f: f * (1 + 0.1 * (r() - 0.5)), a: Math.sqrt(2 * varI), ph: 2 * Math.PI * r() }); v += varI; }
  const k = 1 / Math.sqrt(v || 1); for (const w of waves) w.a *= k;   // the band we keep carries all the variance (the rest is < 1%: checked in the test)
  const g = t => { let s = 0; for (const w of waves) s += w.a * Math.cos(2 * Math.PI * w.f * t + w.ph); return s; };
  g.waves = waves; return g;
}

// ---- THE WIND IN A WORLD ----
/**
 * windOn(world, dial, o): the wind blows in this World. dial = Beaufort number or mark. o: dir ([1,0,0]: +x, across the side camera),
 * terrain ('open'), ground (y of the ground, 0), gusts (true), seed, ref (the height the gusts are shaped at, 2 m), steady (true = no gusts).
 * Returns W: { B, U10, name, land, speed(t, x, y), vec(t, x, y, out), cloth(thing, o), rigid(body, o), drive(k), set(dial) }.
 */
export function windOn(world, d, o = {}) {
  const dir = o.dir || [1, 0, 0], dl = Math.hypot(dir[0], dir[1], dir[2]) || 1, D = [dir[0] / dl, dir[1] / dl, dir[2] / dl];
  const terrain = o.terrain || 'open', ground = o.ground ?? 0, ref = o.ref ?? 2;
  const W = { dir: D, terrain, ground, cloths: [], rigids: [], world };
  W.set = dial => { Object.assign(W, beaufort(dial)); const Uref = profile(W.U10, ref, terrain);
    W.sigma = intensity(ref, terrain) * Uref;   // sigma_u is nearly the same at every height near the ground (I x U = U10-ish / ln(10/z0))
    W.g = (o.steady || o.gusts === false) ? (() => 0) : gustSeries(Uref, ref, terrain, o.seed ?? 1); return W; };
  W.set(d);
  /** the wind speed along dir at song time t, x metres along the wind, y metres (world) */
  W.speed = (t, x = 0, y = ref) => { const z = y - ground, U = profile(W.U10, Math.max(0.01, z), terrain); if (U <= 0) return 0;
    return Math.max(0, U + W.sigma * W.g(t - x / Math.max(U, 0.5))); };
  W.vec = (t, along, y, out = [0, 0, 0]) => { const s = W.speed(t, along, y); out[0] = D[0] * s; out[1] = D[1] * s; out[2] = D[2] * s; return out; };
  // the engine asks wind(t, px, py, pz, out) for each cloth (at its middle): answer with the real wind there (this World only)
  world.wind = (t, px, py, pz, out) => { const along = px * D[0] + pz * D[2], s = W.speed(t, along, py); out[0] = D[0] * s; out[1] = D[1] * s; out[2] = D[2] * s; return out; };
  world.windOpts = world.windOpts || { real: true };
  /** real drag on a fabric: pressure on its face 0.5 rho Cn |U| (v_rel . n). Cn = 1.17 (a flat plate face-on). No fake air drag, true gravity. */
  // THE AIR IT CARRIES (added mass): a sheet waving in air has to move the air beside it. For a travelling wave of wavelength lambda that air
  // weighs 2 rho / k per m2 (rho / k each side, k = 2 pi / lambda: potential flow over a wavy sheet, textbook, RECALLED); a flag's waves are
  // lambda = 1.87 L long (paper flags, arXiv 2602.06237). For a 130 g/m2 cotton flag 0.9 m long that air weighs 0.64 kg/m2, five times the cloth.
  // The engine has no added mass, so the cloth's points are made that much heavier and gravity is scaled back so it still WEIGHS its own weight.
  // Call wet.mjs soak() BEFORE W.cloth() (this reads the masses as they are then). c.length = the cloth's size along the wind (default: measured).
  W.cloth = (thing, c = {}) => { const b = thing.body || thing;
    if (!b.aero) throw new Error('wind.cloth: make the fabric with { wind: 1 } so the engine keeps its triangles for the air to push on');
    if (!world.finalized) throw new Error('wind.cloth: call it after world.finalize() (it weighs the cloth as the engine has it)');
    let Lw = c.length; if (Lw == null) { let lo = Infinity, hi = -Infinity; for (let i = 0; i < b.n; i++) { const a = b.rest[3 * i] * D[0] + b.rest[3 * i + 2] * D[2]; lo = Math.min(lo, a); hi = Math.max(hi, a); } Lw = Math.max(0.05, hi - lo); }
    let kg = 0, A = 0; const tris = b.aero.tris, x = b.rest;   // the cloth as made (its rest shape, metres)
    for (let i = b.p0; i < b.p0 + b.n; i++) if (world.w[i] > 0) kg += 1 / world.w[i];
    for (let q = 0; q < tris.length; q += 3) { const a = 3 * tris[q], bb = 3 * tris[q + 1], cc = 3 * tris[q + 2];
      const e1 = [x[bb] - x[a], x[bb + 1] - x[a + 1], x[bb + 2] - x[a + 2]], e2 = [x[cc] - x[a], x[cc + 1] - x[a + 1], x[cc + 2] - x[a + 2]];
      A += 0.5 * Math.hypot(e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]); }
    const ma = c.addedMass === false ? 0 : 2 * RHO_AIR / (2 * Math.PI / (1.87 * Lw)), kgm2 = kg / Math.max(1e-9, A), k = 1 + ma / Math.max(1e-9, kgm2);
    for (let i = b.p0; i < b.p0 + b.n; i++) world.w[i] /= k;
    b.drag = c.damp ?? 0; b.gravity = 1 / k; W.cloths.push({ b, Cn: c.Cd ?? CD['flat plate'], airKgM2: ma, clothKgM2: kgm2, along: Lw });
    W._coef((world.k || 0) / (world.rate || 60)); thing.air = { kgPerM2: +ma.toFixed(3), clothKgPerM2: +kgm2.toFixed(3), along: +Lw.toFixed(3) }; return thing; };
  W._coef = t => { for (const c of W.cloths) { const b = c.b, x = world.x; let mx = 0, my = 0, mz = 0, n = 0;
      if (x && world.finalized) for (let i = b.p0; i < b.p0 + b.n; i++) { mx += x[3 * i]; my += x[3 * i + 1]; mz += x[3 * i + 2]; n++; }
      const s = n && world.finalized ? W.speed(t, (mx * D[0] + mz * D[2]) / n, my / n) : W.speed(t, 0, ref);
      b.aero.coef = 0.5 * RHO_AIR * c.Cn * s; } };
  /** drag on a rigid box or ball from touch.mjs: F = 0.5 rho Cd A_seen |u_rel| u_rel along the wind, at its middle (its weight and the floor's
   *  grip make it slide or tip). A_seen is worked out from how the box is turned right now. */
  W.rigid = (body, c = {}) => { W.rigids.push({ body, Cd: c.Cd ?? (body.shape === 'sphere' ? CD.sphere : CD.cube), A: c.A ?? null }); return body; };
  W._push = (t, dt) => { const S = world.state;
    for (const r of W.rigids) { const b = r.body; if (b.fixed || b.off == null) continue; const o3 = b.off;
      const x = S[o3], y = S[o3 + 1], z = S[o3 + 2], s = W.speed(t, x * D[0] + z * D[2], y);
      const vAlong = S[o3 + 7] * D[0] + S[o3 + 8] * D[1] + S[o3 + 9] * D[2], ur = s - vAlong;
      const A = r.A ?? seenArea(b, S, o3, D), F = drag(r.Cd, A, ur);
      // handed to the rigid solver as an outside force (b.ext, physics/src/rigid.mjs): it is spread over the substeps like gravity. (Round 1 kicked
      // the velocity once a frame: the floor's grip, worked per substep, could only hold 1/20 of the kick, and a box crept at 2 cm/s in a breeze.)
      b.ext = b.ext || new Float64Array(3); b.ext[0] = D[0] * F; b.ext[1] = D[1] * F; b.ext[2] = D[2] * F; r.lastF = F; } };
  /** call every frame inside your drive(k): sets each cloth's drag from the wind now, pushes the rigid bodies */
  W.drive = k => { const t = k / world.rate; if (W.cloths.length) W._coef(t); if (W.rigids.length) W._push(t, 1 / world.rate); };
  return W;
}
// the area of a box the wind sees: sum over its three axes of |axis . wind| x the face across that axis
function seenArea(b, S, o, D) {
  if (b.shape === 'sphere') return Math.PI * b.r * b.r;
  const x = S[o + 3], y = S[o + 4], z = S[o + 5], w = S[o + 6], s = b.size;
  const ax = [1 - 2 * (y * y + z * z), 2 * (x * y + w * z), 2 * (x * z - w * y)], ay = [2 * (x * y - w * z), 1 - 2 * (x * x + z * z), 2 * (y * z + w * x)],
    az = [2 * (x * z + w * y), 2 * (y * z - w * x), 1 - 2 * (x * x + y * y)], dot = a => Math.abs(a[0] * D[0] + a[1] * D[1] + a[2] * D[2]);
  return dot(ax) * s[1] * s[2] + dot(ay) * s[0] * s[2] + dot(az) * s[0] * s[1];
}

// ---- A TREE SWAYS ----
// The moulded tree (tree.mjs) read as cantilevers of green wood (E, density from the shelf): the TRUNK carrying the whole crown, each LIMB
// carrying its share, each BRANCH carrying its share. Each one's first sway frequency by Rayleigh's method with the static-deflection shape
// phi = (xi^4 - 4 xi^3 + 6 xi^2) / 3 (within 0.3% of the textbook uniform-beam answer: tested). Its push: the drag on the leaves it carries,
// 0.5 rho Cd A U^2 up to U_ref, then F ~ U^(2+V) as leaves streamline (Vogel's exponent V, "O(0.1-1)" across species; V = -0.6 and
// U_ref 5 m/s are ESTIMATES). Damping ratio 8.6% in leaf, 3.9% bare (Jackson et al. 2019, Wytham Woods). Leaf mass from LAI (ESTIMATE 5).
export const TREE_WIND = { lai: 5, Cd: CD.crown, Uref: 5, vogel: -0.6, zetaLeaf: 0.086, zetaBare: 0.039, leafFill: 0.5, source: WIND_SOURCE };
const PHI = xi => (xi ** 4 - 4 * xi ** 3 + 6 * xi * xi) / 3;
/** one tapered green-wood cantilever r0 -> r1 over L, extra mass kgTop spread over its outer `spread` share: { f, K, M } (Rayleigh, tip-normalised) */
export function cantilever(E, rho, r0, r1, L, kgOn = 0, spread = 0.5, n = 120) { let K = 0, M = 0; const dy = L / n;
  for (let i = 0; i < n; i++) { const y = (i + 0.5) * dy, xi = y / L, phi = PHI(xi), d2 = 4 * (1 - xi) ** 2 / (L * L), r = r0 + (r1 - r0) * xi;
    K += E * Math.PI * r ** 4 / 4 * d2 * d2 * dy; M += (rho * Math.PI * r * r + (xi >= 1 - spread ? kgOn / (spread * L) : 0)) * phi * phi * dy; }
  return { K, M, f: Math.sqrt(K / M) / (2 * Math.PI) }; }
/** the tree's mechanics: { H (its real top), D, f0, f0bare, parts: { trunk, limb, branch }, area, hc, leafKg, ... } */
export function treeModel(t, o = {}) {
  // the tree's wood as it grows (green): tree.mjs's species -> its green wood (MATERIALS['oak'] is seasoned oak and has no E)
  const woodName = o.wood || ({ oak: 'green oak', beech: 'green beech', ash: 'green ash' }[t.species]) || (MATERIALS[t.species] && MATERIALS[t.species].E ? t.species : 'green oak'), m = MATERIALS[woodName];
  // o.radius: scale every skeleton radius (1 = as moulded). The Windsock found tree.mjs's trunk rule r = 0.022 H + 0.06 reads like a DIAMETER
  // rule (a 12 m dial oak gets a 0.65 m trunk on an 8.4 m tree): radius 0.5 = that rule read as a diameter. Logged as a gap for tree.mjs.
  const rs = o.radius ?? 1, E = m.E, rho = m.density, sk = t.skeleton.map(s => ({ ...s, r0: s.r0 * rs, r1: s.r1 * rs })), tr = sk[0], P = t.leaves.P;
  let xmin = Infinity, xmax = -Infinity, zmin = Infinity, zmax = -Infinity, ytop = 0;
  for (const Q of [t.wood.P, P]) for (let i = 0; i < Q.length; i += 3) { ytop = Math.max(ytop, Q[i + 1]); if (Q[i + 1] < tr.L * 0.9) continue; xmin = Math.min(xmin, Q[i]); xmax = Math.max(xmax, Q[i]); zmin = Math.min(zmin, Q[i + 2]); zmax = Math.max(zmax, Q[i + 2]); }
  const H = o.height ?? ytop, Lt = tr.L, crownH = Math.max(0.5, H - Lt), width = isFinite(xmin) ? xmax - xmin : H * 0.6, depthW = isFinite(zmin) ? zmax - zmin : width;
  // leaves: LAI m2 of leaf per m2 of ground the crown shades. The drawn leaves (a handful baked and copied) are far fewer: not used for weight.
  const shade = Math.PI / 4 * width * depthW, leafArea = o.leafArea ?? (o.lai ?? TREE_WIND.lai) * shade, leafKg = leafArea * MATERIALS['green leaf'].gsm / 1000;
  const area = width * crownH * TREE_WIND.leafFill, hc = Lt + crownH * 0.5;
  const trunkKg = rho * Math.PI * Lt * (tr.r0 * tr.r0 + tr.r0 * tr.r1 + tr.r1 * tr.r1) / 3, crownWood = Math.max(0, t.kg * rs * rs - trunkKg);   // wood weighs as its section
  // the trunk: a cantilever to the fork, the crown (wood + leaves) riding on it, its weight centred crownH/2 above the fork. Seen as one
  // cantilever of the whole height with the crown's mass over its top part (spread = crownH / H). The crown's own stiffness is left out (soft).
  const trunkC = withLeaves => { const kgOn = crownWood + (withLeaves ? leafKg : 0), sp = crownH / H; let K = 0, M = 0; const n = 200, dy = H / n;
    for (let i = 0; i < n; i++) { const y = (i + 0.5) * dy, xi = y / H, phi = PHI(xi), d2 = 4 * (1 - xi) ** 2 / (H * H);
      const r = y <= Lt ? tr.r0 + (tr.r1 - tr.r0) * y / Lt : tr.r1 * Math.max(0.15, 1 - (y - Lt) / crownH);   // above the fork: the limbs' combined section thins out
      K += E * Math.PI * r ** 4 / 4 * d2 * d2 * dy; M += (rho * Math.PI * r * r * (y <= Lt ? 1 : 0) + (xi >= 1 - sp ? kgOn / (sp * H) : 0)) * phi * phi * dy; }
    return { K, M, f: Math.sqrt(K / M) / (2 * Math.PI) }; };
  const on = trunkC(true), off = trunkC(false), byOrder = o2 => sk.filter(s => s.order === o2), parts = { trunk: { n: 1, f: on.f, K: on.K, M: on.M, L: H, sail: area, h: hc } };
  for (const [name, ord] of [['limb', 1], ['branch', 2]]) { const els = byOrder(ord); if (!els.length) continue; const nEl = els.length, avg = k => els.reduce((a, s) => a + s[k], 0) / nEl;
    const r0 = avg('r0'), r1 = avg('r1'), L = avg('L'), share = 1 / nEl, c = cantilever(E, rho, r0, r1, L, leafKg * share, 0.6);
    parts[name] = { n: nEl, r0: +r0.toFixed(3), r1: +r1.toFixed(3), L: +L.toFixed(2), f: c.f, K: c.K, M: c.M, sail: area * share, phiC: PHI(0.7) }; }
  return { H: +H.toFixed(2), Hdial: t.height, D: 2 * tr.r0, trunkKg: Math.round(trunkKg), crownKg: Math.round(crownWood), leafKg: Math.round(leafKg), leafArea: Math.round(leafArea),
    width: +width.toFixed(1), area: +area.toFixed(1), hc, f0: on.f, f0bare: off.f, K: on.K, M: on.M, phiC: PHI(hc / H), E, MOR: m.MOR, wood: woodName, parts };
}
/** the drag (N) on a sail of A m2 of leafy crown at wind U, streamlining past Uref (Vogel). leaves false: bare wood, ~15% of the sail (ESTIMATE). */
export function crownDrag(A, U, leaves = true) { const T = TREE_WIND, a = leaves ? A : A * 0.15;
  return U <= T.Uref ? drag(T.Cd, a, U) : drag(T.Cd, a, T.Uref) * Math.pow(U / T.Uref, 2 + T.vogel); }
/** the bending stress at the trunk's base (MPa) with wind U at the crown */
export function baseStress(tm, U, leaves = true) { const M = crownDrag(tm.area, U, leaves) * tm.hc, r = tm.D / 2; return 4 * M / (Math.PI * r ** 3) / 1e6; }
/**
 * treeSway(t, dial, o): the tree in that wind, baked once. -> { q: { trunk, limb, branch } (Float32Array: tip displacement along the wind, m,
 * per frame), rate, model, bend(P, k, out, leaves) }. o: seconds (20), rate (30), seed, terrain, leaves (true), dir.
 * Each part is a damped oscillator at its own frequency driven by the gusty drag on its sail (semi-implicit Euler, 8 substeps, deterministic).
 * bend(): the trunk's mode shape carries everything; above the fork the limbs add theirs; leaves add their branch's. Every limb and leaf
 * reads the same baked series at its own delay (its place along the wind + a seeded offset): copies, each with its own moment (rule 5).
 */
export function treeSway(t, d, o = {}) {
  const tm = treeModel(t, o), leaves = o.leaves !== false, rate = o.rate ?? 30, N = Math.round((o.seconds ?? 20) * rate), B = beaufort(d);
  const W = windOn({}, d, { terrain: o.terrain, seed: o.seed ?? 5, ref: tm.hc }), zeta = leaves ? TREE_WIND.zetaLeaf : TREE_WIND.zetaBare, q = {}, sub = 8, h = 1 / (rate * sub);
  for (const [name, p] of Object.entries(tm.parts)) { const f = name === 'trunk' ? (leaves ? tm.f0 : tm.f0bare) : p.f, w0 = 2 * Math.PI * f, Mm = p.K / (w0 * w0), phiF = name === 'trunk' ? tm.phiC : p.phiC;
    const out = new Float32Array(N); let x = 0, v = 0;
    for (let k = 0; k < N; k++) { for (let s = 0; s < sub; s++) { const tt = (k * sub + s) * h, U = W.speed(tt, 0, name === 'trunk' ? tm.hc : tm.hc + 1), F = crownDrag(p.sail, U, leaves) * phiF;
        v += h * (F / Mm - 2 * zeta * w0 * v - w0 * w0 * x); x += h * v; } out[k] = x; }
    q[name] = out; }
  const dir = o.dir || [1, 0, 0], Lt = t.skeleton[0].L, H = tm.H, crownH = Math.max(0.5, H - Lt);
  const delay = (x, z) => { const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return (s - Math.floor(s)) * 2 + Math.max(0, x) / Math.max(1, W.speed(0, 0, tm.hc)); };
  const at = (arr, k) => arr ? arr[((Math.round(k) % N) + N) % N] : 0;
  const bend = (P, k, out = new Float32Array(P.length), isLeaf = false) => { const q0 = at(q.trunk, k);
    for (let i = 0; i < P.length; i += 3) { const y = Math.max(0, P[i + 1]), xi = Math.min(1, y / H), dl = delay(P[i], P[i + 2]) * rate;
      let dx = q0 * PHI(xi); if (y > Lt) { const u = Math.min(1, (y - Lt) / crownH); dx += at(q.limb, k - dl) * u * u; if (isLeaf) dx += at(q.branch, k - dl * 1.7); }
      const drop = 0.4 * dx * dx / Math.max(1, y || 1); out[i] = P[i] + dir[0] * dx; out[i + 1] = P[i + 1] - drop; out[i + 2] = P[i + 2] + dir[2] * dx; } return out; };
  return { q, rate, model: tm, B: B.B, name: B.name, bend };
}

// ---- RAIN IN THE WIND ----
/** rainIn(W, drops, o): each drop from water.mjs rain() falls from `top` (m) at its terminal speed and catches the wind at its height with
 *  its own lag (tau = v_t / g: a drop near terminal speed answers a sideways wind on that time scale). -> drops with path(t) -> [x, y] or null. */
export function rainIn(W, drops, o = {}) {
  const top = o.top ?? 3, g = 9.81, dt = o.dt ?? 0.01;
  return drops.map(dp => { const vt = -dp.v[1], tau = vt / g, pts = []; let x = dp.x, y = top, u = W.speed(dp.t, x, top), t = dp.t;
    while (y > (W.ground ?? 0)) { pts.push([t, x, y, u]); const U = W.speed(t, x, y); u += (U - u) * Math.min(1, dt / tau); x += u * dt; y -= vt * dt; t += dt; }
    pts.push([t, x, y, u]);
    return { ...dp, vt, tau, pts, path(tn) { if (tn < pts[0][0] || tn > pts[pts.length - 1][0]) return null; const i = Math.min(pts.length - 1, Math.floor((tn - pts[0][0]) / dt)); return [pts[i][1], pts[i][2]]; } }; });
}
/** the lean of a falling drop from the vertical in a steady wind (deg): tan theta = U / v_t */
export const rainLean = (U, vt) => Math.atan2(U, vt) * 180 / Math.PI;

// ---- A FLAT PLATE IN THE AIR: its push AND its turn (Nov 27, card-game-2 pass 2; GENERIC: a playing card, a leaf, a sheet of paper, a
// roof tile in a gale, a playing-card-sized anything thin). A falling card turns because the air pushes on it OFF its middle: the centre of
// pressure (where the push acts) moves along the chord with the angle of attack. Quasi-steady (the air is taken as it is at each instant;
// no wake memory, no added mass): said, not hidden.
//   const a = plateAir(U, n, e1, h1, e2, h2, w, { rho, Cd90 })   U = the plate's velocity minus the wind's (m/s, world), n = its unit normal,
//   e1/e2 = its in-plane unit axes with half-sizes h1/h2 (m), w = its spin (rad/s, world). Returns { F: [N], M: [N m] about its middle, alpha }.
// Coefficients, each marked:
//   normal force  Fn = 0.5 rho A Cn(alpha) |U|^2, against the motion along n.
//     Cn = 2 pi sin(alpha) while that is under Cd90 (thin-aerofoil lift slope 2 pi per radian: RECALLED, the textbook result), then Cd90
//     = 1.17 face-on (SOURCED: the shelf's CD['flat plate'], Hoerner). The flat top from the stall angle (10.7 deg) to 90 deg: THEORY
//     (measured plates rise a little to ~1.2-1.4 near 40 deg and fall back: RECALLED, not re-read; logged as a GAP).
//   centre of pressure, from the leading edge: x_cp / c = 0.25 + 0.25 sin(alpha).  0.25 at small alpha = the quarter chord (thin-aerofoil
//     theory: RECALLED); 0.5 face-on = the middle (exact, by symmetry: THEORY). The sin blend between them: GUESS.
//   chord c = the plate's width along the way it is moving (the rectangle's extent along that line).
//   spin damping (a plate turning about an in-plane axis): strip theory, each strip dragged face-on by its own speed w s, Cd90 per strip:
//     M = -0.5 rho Cd90 w|w| (2 h_other) * 2 h^4 / 4  (THEORY: the integral, done by hand).
export function plateAir(U, n, e1, h1, e2, h2, w = [0, 0, 0], o = {}) {
  const rho = o.rho ?? RHO_AIR, Cd90 = o.Cd90 ?? CD['flat plate'], A = 4 * h1 * h2;
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const F = [0, 0, 0], M = [0, 0, 0];
  const u2 = dot(U, U), vn = dot(U, n), Up = [U[0] - vn * n[0], U[1] - vn * n[1], U[2] - vn * n[2]], up = Math.sqrt(dot(Up, Up));
  const alpha = Math.atan2(Math.abs(vn), up);
  if (u2 > 1e-12) {
    const sa = Math.sin(alpha), Cn = Math.min(2 * Math.PI * sa, Cd90), Fn = 0.5 * rho * A * Cn * u2 * (vn > 0 ? -1 : 1);
    F[0] = Fn * n[0]; F[1] = Fn * n[1]; F[2] = Fn * n[2];
    if (up > 1e-9) {
      const d = [Up[0] / up, Up[1] / up, Up[2] / up], c = 2 * (Math.abs(dot(d, e1)) * h1 + Math.abs(dot(d, e2)) * h2);
      const off = c * (0.25 - 0.25 * sa);                                 // from the middle toward the leading edge
      const r = [d[0] * off, d[1] * off, d[2] * off];
      M[0] += r[1] * F[2] - r[2] * F[1]; M[1] += r[2] * F[0] - r[0] * F[2]; M[2] += r[0] * F[1] - r[1] * F[0];
    }
  }
  for (const [e, hAlong, hOther] of [[e1, h2, h1], [e2, h1, h2]]) {        // turning about e: strips run along the OTHER in-plane axis
    const we = dot(w, e), m = -0.5 * rho * Cd90 * we * Math.abs(we) * (2 * hOther) * 2 * hAlong ** 4 / 4;
    M[0] += m * e[0]; M[1] += m * e[1]; M[2] += m * e[2];
  }
  return { F, M, alpha };
}

// ---- SMOKE LEANS: the wind fed in at a gas.mjs room's open left wall ----
/** crossWind(room, W): call feed(t) before each room.step(dt). The room needs open left and right walls (vents) and an open top. */
export function crossWind(room, W) {
  return { feed(t) { const B = room.box; for (let j = 0; j < room.ny; j++) { const y = B[1] + (j + 0.5) * room.dx, s = W.speed(t, B[0], y); room.blow(0, j, s, 0); } } };
}

export const WIND = { RHO_AIR, BEAUFORT, MARKS, beaufort, beaufortSpeed, beaufortOf, TERRAIN, profile, intensity, lengthScale, spectrum, peakGust, CD, drag,
  gustSeries, windOn, plateAir, cantilever, treeModel, crownDrag, baseStress, treeSway, TREE_WIND, rainIn, rainLean, crossWind, WIND_SOURCE };
