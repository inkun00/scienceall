import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import RAPIER from '@dimforge/rapier3d-compat';
import { initializePhysics } from '../app/physics/piston3d.js';
import * as s from '../app/physics/g5Term1BUnit3d.js';

function experiment(q,...actions) {
  return actions.reduce((state,[action,v])=>s.observe(q,state,action,v),s.record(q));
}
const close=(a,b,tolerance=1e-7)=>assert.ok(Math.abs(a-b)<tolerance,a+' vs '+b);

test('dissolve keeps the total mass through stirring',()=>{
  const q='dissolve',dry=experiment(q,['pour']),wet=s.observe(q,dry,'stir',1);
  assert.equal(dry.ready,false);assert.equal(s.residue(q,dry),24);
  assert.equal(s.residue(q,wet),0);assert.equal(s.totalMass(wet.water,wet.dose),124);
  assert.ok(wet.entries[1].startsWith('124 g') && wet.entries[2].startsWith('124 g'));
  assert.ok(wet.ready);
});
test('equal masses of different solutes leave different residues',()=>{
  const q='solute-type',v=experiment(q,['pour',0],['mix',[0,1]],['pour',1],['mix',[1,1]]);
  assert.equal(s.residue(q,v,0),14);assert.equal(s.residue(q,v,1),0);assert.ok(v.ready);
  assert.ok(!experiment(q,['mix',[0,1]],['mix',[1,1]]).ready);
});
test('a fixed sugar dose dissolves further as the hot plate warms',()=>{
  const q='temperature',cold=experiment(q,['pour']),hot=s.observe(q,cold,'heat',80);
  close(s.capacity('sugar',20,30),44.2);close(s.residue(q,cold),27.2);
  close(s.residue(q,hot),0);assert.ok(hot.ready);
  close(s.residue(q,s.observe(q,hot,'heat',20)),27.2);
});
test('dilution keeps solute mass and lowers the mass percentage',()=>{
  const q='concentration',added=experiment(q,['pour']),dilute=s.observe(q,added,'inject',1);
  assert.equal(dilute.dose,added.dose);close(s.concentration(100,15),1500/115);
  close(s.concentration(dilute.water,dilute.dose),1500/155);assert.ok(dilute.ready);
  assert.equal(s.observe(q,dilute,'inject',1).water,140);
});
test('Archimedes equilibrium depends on liquid density',()=>{
  for(const c of [2,24]) {
    const rho=s.brineDensity(c),depth=s.immersion(rho);
    close(rho*depth,s.floatDensity*s.floatHeight);
    close(s.buoyancy(s.surface+s.floatHeight/2-depth,rho,.12),.12*9.81);
  }
  assert.ok(!experiment('compare',['float',1],['float',1]).ready);
  assert.ok(experiment('compare',['float',1],['float',0]).ready);
});
test('opposing contractions produce different elbow angles',()=>{
  assert.equal(s.elbowAngle(1),55);assert.equal(s.elbowAngle(0),165);
  assert.ok(experiment('muscles',['pull',1],['pull',0]).ready);
  const q='muscles',partial=experiment(q,['pull',0],['pull',.75],['pull',Infinity]);
  assert.equal(partial.flex,.75);assert.deepEqual(partial.entries,['','165°']);
  const complete=s.observe(q,partial,'pull',1);
  assert.deepEqual(s.record(q,JSON.parse(JSON.stringify(complete))).entries,['55°','165°']);
  assert.ok(complete.ready);
  assert.ok(!s.record(q,{...complete,elbowEndpoints:[0,1]}).ready);
  assert.ok(!s.record(q,{...complete,flex:3}).ready);
  assert.ok(!s.record(q,{quest:q,flex:.5,entries:['anything','165°'],ready:true}).ready);
  assert.ok(s.record(q,{quest:q,flex:0,entries:['55°','165°']}).ready);
});
test('food only advances on its next station and shrinks',()=>{
  assert.equal(experiment('digestion',['land',2]).station,-1);
  assert.ok(s.digestion.every(([,size],i)=>!i||size<s.digestion[i-1][1]));
  const v=experiment('digestion',...[0,1,2,3].map(i=>['land',i]));
  assert.ok(v.ready);assert.match(v.entries[2],/영양소 흡수/);
  assert.deepEqual(s.record('digestion',v).landings,[0,1,2,3]);
  assert.ok(s.foodRadius(2)>.08);
  assert.equal(s.record('digestion',{...v,landings:[0,2,1,3]}).station,0);
  const legacy={quest:'digestion',entries:v.entries,station:2};
  assert.equal(s.record('digestion',legacy).station,2);
  assert.ok(s.observe('digestion',legacy,'land',3).ready);
  assert.equal(s.record('digestion',{...legacy,station:200}).station,-1);
  assert.deepEqual(legacy.entries,v.entries);
});
test('body activities reject ready flags and saved text without physical evidence',()=>{
  for(const quest of ['digestion','breathing','muscles','circulation','excretion']){
    const entries=s.lessons[quest][2].map(()=>'완료');
    assert.ok(!s.record(quest,{quest,ready:true,entries}).ready);
    assert.ok(!s.record(quest,{...s.record(quest),ready:true,entries}).ready);
  }
});
test('breathing preserves valid prior observations and requires descent before ascent',()=>{
  const partial=experiment('breathing',['breathe',0],['breathe',1]);
  assert.deepEqual(partial.breathEndpoints,[1]);
  const complete=s.observe('breathing',partial,'breathe',0);
  assert.deepEqual(complete.breathEndpoints,[1,0]);
  assert.deepEqual(partial.breathEndpoints,[1]);
  assert.ok(s.record('breathing',complete).ready);
  const legacy={quest:'breathing',entries:complete.entries};
  assert.ok(!s.record('breathing',legacy).ready);
  assert.ok(s.record('breathing',{...legacy,stroke:.5}).ready);
  assert.ok(!s.record('breathing',{...complete,breathEndpoints:[0,1]}).ready);
  assert.ok(!s.record('breathing',{...complete,stroke:2}).ready);
});
test('diaphragm descent lowers chamber pressure and expands both lungs',()=>{
  const a=s.breath(0),b=s.breath(1);
  close(a.chest*a.pressure,b.chest*b.pressure);
  assert.ok(b.pressure<a.pressure && b.lung>a.lung);
  assert.ok(experiment('breathing',['breathe',1],['breathe',0]).ready);
});
test('respiration and heartbeat rise with each exercise level',()=>{
  assert.ok(s.rates.every((r,i)=>!i||r.every((v,j)=>v>s.rates[i-1][j])));
  const q='circulation',cycle=(load,seconds=s.breathSeconds(load))=>['cycle',{load,seconds}];
  const swipe=[0,1,2].map(i=>['exercise',i]);
  const unfinished=experiment(q,...swipe,cycle(0),cycle(2,1));
  assert.deepEqual(unfinished.entries,['','','']);
  const run=experiment(q,...swipe,cycle(2),cycle(2));
  assert.deepEqual(run.entries,['','',s.modelRate(2)]);
  assert.equal(run.ready,false);
  const done=experiment(q,...[1,0,2].flatMap(i=>[['exercise',i],cycle(i)]));
  assert.ok(done.ready);
  assert.deepEqual(s.record(q,JSON.parse(JSON.stringify(done))),done);
  for(const patch of [{cycles:undefined},{cycles:Array(3).fill(done.cycles[0])},
    {cycles:done.cycles.map(c=>({...c,seconds:Infinity}))},{load:5},{quest:'breathing'}]) {
    assert.ok(!s.record(q,{...done,...patch}).ready);
  }
  assert.deepEqual(s.record(q).entries,['','','']);
});
test('both ureters in the model enter the bladder separately, and each guide points to a surface',async()=>{
  const {GLTFLoader}=await import('three/addons/loaders/GLTFLoader.js');
  const {Box3,Vector3,Raycaster}=await import('three');
  const bytes=readFileSync(new URL('../public/models/g5-body-excretion.glb',import.meta.url));
  const {scene}=await new GLTFLoader().parseAsync(new Uint8Array(bytes).buffer,'');
  scene.updateMatrixWorld(true);
  const organ=id=>scene.getObjectByName(id);
  const bounds=id=>new Box3().setFromObject(organ(id),true);
  const hits=(id,x,z)=>new Raycaster(new Vector3(x,1,z),new Vector3(0,-1,0))
    .intersectObject(organ(id),true).map(hit=>hit.point.y);
  assert.ok(!bounds('UreterA').intersectsBox(bounds('UreterB')));
  for(const [side,sign] of [['A',-1],['B',1]]){
    for(const [id,x,z] of [['Kidney'+side,.83,-.17],['Bladder',.19,.34]]){
      for(const part of [id,'Ureter'+side]){
        const ys=hits(part,sign*x,z);
        assert.ok(Math.min(...ys)<.20 && .20<Math.max(...ys),part+' joins '+id);
      }
    }
  }
  for(const id of Object.keys(s.renalNames)){
    const aim=(organ(id+'Aim')??organ(id)).getWorldPosition(new Vector3());
    // Offset slightly from the sphere pole where all of the triangles meet.
    assert.ok(Math.max(...hits(id,aim.x+.001,aim.z+.001))>bounds(id).max.y-.01,id);
    assert.equal(hits(id,0,-.05).length,0);
  }
});
test('renal observations distinguish blood return and each kidney’s own path to the bladder',()=>{
  const q='excretion', blood=['KidneyA','RenalVein'];
  const urine=side=>['Kidney'+side,'Ureter'+side,'Bladder'];
  const run=(...sites)=>experiment(q,...sites.map(id=>['probe',id]));
  assert.deepEqual(run(2,0,1,'Bladder','RenalVein').renalTrace,[]);
  assert.deepEqual(run(...blood,'KidneyA','UreterB','Bladder').renalTrace,[...blood,'KidneyA']);
  assert.ok(!run(...blood,...urine('A'),...urine('A')).ready);
  for(const order of ['AB','BA']){
    const sites=[...blood,...urine(order[0]),...urine(order[1])];
    const partial=run(...sites.slice(0,-1));
    assert.ok(!partial.ready);
    const v=s.observe(q,s.record(q,partial),'probe','Bladder');
    assert.deepEqual(v.entries,s.renal);assert.ok(s.record(q,v).ready);
    assert.ok(!s.record(q,{...v,renalTrace:['Bladder',...sites]}).ready);
    assert.ok(!s.record(q,{...v,renalTrace:undefined}).ready);
  }
});

