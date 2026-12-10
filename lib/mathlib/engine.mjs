// engine.mjs: the math engine (Studio 56 math library). Reads formula FAMILIES + one ORGANISM file (FORMAT.md) and runs
// them. It knows no organism: it only knows kinds of law (cell, join, gap, tuning, wiring, port, body-beam/water/muscle, energy).
// Formulas are strings: parsed here by our own small parser, emitted as JS source, compiled once with new Function (fast loops).
// node engine.mjs <organism> <outdir> [json overrides: {"seed":5,"T":3,"dt":1e-4,"set":{"const":value}}]
import fs from 'fs'; import zlib from 'zlib'; import path from 'path'; import url from 'url';
const HERE = path.dirname(url.fileURLToPath(import.meta.url));

// ---------------------------------------------------------------- 1. EXPRESSIONS ----------------------------------------------------------------
const FN1 = { exp: 'Math.exp', log: 'Math.log', log10: 'Math.log10', sqrt: 'Math.sqrt', abs: 'Math.abs', tanh: 'Math.tanh', sin: 'Math.sin',
  cos: 'Math.cos', floor: 'Math.floor', round: 'Math.round', sign: 'Math.sign' };
const FNN = { min: 'Math.min', max: 'Math.max', pow: 'Math.pow', atan2: 'Math.atan2', hypot: 'Math.hypot' };
function tokenize(src) {
  const out = []; let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) { i++; continue; }
    const num = /^(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?/.exec(src.slice(i));
    if (num) { out.push({ t: 'num', v: parseFloat(num[0]) }); i += num[0].length; continue; }
    const id = /^[A-Za-z_][A-Za-z_0-9]*(\.[A-Za-z_][A-Za-z_0-9]*)?/.exec(src.slice(i));
    if (id) { out.push({ t: 'id', v: id[0] }); i += id[0].length; continue; }
    const op = ['<=', '>=', '==', '!=', '&&', '||'].find((o) => src.startsWith(o, i)) || ('+-*/%^()<>!?:,='.includes(c) ? c : null);
    if (!op) throw new Error(`bad character '${c}' in formula: ${src}`);
    out.push({ t: 'op', v: op }); i += op.length;
  }
  return out;
}
export function parse(src) {
  const tk = tokenize(String(src)); let p = 0;
  const peek = () => tk[p], eat = (v) => { const x = tk[p]; if (!x || (v && x.v !== v)) throw new Error(`expected '${v}' in: ${src}`); p++; return x; };
  const BIN = { '||': 1, '&&': 2, '==': 3, '!=': 3, '<': 4, '<=': 4, '>': 4, '>=': 4, '+': 5, '-': 5, '*': 6, '/': 6, '%': 6 };
  function ternary() { const c = binary(0); if (peek() && peek().v === '?') { eat('?'); const a = ternary(); eat(':'); const b = ternary(); return { k: '?', c, a, b }; } return c; }
  function binary(minP) {
    let l = unary();
    for (;;) { const o = peek(); if (!o || o.t !== 'op' || !(o.v in BIN) || BIN[o.v] < minP) break; p++; const r = binary(BIN[o.v] + 1); l = { k: 'bin', o: o.v, l, r }; }
    return l;
  }
  function unary() { const o = peek(); if (o && o.t === 'op' && (o.v === '-' || o.v === '!' || o.v === '+')) { p++; return { k: 'un', o: o.v, x: unary() }; } return power(); }
  function power() { const b = atom(); if (peek() && peek().v === '^') { p++; return { k: 'bin', o: '^', l: b, r: unary() }; } return b; }
  function atom() {
    const x = tk[p++]; if (!x) throw new Error(`formula ended early: ${src}`);
    if (x.t === 'num') return { k: 'num', v: x.v };
    if (x.t === 'op' && x.v === '(') { const e = ternary(); eat(')'); return e; }
    if (x.t === 'id') {
      if (peek() && peek().v === '(') { eat('('); const args = []; if (peek().v !== ')') { args.push(ternary()); while (peek().v === ',') { eat(','); args.push(ternary()); } } eat(')'); return { k: 'call', f: x.v, args }; }
      return { k: 'id', v: x.v };
    }
    throw new Error(`unexpected '${x.v}' in: ${src}`);
  }
  const e = ternary(); if (p !== tk.length) throw new Error(`junk after formula: ${src}`); return e;
}
// emit JS; res(name) -> JS text for that name (throws if unknown). locals: names bound by sum().
export function emit(ast, res, locals = new Set()) {
  const E = (a) => emit(a, res, locals);
  switch (ast.k) {
    case 'num': return '(' + (Number.isFinite(ast.v) ? String(ast.v) : 'NaN') + ')';
    case 'id': if (locals.has(ast.v)) return ast.v; if (ast.v === 'pi') return '(Math.PI)'; return res(ast.v);
    case 'un': return ast.o === '!' ? `((${E(ast.x)})?0:1)` : `(${ast.o}${E(ast.x)})`;
    case '?': return `((${E(ast.c)})?(${E(ast.a)}):(${E(ast.b)}))`;
    case 'bin': {
      const l = E(ast.l), r = E(ast.r);
      if (ast.o === '^') return `Math.pow(${l},${r})`;
      if (['<', '<=', '>', '>='].includes(ast.o)) return `((${l})${ast.o}(${r})?1:0)`;
      if (ast.o === '==') return `((${l})===(${r})?1:0)`; if (ast.o === '!=') return `((${l})!==(${r})?1:0)`;
      if (ast.o === '&&') return `((${l})&&(${r})?1:0)`; if (ast.o === '||') return `((${l})||(${r})?1:0)`;
      return `(${l}${ast.o}${r})`;
    }
    case 'call': {
      if (ast.f === 'rand') return 'RNG()';
      if (ast.f === 'sum') { const v = ast.args[0].v, L2 = new Set(locals); L2.add(v); const body = emit(ast.args[3], res, L2);
        return `((()=>{let _s=0;for(let ${v}=${E(ast.args[1])};${v}<=${E(ast.args[2])};${v}++)_s+=${body};return _s;})())`; }
      if (FN1[ast.f]) return `${FN1[ast.f]}(${E(ast.args[0])})`;
      if (FNN[ast.f]) return `${FNN[ast.f]}(${ast.args.map(E).join(',')})`;
      throw new Error(`unknown function ${ast.f}`);
    }
  }
  throw new Error('bad ast');
}
export function names(ast, out = new Set(), locals = new Set()) {
  if (ast.k === 'id' && !locals.has(ast.v) && ast.v !== 'pi') out.add(ast.v);
  if (ast.k === 'call' && ast.f === 'sum') { const L2 = new Set(locals); L2.add(ast.args[0].v); names(ast.args[1], out, locals); names(ast.args[2], out, locals); names(ast.args[3], out, L2); return out; }
  for (const k of ['l', 'r', 'x', 'c', 'a', 'b']) if (ast[k]) names(ast[k], out, locals);
  if (ast.args) for (const a of ast.args) names(a, out, locals);
  return out;
}
// statements "x = expr"
export function parseStmt(s) { const m = /^\s*([A-Za-z_][A-Za-z_0-9]*)\s*=(?!=)\s*(.*)$/.exec(s); if (!m) throw new Error(`not a statement: ${s}`); return { lhs: m[1], ast: parse(m[2]) }; }

// one seeded stream (mulberry32), shared by build and run
export function makeRng(seed) { let a = (seed >>> 0) || 1; return function () { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return (((t ^ (t >>> 14)) >>> 0) + 0.5) / 4294967296; }; }
// evaluate an expression NOW (build time) against a plain lookup
const EVC = new Map();   // compiled once per formula string
export function evalExpr(src, lookup, RNG) {
  const key = String(src); let f = EVC.get(key);
  if (!f) { const ast = typeof src === 'number' ? { k: 'num', v: src } : parse(src); f = new Function('L', 'RNG', 'return ' + emit(ast, (n) => `L(${JSON.stringify(n)})`)); EVC.set(key, f); }
  return f(lookup, RNG);
}
// compile an expression to a function of named args (fast); res maps names -> arg list positions
export function compileFn(src, argNames, extra = {}) {
  const ast = parse(src);
  const js = emit(ast, (n) => { if (argNames.includes(n)) return n; if (n in extra) return '(' + extra[n] + ')'; throw new Error(`unknown name '${n}' in: ${src}`); });
  return new Function(...argNames, 'RNG', 'return ' + js);
}

// ---------------------------------------------------------------- 2. LOADING ----------------------------------------------------------------
export function load(organism, opt = {}) {
  const dir = opt.entries || path.join(HERE, 'entries');
  const A = JSON.parse(fs.readFileSync(path.join(dir, 'systems', organism + '.json'), 'utf8'));
  const fams = {}; for (const fd of new Set([path.join(HERE, 'entries', 'families'), path.join(dir, 'families')])) if (fs.existsSync(fd)) for (const f of fs.readdirSync(fd)) if (f.endsWith('.json')) { const F = JSON.parse(fs.readFileSync(path.join(fd, f), 'utf8')); if (fams[F.family]) throw new Error(`family ${F.family} defined twice`); fams[F.family] = F; }
  return { A, fams };
}
// constants: numbers with source tags; overrides via opt.set (a run's ONE change is written here, logged in the run output)
function constTable(A, set = {}) {
  const K = {};
  for (const [k, c] of Object.entries(A.constants)) { if (typeof c.v !== 'number') throw new Error(`constant ${k} has no number`); if (!A.sources[c.src]) throw new Error(`constant ${k}: unknown source '${c.src}'`); K[k] = c.v; }
  for (const [k, v] of Object.entries(set)) { if (!(k in K)) throw new Error(`override of unknown constant ${k}`); K[k] = v; }
  return K;
}

