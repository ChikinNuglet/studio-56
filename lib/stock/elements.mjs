// elements.mjs: THE ELEMENT TABLE, ONE SHELF FOR ALL 118 (team The One Shelf, Nov 27 2026; GENERIC, reuse anywhere).

// that every other piece reads from: each element's number, symbol, mass, density and whatever the studio already uses, each value with its source."
// Before this, element numbers were typed by hand inside single pieces (rust, fire, gaslight, optics, spectral, materials). They live HERE now;
// those pieces read from it (the studio research notes (not shipped) has the before/after same-results table).
//
//   import { ELEMENTS, element, molarMass, molarVolume, densityKgM3, isLocked } from './elements.mjs';
//   element('Fe') / element(26) / element('iron')  -> { Z, symbol, name, weight, density, optical?, lines? }
//     .weight  = { std: '55.845(2)' as printed, value, uncertainty, interval: [lo, hi] | null, abridged, abridgedUncertainty, use, notes, source }
//                use = the number to calculate with: the full standard value, or (for interval elements) CIAAW's abridged value. null + reason when
//                CIAAW gives no standard atomic weight (no stable isotopes, e.g. Tc, Pm, Po..Ac, Np..Og).
//     .density = { value (g/cm3) | null, range: [lo, hi] | null, state: 'solid' | 'liquid' | 'gas', condition, predicted, source }
//     .optical = { nk: { rows: [[nm, n, k], ...], source } }  (Fe, Cu: what the studio's metal light reads)
//     .lines   = { tube: [[nm, weight], ...], source }        (Ne, He, Ar, Hg: what gaslight.mjs reads)
//   molarMass('C6H10O5') -> 162.141 g/mol (a plain formula parser: element symbols, counts, ( ) and [ ] brackets; nothing more)
//   molarVolume('Fe') -> m3/mol of the pure element at its table density (M / rho)
//   densityKgM3('Al') -> 2700 (g/cm3 x 1000; null when the table has none)
//   isLocked(thingOrFormula) -> { locked, category } : THE PLAYER LOCK LIST (locks.mjs). Call it before showing a player any recipe.
//
// SOURCE LABELS (every value says one):
//   SOURCED  = read this session from a named published table (page read, never a downloaded file), or moved unchanged from a shelf piece that
//              already cited its table.
//   RECALLED = from memory of a standard table, NOT re-read.     GUESS = a pick.     null = unknown or not applicable, with the reason.
//
// ANSWER KEYS READ (web pages, Nov 27 2026; no file downloaded):
//   W1 CIAAW "Standard Atomic Weights 2024" (ciaaw.org/atomic-weights.htm; based on IUPAC Atomic Weights 2021, Gd / Lu / Zr revised 2024).
//   W2 CIAAW "Abridged Standard Atomic Weights 2024" (ciaaw.org/abridged-atomic-weights.htm).
//   D1 Wikipedia "List of chemical elements", density column (its footnote: "Values in ( ) brackets are predictions"; it cites the
//      "Densities of the elements" data page). D2 that data page: solids near room temperature, liquids as stated, gases at 0 C, 101.325 kPa;
//      it compiles WebElements, CRC Handbook 84th ed. (2003) and Lange's 15th ed. (1999). Allotrope / state notes below are from D2.
//   N1 NIST "Handbook of Basic Atomic Spectroscopic Data", Strong Lines of Neon / Helium / Argon / Mercury (air wavelengths): every tube line
//      wavelength in gaslight.mjs was checked there to 0.1 nm (all agree; Hg 491.6 nm is not in N1's strong-lines list: RECALLED).
//   O3 / O4 Johnson & Christy 1974 (iron) / 1972 (copper) n + ik, as already on the shelf (optics.mjs O3 / O4; SPECS-optics.md). Re-checking
//      them needs a download (refractiveindex.info serves the rows only as CSV / TXT files): GAP, needs download OK.
export { LOCKED, isLocked } from './locks.mjs';

