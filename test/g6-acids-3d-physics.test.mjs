import test from 'node:test';
import assert from 'node:assert/strict';
import { createAcidsApparatus } from '../app/labs/g6Acids3dRuntime.js';
import { STEP } from '../app/labs/labPhysicsBench3d.js';
import { carbonate, indicator, samples, mixingPH } from '../app/physics/g6Term1AUnit3d.js';

async function experiment(q,check,options) {
  const lab=await createAcidsApparatus(q,options);
  try { await check(lab); } finally { lab.dispose(); }
}
function advance(lab,frames) {
  for (let i=0;i<frames;i++) lab.step();
}
function move(lab,x,y,z,frames=40) {
  lab.move({x,y,z});
  advance(lab,frames);
}
function lift(lab,id) {
  lab.grab(id);
  const p=lab.items[id].body.translation();
  move(lab,p.x,.76,p.z);
}
function deposit(lab,id,x,z=-.2) {
  lift(lab,id);
  move(lab,x,.76,z);
  lab.release();
  advance(lab,60);
}
function near(actual,expected,tolerance) {
  assert.ok(Math.abs(actual-expected)<=tolerance,actual+' vs '+expected);
}

test('dropper meets solid glass from the side and falls freely after release',()=>
  experiment('indicator',lab=>{
    assert.equal(lab.vessels.length,3);
    assert.ok(lab.vessels.every(v=>v.walls.length===12));
    const {body}=lab.items.Dropper;
    assert.ok(body.isDynamic() && body.isCcdEnabled());
    near(lab.physics.world.gravity.y,-9.81,.001);
    lab.grab('Dropper');
    move(lab,0,.17,-.2);
    assert.ok(body.translation().z>.04);
    assert.ok(lab.vessels[1].walls.some(w=>
      Array.from({length:body.numColliders()},(_,i)=>body.collider(i)).some(c=>lab.physics.hasContact(w,c))));
    move(lab,0,.8,.4);
    move(lab,.43,.8,.41);
    lab.release();
    advance(lab,6);
    assert.ok(body.linvel().y<-.6);
    advance(lab,90);
    near(body.translation().x,.43,.01);
    near(body.translation().y,.078,.004);
  }));

test('gravity-driven indicator drops spill on the tray and develop the three BTB observations',()=>
  experiment('indicator',lab=>{
    lift(lab,'Dropper');
    lab.squeezeDropper();
    const d=lab.state.drops[0].body, top=d.translation().y;
    advance(lab,6);
    near(d.linvel().y,-9.81*6*STEP,.025);
    near(d.translation().y,top-4.905*(6*STEP)**2,.012);
    advance(lab,30);
    assert.equal(lab.state.spills,1);
    assert.equal(lab.state.puddles.length,1);
    for (const x of lab.centers) move(lab,x,.73,-.2,110);
    assert.deepEqual(lab.state.saved.entries,samples.map(p=>indicator(p).name));
    assert.equal(lab.state.saved.ready,true);
  }));

test('changing indicator changes the developed color; dipping and rinsing control tip contamination',()=>
  experiment('indicator',lab=>{
    lift(lab,'Dropper');
    move(lab,.9,.72,-.2);
    lab.cycleIndicator();
    lab.squeezeDropper();
    advance(lab,24);
    assert.match(lab.state.saved.entries[2],/페놀프탈레인.*분홍/);
    lab.cycleIndicator();
    lab.squeezeDropper();
    advance(lab,24);
    assert.match(lab.state.saved.entries[2],/붉은 양배추.*청록/);
    move(lab,.9,.24,-.2);
    assert.ok(lab.state.contaminated);
    assert.equal(lab.state.tipPH,samples[2]);
    move(lab,.9,.70,-.2);
    lab.rinseDropper();
    assert.equal(lab.state.tipPH,null);
    assert.equal(lab.state.contaminated,false);
    lab.cycleIndicator();
    assert.equal(lab.state.indicatorName,'BTB');
  }));

