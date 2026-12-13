import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  BUTTERFLY_STAGES,
  NURSERY_ANIMALS,
  butterflyTotalDays,
  evaluateButterflyTerrarium,
  evaluateGreenhouseSeasons,
  evaluateGrowthChamber,
  evaluateNurseryAnimal,
  evaluateSeedDishes,
} from '../app/physics/lifeCycles3d.js';

test('life-cycles 3D GLB assets exist and are non-empty', () => {
  const expected = [
    'public/models/g3-life-butterfly.glb',
    'public/models/g3-life-animals.glb',
    'public/models/g3-life-seeds.glb',
    'public/models/g3-life-growth.glb',
    'public/models/g3-life-seasons.glb',
  ];
  for (const file of expected) {
    assert.ok(fs.existsSync(file), `Missing ${file}`);
    assert.ok(fs.statSync(file).size > 20000, `${file} too small`);
  }
});

test('butterfly terrarium progresses through all 4 stages faster at warmer temperature', () => {
  assert.equal(BUTTERFLY_STAGES.length, 4);
  const coolDays = butterflyTotalDays(15);
  const warmDays = butterflyTotalDays(25);
  assert.ok(warmDays < coolDays, 'Warmer temp should complete life cycle sooner');

  const day0 = evaluateButterflyTerrarium(0, 20);
  assert.equal(day0.stageIndex, 0);
  const day6 = evaluateButterflyTerrarium(6, 20);
  assert.equal(day6.stageIndex, 1);
  const day20 = evaluateButterflyTerrarium(20, 20);
  assert.equal(day20.stageIndex, 2);
  const day28 = evaluateButterflyTerrarium(28, 20);
  assert.equal(day28.stageIndex, 3);
  assert.equal(day28.completed, true);
});

test('nursery animals distinguish egg-laying vs live-birth species and complete growth', () => {
  assert.equal(NURSERY_ANIMALS.length, 3);
  assert.equal(NURSERY_ANIMALS[0].birthType, 'egg');
  assert.equal(NURSERY_ANIMALS[1].birthType, 'live');
  assert.equal(NURSERY_ANIMALS[2].birthType, 'egg');

  const chickEnd = evaluateNurseryAnimal(0, 42);
  assert.equal(chickEnd.stage, 2);
  assert.equal(chickEnd.completed, true);

  const frogMid = evaluateNurseryAnimal(2, 42);
  assert.equal(frogMid.stage, 2);
  const frogEnd = evaluateNurseryAnimal(2, 84);
  assert.equal(frogEnd.stage, 3);
  assert.equal(frogEnd.completed, true);
});

test('seed germination requires both moisture and warm temperature for fair comparison', () => {
  const dryBoth = evaluateSeedDishes({ leftWet: false, rightWet: false, tempC: 22, days: 7 });
  assert.equal(dryBoth.left.sproutedCount, 0);
  assert.equal(dryBoth.right.sproutedCount, 0);
  assert.equal(dryBoth.isFairWaterTest, false);

  const coldWet = evaluateSeedDishes({ leftWet: true, rightWet: false, tempC: 5, days: 7 });
  assert.equal(coldWet.left.sproutedCount, 0);
  assert.equal(coldWet.isFairWaterTest, false);

  const fair = evaluateSeedDishes({ leftWet: true, rightWet: false, tempC: 22, days: 7 });
  assert.equal(fair.left.sproutedCount, 5);
  assert.equal(fair.right.sproutedCount, 0);
  assert.equal(fair.isFairWaterTest, true);
  assert.equal(fair.completed, true);
});

test('first-week etiolated shoots are elongated, paler and thinner, with smaller leaves', () => {
  const fair = evaluateGrowthChamber({ leftWatered: true, rightWatered: true, rightShaded: true, days: 7 });
  assert.equal(fair.isFairLightTest, true);
  assert.equal(fair.completed, true);
  const [green,pale]=fair.plants;
  assert.ok(fair.rightCm > fair.leftCm && fair.diffCm > 2);
  assert.ok(pale.thickness < green.thickness);
  assert.ok(pale.leafArea < green.leafArea/3);
  assert.ok(pale.pale > green.pale);
  const same=evaluateGrowthChamber({days:7,leftDose:2,rightDose:2});
  assert.equal(same.leftCm,same.rightCm);
  assert.equal(same.completed,false);

  const unfair = evaluateGrowthChamber({ leftWatered: true, rightWatered: false, rightShaded: true, days: 7 });
  assert.equal(unfair.isFairLightTest, false);
});

test('greenhouse seasons distinguish annual bean from perennial tree across two years', () => {
  const y1Autumn = evaluateGreenhouseSeasons(190);
  assert.equal(y1Autumn.year, 1);
  assert.equal(y1Autumn.beanAlive, true);
  assert.equal(y1Autumn.beanFruit, true);
  assert.equal(y1Autumn.treeFruit, true);

  const y2Spring = evaluateGreenhouseSeasons(430);
  assert.equal(y2Spring.year, 2);
  assert.equal(y2Spring.beanAlive, false);
  assert.equal(y2Spring.beanCm, 0);
  assert.equal(y2Spring.treeBlossom, true);
  assert.ok(y2Spring.treeCm > y1Autumn.treeCm, 'Perennial tree continues growing into Year 2');

  const y2End = evaluateGreenhouseSeasons(730);
  assert.equal(y2End.completed, true);
});

test('g3-1-life-cycles registry wires all 5 quests to 3D mode', () => {
  const src = fs.readFileSync('app/labs/index.js', 'utf8');
  for (const id of ['butterfly', 'animals', 'seeds', 'growth', 'plant-cycles']) {
    assert.ok(src.includes(`'g3-1-life-cycles/${id}'`), `Missing 3D lab wiring for g3-1-life-cycles/${id}`);
  }
});
