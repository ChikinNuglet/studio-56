
// screws and nails" / "You are supposed to look for the materials and how they work and plug them in if the data is there".
// Workshop test (rule 4): a person drives a nail, turns a screw, screws a hinge on. Each one here does what the real one does:
//
//   NAIL   holds by FRICTION: the wood fibres it pushed aside squeeze its shank. Pull along it harder than that grip and it SLIDES
//          out a little at a time (it does not snap free), until it is out. Sideways it holds the two pieces together.
//   SCREW  holds by its THREAD cut into the fibres: about twice a nail's grip of the same size. Pull harder than that and the thread
//          STRIPS all at once (the joint lets go). Sideways it holds.
//   HINGE  two leaves screwed to two pieces, joined by a pin: the pieces stay together everywhere but TURN freely about the pin's line.
//          It holds as long as its screws hold.
//
// THE NUMBERS (looked up Nov 19, rule 13; nothing typed in by eye):
//   nail  max pull-out  p = 54.12 G^2.5 D L   newtons; G = the wood's specific gravity (ovendry), D = nail diameter mm, L = how deep it is in
//         the second piece, mm. USDA Forest Products Lab, Wood Handbook (FPL-GTR-282 ch. 8 / GTR-113 ch. 7), for bright common wire nails in side grain.
//   screw max pull-out  p = 111.8 G^2 D L    newtons, same units. From Engineering ToolBox's allowable screw load (2850 G^2 D lb/in) times the
//         same allowable-to-maximum ratio the Wood Handbook gives for nails (7850 / 1380); remembered Wood Handbook constant 108.25 is within 3%.
//   end grain (driven along the fibres)  screw x 0.75 (NDS end-grain factor C_eg, quoted for lag screws). A nail in end grain grips badly:
//         x 0.5 here, NOT sourced (the Handbook pages would not open; logged in GAPS.md).
//   sideways strength: NOT found (logged in GAPS.md). Until it is, joints never fail sideways.
// The wood's G comes from the material list (materials.mjs), so a nail in oak would grip harder than in pine with nothing else changed.
//
//   const shop = fasteners(world, pile)                           before world.finalize(); pile = A.pile(...) of wooden props
//   shop.nail(a, b, at, dir, { d: 3.3, len: 63 })                 a, b: props (a is the piece the head sits on); at: [x,y,z] where the nail
//   shop.screw(a, b, at, dir, { d: 4.2, len: 50 })                crosses from a into b; dir: which way it is driven; d, len in mm
//   shop.hinge(a, b, from, to, into)                              from/to: the two ends of the pin's line; into: from a's leaf to b's
//   shop.report()  ->  [{ kind, a, b, pull (N, the most it has felt), grip (N), slid (mm), out }]
import { MATERIALS } from './materials.mjs';
import { part } from './workshop.mjs';   // the bolt, bracket and hinge dials (workshop.mjs)

const G_OF = name => (MATERIALS[name] && MATERIALS[name].sg) || (MATERIALS[name] && MATERIALS[name].density / 1120) || 0.5;
export const SIZES = { '8d nail': { d: 3.3, len: 63.5 }, '#8 wood screw': { d: 4.2, len: 50 }, '#10 x 4 in screw': { d: 4.8, len: 101.6 } };   // 8d common nail 0.131 x 2.5 in; #8 screw 0.164 in; #10 screw 0.190 in
// A screw shorter than the piece it goes through has nothing left to grip with (its depth is 0): the first bed's 50 mm screws through 70 mm posts fell straight out.

/** where a point sits inside a box prop, as weights over its 8 corner particles (the box stays rigid, so this point rides with it) */
function anchor(P, at) { const c = P.spec.at, h = P.half, ids = new Int32Array(8), wts = new Float64Array(8);
  const t = [0, 1, 2].map(k => ((at[k] - c[k]) / h[k] + 1) / 2);   // not clamped: a point on the face (outside the corner points' rounding) rides along exactly
  for (let i = 0; i < 8; i++) { ids[i] = P.ids[i]; wts[i] = (i & 1 ? t[0] : 1 - t[0]) * (i & 2 ? t[1] : 1 - t[1]) * (i & 4 ? t[2] : 1 - t[2]); }
  return { ids, wts }; }
function at3(x, A, out) { out[0] = out[1] = out[2] = 0; for (let i = 0; i < 8; i++) { const o = 3 * A.ids[i], w = A.wts[i]; out[0] += w * x[o]; out[1] += w * x[o + 1]; out[2] += w * x[o + 2]; } return out; }

