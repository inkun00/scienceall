import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import RAPIER from '@dimforge/rapier3d-compat';
import { initializePhysics } from '../app/physics/piston3d.js';
import {
  areaCount, buoyancy, density, eggModel, evaporate, hull, initialRecord, isComplete, landCells, hydrometerLift, hydrometerMass,
  mudflatScore, nearestSite, scanTiles, shores, tideAt, pinwheelAngularSpeed,
} from '../app/physics/earthSeaUnit3d.js';

const quests = ['surface','area','salt','coast','tides','mudflat'];
test('wind is observed over both land and sea',()=>{
  const sites=[['Land',-.87,-.1],['Sea',.87,-.1]];
  assert.equal(pinwheelAngularSpeed(nearestSite(0,0,sites,.27)),0);
  assert.equal(pinwheelAngularSpeed('Land',0),0);
  assert.equal(pinwheelAngularSpeed('Sea',2),2*pinwheelAngularSpeed('Sea',1));
  for (const [k,x,z] of sites) assert.ok(pinwheelAngularSpeed(nearestSite(x,z,sites,.27))>0,k);
  assert.equal(isComplete('surface',{seen:['Land','Sea']}),true);
});

test('the scanner visits 100 equal-area tiles and revisiting cannot increase the total',()=>{
  const cells=Array.from({length:100},(_,i)=>scanTiles(.28+(i%10-4.5)*.12,(Math.floor(i/10)-4.5)*.12)).flat();
  assert.deepEqual(areaCount(cells),{land:29,sea:71,surveyed:100});
  assert.deepEqual(scanTiles(-2,-2),[]);
  assert.equal(isComplete('area',{cells,seen:['BlockLand','BlockSea']}),true);
});

test('equal volume samples leave different masses of crystals after evaporation',()=>{
  assert.equal(evaporate('Fresh',1).crystals,0);
  assert.equal(evaporate('Salt',0).crystals,0);
  assert.ok(Math.abs(evaporate('Salt',1).crystals-20*1.025*.035)<1e-9);
  assert.equal(evaporate('Salt',1).water,0);
  const y=.425-.13;
  assert.ok(hydrometerLift(y,.425,density('Fresh')) < hydrometerMass*9.81);
  assert.ok(hydrometerLift(y,.425,density('Salt')) > hydrometerMass*9.81);
  assert.ok(evaporate('Fresh',.5).water<evaporate('Fresh',0).water);
});

test('the drone survey and four correctly placed pins are required',()=>{
  const seen=Object.keys(shores);
  assert.equal(isComplete('coast',{seen}),false);
  assert.equal(isComplete('coast',{seen:[...seen,...seen.map(k=>'Pin'+k)]}),true);
  assert.ok(shores.Cliff[2]>shores.Beach[2]);
});

test('tide direction follows the change in level, not simply the height',()=>{
  for (const h of [1,3,7,10,14,22]) {
    assert.equal(tideAt(h).direction,tideAt(h+.001).level>tideAt(h).level?'밀물':'썰물');
  }
  assert.equal(tideAt(0).direction,'멈춤');
  assert.ok(Math.abs(tideAt(0).level-tideAt(12.42).level)<1e-8);
  assert.equal(isComplete('tides',{readings:[tideAt(3),tideAt(9)]}),true);
});

test('mudflat observations and cleanup count unique items; old 2D state starts fresh',()=>{
  assert.deepEqual(mudflatScore(['Crab','Crab'],[0,0,1]),{biodiversity:1,cleaned:2,ready:false});
  assert.equal(mudflatScore(['Crab','Worm','Clam'],[0,1,2]).ready,true);
  for (const q of quests) assert.equal(isComplete(q,initialRecord(q,{ready:true})),false);
});

function stepWorld(world,bodies,count,forces=()=>{}) {
  for (let i=0;i<count;i++) {
    for (const body of bodies) {
      body.resetForces(true);
      body.resetTorques(true);
    }
    forces(i);
    world.step();
  }
}

test('Rapier boat follows rising and falling water, settling at its displaced-volume draft',async()=>{
  await initializePhysics();
  const world=new RAPIER.World({x:0,y:-9.81,z:0});
  try {
    const boat=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0,.5,0).setLinearDamping(2.8));
    world.createCollider(RAPIER.ColliderDesc.cuboid(.26,hull.height/2,.12).setMass(hull.mass),boat);
    for (const hour of [0,6,12,18,24]) {
      const t=tideAt(hour);
      stepWorld(world,[boat],420,()=>{
        const y=buoyancy(boat.translation().y,t.level,hull.height,hull.volume,density('Salt'));
        boat.addForce({x:0,y,z:0},true);
      });
      assert.ok(Math.abs(boat.translation().y-t.boatY)<.006);
    }
  } finally { world.free(); }
});

