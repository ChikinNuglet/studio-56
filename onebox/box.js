// Studio 56: the box (the page). One text box, one button, four stacked sections.
// Reads GET /api/build?q=... (the contract is in onebox/README.md).
// Nothing here is fetched from outside this computer. three.js comes from /vendor/ (served by server.py).

const $ = (id) => document.getElementById(id);
const LADDER = ['materials', 'joints', 'parts', 'machines', 'things', 'living'];
const MARKS = {
  shelf:    { sym: '✓', label: 'on the shelf' },
  unproven: { sym: '?',      label: 'unproven' },
  look:     { sym: '◐', label: 'look only' },
  nameonly: { sym: '~',      label: 'name only, not checked' },
  gap:      { sym: '!',      label: 'gap' },
};
// a "hit" whose only reason is a word in the file's name is not a real shelf match
const NAME_ONLY = /^hit'?s name has the word/i;
function statusOf(p) {
  const st = MARKS[p.status] ? p.status : 'gap';
  if (st === 'shelf' && NAME_ONLY.test(str(p.reason).trim())) return 'nameonly';
  return st;
}
const famName = (f) => str(f).replace(/_/g, ' and ');

// ---------- tiny DOM helper ----------
function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  if (attrs) for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) {
    if (kid == null || kid === false || kid === '') continue;
    el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  }
  return el;
}
// a picture that fails to load is replaced by a small line, never a broken icon
function pic(src, alt) {
  const img = h('img', { src, alt });
  img.addEventListener('error', () => img.replaceWith(h('p', { class: 'small dim noimg', text: 'picture not served' })));
  return img;
}
const str = (v) => (v == null ? '' : typeof v === 'string' ? v : typeof v === 'number' ? String(v) : JSON.stringify(v));
const arr = (v) => (Array.isArray(v) ? v : v == null ? [] : [v]);
function fmtNum(n, dp = 3) {
  if (typeof n !== 'number' || !isFinite(n)) return str(n);
  return String(+n.toFixed(dp));
}

// ---------- asking ----------
let busy = false;
let preview = null; // the live three.js preview (disposed on the next build)

function setStatus(text, kind) {
  const s = $('status');
  s.textContent = text || '';
  s.className = 'status' + (kind ? ' ' + kind : '');
}

async function fetchJSON(url) {
  let res;
  try { res = await fetch(url, { cache: 'no-store' }); }
  catch (e) { throw new Error('could not reach the studio server (is server.py running?)'); }
  const text = await res.text();
  let data = null;
  try { data = JSON.parse(text); } catch { /* not JSON */ }
  if (!res.ok) {
    const msg = (data && (data.error || data.message || (data.build && data.build.error))) || text.trim().slice(0, 300) || ('HTTP ' + res.status);
    const err = new Error(msg); err.data = data; throw err;
  }
  if (!data) throw new Error('the server answered, but not with JSON');
  return data;
}

async function loadSample(name) {
  const file = 'sample-' + name.replace(/[^a-z0-9-]/gi, '') + '.json';
  try { return await fetchJSON(file); }
  catch (e) { return await fetchJSON('/' + file); }
}

async function build(q, sample) {
  if (busy) return;
  q = (q || '').trim();
  if (!q && !sample) { setStatus('type a word first.', ''); $('q').focus(); return; }
  busy = true;
  $('go').disabled = true;
  setStatus(sample ? 'opening the saved sample' : 'the studio is building "' + q + '"', 'busy');
  try {
    const data = sample ? await loadSample(sample) : await fetchJSON('/api/build?q=' + encodeURIComponent(q));
    if (sample && data.q) $('q').value = data.q;
    render(data);
    const said = data.error || (data.build && data.build.ok === false && data.build.error);
    if (said) setStatus(str(said), 'err');
    else setStatus(sample ? 'saved sample: "' + str(data.q) + '" (not a live build)' : '', '');
  } catch (e) {
    setStatus(e.message, 'err');
    // a refusal may still carry a partial answer (e.g. the parts list but no build)
    if (e.data && (e.data.parts || e.data.read)) render(e.data);
  } finally {
    busy = false;
    $('go').disabled = false;
  }
}

