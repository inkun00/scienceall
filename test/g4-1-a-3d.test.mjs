import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import RAPIER from '@dimforge/rapier3d-compat';
import { initializePhysics } from '../app/physics/piston3d.js';
import { lessons,record,poles,ironForce,barForce,compassTarget,needleTorque,doorStep,phaseFor,
  freezingReading,vaporTrial,condensed,collectorTrial } from '../app/physics/g4Term1AUnit3d.js';

const origin={x:0,y:0,z:0}, dt=1/120;
test('only iron responds through the nonmagnetic screen, in proportion to mass',()=>{
  const tip={x:.3,y:0,z:0};
  for(const id of ['Can','Wood','Button'])assert.deepEqual(ironForce(id,1,origin,tip),origin);
  const f=ironForce('Clip',1,origin,tip).x;
  assert.ok(f>0 && ironForce('Screw',2,origin,tip).x===2*f);
  assert.ok(ironForce('Clip',1,origin,{...tip,x:.6}).x<f*.27);
});
test('the two pole faces attract clips more strongly than the centre',()=>{
  const tips=poles(origin);
  for(const tip of tips) {
    const above={...tip,y:.08};
    assert.ok(Math.abs(ironForce('Clip0',1,above,tip).y)>Math.abs(ironForce('Clip0',1,{...origin,y:.08},tip).y));
  }
  assert.equal(tips[0].sign,-tips[1].sign);
});
test('bar orientation reverses force and a local field turns the needle',()=>{
  const b={...origin,x:.6};
  assert.ok(barForce(origin,b,1).x>0);
  assert.ok(barForce(origin,{...b,angle:Math.PI},1).x<0);
  assert.equal(Math.abs(compassTarget(origin,[])),0);
  assert.ok(Math.abs(needleTorque(0,compassTarget(origin,[b]),0))>1);
});
test('a magnetic catch holds against wind and yields to a pull',()=>{
  for(const [material,action,open] of [['Magnet','wind',false],['Magnet','pull',true],
    ['Plate','wind',false],['Wood','wind',true],['Rubber','wind',true]]) {
    let state={};
    for(let i=0;i<120;i++)state=doorStep(state,material,action,dt);
    assert.equal(state.opening>.12,open);
  }
});
test('the specimens classify the water inside each apparatus',()=>{
  assert.deepEqual(phaseFor,{Ice:'Solid',Beaker:'Liquid',Kettle:'Gas'});
});
test('freezing expands the same mass of water',()=>{
  const liquid=freezingReading(false),ice=freezingReading(true);
  assert.equal(ice.g,liquid.g);assert.equal(liquid.mL,100);assert.equal(Math.round(ice.mL),109);
});
test('the beaker boils and the cloth loses moisture below boiling',()=>{
  let s={temperature:100};
  for(let i=0;i<120;i++)s=vaporTrial(s,dt);
  assert.ok(s.bubbling && s.beaker<100 && s.wet<20);
  assert.ok(Math.abs(s.beaker+s.wet+s.vapor-120)<1e-8);
});
test('condensate accumulates only below the dew point',()=>{
  assert.ok(condensed(4,2)>condensed(4,1));assert.equal(condensed(32,2),0);
});
test('a slope delivers condensed water into the cup over an equal trial',()=>{
  for(const lid of ['Flat','Slope','Hole']){
    let s={};
    for(let i=0;i<720;i++)s=collectorTrial(s,lid,dt*4);
    assert.equal(s.cup>0,lid==='Slope');
    assert.ok(Math.abs(s.pool+s.mist+s.film+s.cup+s.spill+s.drop-20)<1e-7);
  }
});

