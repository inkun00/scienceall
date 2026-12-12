import test from 'node:test';
import assert from 'node:assert/strict';
import {bodies,AU,position,relative,cameraSpan,pairSpan,orbitNote,comparisonNote} from '../app/physics/solarSystem.js';
import {planets,record} from '../app/physics/g4Term2AUnit3d.js';

test('JPL mean radii and distances share one scale through camera travel',()=>{
  assert.deepEqual(bodies.slice(1).map(b=>b.id),planets);
  assert.deepEqual(bodies.slice(1).map(b=>Math.round(2*b.radius)),[4879,12104,12742,6779,139822,116464,50724,49244]);
  assert.deepEqual(bodies.slice(1).map(b=>+b.au.toFixed(3)),[.387,.723,1,1.524,5.203,9.537,19.189,30.07]);
  for(const b of bodies.slice(1)){
    const p=position(b);
    for(let t=0;t<=16;t++){
      const d=Math.hypot(...position(b,b.period*t/16))/AU;
      assert.ok(d>=b.au*(1-b.e)-1e-9&&d<=b.au*(1+b.e)+1e-9);
      const span=cameraSpan(b,t/16);
      assert.ok(Math.abs(Math.hypot(...relative([0,0,0],p,span))*span-Math.hypot(...p))<.001);
    }
    assert.deepEqual(position(b,b.period),p);
    for(const other of bodies)for(const aspect of [.5,1,2.4]){
      const {span,left,right}=pairSpan(b,other,aspect);
      assert.ok(right-left>b.radius+other.radius && left-b.radius>=-span/2 && right+other.radius<=span/2);
    }
  }
});
test('distance evidence in any order, earlier bench saves and incomplete data',()=>{
  const entries={Compare:comparisonNote};
  for(const b of bodies.slice(1).reverse()){
    assert.equal(record('planet-map',{entries}).ready,false);
    entries[b.id]=orbitNote(b);
  }
  assert.equal(record('planet-map',{entries}).ready,true);
  entries.Earth='4번';
  assert.equal(record('planet-map',{entries,ready:true}).ready,false);
});
