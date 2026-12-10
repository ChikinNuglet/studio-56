// workshop-test.mjs (Nov 19): the workshop's parts against their real numbers, and the tools doing their jobs.
import { World } from '../../physics/src/index.mjs';
import { adapters as A } from '../../physics/src/index.mjs';
import { STOCK } from '../stock.mjs';
import { part, tool, knock, cutCloth, spring, benchPieces, TOOLS } from '../workshop.mjs';
import { fasteners } from '../fasteners.mjs';
const out = (k, v) => console.log(k.padEnd(34), JSON.stringify(v));
// 1. SPRING: the formula's worked example (d 3, D 24, n 8, music wire -> 7.26 N/mm); then a real hang: a 1 kg weight on the 'large' spring
out('spring large (worked example 7.26)', part('spring', 'large').rateNperMm);
{ const w = new World({ seed: 1, gravity: [0, -9.81, 0] }); const pile = A.pile(w, [{ shape: 'box', size: [0.05, 0.05, 0.05], at: [0, 1, 0], mass: 1 }, { shape: 'box', size: [0.05, 0.05, 0.05], at: [0, 0.9, 0], mass: 1 }], { substeps: 40, colliders: [] });
  const pin = STOCK.pin(w, { body: pile.body }), [a, b] = pile.props; const sp = spring(w, pile.body, a.ids[0], b.ids[2], 'large', { rest: 0.06 });
  w.finalize(); w.begin(() => {}); pin.set(w, (x, y, z, i) => i < 14); w.simulateTo(4, () => {});
  const stretch = Math.hypot(...[0, 1, 2].map(k => w.x[3 * a.ids[0] + k] - w.x[3 * b.ids[2] + k])) - 0.06;
  out('spring large, 1 kg hung: stretch mm', { sim: +(stretch * 1000).toFixed(1), expect: +(9.81 / sp.rateNperMm).toFixed(1) }); }
// 2. GEAR, 3. BOLT, 4. BRACKET, 5. HINGE dials
out('gear bike-size', part('gear', 'bike-size')); out('gear toy meshes with watch?', part('gear', 'toy').m === part('gear', 'watch').m);
out('bolt M8 (proof 21.2 kN)', part('bolt', 'M8')); out('bolt M12 (proof 48.9 kN)', part('bolt', 'M12').proofN);
out('bracket shelf', part('bracket', 'shelf bracket')); out('hinge door', part('hinge', 'door (3.5 in butt)')); out('hinge by number 0.9', part('hinge', 0.9).name);
// 6. TOOLS
out('hammer knock (kg m/s)', knock().impulse); for (const j of ['#8 wood screw', 'M6 bolt', 'a 6d nail', 'cut a board', 'a mortise', 'hang a picture']) out('multitool fit: ' + j, TOOLS.multitool.fit(j));
out('paint marker', tool('paint', 'marker')); out('bench pieces kg', benchPieces().map(p => p.name + ' ' + p.kg.toFixed(1)).join(', '));
// 7. SCISSORS: a hanging cotton square cut across its middle: the bottom half should fall away
{ const w = new World({ seed: 1, gravity: [0, -9.81, 0] }); const P = [], I = [], n = 12; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) P.push(-0.15 + 0.3 * i / n, 1 - 0.3 * j / n, 0);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i; I.push(a, a + 1, a + n + 2, a, a + n + 2, a + n + 1); }
  const c = STOCK.fabric(w, { positions: new Float32Array(P), index: new Uint32Array(I) }, { coarse: null, pin: (x, y) => y > 0.999, density: 0.13, wind: 0, radius: 0.002 });
  w.finalize(); w.begin(() => {}); w.simulateTo(0.5, () => {}); const cut = cutCloth(w, c, [-0.3, 0.85, 0], [0.3, 0.85, 0], 'scissors'); w.simulateTo(2, () => {});
  let low = 1e9; for (let i = 0; i < c.body.n; i++) low = Math.min(low, w.x[3 * (c.body.p0 + i) + 1]); out('scissors cut a hanging cloth', { linksCut: cut, lowestYAfter2s: +low.toFixed(2), fellAway: low < 0.4 }); }
// 8. BOLT + BRACKET in the pull rig
{ const w = new World({ seed: 1, gravity: [0, -9.81, 0] }); const pile = A.pile(w, [{ name: 'top', material: 'pine', shape: 'box', size: [0.3, 0.019, 0.09], at: [0, 1, 0], mass: 2, round: 0.002 }, { name: 'hang', material: 'pine', shape: 'box', size: [0.3, 0.1, 0.09], at: [0, 0.9405, 0], mass: 300, round: 0.002 }], { substeps: 40, colliders: [] });
  const [a, b] = pile.props, shop = fasteners(w, pile), pin = STOCK.pin(w, { body: pile.body }); shop.bolt(a, b, [0, 0.9905, 0], [0, -1, 0], 'M6');
  w.finalize(); w.begin(() => {}); pin.set(w, (x, y, z, i) => i < 14); w.simulateTo(2, k => { w.gravity[1] = -9.81 * Math.min(1, k / 60); });
  out('M6 bolt holds 300 kg (2.9 kN of 11.7)', shop.report()[0]); }