// Each wooden piece moves as one rigid thing, so a nail's push moves and turns the WHOLE piece (Mueller et al. 2020, "Detailed rigid body
// simulation with extended position based dynamics": a joint between two bodies, corrected through each body's mass and turning inertia).
// That is what makes the force the nail feels the real one (the whole board's weight), not only the weight of the corner it sits next to.
function rigid(W, ids) { const x = W.x, w = W.w; let M = 0, cx = 0, cy = 0, cz = 0;
  for (const id of ids) { if (w[id] === 0) return null; const m = 1 / w[id], o = 3 * id; M += m; cx += m * x[o]; cy += m * x[o + 1]; cz += m * x[o + 2]; }
  cx /= M; cy /= M; cz /= M; let a = 0, b = 0, c = 0, d = 0, e = 0, f = 0;   // inertia [[a d e],[d b f],[e f c]]
  for (const id of ids) { const m = 1 / w[id], o = 3 * id, rx = x[o] - cx, ry = x[o + 1] - cy, rz = x[o + 2] - cz;
    a += m * (ry * ry + rz * rz); b += m * (rx * rx + rz * rz); c += m * (rx * rx + ry * ry); d -= m * rx * ry; e -= m * rx * rz; f -= m * ry * rz; }
  const A = b * c - f * f, B = e * f - d * c, Cc = d * f - b * e, det = a * A + d * B + e * Cc;
  const I = [A / det, B / det, Cc / det, B / det, (a * c - e * e) / det, (d * e - a * f) / det, Cc / det, (d * e - a * f) / det, (a * b - d * d) / det];
  return { M, c: [cx, cy, cz], I }; }
