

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
