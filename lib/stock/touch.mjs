

// books, a plank on slats, two gears: they're supposed to just work."
//
// The engine part is physics/src/rigid.mjs (real rigid bodies, face-on-face contact, static + kinetic friction, bounce, axles, gears,
// motors, cables; deterministic, inside the World). This file is the shelf front: materials in, real weights and real friction out.
//
//   import { touchWorld, TOUCH } from './touch.mjs';
//   const T = touchWorld(world, { substeps: 20 });
//   T.floor('pine');                                              // the floor and what it is made of
//   const b = T.box({ size: [0.3, 0.05, 0.2], at, quat, material: 'pine' });   // weighs what that much pine weighs (or pass mass)
//   T.box({ size, at, mass: 0 })                                  // mass 0 = fixed: a slat, a shelf, a ramp, a wall
//   const g1 = T.gear('toy', { at, thick, material: 'steel' }), g2 = T.gear({ m: 1, z: 40 }, {...}); T.mesh(g1, g2); T.R.motor(g1.body, { speed, torque })
//   T.hang(weight, [0, 0.03, 0], [0, 2, 0], { length: 1, wire: TOUCH.wirePart('1 mm steel') })
//   T.finish();  world.finalize();  ...  b.matrix(m16) for three.js
//
// THE DIAL: friction. TOUCH.pair(a, b) -> { ms (static), mk (kinetic), e (bounce) } from the table below (sourced where it says so). A pair not
// in the table uses the geometric mean of the two materials' own pairs (the usual simulator rule); a material not in the table gets 0.5 / 0.4.
// Substeps are the second dial: 20 holds a 10-book stack still; fewer is cheaper and creeps more (see the studio research notes (not shipped)).

import { Rigid } from '../physics/src/rigid.mjs';
import { MATERIALS } from './materials.mjs';
import { part } from './workshop.mjs';

// ---- friction and bounce between two materials. ms static, mk kinetic, e coefficient of restitution.
export const FRICTION = {
  'pine|pine': { ms: 0.40, mk: 0.30, e: 0, source: 'wood on wood, dry: static 0.25-0.50, kinetic ~0.20 (Aira et al., Materiales de Construccion, Scots pine; same range quoted in MDPI Forests 13(7) 1078); a lab sheet 0.43 / 0.30; chestnut 0.36-0.55 / 0.28-0.39 (Agro ICM). Picked inside the ranges.' },
  'book|book': { ms: 0.51, mk: 0.40, e: 0, source: 'paper on paper static 0.507 at high load (arXiv 2602.14935, mu(N) = 0.507 (1 + 0.143/N)); kinetic 0.40 a PICK (not found); book covers are card or cloth, treated as paper' },
  'steel|steel': { ms: 0.74, mk: 0.57, e: 0.6, source: 'mild steel on mild steel, dry: 0.74 static, 0.57 kinetic (the classic handbook pair, as quoted by Engineering ToolBox; RECALLED, the row was not re-read); e 0.6 a pick for the test drop' },
  'modelling clay|pine': { ms: 0.60, mk: 0.50, e: 0, source: 'a PICK (no source found): plasticine grips wood; used only for the clay control on the ramp' },
  'granite|granite': { ms: 0.60, mk: 0.50, e: 0, source: 'granite joint surfaces: basic friction angle ~29-35 deg (Barton & Choubey 1977, RECALLED, not re-read): tan 31 deg = 0.60 static; kinetic 0.50 a PICK. Added Nov 26 by The Clay Render round 18' },
  'copper|copper': { ms: 1.0, mk: 0.3, e: 0, source: 'clean dry copper on copper: static ~1.0, kinetic ~0.3 (the classic handbook pair, as Engineering ToolBox lists it; RECALLED, not re-read). Added Nov 26 by The Lit Garage (Clyde) for wire touching wire' },
  'granite|turf': { ms: 0.60, mk: 0.50, e: 0, source: 'a GUESS (no source found): a block on grass over soil; GAPS row. Added Nov 26 by The Clay Render round 18' },
};
const key = (a, b) => (a < b ? a + '|' + b : b + '|' + a);
const self = (m) => FRICTION[m + '|' + m] || { ms: 0.5, mk: 0.4, e: 0 };
export function pair(a, b) {
  if (!a || !b) return { ms: 0.5, mk: 0.4, e: 0 };
  const f = FRICTION[key(a, b)]; if (f) return { ms: f.ms, mk: f.mk, e: f.e };
  const A = self(a), B = self(b); return { ms: Math.sqrt(A.ms * B.ms), mk: Math.sqrt(A.mk * B.mk), e: Math.max(A.e, B.e) };
}

