import test from 'node:test';
import assert from 'node:assert/strict';
import * as life from '../app/physics/lifeCycles3d.js';

test('temperature changes affect only subsequent development', () => {
  const cool = life.advanceTerrarium({}, 4, 15);
  const warm = life.advanceTerrarium(cool, 2, 25);
  assert.equal(cool.degreeDays, 20);
  assert.equal(warm.degreeDays, 50);
  assert.equal(warm.stageIndex, 1);
  assert.deepEqual(warm.dates, [0, 4 + 20/15]);
  assert.equal(life.advanceTerrarium(warm, 0, 15).stageIndex, 1);
  assert.equal(life.advanceTerrarium(warm, 50, 20).days, 29);
});

test('animal must finish observation and match birth type', () => {
  assert.equal(life.canClassify(0,41.9,'egg'), false);
  assert.equal(life.canClassify(0,42,'live'), false);
  assert.equal(life.canClassify(1,84,'live'), true);
  assert.equal(life.canClassify(2,84,'egg'), true);
});

test('water must fall inside a circular bed, not between or behind beds', () => {
  for (const [x,z,expected] of [[0,0,-1],[-0.44,-0.04,0],[0.44,-0.04,1],[0.72,0.22,-1]]) {
    assert.equal(life.findBed({x,z},[-0.44,0.44],0.31,-0.04),expected);
  }
  assert.equal(life.fallHeight(0.5,0.2),0.5 - 9.81*0.2**2/2);
});

test('partial dose differs from full dose and cannot complete a controlled comparison', () => {
  const partial = life.evaluateSeedDishes({days:7,leftDose:1});
  assert.ok(partial.left.sproutedCount > 0 && partial.left.sproutedCount < 5);
  assert.equal(partial.completed,false);
  const unequal = life.evaluateGrowthChamber({days:7,leftDose:1,rightDose:2,rightShaded:true});
  assert.equal(unequal.completed,false);
  assert.ok(unequal.leftCm < life.evaluateGrowthChamber({days:7,leftDose:2}).leftCm);
});

test('bean stops when simulated growth ends, both sensors needed over two years', () => {
  assert.equal(life.evaluateGreenhouseSeasons(245).beanAlive,false);
  assert.equal(life.seasonRecordsReady(730,['bean']),false);
  assert.equal(life.seasonRecordsReady(300,['bean','tree']),false);
  assert.equal(life.seasonRecordsReady(730,['bean','tree']),true);
});
