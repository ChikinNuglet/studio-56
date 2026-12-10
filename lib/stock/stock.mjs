

import { adapters as A } from '../physics/src/index.mjs';

const lerp = (a, b, k) => a + (b - a) * k, logLerp = (a, b, k) => Math.exp(lerp(Math.log(a), Math.log(b), k));
const dialOf = (marks, d) => { if (typeof d === 'number') return Math.max(0, Math.min(1, d)); if (d in marks) return marks[d].at; throw new Error('stock: no mark called "' + d + '". Marks: ' + Object.keys(marks).join(', ')); };

export const MARKS = {
  playdough: { jelly: { at: 0.0 }, dough: { at: 0.35 }, clay: { at: 0.7 }, stone: { at: 1.0 } },
  fabric:    { silk: { at: 0.0 }, cloth: { at: 0.35 }, paper: { at: 0.7 }, card: { at: 1.0 } },
  wire:      { noodle: { at: 0.0 }, rope: { at: 0.3 }, springy: { at: 0.65 }, steel: { at: 1.0 } },
};

/** A lump from the tub. lump = { positions, index } (a closed mesh). Other opts pass straight to the engine (at, colliders, kick, lock...). */
export function playdough(world, lump, o = {}) {
  const k = dialOf(MARKS.playdough, o.dial ?? 'dough');
  return A.dough(world, { cells: [4, 4, 4], ...o, positions: lump.positions, index: lump.index,
    stiffness: o.stiffness ?? logLerp(0.006, 0.9, k),      // how hard the whole lump pulls back to its shape
    edge: o.edge ?? logLerp(0.08, 1e-5, k) });             // how much its inside lets itself be stretched
}
/** A solid is playdough that will not give. */
export const solid = (world, lump, o = {}) => playdough(world, lump, { ...o, dial: 'stone' });

/** A cut off the roll. sheet = { positions, index } (a thin slab, hanging down its own y from where it is pinned). */
export function fabric(world, sheet, o = {}) {
  const k = dialOf(MARKS.fabric, o.dial ?? 'cloth');
  return A.cape(world, { planar: null, wind: 0, ...o, positions: sheet.positions, index: sheet.index,
    bend: o.bend ?? logLerp(8, 0.05, k),                   // how easily it folds (the engine: 5 floppy .. 0.5 stiff)
    drag: o.drag ?? lerp(1.2, 0.4, k),                     // light stuff is slowed more by the air
    gravity: o.gravity ?? lerp(0.6, 1, k) });              // silk floats down, card drops
}

/** A length of wire. joints = [[x,y,z], ...] along it at rest, root first, in the holder's frame. */
export function wire(world, joints, o = {}) {
  const k = dialOf(MARKS.wire, o.dial ?? 'springy');
  return A.chain(world, { drag: 1.2, ...o, joints, stiffness: o.stiffness ?? logLerp(0.012, 1, k) });
}

class HandGroup {
  constructor(driver, soft) { this.type = 'hand'; this.name = 'hand'; this.driver = driver; this.compliance = soft; this.ids = []; this.local = []; this.enabled = 0; }
  solve(W) { if (!this.enabled || !this.ids.length) return;
    const x = W.x, w = W.w, ids = this.ids, l = this.local, m = this.driver.m, p = this.driver.pos, alpha = this.compliance * W.invSdt2;
    for (let i = 0; i < ids.length; i++) { const lx = l[3 * i], ly = l[3 * i + 1], lz = l[3 * i + 2], id = ids[i], o = 3 * id, wi = w[id]; if (wi === 0) continue;
      const tx = p[0] + m[0] * lx + m[3] * ly + m[6] * lz, ty = p[1] + m[1] * lx + m[4] * ly + m[7] * lz, tz = p[2] + m[2] * lx + m[5] * ly + m[8] * lz, k = wi / (wi + alpha);
      x[o] += (tx - x[o]) * k; x[o + 1] += (ty - x[o + 1]) * k; x[o + 2] += (tz - x[o + 2]) * k; } }
}
const qMul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const qAxis = (ax, ang) => { const L = Math.hypot(ax[0], ax[1], ax[2]) || 1, s = Math.sin(ang / 2) / L; return [ax[0] * s, ax[1] * s, ax[2] * s, Math.cos(ang / 2)]; };
const qRot = (q, v) => { const [x, y, z, w] = q, ix = w * v[0] + y * v[2] - z * v[1], iy = w * v[1] + z * v[0] - x * v[2], iz = w * v[2] + x * v[1] - y * v[0], iw = -x * v[0] - y * v[1] - z * v[2];
  return [ix * w + iw * -x + iy * -z - iz * -y, iy * w + iw * -y + iz * -x - ix * -z, iz * w + iw * -z + ix * -y - iy * -x]; };
