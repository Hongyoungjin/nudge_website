"""Refresh the checked-in browser bundle and create an optional clean dist export."""
import gzip
import shutil
from pathlib import Path

root = Path(__file__).resolve().parents[1]
# Keep lossless sidecars checked in for Pages' root-directory deployment.
for source in [*(root / 'data').glob('*.json'), *(root / 'models').glob('*/geometry.bin')]:
    source.with_suffix(source.suffix + '.gz').write_bytes(gzip.compress(source.read_bytes(), mtime=0))
vendor = root / 'vendor'
if vendor.exists():
    shutil.rmtree(vendor)
vendor.mkdir(exist_ok=True)
three = root / 'node_modules/three'
for name in ('three.module.js', 'three.core.js'):
    shutil.copy2(three / 'build' / name, vendor / name)
(vendor / 'addons/controls').mkdir(parents=True, exist_ok=True)
shutil.copy2(three / 'examples/jsm/controls/OrbitControls.js', vendor / 'addons/controls/OrbitControls.js')
shutil.copy2(three / 'LICENSE', vendor / 'THREE-LICENSE.txt')
dist = root / 'dist'
if dist.exists():
    shutil.rmtree(dist)
dist.mkdir()
for name in ('index.html', 'credits.html', 'icon.svg', 'paper.pdf', 'style.css',
             'app.js', 'robot.js', 'timeline.js', 'load.js', 'data', 'figures', 'fonts', 'models', 'videos', 'vendor'):
    source = root / name
    if source.is_dir():
        shutil.copytree(source, dist / name)
    else:
        shutil.copy2(source, dist / name)
(dist / '.nojekyll').touch()
print('Root site is ready for Pages. Refreshed vendor/ and optional dist/ export.')
