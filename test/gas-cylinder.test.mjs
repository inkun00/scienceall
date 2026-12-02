import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createCylinderState, landCylinderWeight, readCylinder, stepCylinder } from '../app/physics/gas-cylinder.js';

const near = (value, target, epsilon) => assert.ok(Math.abs(value - target) < epsilon, value + ' vs ' + target);

test('power selection transfers no heat until switched on; the plate heats before the gas', () => {
  const cold = createCylinderState();
  const off = { power: 100 };
  const on = { ...off, heaterOn: true };
  const idle = stepCylinder(cold, off, 8);
  near(idle.temp, 20, 1e-8);
  near(idle.plateTemp, 20, 1e-8);
  assert.equal(readCylinder(idle, off).heaterWatts, 0);
  assert.equal(readCylinder(idle, on).heaterWatts, 24);
  const one = stepCylinder(idle, on, 1);
  const five = stepCylinder(one, on, 4);
  assert.ok(one.plateTemp > one.temp && one.temp > 20);
  assert.ok(five.plateTemp > five.temp && five.temp > one.temp && five.volume > one.volume);
  const residual = stepCylinder(five, off, .2);
  assert.ok(residual.plateTemp < five.plateTemp && residual.temp > five.temp);
  const cooled = stepCylinder(residual, off, 100);
  near(cooled.temp, 20, .001);
  near(cooled.volume, 80, .001);
});

test('an energized plate heats unloaded; heat passes into the gas only after contact and continues after disconnect', () => {
  const room = createCylinderState();
  const controls = { heaterOn: true, power: 75, onPlate: false };
  const emptyPlate = stepCylinder(room, controls, 5);
  assert.equal(readCylinder(emptyPlate, controls).heaterWatts, 18);
  assert.ok(emptyPlate.plateTemp > 30);
  near(emptyPlate.temp,20,1e-6);
  const coolingPlate = { ...controls, heaterOn: false, onPlate: true };
  const warmed = stepCylinder(emptyPlate, coolingPlate, 2);
  assert.equal(readCylinder(warmed,coolingPlate).heaterWatts,0);
  assert.ok(warmed.temp > 20 && warmed.volume > 80 && warmed.plateTemp < emptyPlate.plateTemp);
  const lifted = stepCylinder(warmed, { ...controls, onPlate:false }, 3);
  assert.ok(lifted.temp < warmed.temp && lifted.plateTemp > warmed.plateTemp);
});

test('piston position and gas pressure are continuous at contact; a faster drop changes initial momentum', () => {
  const initial = createCylinderState();
  const loaded = { weights: 1 };
  const gentle = landCylinderWeight(initial, 0, 0);
  const dropped = landCylinderWeight(initial, 0, 1);
  assert.equal(dropped.volume, initial.volume);
  assert.ok(dropped.velocity < gentle.velocity);
  near(readCylinder(dropped, loaded).pressure, 100, 1e-8);
  near(readCylinder(dropped, loaded).externalPressure, 120, 1e-8);
  assert.ok(!readCylinder(dropped, loaded).stable);
  const brief = stepCylinder(dropped, loaded, .1);
  const gently = stepCylinder(gentle, loaded, .1);
  assert.ok(brief.temp > 20 && brief.volume < gently.volume && gently.volume < initial.volume);
  const settled = stepCylinder(brief, loaded, 90);
  near(settled.volume, 80 / 1.2, .001);
  near(settled.temp, 20, .001);
  const lifted = stepCylinder(settled, { weights: 0 }, .5);
  assert.ok(lifted.temp < 20 && lifted.volume > settled.volume && lifted.volume < 80);
});

test('the same amount of sealed air reaches the gas-law equilibrium across loads and baths', () => {
  for (const weights of [0, 1, 2, 3]) for (const bathTemp of [4, 20, 55]) {
    const controls = { weights, bathTemp };
    const state = stepCylinder(createCylinderState(), controls, 55);
    const result = readCylinder(state, controls);
    near(result.temp, bathTemp, .001);
    near(result.pressure, 100 + 20 * weights, .001);
    near(result.volume, 80 * (bathTemp + 273.15) / 293.15 / (1 + .2 * weights), .001);
    assert.ok(result.stable);
  }
});

test('restoring a mid-motion measurement preserves the thermal and mechanical history', () => {
  const controls = { weights: 2, heaterOn: true, power: 85 };
  const first = stepCylinder(createCylinderState(), controls, .3);
  const restored = createCylinderState({ weights: 2, snapshot: JSON.parse(JSON.stringify(first)) });
  assert.deepEqual(restored, first);
  const continuous = stepCylinder(first, controls, 5);
  let segmented = restored;
  for (let i = 0; i < 150; i++) segmented = stepCylinder(segmented, controls, 1 / 30);
  near(continuous.temp, segmented.temp, .01);
  near(continuous.volume, segmented.volume, .01);
});

test('air at 4 °C warms more slowly in a dry room than immersed in water at the same room temperature', () => {
  const cold = createCylinderState({ temp: 4 });
  const dry = { onPlate: false };
  const immersed = { onPlate: false, bathTemp: 20 };
  const inAir = stepCylinder(cold, dry, 2);
  const inWater = stepCylinder(cold, immersed, 2);
  assert.ok(4 < inAir.temp && inAir.temp < inWater.temp && inWater.temp < 20);
  assert.ok(cold.volume < inAir.volume && inAir.volume < inWater.volume);
  const settled = stepCylinder(inAir, dry, 100);
  near(settled.temp, 20, .001);
  near(settled.volume, 80, .001);
});
