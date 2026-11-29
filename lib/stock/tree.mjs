

// and made the leaves out of fabric or paper" / "those trees are made out of wood?" (the old ones were painted bumps: a broken rule).
//
// HOW A PERSON WOULD MAKE IT BY HAND, and how this does it, step for step:
//   1. GROW THE PLAN (the sculptor decides the shape): a trunk, limbs from the trunk, branches from the limbs, twigs from the branches,
//      seeded so no two trees match. Thickness by the pipe rule (a limb's cross-section is shared out among what grows from it:
//      Leonardo's rule, area kept at each fork, from memory).
//   2. MOULD THE WOOD IN PLAYDOUGH: every trunk, limb and branch is a ROLL of playdough (STOCK.playdough, the clay mark) rolled to its
//      taper; one hand holds its base, two hands take its middle and its tip and BEND it to its lean, then let go. Clay keeps most of a bend
//      and springs back a little (STOCK.dent keeps it): the kept angle is measured, never assumed. Each roll is pressed onto the one it
//      grows from, at a point ON that roll's own moulded centre line (each limb attached to the one it grows from).
//   3. TWIGS ARE WIRE: thin and springy (STOCK.wire), pinned where they leave their branch, they droop under their own weight as twigs do.
//   4. SWITCH THE MATERIAL: the moulded shape becomes green wood (make(world, 'green oak', shape)): same shape, now it weighs and holds

//      biggest limb, as green oak, pinned at its root, left to hang under gravity: how far its tip drops.
//   5. LEAVES ARE FABRIC: a sheet of 'green leaf' cut to a leaf's outline, pinned by its stalk, left to hang (STOCK.fabric). A handful of
//      leaves are made per tree and COPIED along every twig, each copy turned, sized and tinted its own way (rule 5: copies with a story).
//
//   import { tree, SPECIES } from '<stock>/tree.mjs';
//   const t = tree({ species: 'oak', height: 12, branching: 3, leaves: 0.7, seed: 4 });   // THE DIALS
//     species 'oak' | 'beech' | 'ash' (its wood and its habit) · height (m) · branching 1..3 (how many orders of branches before the twigs)
//     leaves 0..1 (leaves per twig and how full the spray is) · seed (any number: a different tree) · also: lean (radians), drop (a limb
//     the tree lost: its index, or -1), season 0 (summer green) .. 1 (autumn).
//   -> { wood: { P, I }, leaves: { P, I, C }, kg, tests, skeleton }   (metres, root at 0,0,0; P/I flat arrays; C = leaf colour per vertex)
import { World } from '../physics/src/index.mjs';
import { STOCK } from './stock.mjs';
import { make, MATERIALS } from './materials.mjs';
import * as T from '../vendor/three.module.js';   // three.js (MIT), shipped in lib/vendor

