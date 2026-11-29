// electric.mjs: THE STREET'S ELECTRICS AND OUTDOOR LIGHTS (Studio 56; made Nov 20 2026 by the street builder of team The Service Drop,
// for the Between Messages neighbourhood). GENERIC: stock parts any building or street buys, each on ONE dial, with real numbers, and the
// light maths that says where a lamp's light falls (so a level knows where the dark is). The shelf had none of these
// (studio56.py find: fuse, meter, doorbell, transformer, street, gutter: nothing). A light is a THING with a lamp on a circuit, never a glow.
//
//   breaker(dial)       a plug-in circuit breaker: 15 .. 200 A (the 80 % rule for a continuous load: use())
//   cable(dial)         copper branch-circuit cable (NM): '14AWG' | '12AWG' | '10AWG': ampacity, ohm/km, its breaker
//   triplex(dial)       aluminium triplex service drop (two insulated legs + a bare neutral messenger): '6AWG' .. '1/0AWG'
//   pole(dial)          a wood utility pole, Class 4: '30ft' .. '50ft': length, depth in the ground (10 % + 2 ft), height above
//   transformer(dial)   a pole-top distribution transformer: 10 .. 100 kVA, 7.2 kV to 120/240 V split phase: full-load amps
//   led(dial)           an LED household lamp: '40W-eq' .. '100W-eq' (watts drawn, lumens)
//   streetlight(dial)   a cobra-head street light: 'HPS70' | 'HPS100' | 'HPS150' | 'HPS250': lumens, mounting height
//   flood(dial)         a twin PAR38 motion floodlight: '2x90W' halogen | '2x15W' LED: lumens, beam, sensor range and arc
//   doorbellCam()       a video doorbell: field of view, its night (infrared) range. Its electronics are NOT made (a logged gap)
//   lux(I, d, cos)      illuminance at d metres from a source of intensity I candela (inverse square + cosine)
//   reach(I, E)         how far a source of I candela can light something to E lux (the seen radius)
// SI units throughout (metres, volts, amps, ohms, watts, lumens, candela, lux). Sources per number; "from memory" where not looked up.
const pick = (marks, d) => { const k = Object.keys(marks).filter(x => x !== 'src'); if (typeof d === 'string') { if (!marks[d]) throw new Error('electric: no mark ' + d + '; have ' + k.join(', ')); return [d, marks[d]]; }
  const i = Math.round(Math.max(0, Math.min(1, d ?? 0.5)) * (k.length - 1)); return [k[i], marks[k[i]]]; };
const FT = 0.3048;

export const BREAKERS = { 15: 15, 20: 20, 30: 30, 40: 40, 50: 50, 60: 60, 100: 100, 150: 150, 200: 200, src: 'standard breaker ratings (NEC 240.6 list, from memory)' };
/** a breaker: rating A; use(watts, volts) says the load as a share of the 80 % continuous limit */
export function breaker(dial = 15) { const [, a] = pick(BREAKERS, typeof dial === 'number' && dial > 1 ? String(dial) : dial);
  return { amps: a, continuous: 0.8 * a, use: (W, V = 120) => W / V / (0.8 * a) }; }

export const CABLES = { '14AWG': { amps: 15, ohmKm: 8.28, mm2: 2.08 }, '12AWG': { amps: 20, ohmKm: 5.21, mm2: 3.31 }, '10AWG': { amps: 30, ohmKm: 3.28, mm2: 5.26 },
  src: 'copper AWG resistances at 20 C (standard wire tables); NM cable on 15/20/30 A breakers (NEC 240.4(D))' };
/** copper branch cable: drop(amps, metres) = volts lost (out and back) */
export function cable(dial = '14AWG') { const [name, c] = pick(CABLES, dial); return { name, ...c, drop: (I, m) => 2 * I * c.ohmKm * m / 1000 }; }