/** A gear from the workshop (part('gear', dial): 'watch' .. 'toy' .. 'mill', or { m, z }), in metres: pitch = module x teeth. */
export function gearPart(d) { const g = typeof d === 'object' ? { kind: 'gear', ...d } : part('gear', d); return { ...g, pitch: g.m * g.z / 1000, outside: g.m * (g.z + 2) / 1000 }; }
/** A wire from its size: d metres, E from the material list. '1 mm steel', '2 mm steel', '1 mm copper'... */
export function wirePart(name) {
  const m = /^([\d.]+) mm (steel|copper)$/.exec(name); if (!m) throw new Error('touch.wirePart: say "1 mm steel" or "2 mm copper"');
  const d = +m[1] / 1000, E = m[2] === 'steel' ? MATERIALS.steel.E : 117e9;   // copper 117 GPa: RECALLED (a common handbook value)
  return { name, d, A: Math.PI * d * d / 4, E, EA: E * Math.PI * d * d / 4, density: m[2] === 'steel' ? MATERIALS.steel.density : MATERIALS.copper.density };
}

/** The studio's solid-contact helper around one Rigid. */
export function touchWorld(world, o = {}) {
  const R = new Rigid(world, { substeps: o.substeps ?? 20, iters: o.iters ?? 1, margin: o.margin, anchor: o.anchor, mix: (a, b) => (a.material && b.material ? pair(a.material, b.material) : null) });
  const T = {
    R,
    floor(material = 'pine', y = 0) { return R.plane({ n: [0, 1, 0], d: y, material }); },
    /** a box of a material; mass from its density unless given; mass 0 = fixed */
    box(s) { const m = s.mass ?? (MATERIALS[s.material] && MATERIALS[s.material].density ? MATERIALS[s.material].density * s.size[0] * s.size[1] * s.size[2] : 1);
      return R.box({ ...s, mass: m }); },
    /** a disc (short cylinder: a coin, a washer, a puck), axis along its local y; r and thick in metres; weighs pi r^2 t x density (Nov 27) */
    disc(s) { const m = s.mass ?? (MATERIALS[s.material] && MATERIALS[s.material].density ? MATERIALS[s.material].density * Math.PI * s.r * s.r * s.thick : 1); return R.disc({ ...s, mass: m }); },
    ball(s) { const m = s.mass ?? (MATERIALS[s.material] && MATERIALS[s.material].density ? MATERIALS[s.material].density * 4 / 3 * Math.PI * s.r * s.r * s.r : 1); return R.sphere({ ...s, mass: m }); },
    /** a spur gear on an axle along `axis` (default z, toward the side camera). Its own weight from a disc of its pitch size. */
    gear(d, g = {}) { const p = gearPart(d), r = p.pitch / 2, th = g.thick ?? 0.01, rho = MATERIALS[g.material || 'steel'].density, mass = g.mass ?? rho * Math.PI * r * r * th;
      const body = R.box({ size: [p.pitch, p.pitch, th], at: g.at || [0, 0, 0], mass, material: g.material || 'steel', touches: false,
        inertia: [mass * (3 * r * r + th * th) / 12, mass * (3 * r * r + th * th) / 12, mass * r * r / 2] });
      const axle = R.axle(body, { axis: g.axis || [0, 0, 1] }); return { body, axle, part: p, at: g.at || [0, 0, 0], r }; },
    /** two gears in mesh: no slip at their pitch circles (they must share a module: says so if not) */
    mesh(a, b, o2 = {}) { if (a.part.m !== b.part.m) throw new Error('touch.mesh: gears only mesh with the same module (' + a.part.m + ' vs ' + b.part.m + ')');
      return R.gear(a.body, b.body, { ra: a.r, rb: b.r, internal: o2.internal }); },
    /** drawing helper: the angle to draw gear b at so its teeth sit between a's (b turned by a: phase half a tooth) */
    toothPhase(a, b, angleA) { return -angleA * a.part.z / b.part.z + Math.PI / b.part.z; },
    /** hang a body from a world hook on a wire: pulls only, stretches as E A says */
    hang(body, local, hook, h) { const w = h.wire || wirePart('1 mm steel'); return R.cable(body, local, null, hook, { length: h.length, EA: w.EA }); },
    tie(a, la, b, lb, h) { const w = h.wire || wirePart('1 mm steel'); return R.cable(a, la, b, lb, { length: h.length, EA: w.EA }); },
    finish() { R.finish(); return T; },
  };
  return T;
}

export const TOUCH = { pair, FRICTION, gearPart, wirePart, touchWorld, Rigid };
