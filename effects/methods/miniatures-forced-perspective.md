# Miniatures and forced perspective  (miniatures-forced-perspective, version 1, Dec 8 2026)
- Also called: models, scale models, forced perspective, false perspective.
- Batch / test status: 1 / NOT TESTED YET.

## What it does on camera
- A small model near the lens reads as big and far away.
- Things that move in a miniature are shot fast and played slow, so they move at full size.

## Why it works
- A pinhole camera sees only angles. An object of size s at distance d fills the same angle as one of size k*s at k*d. That is the forced-perspective part.
- Gravity does not scale. A model at scale 1:k falls its height in 1/sqrt(k) of the full-size time. So it is shot sqrt(k) times faster and played at normal speed (Froude scaling).

## The template
- The pinhole camera / central projection. A public-domain law of geometry (Alhazen, Book of Optics, 11th century, RECALLED).
- Froude scaling: William Froude, 1870s, ship-model towing tank work (RECALLED).
  - Public-domain law: keep U/sqrt(g L) the same, so time scales as sqrt(L).

## Shelf pieces
- Any shelf model made at a scale: touch.mjs boxes, stock pieces, materials.mjs.
- The three.js camera, with its fov and position.
- The engine's dt (World, simulateTo) for overcranking: shoot more frames, play them at 24.
- GAP: liquids and smoke do not scale by Froude alone. Surface tension and viscosity break it. Use bigatures, or treat it as a tell.

## Directions
1. Choose the scale 1:k. Build the model k times smaller, using the same shelf materials.
2. Forced perspective:
   - place the model at the distance where its angle matches the full-size object (d_model = d_full / k);
   - check its silhouette through the stage camera.
3. Motion:
   - run the sim at true size for the model;
   - take frames every dt_shoot = (1/24) / sqrt(k);
   - play them at 24 frames a second.
4. Depth of field: render with everything sharp (three.js default pinhole). Do not add blur that is sized for the model.
5. Lighting: one lamp, set back far enough that its falloff across the model matches the full-size scene.

## Dials and real numbers
- k: the scale.
- Overcrank factor sqrt(k). For example, k = 16 gives 4x, so shoot 96 frames a second for 24 (follows from Froude).
- Gravity stays 9.81 m/s^2.

## Tells
- Shallow focus makes a model read as a toy. Fix: keep everything sharp.
- Falls that are too fast. Fix: overcrank by sqrt(k).
- Water drops, smoke and dust that are too big. Fix: avoid them, or use the bigatures entry.
- Grain of the wood or texture that is too coarse. Fix: choose a finer material.

## The test
- Drop a pine box from 1.0 m (full size) and its 1:16 model from 0.0625 m.
- Shoot the model at 96 frames a second and play at 24.
- Measurement: the landing frame number in each.
- Pass mark: the two landing frames are within 1 frame of each other. Each fall time is sqrt(2h/g): 0.452 s and 0.113 s.

## Receipt fields
- `scale_k`
- `overcrank`
- `model_distance`
- `full_size_equivalent_distance`