export const TRIPLEX = { '6AWG': { amps: 70, ohmKm: 2.21 }, '4AWG': { amps: 95, ohmKm: 1.39 }, '2AWG': { amps: 125, ohmKm: 0.874 }, '1/0AWG': { amps: 165, ohmKm: 0.551 },
  src: 'aluminium conductor resistance = copper x 1.64 (resistivity 2.82e-8 / 1.72e-8); ampacities are typical overhead triplex figures, from memory, NOT a maker\'s sheet' };
/** service drop: drop(amps, metres) on a 240 V leg-to-leg load: the current runs out one leg and back the other (2 x length) */
export function triplex(dial = '2AWG') { const [name, c] = pick(TRIPLEX, dial); return { name, ...c, drop: (I, m) => 2 * I * c.ohmKm * m / 1000, made: { aluminium: 'three conductors, two insulated legs twisted round the bare neutral (the messenger that carries the weight)' } }; }

export const POLES = { '30ft': 30, '35ft': 35, '40ft': 40, '45ft': 45, '50ft': 50, src: 'wood poles by 5 ft; setting depth = 10 % of length + 2 ft (the linemen\'s rule, from memory); southern pine, Class 4 tip 21 in round (ANSI O5.1 table, from memory)' };
export function pole(dial = '40ft') { const [name, ft] = pick(POLES, dial), L = ft * FT, depth = (0.1 * ft + 2) * FT;
  return { name, L, depth, above: L - depth, tip: 21 * 0.0254 / Math.PI, butt: (21 + 0.29 * ft) * 0.0254 / Math.PI, material: 'pine',
    note: 'butt circumference grows ~0.29 in per foot (an even taper, from memory); diameters are circumference / pi' }; }

export const XFMR = { 10: 10, 15: 15, 25: 25, 37.5: 37.5, 50: 50, 75: 75, 100: 100, src: 'standard single-phase pole-top sizes (kVA), from memory' };
/** a pole-top transformer: 7.2 kV primary -> 120/240 V. amps = full-load current on the 240 V side. load(kW) = share of rating */
export function transformer(dial = 25) { const [, kva] = pick(XFMR, typeof dial === 'number' ? String(dial) : dial);
  return { kva, amps240: kva * 1000 / 240, ampsPrimary: kva * 1000 / 7200, load: kW => kW / kva, d: 0.2 + 0.0055 * kva, h: 0.45 + 0.009 * kva,
    note: 'can size (d, h in m) grows with rating: a rough line through 25 kVA ~ 0.35 x 0.7 m, from memory' }; }

export const LEDS = { '40W-eq': { w: 6, lm: 450 }, '60W-eq': { w: 9, lm: 800 }, '75W-eq': { w: 12, lm: 1100 }, '100W-eq': { w: 15, lm: 1600 },
  src: 'A19 LED lamps: the lumen bands are the US "equivalent" labelling (450 / 800 / 1100 / 1600 lm); watts are typical packets (from memory)' };
export function led(dial = '60W-eq') { const [name, m] = pick(LEDS, dial); return { name, watts: m.w, lumens: m.lm, I: m.lm / (4 * Math.PI) }; }

export const STREETLIGHTS = { HPS70: { w: 70, lm: 6400, h: 7.6, ballast: 95 }, HPS100: { w: 100, lm: 9500, h: 9.1, ballast: 130 }, HPS150: { w: 150, lm: 16000, h: 9.1, ballast: 190 }, HPS250: { w: 250, lm: 28000, h: 10.7, ballast: 300 },
  src: 'HPS lamps: 100 W = 9,500 initial lumens (MoDOT lamp data table; also Cooper IES file); 100 W on the 30 ft row (MoDOT); a 100 W Type II full-cutoff cobra head is the residential base case (Rensselaer NLPIP). Others and ballast watts from memory' };
