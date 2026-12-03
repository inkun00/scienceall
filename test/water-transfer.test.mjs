import test from 'node:test';
import assert from 'node:assert/strict';
import {TRANSFER_CUPS,transferWaterDepth,transferStoneCup,transferPourPose,advanceTransferPour,transferReadingComplete}
  from '../app/physics/water-transfer.js';

const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,`${a} != ${b}`);

test('same water volume has a higher surface in the narrower cup, and a rock raises the surface without adding water',()=>{
  const [wide,narrow]=TRANSFER_CUPS;
  assert.ok(transferWaterDepth(70,narrow,false)>transferWaterDepth(70,wide,false));
  assert.ok(transferWaterDepth(70,wide,true)>transferWaterDepth(70,wide,false));
  assert.ok(transferWaterDepth(70,wide,true)*wide.baseArea<80);
  near(transferWaterDepth(70,narrow,true)*narrow.baseArea,80);
  near(transferWaterDepth(0,wide,true),0);
  assert.equal(transferStoneCup({x:90,y:100}),'wide');
  assert.equal(transferStoneCup({x:310,y:82}),'narrow');
  assert.equal(transferStoneCup({x:334,y:82}),null);
  assert.equal(transferStoneCup({x:310,y:133}),null);
});

test('the stream follows the tilted lip and can miss rather than being teleported to the other cup',()=>{
  const aimed=transferPourPose('wide',{x:276,y:30});
  const missed=transferPourPose('wide',{x:330,y:25});
  assert.equal(aimed.target,'narrow');
  assert.equal(missed.target,null);
  assert.ok(missed.angle>0 && aimed.angle>0);
  assert.notEqual(missed.lip.x,aimed.lip.x);
  assert.equal(transferPourPose('narrow',{x:136,y:36}).target,'wide');
  assert.equal(transferPourPose('wide',{x:276,y:30},null,'wide').angle,0);
  assert.equal(transferPourPose('wide',{x:276,y:30},{x:355,y:138}).target,null);
});

test('both a successful pour and a spill conserve water, with no dependence on frame splits',()=>{
  const initial={wide:70,narrow:0,spilled:0};
  const aim=transferPourPose('wide',{x:276,y:29});
  const miss=transferPourPose('wide',{x:330,y:25});
  const over=advanceTransferPour(initial,aim,10);
  assert.equal(transferReadingComplete(over,70),true);
  assert.deepEqual(over,{wide:0,narrow:70,spilled:0});
  const one=advanceTransferPour(initial,aim,1.5);
  let split=initial;
  for(let i=0;i<100;i++)split=advanceTransferPour(split,aim,.015);
  near(one.wide,split.wide);
  near(one.narrow,split.narrow);
  const spilled=advanceTransferPour(one,miss,10);
  assert.equal(transferReadingComplete(spilled,70),false);
  assert.ok(spilled.spilled>0);
  near(spilled.wide+spilled.narrow+spilled.spilled,70);
});
