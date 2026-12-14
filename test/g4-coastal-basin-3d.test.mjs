import test from 'node:test';
import assert from 'node:assert/strict';
import { BASIN_AREA_CM2, coastalLevel, coastalState, floatingCupLevel, FUSION_J_PER_G,
  ICE_GRAMS, coastalStatus, placeCoastalIce, stepCoastal, TIME_ACCELERATION } from '../app/physics/g4CoastalBasin3d.js';
import { accepts, floodedSites, record, basinReadings } from '../app/physics/g4Term2BUnit3d.js';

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
  assert.equal(placeCoastalIce(initial,2,'land').ice[2].at,'land');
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

test('each block can float, move to land or leave a partial melt for the cup',()=>{
  const mass=s=>s.ice.reduce((total,b)=>total+b.grams,0)+s.seaGrams+s.runoffGrams+s.cupGrams;
  for(let i=0;i<3;i++){
    for(const watts of [0,1,7,15]){
      let s=placeCoastalIce({...coastalState(),lamp:true,watts},i,'floating');
      s=run(s,2);
      close(floatingCupLevel(s),4);
      close(s.cupGrams,watts*2*TIME_ACCELERATION/FUSION_J_PER_G);
      close(mass(s),210);
      s=coastalState(JSON.parse(JSON.stringify(s)));
      s=placeCoastalIce(s,i,'land');
      assert.equal(s.ice[i].at,'land');
      for(const j of [i,(i+1)%3,(i+2)%3]){
        s=run(placeCoastalIce({...s,watts:15},j,'land'),24);
        close(mass(s),210);
      }
      close(coastalLevel(s),14);
      const remaining=s.ice.findIndex(b=>b.grams>0);
      s=run(placeCoastalIce(coastalState(s),remaining,'floating'),25);
      close(mass(s),210);
      close(s.cupGrams,70);
    }
  }
});

test('the heater explanation distinguishes power, active vessel and residual drainage',()=>{
  const idle={...placeCoastalIce(coastalState(),1,'floating'),lamp:true,watts:0};
  assert.match(coastalStatus(idle),/0 W/);
  const cup=stepCoastal({...idle,watts:6},1);
  assert.match(coastalStatus(cup),/컵에서만/);
  assert.doesNotMatch(coastalStatus({...cup,lamp:false}),/흘러|녹아요/);
  const land=stepCoastal(placeCoastalIce(cup,0,'land'),2);
  assert.match(coastalStatus({...land,lamp:false}),/흘러/);
  const final=run(placeCoastalIce(run(land,40),2,'land'),43);
  assert.match(coastalStatus(final),/다 녹았어요.*최종/);
  assert.doesNotMatch(coastalStatus(final),/흘러|녹아요/);
});

test('gauge and volume use a shared rounding rule, with trace drainage and exact flood contacts',()=>{
  const tail=basinReadings({seaGrams:139.99991,runoffGrams:.00009});
  assert.deepEqual(tail,{volume:'140.0',depth:'14.0',flow:'흐르는 중 0.1 mL 미만'});
  assert.equal(basinReadings({seaGrams:140,runoffGrams:0}).flow,'흐르는 물 없음');
  for(const n of [3,7,12]){
    const before=basinReadings({seaGrams:n*10-.001,runoffGrams:.001});
    assert.equal(before.depth,'<'+n.toFixed(1));
    assert.equal(basinReadings({seaGrams:n*10,runoffGrams:0}).depth,n.toFixed(1));
  }
  for(let i=0;i<=14000;i++){
    const {volume,depth}=basinReadings({seaGrams:i/100,runoffGrams:0});
    close(Number(volume.replace('<','')),Number(depth.replace('<',''))*BASIN_AREA_CM2);
  }
});
