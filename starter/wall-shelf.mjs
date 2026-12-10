// wall-shelf.mjs: THE STARTER BLUEPRINT. A wall shelf: a cleat screwed to the wall, a board nailed up under it, books loaded on.
// Built from Studio 56 shelf pieces only: the material list (pine, real density), the physics engine's pile of rigid props, the
// workshop's nails (their grip from the USDA Wood Handbook formula), the hand pin that holds the cleat to the wall.
//
// THE TEST, like the real world: load the shelf a little UNDER what its nails should hold, and a little OVER.
// Under: the shelf stays put. Over: the nails slide out and it falls. The line between comes from the Wood Handbook, not from us.
//
//   import { wallShelf, test } from './wall-shelf.mjs';
//   wallShelf({ wood: 'pine', nails: 2, kg: 20 })  -> { held, fellM, gripN, weighsN, report }
//   test()                                          -> runs under / over for pine and oak and prints PASS / FAIL
// Dials: wood (any wood on the material list: 'pine', 'oak'...), nails (how many 8d nails), kg (the books' weight).
import { pathToFileURL } from 'node:url';
import { World, adapters as A } from '__S56__/lib/physics/src/index.mjs';
import { STOCK } from '__S56__/lib/stock/stock.mjs';
import { fasteners, SIZES } from '__S56__/lib/stock/fasteners.mjs';
import { MATERIALS } from '__S56__/lib/stock/materials.mjs';

export const CLEAT = [0.6, 0.019, 0.045], BOARD = [0.6, 0.019, 0.2];   // m: a 600 mm shelf, 19 mm stock (a common board), cleat 45 mm deep

/** build the shelf, load it over 2 s like a real load test, and say whether it held */
export function wallShelf({ wood = 'pine', nails = 2, kg = 20, seconds = 3, watch = null } = {}) {   // watch(t, points): called every 0.25 s to look at the run
  const rho = MATERIALS[wood].density, mCleat = rho * CLEAT[0] * CLEAT[1] * CLEAT[2], mBoard = rho * BOARD[0] * BOARD[1] * BOARD[2];
  const w = new World({ seed: 1, gravity: [0, -9.81, 0] }), top = 1.2;
  const pile = A.pile(w, [
    { name: 'cleat', shape: 'box', size: CLEAT, at: [0, top, 0], mass: mCleat, material: wood, round: 0.002 },
    { name: 'shelf board + books', shape: 'box', size: BOARD, at: [0, top - 0.019, 0], mass: mBoard + kg, material: wood, round: 0.002 }],
    { substeps: 40, colliders: [] });
  const [cleat, board] = pile.props, shop = fasteners(w, pile), wall = STOCK.pin(w, { body: pile.body });
  for (let i = 0; i < nails; i++) shop.nail(cleat, board, [-0.25 + 0.5 * i / Math.max(1, nails - 1), top - 0.0095, 0], [0, -1, 0], SIZES['8d nail']);
  w.finalize(); w.begin(() => {}); wall.set(w, (x, y, z, i) => i < 14);   // the cleat is held to the wall before anything moves
  const ramp = k => { w.gravity[1] = -9.81 * Math.min(1, k / 120); };   // the load goes on slowly over 2 s, not dropped
  if (!watch) w.simulateTo(seconds, ramp);
  else for (let t = 0; t <= seconds + 1e-9; t += 0.25) { if (t) w.simulateTo(t, ramp); watch(t, { cleat: Array.from(cleat.ids, i => [w.x[3 * i], w.x[3 * i + 1], w.x[3 * i + 2]]), board: Array.from(board.ids, i => [w.x[3 * i], w.x[3 * i + 1], w.x[3 * i + 2]]) }); }
  let y = 0; for (const id of board.ids) y += w.x[3 * id + 1]; y /= board.ids.length;
  const report = shop.report(), gripN = report.reduce((s, r) => s + r.grip, 0), fellM = (top - 0.019) - y;
  return { wood, nails, kg, weighsN: +((mBoard + kg) * 9.81).toFixed(1), gripN: +gripN.toFixed(1), fellM: +fellM.toFixed(3), held: fellM < 0.01, report };
}

/** the starter's own test: just under and just over the Wood Handbook line, in pine and in oak */
export function test() {
  const rows = [];
  for (const wood of ['pine', 'oak']) {
    const probe = wallShelf({ wood, nails: 2, kg: 1, seconds: 0.5 }), line = probe.gripN / 9.81 - (probe.weighsN / 9.81 - 1);   // kg of books the nails should just hold
    for (const [label, kg, want] of [['under', 0.8 * line, true], ['over', 1.25 * line, false]]) {
      const r = wallShelf({ wood, nails: 2, kg: +kg.toFixed(1) });
      rows.push({ ok: r.held === want, line: `${r.held === want ? 'PASS' : 'FAIL'}  ${wood}, 2 nails, ${r.kg} kg of books (${label} the ${line.toFixed(1)} kg the nails should hold): ${r.held ? 'held' : 'the nails pulled out and it fell'}; nails grip ${r.gripN} N, load ${r.weighsN} N` });
    }
  }
  return rows;
}

/** the blueprint: drawn on the blueprint table from the pieces' real corners */
export function drawing() {
  const box = (m, hex, [sx, sy, sz], [x, y, z]) => ({ m, hex, pts: [-1, 1].flatMap(a => [-1, 1].flatMap(b => [-1, 1].map(c => [x + a * sx / 2, z + c * sz / 2, y + b * sy / 2]))) });
  return [box('wall', 0xd9d3c7, [0.8, 0.5, 0.02], [0, 1.15, -0.13]), box('pine cleat', 0xd6a96b, CLEAT, [0, 1.2, -0.0775]),
          box('pine board', 0xe0b77c, BOARD, [0, 1.181, 0]), box('books', 0x8c4a3a, [0.25, 0.22, 0.16], [0.12, 1.3, 0])];
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) { const rows = test(); for (const r of rows) console.log(r.line); console.log(rows.every(r => r.ok) ? 'all PASS' : 'some FAIL'); }
