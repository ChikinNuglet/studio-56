# The dresser (core)

Two jobs, no API and no timer.

1. **What is it made of?** A word goes through the synonym list (lib/words) and the catalog's material words to the nearest FINISHED
   studio material: one in `lib/stock/materials.mjs` that also has an entry on the optics shelf (`lib/stock/optics.mjs`), so its colour
   is measured or labelled. The colour is that optics entry as sRGB (a metal by its own F0 deepened F0^3, brightness kept: an ESTIMATE
   for a drawn look). A word that reaches nothing returns nothing: that is a gap to say, never a colour to invent.

       node bin/dresser.mjs material oak tweed brass
       node bin/dresser.mjs finished

2. **How is it drawn?** The sourced drawing log: one page per piece, with its source (a free reference: Wikipedia, CC BY-SA 4.0, fetched
   by its public API with the revision pinned), the licence, the revision id, the numbers read out of the article, and the nearest
   finished material the article names. A page that exists is reused, never refetched. A fetch happens only when you ask (`--fetch`).
   Pages and articles are kept in your project (`./studio56/drawn/`, `./studio56/refs/`), never in the plugin.

       node bin/dresser.mjs lookups
       node bin/dresser.mjs page buttons --fetch
       node bin/dresser.mjs page anvil --ref "Anvil" --about "steel,iron,horn" --fetch

From code: `import { nearestMaterial, page } from './lib/dresser/dresser.mjs'`. Test (offline): `node lib/stock/control/dresser-test.mjs`.
`lookups.json`: the pieces the studio already knows how to look up (the article, the words that pick its sentences, the numbers it reads).
A Wikipedia page that ships with your work keeps its CC BY-SA 4.0 credit (the page records the article and its revision for that).
