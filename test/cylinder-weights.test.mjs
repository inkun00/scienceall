import assert from 'node:assert/strict';
import { test } from 'node:test';
import { advanceWeights, bearingHeight, createWeightWorld, followSupports, moveHeldDisc, onPiston, rig } from '../app/physics/cylinder-weights.js';
import { cylinderStrokePerMl } from '../app/physics/gas-cylinder.js';

test('a falling disc first transfers its weight and impact at the bearing', () => {
  const volume = 80;
  const discs = createWeightWorld(volume, []);
  const disc = discs[0];
  const distance = 30;
  Object.assign(disc, { x: rig.pistonX, y: bearingHeight(volume) - rig.discHeight / 2 - distance, support: null });
  assert.deepEqual(advanceWeights(discs, volume, .04), []);
  assert.equal(onPiston(discs, disc), false);
  const [landing] = advanceWeights(discs, volume, .2);
  assert.equal(landing.disc, disc);
  const expectedSpeed = Math.sqrt(2 * 9.81 * distance * cylinderStrokePerMl / rig.scale);
  assert.ok(Math.abs(landing.speedMps - expectedSpeed) < 1e-8);
  assert.equal(onPiston(discs, disc), true);
  assert.equal(disc.y + rig.discHeight / 2, bearingHeight(volume));
  assert.deepEqual(advanceWeights(discs, volume, .1), []);
  assert.equal(moveHeldDisc(discs, disc, disc.x + 4, disc.y, volume), 'piston');
  assert.equal(moveHeldDisc(discs, disc, disc.x, disc.y - 4, volume), null);
});

test('saved discs follow their own support as the piston moves, including adjacent loads', () => {
  const discs = createWeightWorld(80, [2, 0, 1], { 2: { x: 120 }, 0: { x: 163 }, 1: { x: 159 } });
  assert.deepEqual(discs.map((d) => d.support), ['piston', 0, 'piston']);
  assert.deepEqual(discs.map((d) => d.x), [163, 159, 120]);
  followSupports(discs, 50);
  assert.equal(discs[0].y + rig.discHeight / 2, bearingHeight(50));
  assert.equal(discs[1].y + rig.discHeight, discs[0].y);
  assert.equal(discs[2].y, discs[0].y);
});

test('loose discs restore on the rim, floor and other discs without acquiring phantom loads', () => {
  const discs = createWeightWorld(80, [], { 0: { x: 50, y: 4 }, 1: { x: 50, y: 150 }, 2: { x: 186, y: 20 } });
  assert.equal(discs[0].support, 1);
  assert.equal(discs[1].support, 'floor');
  assert.equal(discs[2].support, 'rim');
  assert.equal(discs[2].x, 186);
  assert.equal(discs[2].y, rig.boreTop - rig.discHeight / 2);
  const legacy = createWeightWorld(66.7, [2], { 0: { x: rig.pistonX, y: 3 }, 2: { x: 300, y: 145 } });
  assert.equal(legacy.filter((d) => onPiston(legacy, d)).length, 1);
  assert.equal(legacy[2].x, rig.pistonX);
});

test('a sideways approach below the bearing cannot pull a weight through or teleport it onto the piston', () => {
  const discs = createWeightWorld(80, []);
  const disc = discs[0];
  Object.assign(disc, { support: null, x: 230, y: 70 });
  assert.equal(moveHeldDisc(discs, disc, 130, 70, 80), null);
  assert.equal(disc.y, 70);
  assert.ok(disc.x > rig.pistonX + rig.pistonHalfWidth);
  moveHeldDisc(discs, disc, 130, 35, 80);
  assert.equal(disc.x, 130);
});
