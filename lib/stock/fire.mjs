// fire.mjs: FIRE on the Studio 56 shelf (team The Updraft, the builder, Nov 20 2026 night; GENERIC, reuse anywhere).

//
// WHAT IT DOES (rule 13: how fire really works, sources in the studio research notes (not shipped))
//   A solid never burns itself. Heat it and it BREAKS DOWN into gas (pyrolysis); the GAS burns, in the air, a little off the surface:
//   that is why a flame floats above the paper. Fire needs fuel (that gas), air (oxygen) and heat; take one away and it goes out.
//   sheet(room, { material, box }) : a flat thing (a sheet of paper, or the clay control) standing face-on to the camera inside an air2d room.
//     Each cell of it has a temperature, its unburnt mass, char, ash, and a scorch mark. Heat comes from the air touching both faces
//     (convection + the flame's radiation); it goes back into the air. Turn its heat up (.heatEdge(T C) holds its bottom edge on a hot
//     strip, the temperature dial) and watch: it warms, browns, gives off gas, and at its IGNITION point (paper 233 C) it CATCHES.
//     Burning, it holds near its pyrolysis temperature while the flame's heat turns it to gas; the gas burns in the air cells (fuel + oxygen
//     -> heat 15.9 MJ per kg of gas, soot, a flame you see by its own temperature: glow.mjs). It leaves char, the char glows and burns

//   burnAir(room, dt) : the gas burning in the air: wherever fuel gas and oxygen meet in a lit cell.
//   candle({ gramsPerHour }) : a steady small flame (Q from burnt wax x 43 kJ/g), its shape and the temperature of its glowing soot.
//   FUELS : the numbers per material. The clay control is in it: it softens, it never catches.
import { glow, glowOver } from './glow.mjs';
import { airDensity, AIR } from './gas.mjs';
import { molarMass } from './elements.mjs';
const C2K = 273.15, SIGMA = 5.670e-8, RU = 8.314;
export const FUELS = {
  'printer paper': {
    gsm: 80, cp: 1300, ignite: 233,          // C, the autoignition of paper (Fahrenheit 451; Wikipedia "Autoignition temperature", searched; real value varies with pulp, filler, thickness)
    pyrolysisC: 350,                         // surface temperature while it flames (cellulose; from memory, ~300-400 C)
    Lg: 2.5e6,                               // J/kg heat to turn it into gas (heat of gasification; from memory, rough)
    hcGas: 15.9e6,                           // J per kg of the GAS burnt: 13.54 MJ/kg effective for paper (NIST shredded-paper burn) / 0.85 gas share
    volatile: 0.73, char: 0.15, ash: 0.12,   // shares of the sheet: gas / char / mineral filler (copy paper ~10-20% filler; char ~10-20%: from memory + the cellulose char review)
    o2PerKg: 6 * molarMass('O2') / molarMass('C6H10O5'),   // kg oxygen per kg burnt (cellulose C6H10O5 + 6 O2) = 1.1841 from elements.mjs (CIAAW 2024)

    soot: 0.015,                             // kg soot per kg burnt (wood/cellulose, SFPE-style table, from memory)
    charBurnS: 4,                            // s for a cell's glowing char to burn away (steady) once >= 340 C, glowing (afterglow; char glows from ~300-400 C, from memory; a guess, logged)
    scorch: { A: 2.9e11, E: 120e3 },         // browning before it burns: rate A exp(-E/RT), set so it browns in ~10 s at 230 C, ~4 min at 180 C (a duck: logged)
    pyro: { A: 2.8e19, E: 242.4e3 },         // cellulose breaking down (Bradbury-Shafizadeh "active cellulose", from memory): slow below 300 C
    colour: { fresh: '#ece3cc', brown: '#b98a52', dark: '#5f3b22', char: '#1d1713', ash: '#8f8b84' },
    source: 'the studio research notes (not shipped)',
  },
  'modelling clay': {                        // THE CONTROL (rule 14): the same sheet, the same dial, one change: it has no fuel in it
    gsm: 80, cp: 900, ignite: null, softens: [30, 50], volatile: 0, char: 0, ash: 0, colour: { fresh: '#b9a27a' }, source: 'temperature.mjs PHASES (softens 30-50 C)',
  },
  'paraffin wax': { hc: 43e6, ignite: null, note: 'a candle: the wax melts (46-68 C), climbs the wick, boils off and the vapour burns; 43 kJ/g (NPL)', source: 'NPL candle power' },
};
// meanC: the time-averaged temperature of a flame's continuous zone (McCaffrey: constant, slightly below 900 C, searched); the room grid is far
// too coarse to make a 1 mm flame sheet, so a burning cell is held at it (the heat it adds over the burnt gas is counted in ledger.flameHold).
// lfl: a flame only carries into air with at least this mass share of fuel gas (methane's lower limit is 5% by volume ~ 2.8% by mass; pyrolysis
// gas, a mix of CO, H2, CH4 and tars, taken as 3%: from memory, logged).
// sootC: the soot glows hotter than that mean (1200 C in a candle's yellow, searched): 1150 C at the flame's root, 900 C at its tip.
export const FLAME = { meanC: 900, sootRootC: 1150, sootTipC: 900, lfl: 0.03, feedback: 25e3, radiantFraction: 0.3, mixTime: 0.05, maxGasK: 2200, gasEmissivity: 0.1, h: 10 };   // radiant share (from memory, ~0.3 for cellulose), mixing time (s), cap, flame emissivity, film W/m2K

