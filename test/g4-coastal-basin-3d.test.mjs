import test from 'node:test';
import assert from 'node:assert/strict';
import { BASIN_AREA_CM2, coastalLevel, coastalState, floatingCupLevel, FUSION_J_PER_G,
  ICE_GRAMS, placeCoastalIce, stepCoastal, TIME_ACCELERATION } from '../app/physics/g4CoastalBasin3d.js';
import { accepts, floodedSites, record } from '../app/physics/g4Term2BUnit3d.js';

const run=(s,seconds,held=-1)=>{
  for(let i=0;i<Math.round(seconds*120);i++) s=stepCoastal(s,1/120,held);
  return s;
};
const close=(actual,expected,tolerance=1e-7)=>assert.ok(Math.abs(actual-expected)<tolerance,actual+' vs '+expected);

test('ice needs contact and power; land ice melts with a finite heat budget and reaches the basin as runoff',()=>{
  const cold=placeCoastalIce(coastalState(),0,'land');
  assert.deepEqual(run(cold,45),cold);
  const away={...placeCoastalIce(cold,0,'bench'),lamp:true};
  assert.deepEqual(run(away,45),away);
  const heat={...cold,lamp:true};
  assert.deepEqual(run(heat,1,0),heat);
  const warm=run(heat,1);
  close(ICE_GRAMS-warm.ice[0].grams,15*TIME_ACCELERATION/FUSION_J_PER_G);
  assert.ok(warm.seaGrams>0&&warm.runoffGrams>0&&warm.seaGrams<ICE_GRAMS-warm.ice[0].grams);
  close(warm.ice[0].grams+warm.seaGrams+warm.runoffGrams,ICE_GRAMS);
  const cut=run({...warm,lamp:false},10);
  close(cut.ice[0].grams,warm.ice[0].grams);
  close(cut.seaGrams,ICE_GRAMS-cut.ice[0].grams);
});

test('two equal ice blocks flood the low promenade, then the house and hall, with saved physical state',()=>{
  let s={...placeCoastalIce(coastalState(),0,'land'),lamp:true};
  assert.equal(placeCoastalIce(s,1,'land'),s);
  let previous=0;
  const order=[];
  for(let i=0;i<4600;i++) {
    if(s.ice[0].grams===0&&s.ice[1].at==='rack') s=placeCoastalIce(s,1,'land');
    s=stepCoastal(s,1/120);
    const level=coastalLevel(s);
    assert.ok(level+1e-9>=previous);
    for(const id of floodedSites(level)) if(!order.includes(id)) order.push(id);
    previous=level;
  }
  assert.deepEqual(order,['Walk','House','Hall']);
  assert.deepEqual(s.ice.map(b=>b.grams),[0,0,70]);
  close(coastalLevel(s),2*ICE_GRAMS/BASIN_AREA_CM2,.001);
  const progress=record('rising-sea',{coastal:s,entries:{First:'Walk',Second:'House',Third:'Hall'}});
  assert.ok(progress.ready);
  assert.ok(accepts('rising-sea','Third','Hall',progress));
  const reset=record('rising-sea');
  assert.equal(reset.level,0);
  assert.deepEqual(reset.entries,{});
  assert.deepEqual(reset.coastal,coastalState());
});

test('floating freshwater ice displaces the same volume of water while melting without feeding the village',()=>{
  const initial={...placeCoastalIce(coastalState(),2,'floating'),lamp:true};
  const start=floatingCupLevel(initial);
  assert.ok(start>floatingCupLevel(initial,2));
  const half=run(initial,5);
  assert.ok(half.ice[2].grams>0&&half.cupGrams>0);
  close(floatingCupLevel(half),start);
  const warm=run(half,30);
  close(floatingCupLevel(warm),start);
  close(warm.cupGrams,ICE_GRAMS);
  assert.equal(coastalLevel(warm),0);
  assert.equal(warm.runoffGrams,0);
  let s=coastalState(warm);
  assert.equal(s.ice[2].grams,0);
  assert.deepEqual(coastalState(s),s);
  assert.equal(placeCoastalIce(initial,2,'land'),initial);
  for(const i of [0,1]) {
    assert.equal(placeCoastalIce(s,i,'floating'),s);
    s=run(placeCoastalIce(s,i,'land'),25);
  }
  close(coastalLevel(s),14);
});

test('legacy cup losses are returned to land without losing valid flags or active runoff',()=>{
  const coastal={version:1,lamp:true,ice:[{at:'floating',grams:10},{at:'land',grams:28}],
    seaGrams:40,runoffGrams:2,cupGrams:60};
  const progress=record('rising-sea',{coastal,entries:{First:'Walk',Second:'House'}});
  assert.deepEqual(progress.entries,{First:'Walk'});
  const s=progress.coastal;
  assert.deepEqual(s.ice,[{at:'rack',grams:70},{at:'land',grams:28},{at:'floating',grams:10}]);
  assert.deepEqual(coastalState(s),s);
  close(coastalLevel(run(placeCoastalIce(run(s,20),0,'land'),25)),14);
  const lost=coastalState({version:1,ice:[{grams:0},{grams:0}],cupGrams:140});
  assert.deepEqual(lost.ice.map(b=>b.grams),[70,70,0]);
  assert.equal(lost.cupGrams,70);
});

test('the runoff calculation is timestep independent, including when a block melts out mid-step',()=>{
  const initial={...placeCoastalIce(coastalState(),0,'land'),lamp:true};
  const simple=stepCoastal(initial,.4), chunked=stepCoastal(stepCoastal(initial,.2),.2);
  close(simple.runoffGrams,chunked.runoffGrams);
  close(simple.seaGrams,chunked.seaGrams);
  const half={...initial,ice:[{grams:1,at:'land'},initial.ice[1]]};
  const direct=stepCoastal(half,1), sliced=run(half,1);
  close(direct.runoffGrams,sliced.runoffGrams);
  close(direct.seaGrams,sliced.seaGrams);
});