// Z, symbol, name, standard atomic weight (W1, as printed, spaces removed), W1 notes, abridged (W2), density g/cm3 (D1, as printed)
const TABLE = `1	H	hydrogen	[1.00784,1.00811]	m	1.0080±0.0002	0.00008988
2	He	helium	4.002602(2)	g r	4.0026±0.0001	0.0001785
3	Li	lithium	[6.938,6.997]	m	6.94±0.06	0.534
4	Be	beryllium	9.0121831(5)		9.0122±0.0001	1.85
5	B	boron	[10.806,10.821]	m	10.81±0.02	2.34
6	C	carbon	[12.0096,12.0116]		12.011±0.002	2.267
7	N	nitrogen	[14.00643,14.00728]	m	14.007±0.001	0.0012506
8	O	oxygen	[15.99903,15.99977]	m	15.999±0.001	0.001429
9	F	fluorine	18.998403162(5)		18.998±0.001	0.001696
10	Ne	neon	20.1797(6)	g m	20.180±0.001	0.0009002
11	Na	sodium	22.98976928(2)		22.990±0.001	0.968
12	Mg	magnesium	[24.304,24.307]		24.305±0.002	1.738
13	Al	aluminium	26.9815384(3)		26.982±0.001	2.70
14	Si	silicon	[28.084,28.086]		28.085±0.001	2.3290
15	P	phosphorus	30.973761998(5)		30.974±0.001	1.823
16	S	sulfur	[32.059,32.076]		32.06±0.02	2.07
17	Cl	chlorine	[35.446,35.457]	m	35.45±0.01	0.0032
18	Ar	argon	[39.792,39.963]		39.95±0.16	0.001784
19	K	potassium	39.0983(1)		39.098±0.001	0.89
20	Ca	calcium	40.078(4)	g	40.078±0.004	1.55
21	Sc	scandium	44.955907(4)		44.956±0.001	2.985
22	Ti	titanium	47.867(1)		47.867±0.001	4.506
23	V	vanadium	50.9415(1)		50.942±0.001	6.11
24	Cr	chromium	51.9961(6)		51.996±0.001	7.15
25	Mn	manganese	54.938043(2)		54.938±0.001	7.21
26	Fe	iron	55.845(2)		55.845±0.002	7.874
27	Co	cobalt	58.933194(3)		58.933±0.001	8.90
28	Ni	nickel	58.6934(4)	r	58.693±0.001	8.908
29	Cu	copper	63.546(3)	r	63.546±0.003	8.96
30	Zn	zinc	65.38(2)	r	65.38±0.02	7.14
31	Ga	gallium	69.723(1)		69.723±0.001	5.91
32	Ge	germanium	72.630(8)		72.630±0.008	5.323
33	As	arsenic	74.921595(6)		74.922±0.001	5.727
34	Se	selenium	78.971(8)	r	78.971±0.008	4.81
35	Br	bromine	[79.901,79.907]		79.904±0.003	3.1028
36	Kr	krypton	83.798(2)	g m	83.798±0.002	0.003749
37	Rb	rubidium	85.4678(3)	g	85.468±0.001	1.532
38	Sr	strontium	87.62(1)	g r	87.62±0.01	2.64
39	Y	yttrium	88.905838(2)		88.906±0.001	4.472
40	Zr	zirconium	91.222(3)	g	91.222±0.003	6.52
41	Nb	niobium	92.90637(1)		92.906±0.001	8.57
42	Mo	molybdenum	95.95(1)	g	95.95±0.01	10.28
43	Tc	technetium	—			11
44	Ru	ruthenium	101.07(2)	g	101.07±0.02	12.45
45	Rh	rhodium	102.90549(2)		102.91±0.01	12.41
46	Pd	palladium	106.42(1)	g	106.42±0.01	12.023
47	Ag	silver	107.8682(2)	g	107.87±0.01	10.49
48	Cd	cadmium	112.414(4)	g	112.41±0.01	8.65
49	In	indium	114.818(1)		114.82±0.01	7.31
50	Sn	tin	118.710(7)	g	118.71±0.01	7.265
51	Sb	antimony	121.760(1)	g	121.76±0.01	6.697
52	Te	tellurium	127.60(3)	g	127.60±0.03	6.24
53	I	iodine	126.90447(3)		126.90±0.01	4.933
54	Xe	xenon	131.293(6)	g m	131.29±0.01	0.005894
55	Cs	caesium	132.90545196(6)		132.91±0.01	1.93
56	Ba	barium	137.327(7)		137.33±0.01	3.51
57	La	lanthanum	138.90547(7)	g	138.91±0.01	6.162
58	Ce	cerium	140.116(1)	g	140.12±0.01	6.770
59	Pr	praseodymium	140.90766(1)		140.91±0.01	6.77
60	Nd	neodymium	144.242(3)	g	144.24±0.01	7.01
61	Pm	promethium	—			7.26
62	Sm	samarium	150.36(2)	g	150.36±0.02	7.52
63	Eu	europium	151.964(1)	g	151.96±0.01	5.244
64	Gd	gadolinium	157.249(2)	g	157.25±0.01	7.90
65	Tb	terbium	158.925354(7)		158.93±0.01	8.23
66	Dy	dysprosium	162.500(1)	g	162.50±0.01	8.540
67	Ho	holmium	164.930329(5)		164.93±0.01	8.79
68	Er	erbium	167.259(3)	g	167.26±0.01	9.066
69	Tm	thulium	168.934219(5)		168.93±0.01	9.32
70	Yb	ytterbium	173.045(10)	g	173.05±0.02	6.90
71	Lu	lutetium	174.96669(5)	g	174.97±0.01	9.841
72	Hf	hafnium	178.486(6)	g	178.49±0.01	13.31
73	Ta	tantalum	180.94788(2)		180.95±0.01	16.69
74	W	tungsten	183.84(1)		183.84±0.01	19.25
75	Re	rhenium	186.207(1)		186.21±0.01	21.02
76	Os	osmium	190.23(3)	g	190.23±0.03	22.59
77	Ir	iridium	192.217(2)		192.22±0.01	22.56
78	Pt	platinum	195.084(9)		195.08±0.02	21.45
79	Au	gold	196.966570(4)		196.97±0.01	19.3
80	Hg	mercury	200.592(3)		200.59±0.01	13.534
81	Tl	thallium	[204.382,204.385]		204.38±0.01	11.85
82	Pb	lead	[206.14,207.94]		207.2±1.1	11.34
83	Bi	bismuth	208.98040(1)		208.98±0.01	9.78
84	Po	polonium	—			9.196
85	At	astatine	—			(8.91–8.95)
86	Rn	radon	—			0.00973
87	Fr	francium	—			(2.48)
88	Ra	radium	—			5.5
89	Ac	actinium	—			10
90	Th	thorium	232.0377(4)	g	232.04±0.01	11.7
91	Pa	protactinium	231.03588(1)		231.04±0.01	15.37
92	U	uranium	238.02891(3)	g m	238.03±0.01	19.1
93	Np	neptunium	—			20.45
94	Pu	plutonium	—			19.85
95	Am	americium	—			12
96	Cm	curium	—			13.51
97	Bk	berkelium	—			14.78
98	Cf	californium	—			15.1
99	Es	einsteinium	—			8.84
100	Fm	fermium	—			(9.7)
101	Md	mendelevium	—			(10.3)
102	No	nobelium	—			(9.9)
103	Lr	lawrencium	—			(14.4)
104	Rf	rutherfordium	—			(17)
105	Db	dubnium	—			(21.6)
106	Sg	seaborgium	—			(23–24)
107	Bh	bohrium	—			(26–27)
108	Hs	hassium	—			(27–29)
109	Mt	meitnerium	—			(27–28)
110	Ds	darmstadtium	—			(26–27)
111	Rg	roentgenium	—			(22–24)
112	Cn	copernicium	—			(14.0)
113	Nh	nihonium	—			(16)
114	Fl	flerovium	—			(11.4±0.3)
115	Mc	moscovium	—			(13.5)
116	Lv	livermorium	—			(12.9)
117	Ts	tennessine	—			(7.1–7.3)
118	Og	oganesson	—			(7)`;

