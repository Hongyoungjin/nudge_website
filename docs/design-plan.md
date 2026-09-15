# NUDGE: research story and website direction

Prepared September 14, 2026. This is a design proposal, not an implemented site.
Author presentation: **Anonymous Authors**, confirmed by the user.

## 1. The research in plain language

VLA models generate short sequences of robot commands. While a sequence is
being computed, the robot continues moving. Skipping the elapsed commands
aligns the sequence in time, but the remaining commands can still be wrong for
the robot's current state.

NUDGE corrects the selected command at each control step using compact current
feedback. The frozen VLA continues generating chunks. A small network predicts
bounded gains, offsets, and planar rotation around the nominal command, starting
from an exact identity transform. The training objective rewards agreement with
the target while penalizing unnecessary changes to the nominal action.

**NUDGE** learns from recorded demonstrations: query the frozen VLA offline at
an earlier frame, then align its stale command with a later observation and
expert action. **NUDGE+** uses the same architecture and objective, trained
separately on delayed-policy rollout states with fresh frozen-VLA targets.
Its drift filtering removes unreliable training tails offline.

The LIBERO head has 560,143 parameters. Its inputs are current state, selected
action, nearby chunk differences, five previous emitted actions, a small RGB
image and frame difference, phase, and delay. It uses no language or VLA hidden
features. The static initial chunk bypasses correction; subsequent chunks are
corrected at every step. There is no sparse intervention gate.

### What the current paper establishes

| Setting | Main observation | Scope |
| --- | --- | --- |
| LIBERO trained high delays | NUDGE 80.625%, NUDGE+ 82.50%, A2C2 80.25%, Naive 77.00% | 800 episodes per method, 40 tasks, d=12/16 = 0.6/0.8 simulated seconds |
| LIBERO efficiency | NUDGE has 38.5 times fewer head parameters and 12.9% lower executed-action jerk than evaluated A2C2 | Model comparison; shared-host timings are not end-to-end speedups |
| Unseen Spatial delays | NUDGE+ 74.7%, NUDGE 63.0%, Naive 63.3%, A2C2 64.0%, RTC 69.7% | 300 episodes per method, d=20/22/24 = 1.0/1.1/1.2 simulated seconds |
| RTC composition | RTC+NUDGE+ reaches 76.7%; improves RTC significantly, not NUDGE+ significantly | Base RTC+NUDGE reaches 67.7%; do not transfer the plus variant's success claim to base NUDGE |
| Physical ALOHA2 banana insertion | NUDGE 70.0%, A2C2 60.0%, RTC 56.7%, Naive 53.3% | 30 trials per method, 120 total, SmolVLA, d=e=25 |
| Physical intervention | NUDGE arm corrections are 35.5% smaller and correction time 60.2% lower than A2C2 | Measured wall-clock latency differs by method; RTC has the smoothest measured motion |

The current abstract and experiment section contain completed physical evidence.
The older handoff's physical-TBD wording is superseded by the September 14
figure-source README and frozen completed-study export.

### Scientific boundaries to preserve

- Present competitive correction, not universal superiority. Goal remains a
  weakness against A2C2; base NUDGE has limited extreme-delay success gains.
- NUDGE+ is a separately trained alternative, not a second stage or larger head.
- Distinguish correction magnitude, executed-action jerk, and physical joint
  jerk. Smaller corrections do not automatically imply smoother measured motion.
- The physical 70.0% is the highest observed result in one task, not a claim of
  statistically established superiority or multi-task hardware generalization.
- Physical d=25 is about 0.83 seconds at the reference 30 Hz; measured latency
  is 0.906–1.192 seconds across methods. Show both definitions clearly.
- Historical LARP display names and diagnostic videos cannot be relabeled as
  results of the selected NUDGE checkpoint without checking their provenance.

## 2. Visual direction: an editorial article with an interactive experiment

Use VAP's reading rhythm—short explanatory prose, large visuals, quiet rules—and
make the primary visual a working experiment explorer. The page should feel
precise and tactile. Motion should explain when a command becomes stale and
how it changes.

