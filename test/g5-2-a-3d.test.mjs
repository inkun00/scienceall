import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import RAPIER from '@dimforge/rapier3d-compat';
import { initializePhysics } from '../app/physics/piston3d.js';
import * as s from '../app/physics/g5Term2AUnit3d.js';

const complete=(q,indices)=>indices.reduce((v,i)=>s.observe(q,v,i),s.record(q));
test('mesh opening selects by particle diameter',()=>{
  for(const [mesh,expected] of [['Fine',[true,false,false]],['Coarse',[true,true,false]]])
    assert.deepEqual(s.grainRadii.map(r=>s.passesMesh(r,mesh)),expected);
  const coarse=s.observe('sieve',{},0,{sand:8,gravel:0});
  assert.equal(coarse.ready,false);
  assert.ok(s.observe('sieve',coarse,1,{sand:4,gravel:0}).ready);
});
test('only iron within range accelerates toward the magnet',()=>{
  const delta={x:.1,y:.1,z:0},rest={x:0,y:0,z:0};
  assert.ok(s.magneticForce(true,delta,rest,.08).x>0);
  assert.deepEqual(s.magneticForce(false,delta,rest,.08),rest);
  assert.deepEqual(s.magneticForce(true,{...delta,x:.8},rest,.08),rest);
  assert.ok(complete('magnet-sort',[2,0,3,1]).ready);
  assert.ok(!complete('magnet-sort',[0,0,0,0]).ready);
});
test('the denser lower layer exits into its own cup first',()=>{
  assert.ok(s.liquids[0].density>s.liquids[1].density);
  assert.equal(complete('layers',[1]).entries[1],'');
  assert.deepEqual(complete('layers',[0,1]).entries,['물 60 mL','식용유 40 mL']);
});
test('filtering retains sand and evaporation recovers the dissolved salt',()=>{
  for(let stage=0;stage<=3;stage++) {
    const a=s.separation(stage);
    assert.equal(a.drySalt+a.dissolved,8);
    assert.equal(a.sandOnPaper+a.sandInCup,12);
    if(stage>0) assert.equal(a.water+a.evaporated,50);
  }
  assert.equal(s.separation(2).sandOnPaper,12);
  assert.equal(s.separation(3).drySalt,8);
  assert.ok(!complete('salt-sand',[0,2]).ready);
  assert.ok(complete('salt-sand',[0,1,2]).ready);
});
test('finer layers reduce turbidity while dissolved material passes through',()=>{
  const a=[0,1,2].map(s.filtering);
  assert.ok(a[2].turbidity<a[1].turbidity && a[1].turbidity<a[0].turbidity);
  assert.deepEqual(a.map(v=>v.dissolved),[2,2,2]);
  assert.ok(complete('clean-water',[2,0,1]).ready);
});
test('each instrument must sample all three sites',()=>{
  assert.match(s.weather(0,0),/23 °C/);
  assert.match(s.weather(1,1),/서풍 3.1/);
  assert.match(s.weather(2,2),/0.8 mm/);
  assert.ok(!complete('station',[0,3,6]).ready);
  assert.ok(complete('station',Array.from({length:9},(_,i)=>i)).ready);
});
test('dew point and location determine condensation',()=>{
  assert.equal(s.condensate(20,0),null);
  assert.match(s.condensate(18,0),/이슬/);
  assert.match(s.condensate(16,1),/안개/);
  assert.match(s.condensate(10,2),/구름/);
  assert.ok(complete('dew-fog-cloud',[1,2,0]).ready);
});
test('equal net heating and cooling reverse the surface wind',()=>{
  const day=s.breeze(false),night=s.breeze(true);
  assert.ok(day.land>day.sea && night.land<night.sea);
  assert.match(day.direction,/해풍/);assert.match(night.direction,/육풍/);
  assert.ok(complete('sea-breeze',[0,1]).ready);
});
test('western low-pressure town has the greater cloud cover',()=>{
  assert.ok(s.pressure(0).hPa<s.pressure(1).hPa);
  assert.ok(s.pressure(0).cloud>s.pressure(1).cloud);
  assert.ok(complete('pressure-map',[1,0]).ready);
});

