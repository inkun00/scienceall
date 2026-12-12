import test from 'node:test';
import assert from 'node:assert/strict';
import {opticalField,objectives,optics,samples,shiftStage} from '../app/physics/microscope.js';

for(const [id,sample] of Object.entries(samples))test(id+' changes field width around the same specimen point',()=>{
  const point={x:73,y:11,focus:sample.focus};
  const views=objectives.map(objective=>opticalField(id,{...point,objective}));
  assert.deepEqual(views.map(f=>f.magnification),[40,100,400]);
  assert.deepEqual(views.map(f=>f.width),[4500,1800,450]);
  for(const f of views){
    assert.equal(f.x,73);
    assert.equal(f.y,11);
    assert.ok(f.sharp);
    assert.ok(!opticalField(id,{...f,light:0}).sharp);
    assert.equal(shiftStage(f,10,0,450).x,73+f.width/45);
  }
  const offset={...point,focus:sample.focus+.02};
  assert.ok(opticalField(id,offset).sharp);
  assert.ok(!opticalField(id,{...offset,objective:40}).sharp);
});
test('no evidence for missing slides and blank areas',()=>{
  assert.equal(opticalField('unknown',{focus:.35}).sharp,false);
  assert.equal(opticalField('Slide0',{x:3000,objective:40,focus:.35}).sharp,false);
  assert.deepEqual(optics({x:NaN,y:Infinity,objective:45}),optics());
});

test('a crescent of empty glass or a gap between moving cells is not evidence',()=>{
  const obj={objective:40,focus:.32};
  for(const [x,y] of [[0,2428],[-986,2299]]){
    assert.ok(!opticalField('Algae',{...obj,x,y}).sharp);
  }
  assert.ok(!opticalField('Ciliate',{...obj,focus:.72,x:285,y:275},0).sharp);
  assert.ok(opticalField('Ciliate',{...obj,focus:.72,x:0,y:0},5).sharp);
  assert.ok(opticalField('Algae',obj).sharp);
});
