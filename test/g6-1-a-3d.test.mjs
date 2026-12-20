import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import RAPIER from '@dimforge/rapier3d-compat';
import { initializePhysics } from '../app/physics/piston3d.js';
import * as s from '../app/physics/g6Term1AUnit3d.js';

const close=(a,b,epsilon=1e-6)=>assert.ok(Math.abs(a-b)<epsilon,`${a} vs ${b}`);
test('BTB distinguishes neutral water, vinegar and bicarbonate',()=>{
  assert.deepEqual(s.samples.map(x=>s.indicator(x).name),['초록색','노란색','파란색']);
});
test('carbonate loses mass only for time spent in acid',()=>{
  assert.deepEqual(s.carbonate(0),{radius:1,grams:2,co2Grams:0});
  close(s.carbonate(9).grams,.25);
  close(s.carbonate(9).co2Grams,1.75*44.01/100.09);
  assert.equal(s.carbonate(30).grams,0);
});
test('equal volumes neutralize and excess reagent determines pH',()=>{
  assert.equal(s.mixingPH(0,0),null);close(s.mixingPH(5,5),7);
  assert.ok(s.mixingPH(6,5)<6);close(s.mixingPH(6,5)+s.mixingPH(5,6),14);
});
test('only the matching cleaner removes each stain',()=>{
  assert.ok(s.cleans('vinegar','scale') && s.cleans('detergent','oil'));
  assert.ok(!s.cleans('vinegar','oil') && !s.cleans('detergent','scale'));
});
test('cumulative inflow reduces test lake pH and model activity',()=>{
  close(s.lake(0).pH,7);close(s.lake(0).activity,1);
  assert.ok(s.lake(1).pH>s.lake(4).pH && s.lake(4).activity<s.lake(1).activity);
});
test('ruler and speed use centimetres in both directions',()=>{
  close(s.trackCm(-1.2),0);close(s.trackCm(1.2),100);close(s.speed(60,30,.5),60);
  assert.equal(s.speed(0,1,0),null);
});
test('gates interpolate crossing times in either direction',()=>{
  close(s.crossing(.3,.1,.2,1,.04),1.02);
  assert.equal(s.crossing(.3,.1,.4,1,.04),null);
  close(s.gateResult(.6,-.6,2,4).speed,25);
});
test('shorter finish time for equal distance wins, including ties',()=>{
  assert.equal(s.faster(2,4),'A가 더 빠름');assert.equal(s.faster(4,2),'B가 더 빠름');
  assert.equal(s.faster(3,3),'같은 빠르기');
});
test('braking distance grows as the square of entry speed',()=>{
  const a=s.braking(.10),b=s.braking(.40);
  close(b.speed,2*a.speed);close(b.distance,4*a.distance);
  close(s.braking(.4,.5).distance,.8);
});

async function simulate(run) {
  await initializePhysics();
  const world=new RAPIER.World({x:0,y:0,z:0});
  try {
    world.timestep=1/120;
    const body=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().lockRotations());
    world.createCollider(RAPIER.ColliderDesc.cuboid(.08,.04,.065).setSensor(true),body);
    const step=v=>{
      body.resetForces(true);body.resetTorques(true);
      body.setLinvel({x:v,y:0,z:0},true);world.step();
      return body.translation().x;
    };
    return run(step,world.timestep);
  } finally {world.free();}
}
test('Rapier cart passes both gates at the measured separation and speed',()=>simulate((step,dt)=>{
  let before=0;const times=[null,null],gates=[.307,.887];
  for(let i=0;i<180;i++){
    const after=step(.8);
    gates.forEach((x,j)=>{times[j]??=s.crossing(before,after,x,i*dt,dt);});
    before=after;
  }
  assert.ok(times.every(t=>t!==null));
  close(s.gateResult(...gates,...times).speed,.8*100/2.4,.002);
}));
test('Rapier stops farther after the higher launch',async()=>{
  const distances=[];
  for(const h of s.heights) distances.push(await simulate((step,dt)=>{
    let v=s.braking(h).speed,x=0;
    while(v>0){
      const result=s.brakeStep(v,dt);
      x=step(result.average);v=result.next;
    }
    close(x,h/s.friction,.001);return x;
  }));
  assert.ok(distances[1]>distances[0]);
});