test('either chalk can enter either cup; water supports a settled intact piece while acid releases weighed CO₂',()=>
  experiment('carbonate',lab=>{
    deposit(lab,'Chalk0',.68);
    near(lab.items.Chalk0.body.translation().y,.135,.006);
    near(lab.state.masses[1],152,.001);
    assert.equal(lab.state.chalk[0].grams,2);
    deposit(lab,'Chalk1',-.68);
    advance(lab,120);
    const a=lab.state;
    const bubble=a.bubbles.at(-1);
    assert.ok(bubble);
    const startY=bubble.y;
    advance(lab,3);
    assert.ok(bubble.y>startY && bubble.vy>0);
    assert.ok(a.saved.ready);
    assert.deepEqual(a.submerged,[1,0]);
    assert.deepEqual(a.chalk[1],carbonate(a.acidSeconds[1]));
    assert.ok(a.chalk[1].radius<.9);
    near(lab.items.Chalk1.collider.halfExtents().x,.05*a.chalk[1].radius,.001);
    near(a.masses[0],152-a.escapedCO2,.00001);
    assert.ok(a.escapedCO2>.1);
    lab.toggleCap();
    const sealed=a.masses[0];
    advance(lab,150);
    near(a.masses[0],sealed,.00001);
    const retained=a.retainedCO2;
    assert.ok(retained>.1);
    lab.toggleCap();
    advance(lab,1);
    near(a.masses[0],sealed-retained,.004);
    assert.equal(a.retainedCO2,0);
    lift(lab,'Chalk1');
    move(lab,.51,.76,.50);
    lab.release();advance(lab,60);
    const remaining=a.chalk[1].grams;
    advance(lab,80);
    assert.equal(a.chalk[1].grams,remaining);
    near(a.masses[0],150+a.dissolved-a.escapedCO2,.00001);
  }));

test('sealed vinegar conserves scale mass through complete dissolution and reset restores chalk',()=>
  experiment('carbonate',lab=>{
    deposit(lab,'Chalk0',-.68);
    lab.toggleCap();
    const initial=lab.state.masses[0];
    advance(lab,18*60+2);
    near(lab.state.masses[0],initial,.00001);
    assert.equal(lab.state.chalk[0].grams,0);
    assert.ok(!lab.items.Chalk0.body.isEnabled());
    lab.reset();
    assert.ok(lab.items.Chalk0.body.isEnabled());
    near(lab.items.Chalk0.collider.halfExtents().x,.05,.00001);
    assert.deepEqual(lab.state.masses,[150,150]);
  }));

test('overflow cannot replace a valid BTB color or count as a new observation',()=>
  experiment('mixing',lab=>{
    for (const intermediate of [false,true]) {
      lab.reset();
      piston(lab,0,.43);
      if (intermediate) piston(lab,1,.48);
      piston(lab,1,.43);
      assert.ok(lab.state.overflow);
      assert.equal(lab.state.saved.entries[1],'');
      assert.equal(lab.state.pH,null);
      lab.rinseBeaker();
      piston(lab,0,.48);
      piston(lab,1,.48);
      const green=lab.state.saved.entries[1];
      assert.match(green,/20.*20/);
      assert.doesNotMatch(green,/pH/);
      piston(lab,1,.43);
      piston(lab,0,.43);
      assert.equal(lab.state.saved.entries[1],green);
    }
    const old=['산 10 · 염기 0 mL · pH 2.0','산 25 · 염기 25 mL · pH 7.0','산 0 · 염기 5 mL · pH 12.0'];
    lab.reset({entries:old,ready:true});
    assert.equal(lab.state.saved.ready,false);
    assert.deepEqual(lab.state.saved.legacyEntries,old);
    assert.match(lab.state.saved.entries[0],/10/);
    piston(lab,0,.58);
    piston(lab,1,.58);
    assert.ok(lab.state.saved.ready);
    assert.deepEqual(lab.state.saved.legacyEntries,old);
  }));

