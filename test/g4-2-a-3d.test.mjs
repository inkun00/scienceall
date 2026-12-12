import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import RAPIER from '@dimforge/rapier3d-compat';
import {initializePhysics} from '../app/physics/piston3d.js';
import {accepts,diameterRatio,extendPointers,labelsFor,lessons,lunarFeature,moonPhase,
  planets,protectionScore,record} from '../app/physics/g4Term2AUnit3d.js';

test('surface relief distinguishes craters from dark plains',()=>{
  assert.equal(lunarFeature({rim:true,darkPlain:true}),'Crater');
  assert.equal(lunarFeature({darkPlain:true}),'Mare');
  assert.equal(lunarFeature({}),'Highland');
  assert.ok(accepts('moon-surface','DarkPin','Mare'));
  assert.ok(accepts('moon-surface','DarkPin','Mare',{InspectMare:'관찰'}));
});
test('moon phases repeat after 29.5 days with opposite half moons',()=>{
  for(const age of [-2,0,2,7.375,14.75,22.125,27])
    assert.deepEqual(moonPhase(age),moonPhase(age+29.5));
  assert.ok(Math.abs(moonPhase(7.375).illuminated-.5)<1e-9);
  assert.equal(moonPhase(14.75).illuminated,1);
  assert.ok(moonPhase(7.375).waxing && !moonPhase(22.125).waxing);
});
test('planet distance order and diameter scale',()=>{
  assert.deepEqual(planets,['Mercury','Venus','Earth','Mars','Jupiter','Saturn','Uranus','Neptune']);
  planets.forEach((id,i)=>assert.ok(accepts('planet-map',id,'Orbit'+(i+1))));
  assert.ok(Math.abs(diameterRatio-11)<.1);
});
test('pointer stars extend outward five spacings independent of classification',()=>{
  const p=extendPointers({x:0,z:1},{x:1,z:2});
  assert.deepEqual(p,{x:6,z:7,angle:Math.PI/4});
  assert.ok(accepts('polaris-route','NorthPin','North',{SunBlock:'별'}));
  assert.ok(accepts('polaris-route','NorthPin','North',{SunBlock:'별',VenusBlock:'행성'}));
});
test('pond water and stones are abiotic, grass and frogs are living',()=>{
  for(const id of ['Water','Stone','Grass','Frog'])
    assert.equal(accepts('pond-components',id,'Biotic'),['Grass','Frog'].includes(id));
});
test('pond roles depend on how the organism obtains nutrients',()=>{
  for(const [id,zone] of [['Reed','Producer'],['Snail','Consumer'],['Fungus','Decomposer']])
    assert.ok(accepts('pond-roles',id,zone));
  assert.ok(!accepts('pond-roles','Fungus','Producer'));
});
test('food web requires organisms in order and both ends of each arrow',()=>{
  const entries={};
  for(const [id,,zone] of lessons['pond-food-web'].rows) {
    if(id!=='Grass') assert.ok(!accepts('pond-food-web',id,zone,{}));
    assert.ok(accepts('pond-food-web',id,zone,entries));
    entries[id]='연결';
  }
  assert.ok(record('pond-food-web',{entries}).ready);
});
test('each protection measure restores a different habitat feature',()=>{
  const entries={};
  for(const [id,,zone] of lessons['pond-protection'].rows) {
    assert.ok(accepts('pond-protection',id,zone));
    entries[id]='설치';
    assert.equal(protectionScore(entries),Object.keys(entries).length);
  }
  assert.equal(protectionScore({...entries,unknown:true}),3);
});

function apparatus(quest) {
  const family=quest.startsWith('pond')?'eco':'sky';
  const bytes=readFileSync(new URL('../public/models/g4-'+family+'-'+quest+'.glb',import.meta.url));
  assert.equal(bytes.toString('ascii',0,4),'glTF');
  assert.equal(bytes.readUInt32LE(8),bytes.length);
  return JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)));
}

async function drop(quest,id,zone,shape,halfHeight) {
  await initializePhysics();
  assert.ok(accepts(quest,id,zone));
  const [x,y,z]=apparatus(quest).nodes.find(n=>n.name===zone).translation;
  const world=new RAPIER.World({x:0,y:-9.81,z:0});
  try {
    world.timestep=1/120;
    const bin=quest==='pond-components',width=bin?.35:.07;
    world.createCollider(RAPIER.ColliderDesc.cuboid(width,.016,.105).setTranslation(x,y-.016,z));
    if(bin) for(const side of [-1,1])
      world.createCollider(RAPIER.ColliderDesc.cuboid(.012,.045,.19).setTranslation(x+side*.34,y+.036,z));
    const rb=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(x,.52,z).lockRotations());
    world.createCollider(shape(),rb);
    for(let i=0;i<240;i++) {
      rb.resetForces(true);rb.resetTorques(true);world.step();
    }
    assert.ok(Math.abs(rb.translation().y-y-halfHeight)<.006);
    assert.ok(Math.abs(rb.linvel().y)<.02 && Math.abs(rb.translation().x-x)<.02);
  } finally {world.free();}
}
test('Earth sphere settles on the third orbit',()=>drop('planet-map','Earth','Orbit3',()=>RAPIER.ColliderDesc.ball(.065),.065));
test('stone specimen falls into the abiotic bin',()=>drop('pond-components','Stone','Abiotic',()=>RAPIER.ColliderDesc.cuboid(.105,.063,.081),.063));

test('eight registered 3D labs have matching models and require every observation',()=>{
  const source=readFileSync(new URL('../app/labs/index.js',import.meta.url),'utf8');
  assert.match(source,/function term2AEntry[^}]*\}[\s\S]*?mode: '3D'/);
  assert.ok(source.includes('...term2ALabs'));
  assert.equal(Object.keys(lessons).length,8);
  for(const [quest,{rows}] of Object.entries(lessons)) {
    const unit=quest.startsWith('pond')?'ecosystems':'night-sky';
    const fn=quest.startsWith('pond')?'ecoEntry':'term2AEntry';
    assert.ok(source.includes("'g4-2-"+unit+'/'+quest+"': "+fn+"('"+quest+"'"));
    const doc=apparatus(quest), nodes=new Map(doc.nodes.map(n=>[n.name,n]));
    const tray=nodes.get('Tray');
    assert.ok(tray.translation[1]-tray.scale[1]/2>=.012);
    assert.ok(doc.materials.every(m=>m.pbrMetallicRoughness.metallicFactor<=.45));
    for(const [id,,zone] of rows) assert.ok(nodes.has(id) && nodes.has(zone));
    const entries=Object.fromEntries(Object.keys(labelsFor(quest)).map(id=>[id,'완료']));
    if(quest==='planet-map'){
      assert.equal(record(quest,{entries}).ready,false);
      rows.forEach(([id,,,zone])=>{entries[id]=zone;});
      entries.Compare='목성의 지름은 지구의 약 11배';
    }
    assert.ok(record(quest,{entries}).ready);
    for(const id of Object.keys(entries)) assert.ok(!record(quest,{entries:{...entries,[id]:null},ready:true}).ready);
  }
});
