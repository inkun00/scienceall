import test from 'node:test';
import assert from 'node:assert/strict';
import { createElectricityApparatus } from '../app/labs/g6Electricity3dRuntime.js';
import { STEP } from '../app/labs/labPhysicsBench3d.js';

async function apparatus(t,quest,options) {
  const lab=await createElectricityApparatus(quest,options);
  t.after(()=>lab.dispose());
  return lab;
}
function advance(lab,steps=90) {
  for (let i=0;i<steps;i++) lab.step();
}
function position(lab,id) {
  return lab.items[id].body.translation();
}
function place(lab,id,x,z) {
  const origin=position(lab,id);
  lab.grab(id);
  lab.move({x:origin.x,y:.65,z:origin.z});
  advance(lab,35);
  lab.move({x,y:.65,z});
  advance(lab,50);
  lab.release();
  advance(lab);
}
function near(actual,expected,tolerance=.001) {
  assert.ok(Math.abs(actual-expected)<tolerance,`expected ${actual} within ${tolerance} of ${expected}`);
}
function verifyDynamic(lab) {
  for (const [id,{body}] of Object.entries(lab.items)) {
    assert.ok(body.isDynamic(),id);
    assert.ok(body.isCcdEnabled(),id);
  }
}

test('the two bulb nodes, a direct clip short, and battery heating and cooling',async t=>{
  const lab=await apparatus(t,'closed-loop');
  verifyDynamic(lab);
  place(lab,'Red',.32,-.32); // only the handle overlaps the pad
  assert.equal(lab.state.saved.entries[0],'');
  place(lab,'Red',.2427,-.09163);
  assert.match(lab.state.message,/한 끝/);
  place(lab,'Black',.40,-.15);
  assert.equal(lab.state.voltage,0);
  assert.ok(lab.state.shorted);
  assert.equal(lab.state.saved.entries[0],'한 끝만 연결 · 전구 꺼짐');
  place(lab,'Black',.98,-.15);
  near(lab.state.current,1.5/18);
  assert.equal(lab.state.voltage,1.5);
  assert.equal(lab.state.saved.entries[1],'서로 다른 단자 · 83.3 mA · 전구 켜짐');
  assert.ok(lab.state.saved.ready);
  place(lab,'Red',-.30,.35);
  // Stack the clip housings with jaws farther apart than the proximity threshold.
  place(lab,'Black',-.30,.54);
  assert.ok(lab.physics.hasContact(lab.items.Red.collider,lab.items.Black.collider));
  assert.equal(lab.state.shorted,false);
  // An air gap cannot carry current.
  place(lab,'Black',-.194,.35);
  assert.equal(lab.state.shorted,false);
  lab.reset();
  lab.grab('Black');lab.move({x:-.38,y:.10,z:.60});
  advance(lab,180);lab.release();advance(lab);
  assert.ok(lab.state.shorted,'metal touching metal');
  place(lab,'Black',.4,-.15);
  place(lab,'Red',.24,-.15);
  assert.ok(lab.state.shorted);
  advance(lab,600);
  assert.equal(lab.state.current,3);
  assert.equal(lab.state.lampPower,0);
  assert.match(lab.state.message,/단락\(합선\) 경고/);
  const hot=lab.state.temperature;
  assert.ok(hot>65 && hot<=75);
  place(lab,'Black',.5,.8);
  assert.equal(lab.state.shorted,false);
  assert.equal(lab.state.current,0);
  assert.ok(lab.state.temperature<hot);
  near(position(lab,'Black').z,.8,.01);
});

test('both brass posts must touch a sample, parked samples remain where released',async t=>{
  const lab=await apparatus(t,'conductor');
  verifyDynamic(lab);
  place(lab,'Copper',-.31,0);
  assert.ok(lab.physics.hasContact(lab.items.Copper.collider,lab.posts[0]));
  assert.equal(lab.state.current,0);
  assert.match(lab.state.message,/한쪽 접점/);
  for (const [id,amps] of [['Copper',1.5/19],['Graphite',1.5/35],['Plastic',0]]) {
    place(lab,id,0,0);
    assert.ok(lab.posts.every(post=>lab.physics.hasContact(lab.items[id].collider,post)));
    near(lab.state.current,amps);
    near(lab.state.lampPower,18*amps**2);
    place(lab,id,id==='Copper'?-.8:id==='Graphite'?0:.8,.84);
    assert.equal(lab.state.current,0);
  }
  assert.ok(lab.state.saved.ready);
  near(position(lab,'Copper').x,-.8,.01);
  near(position(lab,'Copper').z,.84,.01);
  near(position(lab,'Graphite').z,.84,.01);
});

