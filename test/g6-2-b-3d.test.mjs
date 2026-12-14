import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import RAPIER from '@dimforge/rapier3d-compat';
import {initializePhysics} from '../app/physics/piston3d.js';
import * as s from '../app/physics/g6Term2BUnit3d.js';

const read=path=>readFileSync(new URL(path,import.meta.url));
test('rain pauses until resettled and only a changed placement ends the trial',()=>{
  const elapsed=s.advanceRain(0,.75,true);
  assert.equal(s.advanceRain(elapsed,3,false),.75);
  for(const origin of [-1,0]){
    const restored=s.rainAfterDrop(elapsed,origin,origin);
    assert.equal(s.advanceRain(restored,.25,true),1);
    assert.equal(s.advanceRain(restored,2,true),2);
  }
  for(const [from,to] of [[0,-1],[-1,0]]){
    assert.equal(s.advanceRain(s.rainAfterDrop(elapsed,from,to),3,true),-1);
  }
});
function model(name){
  const bytes=read('../public/models/g6-'+name+'.glb');
  assert.equal(bytes.toString('ascii',0,4),'glTF');
  assert.equal(bytes.readUInt32LE(4),2);
  assert.equal(bytes.readUInt32LE(8),bytes.length);
  return JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)));
}

test('both wires must reach distinct bulb contacts',()=>{
  for(const a of [-1,0,1]) for(const b of [-1,0,1])
    assert.equal(s.loopClosed(a,b),a>=0 && b>=0 && a!==b);
});
test('copper and graphite carry different currents, plastic insulates',()=>{
  assert.equal(s.conductorCurrent('Copper'),1.5/19);
  assert.equal(s.conductorCurrent('Graphite'),1.5/35);
  assert.equal(s.conductorCurrent('Plastic'),0);
});
test('a second series cell doubles voltage and current and increases lamp power',()=>{
  const wire=s.seriesCircuit('Bridge'), two=s.seriesCircuit('Cell');
  assert.equal(wire.voltage,1.5);assert.equal(two.voltage,3);
  assert.equal(two.current,2*wire.current);assert.equal(two.power,4*wire.power);
  assert.equal(s.seriesCircuit(null).power,0);
});
test('magnetic attraction follows turns and inverse squared distance',()=>{
  const f=s.magneticForce(true,30,.2);
  assert.ok(f>0);assert.equal(s.magneticForce(true,60,.2),2*f);
  assert.equal(s.magneticForce(true,30,.4),f/4);
  assert.equal(s.magneticForce(false,60,.065),0);
});
test('equal lighting and standby loads',()=>{
  assert.deepEqual([0,1,2].map(i=>s.devicePower(i,true)),[9,60,4]);
  assert.equal(s.devicePower(2,false),0);
});
test('simultaneous surface readings rise from shade to grass to asphalt',()=>{
  assert.deepEqual([0,1,2].map(s.surfaceTemperature),[28,34,44]);
});
test('identical rain input is partitioned between infiltration and runoff',()=>{
  const a=s.rainfall('Garden'), b=s.rainfall('Paving');
  assert.ok(a.infiltrated>b.infiltrated && a.runoff<b.runoff);
  for(const sample of [a,b]) assert.equal(sample.infiltrated+sample.runoff,30);
});
test('each field tool reveals its own evidence',()=>{
  s.toolsByQuest['job-tools'].forEach((id,i)=>{
    for(let j=0;j<3;j++) assert.equal(Boolean(s.clue(id,j)),i===j);
  });
});
test('proposal requires one choice in each category',()=>{
  for(const a of s.planGroups[0]) for(const b of s.planGroups[1]) for(const c of s.planGroups[2])
    assert.equal(s.proposalComplete([a,b,c]),s.planGroups[0].indexOf(a)===s.planGroups[1].indexOf(b));
  assert.ok(!s.proposalComplete(['Temp','Map']));
  assert.ok(!s.proposalComplete(['Map','Temp','Climate']));
});

