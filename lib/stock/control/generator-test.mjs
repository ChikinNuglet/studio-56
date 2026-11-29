
//   1 BOOKS     every joule given = litres used (tank + sea) x PER_LITRE_J, to 1e-9
//   2 ORDER     the tank is used first; the sea only once the tank is dry
//   3 SHUT TAP  with the tap shut it stops at the tank's energy, and gives nothing once dry
//   4 LASTS     lasts(watts).tankYears matches drawing the tank dry at that power
import { makeStar, PER_LITRE_J } from '../generator.mjs';
const v = [], check = (id, ok, said) => v.push(`${id} ${ok ? 'PASS' : 'FAIL'}: ${said}`);
const g = makeStar({ tankLitres: 2 }); let got = 0; for (let k = 0; k < 10; k++) got += g.draw(1e6, 3600);
const used = (2 - g.state.tank) + g.state.seaUsed; check('1 BOOKS', Math.abs(got - used * PER_LITRE_J) / got < 1e-9, `${got.toExponential(4)} J given, ${used.toFixed(6)} L used`);
const h = makeStar({ tankLitres: 1 }); h.draw(1, 10); check('2 ORDER', h.state.seaUsed === 0 && h.state.tank < 1, `tank ${h.state.tank.toFixed(12)} L, sea ${h.state.seaUsed} L after a small draw`);
const s = makeStar({ tankLitres: 1, tapOpen: false }), a = s.draw(PER_LITRE_J * 2, 1), b = s.draw(1000, 1);
check('3 SHUT TAP', Math.abs(a - PER_LITRE_J) < 1 && b === 0, `asked 2 L worth, got ${(a / PER_LITRE_J).toFixed(6)} L worth; then ${b} J dry`);
const L = makeStar({ tankLitres: 3 }), yrs = L.lasts(500).tankYears, secs = 3 * PER_LITRE_J / 500; check('4 LASTS', Math.abs(yrs * 3.156e7 - secs) / secs < 1e-9, `${yrs.toFixed(1)} years at 500 W from 3 L`);
console.log(v.join('\n'));