test('series lamp power quadruples and reversing a connected cell cancels its voltage',async t=>{
  const lab=await apparatus(t,'series');
  verifyDynamic(lab);
  place(lab,'Bridge',0,0);
  assert.equal(lab.state.voltage,1.5);
  near(lab.state.current,1.5/18);
  near(lab.state.lampPower,.125);
  place(lab,'Bridge',-.8,.78);
  place(lab,'Cell',0,0);
  assert.equal(lab.state.voltage,3);
  near(lab.state.current,3/18);
  near(lab.state.lampPower,.5);
  lab.flipCell();
  advance(lab);
  near(Math.abs(lab.items.Cell.body.rotation().y),1);
  assert.ok(lab.posts.every(post=>lab.physics.hasContact(lab.items.Cell.collider,post)));
  assert.equal(lab.state.voltage,0);
  assert.equal(lab.state.current,0);
  assert.equal(lab.state.lampPower,0);
  assert.match(lab.state.message,/극이 반대로 연결됨/);
  lab.grab('Cell');lab.flipCell();lab.release();
  advance(lab);
  assert.equal(lab.state.voltage,3);
  assert.ok(lab.state.saved.ready);
});

test('coil turns change physical pickup, polarity reverses the compass, power loss releases iron',async t=>{
  const lab=await apparatus(t,'electromagnet');
  advance(lab);
  const ids=Object.keys(lab.items);
  const touchingCore=id=>lab.physics.hasContact(lab.items[id].collider,lab.core);
  const onTray=id=>lab.physics.hasContact(lab.items[id].collider,lab.physics.floor);
  assert.ok(ids.every(onTray));
  lab.togglePower();
  advance(lab,480);
  const first=ids.filter(touchingCore);
  assert.ok(first.length>=1 && first.length<=2,'30 turns: '+first);
  assert.ok(onTray('Iron2'));
  const angle30=lab.state.compassAngle;
  lab.toggleTurns();
  advance(lab,600);
  assert.ok(lab.state.attached.length===3 && ids.every(id=>!onTray(id)),'60 turns: '+lab.state.attached);
  verifyDynamic(lab);
  assert.equal(lab.state.saved.entries[1],'','turn change during pickup cannot count as matched trial');
  lab.restoreIron();
  lab.togglePower();
  advance(lab,600);
  assert.ok(lab.state.saved.entries[1]);
  const angle60=lab.state.compassAngle;
  assert.ok(angle60>angle30 && angle30>0);
  lab.flipPolarity();
  advance(lab,180);
  near(Math.cos(lab.state.compassAngle-angle60),-1);
  const before=position(lab,'Iron1').y;
  lab.togglePower();
  advance(lab,5);
  assert.ok(position(lab,'Iron1').y<before);
  advance(lab,240);
  assert.ok(ids.every(onTray));
  assert.equal(lab.state.attached.length,0);
  near(Math.cos(lab.state.compassAngle),1);
  assert.ok(lab.state.saved.ready);
});

test('compare the largest simultaneous pickup over equal intervals, even if iron bounces',async t=>{
  const lab=await apparatus(t,'electromagnet');
  for (const delay of [38,40,60]) for (const turns of [30,60]) {
    lab.reset();
    lab.grab('Iron2');lab.move({x:.7,y:.37,z:.48});advance(lab,40);lab.release();
    lab.togglePower();advance(lab,delay);lab.restoreIron();
    if(turns===60) lab.toggleTurns();
    advance(lab,delay);lab.togglePower();
    const slot=turns===30?0:1;
    let maximum=0;
    for(let i=0;i<120;i++){
      assert.equal(lab.state.saved.entries[slot],'');
      lab.step();
      maximum=Math.max(maximum,lab.state.attached.length);
    }
    assert.equal(lab.state.saved.entries[slot],'처음 위치 · 2초 동안 최대 '+maximum+'개 붙음');
  }
});

test('meter contact integrates Wh and both hand and toolbar operate the physical TV plug',async t=>{
  const lab=await apparatus(t,'efficient');
  verifyDynamic(lab);
  place(lab,'Meter',-.86,-.14);
  assert.equal(lab.state.slot,-1,'the case alone cannot measure');
  for (const [i,watts] of [9,60,4].entries()) {
    place(lab,'Meter',[-.86,0,.86][i],.07);
    assert.equal(lab.state.slot,i);
    assert.equal(lab.state.watts,watts);
    const previous=lab.state.energyWh;
    advance(lab,120);
    near(lab.state.energyWh-previous,watts*120*STEP/3600,1e-8);
  }
  place(lab,'Plug',.81,.59);
  assert.equal(lab.state.plugged,false);
  lab.togglePlug();advance(lab,180);
  assert.ok(lab.state.plugged);assert.equal(lab.state.watts,4);
  place(lab,'Plug',1.37,-.32);
  assert.equal(lab.state.plugged,false);
  assert.equal(lab.state.watts,0);
  assert.ok(lab.state.saved.ready);
  const idleEnergy=lab.state.energyWh;
  advance(lab);
  assert.equal(lab.state.energyWh,idleEnergy);
  place(lab,'Plug',1.27,-.32);
  assert.equal(lab.state.plugged,false);
  place(lab,'Plug',1.22,-.32);
  assert.equal(lab.state.plugged,true);
  lab.togglePlug();
  advance(lab);
  assert.ok(position(lab,'Plug').x>1.28);
  assert.equal(lab.state.watts,0);
  lab.togglePlug();
  advance(lab);
  assert.ok(position(lab,'Plug').x<=1.26);
  assert.equal(lab.state.watts,4);
  place(lab,'Meter',.65,.7);
  assert.equal(lab.state.slot,-1);
  near(position(lab,'Meter').x,.65,.01);
});

