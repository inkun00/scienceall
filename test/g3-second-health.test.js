import test from 'node:test';
import assert from 'node:assert/strict';
import { initialRecord, fitsStation, pickUp, turnWater, rub, readings } from '../app/physics/healthUnit3d.js';

test('old unfinished washes require a rinse, old completed ones keep credit',()=>{
  const saved={seconds:29.9,strokes:14,placed:['Towel','Sleeve'],ready:false};
  const scrubbed=rub(initialRecord('habits',saved),.1,1);
  assert.equal(scrubbed.rinsed,false);
  assert.equal(scrubbed.ready,false);
  assert.equal(turnWater(scrubbed).ready,true);
  const done=initialRecord('habits',{...saved,seconds:30,placed:[...saved.placed,'Soap']});
  assert.equal(done.ready,true);
});

test('a washed hand needs rinsing after 30 active seconds, including after re-entry',()=>{
  let s=turnWater(initialRecord('habits',{placed:['Towel','Sleeve']}));
  s=rub(s,29.96,15);
  assert.equal(turnWater(s).ready,false);
  s=initialRecord('habits',rub(s,.05,1));
  assert.equal(s.ready,false);
  assert.equal(turnWater(s).ready,true);
  assert.equal(turnWater(rub(turnWater(initialRecord('habits')),30,0)).rinsed,false);
});
test('removing a station sign revokes readiness and only its own saved transform',()=>{
  const pose={x:.08,z:.09,angle:.94};
  const s=initialRecord('community-impact',{placed:['Clean','Help','Share'],locations:{Help:pose,Share:pose,Clean:{...pose,x:Infinity}}});
  assert.equal(s.ready,true);
  const removed=pickUp('community-impact',s,'Help');
  assert.equal(removed.ready,false);
  assert.deepEqual(removed.locations,{Share:pose});
  assert.equal(fitsStation(.19,.115),true);
  assert.equal(fitsStation(.19,.117),false);
});
test('comparing the shield is reversible and cannot be interpreted as a real disease probability',()=>{
  const s=initialRecord('infection',{placed:['Allergy','Flu'],vaccinated:true});
  assert.equal(s.ready,true);
  assert.equal(pickUp('infection',s,'VaccinePass').ready,false);
  assert.ok(!readings('infection',s).join('').includes('%'));
});