/** a cobra head: full cutoff (nothing above horizontal). I(down) ~ lumens x maintenance / (pi): a Lambert-like spread over the lower half */
export function streetlight(dial = 'HPS100', { maint = 0.7 } = {}) { const [name, m] = pick(STREETLIGHTS, dial);
  return { name, watts: m.ballast, lumens: m.lm, h: m.h, I: m.lm * maint / Math.PI, maint, amps240: m.ballast / 240,
    // intensity toward a point at angle th from straight down: a cosine (Lambertian) spread, cut off past 80 deg (full cutoff)
    Iat: th => th > 80 * Math.PI / 180 ? 0 : m.lm * maint / Math.PI * Math.cos(th) ** 0.6 }; }

export const FLOODS = { '2x90W': { w: 180, lm: 2 * 1300, beam: 30 }, '2x15W': { w: 30, lm: 2 * 1100, beam: 40 },
  src: 'PAR38 halogen 90 W ~1,300 lm flood, PAR38 LED 15 W ~1,100 lm (packet figures, from memory); PIR sensors: ~12 m, 180-240 deg (packet, from memory)' };
export function flood(dial = '2x90W') { const [name, m] = pick(FLOODS, dial), half = m.beam / 2 * Math.PI / 180, I = (m.lm / 2) / (2 * Math.PI * (1 - Math.cos(half)));
  return { name, watts: m.w, lumens: m.lm, beamDeg: m.beam, I, heads: 2, sensor: { range: 12, arcDeg: 180 }, hold: 60,
    Iat: th => th <= half ? I : th <= half * 2 ? I * 0.1 : 0 }; }   // a flood: full inside its beam, a tenth in the spill (one more beam angle), dark past that

export function doorbellCam() { return { fovDeg: 160, irRange: 5, ledLm: 2, watts: 4, made: 'a bought part: camera, infrared LEDs, chime circuit, Wi-Fi radio: NOT made (logged gap)', src: 'video doorbells: ~160 deg wide, night vision ~5 m (product pages, from memory)' }; }

/** illuminance (lux) at distance d (m) from a point source of I candela, the surface turned cos away from it */
export const lux = (I, d, cos = 1) => I * Math.max(0, cos) / Math.max(1e-6, d * d);
/** the distance at which a source of I candela gives E lux face-on (the seen radius) */
export const reach = (I, E) => Math.sqrt(I / E);
/*
 * gives 0.1-0.3 lx and you can already make out a person by it; at 1 lx (four or five full moons) a dark shape on a pavement is plain to
 * anyone looking. Residential walkways are lit to about 5-10 lx (IES, from memory). So: seen at 1 lx, a dial for the level. */
export const SEEN = 1, MOON = 0.2;

/*
 * The dial is the MASS on it (kg). The wire keeps its hung length plus the extra stretch (T - T0)/EA; the shape is blended between a parabola (its own
 * weight) and a V (the point load) by their shares; solved by bisection, then iterated for the stretch. SI units.
 *   wireLoad({ span: 38.1, sag: 1.2, kgPerM: 0.9, EA: 4.5e6, breaking: 29.6e3 }, 9.1) -> { dip, extra, T, share }
 *   dip = the sag at mid-span with it on (m), extra = dip - sag, T = the pull (N), share = T / breaking. */
export function wireLoad({ span: L, sag: s0, kgPerM = 0.3, EA = 2e6, breaking = Infinity }, kg, g = 9.81) {
  const W = kg * g, w = kgPerM * g, len0 = L + 8 * s0 * s0 / (3 * L), T0 = Math.hypot(w * L * L / (8 * s0), w * L / 2); let T = T0, s = s0;   // len0 is its length already stretched by its own weight (T0)
  for (let it = 0; it < 40; it++) { const target = len0 * (1 + T / EA) / (1 + T0 / EA); let lo = 1e-4, hi = L / 2;
    for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2, k = W / (W + w * L), len = L + (1 - k) * 8 * m * m / (3 * L) + k * 2 * m * m / L; if (len > target) hi = m; else lo = m; }
    s = (lo + hi) / 2; const H = (w * L * L / 8 + W * L / 4) / s; T = Math.hypot(H, (W + w * L) / 2); }
  return { dip: s, extra: s - s0, T, share: T / breaking };
}
