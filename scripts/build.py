"""Copy the explicit public directory and pinned browser dependency into dist."""
import shutil
from pathlib import Path

root = Path(__file__).resolve().parents[1]
public = root / 'public'
vendor = public / 'vendor'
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
shutil.copytree(public, dist)
print('Built dist/ from public/ only. No research logs, internal provenance, or source checkout included.')