test('observations persist independently of live physics and explicit reset releases a held part',async t=>{
  const changes=[];
  const lab=await apparatus(t,'series',{initialValue:{entries:['기록','']},onChange:value=>changes.push(value)});
  lab.grab('Cell');
  const start=position(lab,'Cell');
  lab.move({x:-.9,y:.8,z:.2});
  near(position(lab,'Cell').x,start.x);
  lab.step(STEP/2);
  near(position(lab,'Cell').x,start.x);
  lab.step(STEP/2);
  assert.ok(position(lab,'Cell').x<start.x && position(lab,'Cell').x>-.9);
  lab.flipCell();
  lab.reset();
  advance(lab);
  assert.deepEqual(changes[0].previous,['기록','']);
  assert.deepEqual(changes.map(change=>change.entries),[['',''],['','']]);
  assert.ok(!changes[1].previous);
  assert.equal(lab.state.held,null);
  assert.equal(lab.state.polarity,1);
  assert.ok(lab.physics.hasContact(lab.items.Cell.collider,lab.physics.floor));
});

test('dragging or cancelling on the contacts cannot earn evidence',async t=>{
  const lab=await apparatus(t,'conductor');
  lab.grab('Copper');
  lab.move({x:0,y:.45,z:0});advance(lab);
  lab.move({x:0,y:.14,z:0});advance(lab);
  assert.equal(lab.state.saved.entries[0],'');
  lab.release(true);advance(lab);
  near(position(lab,'Copper').x,-.72,.01);
  assert.equal(lab.state.current,0);
  place(lab,'Copper',0,0);
  assert.match(lab.state.saved.entries[0],/78.9/);
});

test('parallel holder shares the bulb load only when the return lead closes it',async t=>{
  const lab=await apparatus(t,'series');
  place(lab,'Cell',-.85,.32);
  assert.match(lab.state.message,/병렬 연결 · 열린 회로/);
  near(lab.state.current,0);
  place(lab,'Bridge',0,0);
  near(lab.state.voltage,1.5);
  near(lab.state.current,1.5/18);
  near(lab.state.lampPower,.125);
  assert.match(lab.state.message,/전지당 41.7 mA/);
  assert.deepEqual(lab.state.saved.entries,['','']);
  lab.flipCell();advance(lab);
  assert.match(lab.state.message,/역극성 보호/);
  near(lab.state.current,1.5/18);
  place(lab,'Bridge',.85,.78);
  near(lab.state.current,0);
});

test('an elevated meter cannot collect a reading and reset clears accumulated energy',async t=>{
  const lab=await apparatus(t,'efficient');
  place(lab,'Meter',0,.07);
  assert.ok(lab.state.energyWh>0);
  lab.grab('Meter');lab.move({x:-.86,y:.75,z:.07});advance(lab);
  near(lab.state.watts,0);
  assert.equal(lab.state.saved.entries[0],'');
  lab.reset();advance(lab);
  near(lab.state.energyWh,0);
  assert.equal(lab.state.plugged,true);
  assert.deepEqual(lab.state.saved.entries,['','','','']);
});

test('joining, separating and paralleling released samples changes the contact network',async t=>{
  const lab=await apparatus(t,'conductor');
  place(lab,'Copper',-.23,0);
  // The guide accepts the approach height used by the canvas drag.
  lab.grab('Graphite');lab.move({x:.23,y:.37,z:0});
  advance(lab,60);lab.release();advance(lab);
  near(lab.state.current,1.5/(18+1+17),.0001);
  assert.deepEqual(lab.state.saved.entries,['','','']);
  place(lab,'Graphite',0,.84);
  near(lab.state.current,0);
  place(lab,'Copper',0,-.09);
  place(lab,'Graphite',0,.09);
  near(lab.state.current,1.5/(18+17/18),.0001);
  assert.equal(lab.state.saved.entries[1],'','mixed sample cannot earn a graphite comparison');
});
