import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {loadAsset} from './load.js';
import {sampleAt,correctionScale} from './timeline.js';

// Share in-flight downloads and decoded bytes across the two independent viewers.
const models=new Map(),files=new Map(),images=new Map();
const QMAX=16383,NORM=31; // Grid of the packed meshes, see scripts/export_look.py.
const phone=matchMedia('(pointer: coarse)').matches||Math.min(screen.width,screen.height)<700;
// Stage and trail colors as before, they match the legend strip in style.css.
const BACKGROUND=0x24352e,CHUNK=0xb0b7aa;
// Path in the style of Fig. 1: time ramp (teal at the start, purple at the end), orange correction arrows, black gripper command dot.
const RAMP=['#fde725','#35b779','#482878'].map(h=>new THREE.Color(h)),RAMP_START=.62,ARROW=0xc24e00,EDGE=0xf4f1ea;
function ramp(t,color=new THREE.Color()){
  const u=(RAMP_START+(1-RAMP_START)*Math.min(Math.max(t,0),1))*(RAMP.length-1),i=Math.min(Math.floor(u),RAMP.length-2);
  return color.copy(RAMP[i]).lerp(RAMP[i+1],u-i);
}
const FADE=[1.0,2.4],CENTER=[-.1,0]; // The floor is opaque inside FADE[0] meters of CENTER and gone at FADE[1].

const cached=(map,key,make)=>{if(!map.has(key))map.set(key,make().catch(error=>{map.delete(key);throw error;}));return map.get(key);};
const file=path=>cached(files,path,()=>loadAsset(path,'arrayBuffer'));
// Textures load as JPEG bytes through the same sidecar path as the models (gz and js), so sandbox mode works.
const image=path=>cached(images,path,async()=>createImageBitmap(new Blob([await loadAsset(path,'arrayBuffer')],{type:'image/jpeg'})));

// ---- packed mesh decoding (mirror of decode() in scripts/export_look.py) ----
function planes(buffer,offset,count,width){
  const raw=new Uint8Array(buffer,offset,count*width),out=new Float64Array(count);
  for(let k=0;k<width;k++){const base=k*count,scale=2**(8*k);for(let i=0;i<count;i++)out[i]+=raw[base+i]*scale;}
  return out;
}
const unzig=v=>v%2===0?v/2:-(v+1)/2;
function decodeMesh(buffer,item){
  const n=item.vertexCount,[x0,y0,z0,x1,y1,z1]=item.bounds,lo=[x0,y0,z0],span=[x1-x0||1,y1-y0||1,z1-z0||1];
  const position=new Float32Array(n*3),raw=planes(buffer,item.vertexOffset,n*3,2),run=[0,0,0];
  for(let i=0;i<n;i++)for(let c=0;c<3;c++){run[c]=(run[c]+unzig(raw[i*3+c]))&0xffff;position[i*3+c]=lo[c]+run[c]/QMAX*span[c];}
  let uv=null;
  if(item.uvOffset>=0){
    const [u0,v0,u1,v1]=item.uvRange,us=[u1-u0||1,v1-v0||1],ur=planes(buffer,item.uvOffset,n*2,2),state=[0,0];uv=new Float32Array(n*2);
    for(let i=0;i<n;i++){state[0]=(state[0]+unzig(ur[i*2]))&0xffff;state[1]=(state[1]+unzig(ur[i*2+1]))&0xffff;uv[i*2]=u0+state[0]/QMAX*us[0];uv[i*2+1]=(v0+state[1]/QMAX*us[1]);}
  }
  const normal=new Float32Array(n*3),nr=planes(buffer,item.normalOffset,n*2,1),oct=[0,0];
  for(let i=0;i<n;i++){
    for(let c=0;c<2;c++){oct[c]=(oct[c]+unzig(nr[i*2+c]))&255;}
    let x=(oct[0]>127?oct[0]-256:oct[0])/NORM,y=(oct[1]>127?oct[1]-256:oct[1])/NORM,z=1-Math.abs(x)-Math.abs(y);
    if(z<0){const fx=(1-Math.abs(y))*(x>=0?1:-1);y=(1-Math.abs(x))*(y>=0?1:-1);x=fx;}
    const length=Math.hypot(x,y,z)||1;normal[i*3]=x/length;normal[i*3+1]=y/length;normal[i*3+2]=z/length;
  }
  const rows=planes(buffer,item.indexOffset,item.indexCount,item.indexBytes),index=new Uint32Array(item.indexCount);
  let first=0;
  for(let t=0;t<item.indexCount;t+=3){first+=unzig(rows[t]);index[t]=first;index[t+1]=first+unzig(rows[t+1]);index[t+2]=first+unzig(rows[t+2]);}
  return {position,uv,normal,index};
}

