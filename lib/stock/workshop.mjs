
// tools on it, the scalpel, the scissors, a hammer, and a multitool (... dials to whatever is needed for screws, an alan, etc... basic
// woodworking tools that come on one handle. The rules should say they can look up the proper tools for the job. There should also be a
// bucket, a rag, a paint tool (normal paint tools, pen, marker, no text). There should be a spring, a gear, a bolt, a bracket, a hinge, all
// able to dial to the specific type needed for the job." Then: "make sure everything is connected to the synonym list".
//
// Every tool and part here is ONE thing on ONE dial (like the substances): you ask for it by a named mark or a number 0..1, and its real
// sizes come with it. Numbers say where they came from; "common size, not sourced" says when they did not (rule 12).
//
//   import { WORKBENCH, TOOLS, PARTS, part, tool, cutCloth, spring } from './workshop.mjs';
//   part('bolt', 'M8')  -> { d: 8, pitch: 1.25, stressArea: 36.6, proofN: 21228, ... }      part('spring', 0.4) -> the spring 40% along its dial
//   tool('multitool').fit('#8 wood screw') -> the bit to use ('phillips #2')                   PROPER TOOL: look it up (rule 13 covers tools too)
import { MATERIALS } from './materials.mjs';

// ---------------------------------------------------------------- THE WORKBENCH (made of the stuff, joined like a real one)
// A woodworker's bench: a thick hardwood top on pine legs and rails, screwed. Sizes: a common home bench (not sourced: benches vary;
// the bookshelf has benches to read: python3 tools/bookshelf.py find workbench).
export const WORKBENCH = {
  top: { size: [1.6, 0.05, 0.65], material: 'oak', at: [0, 0.875, 0] },
  legs: { size: [0.08, 0.85, 0.08], material: 'pine', at: [[-0.72, 0.425, -0.26], [0.72, 0.425, -0.26], [-0.72, 0.425, 0.26], [0.72, 0.425, 0.26]] },
  rails: { size: [1.36, 0.08, 0.04], material: 'pine', at: [[0, 0.78, -0.26], [0, 0.78, 0.26], [0, 0.2, -0.26], [0, 0.2, 0.26]] },
  shelf: { size: [1.44, 0.02, 0.5], material: 'plywood', at: [0, 0.25, 0] },
  joints: '#10 x 4 in screws: rails into legs (2 each end); 4 screws through the top into each leg (fasteners.mjs)',
  height: 'about 0.9 m: a common bench height (waist high for an adult); scale is set by the main character in a scene',
};
export function benchPieces(B = WORKBENCH) { const out = [];
  out.push({ name: 'bench top', size: B.top.size, at: B.top.at, material: B.top.material });
  B.legs.at.forEach((a, i) => out.push({ name: 'bench leg ' + (i + 1), size: B.legs.size, at: a, material: B.legs.material }));
  B.rails.at.forEach((a, i) => out.push({ name: 'bench rail ' + (i + 1), size: B.rails.size, at: a, material: B.rails.material }));
  out.push({ name: 'bench shelf', size: B.shelf.size, at: B.shelf.at, material: B.shelf.material });
  return out.map(p => ({ ...p, kg: MATERIALS[p.material].density * p.size[0] * p.size[1] * p.size[2] })); }

// ---------------------------------------------------------------- DIALS (shared by every tool and part)
function dialOf(marks, d) { const names = Object.keys(marks);
  if (typeof d === 'string') { if (!(d in marks)) throw new Error('workshop: no mark "' + d + '". Marks: ' + names.join(', ')); return { name: d, ...marks[d] }; }
  const k = Math.max(0, Math.min(1, d ?? 0.5)), i = Math.round(k * (names.length - 1)); return { name: names[i], ...marks[names[i]] }; }   // a number lands on the nearest real size: sizes come in steps

