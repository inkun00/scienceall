import {test} from 'node:test';
import assert from 'node:assert/strict';
import {gasLesson, gasState, gasReady, gasSample, gasObservation, gasLog,
  gasSources, gasMassRate, gasPPM, gasSettled, gasAction, stepGas} from '../app/physics/g4Gas.js';

const start = () => ({entries:{}, ...gasState()});
const drive = (s,cars=4) => gasAction(s,{cars});
const sum = obj => Object.values(obj).reduce((a,b)=>a+b,0);
const close = (a,b) => assert.ok(Math.abs(a-b)<1e-9, a+' vs '+b);

test('the source changes immediately, while air mixes across sites and with outside air',()=>{
  const s=start(), busy=drive(s);
  assert.equal(stepGas(s,1),s);
  assert.deepEqual(s.gas.air,busy.gas.air);
  assert.equal(sum(gasSources(busy.gas.cars))-sum(gasSources(s.gas.cars)),6);
  const mid=stepGas(busy,1.4), end=stepGas(mid,30);
  assert.equal(gasSettled(mid.gas),false);
  assert.equal(gasSettled(end.gas),true);
  // Internal mixing conserves CO₂. Only ventilation and the changed
  // emissions contribute to the change in the sum across equal volumes.
  close(sum(mid.gas.air)-sum(s.gas.air),6*(1-Math.exp(-1)));
  for(const id of Object.keys(s.gas.air)){
    assert.ok(s.gas.air[id]<mid.gas.air[id] && mid.gas.air[id]<end.gas.air[id]);
  }
  assert.ok(end.gas.air.Forest>10 && gasSources(4).Forest<0);
  assert.equal(stepGas(end,1),end);
  assert.deepEqual(stepGas(drive(end,1),30).gas.air,s.gas.air);
  assert.deepEqual(end.measured,{});
});

test('substeps and resuming a saved transition preserve the readings',()=>{
  const busy=drive(start());
  let state=busy;
  for(let i=0;i<240;i++) state=stepGas(state,1/120);
  const saved=gasState(JSON.parse(JSON.stringify(state)));
  assert.deepEqual(saved.gas,state.gas);
  for(const id of Object.keys(state.gas.air)) close(stepGas(saved,1).gas.air[id],stepGas(busy,3).gas.air[id]);
  for(const invalid of [NaN,Infinity,-1,0]) assert.equal(stepGas(busy,invalid),busy);
  assert.equal(drive(busy,0),busy);
  assert.equal(gasSample(busy,'missing'),busy);
});

test('pair requires both stable roadside readings, and completion requires all three cards',()=>{
  let s=start();
  for(const [id,,zone] of gasLesson.rows){
    s=gasSample(s,id);
    s.entries[id]=zone;
  }
  s=gasSample(stepGas(drive(s),1.2),'Car');
  assert.equal(gasReady(s),false);
  assert.match(gasLog(s,'Car'),/변화 중/);
  assert.equal(s.gas.pair[4],undefined);
  s=gasSample(stepGas(s,30),'Forest');
  assert.equal(gasReady(s),false);
  s=gasSample(s,'Car');
  assert.equal(gasReady(s),true);
  assert.equal(gasReady({...s,entries:{}}),false);
  close(gasPPM(s.gas.pair[1]),429);
  close(gasPPM(s.gas.pair[4]),447);
  assert.match(gasObservation(s),/11\.8칸.*15\.4칸/);
  const later=gasSample(stepGas(drive(s,1),2),'Car');
  assert.deepEqual(gasState(later).gas.pair,s.gas.pair);
  assert.deepEqual(gasState({measured:s.measured}).measured,{});
  const bad=gasState({gas:{...s.gas,pair:{1:true,4:-2},samples:{Car:{cars:1,value:NaN}}}});
  assert.deepEqual(bad.gas.pair,{});
  assert.deepEqual(bad.measured,{});
});

test('all eight traffic patterns preserve identity, exchange, ppm and endpoint requirements',()=>{
  for(let mask=0;mask<8;mask++){
    let s=start();
    for(const car of [1,2,4])if(mask & car)s=gasAction(s,{car});
    assert.equal(s.gas.mask,mask);
    const n=1+mask.toString(2).split('1').length-1;
    assert.equal(s.gas.cars,n);
    const steady=stepGas(s,60);
    close(gasPPM(steady.gas.air.Car),429+(n-1)*6);
    assert.deepEqual(gasState(steady).gas,steady.gas);
    assert.equal(gasReady(gasSample(steady,'Car')),false);
  }
  assert.ok(Math.abs(gasMassRate(2)-91.46)<.02);
});
