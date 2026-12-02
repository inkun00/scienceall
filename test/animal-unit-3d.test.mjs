import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import { initializePhysics } from '../app/physics/piston3d.js';
import {
  CLASSIFY_SPECIMENS,
  HABITAT_SPECS,
  evaluateLandSample,
  evaluateSwimGloveTrial,
  evaluateWaterAirSample,
  inspectAnimalWithLens,
} from '../app/physics/animalUnit3d.js';

test('magnifying lens inspection reports objective wing and leg counts without subjective criteria', () => {
  const df = inspectAnimalWithLens('dragonfly', 4);
  const sn = inspectAnimalWithLens('snail', 4);
  const fr = inspectAnimalWithLens('frog', 4);
  assert.equal(df.wings, 4);
  assert.equal(df.legs, 6);
  assert.equal(df.tray, 'wings');
  assert.equal(sn.wings, 0);
  assert.equal(sn.tray, 'no-wings');
  assert.equal(fr.wings, 0);
  assert.equal(fr.legs, 4);
  assert.equal(fr.tray, 'no-wings');
  assert.equal(df.fieldMm, 15.0);
});

test('land animal biomechanics capture mole digging, rabbit ballistic leap, and earthworm peristalsis', () => {
  const mole = evaluateLandSample('mole', 2.5);
  const rabbit = evaluateLandSample('rabbit', 0.3);
  const worm = evaluateLandSample('earthworm', 2.5);
  assert.ok(mole.distanceCm > 5 && mole.digMarks > 2, 'Mole should advance with positive digging force marks');
  assert.ok(rabbit.heightCm > 25 && rabbit.peakCm >= rabbit.heightCm, 'Rabbit should leap above ground');
  assert.ok(worm.distanceCm > 5 && worm.segments.length === 10, 'Earthworm should crawl with 10 segments');
});

test('water and air animal propulsion yields positive push marks and butterfly lift exceeds weight', () => {
  const fish = evaluateWaterAirSample('fish', 1.8);
  const duck = evaluateWaterAirSample('duck', 1.8);
  const bf = evaluateWaterAirSample('butterfly', 1.8);
  assert.ok(fish.pushMarks > 0 && fish.distCm > 20);
  assert.ok(duck.pushMarks > fish.pushMarks, 'Broader webbed foot generates greater water push than small fish fin');
  assert.equal(bf.liftGreaterThanWeight, true);
  assert.ok(bf.riseCm > 0);
});

test('webbed swim glove produces greater water push and distance than bare hand at equal stroke speed', () => {
  const bare = evaluateSwimGloveTrial('bare', 100, 4.0);
  const midGlove = evaluateSwimGloveTrial('webbed', 250, 4.0);
  const wideGlove = evaluateSwimGloveTrial('webbed', 350, 4.0);
  assert.ok(midGlove.pushMarks > bare.pushMarks, 'Webbed glove pushes water harder than bare hand');
  assert.ok(wideGlove.pushMarks > midGlove.pushMarks, 'Larger webbed area increases push marks');
  assert.ok(midGlove.distanceCm > bare.distanceCm, 'Webbed glove travels farther in equal time');
});

test('Rapier 3D 6-DOF dropped specimen lands inside sorting tray without tunneling', async () => {
  await initializePhysics();
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = 1 / 60;
  try {
    world.createCollider(RAPIER.ColliderDesc.cuboid(3, 0.12, 3).setTranslation(0, -0.12, 0).setFriction(0.7));
    const tray = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(-1.02, 0, -0.42));
    world.createCollider(RAPIER.ColliderDesc.cuboid(0.75, 0.025, 0.525).setTranslation(0, 0.025, 0).setFriction(0.72), tray);

    const frog = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(-1.02, 0.65, -0.42).setCcdEnabled(true));
    world.createCollider(RAPIER.ColliderDesc.cuboid(0.18, 0.12, 0.16).setMass(1.0).setFriction(0.65).setRestitution(0.1), frog);
    for (let i = 0; i < 120; i++) world.step();
    const y = frog.translation().y;
    assert.ok(y >= 0.15 && y <= 0.21, `Expected frog resting on tray felt (~0.17 m), got ${y}`);
  } finally {
    world.free();
  }
});

test('Rapier 3D rabbit ballistic leap clears woodland stump and lands cleanly on grass surface', async () => {
  await initializePhysics();
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = 1 / 60;
  try {
    // Terrarium grass surface top at Y = 0.7425
    world.createCollider(RAPIER.ColliderDesc.cuboid(2.08, 0.37, 0.50).setTranslation(0, 0.3725, -0.10).setFriction(0.75));
    // Tree stump hurdle at X = 0.05, top Y = 0.96
    world.createCollider(RAPIER.ColliderDesc.cylinder(0.11, 0.14).setTranslation(0.05, 0.85, -0.08).setFriction(0.6));

    const rabbit = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic().setTranslation(-1.30, 0.91, -0.08).enabledRotations(false, false, true).setLinearDamping(0.25).setCcdEnabled(true),
    );
    world.createCollider(RAPIER.ColliderDesc.cuboid(0.16, 0.16, 0.12).setMass(1.5).setFriction(0.82), rabbit);
    rabbit.setLinvel({ x: 2.05, y: 4.15, z: 0 }, true);

    let peakY = 0;
    for (let i = 0; i < 90; i++) {
      world.step();
      peakY = Math.max(peakY, rabbit.translation().y);
    }
    const end = rabbit.translation();
    assert.ok(peakY > 1.45, `Expected rabbit to jump clearly above stump (>1.45 m), got ${peakY}`);
    assert.ok(end.x > 0.15, `Expected rabbit to clear stump at x=0.05, landed at x=${end.x}`);
    assert.ok(end.y >= 0.85 && end.y <= 0.98, `Expected rabbit settled on grass (~0.90 m), got y=${end.y}`);
  } finally {
    world.free();
  }
});

test('Rapier 3D hydrodynamic swim sled travels farther with webbed glove than bare hand', async () => {
  await initializePhysics();
  function runSled(paddleId) {
    const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    world.timestep = 1 / 60;
    try {
      const sled = world.createRigidBody(
        RAPIER.RigidBodyDesc.dynamic().setTranslation(-1.32, 0, 0)
          .enabledTranslations(true, false, false).enabledRotations(false, false, false).setLinearDamping(0.15),
      );
      world.createCollider(RAPIER.ColliderDesc.cuboid(0.28, 0.06, 0.18).setMass(2.0), sled);
      const trial = evaluateSwimGloveTrial(paddleId, 275, 2.0);
      for (let i = 0; i < 150; i++) {
        sled.resetForces(true);
        const vx = sled.linvel().x;
        const drag = 3.2 * vx * Math.abs(vx);
        sled.addForce({ x: trial.thrustN * 0.42 - drag, y: 0, z: 0 }, true);
        world.step();
      }
      return sled.translation().x - (-1.32);
    } finally {
      world.free();
    }
  }
  const bareDist = runSled('bare');
  const webbedDist = runSled('webbed');
  assert.ok(webbedDist > bareDist * 1.4, `Expected webbed glove sled (${webbedDist.toFixed(2)} m) to beat bare hand (${bareDist.toFixed(2)} m)`);
});

test('all three habitat specs map cleanly to distinct animals and clues', () => {
  const keys = Object.keys(HABITAT_SPECS);
  assert.deepEqual(keys.sort(), ['desert', 'ice', 'mountain']);
  assert.equal(Object.keys(CLASSIFY_SPECIMENS).length, 3);
});
