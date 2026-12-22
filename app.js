import {sampleAt,frameAt,stepAt,chunkAt,clampTime,correctionScale} from './timeline.js';
import {loadAsset} from './load.js';
import {renderResearchResults} from './research.js';
const $=id=>document.getElementById(id);
const NS='http://www.w3.org/2000/svg';
function svgNode(tag,attrs={},text=''){const node=document.createElementNS(NS,tag);Object.entries(attrs).forEach(([k,v])=>node.setAttribute(k,v));node.textContent=text;return node;}
function blocks(container,count,selected,past=false){container.replaceChildren(...Array.from({length:count},(_,i)=>{const n=document.createElement('i');n.className=i===selected?'selected':i<selected?(past?'past':'stale'):'';return n;}));}
function delayDemo(){const d=Number($('delay').value);$('delay-value').textContent=`${(d/20).toFixed(2)} s`;$('selected-label').textContent=`Select action ${d} → correct → execute`;blocks($('chunk-blocks'),50,d);}
$('delay').addEventListener('input',delayDemo);delayDemo();
const supervision={demo:['Learn from recorded demonstrations.','Align stale actions from offline inference of the frozen VLA with later recorded observations and expert actions. Train the corrector without collecting delayed robot rollouts.'],rollout:['Learn from delayed-policy states.','NUDGE+ trains the same corrector on states from delayed rollouts. The target is the action the frozen VLA infers from the current observation. This raises success at unseen delays on LIBERO Spatial.']};
function reserveSupervision(){
  ['supervision-title','supervision-copy'].forEach((id,i)=>{const node=$(id),shown=node.textContent;node.style.minHeight='';const height=Math.max(...Object.values(supervision).map(texts=>{node.textContent=texts[i];return node.getBoundingClientRect().height;}));node.textContent=shown;node.style.minHeight=`${height}px`;});
}
reserveSupervision();document.fonts.ready.then(reserveSupervision);addEventListener('resize',reserveSupervision);
for(const type of ['demo','rollout'])$(type+'-supervision').addEventListener('click',()=>{for(const t of ['demo','rollout'])$(t+'-supervision').setAttribute('aria-pressed',String(t===type));[$('supervision-title').textContent,$('supervision-copy').textContent]=supervision[type];});

