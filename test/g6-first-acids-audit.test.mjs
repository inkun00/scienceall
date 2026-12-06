import test from 'node:test';
import assert from 'node:assert/strict';
import {createAcidsApparatus} from '../app/labs/g6Acids3dRuntime.js';
import * as s from '../app/physics/g6Term1AUnit3d.js';

test('retracting and returning to the same piston mark cannot create liquid',async()=>{
  const lab=await createAcidsApparatus('mixing');
  try {
    lab.grab('Piston0');
    for(const [mark,expected] of [[10,10],[4,10],[10,10],[13,13],[25,25]]){
      lab.move({x:0,y:.68-mark/100,z:0});
      for(let i=0;i<45;i++)lab.step();
      assert.equal(lab.state.acidMl,expected);
    }
  } finally {lab.dispose();}
});
test('wipe uses path length and contact with the remaining wet stain',()=>{
  assert.equal(s.wipeSpeed(0,0,.22,1,.3,.4),.5);
  assert.equal(s.wipeSpeed(0,0,.22,1,-.5,0),.5);
  assert.equal(s.wipeSpeed(0,0,.26,1,.5,0),0);
  assert.equal(s.wipeSpeed(0,.29,.22,1,.5,0),0);
  assert.equal(s.wipeSpeed(.20,0,.22,.01,.5,0),0);
});
test('partial dipping counts only the submerged fraction of the piece',()=>{
  assert.equal(s.immersed(.42,.04),0);
  assert.ok(Math.abs(s.immersed(.372,.04)-.5)<1e-9);
  assert.equal(s.immersed(.30,.04),1);
});
