import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { refineSpecimens } from '../app/labs/lifeCyclesDetails.js';
import { lifeGoals, lifeReady, seasonalEvidence } from '../app/physics/lifeEvidence.js';
import { readLifeTrial } from '../app/physics/lifeCycles3d.js';

test('a ready flag cannot supply missing phases, sightings, samples or dates',()=>{
  for(const name of ['butterfly','animals','seeds','growth','plant-cycles']){
    assert.equal(lifeReady(name,{ready:true,completed:true}),false);
  }
  assert.equal(lifeReady('butterfly',{observedStages:[3,2,1,1]}),false);
  assert.equal(lifeReady('butterfly',{observedStages:[3,2,1,0]}),true);
});
test('a classification counts only after observing that animal with the scope',()=>{
  const v={classified:{frog:'egg',puppy:'live',chick:'egg'},daysByAnimal:[42,84,84]};
  assert.equal(lifeReady('animals',v),false);
  v.inspected=[42,84,84];
  assert.equal(lifeReady('animals',v),false);
  v.began=[true,true,true];
  v.inspected=[42,83.999,84];
  assert.equal(lifeGoals('animals',v).filter(x=>x[1]).length,2);
  v.inspected[1]=84;
  assert.equal(lifeReady('animals',v),true);
  v.classified.chick='live';
  assert.equal(lifeReady('animals',v),false);
});
const both={doses:[2,2],tempC:22,rightShaded:false,placed:[true,true]};
const fair={...both,rightShaded:true,days:7};
test('closing the hood on the last day does not rewrite six days of photosynthesis',()=>{
  const mixed=readLifeTrial(false,{...fair,spans:[{...both,until:6}]});
  const lastSecond=readLifeTrial(false,{...fair,spans:[{...both,until:7}]});
  assert.equal(mixed.completed,false);
  assert.equal(lastSecond.completed,false);
  assert.equal(lastSecond.leftCm,lastSecond.rightCm);
  assert.ok(mixed.rightCm>mixed.leftCm && mixed.rightCm<readLifeTrial(false,fair).rightCm);
  assert.ok(mixed.plants[1].leafArea<mixed.plants[0].leafArea);
  assert.equal(readLifeTrial(false,{...fair,days:6.96}).completed,false);
  const ev=readLifeTrial(false,fair);
  assert.equal(ev.completed,true);
  assert.deepEqual(ev.plants.map(p=>+p.height.toFixed(1)),[10.8,13.5]);
  assert.equal(lifeReady('growth',{comparison:{...fair,heights:[10.8,13.5]}}),true);
  assert.equal(lifeReady('growth',{comparison:{...fair,heights:[10.8,3.5]}}),false);
});
test('cold days do not retroactively germinate seeds and either side may be wet',()=>{
  for(const doses of [[2,0],[0,2]]){
    const trial={...both,days:7,doses};
    const chilled=readLifeTrial(true,{...trial,spans:[{...trial,tempC:5,until:6}]});
    assert.equal(chilled.left.sproutedCount+chilled.right.sproutedCount,0);
    assert.equal(chilled.completed,false);
    const counts=doses.map(d=>d?5:0);
    assert.equal(lifeReady('seeds',{comparison:{...trial,counts}}),true);
    assert.equal(lifeReady('seeds',{comparison:{...trial,counts,days:6.96}}),false);
    assert.equal(lifeReady('seeds',{comparison:{...trial,counts,placed:[false,true]}}),false);
    assert.equal(lifeReady('seeds',{comparison:{...trial,counts:[0,0]}}),false);
  }
});
test('both stations are needed to log each season but their chronological order is free',()=>{
  let comparisons={};
  const sensors=['tree','bean'];
  comparisons=seasonalEvidence(comparisons,730,['tree']);
  comparisons=seasonalEvidence(comparisons,729.6,sensors);
  assert.deepEqual(comparisons,{});
  comparisons=seasonalEvidence(comparisons,730,sensors);
  assert.equal(lifeReady('plant-cycles',{comparisons}),false);
  comparisons=seasonalEvidence(comparisons,195,sensors);
  assert.equal(lifeReady('plant-cycles',{comparisons}),true);
  assert.equal(lifeReady('plant-cycles',{comparisons:{fruit:567,winter:730}}),false);
});

test('the loaded puppy has four articulated limbs with no duplicate legs',async()=>{
  const bytes=await readFile(new URL('../public/models/g3-life-animals.glb',import.meta.url));
  const {scene}=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'');
  const get=name=>scene.getObjectByName(name);
  const puppy=get('Puppy_Stage2');
  const imported=puppy.children.filter(m=>m.name.startsWith('PupLeg_'));
  assert.equal(imported.length,4);
  refineSpecimens('animals',get,[]);
  assert.ok(imported.every(m=>!m.visible));
  const limbs=puppy.children.filter(m=>/^(Fore|Hind)Leg_/.test(m.name));
  assert.equal(limbs.length,4);
  for(const limb of limbs) assert.ok(limb.visible && limb.children.some(m=>m.isMesh && m.visible));
});