// ---------------------------------------------------------------- 3. BUILD ----------------------------------------------------------------
export function build(organism, opt = {}) {
  const { A, fams } = load(organism, opt);
  const K = constTable(A, opt.set || {});
  const RNG = makeRng(opt.seed ?? A.run?.seed ?? 1);
  const kev = (src, extra = {}) => evalExpr(src, (n) => { if (n in extra) return extra[n]; if (n in K) return K[n]; throw new Error(`unknown name '${n}' in '${src}'`); }, RNG);
  const segs = kev(A.grid.segs), sides = A.grid.sides ?? 2;
  // ---- cells: population-major (each population one contiguous block), inside: segment, side, count
  const popNames = Object.keys(A.populations), pops = [];
  const cellPop = [], cellSeg = [], cellSide = [], cellN = [], cellSub = [];
  for (const pn of popNames) {
    const P = A.populations[pn], o = cellPop.length, subs = P.subtypes ? Object.keys(P.subtypes) : null;
    const add = (sg, sd) => { const n = cellPop.length - o; cellPop.push(pops.length); cellSeg.push(sg); cellSide.push(sd); cellN.push(n); cellSub.push(0); };
    if (P.per_seg_side != null) { for (let sg = 0; sg < segs; sg++) for (let sd = 0; sd < sides; sd++) { const cnt = kev(P.per_seg_side, { seg: sg, side: sd }); for (let c = 0; c < cnt; c++) add(sg, sd); } }
    else { const cnt = kev(P.single); for (let c = 0; c < cnt; c++) add(P.at?.seg ?? 0, P.at?.side ?? 0); }
    const N = cellPop.length - o;
    if (subs) for (let c = 0; c < N; c++) { const i = o + c, at = { seg: cellSeg[i], side: cellSide[i], n: c }; const hit = subs.findIndex((s) => kev(P.subtypes[s], at)); if (hit < 0) throw new Error(`${pn} cell ${c} has no subtype`); cellSub[i] = hit; }
    pops.push({ name: pn, P, o, N, subs: subs || [], part: P.part || 'main' });
  }
  const NC = cellPop.length;
  const attrs = { seg: Int32Array.from(cellSeg), side: Int32Array.from(cellSide), n: Int32Array.from(cellN), sub: Int32Array.from(cellSub), pop: Int32Array.from(cellPop) };
  const cellAttr = (i) => ({ seg: attrs.seg[i], side: attrs.side[i], n: attrs.n[i], sub: attrs.sub[i], cid: i });
  // index (pop, seg, side) -> cell ids
  const idx = new Map(); for (let i = 0; i < NC; i++) { const k = attrs.pop[i] + ':' + attrs.seg[i] + ':' + attrs.side[i]; let a = idx.get(k); if (!a) idx.set(k, a = []); a.push(i); }
  const popIdx = Object.fromEntries(pops.map((p, k) => [p.name, k]));
  const parseSel = (s) => { const [pn, sb] = s.split(':'); if (!(pn in popIdx)) throw new Error(`unknown population ${pn}`); const p = pops[popIdx[pn]]; const si = sb == null ? -1 : p.subs.indexOf(sb); if (sb != null && si < 0) throw new Error(`unknown subtype ${s}`); return { p: popIdx[pn], sub: si }; };

  // ---- cell families per population
  const S = {};                     // global state arrays by global name
  const gArr = (nm) => (S[nm] ??= new Float64Array(NC));
  for (const pop of pops) {
    pop.inst = [];
    for (const u of pop.P.families) {
      const F = fams[u.use]; if (!F) throw new Error(`${pop.name}: unknown family ${u.use}`); if (F.kind !== 'cell') throw new Error(`${u.use} is not a cell family`);
      const suf = F.instanced ? '_' + (u.as || (() => { throw new Error(`${u.use} needs "as"`); })()) : '';
      const map = {}; for (const nm of [...(F.params || []), ...Object.keys(F.derived || {}), ...Object.keys(F.state || {}), ...Object.keys(F.held || {}), ...(F.port_in || [])]) map[nm] = nm + suf;
      for (const pm of F.params || []) if (!(u.with && pm in u.with)) throw new Error(`${pop.name}/${u.use}: number '${pm}' not given`);
      pop.inst.push({ F, u, suf, map, as: u.as });
    }
    // shared names (non-instanced states/params/derived) for cross-family reads
    pop.shared = {}; for (const it of pop.inst) if (!it.suf) for (const [k, v] of Object.entries(it.map)) { if (pop.shared[k] && pop.shared[k] !== v) throw new Error(`${pop.name}: name clash ${k}`); pop.shared[k] = v; }
    // params + derived, per cell (literal if all equal)
    pop.par = {};
    for (const it of pop.inst) {
      for (const pm of it.F.params || []) { const vals = new Float64Array(pop.N); for (let c = 0; c < pop.N; c++) vals[c] = kev(it.u.with[pm], cellAttr(pop.o + c)); pop.par[it.map[pm]] = vals; }
    }
    for (const it of pop.inst) for (const [dn, ex] of Object.entries(it.F.derived || {})) {
      const vals = new Float64Array(pop.N);
      for (let c = 0; c < pop.N; c++) vals[c] = evalExpr(ex, (n) => { const g = it.map[n] || pop.shared[n]; if (g && pop.par[g]) return pop.par[g][c]; const a = cellAttr(pop.o + c); if (n in a) return a[n]; throw new Error(`${it.F.family}.${dn}: unknown ${n}`); }, RNG);
      pop.par[it.map[dn]] = vals;
    }
    // state init (family order; organism "init" overrides), may read params and earlier states
    for (const it of pop.inst) for (const [sn, ex0] of Object.entries(it.F.state || {})) {
      const g = it.map[sn], arr = gArr(g), ex = (pop.P.init && pop.P.init[g]) ?? ex0;
      for (let c = 0; c < pop.N; c++) { const i = pop.o + c; arr[i] = evalExpr(ex, (n) => { const gg = it.map[n] || pop.shared[n]; if (gg && pop.par[gg]) return pop.par[gg][c]; if (gg && S[gg]) return S[gg][i]; const a = cellAttr(i); if (n in a) return a[n]; if (n in K) return K[n]; throw new Error(`init ${g}: unknown ${n}`); }, RNG); }
    }
  }

  // ---- wiring (chemical links): CSR by sender, grouped in blocks of one rule
  const W = { rules: [] }; const linkPre = [], linkPost = [], linkRule = [], linkP = {}; const linkVals = [];
  const pending = Array.from({ length: NC }, () => []);  // per sender: [rule, post, {params}]
  const LR = A.links || [];
  LR.forEach((r, ri) => {
    const wf = fams[r.wiring || 'segment-wiring']; if (!wf || wf.kind !== 'wiring') throw new Error(`link ${r.id}: wiring family missing`);
    const law = fams[r.law]; if (!law || law.kind !== 'join') throw new Error(`link ${r.id}: join law ${r.law} missing`);
    const from = parseSel(r.from), d0 = kev(r.dseg[0]), d1 = kev(r.dseg[1]);
    const toPort = r.to_port || null; const targets = toPort ? [['', {}]] : Object.entries(r.to);
    const rule = { id: r.id, law, r, toPort, channel: r.channel, n: 0, tuned: !!r.tuned };
    W.rules.push(rule);
    const KS = Object.fromEntries(Object.entries(K).map(([k, v]) => [k, '(' + v + ')']));
    const PA = ['pre.seg', 'pre.side', 'pre.n', 'pre.sub', 'pre.cid', 'post.seg', 'post.side', 'post.n', 'post.sub', 'post.cid'], PJ = PA.map((x) => x.replace('.', '_'));
    const fcache = new Map();
    const pv = (tspec, key, pre, post) => { const ex = tspec[key] ?? r[key]; if (ex == null) return undefined; let f = fcache.get(ex);
      if (!f) { const ast = parse(ex); f = new Function(...PJ, 'RNG', 'return ' + emit(ast, (n) => { const k = PA.indexOf(n); if (k >= 0) return PJ[k]; if (n in KS) return KS[n]; throw new Error(`link ${r.id}: unknown ${n} in ${ex}`); })); fcache.set(ex, f); }
      return f(pre.seg, pre.side, pre.n, pre.sub, pre.cid, post ? post.seg : 0, post ? post.side : 0, post ? post.n : 0, post ? post.sub : 0, post ? post.cid : 0, RNG); };
    const pp = pops[from.p];
    for (let c = 0; c < pp.N; c++) {
      const i = pp.o + c; if (from.sub >= 0 && attrs.sub[i] !== from.sub) continue; const pre = cellAttr(i);
      if (toPort) { const params = {}; for (const pm of law.params) params[pm] = pv({}, pm, pre, null); pending[i].push([ri, -1, params]); rule.n++; continue; }
      for (let d = d0; d <= d1; d++) { const kk = pre.seg + d; if (kk < 0 || kk >= segs) continue;
        for (const [tk, tspec] of targets) { const to = parseSel(tk), sds = r.side === 'same' ? [pre.side] : r.side === 'other' ? [1 - pre.side] : [0, 1];
          for (const sd of sds) for (const j of idx.get(to.p + ':' + kk + ':' + sd) || []) {
            if (j === i && !r.self) continue; if (to.sub >= 0 && attrs.sub[j] !== to.sub) continue; if (r.unique && d === 0 && j <= i) continue;
            const post = cellAttr(j), odds = pv(tspec, 'odds', pre, post) ?? 1;
            if (!(RNG() < odds)) continue;   // the wiring law: a link exists with these odds (family segment-wiring)
            const params = { w: pv(tspec, 'w', pre, post) ?? 1, delay_ms: pv(tspec, 'delay_ms', pre, post) ?? 0 };
            for (const pm of law.params) { const v = pv(tspec, pm, pre, post); if (v === undefined) throw new Error(`link ${r.id} -> ${tk}: join number '${pm}' not given`); params[pm] = v; }
            pending[i].push([ri, j, params]); rule.n++; } } } }
  });
  const NL = pending.reduce((s, a) => s + a.length, 0);
  const L = { NL, post: new Int32Array(NL), w: new Float64Array(NL), flux: new Float64Array(NL), dly: new Int32Array(NL), rule: new Int16Array(NL), pre: new Int32Array(NL), par: {}, siteBase: new Int32Array(NL + 1), blocks: [] };
  const dt = kev(opt.dt ?? A.run.dt_s);
  for (const r of W.rules) for (const pm of r.law.params) L.par[pm] ??= new Float64Array(NL);
  { let li = 0, sb = 0; L.blockStart = new Int32Array(NC + 1); const blk = [];
    for (let i = 0; i < NC; i++) { L.blockStart[i] = blk.length / 3; const lst = pending[i].sort((a, b) => a[0] - b[0]); let cur = -1;
      for (const [ri, j, prm] of lst) { if (ri !== cur) { if (cur >= 0) blk.push(li); blk.push(ri, li); cur = ri; }
        L.post[li] = j; L.pre[li] = i; L.rule[li] = ri; L.w[li] = prm.w ?? 1; L.dly[li] = Math.round((prm.delay_ms || 0) * 1e-3 / dt);
        for (const pm of W.rules[ri].law.params) L.par[pm][li] = prm[pm];
        L.siteBase[li] = sb; sb += W.rules[ri].law.sites ? prm[W.rules[ri].law.sites] : 1; li++; }
      if (cur >= 0) blk.push(li); pending[i] = null; }
    L.blockStart[NC] = blk.length / 3; L.blocks = Int32Array.from(blk); L.siteBase[NL] = sb; L.NS = sb; }
  // join-law states
  L.ls = {}; L.ss = {};
  for (const r of W.rules) { for (const [k, v] of Object.entries(r.law.link_state || {})) L.ls[k] ??= new Float64Array(NL).fill(+v); for (const [k, v] of Object.entries(r.law.site_state || {})) L.ss[k] ??= new Float64Array(L.NS).fill(+v); }

  // ---- gaps
  const G = { a: [], b: [], w: [], rule: [], p: [] };
  (A.gaps || []).forEach((r, ri) => {
    const from = parseSel(r.from), to = parseSel(r.to), d0 = kev(r.dseg[0]), d1 = kev(r.dseg[1]), pp = pops[from.p];
    for (let c = 0; c < pp.N; c++) { const i = pp.o + c; if (from.sub >= 0 && attrs.sub[i] !== from.sub) continue; const pre = cellAttr(i);
      for (let d = d0; d <= d1; d++) { const kk = pre.seg + d; if (kk < 0 || kk >= segs) continue; const sds = r.side === 'same' ? [pre.side] : r.side === 'other' ? [1 - pre.side] : [0, 1];
        for (const sd of sds) for (const j of idx.get(to.p + ':' + kk + ':' + sd) || []) { if (j === i) continue; if (to.sub >= 0 && attrs.sub[j] !== to.sub) continue; if (r.unique && d === 0 && j <= i) continue;
          const odds = kev(r.odds); if (!(RNG() < odds)) continue; G.a.push(i); G.b.push(j); G.w.push(kev(r.w)); G.rule.push(ri); G.p.push((fams[r.law].params || []).map((pm) => { if (!r.with || !(pm in r.with)) throw new Error(`gap ${r.id}: number '${pm}' not given`); return kev(r.with[pm]); })); } } }
  });
  const gapLaw = (A.gaps && A.gaps.length) ? fams[A.gaps[0].law] : null;
  if (A.gaps) for (const r of A.gaps) if (r.law !== A.gaps[0].law) throw new Error('one gap law per organism (for now)');
  const GP = { gpar: G.p, a: Int32Array.from(G.a), b: Int32Array.from(G.b), w: Float64Array.from(G.w), flux: new Float64Array(G.a.length), tuned: Uint8Array.from(G.rule, (ri) => (A.gaps[ri].tuned ? 1 : 0)), n: G.a.length,
    kind: G.rule.map((ri) => A.gaps[ri].id || ri) };

  return { A, fams, K, kev, RNG, segs, sides, pops, NC, attrs, S, L, W, GP, gapLaw, dt, popIdx, cellAttr };
}

