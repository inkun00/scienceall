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
    assert.equal(lab.state.smear[0],false);
    assert.match(lab.state.message,/물때가 잘 없어지지/);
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


test('pipette metering, discarded old sample, finite capacity and rinse by immersion',()=>
  experiment('indicator',lab=>{
    lab.toggleAuto();
    lift(lab,'Dropper');
    move(lab,-.9,.67,-.2,105);
    assert.equal(lab.state.drops.length,0);
    lab.squeezeDropper();advance(lab,3);
    assert.equal(lab.state.colors[0],null);
    lab.selectIndicator(2);lab.selectIndicator(0);
    advance(lab,40);
    assert.equal(lab.state.colors[0],null);
    move(lab,-.9,.31,-.2);
    lab.rinseDropper();
    assert.equal(lab.state.tipPH,7);
    move(lab,-.9,.71,-.2);
    move(lab,1.083,.71,.466,80);move(lab,1.083,.16,.466);
    assert.equal(lab.state.tipPH,null);
    move(lab,1.083,.73,.466);
    move(lab,0,.67,-.2,60);
    for(let j=0;j<21;j++){lab.squeezeDropper();advance(lab,20);}
    assert.equal(lab.state.counts[1],20);
    assert.equal(lab.state.remaining,0);
    lab.selectIndicator(0);
    assert.equal(lab.state.remaining,20);
    assert.equal(lab.state.counts[1],20);
  }));

test('closed cover supports chalk without reaction, holding it in water only transfers buoyancy',()=>
  experiment('carbonate',lab=>{
    lab.toggleCap();
    deposit(lab,'Chalk0',-.68);
    assert.ok(lab.items.Chalk0.body.translation().y>.51);
    assert.equal(lab.state.escapedCO2+lab.state.retainedCO2,0);
    assert.deepEqual(lab.state.saved.entries,['','']);
    near(lab.state.masses[0],152,.001);
    lab.toggleCap();
    advance(lab,90);
    assert.ok(lab.state.escapedCO2>0);
    lift(lab,'Chalk1');move(lab,.68,.73,-.2);
    move(lab,.68,.265,-.2,60);
    near(lab.state.masses[1],150+2/2.71,.005);
    lab.release();advance(lab,60);
    near(lab.state.masses[1],152,.005);
    assert.ok(lab.state.saved.ready);
  }));

test('liquid in transit is separate from arrived volume and rinsing clears both',()=>
  experiment('mixing',lab=>{
    lab.grab('Piston0');move(lab,-.83,.48,-.2,9);
    const a=lab.state;
    assert.ok(a.pending.length && a.acidMl>1);
    assert.deepEqual(a.arrived,[0,0]);
    assert.equal(a.pH,null);
    lab.rinseBeaker();
    advance(lab,60);
    assert.deepEqual(a.arrived,[0,0]);
    assert.equal(a.pending.length,0);
    piston(lab,1,.43);piston(lab,0,.43);
    assert.deepEqual(a.arrived,[25,25]);
    assert.equal(a.spillMl,10);
    assert.equal(a.saved.entries[1],'');
  }));

test('dry brushing and rubbing a single corner leave the rest of the surface intact',()=>
  experiment('daily-use',lab=>{
    lab.toggleAuto();
    lift(lab,'Cleaner1');
    move(lab,.5,.45,-.2);
    move(lab,.5,.211,-.2);
    for(let i=0;i<8;i++)move(lab,i%2?.46:.54,.211,-.2,20);
    assert.equal(lab.state.stains[1],1);
    lab.spray();advance(lab,40);
    for(let i=0;i<12;i++)move(lab,i%2?.46:.54,.211,-.2,20);
    assert.ok(lab.state.stains[1]>.28&&lab.state.stains[1]<.90);
    assert.ok(lab.state.residue[1].every(c=>c.x<.12 || c.remaining===1));
    assert.equal(lab.state.saved.entries[1],'');
  },{directGrip:true}));

