

//
// Water was on the shelf (water.mjs) but nothing soaked it up. WETNESS is a property a thing CARRIES: one dial per thing, 0 (dry) .. 1
// (soaked: as much as that material really holds). From the dial and the material's looked-up numbers (ABSORB below) come:
//   weight     water held = holds (g water per g dry) x dial x dry weight          a towel at 1 weighs about four times its dry self

//   strength   paper loses ~95% of its strength wet; cotton gets a little STRONGER  (strengthWet)
//   stiffness  paper goes limp (stiffWet); wood swells across the grain (swell())
//   air        a heavy wet cloth is pushed about less by the same wind: soak() fixes the shelf fabric's mass-blind air drag for it
//   drying     water leaves at the rate a wet surface evaporates (evaporation(), Engineering ToolBox), slower once only fibre water is left
//
//   import { ABSORB, soak, darken, evaporation, dryStep, swell, film, wetPaper, TearGroup } from '../stock/wet.mjs';
//   const towel = make(world, 'cotton terry', sheet(0.7, 1.4, 14), { pin, coarse: null }); world.finalize();
//   soak(world, towel, 1);                          // now it carries its real weight of water (and the air treats it as heavy)
//   const st = { kgDry: towel.kg, kgWater: towel.kg * 3.0, area: 2 * 0.98 }; dryStep(st, 60, { T: 20, RH: 0.5, v: 0 });   // a minute on the line
//
// THE CONTROL (rule 14): modelling clay. Roma Plastilina is oil-and-wax based: it does not take water up (holds 0), so soak() leaves its
// weight, colour (a surface film only, see 'film') and dent exactly where they were. Every test sets a dry copy and the clay beside the wet one.
// Every number says where it came from; 'estimate' means NOT looked up to a source (logged with tools/gaps.py).

const G = 9.81, RHO_W = 998.2, MU_W = 1.002e-3;   // water at 20 C (water.mjs WATER)

