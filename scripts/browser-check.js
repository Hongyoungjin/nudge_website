async (page) => {
  const base = 'http://127.0.0.1:4174/nudge_website/';
  const root = '/tmp';
  const errors = [], missing = [], checks = [];
  const assert = (value,message) => { if(!value) throw new Error(message);checks.push(message); };
  page.on('pageerror',error=>errors.push(error.message));
  page.on('response',response=>{if(response.status()>=400)missing.push(`${response.status()} ${response.url()}`);});
  await page.setViewportSize({width:1440,height:1000});
  await page.goto(base);
  const range=await page.evaluate(async()=>{const r=await fetch('videos/nudge-cam_high.mp4',{headers:{Range:'bytes=10-29'}});return {status:r.status,length:(await r.arrayBuffer()).byteLength,range:r.headers.get('Content-Range')};});
  assert(range.status===206&&range.length===20&&range.range.startsWith('bytes 10-29/'),'Preview server returns accurate video byte ranges');
  await page.locator('#explorer').scrollIntoViewIfNeeded();
  await page.waitForFunction(()=>document.querySelector('#robot-stage canvas')&&!document.querySelector('#play').disabled);
  await page.waitForFunction(()=>document.querySelector('#rollout-video').readyState>=2);
  assert(await page.locator('#experiment').inputValue()==='libero','LIBERO comparisons are the default experiment');
  assert(await page.locator('#orbit-enable').getAttribute('aria-pressed')==='true','Orbit is enabled by default');
  await page.waitForFunction(()=>document.querySelector('#compare-robot-stage canvas'));
  assert(await page.locator('#compare-view').isEnabled(),'Final NUDGE comparison is available');
  assert((await page.locator('#comparison-summary').textContent()).includes('NUDGE succeeds; naive asynchronous execution fails'),'Default example identifies the paired outcomes');
  assert((await page.locator('#episode-note').textContent()).includes('0.6 s delay'),'Selected example uses the matched 0.6-second delay');
  assert((await page.locator('#compare-model-title + span').textContent())==='Linked orbit','Validated pair has linked orbit');
  assert((await page.locator('#primary-camera-title').textContent()).includes('Success')&&(await page.locator('#compare-title').textContent()).includes('Failure'),'Default example pairs correction success with naive failure');
  assert(await page.locator('#compare-robot-stage canvas').isVisible(),'Failed naive recording has a complete 3D replay');
  const geometryRequests=await page.evaluate(()=>performance.getEntriesByType('resource').filter(e=>e.name.includes('/look.bin')).map(e=>e.name));
  assert(geometryRequests.length===1&&geometryRequests[0].endsWith('.gz'),'Both viewers share one compressed look.bin download (format 2 models, geometry.bin is no longer fetched)');
  assert(!(await page.locator('#primary-camera-title').textContent()).includes('pilot'),'Final NUDGE replaces the historical pilot');
  assert((await page.locator('#replay-note').textContent()).includes('final NUDGE checkpoint'),'Final checkpoint provenance is visible');
  await page.locator('#timeline').evaluate(e=>{e.value='3';e.dispatchEvent(new Event('input',{bubbles:true}));});
  await page.waitForFunction(()=>[...document.querySelectorAll('.explorer-views video')].every(v=>!v.seeking&&Math.abs(v.currentTime-3)<.04));
  assert(await page.locator('#video-status').textContent()==='Reconstructed camera','LIBERO comparison identifies reconstructed camera video');
  await page.locator('.explorer-views').screenshot({path:`${root}/libero-alignment.png`});
  await page.locator('#method').selectOption('naive');
  await page.waitForFunction(()=>document.querySelector('#rollout-video').getAttribute('src')?.includes('36006-naive')&&!document.querySelector('#play').disabled);
  assert(await page.locator('#robot-stage canvas').isVisible(),'Reversing methods retains the failed naive robot replay');
  assert(await page.locator('.signal-grid').isVisible()&&await page.locator('#correction-value').textContent()==='0.000','Failed naive rollout exposes its recorded zero-correction actions');

  assert(await page.locator('.hero video').count()===await page.locator('.hero .overview-video video').count(),'Duplicate ALOHA hero videos removed');
  assert(await page.locator('.overview-video video').evaluate(v=>v.preload==='metadata'&&!v.autoplay&&v.controls&&v.querySelector('track[kind=captions]')&&v.querySelector('track[kind=captions]').track.mode!=='showing'&&v.getAttribute('poster')),'Overview video has metadata preload, controls, captions and poster, no autoplay');
  assert(await page.evaluate(()=>Boolean(document.querySelector('#explorer').compareDocumentPosition(document.querySelector('#idea')) & Node.DOCUMENT_POSITION_FOLLOWING)),'Synchronized explorer precedes the idea section');
  assert(await page.locator('#rollout option').evaluateAll(options=>options.map(o=>o.value).join(','))==='libero-object-36006,libero-object-39002,libero-object-39007,libero-object-43001','Exactly gallery pairs 2, 4, 5 and 6 are offered');
  for(const seed of [39002,39007,43001,36006]){
    await page.locator('#rollout').selectOption(`libero-object-${seed}`);
    await page.waitForFunction(seed=>document.querySelector('#rollout-video').getAttribute('src')?.includes(`${seed}-nudge`)&&!document.querySelector('#play').disabled,seed);
    await page.waitForLoadState('networkidle');
    assert(await page.locator('#compare-video').getAttribute('src')===`videos/libero-object-${seed}-naive.mp4`,`${seed}: matching naive video selected`);
    assert(await page.locator('#method').inputValue()==='nudge'&&await page.locator('.explorer-views').getAttribute('data-view')==='compare',`${seed}: opens synchronized NUDGE comparison`);
    assert(await page.locator('#robot-stage canvas').isVisible()&&await page.locator('#compare-robot-stage canvas').isVisible(),`${seed}: both 3D replays visible`);
    await page.locator('#timeline').evaluate(e=>{e.value='13';e.dispatchEvent(new Event('input',{bubbles:true}));});
    await page.waitForFunction(()=>[...document.querySelectorAll('.explorer-views video')].every(v=>!v.seeking&&v.readyState>=2));
    const clip=await page.evaluate(()=>({primary:document.querySelector('#rollout-video').currentTime,other:document.querySelector('#compare-video').currentTime}));
    assert(clip.primary<7&&Math.abs(clip.other-13)<.06,`${seed}: shorter NUDGE holds final frame while naive continues`);
  }
  await page.locator('#experiment').selectOption('physical');
  assert(await page.locator('#rollout-label').isHidden(),'LIBERO rollout selector hides for ALOHA');
  await page.waitForFunction(()=>document.querySelector('#rollout-video').getAttribute('src')?.includes('nudge-cam')&&!document.querySelector('#play').disabled);
  await page.waitForFunction(()=>document.querySelector('#compare-robot-stage canvas'));
  assert(await page.locator('.explorer-views').getAttribute('data-view')==='compare','Matched physical methods open together with two 3D replays');
  const data=await page.evaluate(async()=>({nudge:await(await fetch('data/nudge.json')).json(),naive:await(await fetch('data/naive.json')).json()}));
  async function seek(t){await page.locator('#timeline').evaluate((e,value)=>{e.value=String(value);e.dispatchEvent(new Event('input',{bubbles:true}));},t);await page.waitForFunction(()=>!document.querySelector('#rollout-video').seeking);}
  await seek(4.5);
  const expected=data.nudge.frames.filter(f=>f.t<=4.5).at(-1);
  assert(Math.abs(await page.locator('#rollout-video').evaluate(v=>v.currentTime)-expected.video.cam_high)<.035,'Video seeks to recorded frame at robot time 4.5s');
  assert(await page.locator('#action-chunk .selected').count()===1,'Selected action is highlighted');
  assert((await page.locator('#correction-value').textContent())!=='—','Correction readout follows cursor');
  for(const camera of ['cam_low','cam_left_wrist','cam_right_wrist','cam_high']){
    await page.locator('#camera').selectOption(camera);
    await page.waitForFunction(()=>document.querySelector('#rollout-video').readyState>=2&&!document.querySelector('#rollout-video').seeking);
    assert(Math.abs(await page.locator('#rollout-video').evaluate(v=>v.currentTime)-expected.video[camera])<.035,`${camera} preserves robot playhead`);
  }
  await page.locator('#compare-view').click();
  await seek(Math.max(data.nudge.duration,data.naive.duration)+.01);
  assert((await page.locator('#compare-status').textContent()).includes('Recording ended'),'Shorter comparison holds last frame');
  assert((await page.locator('#video-status').textContent()).includes('Recording ended'),'Slider reaches final frame exactly');
  await page.locator('button[data-view="both"]').click();await seek(2);
  await page.locator('#play').click();await page.waitForTimeout(450);await page.locator('#play').click();
  assert(Number(await page.locator('#timeline').inputValue())>2,'Playback advances');
  const paused=await page.locator('#timeline').inputValue();await page.waitForTimeout(150);
  assert(await page.locator('#timeline').inputValue()===paused,'Pause holds shared clock');
  await page.locator('#next').click();assert(Number(await page.locator('#timeline').inputValue())>Number(paused),'Next frame advances to recorded sample');
  await page.locator('#timeline').focus();await page.keyboard.press('Home');assert(Number(await page.locator('#timeline').inputValue())===0,'Keyboard Home seeks beginning');
  await page.locator('#method').selectOption('naive');await page.waitForFunction(()=>document.querySelector('#play').disabled===false&&document.querySelector('#rollout-video').getAttribute('src')?.includes('naive'));
  await seek(4);assert(await page.locator('#correction-value').textContent()==='0.000°','Naive rollout has zero correction');
  await page.locator('#method').selectOption('nudge');await page.waitForFunction(()=>document.querySelector('#play').disabled===false&&document.querySelector('#rollout-video').getAttribute('src')?.includes('nudge'));
  await page.locator('#robot-stage').focus();await page.keyboard.press('ArrowLeft');
  assert(await page.locator('#orbit-enable').getAttribute('aria-pressed')==='true','Default orbit is keyboard accessible');
  const primary=page.locator('#robot-stage canvas'),other=page.locator('#compare-robot-stage canvas');
  const before=[await primary.screenshot(),await other.screenshot()];
  await page.locator('#robot-stage').focus();await page.keyboard.press('ArrowLeft');
  assert(!before[0].equals(await primary.screenshot())&&!before[1].equals(await other.screenshot()),'Orbit on NUDGE updates both robot views');
  const linked=[await primary.screenshot(),await other.screenshot()];
  await page.locator('#compare-robot-stage').focus();await page.keyboard.press('ArrowRight');
  assert(!linked[0].equals(await primary.screenshot())&&!linked[1].equals(await other.screenshot()),'Orbit on naive updates both robot views');

  await page.locator('#reset-view').click();
  for(const suite of ['libero_spatial','libero_object','libero_goal','libero_10','pooled']){await page.locator('#suite').selectOption(suite);assert(await page.locator('#results-table tbody tr').count()===5,`${suite} renders all five methods`);}
  await page.locator('#rollout-supervision').click();assert((await page.locator('#supervision-title').textContent()).includes('delayed-policy'),'Supervision switch updates explanation');
  await page.locator('#demo-supervision').click();
  assert((await page.locator('h1').textContent()).includes('Efficient Structured Action Correction'),'Research title replaces the branding slogan');
  for(let i=0;i<5;i++){
    await page.locator(`[data-stage="${i}"]`).focus();await page.keyboard.press('Enter');
    assert((await page.locator('#pipeline-kicker').textContent()).startsWith(`0${i+1}`),`Pipeline stage ${i+1} responds to keyboard activation`);
  }
  await page.locator('#delay').fill('16');
  assert((await page.locator('#selected-label').textContent()).includes('16'),'Interactive delay updates the selected action');
  for(const regime of ['d25','dmin']){
    await page.locator('#physical-regime').selectOption(regime);
    await page.locator('#physical-success-plot').scrollIntoViewIfNeeded();
    await page.waitForFunction(()=>document.querySelector('#physical-success-plot').complete&&document.querySelector('#physical-success-plot').naturalWidth>0);
    assert(await page.locator('#physical-table tbody tr').count()===5,`${regime}: all five physical methods are shown`);
    assert((await page.locator('#physical-caption').textContent()).includes(regime==='dmin'?'24/30':'23/30'),`${regime}: final submission counts`);
    assert((await page.locator('#physical-success-plot').getAttribute('src')).endsWith(`${regime}.svg`),`${regime}: regenerated SVG selected`);
  }
  assert((await page.locator('#results-caption').textContent()).includes('Wilson'),'LIBERO chart identifies uncertainty');
  assert(await page.locator('#results img[src$=".png"]').count()===0,'Quantitative plots do not reuse paper raster images');
  await page.locator('#method').selectOption('naive');
  await page.waitForFunction(()=>document.querySelector('#rollout-video').getAttribute('src')?.includes('naive-cam')&&!document.querySelector('#play').disabled);
  await page.locator('#experiment').selectOption('libero-variable');await page.waitForFunction(()=>document.querySelector('#rollout-video').getAttribute('src')?.includes('libero')&&!document.querySelector('#play').disabled);
  await seek(2.5);await page.waitForFunction(()=>Math.abs(document.querySelector('#rollout-video').currentTime-2.5)<.035);
  assert(await page.locator('#joint-table tbody tr').count()===7,'LIBERO exposes seven reconstructed arm joints');
  assert(await page.locator('#method').inputValue()==='nudge'&&await page.locator('#method').isDisabled(),'LIBERO is labeled with its recorded NUDGE method');
  assert(await page.locator('#compare-view').isDisabled(),'No nonexistent LIBERO matched baseline is offered');
  await page.screenshot({path:`${root}/libero-1440.png`});
  await page.locator('#experiment').selectOption('physical');await page.waitForFunction(()=>document.querySelector('#rollout-video').getAttribute('src')?.includes('nudge-cam')&&!document.querySelector('#play').disabled);
  for(const width of [1440,1024,768,375]){
    await page.setViewportSize({width,height:900});await page.evaluate(()=>scrollTo(0,0));await page.screenshot({path:`${root}/home-${width}.png`});
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`No horizontal overflow at ${width}px`);
  }
  await page.locator('#explorer').scrollIntoViewIfNeeded();await page.locator('.explorer-views').screenshot({path:`${root}/compare-375.png`});
  assert(await page.locator('#compare-robot-stage').isVisible(),'Mobile comparison shows both 3D replays');
  await page.locator('button[data-view="robot"]').click();await seek(4.5);await page.screenshot({path:`${root}/replay-375.png`});
  assert(await page.locator('#robot-stage').isVisible(),'Mobile robot view retains cursor');
  const browser=page.context().browser();
  const compatibility=await browser.newContext();const compatibilityPage=await compatibility.newPage();
  await compatibilityPage.goto(base);
  await compatibilityPage.route(/\.gz(?:\?.*)?$/,route=>route.fulfill({status:404,body:''}));
  const missingGzip=await compatibilityPage.evaluate(async()=>{const {loadAsset}=await import('./load.js');return (await loadAsset('data/libero-object-36006-nudge.json')).success;});
  assert(missingGzip===true,'Missing compressed asset falls back to original recording');
  await compatibilityPage.evaluate(()=>{globalThis.DecompressionStream=undefined;});
  const legacy=await compatibilityPage.evaluate(async()=>{const {loadAsset}=await import('./load.js');return (await loadAsset('data/libero-object-36006-naive.json')).success;});
  assert(legacy===false,'Browser without decompression loads original recording');await compatibility.close();
  const noJs=await browser.newContext({javaScriptEnabled:false,viewport:{width:375,height:812}});const staticPage=await noJs.newPage();await staticPage.goto(base);assert(await staticPage.locator('video.static-comparison[controls]').count()===1,'No-JavaScript native video fallback');await noJs.close();
  const fallback=await browser.newContext({reducedMotion:'reduce',viewport:{width:1024,height:900}});const fallbackPage=await fallback.newPage();
  await fallbackPage.addInitScript(()=>{const get=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...args){return type.includes('webgl')?null:get.call(this,type,...args);};});
  await fallbackPage.goto(base);await fallbackPage.locator('#explorer').scrollIntoViewIfNeeded();await fallbackPage.waitForFunction(()=>document.querySelector('#robot-fallback')?.textContent.includes('unavailable'));
  assert(await fallbackPage.locator('#rollout-video').isVisible(),'WebGL failure preserves video fallback');
  assert(await fallbackPage.locator('#play').getAttribute('aria-label')==='Play rollout','Reduced motion does not autoplay');await fallback.close();
  assert(errors.length===0,`No page errors: ${errors.join('; ')}`);assert(missing.length===0,`No HTTP failures: ${missing.join('; ')}`);
  return {base,passed:checks.length,checks,errors,missing};
}
