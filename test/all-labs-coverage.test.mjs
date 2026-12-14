import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import { units } from '../app/content/index.js';
import { initialParts, movePart, snapPart } from '../app/labs/upperLabModel.js';

const upperUnitTitles = {
  '5-1': ['지층과 화석', '빛의 성질', '용해와 용액', '우리 몸의 구조와 기능'],
  '5-2': ['혼합물의 분리', '날씨와 우리 생활', '열과 우리 생활', '자원과 에너지'],
  '6-1': ['산과 염기', '물체의 운동', '식물의 구조와 기능', '지구의 운동'],
  '6-2': ['계절의 변화', '물질의 연소', '전기의 이용', '과학과 나의 진로'],
};
const upperUnits = units.filter(({ grade }) => grade >= 5);

test('the catalog covers all eight science semesters and retains 76 grade 3 and 4 quests', () => {
  const semesters = Object.groupBy(units, ({ grade, term }) => grade + '-' + term);
  assert.deepEqual(Object.keys(semesters), ['3-1', '3-2', '4-1', '4-2', '5-1', '5-2', '6-1', '6-2']);
  assert.equal(units.length, 32);
  for (const entries of Object.values(semesters)) assert.equal(entries.length, 4);
  for (const [semester, titles] of Object.entries(upperUnitTitles)) {
    assert.deepEqual(semesters[semester].map(({ title }) => title), titles);
  }
  assert.equal(units.filter(({ grade }) => grade < 5).flatMap(({ quests }) => quests).length, 76);
});

test('the app resolves a dedicated interactive experiment for every quest', async () => {
  const server = await createServer({
    // Keep this headless resolver independent of the development server.
    // Loading vite.config merges away watch:null and registers filesystem
    // listeners for thousands of local screenshots on Windows.
    configFile: false,
    root: fileURLToPath(new URL('../', import.meta.url)),
    appType: 'custom',
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true },
    logLevel: 'silent',
  });
  try {
    const { labFor, hasExperiment } = await server.ssrLoadModule('/app/labs/index.js');
    const missing = [];
    for (const unit of units) {
      for (const quest of unit.quests) {
        const lab = labFor(unit, quest);
        const builtIn = ['magnet', 'sound', 'gas'].includes(quest.activity?.kind)
          || Boolean(quest.activity?.apparatus);
        const key = unit.id + '/' + quest.id;
        if (!hasExperiment(unit, quest) || (!lab?.Component && !(unit.grade < 5 && builtIn))) {
          missing.push(key);
        } else if (unit.grade >= 5) {
          const html = renderToStaticMarkup(createElement(lab.Component, { value: {} }));
          if (lab.version === 'upper-lab') {
            assert.match(html, /data-part="[^"]+"/, key);
            assert.match(html, /upper-lab-readings/, key);
          } else {
            assert.match(html, /<canvas\b/, key);
            assert.match(html, /air-scale-log/, key);
          }
        }
      }
    }
    assert.deepEqual(missing, []);
  } finally {
    await server.close();
  }
});

function checkReadings(readings, context) {
  assert.ok(Array.isArray(readings) && readings.length > 0, context);
  for (const [label, value, unit] of readings) {
    assert.ok(typeof label === 'string' && label.trim().length > 0, context);
    const displayText = typeof value === 'string' && value.trim().length > 0
      && !['NaN', 'Infinity', '-Infinity'].includes(value);
    assert.ok(Number.isFinite(value) || displayText, context);
    assert.ok(unit == null || typeof unit === 'string', context);
  }
}

