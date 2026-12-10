// rubegoldberg-test.mjs: THE CONTRAPTION KIT's bench test (Studio 56, Nov 26 2026, when it moved onto the shelf). Run: node rubegoldberg-test.mjs
// Each law against its closed-form textbook answer:
//   1 ROLLING   a solid ball rolls down a slope at 5/7 of a frictionless slide's acceleration (rotation takes 2/7 of the energy)
//   2 FALLING   a 1 m drop takes sqrt(2/g) = 0.4515 s
//   3 DRAINING  a tank emptying through a hole (stepped) matches Torricelli's closed form t = (A/(Cd a)) sqrt(2/g) (sqrt h0 - sqrt h1) within 1%
//               (first try compared to a fully empty tank, but drain() stops at 1 mm left: 44.14 vs 47.12 s, a FAIL of the test; now to 1 mm)
//   4 SEAL      a 30 mm plug under 0.25 m of water is held by rho g h A = 1.733 N
//   5 BALL      a 40 mm steel ball weighs 4/3 pi r^3 x steel's shelf density (~263 g)
import { rollRun, fallTime, drain, sealForce, ballMass, G } from '../rubegoldberg.mjs';
import { MATERIALS } from '../materials.mjs';
const v = [], check = (id, ok, said) => v.push(`${id} ${ok ? 'PASS' : 'FAIL'}: ${said}`);
const r = rollRun(1.2, 6), slide = G * Math.sin(6 * Math.PI / 180);
check('1 ROLLING', Math.abs(r.a / slide - 5 / 7) < 1e-12, `${r.a.toFixed(4)} m/s2 rolling vs ${slide.toFixed(4)} sliding (ratio ${(r.a / slide).toFixed(4)}, 5/7 = 0.7143); 1.2 m in ${r.t.toFixed(3)} s`);
check('2 FALLING', Math.abs(fallTime(1) - Math.sqrt(2 / G)) < 1e-12 && Math.abs(fallTime(1) - 0.4515) < 1e-4, `1 m in ${fallTime(1).toFixed(4)} s`);
const area = 0.09, h0 = 0.25, hole = 0.03, a = Math.PI * (hole / 2) ** 2, closed = area / (0.61 * a) * Math.sqrt(2 / G) * (Math.sqrt(h0) - Math.sqrt(0.001));
const d = drain({ area, head: h0, hole, dt: 0.001, stop: () => false }), tEnd = d[d.length - 1][0];
check('3 DRAINING', Math.abs(tEnd - closed) / closed < 0.01, `stepped ${tEnd.toFixed(2)} s to empty (to 1 mm) vs Torricelli closed form ${closed.toFixed(2)} s (both to 1 mm left)`);
check('4 SEAL', Math.abs(sealForce(0.25, 0.03) - 1000 * G * 0.25 * Math.PI * 0.015 ** 2) < 1e-12, `${sealForce(0.25, 0.03).toFixed(3)} N`);
const m = ballMass(0.04); check('5 BALL', Math.abs(m - MATERIALS.steel.density * 4 / 3 * Math.PI * 0.02 ** 3) < 1e-12 && m > 0.25 && m < 0.28, `${(m * 1000).toFixed(1)} g (steel ${MATERIALS.steel.density} kg/m3)`);
console.log(v.join('\n'));
