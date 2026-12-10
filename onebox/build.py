#!/usr/bin/env python3
"""build.py: the Studio 56 one box, the plugin's copy. Type a thing; the shelf answers, or says plainly it has nothing for it.

    python3 onebox/build.py "rustic chair"        -> prints the JSON the page gets (from the plugin folder, or any folder)
    python3 onebox/server.py                      -> the page at http://127.0.0.1:8756/

What it does, in order (the studio's own box, pointed at this plugin's lib/):
  1. the words: each typed word through the synonym list (lib/words, Wordset, CC BY-SA 4.0; words.py)
  2. the parts list: what the shelf has for each word (node bin/find.mjs: the catalog, the materials, the handbook and the bookshelf)
  3. the builder: a recipe from the recipe index (lib/recipes/recipe-index.json) whose own NAME has the word (or a same-meaning word);
     else a shelf piece named by the word (its module loaded, nothing stepped); else the bookshelf's plans; else "no builder for this yet"
  4. the build: the recipe loaded by the studio's own loader (node onebox/load.mjs: bodies + joints + the loader's audit; no physics run)
  5. the preview (the recipe's own parts: box / rod / ball, size, place, axis) and the receipt (every number the recipe tags with
     SOURCED / OURS / GUESS / RECALLED and its source)
The functions below the line "copied from the studio's box" are the studio's own, unchanged but for the paths. The studio's
parts-list reader (word families, a ladder of parts) is not in the plugin: here the parts list is the finder's answer.
Python 3.8+ standard library only; Node 20+ on PATH. It writes nothing but a lock file in the system's temp folder.
"""
import json, os, re, subprocess, sys, tempfile, time

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, ".."))
sys.path.insert(0, HERE)
import words as wordcore   # noqa: E402  (the public synonym list only)
import shelf as chain      # noqa: E402  (locks, the load gate, the import check)

NODE = chain.NODE
RUN_MJS = "onebox/load.mjs"
INDEX = "lib/recipes/recipe-index.json"
KEPT = "lib/recipes/kept.json"   # the studio's kept list and kept test runs are not shipped: no recipe here claims a kept verdict
LOCK = os.path.join(tempfile.gettempdir(), "studio56-onebox.lock")
# the box builds only when the computer is not busy: the 1-minute load average must be at or under MAX_LOAD. The default scales with the
# machine (1.5 x its CPU count, at least 6); BOX_MAX_LOAD=<number> sets it (BOX_MAX_LOAD=999 turns the check off). Windows has no load
# average: there the check always passes.
MAX_LOAD = float(os.environ.get("BOX_MAX_LOAD") or max(6.0, 1.5 * (os.cpu_count() or 4)))
TIMEOUT_S = 60
CREDITS = [
    "Studio 56 (the shelf, the recipes and the studio's loader), MIT",
    "Wordset synonym list, CC BY-SA 4.0 (lib/words/wordset-synonyms.json; licence in lib/words/LICENSE-WORDSET.txt)",
    "three.js, MIT licence (lib/vendor/three.module.js)",
]


def kept_runs(slug):
    """the studio keeps each recipe's test runs (builders and checker) at home; the plugin carries the recipes, not the runs"""
    return [], None


def all_recipes():
    p = os.path.join(ROOT, INDEX)
    if not os.path.exists(p):
        return []
    return [dict(r, where="the recipe index") for r in json.load(open(p, encoding="utf-8"))]


