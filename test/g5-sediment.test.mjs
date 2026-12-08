import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as tank from '../app/physics/g5Sediment.js';
import { record } from '../app/physics/g5Term1AUnit3d.js';
import { Mesh } from 'three';
import { createCupFill } from '../app/labs/g5CupFill.js';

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
  tank.advancePour(state, bundles / tank.maxPourRate, cup(i, at));
  tank.settle(state, 6000);
}

// Check the solids separately from pore space, including every destination.
function inventory(state) {
  const settled = [0, 0, 0];
  for (const stack of state.cells) for (const {i, n, height} of stack) {
    assert.ok(n > 0);
    const scale = n * state.cells.length / tank.calibrationBundles;
    assert.ok(height >= tank.layerThickness(i, 1) * scale - 1e-10);
    assert.ok(height <= tank.layerThickness(i, 0) * scale + 1e-10);
    settled[i] += n;
  }
  for (let i = 0; i < 3; i++) {
    const total = particles => particles.reduce((sum, p) => sum + (p.i === i ? p.n : 0), 0);
    const falling = total(state.sinking);
    assert.equal(state.spilled[i], total(state.spills));
    assert.ok(state.remaining[i] >= 0);
    assert.equal(state.remaining[i] + state.spilled[i] + settled[i] + falling, tank.capacity);
  }
  return settled;
}

function range(state) {
  const heights = state.cells.map((_, k) => tank.cellHeight(state, k));
  return Math.max(...heights) - Math.min(...heights);
}

test('cup contents slide towards the pouring rim, flatten when righted and disappear when empty', () => {
  const mesh = new Mesh();
  const fill = createCupFill(mesh, tank.soilColors[0]);
  for (const n of [60, 20, 8, tank.pourUnit]) {
    fill(n, 66);
    const pos = mesh.geometry.attributes.position;
    close(pos.getY(pos.count - 1), .23);
    assert.ok(pos.getY(3) < pos.getY(pos.count - 1));
    if (n === tank.pourUnit) assert.ok(mesh.geometry.boundingBox.min.x > 0);
    fill(n, 0);
    close(pos.getY(3), .015 + .17 * n / tank.capacity);
    close(pos.getY(3), pos.getY(pos.count - 1));
  }
  fill(0, 90);
  assert.equal(mesh.visible, false);
  fill(60, 0);
  assert.equal(mesh.visible, true);
  close(mesh.geometry.attributes.position.getY(3), .185);
});

test('the cup pours 15 bundles per second at 90° and half as many at 66° in every mode', () => {
  assert.equal(tank.maxPourRate, 15);
  for (const speed of [1, 600, 1800]) for (const [tilt, rate] of [[90, 15], [66, 7.5]]) {
    const state = fresh(), c = {...cup(2), tilt};
    state.speed = speed;
    tank.advancePour(state, 1, c);
    close(c.credit, 0);
    assert.equal(state.remaining[2], 60 - rate);
    assert.equal(state.sinking.length, rate / tank.pourUnit);
    assert.deepEqual(inventory(state), [0, 0, 0]);
  }
});

test('all three full cups at one corner retain the original volume per bundle below the waterline', () => {
  assert.equal(tank.capacity, 60);
  assert.equal(tank.calibrationBundles, 20);
  const state = fresh(), corner = tank.cellCenter(0);
  let mean = 0;
  // Mud, gravel, then sand gives the tallest peak of the six cup orders.
  for (const i of [2, 0, 1]) {
    tank.advancePour(state, 4, cup(i, corner));
    assert.equal(state.remaining[i], 0);
    tank.advancePour(state, 3);
    assert.equal(state.sinking.length, 0);
    mean += 3 * [.14, .105, .09][i] / 8;
    close(tank.bedHeight(state), mean);
    assert.ok(state.cells.every((_, k) => tank.floorY + tank.cellHeight(state, k) < tank.waterY));
  }
  assert.deepEqual(inventory(resume(state)), [60, 60, 60]);
});

