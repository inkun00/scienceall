import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Box3,Vector3} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import RAPIER from '@dimforge/rapier3d-compat';
import {initializePhysics} from '../app/physics/piston3d.js';
import {grade4} from '../app/content/grade4.js';
import {incheonDecades,incheonClimateSource} from '../app/content/incheonClimate.js';
import {gasSample,stepGas} from '../app/physics/g4Gas.js';
import {stepHeat} from '../app/physics/g4Heat.js';
import {advanceClimateProbe,climateProbeReady,PROBE_SAMPLE_SECONDS,climateAction,elevations,floodedSites,
  lessons,accepts,record,observation} from '../app/physics/g4Term2BUnit3d.js';

test('Incheon source drives the quiz and chart; recent average is not the highest of the three',()=>{
  assert.ok(accepts('climate-records','Diary','Weather'));
  assert.ok(!accepts('climate-records','Early','Weather'));
  assert.deepEqual(incheonDecades.map(p=>p.mean),[12.2,12.7,12.6]);
  assert.match(incheonClimateSource,/^https:\/\/data\.kma\.go\.kr\//);
  const card = grade4.find(u=>u.id==='g4-2-climate-change').quests.find(q=>q.id==='climate-records');
  assert.deepEqual(card.activity.values,incheonDecades.map(p=>p.mean));
  assert.equal(card.question.options[card.question.correct],incheonDecades[1].years);
  assert.equal(observation('climate-records',{entries:{Early:'Climate',Middle:'Climate'}}),'');
  const quest='climate-records', entries={Diary:'Weather',Early:'Climate',Middle:'Climate',Late:'Climate'};
  for(const changes of [{},{Middle:5},{Late:-1},{Middle:5,Late:1},{Middle:1,Late:-5}])
    assert.equal(record(quest,{entries,changes,ready:true}).ready,false);
  const changes={Middle:5,Late:-1};
  assert.deepEqual(record(quest,{entries:{...entries,Middle:'Weather'},changes}).changes,{});
  const state=record(quest,{entries,changes});
  assert.ok(state.ready);
  assert.deepEqual(record(quest,state),state);
  assert.match(observation(quest,state),/0\.5 °C 올랐다가 0\.1 °C 내렸어요.*0\.4 °C 높아요/);
  assert.deepEqual(record(quest).changes,{});
});
test('a probe must hold the same connection for a full sampling interval',()=>{
  const first=advanceClimateProbe(null,'Car',PROBE_SAMPLE_SECONDS-.1);
  assert.equal(climateProbeReady(first),false);
  assert.equal(climateProbeReady(advanceClimateProbe(first,'Car',.11)),true);
  assert.equal(climateProbeReady(advanceClimateProbe(first,'Plant',.11)),false);
  assert.equal(advanceClimateProbe(first,null,2),null);
  assert.equal(climateProbeReady(advanceClimateProbe(null,'Forest',NaN)),false);
  assert.equal(observation('human-activities',{measured:{}}),'');
});
test('village emissions and uptake require a probe reading before classification',()=>{
  const q='human-activities';
  let state=record(q);
  for (const [id,,zone] of lessons[q].rows) {
    assert.ok(!accepts('human-activities',id,zone));
    assert.ok(accepts('human-activities',id,zone,{measured:{[id]:true}}));
    state=climateAction(q,gasSample(state,id),{type:'place',id,zone});
  }
  assert.equal(state.ready,false);
  state=stepGas(climateAction(q,state,{cars:4}),10);
  assert.ok(record(q,gasSample(state,'Car')).ready);
});
test('connected coastal sites flood at their elevation and pins preserve observed order',()=>{
  for (const [cm,expected] of [[0,[]],[3,['Walk']],[6,['Walk']],[7,['Walk','House']],[12,Object.keys(elevations)]])
    assert.deepEqual(floodedSites(cm),expected);
  assert.ok(accepts('rising-sea','Second','House',{level:12}));
  assert.ok(!accepts('rising-sea','Second','House',{level:6,entries:{First:'Walk'}}));
  assert.ok(accepts('rising-sea','Second','House',{level:7,entries:{First:'Walk'}}));
  assert.deepEqual(record('rising-sea',{level:14,entries:{First:'Walk'}}).entries,{});
});
test('drought affects pond habitat and harvest, while a hot roof increases health risk',()=>{
  for (const [id,zone] of [['Habitat','Pond'],['Harvest','Field'],['Health','Roof']])
    for (const other of ['Pond','Field','Roof']) assert.equal(accepts('climate-impacts',id,other),zone===other);
  const q='climate-impacts',entries={Habitat:'Pond',Harvest:'Field',Health:'Roof'};
  let s=record(q,{entries,ready:true});
  assert.equal(s.ready,false);
  s=climateAction(q,s,{type:'heat-shade',shade:50});
  s=stepHeat(climateAction(q,s,{type:'heat-start'}),6);
  assert.equal(record(q,s).ready,false);
  s=climateAction(q,s,{type:'heat-record'});
  assert.ok(record(q,s).ready);
  assert.equal(record(q,{...s,entries:{}}).ready,false);
});
test('legacy plans keep affordable cards but need evidence for both choices',()=>{
  const entries={Bus:'Energy',Power:'Energy',Shade:'Heat',Shelter:'Heat'};
  const q='climate-plan',state=record(q,{entries,ready:true});
  assert.deepEqual(state.entries,{Bus:'Energy',Shade:'Heat'});
  assert.equal(state.ready,false);
  const justified=record(q,{...state,plan:{Bus:'road',Shade:'square'}});
  assert.ok(justified.ready);
  assert.equal(climateAction(q,justified,{type:'remove',id:'Shade'}).ready,false);
});

function bytesFor(quest) {
  const file='../public/models/g4-climate-'+lessons[quest].model+'.glb';
  return readFileSync(new URL(file,import.meta.url));
}
async function drop(quest,id,zone) {
  await initializePhysics();
  const bytes=bytesFor(quest);
  const {scene}=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'');
  const mesh=scene.getObjectByName(id),p=scene.getObjectByName(zone).position;
  const bounds=new Box3().setFromObject(mesh);
  const half=bounds.getSize(new Vector3()).multiplyScalar(.5);
  const center=bounds.getCenter(new Vector3()).sub(mesh.position);
  const world=new RAPIER.World({x:0,y:-9.81,z:0});
  try {
    world.timestep=1/120;
    const bin=quest==='climate-records';
    world.createCollider(RAPIER.ColliderDesc.cuboid(bin?.58:.36,.015,bin?.16:.20).setTranslation(p.x,p.y-.015,p.z));
    if (bin) for (const side of [-1,1])
      world.createCollider(RAPIER.ColliderDesc.cuboid(.01,.035,.16).setTranslation(p.x+side*.57,p.y+.035,p.z));
    const rb=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(p.x,p.y+.3,p.z).lockRotations().setCcdEnabled(true));
    world.createCollider(RAPIER.ColliderDesc.cuboid(half.x,half.y,half.z).setTranslation(center.x,center.y,center.z),rb);
    for (let i=0;i<240;i++) {
      rb.resetForces(true);
      rb.resetTorques(true);
      world.step();
    }
    assert.ok(Math.abs(rb.translation().y+center.y-half.y-p.y)<.006);
    assert.ok(Math.abs(rb.linvel().y)<.02);
    assert.ok(Math.hypot(rb.translation().x-p.x,rb.translation().z-p.z)<.02);
  } finally {world.free();}
}
test('weather diary falls into its sorting tray',()=>drop('climate-records','Diary','Weather'));
test('first flood flag lands on the low promenade',()=>drop('rising-sea','First','Walk'));