// ---- WHAT EACH MATERIAL DOES WITH WATER (rule 13) ----
// holds       g of water per g of dry stuff at the dial's 1 (soaked, drained till it stops running)
// spun        the share a washing machine's spin leaves (the EU label's class B upper edge: 53% residual moisture)  [cloth only]
// wick        how fast it takes water up: kg per m2 per sqrt(second) (sorptivity-like), so uptake = wick * sqrt(t), capped at holds
// strengthWet tensile strength wet / dry;   stiffWet  bending stiffness wet / dry;   grow  in-plane growth when soaked (share)
// n           refractive index of the solid (for darken)
export const ABSORB = {
  'cotton terry': { holds: 3.0, range: [2.84, 4.0], spun: 0.53, strengthWet: 1.2, stiffWet: 0.7, n: 1.53, wick: 0.02,
    source: 'cotton control towel 284% (US patent 6062272, modified ASTM D5504) and ~400% by full soak then drain (US patent "hygro terry" family; the microfibre patent 7044173 says all-cotton is half its 800%) -> 3.0 g/g; spin: EU washing-machine label class B (45-53% remaining); cotton wet strength up (Polymer Journal 2000; one nonwoven +40-50%; textbooks ~+20%) -> 1.2',
    checked: 'holds from three patent figures that span 2.8-4.0; stiffWet 0.7 and wick are ESTIMATES (logged)' },
  'cotton': { holds: 1.2, spun: 0.53, strengthWet: 1.2, stiffWet: 0.7, n: 1.53, wick: 0.01,
    source: 'ESTIMATE: woven plain cotton holds less than terry (no loops to fill); 1.2 g/g picked, NOT looked up; wet strength as cotton terry', checked: 'estimate (logged)' },
  'denim': { holds: 1.0, spun: 0.53, strengthWet: 1.2, stiffWet: 0.8, n: 1.53, wick: 0.008, source: 'ESTIMATE (tight twill holds less): NOT looked up', checked: 'estimate (logged)' },
  'printer paper': { holds: 1.2, strengthWet: 0.05, stiffWet: 0.05, grow: 0.010, n: 1.53, wick: 0.0039, cobb60: 0.030,
    source: 'wet strength of paper with no wet-strength resin 3-8% of dry (Britannica 4-8%, patents 3-5% and ~5%, Wikipedia <10%) -> 0.05; Cobb60 ~25-30 g/m2 for woodfree uncoated (Kwidzyn Speed-E sheets, EN ISO 535) -> wick = 0.030 / sqrt(60); grow: CD hygroexpansion 2-5x MD (review), full-soak number NOT found -> 1.0% picked; holds: ESTIMATE from a paper machine press section leaving the web 40-50% solids (a soaked free sheet holds at least that) -> 1.2 g/g; stiffWet: ESTIMATE, set equal to strengthWet (both come from the fibre-to-fibre hydrogen bonds water breaks)',
    checked: 'strength ratio from four sources that agree; holds, grow and stiffWet are estimates (logged)' },
  'pine': { holds: 1.06, fsp: 0.29, mc0: 0.12, dcc: { T: 0.0026, R: 0.0018 }, n: 1.53, uptake1h: 0.30,
    source: 'fibre saturation point southern yellow pine 29% (Purdue FNR 163; 28% Oklahoma State); longleaf shrink green to oven-dry tangential 7.5%, radial 5.1% (Handbook of Wood Chemistry table) / FSP 29 -> 0.26%, 0.18% per 1% MC (my division); holds = longleaf sapwood green MC 106% (USDA handbook table: the most liquid water it carries); ~30% taken up in 1 h of full immersion (a patent: indicative only)',
    checked: 'FSP two sources; swelling coefficient is my division of a species table, not the Wood Handbook DCC table itself (not read); uptake1h one patent' },
  'oak': { holds: 0.8, fsp: 0.28, mc0: 0.12, dcc: { T: 0.0037, R: 0.0018 }, n: 1.53, uptake1h: 0.1, source: 'ESTIMATE (FSP from the 28% rule of thumb; coefficients NOT looked up)', checked: 'estimate (logged)' },
  'modelling clay': { holds: 0, n: 1.5, source: 'Roma Plastilina No. 1 is an oil/wax clay (the NIJ standard\'s clay): it does not take water up; water only sits on it as a film', checked: 'CONTROL' },
};
export const wetOf = name => ABSORB[name] || null;

// ---- COLOUR: why wet things look darker (Lekner & Dorf 1988, Applied Optics 27(7):1278) ----
// A rough surface under a thin water layer: light coming back out of the stuff is partly turned back at the water-air surface by total internal
// reflection (p = 0.475 for water, n 4/3) and gets another chance to be absorbed. Absorption a = 1 - albedo.
//   wet absorption A = (1 - r) a_w / (1 - p (1 - a_w)),  r = 0.02 (air-water, straight on)
//   a_w ~ 1.07 a_d (their eq. 10, small absorption, n_solid ~1.5; read through Fermat's Library, partly garbled: a reconstruction). Gives 0.5 -> 0.33.
// Applied per colour channel, in linear light. wet 0..1 blends dry -> fully wet (a patch part-covered by water).
const toLin = c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4), toSrgb = c => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
export function wetAlbedo(A, ratio = 1.07) { const ad = 1 - A, aw = Math.min(1, ratio * ad), p = 0.475, r = 0.02;   // eq. 10 form only: eq. 11's large-absorption term could not be read, and taking it as 1 darkened a 0.5 albedo to 0.15 (far past wet soil's ~half)
  return 1 - (1 - r) * aw / (1 - p * (1 - aw)); }
