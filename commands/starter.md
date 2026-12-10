---
description: Load the Studio 56 starter blueprint (a nailed wall shelf) into this project in one step, run its real-world test, and walk through it
---

Run this from the project folder:

```bash
node "${CLAUDE_PLUGIN_ROOT}/bin/starter.mjs"
```

Then, using the `studio-56` skill, tell the user in a few plain lines what just happened:
1. the piece it made (`studio56/wall-shelf.mjs`) and what it is built from (shelf pieces only),
2. its test: just under the Wood Handbook line it holds, just over it the nails pull out, in pine and in oak,
3. its blueprint (`studio56/blueprints/furniture/wall-shelf.md` + `.svg`),
4. that it is on the project's shelf and linked to the synonym list (a search for "ledge" finds it).

Offer one next step that changes a single dial (oak instead of pine, three nails, a heavier load) and reruns the test.
If the user asks for something new instead, build it with the skill's method and put it on the shelf the same way.
Follow the skill's rule throughout: build it inside the studio from its own materials and physics, piece by piece; never generate,
fake or animate anything; outside data is only the answer key.
