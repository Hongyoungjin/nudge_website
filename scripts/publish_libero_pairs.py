"""Validate and publish the four user-selected final NUDGE comparisons.

Requires the isolated replay exports described in README.md. Does not run policies.
"""
import hashlib
import json
import shutil
import subprocess
from pathlib import Path

import h5py
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
CHECKPOINT = '2fcc977731e0aa9cbc8752351dc0f4d5b3e28b71cd705eab0b059f7b49bf8347'
PAIRS = [(2, 36006, 2), (5, 39002, 4), (5, 39007, 5), (9, 43001, 6)]
SOURCES = {
    'nudge': ROOT.parent/'results/demo_larp_frozen_energy_20260908/eval/trained/libero_object/energy',
    'naive': ROOT.parent/'results/demo_larp_sparse_spectral_20260830/eval/confirm/libero_object/naive_async',
}


def main():
    prepared, evidence = [], []
    for task, seed, gallery_pair in PAIRS:
        folder = ROOT/'preview'/f'final-nudge-task{task}-seed{seed}'
        key = f'libero-object-{seed}'
        episodes, states, images, invocations, sources = [], [], [], [], {}
        for method, name, controller in [('nudge', 'libero', 'larp'), ('naive', 'libero-naive', 'naive_async')]:
            source = SOURCES[method]
            trace = source/f'traces/libero_object/d12/{controller}/traj/traj_{task}_seed{seed}.h5'
            invocation = json.loads((source/f'task{task}/invocation.json').read_text())
            invocations.append(invocation)
            if method == 'nudge':
                assert invocation['artifact_identity']['sha256'] == CHECKPOINT
            report = json.loads((folder/f'docs/{name}-replay-validation.json').read_text())
            assert report['passed'] and report['action_replay_passed']
            assert report['max_eef_error_m'] <= .001 and report['max_gripper_error_m'] <= .001
            episode = json.loads((folder/f'public/data/{name}.json').read_text())
            with h5py.File(trace) as h:
                rows = {k:h[k][:] for k in h}
                assert h.attrs['controller'] == controller
                for field, value in episode['setting'].items():
                    assert h.attrs.get(field, 'fixed' if field == 'delay_profile' else None) == value, field
                assert bool(h.attrs['success']) == episode['success'] == report['recorded_success'] == report['replayed_success'] == (method == 'nudge')
                assert len(rows['step_idx']) == len(episode['frames']) == report['frames']
                assert np.allclose(rows['action_emitted'], [s['emitted'] for s in episode['steps']], atol=1e-6)
                states.append(np.concatenate([rows[k][0] for k in ['obs_state','eef_pos']]))
                images.append(rows['agentview_rgb16'][0])
            episode['model'] = key
            episode['videos'] = {'agentview':f'videos/{key}-{method}.mp4'}
            episode['comparison'] = f"{key}-{'naive' if method == 'nudge' else 'nudge'}"
            episode['comparisonSummary'] = 'Same initial state and 0.6-second delay. NUDGE succeeds; naive asynchronous execution fails.'
            episode['note'] += ' This comparison uses the final NUDGE checkpoint. Selected qualitative example; see aggregate results below.'
            episodes.append(episode)
            sources[method] = dict(trace=str(trace.relative_to(ROOT.parent)), trace_sha256=hashlib.sha256(trace.read_bytes()).hexdigest(), replay=report)
        for field in ['base_policy','seed_start','seed_end','suite','task','episodes','delays']:
            assert invocations[0][field] == invocations[1][field], field
        assert episodes[0]['setting'] == episodes[1]['setting']
        assert np.array_equal(states[0], states[1]) and np.array_equal(images[0], images[1])
        assert episodes[0]['frames'][0]['pose'] == episodes[1]['frames'][0]['pose']
        prepared.append((folder, key, episodes))
        evidence.append(dict(key=key, gallery_pair=gallery_pair, setting=episodes[0]['setting'], checkpoint_sha256=CHECKPOINT, sources=sources))
    # Publish only after every selected pair passes provenance and replay checks.
    for folder, key, episodes in prepared:
        shutil.copytree(folder/'public/models/libero', ROOT/'public/models'/key, dirs_exist_ok=True)
        for episode, name in zip(episodes, ['libero','libero-naive']):
            method = episode['name']
            (ROOT/f'public/data/{key}-{method}.json').write_text(json.dumps(episode, separators=(',',':')))
            for ext in ['mp4','jpg']:
                shutil.copy2(folder/f'public/videos/{name}-agentview.{ext}', ROOT/f'public/videos/{key}-{method}.{ext}')
    videos = ROOT/'public/videos'
    subprocess.run(['ffmpeg','-v','error','-y',
                    '-i',str(videos/'libero-object-36006-nudge.mp4'),
                    '-i',str(videos/'libero-object-36006-naive.mp4'),
                    '-filter_complex','[0:v]tpad=stop_mode=clone:stop_duration=20[left];[left][1:v]hstack=inputs=2:shortest=1',
                    '-c:v','libx264','-pix_fmt','yuv420p','-movflags','+faststart',
                    str(videos/'libero-object-36006-comparison.mp4')],check=True)
    (ROOT/'docs/libero-final-pairs-validation.json').write_text(json.dumps(evidence, indent=2)+'\n')
    print('PASS: four final NUDGE pairs; complete source traces, matching initialization, checkpoint provenance, actions and replay gates.')


if __name__ == '__main__':
    main()
