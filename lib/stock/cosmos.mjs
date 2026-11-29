

//
//   import { makeCloud, COSMOS, starOf, sampleIMF, deathYields, planet, crustOf } from '<stock>/cosmos.mjs';
//   const U = makeCloud({ seed, Mgas: 2e4, R: 15, N: 2400, box: 30 });   U.step() / U.run({ until: 120, every: 0.5, onFrame })
//   U.books() -> mass in gas + stars + remnants (+ what each element totals): the mass books (in = out, checked every frame)
//   planet({ star, mix, seed }) -> one planet: where, how hot its disk was, what condensed, its mass, core / mantle / crust, water, trees rule
//
// UNITS inside the cloud: parsec, solar mass (Msun), Myr. G = 4.4985e-3 pc^3 Msun^-1 Myr^-2 (= 4.30091e-3 pc (km/s)^2/Msun x 1.0227^2: RECALLED
// constant, the conversion worked here). 1 km/s = 1.0227 pc/Myr. 1 Msun/pc^3 = 6.77e-23 g/cm^3 = 40.5 hydrogen atoms per cm^3.
// ELEMENT NUMBERS: every Z, symbol and atomic mass is read from elements.mjs (never typed here). The lock list stays in force: this file shows
// no steps for anything; labels a player sees go through isLocked() (elements.mjs) in the caller.
//
// LABELS (each number below says one): SOURCED = read today (Nov 27 2026) on a public page, named. RECALLED = a standard value from memory, not
// re-read. THEORY = a method/law (SPH, Newton). GUESS = a pick to make the toy run, with the reason.
//   S1 Wikipedia "Abundance of the chemical elements": ten most common elements in the Milky Way by mass (Croswell 1996): H 73.97 %, He 24.02,
//      O 1.04, C 0.46, Ne 0.134, Fe 0.109, N 0.096, Si 0.065, Mg 0.058, S 0.044. Earth bulk (Morgan & Anders 1980): Fe 32.1, O 30.1, Si 15.1,
//      Mg 13.9, S 2.9, Ni 1.8, Ca 1.5, Al 1.4 (the check for the planet).
//   S2 Wikipedia "Big Bang nucleosynthesis": helium-4 "about 25%" by mass, ~75 % hydrogen; lithium-7 about 1 nucleus in 1e9.
//   S3 Wikipedia "Initial mass function": Kroupa, alpha 2.3 for 0.5-150 Msun, 1.3 for 0.08-0.5, 0.3 below 0.08. Salpeter 2.35.
//   S4 Wikipedia "Mass-luminosity relation": L = 0.23 M^2.3 (M < 0.43), M^4 (0.43-2), 1.4 M^3.5 (2-55), 32000 M (> 55).
//   S5 Wikipedia "Main sequence": lifetime ~ 1e10 yr (M/Msun)^-2.5; the sample table of mass vs surface temperature (O2 100 Msun 50000 K ...
//      M8 0.08 Msun 2650 K).
//   S6 Wikipedia "Type Ia supernova": energy ~1e44 J. (Its nickel mass is not on the page: RECALLED below.)
export { element } from './elements.mjs';
import { element, molarMass } from './elements.mjs';

export const G = 4.4985e-3;                       // pc^3 / Msun / Myr^2 (RECALLED constant, converted)
export const KMS = 1.0227;                         // pc/Myr per km/s
export const RHO_TO_NH = 40.5;                     // H atoms per cm^3 in 1 Msun/pc^3 (derived from Msun, pc, m_H: RECALLED constants)

// ---------------------------------------------------------------- the elements the box tracks (Z, mass from elements.mjs)
export const TRACK = ['H', 'He', 'C', 'N', 'O', 'Ne', 'Na', 'Mg', 'Al', 'Si', 'P', 'S', 'Cl', 'Ar', 'K', 'Ca', 'Ti', 'Cr', 'Mn', 'Fe', 'Co', 'Ni',
  'Cu', 'Zn', 'Sr', 'Ba', 'Eu', 'Pt', 'Au', 'Pb', 'Th', 'U'];
export const NE = TRACK.length;
export const IDX = Object.fromEntries(TRACK.map((s, i) => [s, i]));
export const ATOM = TRACK.map(s => { const e = element(s); return { Z: e.Z, symbol: e.symbol, name: e.name, A: e.weight.use }; });
// (Th and U have standard atomic weights in CIAAW 2024; every tracked element does: checked at load.)
for (const a of ATOM) if (!(a.A > 0)) throw new Error('cosmos: no atomic weight for ' + a.symbol);

// ---------------------------------------------------------------- the Sun's mix (the yardstick the yields are scaled to)
// top ten: S1 (SOURCED). The rest: RECALLED from the Asplund 2009 / Lodders 2003 solar tables (log eps -> mass fraction, done in my head: about).
export const SUN = { H: 0.7397, He: 0.2402, O: 0.0104, C: 0.0046, Ne: 0.00134, Fe: 0.00109, N: 0.00096, Si: 0.00065, Mg: 0.00058, S: 0.00044,
  Na: 3.3e-5, Al: 5.6e-5, P: 6.5e-6, Cl: 4e-6, Ar: 7.5e-5, K: 3.5e-6, Ca: 6.4e-5, Ti: 3.1e-6, Cr: 1.7e-5, Mn: 1.1e-5, Co: 3.6e-6, Ni: 7.0e-5,
  Cu: 7e-7, Zn: 1.7e-6, Sr: 4.8e-8, Ba: 1.5e-8, Eu: 3.7e-10, Pt: 6e-9, Au: 1.2e-9, Pb: 1.7e-8, Th: 2e-10, U: 5e-11 };
export const SUN_SOURCED = ['H', 'He', 'O', 'C', 'Ne', 'Fe', 'N', 'Si', 'Mg', 'S'];
export const Z_SUN = 1 - SUN.H - SUN.He;           // 0.0201 from S1's own H and He (Asplund's newer Sun is 0.0134: S1's older number is kept, said)
// the first gas: S2 (75 % H, 25 % He by mass), lithium dropped (1 in 1e9 nuclei: below anything the box tracks)
export const PRIMORDIAL = { H: 0.75, He: 0.25 };

// ---------------------------------------------------------------- who makes what: three channels (RECALLED, coarse shares of each element's
// solar amount: core-collapse supernovas of massive stars 'cc', white-dwarf (Ia) supernovas 'ia', winds of dying 1-8 Msun stars 'agb').
// The heavy r-process elements (Eu, Pt, Au, Th, U) are given to a rare kind of core collapse ('r', 1 in 10: GUESS: in the real sky most of them
// come from neutron-star mergers, which the box has no binaries for: a coarse labelled share, said in DONE.md).
export const SHARE = {
  C: [0.5, 0, 0.5], N: [0.2, 0, 0.8], O: [1, 0, 0], Ne: [1, 0, 0], Na: [0.95, 0, 0.05], Mg: [1, 0, 0], Al: [1, 0, 0], Si: [0.85, 0.15, 0], P: [1, 0, 0],
  S: [0.8, 0.2, 0], Cl: [1, 0, 0], Ar: [0.8, 0.2, 0], K: [1, 0, 0], Ca: [0.75, 0.25, 0], Ti: [0.8, 0.2, 0], Cr: [0.5, 0.5, 0], Mn: [0.25, 0.75, 0],
  Fe: [0.4, 0.6, 0], Co: [0.6, 0.4, 0], Ni: [0.5, 0.5, 0], Cu: [0.9, 0, 0.1], Zn: [0.9, 0.1, 0], Sr: [0.2, 0, 0.8], Ba: [0.15, 0, 0.85], Pb: [0.1, 0, 0.9],
  Eu: [1, 0, 0], Pt: [1, 0, 0], Au: [1, 0, 0], Th: [1, 0, 0], U: [1, 0, 0] };
export const R_PROCESS = ['Eu', 'Pt', 'Au', 'Th', 'U'];
export const HYDROSTATIC = ['C', 'N', 'O', 'Ne', 'Na', 'Mg', 'Al'];   // made in the star's shells before it dies: more in bigger stars (RECALLED trend)
export const R_EVERY = 10;                          // 1 core collapse in 10 carries the r-process share (x10): GUESS
export const DY_DZ = 1.8;                           // helium made per unit of metals made (dY/dZ ~ 1.5-2: RECALLED)
export const Y_Z = Z_SUN;                           // metals made per Msun of stars formed, IMF-averaged (net yield ~ Z_sun: RECALLED order 0.01-0.03)
export const SN_MASS = [8, 40];                     // stars 8-40 Msun explode; above 40 collapse quietly to a black hole (RECALLED coarse, Heger 2003)
export const IA = { kg: 1.4, perMsun: 1.3e-3, tmin: 40, tmax: 13700 };   // Ia: a 1.4 Msun white dwarf, 1.3e-3 per Msun formed over a Hubble
// time, delays spread as 1/t from 40 Myr (RECALLED: Maoz & Mannucci 2012 order; the nickel each makes, ~0.6 Msun, is RECALLED and comes out of
// the shares below on its own: checked in the test)
// R4: EARLY FEEDBACK, before any star explodes (on with makeCloud({ early: true })). Young massive stars push their birth gas for their first
// EARLY.ageMax Myr with two things on top of the lit bubbles:
//   winds:     momentum rate = L/c for O stars (M >= 15 Msun): their winds carry about the same momentum as their light (RECALLED, Kudritzki & Puls
//              2000 wind-momentum-luminosity relation; Starburst99 (Leitherer et al. 1999) gives the same order for a young cluster, ~1e33 g cm s^-2
//              per 1e6 Msun... order RECALLED, not re-read). Wind energy 1/2 pdot v_inf, v_inf ~2000 km/s (RECALLED); the bubble loses most of it to
//              mixing and cooling (RECALLED, Lancaster et al. 2021), so only the momentum is applied and the energy is counted as radiated.
//   radiation: momentum rate = f_abs (1 + tau_IR) L/c (Krumholz & Matzner 2009 form, RECALLED). f_abs: the share of the light the gas absorbs:
//              dust takes all UV when there are metals, metal-free gas only the ionizing part (~0.3 of an O star's light, RECALLED order):
//              f_abs = min(1, 0.3 + Z / Z_sun) (shape GUESS). tau_IR = kappa_IR Sigma, kappa_IR = 5 cm^2/g x Z / Z_sun (RECALLED dust opacity
//              order), Sigma the gas column round the cluster; the trapping boost counts ONLY where tau_IR > 1 (thick enough to trap the
//              re-emitted infrared), else 1.
// Every bit is momentum given radially outward to the gas round the cluster (the lit-bubble radius, at least 2 pc), books in U.earlyBooks.
export const EARLY = { ageMax: 4, windMmin: 15, vinf: 2000 * KMS, kappaIR: 5, fion: 0.3, rmin: 2,
  LSUN_C: 3.828e26 / 2.998e8 / (1.989e30 * 977.8 / 3.156e13) };   // Lsun / c in Msun pc / Myr^2 (= 0.0207; constants RECALLED)
