
// GENERIC (reuse anywhere): any crank and drum (a well's roller, a windlass, a winch, a capstan), a counterweight, a rope's or chain's
// working load, how loud a horn or bell is at a distance, how far a fire on a tower can be seen. The shelf had no windlass and no winch
// (studio56 find: nothing): this is the maths a person with a crank needs, not a premade machine (each castle builds its own).
//
//   import { windlass, workingLoad, soundAt, horizon, CRANK } from '<stock>/hoist.mjs';
//   const w = windlass({ drum: 0.2, crank: 0.45, ratio: 8, men: 2 });   // THE DIAL: ratio (1 = crank on the drum's own axle; 4, 8, 12 = a
//                                                                       // spur-gear pair, small pinion on the crank shaft, big wheel on the drum)
//   w.lift(kg)      -> { pull N (on the rope), torque Nm (at the drum), perMan N (at each handle), ok, turns (of the crank per metre) }
//   w.hold(moment)  -> the same for a turning load given as a moment about the drum axle (Nm) (a drawbridge's chain on a drum)
//   workingLoad('chain', 0.02) / workingLoad('rope', '20mm') -> { breakN, safeN }   (chain = a link of round wrought iron bar d m)
//   soundAt(L1, r, { airPerKm }) -> dB at r metres from a source of L1 dB measured at 1 m (spreads in a sphere; air takes a little more)
//   horizon(h) -> km to the horizon from h metres up (a fire on a tower seen by a man on the ground: horizon(h1) + horizon(h2))
import { MATERIALS } from './materials.mjs';
const g = 9.81;
// What a person can put on a crank handle. SOURCE: from memory (ergonomics tables for hand cranks: about 100-150 N sustained for minutes,
// up to ~250 N in a short heave, at a handle radius of 0.3-0.45 m and ~25-30 turns a minute). NOT looked up: a conservative middle is used.
export const CRANK = { sustained: 150, heave: 250, rpm: 25, source: 'hand-crank ergonomics, from memory (NOT looked up)' };
export function windlass({ drum = 0.15, crank = 0.4, ratio = 1, men = 1, eff = 0.85 ** (ratio > 1 ? 2 : 1) } = {}) {
  const out = (torque, pull) => { const perMan = torque / (ratio * eff) / crank / men;
    return { pull: +pull.toFixed(1), torque: +torque.toFixed(1), perMan: +perMan.toFixed(1), ok: perMan <= CRANK.sustained, heaveOk: perMan <= CRANK.heave,
      turns: +(ratio / (2 * Math.PI * drum)).toFixed(2), metresPerMin: +(CRANK.rpm / ratio * 2 * Math.PI * drum).toFixed(2) }; };
  return { drum, crank, ratio, men, eff,
    lift: kg => out(kg * g * drum, kg * g),
    hold: moment => out(Math.abs(moment), Math.abs(moment) / drum) };
}
/** a rope or chain's break and safe working load. chain: d = the iron bar's diameter (m), a link pulls on two legs; rope: '12mm'|'20mm'|'30mm' */
export function workingLoad(kind, size) {
  if (kind === 'chain') { const Fu = MATERIALS['wrought iron'].Fu, A = 2 * Math.PI * (size / 2) ** 2, breakN = A * Fu * 0.75;   // 0.75: a link's bend and weld, from memory
    return { breakN: Math.round(breakN), safeN: Math.round(breakN / 4) }; }
  if (kind === 'rope') { const b = MATERIALS['hemp rope'].breakN[size]; if (!b) throw new Error('hoist: rope sizes ' + Object.keys(MATERIALS['hemp rope'].breakN)); return { breakN: b, safeN: Math.round(b / 6) }; }
  throw new Error('hoist: chain or rope');
}
/** sound level at r metres from a source of L1 dB (measured at 1 m): spherical spreading -20 log10 r, plus air absorption (about 5 dB/km at
 * 500-1000 Hz, ISO 9613 range, from memory). Ground, wind and walls are NOT in it (they can take 5-20 dB more): read it as the best case. */
export const soundAt = (L1, r, { airPerKm = 5 } = {}) => +(L1 - 20 * Math.log10(Math.max(1, r)) - airPerKm * r / 1000).toFixed(1);
/** distance to the horizon (km) from h metres up: 3.57 sqrt(h) geometric (standard formula; with normal refraction about 3.86 sqrt(h)) */
export const horizon = h => +(3.57 * Math.sqrt(Math.max(0, h))).toFixed(2);
// Real sources of sound used by the castle (from memory, NOT looked up): a cow-horn or hunting horn blown hard ~100-110 dB at 1 m; a
// 100-200 kg bronze bell ~110-120 dB at 1 m; a quiet village evening 35-45 dB. A sound is heard clearly about 10 dB over the background.
export const LOUD = { horn: 105, bell: 115, evening: 40, clear: 10, source: 'from memory (NOT looked up)' };
