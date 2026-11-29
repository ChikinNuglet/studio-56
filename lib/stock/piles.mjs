// piles.mjs: STOCK PILES, the studio's yard of one-of-a-kind things (team The Ring Counters, Nov 27 2026; home: resource-loop; GENERIC).

// pile grows back. That's the resource loop: grow, cut, stock, build, grow back." / "Build the loop so a gatherer can feed the piles."
//
// A PILE holds ITEMS. Every item is one thing that was made once: it carries
//   kind      what it is ('plank', 'beam', 'nail', 'strap', 'block', or anything a later grower or gatherer brings)
//   seed      its own seed (no two items share one inside a pile)
//   recipe    what made it, with every input (the tree's water years, the heat's analysis, the corestone it was split from ...)
//   history   what happened to it, in order: [{ ev: 'grown' | 'cut' | 'fed' | 'taken' | 'offcut' | ..., by, at, ...}]
//   size      its measures in metres (whatever fits the kind: len / w / t, or bounds)
//   kg        its mass (density from materials.mjs or elements.mjs: the GROWER works it out, the pile only keeps it)
//   look      the inputs its look is computed from (never a picture: a recipe for one)
// The pile gives each item an id when it is fed, and refuses any item that is byte-identical to one it holds (same everything but the id).
//
//   import { Pile, Yard } from '<stock>/piles.mjs';
//   const wood = new Pile('wood');

//   wood.take('plank', need, 'house H1')         -> the best fitting item, now OUT of the pile (or null). need = a function item -> score
//                                                   (higher is better, false = does not fit) or { min: { len, w, t }, edged, prefer }
//   wood.count('plank') / wood.kinds()           -> how many / { kind: n }
//   wood.regrow({ kind, below, grow: (seed, pile) => items[] })  -> when the kind runs low, the grower makes more by the SAME RECIPE with NEW
//                                                   seeds (the pile hands out the seed); returns how many were added
//   wood.toJSON() / Pile.fromJSON(o)            plain JSON; Yard.save(path) / Yard.load(path) in node (gzip when the path ends .gz)
//   wood.check()                                 -> { items, unique, seedsUnique } (the "no two alike" test)
// A YARD is several piles (wood, steel, stone, ...) saved together, with one ledger of every feed and take.

/** FNV-1a 32 x 2 over a string: a fingerprint, not security */
export function fingerprint(s) { let h1 = 0x811c9dc5, h2 = 0x01000193 ^ s.length;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 16777619) >>> 0; h2 = Math.imul(h2 ^ c, 2246822519) >>> 0; h2 = (h2 ^ (h2 >>> 13)) >>> 0; }
  return h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0'); }
/** canonical JSON (keys sorted) so the same item always prints the same bytes */
export function canon(v) { if (Array.isArray(v)) return '[' + v.map(canon).join(',') + ']';
  if (v && typeof v === 'object') return '{' + Object.keys(v).sort().filter(k => v[k] !== undefined).map(k => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}';
  return JSON.stringify(v); }
const body = it => { const { id, ...rest } = it; return canon(rest); };   // everything but the id