// ---------- 1. parts list ----------
function renderParts(d) {
  const box = $('parts'); box.replaceChildren();
  const read = d.read || {};
  const items = arr(read.items);
  const unplaced = arr(read.unplaced);

  if (unplaced.length) {
    box.append(h('p', { class: 'small', text: 'words the reader could not place:' }),
      h('div', { class: 'chips' }, unplaced.map((u) =>
        h('span', { class: 'chip yellow', title: str(u.why) }, str(u.word ?? u), u.why ? h('span', { class: 'small', text: '(' + str(u.why) + ')' }) : null))));
  }
  if (items.length) {
    box.append(h('p', { class: 'small', text: 'read as:' }),
      h('div', { class: 'chips' }, items.map((it) =>
        h('span', { class: 'chip', title: [it.family, it.matched_by].filter(Boolean).map(str).join(' / ') },
          str(it.word), it.role ? h('span', { class: 'small', text: str(it.role) }) : null))));
  }

  const parts = arr(d.parts);
  if (!parts.length) {
    box.append(h('p', { class: 'gap-line', text: 'the reader found no pieces for this.' }));
    return;
  }
  const borrowed = parts.filter((p) => p.borrowed_from);
  const warned = arr(d.warnings).some((w) => /no family for/i.test(str(w.text ?? w)));
  if (!warned && borrowed.length && borrowed.length * 2 >= parts.length) {
    const fams = [...new Set(borrowed.map((p) => famName(p.borrowed_from)))];
    const things = items.filter((it) => it.role === 'thing' && !it.family).map((it) => str(it.word));
    const head = things.length ? things.join(' / ') : str(d.q);
    const famText = fams.length === 1 ? 'a ' + fams[0] + "'s" : 'the ' + fams.slice(0, -1).join(', ') + ' and ' + fams[fams.length - 1] + ' families\'';
    box.prepend(h('p', { class: 'gap-line' },
      'the reader has no family for "' + head + '"; ' + borrowed.length + ' of ' + parts.length + ' pieces here are ' + famText +
      ', borrowed. they are not the parts of what was built (that\'s in 2 and 3 below).'));
  }
  const byLayer = new Map();
  for (const p of parts) {
    const L = str(p.layer || 'other').toLowerCase();
    if (!byLayer.has(L)) byLayer.set(L, []);
    byLayer.get(L).push(p);
  }
  const order = [...LADDER.filter((l) => byLayer.has(l)), ...[...byLayer.keys()].filter((l) => !LADDER.includes(l))];
  for (const L of order) {
    const sec = h('div', { class: 'layer' }, h('h3', { text: L }));
    for (const p of byLayer.get(L)) {
      const st = statusOf(p);
      const m = MARKS[st];
      const metaBits = [];
      if (p.borrowed_from) metaBits.push(h('span', { class: 'borrowed', text: 'borrowed from the ' + famName(p.borrowed_from) + ' family' }));
      if (p.item) metaBits.push(h('span', null, 'for ', h('b', { text: str(p.item) })));
      if (p.reason && st !== 'gap') metaBits.push(h('span', { class: st === 'nameonly' ? 'reason nameonly' : 'reason' }, 'matched: ', str(p.reason)));
      if (p.hit) metaBits.push(h('span', { class: 'mono', text: str(p.hit) }));
      if (p.why) metaBits.push(h('span', { text: str(p.why) }));
      if (p.source && p.source.name) metaBits.push(h('span', { class: 'dim' }, 'from ' + str(p.source.name) + ' ', isTag(p.source.tag)));
      sec.append(h('div', { class: 'piece ' + st },
        h('span', { class: 'mark ' + st, title: m.label, text: m.sym }),
        h('div', null, h('span', { class: 'name', text: str(p.name) }), st === 'shelf' ? null : h('span', { class: 'tag', text: m.label })),
        metaBits.length ? h('div', { class: 'meta' }, metaBits.flatMap((b, i) => (i ? [' · ', b] : [b]))) : null));
    }
    box.append(sec);
  }
  const counts = {};
  for (const p of parts) { const s = statusOf(p); counts[s] = (counts[s] || 0) + 1; }
  box.append(h('div', { class: 'legend' }, Object.entries(MARKS).map(([k, m]) =>
    h('span', null, h('span', { class: 'mark ' + k, text: m.sym }), m.label + ' ' + (counts[k] || 0)))));
}

// ---------- 2. the build line ----------
const DOORS = {
  recipe: 'from a recipe',
  shelf: 'from the shelf',
  book: 'from the bookshelf',
};
const noteBadge = (v) => (v ? h('span', { class: 'tagnote', text: v === true ? 'not for sharing' : str(v) }) : null);
const licenceCell = (row) => (row.licence_known === false || /licence not recorded/i.test(str(row.licence)) || !row.licence
  ? h('span', { class: 'yellow-chip', text: 'licence not recorded' })
  : h('span', null, str(row.licence), row.licence_where ? h('span', { class: 'small dim', text: '  (' + str(row.licence_where) + ')' }) : null));

function suggestionsAndOrder(box, b) {
  const sug = arr(b.suggestions).filter((x) => x && (x.q || x.word));
  if (sug.length) {
    box.append(h('h3', { class: 'rsub', text: 'nearby, not built' }),
      h('div', { class: 'suggest' }, sug.map((x) => {
        const q = str(x.q || x.word);
        const btn = h('button', { type: 'button', class: 'try', text: 'build ' + q + '?' });
        btn.addEventListener('click', () => { $('q').value = q; build(q); window.scrollTo({ top: 0, behavior: 'smooth' }); });
        const bits = [x.how, x.door ? (DOORS[x.door] || x.door) : '', x.what].filter(Boolean).map(str).join(' \u00B7 ');
        return h('div', { class: 'sugrow' }, btn, bits ? h('span', { class: 'small', text: bits }) : null);
      })));
  }
  if (b.order) box.append(h('p', { class: 'small dim' }, h('b', { text: 'how words are routed: ' }), arr(b.order).map(str).join(' \u2192 ')));
}

