import test from 'node:test';
import assert from 'node:assert/strict';
import {alignedLid,thermalStage,initialEnthalpy,waterProbe,vaporTrial,collectorTrial} from '../app/physics/g4Term1AUnit3d.js';

test('the stage conserves mass and crosses an isothermal two-phase interval',()=>{
  const partial=thermalStage(initialEnthalpy,-1,2);
  assert.equal(partial.temperature,0);
  assert.equal(partial.ice+partial.water,100);
  assert.ok(partial.mL>100 && partial.mL<109);
  const ice=thermalStage(partial.energy,-1,4);
  assert.equal(Math.round(ice.mL),109);
  assert.equal(thermalStage(ice.energy,0,8).ice,100);
  assert.equal(thermalStage(ice.energy,1,6).mL,100);
});

test('heater power and the three-dimensional position of the sensing tip gate boiling',()=>{
  let s={temperature:32};
  for(let i=0;i<800;i++)s=vaporTrial(s,.1,0);
  assert.equal(s.bubbling,false);
  for(let i=0;i<800;i++)s=vaporTrial(s,.1,440);
  assert.equal(s.bubbling,true);
  const check=(y,yaw=0,boiling=true)=>waterProbe('vapor-route',{x:0,y,z:.177},yaw,
    {beaker:{x:0,y:.2,z:0},boiling,wet:false});
  assert.equal(check(.61),'boil');
  assert.equal(check(.61,0,false),null);
  assert.equal(check(.61,Math.PI),null);
  assert.equal(check(.40),null);
  assert.equal(check(.82),null);
});

test('a wet sidewall is detected from outside and cannot be sampled from the top',()=>{
  const check=(y,z,beads=true)=>waterProbe('condensation-trail',{x:0,y,z:z+.177},0,
    {cold:{x:0,y:.08,z:0},warm:{x:1,y:.08,z:0},beads});
  assert.equal(check(.25,.21),'cold');
  assert.equal(check(.25,.21,false),null);
  assert.equal(check(.55,.21),null);
  assert.equal(check(.25,.07),null);
  assert.equal(check(.25,.32),null);
});

test('a cover has to span both rails and face the receiver',()=>{
  const p={x:0,z:-.21};
  assert.equal(alignedLid(p,0),true);
  assert.equal(alignedLid(p,Math.PI),false);
  assert.equal(alignedLid(p,.5),false);
  assert.equal(alignedLid({...p,x:.10},0),false);
  let s={};
  for(let i=0;i<720;i++)s=collectorTrial(s,'Slope',1/30);
  assert.ok(s.cup>0);
});

import {lidsOverlap, receiverFits} from '../app/physics/g4Term1AUnit3d.js';
test('collector rack separates the parked lids even with a slight offset',()=>{
  const installed={x:-.005,z:-.206},front={x:0,z:.43};
  assert.ok(receiverFits({x:.3107,z:-.21}));
  assert.ok(!receiverFits({x:1,z:-.20}));
  assert.equal(lidsOverlap(installed,0,front,0),false);
  assert.equal(lidsOverlap(installed,0,{x:0,z:.08},0),true);
  assert.equal(lidsOverlap(installed,Math.PI/2,{x:0,z:.20},0),true);
});