/** a flat sheet standing face-on to the camera in an air2d room. box [x0, y0, x1, y1] in m. */
export function sheet(room, o = {}) {
  const mat = FUELS[o.material ?? 'printer paper'], b = o.box || [0.9, 0.1, 1.11, 0.397], layer = o.layer ?? 0.004;   // layer: the thin air (~4 mm, a warm boundary layer's thickness on a sheet this size, from memory) the sheet's gas and flame live in (m), vs the room slab (room.depth) its heat spreads through
  const [i0, j0] = room.cell(b[0] + 1e-6, b[1] + 1e-6), [i1, j1] = room.cell(b[2] - 1e-6, b[3] - 1e-6), w = i1 - i0 + 1, h = j1 - j0 + 1, n = w * h;
  const m0 = mat.gsm / 1000, Tk = new Float64Array(n).fill(room.T0), m = new Float64Array(n).fill(m0), char = new Float64Array(n), ash = new Float64Array(n), scorch = new Float64Array(n), state = new Uint8Array(n);   // 0 whole, 1 burning, 2 char, 3 ash
  const ledger = { gasOut: 0, burntKg: 0, ignitedAt: null, ignitedEdgeC: null, ignitedCellC: null, maxC: 0, firstCell: null };
  let edgeC = null;
  const s = { layer, i0, j0, w, h, Tk, m, char, ash, scorch, state, mat, ledger, m0, box: b,
    /** the temperature dial: hold the bottom edge on a hot strip at T C (null = off) */
    heatEdge(T) { edgeC = T; },
    /** C of a cell (local a, b) */
    tempC(a, c) { return Tk[a + w * c] - C2K; },
    step(dt, t) {
      lit.clear();
      const dx = room.dx, area = dx * dx / room.depth;    // a cell's face (dx x dx, face-on) spread through the slab the camera sees (room.depth m thick), per metre of depth
      for (let c = 0; c < h; c++) for (let a = 0; a < w; a++) { const k = a + w * c, I = i0 + a, J = j0 + c, n2 = room.id(I, J), Tg = Math.max(room.T[n2], s.flameK ? s.flameK[n2] : 0), Tp = Tk[k];
        const mass = m[k] + char[k] + ash[k]; if (mass <= 0) continue;
        // heat in from the air on both faces: the film + the hot gas's radiation (flame), minus its own glow out to the room
        let q = 2 * FLAME.h * (Tg - Tp) + 2 * FLAME.gasEmissivity * SIGMA * (Tg ** 4 - Tp ** 4) * (Tg > Tp ? 1 : 0) - 2 * 0.9 * SIGMA * (Tp ** 4 - room.T0 ** 4);
        if (edgeC != null && c === 0) q += 150 * (edgeC + C2K - Tp);
        if (s.litNow && s.litNow[n2] && state[k] === 0) q += 2 * FLAME.feedback;   // a flame licking it (both faces)   // the hot strip: contact (h ~ 150 W/m2K, a guess)
        // conduction along the sheet (paper: k 0.05 W/mK, 0.1 mm thick: tiny; it is the air that carries heat up it)
        const kA = 0.05 * 1e-4; for (const [da, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const aa = a + da, cc = c + dc; if (aa < 0 || cc < 0 || aa >= w || cc >= h) continue; q += kA * (Tk[aa + w * cc] - Tp) / (dx * dx); }
        const heatAir = 2 * FLAME.h * (Tp - room.T[n2]);   // the film's share goes into the room's air (W/m2); the flame's heat is counted where the gas burns
        room.heat(I, J, heatAir * area);
        if (state[k] === 0 && mat.ignite != null) {   // whole: warming, browning, a little gas, then CATCH at the ignition point
          scorch[k] = Math.min(1, scorch[k] + dt * mat.scorch.A * Math.exp(-mat.scorch.E / (RU * Tp)));
          const kp = mat.pyro.A * Math.exp(-mat.pyro.E / (RU * Tp)), dm = Math.min(m[k], kp * m[k] * dt);
          m[k] -= dm; gas(I, J, dm * (mat.volatile / (mat.volatile + mat.char)), dt); char[k] += dm * mat.char / (mat.volatile + mat.char);
          Tk[k] += q * dt / (mass * mat.cp);
          if (Tk[k] - C2K >= mat.ignite && room.o2[n2] > 0.15 * 0.276) { state[k] = 1; if (ledger.ignitedAt == null) { ledger.ignitedAt = t; ledger.ignitedEdgeC = edgeC; ledger.ignitedCellC = Tk[k] - C2K; ledger.firstCell = [a, c]; } }
        } else if (state[k] === 1) {                  // burning: held near its pyrolysis temperature, the flame's heat turns it to gas
          q += 2 * FLAME.feedback;                      // its own flame stands on both faces and feeds heat back (wall flames ~20-30 kW/m2, from memory)
          const Tpy = mat.pyrolysisC + C2K; if (Tp < Tpy) { Tk[k] += q * dt / (mass * mat.cp); }
          else { const qn = Math.max(q, 4000), dm = Math.min(m[k], qn / mat.Lg * dt);
            m[k] -= dm; const g = dm * mat.volatile / (mat.volatile + mat.char + mat.ash), ch = dm * mat.char / (mat.volatile + mat.char + mat.ash);
            gas(I, J, g, dt); char[k] += ch; ash[k] += dm - g - ch; Tk[k] = Tpy; }
          if (m[k] <= 1e-6) { state[k] = 2; }
          lightAir(I, J);
        } else if (state[k] === 2) {                  // char: glows and burns away in the air, then ash is left
          const Tc = Tk[k] - C2K; let dq = q;
          if (Tc >= 340 && char[k] > 0) { const dc = Math.min(char[k], m0 * mat.char * dt / mat.charBurnS); char[k] -= dc; dq += 0.8 * dc * 32.8e6 / dt; room.heat(I, J, 0.2 * dc * 32.8e6 / dt * area); }   // carbon 32.8 MJ/kg; glowing (surface) burning keeps most of its heat in the ember (0.8: a guess, logged)
          Tk[k] += dq * dt / Math.max(1e-4, mass * 800);
          if (char[k] <= 1e-7) state[k] = 3;
        } else {                                      // clay control, or ash: just warms and cools
          Tk[k] += q * dt / (mass * (mat.cp || 800));
        }
        ledger.maxC = Math.max(ledger.maxC, Tk[k] - C2K);
      }
      function gas(I, J, kg, dt) { if (kg <= 0) return; ledger.gasOut += kg * dx * dx; room.fuel[room.id(I, J)] += kg / layer; }   // kg/m2 off the face into the thin layer by it (kg/m3)
      function lightAir(I, J) { lit.add(room.id(I, J)); }
    },
    /** what colour each cell is now (its own colour, browned, charred, ashed; with its glow laid over) */
    colours() { const C = mat.colour, out = [];
      for (let k = 0; k < n; k++) { const T = Tk[k] - C2K; let base;
        if (mat.ignite == null) base = C.fresh;
        else if (state[k] === 3 || (m[k] + char[k] < 1e-6)) base = C.ash;
        else if (state[k] === 2) base = C.char;
        else { const sc = scorch[k] + (1 - m[k] / m0) * 3; base = sc < 0.02 ? C.fresh : sc < 0.4 ? mix(C.fresh, C.brown, sc / 0.4) : sc < 0.9 ? mix(C.brown, C.dark, (sc - 0.4) / 0.5) : C.dark; if (state[k] === 1) base = mix(C.dark, C.char, 0.6); }
        out.push(glowOver(base, T)); }
      return out; },
  };
  const lit = new Set(); s.lit = lit;
  return s;
}
const mix = (a, b, k) => { const p = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), A = p(a), B = p(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * Math.max(0, Math.min(1, k))).toString(16).padStart(2, '0')).join(''); };
export { mix as mixHex };