test('upper grade models return usable observations before and after a tool moves', () => {
  for (const unit of upperUnits) {
    assert.ok(unit.quests.length > 0, unit.id);
    for (const quest of unit.quests) {
      const key = unit.id + '/' + quest.id;
      assert.equal(quest.activity?.kind, 'observe', key);
      assert.ok(typeof quest.activity.prompt === 'string' && quest.activity.prompt.trim().length > 0, key);
      const { parts, read, output, ready } = quest.lab;
      assert.ok(Array.isArray(parts) && parts.length > 0, key);
      assert.equal(new Set(parts.map(({ id }) => id)).size, parts.length, key);
      assert.ok(parts.every(({ id, x, y }) => typeof id === 'string' && id.length > 0
        && Number.isFinite(x) && Number.isFinite(y)), key);
      assert.equal(typeof read, 'function', key);
      const initial = initialParts(quest.lab);
      const moved = initialParts(quest.lab, Object.fromEntries(parts.map((part) => [
        part.id, { x: 52, y: 54 },
      ])));
      assert.ok(parts.some(({ fixed }) => !fixed), key);
      for (const conditions of [{ parts: initial, time: 0 }, { parts: moved, time: 2 }]) {
        checkReadings(read(conditions), key);
        if (output) assert.ok(Array.isArray(output(conditions)), key);
        if (ready) assert.equal(typeof ready(conditions), 'boolean', key);
      }
      const time = 2;
      const baseline = JSON.stringify(read({ parts: initial, time }));
      const targets = [
        ...parts,
        ...(quest.lab.zones ?? []),
        ...[5, 25, 50, 75, 95].flatMap((x) => [8, 30, 52, 72, 88].map((y) => ({ x, y }))),
      ];
      const changesReading = parts.filter(({ fixed }) => !fixed).some((part) =>
        targets.some(({ x, y }) => {
          const position = movePart(part, x, y);
          const state = { ...initial, [part.id]: { ...part, ...position } };
          return JSON.stringify(read({ parts: state, time })) !== baseline;
        }));
      assert.ok(changesReading, key + ' requires a reachable changed observation');
    }
  }
});

test('moving the indicator dropper onto different samples changes the observed color', () => {
  const { lab } = units.find(({ id }) => id === 'g6-1-acids')
    .quests.find(({ id }) => id === 'indicator');
  const parts = initialParts(lab);
  const read = (position) => {
    const dropper = { ...parts.dropper, ...movePart(parts.dropper, position.x, position.y) };
    return new Map(lab.read({ parts: { ...parts, dropper }, time: 0 }));
  };
  assert.equal(read(parts.dropper).get('지시약 색'), '—');
  assert.equal(read(parts.vinegar).get('지시약 색'), '노란색');
  assert.equal(read(parts.baking).get('지시약 색'), '파란색');
});

test('the model preserves a tool axis and lets a moved globe snap only to nearby marked dates', () => {
  const { lab } = units.find(({ id }) => id === 'g6-2-seasons')
    .quests.find(({ id }) => id === 'daylength');
  const parts = initialParts(lab);
  assert.deepEqual(movePart(parts.sun, 0, 0), { x: parts.sun.x, y: parts.sun.y });
  assert.deepEqual(movePart(parts.earth, 100, -100), { x: 88, y: parts.earth.y });
  const visit = (id) => {
    const target = lab.zones.find((zone) => zone.id === id);
    const nearby = movePart(parts.earth, target.x + 1, 10);
    const position = snapPart(parts.earth, nearby, lab.zones);
    assert.deepEqual(position, { x: target.x, y: target.y });
    return new Map(lab.read({ parts: { ...parts, earth: { ...parts.earth, ...position } }, time: 1 }));
  };
  const summer = visit('summer');
  const winter = visit('winter');
  assert.ok(Number(summer.get('낮의 길이')) > Number(winter.get('낮의 길이')));
  const unmarked = { x: 40, y: parts.earth.y };
  assert.deepEqual(snapPart(parts.earth, unmarked, lab.zones), unmarked);
});

test('the bulb only lights when both clips connect to different terminals', () => {
  const { lab } = units.find(({ id }) => id === 'g6-2-electricity')
    .quests.find(({ id }) => id === 'closed-loop');
  const [top, bottom] = lab.zones;
  const bulb = (parts) => new Map(lab.read({ parts, time: 0 })).get('전구');
  const atRest = initialParts(lab);
  const oneClip = initialParts(lab, { positive: top });
  const bothAtTop = initialParts(lab, { positive: top, negative: top });
  const connected = initialParts(lab, { positive: top, negative: bottom });
  assert.equal(bulb(atRest), '꺼짐');
  assert.equal(bulb(oneClip), '꺼짐');
  assert.equal(bulb(bothAtTop), '꺼짐');
  assert.equal(bulb(connected), '켜짐');
  assert.equal(lab.ready({ parts: bothAtTop, time: 0 }), false);
  assert.equal(lab.ready({ parts: connected, time: 0 }), true);
});
