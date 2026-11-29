
// have substances". A material is NOT a new substance: it is one of the four forms (playdough / solid / fabric / wire) with that material's
// real numbers looked up, so a thing made of it weighs and behaves as that material from the moment it is made. Nobody types a weight

//
//   const m = MATERIALS['pine'];                       m.form, m.density (kg/m3) or m.gsm (g/m2), m.source, m.checked
//   const b = make(world, 'pine', box([0.06, 0.6, 0.06]), { at: [x, y, z] })      -> the solid, weighing what that much pine weighs
//   const q = make(world, 'cotton quilt', sheet(...), { pin, ... })                -> the fabric, weighing what that much quilt weighs
// Every number says where it came from and whether it has been checked against a control (the clay is; the rest are not yet).
import { STOCK } from './stock.mjs';
import { densityKgM3 } from './elements.mjs';

export const MATERIALS = {
  'modelling clay': { form: 'playdough', dial: 'clay', density: 1500, dent: { real: 'modelling clay' },
    made: 'clay plates with water (or oil) between them: the plates slide and stay where they are put, so a dent stays',
    source: 'behaviour: US Army / NIJ 0101.06 clay drop (dent 22-28 mm), see REAL-TEST.md; density 1.5 g/cm3 assumed (barely matters on a table)', checked: 'CONTROL: passes the Army drop (cage: 24-26 mm on 3 grids; MPM: 23.7 mm live)' },

  // WOOD (looked up Nov 19 2026, rule 13). Wood is long hollow fibres glued side by side by lignin, all running one way (the grain):
  // strong and stiff along the grain, weak across it; a nail or screw driven across the fibres is gripped by them (see fasteners.mjs).
  'pine': { form: 'solid', density: 571, sg: 0.51, E: 12.3e9, MOR: 88.3e6,
    made: 'fibres along the grain, bound by lignin; light (half the weight of water) and stiff along the grain',
    source: 'southern pine (loblolly): specific gravity 0.51 (USDA Wood Handbook, quoted by Wagner Meters) x 1.12 for 12% moisture = 571 kg/m3 (The Wood Database gives 570); stiffness E 12.3 GPa and bending strength 88.3 MPa (The Wood Database, loblolly)',
    checked: 'weight checked by two sources (571 vs 570). Stiffness and strength are written down but NOT used: the pieces are rigid and never bend or snap yet' },

  // CLOTH (looked up Nov 19 2026). Cotton cloth is twisted cotton fibres woven over-under; it bends easily, hardly stretches along its threads.
  'cotton': { form: 'fabric', dial: 'cloth', gsm: 130, cal: 0.0003, bindery: 'cloth',
    made: 'cotton fibres spun into thread, woven one over one under (plain weave): folds easily, barely stretches',
    source: 'quilting cotton 110-150 g/m2 (Linda\'s Electric Quilters, sewingmachinesplus guide; Stone Mountain listings 125 and 146 g/m2; Spoonflower poplin 115 g/m2); the middle, 130',
    checked: 'weight from four sources that agree. Hangs like cloth at real size (REAL-TEST.md). Pillowcase percale weight NOT found (no seller gives g/m2); quilting cotton used for it, logged in GAPS.md' },
  'polyester batting': { form: 'fabric', dial: 'silk', gsm: 136, loft: 0.006,
    made: 'a loose mat of polyester fibres (PET, 1.38 g/cm3 solid) bonded into a sheet: mostly air, so it is thick, light and floppy',
    source: 'mid-weight quilt batting 4 oz per square yard = 136 g/m2 (Pellon, Poly-Fil listings; 1 oz/yd2 = 33.9 g/m2); low-loft about 6 mm (Poly-Fil low-loft 1/4 in); PET density 1.38 g/cm3 (Wikipedia, Swicofil)',
    checked: 'weight from listings (units differ by seller: per square yard used). How floppy it is: dial chosen, NOT measured' },
  'polyester fibrefill': { form: 'playdough', dial: 'jelly', fill: 0.935, density: 17, fibreDensity: 1380,   // density = LOOSE fill (935 g in a 51 x 76 x 14 cm pillow); the fibre itself is 1380 (fixed Nov 19: make() was weighing it as solid plastic)
    made: 'crimped polyester fibres blown loose: about 1.5% fibre and 98.5% air in a pillow, so it squashes easily and springs back (it does not keep a dent, unlike clay)',
    source: 'medium queen pillow fill 33 oz = 935 g (soft 21 oz, firm 40 oz: one maker\'s line, matching other listings 500-1200 g); PET 1.38 g/cm3',
    checked: 'fill weight from listings. Springing back: the playdough form with no dent. How hard it springs: dial chosen, NOT measured' },

  // Each looked up (rule 13), each on the form that fits what it DOES. Numbers say where they came from. Weights are checked by the sources
  // agreeing; how each one BEHAVES (the dial) is picked to match the form, NOT measured against a real one, unless it says so.
  // WOOD and wood boards: fibres one way (boards: glued sheets, or fibres pressed with glue): stand and hold, so solid. sg feeds the fasteners.
  'oak': { form: 'solid', density: 720, sg: 0.63,
    made: 'hardwood: tight fibres and big pores along the grain; heavier and harder than pine, grips a nail harder',
    source: 'oak 720 kg/m3 (Engineering ToolBox, Densities of Solids); sg from 720 / 1.12 for 12% moisture', checked: 'weight from one table; stiffness not used' },
  'plywood': { form: 'solid', density: 540, sg: 0.48,
    made: 'thin wood sheets glued with their grains crossed, so it is strong both ways and does not split',
    source: 'plywood 540 kg/m3 (Engineering ToolBox, Densities of Solids)', checked: 'weight from one table; the crossed grain is not modelled (it is one solid)' },
  'MDF': { form: 'solid', density: 750, sg: 0.67,
    made: 'wood fibres pressed flat with glue: no grain at all, smooth, heavy for wood, crumbles at the edge when screwed',
    source: 'standard MDF 700-800 kg/m3, average 750 (Europanels); 600-800 (Wikipedia)', checked: 'weight from two sources; screwing into its edge is not modelled' },
  // PAPER and CARD: pressed plant fibres, thin. The fabric form (it folds); card is the stiffest mark and still cannot hold itself up (logged gap).
  'printer paper': { form: 'fabric', dial: 'paper', gsm: 80, cal: 0.0001,
    made: 'wood-pulp fibres pressed and dried into a thin mat: folds and creases, tears, barely stretches',
    source: 'photocopy paper 80 g/m2 (standard office weight; quoted in corrugated-board guides)', checked: 'weight standard; stiffness = the fabric dial, not measured' },
  'cardboard': { form: 'fabric', dial: 'card', gsm: 544,
    made: 'two paper liners glued to a wavy paper core (corrugated): light and stiff for its weight, bends along its waves',
    source: 'corrugated board under 300 to over 900 g/m2, average 544 (FEFCO study); liners 115-300 g/m2 (GWP guide)', checked: 'weight is an average over many boards. It cannot stand up on its own here (the card mark is too floppy), logged' },
  // STONE and BRICK: grains locked together: heavy, stand, break rather than bend. Solid.
  'brick': { form: 'solid', density: 1900,
    made: 'clay fired hard: grains fused together, with small pores; heavy, strong squeezed, brittle',
    source: 'brick 1400-2400 kg/m3 (Engineering ToolBox, Densities of Solids); 1900 = the middle (bricks vary a lot)', checked: 'a wide range; 1900 is a middle pick, not one brick' },
  'granite': { form: 'solid', density: 2700,
    made: 'crystals of quartz, feldspar and mica grown into each other: very heavy, very hard, does not dent',
    source: 'granite 2600-2800 kg/m3 (Engineering ToolBox, Densities of Solids)', checked: 'weight from one table' },
  // METALS: atoms in a packed crystal: heavy, stiff, they bend and stay bent rather than shatter (not modelled: nothing bends yet).

  // BRASS (added Nov 28 2026 for the card game fort, Claude Opus): cartridge brass C26000, 70% copper / 30% zinc, the usual clockwork and
  // instrument metal. A solid you machine into gears, bands and bosses; harder than copper, softer than steel, it work-hardens.

  'fr4': { form: 'solid', density: 1850, Fu: 310e6, flex: 415e6,
    made: 'woven glass cloth soaked in flame-retardant epoxy, pressed into a board: the green circuit board (the green is the solder mask on top); stiff, splits along the weave, chars instead of burning',
    source: 'density 1.85 g/cm3 (FR-4 datasheets; Wikipedia FR-4 table); flexural strength > 415 MPa lengthwise (Wikipedia FR-4 property table); tensile 241-376 MPa by grade (totalmateria NEMA FR-4; Isola FR408HR, ASTM D3039): 310 MPa used, mid-range',
    checked: 'looked up Nov 28 2026 (web search: Wikipedia FR-4, Isola datasheet, totalmateria); grades differ' },
  'abs plastic': { form: 'solid', density: 1050, E: 2.3e9, Fu: 45e6,
    made: 'acrylonitrile-butadiene-styrene: hard glassy styrene with rubbery butadiene beads in it, so it takes a knock (computer cases, keycaps, bezels)',
    source: 'density 1.0-1.08 g/cm3 (Essentra; Engineering Toolbox SG 1.08); tensile 40-50 MPa (Essentra; Engineering Toolbox yield 7.0 ksi ~ 48 MPa); modulus ~2.3 GPa (Engineering Toolbox 340 ksi)',
    checked: 'looked up Nov 28 2026 (web search: Engineering Toolbox thermoplastics, Essentra, MakeItFrom); typical values, grades differ' },
  'pvc': { form: 'solid', density: 1380, E: 2.8e9, Fu: 50e6,
    made: 'rigid (unplasticized) polyvinyl chloride: pipe, conduit, cable trunking; stiff, brittle in the cold',
    source: 'density 1.38-1.40 g/cm3 (Essentra; Engineering Toolbox SG 1.4; MakeItFrom uPVC); tensile ~47-55 MPa (MakeItFrom 47; Engineering Toolbox yield 8.0 ksi ~ 55 MPa); modulus ~2.8 GPa (Engineering Toolbox 410 ksi)',
    checked: 'looked up Nov 28 2026 (web search); typical values' },
  'brass': { form: 'solid', density: 8530, Fy: 205e6, Fu: 345e6, E: 110e9, nu: 0.331, eta: 3e-4,
    made: '70 copper / 30 zinc in one crystal (alpha brass): machines cleanly into gear teeth and bands, does not rust (it tarnishes brown)',
    source: 'C26000 cartridge brass: density 8.53 g/cm3 at 20 C; ASTM B927 minimums for H01 (quarter-hard) rod under 1/2 in: tensile 345 MPa, yield 205 MPa (Concast C26000 datasheet, concast.com/c26000.php)',
    checked: 'density from two sources that disagree (Concast 8.53, MakeItFrom 8.2): the datasheet value used; strength = the spec MINIMUM for one temper (it rises with cold work); no break row in breaking.mjs yet',
    acoustic: 'E 110 GPa: inside Engineering ToolBox brass 102-125 GPa (SOURCED, engineeringtoolbox.com young-modulus-d_417, looked up Nov 28 2026); 110 = the C26000 datasheet figure 16,000 ksi (RECALLED, Copper Development Association). nu 0.331: Engineering ToolBox "Brass, 70-30" (SOURCED, poissons-ratio-d_1224). eta (loss factor) 3e-4: RECALLED range 1e-4..1e-3 for brass/bronze (Cremer & Heckl, Beranek & Ver tables, not looked up: a GAP); 3e-4 picked under the bound a big bronze bell\'s hum gives (it sounds for about a minute at ~150 Hz: eta <= 2.2/(f T60) ~ 2.4e-4, RECALLED, Rossing); 1e-3 tried first: a small bell then rang only ~0.5 s, which no brass bell does. Used by sound.mjs + axisym.mjs (the bell)' },
  'copper': { form: 'wire', dial: 0.75, density: densityKgM3('Cu'),
    made: 'a soft metal crystal: bends easily and stays bent, conducts; made into wire and pipe',
    source: 'copper 8960 kg/m3 from elements.mjs (CRC / Lange); was 8790 (Engineering ToolBox) until Nov 27', checked: 'weight from one table. Wire dial set softer than steel wire by eye (copper is about 0.6x as stiff as steel); NOT matched to a real wire' },

  // elastic-perfectly-plastic bending). Use rod(world, joints, COPPER_ANNEALED) instead of the springy STOCK.wire when it must keep its shape.
  'copper wire (annealed)': { form: 'rod', density: densityKgM3('Cu'), E: 117e9, yield: 69e6, d: 1.5e-3, file: 'wirerod.mjs (rod, COPPER_ANNEALED)',
    made: 'soft copper drawn to wire and annealed: bends at a touch past 69 MPa and keeps the bend, springs back by Mp/EI in curvature',
    source: 'E 17 Msi = 117 GPa, yield 10 ksi = 69 MPa: annealed C11000 (Metals Suppliers Online datasheet); MatWeb annealed pure Cu 110 GPa / 33.3 MPa (temper range)',
    checked: 'TESTED (the studio\'s wire bend test): bent 90 deg by STOCK.hand over 20 / 75 / 150 mm radii and let go, kept angle within 1.0 / 4.5 / 0.3 % of the round-section theory; a 30 cm cantilever droops 4.81 mm vs w L^4/8EI 4.80 mm with no yield' },
  'cast iron': { form: 'solid', density: 7200,
    made: 'iron with a lot of carbon, poured into a mould: heavy, hard, brittle (it cracks rather than bends)',
    source: 'cast iron 7200 kg/m3 (Engineering ToolBox, Densities of Solids)', checked: 'weight from one table' },

  // should look up steel beams and add them to the studio"). The stuff building frames, beams, channels, angles and plates are rolled from.
  // Its SHAPES (W beams, channels, angles, flat bar, plate) are on their own dial: stock/sections.mjs, section('W', '8x31').
  'steel': { form: 'solid', density: 7850, E: 200e9, Fy: 345e6, Fu: 450e6, grades: { 'A992 (W beams)': { Fy: 345e6, Fu: 450e6 }, 'A36 (angles, channels, plate)': { Fy: 248e6, Fu: 400e6 } },
    made: 'iron crystals with a little carbon (under ~0.3%), hot-rolled through shaped rolls into beams, channels, angles and plate: heavy, very stiff, bends and stays bent long before it breaks',
    source: 'density ~7850 kg/m3 (0.2836 lb/in3) and A992 yield 50-65 ksi, tensile 65 ksi min (Wikipedia: ASTM A992); E 29,000 ksi = 200 GPa (AISC design value; a materials database gives 190-210); A36 Fy 36 ksi, Fu 58 ksi (AISC Modern Steel, "materials" 2004); MPa by my conversion (1 ksi = 6.895 MPa)',
    checked: 'density and A992 from two sources that agree; E a rounded design value; nothing bends in the engine yet (a solid is rigid), so E and Fy are for statics by hand' },
  // SOFT STUFF: tangled chains or a foam of bubbles. The moldable form that springs back (no dent), unlike clay.
  'rubber': { form: 'playdough', dial: 'dough', density: 950,
    made: 'long tangled chains tied to each other here and there: stretch it and it pulls back; squash it and it springs back',
    source: 'natural rubber (caoutchouc) 900-1000 kg/m3 (Engineering ToolBox, Densities of Solids)', checked: 'weight from one table. How bouncy: the body test made rubber by hand (bench2.mjs) and it worked by eye; NOT measured' },
  'silicone': { form: 'playdough', dial: 'dough', density: 1150,
    made: 'silicone rubber: long chains with a silicon-oxygen backbone (not carbon like rubber), tied here and there; soft, springs back, stays rubbery from deep cold to oven heat, does not conduct, and lets light through cloudy',
    source: 'RECALLED, not re-read (Claude, Nov 21 2026): silicone rubber ~1100-1200 kg/m3, works about -55 to +200 C, an electrical insulator', checked: 'NOT checked against a table; look it up before any number here decides a test. CHECKED Nov 21 for one product: Dragon Skin 30 (Smooth-On tech data, ASTM D-412): 1080 kg/m3, 100% modulus 86 psi, 500 psi at 364% stretch; one-term Ogden fit mu 0.229 MPa, alpha 3.04' },
  'foam': { form: 'playdough', dial: 'jelly', density: 30,
    made: 'polyurethane full of air bubbles (about 97% air): squashes flat under a hand and comes back slowly',
    source: 'PU foam 30 kg/m3 (Engineering ToolBox, Densities of Solids)', checked: 'weight from one table; how slowly it comes back is not modelled' },
  'paraffin wax': { form: 'playdough', dial: 'clay', density: 900, dent: { real: 'modelling clay' },
    made: 'short chains packed loosely in crystals: warm it in the hand and it shapes and keeps the shape, like clay; cold it is hard',
    source: 'paraffin 900 kg/m3 (Engineering ToolBox, Densities of Solids)', checked: 'weight from one table. It borrows clay\'s dent (warm wax keeps a dent); how much is NOT measured',
    // HEAT (added Nov 28 2026 by the lava lamp's team of one, Studio 56 hall): what warm wax does. Melting: temperature.mjs PHASES. Used by
    // the studio research notes (not shipped) (the lamp's own mix adds carbon tetrachloride, the 1968 patent's recipe: its numbers are there).
    heat: { melt: [46, 68], cp: [2140, 2900], Lf: [200e3, 220e3], meltGrow: [0.05, 0.20], aSolid: 3.3e-4, bLiquid: 9.0e-4, k: [0.15, 0.24],
      source: 'SOURCED: Wikipedia "Paraffin wax" (read Nov 28 2026; Freund & Mozes 1982): melts 46-68 C, cp 2.14-2.9 J/gK, heat of fusion 200-220 J/g; Wikipedia "Wax motor" (Freund et al. 1982): 5-20% bigger on melting. RECALLED, not re-read: solid volumetric expansion ~3.3e-4/K (linear ~1.1e-4 x 3), molten ~9e-4/K, conductivity ~0.24 solid / ~0.15 W/mK molten' } },
  'HDPE plastic': { form: 'solid', density: 960,
    made: 'long plain chains packed tight (milk jugs, chopping boards): tough, a little bendy, floats on water',
    source: 'HDPE 960 kg/m3 (Engineering ToolBox, Densities of Solids)', checked: 'weight from one table; its bend is not modelled (solid)' },

  // thin PE sheet: barricade tape, bin bags, drop cloths, cling-ish wrap). Low-density PE blown into a thin film: branched chains, so it is soft,
  // stretchy and see-through-ish where unpigmented. The FABRIC form (it folds and drapes): gsm = density x thickness. Dial 'silk' (lighter than
  // printer paper, it floats down and lies flat). Its bending stiffness is the plate's E t^3 / 12 per metre of width: tiny (a 50 um strip
  // 75 mm wide: EI 1.8e-7 N m2, a gravity bending length of ~1.7 cm), so at room scale it drapes like a ribbon that cannot bend in its own plane.
  'polyethylene film': { form: 'fabric', dial: 'silk', density: 924, cal: 50e-6, gsm: 46.2, E: 0.228e9, n: 1.51,
    tape: { w: 0.075, cal: 50e-6, print: ['caution yellow print', 'ink black'] },
    made: 'low-density polyethylene blown into a thin film (here 50 um), pigmented yellow and printed in black: barricade / caution tape. Light (46 g/m2), limp, slippery, sheds water, stretches a long way before it tears',
    source: 'density 0.924 g/cm3 LDPE (SOURCED: Wikipedia "Low-density polyethylene" PE table, from Ullmann\'s Encyclopedia 2014; LLDPE 0.922 in the same table); E 0.228 GPa (SOURCED: Wikipedia "Young\'s modulus" table, LDPE molded, from MatWeb); n ~1.51 (RECALLED, polyethylene film 1.51-1.52); barricade tape 2-3 mil (51-76 um) thick, 3 in (76 mm) wide in the US, 75 mm in Europe (RECALLED from retail listings, NOT looked up today: Wikipedia "Barricade tape" says only that size and thickness are the maker\'s choice); 50 um and 75 mm picked (OURS, inside that)',
    checked: 'density and E from two tables (via Wikipedia, not the primary sheets); thickness and width RECALLED; blown film is anisotropic (machine vs cross direction) and softer than a moulded bar: NOT modelled (one E). gsm = 924 x 50e-6 x 1000 = 46.2' },
  'cork': { form: 'solid', density: 225,
    made: 'bark made of tiny closed air cells: very light, squashes a little and comes back, floats',
    source: 'cork 200-250 kg/m3 (Engineering ToolBox, Densities of Solids)', checked: 'weight from one table; its little squash is not modelled' },
  'ice': { form: 'solid', density: 917,
    made: 'water frozen into a crystal with open space in it: lighter than water (it floats), hard, slippery, brittle',
    source: 'ice 917 kg/m3 (Engineering ToolBox, Densities of Solids)', checked: 'weight from one table; slipperiness not modelled; melting: stock/temperature.mjs (Nov 20)' },

  // add them as needed"). What a real 1900s mill is made of that the list did not have. Concrete is NOT here: not ruled on yet.
  'hard maple': { form: 'solid', density: 705, sg: 0.63,
    made: 'a tight, even hardwood (sugar maple): small pores, fibres along the grain, very hard wearing: the top floor of every mill, laid over the plank',
    source: 'hard (sugar) maple specific gravity 0.63 at 12% moisture, about 705 kg/m3 (a hardwood guide citing the USDA Wood Handbook; read through a search summary); maple flooring 7/8 or 1 1/8 in finished over 3 in plank (Cyclopedia of Carpentry and Building 1908, on the bookshelf)',
    checked: 'weight from one secondary source (the Wood Handbook table itself was NOT reached); thickness from the shelf\'s own book' },
  'slate': { form: 'solid', density: 2700,
    made: 'mud pressed and baked deep in the ground until its flakes all lie one way: it splits into thin flat sheets that shed water; a roof of overlapping slates',
    source: 'natural slate about 2700 kg/m3 (a Welsh slate supplier; a Spanish producer gives 2.7-2.85 g/cm3); roofing slates 4-7 mm thick (two suppliers\' tables); laid on boards at about 25 degrees or steeper (common practice, NOT sourced)',
    checked: 'weight from two suppliers that agree; the roof pitch from general knowledge (not checked); fibre-cement "slates" (1700-1850 kg/m3) are a different thing' },
  // GLASS CLOTH (House Builder, team Wrong Way Up, Nov 22 2026, for the USB house's board): glass drawn into fibre, spun into yarn, woven plain.
  // Real circuit board (FR4) = plies of this cloth soaked in epoxy and pressed; the epoxy is NOT on the shelf (GAP logged). Dial: plies.
  'glass cloth': { form: 'fabric', dial: 'plies', gsm: 203, cal: 0.00018, plies: 8,
    made: 'glass (the shelf\'s glass, as E-glass fibre ~9 microns) spun into yarn and woven one over one under (plain weave): does not burn, does not stretch, pale and see-through-ish where thin; 8 plies + resin make a 1.6 mm board',
    source: 'from memory, NOT looked up: style 7628 glass fabric ~203 g/m2, ~0.18 mm thick; a 1.6 mm FR4 board is ~8 plies of 7628 in epoxy',
    checked: 'NOT checked against a datasheet (from memory). Its glass is the shelf\'s glass; the resin that binds the plies is a GAP (tools/gaps.py: circuit board / epoxy)' },
  'glass': { form: 'solid', density: 2500, E: 72e9, nu: 0.22, eta: 1e-3,
    made: 'soda-lime glass: about 72% silica, 14% soda, 8% lime, frozen without crystals, so light passes through; stiff and brittle',
    source: 'National Glass Association FM05-12 (2023): ~156 lb/ft3 = 2500 kg/m3; Wikipedia list of physical properties of glass ~2.52 g/cm3',
    checked: 'weight from two sources (theirs). How it looks (see-through, reflecting) is NOT made: no light or glass on the shelf; painted dark' },
  'lime mortar': { form: 'playdough', dial: 'stone', density: 1650,
    made: 'lime, sand and water: soft when laid, it slowly takes carbon dioxide back from the air and hardens; softer than the brick, so the joints give before the bricks crack',
    source: 'natural hydraulic lime mortars 1550 +/- 100 and 1770 kg/m3 dry (two makers\' data sheets, EN 1015-10); MPA data sheet 1700-2000 for cement-lime mortars; brickwork in lime-and-cement mortar bears about 150 lb/sq in (Cyclopedia 1908)',
    checked: 'weight: the middle of two lime mortars (1650); how it sets is NOT modelled (the moldable form at its stone dial)' },
  'coal': { form: 'solid', density: 1280,
    made: 'old plants pressed into carbon-rich rock: it burns hot; heaped in a bunker it is mostly lumps with air between',
    source: 'soft coal 80 lb/cu ft heaped (1280 kg/m3), hard coal 90; about 4 lb of coal per horsepower-hour from a boiler (Cyclopedia of Carpentry and Building 1908, on the bookshelf)',
    checked: 'bulk weight (heaped, with air), not the solid rock; one source (the shelf\'s own book)' },
  // CLOTH and HIDE: the fabric form. Heavier and stiffer cloth sits further up the dial.
  'denim': { form: 'fabric', dial: 0.45, gsm: 407,
    made: 'cotton twill woven tight on a diagonal: heavy, holds folds, creases at the knee',
    source: '12 oz denim = 407 g/m2 (Dalston Mill; 1 oz/yd2 = 33.906 g/m2)', checked: 'weight from the standard conversion; dial by eye' },
  'canvas': { form: 'fabric', dial: 0.55, gsm: 342,
    made: 'cotton duck: thick threads in a tight plain weave: stiff, strong, used for bags, tents and sails',
    source: '10.10 oz Army Duck = 342 g/m2 (seller listing via the oz to gsm conversion)', checked: 'weight from one listing; dial by eye' },
  'wool felt': { form: 'fabric', dial: 'paper', gsm: 840,
    made: 'wool fibres matted together with heat, water and rubbing (not woven): thick, soft, cuts without fraying, holds a shape',
    source: '3 mm wool design felt 840 g/m2 (FilzFelt spec sheet); 850 g/m2 (another 3 mm felt)', checked: 'weight from two sellers that agree; dial by eye' },
  'leather': { form: 'fabric', dial: 'card', gsm: 1500,
    made: 'animal skin with its collagen fibres tanned so they do not rot: a dense tangled mat, tough, bends but does not drape',
    source: '2 mm veg-tan = 5-6 oz (seller listings); leather oz are per square foot, 1 oz/ft2 = 305 g/m2, so 5 oz = 1500 g/m2 (my conversion)', checked: 'an estimate from a conversion, NOT a weighed hide; dial by eye' },
  'silk': { form: 'fabric', dial: 'silk', gsm: 34,
    made: 'one continuous protein thread from the cocoon, woven fine: very light, slippery, flows and floats down',
    source: '8 momme habotai: 1 momme = 4.3056 g/m2 (Panda Silk), so 34 g/m2', checked: 'weight from the momme conversion; habotai is sold 6-16 momme' },
  // TOWELLING (Nov 21 2026, team The Wringer, the wet builder; GENERIC): what wet.mjs soaks first. How much water it holds is in wet.mjs (ABSORB).
  'cotton terry': { form: 'fabric', dial: 'cloth', gsm: 550,
    made: 'cotton woven with loops of thread standing up on both faces (terry pile): the loops are what hold water',
    source: 'bath towels 500-600 g/m2 is the everyday-to-plush middle (Richard Haworth bath linen guide; NBC Select towel guide; a 600 gsm 100 x 150 cm sheet is ~900 g) -> 550', checked: 'weight from retail guides that agree; dial by eye (it hangs like cloth)' },

  // Each is the fabric form (it folds) with its weight (gsm) and its thickness (cal, metres: how far apart the leaves of a book lie). How stiff each
  // one is comes from ONE law, not a pick: bending stiffness from the testing box's paper strip and card strip through the elastica, B ~ gsm^2.94
  // (stock/bindery.mjs bendingStiffness; the exponent was fitted from those two strips and came out 2.94 against theory's 3). Used by books/.
  'groundwood': { form: 'fabric', dial: 'paper', gsm: 60, cal: 0.0001,
    made: 'wood ground to pulp by stone, not cooked: cheap, bulky, yellows; mass-market paperback paper',
    source: 'KDP: mass-market paperbacks on 45 lb = 60 gsm groundwood; IngramSpark 56 gsm', checked: 'weight from two printers; caliper 0.1 mm assumed (bulky stock), not measured' },
  'gloss text': { form: 'fabric', dial: 'paper', gsm: 105, cal: 0.00009,
    made: 'paper coated with clay and polished: smooth, shiny, heavy for its thickness; magazine inside pages',
    source: '70 lb gloss text ~105 gsm (paper vendor chart); magazine print bids ask for 70# coated text', checked: 'weight from a conversion chart; caliper 0.09 mm assumed' },
  'gloss cover': { form: 'fabric', dial: 'card', gsm: 216, cal: 0.0002,
    made: 'the same coated paper, made thick: a magazine cover', source: '80 lb gloss cover ~216 gsm (magazine print bids: "80# cover")', checked: 'weight from the lb-to-gsm conversion; caliper assumed' },
  'paperback card': { form: 'fabric', dial: 'card', gsm: 250, cal: 0.00028,
    made: 'card coated on one side (C1S), scored where it folds round the spine', source: 'paperback cover card ~250 gsm (10 pt C1S is 0.25 mm)', checked: 'a typical value, not one book\'s; at the bindery\'s 30 substeps the engine cannot make it as stiff as real (droop 0.13 vs 0.02 at 8.5 cm), logged' },

  // a white face paper, a thin BLACK CORE (so the card can't be read through against a light), a white back paper; the face is embossed with
  // tiny dimples (the 'air cushion' finish: little air pockets between cards so they slide) and varnished.
  'playing card stock': { form: 'fabric', dial: 'card', gsm: 310, cal: 0.00031, layers: { face: 0.45, core: 0.10, back: 0.45 },
    size: [0.0635, 0.0889], corner: 0.0032, finish: 'air cushion (embossed dimples) + varnish',
    made: 'two white papers glued either side of a black core, embossed with dimples, varnished: stiff, springy, slides off the next card',
    source: '310 gsm black core ~0.31 mm (qpmarketnetwork card-stock page); quality decks 280-330 gsm, black core (thejokerhouse buying guide); air cushion = embossed dimples (peoplespharmacy library; BU blog). Poker size 2.5 x 3.5 in = 63.5 x 88.9 mm (the standard size)',
    checked: 'weight and caliper from one supplier + one guide; layer split (45/10/45) and the 3.2 mm (1/8 in) corner are typical values, NOT sourced (logged as gaps)' },
  'endpaper': { form: 'fabric', dial: 'card', gsm: 140, cal: 0.00016,
    made: 'strong uncoated paper folded once: half pasted to the board, half the first free leaf', source: '140 gsm offset end sheets (a hardback spec, qinprinting); others use 120-170', checked: 'one maker\'s spec' },
  'greyboard': { form: 'fabric', dial: 'card', gsm: 1538, cal: 0.0025, bindery: 'rigid',
    made: 'recycled fibre pressed into thick board: does not bend in a book (the bindery holds it rigid)', source: '2.5 mm greyboard 1538 g/m2 (Essential Pasted Greyboard data sheet; A4 sheet ~96 g); Clairefontaine 2.5 mm: 1625 g/m2',
    checked: 'two sellers within 6%. NOT solid form: it is a sheet; made rigid in the bindery, not by its stiffness' },
  'mull': { form: 'fabric', dial: 'silk', gsm: 50, cal: 0.0002, bindery: 'cloth',
    made: 'open-weave cotton (binder\'s super/mull) glued over a sewn spine and onto the boards', source: 'NOT looked up to a spec sheet: a middle value for light open cotton (40-60 g/m2)', checked: 'a pick, logged as a gap' },

  'lime plaster': { form: 'playdough', dial: 'stone', density: 1700,
    made: 'lime, sand and hair, laid wet in three coats (scratch, brown, finish) over wood lath or straight on brick; it hardens slowly by taking carbon dioxide back from the air. Smooth walls and ceilings, mouldings run in it',
    source: 'Engineering ToolBox specific gravities: "plaster, sand" 1.8, lime mortar 1.5 (so 1500-1800 kg/m3; 1700 a middle pick for haired lime plaster); three-coat work = scratch coat (lime, hair, sand), brown coat, finish, over lath (Cyclopedia of Carpentry and Building 1908, "Lathing and Plastering", on the bookshelf)',
    checked: 'a range from one table, 1700 picked inside it; how it sets is not modelled (moldable at its stone dial, like lime mortar)' },
  'marble': { form: 'solid', density: 2700,
    made: 'limestone baked and squeezed deep down until its calcite grains grow into each other: heavy, cold, takes a polish; floors, stairs, fireplaces',
    source: 'marble specific gravity 2.6-2.86 (Engineering ToolBox, Solids and Metals - Specific Gravities); 2700 a middle pick',
    checked: 'a range from one table' },
  'cotton velvet': { form: 'fabric', dial: 'card', gsm: 367,
    made: 'a cotton cloth woven with an extra set of threads that are cut so their ends stand up as a short dense pile: soft one way, heavy, swallows light (and sound); curtains, upholstery',
    source: 'upholstery cotton velvet listed 230-420 g/m2 by retailers; 367 g/m2 "medium weight" (a UK fabric retailer\'s listing, read through a search summary)',
    checked: 'retailers\' figures, not a test; the pile is not modelled (one fabric sheet)' },
  'wool carpet': { form: 'fabric', dial: 'card', gsm: 2690,
    made: 'wool yarn tufted or woven through a backing, the loops standing up as pile: thick, springy underfoot, swallows sound',
    source: 'a 100% New Zealand wool carpet: total weight 2690 g/m2 (pile weights in makers\' sheets run 700-2300 g/m2; read through a search summary)',
    checked: 'one maker\'s figure; the pile\'s spring is not modelled' },
  'lead crystal': { form: 'solid', density: 3100,
    made: 'glass with at least 24% lead oxide melted in: heavier and sparklier than window glass (it bends light more), cut into chandelier drops and prisms',
    source: 'lead crystal = at least 24% PbO, density about 3.1 g/cm3 (Wikipedia, Lead glass); the EU labelling directive 69/493 gives >= 2.90 for the 24% class (read through a search summary)',
    checked: 'two sources that agree; the sparkle is NOT made (no light on the shelf): painted pale' },
  'ferrite magnet': { form: 'solid', density: 4950,
    made: 'strontium ferrite (iron oxide with strontium) pressed and fired like a ceramic, then magnetised: a heavy dark ring that pushes the voice coil in a loudspeaker; brittle, chips like pottery',
    source: 'commercial Sr ferrite 4.9-5.0 g/cm3, 95-97% of the theoretical 5.15 (a US patent on sintered ferrite magnets); 4.8-5.0 for grade C-8 (a supplier sheet)',
    checked: 'two sources that agree; the magnetism itself is NOT modelled (a speaker driver\'s push is a number on its dial in stock/loudspeaker.mjs)' },

  //: "Yes"). What a real neighbourhood's pavements, roads, roofs and wires are made of.
  'concrete': { form: 'solid', density: 2400, fc: 20.7e6, E: 21.5e9,
    made: 'sand and gravel locked in hardened cement paste: heavy, very strong squeezed, weak pulled (about a tenth), so it cracks unless steel or joints take the pull; poured, then it sets',
    source: 'normal-weight concrete 2200-2400 kg/m3, 2400 the usual design value (Engineering ToolBox, Concrete Properties); sidewalks/steps 2500-3000 psi (17-21 MPa) per a supplier table (concretenetwork.com), some cities ask 32 MPa; E = 4700*sqrt(fc MPa) (ACI rule), 21.5 GPa at 20.7 MPa',
    checked: 'weight and strength from tables; nothing poured or broken here' },
  'asphalt': { form: 'solid', density: 2300,
    made: 'stone chips and sand glued with bitumen (a thick black oil residue): heavy, a little soft in heat, the road surface',
    source: 'hot-mix asphalt concrete about 2300 kg/m3 compacted (standard paving value, from memory; Engineering ToolBox lists asphalt 721 kg/m3 for the binder alone)', checked: 'from memory: NOT looked up for the mix' },
  'asphalt shingle': { form: 'fabric', dial: 'card', gsm: 10700,
    made: 'a glass-fibre mat soaked in asphalt, gravel granules pressed into the top; nailed in overlapping rows on roof boards',
    source: 'three-tab shingles about 210-240 lb per 100 sq ft square = 10-12 kg/m2 (roofing trade figure, from memory)', checked: 'from memory: NOT looked up' },
  'aluminium': { form: 'solid', density: densityKgM3('Al'), E: 69e9, rho: 2.82e-8,   // density READ from elements.mjs Al (2.70 g/cm3 = 2700, the same number it had)
    made: 'a light metal crystal: a third the weight of steel, conducts well; drawn into the service-drop wires, bent into gutters and window parts',
    source: 'aluminium 2700 kg/m3, E 69 GPa, resistivity 2.82e-8 ohm m at 20 C (standard values)', checked: 'standard handbook values, not measured' },
  'steel wire': { form: 'wire', dial: 0.9, density: 7850,
    source: 'steel 7850 kg/m3, stiffness E 200 GPa (standard values); dial matched to a 1 mm wire held out 30 cm (REAL-TEST.md)', checked: 'droop matches real at 30 cm; other lengths not checked' },

  // castle's walls, a cottage's roof, a drawbridge's chains and a well's rope are made of.
  'limestone': { form: 'solid', density: 2600, fc: 50e6,
    made: 'shells and lime mud from an old sea floor, pressed into rock (calcium carbonate): heavy, easy to cut and square, strong squeezed; the castle\'s walls, laid in lime mortar',
    source: 'limestone 2160-2770 kg/m3, 2611 typical (Engineering ToolBox, Densities of Solids); crushing strength of building limestones about 30-250 MPa, 50 a low middle (common handbook range, from memory); rubble masonry in lime mortar is allowed far less than the stone: about 150 lb/sq in = 1.03 MPa (Cyclopedia 1908, on the bookshelf, for brick/rubble in lime-and-cement)',
    checked: 'weight from one table; the strength range from memory (NOT looked up); the wall check uses the 1908 masonry figure, not the stone\'s' },
  'water reed thatch': { form: 'fabric', dial: 'card', gsm: 34000, thick: 0.30,
    made: 'bundles of dried water reed laid butt-end out in overlapping courses and fixed with hazel spars and iron hooks; water runs down the reeds and off; needs a steep roof (45-55 degrees)',
    source: 'water reed thatch about 300 mm thick, roughly 30-40 kg/m2 laid (thatching trade figures, from memory); pitch 45-55 degrees (common thatching practice, from memory)',
    checked: 'from memory: NOT looked up. The fabric form at its card dial only stands for a stiff laid layer; nothing drapes' },
  'wrought iron': { form: 'solid', density: 7700, Fu: 330e6, Fy: 210e6,
    made: 'nearly pure iron worked hot under the hammer with threads of glassy slag left in it: tough, it bends before it breaks; a smith forges chains, bars, hinges, bolts and cage bars from it',
    source: 'wrought iron 7750 kg/m3 (Engineering ToolBox, Densities of Solids lists 7750); tensile about 290-380 MPa along the grain, yield about 190-250 MPa (historic handbook ranges, from memory)',
    checked: 'weight from one table; strength from memory (NOT looked up); chains are given a working load of a quarter of their break' },
  'hemp rope': { form: 'wire', dial: 0.2, density: 1100, breakN: { '12mm': 9.8e3, '20mm': 25e3, '30mm': 53e3 },
    made: 'hemp fibres spun into yarns, yarns into strands, three strands laid (twisted) into rope: strong pulled, useless pushed, it stretches a little and frays',
    source: 'natural-fibre (manila/hemp) rope breaking loads roughly 1 t at 12 mm, 2.5 t at 20 mm, 5.4 t at 30 mm (rope makers\' tables, from memory); safe working load a fifth to a sixth of the break; density of hemp fibre about 1.1-1.5 g/cm3 (from memory)',
    checked: 'from memory: NOT looked up. The wire form at a soft dial stands for how it hangs; it is never pushed' },
  // GREEN WOOD AND LEAVES (Nov 20 2026, The Turning Bridge, for the first real trees: stock/tree.mjs). A living tree is GREEN wood: full
  // of water, heavier and weaker than the dry timber above.
  'green oak': { form: 'solid', density: 1000, sg: 0.60, MOR: 57e6, E: 8.6e9,
    made: 'living white oak: long fibre cells along the trunk and limbs, their walls and hollows full of sap (about 65-70% water by dry weight): heavy, bends and springs back, strong along the grain',
    source: 'white oak green: specific gravity 0.60, modulus of rupture 57,000 kPa, modulus of elasticity 8,600 MPa (USDA Wood Handbook, table 5-3a, values RECALLED: a search found the table but not the row, so NOT re-read); density = 0.60 x 1000 x (1 + ~0.68 moisture) = ~1000 kg/m3',
    checked: 'recalled, not re-read; a builder\'s rule of thumb (a green hardwood limb >= 41 mm holds a 20 lb (9 kg) load 1.5 m out) agrees with these numbers (tree.mjs holds())' },
  'green beech': { form: 'solid', density: 980, sg: 0.56, MOR: 59e6, E: 9.5e9,
    made: 'living beech: fine, even fibres, smooth grey bark; heavy with sap',
    source: 'American beech green: SG 0.56, MOR 59,000 kPa, MOE 9,500 MPa (USDA Wood Handbook table 5-3a, RECALLED, not re-read); density ~0.56 x 1000 x 1.75',
    checked: 'recalled, not re-read' },
  'green ash': { form: 'solid', density: 920, sg: 0.55, MOR: 66e6, E: 9.9e9,
    made: 'living white ash: long straight springy fibres (the wood of tool handles and bows)',
    source: 'white ash green: SG 0.55, MOR 66,000 kPa, MOE 9,900 MPa (USDA Wood Handbook table 5-3a, RECALLED, not re-read); density ~0.55 x 1000 x 1.67',
    checked: 'recalled, not re-read' },
  'green pine': { form: 'solid', density: 850, sg: 0.47, MOR: 50e6, E: 9.7e9,
    made: 'a living pine: soft resinous fibres, wet sapwood round a drier heart (the tree the shelf\'s pine boards are sawn from)',
    source: 'loblolly pine green: SG 0.47, MOR ~50,000 kPa, MOE ~9,700 MPa (USDA Wood Handbook table 5-3a, RECALLED, not re-read); density ~0.47 x 1000 x 1.8 (sapwood holds ~100%+ water, heartwood ~35%: RECALLED, the 1.8 a GUESS mix). Added Nov 27 2026 by team The Ring Counters (resource-loop) for tree.mjs scots pine',
    checked: 'recalled, not re-read' },
  'green leaf': { form: 'fabric', dial: 'paper', gsm: 160, cal: 0.0002,
    made: 'a fresh broadleaf: a thin sheet of cells between two skins, held flat by its veins and the water in it; flutters, folds along the midrib, hangs from its stalk',
    source: 'leaf mass per area of oak and beech leaves about 50-90 g/m2 DRY, roughly half water fresh -> ~100-180 g/m2 fresh; thickness ~0.15-0.25 mm (plant ecology ranges, from memory, NOT looked up)',
    checked: 'from memory: NOT looked up' },
};
/** which materials are (nearly) one element, and how they relate to elements.mjs (Nov 27, element table). A material's density is a MATERIAL
 *  property (an alloy, a temper, a porosity): only a pure element can read the table, and only where the numbers are the same. */
