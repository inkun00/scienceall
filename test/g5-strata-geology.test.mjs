import {test} from 'node:test';
import assert from 'node:assert/strict';
import {contacts,deformation,readBoundary,geologyRecord,gasMicrolitres} from '../app/physics/g5StrataGeology.js';

test('bed boundaries preserve their order while a fault interrupts the arch',()=>{
  assert.ok(Math.abs(deformation(0,.15,.12,true)-deformation(0,.15,.12,false)-.15)<1e-9);
  for(const x of [-.9,-.45,.45,.9]){
    const dy=deformation(x,.15,.12);
    const heights=contacts.map(y=>y+dy);
    assert.ok(heights[0]>heights[1]&&heights[1]>heights[2]);
    for(let i=0;i<3;i++){
      const hit=readBoundary({x:x+.14,y:heights[i],z:.18},.15,.12);
      assert.equal(hit.index,i);
      assert.ok(Math.abs(hit.datumY-contacts[i])<1e-8);
    }
  }
  assert.equal(readBoundary({x:1.5,y:.57,z:.18},0,0),null);
  assert.equal(readBoundary({x:0,y:.57,z:.58},0,0),null);
});
test('ruler evidence migrates without inventing deformation work',()=>{
  const old=geologyRecord('layers',{measured:[.581,.413,.20]});
  assert.ok(old.entries[0].endsWith('17.9 cm'));
  assert.equal(old.ready,false);
  assert.equal(geologyRecord('layers',{...old,peakFold:.10,peakFault:.12}).ready,true);
});
test('grain records require a measured grain, contact stroke and label',()=>{
  const old=geologyRecord('grains',{seen:[true,true,true],tags:[0,1,2]});
  assert.equal(old.ready,false);
  assert.equal(geologyRecord('grains',{...old,rub:[.10,.10,.10],drops:[1,1,1,0]}).ready,false);
  const done=geologyRecord('grains',{...old,rub:[.10,.10,.10],drops:[0,0,0,1]});
  assert.equal(done.ready,true);
  assert.equal(done.diameters[0],.012);
  assert.equal(geologyRecord('grains',{...done,diameters:[2,.45,8]}).ready,false);
  assert.equal(geologyRecord('grains',{...done,seen:[false,true,true]}).ready,false);
});
test('a finite acid dose limits modeled carbon dioxide yield',()=>{
  assert.equal(gasMicrolitres(3,1),60);
  assert.equal(gasMicrolitres(3,2),120);
  assert.equal(gasMicrolitres(2,2),0);
});