export class Pile {
  constructor(name, o = {}) { this.name = name; this.items = []; this.next = o.next ?? 1; this.seedNext = o.seedNext ?? 1000; this.ledger = o.ledger ?? []; this._fp = new Map(); }
  /** add one item; returns its id. Throws if it is missing kind/seed/recipe or is byte-identical to one already here */
  feed(item, by = 'unknown') {
    if (!item || !item.kind || item.seed == null || !item.recipe) throw new Error('piles.feed: an item needs kind, seed and recipe (got ' + JSON.stringify(item && Object.keys(item)) + ')');
    const it = { ...item, history: [...(item.history || []), { ev: 'fed', by, into: this.name }] };
    const fp = fingerprint(body(it));
    if (this._fp.has(fp)) throw new Error('piles.feed: a byte-identical item is already in "' + this.name + '" (' + this._fp.get(fp) + '): copy the recipe, never the result');
    it.id = it.id && !this.items.some(o => o.id === it.id) ? it.id : this.name + '-' + String(this.next++).padStart(6, '0');
    this._fp.set(fp, it.id); this.items.push(it); this.ledger.push({ ev: 'feed', id: it.id, kind: it.kind, by }); return it.id; }
  /** take the best fitting item of a kind; it LEAVES the pile. need: (item) => score | false, or { min: { len, w, t }, edged, prefer: 'small' | 'big' } */
  take(kind, need = {}, by = 'unknown') {
    const score = typeof need === 'function' ? need : fitBy(need); let best = -1, bs = -Infinity;
    for (let i = 0; i < this.items.length; i++) { const it = this.items[i]; if (it.kind !== kind) continue; const s = score(it); if (s === false || s == null || Number.isNaN(s)) continue; if (s > bs) { bs = s; best = i; } }
    if (best < 0) return null;
    const [it] = this.items.splice(best, 1); this._fp.delete(fingerprint(body({ ...it, id: undefined }))); this._reindex();
    it.history = [...it.history, { ev: 'taken', by, from: this.name }]; this.ledger.push({ ev: 'take', id: it.id, kind, by }); return it; }
  _reindex() { this._fp = new Map(this.items.map(it => [fingerprint(body(it)), it.id])); }
  count(kind) { return kind ? this.items.filter(i => i.kind === kind).length : this.items.length; }
  kinds() { const o = {}; for (const i of this.items) o[i.kind] = (o[i.kind] || 0) + 1; return o; }
  /** a new seed nobody in this pile has used */
  seed() { const used = new Set(this.items.map(i => i.seed)); while (used.has(this.seedNext)) this.seedNext++; return this.seedNext++; }
  /** when a kind runs below `below`, call the grower (same recipe, new seed) until it is back up (or `rounds` batches); returns items added */
  regrow({ kind, below, grow, rounds = 4, by = 'regrow' }) { let added = 0;
    for (let r = 0; r < rounds && this.count(kind) < below; r++) { const s = this.seed(); for (const it of grow(s, this)) { this.feed(it, by + ' (seed ' + s + ')'); added++; } }
    this.ledger.push({ ev: 'regrow', kind, added, by }); return added; }
  /** the "no two alike" test: every item byte-different (ignoring ids) and every seed different */
  check() { const fps = new Set(this.items.map(body).map(fingerprint)), seeds = new Set(this.items.map(i => i.kind + ':' + i.seed));
    return { items: this.items.length, unique: fps.size === this.items.length, seedsUnique: seeds.size === this.items.length }; }
  toJSON() { return { name: this.name, next: this.next, seedNext: this.seedNext, items: this.items, ledger: this.ledger }; }
  static fromJSON(o) { const p = new Pile(o.name, o); p.items = o.items || []; p._reindex(); return p; }
}

/** a need given as plain numbers: smallest piece that fits wins (least waste) unless prefer: 'big' */
function fitBy({ min = {}, edged, prefer = 'small', where } = {}) {
  return it => { const s = it.size || {};
    for (const k of Object.keys(min)) if (!(s[k] >= min[k])) return false;
    if (edged != null && !!it.edged !== !!edged) return false;
    if (where && !where(it)) return false;
    const v = (s.len || 1) * (s.w || 1) * (s.t || 1); return prefer === 'big' ? v : -v; }; }

export class Yard {
  constructor(names = []) { this.piles = {}; for (const n of names) this.piles[n] = new Pile(n); }
  pile(n) { return this.piles[n] || (this.piles[n] = new Pile(n)); }
  toJSON() { return { yard: Object.values(this.piles).map(p => p.toJSON()) }; }
  static fromJSON(o) { const y = new Yard(); for (const p of o.yard) y.piles[p.name] = Pile.fromJSON(p); return y; }
  summary() { return Object.fromEntries(Object.values(this.piles).map(p => [p.name, p.kinds()])); }
  /** node only: save as JSON (gzip if path ends .gz) */
  async save(path) { const fs = await import('node:fs'), s = JSON.stringify(this.toJSON());
    if (path.endsWith('.gz')) { const z = await import('node:zlib'); fs.writeFileSync(path, z.gzipSync(s, { level: 9 })); } else fs.writeFileSync(path, s); return path; }
  static async load(path) { const fs = await import('node:fs'); let b = fs.readFileSync(path);
    if (path.endsWith('.gz')) { const z = await import('node:zlib'); b = z.gunzipSync(b); } return Yard.fromJSON(JSON.parse(b.toString('utf8'))); }
}
export const PILES = { Pile, Yard, fingerprint, canon };