// ---------------------------------------------------------------- PARTS
export const PARTS = {
  // SPRING (helical compression): rate k = G d^4 / (8 D^3 n) (Shigley; music wire G = 79.3 GPa, ASTM A228; checked: d 3, D 24, n 8 -> 7.26 N/mm)
  spring: { what: 'a coil of springy steel wire: squash it and it pushes back, harder the more you squash it', G: 79.3e9,
    marks: { 'pen spring': { d: 0.5, D: 4, n: 20, free: 25 }, 'small': { d: 1, D: 8, n: 10, free: 30 }, 'medium': { d: 2, D: 16, n: 8, free: 50 },
             'large': { d: 3, D: 24, n: 8, free: 80 }, 'heavy': { d: 6, D: 50, n: 8, free: 150 }, 'garage door': { d: 6.5, D: 50, n: 100, free: 600 } },   // mm; the marks' sizes are common ones, not sourced
    rate(m) { return this.G * (m.d / 1000) ** 4 / (8 * (m.D / 1000) ** 3 * m.n); } },   // N/m
  // GEAR (spur, 20 degree): pitch diameter = module x teeth; gears mesh only with the same module; under 17 teeth they undercut (z_min = 2/sin^2 20)
  gear: { what: 'a wheel with teeth: two that mesh turn each other, the small one faster', pressureAngle: 20, minTeeth: 17,
    modules: [1, 1.25, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10, 12, 16, 20, 25],   // ISO 54 preferred series I (as quoted by gear references)
    marks: { 'watch': { m: 0.5, z: 30 }, 'toy': { m: 1, z: 20 }, 'small': { m: 1.5, z: 24 }, 'bike-size': { m: 2, z: 40 }, 'machine': { m: 4, z: 30 }, 'mill': { m: 10, z: 60 } },
    pitchDiameter(g) { return g.m * g.z; }, ratio(a, b) { return b.z / a.z; }, meshes(a, b) { return a.m === b.m; },
    note: 'gears turn each other in the physics since Nov 21: touch.mjs T.gear + T.mesh (physics/src/rigid.mjs; team Face to Face)' },
  // BOLT (metric, ISO 898-1 class 8.8): proof load = stress area x 580 MPa (d <= 16 mm), 600 above; through both pieces with a nut and washer
  bolt: { what: 'a threaded rod with a head, through both pieces, a nut on the end: clamps them together, far stronger than a screw',
    marks: { M3: { d: 3, pitch: 0.5, As: 5.03 }, M4: { d: 4, pitch: 0.7, As: 8.78 }, M5: { d: 5, pitch: 0.8, As: 14.2 }, M6: { d: 6, pitch: 1.0, As: 20.1 },
             M8: { d: 8, pitch: 1.25, As: 36.6 }, M10: { d: 10, pitch: 1.5, As: 58.0 }, M12: { d: 12, pitch: 1.75, As: 84.3 }, M16: { d: 16, pitch: 2.0, As: 157 }, M20: { d: 20, pitch: 2.5, As: 245 } },
    proofN(b) { return b.As * (b.d <= 16 ? 580 : 600); }, hexKey(b) { return { M3: 2.5, M4: 3, M5: 4, M6: 5, M8: 6, M10: 8, M12: 10, M16: 14, M20: 17 }[b.name]; },
    source: 'stress areas M6-M12 from an ISO 898-1 table (via Scribd, unverified) and the 580/600 MPa proof stress (ISO 898-1, Fastenal); M3-M5, M16, M20 areas and the hex keys for socket caps: standard tables, not re-checked tonight' },
  // BRACKET (steel L / corner brace): holds two pieces at a corner with screws through each leg; it holds as long as its screws hold
  bracket: { what: 'a bent steel angle screwed into both pieces at a corner: stops the corner opening',
    marks: { 'corner brace': { leg: 25, screws: 2, screw: '#6' }, 'small L': { leg: 50, screws: 2, screw: '#8' }, 'shelf bracket': { leg: 150, screws: 3, screw: '#8' }, 'heavy shelf': { leg: 250, screws: 4, screw: '#10' }, 'beam': { leg: 100, screws: 6, screw: '#10', bolt: 'M10' } } },   // common sizes, not sourced
  // HINGE: turns about one line; holds as long as its leaf screws hold (fasteners.mjs hinge)
  hinge: { what: 'two leaves on a pin: the pieces stay together and only turn about the pin',
    marks: { 'cabinet': { length: 35, screws: 2, screw: { d: 3.5, len: 16 } }, 'box': { length: 50, screws: 2, screw: { d: 3, len: 12 } }, 'door (3.5 in butt)': { length: 89, screws: 3, screw: { d: 4.2, len: 25 } },
             'heavy door (4 in)': { length: 102, screws: 4, screw: { d: 4.8, len: 32 } }, 'gate strap': { length: 300, screws: 4, screw: { d: 4.8, len: 38 } }, 'piano': { length: 1000, screws: 20, screw: { d: 3, len: 12 } } } },   // common sizes, not sourced
};
export function part(kind, d) { const P = PARTS[kind]; if (!P) throw new Error('workshop: no part "' + kind + '". Parts: ' + Object.keys(PARTS).join(', '));
  const m = dialOf(P.marks, d), out = { kind, ...m };
  if (kind === 'spring') { out.rateNperMm = +(P.rate(m) / 1000).toFixed(3); out.what = P.what; }
  if (kind === 'gear') { out.pitchDiameterMm = P.pitchDiameter(m); out.undercut = m.z < P.minTeeth; }
  if (kind === 'bolt') { out.proofN = Math.round(P.proofN(m)); out.hexKey = P.hexKey(m); }
  return out; }