export const SPECIES = {   // habit from what a person sees (from memory): an oak spreads wide and low, a beech is tall and domed, an ash goes up in an open fork
  oak: { wood: 'green oak', leaf: [0.20, 0.36, 0.13], bark: [0.30, 0.24, 0.19], trunk: 0.42, limbs: [4, 6], spread: [0.85, 1.15], up: 0.75, leafL: 0.13, lobes: 4 },
  beech: { wood: 'green beech', leaf: [0.25, 0.42, 0.14], bark: [0.42, 0.42, 0.38], trunk: 0.50, limbs: [5, 7], spread: [0.55, 0.85], up: 0.85, leafL: 0.10, lobes: 0 },
  ash: { wood: 'green ash', leaf: [0.24, 0.40, 0.17], bark: [0.38, 0.36, 0.31], trunk: 0.55, limbs: [3, 5], spread: [0.45, 0.75], up: 0.95, leafL: 0.09, lobes: 0 },
  // Nov 21 (Claude, the forest lake, Muir Woods' trees; habits from memory, RECALLED): wood weight stands in as green oak where the shelf has no
  // redwood / fir / laurel / maple numbers (a logged gap). redwood + fir: one straight trunk, many short limbs that droop (up low), narrow spread.
  redwood: { wood: 'green oak', leaf: [0.12, 0.24, 0.11], bark: [0.42, 0.20, 0.13], trunk: 0.80, limbs: [9, 12], spread: [0.18, 0.28], up: 0.20, leafL: 0.16, lobes: 0 },
  'douglas fir': { wood: 'green oak', leaf: [0.14, 0.27, 0.13], bark: [0.33, 0.25, 0.20], trunk: 0.75, limbs: [8, 11], spread: [0.22, 0.32], up: 0.30, leafL: 0.14, lobes: 0 },
  tanoak: { wood: 'green oak', leaf: [0.22, 0.33, 0.15], bark: [0.36, 0.33, 0.29], trunk: 0.45, limbs: [4, 6], spread: [0.6, 0.9], up: 0.7, leafL: 0.10, lobes: 0 },
  'bay laurel': { wood: 'green oak', leaf: [0.20, 0.34, 0.15], bark: [0.38, 0.34, 0.27], trunk: 0.35, limbs: [5, 7], spread: [0.7, 1.0], up: 0.75, leafL: 0.09, lobes: 0 },
  // Nov 27 (team The Ring Counters, resource-loop): Scots pine, habit from memory (RECALLED): one tall straight stem, limbs in whorls held
  // out near level and drooping a little (up low), a narrow crown high on the stem, orange-red bark up top; needles 3-7 cm (leafL). Rings,
  // knots and planks come from grove.mjs (each tree's own years), this is only the shape it is drawn with.
  'scots pine': { wood: 'green pine', leaf: [0.12, 0.22, 0.14], bark: [0.47, 0.29, 0.19], trunk: 0.82, limbs: [7, 10], spread: [1.05, 1.35], up: 0.35, leafL: 0.16, lobes: 0 },   // leafL: one fabric 'leaf' stands for a tuft of needles at a shoot tip (~15 cm across: GUESS); needles themselves 3-7 cm
  'bigleaf maple': { wood: 'green ash', leaf: [0.26, 0.40, 0.15], bark: [0.40, 0.38, 0.33], trunk: 0.40, limbs: [4, 6], spread: [0.7, 1.0], up: 0.8, leafL: 0.22, lobes: 5 },
};
const AUTUMN = [0.62, 0.40, 0.12];
const rng = seed => { let s = (Math.abs(Math.floor(seed * 9301 + 49297)) % 233280) || 1; return () => (s = (s * 16807) % 2147483647) / 2147483647; };
const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sc = (a, k) => [a[0] * k, a[1] * k, a[2] * k], len = a => Math.hypot(a[0], a[1], a[2]);
const nrm = a => sc(a, 1 / (len(a) || 1)), crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

// a roll of playdough along +y: tapered, rings x seg, closed both ends (one lump)
function roll(L, r0, r1, seg, rings) { const P = [], I = [];
  for (let j = 0; j <= rings; j++) { const v = j / rings, r = r0 + (r1 - r0) * v; for (let i = 0; i < seg; i++) { const a = i / seg * 2 * Math.PI; P.push(Math.cos(a) * r, v * L, Math.sin(a) * r); } }
  for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) { const a = j * seg + i, b = j * seg + (i + 1) % seg, c = a + seg, d = b + seg; I.push(a, c, b, b, c, d); }
  const cb = P.length / 3; P.push(0, 0, 0); for (let i = 0; i < seg; i++) I.push(cb, i, (i + 1) % seg);
  const ct = P.length / 3; P.push(0, L, 0); for (let i = 0; i < seg; i++) I.push(ct, rings * seg + (i + 1) % seg, rings * seg + i);
  return { positions: new Float32Array(P), index: new Uint32Array(I), seg, rings }; }
const geoOf = s => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(s.positions), 3)); g.setIndex(Array.from(s.index)); return g; };

