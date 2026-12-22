# Website validation

## September 17 final submission refresh

- The paper's final review (`paper/analysis/20260916_review.md` in the research
  checkout) confirms the eight-page submission and 300 physical trials.
- Imported all four physical CSVs after checking the paper provenance SHA-256s.
  Published fields omit trial/run paths and machine/user identifiers.
- Independent checks recompute the 10 method/regime success counts, pickup,
  Wilson intervals, continuous means and SEMs; successful-trial work uses its
  actual success denominator. No discarded trials or promotion of partial runs.
- Regenerated 14 SVGs with Matplotlib from numerical tables. Plot manifests
  bind input and output hashes. No paper plot images appear on the page.
- Updated the method to five keyboard-operable stages and explained current
  feedback, d + u alignment, the bounded transform, bootstrap, and separate
  NUDGE/NUDGE+ supervision. The diagram is explanatory, not an efficacy plot.
- Visual review: 1440px desktop and 375px mobile title, method and results;
  no page overflow. Existing synchronized replays and sandbox loading retained.
- Sanitized personal filesystem roots in two historical provenance copies;
  original source hashes retained. GitHub account links are the explicit user
  exception. Third-party licenses and scholarly attributions remain intact.
- `npm run build`, `npm test`, numerical/provenance checks passed. Browser
  checks passed: 90 on the normal host and 21 with the anonymous host's opaque
  sandbox policy (111 total), with no application errors. Results are in
  `browser-check.json` and `browser-anonymous-check.json`. Final mobile plot
  overflow checks passed at 1440, 1024, 768 and 375 pixels.
- Final PDF SHA-256: `007bea02863fffbcbd35c2415f981b63e2b4a7abc10547fb4ede23100a1894f6`.
- Deployment checks found the anonymous mirror serving new HTML alongside
  cached old JavaScript and results. Added a submission version to bundle,
  stylesheet, results and PDF URLs; unchanged replay geometry keeps its cache.

## Earlier validation history


## Anonymous host compatibility (September 15, 2026)

Observed directly at `https://anonymous.4open.science/w/nudge_website-2765/`:
the host sends `Content-Security-Policy: sandbox allow-scripts allow-popups
allow-forms allow-modals` and omits `Access-Control-Allow-Origin`. Chromium
blocked `app.js` as an ES module and all three fonts from origin `null`.
The replay stayed at its initial loading message; geometry downloads never
started. This is independent of the earlier normal-host bandwidth optimization.

The generated `site/app.js` is a classic IIFE bundle (esbuild 0.28.2). In an
opaque-origin sandbox, the asset loader uses generated classic scripts carrying
the same gzip payloads, then decompresses them with the browser API. Ordinary
hosts retain fetch/gzip and the older-browser fallback. Fonts use embedded
WOFF2 data in `site/style.css`. The font conversion retained all glyph names,
character mappings and horizontal advance metrics. No source replay values,
model coordinates, video frames, outcomes or research claims changed.

`scripts/browser-anonymous-check.js`: **18 checks passed**, using the observed
CSP header and no CORS permission on a local build. Covers all four paired
outcomes and final-frame hold, reversed methods, linked orbit, physical wrist
camera timing, variable-delay playback, results, fonts, no fetch/XHR, and one
default geometry request. No application errors. Report:
`docs/browser-anonymous-check.json`. The sandbox remains enabled throughout.

The anonymous mirror must sync the committed generated bundle and asset scripts
before this fix appears at its public URL; local policy emulation does not
prove the remote mirror has updated.

## Completed

Final browser run: **75 checks passed**, with zero page errors and zero HTTP failures. Summary: `browser-check.json`; runnable checklist: `scripts/browser-check.js`. Both methods have validated 3D replay, including after reversing the comparison.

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
The archived experiment was removed from this repository (see its history).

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
reproduced. Historical pilot reports remain; the pilot assets were removed in December 2026.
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

## ICRA paper and replay loading (September 15, 2026)

- (`paper.pdf` was removed in December 2026 until the arXiv version is out.)
- `paper.pdf` matched the anonymous eight-page `paper/venues/icra_2027/main.pdf`
  from the research checkout, built September 14, 2026. SHA-256:
  `3974dcb228a4fbc8f1d12a0385ae1a557a952087abbcb810f4d33d43deea9909`.
- Build generates deterministic gzip sidecars. `check_exports.py` decompresses
  every sidecar and compares it byte-for-byte with its source. No geometry,
  trajectory samples, joint values, outcome labels, or video frames changed.
- Model downloads and decoded buffers are shared between viewers. Matched
  trajectory files load in parallel. Automatic comparison selection no longer
  starts duplicate model initialization.
- Chromium CDP comparison on the local root site, cache disabled, 20 Mbps
  download / 40 ms latency, default pair 36006, immediate scroll to explorer:

  | Metric | Before | After |
  |---|---:|---:|
  | Total transferred resource bytes | 75,374,202 | 10,505,785 |
  | Geometry requests | 4 | 1 |
  | Final geometry response, seconds from navigation | 31.32 | 4.70 |
  | Both video responses complete, seconds from navigation | 2.42 | 1.27 |

  These are single-run local network-throttling measurements, not guaranteed
  GitHub Pages timings or measurements of the final rendered frame. Total
  transfer excludes the main HTML document. Real performance depends on browser,
  cache, GPU and network. Original uncompressed files remain as compatibility
  fallbacks; this fallback uses more bandwidth.
