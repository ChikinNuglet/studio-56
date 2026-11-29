

// steel beams and add them to the studio" / "look up schematics for the pieces" / "make blueprints". GENERIC: these are
// stock building pieces anyone buys by the length from a steel yard; reuse anywhere.
//
//   import { section, SECTIONS, hardware, sectionMesh } from './sections.mjs';
//   section('W', '8x31')     -> { kind: 'W', name: 'W8x31', d: 203.2, b: 203.2, tf: 11.2, tw: 7.4 (mm), A: 5884 (mm2), kgm: 46.2, boxes(), profile() ... }
//   section('L', 0.3)        -> the angle 30% along the dial (sizes come in steps: a number lands on the nearest real size)
//   section('C', 'C6x8.2').boxes(2.0, 'z')  -> the channel cut 2 m long, as the plain boxes it is made of (web + flanges), metres, centred
//   sectionMesh(sec, 2.0)    -> a closed mesh of that length: make(world, 'steel', sectionMesh(...)) weighs what that steel weighs
//   hardware('anchor rod', 'M16') / hardware('strut channel') / hardware('pipe clamp', 0.5) / hardware('threaded rod', 'M10')
//
// THE SCHEMATIC of each kind (looking down the length; d = depth, b = flange or leg width, tf = flange thickness, tw = web thickness):
//   W (wide flange / I beam)    C (channel)          L (angle)          FB (flat bar)     PL (plate)
//     ___________               ______               |                  ______            ____________
//    |____   ____|  tf         |   ___| tf           |                 |______| t        |____________| t
//         | |                  |  |                  | t
//         | |  tw     d        |  | tw   d           |______
//     ____| |____              |  |___               |______| t
//    |___________|             |______|                 b
//          b                      b
// Every number below says where it came from; "common size, not sourced" says when it did not (rule 12). Fillets and the channel's
// sloped inner flange (about 2 in 12) are left out of the boxes: the drawn shape is the schematic, the AREA is the table's.
import { MATERIALS } from './materials.mjs';
const IN = 25.4, STEEL = MATERIALS.steel.density;

