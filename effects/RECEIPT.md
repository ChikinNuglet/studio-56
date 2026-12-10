# THE RECEIPT (every effect leaves one)
- A receipt is one JSON file kept beside the effect's frames.
- A receipt is plain facts. It says what was done and what was NOT checked.
- No field may be left out. Write "none" or [] rather than leave a field out.

## Fields
| field | what goes in it |
|---|---|
| `effect` | a short name of the shot |
| `date` | the date it was made |
| `seats` | `{ builders: [..], checker }` |
| `verdict` | `"PENDING"` before the checker has looked; then the checker's word `"PASS"`, `"FIX"` or `"FAIL"`, plus one line |
| `methods` | a list, one item per method used, in the order applied (see below) |
| `shelf` | a list of `{ file, calls: [..] }`: every shelf piece used |
| `materials` | a list of material names, exactly as they are written in materials.mjs |
| `camera` | `{ rig, type, fov_deg, position, lookAt, locked, exposure, white_balance, tone }`. If camera.mjs was not applied, say so as a GAP |
| `subject` | `{ model, changed: false, doubles: [..] }`: the main subject's own model file, never changed; any double is a separate prop |
| `numbers` | the measurements the method's test asks for, each `{ name, value, unit, pass_mark }` |
| `gaps` | missing shelf pieces met while making the effect |
| `not_checked` | a list of plain sentences (rule 12) |
| `files` | the scripts and outputs |

Each item in `methods` has these fields:
- `slug`;
- `version`;
- `status_at_use` (`TESTED` or `NOT TESTED YET` plus the test that was run);
- `template`: `{ source, author, year, where, version, licence, recalled: true/false }`;
- `dials`: the method's numbers as used.

## Example
This is the first test, filled the way the BUILDER should. The numbers are placeholders until the bake runs.
```json
{
  "effect": "a block figure crumbles and builds itself back",
  "date": "2026-12-08",
  "seats": { "builders": ["WRITER", "BUILDER"], "checker": "CHECKER" },
  "verdict": "PENDING",
  "methods": [
    { "slug": "stop-motion-go-motion", "version": 1, "status_at_use": "NOT TESTED YET -> this run is its test",
      "template": { "source": "the stop trick (substitution splice)", "author": "Georges Melies", "year": "c.1896", "where": "Melies's films", "version": "n/a", "licence": "public domain method", "recalled": true },
      "dials": { "camera_moves_between_swap": false, "swap_frames": [24, 96] } },
    { "slug": "crumble", "version": 1, "status_at_use": "NOT TESTED YET -> this run is its test",
      "template": { "source": "Detailed Rigid Body Simulation with Extended Position Based Dynamics", "author": "Mueller, Macklin, Chentanez, Jeschke, Kim", "year": 2020, "where": "SCA 2020", "version": "as built in rigid.mjs", "licence": "rigid.mjs MIT (method from the paper)", "recalled": false },
      "dials": { "knock": "pine ram down a pine ramp, released by gravity", "substeps": 20, "rerun_substeps": 40, "cube_m": 0.1 } },
    { "slug": "reverse-footage", "version": 1, "status_at_use": "NOT TESTED YET -> this run is its test",
      "template": { "source": "reverse motion (film run backwards)", "author": "Lumiere company", "year": "1896", "where": "Demolition d'un mur, shown backwards", "version": "n/a", "licence": "public domain method", "recalled": true },
      "dials": { "dt": 0.041667, "frames_reversed": "all crumble frames" } }
  ],
  "shelf": [ { "file": "stock/touch.mjs", "calls": ["touchWorld", "floor('pine')", "box"] }, { "file": "physics/src/rigid.mjs", "calls": ["via touch.mjs"] } ],
  "materials": ["pine", "cotton velvet"],
  "camera": { "rig": "three.js PerspectiveCamera", "type": "side-on", "fov_deg": 30, "position": [0, 0.8, 4], "lookAt": [0, 0.8, 0], "locked": true, "exposure": "fixed", "white_balance": "off", "tone": "three.js toon; camera.mjs not applied (GAP)" },
  "subject": { "model": "the model file of the subject", "changed": false, "doubles": ["pine block double, separate prop"] },
  "numbers": [ { "name": "mass-0 bodies other than floor, ramp, stop", "value": 0, "unit": "count", "pass_mark": "0" },
               { "name": "standDrift before the knock (0-0.5 s)", "value": null, "unit": "mm", "pass_mark": "< 1" },
               { "name": "pile centroid, substeps 20 vs 40", "value": null, "unit": "cube sides", "pass_mark": "< 0.5" },
               { "name": "swap diff outside silhouettes", "value": null, "unit": "px", "pass_mark": "0" } ],
  "gaps": ["the digit cut and ink fill are drawn as an inset face, not simulated", "camera.mjs not applied in the page"],
  "not_checked": ["stills only, no video", "the ink fill is not simulated"],
  "files": ["test/bake.mjs", "test/frames-20.json", "test/frames-40.json", "test/stills.html", "test/shoot.py", "test/stills/checks.json"]
}
```
