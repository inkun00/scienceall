import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import RAPIER from '@dimforge/rapier3d-compat';
import { initializePhysics } from '../app/physics/piston3d.js';
import { community, immunity, initialRecord, lessons, placeTool, residue, rub, turnWater } from '../app/physics/healthUnit3d.js';

test('both cause cards and the vaccination observation are required', () => {
  let s = initialRecord('infection',{ready:true});
  assert.equal(placeTool('infection',s,'Flu','Other'),s);
  s = placeTool('infection',s,'Flu','Infectious');
  s = placeTool('infection',s,'Allergy','Other');
  assert.equal(s.ready,false);
  assert.equal(initialRecord('infection',{...s,vaccinated:true}).ready,true);
  assert.ok(immunity(true).defense > immunity(false).defense);
  assert.ok(immunity(true).spread > 0 && immunity(true).spread < immunity(false).spread);
});

test('each distinct festival sign increases care and reduces model spread', () => {
  const q = 'community-impact';
  let s = initialRecord(q);
  for (const [id,[,site]] of Object.entries(lessons[q].items)) {
    const before = community(s.placed);
    assert.equal(s.ready,false);
    s = placeTool(q,s,id,site);
    assert.deepEqual(placeTool(q,s,id,site),s);
    assert.ok(community(s.placed).care > before.care);
    assert.ok(community(s.placed).spread < before.spread);
  }
  assert.equal(s.ready,true);
});

test('each route accepts its corresponding prevention tool', () => {
  let s = initialRecord('routes');
  for (const [id,[,correct]] of Object.entries(lessons.routes.items)) {
    for (const site of Object.keys(lessons.routes.sites).filter(x => x !== correct))
      assert.equal(placeTool('routes',s,id,site),s);
    assert.equal(s.ready,false);
    s = placeTool('routes',s,id,correct);
  }
  assert.equal(s.ready,true);
});

test('soap requires active rubbing as well as the two other habits', () => {
  let s = initialRecord('habits',{ready:true,placed:['Soap','unknown']});
  assert.deepEqual(placeTool('habits',s,'Soap','Sink').placed,[]);
  assert.equal(residue(0,0),1);
  assert.ok(residue(10,10)<residue(10,2) && residue(10,2)<residue(5,2));
  s = placeTool('habits',s,'Sleeve','Cough');
  s = placeTool('habits',s,'Towel','Shelf');
  assert.equal(rub(s,30,15).seconds,0);
  s = turnWater(s);
  assert.equal(rub(s,30,0).ready,false);
  s = rub(s,29,15);
  assert.equal(s.ready,false);
  s = rub(s,1,1);
  assert.equal(s.ready,false);
  s = turnWater(s);
  assert.equal(s.ready,true);
  assert.deepEqual(initialRecord('habits',s),s);
});

async function simulate(run) {
  await initializePhysics();
  const world = new RAPIER.World({x:0,y:-9.81,z:0});
  world.timestep = 1/120;
  try { run(world); } finally { world.free(); }
}

function advance(world,body,count) {
  for (let i=0; i<count; i++) {
    body.resetForces(true);
    body.resetTorques(true);
    world.step();
  }
}

test('released flu token comes to rest inside the infectious bin', () => simulate(world => {
  const x = -.78, z = -.16;
  const floor = world.createCollider(RAPIER.ColliderDesc.cuboid(.325,.012,.35).setTranslation(x,.068,z-.12));
  const token = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(x,.39,z).lockRotations());
  const shape = world.createCollider(RAPIER.ColliderDesc.cuboid(.105,.03,.085),token);
  advance(world,token,160);
  let landed = false;
  world.contactPair(shape,floor,m => { landed ||= m.numSolverContacts()>0; });
  assert.ok(landed);
  assert.ok(Math.abs(token.translation().y-.11)<.005);
  assert.deepEqual(placeTool('infection',initialRecord('infection'),'Flu','Infectious').placed,['Flu']);
}));

test('a loosened fluorescent particle drops and moves along the basin', () => simulate(world => {
  const germ = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(-.92,.32,-.16));
  world.createCollider(RAPIER.ColliderDesc.ball(.012),germ);
  world.createCollider(RAPIER.ColliderDesc.cuboid(.325,.012,.35).setTranslation(-.92,.068,-.28));
  advance(world,germ,12);
  assert.ok(Math.abs(germ.translation().y-.32)<.001);
  germ.setBodyType(RAPIER.RigidBodyType.Dynamic,true);
  germ.setLinvel({x:0,y:-.08,z:.32},true);
  advance(world,germ,15);
  assert.ok(germ.translation().y<.25 && germ.translation().z>-.13);
  advance(world,germ,60);
  assert.ok(Math.abs(germ.translation().y-.092)<.004);
}));

const registry = readFileSync(new URL('../app/labs/index.js',import.meta.url),'utf8');
for (const [quest,lesson] of Object.entries(lessons)) {
  test(quest+' registers its 3D lab and contains all interactive parts', () => {
    assert.ok(registry.split('\n').some(line => line.includes("'g3-2-health/"+quest+"'") && line.includes("mode: '3D'")));
    assert.ok(registry.indexOf('...healthUnit3DLabs')>registry.indexOf('...benchLessons'));
    const data = readFileSync(new URL('../public/models/g3-health-'+quest+'.glb',import.meta.url));
    assert.equal(data.toString('ascii',0,4),'glTF');
    assert.equal(data.readUInt32LE(4),2);
    assert.equal(data.readUInt32LE(8),data.length);
    const doc = JSON.parse(data.toString('utf8',20,20+data.readUInt32LE(12)));
    const parts = new Map(doc.nodes.map(n => [n.name,n]));
    for (const id of [...Object.keys(lesson.items),...Object.keys(lesson.sites)]) assert.ok(parts.has(id),id);
    if (quest==='habits') for (let i=0; i<24; i++) assert.ok(parts.has('Germ'+i));
    const tray = parts.get('Tray');
    assert.ok(tray.translation[1]-tray.scale[1]/2>=.012);
    assert.ok(doc.materials.every(m => m.pbrMetallicRoughness.metallicFactor<=.45));
  });
}