export const SECTIONS = {
  W: { what: 'a wide-flange beam (an I beam with wide flanges): two flat flanges joined by a thin web; the flanges carry the bending, the web the shear. Beams, columns, posts, girders',
    units: 'in', standard: 'ASTM A6 shapes, steel ASTM A992',
    source: 'AISC Steel Construction Manual Table 1-1 rows as reprinted (with permission) in Strength of Materials, Appendix A, Table A.1 (Lord, Richardson, Davison, Dillard, Virginia Tech; LibreTexts, CC BY-NC-SA 4.0)',
    checked: 'one table, values as printed there (2 decimals); area x 7850 kg/m3 checked against the weight in the name (sections-test.mjs)',
    marks: { '8x13': { d: 7.99, b: 4.00, tf: 0.26, tw: 0.23, A: 3.84, Ix: 39.6 }, '8x21': { d: 8.28, b: 5.27, tf: 0.40, tw: 0.25, A: 6.16, Ix: 75.3 },
      '8x31': { d: 8.00, b: 8.00, tf: 0.44, tw: 0.29, A: 9.12, Ix: 110 }, '8x40': { d: 8.25, b: 8.07, tf: 0.56, tw: 0.36, A: 11.7, Ix: 146 },
      '10x19': { d: 10.2, b: 4.02, tf: 0.40, tw: 0.25, A: 5.62, Ix: 96.3 }, '10x30': { d: 10.5, b: 5.81, tf: 0.51, tw: 0.30, A: 8.84, Ix: 170 },
      '10x39': { d: 9.92, b: 7.99, tf: 0.53, tw: 0.32, A: 11.5, Ix: 209 }, '10x68': { d: 10.4, b: 10.1, tf: 0.77, tw: 0.47, A: 20.0, Ix: 394 },
      '12x22': { d: 12.3, b: 4.03, tf: 0.43, tw: 0.26, A: 6.48, Ix: 156 }, '12x26': { d: 12.2, b: 6.49, tf: 0.38, tw: 0.23, A: 7.65, Ix: 204 },
      '12x50': { d: 12.2, b: 8.08, tf: 0.64, tw: 0.37, A: 14.6, Ix: 391 }, '12x53': { d: 12.1, b: 10.0, tf: 0.58, tw: 0.35, A: 15.6, Ix: 425 },
      '12x106': { d: 12.9, b: 12.2, tf: 0.99, tw: 0.61, A: 31.2, Ix: 933 } } },
  C: { what: 'a channel (American Standard C shape): a web with two short flanges on ONE side; bolts flat against a wall or another piece by its back. Rails, trimmers, stair stringers, frames',
    units: 'in', standard: 'ASTM A6 shapes, steel ASTM A36',
    source: 'Standard C-shape table attributed to the AISC Steel Construction Manual 16th ed., Part 1 (steelcalculator.pages.dev, marked preliminary); depth, area, web and flange width agree with Engineering ToolBox "American Standard Steel Channels"',
    checked: 'two web tables agree on d, b, tw, A; tf (average flange thickness) from one only. Inner flange slope 2:12 drawn square',
    marks: { 'C3x4.1': { d: 3.00, b: 1.410, tf: 0.273, tw: 0.170, A: 1.21 }, 'C4x5.4': { d: 4.00, b: 1.584, tf: 0.296, tw: 0.184, A: 1.59 },
      'C5x6.7': { d: 5.00, b: 1.750, tf: 0.320, tw: 0.190, A: 1.97 }, 'C6x8.2': { d: 6.00, b: 1.920, tf: 0.343, tw: 0.200, A: 2.40 },
      'C8x11.5': { d: 8.00, b: 2.260, tf: 0.390, tw: 0.220, A: 3.38 }, 'C10x15.3': { d: 10.0, b: 2.600, tf: 0.436, tw: 0.240, A: 4.49 } } },
  L: { what: 'an angle (equal legs): two legs at a right angle, one thickness. Brackets, braces, cleats, ledges, trapeze hangers, the edge of anything',
    units: 'mm', standard: 'EN 10056-1 (metric marks) and AISC L shapes (inch marks); steel S275 / A36',
    source: 'EN 10056-1 20x20x3 = 0.88 kg/m (BS EN 10056-1:2017 table excerpt; Wermac lists 0.902); 25x25x3 = 1.12 kg/m and 30x30x3 = 1.36 kg/m (Voss, S275JR catalogue); L2x2x1/4 0.938 in2, L3x3x1/4 1.44 in2, L4x4x3/8 2.86 in2 (Engineers Edge, ASTM A36 angle properties)',
    checked: 'the metric weights are suppliers\' catalogue values (one excerpt of the standard); inch areas from one table; legs and thickness are the name itself',
    marks: { '20x20x3': { b: 20, t: 3, kgm: 0.88 }, '25x25x3': { b: 25, t: 3, kgm: 1.12 }, '30x30x3': { b: 30, t: 3, kgm: 1.36 },
      'L2x2x1/4': { b: 2 * IN, t: 0.25 * IN, A: 0.938 * IN * IN }, 'L3x3x1/4': { b: 3 * IN, t: 0.25 * IN, A: 1.44 * IN * IN }, 'L4x4x3/8': { b: 4 * IN, t: 0.375 * IN, A: 2.86 * IN * IN } } },
  FB: { what: 'flat bar: a plain rectangle of steel, sold by width x thickness. Straps, hangers, X-bracing, hooks, stair nosings',
    units: 'mm', standard: 'hot-rolled flat (EN 10058 covers these; widths and thicknesses here are common stock sizes)',
    source: 'common stock sizes, not sourced to a table (a rectangle: its area is width x thickness, its weight is that x 7850)', checked: 'the weight follows from the size exactly; which sizes a yard stocks: not checked',
    marks: { '10x5': { b: 10, t: 5 }, '15x5': { b: 15, t: 5 }, '20x5': { b: 20, t: 5 }, '25x6': { b: 25, t: 6 }, '30x8': { b: 30, t: 8 }, '40x10': { b: 40, t: 10 }, '50x10': { b: 50, t: 10 }, '100x12': { b: 100, t: 12 } } },
  PL: { what: 'plate: flat steel cut to any outline; sold by thickness. Base plates, sole plates, gussets, landing plates (checker plate has a raised pattern for grip)',
    units: 'mm', standard: 'hot-rolled plate (S275 / A36)',
    source: 'common plate thicknesses, not sourced to a table', checked: 'thickness only; the outline is cut to the job',
    marks: { '3 mm': { t: 3 }, '5 mm checker': { t: 5, checker: true }, '6 mm': { t: 6 }, '10 mm': { t: 10 }, '12 mm': { t: 12 }, '20 mm': { t: 20 }, '25 mm': { t: 25 } } },   // (named 'N mm', not 'N': JS puts number-like keys first, which would break the dial's order)
};

function dialOf(marks, d) { const names = Object.keys(marks);
  if (typeof d === 'string') { const k = d in marks ? d : names.find(n => n.toLowerCase().replace(/^[a-z]+/, '') === d.toLowerCase().replace(/^[a-z]+/, ''));
    if (!k) throw new Error('sections: no mark "' + d + '". Marks: ' + names.join(', ')); return [k, marks[k]]; }
  const k = Math.max(0, Math.min(1, d ?? 0.5)), i = Math.round(k * (names.length - 1)); return [names[i], marks[names[i]]]; }