export const ELEMENT_LINKS = {
  'aluminium': { element: 'Al', how: 'reads the table (2700 kg/m3 = 2.70 g/cm3)' },
  'copper': { element: 'Cu', how: 'reads the table (8960 kg/m3); switched from 8790, Nov 27' },
  'copper wire (annealed)': { element: 'Cu', how: 'reads the table (8960), as does wirerod.mjs COPPER_ANNEALED; switched Nov 27' },
  'cast iron': { element: 'Fe', how: 'alloy (iron + ~2-4% carbon): its own density, not the table\'s 7874' },
  'wrought iron': { element: 'Fe', how: 'nearly pure iron with slag threads: its own density (7700), not the table\'s 7874' },
  'steel': { element: 'Fe', how: 'alloy: its own density (7850)' }, 'steel wire': { element: 'Fe', how: 'alloy: its own density (7850)' },
};
/** A thing made of LAYERS of materials (a quilt is cotton + batting + cotton, sewn through). Its weight per m2 is the layers added. */
export const LAYERED = {
  'quilt': { layers: ['cotton', 'polyester batting', 'cotton'], stitch: 0.10,
    made: 'a top, a filling and a back, sewn through every 10 cm so the filling cannot slide (quilting distance 2-4 in on Poly-Fil low-loft)', source: 'the layers above; stitch spacing from the batting maker' },
};
export const gsmOf = name => LAYERED[name] ? LAYERED[name].layers.reduce((a, l) => a + MATERIALS[l].gsm, 0) : MATERIALS[name].gsm;

