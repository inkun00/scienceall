
import test from 'node:test';
import assert from 'node:assert/strict';
import {dragHeat} from '../app/labs/g6HeatingAngle3dRuntime.js';
import {sensor} from '../app/labs/g6SeasonKit.js';
import {radiantTrial, createHeatingBench, heatingBeam, heatingObservationEntries, heatPlateStep, HEATING_AMBIENT, record} from '../app/physics/g6Term2AUnit3d.js';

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
  const reference={plate:0,angle:30,start:20,elapsed:3,end:heatPlateStep(20,heatingBeam(30).irradiance,3)};
  const pair={...reference,plate:1,angle:75,end:heatPlateStep(20,heatingBeam(75).irradiance,3)};
  assert.ok(record('heating-angle',{heat:{reference,matched:pair}}).ready);
  for(const matched of [{...pair,end:pair.end+.25},{...pair,plate:0},{...pair,start:20.10},{...pair,start:22},{...pair,elapsed:2.9},{...pair,angle:31}]){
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
  const reference={plate:0,angle:90,start:20.049,elapsed:3,end:heatPlateStep(20.049,1000,3)};
  const matched={plate:1,angle:85,start:20,elapsed:3,end:heatPlateStep(20,heatingBeam(85).irradiance,3)};
  assert.ok(record('heating-angle',{heat:{reference,matched}}).ready);
});

test('back pointer rotates the lamp without extending the arm and supports cancellation on either plate',()=>{
  const trial=radiantTrial();
  for(const i of [1,0]){
    trial.operate('plate',i);
    for(const distance of [.74,1,1.02,1.4]){
      trial.operate('distance',distance);
      const before=trial.state.arm;
      trial.begin('Needle');
      for(const degrees of [7,15,15.5,35,75,90,111]){
        const radians=degrees*Math.PI/180,{x,y}=sensor(i);
        dragHeat(trial,{i,id:'Needle',arm:before},
          x+(i?-1:1)*.39*Math.cos(radians),y+.39*Math.sin(radians));
        near(trial.state.arm.distance,distance);
        near(trial.state.arm.angle,degrees);
        assert.equal(trial.state.arm.aligned,distance>=1&&degrees>=15&&degrees<=90);
      }
      trial.finish(true);
      assert.deepEqual(trial.state.arm,before);
    }
  }
});

test('an extra distance input is isolated from the protractor, but the lamp and sleeve can still extend',()=>{
  const lab=radiantTrial();
  for(const plate of [0,1]){
    lab.operate('plate',plate);
    for(const base of [.75,1,1.02,1.37,1.5]){
      lab.operate('distance',base);
      lab.operate('angle',49);
      for(const id of ['Needle','Lamp','Extend']){
        assert.ok(lab.begin(id));
        lab.aim(49,base+.05);
        const expected=id==='Needle'?base:Math.min(base+.05,1.56);
        near(lab.state.arm.distance,expected);
        if(id==='Needle'){
          lab.preview('distance',1.12);
          lab.aim(55,1.12,true);
          near(lab.state.arm.angle,55);
          near(lab.state.arm.distance,base);
        }
        lab.finish(true);
        near(lab.state.arm.distance,base);
        near(lab.state.arm.angle,49);
      }
    }
  }
});

test('turning the dial also preserves unrounded distances loaded from a notebook',()=>{
  const lab=radiantTrial({heat:{distance:1.375}});
  lab.begin('Needle');
  lab.aim(41,1.385,true);
  lab.finish(false);
  near(lab.state.arm.distance,1.375);
  near(lab.state.arm.angle,41);
});

test('a secondary gesture on a stationary pointer does not invalidate a controlled heating pair',()=>{
  const lab=radiantTrial();
  lab.operate('distance',1.37);
  for(const plate of [1,0]){
    lab.operate('plate',plate);
    lab.operate('angle',plate?75:25);
    lab.operate('power');
    lab.advance(.8);
    lab.begin('Needle');
    lab.aim(lab.state.arm.angle,1.49);
    lab.advance(1.2);
    lab.finish(false);
    lab.advance(1);
    lab.operate('power');
    near(lab.state.arm.distance,1.37);
  }
  assert.ok(record('heating-angle',{heat:lab.state}).ready);
  near(lab.state.reference.elapsed,3);
  near(lab.state.matched.elapsed,3);
});

