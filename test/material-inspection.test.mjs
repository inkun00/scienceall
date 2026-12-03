import test from 'node:test';
import assert from 'node:assert/strict';
import {materialFixture,magnetCloseToStrip,materialStrike,labelMaterialSample,specimenEvidence} from '../app/physics/material-inspection.js';

test('material bench distinguishes the clamp, scale and unsupported specimen',()=>{
  const strip={x:158,y:100};
  assert.equal(materialFixture(strip),'clamp');
  assert.equal(materialFixture({x:316,y:117}),'scale');
  assert.equal(materialFixture({x:155,y:129}),null);
  assert.equal(magnetCloseToStrip(strip,{x:180,y:86}),true);
  assert.equal(magnetCloseToStrip(strip,{x:180,y:77}),false);
});

test('descending hammer tip catches a fast strike but no side swipe or strike without the clamp',()=>{
  const strip={x:158,y:100};
  assert.equal(materialStrike(strip,{x:160,y:53},{x:165,y:135}),true);
  assert.equal(materialStrike(strip,{x:60,y:53},{x:65,y:135}),false);
  assert.equal(materialStrike(strip,{x:160,y:135},{x:160,y:50}),false);
  assert.equal(materialStrike({x:158,y:129},{x:160,y:80},{x:160,y:150}),false);
});

test('a label requires separate mass and magnet evidence; only the correct tag finishes a sample',()=>{
  for(let n=0;n<4;n++){
    const {mass,magnet}=specimenEvidence(n);
    assert.equal(labelMaterialSample(n,n,{mass}),'need-evidence');
    assert.equal(labelMaterialSample(n,n,{magnet}),'need-evidence');
    assert.equal(labelMaterialSample(n,(n+1)%4,{mass,magnet}),'incorrect');
    assert.equal(labelMaterialSample(n,n,{mass,magnet}),'correct');
  }
  assert.deepEqual([0,1,2,3].map(i=>specimenEvidence(i).magnet),['붙지 않음','붙지 않음','붙지 않음','붙음']);
  assert.equal(new Set([0,1,2,3].map(i=>specimenEvidence(i).mass)).size,4);
});