let HANDS = 0;
/** A hand for one piece of stuff. Call before world.finalize(). o.soft: 0 firm (default), bigger = gentler. */
export function hand(world, stuff, o = {}) {
  const body = stuff.body; if (!body) throw new Error('stock.hand: give it what playdough / fabric / wire returned');
  const driver = world.driver(o.name || 'hand' + (++HANDS), { piece: { kind: 'hand', name: o.name || 'hand' } }), group = new HandGroup(driver, o.soft ?? 0); body.groups.push(group);
  const h = { driver, group, held: false, centre: [0, 0, 0], count: 0,
    /** Take hold, now, of every point of the stuff that `pick(x, y, z, i)` says yes to (world places; no pick = all of it). Call from drive(). */
    grip(w, pick) { const x = w.x, p0 = body.p0, ids = [], c = [0, 0, 0];
      for (let i = 0; i < body.n; i++) { const o3 = 3 * (p0 + i); if (!pick || pick(x[o3], x[o3 + 1], x[o3 + 2], i)) { ids.push(p0 + i); c[0] += x[o3]; c[1] += x[o3 + 1]; c[2] += x[o3 + 2]; } }
      if (!ids.length) { h.held = false; group.enabled = 0; h.count = 0; return 0; }
      c[0] /= ids.length; c[1] /= ids.length; c[2] /= ids.length; group.ids = ids; group.local = ids.flatMap(id => [x[3 * id] - c[0], x[3 * id + 1] - c[1], x[3 * id + 2] - c[2]]);
      h.centre = c; h.count = ids.length; h.held = true; group.enabled = 1; driver.set(c, [0, 0, 0, 1]); return ids.length; },
    /** Where the held points' middle should be now, and (optional) how they are turned from how they were taken. */
    carry(pos, quat) { driver.set(pos, quat || [0, 0, 0, 1]); },
    /** Shove what is held this far from where it was taken. */
    push(d) { driver.set([h.centre[0] + d[0], h.centre[1] + d[1], h.centre[2] + d[2]], [0, 0, 0, 1]); },
    /** Swing what is held round the line through P along `axis`, by `angle` (radians), ending `lift` higher: a fold, a bend, a twist. */
    turn(P, axis, angle, lift = 0) { const q = qAxis(axis, angle), r = qRot(q, [h.centre[0] - P[0], h.centre[1] - P[1], h.centre[2] - P[2]]); driver.set([P[0] + r[0], P[1] + r[1] + lift, P[2] + r[2]], q); },
    /** Stay exactly where the hand is. (Every step the hand is holding, it must be told where to be: carry, push, turn or stay.) */
    stay() { driver.set(Array.from(driver.pos), Array.from(driver.q)); },
    letGo() { h.held = false; group.enabled = 0; },
    /** Where the held points really are now, on average (they can lag a gentle hand): for measuring. */
    where(w) { const x = w.x, c = [0, 0, 0]; for (const id of group.ids) { c[0] += x[3 * id]; c[1] += x[3 * id + 1]; c[2] += x[3 * id + 2]; } const n = group.ids.length || 1; return [c[0] / n, c[1] / n, c[2] / n]; } };
  return h;
}

/** FEEL: what is this stuff like? A gentle hand takes hold of part of it and pulls a set distance with a set strength; what comes back is
 *  how far the stuff let itself be moved (give: 0 = would not budge, 1 = came all the way), and how much of that it keeps after the hand lets go.
 *  make(world) builds the stuff in a fresh world and returns it. o.pick (which points, world places), o.pull [dx,dy,dz] (default 0.3 down),
 *  o.strength (the hand's softness, default 0.002: the same hand for everything, so results can be set side by side), o.hold seconds (1), o.rest seconds (1). */
