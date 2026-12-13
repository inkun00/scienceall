import test from 'node:test';
import { preloadSpecimens } from '../app/labs/specimenPhotos.js';
import { wildlife } from '../app/labs/wildlife.js';
import assert from 'node:assert/strict';
import { animalReady, latestTake, motionRecorded, inFrame, strokeRecorded } from '../app/physics/animalEvidence.js';
import { motorStroke, bladeLoad, LAND_ANIMALS, evaluateLandSample, evaluateWaterAirSample } from '../app/physics/animalUnit3d.js';

test('only a complete, in-frame take can count for a subject',()=>{
  const dock={x:0,y:.58,z:1.34};
  assert.ok(inFrame({x:-1.56,y:.34,z:.38},dock));
  assert.ok(!inFrame({x:0,y:.34,z:1.4},dock));
  assert.ok(!inFrame({x:2.5,y:.34,z:.38},dock));
  for (const [id,spec] of Object.entries(LAND_ANIMALS)) {
    const r={...evaluateLandSample(id,spec.duration),effort:1};
    assert.ok(motionRecorded(id,r));
    assert.ok(!motionRecorded(id,{...r,t:r.t-.05}));
    assert.ok(!motionRecorded(id,{...r,distanceCm:0}));
  }
  const records={};
  for(const id of ['duck','fish','butterfly']) {
    records[id]={...evaluateWaterAirSample(id,2.4,.8),effort:.8};
    assert.ok(motionRecorded(id,records[id]));
  }
  assert.ok(animalReady('water-air',{records}));
  assert.equal(motionRecorded('duck',records.fish),false);
  assert.equal(animalReady('land',{ready:true,records}),false);
});

test('retakes, unknown order and apparatus reset do not mix up the last reading',()=>{
  for (const [a,b] of [['fish','duck'],['rabbit','mole']]) {
    const first={id:a,take:1},second={id:b,take:2},retake={id:a,take:3};
    const records={[a]:first,[b]:second};
    assert.equal(latestTake(records,b),second);
    records[a]=retake;
    assert.equal(latestTake(records,a),retake);
    assert.equal(latestTake(records,undefined),undefined);
    assert.equal(latestTake({[a]:retake},undefined),retake);
    assert.equal(latestTake({[a]:retake},null),undefined);
    assert.equal(latestTake(records,'other'),undefined);
  }
});

test('photos and sorting must both match, habitats require three distinct matching animals',()=>{
  const inspected={snail:true,dragonfly:true,frog:true};
  const sorted={snail:'no-wings',frog:'no-wings',dragonfly:'wings'};
  assert.ok(animalReady('classify',{inspected,sorted}));
  assert.ok(!animalReady('classify',{inspected,sorted:{...sorted,frog:'wings'}}));
  assert.ok(!animalReady('classify',{inspected:{...inspected,snail:false},sorted}));
  const scouted=['mountain','desert','ice'];
  assert.ok(animalReady('habitats',{scouted,placements:{goral:'mountain',fennec:'desert',arctic:'ice'}}));
  assert.ok(!animalReady('habitats',{scouted,placements:{goral:'desert',fennec:'mountain',arctic:'ice'}}));
  assert.ok(!animalReady('habitats',{scouted:['ice','ice','ice']}));
});

test('an area setting or a grip without propulsion does not replace a real stroke',()=>{
  const bare={manual:true,areaCm2:100,pushMarks:2,distanceCm:44};
  const webbed={manual:false,areaCm2:250,pushMarks:5,distanceCm:110};
  assert.ok(animalReady('invention',{records:{bare,webbed}}));
  assert.equal(strokeRecorded('bare',webbed),false);
  assert.equal(strokeRecorded('webbed',{...webbed,pushMarks:0}),false);
  assert.equal(animalReady('invention',{records:{bare},setting:250}),false);
});
test('the motor clears the surface before returning, without a submerged reverse stroke',()=>{
  let previous=motorStroke(0);
  for(let i=1;i<=192;i++){
    const state=motorStroke(i/60);
    const speed=(previous.x-state.x)*60;
    assert.ok(Math.abs(speed)<1.0001);
    if(speed<-.01) {
      assert.ok(state.height-.205>=.74);
      assert.equal(Math.abs(bladeLoad(250,speed,.4,(.74-state.height+.205)/.285)),0);
    }
    previous=state;
  }
});
test('mole hands sweep laterally and the mallard feet alternate broad and narrow strokes',()=>{
  const mole=wildlife('mole');
  const paw=mole.root.getObjectByName('Digging paw 1');
  mole.animate(.05,1);
  const initial=paw.rotation.y;
  mole.animate(.19,1);
  assert.ok(Math.abs(initial-paw.rotation.y)>.2);
  const duck=wildlife('duck');
  const right=duck.root.getObjectByName('Toe fan 1'),left=duck.root.getObjectByName('Toe fan -1');
  duck.animate(0);
  assert.ok(right.scale.z>left.scale.z);
  duck.animate(Math.PI/4.8);
  assert.ok(right.scale.z<left.scale.z);
});

test('leaving a waiting lens ends guidance without awarding the photo or replacing an explicit cancellation', async()=>{
  const images=[], hints=[];
  const previous=globalThis.Image;
  globalThis.Image=class { constructor(){images.push(this);} async decode(){} };
  try {
    const ready=preloadSpecimens({snail:{label:'달팽이',photoUrl:'/snail.jpg'}},h=>hints.push(h));
    assert.equal(ready('snail'),false);
    assert.match(hints.at(-1),/그대로/);
    assert.equal(ready(null),false);
    assert.match(hints.at(-1),/다시 달팽이/);
    ready('snail');
    ready(null,true);
    assert.equal(hints.length,3);
    ready('snail');
    images[0].naturalWidth=1280;
    await images[0].onload();
    assert.equal(ready('snail'),true);
    ready(null);
    assert.equal(hints.length,4);
  } finally {
    if(previous===undefined) delete globalThis.Image;
    else globalThis.Image=previous;
  }
});
