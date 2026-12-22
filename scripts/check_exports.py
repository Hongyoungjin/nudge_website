"""Small independent checks for exported public data and site references."""
import base64
import gzip
import json
import math
import re
import struct
from pathlib import Path

root=Path(__file__).resolve().parents[1]
for source in [*(root/'data').glob('*.json'), *(root/'models').glob('*/model.json'), *(root/'models').glob('*/geometry.bin'),
               *(root/'models').glob('*/look.bin'), *(root/'models').glob('shared/*.bin'), *(root/'textures').glob('*.jpg')]:
    assert gzip.decompress(source.with_suffix(source.suffix+'.gz').read_bytes())==source.read_bytes(),f'Stale compressed asset: {source}; run npm run build'
    script=source.with_suffix(source.suffix+'.js').read_text()
    prefix=f'globalThis.nudgeAssets[{json.dumps(source.relative_to(root).as_posix())}]='
    assert script.startswith(prefix) and script.endswith(';\n')
    assert gzip.decompress(base64.b64decode(json.loads(script[len(prefix):-2])))==source.read_bytes(),f'Stale script asset: {source}'
for path in (root/'data').glob('*.json'):
    d=json.loads(path.read_text())
    if isinstance(d,dict) and d.get('model')=='aloha-scene':
        # Scene pose file: one entry per frame of its trial file, 12 numbers per geom of the scene model.
        trial=json.loads((root/'data'/path.name.replace('-scene.json','.json')).read_text())
        ng=len(json.loads((root/'models/aloha-scene/model.json').read_text())['geoms'])
        assert trial['scene']==f'data/{path.name}' and len(d['frames'])==len(trial['frames'])
        assert all(len(f['pose'])==12*ng and isinstance(f['estimated'],bool) for f in d['frames'])
        continue
    if 'frames' not in d:continue
    assert d['frames']
    if not d.get('model'):
        assert not d['steps'] and not d['chunks']
        assert d['cameraSource']=='recorded' and d['success'] is False
        assert all('pose' not in f and 'joints' not in f for f in d['frames'])
        assert d['duration']==d['frames'][-1]['t']
        for video in d['videos'].values():assert (root/video).is_file()
        continue
    assert d['steps']
    model=json.loads((root/'models'/d['model']/'model.json').read_text())
    assert d['duration']==d['frames'][-1]['t']
    assert all(a['t']<b['t'] for a,b in zip(d['frames'],d['frames'][1:]))
    assert all(a['t']<=b['t'] for a,b in zip(d['steps'],d['steps'][1:]))
    for f in d['frames']:
        assert len(f['pose'])==12*len(model['geoms'])
        assert all(math.isfinite(v) for v in f['pose'])
    for s in d['steps']:
        assert s['correction']>=0 and math.isfinite(s['correction'])
        c=next(c for c in d['chunks'] if c['source']==s['source'])
        assert 0<=s['actionIndex']<len(c['actions'])
    for video in d['videos'].values():assert (root/video).is_file()
    if d.get('comparison'):
        other=json.loads((root/'data'/f"{d['comparison']}.json").read_text())
        assert other['comparison']==path.stem
        assert d['setting']==other['setting']
        if other.get('model') and d.get('poseSource','validated action replay')==other.get('poseSource','validated action replay'):assert d['frames'][0]['pose']==other['frames'][0]['pose']
        assert d['label']!=other['label']
    if d['name']=='naive':assert all(s['correction']==0 for s in d['steps'])
for path in (root/'models').glob('*/model.json'):
    d=json.loads(path.read_text())
    if d.get('format')==2:continue  # checked with its look meshes below
    buffer=(path.parent/'geometry.bin').read_bytes()
    for m in d['meshes']:
        assert m['indexOffset']+m['indexCount']*4<=len(buffer)
        indices=struct.unpack_from('<'+'I'*m['indexCount'],buffer,m['indexOffset'])
        assert max(indices)<m['vertexCount']//3
# GitHub Pages (Jekyll) does not publish paths with a segment that starts with an underscore or a dot.
for folder in ('models','data','textures','videos','assets','figures','fonts','images','video'):
    for path in (root/folder).rglob('*'):
        relative=path.relative_to(root)
        assert not any(part.startswith(('_','.')) for part in relative.parts),f'not published by Pages: {relative}'
for path in (root/'models').glob('*/model.json'):
    d=json.loads(path.read_text())
    if d.get('format')!=2:continue
    # Format 2: packed look meshes, materials and textures must exist and stay inside their files.
    sizes={}
    for item in d['lookMeshes']:
        if not item:continue
        name=item.get('file') or f"models/{path.parent.name}/{d['look']}"
        sizes.setdefault(name,(root/name).stat().st_size)
        end=item['indexOffset']+item['indexBytes']*item['indexCount']
        assert end<=sizes[name] and item['normalOffset']+2*item['vertexCount']<=sizes[name] and item['vertexOffset']+6*item['vertexCount']<=sizes[name],f'look mesh outside {name}'
        # Triangle indices (byte planes, zigzag deltas; see decodeMesh in robot.js) must address existing vertices.
        n,width=item['indexCount'],item['indexBytes']
        raw=(root/name).read_bytes()[item['indexOffset']:end]
        rows=[sum(raw[k*n+i]<<8*k for k in range(width)) for i in range(n)]
        rows=[v//2 if v%2==0 else -(v+1)//2 for v in rows]
        first=0
        for t in range(0,n,3):
            first+=rows[t]
            assert all(0<=v<item['vertexCount'] for v in (first,first+rows[t+1],first+rows[t+2])),f'bad triangle index in {name}'
    for material in d['materials']:
        assert material['map'] is None or (root/material['map']).is_file(),material['map']
    assert all(0<=g['material']<len(d['materials']) and g['role'] in ('robot','object','room') for g in d['geoms'])
    assert all(d['lookMeshes'][g['mesh']] for g in d['geoms'] if g['type']==7)
for page in root.glob('*.html'):
    for link in re.findall(r'(?:src|href)="([^"]+)"',page.read_text()):
        if link.startswith(('#','https:','http:','data:')):continue
        assert (root/re.split(r'[?#]',link)[0]).exists(),f'Broken link in {page.name}: {link}'
results=json.loads((root/'data/results.json').read_text())
for row in results['trained']:
    assert math.isclose(row['success_rate'],row['successes']/row['episodes'])
assert not re.search(r'/home/|run-2k5|run-dado|Hongyoungjin', '\n'.join(p.read_text() for p in (root/'data').glob('*.json')))
print('PASS: public recordings, geometry buffers, action references, results, local links, and anonymized data.')

# The overview video carries its captions inline (the anonymous host blocks a separate caption fetch). They must equal the .vtt file.
import base64 as _b64, re as _re
_m = _re.search(r'<track kind="captions" src="data:text/vtt;base64,([^"]+)"', (root / 'index.html').read_text(encoding='utf-8'))
assert _m and _b64.b64decode(_m.group(1)) == (root / 'video/nudge_overview.vtt').read_bytes(), 'inline captions differ from video/nudge_overview.vtt: run scripts/inline_captions.py'
print('PASS: inline captions match video/nudge_overview.vtt.')