/** the volume of a closed mesh { positions, index } (cubic metres) */
export function volumeOf(m) { const P = m.positions, I = m.index; let v = 0;
  for (let i = 0; i < I.length; i += 3) { const a = 3 * I[i], b = 3 * I[i + 1], c = 3 * I[i + 2];
    v += (P[a] * (P[b + 1] * P[c + 2] - P[b + 2] * P[c + 1]) - P[a + 1] * (P[b] * P[c + 2] - P[b + 2] * P[c]) + P[a + 2] * (P[b] * P[c + 1] - P[b + 1] * P[c])) / 6; } return Math.abs(v); }
export function areaOf(m) { const P = m.positions, I = m.index; let s = 0; for (let i = 0; i < I.length; i += 3) { const a = 3 * I[i], b = 3 * I[i + 1], c = 3 * I[i + 2];
  const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
  s += 0.5 * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx); } return s; }

/** Make something OF a material, in a world, from its shape. The weight is the material's x the shape's size. */
export function make(world, name, shape, o = {}) {
  const m = MATERIALS[name]; if (!m) throw new Error('materials: nothing on the shelf called "' + name + '". Have: ' + Object.keys(MATERIALS).join(', '));
  if (m.form === 'solid' || m.form === 'playdough') {
    const kg = m.density * volumeOf(shape), thing = (m.form === 'solid' ? STOCK.solid : STOCK.playdough)(world, shape, { dial: m.dial, ...o, mass: kg });
    if (m.dent) STOCK.dent(thing, m.dent); thing.material = name; thing.kg = kg; return thing; }
  if (m.form === 'fabric') {   // the cape adapter weighs cloth by its simulated grid's area x density (kg per m2) (Mueller's cloth). Fixed Nov 19:
    // this used to halve the density for the sheet's two drawn layers, but only ONE grid is simulated, so the cloth weighed half what it should.
    const kgm2 = m.gsm / 1000, thing = STOCK.fabric(world, shape, { dial: m.dial, ...o, density: kgm2 }); thing.material = name; thing.kg = kgm2 * areaOf(shape) / 2; return thing; }
  if (m.form === 'wire') { const thing = STOCK.wire(world, shape, { dial: m.dial, ...o }); thing.material = name; return thing; }
}

