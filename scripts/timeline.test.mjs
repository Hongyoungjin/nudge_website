import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {sampleAt,frameAt,stepAt,chunkAt,clampTime} from '../public/timeline.js';

test('recorded timestamps stay aligned at boundaries, delays, and unequal episode ends',()=>{
  const episode=JSON.parse(readFileSync(new URL('../public/data/nudge.json',import.meta.url)));
  assert.equal(sampleAt([{t:1},{t:2}],0),-1);
  assert.equal(sampleAt([{t:1},{t:2}],1),0);
  assert.equal(sampleAt([{t:1},{t:2}],3),1);
  assert.equal(stepAt(episode,0),null);
  for(const frame of episode.frames)assert.equal(frameAt(episode,frame.t).sequence,frame.sequence);
  for(const step of episode.steps){const chunk=chunkAt(episode,step);assert.ok(chunk);assert.ok(step.actionIndex>=0&&step.actionIndex<chunk.actions.length);}
  assert.equal(frameAt(episode,episode.duration+100),episode.frames.at(-1));
  assert.equal(clampTime(-1,10),0);assert.equal(clampTime(11,10),10);assert.equal(clampTime(NaN,10),0);
  assert.ok(Math.abs(episode.duration-episode.frames.at(-1).video.cam_high)>1,'Robot time must not be replaced by encoded video time');
});
