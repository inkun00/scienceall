import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Box3,Vector3} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import RAPIER from '@dimforge/rapier3d-compat';
import {initializePhysics} from '../app/physics/piston3d.js';
import {annualTemperatures,temperatureSlope,carbonBalance,flux,elevations,floodedSites,waterLevel,
  lessons,accepts,record} from '../app/physics/g4Term2BUnit3d.js';

test('weather diary and three decades of annual means',()=>{
  assert.ok(accepts('climate-records','Diary','Weather'));
  assert.ok(!accepts('climate-records','Early','Weather'));
  assert.equal(annualTemperatures.length,30);
  assert.ok(temperatureSlope(annualTemperatures)>0);
  const points=[2000,2002,2008].map(year=>({year,temperature:20-(year-2000)*.2}));
  assert.ok(Math.abs(temperatureSlope(points)+.2)<1e-9);
  assert.equal(temperatureSlope(points.slice(0,1)),0);
});
test('village emissions and uptake require a probe reading before classification',()=>{
  assert.equal(carbonBalance(['Car','Plant','Forest','Forest']),5);
  for (const id of Object.keys(flux)) {
    const zone=flux[id]>0?'Increase':'Decrease';
    assert.ok(!accepts('human-activities',id,zone));
    assert.ok(accepts('human-activities',id,zone,{measured:{[id]:true}}));
  }
});
test('connected coastal sites flood at their elevation and pins preserve observed order',()=>{
  for (const [cm,expected] of [[0,[]],[3,['Walk']],[6,['Walk']],[7,['Walk','House']],[12,Object.keys(elevations)]])
    assert.deepEqual(floodedSites(cm),expected);
  assert.equal(waterLevel(23),14);
  assert.ok(!accepts('rising-sea','Second','House',{level:12}));
  assert.ok(!accepts('rising-sea','Second','House',{level:6,entries:{First:'Walk'}}));
  assert.ok(accepts('rising-sea','Second','House',{level:7,entries:{First:'Walk'}}));
  assert.equal(record('rising-sea',{level:0,entries:{First:'Walk'}}).entries.First,'Walk');
});
test('drought affects pond habitat and harvest, while a hot roof increases health risk',()=>{
  for (const [id,zone] of [['Habitat','Pond'],['Harvest','Field'],['Health','Roof']])
    for (const other of ['Pond','Field','Roof']) assert.equal(accepts('climate-impacts',id,other),zone===other);
});
test('both climate plan areas require every action',()=>{
  const entries={Bus:'Energy',Power:'Energy',Shade:'Heat',Shelter:'Heat'};
  assert.ok(record('climate-plan',{entries}).ready);
  for (const id of Object.keys(entries))
    assert.ok(!record('climate-plan',{ready:true,entries:{...entries,[id]:'wrong'}}).ready);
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
