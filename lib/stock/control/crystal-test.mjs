// crystal-test.mjs: does grow() behave like a real crystal? The slow faces must dominate; the fastest (basal) must grow out; more
// supersaturation must make the crystal stubbier (caps catch up); more time must make it bigger, same shape.
import { grow } from '../crystal.mjs';
let ok = 0, n = 0; const say = (name, pass, got) => { n++; if (pass) ok++; console.log(pass ? 'ok  ' : 'FAIL', name, JSON.stringify(got)); };
const area = (q, nm) => q.faces.filter(f => f.name === nm).reduce((a, f) => a + f.area, 0);
const lo = grow('quartz', { supersaturation: 0.1 }), hi = grow('quartz', { supersaturation: 0.9 });
say('the slow prism faces have the most area (low supersaturation)', area(lo, 'prism') > area(lo, 'rhomb'), [area(lo, 'prism').toFixed(3), area(lo, 'rhomb').toFixed(3)]);
say('the fastest face (basal) grows itself out', area(lo, 'basal') < 1e-9 && area(hi, 'basal') < 1e-9, [area(lo, 'basal'), area(hi, 'basal')]);
const len = q => { let a = 1e9, b = -1e9; for (let i = 1; i < q.pos.length; i += 3) { a = Math.min(a, q.pos[i]); b = Math.max(b, q.pos[i]); } return b - a; }, wid = q => { let a = 1e9, b = -1e9; for (let i = 0; i < q.pos.length; i += 3) { a = Math.min(a, q.pos[i]); b = Math.max(b, q.pos[i]); } return b - a; };
say('more supersaturation (pressure) = stubbier crystal', len(hi) / wid(hi) < len(lo) / wid(lo), [(len(lo) / wid(lo)).toFixed(2), (len(hi) / wid(hi)).toFixed(2)]);
const t1 = grow('quartz', { time: 1 }), t2 = grow('quartz', { time: 2 });
say('twice the time = twice the size, same shape', Math.abs(len(t2) / len(t1) - 2) < 1e-6 && Math.abs(len(t2) / wid(t2) - len(t1) / wid(t1)) < 1e-6, [len(t1).toFixed(3), len(t2).toFixed(3)]);
console.log(ok === n ? `ALL PASS (${n})` : `${ok}/${n}`);