/** STEP 2 for one roll: mould it and bend it by hand. lean = radians from straight, toward +x. Returns its moulded positions + kept lean. */
export function mouldRoll(L, r0, r1, lean, o = {}) {
  const seg = o.seg ?? 8, rings = o.rings ?? Math.max(4, Math.min(12, Math.round(L / 0.45))), s = roll(L, r0, r1, seg, rings);
  if (lean < 0.02) return { P: Array.from(s.positions), I: Array.from(s.index), seg, rings, kept: 0, asked: lean, ms: 0 };
  const t0 = Date.now(), w = new World({ seed: o.seed ?? 1, gravity: [0, 0, 0] });   // on the bench: the sculptor's hands hold it, no sag yet
  const d = STOCK.playdough(w, s, { dial: 'clay', cells: [2, Math.max(4, rings), 2], substeps: 20 }); STOCK.dent(d, { give: 0.01 });
  const hb = STOCK.hand(w, d), hm = STOCK.hand(w, d), ht = STOCK.hand(w, d); w.finalize(); let on = false;
  const over = 0.35 + 0.9 * lean;   // a sculptor bends a little past the mark: clay springs back
  const drive = k => { const t = k / w.rate; if (!on && k >= 2) { hb.grip(w, (x, y) => y < L * 0.12); hm.grip(w, (x, y) => Math.abs(y - L * 0.55) < L * 0.14); ht.grip(w, (x, y) => y > L * 0.84); on = true; }
    if (!on) return; hb.stay(); const f = Math.min(1, t / 0.7);
    if (t < 0.9) { ht.turn([0, 0, 0], [0, 0, 1], -over * f); if (hm.count) hm.turn([0, 0, 0], [0, 0, 1], -over * 0.62 * f); } else { ht.letGo(); hm.letGo(); } };
  w.begin(drive); w.simulateTo(1.3, drive);
  const G = geoOf(s); d.write(G, { space: 'world' }); const P = Array.from(G.attributes.position.array), tip = P.slice(-3);
  return { P, I: Array.from(s.index), seg, rings, kept: Math.atan2(Math.hypot(tip[0], tip[2]), tip[1]), asked: lean, ms: Date.now() - t0 }; }

/** a moulded roll's centre line: ring centroids (after placing) */
function centreLine(P, seg, rings) { const C = []; for (let j = 0; j <= rings; j++) { const c = [0, 0, 0]; for (let i = 0; i < seg; i++) { const q = 3 * (j * seg + i); c[0] += P[q]; c[1] += P[q + 1]; c[2] += P[q + 2]; } C.push(sc(c, 1 / seg)); } return C; }
const at = (C, u) => { const f = u * (C.length - 1), j = Math.min(C.length - 2, Math.floor(f)), k = f - j; return add3(sc(C[j], 1 - k), sc(C[j + 1], k)); };
/** place a moulded roll: its lean was made toward +x; turn it about y to azimuth az, add a small kept twist, and move its base to `base` */
function place(P, az, base) { const c = Math.cos(az), s = Math.sin(az), Q = new Array(P.length);
  for (let i = 0; i < P.length; i += 3) { const x = P[i], y = P[i + 1], z = P[i + 2]; Q[i] = base[0] + x * c - z * s; Q[i + 1] = base[1] + y; Q[i + 2] = base[2] + x * s + z * c; } return Q; }

export function holds(wood, r, L, ang, out = 1.5, kgP = 9.1) { const m = MATERIALS[wood], reach = Math.sin(ang), self = m.density * Math.PI * (r * 0.7) ** 2 * L * 9.81;
  const M = self * L * reach / 2 + kgP * 9.81 * Math.min(out, L) * reach, S = Math.PI * r ** 3 / 4, stress = M / S;
  return { stressMPa: +(stress / 1e6).toFixed(2), MOR: m.MOR / 1e6, safety: +(m.MOR / stress).toFixed(2), ok: m.MOR / stress >= 2 }; }