export function darken(hex, wet = 1) { const h = hex.replace('#', ''), c = [0, 2, 4].map(i => toLin(parseInt(h.slice(i, i + 2), 16) / 255));
  const o = c.map(A => A + (wetAlbedo(A) - A) * Math.max(0, Math.min(1, wet)));
  return '#' + o.map(v => Math.round(Math.max(0, Math.min(1, toSrgb(v))) * 255).toString(16).padStart(2, '0')).join(''); }

// ---- DRYING: how fast water leaves a wet surface (Engineering ToolBox "Evaporation from water surfaces") ----
//   g = (25 + 19 v) (xs - x) kg per m2 per hour; v air speed m/s; xs, x humidity ratios (kg water / kg dry air) at the surface (saturated) and in the room.
//   Saturation pressure by Magnus (Alduchov & Eskridge constants 610.94, 17.625, 243.04, as gas.mjs uses). Said straight: a forum thread says this
//   formula runs high for still air; nothing here has been weighed against a real towel drying.
export const satPressure = T => 610.94 * Math.exp(17.625 * T / (T + 243.04));
export const humidityRatio = (T, RH, P = 101325) => { const pw = RH * satPressure(T); return 0.622 * pw / (P - pw); };
export function evaporation({ T = 20, RH = 0.5, v = 0, Tsurf = T } = {}) { return (25 + 19 * v) * Math.max(0, humidityRatio(Tsurf, 1) - humidityRatio(T, RH)) / 3600; }   // kg / m2 / s
/** One step of drying. st = { kgDry, kgWater, area (m2 of open face), holds }. Constant rate while free water is left; below the fibres' own share
 *  (crit = 0.1 g/g, ESTIMATE: cotton regains ~8% from the air) it slows in proportion (the falling-rate period). Returns st. */
export function dryStep(st, dt, env = {}) { const E = evaporation(env), crit = (st.crit ?? 0.1) * st.kgDry, eq = (st.regain ?? 0.0) * st.kgDry;
  const rate = E * st.area * (st.kgWater > crit ? 1 : Math.max(0, (st.kgWater - eq) / Math.max(1e-9, crit - eq)));
  st.kgWater = Math.max(eq, st.kgWater - rate * dt); return st; }
/** Seconds to dry from kgWater down to `to` kg (default: 2% of the dry weight). */
export function dryTime(st, env = {}, to = 0.02 * st.kgDry, dt = 10) { const s = { ...st }; let t = 0; while (s.kgWater > to && t < 30 * 86400) { dryStep(s, dt, env); t += dt; } return t; }

// ---- TAKING WATER UP ----
/** kg of water per m2 taken up after t seconds of contact, capped at what it holds (gsm in g/m2). uptake ~ sqrt(t) (Washburn). */
export function uptake(name, gsm, t) { const a = ABSORB[name]; if (!a || !a.holds) return 0; return Math.min(a.holds * gsm / 1000, (a.wick || 0) * Math.sqrt(t)); }

// ---- SOAK: put the wetness ON a thing made in the engine (after world.finalize(), any time; call again to change it) ----
// What it changes, and why: (1) every point's mass x (1 + holds x w): the water rides in the stuff; (2) the shelf fabric's air drag, which the engine
// applies to velocity directly and so does not know weight, is scaled by dry/wet mass, and its 'floats down' gravity share goes toward 1 the same way:
// a soaked towel falls and blows like a heavy thing; (3) thing.wet, thing.kgWater for drawing and drying. Clay (holds 0): nothing changes.
export function soak(world, thing, w = 1, name = thing.material) {
  const a = ABSORB[name], b = thing.body; if (!b) throw new Error('wet.soak: give it what make() / fabric() / paper() returned');
  if (!thing._dry) { const inv = new Float64Array(b.n); for (let i = 0; i < b.n; i++) inv[i] = world.w[b.p0 + i]; thing._dry = { inv, drag: b.drag, gravity: b.gravity }; }
  const k = 1 + (a ? a.holds : 0) * Math.max(0, w), D = thing._dry;
  for (let i = 0; i < b.n; i++) world.w[b.p0 + i] = D.inv[i] / k;
  b.drag = D.drag / k; b.gravity = 1 - (1 - D.gravity) / k;
  thing.wet = w; thing.kgWater = (thing.kg || 0) * (k - 1); return thing;
}
/** The body's real mass now, from the engine (pinned points left out: they carry no mass in the engine). */
export function bodyKg(world, thing) { const b = thing.body; let m = 0; for (let i = 0; i < b.n; i++) { const wi = world.w[b.p0 + i]; if (wi > 0) m += 1 / wi; } return m; }