/** one rolled section off the rack: real sizes in mm, its area (mm2) and weight per metre, the boxes it is made of, its outline */
export function section(kind, dial) {
  const K = SECTIONS[kind]; if (!K) throw new Error('sections: no kind "' + kind + '". Kinds: ' + Object.keys(SECTIONS).join(', '));
  const [mark, m] = dialOf(K.marks, dial), u = K.units === 'in' ? IN : 1, s = { kind, mark, what: K.what, source: K.source, checked: K.checked, standard: K.standard };
  if (kind === 'W' || kind === 'C') Object.assign(s, { name: kind === 'W' ? 'W' + mark : mark, d: m.d * u, b: m.b * u, tf: m.tf * u, tw: m.tw * u, A: m.A * u * u, Ix: m.Ix != null ? m.Ix * u ** 4 : null,
    lbPerFt: +mark.split('x').pop() });
  else if (kind === 'L') Object.assign(s, { name: mark.startsWith('L') ? mark : 'L' + mark, b: m.b, d: m.b, t: m.t, A: m.A ?? (m.kgm ? m.kgm / STEEL * 1e6 : (2 * m.b - m.t) * m.t), kgmTable: m.kgm ?? null });
  else if (kind === 'FB') Object.assign(s, { name: 'FB' + mark, b: m.b, d: m.t, t: m.t, A: m.b * m.t });
  else Object.assign(s, { name: 'PL ' + mark, t: m.t, checker: !!m.checker });
  if (s.A) s.kgm = +(s.A * 1e-6 * STEEL).toFixed(3);
  /** the plain rectangles the section is made of, in mm, in its own cross-section plane (x across, y up, centred on the bounding box) */
  s.rects = () => { const R = [];
    if (kind === 'W') { R.push([0, s.d / 2 - s.tf / 2, s.b, s.tf], [0, -s.d / 2 + s.tf / 2, s.b, s.tf], [0, 0, s.tw, s.d - 2 * s.tf]); }
    else if (kind === 'C') { const x0 = -s.b / 2; R.push([x0 + s.tw / 2, 0, s.tw, s.d], [x0 + s.tw + (s.b - s.tw) / 2, s.d / 2 - s.tf / 2, s.b - s.tw, s.tf], [x0 + s.tw + (s.b - s.tw) / 2, -s.d / 2 + s.tf / 2, s.b - s.tw, s.tf]); }
    else if (kind === 'L') { const x0 = -s.b / 2, y0 = -s.b / 2; R.push([0, y0 + s.t / 2, s.b, s.t], [x0 + s.t / 2, y0 + s.t + (s.b - s.t) / 2, s.t, s.b - s.t]); }   // the L: a flat leg along the bottom, the upright leg on the left
    else if (kind === 'FB') R.push([0, 0, s.b, s.t]);
    return R; };
  /** the outline, mm, closed (for drawing a sketch or extruding) */
  s.profile = () => { if (kind === 'W') { const b = s.b / 2, d = s.d / 2, w = s.tw / 2, f = s.tf; return [[-b, -d], [b, -d], [b, -d + f], [w, -d + f], [w, d - f], [b, d - f], [b, d], [-b, d], [-b, d - f], [-w, d - f], [-w, -d + f], [-b, -d + f]]; }
    if (kind === 'C') { const b = s.b / 2, d = s.d / 2, x1 = -b + s.tw, f = s.tf; return [[-b, -d], [b, -d], [b, -d + f], [x1, -d + f], [x1, d - f], [b, d - f], [b, d], [-b, d]]; }
    if (kind === 'L') { const h = s.b / 2, t = s.t; return [[-h, -h], [h, -h], [h, -h + t], [-h + t, -h + t], [-h + t, h], [-h, h]]; }
    if (kind === 'FB') return [[-s.b / 2, -s.t / 2], [s.b / 2, -s.t / 2], [s.b / 2, s.t / 2], [-s.b / 2, s.t / 2]];
    return null; };
  /** the section cut to a length (metres), as boxes { size, at } in metres. axis = the direction the length runs ('x' | 'y' | 'z');
   *  up = which way the section's own y points ('y' or 'x' or 'z', must differ from axis); flip = mirror across (a channel or angle facing the other way) */
  s.boxes = (len, axis = 'x', o = {}) => { const up = o.up ?? (axis === 'y' ? 'z' : 'y'), ax = 'xyz'.indexOf(axis), uy = 'xyz'.indexOf(up), ux = 3 - ax - uy, fx = o.flipX ? -1 : 1, fy = o.flipY ? -1 : 1;
    if (kind === 'PL') { const sz = [0, 0, 0]; sz[ax] = len; sz[uy] = s.t / 1000; sz[ux] = (o.width ?? 0.1); return [{ size: sz, at: [0, 0, 0] }]; }
    return s.rects().map(([cx, cy, w, h]) => { const size = [0, 0, 0], at = [0, 0, 0]; size[ax] = len; size[ux] = w / 1000; size[uy] = h / 1000; at[ux] = fx * cx / 1000; at[uy] = fy * cy / 1000; return { size, at }; }); };
  return s; }