// ---------------------------------------------------------------- SPRING in the physics: an XPBD spring between two points (compliance = 1/k)
export class SpringGroup { constructor(a, b, rest, k) { this.type = 'spring'; this.name = 'spring'; this.a = a; this.b = b; this.rest = rest; this.k = k; this.enabled = 1; }
  solve(W) { if (!this.enabled) return; const x = W.x, w = W.w, a = 3 * this.a, b = 3 * this.b, ws = w[this.a] + w[this.b]; if (!ws) return;
    const dx = x[a] - x[b], dy = x[a + 1] - x[b + 1], dz = x[a + 2] - x[b + 2], d = Math.hypot(dx, dy, dz); if (d < 1e-12) return;
    const C = d - this.rest, s = -C / (ws + (1 / this.k) * W.invSdt2) / d;
    x[a] += dx * s * w[this.a]; x[a + 1] += dy * s * w[this.a]; x[a + 2] += dz * s * w[this.a]; x[b] -= dx * s * w[this.b]; x[b + 1] -= dy * s * w[this.b]; x[b + 2] -= dz * s * w[this.b]; } }
/** Fit a spring between particle a and particle b of a body (rest = its free length unless given). */
export function spring(world, body, a, b, d = 'medium', o = {}) { const m = part('spring', d), g = new SpringGroup(a, b, o.rest ?? m.free / 1000, m.rateNperMm * 1000); body.groups.push(g); return { ...m, group: g }; }

