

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
  // pine's E and MOR are READ from materials.mjs (recipe library, Dec 2 2026: they were typed twice; one place now)
  'pine': { E: MATERIALS.pine.E, G: 0.77 * GPa, ft: MATERIALS.pine.MOR, fs: 28.8 * MPa, fc: 49 * MPa, splitT: 3.2 * MPa, splitS: 9.6 * MPa, kind: 'fibrous',
    made: 'long fibre cells along the trunk: strong along the grain, it snaps ACROSS the grain on its stretched face first, and the fibres pull out of each other in splinters because they hold sideways about thirty times weaker',
    source: 'loblolly pine MOR 88.3 MPa, E 12.3 GPa (materials.mjs, The Wood Database); southern pine at 12%: tension parallel 146 MPa, tension perpendicular 4.5 MPa (FHWA-RD-04-097 table, found); loblolly shear parallel 9.6 MPa and tension perpendicular 3.2 MPa (USDA Wood Handbook FPL-GTR-190 table 5-3a, loblolly 12%: 9,600 / 3,200 kPa, RE-READ Dec 2 2026 in the 2010 PDF by the shelf-gaps team, the builder); G_LT ~ E/16 (common wood ratio, from memory); cross-grain shear = 3 x shear parallel (a PICK from the usual 3-4x); fc parallel 49 MPa (loblolly 12% compression parallel 49,200 kPa, same table, RE-READ Dec 2 2026)',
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

  'lime mortar (set)': { E: 1.5 * GPa, G: 1.5 * GPa / 2.4, ft: 0.10 * MPa, fs: 0.20 * MPa, fc: 2.0 * MPa, nu: 0.2, kind: 'brittle',
    made: 'the same lime, sand and water a month on: it has taken carbon dioxide back from the air and set into a weak, soft stone, far softer than the brick',
    source: 'E 1.5 GPa: inside 1.3-1.65 GPa, the three lime mortars of De Nardi, Cecchi & Ferrara, MATEC Web of Conferences 199, 02015 (2018), Table 4 (FE model inputs for NHL5 + Ca(OH)2 mortars, not a test of their own; CC BY 4.0; read Dec 5 2026); nu 0.2 RECALLED (common for mortar), G = E / 2(1 + nu). ft 0.10, fs 0.20 MPa: the mortar\'s OWN tension and shear, carried over from the wet row above (Lund University bond-wrench report; Springer M&S 2023 cohesion 0.29-0.41 for lime-cement): the bed itself, not the brick face (the face is MORTAR_BOND). fc 2 MPa RECALLED (not re-read)',
    checked: 'E is a model input in a CC BY paper, inside the range of the old RECALLED 1.5; fc and nu RECALLED. A set bed is a rigid box here: it does not creep, shrink or keep curing (FEMA 356 C7.3.2.5: old lime work loses its tension bond entirely; that is the "poor" row of MORTAR_BOND\'s spread, not this row)' },
};

const steelRow = (Fy, Fu, elong, grade) => { const E = MATERIALS.steel.E; return { E, G: E / 2.6, ft: Fu, fs: 0.6 * Fu, fc: Infinity, Fy, Fu, elong, hingeLen: 'depth', kind: 'ductile', grade,
  made: 'iron crystals with a little carbon: they slip along planes before anything cracks, so steel bends and stays bent, then necks and tears',
  source: 'E, Fy, Fu: materials.mjs steel (AISC values there); nu 0.3, shear 0.6 Fu, elongation: RECALLED (ASTM A36 / A992 minimums)',
  checked: 'yield and collapse are the beam formulas the weld uses (Mp = Fy Zp); the tear rule (hinge length = depth) is a GUESS' }; };
BREAK['steel'] = steelRow(MATERIALS.steel.Fy, MATERIALS.steel.Fu, 0.21, 'A992 (W beams)');
BREAK['steel (A36)'] = steelRow(MATERIALS.steel.grades['A36 (angles, channels, plate)'].Fy, MATERIALS.steel.grades['A36 (angles, channels, plate)'].Fu, 0.20, 'A36 (angles, channels, plate)');