// ---------------------------------------------------------------- 4. COMPILE ----------------------------------------------------------------
function compilePop(M, pop) {
  const { NC } = M; const lines = [], pre = [], post = [], heldFlags = [];
  const ctx = { S: M.S, P: pop.par, A: M.attrs, PORT: {}, HELD: {}, IGAP: M.IGAP, RING: M.RING, NC, R: M.R, PAYF: M.PAYF, EA: null };
  const locals = new Set(); const tmpDecl = new Set();
  // resolve a name inside one family instance
  const resolver = (it, extra = {}) => (n) => {
    if (n in extra) return extra[n];
    if (n === 'dt') return (it.F.time_unit === 's') ? 'dt_s' : 'dt_ms';
    if (n === 't') return 't';
    const g = it.map[n] || pop.shared[n] || (n === 'I' ? 'I' : null);
    if (g === 'I') return 'I';
    if (g) { if (pop.par[g]) return allSame(pop.par[g]) ? `(${pop.par[g][0]})` : `P_${g}[c]`; if (stateNames.has(g)) return `v_${g}`; if (heldNames.has(g)) return `h_${g}`; if (portNames.has(g)) return `p_${g}[c]`; }
    if (n === 'seg' || n === 'side' || n === 'sub') return `A_${n}[i]`; if (n === 'n') return 'c'; if (n === 'cid') return 'i';
    throw new Error(`${pop.name}/${it.F.family}: unknown name '${n}'`);
  };
  // ENERGY (round 2): an energy formula may also read Iself (this term's own current) and the system's constants
  const eres = (it, self) => { const r = resolver(it, { Iself: self }); return (n) => { try { return r(n); } catch (e) { if (n in M.K) return `(${M.K[n]})`; throw e; } }; };
  const allSame = (a) => { for (let k = 1; k < a.length; k++) if (a[k] !== a[0]) return false; return true; };
  const stateNames = new Set(), heldNames = new Set(), portNames = new Set();
  for (const it of pop.inst) { for (const s of Object.keys(it.F.state || {})) stateNames.add(it.map[s]); for (const h of Object.keys(it.F.held || {})) heldNames.add(it.map[h]); for (const p of it.F.port_in || []) portNames.add(it.map[p]); }
  for (const g of Object.keys(pop.par)) if (!allSame(pop.par[g])) pre.push(`const P_${g} = C.P[${JSON.stringify(g)}];`);
  for (const g of stateNames) pre.push(`const S_${g} = C.S[${JSON.stringify(g)}];`);
  for (const g of heldNames) { pre.push(`const H_${g} = C.HELD[${JSON.stringify(g)}];`); ctx.HELD[g] = new Float64Array(pop.N); }
  for (const g of portNames) { pre.push(`const p_${g} = C.PORT[${JSON.stringify(g)}];`); ctx.PORT[g] = new Float64Array(pop.N); }
  for (const a of ['seg', 'side', 'sub']) pre.push(`const A_${a} = C.A.${a};`);
  pre.push('const IGAP = C.IGAP;'); pre.push('const PAYF = C.PAYF, EA = C.EA;');
  // inputs from links: channel rings
  const inputs = {}; for (const it of pop.inst) if (it.F.input) inputs[it.as] = it.map[it.F.input];
  for (const ch of Object.keys(inputs)) pre.push(`const RG_${ch} = C.RING[${JSON.stringify(ch)}];`);
  // held flags (every N steps)
  for (const it of pop.inst) for (const [hn, h] of Object.entries(it.F.held || {})) { const every = M.kev(it.u.with[h.every] ?? h.every); const unit = it.F.time_unit === 's' ? 1 : 1e-3; const steps = Math.max(1, Math.round(every * unit / M.dt)); heldFlags.push(`const hf_${it.map[hn]} = (step % ${steps}) === 0;`); }
  // the membrane (one per population) and its energy law
  const mem = pop.inst.filter((it) => it.F.spike); if (mem.length > 1) throw new Error(`${pop.name}: two membranes`);
  const memIt = mem[0] || null, ms = memIt ? memIt.F.energy.store : null;
  const gV = memIt ? memIt.map[ms.of] : null, CAP = memIt ? emit(parse(ms.cap), resolver(memIt)) : null;
  lines.push('for (let c = 0; c < N; c++) { const i = o + c;');
  for (const g of stateNames) lines.push(`let v_${g} = S_${g}[i];`);
  for (const [ch, g] of Object.entries(inputs)) lines.push(`{ const k = slot * NC + i; v_${g} += RG_${ch}[k]; RG_${ch}[k] = 0; }`);
  for (const it of pop.inst) for (const [hn, h] of Object.entries(it.F.held || {})) { const g = it.map[hn]; lines.push(`let h_${g}; if (hf_${g}) { h_${g} = ${emit(parse(h.expr), resolver(it))}; H_${g}[c] = h_${g}; } else h_${g} = H_${g}[c];`);
    if ((it.F.energy?.gate || []).includes(hn)) lines.push(`if (!PAY) h_${g} = 0;`); }   // an unpaid pump stops (no current, nothing moved)
  // currents: each term named, the reserve-paid ones switched off when the reserve is empty (PAY = 0). When PAY = 1 the sum is the same sum.
  const terms = [], eLines = [];
  for (const it of pop.inst) if (it.F.current) { const e = it.F.energy, nm = `c_${terms.length}`, js = emit(parse(it.F.current), resolver(it)), paid = e.payer === 'reserve';
    lines.push(`const ${nm} = ${paid ? `(PAY ? ${js} : 0)` : js};`);
    const k = terms.length; terms.push({ name: `${pop.name}/${it.F.family}${it.as ? ':' + it.as : ''}`, family: it.F.family, payer: e.payer, unitW: +e.unit_W, cur: nm });
    if (paid) eLines.push(`if (PAY) { ep_${k} += ${emit(parse(e.pay), eres(it, nm))}; eh_${k} += ${emit(parse(e.heat), eres(it, nm))}; }`);
    if (memIt) eLines.push(`ew_${k} += v_${gV} * ${nm};`); }
  const cur = terms.map((x) => x.cur); if (pop.P.gap_in !== false) cur.push('IGAP[i]');
  lines.push(`const I = ${cur.join(' + ') || '0'};`);
  const KI = terms.length;   // the intrinsic (membrane's own) term
  if (memIt) { const ein = memIt.F.energy.intrinsic;
    lines.push(`const c_in = (PAY ? ${emit(parse(ein.current), resolver(memIt))} : 0);`);
    eLines.push(`if (PAY) { ep_${KI} += ${emit(parse(ein.pay), eres(memIt, 'c_in'))}; eh_${KI} += ${emit(parse(ein.heat), eres(memIt, 'c_in'))}; }`, `ew_${KI} += v_${gV} * c_in;`);
    if (pop.P.gap_in !== false) eLines.push(`ewg += v_${gV} * IGAP[i];`);
    lines.push(...eLines, `const V0_ = v_${gV};`); }
  // derivatives from start-of-step values, then commit
  const commits = [];
  for (const it of pop.inst) { for (const [sn, ex] of Object.entries(it.F.ode || {})) { const g = it.map[sn];
      const js = emit(parse(ex), resolver(it));
      lines.push(it === memIt && sn === ms.of ? `const d_${g} = PAY ? ${js} : ((I)/(${CAP}));` : `const d_${g} = ${js};`);   // unpaid: the membrane's own term is gone, only (unpaid) currents move V
      commits.push(`v_${g} = v_${g} + ${it.F.time_unit === 's' ? 'dt_s' : 'dt_ms'} * d_${g};`); }
    for (const [sn, ex] of Object.entries(it.F.exact || {})) { const g = it.map[sn]; lines.push(`const x_${g} = ${emit(parse(ex), resolver(it))};`); commits.push(`v_${g} = x_${g};`); } }
  lines.push(...commits);
  if (memIt) lines.push(`enm += (v_${gV} - V0_) * (v_${gV} - V0_) * ${CAP};`);   // forward Euler's own 1/2 C dV^2 (x0.5 later)
  // spike: the membrane family's rule (its reset is booked: 1/2 C (Vreset^2 - Vpeak^2), paid like the membrane's own term), then every family's on_spike
  if (memIt) { const it = memIt; const stm = (list, it2) => list.map((s) => { const st = parseStmt(s); const tgt = it2.map[st.lhs] || pop.shared[st.lhs]; if (!tgt || !stateNames.has(tgt)) throw new Error(`${pop.name}: spike statement must set a state: ${s}`); return `v_${tgt} = ${emit(st.ast, resolver(it2))};`; }).join(' ');
    lines.push(`if (${emit(parse(it.F.spike.when), resolver(it))}) { const V1_ = v_${gV}; ${stm(it.F.spike.do, it)} ers += (v_${gV} * v_${gV} - V1_ * V1_) * ${CAP}; ${pop.inst.map((x) => stm(x.F.on_spike || [], x)).join(' ')} SPK[nspk++] = i; }`); }
  for (const g of stateNames) lines.push(`S_${g}[i] = v_${g};`);
  lines.push('}');
  const NT = KI + (memIt ? 1 : 0);
  const accN = []; for (let k = 0; k < NT; k++) accN.push(`ep_${k}`, `eh_${k}`, `ew_${k}`); accN.push('ewg', 'enm', 'ers');
  pop.EA = ctx.EA = new Float64Array(accN.length);
  pop.eterms = terms; if (memIt) pop.eterms.push({ name: `${pop.name}/intrinsic`, family: memIt.F.family, payer: memIt.F.energy.intrinsic.payer, unitW: +memIt.F.energy.intrinsic.unit_W });
  pop.mem = memIt ? { gV, unitJ: +ms.unit_J, workW: +ms.work_unit_W, C: (() => { const g = memIt.map[ms.cap]; return pop.par[g]; })() } : null;
  const src = `${pre.join('\n')}\nreturn function step(o, N, t, dt_ms, dt_s, step, slot, SPK, nspk) {\nconst PAY = PAYF[0];\nlet ${accN.map((n) => n + ' = 0').join(', ')};\n${heldFlags.join('\n')}\n${lines.join('\n')}\n${accN.map((n, k) => `EA[${k}] += ${n};`).join(' ')}\nreturn nspk; };`;
  pop.src = src; pop.ctxPort = ctx.PORT; pop.ctxHeld = ctx.HELD;
  return new Function('C', 'RNG', 'NC', src)(ctx, M.RNG, NC);
}
function compileRule(M, rule) {
  const law = rule.law, L = M.L, lines = [], tmps = new Set();
  const lsN = Object.keys(law.link_state || {}), ssN = Object.keys(law.site_state || {});
  const ri0 = M.W.rules.indexOf(rule);
  const constOf = (pm) => { const arr = L.par[pm]; let v = null, same = true; for (let li = 0; li < L.NL; li++) if (L.rule[li] === ri0) { if (v === null) v = arr[li]; else if (arr[li] !== v) { same = false; break; } } return same ? v : null; };
  const lit = {}; for (const pm of law.params) { const v = constOf(pm); if (v !== null) lit[pm] = v; }
  const res = (n) => {
    if (n === 't') return 't'; if (n === 's') return 's'; if (n === 'q') return 'q';
    if (lsN.includes(n)) return `LS_${n}[li]`; if (ssN.includes(n)) return `SS_${n}[sb + s]`;
    if (law.params.includes(n)) return (n in lit) ? `(${lit[n]})` : `LP_${n}[li]`;
    if (n === 'w') return 'LW[li]';
    if (tmps.has(n)) return n;
    throw new Error(`join ${law.family}: unknown name '${n}'`);
  };
  const stmt = (s) => { const st = parseStmt(s); const rhs = emit(st.ast, res); if (lsN.includes(st.lhs)) return `LS_${st.lhs}[li] = ${rhs};`; if (ssN.includes(st.lhs)) return `SS_${st.lhs}[sb + s] = ${rhs};`; if (st.lhs === 'q') return `q = ${rhs};`; tmps.add(st.lhs); return `${st.lhs} = ${rhs};`; };
  const body = law.on_pulse.map((x) => (typeof x === 'string' ? stmt(x) : `for (let s = 0; s < ns; s++) { ${x.sites.map(stmt).join(' ')} }`)).join('\n');
  const sitesN = law.sites ? (law.sites in lit ? `(${lit[law.sites]})` : `LP_${law.sites}[li]`) : '1';
  const pre = [`const LW = C.L.w, POST = C.L.post, DLY = C.L.dly, FLUX = C.L.flux, SB = C.L.siteBase;`];
  for (const n of lsN) pre.push(`const LS_${n} = C.L.ls[${JSON.stringify(n)}];`); for (const n of ssN) pre.push(`const SS_${n} = C.L.ss[${JSON.stringify(n)}];`);
  for (const pm of law.params) if (!(pm in lit)) pre.push(`const LP_${pm} = C.L.par[${JSON.stringify(pm)}];`);
  let deliver;
  const amtRes = (n) => { if (n === 'q') return 'q'; if (n === 'w') return 'LW[li]'; if (n in M.K) return `(${M.K[n]})`; throw new Error(`link ${rule.id} amount: unknown ${n}`); };
  const amount = emit(parse(rule.r.amount || 'q'), amtRes);
  if (rule.toPort) { pre.push(`const PORT = C.ports[${JSON.stringify(rule.toPort)}];`); deliver = `PORT.push(t, pre, ${amount});`; }
  else { pre.push(`const RG = C.RING[${JSON.stringify(rule.channel)}]; const NC = C.NC, R = C.R;`); deliver = `{ const d = DLY[li]; RG[((cur + (d > 1 ? d : 1)) % R) * NC + POST[li]] += ${amount}; }`; }
  const flux = rule.tuned && M.tuning ? `FLUX[li] += ${emit(parse(M.tuning.F.flux_on_release), (n) => { if (n === 'w') return 'LW[li]'; if (n === 'q') return 'q'; throw new Error('flux: ' + n); })};` : '';
  const src = `${pre.join('\n')}\nreturn function fire(a, b, t, cur, pre) { for (let li = a; li < b; li++) { const sb = SB[li], ns = ${sitesN}; let q = 0; ${[...tmps].length ? 'let ' + [...tmps].join(', ') + ';' : ''}\n${body}\nif (q > 0) { ${deliver} ${flux} } } };`;
  rule.src = src;
  return new Function('C', 'RNG', src)({ L: M.L, RING: M.RING, NC: M.NC, R: M.R, ports: M.ports }, M.RNG);
}

