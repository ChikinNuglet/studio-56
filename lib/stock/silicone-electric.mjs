// silicone-electric.mjs: the ELECTRICAL side of silicone (Dec 3 2026, The Chalk Pond, silicone test, Builder 1 of 3; GENERIC).
// materials.mjs has silicone as a mechanical material only (playdough family); this file adds what it does with charge.
// Every number is { value, unit, is: SOURCED | GUESS | RECALLED | OURS, receipt }. Receipts live in
// the studio research notes (not shipped) (SILICONE-BASE.md, SILICONE-CONDUCTIVE.md, FIBRE.md).
//
// What it says in plain words: plain silicone is a very good insulator that stores a little charge (a capacitor's filling);
// silicone with enough carbon black in it conducts like a weak salt water. A lump of EITHER passes a change along in about
// eps/sigma: nanoseconds for the conductive kind (instant, for anything a body does), about a minute for the plain kind
// (it barely carries current at all). A wire of conductive silicone inside a plain-silicone sleeve is a leaky cable: it slows
// a signal by about r * c * length^2, which for any sleeve you can actually make is far below a millisecond.

const EPS0 = 8.8541878128e-12; // F/m, vacuum permittivity (CODATA; RECALLED, a constant)

export const SILICONE_ELECTRIC = {
  plain: {
    name: 'plain silicone elastomer (PDMS, Sylgard 184 class)',
    eps_r: { value: 2.72, unit: '-', is: 'SOURCED', receipt: 'SILICONE-BASE.md (Dow Sylgard 184 typical properties, 100 Hz)' },
    resistivity: { value: 2.9e12, unit: 'ohm m', is: 'SOURCED', receipt: 'SILICONE-BASE.md (2.9e14 ohm cm)' },
  },
  carbonBlack12: {
    name: 'conductive silicone: PDMS + 12 wt% carbon black (Ketjenblack EC-600 JD)',
    sigma: { value: 12, unit: 'S/m', is: 'SOURCED', receipt: 'SILICONE-CONDUCTIVE.md (Sci Rep 2019, doi 10.1038/s41598-019-49939-8, Table 1 entry 12: 0.12 S/cm)' },
    eps_r: { value: [2.72, 1e5], unit: '-', is: 'GUESS', receipt: 'SILICONE-CONDUCTIVE.md (not reported; a bracket, base polymer .. far above any reported)' },
  },
  carbonBlack22: {
    name: 'conductive silicone: PDMS + 22 wt% carbon black (Ketjenblack EC-600 JD)',
    sigma: { value: 54, unit: 'S/m', is: 'SOURCED', receipt: 'SILICONE-CONDUCTIVE.md (Table 1 entry 11: 0.54 S/cm)' },
    eps_r: { value: [2.72, 1e5], unit: '-', is: 'GUESS', receipt: 'SILICONE-CONDUCTIVE.md (not reported; bracket)' },
  },
  // a printed core-sheath fibre: dimensions are the coaxial NOZZLE's (the paper's fibre sizes are only in a figure)
  printedFibre: {
    name: 'coaxial printed silicone fibre (conductive core, plain sleeve)',
    coreRadius: { value: 0.335e-3, unit: 'm', is: 'SOURCED', receipt: 'FIBRE.md (Polymers 2019, doi 10.3390/polym11040666: 19 G inner needle 0.67 mm)' },
    outerRadius: { value: 0.95e-3, unit: 'm', is: 'SOURCED', receipt: 'FIBRE.md (13 G outer needle 1.9 mm)' },
    note: 'core conductivity NOT given by that paper; pair it with a carbonBlack entry and say so (OURS)',
  },
};

export const sigmaOf = (m) => (m.sigma ? m.sigma.value : 1 / m.resistivity.value);
const epsOf = (m, pick = 0) => (Array.isArray(m.eps_r.value) ? m.eps_r.value[pick] : m.eps_r.value);

// bulk relaxation time eps/sigma (s): how long a lump takes to pass a change on. pick: index into a GUESS bracket.
export function relaxationTime(m, pick = 0) { return EPS0 * epsOf(m, pick) / sigmaOf(m); }

// a sheathed fibre: core of conductivity sigmaCore, radius a; sleeve of permittivity epsSheath_r (and conductivity sigmaSheath), outer radius b.
// returns per metre: r (ohm/m, along the core), c (F/m, core to outside), g (S/m, leak through the sleeve).
export function fibrePerLength({ sigmaCore, a, b, epsSheath_r, sigmaSheath = 0 }) {
  const L = Math.log(b / a);
  return { r: 1 / (sigmaCore * Math.PI * a * a), c: 2 * Math.PI * EPS0 * epsSheath_r / L, g: 2 * Math.PI * sigmaSheath / L };
}
// diffusion time of that cable over a length (s): r c len^2 (the time a step takes to soak along it; no relay, no push).
export function fibreDiffusionTime(per, len) { return per.r * per.c * len * len; }
// the same as a delay per mm over a length (ms per mm), for comparing with a measured conduction slope.
export function fibreDelayMsPerMm(per, len) { return fibreDiffusionTime(per, len) * 1e3 / (len * 1e3); }

// example: the printed fibre with the 12 wt% core and a plain sleeve
export function exampleFibre(core = SILICONE_ELECTRIC.carbonBlack12) {
  const f = SILICONE_ELECTRIC.printedFibre, p = SILICONE_ELECTRIC.plain;
  return fibrePerLength({ sigmaCore: sigmaOf(core), a: f.coreRadius.value, b: f.outerRadius.value, epsSheath_r: p.eps_r.value, sigmaSheath: sigmaOf(p) });
}
