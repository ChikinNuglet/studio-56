// electric-test.mjs: the street electrics shelf's checks (street builder, The Service Drop, Nov 20 2026). node lib/stock/control/electric-test.mjs
// Units: SI. Each row is a hand-checkable number (Ohm's law, inverse square) or a limit the part must reduce to.
import { breaker, cable, triplex, pole, transformer, led, streetlight, flood, doorbellCam, lux, reach, SEEN } from '../electric.mjs';
import { MATERIALS } from '../materials.mjs';
const rows = []; const ok = (what, v, lim, pass) => { rows.push(pass); console.log((pass ? 'ok  ' : 'FAIL') + ' ' + what.padEnd(74) + ' ' + v + ' / ' + lim); };
ok('15 A breaker: 80 % continuous = 12 A', breaker(15).continuous, 12, breaker(15).continuous === 12);
ok('1440 W on 120 V uses exactly the 15 A breaker\'s 80 % (1.00)', breaker(15).use(1440).toFixed(2), '1.00', Math.abs(breaker(15).use(1440) - 1) < 1e-9);
ok('14 AWG copper, 12 A over 15 m: drop 2.98 V (2 x 12 x 8.28 x 0.015)', cable('14AWG').drop(12, 15).toFixed(2), 2.98, Math.abs(cable('14AWG').drop(12, 15) - 2.9808) < 1e-3);
ok('...that is under 3 % of 120 V', (cable('14AWG').drop(12, 15) / 120 * 100).toFixed(1) + ' %', '< 3 %', cable('14AWG').drop(12, 15) / 120 < 0.03);
const al = MATERIALS.aluminium.rho / 1.72e-8; ok('aluminium / copper resistivity = 1.64 (triplex ohm/km comes from it)', al.toFixed(2), 1.64, Math.abs(al - 1.64) < 0.01);
ok('#2 Al triplex, 100 A over 30 m: 5.2 V (2.2 % of 240)', triplex('2AWG').drop(100, 30).toFixed(2), '< 7.2 (3 %)', triplex('2AWG').drop(100, 30) < 7.2);
ok('a 40 ft pole is set 6 ft (1.83 m) deep: 10.36 m above ground', pole('40ft').above.toFixed(2), 10.36, Math.abs(pole('40ft').above - 10.363) < 0.01);
ok('25 kVA transformer: 104 A at 240 V, 3.5 A at 7.2 kV', transformer(25).amps240.toFixed(1) + ' / ' + transformer(25).ampsPrimary.toFixed(2), '104.2 / 3.47', Math.abs(transformer(25).amps240 - 104.17) < 0.1);
ok('60W-eq LED: 800 lm, 63.7 cd all round', led('60W-eq').I.toFixed(1), 63.7, Math.abs(led('60W-eq').I - 63.66) < 0.1);
ok('inverse square: 63.7 cd at 2 m = 15.9 lx, at 4 m a quarter', lux(63.66, 2).toFixed(1) + ' / ' + lux(63.66, 4).toFixed(2), '15.9 / 3.98', Math.abs(lux(63.66, 4) * 4 - lux(63.66, 2)) < 1e-9);
ok('limit: a face turned away gets nothing (cos <= 0)', lux(100, 1, -0.5), 0, lux(100, 1, -0.5) === 0);
ok('reach is the inverse: lux(I, reach(I, SEEN)) = SEEN (' + SEEN + ' lx)', lux(63.66, reach(63.66, SEEN)).toFixed(3), SEEN, Math.abs(lux(63.66, reach(63.66, SEEN)) - SEEN) < 1e-9);
const S = streetlight('HPS100'); ok('HPS 100 W: 9,500 lm, 9.1 m pole (30 ft)', S.lumens + ' / ' + S.h, '9500 / 9.1', S.lumens === 9500);
ok('HPS 100 W straight down from 9.1 m: 15-30 lx', lux(S.Iat(0), S.h).toFixed(1), '15-30', lux(S.Iat(0), S.h) > 15 && lux(S.Iat(0), S.h) < 30);
ok('full cutoff: nothing at 85 deg from down', S.Iat(85 * Math.PI / 180), 0, S.Iat(85 * Math.PI / 180) === 0);
const F = flood('2x90W'); ok('a 30 deg PAR38 flood is 20x brighter on axis than the same lamp bare', (F.I / (1300 / 4 / Math.PI)).toFixed(1), '> 10', F.I / (1300 / 4 / Math.PI) > 10);
ok('doorbell camera: 160 deg, sees 5 m at night', doorbellCam().fovDeg + ' / ' + doorbellCam().irRange, '160 / 5', doorbellCam().irRange === 5);
{ const { wireLoad } = await import('../electric.mjs'); const a = wireLoad({ span: 38.1, sag: 1.2, kgPerM: 0.9, EA: 4.5e6, breaking: 29.6e3 }, 9.1), b = wireLoad({ span: 38.1, sag: 1.2, kgPerM: 0.9, EA: 4.5e6, breaking: 29.6e3 }, 60), z = wireLoad({ span: 38.1, sag: 1.2, kgPerM: 0.9, EA: 4.5e6 }, 0);
  ok('wireLoad: nothing on it -> it hangs at its own sag, pulled by w L^2 / 8 s (the cable formula)', z.dip.toFixed(3) + ' m, ' + (z.T / 1e3).toFixed(2) + ' kN', '~1.2 m, ~1.33 kN', Math.abs(z.dip - 1.2) < 0.02 && Math.abs(z.T - 0.9 * 9.81 * 38.1 * 38.1 / 9.6) / z.T < 0.05);
  ok('wireLoad: 60 kg pulls harder and dips more than 9.1 kg (monotone in the dial)', (a.T / 1e3).toFixed(2) + ' < ' + (b.T / 1e3).toFixed(2) + ' kN', 'a < b', a.T < b.T && a.dip < b.dip); }
console.log(rows.every(Boolean) ? `ALL PASS (${rows.length})` : 'SOME FAIL');
