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

import { scrubMarks, cleanEnough } from '../app/physics/healthUnit3d.js';
test('scrubbing a corner cannot remove distant marks or qualify for rinsing',()=>{
  const points=Array.from({length:24},(_,i)=>({x:i<12?-.1:.1,z:0}));
  let marks=Array(24).fill(1);
  const pass=(x,z)=>scrubMarks(marks,points,{x,z},{x:x+.03,z},0,.1);
  for(let i=0;i<40;i++) marks=pass(.165,.169);
  assert.deepEqual(marks,Array(24).fill(1));
  for(let i=0;i<90;i++) marks=pass(-.12,0);
  assert.ok(marks[0]<.1 && marks[20]===1);
  const partial=turnWater({marks,wetHands:true,seconds:30,strokes:100});
  assert.equal(partial.rinsed,false);
  for(let i=0;i<90;i++) marks=pass(.08,0);
  assert.ok(cleanEnough({marks}));
  assert.equal(turnWater({...partial,marks}).rinsed,true);
});