let episode,comparison,cursor=0,playing=false,last=0,animation=0,robot,robotPromise,comparisonRobot,comparisonRobotPromise,loadToken=0,camera='agentview';
const cache=new Map();const video=$('rollout-video');
function loadRecording(key){
  if(!cache.has(key))cache.set(key,loadAsset(`data/${key}.json`).catch(error=>{cache.delete(key);throw error;}));
  return cache.get(key);
}
const compareVideo=$('compare-video');
const methodLabel=e=>(e.label??(e.name==='nudge'?'NUDGE':'Naive asynchronous'))+(typeof e.success==='boolean'?` · ${e.success?'Success':'Failure'}`:'');
const comparing=()=>document.querySelector('.explorer-views').dataset.view==='compare';
const duration=()=>Math.max(episode?.duration??0,comparing()?(comparison?.duration??0):0);
function syncVideo(element,time){
  if(!Number.isFinite(time)||element.readyState<1||element.seeking)return;
  const target=Math.min(time,Math.max(0,element.duration-.04));
  // Metadata-only loading and servers without Range support can report a zero seekable range.
  // Wait for real media availability rather than repeatedly seeking back to zero.
  const available=Array.from({length:element.seekable.length},(_,i)=>i).some(i=>target>=element.seekable.start(i)&&target<=element.seekable.end(i));
  if(available&&Math.abs(element.currentTime-target)>.012)element.currentTime=target;
}
function pause(){playing=false;cancelAnimationFrame(animation);$('play').innerHTML='▶ <span>Play</span>';$('play').setAttribute('aria-label','Play rollout');}
function drawCorrection(){
  const chart=$('correction-chart');chart.replaceChildren();
  const max=Math.max(.001,...episode.steps.map(s=>s.correction));
  const path=episode.steps.map((s,i)=>`${i?'L':'M'}${(s.t/episode.duration*680+10).toFixed(2)},${(105-s.correction/max*85).toFixed(2)}`).join(' ');
  chart.append(svgNode('line',{x1:10,y1:105,x2:690,y2:105,stroke:'#e9e5e0'}),svgNode('path',{d:path,fill:'none',stroke:episode.name==='naive'?'#707982':'#5f93cd','stroke-width':1.8}),svgNode('text',{x:10,y:12,fill:'#5f5b57','font-size':10},max.toFixed(3)),svgNode('line',{id:'chart-cursor',x1:10,x2:10,y1:15,y2:110,stroke:'#b0682f','stroke-width':2}));
}
// One time scale for the path colors of both linked views, even when the episodes differ in length.
function timeSpan(){return Math.max(episode.duration,comparison?.duration??0);}
function render(){
  if(!episode)return;
  const frame=frameAt(episode,cursor),step=stepAt(episode,cursor),chunk=chunkAt(episode,step),index=Math.max(0,sampleAt(episode.frames,cursor));
  $('timeline').max=String(Math.ceil(duration()*1000)/1000);$('timeline').value=String(cursor);$('time').textContent=`${cursor.toFixed(2)} / ${duration().toFixed(2)} s`;
  const vt=frame.video[camera];
  syncVideo(video,vt);
  $('video-status').textContent=cursor>=episode.duration?'Recording ended':episode.kind==='libero'&&episode.cameraSource!=='recorded'?'Reconstructed camera':'Recorded camera';
  if(comparing()&&comparison){
    const otherFrame=frameAt(comparison,cursor),otherStep=stepAt(comparison,cursor);
    syncVideo(compareVideo,otherFrame.video[camera]);$('compare-status').textContent=cursor>=comparison.duration?'Recording ended · holding last frame':comparison.kind==='libero'&&comparison.cameraSource!=='recorded'?'Reconstructed camera':'Recorded camera';
    {const k=Math.max(0,sampleAt(comparison.frames,cursor));comparisonRobot?.update(comparison,otherFrame,otherStep,chunkAt(comparison,otherStep),k,timeSpan(),comparison.scene?.frames?.[k]);}
  }
  $('correction-value').textContent=step?`${step.correction.toFixed(3)}${episode.kind==='physical'?'°':''}`:'—';
  $('action-value').textContent=step?`${step.bootstrap?'Bootstrap · ':''}action ${step.actionIndex} / ${(chunk?.actions.length??50)-1}`:'Awaiting first command';
  blocks($('action-chunk'),chunk?.actions.length??50,step?.actionIndex??-1,true);
  $('chart-cursor')?.setAttribute('x1',String(Math.min(cursor,episode.duration)/episode.duration*680+10));$('chart-cursor')?.setAttribute('x2',String(Math.min(cursor,episode.duration)/episode.duration*680+10));
  const body=$('joint-table').querySelector('tbody');body.replaceChildren();
  const names=episode.kind==='physical'?['Waist','Shoulder','Elbow','Forearm roll','Wrist angle','Wrist rotate']:['Joint 1 / Δx','Joint 2 / Δy','Joint 3 / Δz','Joint 4 / Δrx','Joint 5 / Δry','Joint 6 / Δrz','Joint 7 / gripper'];
  names.forEach((name,i)=>{const tr=document.createElement('tr');[name,frame.joints?.[i]?.toFixed(4),step?.nominal[i]?.toFixed(4)??'—',step?.corrected[i]?.toFixed(4)??'—',step?.emitted[i]?.toFixed(4)??'—'].forEach(text=>{const td=document.createElement('td');td.textContent=text;tr.append(td);});body.append(tr);});
  robot?.update(episode,frame,step,chunk,index,timeSpan(),episode.scene?.frames?.[index]);
}
function seek(t){cursor=clampTime(t,duration());render();}
async function ensureRobot(){
  if(!episode)return;
  for(const [id,data] of [['robot-stage',episode],['compare-robot-stage',comparison]]){
    const stage=$(id);stage.dataset.available=String(Boolean(data?.model));
    let note=stage.querySelector('.telemetry-missing');
    if(!note){note=document.createElement('p');note.className='telemetry-missing';note.textContent='3D replay unavailable for this recording. Watch the matched camera video above.';stage.append(note);}
    note.hidden=Boolean(data?.model);
  }
  try{
    if(!robotPromise)robotPromise=import('./robot.js').then(m=>m.createRobot($('robot-stage'),view=>comparisonRobot?.setView(view)));
    robot=await robotPromise;const current=episode;if(current.scene&&!current.scene.frames)current.scene=await loadScene(current.scene);if(current.model)await robot.load(current.model,current.scene?.model);
    robot.enable($('orbit-enable').getAttribute('aria-pressed')==='true');
    if(current!==episode)return;
    if(comparing()&&comparison?.model){
      if(!comparisonRobotPromise)comparisonRobotPromise=import('./robot.js').then(m=>m.createRobot($('compare-robot-stage'),view=>robot?.setView(view)));
      comparisonRobot=await comparisonRobotPromise;await (comparison.scene&&!comparison.scene.frames&&(comparison.scene=await loadScene(comparison.scene)),comparisonRobot.load(comparison.model,comparison.scene?.model));
      comparisonRobot.enable($('orbit-enable').getAttribute('aria-pressed')==='true');
      if(current.model)comparisonRobot.setView(robot.getView());else robot.setView(comparisonRobot.getView());
    }
    if(current===episode)render();
  }catch(error){document.querySelectorAll('.robot-fallback').forEach(node=>node.textContent='3D rendering is unavailable in this browser. Use the camera and timeline.');console.warn('3D replay:',error.message);}
}
function chooseCamera(){
  if(!episode)return;camera=$('camera').value;
  video.preload='auto';video.poster=episode.videos[camera].replace('.mp4','.jpg');video.src=episode.videos[camera];video.load();
  if(comparison?.videos[camera]){compareVideo.preload='auto';compareVideo.poster=comparison.videos[camera].replace('.mp4','.jpg');compareVideo.src=comparison.videos[camera];compareVideo.load();}
}
// `scene` in an episode file is the path of its pose file {model, frames:[{pose, estimated}]}. It is replaced by the loaded object.
async function loadScene(path){return loadAsset(path).catch(()=>null);}
async function loadEpisode(){
  pause();const token=++loadToken;$('load-status').textContent='Loading recorded rollout…';$('play').disabled=true;
  const selected=$('experiment').value,isLibero=selected.startsWith('libero');
  $('rollout-label').hidden=selected!=='libero';
  const key=selected==='libero'?`${$('rollout').value}-${$('method').value}`:isLibero?($('method').value==='naive'?'libero-naive':'libero'):$('method').value;
  try{
    const pairedKey=selected==='libero'?`${$('rollout').value}-${$('method').value==='nudge'?'naive':'nudge'}`:isLibero?null:key==='nudge'?'naive':'nudge';
    const [loaded]=await Promise.all([loadRecording(key),pairedKey?loadRecording(pairedKey):null]);
    if(token!==loadToken)return;
    episode=loaded;comparison=null;
    const otherKey=episode.comparison??(isLibero?null:key==='nudge'?'naive':'nudge');
    if(otherKey){
      const other=await loadRecording(otherKey);
      if(token!==loadToken)return;comparison=other;
      if(isLibero&&JSON.stringify(episode.setting)!==JSON.stringify(comparison.setting))throw new Error('Comparison settings do not match.');
      $('compare-title').textContent=`${methodLabel(comparison)} · camera`;
      $('compare-model-title').textContent=`${methodLabel(comparison)} · ${comparison.model?'3D replay':'Video only'}`;
      $('compare-model-title').nextElementSibling.hidden=!comparison.model;
      $('compare-model-title').nextElementSibling.textContent=comparison.poseSource?.includes('approximate')?'Linked orbit · approximate objects':'Linked orbit';
    }
    $('method').options[0].textContent=(episode.name==='nudge'?episode:comparison)?.label??'NUDGE';
    $('method').disabled=isLibero&&!comparison;$('compare-view').disabled=!comparison;
    const view=comparison?'compare':comparing()?'both':document.querySelector('.explorer-views').dataset.view;
    for(const button of document.querySelectorAll('button[data-view]'))button.setAttribute('aria-pressed',String(button.dataset.view===view));
    document.querySelector('.explorer-views').dataset.view=view;
    document.querySelector('.explorer-views').dataset.kind=episode.kind;
    cursor=Math.min(cursor,duration());$('timeline').max=String(Math.ceil(duration()*1000)/1000);
    $('camera').replaceChildren(...Object.keys(episode.videos).map(k=>new Option(({cam_high:'High camera',cam_low:'Low camera',cam_left_wrist:'Left wrist',cam_right_wrist:'Right wrist',agentview:'Agent view'})[k]??k,k)));
    if(episode.videos[camera])$('camera').value=camera;
    $('model-title').textContent=`${methodLabel(episode)} · ${isLibero?'Franka replay':'ALOHA2 replay'}`;
    $('primary-camera-title').textContent=`${methodLabel(episode)} · camera`;
    $('comparison-summary').textContent=episode.comparisonSummary??'';
    $('comparison-summary').hidden=!episode.comparisonSummary;
    $('replay-note').textContent=episode.note;$('episode-note').textContent=episode.task??'Matched trial · repetition 1';
    if(episode.setting?.delay_profile==='fixed')$('episode-note').textContent+=` · ${episode.setting.delay_steps/20} s delay · initial state ${episode.setting.init_state_id}`;
    document.querySelector('.signal-grid').hidden=!episode.model;document.querySelector('.joint-details').hidden=!episode.model;
    $('correction-unit').textContent=isLibero?'L2 correction in the policy action coordinates':'Mean absolute correction across 12 arm joints · degrees';
    $('nominal-key').hidden=isLibero;
    document.querySelector('.key.dot').hidden=episode.kind!=='libero';$('arrow-key').textContent=`correction, drawn ${correctionScale(episode)}×`;
    $('joint-table').querySelectorAll('th')[1].textContent=isLibero?'Replayed joint (rad)':'Measured joint (rad)';
    $('chunk-note').textContent=isLibero?'50 relative OSC commands; the table shows action components. This is not a predicted future robot trajectory.':'50 nominal joint targets; the 3D path maps them through forward kinematics. Only the selected command is corrected.';
    chooseCamera();drawCorrection();render();$('load-status').textContent='';$('play').disabled=false;
    ensureRobot();
  }catch(error){if(token!==loadToken)return;$('load-status').textContent=error.message;}
}
function tick(now){
  if(playing&&episode){
    // The video is sought by its recorded frame index. Wait for decode instead of letting views drift.
    if(!video.seeking&&video.readyState>=2&&(!comparing()||(!compareVideo.seeking&&compareVideo.readyState>=2))){cursor=clampTime(cursor+(now-last)/1000*Number($('speed').value),duration());render();if(cursor>=duration())pause();}
  }
  last=now;if(playing)animation=requestAnimationFrame(tick);
}
$('play').addEventListener('click',()=>{if(!episode)return;if(playing)pause();else{if(cursor>=duration())seek(0);playing=true;last=performance.now();$('play').innerHTML='Ⅱ <span>Pause</span>';$('play').setAttribute('aria-label','Pause rollout');animation=requestAnimationFrame(tick);}});
$('timeline').addEventListener('input',event=>{pause();seek(Number(event.target.value));});
$('previous').addEventListener('click',()=>{pause();if(episode)seek(episode.frames[Math.max(0,sampleAt(episode.frames,cursor)-1)].t);});
$('next').addEventListener('click',()=>{pause();if(episode)seek(episode.frames[Math.min(episode.frames.length-1,sampleAt(episode.frames,cursor)+1)].t);});
$('correction-chart').addEventListener('click',event=>{if(!episode)return;pause();const r=event.currentTarget.getBoundingClientRect();seek(((event.clientX-r.left)/r.width*700-10)/680*episode.duration);});
$('camera').addEventListener('change',chooseCamera);
for(const element of [video,compareVideo])for(const event of ['loadeddata','progress','canplay','seeked'])element.addEventListener(event,()=>{if(!playing)render();});
video.addEventListener('error',()=>{$('load-status').textContent='The selected video could not be decoded. The timeline and joint replay remain available.';pause();});
for(const id of ['experiment','rollout'])$(id).addEventListener('change',()=>{$('method').value='nudge';cursor=0;loadEpisode();});$('method').addEventListener('change',loadEpisode);
for(const button of document.querySelectorAll('button[data-view]'))button.addEventListener('click',()=>{pause();for(const b of document.querySelectorAll('button[data-view]'))b.setAttribute('aria-pressed',String(b===button));document.querySelector('.explorer-views').dataset.view=button.dataset.view;seek(cursor);if(['both','robot','compare'].includes(button.dataset.view))ensureRobot();});
$('orbit-enable').addEventListener('click',event=>{const value=event.currentTarget.getAttribute('aria-pressed')!=='true';event.currentTarget.setAttribute('aria-pressed',String(value));event.currentTarget.textContent=value?'Orbit enabled':'Enable orbit';robot?.enable(value);comparisonRobot?.enable(value);});
$('reset-view').addEventListener('click',()=>robot?.reset());
document.addEventListener('visibilitychange',()=>{if(document.hidden){pause();document.querySelectorAll('video').forEach(v=>v.pause());}});
const observer=new IntersectionObserver(entries=>{for(const e of entries){if(e.isIntersecting&&!episode)loadEpisode();else if(!e.isIntersecting)pause();}},{threshold:.02});observer.observe($('explorer'));

