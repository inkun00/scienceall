import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Vector3, Quaternion } from 'three';
import { createSolutionsApparatus } from '../app/labs/g5Solutions3dRuntime.js';
import { validStirEvidence } from '../app/physics/g5StirEvidence.js';
import { validBrineEvidence } from '../app/physics/g5BrineEvidence.js';
import { solutionQuests, solutionReady, warmWater } from '../app/physics/g5SolutionsEvidence.js';
import { brineLevel } from '../app/physics/g5BrineEvidence.js';
import { volumes,drainExcess,solutionLevel,sugarDensity } from '../app/physics/g5SolutionVolume.js';
import { STEP } from '../app/labs/labPhysicsBench3d.js';
import { immersion, brineDensity, floatHeight, surface } from '../app/physics/g5Term1BUnit3d.js';

const near=(a,b,epsilon)=>assert.ok(Math.abs(a-b)<=epsilon,`expected ${a} within ${epsilon} of ${b}`);
const position=(lab,id)=>lab.items[id].body.translation();
function run(lab,seconds) {
  for (let j=0;j<Math.ceil(seconds/STEP);j++) lab.step();
}
async function setup(t,q,options) {
  const lab=await createSolutionsApparatus(q,options);
  t.after(()=>lab.dispose());
  run(lab,.8); return lab;
}
function move(lab,x,y,z,seconds=.7) {
  lab.move({x,y,z}); run(lab,seconds);
}
function lift(lab,id) {
  const p=position(lab,id);
  assert.ok(lab.grab(id));
  move(lab,p.x,1.08,p.z);
}
function park(lab,id) {
  const p=position(lab,id),h=lab.items[id].home;
  move(lab,p.x,1.08,p.z);
  move(lab,h.x,1.08,h.z);
  move(lab,h.x,h.y+.05,h.z); lab.release(); run(lab,.6);
}
function pour(lab,id,i,grams) {
  lift(lab,id);
  const p=i===null?{x:.70,z:.49}:lab.base(i);
  move(lab,p.x-.16,1.04,p.z);
  const before=lab.state.cups[id];
  lab.setTilt(id,1.45);
  for (let j=0;j<420 && before-lab.state.cups[id]<grams-1e-6;j++) lab.step();
  lab.setTilt(id,0); run(lab,.8);
  park(lab,id);
  const dispensed=before-lab.state.cups[id];
  assert.ok(dispensed>=grams-1e-5); return dispensed;
}
function stir(lab,i) {
  const p=lab.base(i);
  lift(lab,'Rod'); move(lab,p.x,1.02,p.z);
  move(lab,p.x,lab.level(i)+.09,p.z);
  for (let j=0;j<600;j++) {
    lab.move({x:p.x+.11*Math.cos(j*.14),y:lab.level(i)+.09,z:p.z+.11*Math.sin(j*.14)});
    lab.step();
  }
  park(lab,'Rod');
}

test('the scale requires pan contact and conserves a continuous sugar dose through stirring',async t=>{
  const lab=await setup(t,'dissolve'),b=lab.state.beakers[0];
  near(lab.state.scaleGrams,100,.01);
  assert.equal(lab.state.saved.entries[0],'물 100 g');
  const grams=pour(lab,'Sugar',0,15);
  near(b.sugar,grams,.001);
  near(lab.state.scaleGrams,100+grams,.001);
  assert.ok(b.sugar-b.dissolved.sugar>1);
  stir(lab,0);
  assert.ok(b.sugar-b.dissolved.sugar<.2);
  assert.ok(lab.state.saved.ready);
  near(parseFloat(lab.state.saved.entries[1]),parseFloat(lab.state.saved.entries[2]),.01);
  lift(lab,'Beaker0');
  assert.equal(lab.state.scaleGrams,0);
  move(lab,-.95,.65,-.20); lab.release(); run(lab,1);
  near(position(lab,'Beaker0').y,.078,.013);
  assert.equal(lab.state.onScale,false);
  lift(lab,'Beaker0'); move(lab,0,.5,-.2); lab.release(); run(lab,1);
  near(lab.state.scaleGrams,100+grams,.001);
});

test('a second dose replaces the scale readings and requires stirring the new sample',async t=>{
  let snapshot;
  const lab=await setup(t,'dissolve',{onChange:s=>{ snapshot=s; }});
  pour(lab,'Sugar',0,15); stir(lab,0);
  assert.ok(snapshot.ready && validStirEvidence(snapshot));
  const first=snapshot;
  const restored=await setup(t,'dissolve',{initialValue:first});
  assert.ok(restored.state.saved.ready);
  pour(lab,'Sugar',0,lab.state.cups.Sugar);
  const b=lab.state.beakers[0],log=lab.state.saved;
  assert.equal(b.stirred,0);
  assert.ok(log.observations[1].mass>first.observations[1].mass);
  assert.equal(log.observations[2],null);
  assert.equal(log.entries[2],'');
  assert.equal(snapshot.ready,false);
  const stale={...snapshot,observations:first.observations,entries:first.entries,ready:true};
  assert.equal(validStirEvidence(stale),false);
  restored.reset(stale); run(restored,.8);
  assert.equal(restored.state.saved.ready,false);
  stir(lab,0);
  assert.ok(log.ready && validStirEvidence(snapshot));
  assert.equal(log.observations[1].mass,log.observations[2].mass);
  b.water+=1; lab.step();
  assert.equal(b.stirred,0);
  assert.equal(log.ready,false);
  assert.equal(log.observations[0],null);
  assert.equal(log.observations[2],null);
});

