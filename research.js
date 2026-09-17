import {loadAsset} from './load.js';
const $=id=>document.getElementById(id);
const stages=[
  ['01 / Frozen base policy','Predict a chunk from the query observation.','The frozen VLA reads images, robot state, and a task instruction at time t. It predicts 50 actions. During asynchronous inference, the robot continues executing the preceding chunk, so the world can change before the new chunk arrives.','Aₜ = π(oₜ)','Language conditions the base VLA. The NUDGE corrector itself uses no language or VLA hidden features.'],
  ['02 / Temporal alignment','Skip the elapsed prefix; select one nominal command.','When the chunk arrives after d control steps, start at index d. After u commands from that chunk, select d + u. Aligning the index with elapsed time does not remove the mismatch between the old query observation and the current robot state.','aₖ = Aₜ[d + u]','Move the delay slider below to inspect the first selected action (u = 0). The bootstrap chunk starts at index zero and bypasses NUDGE.'],
  ['03 / Motion context','Combine current feedback with local action history.','The LIBERO context contains the current 8-D state, selected 7-D action, ten local action differences, five recently emitted commands, current 16 × 16 RGB and its frame difference, execution phase, and normalized delay.','zₖ ∈ ℝ¹⁶⁵⁸','A three-hidden-layer MLP (width 256) uses this context. The corrector requires neither the task instruction nor VLA hidden features.'],
  ['04 / Structured correction','Adjust magnitude, offset, and planar direction.','The 15 head outputs parameterize bounded gains, biases, and one planar rotation. Upward and downward translation can use different vertical gains. The gripper receives a bias. Zero-initialized outputs recover the unchanged nominal command.','v′xy = R(ϑ)(gxy ⊙ vxy) + bxy','Training balances agreement with supervision targets against nominal-action deviation and identity regularization. These are learned corrections, not a hand-coded safety controller.'],
  ['05 / Execute and observe','Apply the corrected action and update feedback.','Execute the corrected command at the control rate. The next step uses new state and visual feedback together with the commands actually emitted. NUDGE changes the selected command; it does not regenerate the full VLA chunk.','a′ₖ = Tθ(zₖ, aₖ)','On ALOHA2, the transform adjusts joint motion relative to measured state using gains and biases, without a planar-rotation term.']
];
for(const button of document.querySelectorAll('[data-stage]'))button.addEventListener('click',()=>{
  for(const other of document.querySelectorAll('[data-stage]'))other.setAttribute('aria-pressed',String(other===button));
  ['pipeline-kicker','pipeline-title','pipeline-copy','pipeline-equation','pipeline-note'].forEach((id,i)=>$(id).textContent=stages[Number(button.dataset.stage)][i]);
});
const names={naive_async:'Naive async',rtc:'RTC',a2c2:'A2C2',nudge:'NUDGE',nudge_plus:'NUDGE+',larp:'NUDGE',larp_plus:'NUDGE+'};
function row(body,values){const tr=document.createElement('tr');values.forEach((value,i)=>{const cell=document.createElement(i?'td':'th');if(!i)cell.scope='row';cell.textContent=value;tr.append(cell);});body.append(tr);}
export function renderResearchResults(results){
  const body=$('high-delay-table');body.replaceChildren();
  for(const method of ['naive_async','a2c2','larp','larp_plus']){
    const r=results.high_delay.find(r=>r.suite==='pooled'&&r.method===method);
    row(body,[names[method],(r.success_rate*100).toFixed(2),r.mean_action_jerk_l2.toFixed(3),r.mean_episode_steps.toFixed(1),method==='naive_async'?'—':method==='a2c2'?'21.58M':'0.56M']);
  }
  const variable=$('variable-table');variable.replaceChildren();
  for(const r of results.variable)row(variable,[r.profile==='iid_train_grid'?'IID':'Bursty',names[r.method],`${(r.success_rate*100).toFixed(1)} [${(r.wilson_low*100).toFixed(1)}, ${(r.wilson_high*100).toFixed(1)}]`,r.mean_action_jerk_l2.toFixed(3),r.mean_episode_steps.toFixed(1)]);
}
let physical;
function physicalResults(){
  const regime=$('physical-regime').value,natural=regime==='dmin',label=natural?'Natural latency':'Scheduled delay';
  for(const [id,file] of [['physical-success-plot','success'],['physical-correction-plot','arm_correction_deg'],['physical-cost-plot','correction_ms']]){
    $(id).src=`figures/results/physical-${file}-${regime}.svg`;
    $(id).alt=`${label}: ${file==='success'?'insertion success with 95% Wilson intervals':file==='arm_correction_deg'?'per-trial arm corrections in degrees, with mean and SEM':'per-trial correction time in milliseconds, with mean and SEM'}. Numerical values are in the table below.`;
  }
  $('physical-caption').textContent=natural?'Natural latency: NUDGE achieves 24/30 (80.0%), versus 21/30 (70.0%) for naive execution. Error bars show 95% Wilson intervals.':'Scheduled delay: NUDGE+ achieves 23/30 (76.7%), NUDGE 21/30 (70.0%), and naive execution 16/30 (53.3%). Error bars show 95% Wilson intervals.';
  $('physical-setting').textContent=natural?'At natural latency, new queries start after the nominal horizon and execution continues until a reply arrives. Mean measured delays range from 0.296 to 0.378 s.':'At d = 25, the next query starts at the current chunk’s beginning, with a nominal 25-step handoff. Mean measured delays range from 0.906 to 1.192 s. These schedules are not a single-factor delay ablation.';
  $('physical-table-caption').textContent=`${label} · 30 trials per method · continuous metrics: mean ± SEM`;
  if(!physical)return;
  const body=$('physical-table').querySelector('tbody');body.replaceChildren();
  for(const r of physical.filter(r=>r.regime===regime)){
    const metric=(key,d=2,scale=1)=>`${(r[key].mean*scale).toFixed(d)} ± ${(r[key].sem*scale).toFixed(d)}`;
    row(body,[names[r.method],`${r.successes}/30 (${(r.successes/30*100).toFixed(1)}%; CI ${r.ci.map(v=>v.toFixed(1)).join('–')})`,`${r.pickups}/30`,metric('handoff_age_s',0,1000),metric('control_hz'),metric('arm_correction_deg',3),metric('correction_ms'),metric('left_jerk_rms'),`${metric('whole_work')} (n=${r.whole_work.n})`]);
  }
}
$('physical-regime').addEventListener('change',physicalResults);
loadAsset('data/physical-summary.json').then(data=>{physical=data;physicalResults();}).catch(()=>{$('physical-table-caption').textContent='Interactive table unavailable. Open the source data below the figures.';});
