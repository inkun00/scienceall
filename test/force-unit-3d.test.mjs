import assert from 'node:assert/strict';
import { test } from 'node:test';
import { forceToMarks, NEWTONS_PER_MARK } from '../app/physics/cargoPush.js';
import {
  balanceTorque,
  leverMechanicalAdvantage,
  rampGravityMarks,
  stepBalanceBeam,
  stepLeverLift,
  stepRampCart,
  stepSpringOscillator,
  targetSpringExtension,
} from '../app/physics/forceUnit3d.js';

test('grade-3 force scale converts SI Newtons to intuitive marks (칸)', () => {
  assert.equal(forceToMarks(0), 0);
  assert.equal(forceToMarks(NEWTONS_PER_MARK * 4), 4);
  assert.ok(forceToMarks(44.15) > forceToMarks(8.83) * 4.5);
});

test('balance beam tilts toward heavier torque and settles level when balanced', () => {
  const equal = balanceTorque({ '0': 'left', '2': 'right' });
  assert.equal(equal.direction, 0);

  const leftHeavy = balanceTorque({ '1': 'left', '0': 'right' });
  assert.equal(leftHeavy.direction, 1);

  // Moving heavier mass closer to fulcrum (notch 2 vs notch 4) restores balance: 2*2 == 1*4
  const leverBalanced = balanceTorque({ '1': 'left', '0': 'right' }, 2, 4);
  assert.equal(leverBalanced.direction, 0);

  let beam = { angle: 0, omega: 0 };
  for (let i = 0; i < 120; i++) {
    beam = stepBalanceBeam({ ...beam, torque: leftHeavy.torque, dt: 1 / 60 });
  }
  assert.ok(beam.angle > 0.08 && beam.settled);
});

test('spring scale obeys additive Hooke law and settles to target extension', () => {
  assert.equal(targetSpringExtension(['cloth']), 2);
  assert.equal(targetSpringExtension(['iron']), 5);
  assert.equal(targetSpringExtension(['cloth', 'iron']), 7);

  let osc = { extensionCm: 0, velocityCm: 0 };
  for (let i = 0; i < 180; i++) {
    osc = stepSpringOscillator({ ...osc, targetCm: 5, dt: 1 / 60 });
  }
  assert.equal(osc.extensionCm, 5);
  assert.equal(osc.steady, true);
});

test('lever requires less force when fulcrum is closer to the heavy lid', () => {
  const nearLid = leverMechanicalAdvantage(0.45);
  const farFromLid = leverMechanicalAdvantage(-0.45);
  assert.ok(nearLid.requiredMarks < farFromLid.requiredMarks);
  assert.ok(nearLid.advantage > farFromLid.advantage);

  // Pushing with 4 marks lifts the lid when fulcrum is near lid, but not when far away.
  let nearState = { lift: 0, velocity: 0 };
  let farState = { lift: 0, velocity: 0 };
  for (let i = 0; i < 90; i++) {
    nearState = stepLeverLift({ ...nearState, appliedMarks: 4.5, fulcrumX: 0.45, assembled: true, dt: 1 / 60 });
    farState = stepLeverLift({ ...farState, appliedMarks: 4.5, fulcrumX: -0.45, assembled: true, dt: 1 / 60 });
  }
  assert.equal(nearState.lifted, true);
  assert.equal(farState.lifted, false);
});

test('gentle 5 m ramp requires less pushing force than steep 2 m ramp for the same 1 m rise', () => {
  const steep = rampGravityMarks('steep');
  const gentle = rampGravityMarks('long');
  assert.ok(Math.abs(steep.minMarks - 5) < 1e-9);
  assert.ok(Math.abs(gentle.minMarks - 2) < 1e-9);

  // Pushing with 3.5 marks drives cart up the gentle ramp, but not the steep ramp.
  let steepCart = { positionM: 0, velocityM: 0 };
  let gentleCart = { positionM: 0, velocityM: 0 };
  for (let i = 0; i < 120; i++) {
    steepCart = stepRampCart({ rampId: 'steep', ...steepCart, pushMarks: 3.5, dt: 1 / 60 });
    gentleCart = stepRampCart({ rampId: 'long', ...gentleCart, pushMarks: 3.5, dt: 1 / 60 });
  }
  assert.equal(steepCart.positionM, 0);
  assert.ok(gentleCart.positionM > 0.8);
});
