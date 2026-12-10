

import { MATERIALS } from './materials.mjs';
import { pair } from './touch.mjs';
import { johansenTT, gripOf, LATERAL, SIZES } from './fasteners.mjs';

/** crushing strength of a face, by material and by which way it is pushed against its grain (Pa). Every number sourced. */
export const BEARING = {
  pine: { perp: { MPa: 5.45, is: 'SOURCED', src: 'USDA Wood Handbook FPL-GTR-190 table 5-3b, loblolly pine 12%: compression perpendicular to grain 790 lbf/in2 = 5.45 MPa (read Dec 2 2026 in the chapter as reproduced by CED Engineering S04-019)' },
    par: { MPa: 49.2, is: 'SOURCED', src: 'same table: loblolly pine 12%, compression parallel to grain 7,130 lbf/in2 = 49.2 MPa' } },
  oak: { perp: { MPa: 6.96, is: 'SOURCED', src: 'USDA Wood Handbook FPL-GTR-190 table 5-3b, northern red oak 12%: compression perpendicular to grain 1,010 lbf/in2 = 6.96 MPa (CED Engineering S04-019, read Dec 2 2026)' },
    par: { MPa: 46.6, is: 'SOURCED', src: 'same table: northern red oak 12%, compression parallel to grain 6,760 lbf/in2 = 46.6 MPa' } },
  concrete: { any: { MPa: MATERIALS.concrete.fc / 1e6, is: 'SOURCED', src: 'materials.mjs concrete fc (sidewalk / step concrete 2500-3000 psi, concretenetwork.com table)' } },
  steel: { any: { MPa: MATERIALS.steel.Fy / 1e6, is: 'SOURCED', src: 'materials.mjs steel Fy (A992, 345 MPa): a steel face yields before it crushes' } },
};
/** the E a slender bench part buckles with (Pa): along its grain if the grain runs up it, else across (E_L x 0.078, the smaller ratio on the
 *  shelf, fasteners.mjs PEG_WOOD); a part with no grain said is taken at its along-grain E (the kind case: it can only pass more easily) */
const E_OF = { pine: 12.3e9, oak: 12.5e9, concrete: MATERIALS.concrete.E, steel: MATERIALS.steel.E };
/** a breach counts when it adds up to PERSIST.s inside any PERSIST.window (round 2, after the Checker: one unbroken 10 ms run let a bench that
 *  FLICKERS past its limit, 206 times for 62.9 ms in all, never count). A single jolt of a contact found late (under 10 ms in 50 ms) is still
 *  not a bench sliding away. OURS (the 0.05 s window is the clamp's own). */
export const PERSIST = { s: 0.01, window: 0.05, avg: 0.002, is: 'OURS' };   // avg: the wrench is averaged over the last 2 ms before it is judged

/** A GROUP is two bench parts JOINED (a stop screwed to a bench top). Round 2 (after the Checker: a 1 mm pine fin grouped onto the bench
 *  stopped 9.27 kN): the join is a JOINT with limits, never a weld for free. The member must say how it is joined:
 *    "joinedBy": { "kind": "screw", "size": "#8 wood screw", "count": n, "t1": mm through the member, "t2": mm into the part under it, "why" }
 *  Each screw: sideways = EC5 (8.6) Johansen timber to timber with d_ef = 1.1 x root (8.7.1(3)), (8.14) My, (8.15) fh, rope 100% of its
 *  withdrawal (screws, 8.2.2(2)); along = the Wood Handbook screw grip over t2 (fasteners.mjs gripOf). The pull on the screws = what lifts the
 *  member plus its tipping moment over half its footprint (two rows of screws at its edges: OURS). Both together: EC5 (8.28), squares <= 1.
 *  A group without joinedBy (or with a fastener the shelf has no numbers for) is UNLIMITED: listed in the audit, not clean. */

export const BOLTS = { class: '8.8', fub: 800, Sp: 580, src: 'ISO 898-1:2013 tables 3 and 5 (property class 8.8, d <= 16 mm), read Dec 2 2026 (standards.iteh.ai preview)',
  sizes: { M3: { d: 3, As: 5.03, Fp: 2920, d0: 3.4 }, M4: { d: 4, As: 8.78, Fp: 5100, d0: 4.5 }, M5: { d: 5, As: 14.2, Fp: 8230, d0: 5.5 }, M6: { d: 6, As: 20.1, Fp: 11600, d0: 6.6 },
    M8: { d: 8, As: 36.6, Fp: 21200, d0: 9 }, M10: { d: 10, As: 58, Fp: 33700, d0: 11 }, M12: { d: 12, As: 84.3, Fp: 48900, d0: 13.5 } },
  d0src: 'ISO 273 medium-series clearance holes (RECALLED, not re-read: GAP)', engagement: { d: 1, is: 'RECALLED', src: 'a tapped hole in steel at least one diameter deep develops the bolt (shop rule; not re-read: GAP)' },
  ec3: 'EN 1993-1-8 tables 3.3 and 3.4 (via ArcelorMittal Orange Book, IDEA StatiCa EC3 bolt check, read Dec 2 2026)' };