const mul = (I, v) => [I[0] * v[0] + I[1] * v[1] + I[2] * v[2], I[3] * v[0] + I[4] * v[1] + I[5] * v[2], I[6] * v[0] + I[7] * v[1] + I[8] * v[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
function wAt(R, p, n) { if (!R) return 0; const rn = cross([p[0] - R.c[0], p[1] - R.c[1], p[2] - R.c[2]], n); const t = mul(R.I, rn); return 1 / R.M + rn[0] * t[0] + rn[1] * t[1] + rn[2] * t[2]; }
function shove(W, ids, R, p, imp) { if (!R) return; const x = W.x, r = [p[0] - R.c[0], p[1] - R.c[1], p[2] - R.c[2]], th = mul(R.I, cross(r, imp));
  for (const id of ids) { const o = 3 * id, q = [x[o] - R.c[0], x[o + 1] - R.c[1], x[o + 2] - R.c[2]], tq = cross(th, q);
    x[o] += imp[0] / R.M + tq[0]; x[o + 1] += imp[1] / R.M + tq[1]; x[o + 2] += imp[2] / R.M + tq[2]; } }

const PA = new Float64Array(3), PB = new Float64Array(3), PX = new Float64Array(3);
class FastenGroup {
  constructor() { this.type = 'fasten'; this.name = 'fasteners'; this.joints = []; this.enabled = 1; }
  solve(W) { if (!this.enabled) return; const inv = W.invSdt2;
    for (const j of this.joints) { if (j.out) continue; const x = W.x;
      at3(x, j.A, PA); at3(x, j.B, PB); at3(x, j.X, PX);
      const al = Math.hypot(PA[0] - PX[0], PA[1] - PX[1], PA[2] - PX[2]) || 1, u = [(PA[0] - PX[0]) / al, (PA[1] - PX[1]) / al, (PA[2] - PX[2]) / al];   // the way it was driven
      const RA = rigid(W, j.a.ids), RB = rigid(W, j.b.ids);
      // the gap at the nail, allowing for how far it has already slid out along its own line
      const C = [PA[0] - PB[0] + j.slid * u[0], PA[1] - PB[1] + j.slid * u[1], PA[2] - PB[2] + j.slid * u[2]];
      const along = C[0] * u[0] + C[1] * u[1] + C[2] * u[2];
      let keep = along;
      if (along < 0) {   // b is being pulled away from the head: the nail's grip is what resists
        const wn = wAt(RA, PA, u) + wAt(RB, PB, u); if (wn) { const pull = -along / wn * inv; if (pull > j.pull) j.pull = pull;
          if (pull > j.grip) { if (j.kind === 'nail') { const give = along * (1 - j.grip / pull); keep = along - give; j.slid += -give; if (j.slid * 1000 >= j.depth) j.out = 1; }
            else { j.out = 1; continue; } } } }   // a nail slides out a bit; a screw's thread strips all at once
      // sideways (unknown strength: always held) plus along the line up to the grip
      const D = [C[0] - (along - keep) * u[0], C[1] - (along - keep) * u[1], C[2] - (along - keep) * u[2]], dl = Math.hypot(D[0], D[1], D[2]); if (dl < 1e-12) continue;
      const n = [D[0] / dl, D[1] / dl, D[2] / dl], ws = wAt(RA, PA, n) + wAt(RB, PB, n); if (!ws) continue;
      const lam = dl / ws, imp = [n[0] * lam, n[1] * lam, n[2] * lam];
      shove(W, j.a.ids, RA, PA, imp.map(v => -v)); shove(W, j.b.ids, RB, PB, imp); } }
}

export function fasteners(world, pile, o = {}) {
  const g = new FastenGroup(), body = pile.body; body.groups.push(g);
  const wood = P => P.spec.material || o.wood || 'pine';
  const grainOf = P => { const s = P.size; return s[0] >= s[1] && s[0] >= s[2] ? [1, 0, 0] : s[1] >= s[2] ? [0, 1, 0] : [0, 0, 1]; };   // a board's grain runs its long way
  const thick = (P, dir) => Math.abs(dir[0]) * P.size[0] + Math.abs(dir[1]) * P.size[1] + Math.abs(dir[2]) * P.size[2];
  function add(kind, a, b, at, dir, d, len, extra = {}) {
    const n = Math.hypot(...dir), u = dir.map(v => v / n);
    // how deep it goes into b: its length less what it spends crossing a (the head sits on a's far side; `at` is where it crosses into b)
    const depth = Math.max(0, Math.min(len - thick(a, u) * 1000, thick(b, u) * 1000));
    const gr = grainOf(b), end = Math.abs(gr[0] * u[0] + gr[1] * u[1] + gr[2] * u[2]) > 0.7, G = G_OF(wood(b));
    const grip = kind === 'nail' ? 54.12 * Math.pow(G, 2.5) * d * depth * (end ? 0.5 : 1) : 111.8 * G * G * d * depth * (end ? 0.75 : 1);
    const j = { kind, a, b, A: anchor(a, at), B: anchor(b, at), X: anchor(a, at.map((v, k) => v - u[k] * 0.01)), grip, depth, endGrain: end, pull: 0, slid: 0, out: 0, ...extra };
    g.joints.push(j); return j; }
  const shop = {
    group: g,
    nail(a, b, at, dir, s = SIZES['8d nail']) { return add('nail', a, b, at, dir, s.d, s.len); },
    screw(a, b, at, dir, s = SIZES['#8 wood screw']) { return add('screw', a, b, at, dir, s.d, s.len); },
    /** a hinge: its pin runs from -> to, on the line where the two pieces meet; `into` is the way from a's leaf across to b's.
     *  Two points on the pin hold the pieces together, so they can only turn about that line. Each holds with half the leaf screws' grip. */
    hinge(a, b, from, to, into, s = { screws: 3, d: 3.5, len: 25 }) { const out = [];
      for (const t of [0.15, 0.85]) { const p = from.map((v, k) => v + (to[k] - v) * t), j = add('screw', a, b, p, into, s.d, s.len, { hinge: 1 });
        j.grip = 111.8 * Math.pow(G_OF(wood(b)), 2) * s.d * s.len * s.screws / 2; out.push(j); }
      return out; },
    /** A BOLT through both pieces with a nut (dial: M3..M20): it clamps, so it lets go only past its proof load (ISO 898-1, class 8.8).
     *  NOT modelled: the wood crushing under the washer first (real bolted wood often fails that way, well before the bolt). */
    bolt(a, b, at, dir, size = 'M8') { const bp = part('bolt', size), j = add('screw', a, b, at, dir, bp.d, 1000, { bolt: size }); j.grip = bp.proofN; j.depth = 1000; return j; },
    /** A steel BRACKET at a corner (dial: corner brace .. beam): screws through each leg; it holds as long as the weaker leg's screws hold. */
    bracket(a, b, at, intoA, intoB, size = 'small L') { const br = part('bracket', size), sz = { '#6': { d: 3.5, len: 25 }, '#8': { d: 4.2, len: 32 }, '#10': { d: 4.8, len: 38 } }[br.screw] || { d: 4.2, len: 32 };
      const G = 111.8 * Math.pow(G_OF(wood(a)), 2), gripA = G * sz.d * sz.len * br.screws, gripB = 111.8 * Math.pow(G_OF(wood(b)), 2) * sz.d * sz.len * br.screws;
      const j = add('screw', a, b, at, intoB, sz.d, sz.len, { bracket: size }); j.grip = Math.min(gripA, gripB); j.depth = sz.len; return j; },
    /** A HINGE by its dial (cabinet .. piano): the pin from -> to, leaves screwed with that hinge's own screws. */
    hingeOf(a, b, from, to, into, size = 'door (3.5 in butt)') { const h = part('hinge', size); return this.hinge(a, b, from, to, into, { screws: h.screws, d: h.screw.d, len: h.screw.len }); },
    report() { return g.joints.map(j => ({ kind: j.hinge ? 'hinge' : j.bolt ? 'bolt ' + j.bolt : j.bracket ? 'bracket (' + j.bracket + ')' : j.kind, a: j.a.spec.name || '?', b: j.b.spec.name || '?', endGrain: j.endGrain, grip: Math.round(j.grip), pull: Math.round(j.pull), slid: +(j.slid * 1000).toFixed(1), out: !!j.out })); },
  };
  return shop;
}
