// load.mjs (the one box): build a recipe with the studio's own loader, WITHOUT running its physics test: the bodies, the joints
// and the loader's audit, printed as JSON. The same as the studio's recipe runner without --pull.
//   node onebox/load.mjs lib/recipes/<recipe>.json
import { readFileSync } from 'node:fs';
import { loadRecipe, loadTestKinds } from '../lib/stock/recipe.mjs';
await loadTestKinds();
const file = process.argv.slice(2).find(x => x.endsWith('.json'));
if (!file) { console.log('usage: node onebox/load.mjs <recipe.json>'); process.exit(1); }
const r = loadRecipe(JSON.parse(readFileSync(file, 'utf8')), { hz: 60 });
console.log(JSON.stringify({ constraints: r.constraints, audit: r.audit() }, null, 1));