const isSteel = m => m === 'steel' || /^steel\b/.test(m || '');
const BOLT_FIELDS = new Set(['kind', 'size', 'count', 't1', 't2', 'class', 'is', 'why', 'src']);
export function boltJoint(member, mate, jb) {
  // ROUND 2 (the shelf checker's fools): REFUSED at load (thrown), not quietly counted: a field the shelf does not read, a class other
  // than 8.8 (the only one with sourced numbers), a mate thinner than one thread engagement, and more bolts than fit where the two
  // parts actually TOUCH (the overlap of the member's footprint and the mate's, not the member's own footprint).
  const bad = Object.keys(jb).filter(k => !BOLT_FIELDS.has(k));
  if (bad.length) throw new Error(`benchcheck: "${member.name}" joinedBy bolt: ${bad.map(k => '"' + k + '"').join(', ')} is not read by the shelf (fields: ${[...BOLT_FIELDS].join(', ')}): say only what the shelf uses`);
  if (jb.class != null && String(jb.class) !== '8.8') throw new Error(`benchcheck: "${member.name}" joinedBy bolt: class "${jb.class}" has no numbers on the shelf (BOLTS: property class 8.8 only, ${BOLTS.src}): GAP, not a guess`);
  const B = BOLTS.sizes[jb.size]; if (!B) return { unlimited: 'joinedBy bolt size "' + jb.size + '": no sourced 8.8 proof load (benchcheck.mjs BOLTS: ' + Object.keys(BOLTS.sizes).join(', ') + ')' };
  if (!isSteel(member.material) || !isSteel(mate.material)) return { unlimited: 'joinedBy bolt: "' + member.name + '" (' + member.material + ') and "' + mate.name + '" (' + mate.material + ') must both be steel (a bolt into wood is a lag screw: not on the shelf)' };
  const tMem = member.size[1] * 1000, tMate = mate.size[1] * 1000;
  if (tMate < BOLTS.engagement.d * B.d - 1e-9) throw new Error(`benchcheck: "${member.name}" joinedBy bolt: "${mate.name}" is ${tMate.toFixed(2)} mm thick under it: a ${jb.size} needs at least ${(BOLTS.engagement.d * B.d).toFixed(1)} mm of thread (1 d, ${BOLTS.engagement.src})`);
  const ov = k => Math.min(member.at[k] + member.size[k] / 2, mate.at[k] + mate.size[k] / 2) - Math.max(member.at[k] - member.size[k] / 2, mate.at[k] - mate.size[k] / 2);
  const patch = [ov(0), ov(2)].map(v => Math.max(0, v) * 1000);   // where the member and its mate touch (the bolts go through both)
  if (!(jb.t1 > 0) || Math.abs(jb.t1 - tMem) > 1e-6) return { unlimited: 'joinedBy bolt: t1 ' + jb.t1 + ' mm must be the member\'s own thickness (' + tMem.toFixed(2) + ' mm): the bolt passes through it' };
  if (!(jb.t2 >= BOLTS.engagement.d * B.d) || jb.t2 > tMate + 1e-6) return { unlimited: 'joinedBy bolt: t2 ' + jb.t2 + ' mm of thread must be at least ' + (BOLTS.engagement.d * B.d) + ' mm (1 d, ' + BOLTS.engagement.src + ') and no deeper than "' + mate.name + '" (' + tMate.toFixed(2) + ' mm)' };
  const fp = patch, Lg = Math.max(...fp), Wg = Math.min(...fp), d0 = B.d0, e = 1.2 * d0, p1 = 2.2 * d0, p2 = 2.4 * d0;
  const perRow = Lg >= 2 * e ? Math.floor((Lg - 2 * e) / p1 + 1e-9) + 1 : 0, rowsFit = Wg >= 2 * e ? Math.floor((Wg - 2 * e) / p2 + 1e-9) + 1 : 0, fits = perRow * rowsFit;
  if (!(jb.count >= 1) || jb.count > fits) throw new Error(`benchcheck: "${member.name}" joinedBy bolt: where it touches "${mate.name}" is ${Lg.toFixed(1)} x ${Wg.toFixed(1)} mm: ${fits} ${jb.size} bolt${fits === 1 ? '' : 's'} fit (EN 1993-1-8 table 3.3: edges ${e.toFixed(2)} mm = 1.2 d0, spacing ${p1.toFixed(2)} / ${p2.toFixed(2)} mm = 2.2 / 2.4 d0, d0 ${d0} mm), not the ${jb.count} it says`);
  const fu = MATERIALS.steel.grades['A36 (angles, channels, plate)'].Fu / 1e6;   // bench plate steel: A36 (OURS pick of grade, as the hinge's)
  const ad = Math.min(1.2 / 3, 2.2 / 3 - 0.25), ab = Math.min(ad, BOLTS.fub / fu, 1), k1 = Math.min(2.8 * 1.2 - 1.7, 1.4 * 2.4 - 1.7, 2.5);
  const t = Math.min(jb.t1, jb.t2), Fv = 0.6 * BOLTS.fub * B.As, Fb = k1 * ab * fu * B.d * t, lat1 = Math.min(Fv, Fb), Ft = 0.9 * BOLTS.fub * B.As, n = jb.count;
  return { count: n, fits, rows: Math.ceil(n / perRow), lateral: n * lat1, axial: n * B.Fp, tension: n * Ft, mode: Fv <= Fb ? 'bolt shear' : 'bearing', kind: 'bolt',
    combine: (V, T) => Math.max(V / (n * lat1) + T / (1.4 * n * Ft), T / (n * B.Fp)),   // EC3 table 3.4 shear + tension; and never past proof
    label: `${n} x ${jb.size} class 8.8 (${fits} fit): sideways ${lat1.toFixed(1)} N each (${Fv <= Fb ? 'shear 0.6 fub As = ' + Fv.toFixed(1) : 'bearing k1 ab fu d t = ' + Fb.toFixed(1) + ' (shear ' + Fv.toFixed(1) + ')'} N, ${BOLTS.ec3}), along ${B.Fp} N each (proof load, ${BOLTS.src}); both: EC3 Fv/FvRd + Ft/1.4FtRd; d0 ${d0} mm (${BOLTS.d0src}); plate fu ${fu} MPa (A36, OURS pick)` };
}
export function groupJoint(member, mate, jb) {
  if (!jb) return { unlimited: 'joined to "' + mate.name + '" by group "' + member.group + '" with no joinedBy: a weld for free (say the screws)' };
  if (jb.kind === 'bolt') return boltJoint(member, mate, jb);
  if (jb.kind !== 'screw') return { unlimited: 'joinedBy kind "' + jb.kind + '": only screws (wood) and bolts (steel) have numbers on the shelf (benchcheck.mjs groupJoint)' };
  const sz = SIZES[jb.size], root = LATERAL.screwRoot[jb.size]; if (!sz || !root) return { unlimited: 'joinedBy size "' + jb.size + '": no sourced size / root diameter (fasteners.mjs SIZES, LATERAL.screwRoot)' };
  const mA = MATERIALS[member.material], mB = MATERIALS[mate.material]; if (!mA?.density || !mB?.density || !mB.sg) return { unlimited: 'joinedBy: no density / sg for ' + member.material + ' or ' + mate.material };
  // ROOM FOR THE SCREWS (round 3, after the Checker's "screw forest": 10 screws in a 42 mm stop, 40 in a 42 mm square, all clean). EC5 table
  // 8.2 (nails, and screws d <= 6 mm by 8.7.1(4)), not pre-drilled, rho_k <= 420 kg/m3, d < 5 mm, outer d. The grain runs along the member's
  // LONGER side (OURS: sawn stock). Which end and edge the load pushes toward is not known here, so both ends and both edges take the LOADED
  // value (the larger: OURS, safe side): along the grain spacing a1 = (5 + 5|cos 0|) d = 10 d, end a3,t = (10 + 5 cos 0) d = 15 d; across it
  // spacing a2 = 5 d, edge a4,t = (5 + 2 sin 90) d = 7 d. The footprint must hold `count` screws on that grid, or the group is unlimited.
  // Screws in one row along the grain share a pull along the grain less than fully: n_ef = n^kef (8.17), kef 0.85 at a1 = 10 d (table 8.1).
  const fp = [member.size?.[0], member.size?.[2]].filter(v => v != null).map(v => v * 1000), d0 = sz.d;
  const Lg = Math.max(...fp), Wg = Math.min(...fp), a1 = 10 * d0, a2 = 5 * d0, a3 = 15 * d0, a4 = 7 * d0;
  const perRow = Lg >= 2 * a3 ? Math.floor((Lg - 2 * a3) / a1 + 1e-9) + 1 : 0, rowsFit = Wg >= 2 * a4 ? Math.floor((Wg - 2 * a4) / a2 + 1e-9) + 1 : 0, fits = perRow * rowsFit;
  if (!(jb.count >= 1) || jb.count > fits) return { unlimited: `"${member.name}" is ${Lg.toFixed(1)} x ${Wg.toFixed(1)} mm: ${fits} ${jb.size}${fits === 1 ? '' : 's'} fit${fits === 1 ? 's' : ''} (EC5 table 8.2: ${perRow} a row at a1 ${a1.toFixed(1)} mm with ${a3.toFixed(1)} mm ends, ${rowsFit} row${rowsFit === 1 ? '' : 's'} at a2 ${a2.toFixed(1)} mm with ${a4.toFixed(1)} mm edges), not the ${jb.count} it says: ${fits ? 'the rest are screws for free' : 'it cannot hold a screw, so nothing joins it'}` };
  const rows = Math.ceil(jb.count / perRow), nRow = jb.count / rows, nef = rows * Math.pow(nRow, 0.85);
  const def = 1.1 * root.mm, fh = rho => 0.082 * rho * Math.pow(def, -0.3), My = 0.3 * LATERAL.fuWire.MPa * Math.pow(def, 2.6), n = jb.count;
  const ax = gripOf('screw', mB.sg, sz.d, jb.t2), lat = johansenTT({ f1: fh(mA.density), f2: fh(mB.density), t1: jb.t1, t2: jb.t2, d: def, My, Fax: ax, rope: 1 });
  return { count: n, fits, rows, nef, lateral: nef * lat.F, axial: n * ax, mode: lat.mode, label: `${n} x ${jb.size} (${fits} fit; ${rows} row${rows === 1 ? '' : 's'}, n_ef ${nef.toFixed(2)} by EC5 (8.17)): ${lat.F.toFixed(1)} N sideways each (EC5 (8.6) mode ${lat.mode}, d_ef ${def.toFixed(2)} mm, rope 100%), ${ax.toFixed(1)} N along each (Wood Handbook screw grip, ${jb.t2} mm in ${mate.material}); rho = mean density (OURS)` };
}
const G = 9.81;
/** a bench part on the CONCRETE floor: static friction (touch.mjs has no wood|concrete row). Anything else: touch.mjs pair (its own labels). */
export const ON_CONCRETE = { pine: { ms: 0.62, is: 'RECALLED', src: 'wood on concrete, dry: static 0.62 (Engineering ToolBox friction table, as remembered; not re-read)' },
  oak: { ms: 0.62, is: 'RECALLED', src: 'the same wood-on-concrete row' } };
