import test from 'node:test';
import assert from 'node:assert/strict';
import {PROPERTY_CLAMP,PROPERTY_LIGHT,PROPERTY_LOAD,PROPERTY_SCRATCH_LENGTH,propertyLoad,propertyOptics,
  propertyScratchSegment,propertyTankRelease} from '../app/physics/material-protocol.js';
import {couponDepth} from '../app/physics/materials-earth-sound.js';

test('load position changes bending but only the common reference qualifies for comparison',()=>{
  const at=a=>({x:PROPERTY_CLAMP.x-36+72*a,y:PROPERTY_LOAD.y});
  const low=propertyLoad(PROPERTY_CLAMP,at(.6),2), high=propertyLoad(PROPERTY_CLAMP,at(.95),2);
  assert.equal(low.reference,false);
  assert.ok(high.tip/low.tip>2.1 && high.tip/low.tip<2.2);
  const measurements=[0,1,2,3].map(i=>propertyLoad(PROPERTY_CLAMP,PROPERTY_LOAD,i));
  assert.ok(measurements.every(m=>m.reference));
  assert.ok(measurements[2].tip>measurements[3].tip);
  assert.equal(propertyLoad({x:150,y:111},PROPERTY_LOAD,2),null);
});

test('optics requires a fixed geometry; glass and opaque samples do not report the same view',()=>{
  assert.equal(propertyOptics(PROPERTY_CLAMP,PROPERTY_LIGHT,1),90);
  for(const i of [0,2,3])assert.equal(propertyOptics(PROPERTY_CLAMP,PROPERTY_LIGHT,i),0);
  assert.equal(propertyOptics(PROPERTY_CLAMP,{x:96,y:52},1),null);
  assert.equal(propertyOptics({x:95,y:130},PROPERTY_LIGHT,1),null);
});

test('a scratch needs lateral nail-tip travel on the surface; a sparse stroke still counts',()=>{
  assert.equal(propertyScratchSegment(PROPERTY_CLAMP,{x:80,y:60},{x:230,y:60}),0);
  assert.equal(propertyScratchSegment(PROPERTY_CLAMP,{x:160,y:74},{x:160,y:125}),0);
  assert.ok(propertyScratchSegment(PROPERTY_CLAMP,{x:100,y:94},{x:204,y:94})>PROPERTY_SCRATCH_LENGTH);
  assert.equal(propertyScratchSegment({x:155,y:133},{x:100,y:127},{x:204,y:127}),0);
});

test('water release requires the whole specimen to fit and keeps expected floating/sinking outcomes',()=>{
  assert.equal(propertyTankRelease({x:280,y:103}),null);
  assert.equal(propertyTankRelease({x:328,y:65}),null);
  const depth=propertyTankRelease({x:328,y:126});
  assert.ok(depth>0);
  assert.ok(couponDepth(0,8,depth)<.01);
  for(const i of [1,2,3])assert.equal(couponDepth(i,8,depth),.22);
});
