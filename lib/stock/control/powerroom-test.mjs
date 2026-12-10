// powerroom-test.mjs: THE POWER ROOM's bench test (Studio 56, Nov 26 2026, when the power room moved onto the shelf).
// What a working power room must do, checked on its own numbers. Run: node powerroom-test.mjs   (~1 min)
//   1 BOOKS     energy in = out + stored, unaccounted 0.000%, in every mode (plain, no loops, all loops, the star, wax, the box with
//               its match and relay gate, the air loop)
//   2 STEP DIAL a 5x finer step (0.002 s vs 0.01 s) gives the same light within 1%
//   3 LOOPS     the waste loops give more light per kg of fuel than none (the DONE.md result: 3.3 -> 5.8 lamp-hours/kg)
//   4 STAR      a star loaded once runs out by itself, and never burns more than it was given
//   (first try loaded the star with 20 kg: it outlasted the 12 h test and the check failed on the test, not the room; 8 kg now)
//   5 SAME      the same dials give the same result twice (a pure function of its dials)
import { powerRoom } from '../powerroom.mjs';
const res = {}, verdict = [], check = (id, ok, said) => { verdict.push(`${id} ${ok ? 'PASS' : 'FAIL'}: ${said}`); };
const strip = r => { const o = { ...r }; delete o.wallMs; delete o.macMsPerWorldSecond; delete o.meter; return JSON.stringify(o); };
const modes = { plain: { HOURS: 3 }, noLoops: { HOURS: 3, LOOPS: 'off' }, allLoops: { HOURS: 3, CAPTURE: 'on', PV: 'on', TPV: 'on' },
  star: { HOURS: 12, STAR: 'on', STORE: 8, FUEL: 'patch' }, wax: { HOURS: 6, STAR: 'on', STORE: 5, FUEL: 'wax' },
  box: { HOURS: 1, STAR: 'on', STORE: 50, FUEL: 'patch', MATCH: 'on', RELAYGATE: 'relay' }, air: { HOURS: 3, STAR: 'on', STORE: 50, FUEL: 'patch', CELL: 0.5 } };
for (const [k, d] of Object.entries(modes)) { res[k] = powerRoom(d); }
const un = Object.entries(res).map(([k, r]) => [k, r.books.unaccountedPct]);
check('1 BOOKS', un.every(([, u]) => Math.abs(u) <= 0.001), JSON.stringify(Object.fromEntries(un)) + ' (% unaccounted)');
const fine = powerRoom({ HOURS: 3, DT: 0.002 }), d = Math.abs(fine.lampHours - res.plain.lampHours) / res.plain.lampHours;
check('2 STEP DIAL', d <= 0.01, `lamp-hours ${res.plain.lampHours} (0.01 s) vs ${fine.lampHours} (0.002 s), ${(100 * d).toFixed(2)}% apart`);
check('3 LOOPS', res.plain.lightPerWoodKg_lampHours > res.noLoops.lightPerWoodKg_lampHours,
  `${res.noLoops.lightPerWoodKg_lampHours} lamp-h/kg without loops, ${res.plain.lightPerWoodKg_lampHours} with, ${res.allLoops.lightPerWoodKg_lampHours} with every loop`);
const st = res.star.star; check('4 STAR', st.left === 0 && st.outAtMin != null && st.burnt <= st.store + 1e-9, `store ${st.store} kg, burnt ${st.burnt}, out at minute ${st.outAtMin}`);
check('5 SAME', strip(powerRoom(modes.plain)) === strip(res.plain), 'two runs of the same dials, compared field by field (wall clock left out)');
console.log(verdict.join('\n'));
