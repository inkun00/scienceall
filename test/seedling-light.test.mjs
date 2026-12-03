import test from 'node:test';
import assert from 'node:assert/strict';
import {DAY} from '../app/physics/biology-motion.js';
import {advanceSeedlingTrial,createSeedlingTrial,seedlingComparison,seedlingLight} from '../app/physics/seedling-light.js';

test('height and healthy growth are distinct in the light model',()=>{
  const [bright,dim]=seedlingLight({x:120,y:40});
  assert.ok(bright>dim);
  const run=advanceSeedlingTrial(createSeedlingTrial(),0,7*DAY,{x:120,y:40});
  assert.equal(seedlingComparison(run,7).result,'contrast');
  assert.ok(run.pots[0].area>run.pots[1].area);
  assert.ok(run.pots[0].thickness>run.pots[1].thickness);
  assert.ok(run.pots[0].height<run.pots[1].height,'dim plant can stretch taller');
  assert.deepEqual(run.snapshots.map(s=>s.day),[0,1,3,7]);
  assert.equal(run.snapshots[0].pots[0].area,1.6);
});

test('same light yields equal results and meaningful mid-trial moves are recorded as changed conditions',()=>{
  const initial=createSeedlingTrial();
  const center=advanceSeedlingTrial(initial,0,7*DAY,{x:200,y:40});
  assert.deepEqual(center.pots[0],center.pots[1]);
  assert.equal(seedlingComparison(center,7).result,'similar');
  const early=advanceSeedlingTrial(initial,0,3*DAY,{x:120,y:40});
  const mixed=advanceSeedlingTrial(early,3*DAY,4*DAY,{x:280,y:40});
  assert.equal(seedlingComparison(mixed,7).result,'changed');
  assert.deepEqual(mixed.snapshots[2],early.snapshots[2]);
});

test('elapsed time is independent of frame size and negligible adjustments do not invalidate setup',()=>{
  const lamp={x:120,y:40}, initial=createSeedlingTrial();
  let run=advanceSeedlingTrial(initial,0,1,{x:200,y:40});
  run=advanceSeedlingTrial(run,1,7*DAY-1,lamp);
  assert.equal(seedlingComparison(run,7).result,'contrast');
  const once=advanceSeedlingTrial(initial,0,7*DAY,lamp);
  let divided=initial;
  for(let i=0;i<84;i++)divided=advanceSeedlingTrial(divided,i*DAY/12,DAY/12,lamp);
  for(const key of ['area','height','thickness','lightSum'])assert.ok(Math.abs(once.pots[0][key]-divided.pots[0][key])<1e-8);
  assert.deepEqual(divided.snapshots.map(s=>s.day),[0,1,3,7]);
});
