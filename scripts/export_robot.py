"""Export measured ALOHA motion and MuJoCo visual meshes. Never commands hardware."""
import argparse
import json
import shutil
import subprocess
import xml.etree.ElementTree as ET
from pathlib import Path

import mujoco
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT


def write_json(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, separators=(',', ':'), allow_nan=False))


def export_model(model, name, geom_ids=None):
    """Binary triangle buffers plus a small JSON manifest; compiled mesh coordinates."""
    folder = PUBLIC / 'models' / name
    folder.mkdir(parents=True, exist_ok=True)
    geom_ids = list(geom_ids) if geom_ids is not None else [i for i in range(model.ngeom) if model.geom_group[i] == 2]
    meshes, blob = [], bytearray()
    for i in range(model.nmesh):
        start, count = model.mesh_vertadr[i], model.mesh_vertnum[i]
        vertices = model.mesh_vert[start:start+count].astype('<f4')
        start, count = model.mesh_faceadr[i], model.mesh_facenum[i]
        faces = model.mesh_face[start:start+count].astype('<u4')
        meshes.append(dict(vertexOffset=len(blob), vertexCount=vertices.size, indexOffset=len(blob)+vertices.nbytes, indexCount=faces.size))
        blob.extend(vertices.tobytes()); blob.extend(faces.tobytes())
    geoms = []
    for i in geom_ids:
        rgba = model.geom_rgba[i].copy()
        material = model.geom_matid[i]
        if material >= 0:
            rgba = model.mat_rgba[material].copy()
            textures = np.asarray(model.mat_texid[material]).reshape(-1)
            textures = textures[textures >= 0]
            if len(textures):
                texture = int(textures[0])
                channels = int(model.tex_nchannel[texture]) if hasattr(model, 'tex_nchannel') else 3
                pixels = int(model.tex_width[texture]*model.tex_height[texture])
                start = int(model.tex_adr[texture])
                raw = model.tex_data if hasattr(model, 'tex_data') else model.tex_rgb
                colors = raw[start:start+pixels*channels].reshape(-1, channels)[:,:3]/255
                # ponytail: representative texture color keeps the viewer small; full UV textures require seam expansion.
                rgba[:3] *= np.median(colors, axis=0)
        geoms.append(dict(id=int(i), type=int(model.geom_type[i]), mesh=int(model.geom_dataid[i]), size=model.geom_size[i].tolist(), rgba=rgba.tolist()))
    (folder / 'geometry.bin').write_bytes(blob)
    write_json(folder / 'model.json', dict(meshes=meshes, geoms=geoms))
    return geom_ids


def geom_pose(data, ids):
    return np.concatenate([np.concatenate([data.geom_xpos[i], data.geom_xmat[i]]) for i in ids]).round(6).tolist()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--records', type=Path, required=True)
    parser.add_argument('--model', type=Path, required=True)
    args = parser.parse_args()
    xml = ET.parse(args.model).getroot()
    # Standalone model includes a scene-specific keyframe; kinematic export needs neither it nor actuators.
    for include in xml.findall('include'):
        xml.remove(include)
    xml.find('compiler').set('meshdir', str(args.model.parent / 'assets'))
    model = mujoco.MjModel.from_xml_string(ET.tostring(xml, encoding='unicode'))
    ids = export_model(model, 'aloha')
    shutil.copy2(args.model.parent / 'LICENSE', PUBLIC / 'models/aloha/LICENSE.txt')
    joints = ['waist', 'shoulder', 'elbow', 'forearm_roll', 'wrist_angle', 'wrist_rotate']

    def set_arm(data, side, values):
        for joint, value in zip(joints, values):
            data.qpos[model.joint(side+'/'+joint).qposadr[0]] = value

    def tip(values):
        data = mujoco.MjData(model)
        set_arm(data, 'left', values)
        mujoco.mj_forward(model, data)
        return data.site('left/gripper').xpos.round(6).tolist()

    for name, run in [('naive', 'run-dadovkia'), ('nudge', 'run-2k5i6f8z')]:
        source = args.records / run
        read = lambda f: [json.loads(line) for line in (source/f).read_text().splitlines()]
        observations, steps, chunks = read('observations.jsonl'), read('steps.jsonl'), read('policy_chunks.jsonl')
        t0 = observations[0]['capture_monotonic_ns']
        seconds = lambda t: round((t-t0)/1e9, 6)
        frames = []
        for row in observations:
            data = mujoco.MjData(model)
            feedback = row['telemetry']['joint_feedback']
            for side in ('left', 'right'):
                measured = dict(zip(feedback[side]['names'], feedback[side]['position']))
                set_arm(data, side, [measured[j] for j in joints])
                for finger in ('left_finger', 'right_finger'):
                    data.qpos[model.joint(side+'/'+finger).qposadr[0]] = abs(measured[finger])
            mujoco.mj_forward(model, data)
            frames.append(dict(t=seconds(row['capture_monotonic_ns']), sequence=row['sequence'], joints=row['state'],
                               video={k: v['frame_index']/30 for k,v in row['videos'].items()},
                               pose=geom_pose(data, ids), tip=data.site('left/gripper').xpos.round(6).tolist()))
        output_steps = []
        for row in steps:
            nominal, corrected = np.array(row['nominal_action']), np.array(row['corrected_action'])
            # Same 12 arm-joint mean absolute correction unit used by the physical paper table.
            magnitude = float(np.abs((corrected-nominal)[[0,1,2,3,4,5,7,8,9,10,11,12]]).mean()*180/np.pi)
            output_steps.append(dict(t=seconds(row['command_sent_monotonic_ns']), source=row['source_sequence'],
                actionIndex=row['action_index'], bootstrap=row['bootstrap'], delay=row['delay_steps'],
                nominal=row['nominal_action'][:6], corrected=row['corrected_action'][:6], emitted=row['executed_action'][:6],
                correction=round(magnitude,6), nominalTip=tip(nominal), correctedTip=tip(corrected)))
        output_chunks = [dict(source=r['source_sequence'],t=seconds(r['received_monotonic_ns']), actions=[a[:6] for a in r['chunk']], path=[tip(a) for a in r['chunk']]) for r in chunks]
        videos = {}
        for camera in observations[0]['videos']:
            dest = PUBLIC / 'videos' / f'{name}-{camera}.mp4'
            subprocess.run(['ffmpeg','-v','error','-y','-i',str(source/'videos'/(camera+'.mp4')),'-c','copy','-movflags','+faststart',str(dest)],check=True)
            videos[camera] = 'videos/'+dest.name
            subprocess.run(['ffmpeg','-v','error','-y','-ss','0.5','-i',str(dest),'-frames:v','1',str(dest.with_suffix('.jpg'))],check=True)
        write_json(PUBLIC / 'data' / (name+'.json'), dict(name=name,kind='physical',duration=frames[-1]['t'],frames=frames,steps=output_steps,chunks=output_chunks,videos=videos,
            model='aloha',note='Robot motion is measured joint feedback on the ALOHA2 model. The table, banana, box, ball and bottle are estimated from the camera recordings, so their shapes and motion are approximate. The camera views are fitted to the recordings and are not a laboratory calibration.'))
        print(name, len(frames), 'frames,',len(steps),'steps,',len(chunks),'chunks')


if __name__ == '__main__':
    main()