const WH = 'USDA Wood Handbook FPL-GTR-190 (2010) ch. 5 table 5-3a, northern red oak 12% moisture (RE-READ Dec 2 2026 in the 2010 PDF, the row: sg 0.63, MOR 99,000 kPa, MOE 12,500 MPa, compression parallel 46,600 kPa, compression perpendicular 7,000 kPa, shear parallel 12,300 kPa, tension perpendicular 5,500 kPa); table 5-1 red oak G_LR/E_L 0.089';

BREAK['pine'].fc90 = 5.4 * MPa; BREAK['pine'].fc90src = 'USDA Wood Handbook FPL-GTR-190 (2010) ch. 5 table 5-3a, loblolly pine 12%: compression perpendicular to grain 5,400 kPa (re-read Dec 1 2026, fasteners.mjs PEG_WOOD; mean, proportional limit)';
BREAK['oak'] = { E: 12.5 * GPa, G: 0.089 * 12.5 * GPa, ft: 99 * MPa, fs: 12.3 * MPa, fc: 46.6 * MPa, splitT: 5.5 * MPa, splitS: 12.3 * MPa, kind: 'fibrous',
  reads: { break: 'ft = MOR (three-point bend, the snap)', bend: 'E (apparent, from the handbook\'s own centre-loaded bend tests; beamRigid shearStiff as pine)', glue: 'splitS / splitT (the wood beside a glue line)', crush: 'fc parallel to the grain', socket: 'fc90 across the grain (a peg\'s hole bottom, Dec 3)' },
  fc90: 7.0 * MPa, fc90src: 'USDA Wood Handbook FPL-GTR-190 (2010) ch. 5 table 5-3a, northern red oak 12%: compression perpendicular to grain 7,000 kPa (the row re-read Dec 2 2026, quoted in WH above; mean, proportional limit)',
  made: 'long fibre cells with big pores in rings (a ring-porous hardwood): denser and stiffer than pine, it snaps across the grain on its stretched face and splits along it',
  source: WH + '. fs (shear across the weld) = the handbook SHEAR PARALLEL 12.3 MPa: the lowest shear wood has, used as a sourced lower bound (cross-grain shear is higher, not sourced); pine\'s row uses 3 x shear parallel, a pick',
  checked: 'MOR is the quantity the beam weld snaps by (sigma = M c / I at break), the same as the pine row. E is the bending (apparent) modulus: the table footnote says bending tests, span/depth 14' };
// CONCRETE: materials.mjs fc 20.7 MPa (2,500-3,000 psi sidewalk/step mix) and E 4700 sqrt(fc). Its TENSILE (bending) strength is the modulus
// of rupture of ACI 318: fr = 0.62 lambda sqrt(fc') MPa (US form 7.5 lambda sqrt(fc') psi), lambda 1.0 for normal-weight concrete.
{ const C = MATERIALS.concrete, fcMPa = C.fc / MPa, fr = 0.62 * Math.sqrt(fcMPa) * MPa;
  BREAK['concrete'] = { E: C.E, G: C.E / 2.4, ft: fr, fs: fr, fc: C.fc, nu: 0.2, kind: 'brittle', apparentE: false,
    reads: { break: 'ft = ACI modulus of rupture (three-point bend, the crack from the stretched face)', crush: 'fc (cylinder strength)', bend: 'E (static modulus, not apparent: shear counted)' },
    made: 'sand and stone held in hardened cement paste: strong squeezed, about a tenth as strong pulled; it cracks rather than bends',
    source: 'fc 20.7 MPa and E 21.5 GPa read from materials.mjs concrete (its own sources); fr = 0.62 lambda sqrt(fc\') MPa, lambda 1 normal weight: ACI 318 modulus of rupture (SI form, as quoted by Engineers Edge "concrete modulus of rupture" and the TxDOT/PCI papers found Dec 2 2026; US 7.5 sqrt(fc\') psi); -> ' + (fr / MPa).toFixed(3) + ' MPa. nu 0.2 (EN 1992-1-1 3.1.3(4), RECALLED). fs = fr: concrete sheared fails in diagonal TENSION (Mohr: pure shear is a 45 degree tension), a PICK from that reasoning as the glass row',
    checked: 'fr is what a three-point bend reads (MOR), so the break kind reads it straight. Splitting tensile strength (lower, ~0.56 sqrt fc) is NOT this row' }; }
