import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  CABINET,
  CRATES,
  MAX_HAND_FORCE,
  createCargoPushState,
  handForceVector,
  readCargoPush,
  staticFrictionLimit,
  stepCrateMotion,
  stepDoorHinge,
  stepDrawerSlide,
} from '../app/physics/cargoPush.js';

test('book-filled crate requires five times the static breakaway force of the empty crate on the same floor', () => {
  const emptyLimit = staticFrictionLimit(CRATES.empty.mass);
  const heavyLimit = staticFrictionLimit(CRATES.heavy.mass);
  assert.ok(Math.abs(heavyLimit / emptyLimit - 5) < 1e-9);

  // Applying 20 N moves the empty crate (limit ~8.8 N) but leaves the heavy crate (~44.1 N) stationary.
  const emptyStep = stepCrateMotion({ mass: CRATES.empty.mass, vx: 0, vz: 0, fx: 20, fz: 0, dt: 1 / 60 });
  const heavyStep = stepCrateMotion({ mass: CRATES.heavy.mass, vx: 0, vz: 0, fx: 20, fz: 0, dt: 1 / 60 });
  assert.equal(emptyStep.moving, true);
  assert.equal(emptyStep.brokeStatic, true);
  assert.ok(emptyStep.vx > 0);

  assert.equal(heavyStep.moving, false);
  assert.equal(heavyStep.brokeStatic, false);
  assert.equal(heavyStep.vx, 0);

  // Applying 50 N breaks static friction on the heavy crate as well.
  const heavyMove = stepCrateMotion({ mass: CRATES.heavy.mass, vx: 0, vz: 0, fx: 50, fz: 0, dt: 1 / 60 });
  assert.equal(heavyMove.moving, true);
  assert.equal(heavyMove.brokeStatic, true);
  assert.ok(heavyMove.vx > 0);
});

test('sliding crate decelerates to a clean stop under kinetic friction when released', () => {
  let vx = 1.2;
  let vz = 0;
  for (let i = 0; i < 60; i++) {
    const next = stepCrateMotion({ mass: CRATES.empty.mass, vx, vz, fx: 0, fz: 0, dt: 1 / 60 });
    vx = next.vx;
    vz = next.vz;
  }
  assert.equal(vx, 0);
  assert.equal(vz, 0);
});

test('hand spring force vector points from crate to hand target and clamps at maximum student force', () => {
  const shortPull = handForceVector({ x: 0, z: 0 }, { x: 0.2, z: 0 });
  assert.ok(shortPull.fx > 0 && shortPull.magnitude < MAX_HAND_FORCE);

  const farPull = handForceVector({ x: 0, z: 0 }, { x: 5, z: 0 });
  assert.ok(Math.abs(farPull.magnitude - MAX_HAND_FORCE) < 1e-9);
});

test('cabinet door pushes open inward and drawer pulls open outward within physical stops', () => {
  let door = { angle: 0, omega: 0 };
  for (let i = 0; i < 90; i++) {
    door = stepDoorHinge({ ...door, appliedTorque: 4.5, dt: 1 / 60 });
  }
  assert.ok(door.angle >= CABINET.doorOpenThreshold && door.angle <= CABINET.doorMaxAngle);

  let drawer = { ext: 0, vel: 0 };
  for (let i = 0; i < 90; i++) {
    drawer = stepDrawerSlide({ ...drawer, appliedForce: 10, dt: 1 / 60 });
  }
  assert.ok(drawer.ext >= CABINET.drawerOpenThreshold && drawer.ext <= CABINET.drawerMaxExt);
});

test('cargo push observation state requires all four physical manipulations before ready', () => {
  const initial = createCargoPushState();
  assert.equal(readCargoPush(initial).ready, false);

  const complete = createCargoPushState({
    doorMoved: true,
    drawerMoved: true,
    emptyStartForce: 9.1,
    heavyStartForce: 44.6,
  });
  const reading = readCargoPush(complete);
  assert.equal(reading.ready, true);
  assert.ok(Math.abs(reading.forceDifference - 35.5) < 1e-9);
});
