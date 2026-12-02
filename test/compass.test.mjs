import assert from 'node:assert/strict';
import test from 'node:test';
import { compassBearing, createMagnetTrial, magnetForce, magnetSize, projectMagnetPoint,
  unprojectMagnetPoint } from '../app/physics/magnets.js';

test('a compass follows the local pole field and returns north away from the magnet', () => {
  const bar = { x: 200, y: 96, northAngle: 0 };
  const eastOfBar = { x: 250, y: 96 };
  const near = compassBearing(eastOfBar, [bar]);
  const reversed = compassBearing(eastOfBar, [{ ...bar, northAngle: Math.PI }]);
  assert.ok(near > 70 && near < 90);
  assert.ok(reversed > 270 && reversed < 290);
  assert.ok(compassBearing({ x: 390, y: 96 }, [bar]) < 10);
  assert.equal(compassBearing(eastOfBar, []), 0);
});

test('depth and elevation change the same bar field that turns the compass', () => {
  const bar = { x: 0, y: 7, z: 0, northAngle: 0 };
  const probe = { x: 50, y: 7, z: 0 };
  const near = compassBearing(probe, [bar]);
  const higher = compassBearing(probe, [{ ...bar, y: 55 }]);
  assert.ok(higher > 0 && higher < near);
  const front = compassBearing({ ...probe, z: 24 }, [bar]);
  const back = compassBearing({ ...probe, z: -24 }, [bar]);
  assert.ok(front > back);
  const projected = projectMagnetPoint(probe);
  const recovered = unprojectMagnetPoint(projected.x, projected.y, probe.y);
  assert.ok(Math.abs(recovered.z - probe.z) < 1e-9);
});

test('the bar force is equal and opposite on all three axes and changes with orientation', () => {
  const left = { x: -35, y: 7, z: -10, northAngle: 0 };
  const right = { x: 36, y: 22, z: 30, northAngle: Math.PI / 2 };
  const force = magnetForce(right, left);
  const reverse = magnetForce(left, right);
  for (const axis of ['x', 'y', 'z']) {
    assert.ok(Math.abs(force[axis]) > .1);
    assert.ok(Math.abs(force[axis] + reverse[axis]) < 1e-9);
  }
  const flipped = magnetForce({ ...right, northAngle: right.northAngle + Math.PI }, left);
  for (const axis of ['x', 'y', 'z']) assert.ok(Math.abs(force[axis] + flipped[axis]) < 1e-9);
});

test('an elevated bar falls and the off-axis bars move along the tray depth', async () => {
  const left = { x: -38, y: 7, z: 0, northAngle: 0 };
  const right = { x: 28, y: 39, z: 25, northAngle: 0 };
  const trial = await createMagnetTrial({ bars: [left, right] });
  try {
    assert.ok(trial.step().bars[1].y < right.y);
    let settled;
    for (let i = 0; i < 96; i++) settled = trial.step().bars;
    assert.ok(Math.abs(settled[1].y - magnetSize.y / 2) < .1);
    assert.ok(Math.abs(settled[1].z - right.z) > 1);
    assert.ok(Math.abs(settled[0].z - left.z) > 1);
  } finally { trial.dispose(); }
});
