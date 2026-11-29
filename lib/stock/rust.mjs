// rust.mjs: STEEL RUSTS ON ITS OWN, AND THE RUST COLOURS ITSELF (team Oxbow, Nov 27 2026; home: rust-and-colour; GENERIC, reuse anywhere).

// rust grows by a rate law (oxygen getting to the iron through a wet, porous rust layer) only while the surface is wet; salt makes it wet more
// often. The rust's phases (lepidocrocite, goethite, magnetite, akaganeite) set its reflectance curve; colour comes out of spectral.mjs.
//
//   import { CLIMATES, climate, grow, isoRate, rustSpectrum, PHASES } from './rust.mjs';
//   const h = climate('damp field', { years: 1, seed: 1 });        // hourly T, RH, rain, salt deposition
//   const r = grow(h, { years: 1 });                               // -> { lossUm, rustUm, wetHours, tow80, phases: {lep, goe, mag, aka}, outerUm, innerUm, series }
//   rustSpectrum(r, { coverage }) -> Float64Array(36) reflectance (Kubelka-Munk: outer layer over inner layer over the steel)
//   isoRate({ T, RH, Pd, Sd }) -> ISO 9223:2012 first-year carbon-steel loss (um/a): THE ANSWER KEY, never used by grow()
//

// 1. WET OR DRY, hour by hour. Iron only corrodes under liquid water. Liquid is there when: it rains (then a film drains and dries by
//    wet.mjs evaporation()); dew (RH >= 97 %); the rust's own nano-pores fill by capillary condensation above the Kelvin humidity
//    RH_c = exp(-2 gamma V_m / (r R T)) (pores r ~5 nm -> ~81 %: the ISO's 80 % time-of-wetness rule comes out of this); or sea salt
//    on the surface deliquesces (NaCl at 75.3 % RH rising, stays liquid down to ~45 % falling: hysteresis), covering the share of the
//    surface its brine can wet. Below 0 C: frozen, no corrosion.
// 2. THE RATE while wet: oxygen diffuses through the water film and through the water-filled pores of the rust (Fick, in series):
//    J_O2 = C_O2 / (delta / D + L / D_eff), D_eff = D eps^1.5 (Bruggeman). Fe + 3/4 O2 + 1/2 H2O -> FeOOH, so 4/3 Fe per O2.
//    L (rust thickness) = loss x (rust volume per iron volume) / (1 - eps). As the rust thickens the rate falls: loss ~ t^0.5.
// 3. PHASES: new rust forms as lepidocrocite (gamma-FeOOH, orange), or akaganeite (beta-FeOOH) where chloride brine is the water;
//    lepidocrocite slowly turns to goethite (alpha-FeOOH, yellow-brown) and, in wet spells, is reduced to magnetite (black) at the inner side.
// 4. COLOUR: each phase's powder reflectance curve (shapes RECALLED, band positions SOURCED); Kubelka-Munk mixes the outer phases,
//    stacks the outer layer over the dark inner layer over steel (Johnson & Christy iron). Not a picked colour anywhere.
import { WLS, NW, curve, KM, nkAt, fresnelConductor } from './spectral.mjs';
import { evaporation } from './wet.mjs';
import { molarVolume } from './elements.mjs';

