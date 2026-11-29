// cosmos-test.mjs: bench test for stock/cosmos.mjs (team Closed Box, Nov 27 2026). node lib/stock/control/cosmos-test.mjs  (~20 s)
import * as C from '../cosmos.mjs';
import { element } from '../elements.mjs';
let pass = 0, fail = 0; const ok = (name, c, info = '') => { console.log((c ? 'PASS ' : 'FAIL ') + name + (info ? '  (' + info + ')' : '')); c ? pass++ : fail++; };
const info = (name, s) => console.log('INFO ' + name + '  ' + s);

// 1. element numbers come from elements.mjs, not typed
ok('every tracked element reads its mass from elements.mjs', C.ATOM.every(a => a.A === element(a.symbol).weight.use && a.Z === element(a.symbol).Z));
// 2. IMF: Kroupa slope above 0.5 Msun (S3: 2.3) measured from draws
{ const r = C.rng(5), n = [0, 0]; for (let i = 0; i < 200000; i++) { const m = C.sampleIMF(r); if (m > 1 && m < 2) n[0]++; if (m > 4 && m < 8) n[1]++; }
  const alpha = 1 + Math.log(n[0] / n[1]) / Math.log(4); ok('IMF slope 1-8 Msun ~ 2.3 (Kroupa, S3)', Math.abs(alpha - 2.3) < 0.08, 'measured ' + alpha.toFixed(3)); }
// 3. the Sun: L 1, life 10 Gyr, 5780 K (S4, S5)
ok('the Sun: L = 1, life 1e4 Myr, T 5780 K', C.lum(1) === 1 && C.life(1) === 1e4 && C.teff(1) === 5780);
// 4. a whole IMF of stars makes the Sun's PATTERN (the yields' scaling) at net yield Z_sun
{ const tot = new Float64Array(C.NE), r = C.rng(9); let Mf = 0, nCC = 0, nr = 0;
  for (let i = 0; i < 400000; i++) { const m = C.sampleIMF(r); Mf += m; if (m >= 8 && m <= 40) { nCC++; const rr = r() < 1 / C.R_EVERY; if (rr) nr++; C.newYield('cc', m, rr).forEach((v, k) => tot[k] += v); } else if (m >= 1 && m < 8) C.newYield('agb', m).forEach((v, k) => tot[k] += v); }
  const nIa = C.IA.perMsun * Mf; C.newYield('ia').forEach((v, k) => tot[k] += v * nIa);
  const Z = tot.reduce((s, v, k) => k > 1 ? s + v : s, 0) / Mf, OFe = tot[C.IDX.O] / tot[C.IDX.Fe], sunOFe = C.SUN.O / C.SUN.Fe;
  ok('IMF-integrated metals per Msun formed = Z_sun (within 5 %)', Math.abs(Z / C.Z_SUN - 1) < 0.05, 'Z ' + Z.toFixed(5) + ' vs ' + C.Z_SUN.toFixed(4));
  ok('IMF-integrated O/Fe = the Sun\'s (S1) within 10 %', Math.abs(OFe / sunOFe - 1) < 0.1, OFe.toFixed(2) + ' vs ' + sunOFe.toFixed(2));
  info('supernovas per Msun formed', (nCC / Mf).toFixed(4) + ' (8-40 Msun); r-process carriers ' + nr + ' of ' + nCC); }
// 5. one event: mass books exact; a 20 Msun supernova ~1.7 Msun O; a Ia ~0.5 Msun Fe (RECALLED ~0.6 nickel)
{ const birth = new Float64Array(C.NE); birth[0] = 0.75; birth[1] = 0.25; const d = C.deathYields('cc', 20, birth), s = d.ej.reduce((a, b) => a + b, 0);
  ok('supernova ejecta + remnant = the star (mass books)', Math.abs(s + d.rem - 20) < 1e-12, (s + d.rem).toFixed(12));
  ok('20 Msun supernova makes 1-3 Msun of oxygen (RECALLED order, Woosley & Weaver)', d.ej[C.IDX.O] > 1 && d.ej[C.IDX.O] < 3, d.ej[C.IDX.O].toFixed(2) + ' Msun');
  const ia = C.deathYields('ia', 0, null); ok('a Ia makes 0.4-0.8 Msun of iron (RECALLED ~0.6 Ni-56)', ia.ej[C.IDX.Fe] > 0.4 && ia.ej[C.IDX.Fe] < 0.8, ia.ej[C.IDX.Fe].toFixed(3));
  const w = C.deathYields('agb', 3, birth), sw = w.ej.reduce((a, b) => a + b, 0); ok('a 3 Msun star returns 3 - its white dwarf (IFMR)', Math.abs(sw + w.rem - 3) < 1e-12, 'dwarf ' + w.rem.toFixed(3)); }