// ---------------------------------------------------------------- 5. BODY (generic planar chain in water) ----------------------------------------------------------------
function makeBody(M) {
  const A = M.A, fams = M.fams, B = A.body; if (!B) return null;
  const beam = fams[B.beam.use], water = fams[B.water.use], musc = fams[B.muscle.use];
  if (beam.kind !== 'body-beam' || water.kind !== 'body-water' || musc.kind !== 'body-muscle') throw new Error('body family kinds');
  const par = {}; for (const [F, u] of [[beam, B.beam], [water, B.water], [musc, B.muscle]]) for (const pm of F.params) { if (!(pm in u.with)) throw new Error(`body ${F.family}: number '${pm}' not given`); par[pm] = M.kev(u.with[pm]); }
  const look = (extra) => (n) => { if (n in extra) return extra[n]; if (n in par) return par[n]; throw new Error(`body: unknown ${n}`); };
  for (const F of [beam, water, musc]) for (const [k, ex] of Object.entries(F.derived || {})) par[k] = evalExpr(ex, look({}), M.RNG);
  const N = par.N; const ds = par.ds; const per = {};
  for (const F of [beam, water, musc]) for (const [k, ex] of Object.entries(F.per_link || {})) { per[k] = new Float64Array(N); for (let i = 0; i < N; i++) per[k][i] = evalExpr(ex, look({ i, ...Object.fromEntries(Object.keys(per).map((kk) => [kk, per[kk][i]])) }), M.RNG); }
  for (const need of ['mass', 'madd', 'kb', 'damp']) if (!per[need]) throw new Error(`body: per-link '${need}' missing`);
  const linkNames = Object.keys(per);
  const mkLinkFn = (src, args) => { const extra = {}; for (const k of linkNames) extra[k] = `PL.${k}[i]`; for (const k of Object.keys(par)) extra[k] = String(par[k]); return compileFn(src, ['i', 'PL', ...args], extra); };
  const Fn = mkLinkFn(water.Fn, ['vn', 'vt']), Ft = mkLinkFn(water.Ft, ['vn', 'vt']);
  const actFn = mkLinkFn(musc.exact.act, ['act', 'cmd', 'dt']), tauFn = mkLinkFn(musc.torque, ['actL', 'actR']);
  const stopRad = per.stop_rad ? per.stop_rad : null, stopK = per.stop_k ? per.stop_k : null;
  const nodes = []; for (let i = 0; i <= N; i++) nodes.push({ x: -i * ds, y: 0, vx: 0, vy: 0 });
  const nodeMass = new Float64Array(N + 1), nodeAdd = new Float64Array(N + 1);
  for (let i = 0; i <= N; i++) { nodeMass[i] = ((i > 0 ? per.mass[i - 1] : 0) + (i < N ? per.mass[i] : 0)) / 2; nodeAdd[i] = ((i > 0 ? per.madd[i - 1] : 0) + (i < N ? per.madd[i] : 0)) / 2; }
  const D = N + 2, q = new Float64Array(D), qd = new Float64Array(D), alpha = new Float64Array(N), ad = new Float64Array(N);
  const Mm = new Float64Array(D * D), Lc = new Float64Array(D * D), Jx = new Float64Array((N + 1) * D), Jy = new Float64Array((N + 1) * D);
  const actL = new Float64Array(N), actR = new Float64Array(N), cmdL = new Float64Array(N), cmdR = new Float64Array(N);
  const bk = { muscle_in: 0, muscle_neg_heat: 0, water: 0, damp: 0, num_inertia: 0, num_spring: 0, num_geom: 0, KE: 0, PE: 0, KEfrozen: 0, stopHits: 0, maxJoint: 0,
    // round 2: the body's ledger (every flow from its own formula) and its stores read from STATE (node velocities, joint angles)
    stop_switch: 0, spring_transfer: 0, water_pos: 0, water_moved: 0, KE_ledger: 0, PE_ledger: 0, moved: 0, step_muscle_pos: 0, paid: 1, clock: 0, acc: {} };
  // one account per body flow: pay (from the reserve, or 'from nowhere' for the step's numerics), heat, work into a store (KE or PE)
  const book = (n, pay, heat, work, store) => { const a = bk.acc[n] ??= { pay: 0, heat: 0, work: 0, moved: 0, store }; a.pay += pay; a.heat += heat; a.work += work; a.moved += Math.abs(pay) + Math.abs(heat) + Math.abs(work); if (store === 'KE') bk.KE_ledger += work; else bk.PE_ledger += work; };
  // kinetic store from the nodes' own velocities: 1/2 m v^2 + 1/2 madd (v across the link)^2 (added mass moves only across)
  const KEnodes = () => { let e = 0; for (let k = 0; k <= N; k++) { const li = Math.min(k, N - 1), nx = -Math.sin(alpha[li]), ny = Math.cos(alpha[li]), v = nodes[k], vn = v.vx * nx + v.vy * ny; e += 0.5 * nodeMass[k] * (v.vx * v.vx + v.vy * v.vy) + 0.5 * nodeAdd[k] * vn * vn; } return e; };
  const PEstop = (j, th) => (stopRad && Math.abs(th) > stopRad[j]) ? 0.5 * stopK[j] * (Math.abs(th) - stopRad[j]) ** 2 : 0;
  function place() { let a = q[2], av = qd[2]; nodes[0].x = q[0]; nodes[0].y = q[1]; nodes[0].vx = qd[0]; nodes[0].vy = qd[1];
    for (let i = 0; i < N; i++) { if (i > 0) { a += q[2 + i]; av += qd[2 + i]; } alpha[i] = a; ad[i] = av; const c = Math.cos(a), s = Math.sin(a), p = nodes[i], n = nodes[i + 1];
      n.x = p.x - ds * c; n.y = p.y - ds * s; n.vx = p.vx + ds * s * av; n.vy = p.vy - ds * c * av; } }
  const PE = () => { let e = 0; for (let j = 1; j < N; j++) { const th = q[2 + j]; e += 0.5 * per.kb[j] * th * th; if (stopRad && Math.abs(th) > stopRad[j]) e += 0.5 * stopK[j] * (Math.abs(th) - stopRad[j]) ** 2; } return e; };
  place();
  const fx = new Float64Array(N + 1), fy = new Float64Array(N + 1), cx = new Float64Array(N + 1), cy = new Float64Array(N + 1), rhs = new Float64Array(D), Qw = new Float64Array(D), Qc = new Float64Array(D), y = new Float64Array(D), qd0 = new Float64Array(D), tm = new Float64Array(N);
  function step(dt) {
    place();
    for (let i = 0; i < N; i++) { actL[i] = actFn(i, per, actL[i], cmdL[i], dt, M.RNG); actR[i] = actFn(i, per, actR[i], cmdR[i], dt, M.RNG); }
    fx.fill(0); fy.fill(0);
    for (let i = 0; i < N; i++) { const a = nodes[i], b = nodes[i + 1], ux = Math.cos(alpha[i]), uy = Math.sin(alpha[i]), vx = (a.vx + b.vx) / 2, vy = (a.vy + b.vy) / 2;
      const vt = vx * ux + vy * uy, vnx = vx - vt * ux, vny = vy - vt * uy, vn = Math.hypot(vnx, vny);
      const fn = Fn(i, per, vn, vt, M.RNG), ft = Ft(i, per, vn, vt, M.RNG), gx = -fn * vnx - ft * vt * ux, gy = -fn * vny - ft * vt * uy;
      fx[i] += gx / 2; fy[i] += gy / 2; fx[i + 1] += gx / 2; fy[i + 1] += gy / 2; }
    const sx = new Float64Array(N), sy = new Float64Array(N); for (let i = 0; i < N; i++) { sx[i] = ds * Math.sin(alpha[i]); sy[i] = -ds * Math.cos(alpha[i]); }
    for (let k = 0; k <= N; k++) { Jx[k * D] = 1; Jy[k * D] = 0; Jx[k * D + 1] = 0; Jy[k * D + 1] = 1; let ax = 0, ay = 0;
      for (let j = k - 1; j >= 0; j--) { ax += sx[j]; ay += sy[j]; Jx[k * D + 2 + j] = ax; Jy[k * D + 2 + j] = ay; } for (let j = k; j < N; j++) { Jx[k * D + 2 + j] = 0; Jy[k * D + 2 + j] = 0; } }
    cx[0] = 0; cy[0] = 0; for (let k = 1; k <= N; k++) { const i = k - 1; cx[k] = cx[k - 1] + ds * Math.cos(alpha[i]) * ad[i] * ad[i]; cy[k] = cy[k - 1] + ds * Math.sin(alpha[i]) * ad[i] * ad[i]; }
    Mm.fill(0); Qw.fill(0); Qc.fill(0);
    for (let k = 0; k <= N; k++) { const li = Math.min(k, N - 1), nx = -Math.sin(alpha[li]), ny = Math.cos(alpha[li]), m = nodeMass[k], ma = nodeAdd[k];
      const mxx = m + ma * nx * nx, mxy = ma * nx * ny, myy = m + ma * ny * ny, gcx = mxx * cx[k] + mxy * cy[k], gcy = mxy * cx[k] + myy * cy[k];
      for (let a = 0; a < D; a++) { const ja = Jx[k * D + a], jb = Jy[k * D + a]; if (ja === 0 && jb === 0) continue; Qw[a] += ja * fx[k] + jb * fy[k]; Qc[a] += ja * gcx + jb * gcy;
        const ta = mxx * ja + mxy * jb, tb = mxy * ja + myy * jb; for (let b = 0; b < D; b++) { const xa = Jx[k * D + b], xb = Jy[k * D + b]; if (xa === 0 && xb === 0) continue; Mm[a * D + b] += ta * xa + tb * xb; } } }
    // kinetic store with THIS configuration's mass (the change since the last step's frozen value = the chain-geometry term)
    let ke = 0; for (let a = 0; a < D; a++) { let s = 0; for (let b = 0; b < D; b++) s += Mm[a * D + b] * qd[b]; rhs[a] = s; ke += 0.5 * qd[a] * s; }
    for (let a = 0; a < D; a++) rhs[a] += dt * (Qw[a] - Qc[a]);
    const pe0 = PE(); qd0.set(qd);
    const stopOn = new Int8Array(N);
    for (let j = 1; j < N; j++) { const a = 2 + j; tm[j] = M.PAYF[0] ? tauFn(j, per, actL[j], actR[j], M.RNG) : 0; rhs[a] += dt * (tm[j] - per.kb[j] * q[a]); Mm[a * D + a] += dt * per.damp[j] + dt * dt * per.kb[j];
      if (stopRad && Math.abs(q[a]) > stopRad[j]) { const ks = stopK[j]; stopOn[j] = 1; rhs[a] += -dt * ks * (q[a] - Math.sign(q[a]) * stopRad[j]); Mm[a * D + a] += dt * dt * ks; bk.stopHits++; }
      if (Math.abs(q[a]) > bk.maxJoint) bk.maxJoint = Math.abs(q[a]); }
    for (let i = 0; i < D; i++) for (let j = 0; j <= i; j++) { let s = Mm[i * D + j]; for (let k = 0; k < j; k++) s -= Lc[i * D + k] * Lc[j * D + k]; Lc[i * D + j] = i === j ? Math.sqrt(s) : s / Lc[j * D + j]; }
    for (let i = 0; i < D; i++) { let s = rhs[i]; for (let k = 0; k < i; k++) s -= Lc[i * D + k] * y[k]; y[i] = s / Lc[i * D + i]; }
    for (let i = D - 1; i >= 0; i--) { let s = y[i]; for (let k = i + 1; k < D; k++) s -= Lc[k * D + i] * qd[k]; qd[i] = s / Lc[i * D + i]; }
    const q0j = new Float64Array(N); for (let j = 1; j < N; j++) q0j[j] = q[2 + j];
    for (let a = 0; a < D; a++) q[a] += dt * qd[a];
    // ---- energy of this step, every term from its own formula (FORMAT.md 6). Round 2: nothing here is a remainder of the books; the stores
    // are read from STATE at the end and compared with the ledger (books()).
    let wm = 0, wmp = 0, wmn = 0; for (let j = 1; j < N; j++) { const w = dt * tm[j] * qd[2 + j]; if (w > 0) { bk.muscle_in += w; wmp += w; } else { bk.muscle_neg_heat -= w; wmn -= w; } wm += w; }
    let ww = 0, wc = 0; for (let a = 0; a < D; a++) { ww += dt * Qw[a] * qd[a]; wc -= dt * Qc[a] * qd[a]; } bk.water -= ww; if (ww > 0) bk.water_pos += ww; bk.water_moved += Math.abs(ww);
    let wd = 0; for (let j = 1; j < N; j++) wd += dt * per.damp[j] * qd[2 + j] ** 2; bk.damp += wd;
    // inertia: 1/2 (qd1-qd0)^T M (qd1-qd0), M = the matrix without the joint terms (rebuild those diagonal adds out)
    let ni = 0; for (let a = 0; a < D; a++) { let s = 0; for (let b = 0; b < D; b++) s += Mm[a * D + b] * (qd[b] - qd0[b]); ni += 0.5 * (qd[a] - qd0[a]) * s; }
    for (let j = 1; j < N; j++) { const a = 2 + j, dq = qd[a] - qd0[a]; ni -= 0.5 * dq * dq * (dt * per.damp[j] + dt * dt * per.kb[j] + (stopOn[j] ? dt * dt * stopK[j] : 0)); }
    bk.num_inertia += ni;
    // springs: work of the implicit spring (+stop) forces (store -> motion), the implicit step's own loss 1/2 k (dt qd)^2, and the stop switched inside a step
    let wsp = 0, ns = 0, sw = 0; for (let j = 1; j < N; j++) { const a = 2 + j, d1 = dt * qd[a]; wsp += -per.kb[j] * q[a] * d1; ns += 0.5 * per.kb[j] * d1 * d1;
      if (stopOn[j]) { const s0 = Math.sign(q0j[j]) * stopRad[j]; wsp += -stopK[j] * (q[a] - s0) * d1; ns += 0.5 * stopK[j] * d1 * d1; }
      if (stopRad) { const u0 = stopOn[j] ? 0.5 * stopK[j] * (q0j[j] - Math.sign(q0j[j]) * stopRad[j]) ** 2 : 0, u1 = stopOn[j] ? 0.5 * stopK[j] * (q[a] - Math.sign(q0j[j]) * stopRad[j]) ** 2 : 0;
        sw += (PEstop(j, q[a]) - PEstop(j, q0j[j])) - (u1 - u0); } }   // nonzero only when the stop came on or went off inside the step
    bk.num_spring += ns; bk.stop_switch += sw; bk.spring_transfer += wsp;
    const pe1 = PE(); bk.num_spring_old = (bk.num_spring_old || 0) + (-wsp - (pe1 - pe0)); bk.PE = pe1;
    let kf = 0; for (let a = 0; a < D; a++) { let s = 0; for (let b = 0; b < D; b++) s += Mm[a * D + b] * qd[b]; kf += 0.5 * qd[a] * s; }
    for (let j = 1; j < N; j++) { const a = 2 + j; kf -= 0.5 * qd[a] * qd[a] * (dt * per.damp[j] + dt * dt * per.kb[j] + (stopOn[j] ? dt * dt * stopK[j] : 0)); }
    bk.KEfrozen = kf;
    place();
    const ken = KEnodes(), G = ken - kf;   // the chain's mass matrix moved during the step (numerical chain geometry, with the coriolis work)
    bk.num_geom += G + wc; bk.KE = ken;
    book('muscle', wmp, wmn, wm, 'KE'); book('water', 0, -ww, ww, 'KE'); book('damping', 0, wd, -wd, 'KE');
    book('spring: kinetic side', 0, 0, wsp, 'KE'); book('spring: elastic side', 0, 0, -wsp, 'PE');
    book('num/inertia', 0, ni, -ni, 'KE'); book('num/spring-step', 0, ns, -ns, 'PE'); book('num/chain-geometry', G + wc, 0, G + wc, 'KE'); book('num/bend-stop-switch', sw, 0, sw, 'PE');
    bk.moved += Math.abs(wm) + Math.abs(ww) + Math.abs(wc) + Math.abs(wsp) + wd + Math.abs(ni) + ns + Math.abs(G) + Math.abs(sw);
    bk.step_muscle_pos = wmp; bk.clock += dt; bk.paid = M.PAYF[0];
    place();
  }
  return { N, ds, q, qd, nodes, cmdL, cmdR, actL, actR, step, bk, par, per, angle: (j) => q[2 + j] };
}