test('weighing only after stirring cannot fabricate the earlier scale reading',async t=>{
  const lab=await setup(t,'dissolve');
  lift(lab,'Beaker0'); move(lab,.94,.65,-.20); lab.release(); run(lab,1);
  pour(lab,'Sugar',0,15); stir(lab,0);
  assert.ok(!lab.state.onScale && lab.state.beakers[0].stirred>.05);
  lift(lab,'Beaker0'); move(lab,0,.5,-.2); lab.release(); run(lab,1);
  assert.ok(lab.state.onScale);
  assert.equal(lab.state.saved.comparisonStatus,'before');
  assert.equal(lab.state.saved.ready,false);
  assert.deepEqual(lab.state.saved.observations.slice(1),[null,null]);
});

for (const q of ['dissolve','solute-type']) test(q+' dissolves naturally but vertical dips do not count as stirring',async t=>{
  const lab=await setup(t,q);
  pour(lab,'Sugar',0,lab.fullCup);
  if (q==='solute-type') pour(lab,'Salt',1,lab.fullCup);
  run(lab,60);
  near(lab.state.beakers[0].dissolved.sugar,lab.fullCup,.02);
  for (const [i,b] of lab.state.beakers.entries()) {
    const p=lab.base(i);
    lift(lab,'Rod'); move(lab,p.x,1.02,p.z);
    for (let j=0;j<3;j++) {
      move(lab,p.x,lab.level(i)+.09,p.z);
      move(lab,p.x,1.02,p.z);
    }
    park(lab,'Rod');
    assert.equal(b.stirred,0);
    assert.equal(b.mixed.salt+b.mixed.sugar,0);
  }
  assert.equal(lab.state.saved.ready,false);
  for (let i=0;i<lab.state.beakers.length;i++) {
    const p=lab.base(i),y=lab.level(i)+.09;
    lift(lab,'Rod'); move(lab,p.x,1.02,p.z);
    move(lab,p.x,y,p.z);
    move(lab,p.x-.09,y,p.z); move(lab,p.x+.09,y,p.z);
    park(lab,'Rod');
  }
  assert.equal(lab.state.saved.ready,true);
});

test('both solutes can enter either vessel and saturate independently',async t=>{
  const lab=await setup(t,'solute-type'),[left,right]=lab.state.beakers;
  pour(lab,'Salt',1,50); pour(lab,'Sugar',0,50);
  stir(lab,1); stir(lab,0);
  near(right.salt,50,.001); near(right.dissolved.salt,36,.05);
  near(left.dissolved.sugar,50,.05);
  assert.deepEqual(lab.state.saved.entries,['남은 양 14.0 g','남은 양 0.0 g']);
  lab.refill(); pour(lab,'Sugar',1,5);
  assert.ok(right.sugar>=5); near(right.salt,50,.001);
  assert.equal(lab.state.saved.comparisonStatus,'mixed');
  assert.equal(lab.state.saved.ready,false);
  assert.deepEqual(lab.state.saved.entries,['','']);
  pour(lab,'Salt',0,6); assert.ok(left.salt>=6 && left.sugar>49.9);
});

test('solute comparison rejects unequal separate samples and rechecks saved entries',async t=>{
  let snapshot;
  const lab=await setup(t,'solute-type',{onChange:s=>{snapshot=s;}});
  pour(lab,'Salt',0,40); pour(lab,'Sugar',1,50);
  stir(lab,0); stir(lab,1);
  assert.equal(lab.state.saved.comparisonStatus,'unequal');
  assert.equal(lab.state.saved.ready,false);
  const restored=await setup(t,'solute-type',{initialValue:{...snapshot,entries:['old salt','old sugar'],ready:true}});
  assert.equal(restored.state.saved.ready,false);
  assert.deepEqual(restored.state.saved.entries,['','']);
  pour(lab,'Salt',0,50-lab.state.beakers[0].salt);
  assert.equal(lab.state.beakers[0].mixed.salt,0);
  assert.ok(lab.state.beakers[1].mixed.sugar>.1);
  assert.equal(lab.state.saved.ready,false);
  stir(lab,0);
  assert.equal(lab.state.saved.ready,true);
  assert.ok(validStirEvidence(snapshot));
  lab.reset();
  assert.equal(lab.state.saved.comparisonStatus,'dose');
  assert.equal(lab.state.saved.ready,false);
  assert.ok(lab.state.beakers.every(b=>b.water===100 && b.salt===0 && b.sugar===0));
});