const muFloor = mat => ON_CONCRETE[mat] ? ON_CONCRETE[mat].ms : pair(mat, 'concrete').ms;

function crushOf(mat, grainAxis, pushAxis) { const B = BEARING[mat]; if (!B) return null;
  if (B.any) return B.any.MPa * 1e6; const par = grainAxis != null && grainAxis === pushAxis; return (par ? B.par : B.perp).MPa * 1e6; }
const gAxis = g => g ? g.findIndex(v => v !== 0) : null;

/** 1. STANDING. specs: recipe specs { name: { kind, material, size [m], at [m], grain? } }, floorY. Returns { stands, supports, problems[] }
 *  supports[n] = [{ on: name | 'the ground', patch: [x0, x1, z0, z1] (m), area (m2) }] */
export function benchStatic(specs, floorY) {
  const names = Object.keys(specs), bench = names.filter(n => specs[n].kind === 'bench'), problems = [];
  const bot = n => specs[n].at[1] - specs[n].size[1] / 2, top = n => specs[n].at[1] + specs[n].size[1] / 2;
  const rect = n => [specs[n].at[0] - specs[n].size[0] / 2, specs[n].at[0] + specs[n].size[0] / 2, specs[n].at[2] - specs[n].size[2] / 2, specs[n].at[2] + specs[n].size[2] / 2];
  for (const n of names) if (bot(n) < floorY - 1e-6) problems.push(`"${n}" starts ${((floorY - bot(n)) * 1000).toFixed(2)} mm BELOW the floor`);
  const supports = {}, stands = {};
  for (const n of bench) { const r = rect(n), list = [];
    if (Math.abs(bot(n) - floorY) < 1e-5) list.push({ on: 'the ground', patch: r, area: (r[1] - r[0]) * (r[3] - r[2]) });
    for (const m of bench) if (m !== n && Math.abs(top(m) - bot(n)) < 1e-5) { const q = rect(m), p = [Math.max(r[0], q[0]), Math.min(r[1], q[1]), Math.max(r[2], q[2]), Math.min(r[3], q[3])];
      if (p[1] - p[0] > 1e-6 && p[3] - p[2] > 1e-6) list.push({ on: m, patch: p, area: (p[1] - p[0]) * (p[3] - p[2]) }); }
    supports[n] = list; }
  let grew = true; while (grew) { grew = false; for (const n of bench) if (!stands[n] && supports[n].some(s => s.on === 'the ground' || stands[s.on])) { stands[n] = supports[n].map(s => s.on).join(' + '); grew = true; } }
  for (const n of bench) if (!stands[n]) problems.push(`bench part "${n}" stands on nothing`);
  // the stack's own weight: each bench part's weight passed down, split over its supports by patch area (OURS: a rigid part on rigid supports)
  const own = n => { const s = specs[n], M = MATERIALS[s.material]; return (M && M.density ? M.density : 0) * s.size[0] * s.size[1] * s.size[2] * G; };
  const order = bench.filter(n => stands[n]).sort((a, b) => top(b) - top(a)), down = Object.fromEntries(bench.map(n => [n, { N: 0, mx: 0, mz: 0 }]));
  for (const n of order) { const d = down[n]; d.N += own(n); d.mx += own(n) * specs[n].at[0]; d.mz += own(n) * specs[n].at[2];
    const A = supports[n].reduce((s, q) => s + q.area, 0);
    // tipping on its own stack: the weight's line must fall inside the box round its support patches
    const bx = [Math.min(...supports[n].map(q => q.patch[0])), Math.max(...supports[n].map(q => q.patch[1])), Math.min(...supports[n].map(q => q.patch[2])), Math.max(...supports[n].map(q => q.patch[3]))];
    const cx = d.mx / d.N, cz = d.mz / d.N; if (cx < bx[0] - 1e-6 || cx > bx[1] + 1e-6 || cz < bx[2] - 1e-6 || cz > bx[3] + 1e-6) problems.push(`bench part "${n}" would TIP over under its own stack: its weight falls at x ${(cx * 1000).toFixed(1)}, z ${(cz * 1000).toFixed(1)} mm, outside what holds it up (x ${(bx[0] * 1000).toFixed(1)}..${(bx[1] * 1000).toFixed(1)}, z ${(bx[2] * 1000).toFixed(1)}..${(bx[3] * 1000).toFixed(1)} mm)`);
    for (const q of supports[n]) { const share = d.N * q.area / A, c1 = crushOf(specs[n].material, gAxis(specs[n].grain), 1), c2 = q.on === 'the ground' ? crushOf('concrete', null, 1) : crushOf(specs[q.on].material, gAxis(specs[q.on].grain), 1);
      if (c1 == null || c2 == null) { problems.push(`bench part "${n}" on ${q.on}: no sourced crushing strength for ${c1 == null ? specs[n].material : specs[q.on].material} (benchcheck.mjs BEARING)`); continue; }
      const sig = share / q.area; if (sig > Math.min(c1, c2)) problems.push(`bench part "${n}" CRUSHES ${q.on} under its own stack: ${(sig / 1e6).toFixed(2)} MPa on ${(q.area * 1e6).toFixed(1)} mm2 > ${(Math.min(c1, c2) / 1e6).toFixed(2)} MPa`);
      if (q.on !== 'the ground') { const u = down[q.on]; u.N += share; u.mx += share * (q.patch[0] + q.patch[1]) / 2; u.mz += share * (q.patch[2] + q.patch[3]) / 2; } }
    const Pcr = buckle(specs[n]); if (d.N > Pcr) problems.push(`bench part "${n}" BUCKLES under its own stack: ${d.N.toFixed(2)} N > Euler ${Pcr.toFixed(4)} N`); }
  return { stands, supports, problems, ownWeight: Object.fromEntries(bench.map(n => [n, own(n)])) };
}
/** Euler buckling load of a bench part standing up (free at the top, K = 2): pi^2 E I_min / (2 H)^2. N. Short stocky parts come out huge (crushing governs them). */
export function buckle(s) { const H = s.size[1], b = s.size[0], d = s.size[2], I = Math.min(b * d ** 3, d * b ** 3) / 12, g = gAxis(s.grain);
  let E = E_OF[s.material] ?? null; if (E == null) return Infinity; if ((s.material === 'pine' || s.material === 'oak') && g != null && g !== 1) E *= 0.078;
  return Math.PI ** 2 * E * I / (4 * H * H); }
