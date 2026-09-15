# Website validation

## Completed

Final browser run: **72 checks passed**, with zero page errors and zero HTTP failures. Summary: `browser-check.json`; runnable checklist: `scripts/browser-check.js`. Both methods have validated 3D replay, including after reversing the comparison.

- `npm run build`: refreshes checked-in `vendor/` and copies an explicit allowlist of root site files into optional `dist/`.
- `npm test`: source hashes, completed 120-trial coverage, public geometry,
  videos, action indices/chunks, timeline boundaries, results, links, anonymous data.
- Browser checks on the `/nudge_website/` build path: exact frame mapping at
  4.5 robot seconds, all four cameras retaining the playhead, comparison endings,
  play/pause/step/keyboard seek, zero naive correction, default-enabled keyboard orbit and two-way linked comparison cameras,
  all five result-suite views, supervision switch, 1440/1024/768/375 layouts,
  no-JavaScript native video fallback, WebGL failure fallback, reduced motion.
- Full 92-frame LIBERO replay matches the recorded state and success;
  `libero-replay-validation.json` contains numerical errors and versions.
- All 235 frames decode in all four NUDGE camera recordings. The cross-camera
  feature matching pilot is recorded in `four-camera-diagnostic.json`.

- The four selected final NUDGE LIBERO comparisons are the default experiment,
  starting with salad dressing seed 36006. All four pair switches are checked
  for correct videos, two 3D replays, shared clock and shorter-rollout hold.
  The explorer precedes the idea section; duplicate ALOHA hero clips are removed.
  Switching from physical naive to the variable-delay option selects NUDGE. Matched physical methods open together with two
  camera videos and two orbitable robots. Both remain visible on mobile.
- Visually checked the reconstructed video against the agent-camera 3D view:
  cabinet left, bowls and plate right, with corresponding robot placement.
  Fixed the exporter's horizontal mirror and exported the MuJoCo agent camera.

## Local review

The Gaussian pilot was removed from the public site at the user's request.
Its 11 browser checks are historical records only. The current build excludes
its viewer, scene assets, Spark dependency and experimental test command.
The archived experiment and its limitations remain in `gaussian-pilot.md`.

Performed a local adversarial self-review; no external review agent was used.
Research code/results/manuscript remain untouched. Exporters only read research
records and write website assets. Public records omit source paths, hostnames,
personal author metadata, and absolute timestamps. Success rates come from
frozen manuscript exports; replay outputs are not added to headline evaluations.
Future corrected chunks are not fabricated. Uncalibrated model poses and
camera reconstruction are explicitly distinguished from physical recordings.

## Limits

The current default comparisons use the final NUDGE checkpoint: Object d12,
tasks/seeds (2,36006), (5,39002), (5,39007), (9,43001), corresponding to review
gallery pairs 2, 4, 5 and 6. The publisher decodes all source datasets, checks
checkpoint provenance, matching invocations and initialization, emitted actions,
and every replay gate before copying assets. All eight replays reproduce the
recorded outcomes within the original 1 mm EEF/gripper limits. See
`libero-final-pairs-validation.json` for exact metrics. The camera videos are
reconstructed; the UI labels them accordingly. The source traces do not include
arm-joint arrays; exported joint values come from the validated simulation.

The diagnostic ketchup pair 3 is excluded because its recorded success was not
reproduced. Historical pilot assets/reports remain but are no longer selectable.
The separate variable-delay Spatial example still lacks a matched naive trace.
None of these selected qualitative examples changes the paper's results.

Desktop/mobile checks use Chromium, not physical mobile devices or Safari.
GPU rendering is browser-side; a video fallback remains available. Browser
material colors simplify source textures; reconstructed videos retain textures.
Physical camera timestamps refer to recorded observation bundles, not measured
simultaneous sensor exposure. The experimental Gaussian fit is a partial static
scene with estimated poses, arbitrary scale and visible motion artifacts; it
does not provide calibrated four-camera reconstruction or measured 3D object
motion. The site is pushed to origin; Pages publishes the repository root.

## Root deployment migration (September 15)

All 95 site-content files, including the generated Three.js bundle, were verified
byte-identical before and after moving from `public/` into the repository root.
The old `.nojekyll` marker is removed at the root so Pages honors the exclusion
rules; the optional clean `dist/` export keeps its own marker.
Internal source data moved to `assets/data/`, preserving its source hashes.
`_config.yml` excludes internal/development directories and explicitly includes
`vendor/`. The custom Actions workflow was removed in favor of branch deployment
from `master / (root)`. Exporters, asset checks and the local server use the root
layout; isolated replay intermediates retain their `public/` subdirectories.
