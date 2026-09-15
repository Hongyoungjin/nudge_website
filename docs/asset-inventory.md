# Asset inventory and open requirements

September 14, 2026. Paths prefixed `paper/`, `results/`, or `outputs/` refer to
the containing research checkout; they are internal provenance, not public URLs.

## Prepared inside this repository

- `assets/figures/`: nine current PNG figure previews, copied without changes.
  Editable publication sources remain in the research repository.
- `data/larp_larp_plus.json`: current frozen simulation comparison, preserving
  historical data keys. Map display names to NUDGE / NUDGE+ explicitly.
- `data/aloha_results.csv` and `aloha_results_provenance.json`: the completed
  120-trial physical banana study. Thirty trials per method; no new aggregation
  or experiment was run in this session.
- `data/aloha_rollout_frames.json`: source/selection information for the physical
  figure's three matched pairs.
- `assets/videos/aloha_banana_naive_xpos_r3_rep1.mp4` and
  `aloha_banana_nudge_xpos_r3_rep1.mp4`: original low-camera videos for pair (a),
  position (+9, 0) cm, yaw -30 degrees, repetition 1. Byte hashes match the
  paper's frame manifest. About 4.4 MB combined. These are selected qualitative
  examples: Naive pickup failure and NUDGE success.
- `assets/manifest.json`: hashes, sizes, and original paths for all copies.
- `preview/references/`: ignored captures from this session's reference browsing.

The original video files are untrimmed. Paper stills were cropped and aligned by
closure/lift stage; those frame numbers do not establish equal elapsed times.
Check recording timestamps before connecting video playback to physical telemetry.
FFprobe verified both copies as H.264/yuv420p, 640 by 480, 30 FPS. Durations
are 7.500 seconds (Naive) and 7.834 seconds (NUDGE).

## Located previous rollout-viewer data

These existing exports implement the conceptual data structure the user recalled:

```text
results/naive_bootstrap_comparison_20260824/viewer/
results/naive_bootstrap_latency_cases_20260824/viewer/
results/naive_chunk_diagnostics_20260824/viewer/
results/method_failure_diagnostics_20260824/viewer/
```

The inspected failure-diagnostic JSON contains `states`, `rawActions`,
`emittedActions`, `corrections`, `correctionNorms`, `actionIndices`, `execSteps`,
`frameQueries`, and `queries`. Its manifest gives FPS, case metadata, and video
paths. It also records a fitted normalized-command/displacement scale.

The original browser HTML/JS for these viewers was not found in the current
checkout. Preserve their research data in place; use them as an export-format
reference. Their historical phase-nudge/Hermite/other controllers are not current
NUDGE evidence. Do not migrate the whole diagnostic archive into this website.

## Current LIBERO assets need completion

Filesystem inspection found 100 nonempty HDF5 traces under the current NUDGE
variable-delay evaluation. No MP4 files were found under that frozen NUDGE result
root. The two smoke HDF5 files are empty. The inspected NUDGE+ motion-axis root
contains training caches, and the corrected RTC root contains no nonempty HDF5
or MP4 replay files. These are local-asset limitations, not missing paper results.

`larp/integrations/libero.py` records current state/EEF position, selected nominal
action, emitted action, full VLA chunk, chunk index, bootstrap flag, phase,
delay, and optionally video frames. Full arm joint positions and object poses
are not in that schema. Python in this shell lacks h5py, so the nonempty files'
contents were not decoded during this audit; their fields must be verified
before building an exporter.

For the selected public LIBERO replay examples, obtain:

1. Trace plus video for matched task/initial-state/seed/delay/checkpoint runs.
2. The trace-to-frame mapping, including reset/bootstrap frames and simulated FPS.
3. Full joint/gripper state and object poses or saved simulator states for exact
   articulated 3D replay; exact model/task assets and controller conventions.

The first recovery route is offline action replay in LIBERO: the current
evaluator writes `suite`, `task_id`, `seed`, and `init_state_id` alongside
`action_emitted`. Restore that task/initialization, reproduce reset settling and
environment action postprocessing, then execute the saved commands without
loading a VLA or NUDGE. Capture joints, grippers, object poses, and rendered
frames. Compare the replay's pre-action EEF/gripper state with `obs_state` at
every step; original videos provide an additional object-motion check where
available. Simulator/controller/version differences can cause divergence,
especially during contact. This route has now passed a full 92-frame replay check with MuJoCo 3.6.0: maximum EEF error 5.96e-8 m, maximum gripper error 1.84e-9 m, and matching success. See `libero-replay-validation.json`.

If new visualization recordings are needed, retain separate output paths and
label them as visualization reruns. Do not replace the frozen evaluation files
or treat reruns as additional headline evidence.

## Other publication inputs

- Author line stays anonymous. Do not copy author identities from other projects.
- Final anonymous host, paper/download URL, code-release URL, and citation metadata
  remain undecided. No public-release links should be invented.