async function simulate(makeBody,force) {
  await initializePhysics();
  const world=new RAPIER.World({x:0,y:-9.81,z:0});
  try {
    world.timestep=1/120;
    const rb=makeBody(world);
    for(let i=0;i<960;i++){
      rb.resetForces(true);rb.resetTorques(true);
      force?.(rb);world.step();
    }
    close(rb.linvel().y,0,.014);
    return rb.translation().y;
  } finally {world.free();}
}
test('Rapier float settles higher in concentrated brine',async()=>{
  const heights=[];
  for(const c of [2,24]){
    const rho=s.brineDensity(c);
    const y=await simulate(world=>{
      const rb=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0,.72,0).lockRotations());
      world.createCollider(RAPIER.ColliderDesc.cylinder(s.floatHeight/2,.047).setMass(.12),rb);
      return rb;
    },rb=>{
      const m=rb.mass();
      rb.addForce({x:0,y:s.buoyancy(rb.translation().y,rho,m)-5*m*rb.linvel().y,z:0},true);
    });
    close(y,s.surface+s.floatHeight/2-s.immersion(rho),.004);heights.push(y);
  }
  assert.ok(heights[1]>heights[0]+.04);
});
test('Rapier food sample drops and rests on the station',async()=>{
  const y=await simulate(world=>{
    world.createCollider(RAPIER.ColliderDesc.cylinder(.008,.20).setTranslation(0,.322,0));
    const rb=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0,.55,0));
    world.createCollider(RAPIER.ColliderDesc.ball(.078),rb);return rb;
  });
  close(y,.33+.078,.004);
});