function renderBuild(d) {
  const box = $('build'); box.replaceChildren();
  const b = d.builder || { kind: 'none' };
  const run = d.build || {};
  const audit = run.audit && typeof run.audit === 'object' && !Array.isArray(run.audit) ? run.audit : null;
  if (!b.kind || b.kind === 'none') {
    box.append(h('p', { class: 'gap-line buildline', text: 'no builder for this yet' }));
    box.append(h('p', { class: 'small', text: 'the box looked through its doors: the recipes, the shelf pieces and the bookshelf. nothing there answered.' }));
    if (b.why) box.append(h('p', { class: 'small', text: str(b.why) }));
    if (b.recipes_why) box.append(h('p', { class: 'small', text: 'why no recipe: ' + str(b.recipes_why) }));
    if (arr(b.others).length) box.append(h('p', { class: 'small', text: 'nearest on the shelf: ' + arr(b.others).map((o) => str(o.slug ?? o)).join(', ') }));
    suggestionsAndOrder(box, b);
    return;
  }
  const door = DOORS[b.kind] || 'from ' + str(b.kind);
  box.append(h('p', { class: 'buildline' }, h('span', { class: 'door door-' + str(b.kind), text: door }), ' ', h('b', { text: str(b.slug || b.name) }), ' ', noteBadge(b.tagnote)));
  if (b.name && b.name !== b.slug) box.append(h('p', { class: 'small', text: str(b.name) }));
  if (b.file) box.append(h('p', { class: 'small' }, 'file: ', h('span', { class: 'mono', text: str(b.file) })));
  if (b.why) box.append(h('p', null, h('b', { text: 'why it matched: ' }), str(b.why)));
  if (b.recipes_why) box.append(h('p', { class: 'small' }, h('b', { text: 'why no recipe: ' }), str(b.recipes_why)));

  // shelf pieces, each with its own import result
  const imports = arr(audit && audit.imports);
  const pieces = arr(b.pieces);
  if (pieces.length) {
    box.append(h('h3', { class: 'rsub', text: 'shelf pieces that answered' }), h('ul', { class: 'plain' }, pieces.map((pc) => {
      const im = imports.find((i) => i.file === pc.file);
      const load = !im ? h('span', { class: 'small dim', text: 'not loaded by the box' })
        : im.ok ? h('span', { class: 'small ok', text: '✓ loaded ok, ' + arr(im.exports).length + ' exports' })
        : h('span', { class: 'small err', text: 'did not load: ' + (str(im.error) || 'no reason given') });
      return h('li', null, h('b', { text: str(pc.name) }), h('div', { class: 'small' }, h('span', { class: 'mono', text: str(pc.file) }), '  ·  ', load),
        pc.matched ? h('div', { class: 'small', text: 'matched by ' + str(pc.matched) }) : null,
        pc.catalog_text ? h('details', null, h('summary', { text: 'what the catalog says' }), h('p', { class: 'small', text: str(pc.catalog_text) })) : null,
        im && arr(im.exports).length ? h('div', { class: 'small dim mono', text: arr(im.exports).join(', ') }) : null);
    })));
  } else if (imports.length) {
    box.append(h('ul', { class: 'plain small' }, imports.map((im) => h('li', null, h('span', { class: 'mono', text: str(im.file) }), '  ',
      im.ok ? h('span', { class: 'ok', text: '✓ loaded ok, ' + arr(im.exports).length + ' exports' }) : h('span', { class: 'err', text: 'did not load: ' + str(im.error) })))));
  }
  // bookshelf plans, each a link that opens it
  const plans = arr(b.plans);
  if (plans.length) {
    box.append(h('h3', { class: 'rsub', text: 'plans on the bookshelf' }), h('ul', { class: 'plain' }, plans.map((pl) => h('li', null,
      pl.link ? h('a', { href: str(pl.link), target: '_blank', rel: 'noopener', text: str(pl.plan || pl.book) }) : h('b', { text: str(pl.plan || pl.book) }),
      h('div', { class: 'small' }, str(pl.book), pl.year ? ' (' + str(pl.year) + ')' : '', pl.source ? ' · ' + str(pl.source) : '', ' · ', licenceCell(pl))))));
  }
  if (arr(b.others).length) box.append(h('p', { class: 'small', text: 'next best: ' + arr(b.others).map((o) => str(o.slug ?? o)).join(', ') }));

  if (run.ok === true) {
    let line;
    if (b.kind === 'recipe') line = '✓ built ok' + (run.seconds != null ? ' in ' + fmtNum(+run.seconds, 2) + ' s' : '');
    else if (b.kind === 'shelf') {
      const okN = imports.filter((i) => i.ok).length;
      line = '✓ loaded ok' + (imports.length ? ': ' + okN + ' of ' + imports.length + ' shelf files load' : '') + ' (nothing is stepped)';
    } else if (b.kind === 'book') line = '✓ read ok (plans found; nothing is built from them here)';
    else line = '✓ read ok (read from its file, not rebuilt or run)';
    box.append(h('p', { class: 'ok buildline', text: line }));
  } else if (run.ok === false) {
    box.append(h('p', { class: 'err buildline', text: 'did not build: ' + (str(run.error) || 'no reason given') }));
  } else {
    box.append(h('p', { class: 'small dim', text: 'no build was run.' }));
  }
  if (run.ran) box.append(h('p', { class: 'small' }, 'ran: ', h('span', { class: 'mono', text: str(run.ran) })));
  for (const line of arr(audit && audit.read_this)) box.append(h('p', { class: 'small', text: str(line) }));
  const lnl = arr(run.listed_not_loaded);
  if (lnl.length) box.append(h('p', { class: 'small' }, h('b', { text: 'listed, not loaded: ' }), h('span', { class: 'mono', text: lnl.map(str).join(', ') })));
  if (audit && arr(audit.sha256).length) {
    box.append(h('details', null, h('summary', { text: 'the pin\'s hashes (' + arr(audit.sha256).length + ' files, as written at pin time)' }),
      h('pre', { class: 'mono', text: arr(audit.sha256).map((x) => str(x.sha256) + '  ' + str(x.file)).join('\n') })));
  }
  if (run.audit != null) {
    let rest = run.audit;
    if (audit) { rest = { ...audit }; for (const k of ['imports', 'read_this', 'sha256']) delete rest[k]; }
    if (typeof rest === 'string' || Object.keys(rest).length) {
      const txt = typeof rest === 'string' ? rest : JSON.stringify(rest, null, 2);
      box.append(h('details', null, h('summary', { text: b.kind === 'recipe' ? "the loader's audit" : 'the rest of the audit' }), h('pre', { class: 'mono', text: txt })));
    }
  }
  if (run.ok === true && run.error) box.append(h('p', { class: 'small err', text: str(run.error) }));
  suggestionsAndOrder(box, b);
}

// ---------- 3. the preview ----------
// Flat colour per material NAME: a key, not the look.
const KEY = {
  pine: '#e9c37c', oak: '#a8743a', walnut: '#6b4428', birch: '#efd9a8', beech: '#d9a86a', ash: '#d8bf8c', wood: '#c08a4a',
  steel: '#8b929b', iron: '#5d5f63', aluminium: '#c3c8cc', aluminum: '#c3c8cc', copper: '#c46a3a', brass: '#c9a541',
  concrete: '#b7b0a3', stone: '#9c958a', glass: '#a9d4dc', rubber: '#3a3532', water: '#6aa6d6', clay: '#c47a52',
  rope: '#cdb07a', leather: '#8a5a33', cloth: '#b88aa8', paper: '#efe6cf', plastic: '#7aa6a0',
  dough: '#c9a27a', lens: '#9fc6d8',
};
function keyColour(name) {
  const n = str(name).toLowerCase();
  if (KEY[n]) return KEY[n];
  for (const k of Object.keys(KEY)) if (n.includes(k)) return KEY[k];
  let hsh = 0; for (const c of n) hsh = (hsh * 31 + c.charCodeAt(0)) | 0;
  const hue = 20 + (Math.abs(hsh) % 300);
  return 'hsl(' + hue + ', 38%, 62%)';
}
// group names in a mesh like "leg-12L" or "wheel-R" share one key entry
const family = (name) => str(name).replace(/[-_ ]?\d*[LR]?$/, '').replace(/[-_ ]$/, '') || str(name);

