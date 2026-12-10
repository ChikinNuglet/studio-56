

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