/** the gas burning in the air: in lit cells (touching a burning surface, or next to a cell that burned last step), fuel + oxygen -> heat,
 *  soot. Returns { hrr: Float64Array W/m3 per cell, total W per m of depth }. sheets: the burning things (their lit cells). */
export function burnAir(room, dt, sheets = [], fuelName = 'printer paper', memo = {}) {
  const f = FUELS[fuelName], N = room.T.length, hrr = memo.hrr || new Float64Array(N), lastLit = memo.lastLit || new Uint8Array(N);
  const lit = new Uint8Array(N); for (const s of sheets) for (const n of s.lit) lit[n] = 1;
  for (let j = 0; j < room.ny; j++) for (let i = 0; i < room.nx; i++) { const n = room.id(i, j); if (lit[n]) continue;
    // a flame carries: a cell is lit if a neighbour burned last step and there is gas here to burn
    if (room.fuel[n] > FLAME.lfl * airDensity(room.T[n]) && ((i > 0 && lastLit[n - 1]) || (i < room.nx - 1 && lastLit[n + 1]) || (j > 0 && lastLit[n - room.nx]) || (j < room.ny - 1 && lastLit[n + room.nx]))) lit[n] = 1; }
  let total = 0; hrr.fill(0); const flameK = memo.flameK || new Float64Array(N); flameK.fill(0);
  const layer = sheets[0] ? sheets[0].layer : room.depth, share = layer / room.depth;   // the flame is thin; its heat spreads through the room slab
  for (let n = 0; n < N; n++) { if (!lit[n] || room.fuel[n] <= 0 || room.o2[n] <= 0) { lastLit[n] = 0; continue; }
    const rich = room.fuel[n] >= FLAME.lfl * airDensity(room.T[n]);   // enough gas to hold a flame (below it, the last wisps just burn off)
    const burn = Math.min(room.fuel[n], room.o2[n] / f.o2PerKg) * Math.min(1, dt / FLAME.mixTime);   // kg/m3 of the flame layer this step
    if (burn <= 0) { lastLit[n] = 0; continue; }
    room.fuel[n] -= burn; room.o2[n] -= burn * f.o2PerKg * share; room.soot[n] += burn * f.soot * share;
    const Q = burn * f.hcGas;                            // J per m3 of flame layer
    hrr[n] = Q / dt; total += Q / dt * room.dx * room.dx * share;   // W per metre of room slab
    const rho = airDensity(room.T[n]); room.T[n] = Math.min(FLAME.maxGasK, room.T[n] + share * (1 - FLAME.radiantFraction) * Q / (rho * AIR.cp));
    if (rich) flameK[n] = FLAME.meanC + C2K;                       // what the sheet feels where its flame stands (McCaffrey's mean, see FLAME)
    lastLit[n] = rich ? 1 : 0; }
  memo.flameK = flameK; for (const s of sheets) s.flameK = flameK;
  // the soot's glow temperature: hottest where the gas burns hardest (the root), cooling to the tip
  const sootC = memo.sootC || new Float64Array(N); let hm = 0; for (let n = 0; n < N; n++) hm = Math.max(hm, hrr[n]);
  for (let n = 0; n < N; n++) sootC[n] = hrr[n] > 0 ? FLAME.sootTipC + (FLAME.sootRootC - FLAME.sootTipC) * Math.sqrt(hrr[n] / hm) : 0;
  memo.sootC = sootC; memo.litNow = lastLit;
  memo.hrr = hrr; memo.lastLit = lastLit; return { hrr, total, sootC, memo };
}

