"""Replay saved emitted actions and publish only after a recorded-state fidelity gate."""
import argparse
import json
import os
import shutil
import subprocess
import sys
# Legacy defusedxml imports temporarily replace this package attribute with a
# pure-Python module. Restore the canonical module before robosuite imports it.
import xml.etree
import defusedxml.ElementTree
xml.etree.ElementTree = sys.modules['xml.etree.ElementTree']
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
os.environ.setdefault('MUJOCO_GL','osmesa')
os.environ.setdefault('LIBERO_CONFIG_PATH',str(ROOT/'.cache/libero-config'))
os.environ.setdefault('NUMBA_CACHE_DIR','/tmp/nudge-numba')
os.environ.setdefault('MPLCONFIGDIR','/tmp/nudge-matplotlib')
sys.path.insert(0,str(ROOT/'.cache/LIBERO'))
import cv2
import h5py
import numpy as np
import torch
import mujoco
from libero.libero import benchmark, get_libero_path
from libero.libero.envs import OffScreenRenderEnv
from export_robot import export_model, geom_pose, write_json, PUBLIC


def main():
    global PUBLIC
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('trace',type=Path)
    parser.add_argument('--method',choices=['nudge','naive'],default='nudge')
    parser.add_argument('--pilot',action='store_true',help='Export the historical demo pilot separately from current NUDGE')
    parser.add_argument('--video',type=Path,help='Original pre-action recording; horizontal mirror is corrected for display')
    parser.add_argument('--measured-joints',action='store_true',help='Use recorded joints for robot poses; object poses remain approximate action replay')
    parser.add_argument('--output-root',type=Path,default=ROOT,help='Export public assets and validation reports into an isolated directory')
    args=parser.parse_args()
    import export_robot
    PUBLIC=export_robot.PUBLIC=ROOT if args.output_root.resolve()==ROOT else args.output_root/'public'
    (PUBLIC/'videos').mkdir(parents=True,exist_ok=True)
    with h5py.File(args.trace) as h:
        attrs=dict(h.attrs);rows={k:v[:] for k,v in h.items()}
    expected_controller='larp' if args.method=='nudge' else 'naive_async'
    assert attrs['controller']==expected_controller, 'Trace controller does not match requested method'
    output_name='libero' if args.method=='nudge' else 'libero-naive'
    if args.pilot:output_name='libero-pilot-'+args.method
    model_name='libero-pilot' if args.pilot else 'libero'
    recorded_success=bool(attrs.get('success',np.any(rows['is_success'])))
    suite=benchmark.get_benchmark_dict()[attrs['suite']]()
    task=suite.get_task(int(attrs['task_id']))
    print('Replaying:',task.language,flush=True)
    env=OffScreenRenderEnv(bddl_file_name=str(Path(get_libero_path('bddl_files'))/task.problem_folder/task.bddl_file),camera_heights=256,camera_widths=256,control_freq=20)
    env.reset();env.seed(int(attrs['seed']));env.reset()
    states=torch.load(Path(get_libero_path('init_states'))/task.problem_folder/task.init_states_file,weights_only=False)
    obs=env.set_init_state(states[int(attrs['init_state_id'])%len(states)])
    for _ in range(10):obs,_,_,_=env.step([0,0,0,0,0,0,-1])
    for robot in env.robots:robot.controller.use_delta=True
    model=env.sim.model._model
    pose_data=mujoco.MjData(model) if args.measured_joints else None
    kinematic_errors=[]
    if args.measured_joints:assert 'joint_pos' in rows
    camera_id=mujoco.mj_name2id(model,mujoco.mjtObj.mjOBJ_CAMERA,'agentview')
    camera_pose=dict(position=env.sim.data.cam_xpos[camera_id].tolist(),
                     rotation=env.sim.data.cam_xmat[camera_id].reshape(3,3).tolist(),
                     fov=float(model.cam_fovy[camera_id]))
    # robosuite uses group 1 for visual geometry, group 0 for collisions.
    ids=[i for i in range(model.ngeom) if model.geom_group[i]==1 and model.geom_rgba[i,3]>0]
    errors,gripper_errors,frames,steps,chunks=[],[],[],[],[]
    folder=args.output_root/'preview'/output_name;folder.mkdir(parents=True,exist_ok=True)
    video=cv2.VideoWriter(str(folder/'replay.avi'),cv2.VideoWriter_fourcc(*'MJPG'),20,(256,256))
    chunk_source=-1
    for i,action in enumerate(rows['action_emitted']):
        errors.append(float(np.linalg.norm(obs['robot0_eef_pos']-rows['eef_pos'][i])))
        gripper_errors.append(float(np.max(np.abs(obs['robot0_gripper_qpos']-rows['obs_state'][i,-2:]))))
        if i<3:print('step',i,'EEF error',errors[-1],flush=True)
        # OpenGL pixels need vertical inversion for display, not horizontal mirroring.
        video.write(cv2.cvtColor(obs['agentview_image'][::-1],cv2.COLOR_RGB2BGR))
        eef=obs['robot0_eef_pos']
        if args.measured_joints:
            # Separate data keeps measured-pose rendering from changing replay dynamics.
            pose_data.qpos[:]=env.sim.data.qpos
            pose_data.qpos[env.robots[0]._ref_joint_pos_indexes]=rows['joint_pos'][i]
            pose_data.qpos[env.robots[0]._ref_gripper_joint_pos_indexes]=rows['obs_state'][i,-2:]
            mujoco.mj_forward(model,pose_data)
            eef=pose_data.site_xpos[env.robots[0].eef_site_id].copy()
            kinematic_errors.append(float(np.linalg.norm(eef-rows['eef_pos'][i])))
        frames.append(dict(t=i/20,sequence=i,video={'agentview':i/20},pose=geom_pose(pose_data if args.measured_joints else env.sim.data._data,ids),tip=eef.round(6).tolist(),joints=(rows['joint_pos'][i] if args.measured_joints else obs['robot0_joint_pos']).tolist()))
        if i==0 or rows.get('policy_queried',rows['exec_step']==0)[i] or not np.array_equal(rows['vla_action_chunk'][i],rows['vla_action_chunk'][i-1]):
            chunk_source=i
            # A relative OSC action is not an absolute Cartesian pose. Do not plot a fictional rollout of the chunk.
            chunks.append(dict(source=i,t=i/20,actions=rows['vla_action_chunk'][i].round(6).tolist(),path=[]))
        nominal_tip=eef+env.robots[0].controller.scale_action(rows['action_raw_chunk'][i,:6])[:3]
        corrected_tip=eef+env.robots[0].controller.scale_action(action[:6])[:3]
        steps.append(dict(t=i/20,source=chunk_source,actionIndex=int(rows['action_chunk_idx'][i]),bootstrap=bool(rows['is_bootstrap_chunk'][i]),delay=int(rows['realized_delay'][i]) if 'realized_delay' in rows else int(attrs['delay_steps']),nominal=rows['action_raw_chunk'][i].round(6).tolist(),corrected=action.round(6).tolist(),emitted=action.round(6).tolist(),correction=float(np.linalg.norm(action-rows['action_raw_chunk'][i])),nominalTip=nominal_tip.round(6).tolist(),correctedTip=corrected_tip.round(6).tolist()))
        obs,_,_,_=env.step(action)
    video.release()
    report=dict(frames=len(frames),max_eef_error_m=max(errors),mean_eef_error_m=float(np.mean(errors)),max_gripper_error_m=max(gripper_errors),recorded_success=recorded_success,replayed_success=bool(env.check_success()),mujoco=mujoco.__version__,robosuite='1.4.1',libero_commit='8f1084e3132a39270c3a13ebe37270a43ece2a01',threshold_m=.001)
    report['passed']=report['max_eef_error_m']<=.001 and report['max_gripper_error_m']<=.001 and report['recorded_success']==report['replayed_success']
    report['action_replay_passed']=report['passed']
    report['pose_source']='recorded joints; approximate replayed objects' if args.measured_joints else 'validated action replay'
    if args.measured_joints:
        report['max_kinematic_eef_error_m']=max(kinematic_errors)
        report['passed']=max(kinematic_errors)<=.001 and report['recorded_success']==report['replayed_success']
    report['method']=args.method
    write_json(args.output_root/'docs'/f'{output_name}-replay-validation.json',report)
    print(json.dumps(report,indent=2),flush=True)
    if not report['passed']:
        env.close();raise SystemExit('Replay did not meet the fidelity gate; public rollout was not written.')
    export_model(model,model_name,ids)
    model_path=PUBLIC/f'models/{model_name}/model.json'
    model_export=json.loads(model_path.read_text());model_export['camera']=camera_pose;write_json(model_path,model_export)
    video_input=folder/'replay.avi'
    video_filter=[]
    if args.video:
        cap=cv2.VideoCapture(str(args.video));assert int(cap.get(cv2.CAP_PROP_FRAME_COUNT))==len(frames) and abs(cap.get(cv2.CAP_PROP_FPS)-20)<.001;cap.release()
        video_input=args.video;video_filter=['-vf','hflip']
    subprocess.run(['ffmpeg','-v','error','-y','-i',str(video_input),*video_filter,'-c:v','libx264','-pix_fmt','yuv420p','-movflags','+faststart',str(PUBLIC/f'videos/{output_name}-agentview.mp4')],check=True)
    subprocess.run(['ffmpeg','-v','error','-y','-i',str(PUBLIC/f'videos/{output_name}-agentview.mp4'),'-frames:v','1',str(PUBLIC/f'videos/{output_name}-agentview.jpg')],check=True)
    error_label = '< 0.001' if max(errors)*1000 < .001 else f'{max(errors)*1000:.3f}'
    setting={key:attrs[key].item() if hasattr(attrs[key],'item') else attrs[key] for key in ['suite','task_id','seed','init_state_id','delay_steps','exec_horizon','exec_mode','bootstrap_mode']}
    setting['delay_profile']=attrs.get('delay_profile','fixed')
    pilot_label='LARP path pilot' if str(attrs.get('controller_artifact','')).endswith('/path/best.pt') else 'LARP demo pilot'
    label=(pilot_label if args.pilot else 'NUDGE') if args.method=='nudge' else 'Naive asynchronous'
    note=f'{label} · maximum end-effector replay error {error_label} mm. '+('Original rollout video, mirrored to align with the 3D camera. ' if args.video else 'Camera video is reconstructed. ')
    if args.measured_joints:note='Robot poses use recorded joints; object motion is approximate. Original camera recording shown with corrected display orientation. '
    if args.pilot:note+='Earlier demonstration-supervised checkpoint; this qualitative pilot is separate from the paper’s final NUDGE results. '
    write_json(PUBLIC/f'data/{output_name}.json',dict(name=args.method,label=label,poseSource=report['pose_source'],kind='libero',model=model_name,duration=frames[-1]['t'],frames=frames,steps=steps,chunks=chunks,videos={'agentview':f'videos/{output_name}-agentview.mp4'},cameraSource='recorded' if args.video else 'reconstructed',task=task.language,setting=setting,success=recorded_success,note=note))
    shutil.copy2(ROOT/'.cache/LIBERO/LICENSE',PUBLIC/f'models/{model_name}/LICENSE.txt')
    env.close()


if __name__=='__main__':main()
