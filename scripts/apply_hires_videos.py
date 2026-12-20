"""Install the 1024 x 1024 videos made by render_libero_hires.py into videos/ and refresh what depends on them.

  python3 scripts/apply_hires_videos.py HIRES_DIR

Checks frame count and 20 fps against the video that is replaced. Original recordings (the two pilot videos) are kept as
*-original.mp4/jpg and their data files switch to the reconstructed camera wording the site already uses.
"""
import json
import shutil
import subprocess
import sys
from pathlib import Path

root = Path(__file__).resolve().parents[1]
hires = Path(sys.argv[1])
probe = lambda p: subprocess.check_output(['ffprobe', '-v', 'error', '-select_streams', 'v', '-show_entries', 'stream=nb_frames,r_frame_rate,width,height', '-of', 'csv=p=0', str(p)], text=True).strip()
ORIGINAL = ['libero-pilot-nudge-agentview', 'libero-pilot-naive-agentview']
for new in sorted(hires.glob('*.mp4')):
    name = new.stem
    old = root / 'videos' / f'{name}.mp4'
    before, after = probe(old).split(','), probe(new).split(',')
    assert before[2] == after[2] == '20/1' and before[3] == after[3], (name, before, after)  # fps and frame count
    if name in ORIGINAL:
        for ext in ('mp4', 'jpg'):
            shutil.copy2(root / 'videos' / f'{name}.{ext}', root / 'videos' / f'{name}-original.{ext}')
    shutil.copy2(new, old)
    shutil.copy2(new.with_suffix('.jpg'), root / 'videos' / f'{name}.jpg')
    print(name, 'frames', after[3], 'size', f'{old.stat().st_size/1e6:.2f} MB')
# Side by side video of the 36006 pair, same recipe as publish_libero_pairs.py (NUDGE held on its last frame).
v = root / 'videos'
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(v/'libero-object-36006-nudge.mp4'), '-i', str(v/'libero-object-36006-naive.mp4'),
                '-filter_complex', '[0:v]tpad=stop_mode=clone:stop_duration=20[left];[left][1:v]hstack=inputs=2:shortest=1',
                '-c:v', 'libx264', '-preset', 'slow', '-crf', '24', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', str(v/'libero-object-36006-comparison.mp4')], check=True)
print('comparison', probe(v/'libero-object-36006-comparison.mp4'), f"{(v/'libero-object-36006-comparison.mp4').stat().st_size/1e6:.2f} MB")
for name in ('libero-pilot-nudge', 'libero-pilot-naive'):
    path = root / 'data' / f'{name}.json'
    d = json.loads(path.read_text())
    d['cameraSource'] = 'reconstructed'
    d['note'] = d['note'].replace('Original rollout video, mirrored to align with the 3D camera.', 'Camera video is reconstructed.').replace('Original camera recording shown with corrected display orientation.', 'Camera video is reconstructed.')
    assert 'Original' not in d['note'].split('Earlier')[0]
    path.write_text(json.dumps(d, separators=(',', ':')))
