# NUDGE project website

## Temporary landing page

`index.html` is currently a standalone holding page, with no research details,
PDF links, scripts, or external assets. This change has not been published.
The full page is preserved locally in the ignored file
`preview/research-index-before-holding-page.html` and in commit `6280876`.
Restore it with `git show 6280876:index.html > index.html`.

If publishing only the holding page, deploy **only `index.html`** to an empty
publish directory. The existing root deployment and standard build include
research files; changing the homepage does not hide their direct URLs or
remove earlier copies from repository history or mirrors.

Anonymous project page with synchronized camera recordings, measured ALOHA2
joint replay, validated LIBERO/Franka reconstruction, action chunks, correction
curves, and current paper results. All runtime assets live inside this directory.

## Run

```sh
cd website
npm ci
npm run build
npm run dev
```

Open **http://127.0.0.1:4173**. Setup requires Node and Python 3; the site itself
is static HTML/CSS/JavaScript. The local server supports byte-range requests for
video seeking. The repository root is the deployable website, including the
checked-in Three.js bundle. Relative URLs also work under `/nudge_website/`.
`npm run build` generates the classic browser bundle and embedded-font CSS in
`site/`, refreshes `vendor/`, and creates lossless `.gz` and `.js` copies of data
and geometry. It also creates an optional clean `dist/` export. Run it after
editing browser code, styles or replay assets; commit the generated files too.
Both viewers share model downloads. Ordinary hosts use gzip/fetch; sandboxed
anonymous hosts use classic script assets without needing CORS headers.

`paper.pdf` is the anonymous eight-page ICRA version, copied from
`../paper/venues/icra_2027/main.pdf` (September 17, 2026 final submission).

## GitHub Pages

In **Settings → Pages → Build and deployment**, select:

- Source: **Deploy from a branch**
- Branch: **master**
- Folder: **/ (root)**

The HTML, browser scripts, videos, data and renderer are committed at the root;
GitHub does not need to run npm. `_config.yml` includes `vendor/` (normally
excluded by Jekyll) and excludes source assets, internal evidence and development
files. There is no custom deployment workflow. After changing dependencies,
run `npm ci` and `npm run build`, then commit the refreshed generated files.

## Anonymous GitHub

The `/w/` host applies `Content-Security-Policy: sandbox allow-scripts
allow-popups allow-forms allow-modals` without CORS headers. The page therefore
uses a classic script bundle. In the sandbox, data and geometry load as gzip
payloads inside classic scripts, and WOFF2 fonts are embedded in the stylesheet.
All URLs stay on the anonymous host. No identified external asset host is used.
Refresh the anonymous repository after pushing so its website receives the new
`index.html`, `site/`, and generated data/model scripts together.

`scripts/browser-anonymous-check.js` tests a local build under the observed
sandbox/CORS policy. The original fonts are retained; WOFF2 conversion preserves
all glyphs, character mappings and advance widths. To regenerate a WOFF2 file,
use FontTools 4.65.0 with Brotli 1.2.0:

```python
from fontTools.ttLib import TTFont
font = TTFont('fonts/Lato-Regular.ttf', recalcTimestamp=False)
font.flavor = 'woff2'
font.save('fonts/Lato-Regular.woff2')
```

Repeat for Lato Bold and TeX Gyre Pagella. FontTools is only needed when changing
the fonts; ordinary builds use the checked-in WOFF2 files.

## Implemented

- Research-focused anonymous page, final ICRA PDF, interactive five-stage method,
  and 14 SVG plots regenerated from numerical data.
- Matched physical NUDGE/naive trials: four cameras each, shared robot-time
  playhead, frame stepping, speed control, simultaneous videos and robot
  replays, linked orbit, and ended-video hold.
- Orbitable ALOHA2 driven by measured arm/finger joints; measured tip history,
  nominal chunk through forward kinematics, and corrected-command endpoint.
  Robot base placement comes from the nominal model.
- Four synchronized final NUDGE / naive LIBERO Object comparisons: gallery
  pairs 2, 4, 5 and 6. Shared video/3D playhead, linked orbit, intervention
  magnitude and action chunks. Pair 2 is the default. The comparison appears
  immediately after the title; ALOHA remains in the experiment selector.
- The existing variable-delay Spatial replay remains a separate option.
  Reconstructed camera videos and exported agent-view cameras agree in orientation.
- Success/uncertainty under trained delays; both physical latency regimes with
  five methods; trial-level correction magnitude/cost; unseen delays and RTC
  composition; variable delays and a separate regularization ablation.
- Responsive views, keyboard controls, default-enabled orbit, offscreen pause,
  reduced-motion behavior, native-video and WebGL-failure fallbacks.

## Checks

```sh
npm test
```

Checks historical source hashes, all 300 final physical trials, plot provenance,
means/SEMs and Wilson intervals, exported geometry/data,
chunk references, result arithmetic, local links, and timeline boundaries.
`scripts/browser-check.js` is a runnable Playwright-tool function for the built
site at `http://127.0.0.1:4174/nudge_website/`. Review images are in ignored
`preview/`. See [validation](docs/validation.md).

[LIBERO validation](docs/libero-replay-validation.json): MuJoCo 3.6.0,
maximum EEF error **5.96e-8 m**, maximum gripper error **1.84e-9 m**, and matching
success. Replay validation does not add new experiment results to the paper.

## Selected final NUDGE comparisons

The default viewer uses **final NUDGE**, checkpoint SHA-256
`2fcc977731e0aa9cbc8752351dc0f4d5b3e28b71cd705eab0b059f7b49bf8347`.
All four pairs use LIBERO Object, delay 12 (0.6 seconds), execution horizon
12, the same base policy, seed, initialization, and bootstrap protocol within
that pair. NUDGE succeeds; naive runs 280 steps and fails.

