// water-test.mjs: is the shelf's WATER real water? (team The Drip Line, Nov 20 2026). Rule 14: the clay control runs beside it in the
// same code (fluid2d law 'clay' = one switch from water). Run: tools/node/bin/node lib/stock/control/water-test.mjs
import { WATER, water, fluid2d, terminal, GUNN_KINZER, rainRateOf, splashes, drip, slideVolume, bead } from '../water.mjs';
let ok = 0, n = 0; const say = (name, pass, got) => { n++; if (pass) ok++; console.log(pass ? 'ok  ' : 'FAIL', name, JSON.stringify(got)); };
const g = 9.81;
// 1. small water: the numbers that make drops
say('capillary length sqrt(gamma / rho g) is the real 2.7 mm', Math.abs(WATER.capillaryLength * 1000 - 2.73) < 0.05, (WATER.capillaryLength * 1000).toFixed(3) + ' mm');
say('raindrops fall at Gunn & Kinzer\'s speeds (within 3%)', GUNN_KINZER.every(([D, v]) => Math.abs(terminal(D) / v - 1) < 0.03), GUNN_KINZER.map(([D, v]) => D + 'mm ' + terminal(D).toFixed(2) + ' vs ' + v));
const rr = [1, 5, 25, 75].map(R => [R, +rainRateOf(R).toFixed(2)]);
say('Marshall-Palmer drops at those speeds give back the rain rate (within 20%)', rr.every(([R, r]) => Math.abs(r / R - 1) < 0.2), rr);
const big = splashes(0.002, terminal(2)), small = splashes(0.0002, terminal(0.2));
say('a 2 mm raindrop splashes on the ground; a 0.2 mm drizzle droplet does not (Mundo K > 57.7)', big.splashes && !small.splashes, { K2mm: Math.round(big.K), K02mm: +small.K.toFixed(1) });
const d = drip(0.0015);
say('a dropper (3 mm tip) gives about 20 drops per mL (Tate + Harkins-Brown; pharmacists\' 20 drops/mL)', 1e-6 / d.V > 16 && 1e-6 / d.V < 26, { dropsPerMl: +(1e-6 / d.V).toFixed(1), dropMm: +(d.D * 1000).toFixed(2) });
const Vc = slideVolume({ pane: 'everyday' }), Dc = Math.cbrt(6 * Vc / Math.PI) * 1000;
say('a drop on an everyday window starts to run at a few mm (Furmidge; capillary-length sized)', Dc > 1.5 && Dc < 6, { slidesAtMm: +Dc.toFixed(2), microlitres: +(Vc * 1e9).toFixed(1), clean: +(Math.cbrt(6 * slideVolume({ pane: 'clean' }) / Math.PI) * 1000).toFixed(2), weathered: +(Math.cbrt(6 * slideVolume({ pane: 'weathered' }) / Math.PI) * 1000).toFixed(2) });
const run = bead(Vc * 3);
say('a drop three times that runs at centimetres a second (tuned, not sourced)', run.slides && run.speed > 0.005 && run.speed < 0.2, { mPerS: +run.speed.toFixed(4) });
// 2. bulk water: the MPM, against the real thing, with the clay control
const still = fluid2d({ box: [0, 0, 0.2, 0.2], dx: 0.005, c: 20 }); still.fill([0, 0, 0.2, 0.1]); still.run(0.8);
const depth = still.top(), pBottom = still.pressureAt(0.1, 0.012, 0.006), pReal = WATER.density * g * (depth - 0.012);
say('still water: pressure at the bottom = rho g h (within 12%)', Math.abs(pBottom / pReal - 1) < 0.12, { Pa: Math.round(pBottom), rhoGh: Math.round(pReal), squashed: +((1 - (depth) / 0.1) * 100).toFixed(2) + '%' });
const H = 0.2, U = Math.sqrt(g * H), dam = (law, mark) => { const s = fluid2d({ box: [0, 0, 0.8, 0.3], dx: 0.005, c: 20, law, mark }); s.fill([0, 0, 0.1, H]); const out = {}; for (const T of [0.25, 0.3]) { s.run(T - s.t); out[T] = s.front(); } out.top = s.top(); out.kg = s.kg(); return out; };
const W = dam('water'), Cl = dam('clay');
const sp = (W[0.3] - W[0.25]) / 0.05 / U;
say('dam break: the water front runs at 1.4-2.0 sqrt(gH) (Ritter\'s frictionless 2.0 is the ceiling; measured fronts are slower)', sp > 1.4 && sp < 2.0, { frontSpeed: +sp.toFixed(2) + ' sqrt(gH)', front03s: +W[0.3].toFixed(3) });
say('THE CONTROL: the same column of clay, same code, clay law: it stands (front moves < 5 mm, top drops < 3%)', Cl[0.3] < 0.105 && Cl.top > 0.194, { front: +Cl[0.3].toFixed(4), top: +Cl.top.toFixed(4) });
// honey: a viscous gravity current. Huppert 1982 (JFM 121; the 2D answer, from memory): front x = 1.411 (g A^3 t / (3 nu))^(1/5), A = area per unit width.
// Needs a gripping floor (no slip), which fluid2d's floorGrip: 0 gives.
const hs = fluid2d({ box: [0, 0, 0.9, 0.25], dx: 0.01, c: 20, mark: 'syrupy', floorGrip: 0 }); hs.fill([0, 0, 0.1, H]); const hm = water('syrupy'), nu = hm.viscosity / hm.density, A = 0.1 * H;
const hup = t => 1.411 * Math.pow(g * A ** 3 * t / (3 * nu), 0.2), hf = {}; for (const T of [2, 4]) { hs.run(T - hs.t); hf[T] = hs.front(0.02); }
say('honey (the syrupy mark) spreads like Huppert\'s viscous current (within 15% at 2 s and 4 s)', [2, 4].every(T => Math.abs(hf[T] / hup(T) - 1) < 0.15), { sim: [+hf[2].toFixed(3), +hf[4].toFixed(3)], huppert: [+hup(2).toFixed(3), +hup(4).toFixed(3)] });
console.log(ok === n ? `ALL PASS (${n})` : `${ok}/${n}`);