test('the stream follows the moving lip and pauses when the tilt drops to the threshold', () => {
  const state = fresh(), c = cup(2, left);
  assert.equal(tank.pourUnit, 1 / 8);
  const interval = tank.pourUnit / tank.maxPourRate;
  tank.advancePour(state, 1.5 * interval, c);
  assert.equal(state.sinking[0].n, tank.pourUnit);
  close(c.credit, tank.pourUnit / 2);
  c.tilt = 42;
  tank.advancePour(state, 1, c);
  assert.equal(state.remaining[2], 60 - tank.pourUnit);
  close(c.credit, tank.pourUnit / 2);
  c.tilt = 66; // half rate
  c.position = cup(2, right).position;
  const lip = tank.cupLip(c.position, c.tilt);
  tank.advancePour(state, interval, c);
  close(c.credit, 0);
  assert.equal(state.sinking.length, 2);
  close(state.sinking[0].x, left.x);
  close(state.sinking[1].x, lip.x);
  c.position.z = .07;
  assert.equal(tank.cupLip(c.position, c.tilt).inside, false);
  tank.advancePour(state, 2 * interval, c);
  assert.equal(state.spilled[2], tank.pourUnit);
  close(state.spills[0].z, c.position.z);
  tank.advancePour(state, 1);
  assert.equal(state.remaining[2], 60 - 3 * tank.pourUnit);
  const restored = resume(state);
  assert.deepEqual(inventory(restored), [0, 0, 0]);
  tank.settle(restored, 6000);
  assert.deepEqual(inventory(resume(restored)), [0, 0, 2 * tank.pourUnit]);
  assert.ok(tank.cellHeight(restored, index(left)) > 0);
  assert.ok(tank.cellHeight(restored, index(lip)) > 0);
});

test('moving a tilted cup spreads a single bundle over successive landing sites', () => {
  const state = fresh(), c = cup(0);
  const sites = Array.from({length: 8}, (_, j) => tank.cellCenter(index(center) - 4 + j));
  for (const p of sites) {
    c.position = cup(0, p).position;
    tank.advancePour(state, tank.pourUnit / tank.maxPourRate, c);
  }
  assert.equal(state.remaining[0], 59);
  assert.equal(state.sinking.length, sites.length);
  state.sinking.forEach((p, j) => {
    close(p.x, sites[j].x);
    if (j > 0) assert.ok(p.y > state.sinking[j - 1].y);
  });
  tank.settle(state, 2);
  for (const p of sites) assert.equal(state.cells[index(p)][0].n, tank.pourUnit);
  assert.deepEqual(inventory(state), [1, 0, 0]);
});

test('an empty cup stops emitting and long streams survive a save in flight', () => {
  const state = fresh(), outside = cup(0, {x: .68, z: -.26});
  state.speed = 1;
  tank.advancePour(state, 4, cup(2));
  tank.advancePour(state, 4, outside);
  const saved = resume(state);
  assert.deepEqual(saved.remaining, [0, 60, 0]);
  assert.deepEqual(saved.sinking, state.sinking);
  assert.deepEqual(saved.spills, state.spills);
  tank.advancePour(saved, 1, outside);
  tank.advancePour(saved, 1, cup(2));
  assert.equal(saved.spills.length, 60 / tank.pourUnit);
  assert.equal(saved.sinking.length, 60 / tank.pourUnit);
  assert.deepEqual(inventory(saved), [0, 0, 0]);
  tank.settle(saved, 6000);
  assert.deepEqual(inventory(resume(saved)), [0, 0, 60]);
});