// ---- WOOD: swelling across the grain (Wood Handbook method: change = DCC x change in MC, only below the fibre saturation point) ----
export function swell(name, size, mcFrom, mcTo) { const a = ABSORB[name]; const f = Math.min(mcTo, a.fsp), s = Math.min(mcFrom, a.fsp), d = (f - s) * 100;
  return { T: size.T * a.dcc.T * d, R: size.R * a.dcc.R * d }; }

//   h(x, t) = sqrt(mu x / (rho g t)): x metres below where the water starts running, t seconds since it stopped coming. Minus what has evaporated.
//   flux off the bottom edge q = rho g h^3 / (3 mu) (m3 per s per m of edge): that is what drips off.
export function film(x, t, env = {}) { const h0 = Math.sqrt(MU_W * Math.max(1e-6, x) / (RHO_W * G * Math.max(1e-3, t))), gone = evaporation(env) / RHO_W * t; return Math.max(0, h0 - gone); }
export function filmFlux(x, t, env = {}) { const h = film(x, t, env); return h <= WET_LOOK ? 0 : RHO_W * G * h ** 3 / (3 * MU_W); }
export const WET_LOOK = 2e-6;   // m: a film thinner than ~2 um no longer reads as wet (ESTIMATE: about where the sheen breaks into patches)

// ---- PAPER: wet fibres let go (strength), grow (cockle) and go limp ----
// TearGroup: distance links that break when they carry more than their strength (newtons). Each link's strength x (strengthWet at its wetness).
export class TearGroup {
  constructor(ids, rest, strength, compliance = 0, name = 'tear') { this.type = 'tear'; this.name = name; this.ids = ids; this.rest = Float64Array.from(rest); this.rest0 = Float64Array.from(rest);
    this.strength = Float64Array.from(strength); this.strength0 = Float64Array.from(strength); this.comp = new Float64Array(rest.length).fill(compliance); this.comp0 = compliance;
    this.torn = new Uint8Array(rest.length); this.most = new Float64Array(rest.length); this.enabled = 1; }
  solve(W) { if (!this.enabled) return; const x = W.x, w = W.w, ids = this.ids, inv = W.invSdt2;
    for (let i = 0; i < this.rest.length; i++) { if (this.torn[i]) continue; const a = ids[2 * i], b = ids[2 * i + 1], ws = w[a] + w[b]; if (!ws) continue;
      const oa = 3 * a, ob = 3 * b, dx = x[oa] - x[ob], dy = x[oa + 1] - x[ob + 1], dz = x[oa + 2] - x[ob + 2], d = Math.hypot(dx, dy, dz); if (d < 1e-12) continue;
      const C = d - this.rest[i], alpha = this.comp[i] * inv, lam = -C / (ws + alpha), f = Math.abs(lam) * inv;   // the link's pull this substep (N)
      if (C > 0 && f > this.most[i]) this.most[i] = f; if (C > 0 && f > this.strength[i]) { this.torn[i] = 1; continue; }
      const k = lam / d; x[oa] += dx * k * w[a]; x[oa + 1] += dy * k * w[a]; x[oa + 2] += dz * k * w[a]; x[ob] -= dx * k * w[b]; x[ob + 1] -= dy * k * w[b]; x[ob + 2] -= dz * k * w[b]; } }
  /** wetness per link 0..1 (array or number): strength x lerp(1, strengthWet), rest x (1 + grow w), compliance / stiffWet^w. */
  wet(name, wl) { const a = ABSORB[name]; for (let i = 0; i < this.rest.length; i++) { const w = typeof wl === 'number' ? wl : wl[i];
    this.strength[i] = this.strength0[i] * (1 + ((a.strengthWet ?? 1) - 1) * w); this.rest[i] = this.rest0[i] * (1 + (a.grow || 0) * w);
    this.comp[i] = this.comp0 / Math.pow(a.stiffWet ?? 1, w); } }
}
/** Swap a paper.mjs sheet's fibre links for a TearGroup (same links, same compliance), so the sheet can be wetted point by point and can tear.
 *  strengthPerLink (N) for the dry paper. Returns the group. Call before world.finalize(). */
