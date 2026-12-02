import assert from 'node:assert/strict';
import test from 'node:test';
import { advanceMixPour, catchHeight, iceBinCapacity, mixInputs, pouringPose, streamPoint, tiltedSurface } from '../app/physics/mix-pouring.js';
import { readWaterMixture } from '../app/physics/water-ice-mixture.js';
import { bowlContents, bowlRimHeight } from '../app/physics/mixing-bowl.js';

const bowl = { x: 200, y: 149 };
const rim = { id: 'bowl', x: 200, radius: 33.5, rim: 127, surface: 156 };
const starting = () => ({ placed: {}, meltedMass: 0, kettle: { waterMass: 100, waterTemperature: 45 }, iceStock: iceBinCapacity, drainedMass: 0 });
const hand = (kind, x, y) => ({ kind, point: { x, y }, maxY: y + 20, adjustment: 0, cube: 0 });
const mass = s => s.kettle.waterMass + s.iceStock + readWaterMixture(mixInputs(s.placed), s.meltedMass).totalMass + s.drainedMass + (s.spilledMass ?? 0);

test('a kettle flows according to its head, spout angle and intersection with the receiving rim', () => {
  const high = pouringPose('water', { x: 223, y: 66 }, rim, 100);
  const low = pouringPose('water', { x: 223, y: 86 }, rim, 100);
  assert.ok(high.rate > low.rate && low.rate > 0);
  assert.ok(high.rate > pouringPose('water', { x: 223, y: 66 }, rim, 30).rate);
  assert.equal(pouringPose('water', { x: 223, y: 114 }, rim, 100).rate, 0);
  const miss = pouringPose('water', { x: 175, y: 66 }, rim, 100);
  assert.equal(miss.enters, false);
  assert.equal(miss.rate, high.rate);
  assert.ok(Math.abs(streamPoint(miss, miss.duration).y - catchHeight) < 1e-7);
  const end = streamPoint(high, high.duration);
  assert.ok(Math.abs(end.x - rim.x) <= rim.radius + 1e-7 && end.y >= rim.rim && end.y <= rim.surface + 1e-7);
});

test('a radial depth offset can divert the same pour into the spill tray', () => {
  const origin = starting();
  const matching = advanceMixPour(origin, hand('water', 218, 66), bowl, .3);
  const displaced = hand('water', 218, 66);
  displaced.point.z = 47;
  const missing = advanceMixPour(origin, displaced, bowl, .3);
  assert.equal(matching.visual.target, 'bowl');
  assert.equal(missing.visual.target, 'spill');
  assert.ok(missing.patch.spilledMass > 0);
  assert.ok(Math.abs(mass({ ...origin, ...missing.patch }) - mass(origin)) < 1e-8);
  assert.equal(streamPoint(missing.visual, missing.visual.duration).z, 47);
  assert.equal(advanceMixPour(origin, displaced, { ...bowl, z: 47 }, .3).visual.target, 'bowl');
});

test('only a raised or intentionally tipped vessel pours, and a moving stream can miss the bowl', () => {
  const s = starting(), grip = { ...hand('water', 218, 66), maxY: 66 };
  assert.equal(advanceMixPour(s, grip, bowl, .1).visual, null);
  grip.maxY = 88;
  let step = advanceMixPour(s, grip, bowl, .1);
  assert.equal(step.visual.target, 'bowl');
  const partlyPoured = { ...s, ...step.patch };
  grip.point.x = 167;
  step = advanceMixPour(partlyPoured, grip, bowl, .3);
  const caught = { ...partlyPoured, ...step.patch };
  assert.equal(step.visual.target, 'spill');
  assert.ok(caught.spilledMass > 0 && caught.kettle.waterMass < partlyPoured.kettle.waterMass);
  assert.deepEqual(caught.placed, partlyPoured.placed);
  assert.ok(Math.abs(mass(caught) - mass(s)) < 1e-8);
  assert.equal(advanceMixPour(caught, { ...grip, released: true }, bowl, 1).patch, undefined);
});

