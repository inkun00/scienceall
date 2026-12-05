import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as tank from '../app/physics/g5Sediment.js';
import { record } from '../app/physics/g5Term1AUnit3d.js';

const fresh = () => record('deposition');
const resume = state => record('deposition', JSON.parse(JSON.stringify(state)));
const left = {x: -.51, z: -.22}, right = {x: .5, z: -.22};
const center = {x: 0, z: -.22};
const index = p => tank.cellIndex(p.x, p.z);
const cup = (i, p = center) =>
  ({i, position: {x: p.x - .23, y: .78, z: p.z}, tilt: 90, credit: 0});
const close = (a, b, tolerance = 1e-8) =>
  assert.ok(Math.abs(a - b) < tolerance, a + ' ≠ ' + b);

function deposit(state, i, bundles, at = center) {
  tank.advancePour(state, bundles / 6, cup(i, at));
  tank.settle(state, 6000);
}

// Check the solids separately from pore space, including every destination.
function inventory(state) {
  const settled = [0, 0, 0];
  for (const stack of state.cells) for (const {i, n, height} of stack) {
    assert.ok(n > 0);
    const scale = n * state.cells.length / tank.capacity;
    assert.ok(height >= tank.layerThickness(i, 1) * scale - 1e-10);
    assert.ok(height <= tank.layerThickness(i, 0) * scale + 1e-10);
    settled[i] += n;
  }
  for (let i = 0; i < 3; i++) {
    const falling = state.sinking.filter(p => p.i === i).length;
    assert.equal(state.spilled[i], state.spills.filter(p => p.i === i).length);
    assert.ok(state.remaining[i] >= 0);
    assert.equal(state.remaining[i] + state.spilled[i] + settled[i] + falling, tank.capacity);
  }
  return settled;
}

function range(state) {
  const heights = state.cells.map((_, k) => tank.cellHeight(state, k));
  return Math.max(...heights) - Math.min(...heights);
}

test('partial flow stops on untilting and spills only when the rim misses the opening', () => {
  const state = fresh(), c = cup(2, {x: .68, z: -.26});
  assert.equal(tank.cupLip(c.position, c.tilt).inside, false);
  tank.advancePour(state, .1, c);
  assert.equal(state.remaining[2], 20);
  tank.advancePour(state, .4, c);
  assert.equal(state.spilled[2], 3);
  c.tilt = 25;
  tank.advancePour(state, 5, c);
  assert.equal(state.remaining[2], 17);
  c.position.x = -.74;
  c.tilt = 90;
  tank.advancePour(state, 1, c);
  assert.equal(state.sinking.length, 6);
  close(state.sinking[0].x, -.51);
  assert.deepEqual(inventory(state), [0, 0, 0]);
  const restored = resume(state);
  tank.advancePour(restored, 20, c);
  assert.equal(restored.sinking.length, 17);
  tank.settle(restored, 6000);
  assert.deepEqual(inventory(resume(restored)), [0, 0, 17]);
});

test('a full cup of gravel across the tank leaves the 82-minute mud fall unchanged', () => {
  const [gravel, sand, fines] = tank.diameters.map(tank.settlingSpeed);
  assert.ok(gravel > sand && sand > fines);
  const arrival = at => {
    const state = fresh();
    tank.advancePour(state, 1 / 6, cup(2, left));
    if (at) tank.advancePour(state, 20 / 6, cup(0, at));
    tank.settle(state, 10);
    assert.deepEqual(inventory(state), [at ? 20 : 0, 0, 0]);
    assert.equal(state.sinking.length, 1);
    tank.settle(state, 6000);
    assert.equal(inventory(state)[2], 1);
    return state.elapsed;
  };
  const empty = arrival();
  close(empty / 60, 82.05, .01);
  close(arrival(right), empty);
  assert.ok(arrival(left) < empty);
});

test('separate piles can share x or z without raising the intervening bed', () => {
  const state = fresh();
  const sites = [{x: -.5, z: -.46}, {x: .5, z: -.46}, {x: -.5, z: .02}];
  sites.forEach((p, i) => deposit(state, i, 2, p));
  sites.forEach((p, i) => {
    assert.deepEqual(state.cells[index(p)].map(l => l.i), [i]);
    assert.ok(tank.cellHeight(state, index(p)) > 0);
  });
  assert.equal(tank.cellHeight(state, index(left)), 0);
  assert.equal(tank.cellHeight(state, index(center)), 0);
  assert.deepEqual(inventory(state), [2, 2, 2]);
});

test('grains overtake one another above a local stack, including across save and resume', () => {
  const state = fresh();
  for (const i of [2, 1, 0]) tank.advancePour(state, 1 / 6, cup(i));
  const copy = resume(state);
  tank.settle(state, 2);
  assert.deepEqual(inventory(state), [1, 0, 0]);
  const gravel = structuredClone(state.cells);
  tank.compact(state, center, 1);
  tank.sweep(state, center, left);
  assert.deepEqual(state.cells, gravel);
  assert.equal(state.pressBefore, 0);
  const mud = state.sinking.find(p => p.i === 2), y = mud.y;
  tank.settle(state, 10);
  close(mud.y, y - 10 * tank.settlingSpeed(.01));
  assert.equal(state.sinking.length, 1);
  tank.settle(state, 6000);
  tank.settle(copy, 6012);
  close(copy.elapsed, state.elapsed);
  assert.deepEqual(copy.cells, state.cells);
  assert.deepEqual(state.cells[index(center)].map(l => l.i), [0, 1, 2]);
});

