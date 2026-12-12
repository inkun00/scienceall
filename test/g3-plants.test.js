import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  leafInTray, evaluateFastenerPull, evaluateDesertWater, windAtStem, pondCurrentForce,
  desertScaleUnderPot, desertCanCompare, DESERT_SCALE_TOP,
} from '../app/physics/plantUnit3d.js';

test('leaf must rest inside the felt rather than balancing on a lip', () => {
  const p = {x: 1.02, y: .075, z: -.42};
  assert.equal(leafInTray(p, 0), 'teeth');
  assert.equal(leafInTray({...p, x: -1.02}, 0), 'smooth');
  assert.equal(leafInTray({...p, x: .375}, 0), null);
  assert.equal(leafInTray({...p, y: .28}, 0), null);
  assert.equal(leafInTray(p, .45), null);
});

test('wind depends on axis, distance and off-axis displacement', () => {
  const fan = {x: -1.18, y: 1, z: 0}, axis = {x: 1, y: 0, z: 0};
  assert.equal(windAtStem(4, fan, axis, .75, 1), 4);
  assert.equal(windAtStem(4, fan, axis, -2, 1), 0);
  assert.ok(windAtStem(4, fan, axis, 4, 1) < 2);
  assert.ok(windAtStem(4, {...fan, z: .5}, axis, .75, 1) < 1);
});

test('pond drag follows flow relative to body and opposes root displacement', () => {
  assert.equal(pondCurrentForce(0, 0, 1, 0), 0);
  assert.ok(pondCurrentForce(.3, 0, 1, 0) > 0);
  assert.ok(pondCurrentForce(.3, .4, 1, 0) < 0);
  assert.ok(pondCurrentForce(0, 0, 1, .1) < 0);
});

test('paired readings need separated, supported pots, VPD follows humidity', () => {
  assert.equal(desertScaleUnderPot({x: .34, y: DESERT_SCALE_TOP, z: 0}, 0, 1, [0]), -1);
  assert.equal(desertCanCompare([0, -1]), false);
  assert.equal(desertCanCompare([1, 1]), false);
  assert.equal(desertCanCompare([1, 0]), true);
  const dry = evaluateDesertWater(7, 20), humid = evaluateDesertWater(7, 75);
  assert.ok(dry.broadWaterG < humid.broadWaterG);
  assert.ok(dry.cactusWaterG < humid.cactusWaterG);
  assert.equal(dry.cactusLostG + dry.cactusWaterG, 100);
});

test('unmounted pad and compression produce no tension. 0.8 N at 250 N/m stretches 3.2 mm', () => {
  assert.equal(evaluateFastenerPull(0, 10).detached, false);
  assert.equal(evaluateFastenerPull(5, -2).extensionCm, 0);
  assert.equal(evaluateFastenerPull(5, 2).extensionCm, .32);
  assert.equal(evaluateFastenerPull(15, 6).extensionCm, .96);
  assert.equal(evaluateFastenerPull(15, 5.99).detached, false);
});
