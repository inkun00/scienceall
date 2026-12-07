import test from 'node:test';
import assert from 'node:assert/strict';
import { createHeatApparatus } from '../app/labs/g5Heat3dRuntime.js';
import { STEP } from '../app/labs/labPhysicsBench3d.js';
import { record,lessons } from '../app/physics/g5Term2BUnit3d.js';

async function experiment(t,q) {
  const lab=await createHeatApparatus(q);
  t.after(()=>lab.dispose());
  for (const {body,collider} of Object.values(lab.items)) {
    assert.ok(body.isDynamic());
    assert.equal(collider.isSensor(),false);
  }
  return lab;
}
function run(lab,seconds) {
  for (let i=0;i<Math.ceil(seconds/STEP);i++) lab.step(STEP);
}
function move(lab,x,y,z,seconds=1) {
  lab.move({x,y,z});
  run(lab,seconds);
}
// Clear the rim vertically before moving across the tray. Every placement
// below uses the same velocity-controlled pull and gravity release as the UI.
function carry(lab,id,x,y,z,release=true) {
  lab.grab(id);
  const p=lab.items[id].body.translation();
  move(lab,p.x,.84,p.z);
  move(lab,x,.84,z,1.5);
  move(lab,x,y,z);
  if (release) {lab.release(); run(lab,.65);}
}
function close(actual,expected,tolerance) {
  assert.ok(Math.abs(actual-expected)<tolerance,`${actual} should be within ${tolerance} of ${expected}`);
}

test('glass walls block lateral insertion; bottom bias clears only after lifting into water',async t=>{
  const lab=await experiment(t,'thermometer'), {state}=lab;
  lab.grab('Thermo');
  move(lab,0,.10,-.24);
  assert.ok(lab.items.Thermo.body.translation().z>-.05);
  assert.equal(state.inWater,false);
  for (const [i,target] of [10,25,55].entries()) {
    const x=(i-1)*.94;
    carry(lab,'Thermo',x,.22,-.24,false);
    lab.release();
    run(lab,7);
    assert.equal(state.bottom,true);
    assert.match(state.warning,/구부가 바닥/);
    close(state.temperature,target+Math.sign(22-target)*2.5,.15);
    assert.equal(state.saved.entries[i],'');
    lab.grab('Thermo');
    move(lab,x,.22,-.24,6);
    assert.equal(state.bottom,false);
    close(state.temperature,target,.1);
    assert.ok(state.saved.entries[i]);
  }
  assert.ok(state.saved.ready);
  carry(lab,'Thermo',1.05,.14,.45);
  run(lab,7);
  close(state.temperature,22,.15);
  close(lab.items.Thermo.body.translation().x,1.05,.03);
});

test('contact transfers heat, separation and a solid spacer interrupt exchange',async t=>{
  const lab=await experiment(t,'contact'), {state,physics,items}=lab;
  assert.match(state.saved.entries[0],/60\.0.*15\.0/);
  // Press the pair against the right tray edge so sustained contact is reproducible.
  carry(lab,'Other',1.21,.085,.15);
  carry(lab,'Hot',.68,.085,.15,false);
  move(lab,.82,.082,.15,.75);
  assert.ok(physics.hasContact(items.Hot.collider,items.Other.collider));
  assert.ok(state.pair[0]<55 && state.pair[1]>20);
  assert.ok(state.saved.entries[1]);
  move(lab,.20,.082,.15);
  assert.equal(state.touching,false);
  const separated=[...state.pair];
  run(lab,1);
  state.pair.forEach((value,i)=>close(value,separated[i],.04));
  lab.release();
  carry(lab,'Spacer',.94,.29,.15);
  carry(lab,'Hot',.61,.085,.15,false);
  move(lab,.82,.082,.15,.75);
  assert.equal(state.touching,false);
  assert.ok(physics.hasContact(items.Hot.collider,items.Spacer.collider));
  const insulated=[...state.pair];
  run(lab,1);
  state.pair.forEach((value,i)=>close(value,insulated[i],.04));
  move(lab,.2,.082,.15);
  lab.release();
  carry(lab,'Spacer',0,.29,.44);
  lab.grab('Hot');
  move(lab,.82,.082,.15,6);
  assert.ok(state.touching && state.saved.ready);
  assert.ok(Math.abs(state.pair[0]-state.pair[1])<1.5);
});

