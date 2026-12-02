import assert from 'node:assert/strict';
import { test } from 'node:test';
import { prerequisiteFor, units } from '../app/catalog.js';
import { connections } from '../app/content/connections.js';
import { gasReading, hasGasComparison } from '../app/gas.js';
import { floodedAt, lunarIllumination, pneumaticLift, rulerFrequency } from '../app/physics/phenomena.js';
import { chamberFloor, chamberSpan, createPiston, initializePhysics, pistonSetting } from '../app/physics/piston3d.js';
import { createRampSimulation } from '../app/physics/ramp.js';
import { magnetMotion, startGap } from '../app/physics/magnets.js';
import { balloonFlight, balloonReading, carbonationReading, freshBottle, tankReading } from '../app/physics/gasWorkbench2d.js';
import { createWorkbench, dropZone } from '../app/physics/workbench.js';
import { createSedimentFlow } from '../app/physics/river-sediment.js';
import { createSpringScale } from '../app/physics/spring-scale.js';
import { createPressureWeights, reconcileWeightStack } from '../app/physics/pressure-weights.js';
import { createLiftMotion, equilibrateLift, initializeLift, liftLoads, liftTarget, measureLift } from '../app/physics/pilot-lift.js';
import { diagnose, prepareEvidence } from '../server/diagnose.mjs';

test('each guide unit links its actual lessons to valid and distinct quest evidence', () => {
  assert.deepEqual([...new Set(units.map((unit) => `${unit.grade}-${unit.term}`))], ['3-1', '3-2', '4-1', '4-2']);
  assert.equal(new Set(units.map((unit) => unit.id)).size, units.length);

  for (const unit of units) {
    const ids = new Set(unit.quests.map((quest) => quest.id));
    assert.equal(ids.size, unit.quests.length, unit.id);
    assert.equal(new Set(unit.lessons.map((lesson) => lesson.id)).size, unit.lessons.length, unit.id);
    const linked = new Set(unit.lessons.flatMap((lesson) => lesson.questIds));
    assert.deepEqual(linked, ids, unit.id);
    for (const quest of unit.quests) {
      const questions = [quest.question, quest.transfer, quest.remedy, quest.recheck];
      assert.equal(new Set(questions.map((question) => question.prompt)).size, 4, `${unit.id}/${quest.id}`);
      for (const question of questions) {
        assert.ok(Number.isInteger(question.correct) && typeof question.options[question.correct] === 'string', quest.id);
      }
      assert.ok(prepareEvidence({ unitId: unit.id, questId: quest.id, evidence: ['question', 'transfer', 'recheck'].map((item) => ({
        item, choice: quest[item].correct, reason: '관찰한 결과를 비교했어요.',
      })) }, units), quest.id);
    }
  }
});

test('gas experiments isolate the changed condition', () => {
  const start = gasReading({ temp: 20, weights: 0 });
  const warm = gasReading({ temp: 30, weights: 0 });
  const heavy = gasReading({ temp: 20, weights: 1 });
  assert.equal(start.volume, 80);
  assert.ok(warm.volume > start.volume);
  assert.ok(heavy.volume < start.volume);
  assert.ok(hasGasComparison([start, warm], 'temperature'));
  assert.ok(hasGasComparison([start, heavy], 'pressure'));
  assert.ok(!hasGasComparison([warm, heavy], 'temperature'));
  assert.ok(!hasGasComparison([warm, heavy], 'pressure'));
});

test('the guided Rapier cart needs more force on the steeper ramp at the same rise', async () => {
  async function travel(length, strength) {
    const sim = await createRampSimulation({ length, start: 0, strength });
    try {
      let distance;
      for (let i = 0; i < 99; i++) distance = sim.step();
      return distance;
    } finally { sim.dispose(); }
  }
  assert.ok(await travel(2, 3) < .015);
  assert.ok(await travel(5, 3) > 2);
  assert.ok(await travel(2, 4) > .5);
});

test('Rapier piston settles to the same equilibrium as the 2D reading', async () => {
  await initializePhysics();
  const sim = createPiston(pistonSetting({ temp: 20, weights: 0 }));
  try {
    for (const temp of [0, 10, 20, 30, 40, 50, 60]) {
      for (let weights = 0; weights <= 3; weights++) {
        const conditions = { temp, weights };
        sim.update(pistonSetting(conditions));
        let steps = 0;
        while (sim.advance()) { steps++; assert.ok(steps < 180); }
        const volume = 100 * (sim.position() - chamberFloor) / chamberSpan;
        assert.ok(Math.abs(volume - gasReading(conditions).volume) < .051);
      }
    }
  } finally { sim.free(); }
});