/** a candle: a steady small laminar flame. gramsPerHour of wax burnt (a taper ~6 g/h, NIST/NPL range); returns its heat, height and
 *  its zones from the wick up, each with the temperature of what glows there (soot) so glow() colours it. Drawn, not simulated:
 *  a candle flame is ~4 cm tall, far below the room grid. */
export function candle(o = {}) {
  const gph = o.gramsPerHour ?? 6, Q = gph / 3600 * FUELS['paraffin wax'].hc / 1000;   // W  (6 g/h -> 72 W)
  const L = 0.045 * (Q / 80);                                                          // m: a laminar flame's height grows with its fuel flow (Roper); ~4.5 cm at 80 W (from memory)
  const W = L * 0.28;                                                                  // widest, m (a taper flame is ~1/4 as wide as tall; one look, from memory)
  // the soot's temperature up the flame (z = 0 wick top .. 1 tip): soot forms in the dark core, glows from ~1100 C, the hottest band
  // 1300-1400 C (ACS / Bristol pages: 1200 C in the yellow, 1400 C at the edge), and cools as it burns out at the tip
  const sootT = z => z < 0.18 ? 0 : z < 0.3 ? 1100 + (z - 0.18) / 0.12 * 200 : z < 0.65 ? 1300 + (z - 0.3) / 0.35 * 80 : z < 0.88 ? 1380 - (z - 0.65) / 0.23 * 230 : 1150 - (z - 0.88) / 0.12 * 500;
  const halfWidth = z => W / 2 * Math.pow(Math.sin(Math.PI * Math.min(1, Math.max(0, z)) ** 0.75), 0.9) * (z < 0.5 ? 1 : 1 - 0.25 * (z - 0.5));
  return { Q, L, W, gramsPerHour: gph, sootT, halfWidth, blueBase: { to: 0.22, colour: '#2f6bd0', why: 'CH and C2 radicals light the base blue (chemistry, not heat: no soot there yet)' },
    darkCore: { to: 0.32, why: 'wax vapour, ~600-800 C, too cool and too sooty-free to glow' },
    colourAt(z) { const T = sootT(z); return T > 0 ? glow(T, { emissivity: 'soot' }).hex : null; } };
}

