

//
// The engine part is physics/src/rigid.mjs: rigid bodies that touch (team Face to Face) + WELDS that read their force and moment and break
// when the stress on their cross-section passes the material's strength, + a PRESS (a testing machine's crosshead). This file is the shelf
// front: real strengths in, things cut into pieces and welded back, a crack drawn where a weld let go.
//
//   import { breakWorld, BREAK } from './breaking.mjs';
//   const B = breakWorld(world, { substeps: 20 });            // a Rigid with welds (jointIters 12) + the touch friction table
//   B.floor('pine');
//   const s = B.stick({ len: 0.36, b: 0.012, h: 0.012, at: [0, 0.2, 0], segs: 6, material: 'pine' });   // a board/dowel that snaps
//   const p = B.pane({ w: 0.25, h: 0.25, t: 0.003, at: [0, 0.3, 0], material: 'glass' });              // a window pane in its frame
//   const wall = B.wall({ bricks: 4, courses: 8, at: [0, 0, 0], mortar: 'lime mortar' });              // running bond on a footing
//   B.finish(); world.finalize(); ...; B.R.breaks (every break in order, why, stress)
//   B.cracks()  -> what to draw: every broken weld as a line on its face (ink), by kind (glass / wood / mortar / brick)
//
// THE DIAL: the material (BREAK[name]: E, G, ft, fs, fc, mu, sourced). Second dial: how fine it is cut (segs, rings x spokes, bricks).
// Predictions to check against (the real formulas): PREDICT.threePoint, PREDICT.paneLoad, PREDICT.paneEnergy, PREDICT.pierCrack, PREDICT.tip.
// Explosions rule: this is only what happens to a thing when it is hit, loaded or tipped; nothing about making anything go off.

import { Rigid } from '../physics/src/rigid.mjs';
import { MATERIALS } from './materials.mjs';
import { pair } from './touch.mjs';