export const BUCKLE_SRC = 'Euler column load pi^2 E I / (K L)^2, K = 2 for a column fixed at the base and free at the top (theoretical value; e.g. AISC Specification commentary table C-A-7.1); E across the grain = E_L x 0.078 (Wood Handbook table 5-1 loblolly E_T/E_L, the smaller ratio on the shelf)';

/** 2. CARRYING: a meter joint (holds nothing) that reads, every substep, the impulses the physics puts on each bench part. Wraps R._push
 *  (contacts and the custom joints go through it). Welds that end on a bench part are not read (the jaw plates; logged as untested). */
export function benchMeter(R, specs, st, o = {}) {
  const bench = Object.keys(specs).filter(n => specs[n].kind === 'bench'); if (!bench.length) return null;
  const bodies = Object.fromEntries(bench.map(n => [n, o.parts[n]])), acc = new Map();
  for (const n of bench) { const b = bodies[n]; b._bench = n; acc.set(b, { F: [0, 0, 0], M: [0, 0, 0] }); }
  const push0 = R._push;
  R._push = function (b, rx, ry, rz, px, py, pz, sg) { if (b && b.fixed && b._bench) { const a = acc.get(b), S = b.S, o2 = b.off, wx = S[o2] + rx, wy = S[o2 + 1] + ry, wz = S[o2 + 2] + rz, fx = px * sg, fy = py * sg, fz = pz * sg;
      a.F[0] += fx; a.F[1] += fy; a.F[2] += fz; a.M[0] += wy * fz - wz * fy; a.M[1] += wz * fx - wx * fz; a.M[2] += wx * fy - wy * fx; }
    return push0.call(this, b, rx, ry, rz, px, py, pz, sg); };
  const top = n => specs[n].at[1] + specs[n].size[1] / 2, order = bench.filter(n => st.stands[n]).sort((a, b) => top(b) - top(a));
  const worst = Object.fromEntries(bench.map(n => [n, { bearing: 0, lift: 0, slide: 0, tip: 0, buckle: 0, why: '', t: -1, run: { lift: 0, slide: 0, tip: 0, bearing: 0, buckle: 0 }, failed: [] }]));
  const Pcr = Object.fromEntries(bench.map(n => [n, buckle(specs[n])]));
  const gj = {};
  for (const n of bench) { const grp = specs[n].group, mt = grp && st.supports[n].find(q => q.on !== 'the ground' && specs[q.on].group === grp);
    if (mt) { worst[n].joined = true; gj[n] = groupJoint({ ...specs[n], name: n }, { ...specs[mt.on], name: mt.on }, specs[n].joinedBy); worst[n].join = 0; worst[n].run.join = 0; } }
  const avgBuf = new Map();
  const breach = new Map();   // (part, kind) -> [[t, h], ...] the breached substeps inside the last PERSIST.window
  const note = (n, k, r, h, t, rec, msg) => { const key = n + '|' + k; let q = breach.get(key); if (!q) breach.set(key, q = []);
    if (r > 1) q.push([t, h]); while (q.length && q[0][0] <= t - PERSIST.window) q.shift();
    const sum = q.reduce((s2, e) => s2 + e[1], 0); rec.run[k] = sum;
    if (sum >= PERSIST.s - 1e-12 && !rec.failed.includes(k)) { rec.failed.push(k); if (rec.t < 0) { rec.t = t; rec.why = `${k} at ${t.toFixed(4)} s (${(sum * 1000).toFixed(1)} ms past the limit in the last ${PERSIST.window * 1000} ms; ${msg})`; } } };
  const m = R.joint({ kind: 'meter', name: 'bench meter', a: bodies[bench[0]], b: bodies[bench[0]], stateInit: [], worst,
    begin() {}, solve() {},
    end(R2, h, t) { const ih2 = 1 / (h * h), W = Object.fromEntries(bench.map(n => [n, { F: [0, 0, 0], M: [0, 0, 0] }]));
      for (const n of bench) { const a = acc.get(bodies[n]), w = W[n]; for (let k = 0; k < 3; k++) { w.F[k] = a.F[k] * ih2; w.M[k] = a.M[k] * ih2; a.F[k] = 0; a.M[k] = 0; }
        const wt = st.ownWeight[n], c = specs[n].at; w.F[1] -= wt; w.M[0] += c[1] * 0 - c[2] * (-wt); w.M[2] += c[0] * (-wt) - c[1] * 0; }   // + its own weight at its centre
      // the testing machine's frame (load.reactsOn): the crosshead pulls the part one way and its frame the other, at the crosshead
      if (o.reaction) { const rr = o.reaction(), u = W[rr.on]; if (u) { const f = rr.F, p = rr.at; for (let k = 0; k < 3; k++) u.F[k] += f[k];
        u.M[0] += p[1] * f[2] - p[2] * f[1]; u.M[1] += p[2] * f[0] - p[0] * f[2]; u.M[2] += p[0] * f[1] - p[1] * f[0]; } }
      // AVERAGED over PERSIST.avg (round 2): a bench part moves by the IMPULSE it gets over time, not by one substep's solver residual (the
      // clamp's pull and the board's press land in different passes: a 2 kN squeeze can read 30 N "up" on one substep and 30 N down the next)
      for (const n of bench) { let q = avgBuf.get(n); if (!q) avgBuf.set(n, q = []); q.push([h, [...W[n].F], [...W[n].M]]); let tot = q.reduce((s2, e) => s2 + e[0], 0);
        while (q.length > 1 && tot - q[0][0] >= PERSIST.avg - 1e-12) { tot -= q[0][0]; q.shift(); }
        const w = W[n]; for (let k = 0; k < 3; k++) { w.F[k] = q.reduce((s2, e) => s2 + e[0] * e[1][k], 0) / tot; w.M[k] = q.reduce((s2, e) => s2 + e[0] * e[2][k], 0) / tot; } }
      for (const n of order) { const w = W[n], rec = worst[n], grp = specs[n].group;
        // a part JOINED to the part under it (same "group": one piece, e.g. a stop screwed to the bench) hands it its whole load, moment and all
        const mate = grp && st.supports[n].find(q => q.on !== 'the ground' && specs[q.on].group === grp);
        if (mate) { const u = W[mate.on]; for (let k = 0; k < 3; k++) { u.F[k] += w.F[k]; u.M[k] += w.M[k]; }
          // the screws that make it one piece: sideways = the force across the join, along = lift + tipping moment over half its footprint
          const J = gj[n]; if (J && !J.unlimited) { const p = mate.patch, yb = specs[n].at[1] - specs[n].size[1] / 2, cx = (p[0] + p[1]) / 2, cz = (p[2] + p[3]) / 2, N0 = -w.F[1];
            const Mx = w.M[0] - (yb * w.F[2] - cz * w.F[1]), Mz = w.M[2] - (cx * w.F[1] - yb * w.F[0]);
            const T = Math.max(0, Math.max(Math.abs(Mx) / ((p[3] - p[2]) / 2), Math.abs(Mz) / ((p[1] - p[0]) / 2)) - N0, -N0), V = Math.hypot(w.F[0], w.F[2]);
            const r = J.combine ? J.combine(V, T) : Math.sqrt((V / J.lateral) ** 2 + (T / J.axial) ** 2); if (r > rec.join) rec.join = r;
            note(n, 'join', r, h, t, rec, `its screws: ${V.toFixed(1)} N across of ${J.lateral.toFixed(1)}, ${T.toFixed(1)} N pulled of ${J.axial.toFixed(1)} (${J.kind === 'bolt' ? 'EC3 table 3.4' : 'EC5 (8.28)'})`); }
          continue; }
        const sp = st.supports[n], N = -w.F[1];
        const bx = [Math.min(...sp.map(q => q.patch[0])), Math.max(...sp.map(q => q.patch[1])), Math.min(...sp.map(q => q.patch[2])), Math.max(...sp.map(q => q.patch[3]))];
        const yb = specs[n].at[1] - specs[n].size[1] / 2, cx = (bx[0] + bx[1]) / 2, cz = (bx[2] + bx[3]) / 2;
        // the moment about the middle of its footprint (at its bottom): M_c = M_o - c x F
        const Mcx = w.M[0] - (yb * w.F[2] - cz * w.F[1]), Mcz = w.M[2] - (cx * w.F[1] - yb * w.F[0]);
        const ms = Math.min(...sp.map(q => q.on === 'the ground' ? muFloor(specs[n].material) : pair(specs[n].material, specs[q.on].material).ms));
        const H = Math.hypot(w.F[0], w.F[2]);
        const ratios = { lift: N <= 0 ? Infinity : 0, slide: N > 0 ? H / (ms * N) : (H > 1e-6 ? Infinity : 0),
          tip: N > 0 ? Math.max(Math.abs(Mcx / N) / ((bx[3] - bx[2]) / 2), Math.abs(Mcz / N) / ((bx[1] - bx[0]) / 2)) : 0, buckle: N / Pcr[n], bearing: 0 };
        // the vertical load shared over the supports by the LEVER RULE: the least-squares reactions R_q at the patch middles that carry N and
        // put its line where it falls (CoP); sideways load shared the same way. A support that would have to pull = it lifts off that one.
        const R = leverShare(sp, Math.max(0, N), cx - Mcz / Math.max(N, 1e-12), cz + Mcx / Math.max(N, 1e-12));
        sp.forEach((q, i) => { const share = R[i], c1 = crushOf(specs[n].material, gAxis(specs[n].grain), 1), c2 = q.on === 'the ground' ? crushOf('concrete', null, 1) : crushOf(specs[q.on].material, gAxis(specs[q.on].grain), 1);
          if (share < -1e-6 * Math.max(1, N)) ratios.lift = Math.max(ratios.lift, 1 + (-share) / Math.max(N, 1));
          ratios.bearing = Math.max(ratios.bearing, c1 == null || c2 == null ? Infinity : Math.max(0, share) / q.area / Math.min(c1, c2));
          if (q.on !== 'the ground') { const f = N > 0 ? share / N : 1 / sp.length, u = W[q.on], px = (q.patch[0] + q.patch[1]) / 2, pz = (q.patch[2] + q.patch[3]) / 2;
            const F = [w.F[0] * f, -share, w.F[2] * f]; for (let k = 0; k < 3; k++) u.F[k] += F[k];   // the force it passes down, at the patch middle
            u.M[0] += yb * F[2] - pz * F[1]; u.M[1] += pz * F[0] - px * F[2]; u.M[2] += px * F[1] - yb * F[0]; } });
        for (const k of ['lift', 'slide', 'tip', 'buckle', 'bearing']) { const r = ratios[k]; if (r > rec[k] && r !== Infinity) rec[k] = r; if (r === Infinity) rec[k] = Infinity;
          note(n, k, r, h, t, rec, `load down ${N.toFixed(1)} N, sideways ${H.toFixed(1)} N, friction ${ms}`); } } } });
  m.report = () => Object.fromEntries(bench.map(n => { const r = worst[n]; return [n, { worst: { bearing: +r.bearing.toFixed(4), lift: r.lift === Infinity ? 'LIFTED' : 0, slide: +(+r.slide).toFixed(4), tip: +(+r.tip).toFixed(4), buckle: +r.buckle.toExponential(3), ...(gj[n] ? { join: +(r.join || 0).toFixed(4) } : {}) },
    ...(gj[n] ? { joinedBy: gj[n].unlimited ? 'UNLIMITED: ' + gj[n].unlimited : gj[n].label } : {}), failed: r.failed, first: r.why }]; }));
  /** groups with no limit: the audit lists them with the other unlimited joints (round 2) */
  m.unlimited = () => Object.entries(gj).filter(([, J]) => J.unlimited).map(([n, J]) => ({ joint: 'group ' + specs[n].group + ': ' + n, kind: 'group', noLimit: J.unlimited }));
  m.clean = () => bench.every(n => worst[n].failed.length === 0);
  m.joined = () => bench.filter(n => worst[n].joined);
  return m;
}