// The grid holds a burning cell at McCaffrey's mean, so the sim's flame is steady. Real flames PUFF: a ring vortex forms at the base,
// rolls up, necks the flame and sheds its top as a blob, over and over, at a rate set by the size of the fire (sources:
// Trefethen & Panton 1990 and Cetegen & Ahmed 1993, f = ~1.5 D^-1/2 Hz, D in m: via arXiv 1803.10400 "Flickering of buoyant diffusion
// flames: a vortex dynamics revisit"; another paper lists the constant as 1.5 (Malalasekera), 1.6 (Cetegen-Ahmed), 1.68 (McCaffrey)).
// A sheet 0.21 m wide puffs at ~3.3 Hz. Candles: ONE candle in still air burns steady; three or more bundled oscillate at ~10 Hz
// (Kitahata et al. 2009, via secondary citations), 10-12 Hz (Chen et al.), frequency ~ d^-1/2 (Araya, Ito, Kitahata).
export const FLICKER = { k: 1.5, kRange: [1.5, 1.68], candleBundleHz: 10, contFrac: 0.4, tipC: 780, swing: 0.3, puffC: 900, puffK: 0.25,   // tipC/puffC: the builder's soot tip 900 C (FLAME.sootTipC) is where a puff breaks off; the very tip just under 800 (dull red)
  source: 'the gases research notes (kept with the studio, not shipped)' };
