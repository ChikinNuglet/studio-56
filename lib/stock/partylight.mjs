
// GENERIC: stock parts people buy for any party, each on one dial, each with real numbers. The shelf had none of these (studio56.py find:

// gods sake": the house lit up, party lights, colour, movement. A light here is a THING with a lamp and a wire, never a painted glow.
//
//   lamp(dial)        a plain incandescent bulb (glass envelope, tungsten filament, brass cap): '15W' .. '100W'
//   parCan(dial)      a PAR can (spun steel can, a sealed-beam lamp, a gel frame): '300W' .. '1000W'; beam angle by lamp; beam(r) = the
//                     radius of its pool at r metres
//   movingHead(dial)  a bought moving-head light (yoke + head, a discharge lamp): '250W' | '575W'; its electronics: NOT made (a gap, like the amp)
//   mirrorBall(dial)  a mirror ball: mirror-glass tiles glued on a light core, turned by a small motor: 0.2 .. 1.0 m; tiles(), flecks(r)
//   festoon(dial)     a string of lamps on a twin rubber cable, lampholders at a spacing: dial = metres of string (5 .. 50)
//   balloon(dial)     a latex balloon: '9in' .. '36in'; lift(gas) says if it floats (helium) or sits (air)
//   streamer(dial)    a crepe-paper streamer: width 25 .. 50 mm
// Sources: "from memory" where nothing was looked up (rule 12). Nothing here is a look; flat colour + dark ink is the page's job.
import { MATERIALS } from './materials.mjs';
const pick = (marks, d) => { const k = Object.keys(marks); if (typeof d === 'string') { if (!marks[d]) throw new Error('partylight: no mark ' + d + '; have ' + k.join(', ')); return [d, marks[d]]; }
  const i = Math.round(Math.max(0, Math.min(1, d ?? 1)) * (k.length - 1)); return [k[i], marks[k[i]]]; };
const rad = deg => deg * Math.PI / 180;

export const LAMPS = { '15W': { w: 15, lm: 110, d: 0.045 }, '25W': { w: 25, lm: 220, d: 0.05 }, '40W': { w: 40, lm: 415, d: 0.06 }, '60W': { w: 60, lm: 710, d: 0.06 }, '100W': { w: 100, lm: 1340, d: 0.06 },
  src: 'incandescent GLS lamps: lumens are the usual packet figures, from memory (about 10-14 lm/W)' };
export function lamp(dial = '25W') { const [name, m] = pick(Object.fromEntries(Object.entries(LAMPS).filter(([k]) => k !== 'src')), dial);
  return { name, watts: m.w, lumens: m.lm, d: m.d, amps240: m.w / 240, made: { glass: 'envelope', tungsten: 'filament (not on the shelf: inside the bought bulb)', brass: 'cap (a logged gap: no brass)' } }; }

export const PARS = { '300W': { w: 300, d: 0.14, len: 0.30, kg: 2.0, beam: 10 }, '500W': { w: 500, d: 0.18, len: 0.36, kg: 2.6, beam: 12 }, '1000W': { w: 1000, d: 0.203, len: 0.40, kg: 3.2, beam: 12 },
  src: 'PAR56/PAR64 cans: a PAR64 lens is 8 in (64/8), 1000 W; narrow-spot lamp ~12 deg beam (from memory)' };
export function parCan(dial = '1000W', { lampBeam } = {}) { const [name, m] = pick(Object.fromEntries(Object.entries(PARS).filter(([k]) => k !== 'src')), dial), beam = lampBeam ?? m.beam;
  return { name, watts: m.w, lens: m.d, len: m.len, kg: m.kg, beamDeg: beam, beam: r => m.d / 2 + r * Math.tan(rad(beam / 2)), amps240: m.w / 240,
    made: { steel: 'spun can + yoke', glass: 'sealed-beam lamp', 'printer paper': 'stand-in for the gel (a coloured filter: polyester film, not on the shelf)' } }; }

