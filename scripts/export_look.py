"""Add UVs, normals, textures and materials (model format 2) to the LIBERO models of the site.

  LIBERO_CONFIG_PATH=$HOME/.libero PYTHONPATH=third_party/LIBERO MUJOCO_GL=osmesa python scripts/export_look.py [MODEL ...]

Reads the simulator scene of each model, never re-simulates. geometry.bin (format 1 only; published models no longer keep it, so
restore it from git history before a rerun), the geom order, ids, types, sizes and rgba of
model.json stay byte identical, so the recorded poses in data/*.json still drive the same geoms. Writes look.bin and
textures/*.jpg, and adds `format`, `look`, `lookMeshes`, `materials` and `geoms[i].material` to model.json.
"""
import hashlib
import io
import json
import sys
from pathlib import Path

import mujoco
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
# model folder -> (suite, task id) of the LIBERO scene it was exported from (data/*.json `setting`).
SCENES = {'libero': ('libero_spatial', 8), 'libero-object-36006': ('libero_object', 2), 'libero-object-39002': ('libero_object', 5),
          'libero-object-39007': ('libero_object', 5), 'libero-object-43001': ('libero_object', 9)}
TEX_SIDE = 1024
SHARED_FILE = 'models/shared/panda.bin'
SHARED = dict(blob=bytearray(), items={})
QMAX = 16383  # 14 bit positions and UVs; 6 bit normals (NORM)
NORM = 31


def load_scene(suite, task_id):
    from libero.libero import benchmark, get_libero_path
    from libero.libero.envs import OffScreenRenderEnv
    task = benchmark.get_benchmark_dict()[suite]().get_task(task_id)
    env = OffScreenRenderEnv(bddl_file_name=str(Path(get_libero_path('bddl_files')) / task.problem_folder / task.bddl_file),
                             camera_heights=64, camera_widths=64, use_camera_obs=False, has_offscreen_renderer=False)
    env.reset()
    return env, env.sim.model._model