let THREE = null;
async function three() {
  if (!THREE) THREE = await import('/vendor/three.module.js');
  return THREE;
}

function disposePreview() {
  if (preview) { try { preview.dispose(); } catch { /* ignore */ } preview = null; }
}

async function renderPreview(d) {
  disposePreview();
  const box = $('preview'); box.replaceChildren();
  const pv = d.preview || { kind: 'none' };
  const b = d.builder || {};
  if (b.kind && b.kind !== 'none' && (pv.kind === 'pictures' || (pv.kind === 'none' && arr(pv.pictures).length))) {
    $('sec-preview').querySelector('.hint').textContent = '';
    box.append(h('div', { class: 'pngs' }, arr(pv.pictures).map((u) => {
      const src = str(u.url ?? u);
      return h('figure', null, pic(src, str(u.what ?? 'saved picture')), h('figcaption', null, str(u.what ?? u.caption ?? src.split('/').pop()), ' ', noteBadge(u.tagnote)));
    })));
    box.append(h('p', { class: 'small', text: 'saved pictures, shown as they are; not a live 3D view.' }));
    if (pv.line) box.append(h('p', { class: 'small', text: str(pv.line) }));
    return true;
  }
  if (b.kind && b.kind !== 'none' && (!pv.kind || pv.kind === 'none')) {
    $('sec-preview').querySelector('.hint').textContent = '';
    box.append(h('p', { class: 'noshape', text: pv.line ? 'no shape to turn: ' + str(pv.line) : 'no shape to turn: the builder gave no shape to draw.' }));
    return false;
  }
  if (!pv.kind || pv.kind === 'none' || !b.kind || b.kind === 'none') {
    box.append(h('p', { class: 'gap-line', text: b.kind && b.kind !== 'none'
      ? 'nothing to show: the builder gave no shape to draw.'
      : 'no preview: nothing the box can reach builds this, and the box never draws a stand-in.' }));
    return false;
  }
  const url = str(pv.mesh_url);
  const images = arr(pv.images || pv.pngs);
  if (pv.kind === 'mesh' && (/\.(png|jpe?g|webp)(\?|$)/i.test(url) || (!url && images.length))) {
    // kept renders, as they are
    const list = images.length ? images : [url];
    box.append(h('div', { class: 'pngs' }, list.map((u) => {
      const src = str(u.url ?? u);
      return h('figure', null, pic(src, 'kept render: ' + src), h('figcaption', { text: str(u.caption ?? src.split('/').pop()) }));
    })));
    box.append(h('p', { class: 'small', text: 'these are kept renders, not a live 3D view.' }));
    $('sec-preview').querySelector('.hint').textContent = '';
    return true;
  }
  $('sec-preview').querySelector('.hint').textContent = 'drag to turn it';

  const stage = h('div', { class: 'stage' }, h('div', { class: 'loading', text: 'setting it on the floor...' }));
  const keyBox = h('div', { class: 'keybox' });
  const tools = h('div', { class: 'toolrow' });
  box.append(stage, tools, keyBox);

  let T;
  try { T = await three(); }
  catch (e) {
    stage.replaceChildren(h('div', { class: 'loading err', text: 'could not load three.js from /vendor/ (' + e.message + ')' }));
    return true;
  }

  let groups; // [{name, key, geometry, position?, rotation?}]
  try {
    if (pv.kind === 'parts') groups = partsToGeoms(T, arr(pv.parts));
    else if (pv.kind === 'mesh') groups = await meshToGeoms(T, pv);
    else throw new Error('unknown preview kind "' + str(pv.kind) + '"');
  } catch (e) {
    stage.replaceChildren(h('div', { class: 'loading err', text: 'could not draw it: ' + e.message }));
    return true;
  }
  if (!groups.length) {
    stage.replaceChildren(h('div', { class: 'loading err', text: 'the preview had no parts to draw.' }));
    return true;
  }
  stage.replaceChildren();
  preview = makeViewer(T, stage, groups);

  const seeThrough = h('button', { type: 'button', 'aria-pressed': 'false', text: 'see through' });
  seeThrough.addEventListener('click', () => {
    const on = seeThrough.getAttribute('aria-pressed') !== 'true';
    seeThrough.setAttribute('aria-pressed', String(on));
    preview && preview.setSeeThrough(on);
  });
  const reset = h('button', { type: 'button', text: 'face front' });
  reset.addEventListener('click', () => preview && preview.reset());
  tools.append(seeThrough, reset);

  const keys = [...new Set(groups.map((g) => g.key))];
  keyBox.append(
    h('div', { class: 'small' }, h('b', { text: 'key: ' }), 'colours only tell the materials apart. they are a key, not the look.'),
    h('div', { class: 'swatches' }, keys.map((k) => h('span', { class: 'sw' }, h('i', { style: 'background:' + keyColour(k) }), k))));
  if (pv.kind === 'parts') keyBox.append(h('div', { class: 'small dim', text: 'drawn from the recipe\'s own numbers: boxes and rods at their size and place, ' + (pv.units || 'mm') + '.' }));
  if (groups.some((g) => g.seeThrough)) keyBox.append(h('div', { class: 'small dim', text: 'see-through pieces are the test\'s load or rig, drawn because the recipe builds them; they are not the thing.' }));
  if (pv.kind === 'mesh') keyBox.append(h('div', { class: 'small dim', text: 'the molded mesh as it was saved; turn on see through to look inside the body.' }));
  if (pv.note) keyBox.append(h('div', { class: 'small dim', text: str(pv.note) }));
  return true;
}

