// timedial.mjs: THE TIME DIAL, Studio 56's dial for years (shelf piece; GENERIC: one dial, in years, on any finished thing).

// belongs on the shelf"). The brick page now draws with these. Other jobs that "speed up the time dial" (crystal.mjs) turn the same knob.
//
// WHAT IT DOES
//   Turn a number of YEARS and a finished thing ages the way real ones do. The dial only turns years; everything else follows from where
//   the piece sits (how wet it stays) and its own story (how hard its crust was fired). First material: BRICK + LIME MORTAR.
//     wetByHeight(h, top)            0 (dry) .. 1 (soaked) up a wall: rising damp below, rain on an open top
//     brickWear(years, wet, q)       mm lost off a brick's face; how deep and how much of the face has spalled; how round its edges are
//     brickGrime / brickMoss / saltBloom   darkening, moss low down where it stays wet, a pale salt bloom near the damp's high-tide line
//     mortarRecess(years, wet), mortarShade(years, wet)   the joints wear back first and darken
//
// ITS RULES (why it ages the way it does; looked up Nov 21, text only; sources in the studio research notes (not shipped))
//   - Old bricks were fired with a HARD CRUST over a SOFTER CORE. The crust holds for a while (harder = longer), then the core goes fast.
//   - WATER drives it: salts and frost flake a wet face (spalling). Wettest: the bottom courses (rising damp up to a "high tide" about a
//     metre up) and an uncapped top (rain). Dry middle courses barely change.
//   - Lime MORTAR is softer and more open than the brick, so the joints give first.
//   - ESTIMATES (not looked up, logged): mortar wear 0.02 mm/yr dry to 0.06 mm/yr wet (max 30 mm); the crust's 140 "wet years"; the core
//     depth limit 38 mm; grime, moss and bloom rates. Picked to read, not measured.
//
// NO ENERGY BOOKS: ageing here is a law of wear, not a store of energy.
//
// HOW TO TEST WITH IT
//   import { brickWear, wetByHeight, mortarRecess } from '<stock>/timedial.mjs';  brickWear(500, wetByHeight(0.3, 2.0), 0.6).lostMm
//   Bench test: node lib/stock/control/timedial-test.mjs (year 0 changes nothing; more years never un-wears; wetter wears more;
//   the crust holds then the core goes fast; the joints give before the brick; the dry middle barely changes in 500 years). Under a second.
//   See it: the brick page (served from the repo root), ?y=years.

export const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const BRICK = { crustYears: 140, crustRate: 0.004, coreRate: 0.11, maxDepthMm: 38, spallFullMm: 30, spallMaxFrac: 0.92, arrisMaxMm: 7 };
export const MORTAR = { dryRate: 0.02, wetExtra: 0.04, maxMm: 30 };

/** 0 (dry) .. 1 (soaked) at height h (m) up a wall `top` m tall: rising damp below, rain at an uncapped top */
export const wetByHeight = (h, top) => Math.max(0.12, 1 - sstep(0.15, 1.0, h), 0.75 * sstep(top - 0.35, top, h));

/** a brick's face after `years` at wetness `wet`, crust hardness q (0 soft .. 1 hard). Lengths: lostMm in mm, depth and arris in metres */
export function brickWear(years, wet, q) {
  const soft = 1.25 - q, dose = years * wet * soft;
  const lostMm = dose < BRICK.crustYears ? dose * 0.004 : 0.56 + (dose - BRICK.crustYears) * 0.11;   // the crust holds, then the core goes fast
  return { dose, lostMm, depth: Math.min(38, lostMm) * 0.001, frac: Math.min(0.92, lostMm / 30), arris: Math.min(7, years * 0.01 * (0.4 + wet)) * 0.001 };
}
/** darkening 0..0.32 with years; rain-washed near the top of the wall (y1 = the brick's top edge) */
export const brickGrime = (years, y1, top) => Math.min(0.32, years / 500 * 0.32) * (1 - 0.5 * sstep(top - 0.4, top, y1));
/** moss 0..1: needs wet and decades */
export const brickMoss = (wet, years) => sstep(0.3, 1, wet) * sstep(80, 400, years);
/** pale salt bloom 0..1 near the rising damp's high-tide line (~0.85 m); y0 = the brick's bottom edge */
export const saltBloom = (years, y0) => sstep(250, 500, years) * Math.exp(-((y0 - 0.85) ** 2) / 0.02);
/** how far (m) the lime joints have worn back */
export const mortarRecess = (years, wet) => Math.min(30, years * (0.02 + 0.04 * wet)) * 0.001;
/** the joints' brightness multiplier (1 = new) */
export const mortarShade = (years, wet) => 1 - Math.min(0.35, years / 500 * 0.3) - 0.15 * sstep(0.4, 1, wet) * sstep(50, 300, years);