def texture_file(m, tid, cache):
    """Store the RGB texture once under textures/<sha>.jpg, at most TEX_SIDE pixels, and return its relative path."""
    if tid in cache:
        return cache[tid]
    a, h, w, c = int(m.tex_adr[tid]), int(m.tex_height[tid]), int(m.tex_width[tid]), int(m.tex_nchannel[tid])
    if int(m.tex_type[tid]) == 1:  # cube texture: one image repeated on every face, keep the first
        h = w
    image = Image.fromarray(np.asarray(m.tex_data[a:a + h * w * c]).reshape(h, w, c).astype(np.uint8)).convert('RGB')
    if max(h, w) > TEX_SIDE:
        image = image.resize((max(1, w * TEX_SIDE // max(h, w)), max(1, h * TEX_SIDE // max(h, w))), Image.LANCZOS)
    buffer = io.BytesIO()
    image.save(buffer, 'JPEG', quality=80, optimize=True, progressive=True)
    name = 'textures/' + hashlib.sha1(buffer.getvalue()).hexdigest()[:10] + '.jpg'
    (ROOT / name).parent.mkdir(exist_ok=True)
    (ROOT / name).write_bytes(buffer.getvalue())
    cache[tid] = name
    return name


def material_for(m, i, name, body, tex_cache):
    mat = int(m.geom_matid[i])
    rgba = (m.mat_rgba[mat] if mat >= 0 else m.geom_rgba[i]).astype(float)
    tid = int(m.mat_texid[mat, 1]) if mat >= 0 else -1
    textured = tid >= 0 and int(m.tex_type[tid]) in (0, 1)
    robot = body.startswith(('robot0_', 'gripper0_'))
    # Plain rules per kind of surface, MuJoCo's Phong values have no direct PBR equivalent.
    if robot:
        rough, metal = 0.38, 0.3
    elif name == 'floor':
        rough, metal = 0.78, 0.0
    elif 'wall' in name:
        rough, metal = 0.92, 0.0
    elif body.startswith('basket'):
        rough, metal = 0.85, 0.0
    else:
        rough, metal = 0.55, 0.0
    repeat = m.mat_texrepeat[mat].tolist() if mat >= 0 else [1, 1]
    uniform = bool(m.mat_texuniform[mat]) if mat >= 0 else False
    return dict(color=[round(float(x), 4) for x in rgba[:3]], map=texture_file(m, tid, tex_cache) if textured else None,
                repeat=[float(repeat[0]), float(repeat[1])], uniform=uniform, roughness=rough, metalness=metal,
                opacity=round(float(m.geom_rgba[i][3]), 4), double=body.startswith('basket')), textured


def zigzag(delta, bits):
    """Signed difference (wrapping at `bits`) to a small unsigned number."""
    mask, half = (1 << bits) - 1, 1 << (bits - 1)
    signed = ((delta + half) & mask) - half
    return ((signed << 1) ^ (signed >> (bits - 1))) & mask


def planes(values, width):
    """Byte planes: all low bytes first, then the next bytes."""
    v = np.asarray(values, np.int64).ravel()
    return b''.join(((v >> (8 * k)) & 255).astype(np.uint8).tobytes() for k in range(width))


def delta_rows(values, bits):
    v = np.asarray(values, np.int64).reshape(len(values), -1)
    return zigzag(np.diff(v, axis=0, prepend=np.zeros((1, v.shape[1]), np.int64)), bits)


def morton(pos16):
    """Interleave the top 10 bits of x, y and z so that vertices close in space are close in the file."""
    q = (pos16.astype(np.int64) >> 4)
    key = np.zeros(len(q), np.int64)
    for bit in range(10):
        for axis in range(3):
            key |= ((q[:, axis] >> bit) & 1) << (3 * bit + axis)
    return key


def reorder(w):
    """Vertices along a Morton curve, triangles along a Morton curve of their centroids: neighbors in the file are
    neighbors in space, so the deltas that gzip sees are small."""
    order = np.argsort(morton(w['positions']), kind='stable')
    rank = np.empty(len(order), np.int64)
    rank[order] = np.arange(len(order))
    for key in ('positions', 'normals'):
        w[key] = w[key][order]
    if w['uv'] is not None:
        w['uv'] = w['uv'][order]
    index = rank[w['index']]
    centroid = w['positions'][index].astype(np.int64).mean(1)
    w['index'] = index[np.argsort(morton(centroid), kind='stable')]
    return w


def pack_index(index):
    """Per triangle: first vertex as a difference to the previous triangle, then the other two relative to the first."""
    first = index[:, 0].astype(np.int64)
    rows = np.stack([np.diff(first, prepend=0), index[:, 1] - first, index[:, 2] - first], 1)
    return zigzag(rows, 32)


def unplanes(blob, offset, n, width):
    raw = np.frombuffer(blob, np.uint8, n * width, offset).reshape(width, n).astype(np.int64)
    return sum(raw[k] << (8 * k) for k in range(width))


def unzigzag(v):
    return (v >> 1) ^ -(v & 1)


def decode(blob, item):
    """Reference decoder, the same steps as robot.js: positions in meters, uv or None, oct normals, triangles."""
    n = item['vertexCount']
    lo, hi = np.array(item['bounds'][:3]), np.array(item['bounds'][3:])
    pos = np.cumsum(unzigzag(unplanes(blob, item['vertexOffset'], n * 3, 2)).reshape(n, 3), axis=0) & 0xFFFF
    positions = lo + pos / QMAX * np.where(hi > lo, hi - lo, 1.0)
    uv = None
    if item['uvOffset'] >= 0:
        u = np.cumsum(unzigzag(unplanes(blob, item['uvOffset'], n * 2, 2)).reshape(n, 2), axis=0) & 0xFFFF
        a, b = np.array(item['uvRange'][:2]), np.array(item['uvRange'][2:])
        uv = a + u / QMAX * np.where(b > a, b - a, 1.0)
    oct_ = ((np.cumsum(unzigzag(unplanes(blob, item['normalOffset'], n * 2, 1)).reshape(n, 2), axis=0) + 128) & 255) - 128
    rows = unzigzag(unplanes(blob, item['indexOffset'], item['indexCount'], item['indexBytes'])).reshape(-1, 3)
    first = np.cumsum(rows[:, 0])
    return positions, uv, oct_, np.stack([first, first + rows[:, 1], first + rows[:, 2]], 1)


def canonical(tri):
    """Rotate each triangle (n,3,k) so its smallest vertex comes first, keeping the winding, then sort all rows."""
    key = (tri.astype(np.int64) * np.array([1, 1 << 16, 1 << 32])).sum(2)
    first = key.argmin(1)
    rows = np.arange(len(tri))
    rolled = np.stack([tri[rows, (first + k) % 3] for k in range(3)], 1)
    flat = rolled.reshape(len(tri), -1)
    return flat[np.lexsort(flat.T[::-1])]


def verify(blob, item, old_corners):
    """Decode the packed mesh. The set of triangles must equal the published one exactly in the 14 bit grid, and the
    dequantized vertices must lie within 5e-5 m of the published ones. Returns the largest vertex error."""
    positions, _, _, index = decode(blob, item)
    assert index.min() >= 0 and index.max() < item['vertexCount']
    lo, hi = np.array(item['bounds'][:3]), np.array(item['bounds'][3:])
    span = np.where(hi > lo, hi - lo, 1.0)
    grid = lambda p: np.rint((p - lo) / span * QMAX).astype(np.int64)
    old = old_corners.reshape(-1, 3, 3).astype(np.float64)
    assert len(old) == len(index)
    assert np.array_equal(canonical(grid(positions)[index]), canonical(grid(old))), 'triangles differ from the published mesh'
    error = float(np.abs(lo + grid(old) / QMAX * span - old).max())  # quantization error of the published vertices
    assert error < 5e-5, f'vertex positions differ by {error}'
    return error


def oct_encode(n):
    """Unit vectors to two int8 (octahedral mapping)."""
    n = n / np.maximum(np.abs(n).sum(1, keepdims=True), 1e-12)
    xy = np.where(n[:, 2:3] >= 0, n[:, :2], (1 - np.abs(n[:, 1::-1])) * np.where(n[:, :2] >= 0, 1, -1))
    return np.rint(np.clip(xy, -1, 1) * NORM).astype(np.int8)


def weld(m, kd, textured):
    """Corner data of mesh kd welded on (position, uv, coarse normal). Positions become uint16 inside the mesh bounds."""
    fa, fn, va = int(m.mesh_faceadr[kd]), int(m.mesh_facenum[kd]), int(m.mesh_vertadr[kd])
    face = m.mesh_face[fa:fa + fn]
    positions = m.mesh_vert[va:va + int(m.mesh_vertnum[kd])][face.ravel()].astype('<f4')
    lo, hi = positions.min(0).astype(np.float64), positions.max(0).astype(np.float64)
    span = np.where(hi > lo, hi - lo, 1.0)
    pos16 = np.rint((positions.astype(np.float64) - lo) / span * QMAX).astype('<u2')
    na = int(m.mesh_normaladr[kd])
    normals = m.mesh_normal[na:na + int(m.mesh_normalnum[kd])][m.mesh_facenormal[fa:fa + fn].ravel()].astype(np.float64)
    has_uv = textured and int(m.mesh_texcoordnum[kd]) > 0
    if has_uv:
        ta = int(m.mesh_texcoordadr[kd])
        uv = m.mesh_texcoord[ta:ta + int(m.mesh_texcoordnum[kd])][m.mesh_facetexcoord[fa:fa + fn].ravel()].astype(np.float64)
        ulo, uhi = uv.min(0), uv.max(0)
        uspan = np.where(uhi > ulo, uhi - ulo, 1.0)
        uv16 = np.rint((uv - ulo) / uspan * QMAX).astype('<u2')
        rng = [float(ulo[0]), float(ulo[1]), float(uhi[0]), float(uhi[1])]
    else:
        uv16, rng = np.zeros((len(positions), 0), '<u2'), None
    coarse = np.floor(normals * 4).astype('<i4')  # corners of one smooth surface point share a bin, creases do not
    key = np.concatenate([pos16.astype('<i4'), uv16.astype('<i4'), coarse], axis=1)
    _, first, inverse = np.unique(key, axis=0, return_index=True, return_inverse=True)
    inverse = inverse.reshape(-1)
    order = np.argsort(first)  # keep the first-use order, so the vertex order follows the face order
    rank = np.empty(len(order), np.int64)
    rank[order] = np.arange(len(order))
    pick = first[order]
    index = rank[inverse].reshape(-1, 3)
    return dict(positions=pos16[pick], bounds=[float(x) for x in (*lo, *hi)], uv=uv16[pick] if has_uv else None,
                normals=oct_encode(normals[pick]), index=index, range=rng, check=positions)


def encode_mesh(w, blob):
    """Append the packed mesh to blob (offsets relative to blob start) and return its description."""
    item = dict(vertexCount=len(w['positions']), uvRange=w['range'], bounds=w['bounds'])
    pad = lambda: blob.extend(b'\0' * (-len(blob) % 4))
    item['vertexOffset'] = len(blob); blob.extend(planes(delta_rows(w['positions'], 16), 2)); pad()
    item['uvOffset'] = -1
    if w['uv'] is not None:
        item['uvOffset'] = len(blob); blob.extend(planes(delta_rows(w['uv'], 16), 2)); pad()
    item['normalOffset'] = len(blob); blob.extend(planes(delta_rows(w['normals'].astype(np.int64) & 255, 8), 1)); pad()
    coded = pack_index(w['index'])
    item['indexBytes'] = 2 if coded.max() < 65536 else 4
    item['indexCount'] = int(w['index'].size)
    item['indexOffset'] = len(blob)
    blob.extend(planes(coded, item['indexBytes'])); pad()
    return item


def export(name, suite, task_id):
    folder = ROOT / 'models' / name
    old = json.loads((folder / 'model.json').read_text())
    assert 'look' not in old, 'run on the published format 1 model.json (git checkout it first)'
    env, m = load_scene(suite, task_id)
    ids = [i for i in range(m.ngeom) if m.geom_group[i] == 1 and m.geom_rgba[i, 3] > 0]
    assert [g['id'] for g in old['geoms']] == ids, 'geom ids differ from the published model'
    for g, i in zip(old['geoms'], ids):
        assert g['type'] == int(m.geom_type[i]) and g['mesh'] == int(m.geom_dataid[i]) and np.allclose(g['size'], m.geom_size[i]), g
    assert len(old['meshes']) == m.nmesh
    old_buffer = (folder / 'geometry.bin').read_bytes()
    tex_cache, materials, material_index, geoms, used = {}, [], {}, [], {}
    robot_meshes = {g['mesh'] for g, i in zip(old['geoms'], ids) if g['type'] == 7 and (mujoco.mj_id2name(m, mujoco.mjtObj.mjOBJ_BODY, m.geom_bodyid[i]) or '').startswith(('robot0_', 'gripper0_'))}
    for g, i in zip(old['geoms'], ids):
        gname = mujoco.mj_id2name(m, mujoco.mjtObj.mjOBJ_GEOM, i) or ''
        body = mujoco.mj_id2name(m, mujoco.mjtObj.mjOBJ_BODY, m.geom_bodyid[i]) or ''
        material, textured = material_for(m, i, gname, body, tex_cache)
        key = json.dumps(material, sort_keys=True)
        if key not in material_index:
            material_index[key] = len(materials)
            materials.append(material)
        role = 'robot' if body.startswith(('robot0_', 'gripper0_')) else 'room' if body == 'world' or gname == 'floor' else 'object'
        geoms.append(dict(g, material=material_index[key], role=role))
        if g['type'] == 7:
            used[g['mesh']] = used.get(g['mesh'], False) or textured
    blob, look, worst = bytearray(), [None] * m.nmesh, 0.0
    for kd, textured in sorted(used.items()):
        w = reorder(weld(m, kd, textured))
        face_old = np.frombuffer(old_buffer, '<u4', old['meshes'][kd]['indexCount'], old['meshes'][kd]['indexOffset']).reshape(-1, 3)
        verts_old = np.frombuffer(old_buffer, '<f4', old['meshes'][kd]['vertexCount'], old['meshes'][kd]['vertexOffset']).reshape(-1, 3)
        mesh_name = mujoco.mj_id2name(m, mujoco.mjtObj.mjOBJ_MESH, kd)
        shared = kd in robot_meshes
        target = bytearray()
        item = encode_mesh(w, target)
        try:
            worst = max(worst, verify(bytes(target), item, verts_old[face_old]))
        except AssertionError as error:
            raise AssertionError(f'{name} mesh {kd} {mesh_name}: {error}')
        if shared:
            # The Panda arm and gripper are the same in every scene: keep one copy in models/shared/panda.bin.
            if mesh_name in SHARED['items']:
                known = SHARED['items'][mesh_name]
                assert bytes(SHARED['blob'][known['base']:known['base'] + len(target)]) == bytes(target), f'robot mesh {mesh_name} differs between scenes'
            else:
                base = len(SHARED['blob'])
                SHARED['blob'].extend(target)
                SHARED['items'][mesh_name] = dict(item, base=base)
            known = SHARED['items'][mesh_name]
            item = {key: (val + known['base'] if key.endswith('Offset') and val >= 0 else val) for key, val in item.items()}
            item['file'] = SHARED_FILE
        else:
            item = {key: (val + len(blob) if key.endswith('Offset') and val >= 0 else val) for key, val in item.items()}
            blob.extend(target)
        look[kd] = item
    (folder / 'look.bin').write_bytes(blob)
    assert (folder / 'geometry.bin').read_bytes() == old_buffer
    model = dict(old, format=2, look='look.bin', lookMeshes=look, materials=materials, geoms=geoms)
    (folder / 'model.json').write_text(json.dumps(model, separators=(',', ':'), allow_nan=False))
    print(name, 'look.bin', len(blob), 'bytes,', len(materials), 'materials,', len(tex_cache), 'textures,',
          sum(l['vertexCount'] for l in look if l), 'welded vertices,', sum(l['indexCount'] // 3 for l in look if l), 'triangles, max position error', worst)


if __name__ == '__main__':
    # All scenes run in one process so the shared robot file is built from every scene and checked against each.
    for name in SCENES:
        export(name, *SCENES[name])
    (ROOT / SHARED_FILE).parent.mkdir(exist_ok=True)
    (ROOT / SHARED_FILE).write_bytes(SHARED['blob'])
    print('shared', SHARED_FILE, len(SHARED['blob']), 'bytes')
