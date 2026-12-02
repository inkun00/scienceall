import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { units } from '../app/content/index.js';

const labSourceFiles = [
  'app/labs/Grade3First.jsx',
  'app/labs/Grade3FirstMore.jsx',
  'app/labs/Grade3Second.jsx',
  'app/labs/Grade3SecondMore.jsx',
  'app/labs/Grade4First.jsx',
  'app/labs/Grade4FirstMore.jsx',
  'app/labs/Grade4Second.jsx',
  'app/labs/Grade4SecondMore.jsx',
  'app/labs/GasWorkbenchLabs.jsx',
  'app/labs/GasCylinderPilot.jsx',
  'app/labs/GasLiftPilot.jsx',
  'app/labs/BenchLessons.jsx',
];

function registeredLabKeys() {
  const keys = new Set();
  for (const file of labSourceFiles) {
    const content = fs.readFileSync(file, 'utf8');
    for (const match of content.matchAll(/['"](g[34]-[12]-[a-z-]+\/[a-z0-9-]+)['"]\s*:/g)) {
      keys.add(match[1]);
    }
    for (const match of content.matchAll(/add\(\s*['"]([a-z-]+)['"]\s*,\s*['"]([a-z0-9-]+)['"]/g)) {
      const prefix = file.includes('Grade4FirstMore') ? 'g4-1-' : file.includes('Grade4SecondMore') ? 'g4-2-' : '';
      if (prefix) keys.add(`${prefix}${match[1]}/${match[2]}`);
    }
    for (const match of content.matchAll(/microbes\(\s*['"]([a-z0-9-]+)['"]/g)) {
      if (file.includes('Grade4FirstMore')) keys.add(`g4-1-small-living-things/${match[1]}`);
    }
  }
  return keys;
}

test('all 76 quests across all 16 units have a dedicated interactive experiment', () => {
  const registered = registeredLabKeys();
  const missing = [];
  let total = 0;

  for (const unit of units) {
    for (const quest of unit.quests) {
      total += 1;
      const key = `${unit.id}/${quest.id}`;
      const hasDedicatedLab = registered.has(key)
        || ['magnet', 'sound', 'gas'].includes(quest.activity?.kind)
        || Boolean(quest.activity?.apparatus);
      if (!hasDedicatedLab) missing.push(key);
    }
  }

  assert.equal(total, 76);
  assert.deepEqual(missing, [], `Unimplemented labs remain: ${missing.join(', ')}`);
});
