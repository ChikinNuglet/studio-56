// Cross-runtime fingerprint: the same numbers must come out of Node and Playwright's Chromium (and any V8).
// Used by tests/browser.html (in the browser) and tests/browser_check.py (compares with Node).
import { smallScene, bigScene } from './scene.mjs';
import { dsin, dcos, dexp, fnv1a } from '../src/dmath.mjs';

export function fingerprint() {
  const a = new Float64Array(3000);
  for (let i = 0; i < 1000; i++) { const x = (i - 500) * 0.731; a[3 * i] = dsin(x); a[3 * i + 1] = dcos(x); a[3 * i + 2] = dexp(x * 0.01); }
  const S = smallScene({ teleportEvery: 2.5 }), out = { dmath: fnv1a([a]), small: [] };
  for (const t of [1, 5, 12.5]) { S.world.simulateTo(t, S.drive); out.small.push(S.world.hash()); }
  S.world.simulateTo(3, S.drive); out.small.push(S.world.hash());
  const B = bigScene(); B.world.simulateTo(3, B.drive); out.big = B.world.hash();
  return out;
}
// "am I being run": compared as file URLs so it holds on Windows too (C:\... vs file:///C:/...); node:url is loaded only under Node,
// so the browser page that imports this file never asks for it.
if (typeof process !== 'undefined' && process.argv?.[1] && import.meta.url === (await import('node:url')).pathToFileURL(process.argv[1]).href) console.log(JSON.stringify(fingerprint()));
