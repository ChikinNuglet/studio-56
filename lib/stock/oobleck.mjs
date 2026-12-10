

import { STOCK } from './stock.mjs';
import { volumeOf } from './materials.mjs';

export const OOBLECK_MARKS = {
  watery:  { at: 0.0, rate: 40, hold: 0.02 },   // little starch: only a hard, fast hit jams it
  classic: { at: 0.5, rate: 12, hold: 0.06 },   // the 2:1 kitchen mix
  thick:   { at: 1.0, rate: 4, hold: 0.12 },    // lots of starch: nearly a dough, jams at a gentle push
};
// density, 2 parts cornstarch to 1 part water BY WEIGHT: cornstarch grains 1.59 g/cm3 (Peters & Jaeger), water 1.0:
// 3 g in 2/1.59 + 1/1 = 2.258 cm3 -> 1330 kg/m3 (my arithmetic; the lab's density-matched suspension was 1580).
export const OOBLECK_DENSITY = 1330;

const lerp = (a, b, k) => a + (b - a) * k;
function markOf(d) { if (typeof d === 'number') { const k = Math.max(0, Math.min(1, d)), A = k < 0.5 ? OOBLECK_MARKS.watery : OOBLECK_MARKS.classic, B = k < 0.5 ? OOBLECK_MARKS.classic : OOBLECK_MARKS.thick, t = k < 0.5 ? k / 0.5 : (k - 0.5) / 0.5;
  return { rate: Math.exp(lerp(Math.log(A.rate), Math.log(B.rate), t)), hold: lerp(A.hold, B.hold, t) }; }
  const m = OOBLECK_MARKS[d]; if (!m) throw new Error('oobleck: no mark called "' + d + '". Marks: ' + Object.keys(OOBLECK_MARKS).join(', ')); return m; }

class OobleckGroup {
  constructor(edges, mark) { this.type = 'oobleck'; this.name = 'oobleck'; this.ids = edges.ids; this.rest = edges.rest; this.L0 = Float64Array.from(edges.rest);
    const n = edges.rest.length; this.prev = Float64Array.from(edges.rest); this.until = new Float64Array(n); this.rate = mark.rate; this.hold = mark.hold; this.t = 0; this.jams = 0; this.enabled = 1; }
  solve(W, sub) { if (!this.enabled) return; const x = W.x, w = W.w, ids = this.ids, L = this.rest, P = this.prev, U = this.until, sdt = W.sdt; this.t += sdt; let jams = 0;
    for (let e = 0; e < L.length; e++) { const a = ids[2 * e], b = ids[2 * e + 1], wa = w[a], wb = w[b], ws = wa + wb; const oa = 3 * a, ob = 3 * b;
      let gx = x[oa] - x[ob], gy = x[oa + 1] - x[ob + 1], gz = x[oa + 2] - x[ob + 2]; const d = Math.sqrt(gx * gx + gy * gy + gz * gz); if (!d || !ws) { P[e] = d; continue; }
      const v = W.v, rv = ((v[oa] - v[ob]) * gx + (v[oa + 1] - v[ob + 1]) * gy + (v[oa + 2] - v[ob + 2]) * gz) / d;   // how fast its two ends move apart or together (their real motion, not the solver's own nudges)
      const strainRate = Math.abs(rv) / this.L0[e];   // how fast this bit is being squashed or stretched, per second
      if (strainRate > this.rate) U[e] = this.t + this.hold;          // hit fast: the grains jam here, for a moment
      if (this.t < U[e]) { jams++; const C = d - L[e], s = -C / ws / d; x[oa] += gx * s * wa; x[oa + 1] += gy * s * wa; x[oa + 2] += gz * s * wa; x[ob] -= gx * s * wb; x[ob + 1] -= gy * s * wb; x[ob + 2] -= gz * s * wb;   // jammed: holds hard
        P[e] = L[e]; }
      else { L[e] = d; P[e] = d; } }                                  // slow: it flows (keeps whatever length it has been pushed to)
    this.jams = jams; }
}

/** Oobleck from its own tub. lump = { positions, index } (a closed mesh), as for playdough. */
export function oobleck(world, lump, o = {}) {
  const mark = markOf(o.dial ?? 'classic');
  const thing = STOCK.playdough(world, lump, { volume: 0, mass: OOBLECK_DENSITY * volumeOf(lump), ...o, dial: 'jelly', edge: 1e9 });   // the cage, with its own edges switched right off (oobleck's group holds them instead)
  const edges = thing.groups && thing.groups.edges; if (!edges) throw new Error('oobleck: needs the cage (playdough in cage mode)');
  const g = new OobleckGroup(edges, mark), body = thing.body, i = body.groups.indexOf(edges); body.groups.splice(i + 1, 0, g);
  if (thing.groups.whole) thing.groups.whole.stiffness = 0;   // no memory of its shape: a puddle stays a puddle
  thing.oobleck = g; thing.material = 'oobleck'; thing.kg = o.mass ?? OOBLECK_DENSITY * volumeOf(lump); thing.jammed = () => g.jams / g.rest.length;
  return thing;
}