// ---------------------------------------------------------------- 6. RUN ----------------------------------------------------------------
export function run(organism, opt = {}) {
  const t0 = Date.now();
  const M = build(organism, opt), { A, K, kev, NC, pops, L, GP, dt } = M; M.buildWall = (Date.now() - t0) / 1000;
  M.PAYF = new Int8Array([1]);   // round 2: 1 while the reserve can pay, 0 once it is empty (every reserve-paid term stops)
  energyLaw(M);                  // round 2: an unpaid driving term is refused here
  const T = opt.T ?? kev(A.run.T_s), steps = Math.round(T / dt);
  // channels and their rings (delays in steps)
  let maxD = 1; for (let li = 0; li < L.NL; li++) if (L.dly[li] > maxD) maxD = L.dly[li];
  M.R = maxD + 2; M.RING = {}; for (const r of M.W.rules) if (!r.toPort) M.RING[r.channel] ??= new Float64Array(M.R * NC);
  for (const p of pops) for (const it of p.inst) if (it.F.input) M.RING[it.as] ??= new Float64Array(M.R * NC);
  M.IGAP = new Float64Array(NC);
  // ports
  M.ports = {}; const body = makeBody(M); M.body = body;
  for (const pt of A.ports || []) {
    if (pt.kind === 'event-window') { const F = M.fams[pt.law]; if (!F || F.kind !== 'port') throw new Error(`port ${pt.name}: law`); const win = kev(pt.window_s), scale = kev(pt.scale), cap = kev(pt.cap);
      const keyJ = compileFn(pt.key.joint, ['seg', 'side'], Object.fromEntries(Object.entries(K).map(([k, v]) => [k, String(v)]))), ev = []; let head = 0;
      const val = compileFn(F.value, ['total', 'scale', 'cap']);
      M.ports[pt.name] = { pt, ev, push: (t, pre, x) => { const j = keyJ(M.attrs.seg[pre], M.attrs.side[pre]), s = M.attrs.side[pre]; ev.push(t, j, s, x); opt.probe?.portEvent?.(pt.name, t, j, s, x); },
        fill(t) { const cL = body.cmdL, cR = body.cmdR; cL.fill(0); cR.fill(0); while (head < ev.length && t - ev[head] > win) head += 4; if (head > 40000) { ev.splice(0, head); head = 0; }
          const totL = new Float64Array(body.N), totR = new Float64Array(body.N); for (let k = head; k < ev.length; k += 4) (ev[k + 2] === 0 ? totL : totR)[ev[k + 1]] += ev[k + 3];
          for (let j = 0; j < body.N; j++) { cL[j] = totL[j] ? val(totL[j], scale, cap) : 0; cR[j] = totR[j] ? val(totR[j], scale, cap) : 0; } } }; }
  }
  if (A.tuning) { const F = M.fams[A.tuning.use]; if (!F || F.kind !== 'tuning') throw new Error('tuning family'); M.tuning = { F, every: kev(A.tuning.with[F.every] ?? F.every) * (F.time_unit === 'ms' ? 1e-3 : 1), k: kev(A.tuning.with.k) }; }
  const popFns = pops.map((p) => compilePop(M, p));
  const ruleFns = M.W.rules.map((r) => compileRule(M, r));
  // body-read ports into populations
  const reads = (A.ports || []).filter((pt) => pt.kind === 'body-read').map((pt) => { const [pn, nm] = pt.to.split('.'); const p = pops[M.popIdx[pn]]; const it = p.inst.find((x) => (x.F.port_in || []).includes(nm)); if (!it) throw new Error(`port ${pt.name}: ${pt.to} has no input ${nm}`);
    const g = it.map[nm]; const jf = compileFn(pt.key.joint, ['seg', 'side'], Object.fromEntries(Object.entries(K).map(([k, v]) => [k, String(v)]))); const jt = Int32Array.from({ length: p.N }, (_, c) => jf(M.attrs.seg[p.o + c], M.attrs.side[p.o + c]));
    return { p, g, jt }; });
  // gap law compiled: current into a, heat
  let gapCur = null, gapHeat = null, gapFlux = null;
  if (M.gapLaw) { const gp = M.gapLaw.params || []; if (gp.length !== 1) throw new Error('gap law: one number (its conductance) per rule');   // R4: each gap carries its own rule's number
    GP.g1 = Float64Array.from(GP.gpar, (x) => x[0]);
    gapCur = compileFn(M.gapLaw.current_ab, ['Va', 'Vb', 'w', gp[0]]);
    gapHeat = compileFn(M.gapLaw.heat, ['Va', 'Vb', 'w', 'Iab', gp[0]]);
    if (M.tuning) gapFlux = compileFn(M.tuning.F.flux_gap, ['Iab', 'dt']); }
  // energy: spike costs per population
  const E = A.energy || { reserve: '0', flows: [] }, costPerPop = new Float64Array(pops.length), reserve0 = kev(E.reserve);
  for (const f of E.flows) { const F = M.fams[f.use]; if (!F || F.kind !== 'energy') throw new Error(`energy flow ${f.name}`);
    if (F.per === 'spike') { const J = evalExpr(F.J, (n) => { if (f.with && n in f.with) return kev(f.with[n]); throw new Error(`energy ${f.name}: ${n}`); }, M.RNG); for (let k = 0; k < pops.length; k++) if (f.pops.includes('*') || f.pops.includes(pops[k].name)) costPerPop[k] += J; } }
  const part = (nm) => (M.parts[nm] ??= { flows: {}, out: {}, in: {}, moved: 0 }); M.parts = {};
  const reservePart = E.part || 'main'; part(reservePart); if (body) part(A.body.part || 'body');
  const bk = { reserve: reserve0, spike_J: 0, spike_heat: 0, gap_J: 0, muscle_J: 0, heat: 0, worst: 0, worstPart: {}, rows: [], neg: false };
  const EB = M.EB = newBooks(M, reserve0);
  // outputs
  const spT = [], spC = [], bodyRec = [], frames = []; const SPK = new Int32Array(NC);
  const recBodyEvery = Math.max(1, Math.round(kev(A.run.record?.body_every_s ?? '0.5e-3') / dt)), framesEvery = kev(A.run.record?.frames_every_s ?? '2e-3');
  const framesSteps = Math.max(1, Math.round(framesEvery / dt));
  const tuneEvery = M.tuning ? Math.max(1, Math.round(M.tuning.every / dt)) : 0;
  const dtms = dt * 1e3; let blewUp = null; const V = M.S[opt.Vname || 'V'];
  for (let step = 0; step < steps; step++) {
    const t = step * dt, slot = step % M.R;
    opt.probe?.cordStep?.(t, step, dt);
    // gap currents from start-of-step voltages
    if (gapCur) { const IG = M.IGAP; IG.fill(0); let heat = 0; for (let g = 0; g < GP.n; g++) { const a = GP.a[g], b = GP.b[g], I = gapCur(V[a], V[b], GP.w[g], GP.g1[g], M.RNG); IG[a] += I; IG[b] -= I; heat += gapHeat(V[a], V[b], GP.w[g], I, GP.g1[g], M.RNG) * dt; if (gapFlux && GP.tuned[g]) GP.flux[g] += gapFlux(I, dt, M.RNG); } bk.gap_J += heat; }
    for (const rd of reads) { const a = rd.p.ctxPort[rd.g]; for (let c = 0; c < rd.p.N; c++) { const j = rd.jt[c]; a[c] = (j >= 1 && j < body.N) ? body.angle(j) : 0; } }
    let nspk = 0, spikeJ = 0;
    for (let k = 0; k < pops.length; k++) { const p = pops[k], before = nspk; nspk = popFns[k](p.o, p.N, t, dtms, dt, step, slot, SPK, nspk); spikeJ += (nspk - before) * costPerPop[k]; }
    bk.spike_J += spikeJ; EB.charge('spike-cost', spikeJ); cellFlows(M, EB, dt);
    for (let s = 0; s < nspk; s++) bk.spike_heat += costPerPop[M.attrs.pop[SPK[s]]];   // the heat side, counted on its own from the spike list
    if (opt.trace) for (const tr of opt.trace) tr.out.push(M.S[tr.state][tr.cell]);
    for (let s = 0; s < nspk; s++) { const i = SPK[s]; spT.push(Math.round(t * 1e6)); spC.push(i);
      for (let b = L.blockStart[i]; b < L.blockStart[i + 1]; b++) { const ri = L.blocks[3 * b]; ruleFns[ri](L.blocks[3 * b + 1], L.blocks[3 * b + 2], t, step, i); } }
    if (body) { for (const pn in M.ports) M.ports[pn].fill(t); if (opt.bodyInit && step === 0) opt.bodyInit(body); body.step(dt); EB.charge('muscle', body.bk.step_muscle_pos); }
    EB.debit(t);
    if (tuneEvery && step && step % tuneEvery === 0) tune(M);
    if (step % recBodyEvery === 0 && body) {
      let sum = 0; for (let j = 1; j < body.N; j++) sum += body.angle(j); bodyRec.push(sum, body.nodes[0].x * 1e3, body.nodes[0].y * 1e3);
      if (step % framesSteps === 0) for (const nd of body.nodes) frames.push(Math.round(nd.x * 1e6), Math.round(nd.y * 1e6));
      books(M, bk, reserve0, t);
      if (!Number.isFinite(body.nodes[0].x)) { blewUp = t; break; } }
  }
  if (!body) books(M, bk, reserve0, T);
  return { M, T, steps, dt, spT, spC, bodyRec, frames, bk, blewUp, wall_s: (Date.now() - t0) / 1000 };
}
function tune(M) {
  const L = M.L, F = M.tuning.F, k = M.tuning.k;   // share-relax family: per sender, tuned links move toward their share of the flux
  const upd = M._tuneFn ??= compileFn(F.update_w, ['w', 'flux', 'tot', 'cnt', 'k']);
  for (let i = 0; i < M.NC; i++) { let tot = 0, cnt = 0, a0 = -1, a1 = -1;
    for (let b = L.blockStart[i]; b < L.blockStart[i + 1]; b++) { const ri = L.blocks[3 * b]; if (!M.W.rules[ri].tuned) continue; for (let li = L.blocks[3 * b + 1]; li < L.blocks[3 * b + 2]; li++) { tot += L.flux[li]; cnt++; } }
    if (!cnt) continue;
    for (let b = L.blockStart[i]; b < L.blockStart[i + 1]; b++) { const ri = L.blocks[3 * b]; if (!M.W.rules[ri].tuned) continue;
      for (let li = L.blocks[3 * b + 1]; li < L.blocks[3 * b + 2]; li++) { if (tot > 0) L.w[li] = upd(L.w[li], L.flux[li], tot, cnt, k, M.RNG); L.flux[li] = 0; } } }
  const GP = M.GP; if (!GP.n) return;
  if (!M._gapGroups) { const m = new Map(); for (let g = 0; g < GP.n; g++) if (GP.tuned[g]) { const a = GP.a[g]; if (!m.has(a)) m.set(a, []); m.get(a).push(g); } M._gapGroups = [...m.values()].map((x) => Int32Array.from(x)); }
  for (const grp of M._gapGroups) { let tot = 0; for (const g of grp) tot += GP.flux[g]; if (tot > 0) for (const g of grp) GP.w[g] = upd(GP.w[g], GP.flux[g], tot, grp.length, k, M.RNG); for (const g of grp) GP.flux[g] = 0; }
}

