

// system". The shelf had no speaker, amplifier or magnet (studio56.py find: nothing). Now it has:
//
//   driver(dial)          a loudspeaker DRIVER (the bought part: steel basket, paper cone, rubber surround, copper voice coil, ferrite
//                         magnet ring), one dial across real sizes: '6.5in' .. '18in' (or 0..1). -> sizes (m), masses (kg) by material,
//                         sensitivity dB (1 W, 1 m), power W, Fs Hz, and parts() = the pieces it is assembled from (for drawing).
//   amplifier(dial)       a power AMPLIFIER (a bought steel box; its circuit is NOT made: logged gap), dial '250W' .. '4000W'.
//   speakerWire(dial)     stranded copper speaker cable, dial by cross-section '1.5mm2' .. '6mm2' (resistance from copper's resistivity).
//   cabinet(driverDial)   the box you build yourself round a driver: plywood panels sized for it (a sealed/ported box of a typical
//                         volume, NOT a tuned design): panels() for building it from 'plywood'.
//   THE SOUND CHECK (pure formulas, every one named):
//     splAt(drv, watts, r, { halfSpace })        on-axis level at r metres: S + 10 log10(W) - 20 log10(r) (+3 dB on a floor/wall)
//     powerLevel(drv, watts)                      sound power level Lw of that driver (half space) from its 1 m level
//     roomLevel(Lw, roomAbsorption)               reverberant level in a room: Lp = Lw + 10 log10(4 / A)   (A in m2 sabins)
//     absorption(surfaces)                        A = sum S_i alpha_i  ({ m2, alpha } list; alphas at low frequency below)
//     massLawTL(kgPerM2, f)                       field-incidence mass law: TL = 20 log10(m f) - 47 dB
//     transfer(L1, { wallTL, wallArea, openArea }, A2)   coupled rooms: L2 = L1 - TL_eff + 10 log10(S / A2) (wall + open door in parallel)
//     plateF11(a, b, h, mat)                      a simply supported pane's lowest mode: f11 = (pi/2) sqrt(D / rho h) (1/a^2 + 1/b^2)
//     cableLoss(wire, metres, ohms)               dB lost in a 2-conductor run into a speaker load (voltage divider)
//     RATTLE                                      the level at which a house rattles (a sourced figure; see below)
// Sources: each number says where it came from; "from memory" when it did not (rule 12).
import { MATERIALS } from './materials.mjs';

const IN = 0.0254;
// ---- DRIVERS: real 18 in figures sourced; the smaller sizes are typical figures NOT sourced to a sheet (said on each) ------------------
export const DRIVERS = {
  '6.5in': { d: 6.5 * IN, sens: 88, watts: 60, fs: 55, coil: 0.025, magnetKg: 0.35, kg: 1.4, src: 'typical home/pro 6.5 in woofer: NOT sourced (from memory)' },
  '10in': { d: 10 * IN, sens: 94, watts: 300, fs: 45, coil: 0.050, magnetKg: 1.2, kg: 4.0, src: 'typical pro 10 in: NOT sourced (from memory)' },
  '12in': { d: 12 * IN, sens: 96, watts: 500, fs: 42, coil: 0.065, magnetKg: 1.8, kg: 6.0, src: 'typical pro 12 in: NOT sourced (from memory)' },
  '15in': { d: 15 * IN, sens: 97, watts: 800, fs: 38, coil: 0.075, magnetKg: 2.5, kg: 9.0, src: 'typical pro 15 in: NOT sourced (from memory)' },
  '18in': { d: 18 * IN, sens: 97, watts: 1000, fs: 34, coil: 0.100, magnetKg: 3.1, kg: 11.9,
    src: 'pro 18 in subwoofer drivers: sensitivity 95-97.6 dB 1W/1m, Fs 32-35.5 Hz, 1000 W rated (Celestion FTR18-4080HDX: 95 dB, 1000 W, Fs 35.5 Hz, ferrite magnet 3.1 kg; B&C 18SW115: 97 dB, Fs 32 Hz, 11.9 kg; B&C 18PZW100: 97.6 dB, 100 mm copper coil, 1000 W nominal); makers\' pages read through a search summary' },
};
const pick = (marks, d) => { const k = Object.keys(marks); if (typeof d === 'string') { if (!marks[d]) throw new Error('loudspeaker: no mark ' + d + '; have ' + k.join(', ')); return [d, marks[d]]; }
  const i = Math.round(Math.max(0, Math.min(1, d ?? 1)) * (k.length - 1)); return [k[i], marks[k[i]]]; };