test('two 50 g doses in one beaker remain observable but never complete the comparison',async t=>{
  const lab=await setup(t,'solute-type');
  pour(lab,'Salt',0,50); pour(lab,'Sugar',0,50); stir(lab,0);
  near(lab.state.beakers[0].salt,50,.001);
  near(lab.state.beakers[0].sugar,50,.001);
  assert.equal(lab.state.saved.comparisonStatus,'mixed');
  assert.equal(lab.state.saved.ready,false);
  assert.deepEqual(lab.state.saved.entries,['','']);
});

test('tilt threshold, ballistic flight and spilled mass survive a saved-state round trip',async t=>{
  let snapshot;
  const lab=await setup(t,'concentration',{onChange:s=>{snapshot=s;}});
  lift(lab,'Salt'); move(lab,-.86,1.1,.40);
  lab.setTilt('Salt',.52); run(lab,.6);
  assert.equal(lab.state.cups.Salt,lab.fullCup);
  lab.setTilt('Salt',1.24); run(lab,.25);
  const p=lab.state.particles[0];
  assert.ok(p); const {y,vy}=p;
  lab.step(); near(p.y,y+vy*STEP-4.905*STEP**2,1e-8);
  lab.release(); run(lab,1);
  assert.ok(lab.state.spilledGrams>0 && lab.state.spills.length>0);
  near(lab.state.spilledGrams+lab.state.cups.Salt,lab.fullCup,1e-6);
  assert.equal(lab.state.beakers[0].salt,0);
  const restored=await setup(t,'concentration',{initialValue:snapshot});
  near(restored.state.spilledGrams,lab.state.spilledGrams,1e-6);
  assert.equal(restored.state.spills.length,lab.state.spills.length);
});

test('text-only lab completions cannot unlock a quest before or after mounting',async t=>{
  for (const quest of solutionQuests) {
    const old={quest,entries:['old','old','old'],ready:true};
    assert.equal(solutionReady(quest,old),false);
    const lab=await setup(t,quest,{initialValue:old});
    assert.equal(lab.state.saved.ready,false);
    assert.ok(!lab.state.saved.entries.includes('old'));
    assert.deepEqual(old.entries,['old','old','old']);
  }
});

test('the hotplate dial follows its marked arc and restores an old sliding control by setting',async t=>{
  let snapshot;
  const lab=await setup(t,'temperature',{onChange:s=>{snapshot=s;}});
  const glb=readFileSync(new URL('../public/models/g5-sol-temperature.glb',import.meta.url));
  const {nodes}=JSON.parse(glb.subarray(20,20+glb.readUInt32LE(12)));
  const knob=nodes.find(n=>n.name==='Heat'), panel=nodes.find(n=>n.name==='HeatPanel');
  const index=nodes.find(n=>n.name==='DialIndex');
  assert.deepEqual(knob.translation,panel.translation);
  assert.ok(knob.children.includes(nodes.indexOf(index)));
  const pivot=new Vector3(...panel.translation), slope=new Quaternion(...panel.rotation);
  const point=(x,z)=>new Vector3(x,index.translation[1],z).applyQuaternion(slope).add(pivot);
  const {body,collider}=lab.items.Heat;
  const marker=()=>new Vector3(...index.translation).applyQuaternion(body.rotation()).add(body.translation());
  assert.ok(body.isFixed() && lab.grab('Heat'));
  lab.move(point(0,0)); assert.equal(lab.state.setpoint,20);
  for (const [x,z,temp] of [[-.04,0,20],[0,-.04,50],[.04,0,80]]) {
    const p=point(x,z);
    lab.move(p); run(lab,.05);
    assert.equal(lab.state.setpoint,temp);
    assert.ok(pivot.distanceTo(body.translation())<1e-6);
    assert.ok(p.distanceTo(marker())<1e-6);
    assert.ok(collider.containsPoint(p));
  }
  lab.release();run(lab,.5);
  assert.ok(lab.state.waterTemp>20 && lab.state.waterTemp<lab.state.hotplateTemp);
  lab.reset({...snapshot,poses:{...snapshot.poses,Heat:{x:.35,y:.18,z:.44}}});
  assert.ok(marker().distanceTo(point(.04,0))<1e-6);
  lab.reset();
  assert.ok(marker().distanceTo(point(-.04,0))<1e-6);
});

test('two stable zero residues are observations but not evidence of a temperature difference',async t=>{
  let snapshot;
  const q='temperature',lab=await setup(t,q,{onChange:s=>{snapshot=s;}});
  pour(lab,'Sugar',0,6); run(lab,6);
  lab.setHeat(80); run(lab,17);
  assert.ok(snapshot.observations.every(o=>o.sugar-o.dissolved<.01));
  assert.equal(snapshot.ready,false);
  assert.equal(solutionReady(q,{...snapshot,ready:true,comparisonStatus:'ready'}),false);
  const restored=await setup(t,q,{initialValue:snapshot});
  assert.equal(restored.state.saved.ready,false);
});