// ---------- constants ----------
export const RUST = {
  VFe: +molarVolume('Fe').toPrecision(3),   // m3/mol iron = 7.09e-6: elements.mjs Fe (CIAAW 55.845 g/mol / 7.874 g/cm3), kept at the 3 figures it always had (Nov 27, element table)
  Fe_per_O2: 4 / 3,             // Fe + 3/4 O2 -> FeOOH: stoichiometry
  Vphase: { lep: 21.7e-6, goe: 20.9e-6, mag: 14.9e-6, aka: 24.9e-6 },   // m3 per mol Fe: M/rho (lep 4.09, goe 4.26, mag 5.18 per 1/3 Fe3O4, aka 3.56 g/cm3): densities RECALLED
  eps: 0.15,                    // rust porosity: RECALLED range 0.10-0.20 for atmospheric rust layers, middle taken (see DONE.md: a back-of-envelope was done first)
  rPore: 5e-9,                  // m, pore radius for capillary condensation: RECALLED (atmospheric rust is mesoporous, BET pores ~2-10 nm)
  gamma: 0.072, Vm: 1.8e-5,     // water surface tension N/m, molar volume m3/mol: SOURCED (standard)
  D25: 2.1e-9,                  // m2/s, O2 in water at 25 C: RECALLED (2.0-2.4e-9 in tables)
  dewRH: 97,                    // %, a surface a little colder than air (night radiation) gets dew: THEORY threshold, GUESS value
  rainFilm: 50e-6,              // m, water left on a surface after rain drains: GUESS
  dewFilm: 10e-6,               // m, dew film: GUESS
  thinFilm: 1e-6,               // m, capillary / brine film: THEORY (pores and brine are thin)
  poresFrom: 0.5e-6,            // m, rust thickness before its pores matter: GUESS
  NaCl_DRH: 75.3, NaCl_ERH: 45, // % : deliquescence SOURCED class (Greenspan / Tang); efflorescence RECALLED (~43-48)
  brineFilmLoad: 0.3,           // g/m2 NaCl for a continuous 1 um saturated brine film (6.1 mol/kg, rho 1.2): THEORY, computed
  rainWash: 0.5,                // share of the surface salt left after an hour of rain: GUESS
  akaShare: 0.3,                // share of new rust formed in chloride brine that is akaganeite: RECALLED (marine rusts carry ~10-30 %)
  tauLepGoe: 5 * 8760,          // hours: lepidocrocite -> goethite: GUESS (rust is mostly lepidocrocite after 1 yr, goethite after decades: RECALLED)
  kRedMag: 1 / (2 * 8760),      // per WET hour: lepidocrocite reduced to magnetite at the inner side (Evans / Stratmann cycle): GUESS
};
const O2sat = T => { const tab = [[0, 14.6], [10, 11.3], [20, 9.1], [25, 8.3], [30, 7.6]]; let i = 0; while (i < tab.length - 2 && T > tab[i + 1][0]) i++;   // mg/L in fresh water at 1 atm air: RECALLED tables
  const [a, b] = [tab[i], tab[i + 1]], v = a[1] + (b[1] - a[1]) * (T - a[0]) / (b[0] - a[0]); return v / 32; };              // mol/m3
const viscosity = T => 2.414e-5 * 10 ** (247.8 / (T + 273.15 - 140));                                                      // Pa s, Vogel-type fit for water: RECALLED
const Do2 = T => RUST.D25 * ((T + 273.15) / 298.15) * (viscosity(25) / viscosity(T));                                       // Stokes-Einstein scaling
export const kelvinRH = (T, r = RUST.rPore) => 100 * Math.exp(-2 * RUST.gamma * RUST.Vm / (r * 8.314 * (T + 273.15)));

// ---------- the weather, hour by hour ----------
export const CLIMATES = {
  'dry room': { T: 20, Tann: 1, Tday: 1, RH: 35, RHday: 4, RHsd: 6, rain: 0, Sd: 0, Pd: 0, what: 'a heated room (office, house): ISO 9223 Table C.1 C1 indoor' },
  'damp field': { T: 10, Tann: 6, Tday: 4, RH: 80, RHday: 12, RHsd: 8, rain: 0.08, Sd: 3, Pd: 2, what: 'temperate countryside, open to rain (rural, low pollution): ISO C2 outdoor' },
  'sea front': { T: 10, Tann: 6, Tday: 4, RH: 80, RHday: 12, RHsd: 8, rain: 0.08, Sd: 150, Pd: 2, what: 'the same weather a few hundred metres from the sea, salt S2 (60-300 mg/m2/day): ISO C3-C5 coastal' },
};
function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
const gauss = r => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
/** hourly weather: { T, RH (%), rain (0/1), salt (g/m2 deposited this hour) } arrays. Daily RH follows an AR(1) walk around the mean (sd RHsd),
 *  the day-night swing puts the humid side before dawn; rain falls in spells (Markov, mean spell 4 h) at the climate's share of hours. ALL THEORY. */
