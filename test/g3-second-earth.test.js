import test from 'node:test';
import assert from 'node:assert/strict';
import {
  blockSupported, advanceEvaporation, canHeat, dockFor, evaporate, initialRecord, isComplete,
  mudflatScore, pinwheelAngularSpeed, tideReading, gaugeSocket, dishZ,
} from '../app/physics/earthSeaUnit3d.js';

test('지구와 바다 · 관측대와 바람이 모두 갖춰져야 날개가 돈다',()=>{
  assert.equal(pinwheelAngularSpeed('Sea',0),0);
  assert.equal(pinwheelAngularSpeed(null,2),0);
  assert.equal(pinwheelAngularSpeed('Land',2),2*pinwheelAngularSpeed('Sea',1));
});

test('같은 넓이 100칸을 조사해도 두 비교대에 블록을 놓아야 한다',()=>{
  const s=initialRecord('area');
  s.cells=Array.from({length:100},(_,i)=>i);
  assert.equal(dockFor('BlockLand',1.15,.33),false);
  assert.equal(dockFor('BlockSea',1.15,.33),true);
  s.seen=['BlockSea'];
  assert.equal(isComplete('area',s),false);
  s.seen.push('BlockLand');
  assert.equal(isComplete('area',s),true);
});

test('접시가 없거나 한쪽이 비어 있으면 가열할 수 없다',()=>{
  const s=initialRecord('salt');
  assert.equal(dockFor('DishSalt',-.64,dishZ),false);
  assert.equal(dockFor('DishFresh',-.64,dishZ),true);
  s.installed=['Fresh','Salt'];
  s.progress.Fresh=0;
  assert.equal(canHeat(s),false);
  s.progress.Salt=0;
  assert.equal(canHeat(s),true);
  s.installed.pop();
  assert.equal(canHeat(s),false);
});

test('가열 세기와 시간의 곱이 같으면 같은 질량이 증발하고, 멈추면 남은 양을 보존한다',()=>{
  const half=advanceEvaporation('Salt',0,20,1);
  assert.equal(half,advanceEvaporation('Salt',0,40,.5));
  assert.equal(half,advanceEvaporation('Salt',half,0,5));
  const next=advanceEvaporation('Salt',half,20,1);
  assert.equal(next,advanceEvaporation('Salt',0,40,1));
  const waterLost=k=>evaporate(k,0).water-evaporate(k,advanceEvaporation(k,0,40,1)).water;
  assert.ok(Math.abs(waterLost('Salt')-waterLost('Fresh'))<1e-10);
  assert.equal(advanceEvaporation('Salt',-1,40,5),-1);
  assert.equal(advanceEvaporation('Salt',next,40,10),1);
});

test('이전 저장값을 이어서 보고, 접시를 빼거나 초기화해도 서로 섞이지 않는다',()=>{
  const s=initialRecord('salt',{exhibit:'salt',progress:{Fresh:1,Salt:1},seen:['EggFresh','EggSalt']});
  assert.deepEqual(s.installed,['Fresh','Salt']);
  assert.equal(isComplete('salt',s),true);
  assert.equal(canHeat(s),false);
  assert.deepEqual(initialRecord('salt').installed,[]);
});

test('틀린 핀과 뽑힌 핀은 해안 관찰 완료로 처리하지 않는다',()=>{
  const seen=['Cliff','Beach','Rocks','Pier','PinBeach','PinRocks','PinPier'];
  assert.equal(isComplete('coast',{seen}),false);
  seen.push('PinCliff');
  assert.equal(isComplete('coast',{seen}),true);
  seen.pop();
  assert.equal(isComplete('coast',{seen}),false);
});

test('눈금자를 세우기 전과 중복 시각은 기록하지 않는다',()=>{
  const s=initialRecord('tides');
  assert.equal(tideReading(s).reading,undefined);
  assert.equal(dockFor('Gauge',-1.19,.44),false);
  s.gauge=dockFor('Gauge',gaugeSocket.x,gaugeSocket.z);
  for(const hour of [0,3,9]) {
    s.hour=hour;
    s.readings.push(tideReading(s).reading);
    assert.equal(tideReading(s).reading,undefined);
  }
  assert.deepEqual(s.readings.map(r=>r.direction),['멈춤','밀물','썰물']);
  assert.equal(isComplete('tides',s),true);
});

test('수거함에서 하나를 꺼내면 관찰 기록을 유지하고 수거만 취소한다',()=>{
  const seen=['Crab','Clam','Worm'];
  assert.equal(mudflatScore(seen,[0,1,2]).ready,true);
  assert.deepEqual(mudflatScore(seen,[0,2]),{biodiversity:3,cleaned:2,ready:false});
});

test('비교대에 직접 닿아 멈춘 블록만 센다. 다른 블록 위는 제외한다',()=>{
  const sea={x:1.15,y:.034,z:.33};
  assert.equal(blockSupported('BlockSea',sea,0,true),true);
  assert.equal(blockSupported('BlockLand',sea,0,true),false);
  assert.equal(blockSupported('BlockSea',sea,0,false),false);
  assert.equal(blockSupported('BlockSea',sea,-.9,true),false);
  assert.equal(blockSupported('BlockSea',{...sea,y:.177},0,true),false);
});
