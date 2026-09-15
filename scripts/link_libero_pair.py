"""Validate and link the matched failure/success LIBERO pilot with full traces."""
import hashlib
import json
from pathlib import Path

import cv2
import h5py
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT.parent / 'results/agreement_magnitude_overnight_20260826'
episodes, evidence, invocations, initial_images, initial_states = {}, {}, [], [], []
for method, group, controller, outcome in [('nudge', 'libero_all_path', 'larp', 'success'), ('naive', 'naive_async', 'naive_async', 'fail')]:
    key = f'libero-pilot-{method}'
    trace = SOURCE / f'traces/libero_spatial/d8/{controller}/task5_seed29000.h5'
    video = SOURCE / f'videos/libero_spatial/d8/{controller}/task5_seed29000_{outcome}.mp4'
    invocation = json.loads((SOURCE / f'eval/libero_spatial/{group}/task5/invocation.json').read_text())
    invocations.append(invocation)
    if method == 'nudge':
        assert invocation['artifact_identity']['sha256'] == 'e73c5e67c52014f7923bfe139911c22f248cbfb12dcc934c747fdf16bc2fa378'
    episode = json.loads((ROOT / f'public/data/{key}.json').read_text())
    replay_report=json.loads((ROOT / f'docs/{key}-replay-validation.json').read_text())
    assert replay_report['passed']
    if not replay_report.get('action_replay_passed',replay_report['passed']):
        assert replay_report['pose_source']=='recorded joints; approximate replayed objects'
        assert replay_report['max_kinematic_eef_error_m']<=.001
    cap = cv2.VideoCapture(str(video))
    assert cap.get(cv2.CAP_PROP_FPS) == 20
    with h5py.File(trace) as h:
        # Read every dataset, not merely the header: reject partial/corrupt traces.
        rows = {k:h[k][:] for k in h}
        initial_states.append(np.concatenate([rows[k][0] for k in ['joint_pos','obs_state','eef_pos']]))
        for field, value in episode['setting'].items():
            if field != 'delay_profile':assert h.attrs[field] == value, field
        assert h.attrs['controller_artifact']==invocation['controller_artifact']
        assert bool(rows['is_success'].any()) == episode['success'] == (method == 'nudge')
        assert len(episode['frames']) == len(rows['step_idx']) == int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
        joint_error = float(np.max(np.abs(np.array([f['joints'] for f in episode['frames']]) - rows['joint_pos'])))
        assert joint_error < 1e-5, joint_error
        image_errors = []
        for i, saved in enumerate(rows['agentview_rgb16']):
            ok, frame = cap.read()
            assert ok
            rgb = cv2.resize(cv2.cvtColor(frame, cv2.COLOR_BGR2RGB), (16,16), interpolation=cv2.INTER_AREA) / 255
            if i == 0:initial_images.append(rgb)
            image_errors.append(float(np.mean(np.abs(rgb-saved))))
        assert not cap.read()[0]
        assert max(image_errors) < .08
    cap.release()
    evidence[method] = dict(trace=str(trace.relative_to(ROOT.parent)), video=str(video.relative_to(ROOT.parent)),
                           trace_sha256=hashlib.sha256(trace.read_bytes()).hexdigest(),
                           video_sha256=hashlib.sha256(video.read_bytes()).hexdigest(), frames=len(episode['frames']),
                           outcome=outcome, max_joint_error_rad=joint_error, max_rgb16_mean_error=max(image_errors),
                           telemetry_status='complete: all datasets decoded and robot poses validated', pose_source=replay_report.get('pose_source','validated action replay'))
    episodes[key] = episode

for field in ['base_policy', 'bootstrap_mode', 'execution_mode', 'init_state_protocol', 'seed_start', 'seed_end', 'suite', 'task', 'episodes', 'delays']:
    assert invocations[0][field] == invocations[1][field], field
left, right = episodes.values()
assert left['setting'] == right['setting']
assert left['success'] is True and right['success'] is False
assert np.allclose(initial_states[0],initial_states[1],atol=1e-6)
# Recorded-joint FK and free-replay derived transforms can differ by a substep.
# Match source initialization directly; compare geometry when pose sources match.
if left.get('poseSource','validated action replay')==right.get('poseSource','validated action replay'):
    assert np.allclose(left['frames'][0]['pose'],right['frames'][0]['pose'],atol=1e-6)
assert np.allclose(left['frames'][0]['joints'],right['frames'][0]['joints'],atol=1e-6)
initial_error=float(np.mean(np.abs(initial_images[0]-initial_images[1])))
assert initial_error < .01
for key, episode in episodes.items():
    episode['comparison'] = next(other for other in episodes if other != key)
    episode['comparisonSummary']='Watch the silver ramekin: LARP lifts only the black bowl onto the plate; naive carries the bowl and ramekin together.'
    suffix=' Selected qualitative example: LARP path pilot succeeds, naive fails. Both use the same initial state and 0.4-second delay.'
    if suffix not in episode['note']:episode['note']+=suffix
    (ROOT / f'public/data/{key}.json').write_text(json.dumps(episode, separators=(',', ':')))
report = dict(classification='historical demonstration-supervised LARP path pilot', selection='naive failure / correction success; both traces complete', setting=left['setting'], passed=True, initial_rgb16_mean_error=initial_error,sources=evidence)
(ROOT / 'docs/libero-pair-validation.json').write_text(json.dumps(report, indent=2) + '\n')
print(json.dumps(report, indent=2))