test('other models use illumination, relative height and a sealed pressure path', () => {
  assert.equal(lunarIllumination(0), 0);
  assert.ok(Math.abs(lunarIllumination(2) - .5) < 1e-9);
  assert.equal(lunarIllumination(4), 1);
  assert.deepEqual(floodedAt(6, [3, 12]), [true, false]);
  const light = pneumaticLift({ sealed: true, displacement: 12, load: 5 });
  const heavy = pneumaticLift({ sealed: true, displacement: 12, load: 10 });
  assert.ok(light.height > heavy.height && heavy.height > 0);
  assert.equal(pneumaticLift({ sealed: false, displacement: 12, load: 5 }).height, 0);
  assert.ok(Math.abs(rulerFrequency(6) / rulerFrequency(12) - 4) < 1e-9);
});

test('the guided magnets move in the direction defined by the facing poles', async () => {
  const [repel, attract, farAttract] = await Promise.all([
    magnetMotion({ samePoles: true }), magnetMotion({ samePoles: false }), magnetMotion({ samePoles: false, far: true }),
  ]);
  assert.ok(repel > startGap(false));
  assert.ok(attract < startGap(false));
  assert.ok(startGap(true) - farAttract < startGap(false) - attract);
});

test('the gas pilot scale, balloon and open bottle respond to the physical changes', () => {
  const initial = tankReading(0);
  const pumped = tankReading(4);
  assert.equal(initial.mass.toFixed(1), '184.0');
  assert.equal(pumped.mass.toFixed(1), '186.0');
  assert.ok(pumped.pressure > initial.pressure);
  const air = balloonReading({ gas: 'air', liters: 6, payload: 1 });
  const helium = balloonReading({ gas: 'helium', liters: 6, payload: 1 });
  assert.ok(air.acceleration < 0 && helium.acceleration > 0);
  assert.ok(balloonFlight(helium, 1).meters > balloonFlight(air, 1).meters);
  const sealed = carbonationReading(freshBottle, 0, 1);
  const opened = carbonationReading(freshBottle, 1, 1);
  assert.ok(opened.pressure < sealed.pressure && opened.dissolved < sealed.dissolved && opened.bubbleRate > 0);
});

test('the Rapier lift compares the same push before and after repair and stops at equilibrium', async () => {
  const air = await initializeLift();
  const leak = { sealed: false, displacement: 18, load: liftLoads.light };
  const repaired = { ...leak, sealed: true };
  assert.equal(equilibrateLift(leak).height, 0);
  assert.ok(equilibrateLift(repaired).height >= liftTarget);
  assert.ok(equilibrateLift({ ...repaired, load: liftLoads.heavy }).height < liftTarget);
  assert.equal(measureLift(repaired, liftTarget), 125);
  const sim = createLiftMotion(air, leak);
  try {
    sim.update(repaired);
    let steps = 0;
    while (sim.advance()) { steps++; assert.ok(steps <= 125); }
    assert.ok(Math.abs(sim.position() - equilibrateLift(repaired).height) < .001);
  } finally { sim.free(); }
});

test('bench tools collide, respect the walls, cancel a grab and resolve a drop from the body position', async () => {
  const zones = [{ id: 'pan', x: 170, y: 120, w: 65, h: 60 }];
  const world = await createWorkbench([{ id: 'sample', x: 40, y: 60, w: 30, h: 30 },
    { id: 'wall', x: 240, y: 100, w: 30, h: 200, locked: true }]);
  try {
    assert.equal(world.grab('wall'), false);
    assert.ok(world.grab('sample'));
    world.move(168, 120);
    for (let i = 0; i < 55; i++) world.step();
    const sample = world.release();
    assert.equal(dropZone(zones, sample), 'pan');
    assert.equal(sample.startX, 40);
    world.grab('sample');
    world.move(390, 120);
    for (let i = 0; i < 100; i++) world.step();
    assert.ok(world.bodies.get('sample').position.x < 225);
    world.cancel();
    assert.ok(Math.abs(world.bodies.get('sample').position.x - sample.x) < .01);
    world.grab('sample');
    world.move(-100, 20);
    for (let i = 0; i < 75; i++) world.step();
    const edge = world.release();
    assert.ok(edge.x > 13 && edge.x < 16);
    assert.equal(dropZone(zones, edge), null);
  } finally { world.dispose(); }
});

test('a seated sample follows its support and can be lifted through an open vessel', async () => {
  const bench = await createWorkbench([
    { id: 'vessel', x: 120, y: 130, w: 60, h: 70, locked: true, collisionFilter: { category: 2 } },
    { id: 'stone', x: 60, y: 55, w: 18, h: 14, collisionFilter: { category: 4, mask: 1 } },
  ]);
  try {
    assert.ok(bench.seat('stone', 120, 150));
    for (let i = 0; i < 60; i++) bench.step();
    assert.ok(Math.abs(bench.bodies.get('stone').position.y - 150) < .1);
    assert.ok(bench.grab('stone'));
    assert.equal(bench.seat('stone', 120, 160), false);
    bench.move(120, 55);
    for (let i = 0; i < 60; i++) bench.step();
    assert.ok(Math.abs(bench.release().y - 55) < .1);
  } finally { bench.dispose(); }
});