/** the lever rule over support patches: vertical reactions R_q (at the patch middles x_q, z_q) with sum N and moment balance about the
 *  load's line (xc, zc): the least-norm solution of [1; x; z] R = [N; N xc; N zc] (one support: R = N; two: the lever; more: least squares). */
export function leverShare(sp, N, xc, zc) { const m = sp.length; if (m === 1) return [N];
  const X = sp.map(q => (q.patch[0] + q.patch[1]) / 2 - xc), Z = sp.map(q => (q.patch[2] + q.patch[3]) / 2 - zc);
  const rows = [Array(m).fill(1), X, Z], b = [N, 0, 0];
  // A A^T (3x3), regularised a hair so supports in one line still solve (the moment about that line is then taken as zero)
  const AA = [0, 1, 2].map(i => [0, 1, 2].map(j => rows[i].reduce((s, v, k) => s + v * rows[j][k], 0) + (i === j ? 1e-12 : 0)));
  const y = solve3(AA, b); return Array.from({ length: m }, (_, k) => rows[0][k] * y[0] + rows[1][k] * y[1] + rows[2][k] * y[2]); }
function solve3(A, b) { const M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < 3; c++) { let p = c; for (let r = c + 1; r < 3; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r; [M[c], M[p]] = [M[p], M[c]];
    if (Math.abs(M[c][c]) < 1e-30) continue; for (let r = 0; r < 3; r++) if (r !== c) { const f = M[r][c] / M[c][c]; for (let k = c; k < 4; k++) M[r][k] -= f * M[c][k]; } }
  return [0, 1, 2].map(i => Math.abs(M[i][i]) < 1e-30 ? 0 : M[i][3] / M[i][i]); }

