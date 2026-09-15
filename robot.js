import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {loadAsset} from './load.js';

// Share in-flight downloads and decoded bytes across the two independent viewers.
const models=new Map();

export async function createRobot(stage, onViewChange=()=>{}) {
  const renderer = new THREE.WebGLRenderer({antialias:true, alpha:false});
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setClearColor(0x24352e);
  renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=.85;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, .005, 50);
  camera.up.set(0,0,1);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enabled = true; controls.enableDamping = false;
  renderer.domElement.style.touchAction='none';
  controls.minDistance = .2; controls.maxDistance = 5;
  scene.add(new THREE.HemisphereLight(0xecfff3, 0x526757, 2.8));
  const key = new THREE.DirectionalLight(0xffffff, 3);key.position.set(1,-2,3);scene.add(key);
  const fill = new THREE.DirectionalLight(0xc8eced, 2);fill.position.set(-2,1,2);scene.add(fill);
  const grid = new THREE.GridHelper(2, 20, 0x5c7664, 0x344b3e);grid.rotation.x=Math.PI/2;grid.position.z=-.005;scene.add(grid);
  stage.append(renderer.domElement);
  stage.querySelector('.robot-fallback')?.remove();
  const robot = new THREE.Group();scene.add(robot);
  let modelName, meshes = [], token = 0, defaultCamera, syncing = false;
  const lines = [0x74cdb3,0xb0b7aa,0xbc8063].map(color=>{
    const line = new THREE.Line(new THREE.BufferGeometry(),new THREE.LineBasicMaterial({color,depthTest:false,transparent:true,opacity:.95}));line.renderOrder=4;scene.add(line);return line;
  });
  const marker = new THREE.Mesh(new THREE.SphereGeometry(.007,12,8),new THREE.MeshBasicMaterial({color:0xe8bd92,depthTest:false}));marker.renderOrder=5;scene.add(marker);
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
  async function load(name){
    if(modelName===name){++token;return;}
    const id=++token;
    if(!models.has(name))models.set(name,Promise.all([
      fetch(`models/${name}/model.json`).then(r=>{if(!r.ok)throw new Error('Robot geometry is unavailable.');return r.json();}),
      loadAsset(`models/${name}/geometry.bin`,'arrayBuffer')
    ]).catch(error=>{models.delete(name);throw error;}));
    const [model,buffer]=await models.get(name);
    if(id!==token)return;
    robot.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});robot.clear();
    const geometries=model.meshes.map(m=>{
      const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(new Float32Array(buffer,m.vertexOffset,m.vertexCount),3));geometry.setIndex(new THREE.BufferAttribute(new Uint32Array(buffer,m.indexOffset,m.indexCount),1));geometry.computeVertexNormals();return geometry;
    });
    meshes=model.geoms.map(g=>{
      let geometry;
      if(g.type===7)geometry=geometries[g.mesh];
      else if(g.type===6)geometry=new THREE.BoxGeometry(...g.size.map(s=>s*2));
      else if(g.type===2)geometry=new THREE.SphereGeometry(g.size[0],16,10);
      else if(g.type===3||g.type===5){geometry=g.type===3?new THREE.CapsuleGeometry(g.size[0],2*g.size[1],4,12):new THREE.CylinderGeometry(g.size[0],g.size[0],2*g.size[1],16);geometry.rotateX(Math.PI/2);}
      else if(g.type===4){geometry=new THREE.SphereGeometry(1,16,10);geometry.scale(...g.size);}
      else geometry=new THREE.PlaneGeometry(4,4);
      const color=new THREE.Color().setRGB(...g.rgba.slice(0,3));
      const mesh=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({color,roughness:.68,metalness:.1,side:THREE.DoubleSide,transparent:g.rgba[3]<1,opacity:g.rgba[3]}));
      mesh.matrixAutoUpdate=false;robot.add(mesh);return mesh;
    });
    modelName=name;defaultCamera=model.camera;grid.visible=name==='aloha';reset();
  }
  function update(episode, frame, step, chunk, index){
    if(modelName!==episode.model)return;
    meshes.forEach((mesh,i)=>{const p=frame.pose.slice(i*12,i*12+12);mesh.matrix.set(p[3],p[4],p[5],p[0],p[6],p[7],p[8],p[1],p[9],p[10],p[11],p[2],0,0,0,1);mesh.matrixWorldNeedsUpdate=true;});
    setLine(lines[0],episode.frames.slice(0,index+1).map(f=>f.tip));
    setLine(lines[1],chunk?.path??[]);
    setLine(lines[2],step?.nominalTip&&step?.correctedTip?[step.nominalTip,step.correctedTip]:[]);
    marker.visible=Boolean(step?.correctedTip);if(marker.visible)marker.position.set(...step.correctedTip);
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
  resize();return {load,update,reset,enable,getView,setView};
}