test('a movable clamp drives continuous diffusion and detached wax falls under gravity',async t=>{
  const lab=await experiment(t,'conduction'), {state}=lab;
  carry(lab,'Clamp',-.98,.34,-.42);
  assert.deepEqual(state.source,{row:0,cell:0});
  const meltTimes=new Map();
  let fiveSecondTip;
  for (let i=0;i<1200;i++) {
    lab.step();
    if (i===300) fiveSecondTip=state.profiles[0][14];
    for (const bead of lab.beads) {
      if (bead.drop && !meltTimes.has(bead.cell)) meltTimes.set(bead.cell,i);
    }
  }
  assert.ok(state.profiles[0][14]>fiveSecondTip+1);
  assert.deepEqual([...meltTimes.keys()],[2,5,8,11,14]);
  for (const cell of [5,8,11,14]) assert.ok(meltTimes.get(cell)>meltTimes.get(cell-3));
  carry(lab,'Probe',.56,.37,-.30);
  assert.ok(lab.beads.filter(b=>b.row===0).every(b=>b.drop.body.translation().y<.13));
  assert.deepEqual(state.probe,{row:0,cell:11});
  close(state.probeTemperature,state.profiles[0][11],.001);
  assert.equal(state.saved.entries[0],'');
  assert.ok(state.saved.samples[0].seconds>20);
  assert.equal(state.saved.samples[0].probe,11);
  carry(lab,'Clamp',.98,.34,.07);
  assert.deepEqual(state.source,{row:1,cell:14});
  assert.ok(state.profiles[0][0]>40);
  carry(lab,'Probe',-.42,.37,.19);
  run(lab,5);
  assert.deepEqual(state.probe,{row:1,cell:4});
  assert.ok(state.probeTemperature<24);
  assert.match(state.saved.entries[1],/집게 15번 · 연속 5.00초 · 탐침 5번/);
  assert.equal(state.saved.ready,false);
  assert.ok(lab.beads.filter(b=>b.row===1 && b.cell<=8).every(b=>!b.drop));
  carry(lab,'Clamp',0,.34,.07);
  assert.deepEqual(state.source,{row:1,cell:7});
  assert.ok(state.profiles[1][14]>40);
});

test('comparison samples the exact fifth second inside batched frames and checks both positions',async t=>{
  const lab=await experiment(t,'conduction'),{state}=lab;
  function trial(row,source,probe) {
    lab.reset(state.saved);
    const z=row?.07:-.42;
    carry(lab,'Probe',probe*.14-.98,.42,z+.12);
    carry(lab,'Clamp',source*.14-.98,.39,z);
    for (let i=0;i<60;i++) lab.step(.097);
    const a=state.saved.samples.at(-1);
    assert.deepEqual([a.row,a.source,a.probe,a.seconds,a.fresh],[row,source,probe,5,true]);
    return a;
  }
  const copper=trial(0,0,7);
  close(copper.temperature,61.3,.05);
  trial(1,14,7);
  assert.equal(state.saved.ready,false);
  trial(1,0,10);
  assert.equal(state.saved.ready,false);
  const wood=trial(1,0,7);
  close(wood.temperature,22,.05);
  assert.ok(state.saved.ready);
  for (const change of [{seconds:5+STEP},{fresh:false},{heating:false},{initial:25},{input:75}])
    assert.equal(record('conduction',{ready:true,samples:[copper,{...wood,...change}]}).ready,false);
  const old=['구리 · 5초','나무 · 5초'];
  lab.reset({entries:old,ready:true});
  assert.deepEqual(state.saved.legacy,old);
  assert.equal(state.saved.ready,false);
  lab.reset();
  assert.deepEqual(state.saved.samples,[]);
  trial(1,14,4);
  trial(0,14,4);
  assert.ok(state.saved.ready);
});

test('a stalled frame cannot skip an observation interval',async t=>{
  for (const q of ['thermometer','contact','conduction','heat-paths','insulation']) {
    const lab=await experiment(t,q);
    if (q==='thermometer') carry(lab,'Thermo',.94,.22,-.24,false);
    if (q==='contact') {
      carry(lab,'Other',1.21,.085,.15);
      carry(lab,'Hot',.68,.085,.15,false);
      move(lab,.82,.082,.15,.6);
    }
    if (q==='conduction') {
      carry(lab,'Probe',0,.42,-.30);
      carry(lab,'Clamp',-.98,.39,-.42);
    }
    if (q==='heat-paths') lab.toggleLamp();
    const before=lab.state.saved;
    lab.step(300);
    assert.deepEqual(lab.state.saved,before,q);
  }
});