/** 3a. THE FLOOR every substep: a box corner under the floor plane y = floorY is pushed back up to it (normal only). Holds nothing else. */
export function floorGuard(R, floorY) {
  const P = new Float64Array(3), took = new Map(); let worst = 0, pushes = 0;   // took: each body's push from the guard this substep (test kinds read it: sit)
  const g = R.joint({ kind: 'floor', name: 'the floor, every substep', a: R.bodies[0], b: R.bodies[0], stateInit: [], took,
    get worstMm() { return worst * 1000; }, get pushes() { return pushes; },
    begin() {}, end() {},
    solve(R2) { for (const b of R2.bodies) { if (b.fixed || b.shape !== 'box') continue; const h = b.h, S = b.S, o = b.off;
      for (let c = 0; c < 8; c++) { b.toWorld([(c & 1 ? 1 : -1) * h[0], (c & 2 ? 1 : -1) * h[1], (c & 4 ? 1 : -1) * h[2]], P); const d = floorY - P[1]; if (d <= 1e-6) continue;
        if (d > worst) worst = d; const rx = P[0] - S[o], ry = P[1] - S[o + 1], rz = P[2] - S[o + 2], w = R2._w(b, rx, ry, rz, 0, 1, 0); if (w <= 0) continue;
        pushes++; took.set(b, (took.get(b) || 0) + d / w); R2._push(b, rx, ry, rz, 0, d / w, 0, 1); } } } });
  return g;
}