// state at room conditions (D2 shows gases at 0 C, 101.325 kPa; Br and Hg liquid near room temperature): SOURCED (D2) for the ones D2 was read
// for (H, He, N, O, Ne, Ar, Cl, Hg, Br); F, Kr, Xe, Rn gases RECALLED (their D1 values are g/L-sized, which agrees).
const GASES_AT_STP = new Set(['H', 'He', 'N', 'O', 'F', 'Ne', 'Cl', 'Ar', 'Kr', 'Xe', 'Rn']), LIQUIDS = new Set(['Br', 'Hg']);
const FORM = { C: 'graphite (diamond 3.513, D2)', P: 'white phosphorus (red 2.34, black 2.69, D2)', S: 'alpha (orthorhombic) sulfur, CRC value (Lange 2.08, D2)',
  Sn: 'white tin (grey tin 5.769, D2)', Fe: 'D1 7.874 = WebElements (D2 "use" 7.86, CRC 7.87); 7.874 is what rust.mjs already used' };
const W1 = 'SOURCED: CIAAW Standard Atomic Weights 2024 (IUPAC Atomic Weights 2021 + 2024 revisions), ciaaw.org page read Nov 27 2026';
const W2 = 'SOURCED: CIAAW Abridged Standard Atomic Weights 2024, ciaaw.org page read Nov 27 2026';
const D1 = 'SOURCED: Wikipedia List of chemical elements, density column (from its Densities of the elements data page: WebElements / CRC 84th / Lange 15th), read Nov 27 2026';