export function feel(World, make, o = {}) {
  const world = new World({ seed: 3, gravity: o.gravity || [0, -9, 0] }), stuff = make(world), h = hand(world, stuff, { soft: o.strength ?? 0.002 });
  world.finalize(); const pull = o.pull || [0, -0.3, 0], L = Math.hypot(...pull), T0 = o.settle ?? 0.5, T1 = T0 + (o.hold ?? 1), T2 = T1 + (o.rest ?? 1); let took = false, start = null, atHold = null;
  const along = (a, b) => ((b[0] - a[0]) * pull[0] + (b[1] - a[1]) * pull[1] + (b[2] - a[2]) * pull[2]) / L;
  const drive = (k, w) => { const t = (k + 1) / world.rate; if (o.drive) o.drive(t, w);
    if (!took && t >= T0) { took = true; h.grip(w, o.pick); start = h.centre.slice(); }
    if (took && t < T1) { const f = Math.min(1, (t - T0) / 0.4); h.push(pull.map(v => v * f)); }
    if (took && t >= T1 && h.held) { atHold = h.where(w); h.letGo(); } };
  world.begin(drive); world.simulateTo(T2, drive);
  const end = h.where(world), moved = atHold ? along(start, atHold) : 0, kept = atHold ? along(start, end) : 0;
  return { points: h.count, give: +(moved / L).toFixed(3), keeps: +(kept / L).toFixed(3), springsBack: +((moved - kept) / L).toFixed(3) };
}

class PinGroup { constructor() { this.type = 'pin'; this.name = 'pin'; this.ids = []; this.at = []; this.enabled = 1; }
  solve(W) { if (!this.enabled) return; const x = W.x, ids = this.ids, a = this.at; for (let i = 0; i < ids.length; i++) { const o = 3 * ids[i]; x[o] = a[3 * i]; x[o + 1] = a[3 * i + 1]; x[o + 2] = a[3 * i + 2]; } } }
/** A pin for one piece of stuff. Before world.finalize(). Then, from drive(): p.set(world, pick) nails every point pick(x,y,z) says yes to, where it is now. p.pull() takes it out. */
export function pin(world, stuff) { const body = stuff.body, g = new PinGroup(); body.groups.push(g);
  return { group: g, count: 0, set(w, pick) { const x = w.x; for (let i = 0; i < body.n; i++) { const id = body.p0 + i, o = 3 * id; if (!pick || pick(x[o], x[o + 1], x[o + 2], i)) { g.ids.push(id); g.at.push(x[o], x[o + 1], x[o + 2]); } } this.count = g.ids.length; g.enabled = 1; return this.count; },
    pull() { g.ids = []; g.at = []; this.count = 0; } }; }
class GlueGroup { constructor() { this.type = 'glue'; this.name = 'glue'; this.pairs = []; this.enabled = 1; }
  solve(W) { if (!this.enabled) return; const x = W.x, w = W.w; for (const [a, b, L] of this.pairs) { const oa = 3 * a, ob = 3 * b, dx = x[oa] - x[ob], dy = x[oa + 1] - x[ob + 1], dz = x[oa + 2] - x[ob + 2], d = Math.hypot(dx, dy, dz), ws = w[a] + w[b]; if (!ws || d < 1e-9) continue;
      const c = (d - L) / d / ws; x[oa] -= dx * c * w[a]; x[oa + 1] -= dy * c * w[a]; x[oa + 2] -= dz * c * w[a]; x[ob] += dx * c * w[b]; x[ob + 1] += dy * c * w[b]; x[ob + 2] += dz * c * w[b]; } } }
/** Glue between two pieces of stuff (or one piece and itself). Before world.finalize(). Then, from drive(): g.set(world, reach) sticks every pair of points
 *  (one from each) that are within `reach` of each other right now; they keep that gap. g.peel() unsticks. Returns how many pairs stuck. */
export function glue(world, a, b = a) { const A = a.body, B = b.body, g = new GlueGroup(); B.groups.push(g);
  return { group: g, count: 0, set(w, reach = 0.06) { const x = w.x; for (let i = 0; i < A.n; i++) { const ia = A.p0 + i; for (let j = (A === B ? i + 2 : 0); j < B.n; j++) { const ib = B.p0 + j, d = Math.hypot(x[3 * ia] - x[3 * ib], x[3 * ia + 1] - x[3 * ib + 1], x[3 * ia + 2] - x[3 * ib + 2]); if (d <= reach) g.pairs.push([ia, ib, d]); } } this.count = g.pairs.length; return this.count; },
    peel() { g.pairs = []; this.count = 0; } }; }