/** 3b. THE ENERGY LEDGER (a meter): the free parts' energy (R.energyTotal: motion, spin, height) against the work put in. inputs: a function
 *  (h, t) -> J of work this substep (the crosshead, a clamp). tolerance OURS: 1 J + 5% of the work in (a substep's lag, contact give). */
export function energyLedger(R, g, inputs) {
  let E0 = null, W = 0, worst = 0, worstT = -1;   // E0 read at the first substep (the bodies are not in the world's state before it)
  const m = R.joint({ kind: 'meter', name: 'energy ledger', a: R.bodies[0], b: R.bodies[0], stateInit: [], begin() {}, solve() {},
    end(R2, h, t) { if (E0 === null) E0 = R2.energyTotal(g); for (const f of inputs) W += f(h, t); const gain = R2.energyTotal(g) - E0 - W, tol = 1 + 0.05 * Math.abs(W); if (gain - tol > worst) { worst = gain - tol; worstT = t; } } });
  m.report = () => ({ start_J: E0 === null ? null : +E0.toFixed(3), workIn_J: +W.toFixed(3), now_J: E0 === null ? null : +R.energyTotal(g).toFixed(3), worstUnpaid_J: +worst.toFixed(3), at_s: +worstT.toFixed(4), clean: worst <= 0 });
  return m;
}

