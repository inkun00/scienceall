import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import RAPIER from '@dimforge/rapier3d-compat';
import {initializePhysics} from '../app/physics/piston3d.js';
import * as s from '../app/physics/g6Term2AUnit3d.js';

const close=(a,b,tolerance=1e-7)=>assert.ok(Math.abs(a-b)<tolerance,`${a} vs ${b}`);
const read=path=>readFileSync(new URL(path,import.meta.url));
function model(name){
  const bytes=read('../public/models/g6-'+name+'.glb');
  assert.equal(bytes.toString('ascii',0,4),'glTF');
  assert.equal(bytes.readUInt32LE(4),2);
  assert.equal(bytes.readUInt32LE(8),bytes.length);
  return JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)));
}
test('gnomon projection shortens toward local noon and reverses east-west direction',()=>{
  const [am,noon,pm]=[8,12,16].map(h=>s.sunPath(h));
  assert.ok(noon.length<am.length && am.shadowX<0 && pm.shadowX>0);
  close(am.length,pm.length);
  for(const p of [am,noon,pm]) close(p.length,.30/Math.tan(p.altitude*Math.PI/180));
});
test('solar observation requires horizontal movement and an uncancelled release at an observation tick',()=>{
  const dial=s.createSolarShadowGesture();
  dial.begin(-.78);
  assert.deepEqual(dial.end(),{position:-.78,tick:null});
  dial.begin(-.78);
  assert.equal(dial.move(-.77),-.78);
  assert.deepEqual(dial.end(),{position:-.78,tick:null});
  dial.begin(-.78);
  assert.equal(dial.move(.02),0); // preview snaps but does not finish the gesture
  assert.equal(dial.move(.30),.30);
  assert.deepEqual(dial.end(),{position:.30,tick:null});
  dial.begin(.30);
  assert.equal(dial.move(.02),0);
  assert.deepEqual(dial.end(),{position:0,tick:1});
  dial.begin(0);
  assert.equal(dial.move(.76),.78);
  assert.deepEqual(dial.end(true),{position:0,tick:null});
  assert.equal(dial.end(),null);
  dial.begin(0);
  dial.move(-.5);
  assert.equal(dial.move(-.76),-.78);
  assert.deepEqual(dial.end(),{position:-.78,tick:0});
  dial.begin(-.78);
  dial.move(.78);
  dial.reset();
  assert.equal(dial.end(),null);
});

test('solstice noon altitude and day length at 37.5° N',()=>{
  const seasons=[0,1,2,3].map(i=>s.season(i));
  assert.deepEqual(seasons.map(v=>v.altitude),[52.5,76,52.5,29]);
  close(seasons[0].daylight,12);close(seasons[2].daylight,12);
  assert.ok(seasons[1].daylight>14 && seasons[3].daylight<10);
  close(seasons[1].daylight+seasons[3].daylight,24);
});
test('only a tilted axis changes noon altitude between orbital stations',()=>{
  close(s.season(1,0).altitude,s.season(3,0).altitude);
  close(s.season(1,23.5).altitude-s.season(3,23.5).altitude,47);
});
test('melting preserves substance identity while oxidation and combustion change it',()=>{
  assert.equal(s.materialChange('ice').newSubstance,false);
  for(const sample of ['iron','paper']) assert.equal(s.materialChange(sample).newSubstance,true);
});
test('air gap sustains flame, sealed cover extinguishes, fresh air alone cannot relight',()=>{
  let v=s.freshCandle();
  for(let i=0;i<1200;i++) v=s.stepCandle(v,'ajar',1/120);
  assert.ok(v.lit && v.oxygen<21);
  for(let i=0;i<900;i++) v=s.stepCandle(v,'sealed',1/120);
  assert.ok(!v.lit && v.oxygen>0);
  v=s.stepCandle(v,'open',10);
  assert.ok(!v.lit && v.oxygen>20.99);
});
test('only post-combustion sample crosses both reaction thresholds',()=>{
  const a=s.gasSample(false),b=s.gasSample(true);
  assert.ok(a.water>0 && a.water<b.water && a.co2>0 && a.co2<b.co2);
  assert.deepEqual([a.droplets,a.cloudy,b.droplets,b.cloudy],[false,false,true,true]);
});
test('two clean generators meet the same lighting target with zero operating emissions',()=>{
  const mixed=s.generation(['Fossil','Wind']), clean=s.generation(['Solar','Wind']);
  assert.ok(!s.generation(['Solar']).target && mixed.target && clean.target);
  close(mixed.brightness,clean.brightness);close(mixed.emissions,4.2);close(clean.emissions,0);
});

for(const [asset,station] of [['comb-oxygen-cover',0],['season-daylength',1]]){
  test('Rapier settles a released tool on its GLB support: '+asset,async()=>{
    const doc=model(asset);
    const [x,y,z]=doc.nodes.find(n=>n.name==='Station'+station).translation;
    await initializePhysics();
    const world=new RAPIER.World({x:0,y:-9.81,z:0});
    try {
      world.timestep=1/120;
      s.createSupport(RAPIER,world,{x,y,z});
      const body=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().lockRotations().setTranslation(x,y+.10,z));
      s.createFoot(RAPIER,world,body);
      for(let i=0;i<240;i++){body.resetForces(true);body.resetTorques(true);world.step();}
      close(body.translation().x,x,.002);close(body.translation().z,z,.002);
      close(body.translation().y,y,.006);close(body.linvel().y,0,.02);
    } finally {world.free();}
  });
}
test('all eight labs override upperLabs, load the named apparatus, and require every record',()=>{
  const index=read('../app/labs/index.js').toString();
  assert.match(index,/function g6Term2AEntry[\s\S]*?mode: '3D'/);
  assert.ok(index.indexOf('...g6Term2ALabs')>index.indexOf('...upperLabs'));
  for(const [q,ids] of Object.entries(s.toolsByQuest)){
    const season=['solar-shadow','daylength','heating-angle','axis-tilt'].includes(q);
    const key='g6-2-'+(season?'seasons':'combustion')+'/'+q;
    assert.ok(index.includes("'"+key+"': g6Term2AEntry('"+q+"'"));
    const doc=model((season?'season':'comb')+'-'+q);
    const nodes=new Map(doc.nodes.map(n=>[n.name,n]));
    for(const id of [...ids,...s.stationLabels[q].map((_,i)=>'Station'+i)]) assert.ok(nodes.has(id),key+'/'+id);
    const tray=nodes.get('Tray');
    assert.ok(tray.translation[1]-tray.scale[1]/2>=.012);
    assert.ok(doc.materials.every(m=>m.pbrMetallicRoughness.metallicFactor<=.45));
    const entries=s.lessons[q][2].map(()=> '기록');
    assert.equal(s.record(q,{entries}).ready,q!=='heating-angle');
    assert.ok(!s.record(q,{entries:entries.slice(1),ready:true}).ready);
  }
});

test('unpaired heating notes are preserved without granting a comparison',()=>{
  const old={entries:['왼쪽 24도','오른쪽 22도'],ready:true};
  const value=s.record('heating-angle',old);
  assert.equal(value.ready,false);
  assert.deepEqual(s.record('heating-angle',value).previous,old.entries);
});

test('two released air gaps admit different amounts of air; opening early saves the flame',()=>{
  const sealed=s.stepCandle(s.freshCandle(),'sealed',3);
  const small=s.stepCandle(sealed,.25,10), large=s.stepCandle(sealed,1,10);
  assert.ok(small.lit && large.lit && small.oxygen<large.oxygen);
  assert.ok(s.stepCandle(sealed,'open',5).lit);
});