// HEMP ROPE: a rope holds only PULLED. Its breaking strength (dry) by diameter from the FAO Fisherman's Workbook (FAO, "Rope" > "Vegetable
// fibre ropes" > Hemp, columns "Standard": kg per 100 m and breaking strength R kgf, dry; read Dec 2 2026 at fao.org/4/ah827e/ah827e03.htm and
// the PDF ah827e01.pdf). One row a diameter: BREAK['hemp rope (13mm)'], grade "13mm". ft = R / (pi d^2 / 4) on the GROSS circle (how rope
// strength is quoted); a recipe models the rope as the SQUARE of the same area (side d sqrt(pi)/2): recipe.mjs checks the area, and refuses
// a rope that is not pulled (no bend, no break kind, no push). Density from the same table: kg/100 m over the gross circle.
export const ROPE_TABLES = { 'hemp rope': { src: 'FAO Fisherman\'s Workbook, Rope: Vegetable fibre ropes, Hemp, Standard (diameter mm, kg/100 m, R kgf breaking strength dry); read Dec 2 2026',
  rows: { 10: [6.6, 631], 11: [8.5, 745], 13: [11.3, 994], 14: [14.3, 1228], 16: [17.2, 1449], 19: [25.3, 2017], 21: [30.0, 2318], 24: [40.2, 3091], 29: [59.0, 4250], 32: [72.8, 5175], 37: [94.8, 6456], 40: [112.0, 7536], 48: [161.0, 10632] } } };
/** a rope's breaking load (N) straight from its sourced table; a diameter not in the table throws (no interpolation) */
export const ropeBreakN = (name, dMm) => { const T = ROPE_TABLES[name], r = T && T.rows[dMm]; if (!r) throw new Error(`breaking: no sourced breaking load for a ${dMm} mm "${name}" (ROPE_TABLES: ${T ? Object.keys(T.rows).join(', ') + ' mm' : 'none'})`); return r[1] * 9.80665; };
for (const [d, [kg100, Rkgf]] of Object.entries(ROPE_TABLES['hemp rope'].rows)) { const A = Math.PI * (d / 1000) ** 2 / 4, ft = Rkgf * 9.80665 / A, eps = 0.13;
  BREAK['hemp rope (' + d + 'mm)'] = { E: ft / eps, G: ft / eps / 2.6, ft, fs: ft, fc: ft, kind: 'rope', apparentE: false, ropeD: d / 1000, density: kg100 / 100 / A, grade: d + 'mm',
    reads: { pull: 'ft x the gross circle = R, the table\'s breaking strength (a jaw + crosshead pull)', break: 'REFUSED (a rope has no bending strength)', bend: 'REFUSED', push: 'REFUSED' },
    made: 'hemp fibres spun into yarns, yarns into strands, three strands laid into rope: strong pulled, useless pushed or bent',
    source: ROPE_TABLES['hemp rope'].src + ': ' + d + ' mm, ' + kg100 + ' kg/100 m, R ' + Rkgf + ' kgf = ' + (Rkgf * 9.80665).toFixed(0) + ' N -> ' + (ft / MPa).toFixed(2) + ' MPa on the gross circle; density ' + (kg100 / 100 / A).toFixed(0) + ' kg/m3 (same row). E = ft / 0.13: elongation at break 13% is a GUESS for hemp inside manila\'s 10-16% (CWC rope catalogue 10-15% manila/sisal; Certex manila 3-strand ~16%; found Dec 2 2026 by search summary, NOT hemp: hemp stretch is a GAP). G, fs, fc: GUESS = ft (never read: the runner refuses a rope that is sheared, bent or pushed)',
    checked: 'the break load is the table\'s own number at the table\'s own diameter; the stretch before it is a guess and changes only how far the crosshead travels' }; }