const MPa = 1e6, GPa = 1e9;
// ---- what each material breaks at. ft: tensile/bending strength on the weld's section (Pa); fs: shear; fc: crush; mu: joint friction
// (Mohr-Coulomb); E, G stiffness. Every row says where its numbers came from (rule 13) and what was a pick.
export const BREAK = {
  'glass': { E: 72 * GPa, G: 29 * GPa, ft: 45 * MPa, fs: 45 * MPa, fc: 1000 * MPa, KIc: 0.75, nu: 0.23, kind: 'brittle',
    made: 'soda-lime glass has no grains to stop a crack: one surface flaw opens, and the crack runs at a good share of the speed of sound',
    source: 'annealed float glass characteristic bending strength 45 N/mm2 (EN 572-1, 5% fractile; AGC Planibel TDS fg,k 45; Saint-Gobain "the strength of glass"); E 72 GPa (Wikipedia soda-lime table 72-74; MakeItFrom 71); K_Ic 0.75 MPa m^0.5 (MakeItFrom; a patent gives 0.75-0.83); nu 0.23 (MakeItFrom). fs = ft: glass sheared fails in tension at 45 degrees (pick from that reasoning). G = E / 2(1+nu).',
    checked: '45 MPa is a design 5% value; the median of fresh glass is higher (TU Delft found lower than the norms for weathered samples). K_Ic only used to show 45 MPa means a ~70 micron surface flaw (RESEARCH.md).' },
  'pine': { E: 12.3 * GPa, G: 0.77 * GPa, ft: 88.3 * MPa, fs: 28.8 * MPa, fc: 49 * MPa, splitT: 3.2 * MPa, splitS: 9.6 * MPa, kind: 'fibrous',
    made: 'long fibre cells along the trunk: strong along the grain, it snaps ACROSS the grain on its stretched face first, and the fibres pull out of each other in splinters because they hold sideways about thirty times weaker',
    source: 'loblolly pine MOR 88.3 MPa, E 12.3 GPa (materials.mjs, The Wood Database); southern pine at 12%: tension parallel 146 MPa, tension perpendicular 4.5 MPa (FHWA-RD-04-097 table, found); loblolly shear parallel 9.6 MPa and tension perpendicular 3.2 MPa (USDA Wood Handbook table 5-3a, RECALLED, the row was not re-read); G_LT ~ E/16 (common wood ratio, from memory); cross-grain shear = 3 x shear parallel (a PICK from the usual 3-4x); fc parallel 49 MPa (loblolly, RECALLED)',
    checked: 'the snap uses MOR on the beam formula, the very quantity MOR is defined by (sigma = M c / I at break). Splinter length is drawn from splitS/splitT, not simulated as bodies.' },
  'brick': { E: 14 * GPa, G: 5.6 * GPa, ft: 3.4 * MPa, fs: 3.0 * MPa, fc: 20 * MPa, mu: 0.6, kind: 'brittle',
    made: 'fired clay: grains sintered together, strong squeezed, weak pulled (about a tenth); breaks rather than bends',
    source: 'modulus of rupture of well-burned brick over 500 psi (3.4 MPa) up to 2890 psi average (NIST tests as quoted in Masonry Design and Detailing, Beall); tensile 30-40% of MOR (same); E 1.4-5.0 million psi = 9.7-34.5 GPa (same), 14 a low-middle PICK; compressive kept low (20 MPa) for old soft brick (PICK; BIA TN 3A means 78-106 MPa for modern solid brick)',
    checked: 'MOR used as the bending strength on the half-to-half section; the low end on purpose (old soft brick). fs a pick.' },
  'lime mortar': { E: 1.5 * GPa, G: 0.6 * GPa, ft: 0.10 * MPa, fs: 0.20 * MPa, fc: 2.0 * MPa, mu: 0.6, kind: 'joint',
    made: 'lime, sand and water between the bricks: soft and weak on purpose, so the joints give and get repointed and the bricks do not crack',
    source: 'flexural bond strength of brick-mortar couplets 0.06-0.61 MPa, mortar type the strongest factor (Lund University report, bond wrench); lime-cement mortars 0.1-1.2 MPa flexural, shear cohesion 0.29-0.41 MPa (Springer Materials and Structures 2023); 0.10 = the lime end of those. mu 0.6 joint friction (masonry codes use 0.4-0.8, RECALLED). E 1.5 GPa and fc 2 MPa for lime mortar RECALLED (not re-read).',
    checked: 'bond strength scatters a lot with brick suction (same papers); 0.10 a low-middle pick. The weld stands for brick + joint; its stiffness is the two in series.' },
  'cement-lime mortar': { E: 8 * GPa, G: 3.2 * GPa, ft: 0.45 * MPa, fs: 0.35 * MPa, fc: 8 * MPa, mu: 0.6, kind: 'joint',
    made: 'portland cement with some lime: a stronger, stiffer joint (modern work)',
    source: 'lime-cement mortars 0.1-1.2 MPa flexural bond, cohesion 0.29-0.41 MPa (Springer Materials and Structures 2023); 0.45 a middle pick; E, fc RECALLED',
    checked: 'a dial only: shows the crack line still prefers the joints, the wall just takes more load first' },
};
export const breakOf = (name) => { const b = BREAK[name]; if (!b) throw new Error('breaking: no break numbers for "' + name + '" (add a sourced row to BREAK)'); return b; };
const density = (name, d) => (MATERIALS[name] && MATERIALS[name].density) || d;