/** early-feedback momentum rate of one star (Msun pc / Myr^2): { wind, rad, windE (J/Myr) } for gas metal fraction Z and column Sigma (Msun/pc^2) */
// winds are driven by metal lines, so they weaken with the STAR's own metals: pdot ~ Z^0.8 (Mdot ~ Z^0.69 and v_inf ~ Z^0.13: RECALLED, Vink et al.
// 2001 / Leitherer 1992); a star born from the first gas (no metals) has no line-driven wind at all (said: the first burst is the hardest to calm)
export function earlyRate(M, Z, Sigma, Zstar = Z) { const L = lum(M), pc = L * EARLY.LSUN_C, wind = M >= EARLY.windMmin ? pc * Math.pow(Math.max(0, Zstar) / Z_SUN, 0.8) : 0;
  const fabs = Math.min(1, EARLY.fion + Z / Z_SUN), tau = EARLY.kappaIR * (Z / Z_SUN) * Sigma * 2.089e-4;   // Msun/pc^2 -> g/cm^2: x 2.089e-4
  const rad = fabs * (1 + (tau > 1 ? tau : 0)) * pc;
  return { wind, rad, tau, windE: 0.5 * wind * EARLY.vinf * 1.989e30 * 9.56e5 }; }
export const SN_P = 2.8e5 * KMS;                    // terminal momentum per supernova, Msun pc/Myr (2.8e5 Msun km/s: RECALLED, Kim & Ostriker 2015)
export const SN_E = 1e44;                           // J (S6, a Ia's; core collapse the same order: RECALLED)
export const KICK_CAP = 50;                         // pc/Myr (~49 km/s): the most one blast may push a gas particle (R2: GAME RULE for the time step; real
// shells at the end of their push move ~10-100 km/s: RECALLED). R2: the push is spread over as much gas as it takes to stay under this, so it is
// no longer thrown away; only a blast with too little gas within PUSH_RMAX loses any (counted).
export const PUSH_RMAX = 60;                        // pc: how far one blast's push may reach looking for gas (GUESS: the whole box; a blast that has blown its own cloud away still finds the gas)
export const CI = 10 * KMS;                         // sound speed of 1e4 K ionized gas, ~10 km/s (RECALLED)