def read_and_parts(q):
    """the words, and what the shelf has for each: the studio's finder (node bin/find.mjs), run once for all the words, from the
    folder you are in (so your own project's shelf, ./studio56/, is searched too)"""
    ws = wordcore.toks(q)
    items = [{"word": w, "role": "thing", "family": None, "matched_by": "typed"} for w in ws]
    parts, unplaced = [], []
    if not ws:
        return {"items": items, "unplaced": []}, parts
    try:
        r = chain.run_low([NODE, os.path.join(ROOT, "bin", "find.mjs")] + ws, cwd=os.getcwd(), capture_output=True, text=True, timeout=90)
    except (OSError, subprocess.TimeoutExpired) as e:
        r = subprocess.CompletedProcess([], 1, "", str(e))
    if r.returncode != 0:
        unplaced.append({"word": " ".join(ws), "why": "the finder did not run (is Node 20+ on PATH?): " + (r.stderr or r.stdout or "").strip()[-200:]})
    word, book, last = None, False, None
    for line in (r.stdout or "").splitlines():
        m = re.match(r"^(\S.*?):(.*)$", line)
        if m and not line.startswith(" "):
            word, book, last = m.group(1).strip(), False, None
            if "nothing in Studio 56" in m.group(2):
                unplaced.append({"word": word, "why": "the shelf has nothing for it (a finding: make it from the shelf, or log it)"})
            continue
        if re.match(r"^  on the bookshelf", line):
            book = True; continue
        m = re.match(r"^  (\S.*?)\s{2,}(\S+)\s+\[(.*)\]\s*$", line)
        if m and word:
            name, f, tag = m.group(1).strip(), m.group(2), m.group(3)
            last = {"name": name, "layer": "bookshelf" if book or f.startswith("lib/bookshelf/") else "pieces", "item": word, "status": "shelf",
                    "hit": f, "why": tag, "reason": "", "match": "real" if tag.startswith("asked") else "same-meaning",
                    "instead_of": "", "costume_file": "", "family": "", "source": {"name": "", "credit": "", "tag": ""}}
            parts.append(last); continue
        m = re.match(r"^      (\S.*)$", line)
        if m and last is not None:
            last["why"] = (last["why"] + "; " if last["why"] else "") + m.group(1).strip()
            if m.group(1).startswith("material"):
                last["layer"] = "materials"
    return {"items": items, "unplaced": unplaced}, parts


# ------------------------------------------------------------------ copied from the studio's box (build.py), paths only changed
def _recipe_words(r):
    ws = set()
    for t in wordcore.toks(r.get("words", "")):
        ws.add(t); ws.add(wordcore.stem(t))
    return ws


def _name_head(r):
    return re.split(r"[:,(]", r.get("name", ""))[0].strip().lower()


def _picks(how):
    """Only the typed word itself or a same-meaning word (the Wordset core) may pick a builder. Looser cousins (kind-of, look-alikes) are too loose to build from: they only make 'others'."""
    return how == "asked" or (how.startswith("same as") and "(another sense)" not in how)


def _name_toks(r):
    ws = set()
    for t in wordcore.toks(_name_head(r)):
        ws.add(t); ws.add(wordcore.stem(t))
    return ws


def _is_modifier(w, r):
    """Round 3: True when the word only bends the next noun in the recipe's name ("water" in "water reed thatch", "bench" in
    "bench seat"): then the recipe is not that word. A word before a preposition or an -ed word ("door on hinges", "rubber ball
    dropped") is still the head."""
    toks = re.findall(r"[a-z0-9']+", _name_head(r))
    for i, t in enumerate(toks):
        if t == w or wordcore.stem(t) == w:
            nxt = toks[i + 1] if i + 1 < len(toks) else None
            if nxt is None or nxt in chain.PREP or (nxt.endswith("ed") and len(nxt) > 4 and not nxt.endswith("eed")) or nxt.isdigit():
                return False
    return any(t == w or wordcore.stem(t) == w for t in toks)


