import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as s from '../app/physics/g6Term1BUnit3d.js';

test('the physical sky track passes through the computed solar path',()=>{
  const data=readFileSync(new URL('../public/models/g6-earth-sun-path.glb',import.meta.url));
  const {nodes}=JSON.parse(data.subarray(20,20+data.readUInt32LE(12)));
  const arc=nodes.filter(n=>Math.abs(n.scale?.[0]-.014)<1e-5 && Math.abs(n.scale[2]-.014)<1e-5);
  assert.equal(arc.length,40);
  for(const n of arc){
    const [x,y,z]=n.translation;
    assert.ok(Math.abs(z-(y-.1)*Math.tan(37*Math.PI/180))<1e-5);
    assert.ok(Math.abs(Math.hypot(x,y-.1,z)-.95)<.001);
  }
});
test('intermediate positions have an outward view but no false station',()=>{
  assert.equal(s.orbitView(.91,0),null);
  for(const degrees of [45,62,-45,90]){
    const a=degrees*Math.PI/180,x=Math.cos(a),z=-Math.sin(a);
    const view=s.orbitView(.65*x,.65*z);
    assert.ok(Math.abs(view.x*x+view.z*z-1)<1e-9);
    assert.equal(view.station,degrees===90?1:null);
  }
});
test('the tangent ray is a boundary on both sides, not deep night',()=>{
  assert.equal(s.dayPhase(90),'낮밤 경계');
  assert.equal(s.dayPhase(-90),'낮밤 경계');
  assert.equal(s.dayPhase(120),'밤');
  assert.equal(s.dayPhase(360),'낮');
});