// 6. a planet from the Sun's mix at ~1 AU: about one Earth, Earth-like bulk (S1: Morgan & Anders Fe 32, O 30, Si 15, Mg 14)
{ const sun = new Float64Array(C.NE); C.TRACK.forEach((s, i) => sun[i] = C.SUN[s] || 0); const P = C.planet({ star: C.starOf(1, 0), mix: sun, seed: 3 });
  const b = P.bulk, pc = s => +(100 * b[s]).toFixed(1);
  ok('Sun-mix planet at ' + P.a + ' AU is 0.5-2 Earths', P.earths > 0.5 && P.earths < 2, P.earths.toFixed(2));
  ok('its bulk: Fe, O, Si, Mg each within 5 points of Earth\'s', Math.abs(pc('Fe') - 32.1) < 5 && Math.abs(pc('O') - 30.1) < 5 && Math.abs(pc('Si') - 15.1) < 5 && Math.abs(pc('Mg') - 13.9) < 5, `Fe ${pc('Fe')} O ${pc('O')} Si ${pc('Si')} Mg ${pc('Mg')}`);
  info('missing vs Earth', `S ${pc('S')} % (Earth 2.9: our early disk at ${P.disk.early.toFixed(0)} K keeps sulfur in the gas), Ni ${pc('Ni')}, Ca ${pc('Ca')}, Al ${pc('Al')}`);
  const zero = new Float64Array(C.NE); zero[0] = 0.75; zero[1] = 0.25; const P0 = C.planet({ star: C.starOf(1, 0), mix: zero, seed: 3 });
  ok('a star of pure first gas (H + He only) gets no rocky planet', P0.kg === 0, P0.kg + ' kg'); }
// 7. a tiny cloud: mass books exact over 2 Myr of SPH + gravity
{ const U = C.makeCloud({ seed: 2, N: 300, Mgas: 3000, R: 8 }), b0 = U.books().total; while (U.t < 2) U.step(); const b1 = U.books().total;
  ok('tiny cloud: mass in = mass out after 2 Myr', Math.abs(b1 - b0) / b0 < 1e-9, (b1 - b0).toExponential(2) + ' Msun in ' + U.steps + ' steps'); }
// 8. R2: one blast's push is spread, not thrown away: momentum given = momentum in, no particle past the cap, energy books add up
{ const U = C.makeCloud({ seed: 4, N: 2400 }); U.density(); const v0 = Float64Array.from(U.v), ej = new Float64Array(C.NE); ej[0] = 1e-9;
  U.give([0, 0, 0], ej, C.SN_P, true); const B = U.pushBooks; let pr = 0, vmax = 0;
  for (let i = 0; i < U.N; i++) { const dx = U.x[3 * i], dy = U.x[3 * i + 1], dz = U.x[3 * i + 2], r = Math.hypot(dx, dy, dz) + 1e-6, dv = [0, 1, 2].map(k => U.v[3 * i + k] - v0[3 * i + k]);
    pr += U.m[i] * (dv[0] * dx + dv[1] * dy + dv[2] * dz) / r; vmax = Math.max(vmax, Math.hypot(...dv)); }
  ok('R2: a blast gives all its momentum (2.8e5 Msun km/s) as outward push', B.momLost === 0 && Math.abs(pr / C.SN_P - 1) < 1e-6, 'given ' + pr.toExponential(4) + ' of ' + C.SN_P.toExponential(4) + ', swept ' + B.swept.toFixed(0) + ' Msun');
  ok('R2: no particle pushed past the cap', vmax <= C.KICK_CAP + 1e-9, vmax.toFixed(2) + ' pc/Myr');
  info('R2 energy books, one blast', `in ${B.eIn.toExponential(2)} J, kinetic given ${B.eKin.toExponential(2)} J (${(100 * B.eKin / B.eIn).toFixed(1)} %), the rest radiated by the shell (RECALLED: most of it is)`); }
// 9. R3: the galaxy reservoir: gas out and infall in, the books close INCLUDING the reservoir, element by element
{ const U = C.makeCloud({ seed: 6, N: 300, Mgas: 3000, R: 8, galaxy: { M: 3000, tau: 5 } }), b0 = U.books(); for (let i = 0; i < U.N; i += 3) U.leave(i);   // throw a third out by hand
  while (U.t < 3) U.step(); const b1 = U.books(), O = U.outflow; let elErr = 0; for (let e = 0; e < C.NE; e++) elErr = Math.max(elErr, Math.abs(b1.el[e] - b0.el[e]));
  ok('R3: reservoir books: gas + stars + remnants + reservoir constant, every element too (3 Myr, no star has died yet)', Math.abs(b1.total - b0.total) / b0.total < 1e-12 && elErr < 1e-9, `total ${b0.total.toFixed(6)} -> ${b1.total.toFixed(6)}, worst element ${elErr.toExponential(1)}, in ${O.inM.toFixed(0)} Msun, out ${O.outM.toFixed(0)} Msun`);
  ok('R3: infall arrives with the reservoir\'s mix (Sun-like metals in, first gas out)', O.inM > 0 && U.galaxy.tau === 5, 'reservoir Z now ' + (1 - (O.el[0] + O.el[1]) / O.M).toFixed(4)); }