export function tree(o = {}) {
  const sp = SPECIES[o.species || 'oak'], wood = sp.wood, H = o.height ?? 12, B = Math.max(1, Math.min(3, o.branching ?? 3)), LD = o.leaves ?? 0.7, R = rng(o.seed ?? 1), season = o.season ?? 0;
  const t0 = Date.now(), WOOD = { P: [], I: [] }, LEAF = { P: [], I: [], C: [] }, skel = [], tests = { kept: [], holds: [] }; let kg = 0;
  const putWood = (P, I) => { const b = WOOD.P.length / 3; for (const v of P) WOOD.P.push(+v.toFixed(4)); for (const i of I) WOOD.I.push(b + i); };
  // the world we switch the material in (one world, nothing simulated: make() weighs each moulded shape as green wood)
  const wm = new World({ seed: 3, gravity: [0, -9.81, 0] });
  const asWood = (P, I) => { const th = make(wm, wood, { positions: new Float32Array(P), index: new Uint32Array(I) }, { cells: [2, 3, 2] }); kg += th.kg; return th.kg; };
  // ---- the trunk ----
  const trunkL = H * sp.trunk, rB = 0.022 * H + 0.06, lean = o.lean ?? (R() - 0.5) * 0.12, tAz = R() * 6.283;
  const tr = mouldRoll(trunkL * 1.04, rB, rB * 0.62, Math.abs(lean), { seed: 1, rings: 8, seg: 10 }); const trP = place(tr.P, tAz, [0, -0.04 * trunkL, 0]);
  putWood(trP, tr.I); asWood(trP, tr.I); const TC = centreLine(trP, tr.seg, tr.rings); skel.push({ order: 0, r0: rB, r1: rB * 0.62, L: trunkL }); tests.kept.push(+(tr.kept / Math.max(1e-3, tr.asked)).toFixed(2));
  // ---- limbs, branches (rolls), then twigs (wire) ----
  const nL = sp.limbs[0] + Math.floor(R() * (sp.limbs[1] - sp.limbs[0] + 1)), aRoot = Math.sqrt((rB * 0.62) ** 2 / nL) * 1.25;
  const kids = [];   // what grows next: { C (centre line), r, L, ang, az, order }
  for (let i = 0; i < nL; i++) { if (i === o.drop) continue;
    const u = 0.55 + 0.45 * (i / Math.max(1, nL - 1)) * (0.8 + 0.2 * R()), az = tAz + i * 2.39996 + (R() - 0.5) * 0.5, ang = (sp.spread[0] + (sp.spread[1] - sp.spread[0]) * R()) * (1.15 - 0.3 * u);
    kids.push({ base: at(TC, u), r: aRoot * (0.85 + 0.3 * R()), L: H * (0.42 - 0.12 * u) * (0.85 + 0.3 * R()), ang, az, order: 1 }); }
  if (o.drop != null && o.drop >= 0) tests.lostLimb = o.drop;
  const twigs = [];
  for (let gen = 1; gen <= B + 1; gen++) { const next = [];
    for (const k of kids) {
      if (gen > B) { twigs.push(k); continue; }   // this order is twigs: wire, below
      const m = mouldRoll(k.L, k.r, k.r * 0.5, k.ang, { seed: gen * 100 + next.length, seg: gen === 1 ? 7 : 5 });
      const P = place(m.P, k.az, k.base); putWood(P, m.I); asWood(P, m.I); const C = centreLine(P, m.seg, m.rings);
      skel.push({ order: gen, r0: k.r, r1: k.r * 0.5, L: k.L, ang: +k.ang.toFixed(2) }); tests.kept.push(+(m.kept / Math.max(1e-3, m.asked)).toFixed(2));
      if (gen === 1) tests.holds.push(holds(wood, k.r, k.L, m.kept));
      const n = gen === B ? Math.round(3 + 3 * LD) : 3, rk = Math.sqrt((k.r * 0.5) ** 2 / n) * 1.3;
      for (let j = 0; j < n; j++) { const u = 0.35 + 0.65 * (j + R() * 0.8) / n, az = k.az + (j % 2 ? 1 : -1) * (0.5 + 0.6 * R()), ang = Math.min(1.45, k.ang * sp.up + 0.25 + 0.35 * R());
        next.push({ base: at(C, Math.min(0.97, u)), r: Math.max(gen === B ? 0.006 : 0.02, rk), L: k.L * (0.42 + 0.16 * R()), ang, az, order: gen + 1 }); } }
    kids.splice(0, kids.length, ...next); }
  // twigs: springy wire pinned where it leaves its branch, drooping under its own weight (the plant's method, future-bedroom)
  const leafSet = makeLeaves(sp, 6, o.seed ?? 1), perTwig = Math.round(3 + 7 * LD);
  let twigMs = Date.now();
  for (const [ti, k] of twigs.entries()) {
    const dir = [Math.sin(k.ang) * Math.cos(k.az), Math.cos(k.ang), Math.sin(k.ang) * Math.sin(k.az)], J = [];
    for (let q = 0; q <= 5; q++) J.push(sc(dir, k.L * q / 5));
    const ws = new World({ seed: 50 + ti, gravity: [0, -9.81, 0] }), root = ws.driver('branch'), stem = STOCK.wire(ws, J, { dial: 'springy', root, radius: 0.004 });
    ws.finalize(); const dr = () => root.set(k.base, [0, 0, 0, 1]); ws.begin(dr); ws.simulateTo(0.6, dr);
    const pts = []; const pp = stem.positions(); for (let i = 0; i < pp.length; i += 3) pts.push([pp[i], pp[i + 1], pp[i + 2]]);
    // the twig as wood: a thin square-section stick along the wire's points (r ~ k.r)
    tube(pts, Math.max(0.006, k.r), 3, putWood);
    // the leaves, copied along it (each copy turned, sized, tinted its own way)
    for (let q = 0; q < perTwig; q++) { const u = 0.25 + 0.75 * (q + 0.5) / perTwig, p = at(pts, u), L0 = leafSet[Math.floor(R() * leafSet.length)];
      const yaw = R() * 6.283, s = 0.8 + 0.5 * R(), tilt = (R() - 0.5) * 0.8, tint = 0.85 + 0.3 * R(), au = Math.max(0, Math.min(1, season + (R() - 0.5) * 0.3));
      const col = [0, 1, 2].map(c => (sp.leaf[c] * (1 - au) + AUTUMN[c] * au) * tint), b = LEAF.P.length / 3, cy = Math.cos(yaw), sy = Math.sin(yaw), ct = Math.cos(tilt), st = Math.sin(tilt);
      for (let v = 0; v < L0.P.length; v += 3) { let x = L0.P[v] * s, y = L0.P[v + 1] * s, z = L0.P[v + 2] * s; const y2 = y * ct - z * st, z2 = y * st + z * ct; y = y2; z = z2;
        LEAF.P.push(+(p[0] + x * cy - z * sy).toFixed(4), +(p[1] + y).toFixed(4), +(p[2] + x * sy + z * cy).toFixed(4)); LEAF.C.push(...col.map(c => +c.toFixed(3))); }
      for (const i of L0.I) LEAF.I.push(b + i); } }
  twigMs = Date.now() - twigMs;
  // STEP 4's sim test: the biggest limb as green wood, root pinned, gravity on for 1 s: how far its tip drops
  tests.selfHang = hangTest(wood, skel.find(s => s.order === 1) || skel[0]);
  tests.ms = Date.now() - t0; tests.twigMs = twigMs; tests.leaves = LEAF.I.length / leafSet[0].I.length | 0; tests.limbs = skel.filter(s => s.order === 1).length; tests.rolls = skel.length; tests.twigs = twigs.length;
  tests.keptMean = +(tests.kept.filter(k => k > 0).reduce((a, b) => a + b, 0) / Math.max(1, tests.kept.filter(k => k > 0).length)).toFixed(2);
  return { species: o.species || 'oak', height: H, wood: WOOD, leaves: LEAF, bark: sp.bark, kg: Math.round(kg), tests, skeleton: skel };
}
// a stick along points: square section (4 sides), radius r tapering to 0.4 r
function tube(pts, r, seg, put) { const P = [], I = [], n = pts.length;
  for (let j = 0; j < n; j++) { const a = pts[Math.max(0, j - 1)], b = pts[Math.min(n - 1, j + 1)], d = nrm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]); let u = crs(d, [0, 1, 0]); if (len(u) < 1e-3) u = [1, 0, 0]; u = nrm(u); const v = crs(d, u), rr = r * (1 - 0.6 * j / (n - 1));
    for (let i = 0; i < seg; i++) { const t = i / seg * 6.283; P.push(...add3(pts[j], add3(sc(u, Math.cos(t) * rr), sc(v, Math.sin(t) * rr)))); } }
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < seg; i++) { const a = j * seg + i, b = j * seg + (i + 1) % seg; I.push(a, a + seg, b, b, a + seg, b + seg); }
  put(P, I); }
