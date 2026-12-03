import assert from 'node:assert/strict';
import { test } from 'node:test';
import { grade5First } from '../app/content/grade5First.js';
import { grade5Second } from '../app/content/grade5Second.js';
import { createUpperExperiment } from '../app/labs/upperLabModel.js';

const catalog = [...grade5Second, ...grade5First].flatMap(unit => unit.quests);
const close = (a, b, e = 1e-7) => assert.ok(Math.abs(a - b) < e, a + ' ≈ ' + b);
function experiment(id) {
  const { lab } = id === 'profile' ? grade5First[0].quests.find(q => q.id === 'layers')
    : catalog.find(quest => quest.id === id);
  const runtime = createUpperExperiment(lab);
  let clock = 0;
  return {
    lab, runtime,
    move(key, x, y, rotation = 0) {
      runtime.grab(key, clock);
      runtime.move(key, { x, y, rotation }, clock += 20);
      runtime.release(clock += 20);
      return this;
    },
    wait(seconds) {
      runtime.advance(seconds);
      clock += seconds * 1000;
      return this;
    },
    get data() { return runtime.input().state; },
    get values() { return new Map(lab.read(runtime.input())); },
    get ready() { return lab.ready(runtime.input()); },
  };
}

test('gravel settles before sand; fine material remains suspended for minutes; compression is retained', () => {
  const run = experiment('deposition');
  run.move('gravel', 60, 30).wait(5);
  assert.equal(run.data.layers.length, 0);
  for (const [i, id] of ['mud', 'sand', 'gravel'].entries()) run.move(id, 52 + i * 13, 30, 120);
  run.wait(.9);
  assert.deepEqual(run.data.layers.map(p => p.index), [0]);
  run.wait(6);
  assert.equal(run.ready, true);
  assert.equal(run.data.sinking.length, 20);
  run.move('press', 93, 78);
  const pressed = run.data.layers.at(-1).height;
  run.move('press', 93, 39).wait(60);
  assert.equal(run.data.layers.at(-1).height, pressed);
  assert.equal(run.data.sinking.length, 20);
  run.runtime.advance(5, 600);
  assert.equal(run.data.sinking.length, 0);
  assert.equal(run.data.layers.at(-1).index, 2);
  assert.equal(run.data.layers.reduce((sum, layer) => sum + layer.n, 0), 60);
});

test('reflection and Snell angles use physical board aspect and the rotated mirror normal', () => {
  const run = experiment('reflection').move('lamp', 32, 51).move('mirror', 62, 51, 45);
  close(+run.values.get('입사각'), 45);
  close(+run.values.get('반사각'), 45);
  const reflected = run.lab.output(run.runtime.input())[1];
  close(reflected.to[0], 62);
  close(reflected.to[1], 0);
  run.move('screen', 45, 51);
  assert.equal(run.lab.output(run.runtime.input()).length, 1);
  const refract = experiment('refraction').move('lamp', 38, 20);
  close(+refract.values.get('공기 중 입사각'), 45);
  close(+refract.values.get('물속 굴절각'), 32, .2);
});

test('dissolution requires pouring; moving the rod accelerates dissolution without changing mass', () => {
  const still = experiment('dissolve'), stirred = experiment('dissolve');
  for (const run of [still, stirred]) {
    run.move('scoop', 63, 24).wait(12);
    close(run.data.added, 0);
    run.move('scoop', 63, 24, 120).wait(4.2).move('scoop', 22, 24).move('stir', 63, 55);
  }
  for (let i = 0; i < 20; i++) stirred.move('stir', i % 2 ? 55 : 71, 55).wait(.5);
  still.wait(10);
  assert.ok(stirred.data.dissolved > 2 * still.data.dissolved);
  close(stirred.data.added, 24);
  close(+stirred.values.get('비커 속 전체 질량'), 124);
  assert.equal(stirred.ready, true);
  assert.equal(still.ready, false);
  const salt = experiment('solute-type').move('salt', 65, 21, 120).wait(600);
  close(salt.data.salt.dissolved, 8.975, .002);
  salt.move('sugar', 55, 24, 120).wait(1);
  assert.equal(salt.ready, false);
});

test('buoyancy depends on displaced volume; motion stops at a smaller draft in stronger brine', () => {
  const run = experiment('compare').move('float', 29, 30).wait(3);
  const weak = run.data.y;
  close((weak - 28.5) * 3, 50 / (1 + .75 * 4 / 104), .01);
  run.move('float', 71, 32).wait(3);
  assert.ok(run.data.y < weak);
  assert.equal(run.ready, true);
});