// green woods (wind.mjs's trees) and any other material with E + MOR on the shelf: brittle like pine, read straight from materials.mjs
for (const [n, m] of Object.entries(MATERIALS)) if (!BREAK[n] && m.E && m.MOR) BREAK[n] = { E: m.E, G: m.E / 16, ft: m.MOR, fs: m.MOR / 3, fc: m.MOR / 1.8, kind: 'fibrous',
  source: 'E and MOR from materials.mjs (' + n + '); G = E/16, fs = MOR/3, fc = MOR/1.8: wood ratios from the pine row above (GUESS for this species)', checked: 'not run' };

export const MORTAR_BOND = {
  'brick|lime mortar': {
    set: 'lime mortar (set)',
    fv0: { MPa: 0.19, is: 'SOURCED', src: 'De Nardi, Cecchi & Ferrara (authors as the search index gives them; the title page did not extract), a triplet study of healing in lime-based mortars, MATEC Web of Conferences 199, 02015 (2018), doi 10.1051/matecconf/201819902015, Table 3: "undamaged, instantaneous test" triplets, fv0 0.19 MPa (SD 0.07). Clay brick 250x120x60 (18 MPa, wetted 200 s before laying), NHL5 + Ca(OH)2 1:1, binder:sand 1:3, 10 mm joints, 28 days at 23 C / 50% RH, EN 1052-3 triplets, 3 per case. Licence CC BY 4.0. Read Dec 5 2026' },
    mu: { value: 0.29, is: 'SOURCED', src: 'same paper, same row: friction coefficient 0.29 (SD 0.14), fitted from two pre-compressions only (0 and 0.6 MPa): the weakest number in this row, said plainly. Codes use about 0.4 for design (EN 1996-1-1, RECALLED, paywalled: cited, not copied)' },
    ft: { MPa: 0.09, is: 'SOURCED', src: 'FEMA 356 (Nov 2000) Table 7-1, default lower-bound flexural tensile strength of URM, "fair" 10 psi = 0.069 MPa, x 1.3 to expected (Table 7-2) = 0.090 MPa. FEMA 356 C7.3.2.5: the flexural tension of older brick walls in lime mortar "may often be neglected". US federal work, public domain. Read Dec 5 2026 (p. 7-3, 7-6)' },
    spread: 'life is varied. Shear bond fv0: FEMA 356 Table 7-1 bed-joint shear, running bond, lower bound poor 13 / fair 20 / good 27 psi = 0.090 / 0.138 / 0.186 MPa, x 1.3 expected = 0.117 / 0.179 / 0.242 MPa (public domain); De Nardi 2018: 0.19 fresh (28 d), 0.41 after 3 months cured under water (CC BY). Tension bond ft: FEMA 356 poor 0 / fair 0.069 / good 0.138 MPa lower bound (x 1.3 expected: 0 / 0.090 / 0.179). Friction mu: 0.29 +/- 0.14 (De Nardi), 0.20 after water curing; cracked lime-cement interface 0.69 (Esposito, Sasikumar & Cabboi, Materials and Structures 59:201 (2026), CC BY, number read in a search summary, not in the paper body). Fresh lab bed = the row; a 100-year-old wall sits at FEMA "poor": no tension, about half the shear.' },
};
export const breakOf = (name, grade) => { const key = grade ? name + ' (' + String(grade).split(' ')[0] + ')' : name, b = BREAK[key];
  if (!b) { const kin = Object.keys(BREAK).filter(k => k.startsWith(name + ' ('));
    throw new Error('breaking: no break numbers for "' + name + '"' + (grade ? ' grade "' + grade + '"' : '') + (kin.length ? ' (its sourced rows: ' + kin.join(', ') + '; name one with "grade")' : ' (add a sourced row to BREAK: "' + key + '")')); }
  return b; };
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

    beam(s) { const t = beamRigid(R, s); things.push(t); return t; },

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

