import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import RAPIER from '@dimforge/rapier3d-compat';
import { initializePhysics } from '../app/physics/piston3d.js';
import { fitsSlot, initialRecord, lengths, media, noiseReading, observations, observe,
  panels, pluck, rice, rulerFrequency, slot } from '../app/physics/soundUnit3d.js';

test('striking harder gives rice a higher launch speed',()=>{
  assert.equal(pluck(0).jumpSpeed,0);
  assert.ok(pluck(.8).jumpSpeed>pluck(.3).jumpSpeed);
});
test('at fixed length a harder pluck increases amplitude and sound gain',()=>{
  const weak=pluck(.3), strong=pluck(.9);
  assert.ok(strong.amplitude>weak.amplitude && strong.gain>weak.gain);
  assert.deepEqual(pluck(-1),pluck(0));
  assert.deepEqual(pluck(2),pluck(1));
});
test('halving the free length quadruples the frequency',()=>{
  const [high,mid,low]=lengths.map(rulerFrequency);
  assert.ok(high>mid && mid>low);
  assert.equal(high,4*low);
});
test('each medium carries the signal with its own speed and received intensity',()=>{
  for (const property of ['speed','intensity']) {
    assert.ok(media.Wood[property]>media.Water[property]);
    assert.ok(media.Water[property]>media.Air[property] && media.Air[property]>0);
  }
});
test('installed panels reduce received intensity and sound pressure consistently',()=>{
  const open=noiseReading('Empty');
  for (const key of Object.keys(panels).filter(k=>k!=='Empty')) {
    const reading=noiseReading(key);
    assert.ok(reading.db<open.db && reading.gain<open.gain);
    assert.ok(Math.abs((reading.db-open.db)-20*Math.log10(reading.gain))<1e-8);
  }
});
for (const [quest,keys] of Object.entries(observations)) {
  test(quest+' requires every distinct observation and restores its record',()=>{
    let state=initialRecord(quest,{ready:true,seen:['unknown']});
    for (const key of keys) {
      assert.equal(state.ready,false);
      state=observe(quest,state,key);
      state=observe(quest,state,key);
    }
    assert.equal(state.ready,true);
    assert.deepEqual(initialRecord(quest,state),state);
  });
}

async function simulate(run) {
  await initializePhysics();
  const world=new RAPIER.World({x:0,y:-9.81,z:0});
  world.timestep=1/120;
  try { run(world); } finally { world.free(); }
}
function advance(world,body) {
  body.resetForces(true);
  body.resetTorques(true);
  world.step();
}
test('rice rises above the drum, rebounds and settles on its skin',()=>simulate(world=>{
  world.createCollider(RAPIER.ColliderDesc.cylinder(.02,.34)
    .setTranslation(0,rice.surface-.02,0).setRestitution(rice.restitution));
  const body=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0,rice.surface+rice.radius,0));
  world.createCollider(RAPIER.ColliderDesc.ball(rice.radius).setRestitution(rice.restitution),body);
  body.setLinvel({x:0,y:pluck(.8).jumpSpeed,z:0},true);
  let highest=0, descending=false, rebound=false;
  for (let i=0;i<360;i++) {
    advance(world,body);
    highest=Math.max(highest,body.translation().y);
    if (body.linvel().y<-.4) descending=true;
    if (descending && body.linvel().y>.3) rebound=true;
  }
  assert.ok(highest>rice.surface+.17 && rebound);
  assert.ok(Math.abs(body.translation().y-rice.surface-rice.radius)<.006);
}));
test('a released panel rests on the receiver slot',()=>simulate(world=>{
  assert.equal(fitsSlot({x:.7,z:.43}),false);
  world.createCollider(RAPIER.ColliderDesc.cuboid(.105,.0225,.28).setTranslation(slot.x,slot.top-.0225,slot.z));
  const body=world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(.8,.72,.43).lockRotations());
  const collider=world.createCollider(RAPIER.ColliderDesc.cuboid(.042,slot.panelHalfHeight,.225),body);
  body.setNextKinematicTranslation({x:slot.x,y:.72,z:slot.z});
  advance(world,body);
  body.setBodyType(RAPIER.RigidBodyType.Dynamic,true);
  body.setLinvel({x:0,y:0,z:0},true);
  for (let i=0;i<240;i++) advance(world,body);
  let contacts=0;
  world.contactPairsWith(collider,()=>contacts++);
  assert.ok(contacts && fitsSlot(body.translation()));
  assert.ok(Math.abs(body.translation().y-slot.top-slot.panelHalfHeight)<.006);
}));

test('all five 3D entries override the previous labs',()=>{
  const src=readFileSync(new URL('../app/labs/index.js',import.meta.url),'utf8');
  for (const key of Object.keys(observations)) {
    assert.ok(src.split('\n').some(line=>line.includes("'g3-2-sound/"+key+"'") && line.includes("mode: '3D'")));
  }
  assert.ok(src.indexOf('...soundUnit3DLabs')>src.indexOf('...benchLessons'));
});
const required = {
  vibrate:['Skin','Rice0','Rice11','Bar0','Bar2','String0','Mallet'],
  volume:['Ruler','Section11','Lamp0','Lamp7','Wave2'], pitch:['Ruler','Section11','Bar0','Bar1','Bar2'],
  medium:['SiteWood','SiteWater','SiteAir','Probe'], noise:['Slot','Meter',...Object.keys(panels).map(k=>'Panel'+k)],
};
for (const [quest,parts] of Object.entries(required)) test(quest+' ships a complete GLB',()=>{
  const b=readFileSync(new URL('../public/models/g3-sound-'+quest+'.glb',import.meta.url));
  assert.equal(b.toString('ascii',0,4),'glTF');
  assert.equal(b.readUInt32LE(4),2);
  assert.equal(b.readUInt32LE(8),b.length);
  const gltf=JSON.parse(b.toString('utf8',20,20+b.readUInt32LE(12)));
  for (const id of parts) assert.ok(gltf.nodes.some(n=>n.name===id),id);
  const tray=gltf.nodes.find(n=>n.name==='Tray');
  assert.ok(tray.translation[1]-tray.scale[1]/2>=.01-1e-8);
  assert.ok(gltf.materials.every(m=>m.pbrMetallicRoughness.metallicFactor<=.45));
});