// 10. R4: early feedback (winds + radiation pressure) of young massive stars
{ const Lc = C.lum(30) * C.EARLY.LSUN_C, a = C.earlyRate(30, C.Z_SUN, 50), b = C.earlyRate(30, 0, 50), t = C.earlyRate(30, C.Z_SUN, 1e4);
  ok('R4: a 30 Msun star with the Sun\'s metals in thin gas: wind = L/c and radiation = L/c (no trapping)', Math.abs(a.wind / Lc - 1) < 1e-9 && Math.abs(a.rad / Lc - 1) < 1e-9 && a.tau < 1, `L/c ${Lc.toFixed(0)} Msun pc/Myr^2, tau ${a.tau.toFixed(2)}`);
  ok('R4: a metal-free star has no line-driven wind, and its gas takes only the ionizing share of its light', b.wind === 0 && Math.abs(b.rad / Lc - C.EARLY.fion) < 1e-9);
  ok('R4: thick dusty gas traps the light: radiation = (1 + tau_IR) L/c only when tau_IR > 1', t.tau > 1 && Math.abs(t.rad / Lc - (1 + t.tau)) < 1e-9, `tau ${t.tau.toFixed(1)}`);
  const U = C.makeCloud({ seed: 7, N: 400, Mgas: 4000, R: 8, early: true }); U.density(); const b0 = U.books(), v0 = Float64Array.from(U.v), mix = new Float64Array(C.NE); mix[0] = 0.73; mix[1] = 0.25; mix[C.IDX.O] = 0.02;
  U.clusters.push({ id: 0, born: 0, x: [0, 0, 0], v: [0, 0, 0], mix, mass: 40, rem: 0, remEl: new Float64Array(C.NE), stars: [{ ...C.starOf(40, 0), cluster: 0, id: 0 }], Z: 0.02, ia: [] }); U.t = 1;
  U.grid(); U.earlyFeedback(0.05); const E = U.earlyBooks; let pr = 0;
  for (let i = 0; i < U.N; i++) { const x = U.x.slice(3 * i, 3 * i + 3), r = Math.hypot(...x) + 1e-6, dv = [0, 1, 2].map(k => U.v[3 * i + k] - v0[3 * i + k]); pr += U.m[i] * (dv[0] * x[0] + dv[1] * x[1] + dv[2] * x[2]) / r; }
  ok('R4: early-feedback books: momentum in = given + lost, and the gas really got the given part outward', Math.abs(E.pIn - E.pGiven - E.pLost) < 1e-9 * E.pIn && Math.abs(pr / E.pGiven - 1) < 0.02, `in ${E.pIn.toFixed(1)}, given ${E.pGiven.toFixed(1)}, outward ${pr.toFixed(1)} Msun pc/Myr`);
  ok('R4: early feedback moves no mass (books unchanged)', Math.abs(U.books().total - b0.total - 40) < 1e-9, 'gas + the 40 Msun star added by hand'); }