def pick_recipe(heads):
    """A recipe BUILDS the word only when the head word (or a same-meaning word, Wordset core) is in the recipe's own
    NAME (its text before the first ':' , ',' or '('): a chair builds "chair: a pegged stick chair". A recipe that only
    MENTIONS the word in its search words (a glass cloth that lists "boat") is named under others, never built."""
    idx = all_recipes()
    if not heads:
        return None, [], "no head word to match"
    exp = chain.expand_public(heads)      # the public synonym list only
    named, mention = [], []
    for r in idx:
        slug = os.path.basename(r["file"])[:-5]
        nt, rw = _name_toks(r), _recipe_words(r)
        single = len(wordcore.toks(_name_head(r))) == 1
        # the typed word anywhere in the name; a same-meaning word only when it IS the whole name (seesaw ~ "board" must not
        # build "barrel head board")
        nh = [(w, wt, how) for w, (wt, how) in exp.items() if w in nt and (how == "asked" or (_picks(how) and single))]
        nh = [h for h in nh if not _is_modifier(h[0], r)]
        if nh:
            best = max(nh, key=lambda h: h[1])
            exact = any(wordcore.stem(h) in nt and len(wordcore.toks(_name_head(r))) == 1 for h in heads)
            named.append((best[1], exact, -len(_name_head(r)), slug, r, best))
            continue
        mh = [(w, wt, how) for w, (wt, how) in exp.items() if w in rw]
        if mh:
            mention.append((max(h[1] for h in mh), slug))
    named.sort(key=lambda s: (-s[0], -s[1], -s[2], s[3]))
    mention.sort(key=lambda x: (-x[0], x[1]))
    others = [s[3] for s in named[1:]] + [sl for _, sl in mention]
    others = others[:6]
    hs = ", ".join('"%s"' % h for h in heads)
    if not named:
        why = "no recipe in the recipe index is named %s or a same-meaning word (Wordset core)" % hs
        if mention:
            why += "; %d recipes only mention it or a loose public relative (kind-of, look-alike, another sense) in their search words, so they are listed under others, not built" % len(mention)
        return None, others, why
    wt, exact, _, slug, r, best = named[0]
    word = best[0]
    if best[2] == "asked":
        word = next((h for h in heads if wordcore.stem(h) == best[0] or h == best[0]), best[0])
    why = ('head word %s: "%s" (%s) is in the recipe\'s own name "%s"%s; found in %s; qualities never pick the builder') % (
        hs, word, best[2], _name_head(r), " (the whole name)" if exact else "", r.get("where", "the recipe index"))
    return r, others, why


def run_loader(recipe_file):
    cmd = [NODE, RUN_MJS, recipe_file]
    shown = "node %s %s" % (RUN_MJS, recipe_file)
    load1 = chain.load1()
    if load1 > MAX_LOAD:
        return {"ok": False, "ran": shown, "seconds": 0, "audit": None,
                "error": "not built: this computer is busy (1-minute load %.1f is over %.1f). Try again in a minute." % (load1, MAX_LOAD)}
    with chain.file_lock(LOCK):                 # one build at a time (fcntl, or msvcrt on Windows)
        t0 = time.time()
        try:
            r = chain.run_low(cmd, cwd=ROOT, capture_output=True, text=True, timeout=TIMEOUT_S)
        except subprocess.TimeoutExpired:
            return {"ok": False, "ran": shown, "seconds": TIMEOUT_S, "audit": None, "error": "the loader took over %d s and was stopped" % TIMEOUT_S}
        sec = round(time.time() - t0, 2)
    if r.returncode != 0:
        return {"ok": False, "ran": shown, "seconds": sec, "audit": None,
                "error": "the loader exited %d: %s" % (r.returncode, (r.stderr or r.stdout).strip()[-600:])}
    try:
        out = json.loads(r.stdout)
    except Exception:
        return {"ok": False, "ran": shown, "seconds": sec, "audit": None, "error": "the loader's output was not JSON: " + r.stdout[:300]}
    a = out.get("audit") or {}
    cons = out.get("constraints") or []
    trimmed = {
        "joints_made": sum(1 for c in cons if c.get("between")),
        "constraints": [c.get("kind", "")[:90] + ((" : " + " / ".join(c["between"])) if c.get("between") else "") for c in cons],
        "joints_holding": sum(1 for c in a.get("custom", []) if c.get("holds") and c.get("a") != c.get("b")),
        "ground": a.get("ground"), "planes": a.get("planes"), "unlimited": a.get("unlimited"),
        "outsideTheRecipe": a.get("outsideTheRecipe"), "outsideForces": a.get("outsideForces"),
        "fixedBodies": a.get("fixedBodies"), "holds_clean": (a.get("holds") or {}).get("clean"),
        "energy_clean": (a.get("energy") or {}).get("clean"),
        "clean": a.get("clean"), "notClean": a.get("notClean"),
        "read_this": "built only (no physics run): 'did not settle' is expected here because nothing was stepped; the test verdicts are the kept runs below",
    }
    return {"ok": True, "ran": shown, "seconds": sec, "audit": trimmed, "error": ""}


