"""Re-render the LIBERO replay videos of the site at 1024 x 1024 from the recorded action traces.

  LIBERO_CONFIG_PATH=$HOME/.libero PYTHONPATH=third_party/LIBERO MUJOCO_GL=osmesa python scripts/render_libero_hires.py OUT_DIR [--only NAME ...] [--limit N]

Same replay as scripts/replay_libero.py (same reset, seed, initial state, ten idle steps, delta controller, recorded
`action_emitted`), same agentview camera and frame count. Frames are rendered at 2x and averaged down to 1024 for clean
edges. Each replay must pass the fidelity gate of replay_libero.py: end effector error and gripper error at most 1 mm
against the trace, and the replayed success equal to the recorded one. Writes OUT_DIR/<name>.mp4, .jpg (first frame) and
<name>.report.json, with the file names the site uses in videos/. Physics does not depend on the render size.
"""
import os
import argparse
import json
import subprocess
import sys
import time
from pathlib import Path

import cv2
import h5py
import numpy as np
import torch
from libero.libero import benchmark, get_libero_path
from libero.libero.envs import OffScreenRenderEnv

REPO = Path(os.environ['NUDGE_REPO'])  # checkout that holds the recorded traces
NUDGE = REPO / 'results/demo_larp_frozen_energy_20260908/eval/trained/libero_object/energy/traces/libero_object/d12/larp/traj'
NAIVE = REPO / 'results/demo_larp_sparse_spectral_20260830/eval/confirm/libero_object/naive_async/traces/libero_object/d12/naive_async/traj'
PILOT = REPO / 'results/agreement_magnitude_overnight_20260826/traces/libero_spatial/d8'
JOBS = {}
for task, seed in [(2, 36006), (5, 39002), (5, 39007), (9, 43001)]:
    JOBS[f'libero-object-{seed}-nudge'] = NUDGE / f'traj_{task}_seed{seed}.h5'
    JOBS[f'libero-object-{seed}-naive'] = NAIVE / f'traj_{task}_seed{seed}.h5'
JOBS['libero-agentview'] = REPO / 'results/demo_larp_frozen_energy_20260908/eval/variable/iid_train_grid/energy/traces/libero_spatial/profile_iid_train_grid/larp/traj/traj_8_seed44002.h5'
JOBS['libero-pilot-nudge-agentview'] = PILOT / 'larp/task5_seed29000.h5'
JOBS['libero-pilot-naive-agentview'] = PILOT / 'naive_async/task5_seed29000.h5'
SIZE, SUPERSAMPLE = 1024, 2


def replay(trace, limit=None):
    with h5py.File(trace) as h:
        attrs, rows = dict(h.attrs), {k: h[k][:] for k in h}
    task = benchmark.get_benchmark_dict()[attrs['suite']]().get_task(int(attrs['task_id']))
    env = OffScreenRenderEnv(bddl_file_name=str(Path(get_libero_path('bddl_files')) / task.problem_folder / task.bddl_file),
                             camera_heights=SIZE * SUPERSAMPLE, camera_widths=SIZE * SUPERSAMPLE, control_freq=20)
    env.reset(); env.seed(int(attrs['seed'])); env.reset()
    states = torch.load(Path(get_libero_path('init_states')) / task.problem_folder / task.init_states_file, weights_only=False)
    obs = env.set_init_state(states[int(attrs['init_state_id']) % len(states)])
    for _ in range(10):
        obs, _, _, _ = env.step([0, 0, 0, 0, 0, 0, -1])
    for robot in env.robots:
        robot.controller.use_delta = True
    frames, errors, gripper_errors = [], [], []
    actions = rows['action_emitted'] if limit is None else rows['action_emitted'][:limit]
    for i, action in enumerate(actions):
        errors.append(float(np.linalg.norm(obs['robot0_eef_pos'] - rows['eef_pos'][i])))
        gripper_errors.append(float(np.max(np.abs(obs['robot0_gripper_qpos'] - rows['obs_state'][i, -2:]))))
        image = obs['agentview_image'][::-1]  # OpenGL pixels are upside down
        frames.append(cv2.resize(image, (SIZE, SIZE), interpolation=cv2.INTER_AREA))
        obs, _, _, _ = env.step(action)
    recorded = bool(attrs.get('success', np.any(rows['is_success'])))
    report = dict(trace=str(trace.relative_to(REPO)), frames=len(frames), max_eef_error_m=max(errors), mean_eef_error_m=float(np.mean(errors)),
                  max_gripper_error_m=max(gripper_errors), recorded_success=recorded, replayed_success=bool(env.check_success()),
                  render=f'{SIZE * SUPERSAMPLE} px area-averaged to {SIZE} px')
    report['passed'] = report['max_eef_error_m'] <= .001 and report['max_gripper_error_m'] <= .001 and (limit is not None or recorded == report['replayed_success'])
    env.close()
    return frames, report


def encode(frames, path, crf):
    command = ['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{SIZE}x{SIZE}', '-r', '20', '-i', '-',
               '-c:v', 'libx264', '-preset', 'slow', '-crf', str(crf), '-pix_fmt', 'yuv420p', '-movflags', '+faststart', str(path)]
    process = subprocess.Popen(command, stdin=subprocess.PIPE)
    for frame in frames:
        process.stdin.write(np.ascontiguousarray(frame).tobytes())
    process.stdin.close()
    assert process.wait() == 0


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out', type=Path)
    parser.add_argument('--only', nargs='*')
    parser.add_argument('--limit', type=int)
    parser.add_argument('--max-mb', type=float, default=3.0)
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    for name, trace in JOBS.items():
        if args.only and name not in args.only:
            continue
        if (args.out / f'{name}.report.json').exists() and args.limit is None:
            print('skip finished', name, flush=True)
            continue
        start = time.time()
        frames, report = replay(trace, args.limit)
        print(name, json.dumps(report), f'{time.time() - start:.0f}s', flush=True)
        if not report['passed']:
            (args.out / f'{name}.FAILED.json').write_text(json.dumps(report, indent=1))
            print('fidelity gate failed, no video for', name, flush=True)
            continue
        for crf in (22, 25, 28, 31):
            encode(frames, args.out / f'{name}.mp4', crf)
            size = (args.out / f'{name}.mp4').stat().st_size
            if size <= args.max_mb * 1e6:
                break
        report['crf'], report['bytes'] = crf, size
        cv2.imwrite(str(args.out / f'{name}.jpg'), cv2.cvtColor(frames[0], cv2.COLOR_RGB2BGR), [cv2.IMWRITE_JPEG_QUALITY, 90])
        np.save(args.out / f'{name}.keyframes.npy', np.stack([frames[0], frames[len(frames) // 2], frames[-1]]))
        (args.out / f'{name}.report.json').write_text(json.dumps(report, indent=1))
        done = sorted(p.name[:-12] for p in args.out.glob('*.report.json'))
        (args.out / 'status.json').write_text(json.dumps(dict(finished=done, remaining=[n for n in JOBS if n not in done]), indent=1))


if __name__ == '__main__':
    main()
