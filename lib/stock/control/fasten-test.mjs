// The workshop pull test (Nov 19 2026): one board held up, a second board nailed (or screwed) under it, and a weight hung on the second.
// The real answer (Wood Handbook): an 8d nail 44.5 mm deep in pine lets go above about 1,480 N (151 kg hanging). A #8 screw 31 mm deep, about 3,800 N.
// This checks that the studio's nail does what the formula says; it is NOT an independent check of the formula (that would be a real pull test).
import { World } from '../../physics/src/index.mjs';
import { adapters as A } from '../../physics/src/index.mjs';
import { STOCK } from '../stock.mjs';
import { fasteners } from '../fasteners.mjs';
import { take } from '../testbox.mjs';   // the pull rig and the hinge flap come out of the testing box
const RIG = take('pull rig'), FLAP = take('hinge flap');
function test(kind, kg) {
  const w = new World({ seed: 1, gravity: [0, -9.81, 0] });
  const pile = A.pile(w, [{ name: 'top board', shape: 'box', size: [0.3, 0.019, 0.09], at: [0, 1, 0], mass: 2, round: 0.002 },
                          { name: 'hanging board', shape: 'box', size: [0.3, 0.1, 0.09], at: [0, 1 - 0.0595, 0], mass: kg, round: 0.002 }], { substeps: 40, colliders: [] });
  const [a, b] = pile.props, shop = fasteners(w, pile), pin = STOCK.pin(w, { body: pile.body });
  const j = shop[kind](a, b, [0, 1 - 0.0095, 0], [0, -1, 0]);
  w.finalize(); w.begin(() => {}); pin.set(w, (x, y, z, i) => i < 14);   // the top board is held before anything moves
  w.simulateTo(3, (k) => { w.gravity[1] = -9.81 * Math.min(1, k / 120); });   // the weight is let on slowly over 2 s, like a real pull test (not dropped on)
  let y = 0; for (const id of b.ids) y += w.x[3 * id + 1]; y /= b.ids.length;
  const r = shop.report()[0]; return { kind, kg, weighs: Math.round(kg * 9.81) + ' N', grip: r.grip + ' N', depth: j.depth.toFixed(1) + ' mm', pulled: r.pull + ' N', slid: r.slid + ' mm', out: r.out, fell: (1 - 0.0595 - y).toFixed(3) + ' m' };
}
for (const [k, m] of [['nail', 100], ['nail', 140], ['nail', 160], ['nail', 250], ['screw', 300], ['screw', 370], ['screw', 400]]) console.log(JSON.stringify(test(k, m)));
// THE HINGE: a flap (a board 50 cm out) hung by one hinge on the side of a post, held level, then let go. A real flap swings down about its
// pin like a pendulum: its middle stays the same distance from the pin all the way round, and it never comes off.
{ const w = new World({ seed: 1, gravity: [0, -9.81, 0] });
  const pile = A.pile(w, [{ name: 'post', shape: 'box', size: [0.07, 1.4, 0.07], at: [0, 0.7, 0], mass: 2, round: 0.002 },
                          { name: 'flap', shape: 'box', size: [0.5, 0.02, 0.3], at: [0.035 + 0.25, 1.4 - 0.01, 0], mass: 2.0, round: 0.002 }], { substeps: 40, colliders: [] });
  const [a, b] = pile.props, shop = fasteners(w, pile), pin = STOCK.pin(w, { body: pile.body });
  shop.hinge(a, b, [0.035, 1.38, -0.12], [0.035, 1.38, 0.12], [1, 0, 0]);   // the pin where the flap's underside meets the post, so it can fold down past it
  w.finalize(); w.begin(() => {}); pin.set(w, (x, y, z, i) => i < 14);
  const rows = []; for (const t of [0.1, 0.2, 0.3, 0.5, 0.8]) { w.simulateTo(t, () => {}); const c = b.position(), dx = c[0] - 0.035, dy = c[1] - 1.38;
    rows.push({ t, swungDeg: +(Math.atan2(-dy, dx) * 180 / Math.PI).toFixed(1), fromPin: +Math.hypot(dx, dy).toFixed(4), sideways: +c[2].toFixed(4) }); }
  console.log(JSON.stringify({ hinge: 'flap on a post', rows, held: shop.report().every(r => !r.out), mostPull: Math.max(...shop.report().map(r => r.pull)) + ' N' })); }
