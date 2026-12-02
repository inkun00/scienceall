import assert from 'node:assert/strict';
import test from 'node:test';
import { advanceWaterBaths, basinFloor, bathGeometry, bathReading, initWaterBaths, sourceMass } from '../app/physics/gas-water-baths.js';
import { waterVolume } from '../app/physics/water-density.js';
import { hasBathComparison } from '../app/gas.js';

const base = { id: 'warm', footY: basinFloor };

test('the lesson accepts resolvable transient readings in both baths without requiring equilibrium', () => {
  const observe = (bath, cylinder) => ({ bath, temp: +cylinder.temp.toFixed(1), volume: +cylinder.volume.toFixed(1) });
  const state = initWaterBaths({ waterBaths: { warm: { mass: 260, temp: 55 }, cold: { mass: 260, temp: 4 } } });
  const baseline = observe('room', state.cylinder);
  const warm = advanceWaterBaths(state, base, 10);
  const cold = advanceWaterBaths(warm, { id: 'cold', footY: basinFloor }, 45);
  assert.equal(bathReading(warm, base).stable, false);
  assert.equal(hasBathComparison([baseline, { ...baseline, bath: 'cold' }, observe('warm', warm.cylinder)]), false);
  assert.equal(hasBathComparison([baseline, observe('warm', warm.cylinder), observe('cold', cold.cylinder)]), true);
});

test('a closed dispenser and an empty bath do not heat the sealed gas', () => {
  const initial = initWaterBaths();
  const state = advanceWaterBaths(initial, base, 2);
  assert.equal(state.bowls.warm.mass, 0);
  assert.equal(state.cylinder.temp, 20);
  assert.equal(bathReading(state, base).immersion, 0);
});

test('water runs progressively from a finite dispenser, and only wetted walls exchange heat with it', () => {
  const initial = initWaterBaths();
  initial.bowls.warm.open = true;
  const air = { id: 'warm', footY: .15 };
  const some = advanceWaterBaths(initial, air, .8);
  assert.ok(some.bowls.warm.mass > 1 && some.bowls.warm.mass < sourceMass);
  assert.ok(some.bowls.warm.temp > 20 && some.bowls.warm.temp < 55);
  assert.equal(some.cylinder.temp, 20);
  const full = advanceWaterBaths(some, air, 9);
  assert.equal(full.bowls.warm.mass, sourceMass);
  assert.equal(full.bowls.warm.open, false);
  const partial = { id: 'warm', footY: basinFloor + .22 };
  assert.ok(bathGeometry(full.bowls.warm, partial.footY).contact > 0 && bathReading(full, partial).immersion < 1);
  const dipped = advanceWaterBaths(full, partial, 1);
  const deep = advanceWaterBaths(full, base, 1);
  assert.ok(dipped.cylinder.temp > 20 && dipped.cylinder.temp < deep.cylinder.temp);
  assert.ok(deep.cylinder.volume > 80 && deep.bowls.warm.temp < full.bowls.warm.temp);
  const lifted = advanceWaterBaths(deep, air, 1);
  const keptImmersed = advanceWaterBaths(deep, base, 1);
  assert.ok(lifted.cylinder.wallTemp < deep.cylinder.wallTemp && lifted.cylinder.temp < keptImmersed.cylinder.temp);
  assert.ok(lifted.cylinder.temp > deep.cylinder.temp); // heat already stored in the cylinder
});

test('the bath heats the metal foot before it reaches the visible glass barrel', () => {
  const bowl = { mass: sourceMass, temp: 55 };
  const shallow = bathGeometry(bowl, basinFloor + .2);
  assert.ok(shallow.baseWet > 0 && shallow.wallWet === 0);
  const seated = bathGeometry(bowl, basinFloor);
  assert.equal(seated.baseWet, 1);
  assert.ok(seated.wallWet > 0 && seated.wallWet < .15);
  const initial = initWaterBaths({ waterBaths: { warm: bowl } });
  const afterFive = advanceWaterBaths(initial, base, 5);
  const afterMinute = advanceWaterBaths(afterFive, base, 55);
  assert.ok(afterFive.cylinder.temp > 20 && afterFive.cylinder.temp < 22);
  assert.ok(afterMinute.cylinder.temp > afterFive.cylinder.temp && afterMinute.cylinder.temp < afterMinute.bowls.warm.temp);
});

test('partial fills and historical prepared baths can be reopened', () => {
  const former = initWaterBaths({ bath: 'cold', exposure: 12, airTemp: 4 });
  assert.equal(former.bowls.cold.temp, 4);
  assert.equal(former.bowls.cold.mass, sourceMass);
  const partial = initWaterBaths({ waterBaths: { cold: { mass: 120, temp: 6, open: false } } });
  const next = advanceWaterBaths(partial, { id: 'cold', footY: basinFloor }, 1);
  assert.equal(next.bowls.cold.mass, 120);
  assert.ok(next.cylinder.temp < 20 && next.cylinder.volume < 80);
});

test('260 g occupies a larger volume and wets more of the wall at 55 °C than at 4 °C', () => {
  const cold = { mass: sourceMass, temp: 4 }, warm = { mass: sourceMass, temp: 55 };
  assert.equal(Math.round(waterVolume(cold.mass, cold.temp)), 260);
  assert.equal(Math.round(waterVolume(warm.mass, warm.temp)), 264);
  const foot = basinFloor + .35;
  assert.ok(bathGeometry(warm, foot).surface > bathGeometry(cold, foot).surface);
  assert.ok(bathGeometry(warm, foot).contact > bathGeometry(cold, foot).contact);
  const state = initWaterBaths({ waterBaths: { cold, warm } });
  assert.equal(bathReading(state, { id: 'warm', footY: foot }).immersion, bathGeometry(warm, foot).contact);
  assert.equal(state.bowls.warm.mass, 260);
});