test('probe handle, cancelled drop, interrupted heating and changing cells cannot fake a fresh trial',async t=>{
  const lab=await experiment(t,'conduction'),{state}=lab;
  carry(lab,'Probe',0,.40,-.52);
  assert.equal(state.probe,null);
  carry(lab,'Clamp',-.98,.65,-.42,false);
  lab.release(true);
  run(lab,1);
  assert.equal(state.source,null);
  carry(lab,'Probe',0,.42,-.30);
  carry(lab,'Clamp',-.98,.39,-.42);
  run(lab,2);
  lab.grab('Clamp');
  move(lab,-.98,.50,-.42);
  lab.saveReading();
  assert.equal(state.saved.samples.at(-1).heating,false);
  lab.release();
  run(lab,3);
  assert.ok(state.heatedSeconds[0]<3);
  run(lab,3);
  assert.equal(state.saved.samples.at(-1).fresh,false);
  lab.grab('Clamp');
  move(lab,-.56,.30,-.42);
  assert.ok(state.heatedSeconds[0]<1);
  run(lab,6);
  assert.equal(state.saved.entries[0],'');
});

test('predicted contacts across air and stacked tanks cannot exchange heat',async t=>{
  const lab=await experiment(t,'contact'),{state}=lab;
  assert.equal(lessons.contact[2][2],'온도가 가까워졌을 때');
  carry(lab,'Hot',.16,.08,-.24,false);
  run(lab,5);
  assert.equal(state.contactSeconds,0);
  carry(lab,'Hot',.65,.55,-.24);
  run(lab,5);
  assert.equal(state.contactSeconds,0);
  assert.equal(state.saved.entries[1],'');
});

test('partly submerged bulb and moving to another bath before settling cannot record',async t=>{
  const lab=await experiment(t,'thermometer'),{state}=lab;
  carry(lab,'Thermo',-.94,.345,-.24,false);
  run(lab,7);
  assert.equal(state.inWater,false);
  move(lab,-.94,.22,-.24,1);
  assert.ok(state.temperature<22 && state.temperature>10);
  carry(lab,'Thermo',.94,.22,-.24,false);
  assert.deepEqual(state.saved.entries,['','','']);
  run(lab,8);
  assert.equal(state.saved.entries[2],'55.0 °C');
});

test('covering the reference cup, an off-center lid and a mid-trial change require a refill',async t=>{
  const lab=await experiment(t,'insulation'),{state}=lab;
  carry(lab,'Lid',-.65,.55,-.24);
  lab.refillHotWater();
  run(lab,8);
  assert.ok(state.pair[0]>state.pair[1]+5);
  assert.equal(state.saved.entries[0],'');
  carry(lab,'Lid',.695,.55,-.24);
  lab.refillHotWater();
  run(lab,8);
  assert.equal(state.lidded,false);
  assert.equal(state.saved.entries[0],'');
  carry(lab,'Lid',.65,.55,-.24);
  run(lab,8);
  assert.equal(state.saved.entries[2],'');
  lab.refillHotWater();
  for(let i=0;i<449;i++)lab.step();
  assert.match(state.reading,/4.9분/);
  assert.equal(state.saved.entries[2],'');
  lab.step();
  assert.match(state.saved.entries[2],/5.0분 · 기준 51.1/);
});

test('bottom heating drives a decaying circulation; ray coverage controls continuous radiation',async t=>{
  const lab=await experiment(t,'heat-paths'), {state}=lab;
  lab.grab('Heater');
  move(lab,-.65,.08,.47);
  move(lab,-.65,.08,-.24,1.5);
  lab.release();
  run(lab,3);
  assert.ok(state.heating && state.convectionSpeed>1);
  assert.equal(lab.tracers.length,24);
  for (const p of lab.tracers) {
    assert.ok(Math.hypot(p.position.x+.65,p.position.z+.24)<.32);
    assert.ok(p.position.y>.21 && p.position.y<.58);
  }
  assert.ok(state.saved.entries[0]);
  assert.equal(state.saved.entries[1],'');
  assert.equal(state.absorberTemperature,22);
  lab.grab('Heater');
  move(lab,-.65,.08,.49,1);
  assert.equal(state.heating,false);
  const coasting=state.convectionSpeed;
  assert.ok(coasting>0);
  run(lab,2);
  assert.ok(state.convectionSpeed<coasting);
  carry(lab,'Shield',.65,.47,-.24,false);
  close(state.coverage,1,.00001);
  lab.toggleLamp();
  run(lab,5);
  assert.ok(state.absorberTemperature<34);
  assert.match(state.saved.entries[2],/모형 4초/);
  assert.equal(state.saved.ready,false);
  const opaque=state.absorberTemperature;
  lab.toggleShieldType();
  assert.equal(state.absorberTemperature,opaque);
  lab.step();
  assert.ok(state.absorberTemperature>opaque && state.absorberTemperature<opaque+.5);
  run(lab,8);
  close(state.absorberTemperature,22+38*.8,.5);
  move(lab,.91,.47,-.24);
  assert.ok(state.coverage>0 && state.coverage<1);
  move(lab,.65,.93,-.24);
  assert.equal(state.coverage,0);
  run(lab,7);
  close(state.absorberTemperature,60,.3);
});