test('changed sugar invalidates the cold observation; a new warm-first pair survives reload',async t=>{
  let snapshot;
  const q='temperature', lab=await setup(t,q,{onChange:s=>{snapshot=s;}});
  pour(lab,'Sugar',0,50); run(lab,6);
  const first=snapshot.observations[0];
  assert.ok(first.sugar-first.dissolved>8);
  lab.setHeat(80); run(lab,8);
  assert.equal(snapshot.observations[1],null);
  lab.refill(); pour(lab,'Sugar',0,35); run(lab,7);
  const hot=snapshot.observations[1];
  assert.ok(hot.sugar>first.sugar && hot.sugar-hot.dissolved>10);
  near(hot.temp,warmWater,.03);
  assert.equal(snapshot.observations[0],null);
  const stale={...snapshot,observations:[first,hot],ready:true,comparisonStatus:'ready'};
  assert.equal(solutionReady(q,stale),false);
  lab.reset(stale);
  assert.equal(snapshot.ready,false);
  lab.setHeat(20); run(lab,6);
  assert.equal(snapshot.observations[0],null);
  run(lab,13);
  assert.equal(solutionReady(q,snapshot),true);
  const [cold,warm]=snapshot.observations;
  assert.equal(cold.water,warm.water);
  assert.equal(cold.sugar,warm.sugar);
  near(cold.temp,20,.03);
  lab.reset(snapshot);
  assert.equal(solutionReady(q,snapshot),true);
  lab.state.beakers[0].water+=1;
  lab.step();
  assert.equal(snapshot.ready,false);
  assert.deepEqual(snapshot.observations,[null,null]);
});

test('only the supported beaker heats; bench cooling precipitates dissolved sugar over time',async t=>{
  const lab=await setup(t,'temperature'),b=lab.state.beakers[0];
  pour(lab,'Sugar',0,68); run(lab,5);
  assert.ok(lab.state.onHotplate && lab.state.saved.entries[0]);
  near(b.dissolved.sugar,40.8,.2);
  lab.setHeat(80); run(lab,.5);
  assert.ok(lab.state.hotplateTemp>lab.state.waterTemp && lab.state.waterTemp>20);
  run(lab,14); assert.ok(lab.state.saved.ready);
  near(b.dissolved.sugar,68,.2);
  const cold=lab.state.saved.observations[0];
  lift(lab,'Beaker0'); move(lab,.94,.65,-.20); lab.release(); run(lab,1);
  assert.equal(lab.state.onHotplate,false);
  near(position(lab,'Beaker0').y,.078,.015);
  const hot=b.dissolved.sugar;
  run(lab,4);
  assert.ok(b.dissolved.sugar<hot && b.dissolved.sugar>41);
  run(lab,40); near(b.dissolved.sugar,40.8,.2);
  assert.deepEqual(lab.state.saved.observations[0],cold);
  assert.ok(lab.state.hotplateTemp>79 && lab.state.waterTemp<21);
});

test('the fixed syringe barrel supports the salt cup without moving the thumb',async t=>{
  const lab=await setup(t,'concentration');
  lift(lab,'Salt');
  move(lab,.46,.65,.27);
  move(lab,.46,.15,.27);
  near(position(lab,'Salt').y,.283,.012);
  near(position(lab,'Piston').x,1.20,.0001);
  near(lab.state.injected,0,.0001);
});

function checkWater(s,source,barrel,injected) {
  near(s.sourceWater,source,.001);
  near(s.barrelWater,barrel,.001);
  near(s.injected,injected,.001);
  near(s.sourceWater+s.barrelWater+s.injected,200,1e-6);
  near(s.beakers[0].water+s.overflow,100+s.injected,1e-6);
}

test('partial piston strokes transfer water in one direction and resume after reload',async t=>{
  let snapshot;
  const lab=await setup(t,'concentration',{onChange:s=>{snapshot=s;}});
  checkWater(lab.state,160,40,0);
  assert.ok(lab.grab('Piston'));
  move(lab,.99,.20,.27,1.5);
  checkWater(lab.state,160,20,20);
  const injected=lab.state.injected;
  move(lab,1.095,.20,.27,1.5);
  lab.release();
  checkWater(snapshot,150,30,20);
  assert.equal(lab.state.injected,injected);
  const restored=await setup(t,'concentration',{initialValue:snapshot});
  checkWater(restored.state,150,30,20);
  near(position(restored,'Piston').x,1.095,.00001);
  assert.ok(restored.grab('Piston'));
  move(restored,.885,.20,.27,1.5);
  checkWater(restored.state,150,10,40);
});