function axisVec(T, axis) {
  if (Array.isArray(axis) && axis.length === 3) {
    const v = new T.Vector3(+axis[0], +axis[1], +axis[2]);
    return v.lengthSq() > 0 ? v.normalize() : new T.Vector3(0, 1, 0);
  }
  const a = str(axis).toLowerCase().replace(/^[-+]/, '');
  return a === 'x' ? new T.Vector3(1, 0, 0) : a === 'z' ? new T.Vector3(0, 0, 1) : new T.Vector3(0, 1, 0);
}

function partsToGeoms(T, parts) {
  const out = [];
  for (const p of parts) {
    const s = arr(p.size_mm).map(Number);
    const at = arr(p.at_mm).map(Number);
    if (s.length !== 3 || s.some((n) => !isFinite(n) || n <= 0)) continue;
    const pos = at.length === 3 && at.every(isFinite) ? new T.Vector3(at[0], at[1], at[2]) : new T.Vector3();
    const shape = str(p.shape).toLowerCase();
    let geom, quat = null;
    if (/rod|cyl|peg|dowel|tube|pipe/.test(shape)) {
      const ax = axisVec(T, p.axis);
      // length along the axis, radius from the other two sizes
      const comps = [Math.abs(ax.x), Math.abs(ax.y), Math.abs(ax.z)];
      const i = comps.indexOf(Math.max(...comps));
      const len = s[i];
      const others = s.filter((_, j) => j !== i);
      const r = Math.max(...others) / 2;
      geom = new T.CylinderGeometry(r, r, len, 28);
      quat = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), ax);
    } else if (/sphere|ball/.test(shape)) {
      geom = new T.SphereGeometry(0.5, 28, 18);
      geom.scale(s[0], s[1], s[2]);
    } else {
      geom = new T.BoxGeometry(s[0], s[1], s[2]);
    }
    const rig = !!p.test_rig || str(p.kind) === 'bench';
    const seeThrough = !!p.test_load || rig;
    const key = str(p.material || 'unknown') + (rig ? ' (test rig, not the thing)' : p.test_load ? ' (the test load, not part of it)' : '');
    out.push({ name: str(p.name), key, seeThrough, geometry: geom, position: pos, quaternion: quat });
  }
  return out;
}

async function meshToGeoms(T, pv) {
  if (pv.mesh && typeof pv.mesh === 'object') return jsonMeshToGeoms(T, pv.mesh);
  const url = str(pv.mesh_url);
  if (!url) throw new Error('no mesh_url');
  const res = await fetch(url);
  if (!res.ok) throw new Error('mesh ' + res.status);
  if (/\.json(\?|$)/i.test(url)) return jsonMeshToGeoms(T, await res.json());
  return objToGeoms(T, await res.text());
}

// body.json style: {parts:[{name,pos:[x,y,z,...],idx:[...]}]} or {positions,indices,groups:[{name,start,count}]}
function jsonMeshToGeoms(T, m) {
  const out = [];
  if (Array.isArray(m.parts)) {
    for (const p of m.parts) {
      if (!p.pos || !p.pos.length) continue;
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(p.pos, 3));
      if (p.idx && p.idx.length) g.setIndex(p.idx);
      g.computeVertexNormals();
      out.push({ name: str(p.name), key: family(p.name), geometry: g });
    }
    return out;
  }
  if (m.positions) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(m.positions, 3));
    if (m.indices) g.setIndex(m.indices);
    g.computeVertexNormals();
    out.push({ name: 'mesh', key: str(m.material || 'mesh'), geometry: g });
    return out;
  }
  throw new Error('mesh JSON has no parts or positions');
}

// plain OBJ: v / f / g lines (a big mesh is parsed once)
function objToGeoms(T, text) {
  const verts = [];
  const groups = new Map();
  let cur = 'mesh';
  let start = 0;
  const len = text.length;
  while (start < len) {
    let end = text.indexOf('\n', start);
    if (end < 0) end = len;
    const c0 = text.charCodeAt(start), c1 = text.charCodeAt(start + 1);
    if (c0 === 118 && c1 === 32) { // "v "
      const p = text.slice(start + 2, end).trim().split(/\s+/);
      verts.push(+p[0], +p[1], +p[2]);
    } else if (c0 === 102 && c1 === 32) { // "f "
      const p = text.slice(start + 2, end).trim().split(/\s+/).map((t) => {
        const n = parseInt(t, 10); return n < 0 ? verts.length / 3 + n : n - 1;
      });
      let g = groups.get(cur); if (!g) { g = []; groups.set(cur, g); }
      for (let k = 1; k + 1 < p.length; k++) g.push(p[0], p[k], p[k + 1]);
    } else if ((c0 === 103 || c0 === 111) && c1 === 32) { // "g " / "o "
      cur = text.slice(start + 2, end).trim() || 'mesh';
    }
    start = end + 1;
  }
  if (!verts.length) throw new Error('the OBJ had no vertices');
  // normals once for the whole mesh, then every group shares position + normal and keeps its own index
  const posAttr = new T.Float32BufferAttribute(verts, 3);
  const all = new T.BufferGeometry();
  all.setAttribute('position', posAttr);
  all.setIndex([].concat(...[...groups.values()].filter((g) => g.length)));
  all.computeVertexNormals();
  const nrmAttr = all.getAttribute('normal');
  const out = [];
  for (const [name, idx] of groups) {
    if (!idx.length) continue;
    const g = new T.BufferGeometry();
    g.setAttribute('position', posAttr);
    g.setAttribute('normal', nrmAttr);
    g.setIndex(idx);
    out.push({ name, key: family(name), geometry: g });
  }
  return out;
}