function parseWeight(s) {
  if (s === '—') return { std: null, value: null, uncertainty: null, interval: null };
  if (s.startsWith('[')) { const [lo, hi] = s.slice(1, -1).split(',').map(Number); return { std: s, value: null, uncertainty: null, interval: [lo, hi] }; }
  const m = s.match(/^([\d.]+)\((\d+)\)$/), digits = m[1], dec = (digits.split('.')[1] || '').length;
  return { std: s, value: Number(digits), uncertainty: Number(m[2]) * 10 ** -dec, interval: null };   // "(2)" applies to the last printed digits
}
function parseDensity(s) {
  const predicted = s.startsWith('('), t = predicted ? s.slice(1, -1) : s;
  if (t.includes('–')) { const [lo, hi] = t.split('–').map(Number); return { value: null, range: [lo, hi], predicted }; }
  if (t.includes('±')) { const [v, u] = t.split('±').map(Number); return { value: v, range: [v - u, v + u], predicted }; }
  return { value: Number(t), range: null, predicted };
}

export const ELEMENTS = TABLE.split('\n').map(line => {
  const [Z, symbol, name, w, notes, ab, d] = line.split('\t'), wt = parseWeight(w), dn = parseDensity(d);
  const [abridged, abU] = ab ? ab.split('±').map(Number) : [null, null];
  const weight = { ...wt, notes: notes || '', abridged, abridgedUncertainty: abU,
    use: wt.value ?? abridged, source: wt.std ? W1 + (wt.interval ? '; use = abridged value (' + W2.replace('SOURCED: ', '') + ')' : '') : null,
    why: wt.std ? undefined : 'null: CIAAW gives no standard atomic weight (no stable isotope with a characteristic terrestrial composition). A mass number of the longest-lived isotope is NOT entered here (not read this session).' };
  if (!weight.why) delete weight.why;
  const state = GASES_AT_STP.has(symbol) ? 'gas' : LIQUIDS.has(symbol) ? 'liquid' : 'solid';
  const density = { ...dn, unit: 'g/cm3', state,
    condition: state === 'gas' ? 'gas at STP: 0 C, 101.325 kPa (D2)' : state === 'liquid' ? 'liquid near room temperature (D2)' : 'solid near room temperature (D2)' + (FORM[symbol] ? '; ' + FORM[symbol] : ''),
    source: D1 + (dn.predicted ? '. PREDICTED by that table (in brackets there), not a measurement' : '') + (dn.range && !dn.predicted ? '' : '') };
  if (symbol === 'Fe') density.condition = 'solid near room temperature (D2); ' + FORM.Fe;
  return { Z: Number(Z), symbol, name, weight, density };
});

// ---------- what the studio already used, moved here (no piece keeps its own copy) ----------
const bySym = Object.fromEntries(ELEMENTS.map(e => [e.symbol, e]));
// n + ik, MOVED from optics.mjs (O3 / O4) and spectral.mjs (NK). Values unchanged.
bySym.Fe.optical = { nk: { rows: [[413, 2.35, 2.65], [431, 2.48, 2.71], [451, 2.59, 2.77], [471, 2.67, 2.82], [496, 2.74, 2.88], [521, 2.86, 2.91], [549, 2.95, 2.93],
  [582, 2.94, 2.99], [617, 2.88, 3.05], [659, 2.92, 3.10]],
  source: 'SOURCED (as moved): Johnson & Christy 1974, iron, polished in vacuum (optics.mjs O3, SPECS-optics.md). Not re-read this session: GAP, needs download OK (refractiveindex.info CSV)' } };
bySym.Cu.optical = { nk: { rows: [[413.3, 1.28, 2.207], [430.5, 1.25, 2.305], [450.9, 1.24, 2.397], [471.4, 1.25, 2.483], [495.9, 1.22, 2.564], [520.9, 1.18, 2.608],
  [548.6, 1.02, 2.577], [582.1, 0.70, 2.704], [616.8, 0.30, 3.205], [659.5, 0.22, 3.747], [704.5, 0.21, 4.205]],
  source: 'SOURCED (as moved): Johnson & Christy 1972, copper (optics.mjs O4) for 413-659.5 nm; the 704.5 nm row RECALLED (spectral.mjs). Not re-read this session: GAP, needs download OK',
  recalledRows: [704.5] } };
