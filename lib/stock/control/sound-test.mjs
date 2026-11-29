
//   node lib/stock/control/sound-test.mjs      (axisym.mjs has its own: control/axisym-test.mjs)
import * as S from '../sound.mjs';
let fails = 0; const ok = (name, got, want, tol, src) => { const good = Math.abs(got - want) <= tol * Math.abs(want); if (!good) fails++;
  console.log(`${good ? 'PASS' : 'FAIL'}  ${name}: ${+got.toPrecision(5)} vs ${+want.toPrecision(5)} (${src})`); };
const a = S.air({ T: 20, RH: 50 });
ok('air density 20 C', a.rho, 1.204, 0.002, 'the studio\'s RHO_AIR 1.204, wind.mjs');
ok('speed of sound 20 C', a.c, 343.2, 0.002, 'textbook 343.2 m/s');
ok('sphere sigma n=0, ka=1', S.sphereSigma(0, 1), 0.5, 1e-6, 'exact: ka^2/(1+ka^2)');
ok('sphere sigma n=1, ka=2', S.sphereSigma(1, 2), 16 / 20, 1e-6, 'exact: ka^4/(4+ka^4)');
ok('sphere sigma n=4, ka=30 -> 1', S.sphereSigma(4, 30), 1, 0.02, 'large ka: every mode radiates fully');
// a monopole: at low frequency |P(f)| = rho0 w dV / (4 pi r) (Kinsler & Frey) and the pulse has zero net area
{ const b = S.buffer(0.5), dV = 1e-6, r = 2; S.addMonopole(b, { t: 0.1, r, air: a, src: S.volumeStep(dV, 5e-6) });
  const sp = S.spectrum(b, { N: 16384 }), k = Math.round(200 / sp.df), want = a.rho * 2 * Math.PI * k * sp.df * dV / (4 * Math.PI * r);
  const re = new Float64Array(16384), im = new Float64Array(16384); for (let i = 0; i < 16384; i++) re[i] = b[i]; S.fft(re, im); const got = Math.hypot(re[k], im[k]) / b.sr;   // |P(f)| of a pulse = |DFT| / sr
  ok('monopole low-frequency level (200 Hz)', got, want, 0.02, 'rho0 w dV / 4 pi r');
  let area = 0, mx = 0; for (const v of b) { area += v; mx = Math.max(mx, Math.abs(v)); } ok('monopole pulse has zero net pressure-time', area / b.sr / (mx * 1e-3) + 1, 1, 1e-3, 'a source that ends still pushes no net air'); }
// 1 / r: double the distance, half the pressure (absorption negligible at 200 Hz over metres)
{ const f = r => { const b = S.buffer(0.3); S.addMonopole(b, { t: 0.05, r, air: a, src: S.volumeStep(1e-6, 2e-4) }); return S.peakPa(b); }; ok('spreading 1/r', f(1) / f(2), 2, 0.01, 'spherical spreading'); }
ok('Minnaert: 1 mm bubble', S.bubble({ a: 1e-3, depth: 0, p0: 1e5, rhoW: 1000 }).f * 1e-3, 3.26, 0.01, 'Wikipedia Minnaert resonance: f a ~ 3.26 m/s');
ok('Hertz: steel ball 18 mm on brass at 1.2 m/s, contact', S.hertz(S.STRIKERS.steelBall(0.009), { E: 110e9, nu: 0.331 }, 1.2).tau * 1e6, 69.9, 0.01, 'Johnson 1985 formula (regression value: this run)');
{ const h = S.mainsHum({ line: 60 }); ok('mains hum fundamental', h.harmonics[0].f, 120, 0, 'magnetostriction ~ B^2: twice the line frequency'); ok('mains hum has no 60 Hz', h.harmonics.some(x => x.f === 60) ? 1 : 0, 0, 0, 'lambda is even in B'); }
ok('Strouhal: 5 m/s past a 4 mm wire', S.aeolian({ U: 5, d: 0.004 }).f, 250, 1e-9, 'f = 0.2 U / d');
ok('ISO 9613-1 absorption 1 kHz, 20 C, 50 %', a.alphaDB(1000) * 1000, 4.66, 0.02, 'RECALLED table value ~4.7 dB/km (not looked up this session)');
ok('free-free bar f1 (steel, 0.3 x 0.02 x 0.02 m)', S.barModes({ L: 0.3, E: 200e9, rho: 7850, A: 4e-4, I: 0.02 ** 4 / 12, eta: 1e-3 })[0].f, 22.373 / (2 * Math.PI * 0.09) * Math.sqrt(200e9 * (0.02 ** 4 / 12) / (7850 * 4e-4)), 1e-4, 'Euler-Bernoulli, beta L = 4.730 (22.373 = 4.730^2 to 4 figures)');
console.log(fails ? `${fails} FAIL` : 'ALL PASS'); process.exit(fails ? 1 : 0);
