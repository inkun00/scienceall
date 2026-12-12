import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import RAPIER from '@dimforge/rapier3d-compat';
import { initializePhysics } from '../app/physics/piston3d.js';
import { bedHeight,currentSpeed,grainAcceleration,sedimentStage,eruption,classifyRock,samples,
  shake,fungalGrowth,microscope,matches,record,lessons,pieces,stations } from '../app/physics/g4Term1BUnit3d.js';

test('river bed flattens and the current slows in the basin',()=>{
  assert.ok(bedHeight(-1)>bedHeight(.6));
  assert.equal(bedHeight(.6),bedHeight(1));
  assert.ok(currentSpeed(-1)>currentSpeed(.85));
  assert.equal(sedimentStage(.8,.5),'transport');
  assert.equal(sedimentStage(.8,.03),'deposit');
});
test('eruption volume grows and viscous lava travels more slowly',()=>{
  assert.deepEqual(eruption(0),{volume:0,runout:0});
  assert.ok(eruption(3).volume>eruption(1).volume);
  assert.ok(eruption(3,5).runout<eruption(3,1).runout);
});
test('rock identity uses both grain size and brightness',()=>{
  assert.deepEqual(Object.values(samples).map(traits=>classifyRock(...traits)),['Basalt','Granite','Granite','Basalt']);
  assert.equal(classifyRock(.2,4),null);
});
test('quake amplitude follows strength and changes direction',()=>{
  const t=Math.PI/56;
  assert.equal(shake(t,0),0);
  assert.ok(shake(t,1)>shake(t,.5) && shake(3*t,1)<0);
});
test('humid temperate forest conditions support fungal growth',()=>{
  assert.ok(fungalGrowth(90,22)>fungalGrowth(40,22));
  assert.ok(fungalGrowth(90,22)>fungalGrowth(90,5));
  assert.ok(matches('fungi-cabinet','Damp','Forest'));
});
test('slides resolve at distinct focus settings and magnifications',()=>{
  assert.equal(microscope('Algae',.32).sharp,true);
  assert.equal(microscope('Ciliate',.32).sharp,false);
  assert.deepEqual(microscope('Ciliate',.72,10),{clarity:1,sharp:true,magnification:100});
});
test('bacteria blocks match fermentation, decomposition and hygiene',()=>{
  for(const [id,zone] of [['Ferment','Food'],['Decay','Soil'],['Wash','Sink']])assert.ok(matches('bacteria-cards',id,zone));
  assert.equal(matches('bacteria-cards','Wash','Food'),false);
});
test('fungal, protist and bacterial impacts have distinct scenes',()=>{
  for(const [id,zone] of [['Yeast','Bakery'],['Plankton','Sea'],['Milk','Dairy']])assert.ok(matches('microbe-impacts',id,zone));
  assert.equal(matches('microbe-impacts','Milk','Sea'),false);
});
test('each exhibition booth needs both its evidence board and model',()=>{
  for(const [zone,ids] of Object.entries({Bread:['Loaf','Bubbles'],Filter:['Tank','Breakdown'],Hygiene:['Soap','Study']}))
    for(const id of ids)assert.ok(matches('science-exhibit',id,zone));
  for(const [quest,[,,labels]] of Object.entries(lessons)){
    const entries=Object.fromEntries(Object.keys(labels).map(k=>[k,'관찰']));
    assert.ok(record(quest,{entries}).ready);
    delete entries[Object.keys(entries)[0]];
    assert.equal(record(quest,{entries,ready:true}).ready,false);
  }
});

async function simulate(run){
  await initializePhysics();
  const world=new RAPIER.World({x:0,y:-9.81,z:0});
  world.timestep=1/120;
  try{run(world);}finally{world.free();}
}
test('Rapier carries a grain off the slope and deposits it on the basin floor',()=>simulate(world=>{
  const angle=-Math.atan(.25);
  world.createCollider(RAPIER.ColliderDesc.cuboid(.92/Math.cos(angle),.045,.31)
    .setTranslation(-.32,bedHeight(-.32)-.045,0)
    .setRotation({x:0,y:0,z:Math.sin(angle/2),w:Math.cos(angle/2)}));
  world.createCollider(RAPIER.ColliderDesc.cuboid(1.5,.031,.75).setTranslation(0,.047,0));
  const grain=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(-1,bedHeight(-1)+.02,0));
  world.createCollider(RAPIER.ColliderDesc.ball(.016).setMass(.002),grain);
  const observed=new Set();
  for(let i=0;i<1200;i++){
    grain.resetForces(true);grain.resetTorques(true);
    const x=grain.translation().x,v=grain.linvel().x;
    grain.addForce({x:grain.mass()*grainAcceleration(x,v),y:0,z:0},true);
    observed.add(sedimentStage(x,v));world.step();
  }
  assert.deepEqual([...observed],['erosion','transport','deposit']);
  assert.ok(Math.abs(grain.translation().y-.094)<.012);
}));
test('Rapier rock drops into the granite compartment and comes to rest',()=>simulate(world=>{
  const x=.69;
  assert.ok(matches('rock-samples','B','Granite'));
  world.createCollider(RAPIER.ColliderDesc.cuboid(.35,.012,.24).setTranslation(x,.094,-.23));
  const rock=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(x,.5,-.11).lockRotations());
  world.createCollider(RAPIER.ColliderDesc.cuboid(.125,.07,.09),rock);
  for(let i=0;i<240;i++){rock.resetForces(true);rock.resetTorques(true);world.step();}
  assert.ok(Math.abs(rock.translation().y-.176)<.008);
  assert.ok(Math.abs(rock.translation().x-x)<.01 && Math.abs(rock.linvel().y)<.01);
}));
test('all nine registered 3D labs ship their matching Y-up apparatus',()=>{
  const source=readFileSync(new URL('../app/labs/index.js',import.meta.url),'utf8');
  assert.match(source,/const term1BEntry[\s\S]*?mode: '3D'/);
  assert.match(source,/\.\.\.term1BLabs/);
  assert.equal(Object.keys(lessons).length,9);
  for(const quest of Object.keys(lessons)){
    const land=['river-trail','volcano-model','rock-samples','ground-alert'].includes(quest);
    assert.ok(source.includes("'g4-1-"+(land?'land-change':'small-living-things')+'/'+quest+"': term1BEntry('"+quest+"'"));
    const bytes=readFileSync(new URL('../public/models/g4-'+(land?'land':'bio')+'-'+quest+'.glb',import.meta.url));
    assert.equal(bytes.toString('ascii',0,4),'glTF');assert.equal(bytes.readUInt32LE(8),bytes.length);
    const doc=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)).toString());
    const nodes=new Map(doc.nodes.map(n=>[n.name,n]));
    const tray=nodes.get('Tray');assert.ok(tray.translation[1]-tray.scale[1]/2>=.012);
    assert.ok(doc.materials.every(m=>m.pbrMetallicRoughness.metallicFactor<=.45));
    for(const id of [...Object.keys(pieces[quest]??{}),...Object.keys(stations[quest]??{})])assert.ok(nodes.has(id),quest+'/'+id);
  }
});
