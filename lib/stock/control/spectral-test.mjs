// spectral-test.mjs: checks for stock/spectral.mjs (team Oxbow, Nov 27 2026). Run: node spectral-test.mjs
import { WLS, NW, cmf, spectrumToXYZ, lampSpectrum, nkAt, fresnelConductor, fresnelDielectric, toLab, xyzToLinearSRGB, munsellValue } from '../spectral.mjs';
import { CMF as CMF8 } from '../sky-numbers.mjs';
import { OPTICS, F0of } from '../optics.mjs';
let fails = 0; const ok = (name, pass, got) => { console.log((pass ? 'PASS ' : 'FAIL ') + name + '  ' + got); if (!pass) fails++; };

// 1. the eye's curves against the CIE table points kept in sky-numbers.mjs
let worst = 0; for (const l of Object.keys(CMF8).map(Number)) cmf(l).forEach((v, i) => worst = Math.max(worst, Math.abs(v - CMF8[l][i])));
ok('CMF fit vs CIE table at 8 wavelengths, worst abs error < 0.03', worst < 0.03, worst.toFixed(4));
// 2. D65 white point (CIE: x 0.3127, y 0.3290)
const W = spectrumToXYZ(lampSpectrum('D65', 1)), x = W[0] / (W[0] + W[1] + W[2]), y = W[1] / (W[0] + W[1] + W[2]);
ok('D65 white point within 0.002 of (0.3127, 0.3290)', Math.abs(x - 0.3127) < 0.002 && Math.abs(y - 0.329) < 0.002, `${x.toFixed(4)}, ${y.toFixed(4)}`);
const wl = xyzToLinearSRGB(W.map(v => v / W[1])); ok('D65 -> sRGB is grey (channels within 2%)', Math.max(...wl) / Math.min(...wl) < 1.02, wl.map(v => v.toFixed(3)).join(' '));
// 3. lumens: 683 x Y of a 4000 lm lamp is 4000
const L4 = lampSpectrum('led4000', 4000); ok('led4000 at 4000 lm integrates to 4000 lm', Math.abs(683 * spectrumToXYZ(L4)[1] - 4000) < 1, (683 * spectrumToXYZ(L4)[1]).toFixed(1));
// 4. Fresnel: conductor at normal incidence = ((n-1)^2+k^2)/((n+1)^2+k^2); k=0 matches the dielectric; grazing -> 1
ok('conductor Fresnel at normal = F0of', Math.abs(fresnelConductor(0.3, 3.2, 1) - F0of(0.3, 3.2)) < 1e-9, fresnelConductor(0.3, 3.2, 1).toFixed(5));
ok('conductor Fresnel with k=0 = dielectric (n 1.5, 60 deg)', Math.abs(fresnelConductor(1.5, 0, 0.5) - fresnelDielectric(1, 1.5, 0.5)) < 1e-6, fresnelConductor(1.5, 0, 0.5).toFixed(5) + ' vs ' + fresnelDielectric(1, 1.5, 0.5).toFixed(5));
ok('grazing -> 1', fresnelConductor(0.3, 3.2, 1e-4) > 0.99, fresnelConductor(0.3, 3.2, 1e-4).toFixed(4));
// 5. copper: the 3-band F0 means vs the full spectrum through the eye, under D65 (report, not pass/fail)
const cu = nkAt('copper').map(({ n, k }) => fresnelConductor(n, k, 1)), lab = toLab(Float64Array.from(cu));
console.log('INFO copper F0 full spectrum under D65: L* %s a* %s b* %s hue %s deg; 3-band F0 (optics.mjs) %s', lab.L.toFixed(1), lab.a.toFixed(1), lab.b.toFixed(1), lab.h.toFixed(1), OPTICS.copper.F0.join(' '));
console.log('INFO munsellValue(0.1984) = %s (ASTM D1535 V 5 -> Y 19.77%)', munsellValue(0.1977).toFixed(3));
console.log(fails ? `${fails} FAILED` : 'all passed'); process.exitCode = fails ? 1 : 0;