export const LIMP_BEND_TAU = { s: 0.1, is: 'GUESS', src: 'no free open damping number for a laid fibre rope found (SWING-A.md, Dec 5): a rope\'s kinks die in about a tenth of a second' };
export function beamRigid(R, s) {
  const mat = s.material || 'pine', m = breakOf(mat, s.grade), n = s.segs ?? 10, L = s.len, b = s.b, h = s.h, at = s.at || [0, 0, 0], seg = L / n, rho = m.density ?? density(mat, 571);   // a row may carry its own density (a rope: kg/m by diameter)
  const ductile = m.kind === 'ductile', shearStiff = s.shearStiff ?? m.apparentE ?? !ductile;   // apparentE false: a real (not shear-free bending) modulus (concrete, rope)
  const pieces = [], welds = [];

  const Y = s.along === 'y';

  if (s.limp && m.kind !== 'rope') throw new Error(`beam: "limp" is a rope's (a ${mat} is not a rope: it holds its bending)`);
  // LIMP_BEND_TAU (GUESS, Dec 5): a real rope's kinks and buzz die fast (fibres rub); no free open number for a fibre rope's internal damping
  // was found (SWING-A.md, GAP logged). 0.1 s: a 2 m swing rope's string buzz (~8 Hz) is gone in well under a second; a catenary (~1.5 s
  // sway) settles about critically. It acts only on the links' RELATIVE turning: a rope swinging straight loses nothing to it.
  for (let i = 0; i < n; i++) pieces.push(R.box({ size: Y ? [h, seg * 0.999, b] : [seg * 0.999, h, b], at: Y ? [at[0], at[1] - L / 2 + (i + 0.5) * seg, at[2]] : [at[0] - L / 2 + (i + 0.5) * seg, at[1], at[2]], mass: rho * seg * b * h, material: mat, name: (s.name || 'beam') + i }));
  // plastic moduli about the weld's e1 (= y, the depth: Zp = h b^2 / 4) and e2 (= z: Zp = b h^2 / 4)
  const plastic = ductile ? { fy: m.Fy, Mp: [m.Fy * h * b * b / 4, m.Fy * b * h * h / 4], Mu: [m.Fu * h * b * b / 4, m.Fu * b * h * h / 4], thu: 2 * m.elong } : null;
  for (let i = 0; i + 1 < n; i++) welds.push(R.weld(pieces[i], pieces[i + 1], { E: m.E, G: m.G, ft: m.ft, fs: m.fs, fc: m.fc, mu: m.mu || 0, kappa: shearStiff ? 1e3 : 5 / 6, plastic,
    at: Y ? [at[0], at[1] - L / 2 + (i + 1) * seg, at[2]] : [at[0] - L / 2 + (i + 1) * seg, at[1], at[2]], normal: Y ? [0, 1, 0] : [1, 0, 0], e1: Y ? [1, 0, 0] : [0, 1, 0], face: [h, b], L: seg, name: (s.name || 'beam') + '-joint' + i, tag: ductile ? 'steel' : 'wood', ...(s.limp ? { limp: true, bendTau: LIMP_BEND_TAU.s } : {}) }));
  return { kind: 'beam', pieces, welds, material: mat, grade: m.grade, b, h, len: L, at, seg, ductile, shearStiff, plastic, numbers: m, along: Y ? 'y' : 'x', ...(s.limp ? { limp: true } : {}) };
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

export const BREAKING = { BREAK, PREDICT, breakWorld, breakOf, splinters, beamRigid, MORTAR_BOND };