/** puffing frequency (Hz) of a buoyant flame whose base is D m across */
export function puffHz(D) { return FLICKER.k / Math.sqrt(Math.max(0.005, D)); }
/** one flame tongue at time t: L = the sim's mean flame height (m), D = its base width (m), U = the plume speed there (m/s).
 *  Returns { f, H (its height now, m), T(z) soot temperature at height z (C), dx(z) its sideways lick (m), shed (true on the frame a
 *  puff breaks off) }. Continuous zone (lower contFrac of it) holds the root heat (McCaffrey: constant mean in the continuous zone),
 *  then it cools to tipC at its tip. phase0 lets columns of one fire lag a little. */
export function tongue(t, { L, D, U = 2, Troot = FLAME.sootRootC, phase0 = 0 }) {
  const f = puffHz(D), th = 2 * Math.PI * f * t + phase0, H = L * (1 - FLICKER.swing / 2 + FLICKER.swing * (0.5 + 0.5 * Math.sin(th)));
  const lam = Math.max(0.1, U) / f;   // the neck travels up at the plume's speed: one wavelength per puff
  return { f, H, phase: th,
    T: z => z > H ? 0 : z < FLICKER.contFrac * H ? Troot : Troot - (Troot - FLICKER.tipC) * ((z / H - FLICKER.contFrac) / (1 - FLICKER.contFrac)),
    dx: z => 0.08 * D * Math.sin(2 * Math.PI * (f * t - z / lam)) * Math.min(1, z / Math.max(1e-6, H)) };
}
/** a shed puff's soot temperature after age s: it cools in the plume (gone below the Draper point within ~1 puff period: McCaffrey's
 *  intermittent zone ends ~2.5x the continuous one). tau chosen so puffC -> 525 C in one period at f (a duck, logged). */
export function puffC(age, f) { const tau = (1 / f) / Math.log((FLICKER.puffC - 20) / (525 - 20)); return 20 + (FLICKER.puffC - 20) * Math.exp(-age / tau); }

// CURL: burnt paper shrinks and curls. Shrinkage is uneven (black char - yellow - white gradient with heterogeneous shrinkage in filter
// paper during flame spread: Sci. Rep. 2018, burned rag paper); one side shrinking more than the other bends the sheet. No measured
// shrink % for paper was found: the only number is 20-60% for heat-treated cellulose shreds (a patent): shrink 0.2 is its LOW end (a gap).
// curl: how much narrower a curled row looks face-on (its edges roll toward the camera or away: cos of the roll), curlS: seconds to curl.

export const CHAR_CURL = { shrink: 0.2, curl: 0.15, curlS: 1.5, breakP: 0.6, breakS: [0.5, 3.0] };
/** how fast a flat flake (areal density gsm g/m2) falls in still air, flat side down: v = sqrt(2 sigma g / (rho Cd)), Cd 1.17 for a flat
 *  plate broadside (textbook, from memory). Ash of 80 gsm copy paper (12% filler = 9.6 g/m2): ~0.37 m/s, so a 2 m/s plume carries it
 *  UP and a dying 0.2 m/s plume lets it fall. */
export function settleSpeed(gsm, Cd = 1.17, rho = 1.204) { return Math.sqrt(2 * gsm / 1000 * 9.81 / (rho * Cd)); }