// ---------------------------------------------------------------- TOOLS
export const TOOLS = {
  scalpel: { what: 'a very sharp small blade: cuts cloth, paper and clay along a line, exactly', cut: 'fine', reach: 0.002 },
  scissors: { what: 'two blades on a pivot: cuts cloth and paper along a line', cut: 'cloth', reach: 0.004 },
  hammer: { what: 'a steel head on a handle: drives nails, knocks things', marks: { 'tack hammer': { headKg: 0.2 }, 'claw hammer (16 oz)': { headKg: 0.454 }, 'framing (20 oz)': { headKg: 0.567 }, 'mallet': { headKg: 0.5, soft: true } },
    swing: 5, note: 'hammers are named by their head weight (16 oz = 0.454 kg); a swing at the head about 5 m/s (not sourced)' },
  multitool: { what: 'one handle, a dial of bits: screwdrivers, hex (Allen) keys, Torx, and the basic woodworking bits',
    bits: { flat: [3, 4, 5, 6, 8], phillips: ['#0', '#1', '#2', '#3'], torx: ['T10', 'T15', 'T20', 'T25', 'T30', 'T40'],
            hex: [1.5, 2, 2.5, 3, 4, 5, 6, 8, 10], drill: [2, 3, 4, 5, 6, 8, 10], awl: ['awl'], chisel: [6, 12, 19, 25], saw: ['small saw'], file: ['file'], square: ['try square'], tape: ['tape measure'] },   // hex sizes from the ISO 2936 list; Phillips by screw gauge: common practice, not sourced
    fit(job) { const j = String(job).toLowerCase();
      if (/#(0|1)\b|#2 |#3 |#4/.test(j)) return 'phillips #1';
      if (/#(6|8|10)\b|wood screw/.test(j)) return 'phillips #2';
      if (/#1[2-4]/.test(j)) return 'phillips #3';
      const m = j.match(/\bm(3|4|5|6|8|10|12|16|20)\b/); if (m) return 'hex ' + part('bolt', 'M' + m[1]).hexKey + ' mm (socket cap) or a spanner';
      if (/nail/.test(j)) return 'not the multitool: the hammer';
      if (/hole/.test(j)) return 'drill (a pilot hole about the screw\'s core)';
      if (/mortise|notch|groove/.test(j)) return 'chisel'; if (/cut|board|length/.test(j)) return 'saw'; if (/mark|start/.test(j)) return 'awl'; if (/smooth|edge/.test(j)) return 'file';
      if (/square|true/.test(j)) return 'try square'; if (/measure/.test(j)) return 'tape measure';
      return 'look the proper tool up (rule 13 covers tools): python3 tools/bookshelf.py find <the job>'; } },
  bucket: { what: 'a pail that holds things (and liquid, once liquid is on the shelf)', marks: { 'small (5 L)': { litres: 5 }, 'standard (10 L)': { litres: 10 }, 'builder (20 L)': { litres: 20 } }, material: 'HDPE plastic', note: 'liquid is not on the shelf yet: it holds solids and cloth only for now' },
  rag: { what: 'a piece of old cotton cloth: wipes paint off, polishes, mops a spill', material: 'cotton', size: [0.3, 0.3] },
  paint: { what: 'everything that puts colour on a made thing (the shelf\'s brush: STOCK.paint). NO TEXT: none of these ever write letters or words',
    marks: { 'pen': { width: 0.0005 }, 'marker': { width: 0.004 }, 'brush (small)': { width: 0.012 }, 'brush (25 mm)': { width: 0.025 }, 'brush (50 mm)': { width: 0.05 }, 'roller': { width: 0.075 }, 'spray': { width: 0.15, soft: true } } },   // common sizes, not sourced
  'sewing machine': { what: 'joins cloth to cloth with a lockstitch: ./sewing.mjs' },
};
export function tool(name, d) { const t = TOOLS[name]; if (!t) throw new Error('workshop: no tool "' + name + '". Tools: ' + Object.keys(TOOLS).join(', '));
  return t.marks ? { name, ...t, ...dialOf(t.marks, d) } : { name, ...t }; }
/** A paint stroke: every point of a made thing within the tool's width of the line from -> to takes the colour (no letters, ever). */
export function stroke(thing, paintFn, toolMark, hex, from, to) { const t = tool('paint', toolMark), r = t.width / 2, L = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]) || 1e-9, u = [(to[0] - from[0]) / L, (to[1] - from[1]) / L, (to[2] - from[2]) / L];
  return paintFn(thing, hex, (x, y, z) => { const px = x - from[0], py = y - from[1], pz = z - from[2], s = Math.max(0, Math.min(L, px * u[0] + py * u[1] + pz * u[2])); return Math.hypot(px - s * u[0], py - s * u[1], pz - s * u[2]) <= r; }); }
/** The hammer's knock: the momentum it gives (kg m/s) = head mass x swing speed. */
export function knock(mark = 'claw hammer (16 oz)') { const h = tool('hammer', mark); return { ...h, impulse: +(h.headKg * TOOLS.hammer.swing).toFixed(2) }; }
/** SCALPEL / SCISSORS: cut a cloth along the line from -> to. Every thread of the cloth that crosses the cut line is cut (its stretch and
 *  bend links let go). Works on the cloth's simulated grid; a finer grid cuts cleaner. Returns how many links were cut. */
export function cutCloth(world, cloth, from, to, toolName = 'scissors') { const t = tool(toolName), x = world.x, ab = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
  const L2 = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2 || 1e-12; let cut = 0;
  const side = (p) => { const q = [p[0] - from[0], p[1] - from[1], p[2] - from[2]], s = Math.max(0, Math.min(1, (q[0] * ab[0] + q[1] * ab[1] + q[2] * ab[2]) / L2)); return { s, d: [q[0] - s * ab[0], q[1] - s * ab[1], q[2] - s * ab[2]] }; };
  const crosses = (pi, pj) => { const a = side(pi), b = side(pj); if (a.s <= 0 || a.s >= 1 || b.s <= 0 || b.s >= 1) return false;
    return a.d[0] * b.d[0] + a.d[1] * b.d[1] + a.d[2] * b.d[2] < 0; };   // the two ends lie on opposite sides of the cut
  const P = i => [x[3 * i], x[3 * i + 1], x[3 * i + 2]];
  for (const g of cloth.body.groups) {
    if (g.type === 'tether' && g.ids && g.anchors) { for (let r = 0; r < g.ids.length; r++) if (crosses(P(g.ids[r]), P(g.anchors[r]))) { g.maxLen[r] = 1e9; cut++; } continue; }   // the cloth's hidden tethers to its pins: cut too
    if (!g || !g.ids || !g.rest || g.ids.length !== 2 * g.rest.length) continue; const ids = g.ids;
    for (let r = 0; r < g.rest.length; r++) { const i = ids[2 * r], j = ids[2 * r + 1]; if (i === j) continue;
      if (crosses(P(i), P(j))) { ids[2 * r + 1] = i; cut++; } } }   // a link from a point to itself does nothing: that thread is cut
  return cut; }
