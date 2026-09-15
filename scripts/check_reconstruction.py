"""Check four-camera decode and image overlap before attempting metric reconstruction."""
import itertools
import json
from pathlib import Path
import cv2
import numpy as np

root=Path(__file__).resolve().parents[1]
episode=json.loads((root/'public/data/nudge.json').read_text())
features={};report={'cameras':{},'pairs':[],'calibration_available':False,
    'conclusion':'Image matches alone do not establish metric camera poses or a valid dynamic reconstruction. Supply intrinsics, distortion, fixed-camera extrinsics, and wrist hand-eye transforms; depth or a static multi-view scan would strengthen the background reconstruction.'}
sift=cv2.SIFT_create(nfeatures=4000)
for name,path in episode['videos'].items():
    capture=cv2.VideoCapture(str(root/'public'/path));frames=[];count=0
    while True:
        ok,frame=capture.read()
        if not ok:break
        if count in (0,70,140):frames.append((count,frame))
        count+=1
    report['cameras'][name]={'decoded_frames':count,'fps':capture.get(cv2.CAP_PROP_FPS),'width':capture.get(cv2.CAP_PROP_FRAME_WIDTH),'height':capture.get(cv2.CAP_PROP_FRAME_HEIGHT)}
    capture.release()
    assert count==len(episode['frames']),f'{name}: missing encoded frames'
    features[name]={i:sift.detectAndCompute(cv2.cvtColor(image,cv2.COLOR_BGR2GRAY),None) for i,image in frames}
matcher=cv2.BFMatcher()
for a,b in itertools.combinations(features,2):
    for i in (0,70,140):
        ka,da=features[a][i];kb,db=features[b][i]
        matches=[pair[0] for pair in matcher.knnMatch(da,db,k=2) if len(pair)==2 and pair[0].distance<.7*pair[1].distance]
        inliers=0
        if len(matches)>=8:
            pa=np.float32([ka[m.queryIdx].pt for m in matches]);pb=np.float32([kb[m.trainIdx].pt for m in matches])
            F,mask=cv2.findFundamentalMat(pa,pb,cv2.FM_RANSAC,1.5,.999)
            inliers=int(mask.sum()) if F is not None and mask is not None else 0
        report['pairs'].append(dict(a=a,b=b,frame=i,ratio_matches=len(matches),fundamental_inliers=inliers))
(root/'docs/four-camera-diagnostic.json').write_text(json.dumps(report,indent=2))
print(json.dumps(report,indent=2))