/** shapes in metres: a box (closed mesh), a flat sheet (two thin layers, for fabric) */
export function box([sx, sy, sz], [x, y, z] = [0, 0, 0]) { const a = sx / 2, b = sy / 2, c = sz / 2;
  const V = [[-a, -b, -c], [a, -b, -c], [a, -b, c], [-a, -b, c], [-a, b, -c], [a, b, -c], [a, b, c], [-a, b, c]].flatMap(p => [p[0] + x, p[1] + y, p[2] + z]);
  return { positions: new Float32Array(V), index: new Uint32Array([0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7]) }; }
export function sheet(w, l, n = 16, [x, y, z] = [0, 0, 0], t = 0.004) { const nx = n, nz = Math.max(2, Math.round(n * l / w)), P = [], I = [];
  for (const yy of [0, -t]) for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) P.push(x - w / 2 + w * i / nx, y + yy, z - l / 2 + l * j / nz);
  const id = (s, i, j) => s * (nx + 1) * (nz + 1) + j * (nx + 1) + i;
  for (let s = 0; s < 2; s++) for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = id(s, i, j), b = id(s, i + 1, j), c = id(s, i, j + 1), d = id(s, i + 1, j + 1); I.push(a, b, d, a, d, c); }
  return { positions: new Float32Array(P), index: new Uint32Array(I) }; }
