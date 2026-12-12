import assert from 'node:assert/strict';
import { test } from 'node:test';
import { targetSpringExtension, stepSpringOscillator, rampPose, rampGravityMarks, leverContact } from '../app/physics/forceUnit3d.js';

test('each load contributes its weight only once and heavier loads oscillate longer', () => {
  assert.equal(targetSpringExtension(['iron','iron','cloth']),7);
  function firstPeak(targetCm) {
    let s = {extensionCm:0, velocityCm:0};
    for(let i=0;i<180;i++){
      s=stepSpringOscillator({...s,targetCm});
      if(s.velocityCm<0) return i;
    }
    assert.fail('no peak');
  }
  assert.ok(firstPeak(2)<firstPeak(5));
});

test('the top surface spans the indicated length, from floor to dock', () => {
  for (const id of ['steep','long']) {
    const {spec,sinTheta}=rampGravityMarks(id);
    const {x,y,angleZ}=rampPose(id);
    assert.ok(Math.abs(Math.sin(angleZ)-sinTheta)<1e-8);
    assert.ok(Math.abs(x+spec.lengthM/2*Math.cos(angleZ)-.035*sinTheta-1.43)<1e-8);
    assert.ok(Math.abs(y-spec.lengthM/2*sinTheta+.035*Math.cos(angleZ))<1e-8);
  }
});

test('prying requires a seated bar at the actual handle distance', () => {
  assert.equal(leverContact(-.55,0,-.25,-1).inserted,false);
  assert.equal(leverContact(-.18,0,.42,-1).inserted,true);
  assert.ok(leverContact(-.18,0,.42,-1).effortArm>leverContact(-.18,0,.42,-.5).effortArm);
});