const nodesByQuest=[
  ['Dropper','Liquid0','Liquid1','Liquid2'],['Chalk0','Chalk1','Cup0','Cup1'],
  ['Piston0','Piston1','Liquid0'],['Stain0','Stain1','Cleaner0','Cleaner1'],
  ['Inlet','Probe','Fish0','Fish1'],['Cart','Mark0','Mark23'],['Cart','Gate0','Gate1'],
  ['Cart','CartB','Barrier'],['Cart','Line'],
];
test('nine assets, completion records and explicit 3D registry overrides',()=>{
  const index=readFileSync(new URL('../app/labs/index.js',import.meta.url),'utf8');
  assert.match(index,/function g6Term1AEntry[\s\S]*?mode: '3D'/);
  assert.ok(index.lastIndexOf('...g6Term1ALabs')>index.lastIndexOf('...upperLabs'));
  assert.equal(Object.keys(s.lessons).length,9);
  Object.entries(s.lessons).forEach(([q,[,,labels]],i)=>{
    const unit=i<5?'acids':'motion',prefix=i<5?'acid':'motion';
    assert.ok(index.includes("'g6-1-"+unit+'/'+q+"': g6Term1AEntry('"+q+"'"));
    const data=readFileSync(new URL('../public/models/g6-'+prefix+'-'+q+'.glb',import.meta.url));
    assert.equal(data.toString('ascii',0,4),'glTF');assert.equal(data.length,data.readUInt32LE(8));
    const doc=JSON.parse(data.subarray(20,20+data.readUInt32LE(12)));
    const nodes=new Map(doc.nodes.map(n=>[n.name,n]));
    for(const name of nodesByQuest[i]) assert.ok(nodes.has(name),q+' '+name);
    const tray=nodes.get('Tray');
    assert.ok(tray.translation[1]-tray.scale[1]/2>=.012);
    assert.ok(doc.materials.every(m=>m.pbrMetallicRoughness.metallicFactor<=.45));
    const entries=labels.map(()=> '측정값');
    // Arbitrary display strings do not substitute for a measured observation.
    assert.equal(s.record(q,{entries}).ready,false);
    assert.ok(!s.record(q,{entries:entries.slice(1),ready:true}).ready);
  });
});

test('colors from different indicators remain visible but cannot be compared as a set',()=>{
  const entries=['초록색','노란색','페놀프탈레인 · 분홍색'];
  assert.deepEqual(s.record('indicator',{entries}),{entries,ready:false});
  assert.ok(s.record('indicator',{entries:['초록색 · pH 7','노란색','파란색']}).ready);
});

test('two colourless results are insufficient, and a controlled colour change needs no exact green',()=>{
  const entries=['무색','무색','연분홍색'].map(shade=>'페놀프탈레인 · '+shade);
  assert.equal(s.record('indicator',{entries}).ready,false);
  assert.match(s.indicatorRetry(entries),/무색/);
  const compare=(...pairs)=>s.record('mixing',{entries:pairs.map(pair=>pair?s.mixingVolumes(...pair):''),ready:true}).ready;
  assert.equal(compare([9,0],[3,3],[0,1]),false);
  assert.equal(compare([10,0],null,[10,15]),true);
  assert.equal(compare([12,7],null,[0,7]),true);
  assert.equal(compare([9,0],null,[0,1]),false);
  assert.equal(compare([20,0],null,[20,21]),false);
  assert.equal(compare([1,2],[18,18],[1,0]),false);
  assert.equal(compare([10,0],[10,10],null),true);
});

test('validity follows each solution and selected agent, dose, capacity and role',()=>{
  for(const [quest,entries] of [
    ['indicator',['보라색','분홍색','청록색'].map(c=>'붉은 양배추 · '+c)],
    ['carbonate',['1.8 g · CO₂ 발생','2.0 g · 기포 없음']],
    ['daily-use',['식초로 제거','주방 세제로 제거']],
    ['acidification',['pH 7.00 · 모형 활력 100','pH 5.50 · 모형 활력 50']]
  ]){
    assert.ok(s.record(quest,{entries}).ready);
    assert.ok(!s.record(quest,{entries:[...entries].reverse(),ready:true}).ready);
    entries.forEach((_,i)=>assert.ok(!s.record(quest,{entries:entries.map((e,k)=>i===k?'—':e)}).ready));
  }
  close(s.dropVolume(20),1);
  close(s.gasMl(s.carbonate(20).co2Grams),483.95,.08);
  close(s.apparentLoad(2,.5,false),1/2.71);
  assert.deepEqual(s.usedVolume(22,23),{cup:40,spill:5});
  close(s.transition(7.1,7.1),.5);
});
