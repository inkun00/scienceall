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
  // Below boiling, sensible heating and evaporation both draw energy.
  // The 1 ms reference reaches the boiling point at 81.622 s.
  let seconds=0;
  while(seconds<85 && !s.bubbling) {
    const next=vaporTrial(s,.1,440);
    seconds+=.1;
    const energy=(440-1.4*(s.temperature-32))*.1;
    const heated=(next.temperature-s.temperature)*(s.beaker*4.184+32);
    const latent=(s.beaker-next.beaker)*2257;
    assert.ok(Math.abs(energy-heated-latent)<1e-7);
    assert.ok(Math.abs(next.beaker+next.vapor+next.wet-120)<1e-7);
    if(Math.abs(seconds-80)<.001){
      assert.ok(next.temperature>98 && next.temperature<100);
      assert.equal(next.bubbling,false);
    }
    s=next;
  }
  assert.ok(Math.abs(seconds-81.622)<.11);
  assert.equal(s.temperature,100);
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

import {balanceReading,sampleObservation,condensed,coverPoint} from '../app/physics/g4Term1AUnit3d.js';
import {dewPoint} from '../app/physics/magnet-water-geology.js';
test('loaded zero, unloaded zero and an ice-first measurement are distinct',()=>{
  assert.equal(balanceReading(true,5),105);
  assert.equal(balanceReading(true,-100),0);
  assert.equal(balanceReading(false,-100),-100);
  assert.equal(balanceReading(true,0),100);
  assert.equal(sampleObservation({},100,false),'ice');
  assert.equal(sampleObservation({ice:'109'},0,false),'thaw');
  assert.equal(sampleObservation({ice:'109',thaw:'100'},0,true),null);
  assert.equal(sampleObservation({ice:'109',thaw:'100'},0,false),'water');
  assert.equal(sampleObservation({},90,false),null);
});
test('evaporation removes water below boiling without producing bubbles',()=>{
  let s={temperature:32};
  for(let i=0;i<240;i++)s=vaporTrial(s,1/120,0);
  assert.ok(s.beaker<100&&s.wet<20&&!s.bubbling);
  assert.ok(Math.abs(s.beaker+s.wet+s.vapor-120)<1e-7);
});
test('the dial moves dew point through the temperature of the cold cup',()=>{
  assert.ok(dewPoint(24,10)<4 && dewPoint(24,70)>18);
  for(let rh=10;rh<=95;rh++){
    assert.equal(condensed(4,1,rh)>0,dewPoint(24,rh)>4);
    assert.equal(condensed(32,1,rh),0);
  }
});
test('slope sets the low edge and the transition from stationary film to runoff',()=>{
  for(let angle=0;angle<=20;angle++){
    const p=coverPoint(.319,angle),q=coverPoint(-.319,angle);
    assert.ok(Math.abs(Math.hypot(p.x-q.x,p.y-q.y)-.638)<1e-9);
    assert.equal(p.y<q.y,angle>0);
    let s={};
    for(let i=0;i<720;i++)s=collectorTrial(s,'Slope',1/30,angle);
    assert.equal(s.cup>0,angle>=13);
    assert.ok(Math.abs(s.pool+s.mist+s.film+s.drop+s.cup+s.spill-20)<1e-8);
  }
});
