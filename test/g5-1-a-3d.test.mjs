import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as tank from '../app/physics/g5Sediment.js';
import * as s from '../app/physics/g5Term1AUnit3d.js';

const close=(actual,expected,epsilon=1e-8)=>assert.ok(Math.abs(actual-expected)<epsilon,actual+' ≠ '+expected);
const optics=(quest,patch)=>s.recordOptics(quest,s.record(quest,patch));

const fresh=()=>s.record('deposition');
const resume=state=>s.record('deposition',JSON.parse(JSON.stringify(state)));
const cup=(i,x=0)=>({i,position:{x,y:.78,z:-.26},tilt:90,credit:0});
function balanced(state) {
  for (let i=0;i<3;i++) {
    const settled=state.layers.filter(l=>l.i===i).reduce((sum,l)=>sum+l.n,0);
    const falling=state.sinking.filter(p=>p.i===i).length;
    assert.equal(state.remaining[i]+state.spilled[i]+settled+falling,tank.capacity);
    assert.ok(state.remaining[i]>=0);
  }
}
test('flow is finite, partial and reversible at the rim, with losses outside the opening',()=>{
  const state=fresh(), c=cup(2,.45);
  assert.equal(tank.cupLip(c.position,c.tilt).inside,false); // centre inside, lip outside
  tank.advancePour(state,.1,c);
  assert.equal(state.remaining[2],20);
  tank.advancePour(state,.4,c);
  assert.equal(state.spilled[2],3);
  c.tilt=25;
  tank.advancePour(state,5,c);
  assert.equal(state.remaining[2],17);
  c.position.x=-.74; c.tilt=90; // centre outside, lip inside
  tank.advancePour(state,1,c);
  assert.equal(state.sinking.length,6);
  assert.equal(state.layers.length,0);
  close(state.sinking[0].x,-.51);
  const restored=resume(state);
  tank.advancePour(restored,20,c);
  assert.equal(restored.sinking.length,17);
  balanced(restored);
  tank.settle(restored,6000);
  assert.equal(restored.layers[0].n,17);
  balanced(resume(restored));
});
test('falling grains use size-dependent speeds and contact the rising bed in arrival order',()=>{
  const [gravel,sand,fines]=tank.diameters.map(tank.settlingSpeed);
  assert.ok(gravel>sand && sand>fines);
  close(.44/fines/60,82,1); // minutes to fall through an empty column
  const state=fresh();
  for (const i of [2,1,0]) tank.advancePour(state,1/6,cup(i));
  assert.deepEqual(state.layers,[]);
  const copy=resume(state);
  tank.settle(state,2);
  assert.equal(state.layers[0].i,0);
  const mud=state.sinking.find(p=>p.i===2), y=mud.y;
  tank.settle(state,10);
  close(mud.y,y-10*tank.settlingSpeed(.01));
  assert.equal(state.sinking.length,1);
  tank.settle(state,6000);
  tank.settle(copy,6012);
  close(copy.elapsed,state.elapsed);
  assert.deepEqual(copy.layers,state.layers);
  assert.deepEqual(state.layers.map(l=>l.i),[0,1,2]);
  balanced(state);
});
test('fast clock preserves flow rate and lets mud settle before later gravel',()=>{
  const state=fresh(), slow=fresh();
  state.speed=600;
  tank.advancePour(state,1,cup(2));
  tank.advancePour(slow,1,cup(2));
  close(state.elapsed,slow.elapsed*600);
  assert.deepEqual(state.remaining,slow.remaining);
  tank.advancePour(state,9);
  tank.advancePour(state,.5,cup(0));
  tank.advancePour(state,1);
  assert.deepEqual(state.layers.map(l=>l.i),[2,0]);
  balanced(resume(state));
});
test('press travels freely before contact, removes only pore space and must touch fresh deposits again',()=>{
  const state=fresh();
  for (const i of [1,0,2,1]) {
    tank.advancePour(state,.5,cup(i));
    tank.compact(state,.12);
    assert.equal(state.pressBefore,0);
    tank.settle(state,6000);
  }
  assert.deepEqual(state.layers.map(l=>l.i),[1,0,2,1]);
  const height=tank.bedHeight(state);
  tank.compact(state,tank.floorY+height);
  assert.ok(!resume(state).ready);
  tank.compact(state,tank.floorY+height-.003);
  close(tank.bedHeight(state),height-.003);
  tank.compact(state,tank.waterY);
  close(tank.bedHeight(state),height-.003);
  tank.compact(state,tank.floorY);
  for (const l of state.layers) close(l.height,tank.layerThickness(l.i,1)*3/20);
  assert.ok(resume(state).ready);
  balanced(state);
  tank.advancePour(state,.5,cup(1));
  tank.settle(state,10);
  assert.ok(!resume(state).ready);
  close(state.layers.at(-1).height,tank.layerThickness(1,0)*3/20);
  balanced(state);
});
test('legacy full-cup saves migrate and new saves derive readiness from observed evidence',()=>{
  const state=s.record('deposition',{pressure:1,entries:['14 cm','10.5 cm','9 cm','33.5 cm → 23.3 cm']});
  assert.ok(state.ready);
  balanced(state);
  assert.deepEqual(resume(state),state);
  for (const quest of ['deposition','layers','grains','mold','clues']) {
    assert.equal(s.record(quest,{ready:true,entries:['x','x','x','x']}).ready,false);
  }
  assert.equal(s.record('clues',{entries:s.environments}).ready,false);
  assert.ok(s.record('clues',{dust:[1,1,1],entries:['얕은 바다','습한 숲',s.environments[2]]}).ready);
  assert.ok(s.record('mold',{stage:3,entries:s.moldSteps.map(x=>x+' 완료')}).ready);
  assert.equal(s.record('mold',{stage:3,pressedY:.4,liftedY:.5}).stage,0);
  assert.equal(s.record('mold',{stage:3,pressedY:.25,liftedY:.27}).stage,1);
  assert.deepEqual(s.record('grains',{tags:[1,0,2],seen:[true,true,false]}).tags,[-1,-1,-1]);
  const layers=s.record('layers',{measured:[.581,.413,.2]});
  assert.ok(layers.ready);
  assert.match(layers.entries[0],/17\.9 cm$/);
});
test('three internal boundaries measured from the upper surface',()=>{
  [.57,.42,.20].forEach((h,i)=>{
    assert.equal(s.boundaryAt(h+.01),i);
    assert.ok(s.boundaryReading(i).endsWith([19,34,56][i]+' cm'));
  });
  assert.equal(s.boundaryAt(.50),-1);
});
test('grain size identifies mudstone, sandstone and conglomerate',()=>{
  assert.deepEqual(s.grainSizes.map(s.classifyGrain),s.rockNames);
  assert.equal(s.classifyGrain(1/16),'사암');
  assert.equal(s.classifyGrain(2),'역암');
});
test('press, lift and cover form the mold in order',()=>{
  assert.equal(s.advanceMold(0,'덮기'),0);
  assert.equal(s.advanceMold(1,'덮기'),1);
  assert.equal(s.moldSteps.reduce(s.advanceMold,0),3);
});
test('each fossil provides evidence about its environment',()=>{
  for (let i=0;i<3;i++) for (let j=0;j<3;j++)
    assert.equal(s.inferEnvironment(i,s.environments[j]),i===j);
});
test('sample illumination and occlusion require an aligned lamp',()=>{
  const lit=optics('visibility',{lamp:0,block:.4});
  assert.equal(lit.ready,false);
  assert.ok(optics('visibility',{...lit,block:0}).ready);
  assert.equal(s.visibility(.35,0),'빛이 빗나감');
  assert.ok(!optics('visibility',{...lit,lamp:.4,block:.4}).ready);
});
test('a straight beam stops at the first misaligned gate',()=>{
  assert.equal(s.firstObstruction([.48,.53,.31]),1);
  assert.ok(optics('straight',{heights:[.46,.48,.50]}).ready);
});
test('angle of reflection equals incidence and only a target hit records it',()=>{
  for (const a of [0,15,30,45,60]) close(s.reflectionAngle(a),a);
  close(s.reflectedX(-.54),.56);
  assert.ok(optics('reflection',{x:-.54}).ready);
  assert.ok(!optics('reflection',{x:-.16}).ready);
});
test('air to water follows Snell’s law at two incidences',()=>{
  close(s.refractionAngle(0),0);
  close(s.refractionAngle(30),22.0824,.001);
  close(1.33*Math.sin(s.refractionAngle(60)*Math.PI/180),Math.sqrt(3)/2);
  const low=optics('refraction',{x:-.23});
  assert.ok(!low.ready);
  assert.ok(optics('refraction',{...low,x:-.54}).ready);
});
test('parallel rays converge at f and diverge beyond it',()=>{
  close(s.spotRadius(s.focalLength),0);
  close(s.spotRadius(.5*s.focalLength),s.spotRadius(1.5*s.focalLength));
  assert.ok(optics('lens',{distance:s.focalLength}).ready);
  assert.ok(!optics('lens',{distance:.36}).ready);
});

