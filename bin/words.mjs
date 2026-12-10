#!/usr/bin/env node
// words.mjs: add new words to the synonym list, for THIS project (the plugin's own list is never changed).
//   node bin/words.mjs add kettle jug boiler        "kettle" now means the same as "jug" and "boiler" in every search here
//   node bin/words.mjs list                          the project's own words
// They go in ./studio56/words.json (S56_SHELF=dir for another folder). bin/find.mjs reads them with the Wordset list, both ways.
// Add a word when a search for an everyday word MISSED something that is on the shelf: a trade name, a brand-new word, a local word.
import fs from 'node:fs';
import path from 'node:path';
import { PROJECT_WORDS, core, norm, find, reloadWords } from './find.mjs';
const [cmd, word, ...same] = process.argv.slice(2);
const list = fs.existsSync(PROJECT_WORDS) ? JSON.parse(fs.readFileSync(PROJECT_WORDS, 'utf8')) : {};
if (cmd === 'list') { for (const [w, s] of Object.entries(list)) console.log(`${w}: ${s.join(', ')}`); if (!Object.keys(list).length) console.log('no project words yet (' + PROJECT_WORDS + ')'); process.exit(0); }
if (cmd !== 'add' || !word || !same.length) { console.error('usage: node bin/words.mjs add <word> <same-meaning word> [...]   |   node bin/words.mjs list'); process.exit(2); }
const w = norm(word), C = core(), was = new Set(C.get(w) || []);
const add = same.map(norm).filter(s => s && s !== w);
list[w] = [...new Set([...(list[w] || []), ...add])].sort();
fs.mkdirSync(path.dirname(PROJECT_WORDS), { recursive: true }); fs.writeFileSync(PROJECT_WORDS, JSON.stringify(list, null, 1) + '\n');
console.log(`${w}: ${add.map(s => s + (was.has(s) ? ' (already linked)' : ' (new link)')).join(', ')}\nsaved in ${PROJECT_WORDS}`);
reloadWords(); const hits = find(w).slice(0, 5); console.log(`a search for "${w}" now finds: ${hits.map(h => h.it.name.split(' (')[0]).join('; ') || 'nothing yet'}`);