test('the last draw stops at the remaining supply and dry strokes cannot add water',async t=>{
  let snapshot;
  const lab=await setup(t,'concentration',{onChange:s=>{snapshot=s;}});
  assert.ok(lab.grab('Piston'));
  move(lab,.78,.20,.27,1.5);
  move(lab,.885,.20,.27,1.5);
  move(lab,.78,.20,.27,1.5);
  for (let i=1;i<=3;i++) {
    move(lab,1.20,.20,.27,1.5);
    move(lab,.78,.20,.27,1.5);
    checkWater(lab.state,150-40*i,0,50+40*i);
  }
  move(lab,1.20,.20,.27,1.5);
  lab.release();
  checkWater(snapshot,0,30,170);
  // A fully extended piston can now contain less than a full barrel.
  const restored=await setup(t,'concentration',{initialValue:snapshot,onChange:s=>{snapshot=s;}});
  checkWater(restored.state,0,30,170);
  assert.ok(restored.grab('Piston'));
  near(position(restored,'Piston').x,1.20,.00001);
  move(restored,.99,.20,.27,1.5);
  checkWater(restored.state,0,10,190);
  move(restored,.78,.20,.27,1.5);
  const s=restored.state;
  checkWater(s,0,0,200);
  assert.equal(s.sourceWater,0);
  assert.equal(s.barrelWater,0);
  near(s.overflow,125,1e-6);
  const {injected,overflow}=s;
  for (const x of [1.20,.99,.78]) {
    restored.move({x,y:.20,z:.27});
    for (let j=0;j<1.5/STEP;j++) {
      restored.step();
      assert.equal(s.stream,0);
    }
    near(position(restored,'Piston').x,x,.00001);
    assert.equal(s.injected,injected);
    assert.equal(s.overflow,overflow);
  }
  restored.rinseBeaker();
  checkWater(snapshot,160,40,0);
  assert.equal(snapshot.overflow,0);
  near(snapshot.poses.Piston.x,1.20,.00001);
});

test('legacy saves infer syringe water while retaining poses and valid dilution readings',async t=>{
  let snapshot;
  const lab=await setup(t,'concentration',{onChange:s=>{snapshot=s;}});
  pour(lab,'Salt',0,15); run(lab,10);
  assert.ok(lab.grab('Piston'));
  move(lab,.78,.20,.27,1.5);
  move(lab,.885,.20,.27,1.5);
  lab.release(); run(lab,8);
  assert.ok(validBrineEvidence(snapshot));
  const legacy={...snapshot};
  delete legacy.sourceWater;
  delete legacy.barrelWater;
  lab.reset(legacy);
  checkWater(snapshot,150,10,40);
  assert.deepEqual(snapshot.poses,legacy.poses);
  assert.deepEqual(snapshot.observations,legacy.observations);
  assert.ok(validBrineEvidence(snapshot));
  // Leave only the undelivered water, even if the former supply exceeded 200 mL.
  const fullBeaker={...legacy,beakers:[{...legacy.beakers[0],water:175}]};
  lab.reset({...fullBeaker,injected:195,overflow:120});
  checkWater(snapshot,0,5,195);
  lab.reset({...fullBeaker,injected:240,overflow:165});
  assert.equal(snapshot.sourceWater,0);
  assert.equal(snapshot.barrelWater,0);
  assert.equal(snapshot.injected,240);
});

test('one-way syringe dilutes brine, sinks the density bead and overflows on repeated strokes',async t=>{
  let snapshot;
  const lab=await setup(t,'concentration',{onChange:s=>{snapshot=s;}}),b=lab.state.beakers[0];
  run(lab,3);
  const low=position(lab,'Bead').y;
  const dose=pour(lab,'Salt',0,15); run(lab,20);
  const high=position(lab,'Bead').y;
  assert.ok(high>low+.07); assert.ok(lab.state.saved.entries[0]);
  lab.grab('Piston'); move(lab,.78,.20,.27,1.5);
  near(b.water,140,.05); run(lab,9);
  assert.ok(position(lab,'Bead').y<high-.05);
  assert.ok(lab.state.saved.ready);
  assert.ok(parseFloat(lab.state.saved.entries[1])<parseFloat(lab.state.saved.entries[0]));
  const [before,after]=snapshot.observations;
  near(before.water,100,.001); near(after.water,140,.001);
  assert.equal(after.salt,before.salt); assert.equal(after.dissolved,before.dissolved);
  near(before.height-after.height,high-position(lab,'Bead').y,.004);
  assert.equal(validBrineEvidence(snapshot),true);
  for (const wrong of [{salt:before.salt+2},{dissolved:before.dissolved-1},{height:.09}]) {
    assert.equal(validBrineEvidence({...snapshot,observations:[{...before,...wrong},after]}),false);
  }
  assert.equal(validBrineEvidence({...snapshot,overflowSalt:.01}),false);
  const restored=await setup(t,'concentration',{initialValue:snapshot});
  assert.equal(restored.state.saved.ready,true);
  pour(restored,'Salt',0,2); run(restored,10);
  assert.equal(restored.state.saved.comparisonStatus,'restart');
  assert.equal(restored.state.saved.ready,false);
  assert.deepEqual(restored.state.saved.entries,['','']);
  move(lab,1.2,.20,.27,1.5); near(b.water,140,.05);
  move(lab,.78,.20,.27,1.5); lab.release();
  // It is the solution, including dissolved salt, that reaches the 175 mL rim.
  near(volumes(b).total,175,.001);
  assert.ok(lab.state.overflow>5 && b.water<175);
  near(lab.state.overflowSalt/lab.state.overflow,b.salt/b.water,.01);
  assert.ok(lab.state.overflowSalt>.4);
  near(b.salt+lab.state.overflowSalt,dose,1e-6);
  near(b.water+lab.state.overflow,100+lab.state.injected,1e-6);
  assert.equal(lab.state.saved.comparisonStatus,'overflow');
  assert.equal(lab.state.saved.ready,false);
  const spilled=await setup(t,'concentration',{initialValue:snapshot});
  near(spilled.state.overflowSalt,lab.state.overflowSalt,.001);
  assert.deepEqual(spilled.state.saved.observations,[null,null]);
  assert.equal(spilled.state.saved.ready,false);
  lab.rinseBeaker(); near(lab.state.beakers[0].water,100,.001);
  assert.equal(lab.state.beakers[0].salt,0); assert.equal(lab.state.overflow,0);
  assert.equal(lab.state.overflowSalt,0);
  assert.equal(lab.state.saved.ready,false);
  near(position(lab,'Piston').x,1.2,.001);
  pour(lab,'Salt',0,15); run(lab,8);
  lab.grab('Piston'); move(lab,.78,.20,.27); lab.release(); run(lab,5);
  assert.equal(validBrineEvidence(snapshot),true);
});

