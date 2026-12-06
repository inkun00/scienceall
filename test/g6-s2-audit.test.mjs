import test from 'node:test';
import assert from 'node:assert/strict';
import * as a from '../app/physics/g6Term2AUnit3d.js';
import * as b from '../app/physics/g6Term2BUnit3d.js';
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-7,`${x} != ${y}`);

test('declination follows pole projection even between stations and after reversal',()=>{
  for(const tilt of [-35,-23.5,0,13,23.5,35]) for(const x of [-1,-.5,0,.5,1]){
    const s=a.orbitReading(x,tilt), reverse=a.orbitReading(-x,tilt);
    near(s.altitude,52.5+Math.asin(x*Math.sin(tilt*Math.PI/180))*180/Math.PI);
    near(s.daylight+reverse.daylight,24);
    near(s.daylight,a.orbitReading(-x,-tilt).daylight);
  }
});
test('local patch flux and footprint conserve beam power, comparison holds distance fixed',()=>{
  const far=a.heatingBeam(30,true,1.4);
  near(far.irradiance,500/1.96);near(far.area*far.irradiance,1000);
  const lab=a.createHeatingBench();
  function run(plate,angle,d){
    lab.select(plate);lab.setAim(angle,true,d);lab.togglePower();lab.step(3);return lab.togglePower();
  }
  assert.equal(run(0,30,1.4),'reference');
  assert.equal(run(1,90,1),'distance');
  lab.step(100);
  assert.equal(run(1,90,1.4),'matched');
  assert.ok(a.record('heating-angle',{heat:lab.snapshot()}).ready);
});