test('the fast clock preserves cup flow and lets mud settle before later gravel', () => {
  const state = fresh(), slow = fresh();
  state.speed = 600;
  tank.advancePour(state, 1, cup(2));
  tank.advancePour(slow, 1, cup(2));
  close(state.elapsed, slow.elapsed * 600);
  assert.deepEqual(state.remaining, slow.remaining);
  tank.advancePour(state, 9);
  tank.advancePour(state, .5, cup(0));
  tank.advancePour(state, 1);
  assert.deepEqual(state.cells[index(center)].map(l => l.i), [2, 0]);
  assert.deepEqual(inventory(resume(state)), [3, 0, 6]);
});

test('sweeping a mound moves the surface, levels peaks and preserves buried layers and volume', () => {
  const state = fresh();
  deposit(state, 0, 2);
  deposit(state, 1, 14);
  const base = structuredClone(state.cells[index(center)][0]);
  const mean = tank.bedHeight(state), rough = range(state);
  assert.equal(base.i, 0);
  assert.equal(state.cells[index(center)].at(-1).i, 1);
  let moved = 0;
  for (const direction of [1, -1]) {
    const at = step => ({x: step * direction * .026, z: center.z});
    for (let n = 0; n < 12; n++) moved += tank.sweep(state, at(n), at(n + 1));
  }
  assert.ok(moved > 0);
  assert.ok(range(state) < rough);
  assert.deepEqual(state.cells[index(center)][0], base);
  close(tank.bedHeight(state), mean);
  assert.deepEqual(inventory(state), [2, 14, 0]);
  assert.ok(!resume(state).entries[3]);
});

test('back-and-forth strokes in both directions can level a pile across the whole floor', () => {
  const state = fresh();
  deposit(state, 0, 20, {x: -.5, z: -.22});
  function stroke(start, axis, steps) {
    const at = n => ({...start, [axis]: start[axis] + n * .026});
    for (let n = 0; n < steps; n++) tank.sweep(state, at(n), at(n + 1));
    for (let n = steps; n > 0; n--) tank.sweep(state, at(n), at(n - 1));
  }
  for (let pass = 0; pass < 20; pass++) {
    for (let z = -.46; z < .062; z += .12) stroke({x: -.604, z}, 'x', 46);
    for (let x = -.55; x < .6; x += .16) stroke({x, z: -.5}, 'z', 21);
  }
  assert.ok(state.cells.every(stack => stack.length));
  assert.ok(range(state) < .005);
  close(tank.bedHeight(state), tank.layerThickness(0, 0));
  assert.deepEqual(inventory(resume(state)), [20, 0, 0]);
});

test('holding compresses local pore space without moving grains or pressing the far pile', () => {
  const state = fresh();
  deposit(state, 0, 4, left);
  deposit(state, 1, 4, left);
  deposit(state, 2, 4, right);
  const snapshot = structuredClone(state.cells), mean = tank.bedHeight(state);
  const local = tank.cellHeight(state, index(left));
  const rough = range(state);
  tank.compact(state, center, 1); // empty floor
  assert.equal(state.pressBefore, 0);
  assert.ok(!resume(state).ready);
  tank.compact(state, left, 1);
  close(state.pressBefore, mean);
  assert.ok(tank.bedHeight(state) < mean);
  assert.ok(tank.cellHeight(state, index(left)) < local);
  state.cells.forEach((stack, k) => {
    const p = tank.cellCenter(k);
    if (Math.hypot(p.x - left.x, p.z - left.z) > tank.brushRadius)
      assert.deepEqual(stack, snapshot[k]);
    else assert.deepEqual(stack.map(l => [l.i, l.n]), snapshot[k].map(l => [l.i, l.n]));
  });
  // The hand records this comparison at the end of the gesture.
  state.comparison = {kind: 'tamp', k: index(left), before: local, range: rough};
  state.hand = left;
  const saved = resume(state);
  assert.ok(saved.ready);
  assert.deepEqual(saved.comparison, state.comparison);
  assert.deepEqual(saved.hand, left);
  assert.deepEqual(inventory(state), [4, 4, 4]);
  deposit(state, 1, 1, right);
  assert.ok(!resume(state).ready);
  assert.equal(state.pressBefore, 0);
  assert.equal(state.comparison, null);
});

