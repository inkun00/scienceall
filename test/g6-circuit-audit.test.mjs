import test from 'node:test';
import assert from 'node:assert/strict';
import {createElectricityApparatus} from '../app/labs/g6Electricity3dRuntime.js';
import {sampleNetwork} from '../app/physics/g6Term2BUnit3d.js';
import {circuit,samples,cells,magnet,meter,questions,circuitRevision,circuitLabels,
  evidenceText,circuitRecord,lamps,seriesLamp,referenceLayout,matching} from '../app/physics/electricalReadings.js';

const advance=(lab,n=90)=>{for(let i=0;i<n;i++)lab.step();};
const point=(lab,id)=>lab.items[id].body.translation();
const near=(a,b,tol=1e-7)=>assert.ok(Math.abs(a-b)<tol,a+' ~ '+b);
const pose=(lab,id,x,z,y=.194)=>{
  const body=lab.items[id].body;
  body.setTranslation({x,y,z},true);
  body.setLinvel({x:0,y:0,z:0},true);advance(lab);
};
async function bench(t,q,initialValue){
  const data=[];
  const lab=await createElectricityApparatus(q,{initialValue,directGrip:true,onChange:x=>data.push(x)});
  t.after(lab.dispose);advance(lab);
  return {lab,latest:()=>data.at(-1)};
}

test('legacy notes are readable but no display string is numerical evidence',()=>{
  for(const q of questions){
    const entries=circuitLabels[q].map(()=> '완료');
    for(const value of [{entries,ready:true},{revision:circuitRevision,ready:true,entries,notes:entries}]){
      const rec=circuitRecord(q,value);
      assert.ok(!rec.ready&&rec.entries.every(x=>x===''));
      if(!value.revision)assert.deepEqual(rec.previous,entries);
    }
  }
  const i=1,q=circuit;
  const row={q,i,red:1,black:0,load:18,amps:1.5/36,short:false,seconds:.2};
  assert.match(evidenceText(q,i,row),/41.7/);
  for(const patch of [{load:0},{load:37},{amps:NaN},{red:0},{black:1},{short:true},{seconds:.199},{q:cells},{i:0}])
    assert.equal(evidenceText(q,i,{...row,...patch}),'');
  const r={q:magnet,i:0,turns:30,drive:72,layout:referenceLayout,sign:1,seconds:2,count:1};
  assert.ok(evidenceText(magnet,0,r));
  for(const patch of [{drive:0},{sign:0},{layout:Array(3)},{layout:[[0,0],[0,.01],[0,.1]]},{count:4},{seconds:1.9}])
    assert.equal(evidenceText(magnet,0,{...r,...patch}),'');
  assert.ok(!matching(magnet,r,{...r,drive:73}));
});

test('rheostat voltage drops, series power ratio and contact matrix at every dial tick',()=>{
  for(let load=0;load<=36;load++){
    const one=seriesLamp(1.5,load),two=seriesLamp(3,load);
    near(one.current*load+18*one.current,1.5);
    near(two.current,2*one.current);near(two.power,4*one.power);
    const T=[true,true],F=[false,false];
    near(sampleNetwork(T,F,false,load),1.5/(19+load));
    near(sampleNetwork(F,T,true,load),1.5/(35+load));
    near(sampleNetwork(T,T,false,load),1.5/(18+load+17/18));
    near(sampleNetwork([true,false],[false,true],true,load),1.5/(36+load));
    near(sampleNetwork([true,false],[false,true],false,load),0);
  }
});

test('direct grip follows on the event, cancellation restores all bodies, polarity and observations',async t=>{
  for(const q of questions){
    const {lab}=await bench(t,q);
    const ids=Object.keys(lab.items),id=ids.at(-1),before=ids.map(n=>point(lab,n));
    lab.grab(id);lab.move({x:.967,y:.77,z:.782});
    near(point(lab,id).x,.967,.008);near(point(lab,id).y,.77,.008);
    if(q===cells)lab.flipCell();
    lab.items[ids[0]].body.setTranslation({x:-1,y:.2,z:.8},true);
    lab.release(true);
    assert.equal(lab.state.polarity,1);assert.ok(!lab.state.saved.ready);
    ids.forEach((n,k)=>{for(const a of ['x','y','z'])near(point(lab,n)[a],before[k][a]);});
    assert.equal(lab.state.held,null);
  }
});

