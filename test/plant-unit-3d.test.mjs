import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import RAPIER from '@dimforge/rapier3d-compat';
import { initializePhysics } from '../app/physics/piston3d.js';
import {
  LEAF_SPECIMENS,
  POND_PLANTS,
  POND_LEVELS,
  pondCarryTarget,
  pondLift,
  evaluateDesertWater,
  desertObservationClock,
  desertScaleUnderPot,
  desertScaleReadings,
  DESERT_SCALE_TOP,
  evaluateFastenerPull,
  fastenerPadFits,
  evaluateLeafInspection,
  leafPhotoPosition,
  evaluatePondBuoyancy,
  evaluateStemWindPair,
  stemWindMatch,
  windAtStem,
} from '../app/physics/plantUnit3d.js';

test('leaf inspection maps smooth and serrated leaves with objective real-photo metadata', () => {
  const a = evaluateLeafInspection('A', 4);
  const b = evaluateLeafInspection('B', 4);
  assert.equal(a.tray, 'smooth');
  assert.equal(b.tray, 'teeth');
  assert.equal(a.fieldMm, 15.0);
  assert.ok(a.photoUrl.endsWith('.jpg') && b.photoUrl.endsWith('.jpg'));
  assert.equal(Object.keys(LEAF_SPECIMENS).length, 4);
});

test('camellia inspection and scoring identify a finely toothed margin', () => {
  const c = evaluateLeafInspection('C');
  assert.match(c.label, /동백나무/);
  assert.equal(c.serrated, true);
  assert.equal(c.tray, 'teeth');
  assert.match(c.clue, /잔톱니/);
  assert.match(c.photoSource, /Camellia_japonica/);
  const jpeg = readFileSync(new URL(`../public${c.photoUrl}`, import.meta.url));
  assert.deepEqual([...jpeg.subarray(0, 3)], [0xff, 0xd8, 0xff]);
  assert.deepEqual(Object.values(LEAF_SPECIMENS).map(({ tray }) => tray),
    ['smooth', 'teeth', 'teeth', 'teeth']);
});

test('leaf loupe zoom keeps the same source-image point under the crosshair', () => {
  for (const id of ['A', 'B', 'C', 'D']) {
    for (const offsetX of [-1, -0.4, 0, 0.35, 1]) {
      const offsetY = -offsetX;
      const fixedPoint = (magnification) => leafPhotoPosition({ id, magnification, offsetX, offsetY })
        .split(' ').map((v) => {
          const percent = parseFloat(v) / 100;
          assert.ok(percent >= 0 && percent <= 1, 'the photo still covers the lens');
          return (0.5 + (magnification - 1) * percent) / magnification;
        });
      const low = fixedPoint(2), high = fixedPoint(5);
      low.forEach((point, axis) => assert.ok(Math.abs(point - high[axis]) < 0.001));
    }
  }
});

test('shipped camellia blade has a finer, denser perimeter mesh than other leaves', () => {
  const glb = readFileSync(new URL('../public/models/g3-plants-leaves.glb', import.meta.url));
  const model = JSON.parse(glb.toString('utf8', 20, 20 + glb.readUInt32LE(12)));
  function bladeVertices(id) {
    const meshIdx = model.nodes.find((node) => node.name === `Leaf${id}_Blade`).mesh;
    const positionIdx = model.meshes[meshIdx].primitives[0].attributes.POSITION;
    return model.accessors[positionIdx].count;
  }
  assert.ok(bladeVertices('C') > 1.5 * Math.max(...['A', 'B', 'D'].map(bladeVertices)));
});

test('herbaceous dandelion stem bends dramatically more than woody pine trunk in identical wind', () => {
  const low = evaluateStemWindPair(2, 1.5);
  const high = evaluateStemWindPair(6, 1.5);
  assert.ok(low.dandelionBendMm > low.pineBendMm * 5, 'Herbaceous stem bends much more than woody stem');
  assert.ok(high.dandelionBendMm > low.dandelionBendMm * 4, 'Stronger wind increases deflection quadratically');
});