/** A brush. thing = a three.js group or mesh that is already made (clay, dressed cloth, dressed wire). Every point pick(x, y, z) says yes to (in the thing's own
 *  space) takes the colour hex ('#rrggbb'). The ink line is left alone. Returns how many points were painted. NOT YET TRIED IN A BROWSER (written Nov 19). */
export function paint(thing, hex, pick) { const n = parseInt(hex.slice(1), 16), lin = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }, c = [lin(n >> 16 & 255), lin(n >> 8 & 255), lin(n & 255)]; let done = 0;
  const each = m => { if (m.userData && m.userData.shell) return; const g = m.geometry, col = g && g.attributes && g.attributes.color, pos = g && g.attributes && g.attributes.position; if (!col || !pos) return;
    for (let i = 0; i < pos.count; i++) if (!pick || pick(pos.getX(i), pos.getY(i), pos.getZ(i))) { col.setXYZ(i, c[0], c[1], c[2]); done++; } col.needsUpdate = true; };
  if (thing.traverse) thing.traverse(each); else each(thing); return done; }

class DentGroup {
  constructor(edges, give, lo = 0, hi = Infinity) { this.type = 'dent'; this.name = 'dent'; this.edges = edges; this.give = give; this.enabled = 1; this.L0 = Float64Array.from(edges.rest); this.lo = lo; this.hi = hi; }
  solve(W) { if (!this.enabled) return; const x = W.x, ids = this.edges.ids, L = this.edges.rest, G = this.give, one = typeof G === 'number', L0 = this.L0, lo = this.lo, hi = this.hi;
    for (let e = 0; e < L.length; e++) { const y = one ? G : G[e], a = 3 * ids[2 * e], b = 3 * ids[2 * e + 1], d = Math.hypot(x[a] - x[b], x[a + 1] - x[b + 1], x[a + 2] - x[b + 2]), s = (d - L[e]) / L[e];
      if (s > y) L[e] = d / (1 + y); else if (s < -y) L[e] = d / (1 - y);
      if (L[e] < lo * L0[e]) L[e] = lo * L0[e]; else if (L[e] > hi * L0[e]) L[e] = hi * L0[e]; } }   // lo/hi: how far a piece of clay may be squashed or stretched for good (clay flows, it does not crush to nothing)
}
// REAL CLAY, ANY GRID (Nov 19, the control passed): the same `give` acts softer on a finer grid and firmer with fewer steps, so the
// tool scales it: give = base x (10 mm / cell)^2 x (100 / substeps)^2 (cell = the cage's shortest edge; 60 steps a second). The base for modelling
// clay, set by the Army drop (dent 22-28 mm): 0.042 -> 23.3, 25.8, 25.8 mm on 12.5, 10 and 7.7 mm cages at 100 substeps. Ask for it
// by name: dent(clay, { real: 'modelling clay' }). It only holds with enough substeps (100 tested; at 20 the clay cannot get firm enough).
export const REAL_CLAY = { 'modelling clay': { base: 0.042, source: 'US Army / NIJ 0101.06 clay drop' } };
function cellOf(edges) { let m = Infinity; for (const L of edges.rest) if (L > 1e-9 && L < m) m = L; return m; }
/** Make clay keep a dent. clay = what playdough/solid returned (cage mode). give = how far it springs before it stays (0.02 = 2%),
 *  or real: 'modelling clay' for the measured clay (scaled to this clay's grid and substeps). */
export function dent(clay, o = {}) { const edges = clay.groups && clay.groups.edges; if (!edges) throw new Error('stock.dent: needs playdough in cage mode');
  let give = o.give ?? 0.02;
  if (o.real) { const r = REAL_CLAY[o.real]; if (!r) throw new Error('stock.dent: no real clay called "' + o.real + '". Known: ' + Object.keys(REAL_CLAY).join(', '));
    if (o.local) {   // each piece of clay gets the give for its OWN size (a graded block has small pieces where it is worked, big ones elsewhere)
      const ids = edges.ids, L = edges.rest, p0 = clay.body.p0, cell = new Map();
      for (let e = 0; e < L.length; e++) for (const q of [ids[2 * e], ids[2 * e + 1]]) cell.set(q, Math.min(cell.get(q) ?? Infinity, L[e]));
      give = new Float64Array(L.length); for (let e = 0; e < L.length; e++) { const h = 0.5 * (cell.get(ids[2 * e]) + cell.get(ids[2 * e + 1])); give[e] = r.base * (0.010 / h) ** 2 * (100 / clay.body.substeps) ** 2; }
    } else give = r.base * (0.010 / cellOf(edges)) ** 2 * (100 / clay.body.substeps) ** 2; }
  const g = new DentGroup(edges, give, o.lo ?? 0, o.hi ?? Infinity); const i = clay.body.groups.indexOf(edges); clay.body.groups.splice(i + 1, 0, g);
  if (clay.groups.whole) clay.groups.whole.stiffness = o.memory ?? 0;   // a whole-shape memory would pull the dent back out
  return g; }
