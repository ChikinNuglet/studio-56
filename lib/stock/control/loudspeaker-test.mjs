
import { driver, cabinet, amplifier, speakerWire, cableLoss, splAt, powerLevel, roomLevel, massLawTL, transfer, plateF11, DRIVERS } from '../loudspeaker.mjs';
const rows = [], ok = (name, got, want, tol) => { const pass = Math.abs(got - want) <= tol; rows.push(pass); console.log((pass ? 'PASS ' : 'FAIL ') + name.padEnd(64) + ' got ' + (+got).toFixed(3) + ' want ' + want + ' +/- ' + tol); };
const d18 = driver('18in');
ok('18 in driver: 1 W at 1 m = its sensitivity', splAt(d18, 1, 1), 97, 1e-9);
ok('18 in driver: 1000 W at 1 m = sensitivity + 30 dB', splAt(d18, 1000, 1), 127, 1e-9);
ok('inverse square: twice as far is 6.02 dB less', splAt(d18, 1, 1) - splAt(d18, 1, 2), 6.02, 0.01);
ok('sound power (half space): Lw = Lp(1 m) + 10 log 2 pi', powerLevel(d18, 1) - 97, 7.98, 0.01);
ok('room: A = 4 m2 gives Lp = Lw', roomLevel(100, 4), 100, 1e-9);
ok('mass law: 100 kg/m2 at 100 Hz = 20 log(10000) - 47 = 33 dB', massLawTL(100, 100), 33, 1e-9);
ok('mass law: doubling the mass adds 6 dB', massLawTL(200, 100) - massLawTL(100, 100), 6.02, 0.01);
ok('transfer: an open doorway as big as the wall, A2 = S: no loss', transfer(100, { wallTL: 40, wallArea: 0, openArea: 10 }, 10).L2, 100, 1e-9);
ok('transfer: a solid wall, A2 = S: loses its TL', transfer(100, { wallTL: 40, wallArea: 10, openArea: 0 }, 10).L2, 60, 1e-9);
// a 1 x 1 m, 6 mm glass pane, simply supported: f11 = (pi/2) sqrt(D/rho h) * 2 by hand
{ const D = 70e9 * 0.006 ** 3 / (12 * (1 - 0.22 ** 2)), f = Math.PI / 2 * Math.sqrt(D / (2500 * 0.006)) * 2; ok('plate: 1 x 1 m, 6 mm glass, by hand', plateF11(1, 1, 0.006), +f.toFixed(3), 0.01);
  ok('plate: halving the side quadruples f11', plateF11(0.5, 0.5, 0.006) / plateF11(1, 1, 0.006), 4, 1e-9); }
ok('wire: 2.5 mm2 copper = 6.88 milliohm a metre', speakerWire('2.5mm2').ohmPerM * 1000, 6.88, 0.01);
ok('wire: 10 m of 2.5 mm2 into 8 ohm: loss 20 log(8.1376/8)', cableLoss(speakerWire('2.5mm2'), 10, 8).dB, 0.148, 0.002);
ok('driver: its parts by material add up to its weight', Object.values(d18.mass).reduce((a, b) => a + b, 0), d18.kg, 1e-9);
ok('driver dial: 0 = the smallest, 1 = the largest', driver(0).d / driver(1).d, DRIVERS['6.5in'].d / DRIVERS['18in'].d, 1e-12);
const c = cabinet('18in'); ok('cabinet: inside volume is positive and under its outside', c.volume > 0 && c.volume < c.size[0] * c.size[1] * c.size[2] ? 1 : 0, 1, 0);
ok('amplifier: music draws 1/8 of rating / efficiency, 2 channels', amplifier('1000W').draw(2), 2 * 1000 / 8 / 0.85, 1e-9);
console.log(rows.filter(Boolean).length + ' of ' + rows.length + ' ok');