// ---- the real formulas, to check the engine against
export const PREDICT = {
  /** three-point bend: a beam b x h on supports L apart breaks under a middle load P = 4 ft Z / L, Z = b h^2 / 6 */
  threePoint({ b, h, L, ft }) { return 4 * ft * (b * h * h / 6) / L; },
  /** plate bending stiffness D = E t^3 / 12(1 - nu^2) */
  D({ E, t, nu }) { return E * t * t * t / (12 * (1 - nu * nu)); },
  /** a square pane side s, simply supported, a load P on the middle: Timoshenko / Roark's simply supported circular plate with the same
   *  area (a = s / sqrt(pi)). Radial and tangential moments at radius r: M_r = P/4pi (1+nu) ln(a/r), M_t = P/4pi [(1+nu) ln(a/r) + 1 - nu].
   *  The weld nearest the middle at radius r0 sees (on average over its face) the moment there; it breaks when 6 M / t^2 = ft.
   *  Returns { P (N) at the first break, k (N/m) the plate's middle stiffness, E (J) = P^2 / 2k, the quasi-static impact energy }. */
  pane({ s, t, E, nu, ft, r0, r1 }) {
    const a = s / Math.sqrt(Math.PI), D = PREDICT.D({ E, t, nu });
    // average of the tangential moment over the first ring's radial edge [r0, r1] (spoke welds), and the radial moment at r0 (hub welds)
    const lnAvg = (x0, x1) => { const f = (x) => x * Math.log(a / x) + x; return (f(x1) - f(x0)) / (x1 - x0); };   // mean of ln(a/r) on [x0,x1]
    const mt = ((1 + nu) * lnAvg(r0, r1) + 1 - nu) / (4 * Math.PI), mr = (1 + nu) * Math.log(a / r0) / (4 * Math.PI);
    const m = Math.max(mt, mr), P = ft * t * t / (6 * m), k = 16 * Math.PI * D * (1 + nu) / (a * a * (3 + nu));
    return { P, k, E: P * P / (2 * k), a, D, first: mt >= mr ? 'radial cracks (the hoop stress)' : 'a ring crack' };
  },
  /** a pier (cantilever from its footing) pushed sideways at height H above its base joint: the base bed joint opens when
   *  F H / Z - W / A = ft  ->  F = (ft + W / A) Z / H, Z = d l^2 / 6 (l the pier's width in the push direction, d its depth) */
  pierCrack({ l, d, H, W, ft }) { const A = l * d, Z = d * l * l / 6; return (ft + W / A) * Z / H; },
  /** a box b wide, h tall (its weight in the middle) tips when the slope passes atan(b / h); it slides first if mu < b / h */
  tip({ b, h, mu }) { const tip = Math.atan(b / h) * 180 / Math.PI, slide = Math.atan(mu) * 180 / Math.PI; return { tip, slide, first: mu >= b / h ? 'tips' : 'slides' }; },
};

