// rubegoldberg.mjs: THE CONTRAPTION KIT, Studio 56's chain-reaction maths (shelf piece; GENERIC: any machine where each step triggers the next).

// the shelf Nov 26 2026 ("every piece of the studio belongs on the shelf"). The lift now takes these from here.
//
// WHAT IT DOES
//   The small real laws a chain-reaction machine is made of. Each step works out how long it takes and how hard it pushes, so the next step
//   knows when it starts and whether it is strong enough. Nothing is driven by a motor; a page only PLAYS what these compute.
//     ballMass(d, material)       a solid ball's mass from its diameter and the shelf material (materials.mjs density)
//     rollRun(L, deg)             a solid ball rolling from rest down a ramp: a = 5/7 g sin(angle); time, speed and drop at the end
//     fallTime(h)                 a free drop of h metres
//     sealForce(head, d)          how hard water holds a round plug of diameter d shut under a head of water (the force to pull it)
//     drain({ area, head, hole }) a tank draining through a hole (Torricelli, discharge coefficient 0.61) into a catcher, until stop() says so
//   For the rest of a chain: a seesaw is a lever ratio (force x arm), a counterweight is masses compared (+5% for friction in the lift),
//   a vane governor is drag c v^2. Impossible-looking ramps (a loop that goes downhill forever) come from gravity.mjs (cocycle, lineUp).
//
// ITS RULES
//   - Real numbers only: g 9.81, water 1000 kg/m3, Cd 0.61 for a sharp-edged hole (textbook), densities from materials.mjs.
//   - Each step's result must PASS the next step's need (the lift says PASS/FAIL in its own step text: the seesaw's pull vs the plug's seal).
//
// ENERGY BOOKS: none kept here (each law is a closed formula; the drained water's weight is the energy store of a water counterweight).
//
// HOW TO TEST WITH IT
//   import { rollRun, drain, sealForce } from '<stock>/rubegoldberg.mjs';  rollRun(1.2, 6).t
//   Bench test: node lib/stock/control/rubegoldberg-test.mjs (rolling is 5/7 of sliding; a drop matches h = g t^2 / 2; a draining
//   tank's time matches the closed-form Torricelli answer; a water seal matches rho g h A; the steel ball's mass). Under a second.
//   The full check is the USB house lift: node the studio research notes (not shipped) (writes lift-check.json).
import { MATERIALS } from './materials.mjs';
export const G = 9.81, RHO_W = 1000;
const rad = d => d * Math.PI / 180;
export const ballMass = (d, mat = 'steel') => MATERIALS[mat].density * 4 / 3 * Math.PI * (d / 2) ** 3;
export const rollRun = (L, deg) => { const a = 5 / 7 * G * Math.sin(rad(deg)); const t = Math.sqrt(2 * L / a); return { a, t, v: a * t, drop: L * Math.sin(rad(deg)) }; };   // solid ball rolling from rest
export const fallTime = h => Math.sqrt(2 * h / G);
export const sealForce = (head, d) => RHO_W * G * head * Math.PI * (d / 2) ** 2;      // water pressing a plug shut (N)
/** a tank draining through a hole into a catcher: steps until stop(caught kg, t) is true. Returns the samples [t, head, caught]. */
export function drain({ area, head, hole, Cd = 0.61, dt = 0.01, stop, maxT = 120 }) {
  const A = Math.PI * (hole / 2) ** 2, out = [[0, head, 0]]; let t = 0, h = head, caught = 0;
  while (t < maxT && h > 0.001 && !stop(caught, t)) { const Q = Cd * A * Math.sqrt(2 * G * h); h -= Q * dt / area; caught += Q * dt * RHO_W; t += dt; out.push([t, h, caught]); }
  return out;
}