test('stem wind comparison requires both plants to have a minimum and closely matched local wind', () => {
  assert.equal(stemWindMatch(0, 0), 'weak');
  assert.equal(stemWindMatch(4, .499), 'weak');
  assert.equal(stemWindMatch(.5, .5), 'matched');
  assert.equal(stemWindMatch(3.4, 3.7), 'uneven');
  assert.equal(stemWindMatch(3.8, 4), 'matched');
  assert.equal(stemWindMatch(4, 3.8), 'matched');
  assert.equal(stemWindMatch(3.799, 4), 'uneven', 'Display rounding must not admit an unequal sample');
  for (const [z, status] of [[0, 'matched'], [.16, 'uneven'], [.78, 'weak']]) {
    const fan = { x: -1.24, y: .89, z };
    const direction = { x: 1, y: 0, z: 0 };
    assert.equal(stemWindMatch(
      windAtStem(4, fan, direction, -.55),
      windAtStem(4, fan, direction, .75),
    ), status);
  }
});

test('pond plants settle into distinct biological buoyancy layers', () => {
  const hy = evaluatePondBuoyancy('hyacinth', 6);
  const val = evaluatePondBuoyancy('vallisneria', 6);
  assert.ok(hy.heightCm > val.heightCm + 25, 'Air-sac water hyacinth floats near surface while vallisneria stays submerged');
  assert.equal(Object.keys(POND_PLANTS).length, 4);
});

test('3D pond models use the visible water level and only the floating leaf and free floater balance at the surface', () => {
  for (const id of ['lily', 'hyacinth']) {
    let lo = POND_LEVELS.mud, hi = POND_LEVELS.rim;
    for (let i = 0; i < 40; i++) {
      const mid = (hi + lo) / 2;
      if (pondLift(id, mid, .7).lift > .7 * 9.81) lo = mid;
      else hi = mid;
    }
    const y = (lo + hi) / 2;
    assert.ok(Math.abs(y - POND_LEVELS.water) < .08);
    if (id === 'lily') assert.ok(Math.abs(y + .06 - POND_LEVELS.water) < .02);
    else {
      assert.ok(y + .10 > POND_LEVELS.water, 'Hyacinth leaves sit above water');
      assert.ok(y - .18 < POND_LEVELS.water && y - .18 > POND_LEVELS.mud, 'Roots hang in water above the mud');
    }
  }
  for (const id of ['cattail', 'vallisneria']) {
    assert.ok(pondLift(id, POND_LEVELS.mud, .7).lift < .7 * 9.81, 'Weighted root models settle on the mud');
  }
});

test('pond carry will not move into or out of the tank through the glass', () => {
  const half = .2;
  for (const [from, to] of [[.98, .14], [.14, .98]]) {
    assert.equal(pondCarryTarget(1.3, {y: 1.3, z: from}, half, to, false).transferred, false);
    assert.equal(pondCarryTarget(1.7, {y: 1.4, z: from}, half, to, false).transferred, false);
    assert.equal(pondCarryTarget(1.7, {y: 1.6, z: from}, half, to, false).transferred, true);
    assert.ok(pondCarryTarget(.8, {y: 1.6, z: .57}, half, to, true).y > POND_LEVELS.rim + half);
    assert.equal(pondCarryTarget(.8, {y: 1.6, z: to}, half, to, true).y, .8);
  }
});

test('cactus retains significantly more water than broad-leaf plant over 7 dry desert days', () => {
  const day0 = evaluateDesertWater(0);
  const day7 = evaluateDesertWater(7);
  assert.equal(day0.cactusWaterG, 100);
  assert.equal(day0.broadWaterG, 100);
  assert.ok(day7.cactusWaterG > day7.broadWaterG + 40, 'Thick spiny cactus loses far less water than broad-leaf plant');
  assert.ok(day7.broadWiltRatio > 0.7);
});