/** The studio's breaking helper around one Rigid (with welds and presses). */
export function breakWorld(world, o = {}) {
  const R = new Rigid(world, { substeps: o.substeps ?? 20, jointIters: o.jointIters ?? 24, margin: o.margin, weldContacts: o.weldContacts ?? false,
    mix: (a, b) => (a.material && b.material ? pair(a.material, b.material) : null) });
  const things = [];
  const B = {
    R, things,
    floor(material = 'pine', y = 0) { return R.plane({ n: [0, 1, 0], d: y, material }); },
    box(s) { const m = s.mass ?? density(s.material, 1000) * s.size[0] * s.size[1] * s.size[2]; return R.box({ ...s, mass: m }); },
    ball(s) { const m = s.mass ?? density(s.material, 7850) * 4 / 3 * Math.PI * s.r * s.r * s.r; return R.sphere({ ...s, mass: m }); },
    /** weld two bodies with a material's numbers. face [w1 along e1, w2 along normal x e1]. */
    weld(a, b, material, w) { const m = typeof material === 'string' ? breakOf(material) : material;
      return R.weld(a, b, { E: m.E, G: m.G, ft: m.ft, fs: m.fs, fc: m.fc, mu: m.mu || 0, ...w }); },
    press(body, p) { return R.press(body, p); },

    /** A STICK (dowel, board, branch) along x, cut into `segs` pieces welded across the grain. The weld nearest a load carries the
     *  beam's bending moment exactly (statics); it snaps when M / Z passes the wood's MOR. Returns { pieces, welds, material, b, h }. */
    stick(s) {
      const mat = s.material || 'pine', m = breakOf(mat), n = s.segs ?? 6, L = s.len, b = s.b, h = s.h, at = s.at || [0, 0, 0], seg = L / n, rho = density(mat, 571);
      const pieces = [], welds = [];
      for (let i = 0; i < n; i++) pieces.push(R.box({ size: [seg * 0.999, h, b], at: [at[0] - L / 2 + (i + 0.5) * seg, at[1], at[2]], mass: rho * seg * b * h, material: mat, name: 'stick' + i }));
      for (let i = 0; i + 1 < n; i++) welds.push(B.weld(pieces[i], pieces[i + 1], m, { at: [at[0] - L / 2 + (i + 1) * seg, at[1], at[2]], normal: [1, 0, 0], e1: [0, 1, 0], face: [h, b], name: 'stick-joint' + i, tag: 'wood' }));
      const t = { kind: 'stick', pieces, welds, material: mat, b, h, len: L, at, seg }; things.push(t); return t;
    },

    /** A PANE of glass standing in the camera's plane (x right, y up, thickness along z), held in a frame (a sill under it, stops behind and
     *  in front of its edges, fixed). Cut the way glass cracks round a hit: a hub at `hit` (the middle by default), rings out, spokes round.
     *  Each piece is a box standing in for its wedge (drawn as the wedge); neighbours never touch each other (apartPair), so a box that is
     *  only a stand-in never shoves a shard. Returns { pieces: [{ body, poly (local 2D wedge), ring, spoke }], welds, frame }. */
    pane(s) {
      const mat = s.material || 'glass', m = breakOf(mat), W = s.w, H = s.h, t = s.t, at = s.at || [0, 0, 0], rho = density(mat, 2500);
      const rings = s.rings || [0.016, 0.045, 0.085, 0.5], S = s.spokes ?? 10, a0 = s.angle0 ?? 0.31;
      const hx = W / 2, hy = H / 2, clip = (poly) => clipRect(poly, -hx, -hy, hx, hy);
      const pieces = [], welds = [], grid = [];
      const mk = (poly, ring, spoke) => {
        const P = clip(poly); if (P.length < 3) return null; const { cx, cy, A } = centroid(P); if (A < 1e-7) return null;
        // the box: along the wedge's own radial direction (hub: square), its middle-width x 0.9 (a stand-in only; drawn as the wedge)
        let ang = ring < 0 ? 0 : Math.atan2(cy, cx), ux = Math.cos(ang), uy = Math.sin(ang), r0 = 1e9, r1 = -1e9, t0 = 1e9, t1 = -1e9;
        for (const [x, y] of P) { const r = (x - cx) * ux + (y - cy) * uy, q = -(x - cx) * uy + (y - cy) * ux; r0 = Math.min(r0, r); r1 = Math.max(r1, r); t0 = Math.min(t0, q); t1 = Math.max(t1, q); }
        let wr = (r1 - r0) * 0.9, wt = ring < 0 ? (t1 - t0) * 0.9 : (A / (r1 - r0)) * 0.9;
        // the box sits in the middle of the wedge's extents (so it never pokes past the glass into the frame); the wedge is drawn round it
        const mr = (r0 + r1) / 2, mq = ring < 0 ? (t0 + t1) / 2 : 0, bx = cx + mr * ux - mq * uy, by = cy + mr * uy + mq * ux;
        // a box turned to the wedge can poke past the glass's edge at a corner (and into the sill): shrink it until its corners are inside
        for (let k = 0; k < 30; k++) { let ok = true; for (const [p, q] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { const x = bx + p * wr / 2 * ux - q * wt / 2 * uy, y = by + p * wr / 2 * uy + q * wt / 2 * ux; if (Math.abs(x) > hx - 0.0005 || Math.abs(y) > hy - 0.0005) ok = false; }
          if (ok) break; wr *= 0.95; wt *= 0.95; }
        const body = R.box({ size: [wr, wt, t], at: [at[0] + bx, at[1] + by, at[2]], quat: [0, 0, Math.sin(ang / 2), Math.cos(ang / 2)], mass: rho * A * t, material: mat, name: 'shard' });
        const loc = P.map(([x, y]) => [(x - bx) * ux + (y - by) * uy, -(x - bx) * uy + (y - by) * ux]);   // the wedge in the box's frame
        const pc = { body, poly: loc, ring, spoke, area: A }; pieces.push(pc); return pc;
      };
      const arc = (r, th0, th1, k = 6) => { const out = []; for (let i = 0; i <= k; i++) { const th = th0 + (th1 - th0) * i / k; out.push([r * Math.cos(th), r * Math.sin(th)]); } return out; };
      const hub = mk(arc(rings[0], 0, 2 * Math.PI, S * 2).slice(0, -1), -1, -1);
      for (let i = 0; i + 1 < rings.length; i++) { grid.push([]);
        for (let j = 0; j < S; j++) { const th0 = a0 + 2 * Math.PI * j / S, th1 = a0 + 2 * Math.PI * (j + 1) / S;
          grid[i].push(mk([...arc(rings[i], th0, th1), ...arc(rings[i + 1], th1, th0)], i, j)); } }
      const all = pieces.slice();
      const W2 = (pa, pb, x, y, nx, ny, w1, tag) => { if (!pa || !pb) return; welds.push(B.weld(pa.body, pb.body, m, { at: [at[0] + x, at[1] + y, at[2]], normal: [nx, ny, 0], e1: [-ny, nx, 0], face: [w1, t], name: 'glass', tag })); };
      for (let j = 0; j < S; j++) {   // hub to the first ring, ring to ring (across the arcs: a ring crack if they go)
        const thm = a0 + 2 * Math.PI * (j + 0.5) / S, c = Math.cos(thm), sn = Math.sin(thm), chord = 2 * Math.sin(Math.PI / S);
        W2(hub, grid[0][j], rings[0] * c, rings[0] * sn, c, sn, rings[0] * chord, 'ring');
        for (let i = 0; i + 1 < grid.length; i++) { const r = rings[i + 1]; if (r * Math.abs(c) < hx && r * Math.abs(sn) < hy) W2(grid[i][j], grid[i + 1][j], r * c, r * sn, c, sn, r * chord, 'ring'); }
      }
      for (let i = 0; i < grid.length; i++) for (let j = 0; j < S; j++) {   // spoke neighbours (across the radial lines: radial cracks if they go)
        const th = a0 + 2 * Math.PI * (j + 1) / S, c = Math.cos(th), sn = Math.sin(th), rEdge = Math.min(rings[i + 1], hx / Math.max(1e-9, Math.abs(c)), hy / Math.max(1e-9, Math.abs(sn))), len = rEdge - rings[i];
        if (len > 0.002) { const rm = (rings[i] + rEdge) / 2; W2(grid[i][j], grid[i][(j + 1) % S], rm * c, rm * sn, -sn, c, len, 'spoke'); }
      }
      for (let p = 0; p < all.length; p++) for (let q = p + 1; q < all.length; q++) R.apartPair(all[p].body, all[q].body);
      // the frame: a sill, and stops behind and in front of each edge (fixed), a 9 mm rebate
      const frame = [], lip = 0.009, fz = t / 2 + 0.004 + 0.0002, ft = 0.008, fx = at[0], fy = at[1];
      frame.push(R.box({ size: [W + 0.04, 0.02, 0.03], at: [fx, fy - hy - 0.01 - 0.0002, at[2]], mass: 0, material: 'pine', name: 'sill' }));
      for (const sg of [-1, 1]) {
        frame.push(R.box({ size: [W + 0.04, 0.02 + lip, ft], at: [fx, fy + hy + 0.01 - lip / 2, at[2] + sg * fz], mass: 0, material: 'pine', name: 'stop' }));
        frame.push(R.box({ size: [W + 0.04, 0.02 + lip, ft], at: [fx, fy - hy - 0.01 + lip / 2, at[2] + sg * fz], mass: 0, material: 'pine', name: 'stop' }));
        frame.push(R.box({ size: [0.02 + lip, H, ft], at: [fx - hx - 0.01 + lip / 2, fy, at[2] + sg * fz], mass: 0, material: 'pine', name: 'stop' }));
        frame.push(R.box({ size: [0.02 + lip, H, ft], at: [fx + hx + 0.01 - lip / 2, fy, at[2] + sg * fz], mass: 0, material: 'pine', name: 'stop' }));
      }
      const pn = { kind: 'pane', pieces, welds, frame, material: mat, w: W, h: H, t, at, rings, spokes: S, hub }; things.push(pn); return pn;
    },

    /** A WALL of brick laid in running bond (or 'stack') on a fixed footing, its face to the camera (along x), cut at half-bricks so a
     *  crack can go through a brick (the brick's own strength) or along the joints (the mortar's). UK brick 215 x 102.5 x 65, 10 mm joints.
     *  Returns { cells[row][col] = body, welds (tag 'bed' | 'head' | 'brick' | 'base'), footing }. bricks = whole bricks per course. */
    wall(s) {
      const nb = s.bricks ?? 4, nc = s.courses ?? 8, at = s.at || [0, 0, 0], bond = s.bond || 'running', mo = breakOf(s.mortar || 'lime mortar'), br = breakOf(s.brick || 'brick');
      const BL = 0.215, BD = 0.1025, BH = 0.065, J = 0.010, hp = (BL + J) / 2, cp = BH + J, cols = 2 * nb, rho = density('brick', 1900);
      const halfMass = rho * (BL / 2) * BH * BD + density('lime mortar', 1650) * (hp * cp - (BL / 2) * BH) * BD;
      // the footing: one fixed slab, or (split: a column) two, the second a heavy loose slab the caller can lower (a settling foundation)
      let footing, footing2 = null, sp = s.split ?? 0;
      if (!sp) footing = R.box({ size: [cols * hp + 0.1, 0.1, BD + 0.06], at: [at[0] + cols * hp / 2, at[1] - 0.05, at[2]], mass: 0, material: 'brick', name: 'footing' });
      else { const xl = sp * hp; footing = R.box({ size: [xl + 0.05 - 0.001, 0.1, BD + 0.06], at: [at[0] + (xl - 0.05) / 2 - 0.0005, at[1] - 0.05, at[2]], mass: 0, material: 'brick', name: 'footing' });
        const xr = (cols - sp) * hp + 0.05; footing2 = R.box({ size: [xr - 0.001, 0.1, BD + 0.06], at: [at[0] + xl + xr / 2 + 0.0005, at[1] - 0.05, at[2]], mass: s.footingMass ?? 400, material: 'brick', name: 'footing2' }); }
      // stiffness of brick + joint in series over the centre-to-centre distance (the weld's L)
      const Eser = (L, tj) => L / ((L - tj) / br.E + tj / mo.E);
      const cells = [], welds = [];
      for (let r = 0; r < nc; r++) { cells.push([]);
        for (let c = 0; c < cols; c++) cells[r].push(R.box({ size: [hp - 0.0005, cp - 0.0005, BD], at: [at[0] + (c + 0.5) * hp, at[1] + (r + 0.5) * cp, at[2]], mass: halfMass, material: 'brick', name: 'half' })); }
      const inBrick = (r, c) => bond === 'stack' ? c % 2 === 0 : (c + r) % 2 === 0;   // is the line between col c and c+1 inside one brick?
      for (let r = 0; r < nc; r++) for (let c = 0; c + 1 < cols; c++) {
        const x = at[0] + (c + 1) * hp, y = at[1] + (r + 0.5) * cp, brick = inBrick(r, c), m = brick ? br : mo;
        welds.push(B.weld(cells[r][c], cells[r][c + 1], { ...m, E: brick ? br.E : Eser(hp, J), G: brick ? br.G : Eser(hp, J) * 0.4 },
          { at: [x, y, at[2]], normal: [1, 0, 0], e1: [0, 1, 0], face: [BH, BD], name: brick ? 'brick' : 'head', tag: brick ? 'brick' : 'head', L: hp }));
      }
      for (let r = 0; r < nc; r++) for (let c = 0; c < cols; c++) {
        const below = r === 0 ? (footing2 && c >= sp ? footing2 : footing) : cells[r - 1][c], x = at[0] + (c + 0.5) * hp, y = at[1] + r * cp;
        // a weld at the joint between this half and the one under it (the footing for the first course); normal from the lower to the upper
        welds.push(B.weld(below, cells[r][c], { ...mo, E: Eser(cp, J), G: Eser(cp, J) * 0.4 },
          { at: [x, y, at[2]], normal: [0, 1, 0], e1: [1, 0, 0], face: [BL / 2, BD], name: r === 0 ? 'base' : 'bed', tag: r === 0 ? 'base' : 'bed', L: cp }));
      }
      const wl = { kind: 'wall', cells, welds, footing, footing2, split: sp, nb, nc, at, hp, cp, BL, BD, BH, J, bond }; things.push(wl); return wl;
    },

    finish() { R.finish(); return B; },

    /** What broke, to draw: each broken weld as a short line across its face, in world coordinates (x, y), with its kind. Pure read. */
    cracks() { const out = []; for (const wd of R.welds) { if (!wd.broken) continue;
      const a = wd.a; const P = a.toWorld(wd.pa, new Float64Array(3)), m = a.R, l = wd.lu, e = [m[0] * l[3] + m[3] * l[4] + m[6] * l[5], m[1] * l[3] + m[4] * l[4] + m[7] * l[5]];
      const half = wd.face[0] / 2; out.push({ x0: P[0] - e[0] * half, y0: P[1] - e[1] * half, x1: P[0] + e[0] * half, y1: P[1] + e[1] * half, tag: wd.tag, when: wd.when }); }
      return out; },
  };
  return B;
}

// ---- small 2D geometry (the pane's wedges)
function clipRect(poly, x0, y0, x1, y1) {
  const edge = (P, inside, cut) => { const out = []; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], ia = inside(a), ib = inside(b);
    if (ia) out.push(a); if (ia !== ib) out.push(cut(a, b)); } return out; };
  const lerpX = (a, b, x) => [x, a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0])], lerpY = (a, b, y) => [a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]), y];
  let P = poly;
  P = edge(P, p => p[0] >= x0, (a, b) => lerpX(a, b, x0)); if (!P.length) return P;
  P = edge(P, p => p[0] <= x1, (a, b) => lerpX(a, b, x1)); if (!P.length) return P;
  P = edge(P, p => p[1] >= y0, (a, b) => lerpY(a, b, y0)); if (!P.length) return P;
  return edge(P, p => p[1] <= y1, (a, b) => lerpY(a, b, y1));
}
function centroid(P) { let A = 0, cx = 0, cy = 0; for (let i = 0; i < P.length; i++) { const [x0, y0] = P[i], [x1, y1] = P[(i + 1) % P.length], c = x0 * y1 - x1 * y0; A += c; cx += (x0 + x1) * c; cy += (y0 + y1) * c; }
  A /= 2; return { A: Math.abs(A), cx: cx / (6 * A), cy: cy / (6 * A) }; }

/** splinter teeth for a snapped wood weld (drawing only): n teeth along the face, lengths from how much weaker wood is sideways than along
 *  (fibres pull out ~ h x (shear parallel / MOR) x 4, a cartoon of fibre pull-out), deterministic from a seed. Returns [[x, y], ...] local. */
export function splinters(h, mat = 'pine', seed = 1, n = 7) {
  const m = breakOf(mat), reach = h * 4 * (m.splitS || m.fs) / m.ft * 4.5, pts = [];
  for (let i = 0; i <= n; i++) { const y = -h / 2 + h * i / n, r = Math.sin((seed + 1) * 12.9898 + i * 78.233) * 43758.5453, f = r - Math.floor(r);
    pts.push([(i % 2 ? 1 : 0.15) * reach * (0.4 + 0.6 * f) * (y > 0 ? 0.5 : 1), y]); }   // the stretched (lower) face pulls out longer
  return pts;
}

export const BREAKING = { BREAK, PREDICT, breakWorld, breakOf, splinters };