### Concrete visual choices

- **Surface:** warm off-white (`#F6F5F0`), near-black text (`#202827`), subtle
  gray rules. A charcoal explorer section provides one strong change of tone.
- **Method color:** muted teal, following the current result figure. Preserve
  gray Naive, blue A2C2, teal NUDGE, and terracotta NUDGE+ in charts; pair colors
  with labels and distinct line/marker styles. Verify final foreground contrast.
- **Typography:** an editorial serif for publication headings with a readable
  humanist sans-serif for prose and controls. Start with the licensed Pagella /
  Lato pairing demonstrated in VAP; use two families, self-hosted. Numeric
  labels use tabular figures, not another decorative font.
- **Grid:** 1240 px media maximum; about 700 px / 65 characters for prose.
  Desktop gutters 40 px, phone gutters 20 px. Use an 8 px spacing rhythm.
- **Title:** the full approved paper title, with NUDGE emphasized typographically.
  Keep the first visual in view on a typical laptop. No giant empty title screen.
- **Controls:** understated rectangular buttons and native selects/ranges.
  Keep figures and videos out of heavy cards. Small transitions around 150–200 ms.

The guide's editorial direction takes precedence over generic style-search
suggestions. The ui-ux-pro-max search returned an unsuitable neumorphic theme;
retain its readability and accessibility guidance, not that theme.

## 3. Page sequence

1. **Hero and physical teaser.** Approved title, Anonymous Authors, one-sentence
   contribution, available research links, and matched Naive / NUDGE banana
   clips. Caption: selected examples at the same nominal pose and repetition.
   Label playback as elapsed-time or stage-aligned; never silently mix them.
2. **Why skipping stale commands is insufficient.** A small interactive timing
   diagram marks observation, query delay, skipped prefix, selected action, and
   current state. Explain the correction before introducing architecture details.
3. **Explore a LIBERO rollout.** The main interactive section described below.
   Lead with one curated example; expose task/delay/method selectors progressively.
4. **How NUDGE works.** Wide paper pipeline, then a three-step explanation:
   select the delayed command, construct motion context, apply a bounded
   transform. Show demonstration versus rollout supervision with a simple switch.
5. **Evidence.** Trained-delay curves with suite selection and explicit sample
   counts, followed by unseen-delay/RTC results and the physical comparison.
   Static figures and accessible tables remain available.
6. **Why constrain the correction?** The separate deviation-penalty study,
   showing success, correction magnitude, and jerk. Clearly label its distinct
   training settings. No interactive retraining-weight slider implying live results.
7. **Abstract, limitations, resources.** Use the actual abstract; include concise
   limitations and verified citation metadata when available. Provide copyable
   BibTeX only after the anonymous release metadata is established.

## 4. The signature interaction: one time cursor, several views

Desktop concept:

```text
EXPLORE A ROLLOUT                 Task · Delay · Method
┌──────────────────────────────┬─────────────────────────────┐
│ recorded LIBERO video        │ orbitable scene / EEF path  │
│ baseline and NUDGE option    │ measured path + chunk       │
└──────────────────────────────┴─────────────────────────────┘
 correction magnitude  ────────╱╲──────────│───────────────
 query / chunk events   |          |      │       |
 Play  Previous  Next   ──────────────────●──────  2.40 s
                        observation age · selected index
```

The same cursor selects the video frame, recorded end-effector position, current
chunk and action index, and correction sample. Clicking a correction peak seeks
to that moment. The reader can step a frame or a chunk and inspect what changed.

Layer controls distinguish:

- measured end-effector path;
- the current nominal action chunk, with skipped prefix faded;
- the selected nominal action and the corrected executed command;
- correction vectors and magnitude, with bootstrap bypass explicitly marked.

Use `norm(emitted - nominal)` for a clearly labeled LIBERO command-space
correction magnitude. Translation, rotation, and gripper components have different
semantics; do not call this physical distance, force, or energy. Physical arm
correction panels use the paper's separate degree-based metric.