async function simulate(gravity,run) {
  await initializePhysics();
  const world=new RAPIER.World({x:0,y:gravity,z:0});world.timestep=dt;
  try {run(world);} finally {world.free();}
}
function advance(world,b,count,force) {
  for(let i=0;i<count;i++) {
    b.resetForces(true);b.resetTorques(true);
    if(force)b.addForce(force(b.translation()),true);
    world.step();
  }
}
test('Rapier moves iron towards a pole and repels a like pole',()=>simulate(0,w=>{
  for(const iron of [true,false]) {
    const b=w.createRigidBody(RAPIER.RigidBodyDesc.dynamic());
    w.createCollider(RAPIER.ColliderDesc.ball(.02).setMass(.1),b);
    const pole={...origin,x:.6,angle:Math.PI};
    advance(w,b,16,p=>iron?ironForce('Clip',.1,p,pole):barForce(p,pole,.1));
    assert.equal(Math.sign(b.translation().x),iron?1:-1);
    w.removeRigidBody(b);
  }
}));
test('a bead formed on the cold outer wall falls onto the tray',()=>simulate(-9.81,w=>{
  const r=.009, b=w.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(.20,.42,0));
  w.createCollider(RAPIER.ColliderDesc.ball(r),b);
  w.createCollider(RAPIER.ColliderDesc.cuboid(1,.04,1));
  assert.ok(condensed(4,3)>.013);b.setBodyType(RAPIER.RigidBodyType.Dynamic,true);
  advance(w,b,100);assert.ok(Math.abs(b.translation().y-.049)<.005);
}));
test('Rapier cylinders rest on the scale with equal sample weight and expanded ice volume',()=>simulate(-9.81,w=>{
  w.createCollider(RAPIER.ColliderDesc.cuboid(1,.04,1));
  const radius=.025, heights=[];
  for(const frozen of [false,true]) {
    const {g,mL}=freezingReading(frozen), half=mL*1e-6/(2*Math.PI*radius**2);
    const b=w.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(frozen?.2:-.2,.22,0).lockRotations());
    w.createCollider(RAPIER.ColliderDesc.cylinder(half,radius).setMass(g/1000),b);
    advance(w,b,120);assert.ok(Math.abs(b.mass()*1000-100)<.001);
    heights.push(b.translation().y);
  }
  assert.ok(heights[1]>heights[0]+.002);
}));
const registry=readFileSync(new URL('../app/labs/index.js',import.meta.url),'utf8');
const parts=[['Magnet','Paper','Basket','Clip','Screw','Can','Button','Wood'],
  ['Magnet','Mark0','Mark1',...Array.from({length:8},(_,i)=>'Clip'+i)],['Compass','Needle','BarA','BarB'],
  ['Door','Handle','Fan','Magnet','Plate','Wood','Rubber'],['Ice','Beaker','Kettle','Solid','Liquid','Gas'],
  ['Reference','Sample','SampleFill','Scale','Switch'],['Cloth','Probe','Heater','Beaker'],
  ['Cold','Warm','Probe'],['Dish','Cup','Slope','Hole','Flat']];
for(const [i,[id,lesson]] of Object.entries(lessons).entries()){
  test(id+' has a complete GLB, a 3D registry entry and evidence-based completion',()=>{
    const unit=i<4?'magnets':'water-states', prefix=i<4?'mag':'water';
    assert.ok(registry.includes("'g4-1-"+unit+'/'+id+"': term1Entry('"+id+"'"));
    assert.match(registry,/const term1Entry[^;]+mode: '3D'/);
    assert.ok(registry.indexOf('...term1Labs')>registry.indexOf('...upperLabs'));
    const bytes=readFileSync(new URL('../public/models/g4-'+prefix+'-'+id+'.glb',import.meta.url));
    assert.equal(bytes.toString('ascii',0,4),'glTF');assert.equal(bytes.readUInt32LE(8),bytes.length);
    const doc=JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12)));
    for(const name of parts[i])assert.ok(doc.nodes.some(n=>n.name===name),name);
    const tray=doc.nodes.find(n=>n.name==='Tray');
    assert.ok(tray.translation[1]-tray.scale[1]/2>=.012);
    assert.ok(doc.materials.every(m=>m.pbrMetallicRoughness.metallicFactor<=.45));
    const entries={};
    for(const key of Object.keys(lesson[2])) {
      assert.equal(record(id,{ready:true,entries}).ready,false);entries[key]='관찰함';
    }
    assert.equal(record(id,{entries}).ready,true);
  });
}