function piston(lab,i,y) {
  lab.grab('Piston'+i);
  move(lab,1.2,y,.4,45);
  lab.release();
  advance(lab,6);
}
test('piston dispenses to the deepest mark, retains volume on withdrawal, heats, cools and overflows',()=>
  experiment('mixing',lab=>{
    advance(lab,60);
    const a=lab.state;
    assert.equal(a.pH,null);
    piston(lab,0,.53);
    assert.equal(a.acidMl,15);
    near(lab.items.Piston0.body.translation().x,-.83,.001);
    near(lab.items.Piston0.body.translation().z,-.2,.001);
    piston(lab,0,.68);
    assert.equal(a.acidMl,15);
    piston(lab,1,.53);
    near(a.pH,mixingPH(15,15),.00001);
    near(a.temperature,22+.56/(2*4.18),.003);
    const warm=a.temperature;
    advance(lab,120);
    assert.ok(a.temperature<warm && a.temperature>22);
    piston(lab,1,.43);
    assert.equal(a.baseMl,25);
    assert.ok(a.saved.ready && !a.overflow);
    piston(lab,0,.43);
    assert.equal(a.acidMl,25);
    assert.ok(a.overflow && a.puddles.length===1);
    assert.match(a.message,/비커가 넘쳤어요/);
    assert.equal(a.temperature,null);
    piston(lab,1,.68);
    assert.equal(a.baseMl,25);
    lab.rinseBeaker();
    advance(lab,60);
    assert.equal(a.acidMl+a.baseMl,0);
    assert.equal(a.temperature,22);
    assert.equal(a.pH,null);
    assert.ok(!a.overflow && !a.puddles.length && a.saved.ready);
  }));

test('wetted tiles require lateral motion with matching chemistry; the wrong spray leaves a smear',()=>
  experiment('daily-use',lab=>{
    function coat(id,x) {
      lift(lab,id);
      move(lab,x,.55,-.2);
      move(lab,x,.20,-.2,80);
    }
    coat('Cleaner1',-.68);
    assert.equal(lab.state.coating[0],'detergent');
    assert.ok(lab.state.smear[0]);
    assert.match(lab.state.message,/번졌어요/);
    move(lab,-.50,.20,-.2);
    assert.equal(lab.state.stains[0],1);
    deposit(lab,'Cleaner1',.95,.5);
    for (const [i,x] of [-.68,.68].entries()) {
      coat('Cleaner'+i,x);
      const remaining=lab.state.stains[i];
      advance(lab,90);
      near(lab.state.stains[i],remaining,.001);
      for (let k=0;k<8;k++) move(lab,x+(k%2?.19:-.19),.20,-.2,25);
      assert.equal(lab.state.stains[i],0);
      lab.release();
      advance(lab,45);
      near(lab.items['Cleaner'+i].body.translation().y,.16,.004);
    }
    assert.ok(lab.state.saved.ready);
  }));

for (const [side,x] of ['left','right'].map((side,i)=>[side,i?.68:-.68])) {
  test(side+' lake accepts acid; an immersed probe logs roles and limestone restores fish activity',()=>
    experiment('acidification',lab=>{
      deposit(lab,'Probe',-x);
      assert.ok(lab.state.saved.entries[0]);
      deposit(lab,'Inlet',x-.09);
      advance(lab,240);
      const i=Number(x>0), a=lab.state;
      assert.ok(a.exposure[i]>4 && a.exposure[1-i]===0);
      assert.equal(a.lakes[1-i].pH,7);
      lift(lab,'Probe');
      move(lab,x+.08,.65,-.2);
      assert.equal(a.reading,null);
      lab.release();advance(lab,90);
      assert.equal(a.reading.lake,i);
      assert.ok(a.reading.pH<6 && a.reading.activity<.65 && a.saved.ready);
      assert.match(a.saved.entries[0],/7\.00/);
      assert.doesNotMatch(a.saved.entries[1],/7\.00/);
      const impaired=a.reading.activity;
      deposit(lab,'Inlet',0,.45);
      const exposed=a.exposure[i], spilled=a.spills;
      advance(lab,60);
      assert.ok(a.spills>spilled && a.puddles.length);
      assert.equal(a.exposure[i],exposed);
      lab.addLimestone();
      advance(lab,420);
      assert.ok(a.reading.pH>6.95 && a.reading.activity>impaired+.25);
      near(a.reading.activity,1,.02);
    }));
}