**Do not draw a fully corrected future chunk:** NUDGE predicts only the current
correction from current feedback. Future observed corrections can appear as a
recorded history, not as a plan available at query time.

Use real frame/timestamp alignment. LIBERO's simulation clock is 20 Hz;
physical replay uses recorded frame timing. Pair runs by task, seed/initial
state, method checkpoint, delay, and schedule. If one run ends first, hold its
last frame and label it ended. Never stretch clips to imply equal completion
times. Keep a separate labeled stage-alignment option for qualitative inspection.

## 5. Franka 3D: what to borrow from Tune to Learn

The reference's FR3 widget uses MuJoCo compiled to WebAssembly and Three.js,
with orbit controls and applied-force interaction. It also has trajectory replay
widgets. The transferable idea is interactive inspection tied to the explanation.

For NUDGE, prioritize **recorded replay**: an orbitable LIBERO scene, recorded
robot/object poses, and action overlays, synchronized with the original video.
Use the exact LIBERO Panda model and task assets, not the reference's FR3 model.
Changing the camera or visible layers does not change the recorded experiment.

The inspected trace schema records EEF pose and actions, but not full arm qpos or
object poses. EEF pose alone cannot identify a unique seven-joint Franka pose.
Therefore:

1. Start with the recorded video, measured EEF path, action components, and
   correction plot where the assets are available.
2. First try reconstructing joints and object poses by replaying the recorded
   emitted actions from the original task initial state. The evaluator records
   task, seed, and initial-state index. Reproduce its reset/settling sequence,
   action postprocessing, control rate, and simulator versions; compare each
   pre-action EEF pose and gripper state with the trace and check available
   video/object motion. Save reconstructed states and a fidelity report. Treat
   the result as faithful replay only after those checks pass. Otherwise obtain
   recorded full states or make a separately labeled visualization rerun. Reuse
   robot geometry with its license. This replay route is not yet validated.
3. A separate MuJoCo physics sandbox can follow if perturbation experiments are
   desired. It must be labeled interactive illustration; perturbing a recorded
   trajectory cannot show NUDGE's new response without running the actual policy.

Command-path integration also needs care: normalized LIBERO actions are not
positions in meters. The older viewer used a fitted command-to-displacement
scale. That produces an illustrative projected path, not a measured future
trajectory. Prefer measured EEF history plus command arrows until the exact
controller scaling and coordinate conventions are verified.

## 6. Implementation and interaction quality

### Physical ALOHA2: Gaussian scene with trajectory-driven replay

The user proposed reconstructing the four camera recordings as Gaussian splats
for an orbitable physical viewer. This is a feasibility direction, not a trained
reconstruction. Keep it synchronized with the same video/telemetry timeline.

The recommended first version combines a static reconstructed workspace with
the ALOHA2 robot model driven by measured joint feedback. Reconstruct or model
stationary fixtures separately; track the manipulated object independently.
Do not infer successful grasp or rigid attachment from gripper closure alone.
Moving objects and robot links must be masked out of static-scene reconstruction
to avoid baking multiple poses into the background.

Ordinary static 3D Gaussian splatting does not represent a whole moving rollout.
Dynamic reconstruction requires time-varying geometry/appearance or separately
tracked rigid components. Four cameras do not guarantee enough simultaneous
coverage of contact, occluded fingers, or unseen surfaces for unrestricted views.
Start with a short grasp-and-lift segment and a limited supported viewing range.

Audit of the selected NUDGE physical clip found high, low, left-wrist, and
right-wrist RGB videos, all decodable at 640x480 with 235 frames. Its recording
manifest contains a right-wrist encoder-exit error despite those successful
decode checks; retain the error and perform timing/content checks before use.
The observation stream contains 14-D state and left/right named joint feedback
with ROS timestamps. Camera exposure timestamps, depth, and intrinsic/extrinsic
calibration were not present in the inspected observation records. MP4 duration
is 7.834 seconds, while the observation receipt span is about 9.347 seconds:
frame-indexed 30 FPS playback is not the actual recorded wall-clock timeline.