test('radiation is off until switched on and only records matched, uninterrupted exposures',async t=>{
  const lab=await experiment(t,'heat-paths'),{state}=lab;
  run(lab,10);
  assert.equal(state.lampPowered,false);
  assert.equal(state.absorberTemperature,22);
  assert.deepEqual(state.saved.entries,['','','']);

  lab.toggleLamp();
  run(lab,3.9);
  assert.ok(state.absorberTemperature>22);
  assert.equal(state.saved.entries[1],'');
  lab.toggleLamp();
  run(lab,10);
  assert.equal(state.saved.entries[1],'');
  run(lab,2);
  lab.toggleLamp();
  run(lab,4.05);
  assert.match(state.saved.entries[1],/모형 4초/);
  const open=parseFloat(state.saved.entries[1]);

  // Placing or changing a screen while powered cannot start a new comparison.
  carry(lab,'Shield',.65,.56,-.24);
  assert.ok(state.coverage>.99);
  run(lab,5);
  assert.ok(state.coverage>.99);
  assert.equal(state.saved.entries[2],'');
  lab.toggleLamp();
  run(lab,12);
  lab.toggleLamp();
  run(lab,1);
  lab.toggleShieldType();
  run(lab,.15);
  lab.toggleShieldType();
  run(lab,5);
  assert.equal(state.saved.entries[2],'');
  lab.toggleLamp();
  run(lab,12);
  lab.toggleLamp();
  run(lab,4.05);
  assert.match(state.saved.entries[2],/모형 4초/);
  assert.ok(parseFloat(state.saved.entries[2])+25<open);
  assert.ok(state.lampPowered);

  lab.reset();
  run(lab,10);
  assert.equal(state.lampPowered,false);
  assert.equal(state.absorberTemperature,22);
  assert.deepEqual(state.saved.entries,['','','']);
});

test('legacy radiation entries are discarded without dropping a convection observation',async t=>{
  const lab=await createHeatApparatus('heat-paths',{initialValue:{entries:['대류','자동 기록','자동 기록']}});
  t.after(()=>lab.dispose());
  assert.deepEqual(lab.state.saved.entries,['대류','','']);
  assert.equal(lab.state.lampPowered,false);
  lab.reset({radiationProtocol:1,entries:['대류','55.8 °C · 모형 4초','24.7 °C · 모형 4초'],lampPowered:true});
  assert.equal(lab.state.saved.ready,true);
  assert.equal(lab.state.lampPowered,false);
});

test('removable sleeve and seated lid reduce independent cooling losses across four refills',async t=>{
  const lab=await experiment(t,'insulation'), {state}=lab;
  const results=[];
  for (let mode=0;mode<4;mode++) {
    if (mode===1 || mode===3) carry(lab,'Wrap',.65,.14,-.24);
    if (mode===2) {
      carry(lab,'Wrap',-.58,.14,.49);
      carry(lab,'Lid',.65,.55,-.24);
    }
    assert.equal(Boolean(state.wrapped),Boolean(mode&1));
    assert.equal(Boolean(state.lidded),Boolean(mode&2));
    if (mode) assert.ok(state.pair.every(t=>t<69));
    lab.refillHotWater();
    assert.deepEqual(state.pair,[70,70]);
    run(lab,7.55);
    results.push(state.pair[1]);
    assert.ok(state.saved.entries[mode]);
    assert.ok(state.evaporationLoss[0]>0);
    assert.equal(state.evaporationLoss[1]===0,Boolean(mode&2));
    close(state.pair[0],22+48*Math.exp(-.1*state.minutes),.001);
  }
  assert.ok(state.saved.ready);
  for (const alone of results.slice(1,3)) assert.ok(results[0]<alone && alone<results[3]);
  carry(lab,'Lid',.59,.14,.49);
  assert.equal(state.lidded,false);
  assert.ok(state.evaporationLoss[1]>0 && state.pair[1]<results[3]);
});

test('cold start and apparatus reset wait for the learner to start a cup trial',async t=>{
  const lab=await experiment(t,'insulation');
  run(lab,12);
  assert.equal(lab.state.minutes,0);
  assert.deepEqual(lab.state.saved.entries,['','','','']);
  lab.refillHotWater();
  run(lab,8);
  assert.ok(lab.state.saved.entries[0]);
  lab.reset();
  run(lab,8);
  assert.deepEqual(lab.state.pair,[70,70]);
  assert.equal(lab.state.saved.ready,false);
  assert.deepEqual(lab.state.saved.entries,['','','','']);
});

test('the submission gate also rejects radiation records before runtime migration',()=>{
  const entries=['대류','자동 기록','자동 기록'];
  assert.equal(record('heat-paths',{entries,ready:true}).ready,false);
  assert.deepEqual(record('heat-paths',{entries}).entries,['대류','','']);
});