test('a nearly full bowl retains the available volume and its overflow is collected', () => {
  const s = { ...starting(), placed: { water: { mass: 390, temperature: 20 } } };
  const step = advanceMixPour(s, hand('water', 215, 66), bowl, 1);
  const after = { ...s, ...step.patch };
  assert.equal(step.visual.overflow, true);
  assert.ok(after.placed.water.mass > 390 && after.placed.water.mass < 400);
  assert.ok(after.spilledMass > 0 && after.drainedMass === 0);
  assert.ok(Math.abs(mass(after) - mass(s)) < 1e-8);
  const cube = advanceMixPour(after, hand('ice', 210, 66), bowl, 1);
  assert.equal(cube.patch.placed, undefined);
  assert.equal(cube.patch.iceStock, after.iceStock - 5);
  assert.ok(Math.abs(mass({ ...after, ...cube.patch }) - mass(s)) < 1e-8);
});

test('a refilled dispenser adds separate cubes until the dry stack reaches the rim', () => {
  let s = { ...starting(), placed: { ice: { mass: 150 } } };
  const total = mass(s);
  const geometry = () => bowlContents(readWaterMixture(mixInputs(s.placed), s.meltedMass));
  const original = geometry();
  for (let i = 0; i < 12; i++) {
    const step = advanceMixPour(s, hand('ice', 210, 66), bowl, 1);
    s = { ...s, ...step.patch };
    assert.ok(Math.abs(mass(s) - total) < 1e-8);
    assert.ok(geometry().iceTop <= bowlRimHeight);
  }
  const final = geometry();
  assert.ok(final.count > 30 && final.count < 42);
  assert.ok(Math.abs(original.side - final.side) < 1e-9);
  assert.ok(s.spilledMass > 0);
});

test('ice added after a complete melt starts as a fresh whole cube', () => {
  const s = { ...starting(), placed: { ice: { mass: 10 }, water: { mass: 100, temperature: 65 } }, meltedMass: 10 };
  const before = readWaterMixture(mixInputs(s.placed), s.meltedMass);
  const after = { ...s, ...advanceMixPour(s, hand('ice', 210, 66), bowl, 1).patch };
  const mixture = readWaterMixture(mixInputs(after.placed), after.meltedMass);
  assert.equal(bowlContents(mixture).count, 1);
  assert.equal(mixture.remainingIce, 5);
  assert.equal(mixture.temperature, before.temperature);
  assert.equal(mixture.liquidMass, before.liquidMass);
  assert.ok(Math.abs(mass(after) - mass(s)) < 1e-8);
});

test('tilted water surfaces are shared with visible water and immersion measurements', () => {
  assert.equal(tiltedSurface('water', 0, 0), -Infinity);
  assert.equal(tiltedSurface('bowl', 0, 200), -1.5);
  for (const angle of [0, .1, .5, 1, Math.PI / 2, 1.85]) {
    assert.ok(tiltedSurface('water', angle, 180) > tiltedSurface('water', angle, 65));
  }
  assert.ok(tiltedSurface('water', 0, 100.5) > tiltedSurface('water', 0, 100));
});

test('partial pours, discrete cubes and sink discharge conserve the stock, bowl and discarded mass', () => {
  let s = starting();
  const total = mass(s);
  for (const [kind, x, y] of [['water', 215, 66], ['ice', 210, 66], ['bowl', 344, 99], ['water', 340, 105]]) {
    const grip = hand(kind, x, y);
    for (let i = 0; i < 10; i++) {
      s = { ...s, ...advanceMixPour(s, grip, bowl, .05).patch };
      assert.ok(Math.abs(mass(s) - total) < 1e-8);
    }
    assert.equal(advanceMixPour(s, { ...grip, released: true }, bowl, .4).patch, undefined);
  }
  assert.ok(s.kettle.waterMass > 0 && s.kettle.waterMass < 100);
  assert.ok(s.iceStock < iceBinCapacity && s.iceStock % 5 === 0);
  assert.ok(s.drainedMass > 0);
});
