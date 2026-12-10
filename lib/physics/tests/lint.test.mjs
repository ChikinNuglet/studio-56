// Determinism lint: src/ may only use exactly rounded maths and no clocks or global randomness.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const SRC = join(dirname(fileURLToPath(import.meta.url)), '..', 'src');
const BANNED = /\bMath\.(random|sin|cos|tan|exp|expm1|pow|atan|atan2|asin|acos|hypot|cbrt|log|log2|log10|log1p|sinh|cosh|tanh)\b|\bDate\b|\bperformance\b|\bcrypto\b|\*\*/;

function files(dir) {
  return readdirSync(dir).sort().flatMap(f => { const p = join(dir, f); return statSync(p).isDirectory() ? files(p) : p.endsWith('.mjs') ? [p] : []; });
}

test('src/ uses no non-deterministic maths, clocks or randomness', () => {
  const hits = [];
  for (const f of files(SRC)) {
    readFileSync(f, 'utf8').split(/\r?\n/).forEach((line, i) => {   // \r?: a CRLF (Windows) checkout reads the same
      const code = line.replace(/\/\/.*$/, '');               // ignore line comments
      if (/^\s*\*|^\s*\/\*/.test(line)) return;               // ignore block-comment lines
      if (BANNED.test(code)) hits.push(`${f.slice(SRC.length + 1)}:${i + 1}: ${line.trim()}`);
    });
  }
  assert.deepEqual(hits, [], 'banned calls in src/:\n' + hits.join('\n'));
});

test('src/ imports nothing outside src/ (self-contained, no three.js)', () => {
  const bad = [];
  for (const f of files(SRC)) {
    for (const m of readFileSync(f, 'utf8').matchAll(/^\s*(?:import|export)[^'"]*from\s*['"]([^'"]+)['"]/gm)) {
      const spec = m[1];
      if (!spec.startsWith('.')) bad.push(`${f}: ${spec}`);
      else if (!join(dirname(f), spec).startsWith(SRC)) bad.push(`${f}: ${spec}`);
    }
  }
  assert.deepEqual(bad, []);
});
