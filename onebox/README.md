# The one box (Studio 56)

Type a thing, press Build: the shelf answers, or says plainly that it has nothing for it. Nothing is drawn in as a stand-in.

```bash
python3 onebox/server.py              # then open http://127.0.0.1:8756/ (Ctrl-C stops it; BOX_PORT=8757 for another port)
python3 onebox/build.py "rustic chair"    # the same answer as JSON, without the page
```

Needs Python 3.8 or newer (standard library only: no pip packages) and Node 20 or newer on PATH. It works offline, answers only
127.0.0.1, builds one thing at a time, and writes nothing but a lock file in the system's temp folder. On Windows use `python` or `py`
for `python3`.

**Busy computer.** The box builds only when the 1-minute load average is at or under a limit: by default 1.5 x the CPU count (at
least 6). Over it, `build.py` prints `"error": "not built: this computer is busy ..."` (with `"busy": true`) and exits with code 2;
the page shows the same line. Wait a minute, or raise the limit for one run: `BOX_MAX_LOAD=24 python3 onebox/build.py "rustic chair"`
(the same variable works for `server.py`; Windows has no load average, so there it never refuses).

What you see, top to bottom:
1. **The parts list**: what the shelf has for each typed word (the finder, `node bin/find.mjs`, through the synonym list).
2. **The build**: which builder took the word. A recipe from `lib/recipes/` whose own name has the word (or a same-meaning word) is
   built by the studio's loader (`node onebox/load.mjs <recipe.json>`: bodies, joints and the loader's audit; the physics test is
   not run). With no recipe, a shelf piece named by the word is loaded (import only), or the bookshelf's plans are listed. With
   nothing, one line: "no builder for this yet".
3. **The preview**: the recipe's own parts in 3D (drag to turn). Colours are a key per material, not the look.
4. **The receipt**: every number the recipe tags as SOURCED / OURS / GUESS / RECALLED, with its source; the test the recipe was made
   for; what is NOT tested.

The JSON the page reads (`GET /api/build?q=<text>`): `q`, `read` (items, unplaced), `parts`, `counts`, `builder` (kind recipe | shelf |
book | none, slug, file, name, why, others), `build` (ok, ran, seconds, audit, error), `preview` (kind parts | none, parts), `receipt`,
`notes`, `warnings`.

Known limits, said plainly: the studio's own parts-list reader (word families and a ladder of parts) and its kept test runs are not in
the plugin, so the parts list here is the finder's answer and no recipe shows a kept verdict. A quality word ("rustic") never picks
the builder; the box says when it changed nothing.