export function energyLaw(M) {
  const no = (fam, what) => { throw new Error(`UNPAID: family '${fam}' ${what} but its entry names no payer (add an "energy" declaration). Refused at load.`); };
  const exprOk = (fam, x, nm) => { if (typeof x !== 'string') no(fam, `has no "${nm}" formula for its energy`); parse(x); };
  const seen = new Set();
  for (const p of M.pops) {
    const mem = p.inst.filter((it) => it.F.spike);
    for (const it of p.inst) { const F = it.F, e = F.energy;
      if (F.current) { if (!e || !['reserve', 'membranes'].includes(e.payer)) no(F.family, `drives a current ("${F.current}")`);
        if (!mem.length) throw new Error(`UNPAID: ${p.name} has currents but no membrane store to put them in`);
        if (e.payer === 'reserve') { exprOk(F.family, e.pay, 'pay'); exprOk(F.family, e.heat, 'heat'); if (!(+e.unit_W > 0)) no(F.family, 'has no unit_W for its energy'); } }
      if (F.spike) { const st = e?.store, ins = e?.intrinsic;
        if (!st || !st.of || !st.cap || !(+st.unit_J > 0) || !(+st.work_unit_W > 0)) no(F.family, 'is a membrane (it spikes) but declares no membrane store');
        if (!ins || ins.payer !== 'reserve') no(F.family, 'has its own (intrinsic) current');
        exprOk(F.family, ins.current, 'intrinsic current'); exprOk(F.family, ins.pay, 'pay'); exprOk(F.family, ins.heat, 'heat');
        // the store law must be the ODE's law: d(of)/dt == (intrinsic + I)/cap, checked at random points (an extra term in the ODE = a store raised by nothing)
        if (!seen.has(F.family)) { seen.add(F.family); const ode = F.ode?.[st.of]; if (!ode) throw new Error(`${F.family}: no ODE for its store state ${st.of}`);
          const R = makeRng(12345); for (let s = 0; s < 6; s++) { const vals = new Map(); const L = (n) => { if (!vals.has(n)) vals.set(n, 0.3 + 2 * R()); return vals.get(n); };
            const a = evalExpr(ode, L), b = evalExpr(`((${ins.current}) + I)/(${st.cap})`, L);
            if (!(Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b)))) throw new Error(`STORE LAW: ${F.family}'s ODE for ${st.of} is not (intrinsic + I)/${st.cap}: a term in it raises the ${st.name} store with no flow on the books. Refused at load.`); } } } } }
  if (M.gapLaw && (!M.gapLaw.energy || M.gapLaw.energy.payer !== 'membranes')) no(M.gapLaw.family, 'passes current between cells');
  if (!M.A.energy || M.A.energy.reserve == null) throw new Error(`UNPAID: system '${M.A.system}' has terms paid by the reserve but declares no reserve (energy.reserve). Refused at load.`);
  for (const f of M.A.energy?.flows || []) { const F = M.fams[f.use]; if (!F?.energy || F.energy.payer !== 'reserve') no(f.use, 'is an energy flow'); }
  const B = M.A.body; if (B) { const beam = M.fams[B.beam.use], water = M.fams[B.water.use], musc = M.fams[B.muscle.use];
    if (!musc.energy || musc.energy.payer !== 'reserve') no(musc.family, 'turns the body (muscle torque does work)');
    if (!water.energy || water.energy.forces !== 'dissipative') no(water.family, 'pushes on the body (water forces) and does not say they only take energy out');
    if (!beam.energy || !beam.energy.spring || !beam.energy.damping) no(beam.family, 'stores and loses energy (spring, damping)'); }
}
const BAR = 3e-6;
// the ledger: one account per flow; the reserve is a running number (double-double), debited ONLY at the pay line, switched off at zero
function newBooks(M, reserve0) {
  const acc = {}; const A = (n, payer) => (acc[n] ??= { payer, pay: 0, heat: 0, work: 0, moved: 0 });
  const E = { acc, R: reserve0, Rlo: 0, R0: reserve0, paid: { muscle_J: 0, spike_J: 0, cells_J: 0 }, debits: 0, overdraft: 0, ranOut: null,
    mem_ledger: 0, mem0: null, mem_moved: 0, euler: 0, body0: null, moved: 0, checks: {}, fails: new Set(), worst: 0, bill: 0, bills: {} };
  E.A = A;
  E.charge = (flow, J) => { E.bill += J; E.bills[flow] = (E.bills[flow] || 0) + J; };
  E.debit = (t) => {   // the ONLY place the reserve changes
    const x = -E.bill, s = E.R + x, bb = s - E.R, err = (E.R - (s - bb)) + (x - bb); E.R = s; E.Rlo += err;
    for (const [f, J] of Object.entries(E.bills)) { if (f === 'muscle') E.paid.muscle_J += J; else if (f === 'spike-cost') E.paid.spike_J += J; else E.paid.cells_J += J; }
    E.debits += E.bill; E.debits_abs = (E.debits_abs || 0) + Math.abs(E.bill); E.bill = 0; E.bills = {};
    if (E.R + E.Rlo < 0) { E.overdraft += -(E.R + E.Rlo); E.R = 0; E.Rlo = 0; }   // the last bill was bigger than what was left: shown, named, never hidden
    if (E.R + E.Rlo <= 0 && M.PAYF[0]) { M.PAYF[0] = 0; E.ranOut = t; } };
  return E;
}
function memStore(M) { let e = 0; for (const p of M.pops) if (p.mem) { const V = M.S[p.mem.gV], C = p.mem.C; let s = 0; for (let c = 0; c < p.N; c++) { const v = V[p.o + c]; s += 0.5 * C[c] * v * v; } e += s * p.mem.unitJ; } return e; }
// one cord step's flows out of the kernels' accumulators (each term's pay, heat, work from its own formula)
function cellFlows(M, E, dt) {
  for (const p of M.pops) { const EA = p.EA, NT = p.eterms.length;
    for (let k = 0; k < NT; k++) { const tm = p.eterms[k], a = A2(E, tm), u = tm.unitW * dt, w = (p.mem ? p.mem.workW : 1e-15) * dt;
      const pay = EA[3 * k] * u, heat = EA[3 * k + 1] * u, work = EA[3 * k + 2] * w;
      a.pay += pay; a.heat += heat; a.work += work; a.moved += Math.abs(pay) + Math.abs(heat) + Math.abs(work);
      if (tm.payer === 'reserve') E.charge(tm.name, pay); E.mem_ledger += work; E.mem_moved += Math.abs(work); }
    if (p.mem) { const K = 3 * NT, w = p.mem.workW * dt, gw = EA[K] * w, eul = 0.5 * EA[K + 1] * p.mem.unitJ, rst = 0.5 * EA[K + 2] * p.mem.unitJ;
      const g = E.A('gap (between membranes)', 'membranes'); g.work += gw; g.moved += Math.abs(gw);
      const r = E.A(`${p.name}/spike-reset`, 'reserve'); r.pay += rst; r.work += rst; r.moved += 2 * Math.abs(rst); E.charge(`${p.name}/spike-reset`, rst);
      E.euler += eul; E.mem_ledger += gw + eul + rst; E.mem_moved += Math.abs(gw) + Math.abs(eul) + Math.abs(rst); }
    EA.fill(0); }
}
function A2(E, tm) { return tm._acc ??= E.A(tm.name, tm.payer); }
function books(M, bk, reserve0, t) {
  const E = M.EB, b = M.body ? M.body.bk : null, ck = (name, val, info = {}) => { const pass = val <= BAR; E.checks[name] = { rel: val, pass, ...info }; if (!pass) E.fails.add(name); if (val > E.worst) E.worst = val; };
  // STORES FROM STATE
  const mem = memStore(M), KE = b ? b.KE : 0, PE = b ? b.PE : 0;
  if (E.mem0 === null) E.mem0 = mem - E.mem_ledger;   // the store as it was at t = 0 (the ledger starts empty)
  const R = E.R + E.Rlo;
  // heat, every account's own heat formula
  let H = 0, moved = 0; for (const a of Object.values(E.acc)) { H += a.heat; moved += a.moved; }
  H += bk.spike_heat + bk.gap_J; moved += 2 * bk.spike_heat + 2 * bk.gap_J;
  let Nin = E.euler + E.overdraft;
  if (b) { for (const [n, a] of Object.entries(b.acc)) { H += a.heat; if (n.startsWith('num/')) Nin += a.pay; } moved += b.moved + 2 * b.muscle_in; }
  // 1. THE TOTAL: reserve (its own running number) + stores (from STATE) + heat (from the flows' heat formulas) - numerics = start
  const dR = (E.R - E.R0) + E.Rlo;   // the reserve's change, kept in two parts (0.35 J against 1e-15 J steps)
  const total = dR + (mem - E.mem0) + KE + PE + H - Nin;
  ck('total: reserve + stores(state) + heat - numerics = start', Math.abs(total) / Math.max(1e-300, moved), { J: total });
  // 2. EACH STORE: state vs ledger
  ck('store membrane: 1/2 C V^2 from V vs ledger', Math.abs(mem - E.mem0 - E.mem_ledger) / Math.max(1e-300, E.mem_moved), { state_J: mem, ledger_J: E.mem0 + E.mem_ledger });
  if (b) { ck('store kinetic: nodes 1/2 m v^2 (+added mass) vs ledger', Math.abs(KE - b.KE_ledger) / Math.max(1e-300, b.moved), { state_J: KE, ledger_J: b.KE_ledger });
    ck('store elastic: 1/2 k theta^2 (+stop) vs ledger', Math.abs(PE - b.PE_ledger) / Math.max(1e-300, b.moved), { state_J: PE, ledger_J: b.PE_ledger });
    // 3. A DISSIPATIVE LAW MAY ONLY TAKE ENERGY OUT
    ck('water is dissipative: work it did ON the body', b.water_pos / Math.max(1e-300, b.water_moved), { J_from_water: b.water_pos });
    // 4. the muscle port: what the reserve paid (pay line) vs the positive work the body measured
    ck('muscle: reserve paid vs body positive work', Math.abs(E.paid.muscle_J - b.acc.muscle.pay) / Math.max(1e-300, b.acc.muscle.pay + E.paid.muscle_J), { paid_J: E.paid.muscle_J, body_J: b.acc.muscle.pay });
    for (const [n, a] of Object.entries(b.acc)) if (a.moved > 0 && !n.startsWith('spring:')) ck(`body ${n}: pay = heat + work`, Math.abs(a.pay - a.heat - a.work) / a.moved, { pay_J: a.pay, heat_J: a.heat, work_J: a.work, store: a.store });
    const sk = b.acc['spring: kinetic side'], se = b.acc['spring: elastic side']; if (sk && sk.moved + se.moved > 0) ck('body spring: elastic out = kinetic in', Math.abs(sk.work + se.work) / (sk.moved + se.moved), { kinetic_J: sk.work, elastic_J: se.work }); }
  // 5. EACH TERM: pay = heat + work into its store (its own three formulas)
  for (const [n, a] of Object.entries(E.acc)) if (a.moved > 0 && a.payer !== 'membranes') ck(`term ${n}: pay = heat + work`, Math.abs(a.pay - a.heat - a.work) / a.moved, { pay_J: a.pay, heat_J: a.heat, work_J: a.work });
  const g = E.acc['gap (between membranes)']; if (g && (g.moved > 0 || bk.gap_J > 0)) ck('term gap: heat + work into membranes = 0', Math.abs(bk.gap_J + g.work) / Math.max(1e-300, g.moved + bk.gap_J), { heat_J: bk.gap_J, work_J: g.work });
  ck('spike cost: paid vs booked heat', Math.abs(E.paid.spike_J - bk.spike_heat) / Math.max(1e-300, E.paid.spike_J + bk.spike_heat), { paid_J: E.paid.spike_J, heat_J: bk.spike_heat });
  // 6. the reserve vs its own debits
  ck('reserve: running number vs start - debits', Math.abs(dR + E.debits - E.overdraft) / Math.max(1e-300, E.debits_abs), { reserve_J: R });
  const neg = R < 0 || mem < 0 || KE < -1e-30 || PE < 0;
  bk.worst = E.worst; bk.worstBody = b ? Math.max(E.checks['store kinetic: nodes 1/2 m v^2 (+added mass) vs ledger'].rel, E.checks['store elastic: 1/2 k theta^2 (+stop) vs ledger'].rel) : 0; if (neg) bk.neg = true;
  bk.paid = E.paid; bk.reserve = R;
  bk.last = { t, reserve_J: R, membrane_J: mem, kinetic_J: KE, elastic_J: PE, heat_J: H, numerics_in_J: Nin, moved_J: moved, total_drift: E.checks['total: reserve + stores(state) + heat - numerics = start'].rel,
    paid: { ...E.paid }, overdraft_J: E.overdraft, reserve_ran_out_at_s: E.ranOut, paying: M.PAYF[0],
    flows_J: { spike_cost: bk.spike_heat, gap_heat: bk.gap_J, muscle_work_out_of_reserve: E.paid.muscle_J, muscle_work_into_body: b ? b.muscle_in : 0, muscle_negative_work_to_heat: b ? b.muscle_neg_heat : 0,
      water_drag_to_heat: b ? b.water : 0, joint_damping_to_heat: b ? b.damp : 0, numerical_inertia_to_heat: b ? b.num_inertia : 0, numerical_spring_step_to_heat: b ? b.num_spring : 0,
      numerical_chain_geometry_into_body: b ? b.num_geom : 0, numerical_bend_stop_switch_into_body: b ? b.stop_switch : 0, numerical_euler_into_membranes: E.euler } };
  if (Math.round(t * 1e3) % 10 === 0 || !bk.rows.length) bk.rows.push([+t.toFixed(4), R, mem + KE + PE, H, Nin, moved, E.checks['total: reserve + stores(state) + heat - numerics = start'].rel]);
}

