import test from 'node:test';
import assert from 'node:assert/strict';
import * as a from '../app/physics/g6Term2AUnit3d.js';
import * as b from '../app/physics/g6Term2BUnit3d.js';
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-7,`${x} != ${y}`);

test('declination follows pole projection even between stations and after reversal',()=>{
  for(const tilt of [-35,-23.5,0,13,23.5,35]) for(const x of [-1,-.5,0,.5,1]){
    const s=a.orbitReading(x,tilt), reverse=a.orbitReading(-x,tilt);
    near(s.altitude,52.5+Math.asin(x*Math.sin(tilt*Math.PI/180))*180/Math.PI);
    near(s.daylight+reverse.daylight,24);
    near(s.daylight,a.orbitReading(-x,-tilt).daylight);
  }
});
test('local patch flux and footprint conserve beam power, comparison holds distance fixed',()=>{
  const far=a.heatingBeam(30,true,1.4);
  near(far.irradiance,500/1.96);near(far.area*far.irradiance,1000);
  const lab=a.createHeatingBench();
  function run(plate,angle,d){
    lab.select(plate);lab.setAim(angle,true,d);lab.togglePower();lab.step(3);return lab.togglePower();
  }
  assert.equal(run(0,30,1.4),'reference');
  assert.equal(run(1,90,1),'distance');
  lab.step(100);
  assert.equal(run(1,90,1.4),'matched');
  assert.ok(a.record('heating-angle',{heat:lab.snapshot()}).ready);
});

test('small air gap crosses extinction once, then refills irrespective of step size',()=>{
  for(const gap of [0,.001,.1,.2,.25,1]){
    let fine=a.freshCandle();
    for(let i=0;i<1200;i++) fine=a.stepCandle(fine,gap,.01);
    const whole=a.stepCandle(a.freshCandle(),gap,12);
    near(whole.oxygen,fine.oxygen);
    assert.ok(whole.oxygen>=15 && whole.oxygen<=21);
    assert.equal(whole.lit,gap>=.2);
    assert.equal(a.stepCandle(whole,'open',10).lit,whole.lit);
  }
  near(a.stepCandle(a.freshCandle(),'sealed',5).oxygen,15);
});

import {createElectricityApparatus} from '../app/labs/g6Electricity3dRuntime.js';
const advance=(lab,n=180)=>{for(let i=0;i<n;i++)lab.step();};
test('side contact joins two half bridges, removing the joint opens the loop',async t=>{
  const lab=await createElectricityApparatus('conductor');t.after(()=>lab.dispose());
  const place=(id,x,z)=>lab.items[id].body.setTranslation({x,y:.194,z},true);
  place('Copper',-.23,0);place('Graphite',.23,0);advance(lab);
  near(lab.state.current,1.5/36);
  assert.deepEqual(lab.state.saved.entries,['','','']);
  place('Graphite',.25,0);advance(lab);near(lab.state.current,0);
  place('Copper',0,-.09);place('Graphite',0,.09);advance(lab);
  near(lab.state.current,1.5/(18+17/18));
});
test('weak coil current is a free trial and needle responds to field superposition',async t=>{
  const lab=await createElectricityApparatus('electromagnet');t.after(()=>lab.dispose());
  advance(lab);lab.setDrive(.05);lab.togglePower();advance(lab,400);
  assert.equal(lab.state.attached.length,0);
  assert.equal(lab.state.saved.entries[0],'');
  const weak=lab.state.compassAngle;
  lab.setDrive(1);advance(lab,400);
  assert.ok(lab.state.compassAngle>weak);
  lab.setDrive(0);advance(lab,400);
  assert.equal(lab.state.attached.length,0);
  near(Math.cos(lab.state.compassAngle),1);
});

test('mixed ground and variable rain partition every litre',()=>{
  for(const rain of [0,5,30,60])for(const garden of [0,.13,.5,1]){
    const s=b.rainfall('Garden',rain,garden);
    near(s.infiltrated+s.runoff,rain);
    near(s.runoff,rain*(.9-.7*garden));
  }
});

test('the cell holder must mate both bottom contacts, not its insulating edge',async t=>{
  const lab=await createElectricityApparatus('series');t.after(()=>lab.dispose());
  const cell=lab.items.Cell.body;
  cell.setTranslation({x:.095,y:.194,z:0},true);advance(lab);
  near(lab.state.voltage,0);
  cell.setTranslation({x:0,y:.194,z:0},true);advance(lab);
  near(lab.state.voltage,3);
});
test('contact thermometer retains its temperature between samples and stabilizes',()=>{
  const t=b.thermometerStep(28,2,.25);
  assert.ok(t>28&&t<44);
  near(b.thermometerStep(t,2,.75),b.thermometerStep(28,2,1));
  assert.ok(b.thermometerStep(t,0,.25)<t);
  assert.ok(b.thermometerStep(t,undefined,.25)<t);
});

test('drop guide seats the second sample beside the first, not hovering on its corner',async t=>{
  const lab=await createElectricityApparatus('conductor');t.after(()=>lab.dispose());
  lab.items.Copper.body.setTranslation({x:-.239,y:.194,z:-.04},true);advance(lab);
  lab.grab('Graphite');lab.move({x:.212,y:.37,z:-.04});advance(lab);
  lab.release();advance(lab);
  near(lab.state.current,1.5/36);
});

test('displayed volumes conserve rain even when both parts end in half a tenth',()=>{
  for(const litres of [14.875,15,30,60]) for(let i=0;i<=100;i++){
    const [total,soil,surface]=b.rainVolumes(litres,b.rainfall('Garden',litres,i/100),Number.isInteger(litres));
    near(+total,+soil + +surface);
    if(Number.isInteger(litres))near(+surface,litres*(.9-.7*i/100));
  }
});
test('post side with a 13 mm air gap cannot add a parallel branch',async t=>{
  const lab=await createElectricityApparatus('conductor');t.after(()=>lab.dispose());
  lab.items.Copper.body.setTranslation({x:0,y:.151,z:-.168},true);
  lab.items.Graphite.body.setTranslation({x:0,y:.194,z:0},true);
  advance(lab);near(lab.state.current,1.5/35);
});

test('the passive sample network is bounded and independent of lead direction',()=>{
  for(let mask=0;mask<32;mask++){
    const [left,right,l,r,joint]=[1,2,4,8,16].map(bit=>!!(mask&bit));
    const current=b.sampleNetwork([left,right],[l,r],joint);
    near(current,b.sampleNetwork([right,left],[r,l],joint));
    assert.ok(current>=0 && current<=1.5/18);
    if(!(left||l)||!(right||r))near(current,0);
  }
});
test('changing distance during exposure invalidates a trial, legacy distance is one',()=>{
  const h=a.createHeatingBench();
  h.togglePower();h.step(1);h.setAim(55,true,1.2);h.step(1);h.setAim(55,true,1);
  assert.equal(h.togglePower(),'unstable');
  const reference={plate:0,angle:30,start:20,elapsed:3,end:22.65};
  const matched={plate:1,angle:90,start:20,elapsed:3,end:25.3};
  const read=t=>a.record('heating-angle',{heat:{reference,matched:t}});
  assert.ok(read(matched).ready);
  assert.ok(read({...matched,distance:1}).ready);
  assert.ok(!read({...matched,distance:1.01}).ready);
});