test('buoyancy trajectories reach opposite boundaries and the six grains deposit in the basin', async () => {
  for (const gas of ['air', 'helium']) {
    const reading = balloonReading({ gas, liters: 6, payload: 1 });
    const stopped = balloonFlight(reading, 3);
    assert.deepEqual(stopped, { meters: gas === 'air' ? .18 : 1.56, velocity: 0, flying: false });
  }
  const slow = { acceleration: .04, dragPerMass: 5 };
  assert.ok(balloonFlight(slow, 3).meters > balloonFlight(slow, 2.2).meters);
  assert.ok(balloonFlight(slow, 3).velocity < Math.sqrt(slow.acceleration / slow.dragPerMass));
  assert.deepEqual(balloonFlight({ ...slow, acceleration: 0 }, 100), { meters: .55, velocity: 0, flying: false });
  const river = await createSedimentFlow(40);
  try {
    let result;
    for (let i = 0; i < 270; i++) { result = river.step(); if (result.finished) break; }
    assert.equal(result.phase, 3);
    assert.equal(result.coordinates.length, 6);
    assert.ok(result.coordinates.every(({ x, y }) => x > 249 && y > 157));
  } finally { river.free(); }
});

test('adding and removing calibrated masses moves the scale and settles at the corresponding extension', async () => {
  for (const [start, target] of [[0, 2], [2, 7], [7, 5], [5, 0]]) {
    const scale = await createSpringScale(start, target);
    try {
      const initial = scale.step();
      assert.equal(initial.steady, false);
      assert.ok((initial.extension - start) * (target - start) > 0);
      let reading = initial;
      for (let step = 0; step < 150 && !reading.steady; step++) reading = scale.step();
      assert.ok(reading.steady);
      assert.equal(reading.extension, target);
    } finally { scale.free(); }
  }
});

test('a loose Rapier weight falls onto the bench independently of the numbered weights on the piston', async () => {
  await initializePhysics();
  const { stack } = reconcileWeightStack([], 1, null, [2]);
  assert.deepEqual(stack, [2]);
  assert.deepEqual(reconcileWeightStack(stack, 2, null, [2, 0]).added, [0]);
  assert.deepEqual(reconcileWeightStack([2, 0], 1, null, [0]).removed, [2]);
  const rack = createPressureWeights(stack);
  try {
    rack.drop(1, { x: 1.52, y: .6, z: .80 });
    rack.step();
    assert.ok(rack.position(1).y < .6);
    for (let i = 0; i < 200; i++) rack.step();
    const p = rack.position(1);
    assert.ok(p.y > -1.30 && p.y < -1.20, p.y);
    assert.ok(Math.abs(p.x - 1.52) < .02 && Math.abs(p.z - .80) < .02);
  } finally { rack.free(); }
});

test('links to prior concepts resolve to an interactive earlier quest', () => {
  for (const key of Object.keys(connections)) {
    const [unitId, id] = key.split('/');
    const unit = units.find((entry) => entry.id === unitId);
    const quest = unit.quests.find((entry) => entry.id === id);
    const link = prerequisiteFor(unit, quest);
    assert.ok(link?.quest?.activity && link.quest !== quest, key);
  }
});

test('GPT schema is enforced and a supported explanation cannot pass a wrong first choice', async () => {
  const unit = units.find((entry) => entry.id === 'g4-2-gases');
  const quest = unit.quests.find((entry) => entry.id === 'temperature');
  const evidence = prepareEvidence({ unitId: unit.id, questId: quest.id, evidence: [{
    item: 'question', choice: (quest.question.correct + 1) % quest.question.options.length,
    reason: '관찰 결과를 비교했어요. student@example.test',
  }] }, units);
  const fetchResponse = async (url, request) => {
    assert.equal(url, 'https://api.openai.com/v1/responses');
    const sent = JSON.parse(request.body);
    assert.equal(sent.store, false);
    assert.equal(sent.text.format.strict, true);
    assert.ok(!sent.input.includes('student@example.test'));
    return Response.json({ status: 'completed', output: [{ type: 'message', content: [{
      type: 'output_text', text: JSON.stringify({ assessments: [{ item: 'question', explanation: 'supports' }], status: 'confirmed', feedback: '이해했어요.' }),
    }] }] });
  };
  const result = await diagnose(evidence, { apiKey: 'synthetic-key', model: 'gpt-5-mini', fetchResponse });
  assert.equal(result.status, 'needs-transfer');
});