test('steady dwell starts after the dropper settles; holding squeeze also works away from glass',()=>
  experiment('indicator',lab=>{
    lift(lab,'Dropper');
    move(lab,0,.72,-.2,30);
    // Restart the hold at the settled pose so travel time cannot count as dwell.
    lab.release();
    lab.grab('Dropper');
    advance(lab,31);
    assert.equal(lab.state.drops.length,0);
    advance(lab,6);
    assert.equal(lab.state.drops.length,1);
    move(lab,.44,.72,.43);
    lab.setSqueezing(true);
    advance(lab,72);
    lab.setSqueezing(false);
    advance(lab,40);
    assert.ok(lab.state.spills>=4);
    lab.reset({entries:['이전 기록','',''],indicatorName:'붉은 양배추'});
    assert.deepEqual(lab.state.saved.entries,['이전 기록','','']);
    assert.equal(lab.state.indicatorName,'붉은 양배추');
    assert.equal(lab.state.spills+lab.state.drops.length,0);
  }));

test('submerged chalk accelerates downward more slowly than the same piece in air',()=>
  experiment('carbonate',lab=>{
    const {body}=lab.items.Chalk1;
    lift(lab,'Chalk1');
    lab.release();advance(lab,5);
    const air=body.linvel().y;
    lift(lab,'Chalk1');
    move(lab,.68,.76,-.2);
    move(lab,.68,.34,-.2,60);
    lab.release();advance(lab,5);
    const water=body.linvel().y;
    assert.ok(air<-.7 && water<-.25 && water>air+.15);
    assert.equal(lab.state.chalk[1].grams,2);
  }));

test('a single drag lifts cleaner and probe over the rim without a keyboard',async()=>{
  for (const [q,id,x,y] of [['daily-use','Cleaner0',-.68,.22],['acidification','Probe',.74,.4]]) {
    await experiment(q,lab=>{
      advance(lab,30);lab.grab(id);move(lab,x,y,-.2,60);
      near(lab.items[id].body.translation().z,-.2,.02);
    });
  }
});

test('a smaller piece moved from acid to water is not a same-size control',()=>
  experiment('carbonate',lab=>{
    deposit(lab,'Chalk0',-.68);advance(lab,120);
    deposit(lab,'Chalk0',.68);
    assert.equal(lab.state.saved.entries[1],'');
    assert.match(lab.state.message,/새 조각/);
    deposit(lab,'Chalk1',.69,-.12);
    assert.ok(lab.state.saved.ready);
    const old='1.2 g · 기포 없음';
    lab.reset({entries:[lab.state.saved.entries[0],old],ready:true});
    assert.ok(!lab.state.saved.ready);
    deposit(lab,'Chalk1',.68);
    assert.equal(lab.state.saved.previousControl,old);
    assert.ok(lab.state.saved.ready);
  }));

test('a dirty tip changes the sample color without earning a clean comparison',()=>
  experiment('indicator',lab=>{
    lift(lab,'Dropper');
    move(lab,0,.73,-.2);
    move(lab,0,.24,-.2);
    assert.equal(lab.state.tipPH,samples[1]);
    move(lab,-.9,.73,-.2);
    lab.squeezeDropper();advance(lab,30);
    assert.equal(lab.state.colors[0],indicator(3.1).color);
    assert.equal(lab.state.saved.entries[0],'');
    lab.rinseDropper();lab.squeezeDropper();advance(lab,30);
    assert.equal(lab.state.saved.entries[0],indicator(samples[0]).name);
  }));

test('releasing a squeezed dropper stops delivery and reset removes the spill',()=>
  experiment('indicator',lab=>{
    lift(lab,'Dropper');lab.setSqueezing(true);
    lab.release();advance(lab,100);
    assert.equal(lab.state.spills,1);
    assert.deepEqual(lab.state.saved.entries,['','','']);
    lab.reset();advance(lab,100);
    assert.equal(lab.state.spills+lab.state.puddles.length+lab.state.drops.length,0);
  }));

test('lifting the probe before any inflow clears the live pH but keeps the control record',()=>
  experiment('acidification',lab=>{
    deposit(lab,'Probe',-.68);
    const control=lab.state.saved.entries[0];
    assert.match(control,/pH 7\.00/);
    lift(lab,'Probe');
    assert.equal(lab.state.reading,null);
    assert.doesNotMatch(lab.state.message,/pH [\d.]+/);
    assert.deepEqual(lab.state.saved.entries,[control,'']);
    assert.equal(lab.state.saved.ready,false);
    lab.reset();advance(lab,30);
    assert.deepEqual(lab.state.saved.entries,['','']);
    assert.deepEqual(lab.state.buffer,[0,0]);
    assert.equal(lab.state.inletActive,false);
  }));
