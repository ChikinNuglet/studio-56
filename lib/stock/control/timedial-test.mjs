// timedial-test.mjs: THE TIME DIAL's bench test (Studio 56, Nov 26 2026, when its ageing laws moved onto the shelf). Run: node timedial-test.mjs
// What real old brick walls do (the rules in timedial.mjs, from the preservation guides), checked on the laws:
//   1 YEAR ZERO  nothing has worn at 0 years
//   2 ONE WAY    more years never un-wear a brick or its joints (wear only grows)
//   3 WATER      a wet brick wears more than a dry one; the bottom courses and an open top are wetter than the middle
//   4 CRUST      the crust holds (slow) and then the core goes fast: the wear rate after the crust is over 10x the rate before
//   5 JOINTS     the lime joints give first: in the first century the mortar has worn back further than the brick face
//   6 DRY MIDDLE a hard brick in the dry middle of the wall barely changes in 500 years (under 2 mm), a soft wet one loses its face (over 10 mm)
import { wetByHeight, brickWear, mortarRecess, BRICK } from '../timedial.mjs';
const v = [], check = (id, ok, said) => v.push(`${id} ${ok ? 'PASS' : 'FAIL'}: ${said}`), TOP = 2.0;
const z = brickWear(0, 1, 0.35); check('1 YEAR ZERO', z.lostMm === 0 && z.arris === 0 && mortarRecess(0, 1) === 0, `lost ${z.lostMm} mm, edges ${z.arris} m, joints ${mortarRecess(0, 1)} m`);
let mono = true; for (const w of [0.12, 0.5, 1]) for (const q of [0.35, 0.95]) { let last = -1, lastM = -1; for (let y = 0; y <= 500; y += 5) { const b = brickWear(y, w, q).lostMm, m = mortarRecess(y, w); if (b < last || m < lastM) mono = false; last = b; lastM = m; } }
check('2 ONE WAY', mono, 'wear and joint loss never shrink with years (3 wetnesses x 2 crusts, every 5 years)');
const wb = wetByHeight(0.1, TOP), wm = wetByHeight(1.2, TOP), wt = wetByHeight(1.95, TOP);
check('3 WATER', brickWear(300, 1, 0.6).lostMm > brickWear(300, 0.2, 0.6).lostMm && wb > wm && wt > wm, `wet bottom ${wb.toFixed(2)}, dry middle ${wm.toFixed(2)}, open top ${wt.toFixed(2)}`);
const q = 0.6, w = 1, soft = 1.25 - q, yC = BRICK.crustYears / (w * soft), before = (brickWear(yC * 0.9, w, q).lostMm - brickWear(yC * 0.5, w, q).lostMm) / (yC * 0.4),
  after = (brickWear(yC * 1.5, w, q).lostMm - brickWear(yC * 1.1, w, q).lostMm) / (yC * 0.4);
check('4 CRUST', after > 10 * before, `${before.toFixed(4)} mm/yr while the crust holds, ${after.toFixed(3)} mm/yr after it goes (crust gone at ${yC.toFixed(0)} wet years)`);
const b100 = brickWear(100, wm, 0.6).lostMm, m100 = mortarRecess(100, wm) * 1000;
check('5 JOINTS', m100 > b100, `after 100 years in the middle: joints back ${m100.toFixed(2)} mm, brick face ${b100.toFixed(2)} mm`);
const hard = brickWear(500, wm, 0.95).lostMm, soft500 = brickWear(500, wb, 0.35).lostMm;
check('6 DRY MIDDLE', hard < 2 && soft500 > 10, `500 years: hard brick, dry middle ${hard.toFixed(2)} mm; soft brick, wet bottom ${soft500.toFixed(1)} mm`);
console.log(v.join('\n'));