export function wetPaper(P, strengthPerLink = Infinity) { const b = P.body, i = b.groups.findIndex(g => g.name === 'fibres'); if (i < 0) throw new Error('wet.wetPaper: no fibres group');
  const f = b.groups[i], tg = new TearGroup(f.ids, f.rest, new Float64Array(f.rest.length).fill(strengthPerLink), f.compliance, 'fibres'); b.groups[i] = tg; P.tear = tg; return tg; }
/** Wet the links of a sheet whose middle lies where wetAt(x, y, z) > 0 (returns 0..1) in the CURRENT world places. */
export function wetLinks(world, tg, name, wetAt) { const x = world.x, wl = new Float64Array(tg.rest.length);
  for (let i = 0; i < wl.length; i++) { const a = 3 * tg.ids[2 * i], b = 3 * tg.ids[2 * i + 1]; wl[i] = Math.max(0, Math.min(1, wetAt((x[a] + x[b]) / 2, (x[a + 1] + x[b + 1]) / 2, (x[a + 2] + x[b + 2]) / 2))); }
  tg.wet(name, wl); return wl; }

// ---- WET DIAL MARKS (the one dial, named): what a person would say ----
export const WET_MARKS = { dry: { at: 0 }, damp: { at: 0.18, note: 'spun in a machine (cloth: 53% left of a towel\'s 300% = 0.18)' }, wet: { at: 0.5, note: 'wrung by hand (ESTIMATE)' }, soaked: { at: 1, note: 'pulled out of a bucket and let stop running' } };
export const wetDial = d => typeof d === 'string' ? WET_MARKS[d].at : Math.max(0, Math.min(1, d));

// ---- A LIMP STRIP held out level by one end: the droop, solved by energy (bending + weight) so it still works when a wet strip hangs nearly straight
// down (the bindery's elasticaDroop fixed-point stops converging below ~1/10 of dry paper's stiffness: found Nov 21). Same physics, a sturdier solver.
export function limpDroop(L, wPerM, B, n = 80, iters = 300000, shape = false) { const ds = L / n, th = new Float64Array(n + 1), gr = new Float64Array(n + 1);
  const kb = B / ds, step = 0.4 / (4 * kb + wPerM * L * ds);
  for (let it = 0; it < iters; it++) { let tail = 0;
    for (let k = n; k >= 1; k--) { tail += 1; gr[k] = kb * (2 * th[k] - th[k - 1] - (k < n ? th[k + 1] : th[k])) - wPerM * ds * ds * Math.cos(th[k]) * tail; }
    let mx = 0; for (let k = 1; k <= n; k++) { const d = -step * gr[k]; th[k] = Math.max(-0.2, Math.min(Math.PI / 2, th[k] + d)); mx = Math.max(mx, Math.abs(d)); } if (mx < 1e-10) break; }
  let y = 0, x = 0; const pts = [[0, 0]]; for (let k = 1; k <= n; k++) { y += Math.sin(th[k]) * ds; x += Math.cos(th[k]) * ds; pts.push([x, -y]); } return shape ? pts : y / L; }
