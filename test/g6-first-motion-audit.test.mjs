import test from 'node:test';
import assert from 'node:assert/strict';
import {createMotionApparatus} from '../app/labs/g6Motion3dRuntime.js';
import {faster,record} from '../app/physics/g6Term1AUnit3d.js';
const step=(l,n)=>{for(let i=0;i<n;i++)l.step();};
function drag(l,id,x,z){
  l.grab(id);l.move({x,y:id==='Line'?.18:.23,z});step(l,75);l.release();step(l,45);
}
test('same displayed finish time is a tie',()=>assert.equal(faster(3.331,3.333),'같은 빠르기'));
test('old tied readings retain both the evidence and the superseded verdict',()=>{
  const old={entries:['A 14.1 cm / B 14.1 cm','A 3.33 s / B 3.33 s','B가 더 빠름']};
  const saved=record('compare',old);
  assert.equal(saved.entries[2],'같은 빠르기');
  assert.equal(saved.previousVerdict,old.entries[2]);
  assert.deepEqual(record('compare',saved),saved);
});
test('old brake runs reopen intact and are archived before the first new measurement',async()=>{
  const entries=['높이 14.2 cm · 진입 1.08 m/s · 정지 0.20 m',
    '높이 32.4 cm · 진입 2.09 m/s · 정지 0.71 m','안전선까지 0.88 m 여유'];
  const l=await createMotionApparatus('braking',{initialValue:{entries}});
  try {
    assert.deepEqual(l.state.saved.entries,entries);
    l.launchBrake();step(l,260);
    const saved=l.state.saved;
    assert.ok(saved.flatBrake && saved.entries[0] && !saved.ready);
    assert.deepEqual(saved.previousBrake,entries);
    assert.deepEqual(saved.entries.slice(1),['','']);
    assert.deepEqual(record('braking',saved),saved);
  } finally {l.physics.dispose();}
});
test('flat surface choice does not change the velocity entering the braking zone',async()=>{
  const speeds=[];
  for(const wet of [false,true]){
    const l=await createMotionApparatus('braking');
    try {
      drag(l,'Line',1.29,-.2);
      if(wet)l.toggleSurface();
      l.chooseHeight(1);l.launchBrake();
      for(let k=0;k<180 && l.carts[0].body.translation().x<-.45;k++)l.step();
      speeds.push(l.carts[0].body.linvel().x);
    } finally {l.physics.dispose();}
  }
  assert.ok(Math.abs(speeds[0]-speeds[1])<.001,JSON.stringify(speeds));
});
test('a rebound between gate stamps is not distance divided by elapsed time',async()=>{
  const l=await createMotionApparatus('speed-gates');
  try {
    drag(l,'Gate0',-.4,-.2);drag(l,'Gate1',.4,-.2);drag(l,'Cart',0,-.2);
    l.pushCart();step(l,300);
    assert.ok(!l.state.saved.ready);
    assert.match(l.state.message,/바깥|충돌|방향/);
  } finally {l.physics.dispose();}
});
test('identical ramp releases remain comparable after different waiting times',async()=>{
  const l=await createMotionApparatus('braking');
  try {
    drag(l,'Line',1.29,-.2);
    const distances=[];
    for(const delay of [0,17,59,103]){
      l.chooseHeight(0);step(l,delay);l.launchBrake();step(l,260);
      distances.push(l.carts[0].body.translation().x+.45);
    }
    console.log('low dry stops (m)',distances);
    assert.ok(Math.max(...distances)-Math.min(...distances)<.02);
    l.toggleSurface();l.chooseHeight(0);l.launchBrake();step(l,260);
    assert.ok(l.carts[0].body.translation().x+.45>1.5*distances[0]);
  } finally {l.physics.dispose();}
});
