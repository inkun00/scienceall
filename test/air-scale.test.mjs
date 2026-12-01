import assert from 'node:assert/strict';
import test from 'node:test';
import { applyAirScaleAction, createAirScaleState, readAirScale } from '../app/physics/airScale.js';
import { tankReading } from '../app/physics/gasWorkbench2d.js';

function perform(state, ...actions) {
  return actions.reduce((current, [type, value]) => applyAirScaleAction(current, { type, value }), state);
}

const initial = () => createAirScaleState();
const open = [['connect', true], ['valve', 1]];
const pump = [['handle', 1], ['handle', 0]];
const seal = [['valve', 0], ['connect', false]];

test('connected pump displacement adds mass and pressure, even without a baseline', () => {
  const partial = perform(initial(), ...open, ['handle', 0.4], ['handle', 0]);
  const full = perform(initial(), ...open, ...pump);
  assert.ok(partial.addedGrams > 0 && partial.addedGrams < full.addedGrams);
  assert.ok(readAirScale(full).pressure > readAirScale(partial).pressure);
  const detached = perform(initial(), ['valve', 1], ...pump);
  const closed = perform(initial(), ['connect', true], ...pump);
  assert.equal(detached.addedGrams, 0);
  assert.equal(closed.addedGrams, 0);
  assert.equal(perform(full, ['handle', 0]).addedGrams, full.addedGrams);
});

test('pump output is independent of the number of pointer events along a stroke', () => {
  const charged = perform(initial(), ...open, ...pump, ['handle', 1]);
  const one = perform(charged, ['handle', 0]);
  const many = perform(charged, ...[0.8, 0.6, 0.4, 0.2, 0].map(value => ['handle', value]));
  assert.ok(Math.abs(one.addedGrams - many.addedGrams) < 1e-10);
});

test('detaching an open valve vents gradually and resealing preserves remaining gas', () => {
  const filled = perform(initial(), ...open, ...pump, ['connect', false]);
  const vented = perform(filled, ['tick', 0.3]);
  const narrow = perform(filled, ['valve', 0.2], ['tick', 0.3]);
  assert.ok(vented.addedGrams > 0 && vented.addedGrams < narrow.addedGrams && narrow.addedGrams < filled.addedGrams);
  assert.equal(perform(vented, ['valve', 0], ['tick', 20]).addedGrams, vented.addedGrams);
  assert.equal(perform(vented, ['tick', 20]).addedGrams, 0);
});

test('a stable isolated bottle on an empty-tared pan gives a real before/after pair', () => {
  const before = perform(initial(), ['zero'], ['support', true], ['measure']);
  const after = perform(before, ['support', false], ...open, ...pump, ...seal, ['support', true], ['measure']);
  assert.equal(before.before.mass, 184);
  assert.equal(readAirScale(before).ready, false);
  assert.equal(after.after.mass, readAirScale(after).displayMass);
  assert.ok(after.after.mass > after.before.mass);
  assert.equal(readAirScale(after).ready, true);
  assert.equal(perform(after, ['measure']), after);
  const taredBottle = perform(initial(), ['support', true], ['zero'], ['measure']);
  assert.equal(readAirScale(taredBottle).displayMass, 0);
  assert.equal(readAirScale(perform(taredBottle, ['support', false])).displayMass, -184);
  assert.equal(taredBottle.before, null);
  assert.equal(perform(initial(), ['zero'], ...open, ...pump, ...seal, ['support', true], ['measure']).before, null);
});

test('legacy strokes and saved observations survive migration and round-trip', () => {
  const before = { ...tankReading(0), strokes: 0 };
  const after = { ...tankReading(4), strokes: 4 };
  const saved = { onScale: true, zeroed: true, strokes: 4, hose: true, valve: true, pump: 70, before, after };
  const restored = createAirScaleState(saved);
  assert.equal(restored.connected, true);
  assert.equal(restored.valve, 1);
  assert.ok(Math.abs(restored.handle - 0.3) < 1e-12);
  assert.equal(readAirScale(restored).displayMass, 186);
  assert.deepEqual(restored.after, after);
  assert.deepEqual(createAirScaleState(JSON.parse(JSON.stringify(restored))), restored);
});