| Gallery pair | Task | Seed | Initial state | NUDGE steps |
|---|---|---|---|---|
| 2 (default) | 2: salad dressing | 36006 | 6 | 115 |
| 4 | 5: tomato sauce | 39002 | 2 | 126 |
| 5 | 5: tomato sauce | 39007 | 7 | 127 |
| 6 | 9: orange juice | 43001 | 1 | 115 |

Both source traces decode fully. Camera videos, robot joints and object poses
are reconstructed from emitted actions. All eight replays meet the existing
1 mm EEF/gripper gate and reproduce the recorded outcome. They are selected
qualitative contrasts, not estimates of aggregate success. Source hashes,
checkpoint identity and numerical gates are in
[final pair validation](docs/libero-final-pairs-validation.json).

To reproduce, use `.cache/replay-venv/bin/python` and each source trace in that
report. Export both methods for each pair into the same isolated output root:

```sh
.cache/replay-venv/bin/python scripts/replay_libero.py TRACE --method nudge --output-root preview/final-nudge-taskTASK-seedSEED
.cache/replay-venv/bin/python scripts/replay_libero.py TRACE --method naive --output-root preview/final-nudge-taskTASK-seedSEED
.cache/replay-venv/bin/python scripts/publish_libero_pairs.py
```

Replace `TRACE`, `TASK` and `SEED` with the corresponding report values. Run
both exports sequentially per pair. Publishing verifies all four pairs before
copying public assets and creates a native-video fallback for JavaScript-disabled
browsers. It requires ffmpeg. The old pilot assets and validation reports remain
historical; they are no longer offered by the viewer. The separate variable-delay
Spatial example has no matched naive baseline.

## Archived Gaussian experiment

The Gaussian reconstruction was rejected for visual quality and removed from
all public pages, assets, and dependencies. The website uses camera recordings
and measured-joint mesh replay. Experiment files are retained locally under
`preview/gaussian-pilot/`; historical findings remain in
[the pilot report](docs/gaussian-pilot.md).

## Layout

```text
index.html    project page at the Pages source root
app.js, ...   browser scripts and styles
vendor/       checked-in Three.js browser bundle
models/, ...  deployable data, videos, fonts, figures and paper
scripts/      build, local server, checks, and offline exporters
docs/        design/evidence notes and reconstruction validation
assets/       frozen source copies and internal provenance manifest
data/         anonymous runtime replay and result data
assets/data/  frozen source result tables and internal provenance
dist/         ignored static build
preview/      ignored screenshots and reconstruction intermediates
.cache/       ignored isolated simulator runtime and dependencies
.venv/        ignored physical-model export environment
```

The browser does not use the parent research checkout. Re-exporting needs the
original recordings/model. From the research root:

```sh
website/.venv/bin/python website/scripts/export_robot.py --records outputs/real_world/evaluations/banana_cross_v2/20260914-042345-vs6_rff0 --model /path/to/mujoco_menagerie/aloha/aloha.xml
website/.cache/replay-venv/bin/python website/scripts/replay_libero.py results/demo_larp_frozen_energy_20260908/eval/variable/iid_train_grid/energy/traces/libero_spatial/profile_iid_train_grid/larp/traj/traj_8_seed44002.h5
website/.venv/bin/python website/scripts/check_reconstruction.py
```

LIBERO is pinned to `8f1084e3132a39270c3a13ebe37270a43ece2a01` in `.cache/LIBERO`;
its path config is local at `.cache/libero-config/config.yaml`. Replay dependencies
are in `scripts/replay-requirements.txt`; CPU torch wheels use the official
`https://download.pytorch.org/whl/cpu` index. Physical export used Python 3.8 and
MuJoCo 3.1.6. Faithful LIBERO replay uses Python 3.11 and the recorded MuJoCo 3.6.0.
No GPU or policy inference is needed for action replay. Exported assets are
already included, so these dependencies are unnecessary for viewing the site.

## Git and publication

Independent repository on `master`, origin
`git@github.com:Hongyoungjin/nudge_website.git`. The website is published through
GitHub Pages from `master / (root)`. Use `git -C website ...` from the research root; do not accidentally
add the nested repository as a gitlink or submodule.

Authors remain anonymous. Internal provenance and source paths are excluded
from the Pages build via `_config.yml`, and from the optional `dist/` export.
Citation metadata remains undecided. The manuscript and original experiment files were not edited.

Design: [guide](CODEX_PROJECT_WEBSITE_GUIDE.md),
[research summary/design](docs/design-plan.md), [asset inventory](docs/asset-inventory.md).

## Final submission data and figures

`data/physical-trials.csv` contains 300 anonymous trial rows (five methods,
two schedules, 30 trials per cell). `data/results.json` includes completed
LIBERO success counts, uncertainty, motion metrics and variable latency.
`data/ablation.csv` is the separate controlled study. Plot scripts never read
paper raster images. All figure/source digests are in `data/plot-manifest.json`.

To update from a finalized parent paper checkout:

```sh
python3 scripts/import_submission.py
# In a Python environment with Matplotlib and NumPy:
python scripts/render_plots.py
npm run build
npm test
```

The current plot export used Matplotlib 3.1.2. The renderer works from the
checked-in anonymous tables alone; importing a new paper is optional.
It generates `figures/results/*.svg` and `data/physical-summary.json`.
Ordinary `npm run build` does not require Matplotlib or the parent checkout.

The page retains anonymous authors. The only project identity link is the
GitHub account explicitly allowed for the anonymous wrapper. Personal checkout
paths in retained provenance have been sanitized; `assets/manifest.json`
preserves original-source hashes alongside hashes of the sanitized copies.
