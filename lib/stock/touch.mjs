

import { Rigid } from '../physics/src/rigid.mjs';
import { MATERIALS } from './materials.mjs';
import { part } from './workshop.mjs';

// ---- friction and bounce between two materials. ms static, mk kinetic, e coefficient of restitution.
export const FRICTION = {
  'pine|pine': { ms: 0.40, mk: 0.30, e: 0, source: 'wood on wood, dry: static 0.25-0.50, kinetic ~0.20 (Aira et al., Materiales de Construccion, Scots pine; same range quoted in MDPI Forests 13(7) 1078); a lab sheet 0.43 / 0.30; chestnut 0.36-0.55 / 0.28-0.39 (Agro ICM). Picked inside the ranges.' },
  'oak|pine': { ms: 0.40, mk: 0.30, e: 0, source: 'a GUESS inside the sourced dry wood-on-wood range (static 0.25-0.50, kinetic ~0.20-0.30: Aira et al., as the pine|pine row): oak on pine not measured separately, so the pine|pine pick. Added Dec 1 2026 by a studio team for the oak peg in a pine hole' },
  'book|book': { ms: 0.51, mk: 0.40, e: 0, source: 'paper on paper static 0.507 at high load (arXiv 2602.14935, mu(N) = 0.507 (1 + 0.143/N)); kinetic 0.40 a PICK (not found); book covers are card or cloth, treated as paper' },
  'steel|steel': { ms: 0.74, mk: 0.57, e: 0.6, source: 'mild steel on mild steel, dry: 0.74 static, 0.57 kinetic (the classic handbook pair, as quoted by Engineering ToolBox; RECALLED, the row was not re-read); e 0.6 a pick for the test drop' },
  'modelling clay|pine': { ms: 0.60, mk: 0.50, e: 0, source: 'a PICK (no source found): plasticine grips wood; used only for the clay control on the ramp' },
  'granite|granite': { ms: 0.60, mk: 0.50, e: 0, source: 'granite joint surfaces: basic friction angle ~29-35 deg (Barton & Choubey 1977, RECALLED, not re-read): tan 31 deg = 0.60 static; kinetic 0.50 a PICK. Added Nov 26 by a studio team' },
  'cotton|steel': { ms: 0.25, mk: 0.20, e: 0, source: 'raw cotton on steel 0.25 (textile friction notes, textilestudycenter.com "Frictional properties", found by web search Dec 2 2026; it does not say static or kinetic; scoured cotton reads 0.7, lubricated 0.14-0.35): 0.25 taken as static (the low end: a jaw judged on it is not flattered); kinetic 0.20 a GUESS. Added Dec 2 by a studio team for the strip test jaw' },
  'copper|copper': { ms: 1.0, mk: 0.3, e: 0, source: 'clean dry copper on copper: static ~1.0, kinetic ~0.3 (the classic handbook pair, as Engineering ToolBox lists it; RECALLED, not re-read). Added Nov 26 by a studio team for wire touching wire' },
  'concrete|rubber': { ms: 1.0, mk: 0.8, e: 0.745, bounce: 'RECALLED (ITF Rules of Tennis, Appendix I, drop 254 cm, rebound 135-147 cm)', source: 'e: a pressurised rubber ball (a tennis ball) dropped 254 cm onto concrete must rebound 135-147 cm (ITF Rules of Tennis, Appendix I, RECALLED, not re-read): e = sqrt(141 / 254) = 0.745 at the middle of the band, the nearest sourced bounce for rubber on concrete (a solid rubber block is not a tennis ball: say so where it matters). Friction: rubber on dry concrete ~1.0 static, 0.6-0.85 kinetic (Engineering ToolBox friction table, RECALLED): 1.0 / 0.8 picked. Added Dec 2 2026 by the test-kinds team (the builder) for the drop test' },
  'concrete|modelling clay': { ms: 0.60, mk: 0.50, e: 0, bounce: 'OBSERVED (the studio, Dec 3 2026: "modeling clay does not bounce"); clay as the e ~ 0 example: Wikipedia / Brilliant via search, not re-read', source: 'e = 0: modelling clay does not bounce, it thuds and stays down (the studio, Dec 3 2026: "modeling clay does not bounce", a direct observation, the primary source here). Written: the coefficient of restitution is 0 for a perfectly inelastic hit, and a lump of clay is the usual example of a value close to 0 (Wikipedia, "Coefficient of restitution"; Brilliant, "Analyzing inelastic collisions": found by web search Dec 3 2026, the passages read in the search summary, NOT re-read in full; the textbook putty/clay example is RECALLED, no book re-read). Friction 0.60 / 0.50: a PICK, the modelling clay|pine row\'s numbers (no source for clay on concrete: GAP). Only modelling clay: the playdough FORM also holds rubber and silicone, which bounce. Added Dec 3 2026, shelf-gaps team, round 3' },
  'brick|lime mortar (set)': { ms: 0.5, mk: 0.5, e: 0, source: 'a brick face sliding on a CRACKED set-mortar bed (after the bond is lost: the mortar joint\'s residual friction). 0.5: a PICK inside the mean KINETIC friction of cracked clay-brick / lime-CEMENT mortar interfaces, "typically ranging between 0.4 and 0.6" (abstract of Esposito, Sasikumar & Cabboi, Materials and Structures 59:201 (2026), doi 10.1617/s11527-026-03069-6, CC BY; the middle of the range, not one measured value). Measured as SLIDING friction, so mk; ms = mk is a PICK (no separate static found). Spread 0.4-0.6. ROUND 6 (Dec 5, mortar team, after MORTAR-CHECK.md): was 0.69, which is that paper\'s BONDED Coulomb coefficient (its material table, beside initial shear strength 0.20 MPa), not the cracked interface\'s sliding friction. Lime-CEMENT, not pure lime. Other spread: pure lime triplets 0.29 +/- 0.14 fresh, 0.57 +/- 0.16 pre-cracked then healed (De Nardi et al., MATEC 199 02015 (2018) Table 3, CC BY). Added Dec 5 2026, mortar bond team' },
  'concrete|lime mortar (set)': { ms: 0.5, mk: 0.5, e: 0, source: 'a GUESS: no open source found for concrete on a cracked lime bed; the brick|lime mortar (set) row is used (both are rough mineral faces on the same mortar), so it follows that row (0.69 -> 0.5 in round 6, Dec 5, mortar team). GAPS row (tools/gaps.py). Added Dec 5 2026, mortar bond team' },
  'granite|turf': { ms: 0.60, mk: 0.50, e: 0, source: 'a GUESS (no source found): a block on grass over soil; GAPS row. Added Nov 26 by a studio team' },
};
const key = (a, b) => (a < b ? a + '|' + b : b + '|' + a);
const self = (m) => FRICTION[m + '|' + m] || { ms: 0.5, mk: 0.4, e: 0 };
/** round 4 (the checker's drop-pine-key0 / drop-granite-key0 fools): a BOUNCE number exists only where a row says so. pair() fills
 *  any missing pair from the materials' own rows (geometric mean, the larger e), and most rows carry e = 0 as a friction row's filler, so
 *  "pine on concrete doesn't bounce" came out of a fallback. bounceRow(a, b) returns the EXACT row only if its e is labelled as a bounce
 *  (`bounce`: where the restitution comes from), else null. pair() itself is unchanged. */
export function bounceRow(a, b) { const f = FRICTION[key(a, b)]; return f && typeof f.bounce === 'string' && f.bounce.length ? { e: f.e, bounce: f.bounce, row: key(a, b) } : null; }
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