const styles={naive_async:['Naive async','#bdbdbd'],a2c2:['A2C2','#d2b97a'],rtc:['RTC','#a07a9c'],larp:['NUDGE','#5f93cd'],larp_plus:['NUDGE+','#a9c8ea']};
let results;
function drawResults(){
  const suite=$('suite').value,rows=suite==='pooled'?results.trained_pooled:results.trained.filter(r=>r.suite===suite);
  const yMin=Math.max(0,Math.floor(Math.min(...rows.map(r=>r.wilson_low))*100/5)*5);
  const svg=$('results-chart');svg.replaceChildren();const x=d=>65+d/16*850,y=r=>275-(r*100-yMin)/(100-yMin)*225;
  const ticks=[];
  for(let value=yMin;value<100;value+=yMin<70?10:5)ticks.push(value);
  ticks.push(100);
  for(const value of ticks)svg.append(svgNode('line',{x1:65,x2:915,y1:y(value/100),y2:y(value/100),stroke:'#e9e5e0','stroke-width':1}),svgNode('text',{x:50,y:y(value/100)+5,'text-anchor':'end',fill:'#5f5b57','font-size':13},`${value}%`));
  svg.setAttribute('aria-label',`Success rate across trained inference delays; vertical axis ${yMin}–100%.`);
  $('results-caption').textContent=`Success axis: ${yMin}–100%, zoomed to the selected suite. Whiskers: 95% Wilson intervals. Evaluated delay grid: 0–0.8 s at 20 Hz. 100 episodes per suite and delay, 400 pooled.`;
  $('trained-svg').href=`figures/results/trained-${suite}.svg`;
  for(const d of [0,4,8,12,16])svg.append(svgNode('text',{x:x(d),y:302,'text-anchor':'middle',fill:'#5f5b57','font-size':13},`${(d/20).toFixed(1)} s`));
  $('results-table').querySelector('tbody').replaceChildren();
  for(const [method,[label,color]] of Object.entries(styles)){
    const data=rows.filter(r=>r.method===method).sort((a,b)=>a.delay-b.delay);if(!data.length)continue;
    svg.append(svgNode('path',{d:data.map((r,i)=>`${i?'L':'M'}${x(r.delay)},${y(r.success_rate)}`).join(' '),fill:'none',stroke:color,'stroke-width':method==='larp_plus'?3:2,'stroke-dasharray':'none'}));
    for(const r of data){
      svg.append(svgNode('path',{d:`M${x(r.delay)},${y(r.wilson_low)}V${y(r.wilson_high)}M${x(r.delay)-3},${y(r.wilson_low)}h6M${x(r.delay)-3},${y(r.wilson_high)}h6`,stroke:color,opacity:.4,fill:'none'}));
      const px=x(r.delay),py=y(r.success_rate);
      const c=method==='a2c2'?svgNode('rect',{x:px-4,y:py-4,width:8,height:8,fill:color}):method==='naive_async'?svgNode('path',{d:`M${px},${py-5}l5,9h-10Z`,fill:color}):method==='larp_plus'?svgNode('path',{d:`M${px},${py-5}l5,5l-5,5l-5,-5Z`,fill:color}):method==='rtc'?svgNode('path',{d:`M${px},${py+5}l5,-9h-10Z`,fill:color}):svgNode('circle',{cx:px,cy:py,r:4,fill:color});
      const edge={naive_async:'#7d7d7d',a2c2:'#8f7a42',larp_plus:'#3f6f9f'}[method];if(edge)c.setAttribute('stroke',edge);
      c.append(svgNode('title',{},`${label}, ${r.delay/20} s: ${(r.success_rate*100).toFixed(1)}%, ${r.successes}/${r.episodes}; 95% CI ${(r.wilson_low*100).toFixed(1)}–${(r.wilson_high*100).toFixed(1)}%`));svg.append(c);
    }
    const tr=document.createElement('tr');for(const text of [label,...data.map(r=>`${(r.success_rate*100).toFixed(1)} [${(r.wilson_low*100).toFixed(1)}, ${(r.wilson_high*100).toFixed(1)}]`)]){const cell=document.createElement(tr.children.length?'td':'th');cell.textContent=text;tr.append(cell);}$('results-table').querySelector('tbody').append(tr);
  }
}
loadAsset('data/results.json').then(data=>{results=data;drawResults();renderResearchResults(data);}).catch(()=>{$('results-caption').textContent='Interactive chart unavailable. See the complete results in the paper.';});
$('suite').addEventListener('change',()=>{if(results)drawResults();});
