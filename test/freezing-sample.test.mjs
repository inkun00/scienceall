import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createFreezingSample, measureFreezingSample, resizeWaterSample, stepFreezingSample } from '../app/physics/freezing-sample.js';

test('cooling takes power, contact and time; the plate cools ahead of the sample', () => {
  const start = createFreezingSample();
  assert.deepEqual(stepFreezingSample(start, { dock: 'ice' }, 600), start);
  const untouched = stepFreezingSample(start, { dock: 'scale', coldOn: true }, 60);
  assert.equal(untouched.energy, start.energy);
  assert.ok(untouched.coldPlate < 0);
  const touching = stepFreezingSample(start, { dock: 'ice', coldOn: true }, 5);
  assert.ok(touching.coldPlate < measureFreezingSample(touching).temperature);
  assert.ok(measureFreezingSample(touching).temperature < 20);
  const heavier = stepFreezingSample(createFreezingSample(120), { dock: 'ice', coldOn: true }, 30);
  const lighter = stepFreezingSample(createFreezingSample(20), { dock: 'ice', coldOn: true }, 30);
  assert.ok(measureFreezingSample(heavier).temperature > measureFreezingSample(lighter).temperature);
});

test('freezing and thawing traverse a latent-heat plateau, keeping mass and changing volume continuously', () => {
  const cold = { dock: 'ice', coldOn: true };
  const warm = { dock: 'water', hotOn: true };
  const partial = stepFreezingSample(createFreezingSample(), cold, 300);
  const more = stepFreezingSample(partial, cold, 150);
  for (const state of [partial, more]) {
    const r = measureFreezingSample(state);
    assert.equal(r.temperature, 0);
    assert.equal(r.ice + r.liquid, 100);
    assert.ok(r.ice > 0 && r.ice < 100 && r.volume > 100 && r.volume < 100 / .917);
  }
  assert.ok(measureFreezingSample(more).ice > measureFreezingSample(partial).ice);
  const frozen = stepFreezingSample(more, cold, 400);
  assert.equal(measureFreezingSample(frozen).phase, 'ice');
  const thawing = stepFreezingSample(frozen, warm, 150);
  assert.equal(measureFreezingSample(thawing).temperature, 0);
  assert.ok(measureFreezingSample(thawing).ice < 100);
  const liquid = measureFreezingSample(stepFreezingSample(thawing, warm, 300));
  assert.ok(liquid.volume > 100 && liquid.volume < measureFreezingSample(frozen).volume);
  assert.ok(liquid.temperature > 0);
});

test('liquid water occupies the least volume near 4 °C', () => {
  const start = createFreezingSample(100);
  const volumeAt = (temperature) => measureFreezingSample({ ...start, energy: 100 * (333.5 + 4.184 * temperature) }).volume;
  assert.ok(volumeAt(0) > volumeAt(4) && volumeAt(10) > volumeAt(4));
  assert.ok(Math.abs(volumeAt(15) - 100 / ((999.70 + 998.21) / 2000)) < 1e-8);
});

test('heater and refrigerator respond to adjustable electrical output before the vessel touches', () => {
  const initial = createFreezingSample();
  const settings = (n) => ({ dock: 'scale', coldOn: true, hotOn: true, coldPower: n, hotPower: n });
  assert.deepEqual(stepFreezingSample(initial, settings(0), 15), initial);
  const half = stepFreezingSample(initial, settings(50), 14);
  const full = stepFreezingSample(initial, settings(100), 14);
  assert.ok(full.coldPlate < half.coldPlate && half.coldPlate < 20);
  assert.ok(full.hotPlate > half.hotPlate && half.hotPlate > 20);
  assert.equal(initial.energy, full.energy);
});

test('an empty beaker stores heat in its glass and warms newly dispensed water', () => {
  const empty = createFreezingSample(0);
  assert.equal(measureFreezingSample(empty).temperature, null);
  const warm = stepFreezingSample(empty, { hotOn: true, dock: 'water' }, 40);
  assert.ok(warm.glassTemperature > 20);
  assert.equal(warm.energy, 0);
  const filled = resizeWaterSample(warm, 15);
  assert.ok(Math.abs(measureFreezingSample(filled).temperature - 20) < 1e-9);
  const mixed = stepFreezingSample(filled, { dock: 'scale' }, 2);
  assert.ok(measureFreezingSample(mixed).temperature > 20);
  const drained = resizeWaterSample(mixed, 0);
  assert.deepEqual(measureFreezingSample(drained), { ice: 0, liquid: 0, volume: 0, temperature: null, phase: 'empty' });
  assert.equal(drained.glassTemperature, mixed.glassTemperature);
});

test('switching off retains residual heat; saved mixed samples restore with the same enthalpy', () => {
  const start = createFreezingSample(100);
  const heated = stepFreezingSample(start, { dock: 'scale', hotOn: true }, 100);
  const switchedOff = stepFreezingSample(heated, { dock: 'water' }, 1);
  assert.ok(switchedOff.hotPlate < heated.hotPlate && switchedOff.energy > heated.energy);
  const mixed = stepFreezingSample(start, { dock: 'ice', coldOn: true }, 300);
  assert.deepEqual(createFreezingSample(100, 'mixed', mixed), mixed);
  const warmed = stepFreezingSample(start, { dock: 'water', hotOn: true }, 60);
  const removed = resizeWaterSample(warmed, 60);
  assert.ok(Math.abs(measureFreezingSample(removed).temperature - measureFreezingSample(warmed).temperature) < 1e-10);
  const added = measureFreezingSample(resizeWaterSample(removed, 100)).temperature;
  assert.ok(added > 20 && added < measureFreezingSample(warmed).temperature);
});
