import assert from 'node:assert/strict';
import { test } from 'node:test';
import RAPIER from '@dimforge/rapier3d-compat';
import { initializePhysics } from '../app/physics/piston3d.js';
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

test('Rapier 3D 6-DOF dropped weight falls onto tabletop and collides without tunneling', async () => {
  await initializePhysics();
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = 1 / 60;
  try {
    world.createCollider(RAPIER.ColliderDesc.cuboid(4, 0.12, 4).setTranslation(0, -0.12, 0).setFriction(0.6));
    const weight = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0, 1.2, 0).setCcdEnabled(true));
    world.createCollider(RAPIER.ColliderDesc.cylinder(0.10, 0.125).setFriction(0.6).setRestitution(0.14), weight);
    for (let i = 0; i < 120; i++) world.step();
    const y = weight.translation().y;
    assert.ok(y >= 0.08 && y <= 0.14, `Expected weight resting at ~0.10 m, got ${y}`);
  } finally {
    world.free();
  }
});

test('Rapier 3D lever bar resting on convex-hull fulcrum physically lifts hinged hatch lid', async () => {
  await initializePhysics();
  function simulateLever(fulcrumX, pushN) {
    const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    world.timestep = 1 / 60;
    try {
      world.createCollider(RAPIER.ColliderDesc.cuboid(4, 0.12, 4).setTranslation(0, -0.12, 0).setFriction(0.8));
      const anchor = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(1.42, 0, 0));
      world.createCollider(RAPIER.ColliderDesc.cuboid(0.62, 0.18, 0.07).setTranslation(0, 0.18, -0.52), anchor);
      world.createCollider(RAPIER.ColliderDesc.cuboid(0.62, 0.18, 0.07).setTranslation(0, 0.18, 0.52), anchor);
      world.createCollider(RAPIER.ColliderDesc.cuboid(0.09, 0.18, 0.46).setTranslation(0.53, 0.18, 0), anchor);
      world.createCollider(RAPIER.ColliderDesc.cuboid(0.08, 0.12, 0.46).setTranslation(-0.54, 0.12, 0), anchor);

      const lid = world.createRigidBody(
        RAPIER.RigidBodyDesc.dynamic().setTranslation(1.42, 0.415, 0).setAngularDamping(3.5).setCcdEnabled(true),
      );
      world.createCollider(RAPIER.ColliderDesc.cuboid(0.57, 0.05, 0.50).setDensity(40.0).setFriction(0.6), lid);
      const joint = RAPIER.JointData.revolute({ x: 0.57, y: 0.415, z: 0 }, { x: 0.57, y: 0, z: 0 }, { x: 0, y: 0, z: 1 });
      const created = world.createImpulseJoint(joint, anchor, lid, true);
      created.setLimits(-0.62, 0.01);

      const fulcrum = world.createRigidBody(
        RAPIER.RigidBodyDesc.dynamic().setTranslation(fulcrumX, 0.145, 0)
          .enabledTranslations(true, true, false).enabledRotations(false, false, false).setLinearDamping(2.0).setCcdEnabled(true),
      );
      const verts = new Float32Array([
        -0.19, -0.145, -0.29,  0.19, -0.145, -0.29,  0.0, 0.145, -0.29,
        -0.19, -0.145,  0.29,  0.19, -0.145,  0.29,  0.0, 0.145,  0.29,
      ]);
      world.createCollider(RAPIER.ColliderDesc.convexHull(verts).setDensity(160.0).setFriction(0.95), fulcrum);

      const bar = world.createRigidBody(
        RAPIER.RigidBodyDesc.dynamic().setTranslation(-0.18, 0.325, 0)
          .enabledTranslations(true, true, false).enabledRotations(false, false, true)
          .setLinearDamping(1.2).setAngularDamping(2.2).setCcdEnabled(true),
      );
      world.createCollider(RAPIER.ColliderDesc.cuboid(1.20, 0.030, 0.055).setDensity(220.0).setFriction(0.85), bar);

      for (let i = 0; i < 90; i++) {
        bar.resetForces(true);
        bar.resetTorques(true);
        const bp = bar.translation();
        const bq = bar.rotation();
        const ang = Math.asin(bq.z) * 2;
        bar.addForceAtPoint(
          { x: 0, y: -pushN, z: 0 },
          { x: bp.x - Math.cos(ang), y: bp.y - Math.sin(ang), z: 0 },
          true,
        );
        world.step();
      }
      return {
        lidY: lid.translation().y,
        lidOpenRad: Math.max(0, -(Math.asin(lid.rotation().z) * 2)),
        barY: bar.translation().y,
      };
    } finally {
      world.free();
    }
  }

  const nearResult = simulateLever(0.45, 24);
  const farResult = simulateLever(-0.30, 24);
  assert.ok(nearResult.lidY > 0.45 && nearResult.lidOpenRad > 0.06, `Close fulcrum should lift lid cleanly, got ${JSON.stringify(nearResult)}`);
  assert.ok(nearResult.barY > 0.10 && nearResult.barY < 0.60, `Bar should stay seated on fulcrum without flying away, got y=${nearResult.barY}`);
  assert.ok(farResult.lidY < 0.42 && farResult.lidOpenRad < 0.02, `Far fulcrum with same gentle force should NOT lift lid, got ${JSON.stringify(farResult)}`);
});

test('Rapier 3D 6-DOF cart released on ramp accelerates down and continues coasting on flat floor', async () => {
  await initializePhysics();
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = 1 / 60;
  try {
    world.createCollider(RAPIER.ColliderDesc.cuboid(6, 0.12, 3).setTranslation(0, -0.12, 0).setFriction(0.05));
    const ang = 0.48;
    const qz = Math.sin(ang / 2);
    const qw = Math.cos(ang / 2);
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(1.01, 0.035, 0.44).setTranslation(0.55, 0.48, 0).setRotation({ x: 0, y: 0, z: qz, w: qw }).setFriction(0.05),
    );
    const cart = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0.6, 0.85, 0).setCcdEnabled(true));
    world.createCollider(RAPIER.ColliderDesc.cuboid(0.32, 0.10, 0.26).setFriction(0.05), cart);
    for (let i = 0; i < 120; i++) world.step();
    assert.ok(cart.translation().x < -0.6, `Expected cart to roll down ramp and coast past x=-0.6, got ${cart.translation().x}`);
    assert.ok(cart.translation().y >= 0.05 && cart.translation().y < 0.4, `Expected cart on floor, got y=${cart.translation().y}`);
  } finally {
    world.free();
  }
});
