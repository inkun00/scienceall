import assert from 'node:assert/strict';
import test from 'node:test';
import { iceFusionHeat, liquidWaterHeatCapacity, mixWaterAndIce, readWaterMixture, stepWaterMixture } from '../app/physics/water-ice-mixture.js';
import { bowlContents } from '../app/physics/mixing-bowl.js';

const trial = { waterMass: 100, iceMass: 35, waterTemperature: 15 };

test('melting uses submerged surface area for thin puddles and floating ice columns', () => {
  const iceMass = 150, waterTemperature = 20;
  const wetAreas = [], firstMelts = [];
  for (const waterMass of [0, 5, 150, 200]) {
    const input = { iceMass, waterMass, waterTemperature };
    const geometry = bowlContents(readWaterMixture(input));
    wetAreas.push(geometry.wetArea);
    const after = readWaterMixture(input, stepWaterMixture(input, 0, 1));
    firstMelts.push(after.meltedMass);
    for (const seconds of [1, 30, 900]) {
      const current = readWaterMixture(input, stepWaterMixture(input, 0, seconds));
      const enthalpy = current.liquidMass * liquidWaterHeatCapacity * current.temperature + current.meltedMass * iceFusionHeat;
      assert.ok(Math.abs(enthalpy - waterMass * liquidWaterHeatCapacity * waterTemperature) < 1e-8);
      assert.ok(Math.abs(current.liquidMass + current.remainingIce - (waterMass + iceMass)) < 1e-9);
    }
    if (waterMass === 5) assert.ok(geometry.columnBases.every(height => height === 0));
    if (waterMass === 150) {
      assert.ok(geometry.columnBases.some(height => height > 0));
      assert.ok(geometry.columnBases.some(height => height === 0));
    }
  }
  assert.equal(wetAreas[0], 0);
  assert.equal(firstMelts[0], 0);
  assert.ok(wetAreas[1] < wetAreas[3] / 20);
  assert.ok(firstMelts[1] > 0 && firstMelts[1] < firstMelts[3] / 20);
});

test('ice melts over time and sensible heat lost by liquid becomes latent heat', () => {
  const initial = readWaterMixture(trial, 0);
  assert.equal(initial.remainingIce, 35);
  assert.ok(Math.abs(initial.temperature - 15) < 1e-9);
  assert.equal(initial.stable, false);
  const first = stepWaterMixture(trial, 0, 1);
  const thirty = stepWaterMixture(trial, first, 29);
  assert.ok(first > 0 && first < thirty && thirty < mixWaterAndIce(trial).meltedMass);
  const current = readWaterMixture(trial, thirty);
  assert.ok(current.temperature > 0 && current.temperature < 15);
  const energy = current.liquidMass * liquidWaterHeatCapacity * current.temperature + current.meltedMass * iceFusionHeat;
  assert.ok(Math.abs(energy - 100 * liquidWaterHeatCapacity * 15) < 1e-9);
  assert.ok(Math.abs(current.liquidMass + current.remainingIce - 135) < 1e-9);
  const left = stepWaterMixture(trial, thirty, 1800);
  assert.ok(readWaterMixture(trial, left).stable);
  assert.equal(left, mixWaterAndIce(trial).meltedMass);
});

test('adding new ice or water preserves previous melting and total energy', () => {
  const first = { waterMass: 45, iceMass: 5, waterTemperature: 35 };
  const melted = stepWaterMixture(first, 0, 8);
  const extraIce = { ...first, iceMass: 20 };
  const withIce = readWaterMixture(extraIce, melted);
  assert.equal(withIce.temperature, readWaterMixture(first, melted).temperature);
  assert.equal(withIce.remainingIce, 20 - melted);
  const refill = { ...extraIce, waterMass: 90, waterTemperature: (35 + 15) / 2 };
  const poured = readWaterMixture(refill, melted);
  assert.equal(poured.liquidMass, 90 + melted);
  const settled = stepWaterMixture(refill, melted, 1800);
  assert.ok(readWaterMixture(refill, settled).stable);
  assert.ok(Math.abs(readWaterMixture(refill, settled).temperature - mixWaterAndIce(refill).temperature) < 1e-9);
});

test('water at 0 °C does not melt the ice in the insulated model', () => {
  const result = mixWaterAndIce({ ...trial, waterTemperature: 0 });
  assert.equal(result.temperature, 0);
  assert.equal(result.meltedMass, 0);
  assert.equal(result.remainingIce, trial.iceMass);
});

test('the mixture remains at 0 °C while ice and liquid coexist', () => {
  const result = mixWaterAndIce(trial);
  assert.equal(result.temperature, 0);
  assert.ok(Math.abs(result.meltedMass - 18.81859) < .001);
  assert.ok(result.remainingIce > 0);
  assert.equal(result.liquidMass + result.remainingIce, result.totalMass);
});

test('after all ice melts, only the heat left over warms the resulting water', () => {
  const result = mixWaterAndIce({ ...trial, waterTemperature: 50 });
  assert.equal(result.remainingIce, 0);
  assert.equal(result.liquidMass, 135);
  assert.equal(result.totalMass, 135);
  assert.ok(Math.abs(result.temperature - 16.3718) < .001);
});

test('each individual ingredient retains its initial state, and an empty vessel has no temperature', () => {
  const water = mixWaterAndIce({ ...trial, iceMass: 0 });
  const ice = mixWaterAndIce({ ...trial, waterMass: 0 });
  const empty = mixWaterAndIce({ ...trial, waterMass: 0, iceMass: 0 });
  assert.ok(Math.abs(water.temperature - trial.waterTemperature) < 1e-10);
  assert.equal(ice.remainingIce, trial.iceMass);
  assert.equal(ice.temperature, 0);
  assert.equal(empty.totalMass, 0);
  assert.equal(empty.temperature, null);
});
