// powerroom.mjs: THE POWER ROOM, Studio 56's energy source (shelf piece; GENERIC: any room, house or machine that needs power).

// The job folder keeps its own runner (the studio research notes (not shipped) + run.sh), which now calls this file.
//
// WHAT IT DOES
//   You give it the structure and the fuel. Fire -> boiler drum -> steam jet -> impulse wheel (a governor holds ~15,000 rpm) -> generator
//   (Faraday) -> current in a copper loop -> lamps lit by their real current. Waste goes back in: condensate returned, an economiser warms
//   the feed water, unburnt char is raked back. Optional loops: CAPTURE (air preheater, lagging, the warm tank dries the wood), PV (panels
//   round the lamps turn their light back to power), TPV (a coated panel facing the fire).
//   THE TINY STAR (STAR=on): one store loaded once that feeds itself by balance (a damper on the boiler pressure) until it runs out.
//   THE AIR LOOP (CELL > 0): a share of the lamps' power runs a seawater cell that turns the smoke's CO2 into stone, which becomes more filters.
//   THE BOX (MATCH=on, RELAYGATE=relay): a match lights 1 g of kindling, two relays on the generator's volts run a gate.
//
// THE DIALS (each one plain; strings like the env, or numbers / booleans):
//   WOOD kg/h (the heat dial, 2.5)   HOURS (world time, 3)   LAMPS (60W-eq LEDs, 30)   LOOPS on|off   DT step s (0.01)   FUEL wood|wax|patch
//   CAPTURE / PV / TPV on   STAR on + STORE kg   CELL 0..1   MATCH on   RELAYGATE relay   REC 'startSec,durSec;...' (replay windows)
//
// ITS RULES
//   - Nothing is painted: a lamp's light is the current through it. No energy is written in: everything comes from the fuel.
//   - Lumped parts (one temperature for the drum, not every flame). Every number has its source or is marked ESTIMATE in the line
//     (sources: the studio research notes (not shipped)). Steam: Antoine both ranges, Watson latent heat, choked nozzle n = 1.135.

//     against FUEL=patch, same fuel every run.
//
// ITS ENERGY BOOKS (always on, in every result): energy in (fuel) = energy out (flue, ash, drum losses, vented steam, condenser, friction,

//   result.books.unaccountedPct must be 0.000 (it was in every run so far). The air loop keeps carbon books too: caught + in the air = made.
//
// HOW TO TEST WITH IT
//   import { powerRoom, summary } from '<stock>/powerroom.mjs';  const r = powerRoom({ HOURS: 3, LOOPS: 'off' });  r.books.unaccountedPct
//   Bench test: node lib/stock/control/powerroom-test.mjs (books balance in every mode; a 5x finer step gives the same answer;
//   the waste loops give more light per kg; the star runs out; the same dials give the same result twice). ~1 min.
//   Cost: ~0.03-0.1 Mac ms per world second (120 world hours in ~12 s): cheap. The wall meter is in result.meter.
//   Things it does NOT model (logged ducks): lamps as resistors; TPV 15%, LED light share 35%, boiler/flue/preheater shares are ESTIMATES.

/** the env-style dials, with booleans turned into on/off and numbers kept */
function norm(d) { const o = {}; for (const [k, v] of Object.entries(d || {})) o[k] = v === true ? (k === 'RELAYGATE' ? 'relay' : 'on') : v === false ? 'off' : v; return o; }