export function jointsOutside(R, tested, { allowed = [], own = new Set() } = {}) {
  const T = new Set(tested), A = new Set(allowed), out = [], nm = b => b ? (b.name || 'a body') : 'the world';
  const look = (kind, j, a, b, broken = false) => { if (own.has(j)) return; const ia = T.has(a), ib = b != null && T.has(b); if (ia === ib) return;
    const other = ia ? b : a; if (other != null && A.has(other)) return; out.push({ kind, name: j.name || kind, between: [nm(a), nm(b)], broken: !!broken }); };
  for (const w of R.welds) look(w.tag ? 'weld (' + w.tag + ')' : 'weld', w, w.a, w.b ?? null, w.broken);
  for (const c of R.custom) { if (c.a === c.b) continue; look(c.kind || 'joint', c, c.a, c.b ?? null, c.broken); }
  for (const c of R.cables || []) look('cable', c, c.a, c.b ?? null);
  for (const g of R.gears || []) look('gear', g, g.a, g.b);
  for (const x of R.axles || []) look('axle', x, x.body || x.a, null);
  for (const m of R.motors || []) look('motor', m, m.body || m.a, m.b ?? null);
  return out;
}

export function clauses(obj) { const voidedBy = Object.entries(obj).filter(([, v]) => v !== true).map(([k]) => k); return { happened: voidedBy.length === 0, voidedBy }; }