export function climate(name, { years = 1, seed = 1 } = {}) {
  const c = typeof name === 'string' ? CLIMATES[name] : name, r = rng(seed), N = Math.round(years * 8760);
  const T = new Float32Array(N), RH = new Float32Array(N), rain = new Uint8Array(N), salt = new Float32Array(N);
  let dRH = 0, raining = false; const pStop = 1 / 4, pStart = c.rain > 0 ? c.rain * pStop / (1 - c.rain) : 0;
  for (let i = 0; i < N; i++) { const hr = i % 24, day = Math.floor(i / 24);
    if (hr === 0) dRH = 0.7 * dRH + Math.sqrt(1 - 0.49) * c.RHsd * gauss(r);
    T[i] = c.T - c.Tann * Math.cos(2 * Math.PI * day / 365) + c.Tday * Math.sin(2 * Math.PI * (hr - 9) / 24);
    raining = raining ? r() > pStop : r() < pStart; rain[i] = raining ? 1 : 0;
    RH[i] = raining ? 99 : Math.max(5, Math.min(100, c.RH + dRH - c.RHday * Math.sin(2 * Math.PI * (hr - 9) / 24)));
    salt[i] = c.Sd / 24 / 1000; }
  return { name: typeof name === 'string' ? name : 'custom', c, N, T, RH, rain, salt };
}

// ---------- the growth ----------
/** run the rust on a clean steel surface through the weather. o.wetScale multiplies wet time (a local spot: a crevice holds water longer).
 *  o.sheltered: rain neither wets nor washes. Returns totals and a series (every `every` hours). */
export function grow(h, { wetScale = 1, sheltered = false, every = 24, eps = RUST.eps } = {}) {
  const R = RUST; let x = 0, saltLoad = 0, brine = false, film = 0, wetH = 0, tow80 = 0, lep = 0, goe = 0, mag = 0, aka = 0; const series = [];
  const rustVolPerFe = () => { const n = lep + goe + mag + aka || 1; return (lep * R.Vphase.lep + goe * R.Vphase.goe + mag * R.Vphase.mag + aka * R.Vphase.aka) / n; };
  for (let i = 0; i < h.N; i++) { const T = h.T[i], RH = h.RH[i], dt = 3600;
    if (RH > 80 && T > 0) tow80++;
    saltLoad += h.salt[i]; if (h.rain[i] && !sheltered) { saltLoad *= R.rainWash; film = R.rainFilm; }
    if (RH >= R.dewRH) film = Math.max(film, R.dewFilm);
    if (film > 0 && !h.rain[i]) film = Math.max(0, film - evaporation({ T, RH: RH / 100, v: 1 }) * dt / 1000);   // kg/m2/s -> m of water
    brine = saltLoad > 0.002 && (brine ? RH >= R.NaCl_ERH : RH >= R.NaCl_DRH);
    const L = x * rustVolPerFe() / R.VFe / (1 - eps);
    const pores = L > R.poresFrom && RH >= kelvinRH(T);
    const brineCover = brine ? Math.min(1, saltLoad / R.brineFilmLoad) : 0;
    let w = film > 0 || pores ? 1 : brineCover; if (T <= 0) w = 0; w = Math.min(1, w * wetScale);
    if (w > 0) { wetH += w; const delta = film > 0 ? film : R.thinFilm, D = Do2(T), Deff = D * eps ** 1.5;
      const J = O2sat(T) / (delta / D + L / Deff);                      // mol O2 / m2 / s
      const dx = w * R.VFe * R.Fe_per_O2 * J * dt; x += dx;
      const molFe = dx / R.VFe, akaFrac = brine && !(film > 0) ? R.akaShare : brine ? R.akaShare * brineCover * 0.5 : 0;
      aka += molFe * akaFrac; lep += molFe * (1 - akaFrac);
      const red = Math.min(lep, lep * R.kRedMag * w); lep -= red; mag += red; }
    const conv = lep / R.tauLepGoe; lep -= conv; goe += conv;
    if (i % every === 0 || i === h.N - 1) series.push({ h: i + 1, lossUm: x * 1e6, rustUm: L * 1e6 });
  }
  const n = lep + goe + mag + aka || 1, L = x * rustVolPerFe() / R.VFe / (1 - eps);
  return { lossUm: x * 1e6, rustUm: L * 1e6, wetHours: wetH, tow80, phases: { lep: lep / n, goe: goe / n, mag: mag / n, aka: aka / n }, series };
}

