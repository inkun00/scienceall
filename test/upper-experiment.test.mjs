import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createUpperExperiment } from '../app/labs/upperLabModel.js';
import { units } from '../app/content/index.js';

const fixture = {
  parts: [{ id: 'tip', x: 10, y: 40, rotatable: true }],
  initialState: () => ({ contact: 0 }),
  step({ parts, state, dt, held, velocity }) {
    if (parts.tip.x > 50) state.contact += dt;
    if (!held && dt === 0) state.release = velocity;
  },
};
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-7, a + ' vs ' + b);

test('elapsed and contact times survive rearranging, idle periods over two minutes and restoration', () => {
  const trial = createUpperExperiment(fixture);
  trial.grab('tip', 0);
  trial.move('tip', { x: 60, y: 40 }, 500);
  trial.release(700);
  for (let i = 0; i < 300; i++) trial.advance(.5);
  const saved = trial.snapshot();
  trial.grab('tip', 151000);
  trial.move('tip', { x: 40, y: 40 }, 151500);
  trial.release(152000);
  trial.advance(5);
  near(trial.input().time, 155);
  near(trial.input().state.contact, 150);
  const copy = createUpperExperiment(fixture, saved);
  copy.advance(2, 60);
  near(copy.input().state.contact, 270);
  near(saved.upperState.contact, 150);
  near(copy.input().time, 270);
});

test('release speed uses recent motion across the rotation seam, stops after a hold or cancellation', () => {
  const trial = createUpperExperiment(fixture, { upperPositions: { tip: { rotation: 179 } } });
  trial.grab('tip', 0);
  trial.move('tip', { x: 15, y: 40, rotation: -179 }, 50);
  trial.release(50);
  near(trial.input().state.release.x, 100);
  near(trial.input().state.release.rotation, 40);
  for (const cancel of [false, true]) {
    trial.grab('tip', 500);
    trial.move('tip', { x: cancel ? 70 : 20, y: 43 }, 540);
    trial.release(cancel ? 540 : 660, cancel);
    near(trial.input().state.release.x, 0);
  }
});

function finite(value, path) {
  if (typeof value === 'number') assert.ok(Number.isFinite(value), path);
  if (value && typeof value === 'object') {
    for (const [key, item] of Object.entries(value)) finite(item, path + '/' + key);
  }
}

test('each upper-grade apparatus survives overlapping, rotation, elapsed time and JSON storage', () => {
  for (const { id, quests } of units.filter((u) => u.grade >= 5)) {
    for (const quest of quests) {
      const key = id + '/' + quest.id;
      const { lab } = quest;
      const trial = createUpperExperiment(lab);
      for (const part of lab.parts.filter((p) => !p.fixed || p.rotatable)) {
        trial.grab(part.id, 0);
        trial.move(part.id, { x: 50, y: 50, rotation: 100 }, 60);
        trial.advance(.12);
        trial.release(180);
        trial.advance(.3);
        finite(lab.read(trial.input()), key);
        finite(lab.output?.(trial.input()), key);
      }
      const saved = trial.snapshot();
      finite(saved, key);
      const copy = createUpperExperiment(lab, JSON.parse(JSON.stringify(saved)));
      assert.deepEqual(lab.read(copy.input()), lab.read(trial.input()), key);
      copy.advance(1, lab.timeScales?.at(-1) ?? 1);
      finite(copy.snapshot(), key);
      finite(lab.read(copy.input()), key);
      finite(lab.output?.(copy.input()), key);
    }
  }
});
