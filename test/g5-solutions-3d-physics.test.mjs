import test from 'node:test';
import assert from 'node:assert/strict';
import { createSolutionsApparatus } from '../app/labs/g5Solutions3dRuntime.js';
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
  stir(lab,0);
  assert.equal(lab.state.saved.ready,true);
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

test('only the supported beaker heats; bench cooling precipitates dissolved sugar over time',async t=>{
  const lab=await setup(t,'temperature'),b=lab.state.beakers[0];
  pour(lab,'Sugar',0,68); run(lab,5);
  assert.ok(lab.state.onHotplate && lab.state.saved.entries[0]);
  near(b.dissolved.sugar,40.8,.2);
  lab.setHeat(80); run(lab,.5);
  assert.ok(lab.state.hotplateTemp>lab.state.waterTemp && lab.state.waterTemp>20);
  run(lab,14); assert.ok(lab.state.saved.ready);
  near(b.dissolved.sugar,68,.2);
  lift(lab,'Beaker0'); move(lab,.94,.65,-.20); lab.release(); run(lab,1);
  assert.equal(lab.state.onHotplate,false);
  near(position(lab,'Beaker0').y,.078,.015);
  const hot=b.dissolved.sugar;
  run(lab,4);
  assert.ok(b.dissolved.sugar<hot && b.dissolved.sugar>41);
  run(lab,40); near(b.dissolved.sugar,40.8,.2);
  assert.ok(lab.state.hotplateTemp>79 && lab.state.waterTemp<21);
});

test('one-way syringe dilutes brine, sinks the density bead and overflows on repeated strokes',async t=>{
  const lab=await setup(t,'concentration'),b=lab.state.beakers[0];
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
  move(lab,1.2,.20,.27,1.5); near(b.water,140,.05);
  move(lab,.78,.20,.27,1.5); lab.release();
  near(b.water,175,.01); near(lab.state.overflow,5,.1);
  near(b.salt,dose,.001);
  lab.rinseBeaker(); near(lab.state.beakers[0].water,100,.001);
  assert.equal(lab.state.beakers[0].salt,0); assert.equal(lab.state.overflow,0);
  assert.equal(lab.state.saved.ready,false);
});

test('the unlocked float rocks upright, measures both immersion depths, and falls on the bench',async t=>{
  const lab=await setup(t,'compare'),rb=lab.items.Float.body,depths=[];
  for (const [i,pct] of [2,24].entries()) {
    const b=lab.base(i);
    lift(lab,'Float'); move(lab,b.x,1.04,b.z);
    rb.setAngvel({x:.7,y:0,z:.6},true);
    lab.release(); run(lab,6);
    assert.ok(rb.isDynamic());
    const p=rb.translation(),r=rb.rotation();
    assert.ok(1-2*(r.x*r.x+r.z*r.z)>.98);
    const depth=surface-(p.y-floatHeight/2);
    near(depth,immersion(brineDensity(pct)),.005);
    near(parseFloat(lab.state.saved.entries[i]),depth*100,.11);
    depths.push(depth);
  }
  assert.ok(depths[0]>depths[1]+.04);
  lift(lab,'Float'); move(lab,0,.85,.42); lab.release(); run(lab,2);
  assert.ok(rb.isDynamic() && rb.translation().y<.31 && rb.translation().z>.25);
  assert.equal(lab.state.depth,0);
});

test('glass stops an immersed float pushed sideways against the inner wall',async t=>{
  const lab=await setup(t,'compare'),b=lab.base(0);
  lift(lab,'Float'); move(lab,b.x,.96,b.z); lab.release(); run(lab,4);
  lab.grab('Float'); move(lab,b.x+.38,.34,b.z,1);
  assert.ok(position(lab,'Float').x<b.x+.27);
  assert.ok(lab.vessels[0].walls.some(w=>lab.physics.hasContact(lab.items.Float.collider,w)));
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
  const lab=await setup(t,'solute-type'),b=lab.base(0),walls=lab.vessels[0].walls;
  lift(lab,'Salt');
  move(lab,b.x-.56,.19,b.z); move(lab,b.x,.19,b.z);
  assert.ok(position(lab,'Salt').x<b.x-.35);
  assert.ok(walls.some(w=>lab.physics.hasContact(lab.items.Salt.collider,w)));
  park(lab,'Salt');
  lift(lab,'Rod');
  move(lab,b.x,.96,b.z); move(lab,b.x,.36,b.z);
  move(lab,b.x+.42,.36,b.z);
  assert.ok(position(lab,'Rod').x<b.x+.28);
  assert.ok(walls.some(w=>lab.physics.hasContact(lab.items.Rod.collider,w)));
});