Required calibration covers lens intrinsics/distortion, fixed-camera poses,
both robot bases in one workspace frame, and wrist-camera mounting transforms.
Measured joint trajectories plus calibrated kinematics can then determine the
moving camera poses. Corresponding frame indices are observation bundles, not
proof of simultaneous exposure. Estimate/check temporal offsets from visible
motion if camera timestamps cannot be recovered.

Before fitting splats, verify multi-view reprojection of robot/scene landmarks.
Evaluate a short reconstruction against an excluded view or unused capture,
checking gripper geometry, object position, and contact transitions. If coverage
is insufficient, a separate static workspace/object scan can improve appearance,
but does not provide missing historical motion. Preserve original video as the
evidence view and label reconstructed/proxy geometry explicitly.

Primary references: [3DGS input pipeline](https://github.com/graphdeco-inria/gaussian-splatting),
[Dynamic 3D Gaussians](https://dynamic3dgaussians.github.io/),
[OpenCV hand-eye calibration](https://docs.opencv.org/3.4.15/d9/d0c/group__calib3d.html),
and [Spark rendering](https://sparkjs.dev/docs/overview/).
Spark supports mixing splats and meshes in Three.js; reconstructing the scene
and exporting animated data remain separate work. Three.js is now installed for mesh replay. The later gsplat GPU pilot was rejected for visual quality and removed from the public site; docs/gaussian-pilot.md preserves the historical findings.

Start with static HTML, CSS, and ES modules. VAP already demonstrates this is
sufficient for an interactive scientific article. Use native video/range controls
and SVG plots; lazy-load Three.js only when articulated replay is added. No
backend, application router, UI kit, or state-management framework is needed.

Use a single playback clock. Seeking updates every view; buffering pauses the
comparison. Load only selected episode data and videos. Avoid embedded base64
video. Show poster frames immediately, reserve media dimensions, and pause when
offscreen or in a hidden tab.

On phones, keep the same playhead while switching between Video, Trajectory,
and Correction views. All controls work with touch and keyboard. Provide named
buttons, visible focus, adequately sized hit areas, direct chart labels, a text
summary/data table, reduced-motion behavior, and static fallbacks without WebGL.
Do not capture page scroll to manipulate the 3D view without explicit interaction.

### Build order and acceptance

1. Implement and visually review the hero plus first explanation at 1440,
   1024, 768, and 375 px before extending the visual system.
2. Deliver one faithful video/timeline/correction example before adding a gallery.
3. Add current figures, tables, method content, and resources.
4. Add articulated Franka replay when the state-data requirement is met.
5. Check browser console/network errors, time synchronization, keyboard seeking,
   buffering/end behavior, reduced motion, WebGL fallback, and mobile overflow.
   Test serving under `/nudge_website/` as well as at a local root.

## Sources reviewed

- Current `paper/sections/00_abstract.tex`, `01_introduction.tex`,
  `03_method.tex`, `04_experiment.tex`, `05_limitations.tex`, `06_conclusion.tex`;
  the current main wrapper includes 00–04 and 06.
- `paper/figure_sources/README.md`, current figures, `larp_larp_plus.json`,
  `aloha_results.csv`, and physical result/frame provenance.
- [VAP website source and design notes](https://github.com/Hongyoungjin/vap_paper/tree/master/website):
  inspected README, stylesheet, and repository layout. Serif/sans typography,
  warm paper surface, broad visuals, native timeline, and progressive mobile views.
- [Previous LARP page source](https://github.com/Hongyoungjin/larp.github.io/blob/master/index.html):
  inspected content and markup. Its historical claims and mismatched-delay teaser
  are unsuitable for the new evidence presentation.
- [Tune to Learn](https://younghyopark.me/tune-to-learn/) and its
  [FR3 widget](https://younghyopark.me/tune-to-learn/static/assets/mujoco_fr3_widget.html):
  inspected the rendered page and widget source. Reference only; no third-party
  implementation or robot assets were copied.