test('restore the exact first distance, including references close to either stop, from either plate',()=>{
  for(const d of [1,1.001,1.02,1.2345,1.374,1.375,1.4])for(const first of [0,1]){
    const lab=radiantTrial({heat:{distance:d,selected:first}});
    lab.operate('power');lab.advance(3);lab.operate('power');
    near(lab.state.reference.distance,d);
    lab.operate('plate',1-first);
    lab.operate('distance',1.12);
    lab.operate('match');
    near(lab.state.arm.distance,d);
    lab.operate('angle',75);
    near(lab.state.arm.distance,d);
    lab.begin('angle');lab.preview('angle',65);lab.finish(false);
    near(lab.state.arm.distance,d);
    lab.begin('Extend');lab.aim(65,d+.015,true);lab.finish(false);
    near(lab.state.arm.distance,d);
    lab.operate('power');lab.advance(4);lab.operate('power');
    const {ready,entries}=record('heating-angle',{heat:lab.state});
    assert.ok(ready);
    if(d===1.374||d===1.375)assert.ok(entries.every(x=>x.includes(String(d)+'배')));
    const copy=radiantTrial({heat:lab.state});
    near(copy.state.arm.distance,d);
    assert.ok(record('heating-angle',{heat:copy.state}).ready);
  }
});

test('restoring an off-scale aim does not change a calibrated distance or the matching trial',()=>{
  for(const distance of [1,1.001,1.02,1.2345,1.374,1.375,1.4])for(const plate of [0,1]){
    let saved;
    const lab=radiantTrial({heat:{distance,selected:plate}},s=>{saved=s;});
    lab.operate('power');lab.advance(2.2);lab.operate('power');
    lab.operate('plate',1-plate);
    lab.operate('distance',1.12);lab.operate('match');
    for(const angle of [7,12,14.9,15,90,90.1,95,111]){
      lab.operate('angle',angle);
      const restored=radiantTrial(JSON.parse(JSON.stringify(saved)));
      assert.deepEqual(restored.state.arm,{angle,distance,aligned:angle>=15&&angle<=90});
      assert.ok(!restored.state.power);
      restored.operate('angle',75);
      restored.operate('power');restored.advance(3.2);restored.operate('power');
      assert.ok(record('heating-angle',{heat:restored.state}).ready);
    }
  }
});

test('restoring a span or angle just outside the limits keeps the arm there with no output',()=>{
  for(const [angle,distance] of [[75,.999],[75,1.401],[14.99,1.375],[90.01,1.374],[7,.6],[111,1.56]]){
    let saved;
    const lab=radiantTrial({heat:{arm:{angle,distance},aligned:false,power:true}},v=>{saved=v;});
    assert.deepEqual(lab.state.arm,{angle,distance,aligned:false});
    assert.ok(!lab.state.power);
    lab.operate('power');lab.advance(3);lab.operate('power');
    near(lab.state.reading.irradiance,0);
    assert.ok(!lab.state.reference);
    const second=radiantTrial(saved);
    assert.deepEqual(second.state.arm,lab.state.arm);
    if(angle<15||angle>90){
      second.operate('distance',1.25);
      near(second.state.arm.angle,angle);
      assert.ok(!second.state.aligned);
    }
  }
});
test('the sleeve slides along the beam without applying angular detents',()=>{
  for(const angle of [7,12,14.9,15,18,85,90,93,111])for(const selected of [0,1]){
    const lab=radiantTrial({heat:{selected}});
    lab.operate('angle',angle);
    for(const id of ['Extend','distance']){
      lab.begin(id);
      lab.aim(angle,1.31,true);
      lab.finish(false);
      near(lab.state.arm.angle,angle);
      near(lab.state.arm.distance,1.31);
      assert.ok(lab.state.arm.aligned===(angle>=15&&angle<=90));
    }
  }
});
