import { test } from 'node:test';
import assert from 'node:assert/strict';
import { streamJet,inFocus,fitsSlide,fitsSlot,bedHeight } from '../app/physics/g4Term1BUnit3d.js';
const upstream={x:-.72,y:.84,z:-.16};
test('flow needs tilt and the jet must land on the sediment patch',()=>{
  assert.equal(streamJet(upstream,0).flow,0);
  const jet=streamJet(upstream,.85);
  assert.ok(jet.hits && jet.flow>streamJet(upstream,.52).flow && jet.y>bedHeight(jet.x));
  for(const d of [{x:.25},{y:.51},{z:.33}])assert.equal(streamJet({...upstream,...d},.85).hits,false);
});
test('magnification has a finite working distance',()=>{
  const s={x:0,y:.14,z:.35};
  assert.ok(inFocus({...s,y:.38},s));
  for(const d of [{x:.17},{z:.13},{y:.72},{y:.2}])assert.ok(!inFocus({...s,y:.38,...d},s));
});
test('stage rejects a crosswise or elevated slide, and a high card misses the rack',()=>{
  const stage={x:0,y:.34,z:-.19},p={...stage,y:.44};
  assert.ok(fitsSlide(p,stage,Math.PI));
  assert.ok(!fitsSlide(p,stage,Math.PI/2));
  assert.ok(!fitsSlide({...p,y:.66},stage,0));
  const station={x:.92,y:.085,z:-.23};
  assert.ok(fitsSlot({...station,y:.48},station));
  assert.ok(!fitsSlot({...station,y:.8},station));
  assert.ok(!fitsSlot({...station,z:.14},station));
});

import { underTap,refillCan,flank,ejecta,groundAcceleration,safetyEvent,shake } from '../app/physics/g4Term1BUnit3d.js';
import {streamFlow,streamGrains} from '../app/labs/g4StreamSurface.js';
test('pouring midway runs downhill, without applying upstream drag on dry sediment',()=>{
  const jet=streamJet({x:.33,y:.88,z:-.16},.9);
  assert.ok(jet.channel&&!jet.hits);
  for(const g of streamGrains())assert.equal(streamFlow(g.start,jet.x,jet.z,jet.flow,2).strength,0);
  assert.ok(streamFlow({x:.35,z:-.16},jet.x,jet.z,jet.flow,1).strength>0);
  assert.ok(!streamJet({x:0,y:.88,z:.42},.9).channel);
  assert.equal(underTap({x:.91,y:.20,z:.431}),true);
  assert.equal(underTap({x:.91,y:.46,z:.431}),false);
  assert.equal(refillCan(.25,.8),.5);
  assert.equal(refillCan(.6,4),1);
});
test('downhill lava, wind-advection, falling ash and gas entrainment are distinct',()=>{
  for(let i=1;i<=36;i++){
    const a=i*Math.PI/18;
    assert.ok(flank(.15,a).y>flank(.85,a).y);
    assert.ok(ejecta(.64,.6,.6,true,a).x>ejecta(.64,.6,-.6,true,a).x);
    assert.ok(ejecta(.64,.6,0,true,a).y<ejecta(.29,.6,0,true,a).y);
    assert.ok(ejecta(.64,.6,0,false,a).y>ejecta(.29,.6,0,false,a).y);
  }
});
test('a posted sign needs the correct physical observation, not an input sequence',()=>{
  assert.ok(!safetyEvent('Leave',0,false));
  assert.ok(!safetyEvent('Leave',.001,true));
  assert.ok(safetyEvent('Leave',0,true));
  assert.ok(safetyEvent('Cover',.08,false));
  assert.ok(!safetyEvent('Cover',0,true));
  assert.ok(safetyEvent('Shelter',0,false));
  const h=.0001;
  for(let i=0;i<=20;i++){
    const t=i/20,a=(shake(t-h,.7)-2*shake(t,.7)+shake(t+h,.7))/(h*h);
    assert.ok(Math.abs(groundAcceleration(t,.7)-a)<.0001);
  }
});

import {lavaStep,eruption} from '../app/physics/g4Term1BUnit3d.js';
test('lowering pressure slows further lava supply without pulling the old flow uphill',()=>{
  let s;
  for(let i=0;i<240;i++)s=lavaStep(s,.97,1/120);
  assert.ok(Math.abs(s.runout-eruption(1.94,2.8-1.8*.97).runout)<1e-9);
  const initial=s.runout;
  for(let i=0;i<130;i++){
    const next=lavaStep(s,.2,1/120);
    assert.ok(next.runout>=s.runout);
    s=next;
  }
  assert.ok(s.runout>initial);
  const hot=lavaStep(s,0,.2),cool=lavaStep(hot,0,4);
  assert.ok(hot.heat<s.heat && hot.heat>0);
  assert.equal(cool.runout,s.runout);
  assert.equal(cool.heat,0);
  assert.deepEqual(lavaStep(JSON.parse(JSON.stringify(cool)),0,0),cool);
  assert.equal(lavaStep(null,0,0).runout,0);
});