test('five registered 3D quests have complete model hierarchies',()=>{
  const index=readFileSync(new URL('../app/labs/index.js',import.meta.url),'utf8');
  assert.match(index,/function term2BEntry[\s\S]*?mode: '3D'/);
  assert.ok(index.includes('...term2BLabs'));
  assert.equal(Object.keys(lessons).length,5);
  for (const [quest,{rows}] of Object.entries(lessons)) {
    assert.ok(index.includes("'g4-2-climate-change/"+quest+"': term2BEntry('"+quest+"'"));
    const bytes=bytesFor(quest);
    assert.equal(bytes.toString('ascii',0,4),'glTF');
    assert.equal(bytes.readUInt32LE(8),bytes.length);
    const doc=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)));
    const nodes=new Map(doc.nodes.map(n=>[n.name,n]));
    const tray=nodes.get('Tray');
    assert.ok(tray.translation[1]-tray.scale[1]/2>=.012);
    assert.ok(doc.materials.every(m=>m.pbrMetallicRoughness.metallicFactor<=.45));
    for (const [id,,zone] of rows) assert.ok(nodes.has(id) && nodes.has(zone));
    if (quest==='human-activities')
      for (const id of ['Probe','SiteCar','SitePlant','SiteForest']) assert.ok(nodes.has(id));
    if (quest==='rising-sea') {
      for (const id of ['Water','Glacier','Slider']) assert.ok(nodes.has(id));
      for (const [id,cm] of Object.entries(elevations))
        assert.ok(Math.abs(nodes.get(id).translation[1]-(.08+.025*cm))<1e-8);
    }
  }
});

test('forecasts can precede physical evidence and remain reversible independently',()=>{
  for(const q of ['climate-records','rising-sea','climate-plan','human-activities','climate-impacts']){
    let s=record(q);
    const [id,,zone]=lessons[q].rows[0];
    if(s.changes) s=climateAction(q,s,{type:'change',id:'Middle',delta:5});
    if(s.plan) s=climateAction(q,s,{type:'evidence',id:'Bus',evidence:'road'});
    const pending=climateAction(q,s,{type:'place',id,zone});
    assert.deepEqual(record(q,JSON.parse(JSON.stringify(pending))),pending);
    assert.equal(pending.ready,false);
    assert.equal(pending.entries[id]??pending.pending[id],zone);
    if(s.gas) {
      assert.equal(pending.entries[id],undefined);
      assert.equal(record(q,gasSample(pending,id)).entries[id],zone);
    }
    if(s.coastal) {
      assert.equal(pending.entries[id],undefined);
      const coastal={...s.coastal,ice:[{at:'rack',grams:40},...s.coastal.ice.slice(1)],seaGrams:30};
      assert.equal(record(q,{...pending,coastal}).entries[id],zone);
    }
    if(s.plan)assert.equal(pending.plan.Bus,'road');
    if(s.changes)assert.equal(pending.estimates.Middle,5);
    const removed=climateAction(q,pending,{type:'place',id,zone:''});
    assert.equal(removed.entries[id]??removed.pending[id],undefined);
    if(s.plan)assert.deepEqual(removed.plan,{});
  }
});