/** ISO 9223:2012 dose-response, carbon steel, first-year loss in um/a (SOURCED: equation 1; the sign of f_St above 10 C RECALLED as minus). KEY ONLY. */
export function isoRate({ T, RH, Pd = 0, Sd = 0 }) { const f = T <= 10 ? 0.150 * (T - 10) : -0.054 * (T - 10);
  return 1.77 * Pd ** 0.52 * Math.exp(0.020 * RH + f) + 0.102 * Sd ** 0.62 * Math.exp(0.033 * RH + 0.040 * T); }
/** ISO 9223:2012 Table 2, carbon steel, um/a (SOURCED; CX upper bound 700 from the 2012 table, RECALLED) */
export const ISO_CATEGORIES = [['C1', 0, 1.3], ['C2', 1.3, 25], ['C3', 25, 50], ['C4', 50, 80], ['C5', 80, 200], ['CX', 200, 700]];
export const isoCategory = um => (ISO_CATEGORIES.find(([, a, b]) => um > a && um <= b) || ISO_CATEGORIES[0])[0];

// ---------- the phases' light ----------
// Powder diffuse reflectance (fine synthetic powders). SHAPES RECALLED from the USGS spectral library / Sherman & Waite 1985 / Scheinost 1998;
// VALUES GUESS; band minima SOURCED from Sklute et al. 2018 (PMC6101973): goethite 0.484 / 0.678 um, lepidocrocite 0.482 / 0.726, akaganeite
// 0.428 / 0.512 / 0.650 (max 0.728), magnetite featureless. Checked (never fitted) against Scheinost & Schwertmann 1999 Table 3 Munsell medians.
export const PHASES = {
  lep: { name: 'lepidocrocite (gamma-FeOOH)', R: [[380, 0.05], [430, 0.05], [482, 0.045], [500, 0.06], [530, 0.12], [560, 0.24], [590, 0.36], [623, 0.42], [660, 0.40], [700, 0.37], [730, 0.36]] },
  goe: { name: 'goethite (alpha-FeOOH)', R: [[380, 0.05], [430, 0.06], [484, 0.07], [500, 0.09], [530, 0.15], [560, 0.25], [597, 0.33], [640, 0.31], [678, 0.29], [700, 0.31], [730, 0.36]] },
  aka: { name: 'akaganeite (beta-FeOOH)', R: [[380, 0.04], [428, 0.035], [470, 0.04], [512, 0.045], [550, 0.08], [600, 0.15], [650, 0.19], [700, 0.23], [730, 0.25]] },
  mag: { name: 'magnetite (Fe3O4)', R: [[380, 0.045], [730, 0.05]] },
};
for (const p of Object.values(PHASES)) { p.curve = curve(p.R); p.ks = p.curve.map(r => KM.ks(r)); }
export const RUST_S = 0.5;   // scattering per um of rust layer: GUESS (pigment layers 0.2-0.4 /um on the shelf; rust is finer and porous)
const steelR = nkAt('iron').map(({ n, k }) => fresnelConductor(n, k, 1));
/** reflectance of a rusted spot: outer layer (lep + goe + aka by their shares) over the inner magnetite share, over steel. coverage = share of the
 *  surface rusted (spots); the rest is bare steel (its normal-incidence reflectance: a metal seen in even light). */
export function rustSpectrum(r, { coverage = 1 } = {}) {
  const { lep, goe, aka, mag } = r.phases, outer = lep + goe + aka || 1, Xo = r.rustUm * outer, Xi = r.rustUm * mag;
  return Float64Array.from(WLS, (_, i) => { const ksO = (lep * PHASES.lep.ks[i] + goe * PHASES.goe.ks[i] + aka * PHASES.aka.ks[i]) / outer;
    const inner = KM.layer(PHASES.mag.ks[i] * RUST_S, RUST_S, Xi, steelR[i]), top = KM.layer(ksO * RUST_S, RUST_S, Xo, inner);
    return coverage * top + (1 - coverage) * steelR[i]; });
}
export const STEEL_R = Float64Array.from(steelR);