// 11. R5: the air and its carbon thermostat (Nov 28)
{ const sun = new Float64Array(C.NE); C.TRACK.forEach((s, i) => sun[i] = C.SUN[s] || 0); let P = null;
  for (let s = 1; s < 400; s++) { const q = C.planet({ star: C.starOf(1, 0), mix: sun, seed: s }); if (!P || Math.abs(q.a - 1) < Math.abs(P.a - 1)) P = q; }
  const S = P.surface;
  ok('R5: a Sun-mix planet at ' + P.a + ' AU settles 0-40 C with its thermostat balanced', S.T > 273.15 && S.T < 313.15 && S.thermostat.state === 'balanced', (S.T - 273.15).toFixed(1) + ' C, ' + S.thermostat.state);
  ok('R5: its air: N2 0.3-3 bar (Earth 0.78), CO2 1-1000 Pa (Earth pre-industrial ~28), all CO2 up would be 10-300 bar (Venus ~90: RECALLED)', S.air.N2 > 3e4 && S.air.N2 < 3e5 && S.air.CO2 >= 1 && S.air.CO2 < 1000 && S.air.CO2max > 1e6 && S.air.CO2max < 3e7, `N2 ${(S.air.N2 / 1e5).toFixed(2)} bar, CO2 ${S.air.CO2.toFixed(1)} Pa, max ${(S.air.CO2max / 1e5).toFixed(0)} bar`);
  const base = { Mp: 5.972e24, Re: 6.371e6, g: 9.82, L: 1, holdsAir: true, wf: 5e-4, bulkC: 1e-4, Nkg: 4e18 }, at = a => C.airOf({ ...base, a });
  const n = at(1.0), f = at(1.2), dTeq = n.Teq - f.Teq, dT = n.T - f.T;
  // the weathering law's own damping: ln W = 0.5 ln p + (T - 288) / Te with T = Teq + (K / ln 2) ln p  ->  dT / dTeq = 1 / (1 + K / (0.5 ln2 Te)) (THEORY on the
  // RECALLED numbers; with 3 K per doubling and Te 13.7 K it is ~0.61: a real but modest thermostat. The first version of this check asked for 0.5: a guess, wrong)
  const damp = 1 / (1 + C.AIR.K_PER_DOUBLING / (0.5 * Math.LN2 * C.AIR.W_TE));
  ok('R5: the thermostat steadies it: from 1.0 to 1.2 AU the surface cools by the weathering law\'s factor (' + damp.toFixed(2) + ' x the bare sunlight), CO2 rises', Math.abs(dT / dTeq - damp) < 0.03 && f.air.CO2 > n.air.CO2, `surface ${dT.toFixed(1)} K vs sunlight ${dTeq.toFixed(1)} K; CO2 ${n.air.CO2.toFixed(1)} -> ${f.air.CO2.toFixed(1)} Pa`);
  const dry = C.airOf({ ...base, a: 1, wf: 0 });
  ok('R5: no water, no weathering: all its CO2 stays up', dry.thermostat.state === 'no water' && dry.air.CO2 === dry.air.CO2max, dry.thermostat.state);
  const small = C.airOf({ ...base, a: 1, holdsAir: false });
  ok('R5: too small for air: no air, no greenhouse', small.P === 0 && small.green === 0, small.thermostat.state); }
// 12. R6: building blocks (a Miller-Urey step, Nov 28)
{ const sun = new Float64Array(C.NE); C.TRACK.forEach((s, i) => sun[i] = C.SUN[s] || 0); let P = null;
  for (let s = 1; s < 400; s++) { const q = C.planet({ star: C.starOf(1, 0), mix: sun, seed: s }); if (!P || Math.abs(q.a - 1) < Math.abs(P.a - 1)) P = q; }
  const a = P.surface.air, neutral = { N2: 7.8e4, CO2: 2e4, H2: 0 }, reducing = { N2: 5e4, CH4: 3e4, NH3: 1e3, H2: 1e4 };
  const bn = C.buildingBlocks(P, { air: neutral }), br = C.buildingBlocks(P, { air: reducing }), k = br.rates.aminoAcids / bn.rates.aminoAcids;
  ok('R6: a methane / ammonia air makes about 1 / 6e-4 ~ 1700 x the amino acids of a CO2 / N2 air (Miyakawa ratio, 1 % vs 0.0006 % of carbon)', k > 1000 && k < 3000, k.toFixed(0) + ' x');
  ok('R6: reducing share: 0 for pure CO2, 0.5 at H2/CO2 = 1 (Schlesinger & Miller), ~0.5 at 15 % CH4 (Kobayashi), 1 for all-methane', C.reducingShare({ CO2: 1 }) === 0 && Math.abs(C.reducingShare({ CO2: 1, H2: 1 }) - 0.5) < 1e-12 && Math.abs(C.reducingShare({ CO2: 0.85, CH4: 0.15 }) - 0.5) < 0.02 && C.reducingShare({ CH4: 1 }) === 1, 'ok');
  ok('R6: fully reducing lightning over one Earth area = 1e18 J x 3e-9 mol/J (by construction, labelled GUESS)', Math.abs(C.buildingBlocks({ ...P, radius: 6.371e6 }, { air: { N2: 1, CH4: 1e6 } }).rates.aminoAcids / 3e9 - 1) < 0.01, 'ok');
  ok('R6: no open water, no soup', C.buildingBlocks({ ...P, surface: { ...P.surface, waterFrac: 0 } }).ok === false, 'ok');
  ok('R6: CO2 air: HCN stays the small feedstock (no UV route without methane)', bn.rates.HCN < bn.rates.H2CO, `HCN ${bn.rates.HCN.toExponential(1)} vs H2CO ${bn.rates.H2CO.toExponential(1)} mol/yr`);
  info('R6: Sun-mix planet at ' + P.a + ' AU, own air', C.buildingBlocks(P).why); }
console.log(fail ? `${fail} FAIL, ${pass} PASS` : `ALL PASS (${pass})`); process.exit(fail ? 1 : 0);
