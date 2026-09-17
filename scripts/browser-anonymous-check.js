async (page) => {
  const base='http://127.0.0.1:4174/nudge_website/';
  const context=await page.context().browser().newContext({viewport:{width:1440,height:1000}});
  const errors=[],requests=[],checks=[];
  const assert=(value,message)=>{if(!value)throw new Error(message);checks.push(message);};
  // Reproduce the actual /w/ response policy; do not relax its sandbox or CORS.
  await context.route('**/*',async route=>{
    const response=await route.fetch(),headers={...response.headers()};
    delete headers['access-control-allow-origin'];
    if(route.request().isNavigationRequest())headers['content-security-policy']='sandbox allow-scripts allow-popups allow-forms allow-modals';
    await route.fulfill({response,headers});
  });
  const p=await context.newPage();
  p.on('pageerror',error=>errors.push(error.message));
  p.on('console',message=>{if(message.type()==='error')errors.push(message.text());});
  p.on('request',request=>requests.push({url:request.url(),type:request.resourceType()}));
  const ready=async()=>{
    await p.waitForFunction(()=>!document.querySelector('#play').disabled&&document.querySelector('#rollout-video').readyState>=2&&document.querySelector('#compare-video').readyState>=2&&document.querySelector('#compare-robot-stage canvas'));
  };
  const seek=async t=>{await p.locator('#timeline').evaluate((e,t)=>{e.value=t;e.dispatchEvent(new Event('input',{bubbles:true}));},String(t));};
  try{
    await p.goto(base);await p.locator('#explorer').scrollIntoViewIfNeeded();await ready();
    assert(await p.evaluate(()=>origin)==='null','Page runs with the anonymous host’s opaque origin');
    for(const seed of [36006,39002,39007,43001]){
      await p.locator('#rollout').selectOption(`libero-object-${seed}`);await ready();
      await p.waitForFunction(seed=>performance.getEntriesByType('resource').some(e=>e.name.includes(`models/libero-object-${seed}/geometry.bin.js`)),seed);
      assert((await p.locator('#primary-camera-title').textContent()).includes('Success')&&(await p.locator('#compare-title').textContent()).includes('Failure'),`${seed}: correct paired outcomes`);
      await seek(13);await p.waitForFunction(()=>Math.abs(document.querySelector('#compare-video').currentTime-13)<.06);
      assert(await p.locator('#rollout-video').evaluate(v=>v.currentTime<7),`${seed}: shared time and shorter-rollout hold`);
    }
    await p.locator('#method').selectOption('naive');await ready();
    assert((await p.locator('#primary-camera-title').textContent()).includes('Failure'),'Reversing methods preserves recorded outcome');
    const before=await p.locator('#compare-robot-stage canvas').screenshot();
    await p.locator('#robot-stage').focus();await p.keyboard.press('ArrowLeft');
    assert(!before.equals(await p.locator('#compare-robot-stage canvas').screenshot()),'Linked orbit works inside sandbox');
    await p.locator('#experiment').selectOption('physical');await ready();
    await p.locator('#camera').selectOption('cam_left_wrist');await seek(4.5);
    const physical=await (await context.request.get(`${base}data/nudge.json`)).json();
    const expected=physical.frames.filter(f=>f.t<=4.5).at(-1).video.cam_left_wrist;
    await p.waitForFunction(t=>Math.abs(document.querySelector('#rollout-video').currentTime-t)<.035,expected);
    assert(await p.locator('#rollout-video').evaluate(v=>v.src.includes('cam_left_wrist')),'Physical recording and camera switching work');
    await p.locator('#experiment').selectOption('libero-variable');
    await p.waitForFunction(()=>!document.querySelector('#play').disabled&&document.querySelector('#method').disabled);
    await seek(1);await p.locator('#play').click();
    await p.waitForFunction(()=>Number(document.querySelector('#timeline').value)>1.1);await p.locator('#play').click();
    assert(true,'Variable-delay replay plays in sandbox');
    assert(await p.locator('#results-table tbody tr').count()===4,'Results load without fetch');
    await p.locator('[data-stage="3"]').click();
    assert((await p.locator('#pipeline-copy').textContent()).includes('bounded gains'),'Interactive method works inside sandbox');
    await p.locator('#physical-regime').selectOption('d25');
    await p.locator('#physical-success-plot').scrollIntoViewIfNeeded();
    await p.waitForFunction(()=>document.querySelector('#physical-success-plot').complete&&document.querySelector('#physical-success-plot').naturalWidth>0);
    assert((await p.locator('#physical-caption').textContent()).includes('23/30'),'Updated physical results and SVG plots work inside sandbox');
    assert(await p.locator('#physical-table tbody tr').count()===5,'Physical summaries load through sandbox-compatible scripts');
    await p.evaluate(()=>document.fonts.ready);
    assert(await p.evaluate(()=>document.fonts.check('16px Lato')&&document.fonts.check('16px Pagella')),'Embedded fonts load without CORS');
    assert(!requests.some(r=>['fetch','xhr'].includes(r.type)),'No blocked fetch or XHR requests');
    assert(requests.filter(r=>r.url.includes('libero-object-36006/geometry.bin.js')).length===1,'Default geometry downloads once');
    assert(errors.length===0,`No application errors: ${errors.join('; ')}`);
    return {base,passed:checks.length,checks,errors};
  }catch(error){
    throw new Error(`${error.message}\nPassed: ${checks.join('; ')}\nState: ${JSON.stringify(await p.evaluate(()=>({status:document.querySelector('#load-status').textContent,rollout:document.querySelector('#rollout').value,experiment:document.querySelector('#experiment').value,time:document.querySelector('#timeline').value,videos:[...document.querySelectorAll('.explorer-views video')].map(v=>({src:v.src,time:v.currentTime,ready:v.readyState,seeking:v.seeking,seekable:[...Array(v.seekable.length)].map((_,i)=>[v.seekable.start(i),v.seekable.end(i)])}))})))}\nErrors: ${errors.join('; ')}`);
  }finally{await context.close();}
}
