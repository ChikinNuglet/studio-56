// frame2d-test.mjs: the frame calculator against three textbook answers (factory builder, The Rope Race, Nov 20 2026).
//   tools/node/bin/node lib/stock/control/frame2d-test.mjs
import { frame2d } from '../frame2d.mjs';
const out = [], ok = (name, got, want, tol = 1e-6) => { const e = Math.abs(got - want) / (Math.abs(want) || 1); out.push([e <= tol ? 'ok  ' : 'FAIL', name, got.toPrecision(7), 'want', want.toPrecision(7), 'err', e.toExponential(1)]); return e <= tol; };
const E = 200e9, I = 45.8e-6, A = 5884e-6;   // a W8x31 (110 in4 = 45.8e-6 m4; 9.12 in2)
// 1. PROPPED CANTILEVER, load P at mid-span: fixed at the left, a prop (roller) at the right. Textbook: prop R = 5P/16, M under load = 5PL/32, M at wall = -3PL/16
{ const F = frame2d({ dial: 1 }), L = 6, P = 10e3, a = F.node(0, 0), m = F.node(L / 2, 0), b = F.node(L, 0); F.fix(a, 'fixed'); F.fix(b, 'roller');
  F.member(a, m, { E, A, I }); F.member(m, b, { E, A, I }); F.load(m, 0, -P); const R = F.solve();
  ok('propped cantilever: prop reaction = 5P/16', R.react[b][1], 5 * P / 16); ok('propped cantilever: moment under the load = 5PL/32', R.forces[0].M2, 5 * P * L / 32);
  ok('propped cantilever: wall moment = -3PL/16', R.forces[0].M1, -3 * P * L / 16); }
// 2. SIMPLY SUPPORTED BEAM, spread load w: middle sag = 5wL^4/384EI, middle moment = wL^2/8
{ const F = frame2d({ dial: 1 }), L = 8, w = 12e3, a = F.node(0, 0), b = F.node(L, 0); F.fix(a, 'pin'); F.fix(b, 'roller');
  const e = F.member(a, b, { E, A, I }); F.udl(e, -w); const R = F.solve();
  ok('simple beam: middle sag = 5wL^4/384EI', R.forces[0].defl, -5 * w * L ** 4 / (384 * E * I), 1e-4); ok('simple beam: middle moment = wL^2/8', R.forces[0].Mmax, w * L * L / 8, 1e-4);
  ok('simple beam: reactions sum to wL', R.react[a][1] + R.react[b][1], w * L); }
// 3. A 3-4-5 TRUSS: bottom bar 8 m, apex 3 m up in the middle, load P down at the apex. Joint equilibrium by hand: each rafter (5 m) pushes
//    P/2 / (3/5) = 5P/6; the tie pulls 5P/6 * 4/5 = 2P/3.
{ const F = frame2d(), P = 30e3, a = F.node(0, 0), b = F.node(8, 0), c = F.node(4, 3); F.fix(a, 'pin'); F.fix(b, 'roller');
  F.member(a, b, { E, A, truss: true }); F.member(a, c, { E, A, truss: true }); F.member(c, b, { E, A, truss: true }); F.load(c, 0, -P); const R = F.solve();
  ok('3-4-5 truss: tie tension = 2P/3', R.forces[0].N, 2 * P / 3); ok('3-4-5 truss: rafter compression = -5P/6', R.forces[1].N, -5 * P / 6); }
for (const r of out) console.log(r.join(' '));
console.log(out.every(r => r[0].trim() === 'ok') ? 'ALL PASS' : 'SOME FAIL');
