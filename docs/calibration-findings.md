# Four-camera reconstruction: findings

The user confirmed that the four cameras are RealSense D405 units and that
calibration was not saved. The available trial files contain RGB video and robot
joint feedback, not depth frames or calibrated camera poses.

## What the hardware sources provide

The [ALOHA2 build guide](https://docs.google.com/document/d/e/2PACX-1vQAr4fcUgOcmp3efQvwHxh1ua9muOuepyQ8ih7F-zncDaT3aGLIm8sHigDQTf7RRtyo4cuMCJ-YMKL9/pub)
specifies centered fixed cameras with a 25° overhead mount and a 5.5° lower mount.
These are assembly specifications, not a measured extrinsic calibration of this
particular recording setup.

The [Menagerie ALOHA model](https://github.com/google-deepmind/mujoco_menagerie/tree/main/aloha/)
includes four cameras with simulated intrinsics matched to a D405. The local
model's camera definitions are preserved in `aloha-camera-priors.json`:
1.93 mm focal length, 3.896 × 2.140 mm sensor, 1280 × 720 model resolution,
fixed-camera poses, and wrist-camera attachment poses.
The recordings are 640 × 480. A different aspect ratio may indicate a different
sensor mode or crop; simply scaling these intrinsics would be an unverified
assumption. Mesh origin is not automatically the physical optical center.

The [RealSense projection documentation](https://dev.realsenseai.com/docs/projection-in-realsense-sdk-2-0/)
provides `get_intrinsics()` for a specific video stream profile, including focal
lengths, principal point, distortion model, and coefficients. If the same devices
are accessible, their factory intrinsics can still be read at the recorded
resolution. This does not recover camera-to-robot extrinsics. The
[device enumeration tool](https://github.com/realsenseai/librealsense/blob/master/tools/enumerate-devices/readme.md)
can report calibration; run `rs-enumerate-devices -c` on the camera host and save
its output with the serial-to-camera-name mapping. No device was accessed or
changed by this website work.

## Pilot performed

`scripts/check_reconstruction.py` decoded all 235 frames from each of the four
NUDGE videos. It tested SIFT matches and fundamental-matrix RANSAC for every
camera pair at frames 0, 70, and 140. Only 0–12 inliers survived per pair/sample.
The full counts are in `four-camera-diagnostic.json`.

This is a limited overlap diagnostic, not a full structure-from-motion failure
proof. Nevertheless, it does not establish a reliable four-camera reconstruction.
The wrist views move with the arms, objects move, and many surfaces have weak
texture. A single static reconstruction over all frames would mix these motions.
Recording timestamps align observation bundles; they do not prove simultaneous
exposure across cameras. The original recorder reported an encoder error for the
right wrist stream; full decode nevertheless yielded all 235 frames.

## Working result and remaining work

The website's orbitable physical robot is a measured-joint mesh replay. It is
not labeled as a Gaussian reconstruction. Nominal base placement is explicit.
Four real camera views and the action/correction timeline work without a
photogrammetric reconstruction.

For a trustworthy Gaussian scene: read each device's actual intrinsics; use CAD
poses as initialization; estimate fixed-camera extrinsics and wrist hand-eye
transforms against shared scene/robot landmarks; verify reprojection error on
held-out frames. Then reconstruct a masked static background, and separately
track moving objects. An additional static multi-view scan or depth capture
would make that substantially better constrained. A subsequent Gaussian pilot
is documented in `gaussian-pilot.md`. It estimates image-based poses and fits a
partial scene; it does not establish calibrated four-camera geometry.

Correction to the initial hardware diagnostic: the RTX 2080 Ti (11 GB) and
NVIDIA 570.133.07 driver work outside the command sandbox. Device isolation hid
the GPU and caused the earlier `nvidia-smi`/PyTorch failures. No driver repair
was necessary.

## Additional simulator reference

Reviewed [SimDataGenerator-ALOHA2](https://github.com/Narsimha-swamy/SimDataGenerator-ALOHA2)
at `fb730f32d61aa622cd1aeed403af227fe58953fc`: README, `aloha2/sim_env.py`,
`aloha2/constants.py`, and the ALOHA/scene MJCF definitions. Its four D405 camera
definitions match the local model's camera attributes exactly (full XML files
differ). The repository supplies scripted manipulation/data generation and
describes Real2Sim teleoperation as planned work in its README. It is useful as
an additional model/data-format reference, not as calibration of these videos.

Its gripper normalization constants differ from the physical fork. The website
therefore continues to use measured finger displacement directly rather than
copying that simulator's normalization. No code or assets from this additional
repository were substituted into the tested public viewer. The read-only
reference checkout is contained in ignored `.cache/SimDataGenerator-ALOHA2`.
