# Gaussian reconstruction pilot — archived

**Decision:** rejected by the user for poor visual quality. Removed from the
public website and build. Public viewer files and experiment scripts are preserved
under `preview/gaussian-pilot/archive/` at their former relative paths. The run
commands and browser checks below describe the historical experiment.

This is a local visualization experiment using the existing NUDGE banana trial.
It does not change the paper, research results, or measured-joint replay.

## Camera recovery

`scripts/gaussian_pilot.py` samples 30 frames: 24 left-wrist frames, four
right-wrist frames, and one frame from each fixed camera. It runs CPU SIFT,
exhaustive guided matching, and incremental COLMAP reconstruction. Intrinsics
are initially unknown, shared per camera folder, and estimated with the
SIMPLE_RADIAL model. Initialization uses at least 50 inliers and 8° triangulation
angle; COLMAP may internally relax its initialization thresholds on retries.

The largest recovered component contains **10 left-wrist frames and 370 sparse
points**. Mean reprojection error is **0.800 pixels**, with mean track length
3.78. The other three cameras do not register in this component. Four smaller
components also cover only the left wrist. The diagnostic report is retained in
`preview/gaussian-pilot/sfm-report.json`.

Before fitting, a support check excludes frames 0, 10 and 20: they retain only
12, 16 and 0 triangulated observations respectively. Frame 20 faces away from
every initial point. Seven images (170–230) pass the minimum 30-observation
gate; points must occur in at least two accepted images. The initial unfiltered
fit is preserved in `preview/gaussian-pilot/unfiltered/` (64,500 Gaussians,
16.11 dB withheld-view PSNR), but is not used by the webpage.

These errors measure agreement with fitted image features; they do not establish
physical accuracy. The robot and objects move, and the reconstruction does not
mask their motion. Repeated visual texture, weak parallax and limited overlap
can produce misleading geometry even with small reprojection error. The
nominal CAD camera priors were reviewed but **were not used in this fit**.

## Fitting and validation

The input is the largest undistorted COLMAP component, resized to 320 × 240.
The GPU fitter uses [gsplat 1.4.0](https://github.com/nerfstudio-project/gsplat/tree/v1.4.0),
PyTorch 2.4.1+cu118, and the RTX 2080 Ti. It optimizes Gaussian centers, rotations,
anisotropic scales, opacity and view-independent RGB with L1 image loss and
gsplat's default split/duplicate/prune strategy. Camera poses stay fixed.

Frame 190 is withheld **from Gaussian fitting only**. It participated in camera
estimation and sparse triangulation, so its PSNR is an appearance check, not a
fully independent held-out reconstruction test. Six images train the Gaussians.
The run uses a fixed random seed, a 100,000-Gaussian guard, and saves a standard
binary PLY. Inspect the actual/rendered image pairs before judging its quality.

An earlier 100-step CPU smoke fit using
[OpenSplat](https://github.com/WebODM/OpenSplat) at commit `687cc91` completed
at quarter resolution (validation PSNR 13.68 dB). Its output remains in preview/;
the experimental webpage uses the subsequent GPU fit.

### Final filtered run

- 354 initial points → **48,755 Gaussians**, 4,000 fitting iterations.
- RTX 2080 Ti: **14.75 seconds** for fitting, excluding installation/build/SfM.
- Withheld fitting image (frame 190): **16.85 dB PSNR**, L1 0.0751.
- Sample training image (frame 170): **24.83 dB PSNR**, L1 0.0260.
- Seven accepted camera poses; six training images; no other camera connected.
- Exported PLY: approximately 3.2 MiB, plus camera metadata and comparison JPEG.

The rendered scene is recognizable but visibly distorted. Fitting works
technically; this result is not ready to represent a faithful four-camera
workcell reconstruction. Large viewpoint changes expose floating fragments and
missing surfaces. It remains a clearly labeled experimental page.

Detailed measurements: `gaussian-fit-report.json`, `gaussian-sfm-report.json`.
The webpage passes 11 browser checks (`gaussian-browser-check.json`), including
view selection, keyboard orbit, a stable viewport, mobile layout and fallback
behavior. `scripts/check_gaussian.py` verifies the binary payload, finite values,
quaternion normalization, rigid camera transforms and train/validation separation.

## Reproduce locally

All working data and compiler caches are under ignored `preview/` and `.cache/`.
The existing venvs separate Python 3.11 COLMAP from the existing Python 3.8 CUDA
PyTorch. Reuse the installed torch; avoid replacing its CUDA runtime.

```sh
# Run from website/. The script refuses to overwrite an existing database.
.cache/replay-venv/bin/python scripts/gaussian_pilot.py

export CUDA_HOME="$PWD/.cache/cuda-11.8"
export PATH="$CUDA_HOME/bin:$PWD/.venv/bin:$PATH"
export TORCH_CUDA_ARCH_LIST=7.5
export TORCH_EXTENSIONS_DIR="$PWD/.cache/torch-extensions"
export MAX_JOBS=2
.venv/bin/python scripts/fit_gaussians.py --iterations 4000
.cache/replay-venv/bin/python scripts/gaussian_pilot.py --export
python3 scripts/check_gaussian.py
npm run build
```

The fitter refuses to overwrite an existing `gpu-splat.ply`. In the Codex
sandbox, GPU device access requires an approved command outside the sandbox.
The NVIDIA driver is healthy; no driver or system CUDA installation was changed.
CUDA compiler packages 11.8.89 were unpacked from NVIDIA's conda channel into
`.cache/cuda-11.8`. The build uses the already installed CUDA 11.8 PyTorch.

Viewer: `public/gaussian.html`, `public/gaussian.js`, pinned Spark 2.2.0 and
Three.js 0.180.0. The standard Gaussian PLY is rendered as anisotropic splats.
The page explicitly labels missing coverage, arbitrary scale, moving-content
artifacts, and absence of registration to measured robot coordinates. Scene
loading is opt-in, with a static comparison fallback and keyboard controls.

## Next useful capture

A slow multi-view scan of the stationary workcell, saved D405 intrinsics and
fixed/wrist extrinsics, and depth would constrain geometry far better. A static
background Gaussian scene could then accompany the measured-joint robot mesh;
moving manipulated objects need separate reconstruction/tracking.