test('a saturated brine with grains left over cannot isolate the effect of adding water',async t=>{
  const lab=await setup(t,'concentration');
  pour(lab,'Salt',0,40); run(lab,10);
  assert.equal(lab.state.saved.comparisonStatus,'saturated');
  assert.equal(lab.state.saved.entries[0],'');
  lab.grab('Piston'); move(lab,.78,.20,.27); lab.release(); run(lab,10);
  assert.equal(lab.state.saved.ready,false);
});

test('adding water while salt dissolves cannot create a brine baseline, even after reload',async t=>{
  let snapshot;
  const lab=await setup(t,'concentration',{onChange:s=>{snapshot=s;}});
  pour(lab,'Salt',0,15);
  const b=lab.state.beakers[0];
  assert.ok(b.dissolved.salt>0 && b.dissolved.salt<b.salt);
  lab.grab('Piston'); move(lab,.78,.20,.27); lab.release(); run(lab,10);
  assert.equal(lab.state.saved.comparisonStatus,'restart');
  assert.deepEqual(lab.state.saved.entries,['','']);
  const restored=await setup(t,'concentration',{initialValue:{...snapshot,ready:true,entries:['14 %','11 %']}});
  assert.equal(restored.state.saved.ready,false);
  assert.deepEqual(restored.state.saved.observations,[null,null]);
});

test('a cup pressing the density bead blocks the brine reading until the bead settles freely',async t=>{
  const lab=await setup(t,'concentration');
  pour(lab,'Salt',0,15);
  const p=position(lab,'Bead');
  lift(lab,'Salt'); move(lab,p.x,1.04,p.z); move(lab,p.x,.18,p.z,4);
  assert.ok(lab.physics.hasContact(lab.items.Salt.collider,lab.items.Bead.collider));
  assert.equal(lab.state.saved.comparisonStatus,'bead');
  assert.equal(lab.state.saved.entries[0],'');
  park(lab,'Salt'); run(lab,8);
  assert.equal(lab.state.saved.comparisonStatus,'dilute');
  lab.grab('Piston'); move(lab,.78,.20,.27,.3);
  assert.equal(lab.state.saved.ready,false);
  lab.release(); run(lab,8);
  assert.equal(lab.state.saved.ready,true);
});

test('the unlocked float rocks upright, measures both immersion depths, and falls on the bench',async t=>{
  const lab=await setup(t,'compare'),rb=lab.items.Float.body,depths=[];
  for (const [i,pct] of [2,24].entries()) {
    const b=lab.base(i);
    lift(lab,'Float'); move(lab,b.x,1.04,b.z);
    rb.setAngvel({x:.7,y:0,z:.6},true);
    lab.release(); run(lab,.6);
    assert.equal(lab.state.saved.entries[i],'');
    run(lab,5.4);
    assert.ok(rb.isDynamic());
    const p=rb.translation(),r=rb.rotation();
    assert.ok(1-2*(r.x*r.x+r.z*r.z)>.98);
    const depth=lab.level(i)-(p.y-floatHeight/2);
    near(depth,immersion(brineDensity(pct)),.005);
    near(parseFloat(lab.state.saved.entries[i]),depth*100,.11);
    depths.push(depth);
  }
  assert.ok(depths[0]>depths[1]+.04);
  assert.deepEqual(lab.state.saved.entries,['35.7 cm 잠김','30.6 cm 잠김']);
  lift(lab,'Float'); move(lab,0,.85,.42); lab.release(); run(lab,2);
  assert.ok(rb.isDynamic() && rb.translation().y<.31 && rb.translation().z>.25);
  assert.equal(lab.state.depth,0);
});

test('a held, leaning or duplicate float cannot supply the other reading',async t=>{
  let snapshot;
  const q='compare',lab=await setup(t,q,{onChange:s=>{snapshot=s;}});
  const p=lab.base(0),rb=lab.items.Float.body;
  lift(lab,'Float'); move(lab,p.x,1.04,p.z);
  move(lab,p.x,surface+floatHeight/2-immersion(brineDensity(2)),p.z,2);
  assert.equal(snapshot.observations[0],null);
  lab.release();
  for (let j=0;j<150;j++) {
    rb.setRotation({x:Math.sin(.05),y:0,z:0,w:Math.cos(.05)},true);
    lab.step();
  }
  assert.equal(snapshot.observations[0],null);
  run(lab,6);
  const o=snapshot.observations[0];
  assert.ok(o);
  const duplicate={...snapshot,ready:true,comparisonStatus:'ready',observations:[o,o]};
  assert.equal(solutionReady(q,duplicate),false);
  lab.reset(duplicate);
  assert.deepEqual(snapshot.observations,[o,null]);
  assert.equal(snapshot.ready,false);
});