test('holding to the packing limit is irreversible and new grains remain loose', () => {
  const state = fresh();
  deposit(state, 1, 2);
  tank.compact(state, center, 5);
  const k = index(center), base = structuredClone(state.cells[k][0]);
  const expected = pressure => tank.layerThickness(1, pressure) * state.cells.length / tank.capacity;
  close(base.height / base.n, expected(1));
  tank.compact(state, center, 5);
  assert.deepEqual(state.cells[k][0], base);
  deposit(state, 1, 2);
  assert.deepEqual(state.cells[k][0], base);
  const top = state.cells[k].at(-1);
  close(top.height / top.n, expected(0));
  assert.deepEqual(inventory(state), [0, 4, 0]);
});

test('many strokes and holds conserve each material through repeated saves', () => {
  let state = fresh();
  for (const i of [1, 0, 2]) deposit(state, i, tank.capacity);
  for (let pass = 0; pass < 20; pass++) {
    const point = n => ({
      x: (n * .03 - .6) * (pass % 2 ? 1 : -1),
      z: -.46 + (pass % 5) * .12,
    });
    for (let n = 0; n < 40; n++) {
      const before = tank.bedHeight(state);
      tank.sweep(state, point(n), point(n + 1));
      close(tank.bedHeight(state), before);
      tank.compact(state, point(n + 1), .12);
      assert.ok(tank.bedHeight(state) <= before + 1e-10);
      assert.deepEqual(inventory(state), [20, 20, 20]);
    }
    state = resume(state);
  }
  assert.deepEqual(inventory(state), [20, 20, 20]);
  assert.ok(state.ready);
});

test('the same pour and partial tamp at 60 and 120 Hz give the same local heights', () => {
  function run(hz) {
    const state = fresh();
    state.speed = 600;
    for (const i of [2, 0, 1]) {
      const c = cup(i);
      for (let n = 0; n < hz; n++) tank.advancePour(state, 1 / hz, c);
    }
    for (let n = 0; n < 9 * hz; n++) tank.advancePour(state, 1 / hz);
    const before = tank.cellHeight(state, index(center));
    for (let n = 0; n < hz / 4; n++) tank.compact(state, center, 1 / hz);
    assert.ok(tank.cellHeight(state, index(center)) < before);
    assert.deepEqual(inventory(state), [6, 6, 6]);
    return state;
  }
  const a = run(60), b = run(120);
  close(a.elapsed, b.elapsed);
  a.cells.forEach((stack, k) => {
    assert.deepEqual(stack.map(l => [l.i, l.n]), b.cells[k].map(l => [l.i, l.n]));
    stack.forEach((layer, j) => close(layer.height, b.cells[k][j].height));
  });
});

test('straight drags sampled at 60 and 120 Hz transfer the same surface grains', () => {
  function run(hz) {
    const state = fresh();
    deposit(state, 1, 8);
    const stroke = {sample: center};
    let moved = 0;
    for (let frame = 1; frame <= hz; frame++) {
      const t = frame / hz;
      moved += tank.sweepTo(state, stroke, {x: .32 * t, z: center.z + .24 * t});
    }
    assert.ok(moved > 0);
    assert.deepEqual(inventory(state), [0, 8, 0]);
    return {moved, cells: state.cells, sample: stroke.sample};
  }
  const a = run(60), b = run(120);
  close(a.sample.x, b.sample.x);
  close(a.sample.z, b.sample.z);
  assert.equal(a.moved, b.moved);
  assert.deepEqual(a.cells, b.cells);
});

test('old full-cup and partial saves migrate once and reset starts with an empty independent grid', () => {
  const full = record('deposition', {
    pressure: 1, entries: ['14 cm', '10.5 cm', '9 cm', '33.5 cm → 23.3 cm'],
  });
  assert.ok(full.ready);
  assert.deepEqual(inventory(full), [20, 20, 20]);
  for (const stack of full.cells) assert.deepEqual(stack.map(l => l.i), [0, 1, 2]);
  const mean = pressure => [0, 1, 2].reduce((sum, i) => sum + tank.layerThickness(i, pressure), 0);
  close(full.pressBefore, mean(0));
  close(tank.bedHeight(full), mean(1));
  const partial = record('deposition', {
    layers: [{i: 1, n: 10, height: .0525}, {i: 0, n: 3, height: .021}],
    sinking: [{i: 2, ...left, y: .45, v: 0}],
    spills: [{i: 0, x: .8, z: -.22, y: .12, v: 0}],
    speed: 600, elapsed: 33,
  });
  assert.deepEqual(inventory(partial), [3, 10, 0]);
  assert.deepEqual(partial.remaining, [16, 10, 19]);
  assert.equal(partial.speed, 600);
  assert.equal(partial.elapsed, 33);
  assert.ok(!partial.ready);
  for (const state of [full, partial]) {
    assert.ok(state.migrated);
    assert.deepEqual(resume(state), state);
  }
  const reset = fresh();
  assert.deepEqual(inventory(reset), [0, 0, 0]);
  assert.deepEqual(reset.remaining, [20, 20, 20]);
  assert.equal(reset.elapsed, 0);
  assert.equal(reset.speed, 1);
  assert.equal(reset.pressBefore, 0);
  assert.equal(reset.hand, null);
  assert.equal(reset.comparison, null);
  assert.ok(!reset.ready);
  assert.ok(!reset.migrated);
});