/** A heavy ball that hits the clay and is slowed by it. Before world.finalize(). Returns { c, v, away() }.
 *  The contact is solved INSIDE the engine's step, interleaved with the clay's own rules o.passes times per substep (default 4),
 *  so the clay answers the ball in the same instant the ball pushes it (v1 pushed from outside the step and pumped energy). */
export function ball(world, clay, o = {}) { const body = clay.body, r = o.r ?? 0.03175, M = o.mass ?? 1.043, W = 1 / M, c = Float64Array.from(o.at || [0, 0.3, 0]), v = Float64Array.from(o.v || [0, 0, 0]), c0 = new Float64Array(3);
  const b = { c, v, r, mass: M, gone: false, away() { b.gone = true; } }, passes = o.passes ?? 4;
  const contact = (x, wt) => { for (let i = body.p0; i < body.p0 + body.n; i++) { const q = 3 * i, dx = x[q] - c[0], dy = x[q + 1] - c[1], dz = x[q + 2] - c[2], d = Math.hypot(dx, dy, dz), pen = r - d; if (pen <= 0 || d < 1e-12) continue;
      const wi = wt[i], s = pen / (wi + W), nx = dx / d, ny = dy / d, nz = dz / d; x[q] += nx * s * wi; x[q + 1] += ny * s * wi; x[q + 2] += nz * s * wi; c[0] -= nx * s * W; c[1] -= ny * s * W; c[2] -= nz * s * W; } };
  const others = body.groups.filter(g => g.type !== 'dent' && g.type !== 'shapeMatch' && g.name !== 'dent');   // only the clay's HOLDING rules repeat (edges, volume); giving way (dent) happens once per substep
  const group = { type: 'ball', name: 'ball', enabled: 1, solve(w) { if (b.gone) return; const sdt = w.sdt, g = w.gravity;
    c0.set(c); for (let k = 0; k < 3; k++) { v[k] += g[k] * sdt; c[k] += v[k] * sdt; }   // the ball's own fall this substep
    for (let p = 0; p < passes; p++) { contact(w.x, w.w); if (p < passes - 1) for (const gr of others) gr.solve(w); }
    for (let k = 0; k < 3; k++) v[k] = (c[k] - c0[k]) / sdt; } };
  body.groups.push(group);
  return b; }