test('dropping the float upright from the pointer height records only the settled depth',async t=>{
  let snapshot;
  const lab=await setup(t,'compare',{onChange:s=>{snapshot=s;}});
  for (const i of [0,1]) {
    const p=lab.base(i);
    lift(lab,'Float'); move(lab,p.x+.015,.98,p.z+.01,1);
    lab.release(); run(lab,6);
    assert.ok(snapshot.observations[i]);
  }
  assert.equal(solutionReady('compare',snapshot),true);
  lab.reset(snapshot);
  assert.deepEqual(snapshot.entries,['35.7 cm 잠김','30.6 cm 잠김']);
  assert.equal(snapshot.ready,true);
});

// The beaker slides on impact. Check the original inside/outside bounds
// relative to its moving wall on every step, including after separation.
function pushAgainstGlass(lab,id,offset,height,limit){
  const b=lab.base(0),walls=lab.vessels[0].walls,item=lab.items[id].collider;
  lab.move({x:b.x+offset,y:height,z:b.z});
  let contacts=0;
  for(let j=0;j<60;j++){
    lab.step(STEP);
    const dx=position(lab,id).x-lab.base(0).x;
    assert.ok(dx<limit,id+' reached '+dx+' from the vessel centre at '+j);
    for(const wall of walls){
      if(lab.physics.hasContact(item,wall))contacts++;
      const penetration=item.contactCollider(wall,.001)?.distance??0;
      assert.ok(penetration>=-.0035,id+' overlapped a wall by '+(-penetration)+' at '+j);
    }
  }
  assert.ok(contacts>0,id+' never contacted the expected wall');
}

test('glass stops an immersed float pushed sideways against the inner wall',async t=>{
  const lab=await setup(t,'compare'),b=lab.base(0);
  lift(lab,'Float'); move(lab,b.x,.96,b.z); lab.release(); run(lab,4);
  lab.grab('Float');pushAgainstGlass(lab,'Float',.38,.34,.27);
});

test('steady cup flow follows tilt angle and stops below the threshold',async t=>{
  const lab=await setup(t,'concentration');
  lift(lab,'Salt'); move(lab,-.96,1,.45);
  const rates=[];
  for (const angle of [.85,1.35]) {
    lab.setTilt('Salt',angle); run(lab,.9);
    const before=lab.state.cups.Salt;
    run(lab,.5);
    rates.push((before-lab.state.cups.Salt)/.5);
    near(rates.at(-1),28*Math.sin(angle-38*Math.PI/180),.2);
  }
  assert.ok(rates[1]>2*rates[0]);
  lab.setTilt('Salt',.5); run(lab,.8);
  const stopped=lab.state.cups.Salt;
  run(lab,.5); assert.equal(lab.state.cups.Salt,stopped);
  assert.equal(lab.items.Salt.collider.isSensor(),false);
});

test('a cup meets the outer glass and the immersed rod meets the inner glass',async t=>{
  const lab=await setup(t,'solute-type');
  let b=lab.base(0);
  lift(lab,'Salt');
  move(lab,b.x-.56,.19,b.z);
  pushAgainstGlass(lab,'Salt',0,.19,-.35);
  park(lab,'Salt');
  b=lab.base(0);
  lift(lab,'Rod');
  move(lab,b.x,.96,b.z); move(lab,b.x,.36,b.z);
  pushAgainstGlass(lab,'Rod',.42,.36,.28);
});

test('a hand supporting the beaker cannot provide a scale reading',async t=>{
  const lab=await setup(t,'dissolve');
  assert.equal(lab.state.onScale,true);
  assert.ok(lab.grab('Beaker0'));
  // Keep the grab point on the pan. Contact alone is insufficient.
  run(lab,.6);
  assert.equal(lab.state.onScale,false);
  assert.equal(lab.state.scaleGrams,0);
  assert.equal(lab.state.saved.entries[0],'물 100 g');
  lab.release();run(lab,1);
  assert.equal(lab.state.onScale,true);
  near(lab.state.scaleGrams,100,.01);
});

