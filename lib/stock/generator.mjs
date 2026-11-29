

// with an unlimited supply of energy, or as close as you can get"); moved onto the shelf Nov 26 2026 ("every piece of the studio belongs on

//
// WHAT IT DOES
//   As close as real physics gets: a tiny star burning heavy hydrogen (deuterium) taken from plain water, with a tap to the sea.
//   makeStar({ tankLitres, tapOpen }) -> draw(watts, seconds) gives joules from the tank first, then from the sea while the tap is open;
//   lasts(watts) says how many years the tank and the sea behind it hold; glow() is 1 while there is water to burn.
//   buildGenerator(scene, THREE, ink, at) draws it: a water tank, a pipe to a brass cage with the small star inside, a cable to the wall.
//
// ITS RULES (numbers worked here, said straight)
//   - 1 L of water holds ~0.033 g of deuterium (natural share of hydrogen, ~1 in 6,400): ESTIMATE from the standard abundance.
//   - Burned all the way (D-D with side reactions, ~7.2 MeV per deuteron): ~3.45e11 J per gram, so ~1.1e10 J (11 GJ) per litre of water,
//     about what 330 L of petrol holds. The sea: ~1.3e21 L; at a room's draw it would outlast the Sun. That is the "unlimited".
//   - Nobody has a working fusion star this small. In the sim it is a store with a known energy per litre and a steady release.
//   - Drawn the studio's way: flat colour, dark ink line, no white lines, no words.
//
// ITS ENERGY BOOKS: every joule it gives came out of water: drawn = (tank litres used + sea litres used) x PER_LITRE_J, exactly.
//   With the tap shut it can only give what the tank holds; dry and shut, it gives nothing.
//
// HOW TO TEST WITH IT
//   import { makeStar, PER_LITRE_J } from '<stock>/generator.mjs';  const g = makeStar({ tankLitres: 10 }); g.draw(1000, 3600);
//   Bench test: node lib/stock/control/generator-test.mjs (books balance, tank first then sea, shut tap stops at empty,
//   lasts() agrees with drawing). Under a second.
//   To power the power room's lamps from it instead of fire, draw the lamps' watts each step and keep both books.
export const PER_LITRE_J = 0.033 * 3.45e11;          // ~1.14e10 J in one litre of water
export const SEA_LITRES = 1.3e21;                   // the tap's far end

export function makeStar({ tankLitres = 10, tapOpen = true } = {}) {
  const s = { tank: tankLitres, made: 0, drawn: 0, tapOpen, seaUsed: 0 };
  return {
    state: s,
    /** draw `watts` for `seconds`: returns the joules actually given (all of it unless the tank is dry and the tap is shut) */
    draw(watts, seconds) {
      let need = watts * seconds, give = 0;
      const fromTank = Math.min(need, s.tank * PER_LITRE_J); s.tank -= fromTank / PER_LITRE_J; give += fromTank; need -= fromTank;
      if (need > 0 && s.tapOpen) { const litres = need / PER_LITRE_J; s.seaUsed += litres; give += need; need = 0; }
      s.drawn += give; return give;
    },
    /** how long the tank alone lasts at `watts`, in years; and the sea behind it */
    lasts(watts) { const yr = 3.156e7; return { tankYears: s.tank * PER_LITRE_J / watts / yr, seaYears: (SEA_LITRES - s.seaUsed) * PER_LITRE_J / watts / yr }; },
    /** brightness 0..1 for the glow: full while there is any water to burn */
    glow() { return s.tank > 0 || s.tapOpen ? 1 : 0; },
  };
}

// The drawn generator: a water tank, a pipe to a brass cage on a stand with the small star inside, and a cable to the wall.
// Studio style: flat colour, dark ink line, no white lines, no words.
export function buildGenerator(scene, T, ink, at = [2.45, 0, -1.55]) {
  const g = new T.Group(); g.position.set(...at); scene.add(g);
  const put = (geo, col, pos, rot = [0, 0, 0], w = 0.004, emissive) => { const m = new T.Mesh(geo, new T.MeshToonMaterial({ color: col, emissive: emissive || 0x000000 }));
    m.position.set(...pos); m.rotation.set(...rot); g.add(m); if (w) g.add(ink(m, w)); return m; };
  const cyl = (r1, r2, h, s = 24) => new T.CylinderGeometry(r1, r2, h, s);
  // the water tank (clear-ish blue, a tap on top that runs off to the sea: a pipe into the floor)
  put(cyl(0.2, 0.2, 0.6), 0x5f8fb0, [-0.55, 0.3, 0]); put(cyl(0.03, 0.03, 0.3), 0x9aa3ad, [-0.55, 0.75, 0], [0, 0, 0], 0.002);
  put(cyl(0.025, 0.025, 0.9), 0x9aa3ad, [-0.55, 0.45, -0.25], [0, 0, 0], 0.002);   // the tap's pipe down into the floor: the sea
  put(cyl(0.025, 0.025, 0.55), 0x9aa3ad, [-0.27, 0.62, 0], [0, 0, Math.PI / 2], 0.002);   // tank to the star
  // the stand and the brass cage
  put(cyl(0.05, 0.12, 0.6), 0x5d6570, [0, 0.3, 0]); put(cyl(0.22, 0.22, 0.03), 0xc9a23f, [0, 0.62, 0], [0, 0, 0], 0.003);
  put(cyl(0.22, 0.22, 0.03), 0xc9a23f, [0, 1.1, 0], [0, 0, 0], 0.003);
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; put(cyl(0.008, 0.008, 0.48, 6), 0xc9a23f, [0.22 * Math.cos(a), 0.86, 0.22 * Math.sin(a)], [0, 0, 0], 0.0015); }
  // the star: a small sun, lit from inside, and its light in the room
  const star = put(new T.SphereGeometry(0.11, 24, 16), 0xffd27a, [0, 0.86, 0], [0, 0, 0], 0, 0xffb43a);
  const light = new T.PointLight(0xffc870, 1.6, 5, 2); light.position.set(0, 0.86, 0); g.add(light);
  // the cable to the wall socket
  put(cyl(0.012, 0.012, 1.0), 0x2b2622, [0.5, 0.05, -0.3], [0, 0.6, Math.PI / 2], 0.0015); put(new T.BoxGeometry(0.08, 0.12, 0.03), 0xefe6d6, [0.95, 0.35, -0.55], [0, -0.5, 0], 0.002);
  return { group: g, star, light };
}