// ---------------------------------------------------------------------------------------------------------------------
// DO NOT USE YET (Nov 19 test): under the Army ball press this block tore far worse than playdough's own cage (~2,200 crushed or
// inside-out pyramids against ~170). Kept for the record. The likely real fix for clay that flows is a different method (MPM).
// BLOCK (Claude Opus, Nov 19 2026): a block of clay built straight from its size, with no grid sticking out past it (the engine's
// voxel cage leaves posts at the corners), finer where it will be worked (o.fine: [x, z] on the top face). Same rules as playdough's
// cage (edges keep their length, every little pyramid keeps its volume), from the engine's own pieces; the engine is not changed.
// Real weight: mass from density x volume. Returns { body, groups: { edges, volume }, tetIds, top: [ids of the top face] } so
// dent() and ball() work on it.  size [x, y, z] metres; cells [nx, ny, nz]; grade 1 = even, bigger = finer toward the work spot.
import { DistanceGroup as _Dist, restLengths as _rest } from '../physics/src/constraints/distance.mjs';
import { TetVolumeGroup as _Vol, tetVolume as _tv, tetInvMasses as _tim } from '../physics/src/constraints/tetvolume.mjs';
export function block(world, o = {}) {
  const [SX, SY, SZ] = o.size || [0.16, 0.1, 0.16], [nx, ny, nz] = o.cells || [20, 12, 20], gr = o.grade ?? 1, [fx, fz] = o.fine || [0, 0];
  const axis = (n, lo, hi, f, g) => { const out = []; for (let i = 0; i <= n; i++) { const u = i / n, c = (f - lo) / (hi - lo);   // finer near f
      const s = u < c ? c - c * Math.pow((c - u) / c, g) : c + (1 - c) * Math.pow((u - c) / (1 - c), g); out.push(lo + (hi - lo) * (isFinite(s) ? s : u)); } return out; };
  const X = axis(nx, -SX / 2, SX / 2, fx, gr), Z = axis(nz, -SZ / 2, SZ / 2, fz, gr), Y = Array.from({ length: ny + 1 }, (_, j) => SY * (1 - Math.pow(1 - j / ny, gr)));
  const rad = o.radius ?? 0.0005, at = o.at || [0, rad + 1e-4, 0], id = (i, j, k) => i + (nx + 1) * (j + (ny + 1) * k), n = (nx + 1) * (ny + 1) * (nz + 1), nodes = new Float64Array(3 * n);
  for (let k = 0; k <= nz; k++) for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const q = 3 * id(i, j, k); nodes[q] = X[i] + at[0]; nodes[q + 1] = Y[j] + at[1]; nodes[q + 2] = Z[k] + at[2]; }
  // six pyramids per box, all sharing the box's long diagonal, so neighbouring boxes always meet face to face
  const K = [[0, 1, 3, 7], [0, 1, 5, 7], [0, 2, 3, 7], [0, 2, 6, 7], [0, 4, 5, 7], [0, 4, 6, 7]], tets = [];
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const v = c => id(i + (c & 1), j + ((c >> 1) & 1), k + ((c >> 2) & 1)); for (const t of K) tets.push(...t.map(v)); }
  const tetIds = new Int32Array(tets), seen = new Set(), E = [];
  for (let t = 0; t < tetIds.length / 4; t++) if (_tv(nodes, tetIds, t) < 0) { const s = tetIds[4 * t + 2]; tetIds[4 * t + 2] = tetIds[4 * t + 3]; tetIds[4 * t + 3] = s; }   // every pyramid facing the same way (the volume rule needs it)
  for (let t = 0; t < tetIds.length; t += 4) for (let a = 0; a < 4; a++) for (let b = a + 1; b < 4; b++) { const p = tetIds[t + a], q = tetIds[t + b], key = p < q ? p * n + q : q * n + p; if (!seen.has(key)) { seen.add(key); E.push(p, q); } }
  const edgeIds = new Int32Array(E), dens = o.density ?? 1500;   // kg per cubic metre (modelling clay ~1.5 g/cm3: assumed, it barely matters on a table)
  const invMass = _tim(nodes, tetIds, n, dens);
  const body = world.addBody({ kind: 'block', name: o.name || 'block', n, rest: nodes, invMass, radius: rad, substeps: o.substeps ?? 100, colliders: o.colliders || [], drag: o.drag ?? 2, gravity: 1 });
  const p0 = body.p0, G = a => { const r = new Int32Array(a.length); for (let i = 0; i < a.length; i++) r[i] = a[i] + p0; return r; };
  const edges = new _Dist(G(edgeIds), _rest(nodes, edgeIds), o.edge ?? 1e-7, { name: 'cageEdges' });
  const rv = new Float64Array(tetIds.length / 4); for (let i = 0; i < rv.length; i++) rv[i] = _tv(nodes, tetIds, i);
  const volume = new _Vol(G(tetIds), rv, o.volume ?? 1e-5); body.groups.push(edges, volume);
  const top = []; for (let k = 0; k <= nz; k++) for (let i = 0; i <= nx; i++) top.push(id(i, ny, k));
  return { body, kind: 'block', n, groups: { edges, volume }, tetIds, top, X, Y, Z }; }

import { crease, glueBlock, staple, Bench, PageContact, grab, CREASE_MARKS, GLUE_MARKS, STAPLE_MARKS } from './bindery.mjs';
// (read through getters: bindery.mjs -> materials.mjs -> stock.mjs is a loop, and whichever file loads first must not touch the others yet)
for (const [k, f] of [['crease', () => CREASE_MARKS], ['setGlue', () => GLUE_MARKS], ['staple', () => STAPLE_MARKS]]) Object.defineProperty(MARKS, k, { get: f, enumerable: true });
export const STOCK = { MARKS, playdough, solid, fabric, wire, hand, feel, pin, glue, paint, dent, ball, block, crease, setGlue: glueBlock, staple, grab,
  get Bench() { return Bench; }, get PageContact() { return PageContact; } };