export function driver(dial = '18in') {
  const [name, m] = pick(DRIVERS, dial), r = m.d / 2, depth = m.d * 0.42;
  // what it is made of (by the materials list): the shares of its weight are the usual split, from memory: magnet ~30%, basket ~35%
  const mass = { 'ferrite magnet': m.magnetKg, steel: m.kg * 0.45, 'printer paper': m.kg * 0.03, rubber: m.kg * 0.03, copper: m.kg * 0.04 };
  mass.steel = m.kg - m.magnetKg - mass['printer paper'] - mass.rubber - mass.copper;
  // its pieces, in its own axes (x = the way it points, out of the box; metres): drawn by any page as boxes + cylinders
  const parts = () => [
    { t: 'cyl', m: 'steel', axis: 'x', p: [-0.004, 0, 0], r: r, len: 0.008, what: 'the basket\'s front flange (stamped steel)' },
    { t: 'cyl', m: 'rubber', axis: 'x', p: [0.002, 0, 0], r: r * 0.97, len: 0.012, what: 'the surround (a rubber roll that lets the cone move)' },
    { t: 'cyl', m: 'printer paper', axis: 'x', p: [-depth * 0.25, 0, 0], r: r * 0.88, cone: r * 0.22, len: depth * 0.5, what: 'the cone (pressed paper pulp)' },
    { t: 'cyl', m: 'printer paper', axis: 'x', p: [0.004, 0, 0], r: r * 0.2, len: 0.01, what: 'the dust cap' },
    { t: 'cyl', m: 'copper', axis: 'x', p: [-depth * 0.55, 0, 0], r: m.coil / 2, len: 0.03, what: 'the voice coil (copper wire on a former, in the magnet gap)' },
    { t: 'cyl', m: 'ferrite magnet', axis: 'x', p: [-depth * 0.78, 0, 0], r: Math.min(r * 0.62, m.coil / 2 + 0.06 * Math.cbrt(m.magnetKg)), len: depth * 0.22, what: 'the magnet ring (strontium ferrite)' },
    { t: 'cyl', m: 'steel', axis: 'x', p: [-depth * 0.93, 0, 0], r: Math.min(r * 0.62, m.coil / 2 + 0.06 * Math.cbrt(m.magnetKg)), len: depth * 0.08, what: 'the back plate (steel)' },
  ];
  return { name, ...m, r, depth, mass, parts, kind: 'GENERIC', what: 'a loudspeaker driver: a coil in a magnet\'s gap pushes a paper cone; the cone pushes the air' };
}
// ---- AMPLIFIERS: a bought box. Class D figures from memory (NOT sourced): ~85% efficient at full power; music averages ~1/8 of rated --------
export const AMPS = { '250W': { w: 250, kg: 4 }, '500W': { w: 500, kg: 5 }, '1000W': { w: 1000, kg: 7 }, '2000W': { w: 2000, kg: 9 }, '4000W': { w: 4000, kg: 12 } };
export function amplifier(dial = '1000W') { const [name, m] = pick(AMPS, dial);
  return { name, watts: m.w, kg: m.kg, units: 2, eff: 0.85, musicFactor: 1 / 8, size: [0.483, 0.089, 0.42], kind: 'GENERIC',   // 19 in rack, 2 units high, 420 mm deep
    src: 'class D: ~85% efficient, music ~1/8 of rated power on average (rules of thumb from memory, NOT sourced); 19 in rack, 1 U = 44.45 mm (the rack standard)',
    draw: (channels = 2) => channels * m.w * (1 / 8) / 0.85,   // average watts from the wall, both channels playing music
    what: 'a power amplifier: wall power in, a strong copy of the music signal out to the speakers. Its circuit is NOT made here (a logged gap): a steel box with its face' }; }
