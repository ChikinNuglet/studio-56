// elements-test.mjs: checks for stock/elements.mjs + stock/locks.mjs (team The One Shelf, Nov 27 2026). Run: node elements-test.mjs

import { ELEMENTS, element, molarMass, molarVolume, densityKgM3, isLocked, LOCKED } from '../elements.mjs';
import { RUST } from '../rust.mjs';
import { FUELS } from '../fire.mjs';
import { GASES } from '../gaslight.mjs';
import { NK } from '../spectral.mjs';
import { MATERIALS, ELEMENT_LINKS } from '../materials.mjs';
let fails = 0; const ok = (name, pass, got) => { console.log((pass ? 'PASS ' : 'FAIL ') + name + '  ' + got); if (!pass) fails++; };

// 1. the table itself
ok('118 elements, Z 1..118 in order', ELEMENTS.length === 118 && ELEMENTS.every((e, i) => e.Z === i + 1), ELEMENTS.length);
ok('every weight has a source or a reason', ELEMENTS.every(e => e.weight.source || e.weight.why), ELEMENTS.filter(e => e.weight.use == null).length + ' without a standard atomic weight');
ok('every density has a source and a condition', ELEMENTS.every(e => e.density.source && e.density.condition), ELEMENTS.filter(e => e.density.predicted).length + ' predicted');
ok('gases at STP are g/L-sized (< 0.01 g/cm3), solids and liquids are not', ELEMENTS.every(e => (e.density.state === 'gas') === (e.density.value != null && e.density.value < 0.01)), '');
ok('an interval element calculates with its abridged value (C 12.011, Pb 207.2)', element('C').weight.use === 12.011 && element('Pb').weight.use === 207.2, element('C').weight.std + ' / ' + element('Pb').weight.std);
ok('lookups by symbol, number and name agree (Fe, 26, iron, aluminum)', element('Fe') === element(26) && element(26) === element('iron') && element('aluminum').Z === 13, '');
// 2. the formula parser on known molar masses (textbook values from the abridged weights)
const near = (a, b, t = 0.002) => Math.abs(a - b) < t;
ok('H2O 18.015, CO2 44.009, NaCl 58.44, Ca(OH)2 74.092, K4[Fe(CN)6] 368.35', near(molarMass('H2O'), 18.015) && near(molarMass('CO2'), 44.009) && near(molarMass('NaCl'), 58.44, 0.005)
  && near(molarMass('Ca(OH)2'), 74.092) && near(molarMass('K4[Fe(CN)6]'), 368.35, 0.01), [molarMass('H2O'), molarMass('CO2'), molarMass('NaCl'), molarMass('Ca(OH)2'), molarMass('K4[Fe(CN)6]')].map(v => v.toFixed(3)).join(' '));
let threw = 0; for (const f of ['Tc2O7', 'Fe(OH', 'xyz']) { try { molarMass(f); } catch { threw++; } }
ok('no weight / bad brackets / unknown symbols throw, never guess', threw === 3, threw + ' of 3');
// 3. the pieces read the table and keep their old numbers
ok('rust VFe = table Fe M / rho at 3 figures = 7.09e-6 (as before)', RUST.VFe === 7.09e-6 && RUST.VFe === +molarVolume('Fe').toPrecision(3), RUST.VFe + ' (full: ' + molarVolume('Fe').toExponential(5) + ')');
ok('gaslight neon / helium / argon = the table lines; Hg-Ar = Hg lines + 2 argon trace lines', JSON.stringify(GASES.neon) === JSON.stringify(element('Ne').lines.tube) && JSON.stringify(GASES.helium) === JSON.stringify(element('He').lines.tube)
  && JSON.stringify(GASES.argon) === JSON.stringify(element('Ar').lines.tube) && GASES['mercury-argon'].length === element('Hg').lines.tube.length + 2, '');
ok('spectral NK = the table n+ik (iron 10 rows, copper 11)', JSON.stringify(NK.iron) === JSON.stringify(element('Fe').optical.nk.rows) && JSON.stringify(NK.copper) === JSON.stringify(element('Cu').optical.nk.rows), NK.iron.length + ' / ' + NK.copper.length);
ok('materials aluminium reads the table (2700)', MATERIALS.aluminium.density === densityKgM3('Al') && MATERIALS.aluminium.density === 2700, MATERIALS.aluminium.density);
// 4. KNOWN DIFFERENCES, kept on purpose (outputs would change): reported, not failed
const o2 = 6 * molarMass('O2') / molarMass('C6H10O5');
console.log('INFO fire o2PerKg kept %s; table gives %s (%s%%): held for review', FUELS['printer paper'].o2PerKg, o2.toFixed(4), (100 * (o2 / 1.185 - 1)).toFixed(2));
console.log('INFO materials copper kept %s kg/m3; table %s (%s%%): held for review. Links: %s', MATERIALS.copper.density, densityKgM3('Cu'), (100 * (8790 / densityKgM3('Cu') - 1)).toFixed(1), Object.keys(ELEMENT_LINKS).join(', '));
const V = { lep: molarMass('FeOOH') / 4.09, goe: molarMass('FeOOH') / 4.26, mag: molarMass('Fe3O4') / 3 / 5.18, aka: molarMass('FeOOH') / 3.56 };
console.log('INFO rust Vphase (oxide densities, a compound property, left in rust.mjs) vs table formula masses: %s', Object.entries(V).map(([k, v]) => k + ' ' + (v * 1e-6).toPrecision(3) + ' vs ' + RUST.Vphase[k]).join('; '));
// 5. THE LOCK LIST: names and categories only, and it locks / unlocks what it should
ok('lock list holds no numbers at all (no quantities)', !/\d/.test(JSON.stringify(LOCKED)), LOCKED.length + ' categories');
ok('a tagged thing is locked by its tag', isLocked({ name: 'green cloud', hazard: 'chemical-weapon' }).locked, isLocked({ name: 'green cloud', hazard: 'chemical-weapon' }).category);
ok('a nuke is locked; a list with one locked ingredient is locked', isLocked('build a nuke').locked && isLocked(['water', 'nuclear bomb']).locked, isLocked('build a nuke').category);
ok('everyday things are not (water, H2O, bath bomb, uranium the element, chlorine)', ['water', 'H2O', 'bath bomb', 'uranium', 'chlorine', 'Fe3O4'].every(t => !isLocked(t).locked), '');
console.log(fails ? `${fails} FAILED` : 'all passed'); process.exitCode = fails ? 1 : 0;