- Source repository is private. Personal GitHub hosting and source provenance can
  disclose identity even when the heading says Anonymous Authors.
- Bundle font and robot-model license notices when those assets are introduced.
- Current simulator imagery used inside conceptual figures is illustrative;
  it is not a selected-head baseline comparison.

## September 14: matched historical LIBERO pair recovered

A complete nonempty-video inventory found 9,882 videos across older experiment
roots. The selected demo-pilot pair is under
`results/agreement_magnitude_overnight_20260826/`, Object task 8, seed 32002,
state 2, d16. Both 146/147-frame videos have corresponding action/joint traces.
The checkpoint SHA begins `3c2907fd`; METHOD_HANDOFF identifies it as the
historical all-suite demonstration pilot, distinct from final NUDGE.

`libero-pair-validation.json` records exact source paths/hashes, matching
execution settings, video/trace correspondence, and joint reconstruction error.
Public videos correct the original horizontal mirror. The original recordings
remain unchanged. This pair is explicitly labeled a pilot; the current NUDGE
Spatial replay remains separately available. Headline paper numbers are unchanged.

## Replacement: selected failure/success example

The default pilot pair now uses Object task 1, seed 25004, initial state 4,
d16: successful correction (121 frames) versus naive failure (280 frames).
The prior task-8 pair showed two successes. This is deliberately selected
qualitative evidence, with the earlier checkpoint label preserved.

The successful trace replays and its video matches saved RGB16 frames. Both
invocations agree on base policy, task, seed range, initial-state protocol,
bootstrap and execution mode; initial video RGB16 mean difference is 0.00022.
The naive HDF5 is truncated at exactly 1 MiB (its header declares 1,415,336
bytes), so the complete naive video is used without 3D telemetry. The matching
failure traces of all 20 candidates checked were likewise truncated.
Original result files remain unchanged. Updated hashes and checks are in
`libero-pair-validation.json`; the prior naive replay report is archived in
ignored `preview/previous-pair/`.

## Replacement with two complete traces

A broader HDF5 audit found 22 complete naive failure traces, all in the flat
Spatial trace directory under `agreement_magnitude_overnight_20260826`.
The other inspected roots included files truncated at 512 KiB as well as
1 MiB; nonzero size alone was insufficient. All datasets were decoded before
accepting a failure trace.

The default now uses Spatial task 1, seed 25003, state 3, d16: 114-frame
correction success and 280-frame naive failure. The matching corrector trace
identifies the earlier all-suite **path pilot**, checkpoint SHA
`e73c5e67c52014f7923bfe139911c22f248cbfb12dcc934c747fdf16bc2fa378`.
The viewer label identifies this variant. It is separate from final NUDGE
and the previously used step pilot. Both original videos match saved RGB16;
source hashes, matched settings and reconstruction checks are recorded in
`libero-pair-validation.json`. Both 3D replays are available again.

## Default selected for a clearer visible failure

The user chose Spatial task 5, seed 29000, initial state 0, d8 (0.4 seconds),
with the same historical LARP path pilot checkpoint. The successful correction
moves only the black bowl from the ramekin onto the plate. Naive transports
both objects together, leaving the bowl on the ramekin. The viewer adds this
explanation above the comparison videos. Both original videos and complete
traces were checked before selection (92 successful / 280 failed frames).
The updated pair report records source hashes and replay validation.

The selected naive trace is complete, but its stacked-object contact replay
drifts up to 2.72 mm at the EEF and fails the original 1 mm action-replay gate.
The original video still demonstrates the recorded failure. For the 3D view,
recorded arm/gripper joints drive robot geometry in a separate MuJoCo data
object; its FK EEF is checked independently against the recorded EEF. Object
poses come from approximate action replay. The viewer discloses that distinction,
and the report retains the failed free-replay gate rather than loosening it.

## September 15: final NUDGE comparisons replace the pilot in the viewer

Published user-selected gallery pairs 2, 4, 5 and 6: LIBERO Object seeds
36006, 39002, 39007 and 43001 at d12. Each has complete final NUDGE success
and naive failure traces with matching initial state and RGB16 image.
All eight action replays pass the original fidelity gate. Public assets use
`libero-object-SEED` names; source hashes, final checkpoint identity and replay
reports are in `libero-final-pairs-validation.json`. The exporter supports
`--output-root` for isolated regeneration; `publish_libero_pairs.py` checks and
copies selected assets. The UI now starts with pair 2, directly below the title,
and retains ALOHA within the same synchronized explorer. Duplicate hero ALOHA
videos are removed. Historical pilot descriptions above are superseded.

## Root publication layout

The deployable `public/` contents moved to the repository root without changing
any site-content bytes. The `.nojekyll` marker was removed so Pages applies the
configuration exclusions. The four vendor files are now tracked. Internal source tables
moved from `data/` to `assets/data/`; `data/` now contains only runtime page data.
Pages excludes the internal files through `_config.yml`. Existing source hashes
and historical replay reports still apply.