// ---- SPEAKER CABLE: copper. resistivity 1.72e-8 ohm m (annealed copper at 20 C, the standard value; from memory, matches every table) ----
export const RHO_CU = 1.72e-8;
export const WIRES = { '1.5mm2': 1.5e-6, '2.5mm2': 2.5e-6, '4mm2': 4e-6, '6mm2': 6e-6 };
export function speakerWire(dial = '2.5mm2') { const [name, A] = pick(WIRES, dial); return { name, area: A, ohmPerM: RHO_CU / A, kind: 'GENERIC', material: 'copper', d: 2 * Math.sqrt(A / Math.PI) + 0.0016 }; }
export const cableLoss = (wire, metres, ohms) => { const R = 2 * metres * wire.ohmPerM; return { R, dB: 20 * Math.log10((ohms + R) / ohms) }; };
// ---- THE CABINET you build round a driver (plywood, 18 mm): a typical box volume per driver size, NOT a tuned design -----------------------
export function cabinet(dial = '18in', t = 0.018) { const D = driver(dial), w = D.d + 0.10, h = D.d + 0.16, dep = D.depth + 0.25;
  const panels = () => [   // [name, size [x (depth), y, z], centre]: x is the way it faces
    ['front baffle (with the driver hole)', [t, h, w], [dep / 2 - t / 2, 0, 0]], ['back', [t, h, w], [-dep / 2 + t / 2, 0, 0]],
    ['top', [dep, t, w], [0, h / 2 - t / 2, 0]], ['bottom', [dep, t, w], [0, -h / 2 + t / 2, 0]], ['side', [dep, h - 2 * t, t], [0, 0, w / 2 - t / 2]], ['side', [dep, h - 2 * t, t], [0, 0, -w / 2 + t / 2]],
    ['brace', [dep - 2 * t, t, w - 2 * t], [0, 0, 0]] ];
  const vol = (w - 2 * t) * (h - 2 * t) * (dep - 2 * t), ply = panels().reduce((a, [, s]) => a + s[0] * s[1] * s[2], 0);
  return { driver: D, size: [dep, h, w], t, volume: vol, kg: ply * MATERIALS.plywood.density + D.kg, panels, material: 'plywood', kind: 'GENERIC (the recipe; each built box is its room\'s own)' }; }
// ---- THE SOUND CHECK (formulas) ------------------------------------------------------------------------------------------------------
export const splAt = (drv, watts, r, { halfSpace = true } = {}) => drv.sens + 10 * Math.log10(watts) - 20 * Math.log10(r) + (halfSpace ? 0 : 0);   // sensitivity is quoted half-space already for a floor-standing sub (assumed)
export const powerLevel = (drv, watts) => drv.sens + 10 * Math.log10(watts) + 10 * Math.log10(2 * Math.PI);   // Lw = Lp(1 m) + 10 log10(2 pi r^2), half space, r = 1
export const roomLevel = (Lw, A) => Lw + 10 * Math.log10(4 / A);                 // the diffuse-field (reverberant) level, A = total absorption m2
export const ALPHA_LOW = { plaster: 0.10, brick: 0.02, wood: 0.15, glass: 0.18, carpet: 0.10, velvet: 0.10, marble: 0.01, open: 1.0, people: 0.25 };   // absorption coefficients near 63-125 Hz: typical textbook values, from memory (NOT looked up this time)
export const absorption = surfaces => surfaces.reduce((a, s) => a + s.m2 * s.alpha, 0);
export const massLawTL = (kgPerM2, f) => 20 * Math.log10(kgPerM2 * f) - 47;      // field-incidence mass law (standard building-acoustics form)
export function transfer(L1, { wallTL, wallArea = 0, openArea = 0 }, A2) {      // L2 = L1 - TL + 10 log10(S / A2), the wall and the open doorway in parallel
  const tau = wallArea * 10 ** (-wallTL / 10) + openArea * 1.0, S = wallArea + openArea, TLeff = -10 * Math.log10(tau / S);
  return { L2: L1 - TLeff + 10 * Math.log10(S / A2), TLeff, S }; }
export function plateF11(a, b, h, mat = { E: 70e9, nu: 0.22, rho: MATERIALS.glass.density }) {   // glass E 70 GPa, Poisson 0.22: standard values from memory
  const D = mat.E * h ** 3 / (12 * (1 - mat.nu ** 2)); return (Math.PI / 2) * Math.sqrt(D / (mat.rho * h)) * (1 / a ** 2 + 1 / b ** 2); }
export const RATTLE = { dB: 75, f: 31.5, src: 'about 75 dB in the 31.5 Hz band is "house-rattling" (Hoover, as cited in a 2024 Prince William County low-frequency-noise review; read through a search summary). Rattle thresholds vary widely with frequency, mass and how loose the window is (Ochiai and Taya, J. INCE Japan). Used here at 40-50 Hz with a 5 dB margin added (our choice): 80 dB' };
export const RATTLE_AT_BASS = 80;
