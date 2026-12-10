

import { MATERIALS } from './materials.mjs';
export const STAGE_DECK = { L: 2.0, W: 1.0, top: 0.021, frame: 0.07, leg: 0.05, kgDeck: 32, ratedKgM2: 750,
  src: '2 x 1 m decks rated 750 kg/m2 (DIN 15921), 32-39 kg (makers\' listings via a web search, Nov 20 2026); top 21 mm + frame 70 mm from memory' };
export function stageDeck({ height = 1.0 } = {}) { const h = Math.max(0.2, Math.min(1.2, height)), D = STAGE_DECK;
  const legKg = 4 * (h - D.top - D.frame) * (D.leg * D.leg - (D.leg - 0.006) ** 2) * MATERIALS.steel.density;   // 50 mm square tube, 3 mm wall
  const rated = D.ratedKgM2 * 9.81 / 1000;   // kPa
  return { ...D, height: h, kg: +(D.kgDeck + legKg).toFixed(1), ratedKPa: +rated.toFixed(2), made: { plywood: 'the top (21 mm)', steel: 'the frame and the legs (stand-in for aluminium: not on the shelf)' },
    // a load in kg spread on `m2` of the deck (a person's two feet ~0.06 m2; a crowd: the whole deck) against the rating, as kPa
    check: (kg, m2 = D.L * D.W) => ({ kPa: +(kg * 9.81 / 1000 / m2).toFixed(2), rated: +rated.toFixed(2), ok: kg / Math.max(m2, D.L * D.W) <= D.ratedKgM2 }) }; }
