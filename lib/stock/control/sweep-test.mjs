
import { sweep } from '../sweep.mjs';
const T = (n, ok, said) => { console.log((ok ? 'PASS ' : 'FAIL ') + n + ': ' + said); if (!ok) process.exitCode = 1; };
const floor = { t: 'box', p: [5, -0.05, 0], s: [10, 0.1, 2], tag: 'floor' }, beam = { t: 'box', p: [5, 0.15, 0], s: [0.2, 0.2, 2], tag: 'beam' }, high = { t: 'box', p: [5, 0.3, 0], s: [0.2, 0.2, 2], tag: 'beam' };
const wall = { t: 'box', p: [8, 1, 0], s: [0.3, 2, 2], tag: 'wall' }, door = { t: 'box', p: [8, 0.5, 0], s: [0.32, 1, 0.6], tag: 'doorway' };
const path = [[0, 0, 0], [10, 0, 0]];
let r = sweep({ path, parts: [floor] }); T('a crate riding ON a floor touches nothing', r.hits.length === 0, `${r.hits.length} hits, ${r.samples} samples`);
r = sweep({ path, parts: [floor, beam] }); T('a beam 0.05-0.25 m over the floor is hit at 5 m', r.hits.length > 0 && Math.abs(r.hits[0].at - 4.9) < 0.15, JSON.stringify(r.hits[0]));
r = sweep({ path, parts: [floor, high] }); T('a beam 0.2 m up clears a 0.108 m crate', r.hits.length === 0, `${r.hits.length} hits`);
r = sweep({ path, parts: [wall] }); T('a wall with no door is hit', r.hits.some(h => h.tag === 'wall'), `${r.hits.length} hits`);
r = sweep({ path, parts: [wall, door], soft: /doorway/, doors: { wall: /wall/, door: /doorway/ } }); T('the same wall with a doorway lets it through', r.hits.length === 0, `${r.hits.length} hits`);
const bar = { t: 'bar', a: [3, 0.05, -1], b: [3, 0.05, 1], w: 0.05, d: 0.05, side: [1, 0, 0], tag: 'rod' };
r = sweep({ path, parts: [bar] }); T('a rod across the path (a bar) is hit', r.hits.length > 0, `${r.hits.length} hits`);