test('a full cup of gravel across the tank leaves the 82-minute mud fall unchanged', () => {
  const [gravel, sand, fines] = tank.diameters.map(tank.settlingSpeed);
  assert.ok(gravel > sand && sand > fines);
  const arrival = at => {
    const state = fresh();
    state.speed = 1;
    tank.advancePour(state, 1 / tank.maxPourRate, cup(2, left));
    if (at) tank.advancePour(state, 4, cup(0, at));
    tank.settle(state, 10);
    assert.deepEqual(inventory(state), [at ? 60 : 0, 0, 0]);
    assert.equal(state.sinking.length, 1 / tank.pourUnit);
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
  state.speed = 1;
  for (const i of [2, 1, 0]) tank.advancePour(state, 1 / tank.maxPourRate, cup(i));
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
  assert.equal(state.sinking.length, 1 / tank.pourUnit);
  tank.settle(state, 6000);
  tank.settle(copy, 6012);
  close(copy.elapsed, state.elapsed);
  assert.deepEqual(copy.cells, state.cells);
  assert.deepEqual(state.cells[index(center)].map(l => l.i), [0, 1, 2]);
});

test('the legacy 600x clock preserves cup flow and lets mud settle before later gravel', () => {
  const state = fresh(), slow = fresh();
  state.speed = 600;
  slow.speed = 1;
  tank.advancePour(state, 1, cup(2));
  tank.advancePour(slow, 1, cup(2));
  const air = Math.sqrt(2 * (tank.cupLip(cup(2).position, 90).y - tank.waterY) / 9.81);
  close(state.elapsed, air + (slow.elapsed - air) * 600);
  assert.deepEqual(state.remaining, slow.remaining);
  tank.advancePour(state, 9);
  tank.advancePour(state, .5, cup(0));
  tank.advancePour(state, 1);
  assert.deepEqual(state.cells[index(center)].map(l => l.i), [2, 0]);
  assert.deepEqual(inventory(resume(state)), [7.5, 0, 15]);
});

test('classroom falls take visible seconds and preserve the three distinct arrival times', () => {
  assert.equal(tank.classroomSpeed, 1800);
  for (const i of [0, 1, 2]) {
    const state = fresh(), c = cup(i);
    const air = Math.sqrt(2 * (tank.cupLip(c.position, c.tilt).y - tank.waterY) / 9.81);
    const velocity = tank.settlingSpeed(tank.diameters[i]) + 1799 * tank.settlingSpeed(.01);
    const arrival = air + (tank.waterY - tank.floorY) / velocity;
    assert.ok(arrival > .5 && arrival < 3);
    tank.advancePour(state, tank.pourUnit / tank.maxPourRate, c);
    tank.advancePour(state, arrival - .01);
    assert.equal(state.sinking.length, 1);
    close(state.sinking[0].y, tank.floorY + .01 * velocity);
    tank.advancePour(state, 10);
    assert.equal(inventory(state)[i], tank.pourUnit);
    close(state.classroomElapsed, arrival);
    assert.equal(state.elapsed, 0);
  }
});

test('in classroom time, grains overtake early mud but land above mud poured well before them', () => {
  const state = fresh();
  for (const i of [2, 1, 0]) tank.advancePour(state, 1 / tank.maxPourRate, cup(i));
  tank.advancePour(state, 3);
  assert.deepEqual(state.cells[index(center)].map(l => l.i), [0, 1, 2]);
  tank.advancePour(state, 1 / tank.maxPourRate, cup(0));
  tank.advancePour(state, 2);
  assert.deepEqual(state.cells[index(center)].map(l => l.i), [0, 1, 2, 0]);
  assert.deepEqual(inventory(state), [2, 1, 1]);
});

test('changing speed mid-fall keeps model and classroom seconds separate across saves', () => {
  let state = fresh();
  tank.advancePour(state, tank.pourUnit / tank.maxPourRate, cup(2));
  tank.advancePour(state, .5);
  close(state.classroomElapsed, .5);
  assert.equal(state.elapsed, 0);
  const y = state.sinking[0].y;
  state.speed = 600;
  tank.advancePour(state, .25);
  state = resume(state);
  assert.equal(state.speed, 600);
  close(state.elapsed, 150);
  close(state.classroomElapsed, .5);
  state.speed = 1;
  tank.advancePour(state, 1);
  state.speed = 1800;
  tank.settle(state, 1); // Direct settlement defaults to real seconds.
  tank.advancePour(state, .5);
  state = resume(state);
  assert.equal(state.speed, 1800);
  close(state.elapsed, 152);
  close(state.classroomElapsed, 1);
  close(state.sinking[0].y, y - (152 + 900) * tank.settlingSpeed(.01));
});

test('gravity acts in real time inside and outside the tank at every speed', () => {
  for (const speed of [1, 600, 1800]) for (const inside of [true, false]) {
    const state = fresh(), c = cup(2, inside ? center : {x: .68, z: -.26});
    state.speed = speed;
    const y = tank.cupLip(c.position, c.tilt).y;
    tank.advancePour(state, tank.pourUnit / tank.maxPourRate, c);
    const p = (inside ? state.sinking : state.spills)[0];
    tank.advancePour(state, .1);
    close(p.y, y - .5 * 9.81 * .1 ** 2);
    close(p.v, 9.81 * .1);
    tank.advancePour(state, .4);
    if (inside) {
      const air = Math.sqrt(2 * (y - tank.waterY) / 9.81);
      close(p.y, tank.waterY - (.5 - air) * speed * tank.settlingSpeed(.01));
    } else close(p.y, tank.spillY);
    close(p.v, 0);
  }
});

test('a brief hold compresses the same amount at each speed without advancing either clock', () => {
  const state = fresh();
  deposit(state, 1, 2);
  const cells = [1, 600, 1800].map(speed => {
    const copy = resume(state);
    copy.speed = speed;
    tank.compact(copy, center, .2);
    assert.ok(tank.bedHeight(copy) < tank.bedHeight(state));
    assert.equal(copy.elapsed, state.elapsed);
    assert.equal(copy.classroomElapsed, state.classroomElapsed);
    return copy.cells;
  });
  assert.deepEqual(cells[1], cells[0]);
  assert.deepEqual(cells[2], cells[0]);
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

test('strokes across the floor followed by local holds leave a level, packed layer', () => {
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
  for (let k = 0; k < state.cells.length; k++) tank.compact(state, tank.cellCenter(k), 1.5);
  const saved = resume(state);
  close(saved.pressBefore, tank.layerThickness(0, 0));
  close(tank.bedHeight(saved), tank.layerThickness(0, 1));
  assert.ok(range(saved) < .005);
  assert.deepEqual(inventory(saved), [20, 0, 0]);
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
  assert.equal(saved.ready,false); // isolated mud pile never joined the graded column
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
  deposit(state, 1, 2 + tank.pourUnit);
  tank.compact(state, center, 5);
  const k = index(center), base = structuredClone(state.cells[k][0]);
  const expected = pressure => tank.layerThickness(1, pressure) * state.cells.length / tank.calibrationBundles;
  close(base.height / base.n, expected(1));
  tank.compact(state, center, 5);
  assert.deepEqual(state.cells[k][0], base);
  const restored = resume(state);
  deposit(restored, 1, 2);
  assert.deepEqual(restored.cells[k][0], base);
  const top = restored.cells[k].at(-1);
  close(top.height / top.n, expected(0));
  assert.deepEqual(inventory(resume(restored)), [0, 4 + tank.pourUnit, 0]);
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
      assert.deepEqual(inventory(state), [60, 60, 60]);
    }
    state = resume(state);
  }
  assert.deepEqual(inventory(state), [60, 60, 60]);
  assert.equal(state.ready,false); // sweeping and packing do not resuspend a mixed sample
});

test('the same pour and partial tamp at 60 and 120 Hz give the same local heights', () => {
  function run(hz, speed) {
    const state = fresh();
    state.speed = speed;
    for (const i of [2, 0, 1]) {
      const c = cup(i);
      for (let n = 0; n < hz; n++) tank.advancePour(state, 1 / hz, c);
    }
    for (let n = 0; n < 9 * hz; n++) tank.advancePour(state, 1 / hz);
    const before = tank.cellHeight(state, index(center));
    for (let n = 0; n < hz / 4; n++) tank.compact(state, center, 1 / hz);
    assert.ok(tank.cellHeight(state, index(center)) < before);
    assert.deepEqual(inventory(state), [15, 15, 15]);
    return state;
  }
  for (const speed of [600, 1800]) {
    const a = run(60, speed), b = run(120, speed);
    close(a.elapsed, b.elapsed);
    close(a.classroomElapsed, b.classroomElapsed);
    a.cells.forEach((stack, k) => {
      assert.deepEqual(stack.map(l => [l.i, l.n]), b.cells[k].map(l => [l.i, l.n]));
      stack.forEach((layer, j) => close(layer.height, b.cells[k][j].height));
    });
  }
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

test('previous grid saves retain exact layers, particles, hand and clocks, with 40 extra bundles per cup', () => {
  const cells = Array.from({length: 210}, () => []);
  const k = index(left);
  // The old grid used 20 bundles per cup and allowed 1/2048-bundle transfers.
  const n = 1 / 2048;
  cells[k] = [
    {i: 0, n: .125 - n, height: (.125 - n) * .147},
    {i: 2, n: .125, height: .01},
    {i: 1, n: .125, height: .0172265625},
  ];
  cells[k + 1] = [{i: 0, n, height: n * .147}];
  const saved = {
    cells, hand: left, speed: 600, elapsed: 82.5,
    sinking: [{i: 2, n: .125, ...right, y: .44, v: 0}],
    spills: [{i: 1, n: .125, x: .68, z: -.26, y: .5, v: 1.25}],
    spilled: [0, .125, 0], remaining: [19.875, 19.75, 19.75],
  };
  const state = resume(saved);
  for (const key of ['cells', 'hand', 'speed', 'elapsed', 'sinking', 'spills', 'spilled'])
    assert.deepEqual(state[key], saved[key]);
  assert.deepEqual(state.remaining, saved.remaining.map(n => n + 40));
  assert.equal(state.classroomElapsed, 0);
  assert.deepEqual(inventory(state), [.125, .125, .125]);
  assert.deepEqual(resume(state), state);
  tank.advancePour(state, 10);
  assert.deepEqual(inventory(resume(state)), [.125, .125, .25]);

  const packed = {
    ...saved, speed: 1, sinking: [], remaining: [19.875, 19.75, 19.875],
    pressBefore: .00024, comparison: {kind: 'tamp', k, before: .05, range: .05},
  };
  const restored = resume(packed);
  assert.equal(restored.ready,false); // old measurements remain, mixing is unobserved
  for (const key of ['cells', 'speed', 'elapsed', 'pressBefore', 'comparison', 'hand'])
    assert.deepEqual(restored[key], packed[key]);
  assert.deepEqual(resume(restored), restored);
});

test('old full-cup and partial saves migrate once and reset starts with an empty independent grid', () => {
  const full = record('deposition', {
    pressure: 1, entries: ['14 cm', '10.5 cm', '9 cm', '33.5 cm → 23.3 cm'],
  });
  assert.equal(full.ready,false); // migrated measurements do not imply a mixing trial
  assert.deepEqual(inventory(full), [20, 20, 20]);
  assert.deepEqual(full.remaining, [40, 40, 40]);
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
  close(tank.bedHeight(partial), (.0525 + .021) / 8);
  assert.deepEqual(partial.remaining, [56, 50, 59]);
  assert.equal(partial.speed, 600);
  assert.equal(partial.elapsed, 33);
  assert.ok(!partial.ready);
  for (const state of [full, partial]) {
    assert.ok(state.migrated);
    assert.deepEqual(resume(state), state);
  }
  tank.settle(partial, 6000);
  assert.deepEqual(inventory(resume(partial)), [3, 10, 1]);
  const reset = fresh();
  assert.deepEqual(inventory(reset), [0, 0, 0]);
  assert.deepEqual(reset.remaining, [60, 60, 60]);
  assert.equal(reset.elapsed, 0);
  assert.equal(reset.speed, 1800);
  assert.equal(reset.classroomElapsed, 0);
  assert.equal(reset.pressBefore, 0);
  assert.equal(reset.hand, null);
  assert.equal(reset.comparison, null);
  assert.ok(!reset.ready);
  assert.ok(!reset.migrated);
});