// STEP 5: n leaves of 'green leaf' fabric, cut to the species' outline, pinned by the stalk, hung under gravity (each its own world)
const LEAF_CACHE = new Map();
export function makeLeaves(sp, n, seed) { const key = sp.leafL + ':' + sp.lobes + ':' + n; if (LEAF_CACHE.has(key)) return LEAF_CACHE.get(key); const out = [];
  for (let k = 0; k < n; k++) { const L = sp.leafL, nx = 1, ny = 3, P = [], I = [];
    for (let j = 0; j <= ny; j++) { const v = j / ny, wv = Math.pow(Math.sin(Math.PI * Math.min(0.98, v * 0.95 + 0.04)), 0.8) * (1 + (sp.lobes ? 0.22 * Math.sin(v * Math.PI * sp.lobes * 2) : 0)) * L * 0.32;
      for (let i = 0; i <= nx; i++) P.push((i / nx - 0.5) * 2 * wv, -v * L, 0); }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1; I.push(a, c, b, b, c, d); }
    const w = new World({ seed: 70 + k + seed, gravity: [0, -9.81, 0] }), h = w.driver('stalk'), q = new T.Quaternion().setFromEuler(new T.Euler(1.2 + 0.25 * k, 0, (k % 3 - 1) * 0.3));
    const sheet = { positions: new Float32Array(P), index: new Uint32Array(I) }, leaf = make(w, 'green leaf', sheet, { space: h, pin: (x, y) => y > -0.004, gravity: 1, drag: 2, wind: 0 });
    w.finalize(); const dr = () => h.set([0, 0, 0], [q.x, q.y, q.z, q.w]); w.begin(dr); w.simulateTo(0.7, dr);
    const G = geoOf(sheet); leaf.write(G, { space: 'world' }); out.push({ P: Array.from(G.attributes.position.array, v => +v.toFixed(4)), I }); }
  LEAF_CACHE.set(key, out); return out; }