// ---------------------------------------------------------------- 7. WRITE (the shelf readers' run format: cells.json, d01-spikes.bin.gz, body frames) ----------------------------------------------------------------
export function write(dir, res, meta = {}) {
  const { M, spT, spC, bodyRec, frames, bk } = res; fs.mkdirSync(dir, { recursive: true });
  const cells = []; for (let i = 0; i < M.NC; i++) { const p = M.pops[M.attrs.pop[i]]; cells.push([p.name, M.attrs.side[i], M.attrs.seg[i]]); }
  fs.writeFileSync(`${dir}/cells.json`, JSON.stringify(cells));
  fs.writeFileSync(`${dir}/d01-spikes.bin.gz`, zlib.gzipSync(Buffer.concat([Buffer.from(new Uint32Array(spT).buffer), Buffer.from(new Uint16Array(spC).buffer)])));
  fs.writeFileSync(`${dir}/d01-body.bin`, Buffer.from(new Float32Array(bodyRec).buffer)); fs.writeFileSync(`${dir}/d01-frames.bin`, Buffer.from(new Int16Array(frames).buffer));
  fs.writeFileSync(`${dir}/d01-strengths.json`, JSON.stringify({ T: res.T, cfg: meta, blewUp: res.blewUp }, null, 1));
  if (M.body) fs.writeFileSync(`${dir}/body-stats.json`, JSON.stringify({ max_joint_deg: M.body.bk.maxJoint * 180 / Math.PI, joint_steps_at_stop: M.body.bk.stopHits }));
  const EB = M.EB; fs.writeFileSync(`${dir}/books.json`, JSON.stringify({ round: 2, reserve_start_J: EB.R0, bar: 3e-6, worst_drift: bk.worst, worst_body_part_drift: bk.worstBody || 0, any_store_below_zero: bk.neg,
    FAILS: [...EB.fails], tie: EB.fails.size === 0 && !bk.neg, checks: EB.checks, accounts: EB.acc, body_accounts: M.body ? M.body.bk.acc : null, paid: EB.paid, overdraft_J: EB.overdraft, reserve_ran_out_at_s: EB.ranOut, end: bk.last,
    rows_every_10ms: ['t', 'reserve', 'stores(state)', 'heat', 'numerics_in', 'moved', 'total_drift'], rows: bk.rows }, (k, v) => (k === '_acc' ? undefined : v), 1));
  fs.writeFileSync(`${dir}/run.json`, JSON.stringify({ ...meta, cells: M.NC, links: M.L.NL, gaps: M.GP.n, spikes: spT.length, steps: res.steps, dt: res.dt, wall_s: res.wall_s, blewUp: res.blewUp }, null, 1));
}

if (process.argv[1] && path.resolve(process.argv[1]) === url.fileURLToPath(import.meta.url)) {
  const [org, out, js] = process.argv.slice(2); const o = JSON.parse(js || '{}');
  const res = run(org, o); write(out, res, { system: org, ...o });
  console.log(JSON.stringify({ out, system: org, opts: o, wall_s: res.wall_s, build_s: res.M.buildWall, cells: res.M.NC, links: res.M.L.NL, gaps: res.M.GP.n, spikes: res.spT.length, blewUp: res.blewUp, books_worst: res.bk.worst, books_body: res.bk.worstBody, store_below_zero: res.bk.neg, FAILS: [...res.M.EB.fails], reserve_ran_out_at_s: res.M.EB.ranOut }));
}