test('closing the inlet, physically adding limestone and resetting leave no phantom dose',()=>
  experiment('acidification',lab=>{
    const a=lab.state;
    lab.toggleValve();lab.toggleValve();
    lab.adjustFlow(4);
    assert.equal(a.rate,2);
    deposit(lab,'Inlet',-.84);
    assert.equal(a.exposure[0],0);
    lab.toggleValve();advance(lab,120);lab.toggleValve();
    near(a.exposure[0],4,.00001);
    const before=a.lakes[0].pH;
    deposit(lab,'Limestone',-.58);
    advance(lab,300);
    assert.ok(a.lakes[0].pH>before+1&&a.lakes[0].pH>6.95);
    near(a.neutralized[0],4,.00001);
    assert.equal(a.doseLake,0);
    assert.ok(!lab.items.Limestone.body.isEnabled());
    lab.reset();advance(lab,45);
    assert.ok(lab.items.Limestone.body.isEnabled());
    assert.equal(lab.state.doseLake,-1);
    assert.deepEqual(lab.state.exposure,[0,0]);
  }));

test('both lid and submerged stack transmit the upper load, but a lifted piece does not',()=>
  experiment('carbonate',lab=>{
    for(const closed of [true,false]){
      for(const x of [.68,.70,.83]){
        lab.reset();advance(lab,35);
        if(closed)lab.toggleCap();
        deposit(lab,'Chalk1',.68);
        deposit(lab,'Chalk0',x);
        advance(lab,105);
        const top=lab.items.Chalk0,bottom=lab.items.Chalk1;
        assert.equal(lab.physics.isSupportedOn(top,bottom.collider),x<.8);
        near(lab.state.masses[1],154,.001);
        lift(lab,'Chalk0');
        near(lab.state.masses[1],152,.001);
        lab.release();
      }
    }
  },{directGrip:true}));

test('the reading stored during active inflow is the value on the immersed electrode',()=>
  experiment('acidification',lab=>{
    deposit(lab,'Probe',.68);
    lift(lab,'Inlet');
    move(lab,.9,.62,-.19,25);
    for(let i=0;i<240 && !lab.state.saved.entries[1];i++)lab.step();
    const {reading,saved}=lab.state;
    assert.ok(reading.ready && reading.lake===1);
    assert.equal(saved.entries[1],'pH '+reading.pH.toFixed(2)+' · 모형 활력 '+Math.round(100*reading.activity));
    assert.ok(!saved.ready);
  }));

test('positive clearance above a floor or a supported block transfers buoyancy only',()=>
  experiment('carbonate',lab=>{
    for(const stack of [false,true]){
      lab.reset();advance(lab,30);
      if(stack)deposit(lab,'Chalk0',.68);
      lift(lab,'Chalk1');move(lab,.68,.68,-.2);
      const below=stack?lab.items.Chalk0.collider:lab.vessels[1].floor;
      const offset=stack?.074:0;
      const mass=stack?152:150;
      for(const y of [.14,.138,.136]){
        move(lab,.68,y+offset,-.2,60);
        const d=lab.items.Chalk1.collider.contactCollider(below,.01);
        assert.ok(d && d.distance>0);
        near(lab.state.masses[1],mass+2/2.71,.0001);
      }
      move(lab,.68,.129+offset,-.2,60);
      near(lab.state.masses[1],mass+2,.0001);
      move(lab,.68,.142+offset,-.2,60);
      near(lab.state.masses[1],mass+2/2.71,.0001);
      lab.release();advance(lab,90);
      near(lab.state.masses[1],mass+2,.0001);
    }
  },{directGrip:true}));

test('compressing the gripper increases balance readings through the lid, floor and wet stack',()=>
  experiment('carbonate',lab=>{
    for(const kind of ['floor','stack','lid']){
      lab.reset();advance(lab,45);
      if(kind==='lid')lab.toggleCap();
      if(kind==='stack')deposit(lab,'Chalk0',.68);
      lift(lab,'Chalk1');move(lab,.68,.69,-.2);
      const origin=kind==='stack'?.074:kind==='lid'?.402:0;
      const base=kind==='stack'?154:152;
      const stable=[];
      for(const level of [.13,.11,.098,.078]){
        move(lab,.68,origin+level,-.2,66);
        let lowest=Infinity;
        for(let j=0;j<120;j++){
          lab.step();
          const a=lab.state,force=a.handForce[1];
          assert.equal(a.handForce[0],0);
          near(a.masses[1],base+1000*force/9.81,.0001);
          lowest=Math.min(lowest,a.masses[1]);
        }
        stable.push(lowest);
      }
      near(stable[0],base,.001);
      assert.ok(stable.every((n,i)=>i===0 || n>stable[i-1]),JSON.stringify(stable));
      move(lab,.68,origin+.15,-.2);
      assert.equal(lab.state.handForce[1],0);
      near(lab.state.masses[1],base-2+(kind==='lid'?0:2/2.71),.001);
      lab.release();advance(lab,75);
      near(lab.state.masses[1],base,.001);
    }
  },{directGrip:true}));

