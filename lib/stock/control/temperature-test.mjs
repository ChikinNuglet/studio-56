// temperature-test.mjs: does the temperature dial behave like real heat? (team The Drip Line, Nov 20 2026)
// Run: tools/node/bin/node lib/stock/control/temperature-test.mjs
import { stateAt, boilingPoint, waterViscosity, waterDensity, slabFreeze, neumannFront, cupFreeze, kettle, floats, WATER_HEAT } from '../temperature.mjs';
import { coolGrow, solubility, grow } from '../crystal.mjs';
import { MATERIALS } from '../materials.mjs';
let ok = 0, n = 0; const say = (name, pass, got) => { n++; if (pass) ok++; console.log(pass ? 'ok  ' : 'FAIL', name, JSON.stringify(got)); };
say('water is ice at -5, water at 20, steam at 105', stateAt('water', -5).material === 'ice' && stateAt('water', 20).material === 'water' && stateAt('water', 105).material === 'steam', [stateAt('water', -5).phase, stateAt('water', 20).phase, stateAt('water', 105).phase]);
say('boils at 100.0 C at sea level, ~90 C at 70 kPa (a high mountain)', Math.abs(boilingPoint() - 100) < 0.1 && Math.abs(boilingPoint(70000) - 90) < 1, [+boilingPoint().toFixed(2), +boilingPoint(70000).toFixed(2)]);
say('cold water is thicker: viscosity 1.79 mPa s at 0 C, 1.00 at 20 C (within 3%)', Math.abs(waterViscosity(0) / 1.79e-3 - 1) < 0.03 && Math.abs(waterViscosity(20) / 1.002e-3 - 1) < 0.03, [waterViscosity(0), waterViscosity(20)]);
const fl = floats(MATERIALS.ice.density, waterDensity(0));
say('ice floats with about 92% under (917 / 1000; "the tip of the iceberg")', fl.floats && Math.abs(fl.under - 0.917) < 0.01, fl);
const sl = [600, 3600].map(t => [slabFreeze({ wall: -10, seconds: t }).front, neumannFront(-10, t)]);
say('heat moves right: ice front from a -10 C wall matches Neumann\'s exact answer (within 4%)', sl.every(([a, b]) => Math.abs(a / b - 1) < 0.04), sl.map(([a, b]) => [+(a * 1000).toFixed(2) + ' mm', +(b * 1000).toFixed(2) + ' mm']));
const k = kettle({ litres: 1, watts: 2000, from: 20 });
say('a 2 kW kettle boils 1 L from 20 C in ~2.8 min (all heat in; real kettles ~3 min with losses), then gives 0.89 g of steam a second', Math.abs(k.secondsToBoil - 167) < 3 && Math.abs(k.steamKgPerS - 0.000887) < 1e-5, { s: Math.round(k.secondsToBoil), steamGps: +(k.steamKgPerS * 1000).toFixed(3) });
const cup = cupFreeze({ ml: 250, air: -18, h: 15 });
const flat = cup.frames.filter(f => f.ice > 0.3 && f.ice < 0.9), Tmid = flat.map(f => f.T[Math.floor(cup.nr / 2) + cup.nr * Math.floor(cup.nz / 2)]);
say('a 250 mL cup in a -18 C fan freezer freezes in 2-8 h (everyday: "a few hours"; h = 15 W/m2K is the dial)', cup.frozenAt > 2 * 3600 && cup.frozenAt < 8 * 3600, { hours: +(cup.frozenAt / 3600).toFixed(2) });
say('while it freezes (30% to 90% ice), the middle sits at 0 C (latent heat: the plateau)', Tmid.length > 3 && Tmid.every(T => Math.abs(T) < 0.3), Tmid.slice(0, 8));
say('ice grows in from the walls: the middle is the last liquid', (() => { const f = cup.frames.find(f => f.ice > 0.5), mid = Math.floor(cup.nz / 2) * cup.nr; return f.liquid[mid] > f.liquid[mid + cup.nr - 1]; })(), 'centre vs wall liquid share');
say('alum: saturated at 50 C holds 44 g / 100 g water; at 20 C, 14 (the table)', Math.abs(solubility('alum', 50) - 44.11) < 0.01 && Math.abs(solubility('alum', 20) - 14) < 0.5, [solubility('alum', 50), +solubility('alum', 20).toFixed(2)]);
const slow = coolGrow({ tau: 180 }), fast = coolGrow({ tau: 20 });
say('a crystal grows as the jar cools and what comes out matches the solubility drop (mass kept)', Math.abs(slow.grams + slow.onEverythingElse + slow.leftDissolved - 44.11) < 0.05 && slow.edgeMm > 5, { g: +slow.grams.toFixed(2), edgeMm: +slow.edgeMm.toFixed(1) });
say('cooling fast pushes it further past saturated than cooling slow', fast.peakSupersaturation > slow.peakSupersaturation, [+fast.peakSupersaturation.toFixed(3), +slow.peakSupersaturation.toFixed(3)]);
const area = (q, nm) => q.faces.filter(f => f.name === nm).reduce((a, f) => a + f.area, 0), gs = grow('alum', { cooling: { tau: 180 } }), gf = grow('alum', { cooling: { tau: 20 } });
say('slow-cooled alum is a cleaner octahedron than fast-cooled (cube corners smaller)', area(gs, 'cube') / area(gs, 'octahedron') < area(gf, 'cube') / area(gf, 'octahedron'), [+(area(gs, 'cube') / area(gs, 'octahedron')).toFixed(3), +(area(gf, 'cube') / area(gf, 'octahedron')).toFixed(3)]);
console.log(ok === n ? `ALL PASS (${n})` : `${ok}/${n}`);
