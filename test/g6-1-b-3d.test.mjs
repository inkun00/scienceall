import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import RAPIER from '@dimforge/rapier3d-compat';
import {initializePhysics} from '../app/physics/piston3d.js';
import * as s from '../app/physics/g6Term1BUnit3d.js';

const close=(a,b,eps=1e-7)=>assert.ok(Math.abs(a-b)<eps,`${a} vs ${b}`);
test('each slide has its own focus plane',()=>{
  for(const [i,focus] of [[0,.35],[1,.72]]){
    close(s.clarity(i,focus),1);assert.ok(s.clarity(1-i,focus)<.1);
  }
});
test('equal starting volumes diverge under root uptake',()=>{
  close(s.waterLevel(false,0),100);close(s.waterLevel(true,0),100);
  close(s.waterLevel(false,5),64);close(s.waterLevel(true,5),99);
});
test('the dye front rises with the square root of time up to the cut surface',()=>{
  close(s.capillaryHeight(0),0);close(s.capillaryHeight(1.25),.30);close(s.capillaryHeight(8),.60);
});
test('condensation accumulates only on the leafy sample cover',()=>{
  close(s.dropletCount(true,0),0);close(s.dropletCount(true,2.5),15);
  close(s.dropletCount(true,8),32);close(s.dropletCount(false,8),0);
});
test('sections show successive development of ovary and ovule',()=>{
  assert.deepEqual([0,1,2].map(s.flowerSection),['암술 속 밑씨','자라는 열매 속 어린 씨','익은 열매 속 씨']);
});
test('horizontal projection of the gnomon points away from the Sun',()=>{
  const [am,noon,pm]=[8,12,16].map(hour=>s.sunPath(hour));
  assert.ok(am.shadowX<0 && noon.shadowZ<0 && pm.shadowX>0);
  close(noon.altitude,53);close(am.shadowZ,noon.shadowZ);close(noon.shadowX,0);close(am.length,pm.length);assert.ok(am.length>noon.length);
  for(const p of [am,noon,pm]){
    close(p.length,.30/Math.tan(p.altitude*Math.PI/180));
    close(p.shadowX,-.30*p.x/p.y);close(p.shadowZ,-.30*p.z/p.y);
  }
});
test('northern stars turn slightly more than a quarter turn in six solar hours',()=>{
  close(s.starAngle(0),0);close(s.starAngle(3),45.1232062);close(s.starAngle(6),90.2464124);
});
test('eastward rotation carries a village across the terminator',()=>{
  [1,0,0,0,1].forEach((light,i)=>close(s.illuminance(i*90),light));
});
test('nightward rays point radially outward in season order',()=>{
  for(let i=-4;i<8;i++){
    const p=s.orbitPhase(i*Math.PI/2),j=(i+4)%4;
    assert.equal(p.sky,['사자자리','백조자리','페가수스자리','오리온자리'][j]);
    const [x,,z]=s.mounts.orbit['Station'+j];close(p.x,x/.65);close(p.z,z/.65);
  }
});

for(const [id,socket] of [['Slide0',s.mounts.cells.Slide0],['Earth',s.mounts.orbit.Station2]]){
  test('Rapier drop settles on the intended support: '+id,async()=>{
    await initializePhysics();
    const world=new RAPIER.World({x:0,y:-9.81,z:0});
    try{
      world.timestep=1/120;
      const [x,y,z,base]=socket;
      world.createCollider(RAPIER.ColliderDesc.cuboid(.20,.025,.17).setTranslation(x,y-.025,z));
      const body=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(x,y+.20+base,z).lockRotations());
      const shape=s.contactShape(id,base);
      world.createCollider(shape.radius?RAPIER.ColliderDesc.ball(shape.radius):RAPIER.ColliderDesc.cuboid(...shape.half),body);
      for(let step=0;step<240;step++){body.resetForces(true);body.resetTorques(true);world.step();}
      const p=body.translation();close(p.y,y+base,.006);close(p.x,x,.002);close(p.z,z,.002);
      close(body.linvel().y,0,.015);
    } finally {world.free();}
  });
}
const nodesByQuest={
  cells:['Stage','Monitor','Slide0','Slide1','Focus'],roots:['Plant0','Plant1','Water0','Water1'],
  stems:['Beaker','Stem','Lens','Dye5'],leaves:['Cover0','Cover1','Branch0','Branch1'],
  'flower-fruit':['Stage','Specimen0','Specimen1','Specimen2'],'sun-path':['Time','Shadow','Sun'],
  'star-path':['Time','Polaris','Sky'],'day-night':['Lamp','Globe','Village'],
  orbit:['Earth','Station0','Station3','Chart0','Chart3'],
};
test('all nine GLBs expose the required apparatus and replace the upper-grade lab',()=>{
  const read=(path)=>readFileSync(new URL(path,import.meta.url));
  const index=read('../app/labs/index.js').toString();
  assert.match(index,/function g6Term1BEntry[\s\S]*?mode: '3D'/);
  assert.ok(index.indexOf('...g6Term1BLabs')>index.indexOf('...upperLabs'));
  for(const [q,names] of Object.entries(nodesByQuest)){
    const plant=['cells','roots','stems','leaves','flower-fruit'].includes(q);
    assert.ok(index.includes("'g6-1-"+(plant?'plant-structures':'earth-motion')+'/'+q+"': g6Term1BEntry('"+q+"'"));
    const data=read('../public/models/g6-'+(plant?'plant':'earth')+'-'+q+'.glb');
    assert.equal(data.toString('ascii',0,4),'glTF');assert.equal(data.length,data.readUInt32LE(8));
    const doc=JSON.parse(data.subarray(20,20+data.readUInt32LE(12)));
    const nodes=new Map(doc.nodes.map(n=>[n.name,n]));
    for(const name of names) assert.ok(nodes.has(name),q+'/'+name);
    const tray=nodes.get('Tray');assert.ok(tray.translation[1]-tray.scale[1]/2>=.012);
    assert.ok(doc.materials.every(m=>m.pbrMetallicRoughness.metallicFactor<=.45));
    const entries=s.lessons[q][2].map(()=> '관찰 완료');
    assert.equal(s.record(q,{entries}).ready,false);
    if(plant){
      const evidence=entries.map((_,i)=>s.plantReading(q,i));
      assert.equal(s.record(q,{entries:evidence}).ready,!['leaves','cells'].includes(q));
      assert.equal(s.record(q,{entries:entries.map((_,i)=>s.plantReading(q,i,100)),starch:'청람색 / 황갈색'}).ready,true);
    }
    assert.ok(!s.record(q,{entries:entries.slice(1),ready:true}).ready);
  }
});

test('old shadow readings are preserved separately from equinox measurements',()=>{
  const entries=['서쪽 · 74 cm','북쪽 · 14 cm','동쪽 · 74 cm'];
  const saved=s.record('sun-path',{entries,ready:true});
  assert.equal(saved.ready,false);
  assert.deepEqual(saved.legacyEntries,entries);
  assert.deepEqual(saved.entries,['','','']);
});
