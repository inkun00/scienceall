import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {dockShape,instrumentFloor,workingHeight} from '../app/physics/g5StrataGeology.js';
import * as fossil from '../app/physics/g5Fossil.js';
import * as tank from '../app/physics/g5Sediment.js';
import * as s from '../app/physics/g5Term1AUnit3d.js';

const close=(actual,expected,epsilon=1e-8)=>assert.ok(Math.abs(actual-expected)<epsilon,actual+' ≠ '+expected);
const optics=(quest,patch)=>s.recordOptics(quest,s.record(quest,patch));

test('saves derive readiness from observed evidence',()=>{
  for (const quest of ['deposition','layers','grains','mold','clues']) {
    assert.equal(s.record(quest,{ready:true,entries:['x','x','x','x']}).ready,false);
  }
  assert.equal(s.record('clues',{dust:[1,1,1],entries:['얕은 바다','습한 숲','흔적']}).ready,false);
  assert.equal(s.record('mold',{stage:3,entries:['누르기 완료','들어 올리기 완료','덮기 완료']}).stage,2);
  assert.equal(s.record('mold',{stage:3,pressedY:.4,liftedY:.5}).stage,0);
  assert.equal(s.record('mold',{stage:3,pressedY:.25,liftedY:.27}).stage,1);
  assert.deepEqual(s.record('grains',{tags:[1,0,2],seen:[true,true,false]}).tags,[-1,-1,-1]);
  const layers=s.record('layers',{measured:[.581,.413,.2]});
  assert.equal(layers.ready,false); // deformation observations are still missing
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
test('a deeper mold takes more plaster and cures only after filling',()=>{
  const state=s.record('mold',{stage:2,pressedY:.25,liftedY:.45});
  assert.ok(state.capacity>fossil.castVolume(.26));
  assert.equal(fossil.advancePlaster(s.record('mold'),1,70,true),false);
  assert.equal(fossil.advancePlaster(state,1,70,false),false);
  assert.equal(fossil.advancePlaster(state,1,20,true),false);
  fossil.advancePlaster(state,1,70,true);
  assert.ok(state.poured>0 && state.poured<state.capacity);
  assert.equal(s.record('mold',{...state,cured:360,separated:.5}).ready,false);
  fossil.advancePlaster(state,100,70,true);
  assert.equal(state.stage,3);
  fossil.advancePlaster(state,3,0,false);
  assert.equal(state.cured,600);
  assert.equal(s.record('mold',{...state,separated:.5}).ready,false);
  fossil.advancePlaster(state,3,0,false);
  assert.equal(state.stage,4);
  assert.equal(s.record('mold',{...state,separated:.36}).ready,false);
  assert.ok(s.record('mold',{...state,separated:.45}).ready);
});
test('only revealed specimens with matching independent evidence count',()=>{
  const evidence={evidenceVersion:1,dust:[1,1,1],matches:[2,0,1]};
  assert.ok(s.record('clues',evidence).ready);
  for(let i=0;i<3;i++) {
    const dust=[1,1,1],matches=[2,0,1];
    dust[i]=.99;
    assert.equal(s.record('clues',{...evidence,dust}).ready,false);
    matches[i]=(matches[i]+1)%3;
    assert.equal(s.record('clues',{...evidence,matches}).ready,false);
  }
});
test('glass and the dropper cannot occupy the same space or send a drop through an obstacle',()=>{
  const lens={x:1.02,y:.34,z:-.25},drop={...lens,y:.37};
  const held=workingHeight('Dropper',drop,{Lens:lens});
  assert.ok(held.y-.09>lens.y+.033);
  assert.equal(held.obstacle,'Lens');
  assert.equal(workingHeight('Dropper',{...drop,y:.72},{Lens:lens}).obstacle,'Lens');
  assert.equal(workingHeight('Dropper',drop,{Lens:{...lens,x:-.34}}).obstacle,null);
  assert.ok(workingHeight('Lens',lens,{Dropper:drop}).y-.025>drop.y+.187);
  assert.ok(workingHeight('RubPad',{...lens,y:.27},{Lens:lens}).obstacle);
});
test('an instrument cannot be driven through the tray, rock matrix or raised grains',()=>{
  const p={x:0,z:0};
  const samples=[{position:{x:0,y:.16,z:0},particles:[],rx:.3,rz:.19}];
  for(const [id,lower] of [['Dropper',.094],['Lens',.036],['RubPad',.028],['Tag1',.030]]){
    close(instrumentFloor(id,p,samples),.245+lower);
    close(instrumentFloor(id,{x:1,z:0},samples),.079+lower);
  }
  samples[0].particles.push({position:{x:0,y:.082,z:0},scale:{x:.04,y:.021,z:.044}});
  close(instrumentFloor('RubPad',p,samples),.16+.082+.021+.028);
  close(instrumentFloor('Lens',{x:0,z:-.242},samples),.16+.082+.021+.036);
});
test('the cap and foot of each unoccupied dock also constrain other instruments',()=>{
  const holders=[dockShape('Lens',{x:-1.24,y:.34,z:.26}),dockShape('RubPad',{x:-.43,y:.267,z:.48}),
    dockShape('Dropper',{x:.43,y:.37,z:.48})];
  close(instrumentFloor('Dropper',holders[0],[],holders),.398);
  for(const h of holders){
    for(const [id,bottom] of [['Lens',.036],['RubPad',.028],['Dropper',.094],['Tag1',.030]])
      close(instrumentFloor(id,h,[],holders)-bottom,h.top);
  }
  close(instrumentFloor('RubPad',{x:.62,z:.48},[],holders),.097+.028);
});
test('restoring a prediction after uncovering refers to the actual match',()=>{
  const clues=s.record('clues',{evidenceVersion:1,dust:[1,0,0],guesses:[2,-1,-1]});
  assert.match(s.strataHint('clues',clues),/1점의 대조를 마쳤/);
  assert.match(s.strataHint('mold',s.record('mold',{stage:2,pressedY:.25,liftedY:.50,poured:299})),/299 \/ 1631 mL/);
});
test('horizontal plaster surface fills the sampled cavity before the base',()=>{
  for(const depth of [.25,.255,.26]){
    const total=fossil.castVolume(depth);
    let last=-Infinity;
    for(let j=0;j<=120;j++){
      const ml=total*j/120;
      const level=fossil.plasterLevel(depth,ml);
      assert.ok(level>last && level<=.005);
      let volume=0;
      for(let x=0;x<48;x++)for(let z=0;z<48;z++){
        const d=fossil.shellDepth(((x+.5)/48-.5)*.32,-.097+((z+.5)/48-.5)*.3,depth);
        volume+=Math.max(0,d+level)*.32*.3/48**2*1e6;
      }
      close(volume,ml,.501);
      last=level;
    }
  }
});
test('predictions are reversible and require spatial evidence',()=>{
  const guess=s.record('grains',{predicted:[0,1,2]});
  assert.equal(guess.ready,false);
  assert.deepEqual(s.record('grains',{...guess,seen:[true,true,true]}).tags,[0,1,2]);
  let v=s.record('clues',{guesses:[2,0,1]});
  for(let k=0;k<20;k++)fossil.brushSediment(v,1,{x:-.03,z:-.13},{x:.03,z:-.13});
  assert.ok(v.dust[1]>0 && v.dust[1]<.9 && v.dust[0]===0);
  const resumed=s.record('clues',JSON.parse(JSON.stringify(v)));
  assert.deepEqual(resumed.cover,v.cover);
  assert.deepEqual(resumed.matches,[-1,-1,-1]);
  for(let i=0;i<3;i++){
    const a={x:(i-1)*.89-.255,z:-.13},b={...a,x:a.x+.51};
    fossil.brushSediment(resumed,i,a,b);fossil.brushSediment(resumed,i,b,a);
  }
  assert.ok(s.record('clues',resumed).ready);
  assert.equal(s.record('clues',{...resumed,guesses:[2,-1,1]}).ready,false);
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
  const lip=tank.cupLip({x:0,y:.78,z:-.26},90);
  close(lip.x,rim.scale[1],1e-6);
  close(lip.y,.78-rim.scale[0],1e-6);
});