test('decanting slows with head, stops at a closed tap, and preserves collected and spilled liquid', () => {
  const run = experiment('layers').move('cup', 54, 84).move('tap', 81, 64).wait(1);
  const initial = run.data.water;
  run.wait(1);
  assert.ok(run.data.water - initial < initial && run.data.water > initial);
  close(run.data.oil, 0);
  const amount = run.data.water;
  run.move('tap', 62, 64).move('cup', 20, 84).wait(60);
  close(run.data.water, amount);
  close(run.data.spilled, 0);
  run.move('tap', 81, 64).wait(1).move('cup', 54, 84).wait(30);
  assert.ok(run.data.spilled > 0);
  close(run.data.drained, 70);
  close(run.data.spilled + run.data.water + run.data.oil, 70);
  close(run.data.oil, 30);
});

test('a sieve retains gravel after removal and salt crystallizes only as water evaporates', () => {
  const sieve = experiment('sieve').move('medium', 52, 42).move('sample', 52, 20, 120).wait(40);
  sieve.move('medium', 20, 40);
  close(sieve.data.piles.medium[1], 20);
  close(sieve.data.sandPassed, 30, .001);
  close(sieve.data.gravelPassed, 0);

  const run = experiment('salt-sand').move('water', 24, 27, 120).wait(180);
  run.move('paper', 76, 38).move('mix', 76, 19, 120).wait(9);
  close(run.data.paperSand, 12);
  close(run.data.dishSalt + run.data.paperSalt, 8);
  close(run.data.dishWater, 40);
  run.move('heater', 76, 65).wait(60);
  close(run.data.vapor, 0);
  close(run.data.temp, 20 + 6000 / (45 * 4.18));
  run.wait(200);
  close(run.data.temp, 100);
  close(run.data.vapor, (26000 - 45 * 4.18 * 80) / 2257);
  run.runtime.advance(20, 60);
  close(run.data.vapor, 40);
  close(run.data.dishWater, 0);
  assert.equal(run.ready, true);
});

test('immersion follows 14.5 s T90 in still water, about 8 s with stirring, and 420 s in air', () => {
  const run = experiment('thermometer').move('probe', 77, 43).wait(14.5);
  close(run.data.temp, 46.4);
  run.move('probe', 77, 43, 180);
  close(run.data.temp, 46.4);
  assert.equal(run.values.get('온도계 위치'), '공기 중');
  run.wait(420);
  close(run.data.temp, 25.34);
  const stirred = experiment('thermometer').move('probe', 72, 43);
  for (let i = 0; i < 80; i++) stirred.move('probe', i % 2 ? 72 : 82, 43).wait(.1);
  close(stirred.data.temp, 46.4, .2);
});

test('contact conserves heat; rods retain local heat and copper conducts faster than wood', () => {
  const run = experiment('contact').move('warm', 46, 53).wait(60);
  close(run.data.warm + run.data.cold, 84);
  close(run.data.cold, 42 - 22 * Math.exp(-4 * 60 / 418));
  const temp = run.data.cold;
  run.move('warm', 16, 68).wait(60);
  close(run.data.cold, temp);
  const rod = experiment('conduction').move('heater', 21, 37).wait(20);
  const end = rod.data.metal[0], middle = rod.data.metal[8];
  rod.move('heater', 21, 63).wait(20);
  assert.ok(rod.data.metal[0] < end && rod.data.metal[0] > 22);
  assert.ok(middle > rod.data.wood[8] + .2);
});

test('time totals use SI units; moving meters, removing insulation or unplugging lamps never rewinds them', () => {
  const rain = experiment('station').move('rain', 23, 48).wait(3600);
  close(rain.data.rain, .4);
  rain.move('rain', 78, 48).wait(1800);
  close(rain.data.rain, .8);
  const run = experiment('insulation').move('foam', 67, 52).wait(600);
  close(run.data.reference, 22 + 43 / Math.E);
  assert.ok(run.data.result > run.data.reference);
  const insulated = run.data.result;
  run.move('foam', 30, 83);
  close(run.data.result, insulated);
  const light = experiment('efficient-home').move('filament', 70, 44).move('led', 30, 44).wait(60);
  close(light.data.filament, 1);
  close(light.data.led, 1 / 6);
  light.move('filament', 70, 78).wait(60);
  close(light.data.filament, 1);
  close(light.data.led, 1 / 3);
  const fuel = experiment('resource-stocks').move('cable', 27, 44).wait(3600);
  close(fuel.data.remaining, 32.8);
  close(fuel.data.energy, 20);
});