// the biggest limb, as green wood, pinned at its root, hanging under gravity for 1 s: the tip's drop (mm). A solid is playdough at
// the stone mark: this shows the moulded shape holds as wood instead of slumping as clay would (a sanity test, NOT a beam calculation)
function hangTest(wood, s) { const L = s.L, r0 = s.r0, r1 = s.r1, m = mouldRoll(L, r0, r1, 0); const P = m.P.slice(); const c = Math.cos(1.0), sn = Math.sin(1.0);
  for (let i = 0; i < P.length; i += 3) { const x = P[i], y = P[i + 1]; P[i] = x * c + y * sn; P[i + 1] = -x * sn + y * c; }   // lean it 57 degrees, as a limb
  const w = new World({ seed: 9, gravity: [0, -9.81, 0] }), sh = { positions: new Float32Array(P), index: new Uint32Array(m.I) }, th = make(w, wood, sh, { cells: [2, 6, 2], substeps: 20 });
  const h = STOCK.hand(w, th); w.finalize(); let on = false; const dr = k => { if (!on && k >= 2) { h.grip(w, (x, y) => Math.hypot(x, y) < L * 0.1); on = true; } if (on) h.stay(); };
  const tip0 = P.slice(-3); w.begin(dr); w.simulateTo(1.0, dr); const G = geoOf(sh); th.write(G, { space: 'world' }); const tp = Array.from(G.attributes.position.array).slice(-3);
  const clay = new World({ seed: 9, gravity: [0, -9.81, 0] }), cl = STOCK.playdough(clay, { positions: new Float32Array(P), index: new Uint32Array(m.I) }, { dial: 'dough', cells: [2, 6, 2], substeps: 20 }), hc = STOCK.hand(clay, cl); clay.finalize(); let on2 = false;
  const dr2 = k => { if (!on2 && k >= 2) { hc.grip(clay, (x, y) => Math.hypot(x, y) < L * 0.1); on2 = true; } if (on2) hc.stay(); }; clay.begin(dr2); clay.simulateTo(1.0, dr2); const G2 = geoOf(sh); cl.write(G2, { space: 'world' }); const tc = Array.from(G2.attributes.position.array).slice(-3);
  return { limbL: +L.toFixed(2), woodDropMm: Math.round((tip0[1] - tp[1]) * 1000), soft_doughDropMm: Math.round((tip0[1] - tc[1]) * 1000), kg: Math.round(th.kg) }; }