function loadModel(name){
  return cached(models,name,async()=>{
    const model=await loadAsset(`models/${name}/model.json`);
    if(model.format!==2){model.buffer=await loadAsset(`models/${name}/geometry.bin`,'arrayBuffer');return model;}
    const paths=new Set([`models/${name}/${model.look}`,...model.lookMeshes.filter(m=>m?.file).map(m=>m.file)]);
    const [buffers,bitmaps]=await Promise.all([
      Promise.all([...paths].map(async path=>[path,await file(path)])),
      Promise.all([...new Set(model.materials.map(m=>m.map).filter(Boolean))].map(async path=>[path,await image(path)]))
    ]);
    model.files=new Map(buffers);model.bitmaps=new Map(bitmaps);model.lookPath=`models/${name}/${model.look}`;
    return model;
  });
}

export async function createRobot(stage, onViewChange=()=>{}) {
  const renderer = new THREE.WebGLRenderer({antialias:true, alpha:false, powerPreference:'high-performance'});
  renderer.setPixelRatio(Math.min(devicePixelRatio, phone?1.5:2));
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=.85;
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFShadowMap;
  // Shadows only change when poses change, not when the camera orbits.
  renderer.shadowMap.autoUpdate=false;
  const scene = new THREE.Scene();
  scene.background=new THREE.Color(BACKGROUND);
  const pmrem=new THREE.PMREMGenerator(renderer);
  const environment=new RoomEnvironment();
  scene.environment=pmrem.fromScene(environment,.04).texture;scene.environmentIntensity=.4;
  environment.dispose();pmrem.dispose();
  const camera = new THREE.PerspectiveCamera(42, 1, .005, 50);
  camera.up.set(0,0,1);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enabled = true; controls.enableDamping = false;
  renderer.domElement.style.touchAction='none';
  controls.minDistance = .2; controls.maxDistance = 5;
  // One warm sun for the soft shadows, the room light comes from the environment map.
  const sun = new THREE.DirectionalLight(0xfff0dd, 3.2);
  sun.castShadow=true;sun.shadow.mapSize.set(phone?1024:2048,phone?1024:2048);sun.shadow.bias=-.0004;sun.shadow.normalBias=.004;sun.shadow.radius=6;
  Object.assign(sun.shadow.camera,{left:-1.1,right:1.1,top:1.1,bottom:-1.1,near:.5,far:6});
  sun.position.set(.9,-1.2,2.4);sun.target.position.set(-.1,0,.1);scene.add(sun,sun.target);
  // The floor fades out with distance by alpha, so the clear color shows through and there is no horizon line.
  function fade(material){
    material.transparent=true;
    material.onBeforeCompile=shader=>{
      shader.uniforms.fadeCenter={value:new THREE.Vector2(...CENTER)};shader.uniforms.fadeRange={value:new THREE.Vector2(...FADE)};
      shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec2 vFloorXY;').replace('#include <begin_vertex>','#include <begin_vertex>\nvFloorXY=(modelMatrix*vec4(position,1.0)).xy;');
      shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec2 vFloorXY;uniform vec2 fadeCenter;uniform vec2 fadeRange;')
        .replace('#include <alphamap_fragment>','#include <alphamap_fragment>\ndiffuseColor.a*=1.0-smoothstep(fadeRange.x,fadeRange.y,length(vFloorXY-fadeCenter));');
    };
    return material;
  }
  // ALOHA2 without a scene: the old green grid, over a floor that only catches shadows.
  const grid=new THREE.GridHelper(2,20,0x5c7664,0x344b3e);grid.rotation.x=Math.PI/2;grid.position.z=-.005;grid.visible=false;scene.add(grid);
  const floor=new THREE.Mesh(new THREE.PlaneGeometry(6,6),new THREE.ShadowMaterial({opacity:.4}));
  floor.receiveShadow=true;floor.position.z=-.002;floor.visible=false;scene.add(floor);
  // Soft contact shadow under each loose object: a dark radial blob on the table that follows the object.
  const blobTexture=(()=>{const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d'),r=g.createRadialGradient(32,32,0,32,32,32);
    r.addColorStop(0,'rgba(0,0,0,.95)');r.addColorStop(.5,'rgba(0,0,0,.6)');r.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=r;g.fillRect(0,0,64,64);return new THREE.CanvasTexture(c);})();
  const blobs=new THREE.Group();scene.add(blobs);
  stage.append(renderer.domElement);
  stage.querySelector('.robot-fallback')?.remove();
  const robot = new THREE.Group();scene.add(robot);
  let sunBase=null, sceneMeshes=[], modelName, meshes = [], blobMeshes=[], token = 0, defaultCamera, syncing = false, textures=[];
  const chunkLine=new THREE.Line(new THREE.BufferGeometry(),new THREE.LineBasicMaterial({color:CHUNK,depthTest:false,transparent:true,opacity:.55}));chunkLine.renderOrder=3;scene.add(chunkLine);
  const flat=color=>new THREE.MeshBasicMaterial({color,depthTest:false,transparent:true,toneMapped:false});
  const pathMaterial=new THREE.MeshBasicMaterial({vertexColors:true,depthTest:false,toneMapped:false}),edgeMaterial=flat(EDGE);pathMaterial.transparent=true; // same pass as the fading floor, after it (renderOrder), edge first and the ramp tube on top
  const pathMesh=new THREE.Mesh(new THREE.BufferGeometry(),pathMaterial),edgeMesh=new THREE.Mesh(new THREE.BufferGeometry(),edgeMaterial);
  edgeMesh.renderOrder=3;pathMesh.renderOrder=4;pathMesh.visible=edgeMesh.visible=false;scene.add(edgeMesh,pathMesh);
  const dotEdge=new THREE.Mesh(new THREE.SphereGeometry(.0078,16,10),flat(EDGE)),dot=new THREE.Mesh(new THREE.SphereGeometry(.0058,16,10),flat(0x0b0b0b));
  dotEdge.renderOrder=5;dot.renderOrder=6;dotEdge.visible=dot.visible=false;scene.add(dotEdge,dot);
  const shaftGeometry=new THREE.CylinderGeometry(.0016,.0016,1,8).rotateX(Math.PI/2).translate(0,0,.5),headGeometry=new THREE.ConeGeometry(.0052,1,12).rotateX(Math.PI/2).translate(0,0,-.5);
  const arrows=new THREE.Group();scene.add(arrows);
  function arrow(i){
    if(!arrows.children[i]){
      const material=flat(ARROW),group=new THREE.Group(),shaft=new THREE.Mesh(shaftGeometry,material),head=new THREE.Mesh(headGeometry,material);
      shaft.renderOrder=head.renderOrder=5;group.add(shaft,head);group.userData={shaft,head,material};arrows.add(group);
    }
    return arrows.children[i];
  }
  function render() { renderer.render(scene,camera); }
  function resize(){const {width,height}=stage.getBoundingClientRect();if(!width||!height)return;renderer.setSize(width,height,false);camera.aspect=width/height;camera.updateProjectionMatrix();render();}
  new ResizeObserver(resize).observe(stage);
  function getView(){return {position:camera.position.toArray(),up:camera.up.toArray(),target:controls.target.toArray(),fov:camera.fov};}
  function setView(view){syncing=true;camera.position.fromArray(view.position);camera.up.fromArray(view.up);controls.target.fromArray(view.target);camera.fov=view.fov;camera.updateProjectionMatrix();controls.update();syncing=false;render();}
  controls.addEventListener('change',()=>{render();if(!syncing)onViewChange(getView());});
  function reset(){
    if(defaultCamera){
      const r=defaultCamera.rotation;
      camera.position.fromArray(defaultCamera.position);camera.up.set(r[0][1],r[1][1],r[2][1]);
      controls.target.copy(camera.position).add(new THREE.Vector3(-r[0][2],-r[1][2],-r[2][2]));
      camera.fov=defaultCamera.fov;
    }else{camera.up.set(0,0,1);camera.position.set(1.3,-1.5,1.2);controls.target.set(0,0,.3);camera.fov=42;}
    camera.updateProjectionMatrix();controls.update();render();
  }
  function setLine(line, points){line.geometry.dispose();line.geometry=new THREE.BufferGeometry().setFromPoints(points.map(p=>new THREE.Vector3(...p)));}

  function texture(model,path,repeat){
    const bitmap=model.bitmaps.get(path),t=new THREE.Texture(bitmap);
    t.colorSpace=THREE.SRGBColorSpace;t.flipY=false;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.generateMipmaps=true;t.minFilter=THREE.LinearMipmapLinearFilter;
    t.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());t.needsUpdate=true;textures.push(t);return t;
  }
  function look(model){
    const cacheGeometry=new Map(),mats=model.materials.map(m=>{
      const material=new THREE.MeshStandardMaterial({color:new THREE.Color().setRGB(...m.color,THREE.LinearSRGBColorSpace),roughness:m.roughness,metalness:m.metalness,
        side:m.double?THREE.DoubleSide:THREE.FrontSide,transparent:m.opacity<1,opacity:m.opacity});
      if(m.map)material.map=texture(model,m.map);
      if(m.uniform)material.color.multiplyScalar(.55); // darker warm gray of Fig. 1
      return material;
    });
    // Primitive faces repeat the texture per meter when MuJoCo's texuniform is on.
    const scaleUV=(geometry,m,dims)=>{
      const uv=geometry.attributes.uv,faceCount=dims.length;
      for(let i=0;i<uv.count;i++){const [du,dv]=dims[Math.floor(i/(uv.count/faceCount))];
        uv.setXY(i,uv.getX(i)*(m.uniform?m.repeat[0]*du:m.repeat[0]),uv.getY(i)*(m.uniform?m.repeat[1]*dv:m.repeat[1]));}
    };
    return model.geoms.map(g=>{
      const m=model.materials[g.material];let geometry,room=false;
      if(g.type===7){
        const key=g.mesh;
        if(!cacheGeometry.has(key)){
          const item=model.lookMeshes[g.mesh],data=decodeMesh(item.file?model.files.get(item.file):model.files.get(model.lookPath),item);
          const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(data.position,3));geo.setAttribute('normal',new THREE.BufferAttribute(data.normal,3));
          if(data.uv)geo.setAttribute('uv',new THREE.BufferAttribute(data.uv,2));geo.setIndex(new THREE.BufferAttribute(data.index,1));geo.computeBoundingSphere();cacheGeometry.set(key,geo);
        }
        geometry=cacheGeometry.get(key);
      }else if(g.type===6){const [a,b,c]=g.size.map(s=>s*2);geometry=new THREE.BoxGeometry(a,b,c);scaleUV(geometry,m,[[b,c],[b,c],[a,c],[a,c],[a,b],[a,b]]);room=true;}
      else if(g.type===0){const a=g.size[0]*2,b=g.size[1]*2;geometry=new THREE.PlaneGeometry(a,b);scaleUV(geometry,m,[[a,b]]);room=true;}
      else if(g.type===2)geometry=new THREE.SphereGeometry(g.size[0],24,16);
      else if(g.type===3||g.type===5){geometry=g.type===3?new THREE.CapsuleGeometry(g.size[0],2*g.size[1],6,16):new THREE.CylinderGeometry(g.size[0],g.size[0],2*g.size[1],24);geometry.rotateX(Math.PI/2);}
      else if(g.type===4){geometry=new THREE.SphereGeometry(1,24,16);geometry.scale(...g.size);}
      else geometry=new THREE.PlaneGeometry(4,4);
      if(g.type===0&&!mats[g.material].userData.faded){fade(mats[g.material]);mats[g.material].userData.faded=true;}
      const mesh=new THREE.Mesh(geometry,mats[g.material]);
      mesh.castShadow=g.role!=='room';mesh.receiveShadow=true;mesh.userData.role=g.role;
      // Hide only the walls (room boxes), the dark stage stays. A tabletop is a box of role object: keep it, it shades and is shaded.
      mesh.visible=!(g.role==='room'&&g.type===6);
      if(g.role==='object'&&g.type===6&&g.size[0]>.3){mesh.userData.tableTop=g.size[2];mesh.userData.tableHalf=[g.size[0],g.size[1]];}
      return mesh;
    });
  }
  function basic(model){
    // Format 1 (ALOHA2): positions and indices only, flat color per geom.
    const geometries=model.meshes.map(m=>{
      const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(new Float32Array(model.buffer,m.vertexOffset,m.vertexCount),3));geometry.setIndex(new THREE.BufferAttribute(new Uint32Array(model.buffer,m.indexOffset,m.indexCount),1));geometry.computeVertexNormals();return geometry;
    });
    return model.geoms.map(g=>{
      let geometry;
      if(g.type===7)geometry=geometries[g.mesh];
      else if(g.type===6)geometry=new THREE.BoxGeometry(...g.size.map(s=>s*2));
      else if(g.type===2)geometry=new THREE.SphereGeometry(g.size[0],16,10);
      else if(g.type===3||g.type===5){geometry=g.type===3?new THREE.CapsuleGeometry(g.size[0],2*g.size[1],4,12):new THREE.CylinderGeometry(g.size[0],g.size[0],2*g.size[1],16);geometry.rotateX(Math.PI/2);}
      else if(g.type===4){geometry=new THREE.SphereGeometry(1,16,10);geometry.scale(...g.size);}
      else geometry=new THREE.PlaneGeometry(4,4);
      const color=new THREE.Color().setRGB(...g.rgba.slice(0,3),THREE.LinearSRGBColorSpace);
      const mesh=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({color,roughness:.5,metalness:.2,side:THREE.DoubleSide,transparent:g.rgba[3]<1,opacity:g.rgba[3]}));
      mesh.castShadow=true;mesh.receiveShadow=true;return mesh;
    });
  }
  async function load(name,scene=null){
    // `scene` names an extra model (ALOHA2 table and objects) that is drawn next to the robot with the same light and shadows.
    const key=`${name}|${scene}`;
    if(modelName===key){++token;return;}
    const id=++token;
    const [model,sceneModel]=await Promise.all([loadModel(name),scene?loadModel(scene):null]);
    if(id!==token)return;
    robot.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});textures.forEach(t=>t.dispose());textures=[];robot.clear();
    meshes=model.format===2?look(model):basic(model);
    sceneMeshes=sceneModel?(sceneModel.format===2?look(sceneModel):basic(sceneModel)):[];
    for(const mesh of [...meshes,...sceneMeshes]){mesh.matrixAutoUpdate=false;robot.add(mesh);}
    if(sunBase){sun.position.z-=sunBase;sun.target.position.z-=sunBase;}sunBase=null;
    blobs.clear();blobMeshes=[];
    for(const mesh of [...meshes,...sceneMeshes]){
      if(mesh.userData.role!=='object'||mesh.userData.tableTop!==undefined)continue;
      mesh.geometry.boundingSphere??mesh.geometry.computeBoundingSphere();
      // Footprint radius from the xy extent of the box, a bounding sphere would blow up for tall things like the robot stand.
      mesh.geometry.boundingBox??mesh.geometry.computeBoundingBox();const bb=mesh.geometry.boundingBox;
      const radius=Math.max(.02,Math.min(.3,Math.hypot(bb.max.x-bb.min.x,bb.max.y-bb.min.y)/2*1.2));
      const blob=new THREE.Mesh(new THREE.PlaneGeometry(2*radius,2*radius),new THREE.MeshBasicMaterial({map:blobTexture,transparent:true,depthWrite:false,opacity:.9}));
      blob.userData.radius=radius;blob.userData.rest=null;blob.position.z=.001;blob.renderOrder=1;blobs.add(blob);blobMeshes.push([mesh,blob]);
    }
    // Format 1 has no room: shadow catcher plus grid, the grid goes away once a scene brings its own table.
    floor.visible=model.format!==2;floor.position.z=-.002;grid.visible=model.format!==2&&!sceneModel;
    modelName=key;defaultCamera=model.camera;reset();
    renderer.shadowMap.needsUpdate=true;
  }
  const cache=new WeakMap();
  function info(episode){
    // Arrows: every third step with a nonzero correction. Gripper dot: first closing command (LIBERO only, the ALOHA2 export has no gripper command).
    if(!cache.has(episode)){
      const arrowSteps=episode.steps.filter(s=>s.correction>0&&s.nominalTip&&s.correctedTip).filter((_,k)=>k%3===0);
      const close=episode.kind==='libero'?episode.steps.find(s=>s.emitted?.[6]>0):null;
      cache.set(episode,{arrowSteps,close});
    }
    return cache.get(episode);
  }
  const tmp=new THREE.Vector3(),direction=new THREE.Vector3(),up=new THREE.Vector3(0,0,1),color=new THREE.Color();
  function drawPath(episode,index,span){
    const all=episode.frames,last=Math.min(index,all.length-1);
    // Drop samples closer than 0.5 mm to the previous one: the spline needs distinct points (a still robot would give NaN).
    const frames=[];for(let i=0;i<=last;i++){const f=all[i];if(!frames.length||Math.hypot(f.tip[0]-frames.at(-1).tip[0],f.tip[1]-frames.at(-1).tip[1],f.tip[2]-frames.at(-1).tip[2])>5e-4)frames.push(f);}
    const count=frames.length;
    pathMesh.visible=edgeMesh.visible=count>1;
    if(count<2)return;
    const points=frames.map(f=>new THREE.Vector3(...f.tip)),cumulative=[0];
    for(let i=1;i<count;i++)cumulative.push(cumulative[i-1]+points[i].distanceTo(points[i-1]));
    const length=cumulative[count-1];
    const segments=Math.min(600,Math.max(2,(count-1)*2)),curve=new THREE.CatmullRomCurve3(points,false,'centripetal');
    pathMesh.geometry.dispose();edgeMesh.geometry.dispose();
    const geometry=new THREE.TubeGeometry(curve,segments,.003,6,false),ring=geometry.attributes.position.count/(segments+1),colors=new Float32Array(geometry.attributes.position.count*3);
    // Color by time: the ring at arc length s gets the time of the path sample at s, on the shared scale `span`.
    for(let r=0,k=0;r<=segments;r++){
      const s=r/segments*length;while(k<count-2&&cumulative[k+1]<s)k++;
      const f=(s-cumulative[k])/Math.max(cumulative[k+1]-cumulative[k],1e-9),t=(frames[k].t+(frames[k+1].t-frames[k].t)*Math.min(Math.max(f,0),1))/span;
      ramp(t,color);for(let v=0;v<ring;v++){colors.set([color.r,color.g,color.b],(r*ring+v)*3);}
    }
    geometry.setAttribute('color',new THREE.BufferAttribute(colors,3));
    pathMesh.geometry=geometry;edgeMesh.geometry=new THREE.TubeGeometry(curve,segments,.0045,6,false);
  }
  function drawArrows(episode,time){
    const scale=correctionScale(episode),shown=info(episode).arrowSteps.filter(s=>s.t<=time);
    shown.forEach((s,i)=>{
      const g=arrow(i),current=i===shown.length-1;
      tmp.fromArray(s.nominalTip);direction.fromArray(s.correctedTip).sub(tmp).multiplyScalar(scale);
      if(!(direction.length()>1e-9)){g.visible=false;return;}
      const length=direction.length(),head=Math.min(.014,Math.max(.007,length*.4)),shaft=Math.max(length-head,.0005);
      g.position.copy(tmp);g.quaternion.setFromUnitVectors(up,direction.normalize());
      g.userData.shaft.scale.set(1,1,shaft);g.userData.head.scale.set(1,1,head);g.userData.head.position.set(0,0,shaft+head);
      g.userData.material.opacity=current?1:.5;g.visible=true;
    });
    for(let i=shown.length;i<arrows.children.length;i++)arrows.children[i].visible=false;
  }
  function update(episode, frame, step, chunk, index, span=episode.duration, scene=null){
    if(modelName!==`${episode.model}|${episode.scene?.model??null}`)return;
    // Scene poses: one entry per robot frame, same order, so the same index drives both.
    if(scene)sceneMeshes.forEach((mesh,i)=>{const p=scene.pose.slice(i*12,i*12+12);mesh.matrix.set(p[3],p[4],p[5],p[0],p[6],p[7],p[8],p[1],p[9],p[10],p[11],p[2],0,0,0,1);mesh.matrixWorldNeedsUpdate=true;});
    meshes.forEach((mesh,i)=>{const p=frame.pose.slice(i*12,i*12+12);mesh.matrix.set(p[3],p[4],p[5],p[0],p[6],p[7],p[8],p[1],p[9],p[10],p[11],p[2],0,0,0,1);mesh.matrixWorldNeedsUpdate=true;});
    drawPath(episode,index,span);drawArrows(episode,frame.t);
    chunkLine.geometry.dispose();chunkLine.geometry=new THREE.BufferGeometry().setFromPoints((chunk?.path??[]).map(p=>new THREE.Vector3(...p)));
    const close=info(episode).close,shown=Boolean(close)&&frame.t>=close.t;dot.visible=dotEdge.visible=shown;
    if(shown){const f=episode.frames[Math.max(0,sampleAt(episode.frames,close.t))];dot.position.fromArray(f.tip);dotEdge.position.copy(dot.position);}
    // Aim the sun at the support surface: the table of the Spatial scenes stands 0.9 m above the floor.
    const tableMesh=meshes.find(t=>t.userData.tableTop!==undefined);
    if(tableMesh&&sunBase===null){sunBase=tableMesh.matrix.elements[14]+tableMesh.userData.tableTop;sun.position.z+=sunBase;sun.target.position.z+=sunBase;}
    for(const [mesh,blob] of blobMeshes){
      // Follow the object footprint, fade out as it rises above the table.
      const e=mesh.matrix.elements;
      // Support height: the tabletop if the scene has one, otherwise the floor. Lift is measured from where the object first rested.
      const table=meshes.find(t=>t.userData.tableTop!==undefined),support=table?table.matrix.elements[14]+table.userData.tableTop:0;
      if(blob.userData.rest===null&&table){ // things standing beside the table (robot stand) get no blob
        const [hx,hy]=table.userData.tableHalf,te=table.matrix.elements;
        if(Math.abs(e[12]-te[12])>hx||Math.abs(e[13]-te[13])>hy)blob.userData.skip=true;
      }
      if(blob.userData.skip){blob.visible=false;continue;}
      blob.userData.rest??=e[14];const lift=Math.max(0,e[14]-blob.userData.rest-.02);
      blob.position.set(e[12],e[13],support+.001);blob.material.opacity=.9*Math.max(0,1-lift/.12);blob.visible=blob.material.opacity>.02;
    }
    renderer.shadowMap.needsUpdate=true;
    render();
  }
  function enable(value){controls.enabled=value;renderer.domElement.style.touchAction=value?'none':'pan-y';}
  stage.addEventListener('keydown',event=>{
    if(!controls.enabled)return;
    const delta={'ArrowLeft':.12,'ArrowRight':-.12}[event.key];
    const offset=camera.position.clone().sub(controls.target);
    if(delta){offset.applyAxisAngle(new THREE.Vector3(0,0,1),delta);}
    else if(event.key==='ArrowUp'||event.key==='ArrowDown'){offset.applyAxisAngle(new THREE.Vector3(1,0,0),event.key==='ArrowUp'?.1:-.1);}
    else if(event.key==='+'||event.key==='='){offset.multiplyScalar(.9);}
    else if(event.key==='-'){offset.multiplyScalar(1.1);}
    else return;
    event.preventDefault();camera.position.copy(controls.target).add(offset);controls.update();render();
  });
  // Measurement hooks for the T052 report (renderer statistics and a timed redraw loop).
    stage.nudgeStats=()=>({calls:renderer.info.render.calls,triangles:renderer.info.render.triangles,textures:renderer.info.memory.textures,geometries:renderer.info.memory.geometries});
  stage.nudgeBench=count=>{renderer.shadowMap.needsUpdate=true;const t=performance.now();for(let i=0;i<count;i++){camera.position.x+=1e-4;renderer.render(scene,camera);}renderer.getContext().finish();return (performance.now()-t)/count;};
  resize();return {load,update,reset,enable,getView,setView};
}