function makeViewer(T, stage, groups) {
  const W = () => stage.clientWidth || 600, H = () => stage.clientHeight || 420;
  const renderer = new T.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.setSize(W(), H());
  renderer.setClearColor(0xf7ecd5, 1);
  stage.append(renderer.domElement);

  const scene = new T.Scene();
  scene.add(new T.HemisphereLight(0xfff6e6, 0x8a6a44, 1.6));
  const sun = new T.DirectionalLight(0xffffff, 1.4);
  scene.add(sun);

  const thing = new T.Group();
  const mats = new Map();
  const ink = new T.LineBasicMaterial({ color: 0x120a05, transparent: true, opacity: 0.85 });
  const edgeLimit = groups.length > 40 ? 0 : 1; // big meshes skip ink edges
  for (const g of groups) {
    let m = mats.get(g.key);
    if (!m) {
      m = new T.MeshStandardMaterial({ color: new T.Color(keyColour(g.key)), roughness: 0.85, metalness: 0, flatShading: false, side: T.DoubleSide });
      m.userData.seeThrough = !!g.seeThrough;
      if (g.seeThrough) { m.transparent = true; m.opacity = 0.3; m.depthWrite = false; }
      mats.set(g.key, m);
    }
    const mesh = new T.Mesh(g.geometry, m);
    if (g.position) mesh.position.copy(g.position);
    if (g.quaternion) mesh.quaternion.copy(g.quaternion);
    mesh.name = g.name;
    if (edgeLimit) mesh.add(new T.LineSegments(new T.EdgesGeometry(g.geometry, 30), ink));
    thing.add(mesh);
  }
  // centre it over the turntable: x/z centred, its lowest point on the floor
  let bb = new T.Box3().setFromObject(thing);
  const c = bb.getCenter(new T.Vector3());
  thing.position.set(-c.x, -bb.min.y, -c.z);
  const turntable = new T.Group();
  turntable.add(thing);
  scene.add(turntable);
  bb = new T.Box3().setFromObject(turntable);
  const size = bb.getSize(new T.Vector3());
  const radius = Math.max(size.length() / 2, 1e-6);
  const horiz = Math.max(Math.hypot(size.x, size.z), 1e-6); // what it sweeps as it turns

  // a light floor line: a faint ring and a thin cross on y = 0
  const floorR = horiz * 0.6;
  const ringPts = [];
  for (let i = 0; i <= 96; i++) { const a = (i / 96) * Math.PI * 2; ringPts.push(new T.Vector3(Math.cos(a) * floorR, 0, Math.sin(a) * floorR)); }
  const floorMat = new T.LineBasicMaterial({ color: 0xb8752c, transparent: true, opacity: 0.55 });
  scene.add(new T.Line(new T.BufferGeometry().setFromPoints(ringPts), floorMat));
  const disc = new T.Mesh(new T.CircleGeometry(floorR, 64), new T.MeshBasicMaterial({ color: 0xead6b0, transparent: true, opacity: 0.45, depthWrite: false }));
  disc.rotation.x = -Math.PI / 2; disc.position.y = -radius * 0.002;
  scene.add(disc);

  const camera = new T.PerspectiveCamera(35, W() / H(), radius / 100, radius * 100);
  const target = new T.Vector3(0, size.y / 2, 0);
  let yaw = 0.6, pitch = 0.32, dist = 1;
  function fit() {
    const vfov = (camera.fov * Math.PI) / 180;
    const hfov = 2 * Math.atan(Math.tan(vfov / 2) * camera.aspect);
    const byW = (horiz / 2) / Math.tan(hfov / 2);
    const byH = (Math.max(size.y, horiz * Math.sin(pitch)) / 2 + horiz * 0.15) / Math.tan(vfov / 2);
    dist = (Math.max(byW, byH) + horiz / 2) * 1.04;
  }
  function place() {
    camera.position.set(
      target.x + dist * Math.cos(pitch) * Math.sin(yaw),
      target.y + dist * Math.sin(pitch),
      target.z + dist * Math.cos(pitch) * Math.cos(yaw));
    camera.lookAt(target);
    sun.position.copy(camera.position).add(new T.Vector3(radius, radius * 2, radius));
  }
  fit(); place();

  let dirty = true, alive = true, idleUntil = performance.now() + 5000, raf = 0;
  function frame(now) {
    if (!alive) return;
    if (now < idleUntil) { yaw += 0.006; place(); dirty = true; }
    if (dirty) { renderer.render(scene, camera); dirty = false; }
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);

  // drag to turn: pointer events cover mouse, pen and touch
  const el = renderer.domElement;
  let drag = null;
  const onDown = (e) => { drag = { x: e.clientX, y: e.clientY, id: e.pointerId }; idleUntil = 0; el.setPointerCapture(e.pointerId); };
  const onMove = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag.x = e.clientX; drag.y = e.clientY;
    yaw -= dx * 0.01;
    pitch = Math.max(-0.2, Math.min(1.4, pitch + dy * 0.008));
    place(); dirty = true;
  };
  const onUp = (e) => { if (drag && e.pointerId === drag.id) drag = null; };
  const onWheel = (e) => {
    e.preventDefault();
    dist = Math.max(horiz * 0.6, Math.min(radius * 12, dist * Math.exp(e.deltaY * 0.001)));
    place(); dirty = true;
  };
  el.addEventListener('pointerdown', onDown);
  el.addEventListener('pointermove', onMove);
  el.addEventListener('pointerup', onUp);
  el.addEventListener('pointercancel', onUp);
  el.addEventListener('wheel', onWheel, { passive: false });
  const ro = new ResizeObserver(() => {
    renderer.setSize(W(), H()); camera.aspect = W() / H(); camera.updateProjectionMatrix(); fit(); place(); dirty = true;
  });
  ro.observe(stage);

  return {
    setSeeThrough(on) {
      for (const m of mats.values()) {
        if (m.userData.seeThrough) continue;
        m.transparent = on; m.opacity = on ? 0.4 : 1; m.depthWrite = !on; m.needsUpdate = true;
      }
      dirty = true;
    },
    reset() { yaw = 0; pitch = 0.2; fit(); place(); dirty = true; },
    dispose() {
      alive = false; cancelAnimationFrame(raf); ro.disconnect();
      scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
      for (const m of mats.values()) m.dispose();
      renderer.dispose();
    },
  };
}