def _tagged(obj, path=""):
    """Every number the recipe tags with is / src (SOURCED / OURS / GUESS / RECALLED), in file order."""
    out = []
    if isinstance(obj, dict):
        if "is" in obj and "src" in obj:
            val = {k: v for k, v in obj.items() if k not in ("is", "src")}
            out.append({"what": path or "(top)", "value": " ".join("%s %s" % (json.dumps(v), k) for k, v in val.items()),
                        "is": obj["is"], "src": obj["src"]})
            return out
        for k, v in obj.items():
            if k in ("words",):
                continue
            out += _tagged(v, (path + " > " if path else "") + k)
    elif isinstance(obj, list):
        for i, v in enumerate(obj):
            label = v.get("name") if isinstance(v, dict) and isinstance(v.get("name"), str) else str(i)
            out += _tagged(v, path + " > " + label)
    return out


def recipe_receipt(r, recipe, parts):
    slug = os.path.basename(r["file"])[:-5]
    kept, att = kept_runs(slug)
    try:
        in_kept = slug in json.load(open(os.path.join(ROOT, KEPT), encoding="utf-8"))
    except Exception:
        in_kept = False
    t = recipe.get("test") or {}
    ans = recipe.get("answer") or {}
    test = "test kind '%s': %s" % (t.get("kind", "?"), ans.get("how", ""))
    if isinstance(ans.get("key"), dict):
        k = ans["key"]
        test += " | key: %s (%s)" % (" ".join("%s %s" % (v, u) for u, v in k.items() if u not in ("is", "src")), k.get("is"))
    srcs, seen = [], set()
    for p in parts:
        s = p["source"]
        if s.get("name") and s["name"] not in seen:
            seen.add(s["name"]); srcs.append({"name": s["name"], "credit": s.get("credit", ""), "licence": chain.NO_LICENCE + " (a RECALLED source name in the parts list)"})
    size, mass = recipe.get("size") or {}, recipe.get("mass") or {}
    return {
        "name": recipe.get("name", r["name"]),
        "says": recipe.get("says", ""),
        "size": ("%s m (x, y, z) [%s: %s]" % (" x ".join(str(v) for v in size.get("m", [])), size.get("is"), size.get("src"))) if size else "",
        "mass": ("%s kg [%s: %s]" % (mass.get("kg"), mass.get("is"), mass.get("src"))) if mass else "",
        "numbers": _tagged({k: recipe[k] for k in ("size", "mass", "world", "parts", "joints", "test", "answer") if k in recipe}),
        "test": test,
        "kept": kept,
        "kept_attempt": att,
        "in_kept_list": in_kept,
        "untested": recipe.get("untested", []),
        "own_sources": own_sources(recipe),
        "partslist_sources": srcs,
        "sources_note": "own_sources = where THIS recipe's numbers come from (its src tags); partslist_sources = the parts list's source names for the pieces the words need (RECALLED, not fetched; may be for another family, see warnings)",
        "credits": CREDITS,
        "recipe_file": r["file"],
    }


def own_sources(recipe):
    """The recipe's own src tags, one line each, with what they back. 'as the front left leg' style repeats are folded in."""
    out, at = [], {}
    for n in _tagged({k: recipe[k] for k in ("size", "mass", "world", "parts", "joints", "test", "answer") if k in recipe}):
        src = (n["src"] or "").strip()
        if not src or re.match(r"^(as |mirror of )", src, re.I):
            continue
        if src not in at:
            lic, where = chain.licence_for(*re.findall(r"(https?://\S+|10\.\d{4,}/\S+)", src))
            at[src] = {"src": src, "is": n["is"], "backs": [], "licence": lic, "licence_where": where}
            out.append(at[src])
        at[src]["backs"].append(n["what"])
    return out


def preview_parts(recipe):
    tw = (recipe.get("test") or {}).get("weight")
    out = []
    for p in recipe.get("parts", []):
        out.append({"name": p.get("name"), "material": p.get("material"), "shape": p.get("shape"),
                    "axis": p.get("axis") or "", "size_mm": (p.get("size") or {}).get("mm"),
                    "at_mm": (p.get("at") or {}).get("mm"), "test_load": p.get("name") == tw,
                    "test_rig": p.get("kind") == "bench"})
    return out