test('desert model preview never advances the real observation clock', () => {
  const dayMs = 86400000;
  const started = 8 * dayMs;
  assert.deepEqual(desertObservationClock(started, null), {liveDays: 0, days: 0});
  assert.deepEqual(desertObservationClock(started + dayMs, started, 7), {liveDays: 1, days: 7});
  assert.deepEqual(desertObservationClock(started + 2 * dayMs, started, null), {liveDays: 2, days: 2});
  assert.deepEqual(desertObservationClock(started + 9 * dayMs, started), {liveDays: 7, days: 7});
  assert.deepEqual(desertObservationClock(started - dayMs, started), {liveDays: 0, days: 0});
});

test('desert scales read only supported stationary upright pots and distinguish total from water', () => {
  const centers = [-1.15, .95];
  const left = {x: centers[0], y: DESERT_SCALE_TOP, z: 0};
  assert.equal(desertScaleUnderPot(left, 0, 1, centers), 0);
  assert.equal(desertScaleUnderPot({...left, x: centers[1]}, 0, 1, centers), 1);
  assert.equal(desertScaleUnderPot({...left, z: .89, y: 0}, 0, 1, centers), -1);
  assert.equal(desertScaleUnderPot({...left, y: .43}, 0, 1, centers), -1);
  assert.equal(desertScaleUnderPot(left, .25, 1, centers), -1);
  assert.equal(desertScaleUnderPot(left, 0, .7, centers), -1);
  assert.deepEqual(desertScaleReadings([1, 0], [96.7, 48.1]),
    [{mass: 348.1, water: 48.1}, {mass: 396.7, water: 96.7}]);
  assert.deepEqual(desertScaleReadings([0, 0], [100, 100]),
    [{mass: 800, water: null}, {mass: null, water: null}]);
});

test('shipped fastener pads render exactly one stem and curl for each marked hook', () => {
  const glb = readFileSync(new URL('../public/models/g3-plants-design.glb', import.meta.url));
  const gltf = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)));
  for (const count of [5, 15]) {
    const pad = gltf.nodes.find(node => node.name === `Hooks${count}Strip`);
    const names = pad.children.map(i => gltf.nodes[i].name);
    assert.equal(names.filter(name => name.includes('_Stem_')).length, count);
    assert.equal(names.filter(name => name.includes('_Curl_')).length, count);
  }
});

test('fastener mounting requires a pad inside the bench target, not on the rack', () => {
  assert.equal(fastenerPadFits(-.75, 0), true);
  assert.equal(fastenerPadFits(-.62, .15), true);
  assert.equal(fastenerPadFits(-.75, .78), false);
  assert.equal(fastenerPadFits(.64, 0), false);
});

test('burdock-inspired fastener with 15 hooks requires 3x breakaway force of 5 hooks', () => {
  const h5 = evaluateFastenerPull(5, 2.5);
  const h15Low = evaluateFastenerPull(15, 2.5);
  const h15High = evaluateFastenerPull(15, 6.5);
  assert.equal(h5.detached, true);
  assert.equal(h15Low.detached, false);
  assert.equal(h15High.detached, true);
  assert.ok(h15High.limitMarks > h5.limitMarks * 2.5);
});

test('Rapier 3D 6-DOF dropped leaf lands cleanly inside sorting tray without tunneling', async () => {
  await initializePhysics();
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = 1 / 60;
  try {
    world.createCollider(RAPIER.ColliderDesc.cuboid(3, 0.12, 3).setTranslation(0, -0.12, 0));
    const tray = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(-1.02, 0, -0.42));
    world.createCollider(RAPIER.ColliderDesc.cuboid(0.75, 0.025, 0.525).setTranslation(0, 0.025, 0).setFriction(0.72), tray);
    const leaf = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(-1.02, 0.55, -0.42).setCcdEnabled(true));
    world.createCollider(RAPIER.ColliderDesc.cuboid(0.14, 0.025, 0.18).setMass(0.35), leaf);
    for (let i = 0; i < 120; i++) world.step();
    const y = leaf.translation().y;
    assert.ok(y >= 0.055 && y <= 0.10, `Expected leaf settled on tray felt (~0.075 m), got ${y}`);
  } finally {
    world.free();
  }
});