for (const q of solutionQuests) test(q+' reset releases the hand and restores a fresh experiment',async t=>{
  let saved;
  const lab=await setup(t,q,{onChange:s=>{saved=s;}});
  const baseline=saved;
  if (q==='compare') {
    lift(lab,'Float');move(lab,-.65,.98,-.2);lab.release();run(lab,7);
    assert.ok(saved.observations[0]);
    lift(lab,'Float');
  } else {
    const id=q==='concentration' || q==='solute-type'?'Salt':'Sugar';
    pour(lab,id,0,12);
    assert.ok(lab.state.beakers[0][id.toLowerCase()]>=12-1e-5);
    if(q==='temperature') lab.setHeat(80);
    lift(lab,id);
  }
  lab.reset();run(lab,.8);
  assert.equal(lab.state.held,null);
  assert.equal(solutionReady(q,saved),false);
  assert.deepEqual(saved.entries,baseline.entries);
  assert.deepEqual(saved.observations,baseline.observations);
  assert.deepEqual(saved.beakers,baseline.beakers);
  assert.deepEqual(saved.cups,baseline.cups);
  assert.deepEqual(saved.particles,[]);
  assert.deepEqual(saved.spills,[]);
  assert.equal(saved.spilledGrams,0);
  assert.equal(saved.setpoint,20);
  for(const [id,p] of Object.entries(baseline.poses)) {
    const after=saved.poses[id];
    near(Math.hypot(p.x-after.x,p.y-after.y,p.z-after.z),0,.04);
  }
});

test('table values at 20 °C determine mass fraction and immersion instead of a constant slope',()=>{
  near(brineDensity(2),1012.22,1e-6);
  near(brineDensity(24),1180.363333,1e-6);
  near(sugarDensity(50),1230,1e-7);
  for(const pct of [2,4,8,12,16,20,24,26]){
    const depth=immersion(brineDensity(pct));
    near(depth*brineDensity(pct),.42*860,1e-8);
    assert.ok(depth<immersion(brineDensity(pct-1)));
  }
});

test('calibrated heights retain the crystals as they dissolve, and overflow carries only the liquid mixture',()=>{
  const b={water:100,salt:16,sugar:0,dissolved:{salt:0,sugar:0}};
  near(volumes(b).total,100+16/2.16,1e-6);
  b.dissolved.salt=16;
  near(solutionLevel('concentration',b,20),brineLevel(100,100*16/116),1e-8);
  assert.ok(solutionLevel('concentration',b,20)>brineLevel(100));
  b.water=180;
  const lost=drainExcess('concentration',b);
  assert.ok(lost.water>5 && lost.salt>0);
  near(lost.salt/lost.water,16/180,1e-7);
  near(lost.water+b.water,180,1e-7);
  near(lost.salt+b.salt,16,1e-7);
  near(volumes(b).total,175,1e-6);
  assert.equal(drainExcess('concentration',b),null);
  for(const amount of [6,12,20,40,68,85]){
    const syrup={water:20,sugar:amount,salt:0,dissolved:{salt:0,sugar:Math.min(40.8,amount)}};
    const v=volumes(syrup,20);
    assert.ok(v.total>=20 && v.total<100 && v.total<volumes(syrup,79).total);
    near(v.solid,(amount-Math.min(amount,40.8))/1.59,1e-7);
  }
});

test('an immersed rod prevents an uncontaminated tared reading until it is removed',async t=>{
  const lab=await setup(t,'dissolve'),b=lab.base(0);
  const mass=lab.state.scaleGrams;
  lift(lab,'Rod');move(lab,b.x,1.1,b.z);move(lab,b.x,lab.level(0)+.08,b.z);
  assert.ok(lab.state.scaleBlocked);
  assert.equal(lab.state.onScale,false);
  park(lab,'Rod');
  near(lab.state.scaleGrams,mass,.01);
  assert.equal(lab.state.scaleBlocked,false);
});

test('move and replace a single solute sample independently while retaining the other one',async t=>{
  const lab=await setup(t,'solute-type',{directGrip:true});
  const other=lab.state.beakers[1];
  pour(lab,'Sugar',1,16);
  const initial=other.sugar;
  assert.ok(initial>=16);
  lift(lab,'Beaker0');move(lab,-.43,.46,-.33);
  lab.release();run(lab,1);
  near(lab.base(0).x,-.43,.015);
  near(lab.base(0).z,-.33,.015);
  pour(lab,'Salt',0,10);
  const used=lab.state.cups.Salt;
  assert.ok(lab.replaceSample(0));
  assert.equal(lab.state.beakers[0].salt,0);
  assert.equal(lab.state.beakers[0].water,100);
  assert.equal(lab.state.beakers[1],other);
  near(other.sugar,initial,.001);near(lab.state.cups.Salt,used,.001);
  assert.equal(lab.state.saved.ready,false);
  assert.equal(lab.replaceSample(-1),false);
});

test('lifting a vessel with an immersed float carries it back on cancellation',async t=>{
  const lab=await setup(t,'compare',{directGrip:true}),b=lab.base(1);
  lift(lab,'Float'); move(lab,b.x,1.02,b.z);lab.release();run(lab,6);
  const start=position(lab,'Float'),depth=lab.state.depth;
  assert.ok(depth>.30);
  lab.grab('Beaker1');lab.move({x:.33,y:.43,z:-.31});
  run(lab,.14);
  near(position(lab,'Float').x,.33,.03);
  lab.release(true);run(lab,2);
  near(position(lab,'Float').x,start.x,.01);near(lab.base(1).x,b.x,.01);
  near(lab.state.depth,depth,.001);
});