// ---------------------------------------------------------------- random numbers
export function rng(seed) { let s = (seed >>> 0) || 1; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const gauss = r => { const u = Math.max(1e-12, r()), v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(6.283185307 * v); };

// ---------------------------------------------------------------- stars
/** Kroupa IMF (S3), 0.08-150 Msun (below 0.08 = brown dwarfs: not stars, left out). Draw one mass. */
const IMF_SEG = (() => { const seg = [[0.08, 0.5, 1.3], [0.5, 150, 2.3]]; let k = 1; const out = [];
  for (const [a, b, al] of seg) { if (out.length) k = out[out.length - 1].k * Math.pow(a, -out[out.length - 1].al) / Math.pow(a, -al);
    const w = k * (Math.pow(b, 1 - al) - Math.pow(a, 1 - al)) / (1 - al); out.push({ a, b, al, k, w }); }
  const W = out.reduce((s, o) => s + o.w, 0); out.forEach(o => o.p = o.w / W); return out; })();
export function sampleIMF(r) { let u = r(), s = IMF_SEG[0]; for (const o of IMF_SEG) { if (u < o.p) { s = o; break; } u -= o.p; s = o; }
  const v = r(), e = 1 - s.al; return Math.pow(Math.pow(s.a, e) + v * (Math.pow(s.b, e) - Math.pow(s.a, e)), 1 / e); }
/** number of stars of mass in [a,b] per Msun formed, and mean of f(M) over them (numerical, from the same IMF) */
export function imfStats(a, b, f = () => 1) { let N = 0, Mt = 0, F = 0; for (let lm = Math.log(0.08); lm < Math.log(150); lm += 0.002) { const m = Math.exp(lm);
    const s = IMF_SEG.find(o => m >= o.a && m < o.b) || IMF_SEG[1], dn = s.k * Math.pow(m, -s.al) * m * 0.002; Mt += dn * m; if (m >= a && m < b) { N += dn; F += dn * f(m); } }
  return { perMsun: N / Mt, mean: F / Math.max(1e-30, N) }; }
/** luminosity (Lsun) from mass (S4) */
export function lum(M) { return M < 0.43 ? 0.23 * Math.pow(M, 2.3) : M < 2 ? Math.pow(M, 4) : M < 55 ? 1.4 * Math.pow(M, 3.5) : 32000 * M; }
/** main-sequence life in Myr (S5: 1e10 yr M^-2.5); floor 3 Myr (RECALLED: the biggest stars still live ~3 Myr, the formula undershoots them) */
export function life(M) { return Math.max(3, 1e4 * Math.pow(M, -2.5)); }
// S5's sample table, mass -> surface temperature (K), log-log between rows
const TEFF = [[0.08, 2650], [0.15, 3120], [0.6, 3800], [0.69, 4410], [0.78, 5240], [0.93, 5610], [1.0, 5780], [1.1, 5920], [1.3, 6540], [1.7, 7240],
  [2.1, 8620], [3.2, 10800], [6.5, 16400], [18, 30000], [35, 38000], [100, 50000]];
export function teff(M) { if (M <= TEFF[0][0]) return TEFF[0][1]; for (let i = 1; i < TEFF.length; i++) if (M <= TEFF[i][0]) { const [m0, t0] = TEFF[i - 1], [m1, t1] = TEFF[i];
    const k = Math.log(M / m0) / Math.log(m1 / m0); return t0 * Math.pow(t1 / t0, k); } return TEFF[TEFF.length - 1][1]; }
/** what is left when it dies: white dwarf (initial-final mass 0.109 M + 0.394, RECALLED Kalirai 2008), neutron star 1.4, black hole (> 40: 0.5 M, GUESS) */
export function remnant(M) { return M < 8 ? Math.min(M, 0.109 * M + 0.394) : M <= SN_MASS[1] ? 1.4 : 0.5 * M; }
export function starOf(M, born) { return { M, born, dies: born + life(M), L: lum(M), T: teff(M), fate: M < 8 ? 'white dwarf' : M <= SN_MASS[1] ? 'supernova' : 'black hole' }; }
/** ionizing photons per second of a hot star (log Q = 48 + 3.2 log(M/20), stars over 12 Msun; GUESS fit through recalled points ~1e48 at 20, ~1e49 at 40) */
export const ionizing = M => M < 12 ? 0 : Math.pow(10, 48 + 3.2 * Math.log10(M / 20));

// ---------------------------------------------------------------- the yields per event (scaled so a whole IMF of stars makes the Sun's PATTERN
// at net yield Y_Z: the pattern is the Sun's; the AMOUNT any patch gets is what really blew up near it)
const wHydro = M => Math.pow(Math.max(0, M - 7), 1.5);           // bigger stars make more O / Ne / Mg (shape GUESS, trend RECALLED)
const CC = imfStats(SN_MASS[0], SN_MASS[1], wHydro), CC_N = CC.perMsun;
const AGB = imfStats(1, 8, M => M), AGB_N = AGB.perMsun;
export const PER_MSUN = { cc: CC_N, agb: AGB_N, ia: IA.perMsun };
/** new element mass (Msun) one event makes, by element index. kind 'cc' | 'agb' | 'ia'; M = the star's mass; r = carries the r-process share */
export function newYield(kind, M = 0, r = false) { const y = new Float64Array(NE), c = kind === 'cc' ? 0 : kind === 'ia' ? 1 : 2;
  const n = kind === 'cc' ? CC_N : kind === 'ia' ? IA.perMsun : AGB_N;
  let Z = 0; for (const s of TRACK) { if (s === 'H' || s === 'He') continue; const sh = SHARE[s][c]; if (!sh) continue;
    let w = 1; if (kind === 'cc') { if (R_PROCESS.includes(s)) w = r ? R_EVERY : 0; else if (HYDROSTATIC.includes(s)) w = wHydro(M) / CC.mean; }
    if (kind === 'agb') w = M / AGB.mean;
    const v = sh * (SUN[s] / Z_SUN) * Y_Z / n * w; y[IDX[s]] = v; Z += v; }
  if (kind !== 'ia') y[IDX.He] = DY_DZ * Z; return y; }
/** what a dying star (or a white dwarf going Ia) gives back: element masses (Msun). birth = its birth mass fractions (Float64Array, sum 1).
 *  Mass books: ejecta = M - remnant exactly; the new elements are made OUT OF the ejecta's hydrogen (then helium if the hydrogen runs out). */
export function deathYields(kind, M, birth, r = false) {
  // a Ia: what the blast makes (newYield, ~0.5 Fe) and the rest of the 1.4 Msun dwarf thrown out unburnt, half carbon half oxygen (unburnt C/O is
  // seen in Ia spectra: RECALLED; how much is left here is simply what the yields don't use: GUESS)
  if (kind === 'ia') { const y = newYield('ia'), s = y.reduce((a, b) => a + b, 0), rest = Math.max(0, IA.kg - s); y[IDX.C] += rest / 2; y[IDX.O] += rest / 2; return { ej: y, rem: 0, made: s }; }
  const rem = remnant(M), Mej = M - rem, ej = new Float64Array(NE); for (let i = 0; i < NE; i++) ej[i] = birth[i] * Mej;
  if (kind === 'bh') return { ej, rem, made: 0 };
  const y = newYield(kind, M, r); let made = 0; for (let i = 2; i < NE; i++) { ej[i] += y[i]; made += y[i]; }
  ej[IDX.He] += y[IDX.He]; let take = made + y[IDX.He];
  const fromH = Math.min(take, ej[IDX.H] * 0.98); ej[IDX.H] -= fromH; take -= fromH; if (take > 0) { ej[IDX.He] -= take; }
  return { ej, rem, made }; }

// ---------------------------------------------------------------- the cloud (SPH gas + direct-sum gravity)
// THEORY: smoothed particle hydrodynamics (Lucy 1977, Gingold & Monaghan 1977; cubic spline kernel and Monaghan's artificial viscosity
// alpha 1, beta 2: RECALLED), ideal gas gamma 5/3, Newton's gravity summed over every pair (Plummer softening 0.4 pc). Cooling: the gas
// temperature relaxes to a 10 K floor (molecular cloud: RECALLED) on a cooling time t = 0.1 Myr x (1 cm^-3 / n), 2 kyr .. 10 Myr (GUESS
// order: radiative cooling at 1e4 K is ~1e5 yr at n ~ 1). Hot stars keep the gas around them at 1e4 K out to their Stromgren radius
// R = (3 Q / (4 pi n^2 alpha_B))^(1/3), alpha_B 2.6e-13 cm^3/s (RECALLED). Star birth: a gas particle colder than 100 K, denser than
// RHO_SF, flowing inward, whose Jeans mass is below the mass of its own neighbours (the cloud can't hold it up) gives EFF of the mass around it
// to a new star cluster, filled star by star from the IMF.
export const SPH = { gamma: 5 / 3, ngb: 32, soft: 0.4, hmin: 0.2, hmax: 4, Tfloor: 10, alpha: 1, beta: 2, courant: 0.25, dtmax: 0.1, dtmin: 1e-4, Tceil: 1e8 };
export const SF = { rhoSF: 500, Tmax: 100, eff: 0.3, quiet: 0.5, effFF: 0.01, dense: 0.046, grpMax: 64 };   // rhoSF Msun/pc^3 (~ 800 H/cm^3; GUESS for an 8 Msun-particle cloud), eff GUESS
// R2: rhoSF 500 Msun/pc^3 ~ 1e4 H2 molecules per cm^3, the DENSE gas (RECALLED: Lada, Lombardi & Alves 2010, stars form in gas above A_K ~0.8,
// n ~ 1e4); dense: that gas turns to stars at 4.6e-8 per year = 0.046 per Myr of its mass (RECALLED, same paper), whatever its exact density
// (R1: any gas over 20 Msun/pc^3, at a rate tied to its own free-fall time, which ran away in the SPH's unresolved knots).
// (core-to-star efficiency ~ 0.3: RECALLED), quiet: Myr a particle waits before it can feed another birth (GUESS). effFF: a clump that
// qualifies turns to stars at 1 % of its mass per free-fall time (R2: RECALLED, Krumholz & Tan 2007 / Krumholz & McKee 2005, ~1 % per free-fall
// time across densities; R1 used 0.1 AND counted it per birth instead of per unit mass, which made it ~100 % per free-fall time: the R1 bug). Tceil: a numerical ceiling on gas temperature (1e8 K; real blast bubbles reach ~1e7: RECALLED); every hit is counted.
// R2: THE TWO-PHASE FLOOR. Gas cools to the temperature starlight and cosmic rays hold it at, which depends on its density: thin gas (n < 1 H/cm^3)
// stays WARM, ~8000 K; dense shielded gas (n > 100) goes cold, ~10 K (RECALLED: Wolfire et al. 1995 two-phase interstellar gas, molecular clouds
// ~10 K); log-log between (GUESS shape). R1 cooled ALL gas to 10 K, so the gas a blast spread out cooled straight back and fell in again.
export const floorT = n => n <= 1 ? 8000 : n >= 100 ? SPH.Tfloor : Math.pow(10, Math.log10(8000) * (1 - Math.log10(n) / 2) + Math.log10(SPH.Tfloor) * (Math.log10(n) / 2));
const UNIT_U = 9.56e5;                               // (pc/Myr)^2 in (m/s)^2
const KB_MH = 8254;                                  // k / m_H, J/(kg K) (RECALLED constant)
export const muOf = T => T < 3000 ? 2.33 : T > 1e4 ? 0.6 : 2.33 + (0.6 - 2.33) * (T - 3000) / 7000;   // molecular -> ionized (RECALLED values, linear between: GUESS)
export function tempOf(u) { let T = u * UNIT_U * (2 / 3) * 2.33 / KB_MH; for (let k = 0; k < 3; k++) T = u * UNIT_U * (2 / 3) * muOf(T) / KB_MH; return T; }
export const uOf = T => T * KB_MH / ((2 / 3) * muOf(T) * UNIT_U);
const W3 = (r, h) => { const q = r / h, s = 1 / (Math.PI * h * h * h); return q < 1 ? s * (1 - 1.5 * q * q + 0.75 * q * q * q) : q < 2 ? s * 0.25 * (2 - q) ** 3 : 0; };
const dW3 = (r, h) => { const q = r / h, s = 1 / (Math.PI * h * h * h * h); return q < 1 ? s * (-3 * q + 2.25 * q * q) : q < 2 ? -s * 0.75 * (2 - q) ** 2 : 0; };

// R2 option open: true: the box's walls let gas OUT (a real cloud sits in a galaxy: gas a blast throws past the walls joins the galaxy's thin gas
// and does not come back within the run: GAME RULE, the reason real clouds stop forming stars; RECALLED: clouds are dispersed within ~10-30 Myr).
// Every atom that leaves is counted in U.outflow (mass and element by element), so the books still close.
// R3 option galaxy: { M, mix, tau, vin } (implies open): THE GALAXY RESERVOIR. U.outflow IS the reservoir: everything that leaves the box goes in
// (gas, and ejecta that find no gas), well mixed (GAME RULE), and it starts holding the galaxy's own older gas, already enriched by earlier
// generations. It gives gas back as INFALL at M_reservoir / tau per Myr: particles of the box's own particle mass, carrying the reservoir's mean mix,
// arriving through a random wall point at vin inward, warm (8000 K, the thin-gas floor). Every atom in or out is counted: books = gas + stars +
// remnants + reservoir, constant.
export const GALAXY = { M: 2e4, tau: 100, rho0: 0.1, H: 400, Hin: 150, sigma: 10 * KMS, spare: 800,
  // H: the gas layer's height, 400 pc (the warm neutral gas's scale height near the Sun: RECALLED, Dickey & Lockman 1990): gas leaves the box for
  // the reservoir only if it is moving out fast enough to climb above it (~30 km/s here). Hin: returning fountain gas has radiated its energy away
  // on the way and falls in from ~150 pc (GUESS), reaching the box at w sqrt(Hin^2 - B^2) ~11 km/s (energy, THEORY), so it stays and settles.
  // spare: extra empty particle slots for gas that comes in (infall can only fill empty slots; 800 GUESS, set by what the Mac can run)
  note: 'M: the box\'s share of the galaxy\'s gas, as much as the cloud itself (GAME RULE); mix: the Sun\'s (S1 top ten SOURCED, the rest RECALLED): disk gas near the Sun has about the Sun\'s metals (RECALLED); tau 100 Myr: gas thrown out of a star-forming disk falls back in ~1e8 yr (galactic fountain, RECALLED order, Bregman 1980); vin: the speed of gas falling from the layer height H (THEORY)' };
export const galaxyMix = () => { const f = new Float64Array(NE); let t = 0; for (const s of TRACK) { f[IDX[s]] = SUN[s] || 0; t += f[IDX[s]]; } for (let e = 0; e < NE; e++) f[e] /= t; return f; };
export function makeCloud({ seed = 1, Mgas = 2e4, R = 15, N = 2400, box = 30, virial = 0.5, mix = PRIMORDIAL, open = false, galaxy = null, early = false } = {}) {
  if (galaxy) open = true; const N0 = N; if (galaxy) N += galaxy.spare ?? GALAXY.spare;   // R3d: spare slots for infall (start empty)
  const r = rng(seed * 2654435761 + 7), m0 = Mgas / N0;
  const U = { seed, t: 0, box, N, m0, steps: 0, x: new Float64Array(3 * N), v: new Float64Array(3 * N), a: new Float64Array(3 * N), m: new Float64Array(N),
    u: new Float64Array(N), du: new Float64Array(N), h: new Float64Array(N).fill(1), rho: new Float64Array(N), nn: new Int32Array(N), quietTo: new Float64Array(N),
    el: new Float64Array(N * NE), hot: new Uint8Array(N), alive: new Uint8Array(N).fill(1),
    open, galaxy, outflow: { M: 0, el: new Float64Array(NE), particles: 0, startM: 0, inM: 0, inParticles: 0, outM: 0, acc: 0 }, walls: [], clusters: [], stars: [], events: [], books0: null, kickLost: 0, ceilHits: 0, _uc: uOf(SPH.Tceil), ionized: new Float64Array(N) };
  const f0 = new Float64Array(NE); for (const [s, v] of Object.entries(mix)) f0[IDX[s]] = v;
  for (let i = 0; i < N0; i++) { let p; do { p = [2 * r() - 1, 2 * r() - 1, 2 * r() - 1]; } while (p[0] ** 2 + p[1] ** 2 + p[2] ** 2 > 1);
    for (let k = 0; k < 3; k++) U.x[3 * i + k] = p[k] * R; U.m[i] = m0; U.u[i] = uOf(SPH.Tfloor); for (let e = 0; e < NE; e++) U.el[i * NE + e] = f0[e] * m0; }
  // turbulence: 24 random Fourier modes, amplitude ~ k^-2 in power (Larson-like: RECALLED shape), divergence-free (cross product), scaled to virial
  const modes = []; for (let j = 0; j < 24; j++) { const k = (1 + 3 * r()) * Math.PI / R, d = [gauss(r), gauss(r), gauss(r)], n = Math.hypot(...d), a = [gauss(r), gauss(r), gauss(r)];
    const kv = d.map(c => c / n * k), amp = Math.pow(k * R / Math.PI, -2), ph = 6.283 * r(); modes.push({ kv, a: [kv[1] * a[2] - kv[2] * a[1], kv[2] * a[0] - kv[0] * a[2], kv[0] * a[1] - kv[1] * a[0]].map(c => c * amp / k), ph }); }
  let ke = 0; for (let i = 0; i < N0; i++) { for (const md of modes) { const s = Math.sin(md.kv[0] * U.x[3 * i] + md.kv[1] * U.x[3 * i + 1] + md.kv[2] * U.x[3 * i + 2] + md.ph);
      for (let k = 0; k < 3; k++) U.v[3 * i + k] += md.a[k] * s; } ke += 0.5 * m0 * (U.v[3 * i] ** 2 + U.v[3 * i + 1] ** 2 + U.v[3 * i + 2] ** 2); }
  const W = 0.6 * G * Mgas * Mgas / R, sc = Math.sqrt(virial * W / 2 / ke); for (let i = 0; i < 3 * N0; i++) U.v[i] *= sc;   // 2 KE / |W| = virial
  for (let i = N0; i < N; i++) U.alive[i] = 0;   // the spare slots wait empty for infall
  if (galaxy) { const g0 = { ...GALAXY, ...galaxy }, w = Math.sqrt(4 * Math.PI * G * g0.rho0); g0.vin = galaxy.vin ?? w * Math.sqrt(Math.max(0, g0.Hin * g0.Hin - box * box)); U._vEsc = w * Math.sqrt(Math.max(0, g0.H * g0.H - box * box)); const g = g0, gm = g.mix ? Float64Array.from(g.mix) : galaxyMix(); U.galaxy = g; U.outflow.M = g.M; U.outflow.startM = g.M; for (let e = 0; e < NE; e++) U.outflow.el[e] = gm[e] * g.M; }
  U.early = early; U.earlyBooks = { pIn: 0, pGiven: 0, pLost: 0, wind: 0, rad: 0, trappedSteps: 0, windE: 0 };
  U.rand = r; Object.assign(U, cloudMethods); U.books0 = U.books(); U.density(); return U;
}

const cloudMethods = {
  books() { const tot = new Float64Array(NE); let gas = 0, star = 0, rem = 0;
    for (let i = 0; i < this.N; i++) { if (!this.alive[i]) continue; gas += this.m[i]; for (let e = 0; e < NE; e++) tot[e] += this.el[i * NE + e]; }
    for (const c of this.clusters) { for (const s of c.stars) if (!s.dead) { star += s.M; for (let e = 0; e < NE; e++) tot[e] += c.mix[e] * s.M; } rem += c.rem; for (let e = 0; e < NE; e++) tot[e] += c.remEl[e]; }
    const out = this.outflow.M; for (let e = 0; e < NE; e++) tot[e] += this.outflow.el[e];
    return { gas, star, rem, out, total: gas + star + rem + out, el: tot }; },
  grid() { const cs = 2, nb = Math.ceil(2 * this.box / cs) + 1, head = new Int32Array(nb ** 3).fill(-1), next = new Int32Array(this.N).fill(-1);
    const c = v => Math.max(0, Math.min(nb - 1, Math.floor((v + this.box) / cs)));
    for (let i = 0; i < this.N; i++) { if (!this.alive[i]) continue; const k = (c(this.x[3 * i]) * nb + c(this.x[3 * i + 1])) * nb + c(this.x[3 * i + 2]); next[i] = head[k]; head[k] = i; }
    this._g = { cs, nb, head, next, c }; },
  /** call fn(j, dx, dy, dz, r2) for every live gas particle within rad of point p (j may be the particle itself) */
  around(px, py, pz, rad, fn) { const { cs, nb, head, next, c } = this._g, n = Math.ceil(rad / cs), ix = c(px), iy = c(py), iz = c(pz), r2m = rad * rad;
    for (let a = Math.max(0, ix - n); a <= Math.min(nb - 1, ix + n); a++) for (let b = Math.max(0, iy - n); b <= Math.min(nb - 1, iy + n); b++) for (let d = Math.max(0, iz - n); d <= Math.min(nb - 1, iz + n); d++)
      for (let j = head[(a * nb + b) * nb + d]; j >= 0; j = next[j]) { if (!this.alive[j]) continue; const dx = px - this.x[3 * j], dy = py - this.x[3 * j + 1], dz = pz - this.x[3 * j + 2], r2 = dx * dx + dy * dy + dz * dz; if (r2 < r2m) fn(j, dx, dy, dz, r2); } },
  density() { this.grid(); for (let it = 0; it < 2; it++) for (let i = 0; i < this.N; i++) { if (!this.alive[i]) continue; const hi = this.h[i]; let rho = 0, nn = 0;
      this.around(this.x[3 * i], this.x[3 * i + 1], this.x[3 * i + 2], 2 * hi, (j, dx, dy, dz, r2) => { rho += this.m[j] * W3(Math.sqrt(r2), hi); nn++; });
      this.rho[i] = Math.max(rho, 1e-6); this.nn[i] = nn; this.h[i] = Math.max(SPH.hmin, Math.min(SPH.hmax, hi * Math.pow(SPH.ngb / Math.max(1, nn), 0.5 / 3) )); } },
  forces() { const N = this.N, x = this.x, a = this.a; a.fill(0); this.du.fill(0); const g = SPH.gamma;
    for (let i = 0; i < N; i++) { if (!this.alive[i]) continue; const Pi = (g - 1) * this.rho[i] * this.u[i], ci = Math.sqrt(g * (g - 1) * this.u[i]), hi = this.h[i];
      this.around(x[3 * i], x[3 * i + 1], x[3 * i + 2], 2 * hi, (j, dx, dy, dz, r2) => { if (j === i || r2 === 0) return; const rr = Math.sqrt(r2), hb = 0.5 * (hi + this.h[j]);
        const Pj = (g - 1) * this.rho[j] * this.u[j], cj = Math.sqrt(g * (g - 1) * this.u[j]);
        const dvx = this.v[3 * i] - this.v[3 * j], dvy = this.v[3 * i + 1] - this.v[3 * j + 1], dvz = this.v[3 * i + 2] - this.v[3 * j + 2], vr = dvx * dx + dvy * dy + dvz * dz;
        let Pv = 0; if (vr < 0) { const mu = hb * vr / (r2 + 0.01 * hb * hb), rb = 0.5 * (this.rho[i] + this.rho[j]); Pv = (-SPH.alpha * 0.5 * (ci + cj) * mu + SPH.beta * mu * mu) / rb; }
        const dw = dW3(rr, hb) / rr, f = this.m[j] * (Pi / this.rho[i] ** 2 + Pj / this.rho[j] ** 2 + Pv) * dw;
        a[3 * i] -= f * dx; a[3 * i + 1] -= f * dy; a[3 * i + 2] -= f * dz; this.du[i] += this.m[j] * (Pi / this.rho[i] ** 2 + 0.5 * Pv) * vr * dw; }); }
    // gravity: every gas particle and every cluster on every other (direct sum)
    const B = []; for (let i = 0; i < N; i++) if (this.alive[i]) B.push([x[3 * i], x[3 * i + 1], x[3 * i + 2], this.m[i], i, null]);
    for (const c of this.clusters) if (c.mass > 0) B.push([c.x[0], c.x[1], c.x[2], c.mass, -1, c]);
    const n = B.length, ax = new Float64Array(n), ay = new Float64Array(n), az = new Float64Array(n), e2 = SPH.soft * SPH.soft;
    for (let p = 0; p < n; p++) { const bp = B[p]; for (let q = p + 1; q < n; q++) { const bq = B[q], dx = bq[0] - bp[0], dy = bq[1] - bp[1], dz = bq[2] - bp[2], d2 = dx * dx + dy * dy + dz * dz + e2, inv = G / (d2 * Math.sqrt(d2));
        ax[p] += bq[3] * inv * dx; ay[p] += bq[3] * inv * dy; az[p] += bq[3] * inv * dz; ax[q] -= bp[3] * inv * dx; ay[q] -= bp[3] * inv * dy; az[q] -= bp[3] * inv * dz; } }
    // R3b: THE GALAXY'S DISK PULLS DOWN. Inside a galaxy, everything near the midplane (z = 0) is pulled back toward it by the disk's own mass:
    // a_z = -4 pi G rho0 z, rho0 = 0.1 Msun/pc^3 of stars + gas + dark matter at the midplane near the Sun (the Oort limit, RECALLED). It makes
    // returning fountain gas SETTLE into a sheet instead of streaming through the box (R3a: it streamed through and never formed a star).
    const kz = this.galaxy ? 4 * Math.PI * G * (this.galaxy.rho0 ?? 0.1) : 0;
    for (let p = 0; p < n; p++) { const b = B[p], gz = -kz * b[2]; if (b[5]) b[5].a = [ax[p], ay[p], az[p] + gz]; else { a[3 * b[4]] += ax[p]; a[3 * b[4] + 1] += ay[p]; a[3 * b[4] + 2] += az[p] + gz; } } },
  timestep() { let dt = SPH.dtmax; const g = SPH.gamma;
    for (let i = 0; i < this.N; i++) { if (!this.alive[i]) continue; const c = Math.sqrt(g * (g - 1) * this.u[i]), v = Math.hypot(this.v[3 * i], this.v[3 * i + 1], this.v[3 * i + 2]),
        am = Math.hypot(this.a[3 * i], this.a[3 * i + 1], this.a[3 * i + 2]); dt = Math.min(dt, SPH.courant * this.h[i] / (c + 0.5 * v + 1e-9), 0.3 * Math.sqrt(this.h[i] / (am + 1e-9))); }
    return Math.max(SPH.dtmin, dt); },
  step() { if (!this._f) { this.density(); this.forces(); this._f = 1; }
    const dt = this.timestep(), N = this.N, B = this.box;
    for (let i = 0; i < N; i++) { if (!this.alive[i]) continue; for (let k = 0; k < 3; k++) { const q = 3 * i + k; this.v[q] += 0.5 * dt * this.a[q]; this.x[q] += dt * this.v[q];
        // R3c: through the top/bottom, gas LEAVES only if it moves out fast enough to climb above the gas layer (height H) against the disk's pull:
        // v > w sqrt(H^2 - B^2), w = sqrt(4 pi G rho0) (harmonic disk: THEORY). Slower gas stays in the layer (the wall bounces it, standing for the
        // layer's gas above the box). R3b let ALL of it out, so the galaxy's returning gas fell straight through and left again.
        if (this.open && Math.abs(this.x[q]) > B && this.alive[i] && (!this.galaxy || (k === 2 && this.v[q] * Math.sign(this.x[q]) > this._vEsc))) { this.leave(i); break; }   // R3b: in a galaxy only the top and bottom are open (gas leaves the disk upward as a fountain); the sides bounce, standing for neighbouring patches that send in as much as they take (GAME RULE; real local-disk models use periodic sides: RECALLED)
        if (this.galaxy && k < 2) { if (this.x[q] > B) this.x[q] -= 2 * B; else if (this.x[q] < -B) this.x[q] += 2 * B; continue; }   // R3e: in a galaxy the SIDES wrap round (a periodic patch of disk, as local-disk models do: RECALLED); gravity and pressure do not reach across the seam (said)
        if (this.x[q] > B) { this.x[q] = 2 * B - this.x[q]; this.v[q] = -Math.abs(this.v[q]); } if (this.x[q] < -B) { this.x[q] = -2 * B - this.x[q]; this.v[q] = Math.abs(this.v[q]); } }   // the closed box: walls bounce gas back
      this.u[i] = Math.max(uOf(SPH.Tfloor) * 0.5, this.u[i] + 0.5 * dt * this.du[i]); if (this.u[i] > this._uc) { this.u[i] = this._uc; this.ceilHits++; } }
    for (const c of this.clusters) { if (!c.a) c.a = [0, 0, 0]; for (let k = 0; k < 3; k++) { c.v[k] += 0.5 * dt * c.a[k]; c.x[k] += dt * c.v[k]; if (this.galaxy && k < 2 && Math.abs(c.x[k]) > B) { c.x[k] -= Math.sign(c.x[k]) * 2 * B; continue; } if (Math.abs(c.x[k]) > B) { c.x[k] = Math.sign(c.x[k]) * (2 * B) - c.x[k]; c.v[k] = -c.v[k]; } } }
    this.density(); this.forces();
    for (let i = 0; i < N; i++) { if (!this.alive[i]) continue; for (let k = 0; k < 3; k++) this.v[3 * i + k] += 0.5 * dt * this.a[3 * i + k]; this.u[i] = Math.max(uOf(SPH.Tfloor) * 0.5, this.u[i] + 0.5 * dt * this.du[i]); if (this.u[i] > this._uc) { this.u[i] = this._uc; this.ceilHits++; } }
    for (const c of this.clusters) for (let k = 0; k < 3; k++) c.v[k] += 0.5 * dt * (c.a ? c.a[k] : 0);
    this.t += dt; this.steps++; this.cool(dt); this.ionize(); if (this.early) this.earlyFeedback(dt); this.births(dt); this.deaths(); this.infall(dt); return dt; },
  cool(dt) { for (let i = 0; i < this.N; i++) { if (!this.alive[i]) continue; const n = this.rho[i] * RHO_TO_NH, uf = uOf(floorT(n));
      // R3b: metals cool gas. Metal-free gas cools roughly ten times slower than gas with the Sun's metals (no C, O, Fe lines; RECALLED, Sutherland &
      // Dopita 1993 cooling curves, order of magnitude); here t_cool x 1 / (0.1 + Z / Z_sun) (shape GUESS between those two ends)
      const Z = this.m[i] > 0 ? Math.max(0, 1 - (this.el[i * NE] + this.el[i * NE + 1]) / this.m[i]) : 0;
      const tc = Math.max(0.002, Math.min(10, 0.1 / Math.max(1e-6, n) / (0.1 + Z / Z_SUN))); this.u[i] = uf + (this.u[i] - uf) * Math.exp(-dt / tc); } },
  /** R4: winds + radiation pressure of young massive stars, per cluster, pushed radially onto the gas round it (books: in = given + lost) */
  earlyFeedback(dt) { const E = this.earlyBooks;
    for (const c of this.clusters) { let young = null; for (const s of c.stars) if (!s.dead && s.M >= 8 && this.t - s.born < EARLY.ageMax) (young ||= []).push(s); if (!young) continue;
      // the gas round the cluster: within the bubble radius, at least rmin (grown until it holds some gas, up to 12 pc)
      let rad = EARLY.rmin, ng = [], M = 0, Zm = 0; while (rad <= 12) { ng = []; M = 0; Zm = 0; this.around(c.x[0], c.x[1], c.x[2], rad, (j, dx, dy, dz, r2) => { ng.push([j, dx, dy, dz, Math.sqrt(r2) + 1e-6]); M += this.m[j]; Zm += this.m[j] - this.el[j * NE] - this.el[j * NE + 1]; }); if (M > 0) break; rad *= 1.5; }
      const Z = M > 0 ? Zm / M : 0, Sigma = M / (Math.PI * rad * rad); let pw = 0, pr = 0;
      for (const s of young) { const q = earlyRate(s.M, Z, Sigma, c.Z); pw += q.wind; pr += q.rad; E.windE += q.windE * dt; if (q.tau > 1) E.trappedSteps++; }
      const dp = (pw + pr) * dt; E.pIn += dp; E.wind += pw * dt; E.rad += pr * dt;
      if (!M) { E.pLost += dp; continue; }
      const dv = Math.min(KICK_CAP, dp / M); E.pGiven += dv * M; E.pLost += dp - dv * M;
      for (const [j, dx, dy, dz, rr] of ng) { this.v[3 * j] -= dv * dx / rr; this.v[3 * j + 1] -= dv * dy / rr; this.v[3 * j + 2] -= dv * dz / rr; } } },
  ionize() { this.ionized.fill(0); const u4 = uOf(1e4);
    for (const c of this.clusters) for (const s of c.stars) { if (s.dead || s.M < 12 || this.t < s.born) continue; const Q = ionizing(s.M);
      let rho = 0, w = 0; this.around(c.x[0], c.x[1], c.x[2], 3, (j) => { rho += this.rho[j]; w++; }); const n = Math.max(1, (w ? rho / w : 0.1) * RHO_TO_NH);
      // R2: the lit bubble GROWS: Spitzer's expansion R = Rs (1 + 7 ci t / (4 Rs))^(4/7) (THEORY, Spitzer 1978: RECALLED), t = the star's age, so a
      // hot star clears its birth gas within ~a Myr instead of staying smaller than one particle (early feedback, before any supernova)
      const Rs0 = Math.cbrt(3 * Q / (4 * Math.PI * n * n * 2.6e-13)) / 3.086e18, Rs = Math.min(15, Rs0 * Math.pow(1 + 7 * CI * (this.t - s.born) / (4 * Rs0), 4 / 7));
      this.around(c.x[0], c.x[1], c.x[2], Rs, (j) => { this.ionized[j] = 1; if (this.u[j] < u4) this.u[j] = u4; }); } },
  births(dt) { const r = this.rand;
    for (let i = 0; i < this.N; i++) { if (!this.alive[i] || this.rho[i] < SF.rhoSF || this.quietTo[i] > this.t) continue; const T = tempOf(this.u[i]); if (T > SF.Tmax) continue;
      let div = 0, Mn = 0; const grp = []; const hi = this.h[i];
      this.around(this.x[3 * i], this.x[3 * i + 1], this.x[3 * i + 2], 2 * hi, (j, dx, dy, dz) => { if (j !== i) div += this.m[j] * ((this.v[3 * j] - this.v[3 * i]) * -dx + (this.v[3 * j + 1] - this.v[3 * i + 1]) * -dy + (this.v[3 * j + 2] - this.v[3 * i + 2]) * -dz) * dW3(Math.hypot(dx, dy, dz), hi) / Math.max(1e-9, Math.hypot(dx, dy, dz));
        if (tempOf(this.u[j]) < SF.Tmax && this.quietTo[j] <= this.t) { grp.push([j, dx * dx + dy * dy + dz * dz]); } });
      // R4: a birth takes from at most SF.grpMax nearest cold neighbours (2 x the SPH neighbour count). R1-R3 took EVERY cold particle within 2h, and
      // when a collapsing knot crushed ~1,100 particles inside the smallest h, one birth swallowed 2,800 Msun at once (seed 2 at 11.16 Myr: the
      // "first burst"). The same dense-gas law now comes out as many small births, so the first stars' feedback can act between them (numerics fix, said).
      grp.sort((a, b) => a[1] - b[1]); grp.length = Math.min(grp.length, SF.grpMax); for (let g = 0; g < grp.length; g++) { grp[g] = grp[g][0]; Mn += this.m[grp[g]]; }
      if (div > 0) continue;   // not flowing inward
      const cs = Math.sqrt(SPH.gamma * (SPH.gamma - 1) * this.u[i]), MJ = Math.pow(Math.PI, 2.5) / 6 * cs ** 3 / (Math.pow(G, 1.5) * Math.sqrt(this.rho[i]));
      if (MJ > Mn) continue;   // the gas can still hold itself up
      // R2: each birth takes EFF of ~grp.length particles' mass, so a birth is set off at effFF / (tff x EFF x grp.length) per particle: the gas then
      // turns to stars at effFF of its MASS per free-fall time, as the papers mean it (R1 fired effFF per particle and took 30 % of 32 neighbours)
      if (r() > 1 - Math.exp(-SF.dense * dt / (SF.eff * Math.max(1, grp.length)))) continue;   // R2: the dense-gas law (effFF kept on the shelf for reference, unused)
      // a cluster: stars drawn from the IMF until they hold EFF of the group's mass
      const target = SF.eff * Mn, stars = []; let sum = 0; while (sum < target) { const M = sampleIMF(r); if (sum + M > target * 1.25 && stars.length) break; if (sum + M > Mn * 0.9) continue; stars.push(M); sum += M; }
      const k = sum / Mn, mix = new Float64Array(NE), xc = [0, 0, 0], vc = [0, 0, 0];
      for (const j of grp) { for (let e = 0; e < NE; e++) { const d = this.el[j * NE + e] * k; mix[e] += d; this.el[j * NE + e] -= d; } const dm = this.m[j] * k;
        for (let q = 0; q < 3; q++) { xc[q] += this.x[3 * j + q] * dm; vc[q] += this.v[3 * j + q] * dm; } this.m[j] -= dm; this.quietTo[j] = this.t + SF.quiet; }
      for (let e = 0; e < NE; e++) mix[e] /= sum; for (let q = 0; q < 3; q++) { xc[q] /= sum; vc[q] /= sum; }
      const c = { id: this.clusters.length, born: this.t, x: xc, v: vc, mix, mass: sum, rem: 0, remEl: new Float64Array(NE), stars: [], Z: 1 - mix[0] - mix[1] };
      for (const M of stars) { const s = { ...starOf(M, this.t), cluster: c.id, id: this.stars.length, r: r() < 1 / R_EVERY }; c.stars.push(s); this.stars.push(s); }
      // its Ia's: white dwarfs that will blow up later (1/t delays, 40 Myr .. 13.7 Gyr); only the ones inside the run ever happen
      const nIa = IA.perMsun * sum; let nn = Math.floor(nIa) + (r() < nIa % 1 ? 1 : 0); c.ia = []; while (nn-- > 0) c.ia.push(this.t + IA.tmin * Math.pow(IA.tmax / IA.tmin, r())); c.ia.sort((a, b) => a - b);
      this.clusters.push(c); this.events.push({ ev: 'birth', t: this.t, cluster: c.id, stars: stars.length, mass: +sum.toFixed(2), maxM: +Math.max(...stars).toFixed(2), x: xc.slice(), Z: c.Z });
      for (const j of grp) if (this.m[j] < 0.05 * this.m0) this.fold(j); } },
  fold(j) {   // a particle too small to matter hands its mass to its nearest live neighbour (mass books stay exact)
    let best = -1, bd = Infinity; this.around(this.x[3 * j], this.x[3 * j + 1], this.x[3 * j + 2], 4 * this.h[j] + 2, (k, dx, dy, dz, r2) => { if (k !== j && r2 < bd) { bd = r2; best = k; } });
    if (best < 0) return; for (let e = 0; e < NE; e++) this.el[best * NE + e] += this.el[j * NE + e]; this.m[best] += this.m[j]; this.alive[j] = 0; this.m[j] = 0; this.el.fill(0, j * NE, j * NE + NE); },
  deaths() { for (const c of this.clusters) { for (const s of c.stars) { if (s.dead || this.t < s.dies) continue;
        const kind = s.fate === 'supernova' ? 'cc' : s.fate === 'black hole' ? 'bh' : 'agb', d = deathYields(kind, s.M, c.mix, s.r);
        s.dead = true; c.mass -= s.M; c.mass += d.rem; c.rem += d.rem; for (let e = 0; e < NE; e++) c.remEl[e] += c.mix[e] * d.rem;
        // the new atoms in the remnant are not tracked separately: the remnant keeps the birth mix (books exact; said)
        this.give(c.x, d.ej, kind === 'cc' ? SN_P : 0, kind === 'cc');
        this.events.push({ ev: kind === 'cc' ? 'supernova' : kind === 'bh' ? 'collapse' : 'wind', t: this.t, cluster: c.id, star: s.id, M: +s.M.toFixed(2), x: c.x.slice(), made: +d.made.toFixed(4), r: s.r && kind === 'cc' }); }
      while (c.ia && c.ia.length && c.ia[0] <= this.t) { c.ia.shift();
        if (c.rem < IA.kg) continue;   // no white dwarf heavy enough there yet: it waits (said)
        const d = deathYields('ia', 0, null); c.rem -= IA.kg; c.mass -= IA.kg; for (let e = 0; e < NE; e++) c.remEl[e] -= c.mix[e] * IA.kg;
        // books: the dwarf's own mix leaves the remnant pool; the ejecta replace it with what the blast made (mass equal, 1.4 Msun)
        this.give(c.x, d.ej, SN_P, true); this.events.push({ ev: 'Ia', t: this.t, cluster: c.id, x: c.x.slice(), made: IA.kg }); } } },
  /** spread ejecta (element masses) over the gas near p, kernel-weighted; a blast also pushes (momentum p, capped) and heats to 1e4 K */
  give(p, ej, mom, blast) { const ng = []; let w = 0; let rad = 1.5;
    while (ng.length < 24 && rad < 40) { ng.length = 0; w = 0; this.around(p[0], p[1], p[2], rad, (j, dx, dy, dz, r2) => { const ww = 1 / (r2 + 0.25); ng.push([j, dx, dy, dz, r2, ww]); w += ww; }); rad *= 1.6; }
    if (!ng.length) { let best = -1, bd = Infinity; for (let j = 0; j < this.N; j++) if (this.alive[j]) { const d = (this.x[3 * j] - p[0]) ** 2 + (this.x[3 * j + 1] - p[1]) ** 2 + (this.x[3 * j + 2] - p[2]) ** 2; if (d < bd) { bd = d; best = j; } }
      if (best < 0) { const O = this.outflow; for (let e = 0; e < NE; e++) { O.el[e] += ej[e]; O.M += ej[e]; } O.ejectaNoGas = (O.ejectaNoGas || 0) + 1; return; }   // R2: no gas left anywhere (an open box blown empty): the ejecta fly straight out, counted
      ng.push([best, p[0] - this.x[3 * best], p[1] - this.x[3 * best + 1], p[2] - this.x[3 * best + 2], bd, 1]); w = 1; this.farGives = (this.farGives || 0) + 1; }   // no gas near: the nearest particle anywhere takes it (books stay exact)
    const Mej = ej.reduce((a, b) => a + b, 0), u4 = uOf(1e4);
    for (const [j, dx, dy, dz, r2, ww] of ng) { const f = ww / w; for (let e = 0; e < NE; e++) this.el[j * NE + e] += ej[e] * f; this.m[j] += Mej * f;
      if (blast && this.u[j] < u4) this.u[j] = u4; }
    if (mom) this.push(p, mom); this._f = 0; },
  /** R2: one blast's momentum, spread outward over as much gas as it takes so no particle goes past KICK_CAP: every particle in the swept ball gets
   *  the same outward speed dv = mom / (swept mass) (a thin shell sweeping up mass conserves momentum: THEORY). Books: momentum in / given / lost,
   *  energy in (SN_E) / kinetic given (mom^2 / 2 M) / the rest radiated (shells lose most of their energy as light before they stop: RECALLED) */
  push(p, mom) { let rad = 2, sw = [], M = 0; const need = mom / KICK_CAP;
    while (rad <= PUSH_RMAX) { sw = []; M = 0; this.around(p[0], p[1], p[2], rad, (j, dx, dy, dz, r2) => { sw.push([j, dx, dy, dz, Math.sqrt(r2) + 1e-6]); M += this.m[j]; }); if (M >= need) break; rad *= 1.25; }
    const B = this.pushBooks || (this.pushBooks = { blasts: 0, momIn: 0, momGiven: 0, momLost: 0, eIn: 0, eKin: 0, swept: 0 }); B.blasts++; B.momIn += mom; B.eIn += SN_E;
    if (!M) { B.momLost += mom; this.kickLost += mom; return; }
    // R3d: in a galaxy the shell does not stop at the box: it keeps sweeping the disk's gas until it slows to the gas's own ~10 km/s and merges
    // (RECALLED: shells merge with the interstellar gas at ~10 km/s; single supernovas do not throw gas out of a disk, only clustered ones
    // break out). So the box's gas gets mom / max(its swept mass, mom / sigma); the rest of the momentum goes to disk gas outside the box (counted).
    const Mfloor = this.galaxy ? mom / (this.galaxy.sigma ?? 10 * KMS) : 0;
    const dv = Math.min(KICK_CAP, mom / Math.max(M, Mfloor)), given = dv * M; if (Mfloor > M) B.toDisk = (B.toDisk || 0) + (mom - given); B.momGiven += given; const lost = Mfloor > M ? 0 : mom - given; B.momLost += lost; this.kickLost += lost; B.swept += M;
    B.eKin += 0.5 * given * dv * 1.989e30 * UNIT_U;   // Msun (pc/Myr)^2 -> J
    for (const [j, dx, dy, dz, rr] of sw) { this.v[3 * j] -= dv * dx / rr; this.v[3 * j + 1] -= dv * dy / rr; this.v[3 * j + 2] -= dv * dz / rr; } },
  /** R3: infall from the galaxy reservoir into free particle slots (books exact: the reservoir loses what the box gains) */
  infall(dt) { const O = this.outflow, g = this.galaxy; if (!g || O.M <= 0) return; O.acc += O.M * dt / g.tau; const r = this.rand, B = this.box;
    while (O.acc >= this.m0 && O.M >= this.m0) { let i = -1; for (let j = 0; j < this.N; j++) if (!this.alive[j]) { i = j; break; } if (i < 0) { O.acc = Math.min(O.acc, this.m0); return; }   // no free slot: it waits
      const k = this.m0 / O.M; for (let e = 0; e < NE; e++) { const d = O.el[e] * k; this.el[i * NE + e] = d; O.el[e] -= d; } O.M -= this.m0; O.acc -= this.m0; O.inM += this.m0; O.inParticles++;
      const ax = 2, sg = r() < 0.5 ? -1 : 1,   // R3b: fountain gas falls back from above and below the disk
      p = [(2 * r() - 1) * B, (2 * r() - 1) * B, (2 * r() - 1) * B]; p[ax] = sg * B * 0.98;
      for (let q = 0; q < 3; q++) { this.x[3 * i + q] = p[q]; this.v[3 * i + q] = (q === ax ? -sg * g.vin : 0) + gauss(r) * 2; }
      this.m[i] = this.m0; this.u[i] = uOf(8000); this.h[i] = 2; this.alive[i] = 1; this.quietTo[i] = 0; this.walls.push([+p[0].toFixed(1), +p[1].toFixed(1), 1]); this._f = 0; } },
  /** an open wall: particle i leaves the box with every atom it carries (counted) */
  leave(i) { const O = this.outflow; O.M += this.m[i]; O.outM += this.m[i]; O.particles++; this.walls.push([+this.x[3 * i].toFixed(1), +this.x[3 * i + 1].toFixed(1), 0]); for (let e = 0; e < NE; e++) { O.el[e] += this.el[i * NE + e]; this.el[i * NE + e] = 0; } this.m[i] = 0; this.alive[i] = 0; },
  /** a frame for the stills / the page: positions, temperature, metal fraction, live stars, recent events */
  frame(since = -1) { const g = []; for (let i = 0; i < this.N; i++) { if (!this.alive[i]) continue; const H = this.el[i * NE], He = this.el[i * NE + 1];
      g.push([+this.x[3 * i].toFixed(2), +this.x[3 * i + 1].toFixed(2), +this.x[3 * i + 2].toFixed(2), +this.m[i].toFixed(2), Math.round(tempOf(this.u[i])), +((1 - (H + He) / this.m[i]) * 1e4).toFixed(1), this.ionized[i], +this.rho[i].toPrecision(3)]); }
    // stars by cluster: [x, y, z, biggest living star's mass, its surface T (the cluster's colour: its brightest star outshines the rest), total L, cluster id, living stars]
    const st = []; for (const c of this.clusters) { let L = 0, top = null, n = 0; for (const s of c.stars) if (!s.dead) { L += s.L; n++; if (!top || s.L > top.L) top = s; }
      if (top) st.push([+c.x[0].toFixed(2), +c.x[1].toFixed(2), +c.x[2].toFixed(2), +top.M.toFixed(2), Math.round(top.T), +L.toPrecision(3), c.id, n]); }
    const ev = this.events.filter(e => e.t > since && e.ev !== 'wind'); const b = this.books();
    const gZ = b.gas > 0 ? (() => { let H = 0, He = 0, M = 0; for (let i = 0; i < this.N; i++) if (this.alive[i]) { H += this.el[i * NE]; He += this.el[i * NE + 1]; M += this.m[i]; } return 1 - (H + He) / M; })() : 0;
    const O = this.outflow, oz = O.M > 0 ? 1 - (O.el[0] + O.el[1]) / O.M : 0, wl = this.walls; this.walls = [];
    return { t: +this.t.toFixed(3), res: this.open ? { M: +O.M.toFixed(1), Z: +oz.toPrecision(4), inM: +O.inM.toFixed(1), outM: +O.outM.toFixed(1) } : null, walls: wl, gas: g, stars: st, ev, books: { gas: +b.gas.toFixed(3), star: +b.star.toFixed(3), rem: +b.rem.toFixed(3), out: +b.out.toFixed(3), total: +b.total.toFixed(6) }, gasZ: gZ,
      nStars: this.stars.filter(s => !s.dead).length, nSN: this.events.filter(e => e.ev === 'supernova' || e.ev === 'Ia').length }; },
  run({ until, every = 0.5, onFrame, maxSteps = 1e6, wall = 25 * 60e3, cpuMax = Infinity } = {}) { const t0 = Date.now(); let next = this.t, last = -1;
    const cpu0 = typeof process !== 'undefined' && process.cpuUsage ? process.cpuUsage() : null, cpuS = () => cpu0 ? (process.cpuUsage(cpu0).user + process.cpuUsage(cpu0).system) / 1e6 : 0;
    while (this.t < until && this.steps < maxSteps && Date.now() - t0 < wall && cpuS() < cpuMax) { if (this.t >= next) { onFrame && onFrame(this.frame(last)); last = this.t; next += every; } this.step(); }
    onFrame && onFrame(this.frame(last)); return { t: this.t, steps: this.steps, ms: Date.now() - t0, stoppedBy: this.t >= until ? 'until' : this.steps >= maxSteps ? 'steps' : cpuS() >= cpuMax ? 'cpu time' : 'wall clock' }; },
  /** a gas patch's mix (mass fractions) around a point: what a star born there is made of */
  mixAt(p, rad = 2) { const m = new Float64Array(NE); let M = 0; this.around(p[0], p[1], p[2], rad, j => { for (let e = 0; e < NE; e++) m[e] += this.el[j * NE + e]; M += this.m[j]; });
    if (M > 0) for (let e = 0; e < NE; e++) m[e] /= M; return m; },
};
export const toFractions = arr => Object.fromEntries(TRACK.map((s, i) => [s, arr[i]]));

// ---------------------------------------------------------------- ONE PLANET from one star's birth gas
// What condenses: each element's 50 % condensation temperature (K) in a solar-type disk (RECALLED, Lodders 2003; the table itself is behind a
// download / paywall: GAP). Carbon: 0.2 of it as refractory organics below 500 K (GUESS); the rest stays as CO gas. Oxygen: only what the
// condensed metals bind as oxides (SiO2, MgO, Al2O3, CaO, Na2O, K2O, TiO2, P2O5, FeO for 15 % of the iron: GUESS, Earth-like), plus water.
export const TCOND = { Al: 1653, Ti: 1582, Ca: 1517, Th: 1659, U: 1610, Sr: 1464, Ba: 1455, Pt: 1408, Eu: 1356, Ni: 1353, Co: 1352, Mg: 1336, Fe: 1334,
  Si: 1310, Cr: 1296, P: 1229, Mn: 1158, Au: 1060, Cu: 1037, K: 1006, Na: 958, Cl: 948, Pb: 727, Zn: 726, S: 664, N: 123, Ar: 47, Ne: 9, He: 3, H: 0 };
// oxygen atoms bound per atom of each cation in its oxide (stoichiometry: THEORY / textbook formulae)
export const OXIDE = { Si: 2, Mg: 1, Al: 1.5, Ca: 1, Na: 0.5, K: 0.5, Ti: 2, P: 2.5, Mn: 1, Cr: 1.5 };
export const FEO = 0.15;                              // share of the iron oxidized in the rock (GUESS, Earth's mantle ~8 % FeO: RECALLED)
const condensed = (T, Tc) => 1 / (1 + Math.exp((T - Tc) / (0.04 * Tc)));
const mol = s => ATOM[IDX[s]].A;                        // g/mol from elements.mjs
const KG_MSUN = 1.989e30, KG_EARTH = 5.972e24, AU = 1.496e11;   // RECALLED constants
/** the disk at distance a (AU) around a star of M (Msun), L (Lsun): the hot early disk the rock condensed in, T1 (a)^-0.75 with T1 = 1000 K
 *  sqrt(M) (GUESS: Earth's missing volatiles (K, Na, Zn, Pb) point to ~1000 K where it formed: RECALLED), and the late, passive disk
 *  280 K a^-0.5 L^0.25 (Hayashi 1981 minimum-mass nebula: RECALLED) that sets whether ice reaches the planet (the snow line, 170 K: RECALLED) */
export const diskT = (a, M, L) => ({ early: 1000 * Math.sqrt(M) * Math.pow(a, -0.75), late: 280 * Math.pow(a, -0.5) * Math.pow(L, 0.25) });

export function planet({ star, mix, seed = 1, id }) {
  const r = rng(seed * 40503 + 11), M = star.M, L = star.L;
  // where it forms: 0.7 - 1.5 x the distance where it would get Earth's sunlight (seeded)
  const a = +(Math.sqrt(L) * (0.7 + 0.8 * r())).toFixed(3), T = diskT(a, M, L);
  // what condenses, element by element (kg per kg of disk gas)
  const sol = new Float64Array(NE), f = toFractions(mix);
  for (const s of TRACK) { const i = IDX[s]; if (s === 'O' || s === 'H' || s === 'C') continue; sol[i] = f[s] * condensed(T.early, TCOND[s]); }
  sol[IDX.C] = f.C * 0.2 * condensed(T.early, 500);
  let Omol = 0; for (const [s, k] of Object.entries(OXIDE)) Omol += sol[IDX[s]] / mol(s) * k; Omol += sol[IDX.Fe] / mol('Fe') * FEO;
  const Orock = Math.min(f.O * 0.95, Omol * mol('O')); sol[IDX.O] = Orock;
  // water: ice beyond the snow line takes the oxygen left after rock and CO (C binds one O per C as CO: THEORY); inside, the rock brings a
  // little water bound in its minerals (5e-4 of the rock's mass: GUESS, Earth's ~1e-3 of hydrated mantle + ocean, RECALLED order)
  const Ofree = Math.max(0, f.O - Orock - (f.C - sol[IDX.C]) * mol('O') / mol('C')), Hfree = f.H;
  const rock = sol.reduce((x, y) => x + y, 0);
  let water = T.late < 170 ? Math.min(Ofree * condensed(T.late, 182) * (molarMass('H2O') / mol('O')), Hfree * 0.5 * molarMass('H2O') / (2 * mol('H'))) : 5e-4 * rock;
  sol[IDX.H] += water * 2 * mol('H') / molarMass('H2O'); sol[IDX.O] += water * mol('O') / molarMass('H2O');
  // carbon rides in with the water (ices and organics: 0.2 kg C per kg of water delivered, GUESS from comets' CO + CO2 ~ 20 % of their water: RECALLED order), never more than the gas had
  const Cdel = Math.min(f.C - sol[IDX.C], 0.2 * water); sol[IDX.C] += Cdel;
  const solidFrac = sol.reduce((x, y) => x + y, 0);
  // how much: minimum-mass nebula gas 1700 g/cm^2 a^-1.5 x M (RECALLED, Hayashi), times the solid fraction, swept from a ring 0.6 a wide
  // (GUESS, chosen so a Sun with S1's mix at 1 AU makes about one Earth: checked in the test)
  const sigma = 1700 * 10 * Math.pow(a, -1.5) * M, ring = 2 * Math.PI * (a * AU) * (0.6 * a * AU), Mp = sigma * solidFrac * ring;   // kg
  const bulk = {}; for (const s of TRACK) bulk[s] = sol[IDX[s]] / solidFrac;
  const Re = 6.371e6 * Math.pow(Mp / KG_EARTH, 0.27), g = 6.674e-11 * Mp / Re ** 2;   // rocky mass-radius (exponent ~0.27: RECALLED)
  const layers = crustOf(bulk);
  // surface: equilibrium temperature 278.6 K L^0.25 / sqrt(a) (1 - A)^0.25, albedo 0.3 (RECALLED formula; A GUESS); an air and a greenhouse
  // only if it is big enough to hold air (over 0.3 Earth: GAME RULE) and has water: +33 K at Earth's water fraction (RECALLED Earth number),
  // scaled by the cube root of its water share (GUESS). Pressure 1 bar x (its mass / Earth's) (GAME RULE).
  const holdsAir = Mp > 0.3 * KG_EARTH, wf = bulk.H * molarMass('H2O') / (2 * mol('H'));

  const air = airOf({ Mp, Re, g, L, a, holdsAir, wf, bulkC: bulk.C, Nkg: holdsAir ? Math.min(f.N, AIR.N_PER_WATER * water) / solidFrac * Mp : 0 });
  return { id: id ?? 'planet-' + seed, seed, a, disk: T, starM: M, starL: L, starT: star.T, kg: Mp, earths: Mp / KG_EARTH, radius: Re, g, bulk, layers,
    surface: { Teq: air.Teq, greenhouse: air.green, T: air.T, P: air.P, holdsAir, waterFrac: wf, albedo: air.A, air: air.air, thermostat: air.thermostat }, solidFrac, rockFrac: rock };
}

// What lightning and starlight make from this planet's own air and water: amino acids and the two feedstocks most later chemistry starts from
// (HCN and formaldehyde). It makes BUILDING BLOCKS ONLY: nothing here is alive, and the trees rule does not read it.
// Sources (what was read vs recalled, Nov 28; the full papers sat behind log-ins or blocks, so nothing was downloaded):
//  - Schlesinger & Miller 1983 (J Mol Evol 19; abstract READ on NASA NTRS): spark amino-acid yields 1.2-4.7 % of the carbon in reducing mixes;
//    from CO and CO2 almost only glycine; CO/CO2 airs work only if H2/CO2 is over about 1.0.
//  - Miyakawa et al. (as quoted by a search summary, not re-read): carbon yield to amino acids 1 % from CH4-N2-H2O, 0.0006 % from CO2-N2-H2O.
//  - Kobayashi et al. 2023 (Life 13: 1103; abstract via a summary, not re-read): spark discharge needed at least ~15 % CH4 to detect amino acids.
//  - Chyba & Sagan 1991 (via a search summary): early-Earth lightning ~1e18 J per year.
// The model: amino-acid energy yield in a fully reducing (CH4 / NH3) air Y_RED mol per J (GUESS of order: ~1e18 J/yr x 3e-9 mol/J ~ 3e8 kg/yr,
// the order Chyba & Sagan quote for reducing lightning, RECALLED, not re-read). A CO2 / N2 air gets Y_RED x 6e-4 (the Miyakawa ratio,
// 0.0006 % / 1 %). Hydrogen lifts a CO2 air toward the reducing yield, half-way (in log) at H2/CO2 = 1 (Schlesinger & Miller's threshold; the
// curve's shape is a GUESS); methane does the same by its share of the carbon gas, half-way (in log) at 15 % CH4 (Kobayashi; shape GUESS).
// Lightning scales with the planet's area and needs air and open water (GUESS). UV: starlight below ~200 nm is the bigger energy source, but in
// a CO2 air it mostly breaks CO2 and water, not into amino acids (Kobayashi: none from UV even at 50 % CH4): it is counted for HCN / H2CO only
// through methane (UV_RED x the methane route; GUESS of order), never for amino acids, and never through H2.
// Feedstocks per amino acid: HCN 20x and H2CO 20x the amino-acid moles in reducing air (GUESS of order: both are the main spark products, RECALLED);
// a CO2 air makes formaldehyde and little HCN (RECALLED order: 5x H2CO, 0.1x HCN, GUESS).
// The ocean: what is made dissolves into the planet's own water and is destroyed by circulation through hot vents in ~10 Myr (RECALLED order,
// Stribling & Miller 1987), so the steady soup = rate x 10 Myr / ocean volume.
export const BB = { LIGHTNING_J_YR: 1e18, EARTH_AREA: 5.10e14, Y_RED: 3e-9, NEUTRAL_RATIO: 6e-4, H2_HALF: 1.0, CH4_HALF: 0.15, LIFE_YR: 1e7,
  AA_KG_MOL: 0.089, C_GAS_REF: 0.1, HCN_HALF_YR: 300, H2CO_HALF_YR: 1000, HCN_PER_AA: 20, H2CO_PER_AA: 20, HCN_PER_AA_CO2: 0.1, H2CO_PER_AA_CO2: 5, UV_RED: 30 };
/** how reducing an air is for this chemistry, 0 (CO2 / N2 only) .. 1 (fully reducing): the larger of the H2 and the CH4 routes (shapes GUESS) */
export function reducingShare(air) { const C = (air.CO2 || 0) + (air.CH4 || 0) + (air.CO || 0); if (!(C > 0)) return 0;
  const r = (air.H2 || 0) / Math.max(1e-30, (air.CO2 || 0) + (air.CO || 0)), m = (air.CH4 || 0) / C;
  const h = r * r / (r * r + BB.H2_HALF ** 2), c = Math.min(1, m * m * (1 + BB.CH4_HALF ** 2) / (m * m + BB.CH4_HALF ** 2)); return Math.max(h, c); }   // CH4 curve scaled so an all-methane carbon gas is fully reducing (half-way stays ~15 %)
/** a planet's building blocks: rates (mol / yr) and the steady ocean soup (mol / L); air may be swapped to ask "what if" */
export function buildingBlocks(p, { air = p.surface?.air } = {}) {
  const S = p.surface || {}, area = 4 * Math.PI * p.radius * p.radius, oceanKg = (S.waterFrac || 0) * p.kg;
  const liquid = S.holdsAir && air && oceanKg > 0 && S.T >= 273.15 && S.T < boilK(S.P);
  if (!liquid) return { ok: false, why: !S.holdsAir || !air ? 'no air: no lightning, no chemistry in the sky' : 'no open water to collect it in', rates: null, soup: null };
  const Cg = (air.CO2 || 0) + (air.CH4 || 0) + (air.CO || 0), mC = Cg > 0 ? (air.CH4 || 0) / Cg : 0, uv = Math.min(1, mC * mC * (1 + BB.CH4_HALF ** 2) / (mC * mC + BB.CH4_HALF ** 2));   // UV makes HCN only by breaking CH4 (RECALLED), so its route is the methane share alone
  const red = reducingShare(air), factor = Math.pow(10, Math.log10(BB.NEUTRAL_RATIO) * (1 - red));   // log blend: 6e-4 at red 0 .. 1 at red 1
  // dilution: the spark experiments ran with ~10-50 % of the gas carbon-bearing; in an air that is mostly N2 (or H2) a spark mostly hits
  // molecules with no carbon, so the energy yield falls in proportion below 10 % carbon gas (GUESS, linear). Without this a planet with 1 Pa
  // of CO2 under 100 Pa of H2 would count as 'fully reducing' though there is almost no carbon in its sky to build with.
  const Ptot = (air.N2 || 0) + (air.CO2 || 0) + (air.H2 || 0) + (air.CH4 || 0) + (air.NH3 || 0) + (air.CO || 0), xC = ((air.CO2 || 0) + (air.CH4 || 0) + (air.CO || 0)) / Math.max(1e-30, Ptot);
  const dil = Math.min(1, xC / BB.C_GAS_REF);
  const E = BB.LIGHTNING_J_YR * area / BB.EARTH_AREA, aa = E * BB.Y_RED * factor * dil;
  const hcn = aa * (BB.HCN_PER_AA_CO2 + (BB.HCN_PER_AA - BB.HCN_PER_AA_CO2) * red) + E * BB.Y_RED * BB.UV_RED * BB.HCN_PER_AA * uv * dil;
  const h2co = aa * (BB.H2CO_PER_AA_CO2 + (BB.H2CO_PER_AA - BB.H2CO_PER_AA_CO2) * red) + E * BB.Y_RED * BB.UV_RED * BB.H2CO_PER_AA * uv * dil;
  // each one lasts as long as its weakest way out: amino acids ~10 Myr of vent cycling; HCN and formaldehyde break down in the water itself far sooner

  // RECALLED order / GUESS), scaled to the sea's temperature with Ea 80 kJ/mol (GUESS)
  const Tk = S.T, arr = Math.exp(-80e3 / 8.314 * (1 / Tk - 1 / 298.15)), life = half => Math.min(BB.LIFE_YR, half / Math.LN2 / arr);
  const L = oceanKg, soup = { aminoAcids: aa * BB.LIFE_YR / L, HCN: hcn * life(BB.HCN_HALF_YR) / L, H2CO: h2co * life(BB.H2CO_HALF_YR) / L };   // mol per kg water ~ mol per L
  return { ok: true, reducing: red, yieldFactor: factor, carbonGas: xC, dilution: dil, lightningJ: E, rates: { aminoAcids: aa, HCN: hcn, H2CO: h2co }, aminoKgYr: aa * BB.AA_KG_MOL,
    soup, mostly: red < 0.5 ? 'glycine (almost the only amino acid from a CO2 air: Schlesinger & Miller 1983)' : 'a mix: glycine, alanine, aspartic acid and more (reducing sparks)',
    why: `air ${red < 0.01 ? 'CO2 / N2, barely reducing' : red < 0.5 ? 'weakly reducing' : 'reducing'} (H2/CO2 ${((air.H2 || 0) / Math.max(1e-30, air.CO2 || 0)).toPrecision(2)}, CH4 ${(air.CH4 || 0).toPrecision(2)} Pa), carbon gas ${(100 * xC).toPrecision(2)} % of the air: yield ${(factor * dil).toPrecision(2)} x a methane-rich air's` }; }

// ---------------------------------------------------------------- R5: THE AIR AND ITS CARBON THERMOSTAT
// Before R5 the air was only a number (1 bar x planet mass, GAME RULE) and the greenhouse came from water alone, so every planet inside the snow
// line got the same +42.7 K and where it formed decided everything. Now:
//  - nitrogen comes in with the water, like the carbon does: 0.003 kg N per kg of water (GUESS from Earth: ~4e18 kg of N2 in the air over
//    ~1.4e21 kg of ocean, RECALLED order); it is the air's background gas (N condenses at 123 K, so none arrives in the rock itself);
//  - carbon: 20 % of the planet's carbon reaches the surface as CO2 over its life (GUESS, chosen so an Earth-like bulk gives Earth's ~1e20 kg of
//    surface carbon: RECALLED order);
//  - the greenhouse: the old water part (+33 K at Earth's water, which already includes Earth's pre-industrial 280 ppm CO2: RECALLED) plus 3 K per
//    doubling of CO2 away from 28 Pa (climate sensitivity ~3 K, IPCC likely range 2.5-4: RECALLED), never below 1 Pa of CO2 (floor: GUESS);
//  - the thermostat (carbonate-silicate cycle, Walker, Hays & Kasting 1981: RECALLED): rain and rock pull CO2 out at a rate ~ sqrt(pCO2 / 28 Pa)
//    x exp((T - 288 K) / 13.7 K) (that form and those numbers RECALLED order), volcanoes put it back at Earth's rate per area (GUESS). It only
//    works with liquid water on the ground. A young planet starts with all its CO2 in the air (RECALLED: early Earth's thick CO2), and
//    weathering draws it down until the two balance. If it cannot even start (frozen with all its CO2 up, or past boiling) the CO2 stays up;
//  - ice is brighter: albedo 0.5 when frozen, 0.3 otherwise (both GUESS; the old fixed value was 0.3). Clouds and a runaway water greenhouse
//    on very hot planets are NOT modelled (GAP: said in thermostat.why when a planet gets more than ~1.1 x Earth's sunlight, RECALLED Kopparapu 2013 order).
export const AIR = { N_PER_WATER: 0.003, C_OUT: 0.2, CO2_REF: 28, CO2_FLOOR: 1, K_PER_DOUBLING: 3, W_TE: 13.7, A_WARM: 0.3, A_ICE: 0.5, FREEZE: 273.15, H2_VOLC: 3e10, H2_ESC: 2.5e13 };
export const boilK = P => P > 0 ? 1730.63 / (8.07131 - Math.log10(P / 133.322)) - 233.426 + 273.15 : 0;   // water's boiling point (Antoine, RECALLED, as temperature.mjs)
export function airOf({ Mp, Re, g, L, a, holdsAir, wf, bulkC, Nkg, volc = 1 }) {   // R13: volc = volcano strength vs Earth's today (1 = as before)
  const flux = L / (a * a), Teq = A => 278.6 * Math.pow(flux, 0.25) * Math.pow(1 - A, 0.25), area = 4 * Math.PI * Re * Re, col = kg => kg * g / area;   // kg of gas -> Pa
  if (!holdsAir) { const A = AIR.A_WARM; return { Teq: Teq(A), A, green: 0, T: Teq(A), P: 0, air: null, thermostat: { state: 'no air', why: 'too small to hold air (under 0.3 Earth: GAME RULE)' } }; }
  const pN2 = col(Nkg), CO2kg = (bulkC || 0) * Mp * AIR.C_OUT * molarMass('CO2') / mol('C'), pMax = Math.max(AIR.CO2_FLOOR, col(CO2kg));
  const Gw = wf > 0 ? 33 * Math.min(2, Math.cbrt(wf / 2.3e-4)) : 0, Gc = p => AIR.K_PER_DOUBLING * Math.log2(Math.max(AIR.CO2_FLOOR, p) / AIR.CO2_REF);
  const Tof = (p, A) => Teq(A) + Gw + Gc(p);
  const liquid = (T, p) => wf > 0 && T >= AIR.FREEZE && T < boilK(pN2 + p);
  const W = p => { const T = Tof(p, AIR.A_WARM); return liquid(T, p) ? Math.sqrt(p / AIR.CO2_REF) * Math.exp((T - 288) / AIR.W_TE) : 0; };
  let p, state, why; const T0 = Tof(pMax, AIR.A_WARM);
  if (!(wf > 0)) { p = pMax; state = 'no water'; why = 'no water, so no weathering: all its CO2 stays in the air'; }
  else if (T0 < AIR.FREEZE) { p = pMax; state = 'frozen'; why = `even with all ${(pMax / 1e5).toPrecision(2)} bar of its CO2 up it freezes, so rain never starts to pull it down`; }
  else if (T0 >= boilK(pN2 + pMax)) { p = pMax; state = 'steam'; why = 'with its CO2 up the seas boil, so weathering never starts'; }
  else if (W(AIR.CO2_FLOOR) >= volc) { p = AIR.CO2_FLOOR; state = 'too hot'; why = `weathering pulled its CO2 down to the floor (${AIR.CO2_FLOOR} Pa) and it is still this warm: it is too close to its star for the thermostat`; }
  else if (W(pMax) <= volc) { p = pMax; state = 'balanced at the top'; why = 'weathering stays slower than the volcanoes even with all its CO2 up'; }
  else { let lo = Math.log(AIR.CO2_FLOOR), hi = Math.log(pMax);   // W rises with CO2 on the warm, wet branch (and is 0 where it freezes): bisect for W = 1
    for (let k = 0; k < 80; k++) { const m = (lo + hi) / 2; if (W(Math.exp(m)) < volc) lo = m; else hi = m; }
    p = Math.exp(hi); const Tb = Tof(p, AIR.A_WARM); state = Tb < AIR.FREEZE + 0.5 ? 'edge of freezing' : 'balanced';
    why = state === 'balanced' ? 'rain and rock pull CO2 out as fast as volcanoes put it back' : 'it settles where its seas just stay open: colder and it freezes, then CO2 builds back up'; }
  const A = Tof(p, AIR.A_WARM) < AIR.FREEZE ? AIR.A_ICE : AIR.A_WARM, Ts = Tof(p, A);
  if (flux > 1.1) why += ` (it gets ${flux.toFixed(2)} x Earth's sunlight: past ~1.1 x a real one would likely lose its seas to a runaway water greenhouse; not modelled, GAP)`;
  // R6 (Nov 28): hydrogen. Volcanoes breathe out a little H2 and it leaks to space at the diffusion limit, so its share settles at
  // f = volcanic flux / 2.5e13 molecules cm^-2 s^-1 (diffusion-limited escape, Walker 1977: RECALLED). Volcanic H2 on the early Earth
  // 1e10-1e11 cm^-2 s^-1 (RECALLED order, Kasting); 3e10 used (GUESS, mid). No CH4 or NH3: nothing alive makes methane here, and abiotic
  // CH4 / NH3 from rock are small and photolysed fast (RECALLED order; set to 0, GAP). Earth-like volcanoes per area for every planet (GUESS, as CO2).
  const fH2 = AIR.H2_VOLC * volc / AIR.H2_ESC, pH2 = fH2 * (pN2 + p);   // R13: volcanic H2 scales with volcano strength
  return { Teq: Teq(A), A, green: Ts - Teq(A), T: Ts, P: pN2 + p + pH2, air: { N2: pN2, CO2: p, H2: pH2, CH4: 0, NH3: 0, CO2max: pMax, CO2kg, Nkg, flux }, thermostat: { state, why } };
}

// ---------------------------------------------------------------- core / mantle / crust
// The iron-lovers sink to the core (shares RECALLED coarse from Earth's: Fe 0.85, Ni 0.95, Co 0.9, S 0.8, Pt 0.99, Au 0.99, Cu 0.4, Pb 0.3,
// Mn 0.3, Cr 0.2: GUESS where not), and the crust takes the elements that melt out first (crust / mantle ratios RECALLED coarse from Earth:
// Rudnick & Gao 2003 over McDonough & Sun 1995, about). O follows the oxides; water stays at the surface.
export const TO_CORE = { Fe: 0.85, Ni: 0.95, Co: 0.9, S: 0.8, Pt: 0.99, Au: 0.99, Cu: 0.4, Pb: 0.3, Mn: 0.3, Cr: 0.2 };
export const CRUST_X = { Al: 3.6, Ca: 2.5, Na: 4, K: 30, Ti: 3.3, Si: 1.4, Mg: 0.12, Fe: 1.0, P: 10, Cr: 0.035, Mn: 0.75, Ni: 0.03, Co: 0.25, Cu: 0.9, Zn: 1.3,
  Sr: 16, Ba: 70, Eu: 7, Pb: 70, Th: 70, U: 65, Cl: 7, S: 1, C: 5, N: 20, Pt: 0.5, Au: 1 };
export function crustOf(bulk) {
  const core = {}, mant = {}; let mc = 0, mm = 0;
  for (const s of TRACK) { if (s === 'O' || s === 'H') continue; const k = TO_CORE[s] || 0; core[s] = bulk[s] * k; mant[s] = bulk[s] * (1 - k); mc += core[s]; mm += mant[s]; }
  const oxO = m => { let o = 0; for (const [s, k] of Object.entries(OXIDE)) o += (m[s] || 0) / mol(s) * k; return (o + (m.Fe || 0) / mol('Fe')) * mol('O'); };   // mantle iron as FeO
  mant.O = Math.min(bulk.O, oxO(mant)); mm += mant.O;
  const crust = {}; let cs = 0; for (const s of TRACK) { if (s === 'O' || s === 'H') continue; crust[s] = (mant[s] || 0) * (CRUST_X[s] ?? 1); cs += crust[s]; }
  crust.O = oxO(crust); cs += crust.O; for (const s of Object.keys(crust)) crust[s] /= cs;
  const nm = x => { const t = Object.values(x).reduce((a, b) => a + b, 0); for (const k of Object.keys(x)) x[k] /= t; return x; };
  return { coreFrac: mc / (mc + mm), core: nm(core), mantle: nm(mant), crust, oxides: oxides(crust) }; }
/** a rock's oxide weight percents from its element mix (the way a geologist writes a rock): SiO2, Al2O3, FeO, MgO, CaO, Na2O, K2O, TiO2 */
export function oxides(x) { const OX = { SiO2: ['Si', 1], Al2O3: ['Al', 2], FeO: ['Fe', 1], MgO: ['Mg', 1], CaO: ['Ca', 1], Na2O: ['Na', 2], K2O: ['K', 2], TiO2: ['Ti', 1] };
  const o = {}; let t = 0; for (const [ox, [s, n]] of Object.entries(OX)) { o[ox] = (x[s] || 0) / (n * mol(s)) * molarMass(ox); t += o[ox]; }
  for (const k of Object.keys(o)) o[k] = +(100 * o[k] / t).toFixed(2); return o; }
/** rock kind from silica (TAS-style boundaries 52 / 63 % SiO2: RECALLED) */
export const rockKind = ox => ox.SiO2 < 45 ? 'ultramafic rock' : ox.SiO2 < 52 ? 'basalt' : ox.SiO2 < 63 ? 'andesite' : 'granite';

export const COSMOS = { G, TRACK, ATOM, SUN, Z_SUN, PRIMORDIAL, SHARE, PER_MSUN, sampleIMF, imfStats, lum, life, teff, remnant, starOf, newYield, deathYields,
  makeCloud, planet, crustOf, oxides, rockKind, diskT, tempOf, uOf, airOf, AIR, boilK, buildingBlocks, reducingShare, BB };