const files={
  'strata-deposition':['Cup0','Cup1','Cup2','Bed0','Bed1','Bed2','Press'],
  'strata-layers':['Ruler'], 'strata-grains':['Lens','Tag0','Tag1','Tag2','Slot0','Slot1','Slot2'],
  'strata-mold':['Shell','Clay','Imprint','Cover'], 'strata-clues':['Brush','Dust0','Dust1','Dust2'],
  'light-visibility':['Lamp','Block','Sample'], 'light-straight':['Lamp','Gate0','Gate1','Gate2','Screen'],
  'light-reflection':['Laser','Mirror','Target'], 'light-refraction':['Laser'], 'light-lens':['Emitter','Screen'],
};
function model(key) {
  const bytes=readFileSync(new URL('../public/models/g5-'+key+'.glb',import.meta.url));
  assert.equal(bytes.toString('ascii',0,4),'glTF');
  assert.equal(bytes.readUInt32LE(8),bytes.length);
  return JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)));
}
test('ten apparatus assets and ten registered 3D components',()=>{
  const index=readFileSync(new URL('../app/labs/index.js',import.meta.url),'utf8');
  assert.match(index,/function g5Entry[\s\S]*?mode: '3D'/);
  assert.ok(index.lastIndexOf('...g5Term1ALabs')>index.lastIndexOf('...upperLabs'));
  assert.equal(Object.keys(s.lessons).length,10);
  for (const [key,parts] of Object.entries(files)) {
    const doc=model(key),nodes=new Map(doc.nodes.map(n=>[n.name,n]));
    for (const part of parts) assert.ok(nodes.has(part),key+' '+part);
    const tray=nodes.get('Tray');
    assert.ok(tray.translation[1]-tray.scale[1]/2>=.012);
    assert.ok(doc.materials.every(m=>m.pbrMetallicRoughness.metallicFactor<=.45));
    const [unit,quest]=key.split('-');
    assert.ok(index.includes("'g5-1-"+unit+'/'+quest+"': g5Entry('"+quest+"'"));
    assert.ok(!s.record(quest,{ready:true}).ready);
  }
});
test('the settling column and cup rim match the apparatus dimensions',()=>{
  const nodes=model('strata-deposition').nodes;
  const water=nodes.find(n=>n.name==='Water');
  close(water.translation[1]-water.scale[1]/2,tank.floorY,1e-6);
  close(water.translation[1]+water.scale[1]/2,tank.waterY,1e-6);
  const rim=nodes[nodes.find(n=>n.name==='Cup0').children[0]];
  const lip=tank.cupLip(cup(0).position,90);
  close(lip.x,rim.scale[1],1e-6);
  close(lip.y,.78-rim.scale[0],1e-6);
});