# ------------------------------------------------------------------ the plugin's doors after the recipes: a shelf piece, then the bookshelf
def next_doors(res, heads, why, parts, notes, warnings):
    hs = set(heads) | {wordcore.stem(h) for h in heads}
    pieces = [p for p in parts if p["layer"] in ("pieces", "materials") and p["match"] == "real" and p["item"] in hs and p["hit"].endswith(".mjs")]
    if pieces:
        files = sorted({p["hit"] for p in pieces})[:4]
        imp = chain.import_check(files, LOCK)
        res["builder"].update({"kind": "shelf", "slug": os.path.splitext(os.path.basename(files[0]))[0], "file": files[0], "name": pieces[0]["name"],
                               "recipes_why": why, "why": "the typed word names %d shelf piece(s) (node bin/find.mjs, typed-word hits only)" % len(pieces),
                               "pieces": [{"name": p["name"], "file": p["hit"], "catalog_text": p["why"]} for p in pieces[:8]]})
        js = [i for i in imp if i["file"].endswith((".mjs", ".js"))]
        res["build"] = {"ok": bool(js) and all(i["ok"] for i in js), "ran": "; ".join(i.get("ran", "") for i in imp),
                        "seconds": round(sum(i.get("seconds", 0) for i in imp), 2),
                        "audit": {"imports": imp, "read_this": "import only: proves the module is there and loads, lists what it offers; nothing is stepped"},
                        "error": "; ".join(i["file"] + ": " + i["error"] for i in js if not i["ok"])}
        res["preview"] = {"kind": "none", "parts": [], "mesh_url": "", "units": "mm", "line": "a law/tool, not a shape"}
        res["receipt"].update({"name": pieces[0]["name"], "says": pieces[0]["why"], "test": "the piece's own test is on the bench (node bin/bench.mjs); not rerun here", "kept": [],
                               "own_sources": [{"piece": p["name"], "file": p["hit"], "src": p["why"], "licence": chain.NO_LICENCE, "licence_where": "", "licence_known": False} for p in pieces[:8]]})
        return True
    plans = [p for p in parts if p["layer"] == "bookshelf" and p["match"] == "real" and p["item"] in hs]
    if plans:
        res["builder"].update({"kind": "book", "slug": "bookshelf", "file": "lib/bookshelf/INDEX.json", "name": 'bookshelf plans for "%s"' % plans[0]["item"],
                               "recipes_why": why, "why": "the typed word is in %d plan name(s) on the bookshelf (node bin/find.mjs)" % len(plans),
                               "plans": [{"plan": p["name"], "link": p["hit"]} for p in plans[:12]]})
        res["build"] = {"ok": True, "ran": "node bin/find.mjs --in bookshelf " + plans[0]["item"], "seconds": 0,
                        "audit": {"read_this": "plans written for people, found on the shelf; nothing is built from them by this box"}, "error": ""}
        res["preview"] = {"kind": "none", "parts": [], "mesh_url": "", "units": "mm", "line": "plans in a book, not a built shape: open the page link"}
        res["receipt"].update({"name": res["builder"]["name"], "says": "", "test": "none: a plan is a drawing, not a test", "kept": [],
                               "own_sources": [{"plan": p["name"], "link": p["hit"], "licence": "public domain in the USA (Project Gutenberg; licence in lib/bookshelf/LICENSE-GUTENBERG.txt)", "licence_known": True} for p in plans[:12]]})
        return True
    return False