export const HEADS = { '250W': { w: 250, size: [0.32, 0.5, 0.26], kg: 15, beam: 14 }, '575W': { w: 575, size: [0.42, 0.62, 0.34], kg: 28, beam: 16 },
  src: 'typical moving heads (yoke + head, discharge lamp): sizes and weights from memory' };
export function movingHead(dial = '250W') { const [name, m] = pick(Object.fromEntries(Object.entries(HEADS).filter(([k]) => k !== 'src')), dial);
  return { name, watts: m.w + 150, size: m.size, kg: m.kg, beamDeg: m.beam, beam: r => 0.06 + r * Math.tan(rad(m.beam / 2)), amps240: (m.w + 150) / 240, gap: 'the head\'s motors and electronics are bought, not made (logged gap)' }; }

// a mirror ball: square mirror tiles (2 mm mirror glass) on a light core (expanded polystyrene, not on the shelf: a stand-in of pine
// laths is the honest build here: a wooden ball frame); a 1 rpm motor. Each tile throws one fleck of the pinspot's light.
export function mirrorBall(dial = 0.5, { tile = 0.02 } = {}) { const d = typeof dial === 'number' && dial > 1.5 ? dial / 100 : (typeof dial === 'number' ? (dial <= 1 && dial >= 0.2 ? dial : 0.2 + Math.max(0, Math.min(1, dial)) * 0.8) : 0.5);
  const area = Math.PI * d * d, n = Math.round(area / (tile * tile)), glass = MATERIALS['glass']?.density ?? 2500, kgTiles = area * 0.002 * glass;
  return { d, tile, tiles: n, kgTiles: +kgTiles.toFixed(2), kg: +(kgTiles * 1.6).toFixed(2), rpm: 1,
    // a fleck's size on a surface r metres away: the tile's size spread by the pinspot's own angle (a 6 deg pinspot: from memory)
    fleck: r => tile + r * Math.tan(rad(6) / 2) * 2,
    src: 'mirror balls: 20 mm tiles on 0.3-1 m balls, 1-2 rpm motors (from memory); glass density from materials.mjs' }; }

export function festoon(metres = 12, { every = 0.5, bulb = '15W' } = {}) { const L = lamp(bulb), n = Math.floor(metres / every) + 1;
  // twin rubber cable, 1.5 mm2 copper each core (from memory: a usual festoon cable): kg per metre ~0.12
  return { metres, every, n, watts: n * L.watts, amps240: n * L.watts / 240, kg: +(metres * 0.12 + n * 0.03).toFixed(2), bulb: L,
    sag: (span, tension = 40) => { const w = (metres * 0.12 + n * 0.03) / metres * 9.81; return w * span * span / (8 * tension); },   // a shallow catenary's sag (m) at a tension in N
    made: { copper: 'two cores', rubber: 'the sheath + lampholders', glass: 'the lamps' } }; }

export const BALLOONS = { '9in': 0.23, '11in': 0.28, '16in': 0.40, '36in': 0.90 };
export function balloon(dial = '11in') { const [name, d] = pick(BALLOONS, dial), r = d / 2, V = 4 / 3 * Math.PI * r ** 3,
    skin = 4 * Math.PI * r * r * 0.000013 * 920;   // latex ~0.013 mm thick when blown (an 11 in balloon weighs ~3 g: from memory; the first try used 0.1 mm and the test caught it: 23 g, it sank), rubber ~920 kg/m3
  // lift: (air 1.20 - gas) kg/m3 x volume; helium 0.166 kg/m3 (at 20 C; from memory)
  return { name, d, V, skinKg: +skin.toFixed(4), lift: (gas = 'helium') => +(V * (1.204 - (gas === 'helium' ? 0.166 : 1.204 * 1.01)) - skin - 0.0005).toFixed(4),
    made: { rubber: 'the latex skin', cotton: 'the ribbon (stand-in: a string)' } }; }

export function streamer(widthMM = 40) { const w = Math.max(25, Math.min(50, widthMM)) / 1000; return { w, gsm: 32, kgPerM: +(w * 0.032).toFixed(5), made: { 'printer paper': 'crepe paper stands in (no crepe on the shelf)' } }; }
