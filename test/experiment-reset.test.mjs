import assert from 'node:assert/strict';
import { test } from 'node:test';
import { restartExperiment, updateExperiment } from '../app/storage.js';

test('reset discards a broken apparatus and rejects subsequent saves from its old clock', () => {
  const old = { trials: [1], tools: ['notebook'], temperature: NaN, ready: true };
  const fresh = updateExperiment(old, undefined, (current) => restartExperiment(current, 'run-2'));
  assert.deepEqual(fresh, { experimentRunId: 'run-2', tools: ['notebook'] });
  assert.equal(updateExperiment(fresh, undefined, old), fresh);
  assert.equal(updateExperiment(fresh, undefined, () => assert.fail('stale save ran')), fresh);
  const reading = updateExperiment(fresh, 'run-2', { temperature: 20 });
  assert.deepEqual(reading, { experimentRunId: 'run-2', temperature: 20 });
  const next = updateExperiment(reading, 'run-2', (current) => restartExperiment(current, 'run-3'));
  assert.equal(updateExperiment(next, 'run-2', reading), next);
  assert.deepEqual(restartExperiment({ tools: 'malformed' }, 'new'), { experimentRunId: 'new' });
});

test('resetting one water apparatus preserves the other apparatus in the shared quest', () => {
  const freezing = { ready: true, trials: [1], waterMixture: { spilledMass: 200 } };
  assert.deepEqual(restartExperiment(freezing, 'fresh'), {
    experimentRunId: 'fresh', waterMixture: freezing.waterMixture,
  });
  const free = restartExperiment(freezing, 'free', true);
  assert.deepEqual(free, { ...freezing, experimentRunId: 'free', waterMixture: {} });
  const mixing = { ...freezing, waterExperiment: 'mixing' };
  assert.deepEqual(restartExperiment(mixing, 'mix'), { ...mixing, experimentRunId: 'mix', waterMixture: {} });
});