test('all grade 5 experiments resume their state and reset independently', () => {
  for (const { id, lab } of catalog) {
    const runtime = createUpperExperiment(lab);
    const initial = runtime.snapshot();
    const tool = lab.parts.find(p => !p.fixed);
    runtime.grab(tool.id, 0);
    runtime.move(tool.id, { x: 63, y: 27, rotation: 120 }, 80);
    runtime.release(90);
    runtime.advance(3);
    const saved = JSON.parse(JSON.stringify(runtime.snapshot()));
    const resumed = createUpperExperiment(lab, saved);
    assert.deepEqual(lab.read(resumed.input()), lab.read(runtime.input()), id);
    assert.deepEqual(createUpperExperiment(lab).snapshot(), initial, id);
  }
});

// Exercise the same grab/move/release transitions as the board. Coordinates
// and angles must be reachable from a fresh experiment without injecting state.
test('each of the 38 missions admits a recordable observation from actual tool gestures', () => {
  const gestures = {
    deposition: [['gravel', 56, 28, 120], ['sand', 74, 28, 120], 8],
    profile: [['probe', 14, 51]], grains: [['lens', 18, 57]],
    mold: [['shell', 47, 64], ['shell', 30, 30], ['cover', 47, 60]],
    clues: [['brush', 34, 51], ['brush', 40, 51], ['brush', 30, 51], ['brush', 36, 51]],
    visibility: [['lamp', 19, 55]],
    straight: [['slot0', 37, 49], ['slot1', 55, 49]],
    reflection: [['screen', 15, 79]], refraction: [['lamp', 50, 30]], lens: [['screen', 73, 49]],
    dissolve: [['scoop', 63, 21, 110], 5, ['stir', 56, 57], ['stir', 70, 57], 3],
    'solute-type': [['sugar', 63, 20, 110], 10],
    temperature: [['dial', 40, 72], 60], concentration: [['scoop', 63, 25, 95], 15],
    compare: [['float', 29, 40], 3],
    muscles: [['flex', 42, 26], 1], digestion: [['food', 22, 29]],
    breathing: [['membrane', 51, 91], 2], circulation: [['lever', 60, 59], 30],
    excretion: [['probe', 45, 46]],
    sieve: [['medium', 52, 42], ['sample', 52, 22, 120], 10],
    'magnet-sort': [['magnet', 37, 51], 1],
    layers: [['cup', 54, 84], ['tap', 80, 64], 4],
    'salt-sand': [['water', 24, 20, 120], 180, ['paper', 76, 38], ['mix', 76, 19, 120],
      9, ['heater', 76, 65], 200],
    'clean-water': [['sand', 51, 44], ['dirty', 51, 24, 120], 10],
    station: [['wind', 51, 48]], 'dew-fog-cloud': [['parcel', 21, 49], 100],
    'sea-breeze': [['lamp', 50, 25], 60], 'pressure-map': [['barometer', 72, 43]],
    thermometer: [['probe', 77, 43], 32], contact: [['warm', 46, 53], 10],
    conduction: [['heater', 24, 37], ['probe', 33, 29], 20],
    'heat-paths': [['heater', 25, 64], 20], insulation: [['foam', 67, 52], 30],
    'resource-stocks': [['cable', 27, 44], 2], 'renewable-site': [['solar', 21, 50]],
    reuse: [['readyBoxes', 43, 38], ['wood', 65, 38], 21],
    'efficient-home': [['led', 30, 44], ['filament', 70, 44], 5],
  };
  assert.equal(Object.keys(gestures).length, catalog.length);
  for (const [id, moves] of Object.entries(gestures)) {
    const run = experiment(id);
    const initial = run.values;
    for (const move of moves) {
      if (typeof move === 'number') run.wait(move);
      else run.move(...move);
    }
    if (run.lab.ready) assert.equal(run.ready, true, id);
    else assert.notDeepEqual(run.values, initial, id);
    assert.doesNotMatch(JSON.stringify(run.lab.output(run.runtime.input())), /NaN|Infinity|null/, id);
  }
});
