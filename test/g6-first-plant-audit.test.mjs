import test from 'node:test';
import assert from 'node:assert/strict';
import * as s from '../app/physics/g6Term1BUnit3d.js';

test('guide clearance follows the object and opening, not a universal snap circle',()=>{
  for(const id of ['Slide0','Plant1','Stem','Lens','Cover0','Specimen2']){
    assert.equal(s.fits(id,.27,0),false,id);
    assert.equal(s.fits(id,.025,-.015),true,id);
  }
  assert.equal(s.fits('Slide0',.1,0),false);
  assert.equal(s.fits('Plant0',.1,0),true);
});
test('contact time advances independently, pauses and saturates',()=>{
  const a=s.contactTime(0,true,2.5), b=s.contactTime(0,false,2.5);
  assert.equal(s.waterLevel(false,a),82);
  assert.equal(s.waterLevel(true,b),100);
  assert.equal(s.contactTime(a,false,3),a);
  assert.equal(s.contactTime(a,true,3),5);
});