/** run the power room with these dials; returns the full result (books, series, ledger, star, air, relay gate, replay) */
export function powerRoom(dials = {}) {
  const env = norm(dials), WOOD = +(env.WOOD || 2.5), HOURS = +(env.HOURS || 3), LAMPS = +(env.LAMPS || 30), LOOPS = (env.LOOPS || 'on') === 'on', DT = +(env.DT || 0.01);
  const CAPTURE = env.CAPTURE === 'on', PV = env.PV === 'on', TPV = env.TPV === 'on';
  const STAR = env.STAR === 'on', STORE = +(env.STORE || 1000), P_AIM = 7.5e5;

  const CELL = +(env.CELL || 0), CFRAC = { wood: 0.4, wax: 0.85, patch: 0.73 };   // kg carbon per kg fuel (wood ~50% C dry x 0.8; wax/PE CH2: 12/14; patch 0.85 x 12/14: worked out here)
  const J_PER_KG_CO2 = 2 * 96485 * 2.5 / 0.044;   // 2 hydroxides per CO2, ~2.5 V a cell per electron (ESTIMATE): ~11 MJ of electricity per kg CO2
  const H2_BACK = 286e3 / (2 * 96485 * 2.5);      // the cathode also makes hydrogen: 286 kJ/mol burnt back in the fire = ~59% of the cell's power returns as heat
  const SEA_PER_KG_CO2 = 1 / (0.044 * 0.0632), CARB_PER_KG_CO2 = (0.0102 * 100 + 0.053 * 84) / 0.0632 / 44;   // seawater Ca 0.41 + Mg 1.29 g/kg (recalled): ~360 kg sea per kg CO2; ~1.97 kg carbonate per kg CO2
  const FILTER_KG = 10, K_FILTER = 0.08;   // a filter block = 10 kg of flue stone; the tower's catch of what the alkali allows: 1 - exp(-k (1 + filters)) (ESTIMATE shape)
  const MATCH = env.MATCH === 'on', MATCH_J = 1000, KINDLING = { kg: 0.001, cp: 1300, ignite: 233, hc: 13.5e6 };

  // They run ONLY on the generator's volts: a 120 V relay pulls in at 75% (90 V) after ~10 ms, drops out below 15% (common relay specs, recalled, ESTIMATE); coil ~1.5 W each; the gate's motor ~20 W while open.
  const REC = (env.REC || '').split(';').filter(Boolean).map(w => w.split(',').map(Number)), rec = [];   // replay windows: 'startSec,durSec;...' recorded every 0.1 s
  const RELAYGATE = env.RELAYGATE === 'relay', RELAY = { pullIn: 90, dropOut: 18, tIn: 0.010, tOut: 0.005, coilW: 1.5 }, GATE_W = 20;
  const now = () => Number(process.hrtime.bigint()) / 1e6;   // the wall meter's clock (Mac milliseconds)
  // ---- the pieces, real numbers (sources in STUDIO-CHECK.md) ----
  const FUELS = { wood: 15.5e6, wax: 43e6, patch: 36.2e6 };
  const FUEL = env.FUEL || 'wood', HV = FUELS[FUEL];
  const BURN = 0.9, RAKE = LOOPS ? 0.8 : 0;   // share burnt on the grate; share of the fallen char raked back each pass (the rest is ash, lost)
  const TO_DRUM = 0.6;                // share of the fire's heat through the drum wall (a simple fire-tube boiler, ESTIMATE); the rest leaves in the flue
  const ECON = LOOPS ? 0.3 : 0;       // share of the flue heat the economiser coil gives back to the feed water (ESTIMATE)
  const cW = 4186, STEEL = { m: 60, c: 490 };   // water J/kgK (shelf); drum steel 60 kg, 490 J/kgK (steel c from memory)
  const UA = CAPTURE ? 1.5 : 4;       // W/K drum to the room through its lagging (ESTIMATE); CAPTURE: thicker lagging
  const AIRPRE = CAPTURE ? 0.1 : 0;   // CAPTURE: an air preheater gives this share of the remaining flue heat back to the fire (vendor: up to ~1.8 points of efficiency; ESTIMATE)
  const DRY = CAPTURE ? 0.27e6 : 0;   // CAPTURE: J per kg of wood the warm tank puts in by drying it 20% -> 10% moisture (worked out here from net heat: dry wood 18.5 MJ/kg, water 2.44 MJ/kg); only when the tank is above 40 C
  const TPV_VIEW = TPV ? 0.1 : 0, TPV_EFF = 0.15;   // TPV: the coated panel sees 10% of the fire's heat (ESTIMATE); turns 15% of it to power (ESTIMATE: record 29% at 1207 C, a wood fire is cooler); the rest heats the water it is cooled by
  const PV_CATCH = PV ? 0.7 : 0, LED_LIGHT = 0.35, PV_EFF = 0.23;   // PV: panels round the lamps catch 70% of their light; an LED puts out ~35% of its watts as light (recalled, ESTIMATE); GaInP 23.1% under white LED (NIST 2021)
  const MOTOR = 0.9;                  // all the extra power drives a small motor on the wheel's shaft (90%, ESTIMATE)
  const R = 461.5, N = 1.135;         // water vapour gas constant; wet-steam expansion exponent (Zeuner, textbook)
  const P_COND = 101325, T_COND = 100;   // the condenser is open to the room: it works at 1 atm
  const P_SAFE = 8e5;                 // safety valve lifts at 8 bar absolute
  const A_NOZ = 2.8e-6, CD = 0.95, NOZ_LOSS = 0.1;   // nozzle throat 1.9 mm across; discharge coeff; 10% loss in the jet (a guess, marked)
  const WHEEL = { r: 0.25, m: 7.7, b: 2e-4 };   // steel disc 0.5 m across, 5 mm thick (7.7 kg); bearing drag torque b*w (ESTIMATE)
  const J = 0.5 * WHEEL.m * WHEEL.r ** 2;
  const GEN = { turns: 20, area: 0.01, B: 0.385, wireOhmPerM: 0.0871 };   // coil 10x10 cm, 20 turns of 0.5 mm copper; ferrite C8 0.385 T
  const kGen = GEN.turns * GEN.area * GEN.B, R_COIL = GEN.turns * 0.4 * GEN.wireOhmPerM;
  const R_WIRE = 2 * 10 * 8.28 / 1000;   // 10 m run of 14AWG copper there and back (electric.mjs: 8.28 ohm/km)
  const LAMP = { w: 9, lm: 800, v: 120 }, R_LAMP = LAMP.v ** 2 / LAMP.w;   // 60W-eq LED taken as its rated resistance (a duck, logged)
  const W_SET = 1600;                 // the governor holds the wheel near 1600 rad/s (~15,000 rpm: small steam wheels run that fast)
  // ---- steam physics ----
  const psat = T => 133.322 * 10 ** (T < 99 ? 8.07131 - 1730.63 / (233.426 + T) : 8.14019 - 1810.94 / (244.485 + T));   // Antoine, both ranges
  const Lv = T => 2257e3 * Math.pow(Math.max(0, (647.1 - (T + 273.15)) / (647.1 - 373.15)), 0.38);   // Watson's rule from 100 C
  function nozzle(P1, T1, open) {     // steam through the throat: choked below 0.58 of the drum pressure (ideal-gas, n = 1.135, worked out here)
    if (P1 <= P_COND || open <= 0) return { m: 0, v: 0 };
    const TK = T1 + 273.15, r = P_COND / P1, rc = Math.pow(2 / (N + 1), N / (N - 1)), rr = Math.max(r, rc);
    const flux = P1 * Math.sqrt(2 * N / ((N - 1) * R * TK) * (Math.pow(rr, 2 / N) - Math.pow(rr, (N + 1) / N)));
    const dh = N / (N - 1) * R * TK * (1 - Math.pow(r, (N - 1) / N));   // all the way down to the condenser
    return { m: CD * A_NOZ * open * flux, v: Math.sqrt(2 * (1 - NOZ_LOSS) * dh) };
  }
  // ---- the world's state ----
  const S = { lit: !MATCH, kindling: MATCH ? 'match struck' : 'none', relA: 0, relB: 0, tA: 0, tB: 0, gate: false, relayW: 0, store: STAR ? STORE : Infinity, feed: STAR ? 3 : WOOD, t: 0, T: 20, mw: 40, char: 0, w: 0, valve: 1, tank: { m: 300, T: 20 }, airBack: 0, lampElec: 0, h2Back: 0, filters: 0, stone: 0 };
  const L = { wood: 0, fire: 0, toDrum: 0, econBack: 0, charBack: 0, flueLost: 0, ashLost: 0, drumLost: 0, vented: 0, makeup: 0, condenser: 0, jet: 0, shaft: 0, friction: 0, elec: 0, coil: 0, wire: 0, light: 0, lampHours: 0, steamKg: 0, cellElec: 0, cellToSea: 0, h2Back: 0, co2Made: 0, co2Caught: 0, seaKg: 0, airBack: 0, dryBack: 0, tpvElec: 0, pvElec: 0, motorLoss: 0 };
  const U0 = (S.mw * cW + STEEL.m * STEEL.c) * S.T;
  const series = [], meter = []; let lastMeter = now(), wallStart = now();
  function step(h) {
    // the fire: our wood in, plus char raked back
    if (STAR) { const P0 = psat(S.T); S.feed += ((P0 < P_AIM ? 4 : Math.max(0, 4 * (1 - (P0 - P_AIM) / 1e5))) - S.feed) * Math.min(1, h / 120); }   // the star's balance: the damper opens when the pressure sags, closes as it climbs (a 2-minute lag)
    if (!S.lit) { const need = KINDLING.kg * KINDLING.cp * (KINDLING.ignite - 20); S.kindling = MATCH_J >= need ? 'kindling caught' : 'match too small'; if (MATCH_J >= need) { S.lit = true; L.wood += MATCH_J + KINDLING.kg * KINDLING.hc; S.airBack += (MATCH_J + KINDLING.kg * KINDLING.hc) / h; } }   // the match lights the kindling, the kindling lights the fuel
    if (!S.lit) S.feed = 0;
    const woodKg = Math.min(S.store, S.feed / 3600 * h); S.store -= woodKg; const _unused = 0, burnt = woodKg * BURN, fallen = woodKg - burnt;
    const back = S.char * RAKE * h / 60;   // a rake pass a minute
    S.char += fallen - back - (S.char * (1 - RAKE) * h / 600);   // char not raked back crumbles to ash in ~10 minutes
    L.ashLost += S.char * (1 - RAKE) * h / 600 * HV; L.wood += woodKg * HV;
    const dry = DRY && S.tank.T > 40 ? woodKg * DRY : 0; S.tank.T -= dry / (S.tank.m * cW); L.dryBack += dry; L.condenser -= dry;   // the tank's warmth dries the wood
    const Qfire = (burnt + back) * HV / h + S.airBack + S.h2Back + dry / h; L.h2Back += S.h2Back * h; L.charBack += back * HV; L.fire += Qfire * h; L.airBack += S.airBack * h;
    const Qtpv = TPV_VIEW * Qfire, tpvW = TPV_EFF * Qtpv; L.tpvElec += tpvW * h;
    const Qdrum = TO_DRUM * Qfire - tpvW, Qflue = Qfire * (1 - TO_DRUM), Qecon = ECON * Qflue;
    L.toDrum += Qdrum * h;
    // steam out through the governor's valve to the wheel
    const P = psat(S.T); S.valve += ((S.w < W_SET ? 1 : Math.max(0, 1 - (S.w - W_SET) / 200)) - S.valve) * Math.min(1, h / 0.5);
    const jet = nozzle(P, S.T, S.valve), vent = P > P_SAFE ? 2e-8 * (P - P_SAFE) : 0;   // the safety valve, proportional
    const mOut = jet.m + vent;
    // feed water back in to hold the level: condensate (100 C) if the loop is on, else cold makeup from the tank; then the economiser warms it
    const mFeed = mOut, Tfeed0 = LOOPS ? T_COND : S.tank.T;
    const Tfeed = mFeed > 0 ? Math.min(S.T, Tfeed0 + Qecon / (mFeed * cW)) : S.T;
    const econUsed = mFeed > 0 ? (Tfeed - Tfeed0) * mFeed * cW : 0;
    L.econBack += econUsed * h; S.airBack = AIRPRE * (Qflue - econUsed); L.flueLost += (Qflue - econUsed - S.airBack) * h;   // economiser heat the feed could not take goes up the flue
    // the drum's energy: heat in, steam out (latent + sensible above the feed), losses through the lagging
    const Qloss = UA * (S.T - 20); L.drumLost += Qloss * h;
    const hOut = Lv(S.T) + cW * (S.T - Tfeed0);   // what each kg of steam carries, counted from the water it came back as
    const dU = Qdrum - mOut * Lv(S.T) - mFeed * cW * (S.T - Tfeed) - Qloss;
    S.T += dU * h / (S.mw * cW + STEEL.m * STEEL.c);
    L.vented += vent * hOut * h; L.steamKg += jet.m * h;
    // the wheel: impulse torque from the jet, the generator's Lenz drag, the bearings
    const u = S.w * WHEEL.r, tq = jet.m * 1.9 * Math.max(0, jet.v - u) * WHEEL.r;
    const emf = kGen * S.w, Rrelay = S.relayW > 0 ? 120 * 120 / S.relayW : 1e12, Rlamps = LAMPS > 0 ? R_LAMP / LAMPS : 1e12, Rl = 1 / (1 / Rlamps + 1 / Rrelay), I = emf / (R_COIL + R_WIRE + Rl);
    const pvW = PV_CATCH * LED_LIGHT * PV_EFF * S.lampElec; L.pvElec += pvW * h;   // the lamps' light back to power
    const motorW = MOTOR * (tpvW + pvW), tMot = S.w > 10 ? motorW / S.w : 0; L.motorLoss += (tpvW + pvW - (S.w > 10 ? motorW : 0)) * h;
    const tGen = kGen * I, tFr = WHEEL.b * S.w;
    const shaftW = tq * S.w; S.w = Math.max(0, S.w + (tq + tMot - tGen - tFr) * h / J);
    L.jet += 0.5 * jet.m * jet.v ** 2 * h; L.shaft += shaftW * h; L.friction += tFr * S.w * h; L.elec += emf * I * h;
    L.coil += I * I * R_COIL * h; L.wire += I * I * R_WIRE * h; const vBus = I * Rl, relayPow = vBus * vBus / Rrelay; L.relay = (L.relay || 0) + relayPow * h; const loadW = I * I * Rl - relayPow, cellW = CELL * loadW; L.light += (loadW - cellW) * h; S.lampElec = loadW - cellW; L.cellElec += cellW * h;
    S.h2Back = H2_BACK * cellW; L.cellToSea += (1 - H2_BACK) * cellW * h;   // the cell: hydrogen back to the fire, the rest warms the seawater
    const co2 = (burnt + back) * (CFRAC[FUEL] ?? 0.4) * 44 / 12; L.co2Made += co2;   // the smoke's CO2 this step (kg)
    const caught = Math.min(co2, cellW * h / J_PER_KG_CO2) * (1 - Math.exp(-K_FILTER * (1 + S.filters)));
    L.co2Caught += caught; L.seaKg += caught * SEA_PER_KG_CO2; S.stone += caught * CARB_PER_KG_CO2;
    if (S.stone >= FILTER_KG && S.filters < 60) { S.stone -= FILTER_KG; S.filters++; }   // the first stone becomes more filters (up to 60 blocks), then it all goes to the shelf
    const lampW = LAMPS > 0 ? (1 - CELL) * loadW / LAMPS : 0; L.lampHours += LAMPS * Math.min(1, lampW / LAMP.w) * h / 3600;
    // the condenser: what the steam carried minus what the wheel took, into the tank water; the water goes back (loop on) or is made up from the tank
    const toTank = jet.m * hOut - shaftW; L.condenser += toTank * h;
    S.tank.T += toTank * h / (S.tank.m * cW);
    if (RELAYGATE) relayStep(h, vBus);
    if (REC.length) { const k = Math.round(S.t / h); if (k % Math.round(0.1 / h) === 0 && REC.some(([a, d]) => S.t >= a && S.t < a + d)) rec.push({ t: +S.t.toFixed(1), v: +vBus.toFixed(1), gate: S.gate, A: S.relA, B: S.relB, lit: +Math.min(1.2, lampW / LAMP.w).toFixed(3), left: +S.store.toFixed(2), feed: +S.feed.toFixed(2), vis: vis.map(a => [+a.x.toFixed(2), a.red ? 1 : 0]) }); }
    S.t += h;
    return { P, emf, I, lampW, jet, vent, vBus };
  }
  let cs = 900000; const r2 = () => ((cs = (cs * 16807) % 2147483647) / 2147483647); const vis = []; let nextV = 2; const score = { good: 0, bad: 0, teacherRight: 0, ticks: 0, agree: 0 };
  function relayStep(h, v) {   // the corridor every 10 ms of world time; the two relays see their sensor contacts (assumed: a reed switch at the gate trips on a courier's magnet tag; a floor plate in the last 1.5 m trips on a human's weight)
    const t = S.t; if (t >= nextV) { if (r2() < 0.6) { vis.push({ x: -10, red: false, wait: 0 }); vis.push({ x: -10 - 1.5 * (0.6 + r2() * 0.9), red: true, wait: 0 }); } else vis.push({ x: -10, red: r2() < 0.5, wait: 0 }); nextV = t + 3 + r2() * 2; }
    const red = vis.filter(a => a.red).reduce((m, a) => Math.min(m, -a.x), 1e9), blue = vis.filter(a => !a.red).reduce((m, a) => Math.min(m, -a.x), 1e9);
    const sA = blue < 0.5, sB = red <= 1.5;   // the sensors
    const drive = (on, st, key, tk) => { const want = on && v >= RELAY.pullIn ? 1 : (!on || v < RELAY.dropOut ? 0 : st); if (want !== st) { S[tk] += h; if (S[tk] >= (want ? RELAY.tIn : RELAY.tOut)) { S[tk] = 0; return want; } } else S[tk] = 0; return st; };
    S.relA = drive(sA, S.relA, 'relA', 'tA'); S.relB = drive(sB, S.relB, 'relB', 'tB');
    S.gate = S.relA === 1 && S.relB === 0 && v >= RELAY.dropOut;   // A's open contact in series with B's closed contact feeds the gate motor
    S.relayW = (S.relA + S.relB) * RELAY.coilW + (S.gate ? GATE_W : 0);
    const right = blue < 0.5 && red > 1.5 ? 1 : red < 3 ? -1 : -0.3; score.ticks++; if ((right > 0) === S.gate) score.agree++;
    for (const a of vis) { if (a.x < 0) a.x = Math.min(0, a.x + 1.5 * h); else if (S.gate) { a.done = true; if (a.red) score.bad++; else score.good++; } else { a.wait += h; if (a.wait > 1) { a.done = true; if (a.red) score.good++; else score.bad++; } } }
    for (let i = vis.length - 1; i >= 0; i--) if (vis[i].done) vis.splice(i, 1);
  }
  const steps = Math.round(HOURS * 3600 / DT); let lastSec = -1, last;
  for (let k = 0; k < steps; k++) {
    last = step(DT);
    const sec = Math.floor(S.t);
    if (sec !== lastSec && sec % 60 === 0) {   // every world minute: the room's numbers + the wall meter (Mac ms per world second, this minute)
      const tNow = now(); meter.push(+((tNow - lastMeter) / 60).toFixed(4)); lastMeter = tNow;
      series.push({ min: sec / 60, T: +S.T.toFixed(1), bar: +(last.P / 1e5).toFixed(2), rpm: Math.round(S.w * 60 / (2 * Math.PI)), volts: +last.emf.toFixed(1),
        lampW: +last.lampW.toFixed(2), lit: +(Math.min(1.5, last.lampW / LAMP.w)).toFixed(3), steamGs: +(last.jet.m * 1000).toFixed(2), ventGs: +(last.vent * 1000).toFixed(2), tankC: +S.tank.T.toFixed(1), valve: +S.valve.toFixed(2), gatePct: RELAYGATE ? +(100 * score.good / Math.max(1, score.good + score.bad)).toFixed(1) : null, relayW: +S.relayW.toFixed(1), feed: +S.feed.toFixed(3), left: +Math.min(1e9, S.store).toFixed(1) });
    }
    lastSec = sec;
  }
  const wallMs = now() - wallStart;
  // the check: energy in = energy out + energy stored (the world's own books)
  const stored = (S.mw * cW + STEEL.m * STEEL.c) * S.T - U0 + 0.5 * J * S.w ** 2 + S.char * HV + S.airBack * DT + S.h2Back * DT;
  const outs = L.flueLost + L.ashLost + L.drumLost + L.vented + L.condenser + L.friction + L.coil + L.wire + L.light + (L.relay || 0) - L.pvElec + L.motorLoss + L.cellToSea;
  const kWh = x => +(x / 3.6e6).toFixed(3);
  const lit = series.filter(x => x.min > 60).map(x => Math.min(1, x.lit)), litAfterWarmup = lit.length ? lit.reduce((a, b) => a + b, 0) / lit.length : 0;
  const air = { cell: CELL, co2MadeKg: +L.co2Made.toFixed(1), co2CaughtKg: +L.co2Caught.toFixed(2), caughtPct: +(100 * L.co2Caught / Math.max(1e-9, L.co2Made)).toFixed(2), seawaterM3: +(L.seaKg / 1025).toFixed(2), filters: S.filters, shelfStoneKg: +S.stone.toFixed(1), stoneTotalKg: +(S.stone + S.filters * FILTER_KG).toFixed(1), carbonBooks: 'caught + in the air = made' };
  const relayGate = RELAYGATE ? { rightPct: +(100 * score.good / Math.max(1, score.good + score.bad)).toFixed(1), good: score.good, bad: score.bad, relayKWh: kWh(L.relay || 0), kindling: S.kindling } : null;
  const res = { replay: rec, relayGate, air, star: STAR ? { store: STORE, left: +S.store.toFixed(2), burnt: +(STORE - S.store).toFixed(2), outAtMin: series.find(x => x.left === 0)?.min ?? null } : null, dials: { FUEL, WOOD, HOURS, LAMPS, LOOPS, CAPTURE, PV, TPV, DT }, litAfterWarmup: +litAfterWarmup.toFixed(4), worldSeconds: S.t, wallMs: +wallMs.toFixed(1), macMsPerWorldSecond: +(wallMs / S.t).toFixed(4),
    ledger_kWh: Object.fromEntries(Object.entries(L).filter(([k]) => !['lampHours', 'steamKg'].includes(k)).map(([k, v]) => [k, kWh(v)])),
    lampHours: +L.lampHours.toFixed(2), steamKg: +L.steamKg.toFixed(2), woodKg: +(L.wood / HV).toFixed(2),
    lightPerWoodKg_lampHours: +(L.lampHours / (L.wood / HV)).toFixed(3), fireToLightPct: +(100 * L.light / L.wood).toFixed(2),
    books: { in_kWh: kWh(L.wood), out_kWh: kWh(outs), stored_kWh: kWh(stored), unaccountedPct: +(100 * (L.wood - outs - stored) / L.wood).toFixed(3) },
    series, meter };
  return res;
}

/** the one-line summary the job folder's runner prints */
export function summary(res) { const series = res.series; return { relayGate: res.relayGate, air: res.air, star: res.star, woodKg: res.woodKg, lampHPerKg: res.lightPerWoodKg_lampHours, dials: res.dials, lit: res.litAfterWarmup, books: res.books.unaccountedPct, macMsPerWorldSecond: res.macMsPerWorldSecond, lampHours: res.lampHours, fireToLightPct: res.fireToLightPct, end: series.at(-1) }; }

// run straight from the shelf: env dials in, the summary out (and the full result to OUT=path if given)
if (process.argv[1] && process.argv[1].endsWith('stock/powerroom.mjs')) { const fs = await import('node:fs'); const r = powerRoom(process.env); if (process.env.OUT) fs.writeFileSync(process.env.OUT, JSON.stringify(r)); console.log(JSON.stringify(summary(r))); }