test('load preview and cancellation cannot replace a reading or produce a false matched comparison',async t=>{
  const {lab,latest}=await bench(t,cells);
  pose(lab,'Cell',0,0);
  near(lab.state.lampPower,.5);
  assert.ok(lab.state.saved.entries[1]);
  lab.beginAdjust();lab.configure('load',18);advance(lab);
  near(lab.state.lampPower,.125);assert.equal(lab.state.saved.notes[1].load,0);
  lab.endAdjust(true);advance(lab);near(lab.state.lampPower,.5);
  lab.grab('Cell');lab.move({x:.85,y:.451,z:.634});lab.release();advance(lab);
  lab.configure('load',18);pose(lab,'Bridge',0,0);
  assert.ok(lab.state.saved.mixed&&!lab.state.saved.ready);
  lab.configure('load',0);advance(lab);
  assert.ok(lab.state.saved.ready);
  lab.clear();advance(lab);
  const restored=(await bench(t,cells,latest())).lab;
  near(point(restored,'Cell').x,.85,.01);
  near(restored.state.current,1.5/18);
  assert.deepEqual(restored.state.saved.entries,['','']);
  restored.observe();advance(restored);
  assert.ok(restored.state.saved.entries[0]);assert.ok(!restored.state.saved.entries[1]);
});

test('measuring feet need two poles, Wh follows elapsed contact and equal-lumen records compare',async t=>{
  const {lab,latest}=await bench(t,meter);
  pose(lab,'Meter',-.79,.12,.122);
  assert.equal(lab.state.slot,-1);assert.equal(lab.state.energyWh,0);
  for(const [i,lamp] of lamps.entries()){
    lab.configure('index',i);pose(lab,'Meter',-.86,.11,.121);
    assert.equal(lab.state.watts,lamp.led);
    const e=lab.state.energyWh;advance(lab,60);near(lab.state.energyWh-e,lamp.led/3600);
    lab.configure('hours',23);near(lab.state.energyWh-e,lamp.led/3600);
    lab.grab('Meter');lab.move({x:0,y:.42,z:.13});lab.release();advance(lab);
    assert.equal(lab.state.watts,lamp.incandescent);assert.ok(!lab.state.saved.mixed);
    lab.configure('index',(i+1)%4);advance(lab);
    assert.ok(lab.state.saved.mixed);
  }
  lab.persist();
  const re=(await bench(t,meter,latest())).lab;
  assert.ok(re.state.energyWh>=lab.state.energyWh);
  assert.equal(re.state.hours,23);assert.equal(re.state.slot,1);
  re.reset();near(re.state.energyWh,0);
});

test('a dial held still across a peak or a fall delays committing evidence until release',async t=>{
  for(const mode of ['hold','same','changed','cancel','after']){
    const {lab}=await bench(t,magnet);
    lab.togglePower();advance(lab,66);lab.beginAdjust();
    if(mode==='same')lab.configure('drive',100);
    if(mode==='changed')lab.configure('drive',30);
    advance(lab,132);
    if(mode==='after')lab.configure('drive',30);
    assert.equal(lab.state.saved.notes[0],null);
    lab.endAdjust(mode==='cancel');advance(lab,100);
    if(mode==='changed'){assert.equal(lab.state.saved.notes[0],null);continue;}
    assert.equal(lab.state.saved.notes[0].drive,100);
    if(mode==='after')continue;
    lab.togglePower();lab.beginAdjust();advance(lab,125);
    assert.equal(lab.state.saved.notes[2],null);
    lab.endAdjust(mode==='cancel');advance(lab,100);
    assert.ok(lab.state.saved.entries[2]);
    assert.equal(lab.state.pending.length,0);
  }
});

test('reversible custom iron positions, two-second peak and power cut need physical evidence',async t=>{
  const {lab}=await bench(t,magnet);
  pose(lab,'Iron2',.62,.19,.081);
  lab.setDrive(.975);lab.toggleTurns();lab.togglePower();advance(lab,119);
  assert.equal(lab.state.saved.notes[1],null);
  lab.step();
  const row=lab.state.saved.notes[1];
  assert.equal(row.drive,98);assert.ok(row.count>=1);
  lab.togglePower();advance(lab,100);
  assert.ok(lab.state.saved.entries[2]);
  lab.restoreIron();lab.toggleTurns();advance(lab);lab.togglePower();advance(lab,130);
  assert.ok(lab.state.saved.mixed&&!lab.state.saved.ready);
  lab.restoreIron(row);advance(lab);
  near(point(lab,'Iron2').x,.62,.01);
  lab.togglePower();advance(lab,130);
  assert.ok(lab.state.saved.ready);
  lab.clear();
  lab.grab('Iron0');lab.togglePower();lab.togglePower();advance(lab,135);
  assert.ok(lab.state.saved.entries.every(x=>!x));
  lab.release(true);assert.ok(!lab.state.saved.ready);
});
