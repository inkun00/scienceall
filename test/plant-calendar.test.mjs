import test from 'node:test';
import assert from 'node:assert/strict';
import { DAY } from '../app/physics/biology-motion.js';
import { plantCalendar, plantCalendarMilestones } from '../app/physics/plant-calendar.js';

test('a bean finishes its life after saving seeds, not by vanishing and regrowing as the same bean',()=>{
  const [planted]=plantCalendar(0).plants;
  const [flower]=plantCalendar(116*DAY).plants;
  const [ripe]=plantCalendar(226*DAY).plants;
  const [winter]=plantCalendar(286*DAY).plants;
  const [nextSpring]=plantCalendar(365*DAY).plants;
  assert.equal(planted.stage,'seed');
  assert.equal(flower.stage,'flower');
  assert.equal(ripe.seeds,true);
  assert.equal(ripe.alive,true);
  assert.equal(winter.seeds,true);
  assert.equal(winter.alive,false);
  assert.equal(nextSpring.id,planted.id);
  assert.equal(nextSpring.alive,false);
  assert.match(nextSpring.label,/새 씨는 아직 심지 않음/);
});

test('the same established apple tree keeps living through leafless winters and returns to buds',()=>{
  const apple=(day)=>plantCalendar(day*DAY).plants[1];
  assert.equal(apple(53).stage,'flower');
  assert.equal(apple(185).stage,'ripe');
  assert.equal(apple(286).stage,'dormant');
  assert.equal(apple(286).alive,true);
  assert.equal(apple(365).stage,'bud');
  assert.equal(apple(415).stage,'flower');
  assert.equal(apple(650).stage,'dormant');
  assert.equal(apple(730).stage,'bud');
  for(const day of [0,53,185,286,365,415,550,650,730])assert.equal(apple(day).id,apple(0).id);
  assert.match(plantCalendar(730*DAY).calendar,/3년째 봄 시작/);
});

test('historical figures expose only elapsed dates and preserve model time',()=>{
  const before=plantCalendarMilestones(300*DAY,1);
  assert.deepEqual(before.map(e=>e.day),[0,53,185,286]);
  assert.equal(before[1].plant.stage,'flower');
  assert.equal(plantCalendar(300*DAY).plants[1].stage,'dormant');
  assert.deepEqual(plantCalendarMilestones(730*DAY,0).map(e=>e.day),[0,27,116,163,226,286,365,730]);
});
