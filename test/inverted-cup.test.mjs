import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceAirCup,createAirCup,cupProfile,cupVolumeAbove,cupWaterSurfaceSpan,clampCupAgainstRim,CUP_REST,CUP_WATERLINE}
  from '../app/physics/inverted-cup.js';

const deep={x:50,y:69,angle:0};
const elapsed=(s,pose,seconds)=>{for(let i=0;i<100;i++)s=advanceAirCup(s,pose,seconds/100);return s;};

test('straight submerged cup traps compressed air and records dry paper only after lifting it out',()=>{
  const s=elapsed(createAirCup(),deep,1);
  assert.ok(s.fullyIn && s.airFraction<1&&s.airFraction>.95);
  assert.equal(s.air,1);
  const span=cupWaterSurfaceSpan(deep,s.waterline);
  assert.ok(span[0]<200 && span[1]>200);
  assert.ok(span[1]-span[0]<50);
  assert.equal(s.wet,false);
  assert.equal(s.bubbles.length,0);
  assert.deepEqual(s.seen,[]);
  assert.deepEqual(advanceAirCup(s,CUP_REST,0).seen,['upright']);
});

test('tilting can release bubbles without wetting the paper; after enough water enters paper stays wet',()=>{
  const start=advanceAirCup(createAirCup(),deep,0);
  const medium=elapsed(start,{...deep,angle:30},.3);
  assert.ok(medium.bubbles.length>0);
  assert.ok(medium.airFraction<start.airFraction);
  assert.equal(medium.wet,false);
  const tilted=elapsed(medium,{...deep,angle:73},1);
  assert.equal(tilted.wet,true);
  assert.deepEqual(tilted.seen,[]);
  const rest=elapsed(tilted,{...deep,angle:73},3);
  assert.equal(rest.bubbles.length,0,'bubbles end when the cup stops venting');
  const straight=elapsed(rest,deep,.4);
  assert.ok(straight.air<.1);
  assert.equal(straight.wet,true);
  const exit=advanceAirCup(straight,CUP_REST,0);
  assert.equal(exit.air,1);
  assert.equal(exit.wet,true);
  assert.deepEqual(exit.seen,['tilted']);
});

test('tilting over air creates no bubbles or wet paper, and the cup cannot be pushed through the tank wall',()=>{
  const s=elapsed(createAirCup(),{...CUP_REST,angle:84},2);
  assert.equal(s.wet,false);
  assert.equal(s.bubbles.length,0);
  assert.deepEqual(s.seen,[]);
  const blocked=clampCupAgainstRim({x:15,y:22,angle:0},{x:15,y:65,angle:0});
  assert.ok(cupProfile(blocked).low<CUP_WATERLINE);
  const inside=clampCupAgainstRim(deep,{...deep,x:85});
  assert.ok(inside.x<85);
  assert.equal(inside.y,deep.y);
  assert.equal(cupVolumeAbove(deep,0),0);
  assert.equal(cupVolumeAbove(deep,200),1);
});