test('Rapier egg rests on the freshwater floor and floats in seawater',async()=>{
  await initializePhysics();
  const world=new RAPIER.World({x:0,y:-9.81,z:0});
  try {
    world.createCollider(RAPIER.ColliderDesc.cuboid(1,.01,.5).setTranslation(0,-.01,0));
    const bodies=['Fresh','Salt'].map((_,i)=>{
      const body=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(i*.5,.45,0).setLinearDamping(2.8).lockRotations());
      world.createCollider(RAPIER.ColliderDesc.cuboid(.077,.10,.077).setMass(eggModel.volume*eggModel.density),body);
      return body;
    });
    stepWorld(world,bodies,1200,()=>bodies.forEach((b,i)=>{
      const y=buoyancy(b.translation().y,.425,eggModel.height,eggModel.volume,density(i?'Salt':'Fresh'),true);
      b.addForce({x:0,y,z:0},true);
    }));
    assert.ok(Math.abs(bodies[0].translation().y-.10)<.01);
    assert.ok(bodies[1].translation().y>.325 && bodies[1].translation().y<.425);
  } finally { world.free(); }
});

test('Rapier litter hits the floor inside the open collection bin',async()=>{
  await initializePhysics();
  const world=new RAPIER.World({x:0,y:-9.81,z:0});
  try {
    for(const [x,y,z,w,h,d] of [[0,.065,0,.48,.03,.46],[-.225,.17,0,.03,.24,.46],
      [.225,.17,0,.03,.24,.46],[0,.17,-.215,.42,.24,.03],[0,.17,.215,.42,.24,.03]]) {
      world.createCollider(RAPIER.ColliderDesc.cuboid(w/2,h/2,d/2).setTranslation(x,y,z));
    }
    const body=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0,.6,0));
    const collider=world.createCollider(RAPIER.ColliderDesc.cuboid(.07,.04,.06),body);
    stepWorld(world,[body],180);
    let contacts=0;
    world.contactPairsWith(collider,()=>contacts++);
    assert.ok(contacts>0);
    assert.ok(Math.abs(body.translation().y-.12)<.01);
  } finally { world.free(); }
});

test('all quests override the former 2D registry entries',()=>{
  const src=readFileSync(new URL('../app/labs/index.js',import.meta.url),'utf8');
  for(const q of quests) {
    assert.ok(src.split('\n').some(line=>line.includes("'g3-2-earth-sea/"+q+"'") && line.includes("mode: '3D'")));
  }
  assert.ok(src.indexOf('...earthSeaUnit3DLabs')>src.indexOf('...secondGrade3MoreLabs'));
});

for(const q of quests) test(q+' has a valid GLB with its interactive apparatus',()=>{
  const b=readFileSync(new URL('../public/models/g3-earth-'+q+'.glb',import.meta.url));
  assert.equal(b.toString('ascii',0,4),'glTF');
  assert.equal(b.readUInt32LE(4),2);
  assert.equal(b.readUInt32LE(8),b.length);
  const gltf=JSON.parse(b.toString('utf8',20,20+b.readUInt32LE(12)));
  const names=gltf.nodes.map(n=>n.name);
  const required={surface:['Globe','ProbeLand','ProbeSea','RotorLand','RotorSea'],area:['Scanner','BlockLand','BlockSea'],
    salt:['Dropper','CupFresh','CupSalt','EggFresh','EggSalt','MeterFresh','MeterSalt','Crystals'],coast:['Drone',...Object.keys(shores).map(k=>'Pin'+k)],
    tides:['Boat','Water'],mudflat:['Loupe','Bin','Litter0','Litter1','Litter2','Bird']};
  for(const name of required[q]) assert.ok(names.includes(name),name);
  if(q==='area') for(let i=0;i<100;i++) {
    const tile=gltf.nodes.find(n=>n.name==='Tile'+i);
    const mat=gltf.meshes[tile.mesh].primitives[0].material;
    assert.equal(gltf.materials[mat].name,landCells[i]?'land':'sea');
  }
  assert.ok(gltf.materials.every(m=>(m.pbrMetallicRoughness.metallicFactor??1)<=.45));
});
