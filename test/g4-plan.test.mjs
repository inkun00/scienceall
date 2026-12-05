import test from 'node:test';
import assert from 'node:assert/strict';
import {
  planAccepts, planAction, planCost, planObservation, planReady, planState,
} from '../app/physics/g4Plan.js';

const start = () => ({entries: {}, plan: {}, ready: false});
const add = (state, id) => planAction(state, {type: 'add', id});
const justify = (state, id, evidence) => planAction(state, {type: 'evidence', id, evidence});

test('three different plans fit the budget; both village reports are required', () => {
  for (const [a, reasonA, b, reasonB, cost] of [
    ['Bus', 'road', 'Shade', 'square', 5],
    ['Shelter', 'homes', 'Power', 'hall', 4],
    ['Power', 'hall', 'Shade', 'square', 3],
  ]) {
    const placed = add(add(start(), a), b);
    assert.equal(planCost(placed.entries), cost);
    assert.equal(placed.ready, false);
    const partial = justify(placed, a, reasonA);
    assert.equal(partial.ready, false);
    assert.equal(justify(partial, b, reasonA).ready, false);
    const complete = justify(partial, b, reasonB);
    assert.equal(complete.ready, true);
    const saved = JSON.parse(JSON.stringify(complete));
    assert.equal(planReady({entries: saved.entries, ...planState(saved, saved.entries)}), true);
    assert.equal(justify(complete, a, reasonB).ready, false);
  }
});

test('the budget cannot be bypassed and two cards of the same kind cannot win', () => {
  for (const [a, b] of [['Shelter', 'Bus'], ['Bus', 'Shelter']]) {
    const one = add(start(), a);
    assert.equal(planAccepts(b, one.entries), false);
    assert.equal(add(one, b), one);
  }
  const heat = justify(justify(add(add(start(), 'Shade'), 'Shelter'), 'Shade', 'square'), 'Shelter', 'homes');
  assert.equal(heat.ready, false);
  assert.match(planObservation(heat), /다른 칸/);
  assert.equal(planReady({entries: {Shelter: 'Heat', Bus: 'Energy'}, plan: {Shelter: 'homes', Bus: 'road'}}), false);
});

test('replacing a card refunds its cost and requires new evidence; the other reason stays', () => {
  const old = justify(justify(add(add(start(), 'Bus'), 'Shade'), 'Bus', 'road'), 'Shade', 'square');
  const removed = planAction(old, {type: 'remove', id: 'Bus'});
  assert.deepEqual(removed, {ready: false, entries: {Shade: 'Heat'}, plan: {Shade: 'square'}});
  assert.equal(add(removed, 'Bus').ready, false);
  assert.equal(justify(add(removed, 'Power'), 'Power', 'hall').ready, true);
  assert.equal(old.ready, true);
  assert.equal(old.plan.Bus, 'road');
});

test('ignore unknown keys, orphaned evidence and legacy completion flags', () => {
  const entries = {Bus: 'Energy', Shade: 'Heat'};
  const saved = {ready: true, plan: {Bus: 'road', Shade: ['square'], Power: 'hall', unknown: 'homes'}};
  assert.deepEqual(planState(saved, entries), {plan: {Bus: 'road'}});
  assert.deepEqual(planState(null, entries), {plan: {}});
  assert.equal(planReady({entries, ready: true}), false);
  const one = add(start(), 'Bus');
  for (const bad of ['__proto__', 'constructor', null, {}, ['road']]) {
    assert.equal(planAccepts(bad, entries), false);
    assert.equal(justify(one, 'Bus', bad), one);
  }
  assert.equal(justify(one, 'Shade', 'square'), one);
});
