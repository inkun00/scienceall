import test from 'node:test';
import assert from 'node:assert/strict';
import { elapsedSeconds, observationDays, formatDays } from '../app/labs/frameTime.js';
import { windAtStem, evaluateStemWindPair, pondLift } from '../app/physics/plantUnit3d.js';
import { paddleForce } from '../app/physics/animalUnit3d.js';

test('slow interactive frames retain physical time, sleep and backwards timestamps do not', () => {
  for (const hz of [5, 15, 30, 60, 120]) {
    let t = 0;
    for (let i = 1; i <= hz; i++) t += elapsedSeconds(i * 1000 / hz, (i - 1) * 1000 / hz);
    assert.ok(Math.abs(t - 1) < 1e-12);
  }
  assert.equal(elapsedSeconds(1000000, 0), 0);
  assert.equal(elapsedSeconds(0, 50), 0);
});

test('long observations retain wall time and add only explicitly requested preview days', () => {
  const start = 123456789;
  assert.equal(observationDays(start, null), 0);
  assert.equal(observationDays(start + 43200000, start), .5);
  assert.equal(observationDays(start + 43200000, start, 2), 2.5);
  assert.equal(formatDays(2.5), '2일 12:00:00');
  assert.equal(observationDays(start + 86400000 * 7, start), 7);
});

test('wind only reaches stems in front and weakens off-axis', () => {
  const fan = { x: -1, y: .89, z: 0 }, axis = { x: 1, y: 0, z: 0 };
  assert.equal(windAtStem(4, fan, axis, -1.5), 0);
  assert.equal(windAtStem(4, fan, axis, .75), 4);
  assert.ok(windAtStem(4, { ...fan, z: .8 }, axis, .75) < .1);
  assert.equal(evaluateStemWindPair(0).dandelionBendMm, 0);
});

test('paddle water resistance changes sign, scales with area and relative speed squared', () => {
  assert.equal(paddleForce(250, 0), 0);
  assert.equal(paddleForce(100, 1), 5);
  assert.equal(paddleForce(100, -1), -5);
  assert.equal(paddleForce(200, .5), 2.5);
});

test('pond buoyancy depends on submerged volume and balances weight near the surface', () => {
  const weight = .7 * 9.81;
  assert.equal(pondLift('hyacinth', 1.6, .7).lift, 0);
  assert.ok(pondLift('hyacinth', .75, .7).lift > weight);
  assert.ok(pondLift('vallisneria', .5, .7).lift < weight);
  const lilyAtRest = 1.08 - .048 - .024 * .7;
  assert.ok(Math.abs(pondLift('lily', lilyAtRest, .7).lift - weight) < 1e-10);
});