test('off-centre pressure keeps the load while the stack transmits an upward impulse',()=>
  experiment('carbonate',lab=>{
    function supporting(top,below){
      let up=0;
      lab.physics.world.contactPair(below,top.collider,(m,flip)=>{
        const n=m.normal().y*(flip?-1:1);
        if(n>.85)for(let i=0;i<m.numContacts();i++)up+=n*m.contactImpulse(i);
      });
      return up>.0001;
    }
    let checked=0,edge=0;
    for(const offset of [.018,.0263,.0269,.0281,.0287,.029]){
      lab.reset();advance(lab,33);
      const lo=lab.items.Chalk0,hi=lab.items.Chalk1;
      lab.grab('Chalk0');
      const p=lo.body.translation();
      move(lab,p.x,.827,p.z,20);
      move(lab,.68-offset,.827,-.2,38);
      lab.release();advance(lab,105);
      lab.grab('Chalk1');
      move(lab,.68,.63,-.2,32);
      let previous=.63;
      for(const y of [.24434,.21721,.20558,.1862,.17457,.16682,.14744]){
        for(let k=1;k<=5;k++)move(lab,.68,previous+(y-previous)*k/5,-.2,1);
        previous=y;advance(lab,18);
        for(let frame=0;frame<(y===.14744?104:22);frame++){
          lab.step();
          const point=hi.body.translation(),bottom=lo.body.translation();
          if(y>.183||point.y<=bottom.y+.06||point.y<=y+.015)continue;
          if(!supporting(hi,lo.collider)||!supporting(lo,lab.vessels[1].floor))continue;
          checked++;
          if(lab.state.edge)edge++;
          assert.ok(lab.state.masses[1]>154 && lab.state.handForce[1]>0);
        }
      }
    }
    assert.ok(checked>250 && edge>0);
  },{directGrip:true}));

test('a loaded contact near the slipping edge survives the solver separation correction',()=>
  experiment('carbonate',lab=>{
    // Projected coordinates from a PC drag. Move the lower piece from
    // the opposite corner, let it settle, then push the upper one down.
    let frame=6;
    function until(next){advance(lab,next-frame);frame=next;}
    const sweep=points=>points.forEach(([x,z])=>{
      move(lab,x,.63,z,1);frame++;
    });
    until(40);lab.grab('Chalk0');until(47);
    sweep([
      [-0.469816668,0.375844195],
      [-0.254162168,0.267841307],
      [-0.031692270,0.156425243],
      [0.197920937,0.041431634],
      [0.435027665,-0.077314164],
      [0.680000052,-0.199999861]
    ]);
    until(73);lab.release();
    until(121);lab.grab('Chalk1');until(127);
    sweep([
      [0.680878382,0.377374487],
      [0.680715527,0.270373886],
      [0.680546600,0.159373363],
      [0.680371590,0.044144829],
      [0.680189411,-0.075557402],
      [0.680000033,-0.200000127]
    ]);
    let from=.63;
    const x=.680000033,z=-.200000127;
    for(const [end,y] of [[170,.242403101],[226,.215271318],[281,.203643411],
        [338,.184263566],[397,.172635659],[454,.164883721],[511,.145503876]]){
      until(end-4);
      for(let j=1;j<=5;j++){
        move(lab,x,from+(y-from)*j/5,z,1);
        frame++;
      }
      from=y;
    }
    let loaded=0;
    const {Chalk0:lo,Chalk1:hi}=lab.items;
    for(let j=0;j<85;j++){
      lab.step();
      const gap=hi.collider.contactCollider(lo.collider,.005)?.distance;
      if(!gap || gap<.00095 || hi.body.translation().y<.205)continue;
      let up=0;
      lab.physics.world.contactPair(lo.collider,hi.collider,(m,flip)=>{
        for(let k=0;k<m.numContacts();k++)up+=m.contactImpulse(k)*(flip?-1:1)*m.normal().y;
      });
      if(up>.001){
        loaded++;
        assert.ok(lab.state.masses[1]>160 && lab.state.handForce[1]>.06);
      }
    }
    assert.ok(loaded>0,'test motion must reach a post-contact separation');
  },{directGrip:true}));