def build(q):
    q = (q or "").strip()[:200]
    notes, warnings = [], []
    empty_receipt = {"name": "", "says": "", "size": "", "mass": "", "numbers": [], "test": "", "kept": [], "untested": [],
                     "own_sources": [], "partslist_sources": [], "credits": CREDITS}
    res = {"q": q, "read": {"items": [], "unplaced": []}, "parts": [], "counts": {},
           "builder": {"kind": "none", "slug": "", "file": "", "name": "", "why": "", "others": []},
           "build": {"ok": False, "ran": "", "seconds": 0, "audit": None, "error": ""},
           "preview": {"kind": "none", "parts": [], "mesh_url": "", "units": "mm"},
           "receipt": dict(empty_receipt), "notes": notes, "warnings": warnings}
    if chain.load1() > MAX_LOAD:
        msg = ("not built: this computer is busy (1-minute load over %.1f). Try again in a minute, or raise the limit: "
               "BOX_MAX_LOAD=%d python3 onebox/build.py ..." % (MAX_LOAD, max(12, int(MAX_LOAD * 2))))
        warnings.append(msg); res["build"]["error"] = msg; res["build"]["busy"] = True; notes.append("nothing was read or built: the load check runs first")
        return res
    read, parts = read_and_parts(q)
    res["read"], res["parts"] = read, parts
    res["counts"] = {k: sum(p["status"] == k for p in parts) for k in ("shelf", "unproven", "look", "gap")}
    res["counts"]["unplaced"] = len(read["unplaced"])
    heads = [i["word"] for i in read["items"]]
    if not all_recipes():
        warnings.append("no recipe index in this copy (lib/recipes/recipe-index.json): the box can only find shelf pieces and plans")
    r, others, why = pick_recipe(heads)
    res["builder"]["others"] = others
    if r is None:
        res["builder"]["why"] = why
        if not (heads and next_doors(res, heads, why, parts, notes, warnings)):
            res["build"]["error"] = "no builder for this yet"
            hs = ", ".join('"%s"' % h for h in heads) or "this"
            warnings.append("no builder for this yet: none of the %d recipes, the shelf's pieces or the bookshelf's plans builds %s. No stand-in shape is drawn." % (len(all_recipes()), hs))
            warnings.append(chain.LOOKUP_WARNING)
    else:
        slug = os.path.basename(r["file"])[:-5]
        recipe = json.load(open(os.path.join(ROOT, r["file"]), encoding="utf-8"))
        res["builder"].update({"kind": "recipe", "slug": slug, "file": r["file"], "name": r["name"], "why": why})
        res["build"] = run_loader(r["file"])
        if res["build"]["ok"]:
            res["preview"] = {"kind": "parts", "parts": preview_parts(recipe), "mesh_url": "", "units": "mm",
                              "note": "box / rod / ball as the recipe states them (size, centre, axis); colours are a key per material name, not the look"}
        res["receipt"] = recipe_receipt(r, recipe, parts)
        named = set(wordcore.toks(_name_head(r))) | {wordcore.stem(t) for t in wordcore.toks(_name_head(r))}
        quals = [h for h in heads if h not in named and wordcore.stem(h) not in named]
        rw = _recipe_words(r)
        for qq in quals:
            if qq in rw or wordcore.stem(qq) in rw:
                notes.append('%s: the word is in this recipe\'s words, but the recipe is one fixed build; "%s" did not change any number in it' % (qq, qq))
            else:
                notes.append('%s: no %s version on the shelf; this is the plain %s as the recipe builds it. "%s" changed only the parts list' % (qq, qq, slug, qq))
        if res["preview"]["parts"] and any(p["test_load"] for p in res["preview"]["parts"]):
            notes.append("the preview includes the test's own load (marked test_load) because the recipe builds it as a part")
        notes.append("the plugin carries the recipes, not the studio's kept test runs: run the recipe's own test to get a verdict")
    notes.append("the parts list is the finder's answer (node bin/find.mjs): a typed-word hit is 'real', a same-meaning hit is listed as such; "
                 "the studio's parts-list reader (word families and a ladder of parts) is not in the plugin")
    notes.append("not checked here: the recipe's physics test is not run by the box (it only builds); sources are as the recipe and catalog write them")
    return res


if __name__ == "__main__":
    a = sys.argv[1:]
    if a:
        out = build(" ".join(a))
        print(json.dumps(out, indent=1))
        if out["build"].get("busy"):   # refused, not answered: exit 2 so a script or an agent knows to wait or raise BOX_MAX_LOAD
            sys.stderr.write(out["build"]["error"] + "\n"); sys.exit(2)
    else:
        print(__doc__)