function advance(world,body,steps){
  for(let i=0;i<steps;i++){
    body.resetForces(true);body.resetTorques(true);world.step();
  }
}
test('iron released from the core immediately falls and lands on the tray',async()=>{
  await initializePhysics();
  const world=new RAPIER.World({x:0,y:-9.81,z:0});
  try {
    world.timestep=1/120;
    world.createCollider(RAPIER.ColliderDesc.cuboid(1.48,.032,1.12).setTranslation(0,.046,0));
    const body=world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0,.30,-.17).lockRotations());
    s.createFoot(RAPIER,world,body).setMass(.009);
    advance(world,body,10);
    const start=body.translation().y;
    body.setBodyType(RAPIER.RigidBodyType.Dynamic,true);
    advance(world,body,1);
    assert.ok(body.linvel().y<0 && body.translation().y<start);
    advance(world,body,200);
    assert.ok(Math.abs(body.translation().y-.078)<.006);
  } finally {world.free();}
});
test('released specimen settles across the circuit contacts',async()=>{
  await initializePhysics();
  const world=new RAPIER.World({x:0,y:-9.81,z:0});
  try {
    world.timestep=1/120;
    const [x,y,z]=model('elec-conductor').nodes.find(n=>n.name==='Station0').translation;
    s.createSupport(RAPIER,world,{x,y,z});
    const body=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().lockRotations().setTranslation(x,y+.10,z));
    s.createFoot(RAPIER,world,body);
    advance(world,body,200);
    assert.ok(Math.abs(body.translation().y-y)<.006 && Math.abs(body.linvel().y)<.02);
  } finally {world.free();}
});
test('nine registered 3D overrides include each movable tool, support and record',()=>{
  const index=read('../app/labs/index.js').toString();
  assert.match(index,/function g6Term2BEntry[\s\S]*?mode: '3D'/);
  assert.ok(index.indexOf('...g6Term2BLabs')>index.indexOf('...upperLabs'));
  assert.equal(Object.keys(s.toolsByQuest).length,9);
  for(const [q,ids] of Object.entries(s.toolsByQuest)){
    const electricity=['closed-loop','conductor','series','electromagnet','efficient'].includes(q);
    const key='g6-2-'+(electricity?'electricity':'careers')+'/'+q;
    assert.ok(index.includes("'"+key+"': g6Term2BEntry('"+q+"'"));
    const doc=model((electricity?'elec':'career')+'-'+q);
    const nodes=new Map(doc.nodes.map(n=>[n.name,n]));
    for(const id of [...ids,...s.stationLabels[q].map((_,i)=>'Station'+i)]) assert.ok(nodes.has(id),q+'/'+id);
    const tray=nodes.get('Tray');
    assert.ok(tray.translation[1]-tray.scale[1]/2>=.012);
    assert.ok(doc.materials.every(m=>m.pbrMetallicRoughness.metallicFactor<=.45));
    const entries=q==='career-plan'?['온도계','온도 지도','생태학자']:s.lessons[q][2].map(()=> '기록');
    const unverified=s.record(q,{entries});
    assert.equal(unverified.ready,false);
    assert.deepEqual(unverified.previous,entries);
    assert.ok(!s.record(q,{entries:entries.slice(1),ready:true}).ready);
  }
});

test('old observations stay visible when a comparison or proposal needs new evidence',()=>{
  for (const [q,entries] of [['closed-loop',['같은 단자 · 전구 꺼짐','켜짐']],
    ['electromagnet',['철 조각 1개 흡착','철 조각 3개 흡착','떨어짐']],
    ['career-plan',['우량계','유출량','수자원 공학자']]]) {
    const saved=s.record(q,{entries,ready:true});
    assert.ok(!saved.ready);
    assert.deepEqual(saved.previous,entries);
    assert.deepEqual(s.record(q,saved),saved);
  }
});
