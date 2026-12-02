import assert from 'node:assert/strict';
import test from 'node:test';
import { createSedimentFlow, riverBanks, riverBed, riverJugVolume, riverPourSeconds, riverSource, riverWater } from '../app/physics/river-sediment.js';

function runToRest(simulation) {
  let mostSidewaysTravel = 0;
  const initial = simulation.positions();
  const floor = riverBed[2];
  for (let tick = 0; tick < 270; tick++) {
    const result = simulation.step();
    result.coordinates.forEach(({ x, y, z, radius }, i) => {
      assert.ok(Math.abs(z) <= riverBanks - radius + .6, 'bank collider bounds the entire grain');
      if (x > floor.x + radius) assert.ok(y <= floor.y - radius + .6, 'basin floor supports the grain');
      mostSidewaysTravel = Math.max(mostSidewaysTravel, Math.abs(initial[i].z - z));
    });
    if (result.finished) return { result, mostSidewaysTravel };
  }
  assert.fail('the grains must settle in the basin during the experiment');
}

test('moving the inlet across the flume changes 3D trajectories and the deposit', async () => {
  const farBank = await createSedimentFlow(40, -19);
  const nearBank = await createSedimentFlow(40, 19);
  try {
    const far = runToRest(farBank);
    const near = runToRest(nearBank);
    const meanDepth = ({ coordinates }) => coordinates.reduce((sum, grain) => sum + grain.z, 0) / coordinates.length;
    for (const run of [near, far]) {
      assert.equal(run.result.phase, 3);
      assert.ok(run.result.elapsed > riverPourSeconds);
      assert.ok(run.mostSidewaysTravel > 10);
      assert.ok(run.result.coordinates.every(({ x, y }) => x > 252 && y > 157));
    }
    assert.ok(meanDepth(near.result) - meanDepth(far.result) > 8);
  } finally {
    farBank.free();
    nearBank.free();
  }
});

test('the basin holds the poured volume after the stream has arrived', () => {
  const basinLength = riverBed.at(-1).x - riverBed[2].x;
  const area = basinLength * 2 * riverBanks;
  for (const source of [riverSource(40), riverSource(325, 0, true)]) {
    const volume = riverWater(310, 3, source).depth * area / 1000;
    assert.ok(Math.abs(volume - riverJugVolume) < 1e-9);
  }
  assert.equal(riverWater(310, .1, riverSource(40)).depth, 0);
});

test('pouring straight into the basin does not dislodge grains on the dry slope', async () => {
  const simulation = await createSedimentFlow(325, 18, true);
  try {
    const original = simulation.positions();
    const { result } = runToRest(simulation);
    assert.equal(result.phase, 0);
    assert.deepEqual(result.coordinates, original);
  } finally {
    simulation.free();
  }
});