// gas-tube lines, MOVED from gaslight.mjs. Wavelengths checked against N1 (air, 0.1 nm); WEIGHTS are the tube's rough relative brightness to
// the eye, RECALLED (they are NOT N1's intensities, which are measured on different instruments: e.g. N1 rates neon 692.9 nm above 585.2 nm).
const LINES_SRC = 'wavelengths SOURCED: NIST Handbook of Basic Atomic Spectroscopic Data, strong lines (air), page read Nov 27 2026, all agree to 0.1 nm; weights RECALLED (gaslight.mjs)';
bySym.Ne.lines = { tube: [[585.2, 1.0], [588.2, 0.5], [594.5, 0.5], [597.6, 0.3], [603.0, 0.3], [607.4, 0.4], [609.6, 0.5], [614.3, 0.6], [616.4, 0.3], [621.7, 0.3],
  [626.6, 0.5], [633.4, 0.6], [638.3, 0.6], [640.2, 1.0], [650.7, 0.5], [659.9, 0.3], [692.9, 0.4], [703.2, 0.6]], source: LINES_SRC + '; list first copied from the shelf neon.mjs' };
bySym.He.lines = { tube: [[388.9, 0.1], [447.1, 0.25], [471.3, 0.04], [492.2, 0.05], [501.6, 0.2], [587.6, 1.0], [667.8, 0.35], [706.5, 0.3]], source: LINES_SRC };
bySym.Ar.lines = { tube: [[415.9, 0.4], [420.1, 0.5], [427.2, 0.2], [430.0, 0.3], [696.5, 0.5], [706.7, 0.4], [738.4, 0.4], [750.4, 0.8]],
  source: LINES_SRC + '. Argon alone is lavender' };
bySym.Hg.lines = { tube: [[404.7, 0.35], [435.8, 1.0], [491.6, 0.03], [546.1, 0.55], [577.0, 0.12], [579.1, 0.12]],
  source: LINES_SRC.replace('all agree', 'all agree except 491.6 nm, a weaker Hg I line not in N1\'s strong-lines list: RECALLED') };

// ---------- lookups ----------
const byName = Object.fromEntries(ELEMENTS.map(e => [e.name, e]));
/** element('Fe') | element(26) | element('iron'). Throws on an unknown one (never guesses). */
export function element(key) {
  const e = typeof key === 'number' ? ELEMENTS[key - 1] : bySym[key] || byName[String(key).toLowerCase()] || byName[{ aluminum: 'aluminium', cesium: 'caesium', sulphur: 'sulfur' }[String(key).toLowerCase()]];
  if (!e) throw new Error('elements: no element "' + key + '"'); return e;
}
/** g/mol of a formula: 'C6H10O5', 'Fe3O4', 'Ca(OH)2', 'K4[Fe(CN)6]'. Uses weight.use (the full standard value, or the abridged one for interval elements).
 *  Throws if an element has no standard atomic weight. Elements, counts and brackets only. */
export function molarMass(formula) {
  let i = 0; const s = String(formula).replace(/\s+/g, '');
  const num = () => { const m = s.slice(i).match(/^\d+/); if (!m) return 1; i += m[0].length; return Number(m[0]); };
  const group = close => { let sum = 0;
    while (i < s.length) { const c = s[i];
      if (c === '(' || c === '[') { i++; const g = group(c === '(' ? ')' : ']'); sum += g * num(); continue; }
      if (c === ')' || c === ']') { if (c !== close) throw new Error('elements: bracket mismatch in "' + formula + '"'); i++; return sum; }
      const m = s.slice(i).match(/^[A-Z][a-z]?/); if (!m) throw new Error('elements: cannot read "' + formula + '" at "' + s.slice(i) + '"');
      i += m[0].length; const e = element(m[0]); if (e.weight.use == null) throw new Error('elements: ' + e.name + ' has no standard atomic weight'); sum += e.weight.use * num(); }
    if (close) throw new Error('elements: unclosed bracket in "' + formula + '"'); return sum; };
  return group(null);
}
/** kg/m3 of the pure element at the table's condition (null when none) */
export const densityKgM3 = key => { const d = element(key).density.value; return d == null ? null : d * 1000; };
/** m3/mol of the pure element: M / rho */
export const molarVolume = key => molarMass(element(key).symbol) * 1e-3 / densityKgM3(key);
