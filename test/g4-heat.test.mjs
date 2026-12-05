import test from 'node:test';
import assert from 'node:assert/strict';
import { heatAction, heatObservation, heatReading, heatReady, heatState, stepHeat } from '../app/physics/g4Heat.js';

const shade = (state, amount) => heatAction(state, { type: 'heat-shade', shade: amount });
const start = state => heatAction(state, { type: 'heat-start' });
const record = state => heatAction(state, { type: 'heat-record' });
const trial = (state, amount) => stepHeat(start(shade(state, amount)), 6);

test('greater shade reduces warming on only the tested roof', () => {
  let last;
  for (const amount of [0, 25, 50, 75, 100]) {
    const state = start(shade(heatState(), amount));
    const initial = heatReading(state.heat);
    const half = heatReading(stepHeat(state, 3).heat);
    const end = heatReading(stepHeat(state, 6).heat);
    assert.equal(initial.left, initial.right);
    assert.ok(initial.right < half.right && half.right < end.right);
    assert.ok(half.left - initial.left > end.left - half.left);
    if (last) {
      assert.equal(last.left, end.left);
      assert.ok(last.right > end.right);
    } else assert.equal(end.left, end.right);
    last = end;
  }
});

test('lock shade during a trial, restore mid-run and reach the same endpoint at 120 Hz', () => {
  const state = start(shade(heatState(), 75));
  let next = stepHeat(state, 2);
  assert.equal(shade(next, 100), next);
  assert.equal(record(next), next);
  assert.equal(start(next), next);
  for (const seconds of [-1, 0, NaN, Infinity]) assert.equal(stepHeat(next, seconds), next);
  next = heatState(JSON.parse(JSON.stringify(next)));
  for (let i = 0; i < 480; i++) next = stepHeat(next, 1/120);
  assert.deepEqual(next, stepHeat(state, 60));
  assert.equal(stepHeat(next, 1), next);
});

test('completion needs a recorded contrast and records persist across trials', () => {
  const empty = { ...heatState(), entries: { Health: 'Roof' } };
  assert.equal(heatObservation(empty), '');
  assert.equal(record(empty), empty);
  assert.equal(shade(empty, -25), empty);
  const control = record(trial(empty, 0));
  assert.equal(heatReady(control), false);
  const done = trial(control, 50);
  assert.equal(heatReady(done), false);
  const result = record(done);
  assert.ok(heatReady(result));
  assert.equal(record(result), result);
  assert.equal(result.heat.records.length, 2);
  assert.match(heatObservation(result), /모형 30분 뒤.*0% 51 °C.*50% 43 °C/);
  assert.equal(result.entries, empty.entries);
  assert.deepEqual(heatState(JSON.parse(JSON.stringify(result))).heat, result.heat);
  assert.ok(heatReady(shade(result, 75)));
});

test('reject legacy completion flags, impossible records and broken timers', () => {
  assert.equal(heatReady(heatState({ ready: true })), false);
  const row = heatReading({ shade: 100, minutes: 30 });
  const records = [null, { ...row, minutes: 10 }, { ...row, right: 200 }, { ...row, shade: '100' }];
  for (const minutes of [NaN, -1, Infinity, 31, '30']) {
    const state = heatState({ heat: { shade: 100, minutes, running: true, records } });
    assert.deepEqual(state, heatState());
    assert.equal(heatReady(state), false);
  }
  assert.deepEqual(heatState({ heat: { records: [row, row] } }).heat.records, [row]);
});