/** a closed mesh of the section cut to length (metres, along x): the boxes side by side (they do not overlap, so its volume is the section's) */
export function sectionMesh(sec, len, axis = 'x', o = {}) { const P = [], I = [];
  for (const b of sec.boxes(len, axis, o)) { const [sx, sy, sz] = b.size.map(v => v / 2), [x, y, z] = b.at, k = P.length / 3;
    for (const [a, c, e] of [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1], [-1, 1, -1], [1, 1, -1], [1, 1, 1], [-1, 1, 1]]) P.push(x + a * sx, y + c * sy, z + e * sz);
    for (const i of [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7]) I.push(k + i); }
  return { positions: new Float32Array(P), index: new Uint32Array(I) }; }

// ---------------------------------------------------------------- THE HARDWARE a steel frame hangs on (each on one dial)
export const HARDWARE = {
  'anchor rod': { what: 'a threaded rod cast into (or drilled and set into) the floor: a column\'s or machine\'s base plate goes over it and a nut clamps it down. EVERY column gets at least four',
    rule: 'all columns anchored by a minimum of 4 anchor rods (OSHA 29 CFR 1926.755(a)(1)); the assembly must resist a 300 lb load 18 in from the column face (1926.755(a)(2))',
    grades: { 36: 'yield 36 ksi', 55: 'yield 55 ksi', 105: 'yield 105 ksi (needs a 14% elongation call-out to be ductile, AISC)' },
    source: 'OSHA 1926.755 (osha.gov); ASTM F1554 title: anchor bolts, steel, 36, 55 and 105-ksi yield strength (astm.org); the grade 105 note: AISC Modern Steel',
    marks: { M12: { d: 12 }, M16: { d: 16 }, M20: { d: 20 }, M24: { d: 24 }, 'M30': { d: 30 } }, checked: 'rule and grades from the standards\' own pages; diameters are the metric bolt sizes (workshop.mjs bolt)' },
  'strut channel': { what: 'a light cold-formed steel channel with in-turned lips and slots, the standard rail for a trapeze hanger: two threaded rods from above, the strut across, the pipes clamped on top',
    source: 'Unistrut P3300 / Haydon / B-Line B22: 1-5/8 x 1-5/8 in (41 x 41 mm), 12 gauge (2.66 mm), slots for 5/8 in threaded rod; "commonly used for trapeze supports" (Unistrut product page)',
    marks: { '41x41 12ga': { b: 41.3, d: 41.3, t: 2.66, rod: '5/8 in (M16)' }, '41x21 12ga': { b: 41.3, d: 20.6, t: 2.66, rod: '5/8 in (M16)' } }, checked: 'size and gauge from three makers that agree; the half-height strut from one listing' },
  'threaded rod': { what: 'all-thread rod: hangs a trapeze or a lamp from the steel above, nuts and washers at both ends',
    source: 'metric thread sizes as workshop.mjs bolt (ISO 898-1); which rod for which pipe load is in MSS SP-58, NOT looked up (logged)', marks: { M8: { d: 8 }, M10: { d: 10 }, M12: { d: 12 }, M16: { d: 16 } }, checked: 'sizes only' },
  'pipe clamp': { what: 'a two-piece steel band round a pipe, bolted tight, its foot bolted to a strut or angle: the pipe rests in it, cannot roll off',
    source: 'common sizes, not sourced (sized by the pipe it holds: the band\'s inside = the pipe\'s outside)', marks: { '15 mm pipe': { pipe: 15, band: 25, t: 2, bolt: 'M6' }, '28 mm pipe': { pipe: 28, band: 25, t: 2, bolt: 'M8' }, '54 mm pipe': { pipe: 54, band: 30, t: 3, bolt: 'M8' }, '108 mm pipe': { pipe: 108, band: 40, t: 4, bolt: 'M10' } },
    checked: 'not sourced: proportions by the job' },
};
export function hardware(name, dial) { const H = HARDWARE[name]; if (!H) throw new Error('sections: no hardware "' + name + '". Have: ' + Object.keys(HARDWARE).join(', '));
  const [mark, m] = dialOf(H.marks, dial ?? 0.5); return { name, mark, what: H.what, rule: H.rule, source: H.source, checked: H.checked, ...m }; }
