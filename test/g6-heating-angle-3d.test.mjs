
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHeatingBench, heatingBeam, heatingObservationEntries, heatPlateStep, HEATING_AMBIENT, record} from '../app/physics/g6Term2AUnit3d.js';

const near=(a,b,t=1e-9)=>assert.ok(Math.abs(a-b)<t, a+' vs '+b);
test('continuously varying incidence trades footprint for irradiance while conserving incoming beam power',()=>{
  const values=[15,30,45,60,75,90].map(angle=>heatingBeam(angle));
  for(let i=0;i<values.length;i++){
    const x=values[i];
    near(x.area*x.irradiance,1000);
    if(i>0){
      assert.ok(x.area<values[i-1].area);
      assert.ok(x.irradiance>values[i-1].irradiance);
    }
  }
  assert.equal(heatingBeam(60,false).irradiance,0);
  near(heatPlateStep(22,500,2),heatPlateStep(heatPlateStep(22,500,1),500,1));
});
test('lamp move and power do not jump temperatures; selected plate warms while the other cools',()=>{
  const h=createHeatingBench();
  h.step(50);assert.deepEqual(h.state.temperatures,[20,20]);
  h.togglePower();h.step(3);
  const [a,b]=h.state.temperatures;
  assert.ok(a>20);assert.equal(b,20);
  h.step(4);assert.ok(h.state.temperatures[0]>a); // no old 5 s cap
  const [before]=h.state.temperatures;
  h.setAim(60,false);
  near(h.state.temperatures[0],before);
  h.step(1);assert.ok(h.state.temperatures[0]<before);
  const changed=h.state.temperatures[0];
  h.select(1);near(h.state.temperatures[0],changed);
  h.step(3);assert.ok(h.state.temperatures[0]<changed&&h.state.temperatures[1]>20);
  assert.equal(h.togglePower(),'unstable');
  assert.deepEqual(heatingObservationEntries(h.snapshot()),['','']);
});
test('requires comparable different plates, angles and starts; exact matching time despite delayed switch off',()=>{
  const h=createHeatingBench(), snap=()=>h.snapshot();
  h.setAim(25,true);h.togglePower();h.step(3.35);
  assert.equal(h.togglePower(),'reference');
  const first=h.state.reference;
  near(first.elapsed,3.35);
  assert.equal(record('heating-angle',{heat:snap()}).ready,false);
  h.togglePower();h.step(4);assert.equal(h.togglePower(),'same-plate');
  h.select(1);h.setAim(26,true);h.togglePower();h.step(4);
  assert.equal(h.togglePower(),'angle');
  h.setAim(73,true);h.togglePower();h.step(4);assert.equal(h.togglePower(),'warm');
  h.step(120);
  h.togglePower();h.step(2.7);assert.equal(h.togglePower(),'need-time');
  h.step(120);
  h.togglePower();h.step(3.1);
  const secondTemp=h.state.temperatures[1];
  assert.equal(h.snapshot().sampleReady,false);
  h.step(.5);
  assert.equal(h.snapshot().sampleReady,true);
  assert.equal(record('heating-angle',{heat:snap()}).ready,false);
  h.step(3);
  assert.equal(h.togglePower(),'matched');
  const sample=h.state.matched;
  near(sample.elapsed,first.elapsed);
  const expected=heatPlateStep(secondTemp,heatingBeam(73).irradiance,.25);
  near(sample.end,expected);
  assert.ok(h.state.temperatures[1]>sample.end && sample.end>first.end);
  assert.ok(record('heating-angle',{heat:snap()}).ready);
  const restored=createHeatingBench(snap());
  assert.equal(restored.state.power,false);
  assert.ok(record('heating-angle',{heat:restored.snapshot()}).ready);
  const reset=createHeatingBench();
  assert.ok(!record('heating-angle',{heat:reset.snapshot()}).ready);
  assert.deepEqual(reset.state.temperatures,[HEATING_AMBIENT,HEATING_AMBIENT]);
  assert.equal(reset.state.reference,null);
  assert.equal(reset.state.power,false);
  assert.deepEqual(reset.state.illuminated,[0,0]);
});
test('a release restored before time advances does not invalidate a fair trial',()=>{
  const h=createHeatingBench();
  h.togglePower();h.step(1);
  h.setAim(60,false);h.setAim(55,true);
  h.step(1.4);assert.equal(h.togglePower(),'reference');
  const warmed=createHeatingBench({temperatures:[20.09,20]});
  warmed.togglePower();warmed.step(2.4);
  assert.equal(warmed.togglePower(),'warm');
});
test('legacy strings cannot mark the new experiment ready, and corrupted pairs do not pass',()=>{
  assert.equal(record('heating-angle',{entries:['left','right'],ready:true}).ready,false);
  const reference={plate:0,angle:30,start:20,elapsed:3,end:22};
  const pair={...reference,plate:1,angle:75,end:25};
  assert.ok(record('heating-angle',{heat:{reference,matched:pair}}).ready);
  for(const matched of [{...pair,plate:0},{...pair,start:20.10},{...pair,start:22},{...pair,elapsed:2.9},{...pair,angle:31}]){
    assert.equal(record('heating-angle',{heat:{reference,matched}}).ready,false);
  }
});

test('residual warmth cannot reverse the 85°/90° rise at the longest distance',()=>{
  const run=(h,angle,seconds)=>{
    h.setAim(angle,true,1.4);h.togglePower();h.step(seconds);
    return h.togglePower();
  };
  for(const warmFirst of [true,false]){
    const h=createHeatingBench();
    if(!warmFirst){assert.equal(run(h,85,2.332),'reference');h.select(1);}
    run(h,90,.25);h.step(19.3);
    assert.equal(run(h,90,2.332),'warm');
    assert.equal(h.state.matched,null);
    h.step(60);
    assert.equal(run(h,90,2.332),warmFirst?'reference':'matched');
    if(warmFirst){h.select(1);assert.equal(run(h,85,2.332),'matched');}
    const [a,b]=[h.state.reference,h.state.matched].sort((x,y)=>x.angle-y.angle);
    assert.ok(a.end-a.start<b.end-b.start);
  }
  const reference={plate:0,angle:90,start:20.049,elapsed:3,end:25};
  const matched={plate:1,angle:85,start:20,elapsed:3,end:25};
  assert.ok(record('heating-angle',{heat:{reference,matched}}).ready);
});
