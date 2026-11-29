// switch-test.mjs: THE SILICON SWITCH's bench test (Studio 56, Nov 26 2026, when the switch moved onto the shelf). Run: node switch-test.mjs
// What a real MOSFET does, checked on the shelf's law (sizes: a 0.4 x 0.1 um logic switch at 1.2 V):
//   1 OFF/ON     gate at 0 V: under 1 nA; gate at 1.2 V: over 10 uA; on/off ratio over 10^4
//   2 SLOPE      below threshold the current falls about one decade per n x 60 mV (n = 1.4: 84 mV/dec, within 70-100)
//   3 MIRROR     a p switch with every voltage mirrored around its body carries the same size current, the other way, weaker (holes)
//   4 SYMMETRY   swap the two ends: the current reverses exactly
//   5 INVERTER   one n + one p in series, settled by charge (a 1 fF node): input low -> output high, input high -> output low
//   6 NAND       the logic-level gate's truth table, and NOT and AND built from it
import { idsN, idsP, nand, and, not, KIND, MAT } from '../switch.mjs';
const v = [], check = (id, ok, said) => v.push(`${id} ${ok ? 'PASS' : 'FAIL'}: ${said}`);
const W = 0.4e-6, L = 0.1e-6, VDD = 1.2;
const off = idsN(0, VDD, 0, W, L, 'thin', 0), on = idsN(VDD, VDD, 0, W, L, 'thin', 0);
check('1 OFF/ON', off < 1e-9 && on > 1e-5 && on / off > 1e4, `off ${off.toExponential(2)} A, on ${on.toExponential(2)} A, ratio ${(on / off).toExponential(1)}`);
const a = idsN(0.10, VDD, 0, W, L, 'thin', 0), b = idsN(0.20, VDD, 0, W, L, 'thin', 0), mvPerDec = 100 / Math.log10(b / a);
check('2 SLOPE', mvPerDec >= 70 && mvPerDec <= 100, `${mvPerDec.toFixed(1)} mV per decade below threshold (n ${MAT.n} x 60 = ${(MAT.n * 60).toFixed(0)})`);
const p = idsP(0, 0, VDD, W, L, 'thin', 0, VDD);
check('3 MIRROR', p < 0 && Math.abs(p) < on && Math.abs(p) > on / 10, `n on ${on.toExponential(2)} A, p on ${p.toExponential(2)} A (holes slower)`);
const f = idsN(0.9, 0.7, 0.1, W, L, 'thin', 0), r = idsN(0.9, 0.1, 0.7, W, L, 'thin', 0);
check('4 SYMMETRY', Math.abs(f + r) < 1e-12 * Math.abs(f), `${f.toExponential(4)} A one way, ${r.toExponential(4)} A swapped`);
const inv = (vin) => { let vo = VDD / 2; const C = 1e-15, dt = 1e-13; for (let k = 0; k < 20000; k++) { const i = -idsP(vin, vo, VDD, W, L, 'thin', 0, VDD) - idsN(vin, vo, 0, W, L, 'thin', 0); vo += i * dt / C; } return vo; };
const lo = inv(0), hi = inv(VDD); check('5 INVERTER', lo > 0.9 * VDD && hi < 0.1 * VDD, `in 0 V -> out ${lo.toFixed(3)} V; in ${VDD} V -> out ${hi.toFixed(3)} V`);
const tt = [[0, 0], [0, 1], [1, 0], [1, 1]].map(([x, y]) => nand(x, y)).join(''), ok6 = tt === '1110' && not(0) === 1 && not(1) === 0 && and(1, 1) === 1 && and(1, 0) === 0;
check('6 NAND', ok6, `NAND 00,01,10,11 -> ${tt}; NOT and AND from it`);
console.log(v.join('\n'));