const parts={
  dissolve:['Sugar','Rod','Beaker0'],'solute-type':['Salt','Sugar','Rod','Beaker1'],
  temperature:['Sugar','Heat','Mercury'],concentration:['Salt','Piston','Liquid0'],
  compare:['Float','Beaker0','Beaker1'],muscles:['Forearm',...['Flex','Extend'].flatMap(id=>
    ['','Cord','Band','Tendon','Pin','Wrap11'].map(suffix=>id+suffix))],
  digestion:['Food','Organ0','Organ3'],breathing:['Membrane','Lung0','Lung1'],
  circulation:['Heart','Lungs','Load','Route7','Cell7'],excretion:[...Object.keys(s.renalNames),'Probe','ProbeGrip'],
};
test('all ten GLBs contain their interactive parts and registry overrides',()=>{
  const index=readFileSync(new URL('../app/labs/index.js',import.meta.url),'utf8');
  assert.match(index,/function g5BEntry[\s\S]*?mode: '3D'/);
  assert.ok(index.lastIndexOf('...g5Term1BLabs')>index.lastIndexOf('...upperLabs'));
  assert.equal(Object.keys(s.lessons).length,10);
  for(const [q,ids] of Object.entries(parts)){
    const sol=['dissolve','solute-type','temperature','concentration','compare'].includes(q);
    const bytes=readFileSync(new URL('../public/models/g5-'+(sol?'sol-':'body-')+q+'.glb',import.meta.url));
    assert.equal(bytes.toString('ascii',0,4),'glTF');assert.equal(bytes.readUInt32LE(8),bytes.length);
    const doc=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)));
    const nodes=new Map(doc.nodes.map(n=>[n.name,n]));
    for(const id of ids) assert.ok(nodes.has(id),q+' '+id);
    const tray=nodes.get('Tray');assert.ok(tray.translation[1]-tray.scale[1]/2>=.012);
    assert.ok(doc.materials.every(m=>m.pbrMetallicRoughness.metallicFactor<=.45));
    assert.ok(index.includes("'g5-1-"+(sol?'solutions':'human-body')+'/'+q+"': g5BEntry('"+q+"'"));
    assert.ok(!s.record(q,{ready:true}).ready);
  }
});