// ---------- 4. the receipt ----------
function quantity(v, unitKey, unit) {
  if (v == null) return null;
  if (typeof v !== 'object') {
    const m = /^(.*?)\s*\[(SOURCED|OURS|GUESS|RECALLED)\s*:\s*([\s\S]*)\]\s*$/.exec(str(v));
    return m ? { text: m[1], is: m[2], src: m[3] } : { text: str(v) };
  }
  const raw = v[unitKey] ?? v.value ?? v.m ?? v.kg ?? v.mm;
  let text;
  if (Array.isArray(raw)) text = raw.map((n) => fmtNum(n)).join(' × ') + ' ' + unit;
  else if (raw != null) text = fmtNum(raw) + ' ' + unit;
  else text = str(v);
  return { text, is: v.is, src: v.src };
}
function isTag(is) {
  if (!is) return null;
  const k = str(is).toUpperCase();
  return h('span', { class: 'is is-' + k.replace(/[^A-Z]/g, ''), text: k });
}

function renderReceipt(d) {
  const box = $('receipt'); box.replaceChildren();
  const r = d.receipt || {};
  const b = d.builder || {};
  if (r.name || b.name) box.append(h('p', { class: 'rhead' }, str(r.name || b.name), ' ', noteBadge(r.tagnote || b.tagnote)));
  if (r.says) box.append(h('p', { class: 'says', text: str(r.says) }));

  const facts = h('dl', { class: 'facts' });
  const size = quantity(r.size, 'm', 'm');
  const mass = quantity(r.mass, 'kg', 'kg');
  for (const [label, q] of [['size', size], ['mass', mass]]) {
    if (!q || !str(q.text).trim()) continue;
    facts.append(h('dt', { text: label }), h('dd', null, q.text, ' ', isTag(q.is), q.src ? h('div', { class: 'small', text: str(q.src) }) : null));
  }
  if (facts.children.length) box.append(facts);

  const nums = arr(r.numbers);
  if (nums.length) {
    box.append(h('h3', { class: 'rsub', text: 'the numbers it used' }),
      h('table', null,
        h('thead', null, h('tr', null, h('th', { text: 'what' }), h('th', { text: 'value' }), h('th', { text: 'is' }), h('th', { text: 'where from' }))),
        h('tbody', null, nums.map((n) => h('tr', null,
          h('td', { text: str(n.what) }), h('td', { class: 'mono', text: str(n.value) }), h('td', null, isTag(n.is)), h('td', { class: 'small', text: str(n.src) }))))));
  }

  if (r.test) {
    box.append(h('h3', { class: 'rsub', text: 'the test it was built for' }), h('p', { text: str(r.test) }));
  }
  const isPic = (k) => /\.(png|jpe?g|webp)$/i.test(str(k.file ?? k.url ?? k)) || /render|picture/i.test(str(k.seat));
  const kept = arr(r.kept).filter((k) => !isPic(k));
  const pictures = [...arr(r.pictures), ...arr(r.kept).filter(isPic)];
  box.append(h('h3', { class: 'rsub', text: 'kept verdicts (read, not rerun)' + (r.kept_attempt ? ', attempt ' + str(r.kept_attempt) : '') }));
  if (kept.length) {
    box.append(h('ul', { class: 'plain' }, kept.map((k) => h('li', null,
      h('b', { text: str(k.seat) + ': ' }), str(k.verdict), k.file ? h('span', { class: 'small mono', text: '  ' + str(k.file) }) : null))));
  } else {
    box.append(h('p', { class: 'yellow small', text: 'no kept test result on the shelf for this one.' }));
  }

  if (pictures.length) {
    box.append(h('h3', { class: 'rsub', text: 'pictures' }),
      h('p', { class: 'small', text: 'saved pictures of it. pictures, not test verdicts.' }),
      h('div', { class: 'pngs' }, pictures.map((k) => {
        const url = str(k.url ?? '');
        const file = str(k.file ?? k.url ?? k);
        return h('figure', null, url ? pic(url, str(k.what ?? file)) : null,
          h('figcaption', null, str(k.what ?? k.caption ?? ''), ' ', h('span', { class: 'mono', text: file.split('/').pop() }), ' ', noteBadge(k.tagnote)));
      })));
  }

  // the pin's sources are usually the same rows as own_sources: draw them only if they add something
  const ownCites = new Set(arr(r.own_sources).map((x) => str(x.cite ?? x.name ?? x)));
  const pinExtra = arr(r.pin_sources).filter((ps) => !ownCites.has(str(ps.cite ?? ps.name ?? ps)));
  if (pinExtra.length) {
    box.append(h('h3', { class: 'rsub', text: 'the pin\'s other sources' }), h('ul', { class: 'plain' }, pinExtra.map((ps) => h('li', null,
      isTag(ps.tag), ps.tag ? ' ' : null, str(ps.cite ?? ps.name ?? ps), ' ',
      ps.url ? h('a', { href: str(ps.url), target: '_blank', rel: 'noopener', text: 'link' }) : null,
      ps.licence || ps.licence_known === false ? h('div', { class: 'small' }, licenceCell(ps)) : null))));
  }
  if (r.gaps) {
    box.append(h('h3', { class: 'rsub', text: 'known gaps' }), h('pre', { class: 'gaps', text: arr(r.gaps).map(str).join('\n\n') }));
  }
  if (r.kept_note) box.append(h('p', { class: 'small', text: str(r.kept_note) }));

  const un = arr(r.untested);
  if (un.length) {
    box.append(h('h3', { class: 'rsub', text: 'NOT TESTED' }), h('ul', { class: 'plain untested' }, un.map((u) => h('li', { text: str(u) }))));
  }

  // the thing's own sources: the server's list if it sends one, else the recipe's numbers' own src lines
  const srcItem = (s) => h('li', null, isTag(s.is), s.is ? ' ' : null, h('b', { text: str(s.name ?? s.src ?? s) }),
    s.credit ? h('span', { class: 'small', text: '  ' + str(s.credit) }) : null,
    s.what ? h('span', { class: 'small dim', text: '  (for ' + str(s.what) + ')' }) : null);
  let own = arr(r.own_sources ?? r.thing_sources ?? r.sources_own);
  if (!own.length) {
    const seen = new Set();
    for (const n of nums) {
      const k = str(n.src); if (!k || seen.has(k)) continue; seen.add(k);
      own.push({ name: k, is: n.is, what: n.what });
    }
  }
  box.append(h('h3', { class: 'rsub', text: "the thing's own sources" }));
  if (own.length && r.own_sources) {
    const link = (u) => (u ? h('a', { href: str(u), target: '_blank', rel: 'noopener', text: /^https?:/.test(str(u)) ? 'link' : 'open' }) : null);
    box.append(h('table', null,
      h('thead', null, h('tr', null, h('th', { text: 'source' }), h('th', { text: 'is' }), h('th', { text: 'licence' }))),
      h('tbody', null, own.map((row) => {
        const main = row.cite ?? row.book ?? row.piece ?? row.src ?? row.name ?? '';
        const extra = [];
        if (row.book && row.year) extra.push(str(row.year));
        if (row.book && row.plan) extra.push('plan: ' + str(row.plan));
        if (row.source) extra.push(str(row.source));
        if (row.piece && row.src) extra.push(str(row.src));
        if (row.file) extra.push(str(row.file));
        if (arr(row.backs).length) extra.push('backs: ' + arr(row.backs).map(str).join(', '));
        return h('tr', null,
          h('td', null, str(main), ' ', link(row.url ?? row.link), extra.length ? h('div', { class: 'small dim', text: extra.join(' \u00B7 ') }) : null),
          h('td', null, isTag(row.is ?? row.tag)),
          h('td', { class: 'small' }, licenceCell(row)));
      }))));
  } else if (own.length && !(r.own_sources || r.thing_sources || r.sources_own)) {
    box.append(h('details', null, h('summary', { text: own.length + ' source lines, one per number in the table above (the recipe\'s own src tags)' }),
      h('ul', { class: 'plain small' }, own.map(srcItem))));
  } else if (own.length) box.append(h('ul', { class: 'plain' }, own.map(srcItem)));
  else box.append(h('p', { class: 'small yellow', text: 'no sources of its own on this page.' }));

  const plSrcs = arr(r.partslist_sources ?? r.parts_sources ?? r.parts_list_sources ?? r.sources);
  if (plSrcs.length) {
    const fams = [...new Set(arr(d.parts).filter((p) => p.borrowed_from).map((p) => famName(p.borrowed_from)))];
    box.append(h('h3', { class: 'rsub', text: 'parts-list sources' + (fams.length ? ' (for the borrowed ' + fams.join(', ') + ' family)' : '') }),
      h('p', { class: 'small', text: 'these are where the parts list\'s pieces come from, not the numbers above.' }),
      ...(r.sources_note ? [h('p', { class: 'small dim', text: str(r.sources_note).replace(/borrowed_from/g, 'borrowed') })] : []),
      h('ul', { class: 'plain' }, plSrcs.map(srcItem)));
  }

  const notes = arr(d.notes);
  if (notes.length) {
    box.append(h('h3', { class: 'rsub', text: 'honestly' }), h('ul', { class: 'plain notes' }, notes.map((n) => h('li', { text: str(n).replace(/\bborrowed_from\b/g, 'borrowed') }))));
  }

  const credits = arr(r.credits);
  box.append(h('div', { class: 'credits', text: 'made with ' + (credits.length ? credits.map(str).join(' · ') : 'Studio 56 · Wordset core (CC BY-SA 4.0) · three.js (MIT)') }));
}