async function simulate(fn) {
  await initializePhysics();
  const world=new RAPIER.World({x:0,y:-9.81,z:0});
  world.timestep=1/120;
  try {
    world.createCollider(RAPIER.ColliderDesc.cuboid(1,.02,1).setTranslation(0,-.02,0));
    const step=(n,apply)=>{
      for(let i=0;i<n;i++) {
        world.forEachRigidBody(rb=>{rb.resetForces(true);rb.resetTorques(true);});
        apply?.();world.step();
      }
    };
    fn(world,step);
  } finally {world.free();}
}
test('Rapier attracts and lifts iron, leaves plastic, and releases iron under gravity',async()=>{
  await simulate((world,step)=>{
    const pieces=[-.08,.08].map(x=>{
      const rb=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(x,.04,0));
      world.createCollider(RAPIER.ColliderDesc.ball(.03).setMass(.08),rb);return rb;
    });
    step(240,()=>pieces.forEach((rb,i)=>{
      const p=rb.translation();
      rb.addForce(s.magneticForce(i===0,{x:-p.x,y:.24-p.y,z:-p.z},rb.linvel(),rb.mass()),true);
    }));
    assert.ok(pieces[0].translation().y>.22 && Math.abs(pieces[0].translation().x)<.01);
    assert.ok(pieces[1].translation().y<.04 && pieces[1].translation().x>.07);
    step(240);
    assert.ok(Math.abs(pieces[0].translation().y-.03)<.005);
  });
});
test('Rapier mesh bars retain gravel while sand falls through an aperture',async()=>{
  await simulate((world,step)=>{
    for(const [p,half] of s.sieveBars('Coarse'))
      world.createCollider(RAPIER.ColliderDesc.cuboid(...half).setTranslation(p[0],.4+p[1],p[2]));
    const bodies=[.012,.060].map((r,i)=>{
      const rb=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(i?.15:-.15,.64,.05).setCcdEnabled(true));
      world.createCollider(RAPIER.ColliderDesc.ball(r),rb);return rb;
    });
    step(360);
    assert.ok(bodies[0].translation().y<.025);
    assert.ok(bodies[1].translation().y>.40 && bodies[1].translation().y<.48);
    assert.ok(Math.abs(bodies[1].linvel().y)<.025);
  });
});

const manifests={
  sieve:['Coarse','Fine','Sample','Receiver'],'magnet-sort':['Magnet','Iron3','Plastic3','Bin'],
  layers:['Valve','Cup0','Cup1','Oil','Water'],'salt-sand':['Bottle','Paper','Dish','Heater','Crystals'],
  'clean-water':['Column','Gravel','Sand','Cloth','Mud','Beaker'],station:['Thermo','Wind','Rain'],
  'dew-fog-cloud':['Parcel'],'sea-breeze':['Shade','Lamp','Mercury0','Mercury1','Arrow'],'pressure-map':['Barometer'],
};
test('nine GLBs contain the named tools and override the upper-grade registry',()=>{
  const index=readFileSync(new URL('../app/labs/index.js',import.meta.url),'utf8');
  assert.match(index,/function g5Term2AEntry[\s\S]*?mode: '3D'/);
  assert.ok(index.lastIndexOf('...g5Term2ALabs')>index.lastIndexOf('...upperLabs'));
  assert.deepEqual(Object.keys(manifests),Object.keys(s.lessons));
  for(const [i,[q,ids]] of Object.entries(manifests).entries()) {
    const bytes=readFileSync(new URL('../public/models/g5-'+(i<5?'mix-':'wx-')+q+'.glb',import.meta.url));
    assert.equal(bytes.toString('ascii',0,4),'glTF');assert.equal(bytes.length,bytes.readUInt32LE(8));
    const doc=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)));
    const nodes=new Map(doc.nodes.map(n=>[n.name,n]));
    for(const id of ids) assert.ok(nodes.has(id),q+' '+id);
    const tray=nodes.get('Tray');assert.ok(tray.translation[1]-tray.scale[1]/2>=.012);
    assert.ok(doc.materials.every(m=>m.pbrMetallicRoughness.metallicFactor<=.45));
    assert.ok(index.includes("'g5-2-"+(i<5?'mixtures':'weather')+'/'+q+"': g5Term2AEntry('"+q+"'"));
    assert.ok(!s.record(q,{ready:true}).ready);
  }
});