// ---------- warnings (right under the counter) ----------
function renderWarnings(d) {
  let w = document.getElementById('warnings');
  if (!w) { w = h('div', { id: 'warnings', class: 'warnings' }); $('status').after(w); }
  w.replaceChildren(...arr(d.warnings).map((x) => h('p', { class: 'gap-line', text: str(x.text ?? x.message ?? x) })));
}

// ---------- put it together ----------
async function render(d) {
  try { renderWarnings(d); } catch (e) { console.error(e); }
  for (const id of ['sec-parts', 'sec-build', 'sec-preview', 'sec-receipt']) $(id).hidden = false;
  const steps = [['parts', renderParts], ['build', renderBuild], ['receipt', renderReceipt]];
  for (const [name, fn] of steps) {
    try { fn(d); }
    catch (e) { $(name).replaceChildren(h('p', { class: 'err', text: 'this part of the page broke: ' + e.message })); console.error(e); }
  }
  try { await renderPreview(d); }
  catch (e) { $('preview').replaceChildren(h('p', { class: 'err', text: 'the preview broke: ' + e.message })); console.error(e); }
  const hasBuilder = d.builder && d.builder.kind && d.builder.kind !== 'none';
  // no builder = no preview and no receipt body beyond honesty notes
  if (!hasBuilder && !arr(d.notes).length && !d.receipt) $('sec-receipt').hidden = true;
}

$('ask').addEventListener('submit', (e) => { e.preventDefault(); build($('q').value); });

const params = new URLSearchParams(location.search);
if (params.get('sample')) build('', params.get('sample'));
else if (params.get('q')) { $('q').value = params.get('q'); build(params.get('q')); }
