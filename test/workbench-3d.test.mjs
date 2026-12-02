import assert from 'node:assert/strict';
import test from 'node:test';
import { benchDepth, createWorkbench, dropZone } from '../app/physics/workbench.js';

test('a solid tool is blocked in its current depth plane, then passes in front of the same fixture', async () => {
  const world = await createWorkbench([
    { id: 'tool', x: 40, y: 60, w: 60, h: 60, colliderWidth: 30, colliderHeight: 30, depth: 30, freeDepth: true },
    { id: 'fixture', x: 240, y: 100, w: 30, h: 200, depth: 30, locked: true },
  ]);
  try {
    const place = () => { for (let i = 0; i < 120; i++) world.step(); };
    const { position } = world.bodies.get('tool');
    const tool = world.bodies.get('tool');
    assert.equal(position.z, 0);
    assert.ok(world.grab('tool'));
    world.move(350, 65);
    place();
    assert.ok(Math.abs(tool.position.x - 210) < 1);
    assert.ok(world.touching('tool', 'fixture'));
    assert.equal(world.touching('tool', 'fixture', true), false);
    world.move(145, 65, 52);
    place();
    world.move(350, 65);
    place();
    assert.ok(Math.abs(tool.position.x - 350) < .01);
    assert.ok(Math.abs(tool.position.z - 52) < .01);
    assert.equal(world.touching('tool', 'fixture'), false);
    const dock = { id: 'dock', x: 350, y: 65, w: 40, h: 40, depth: 12 };
    assert.equal(dropZone([dock], tool.position), null);
    assert.equal(dropZone([{ ...dock, depth: undefined }], tool.position), 'dock');
    world.move(350, 65, 1e5);
    place();
    assert.ok(Math.abs(tool.position.z - (benchDepth - 30) / 2) < .1);
    world.move(350, 65, 0);
    place();
    const result = world.release();
    assert.equal(dropZone([dock], result), 'dock');
    assert.equal(result.startZ, 0);
  } finally { world.dispose(); }
});

test('gravity settles a depth-locked tool on the solid support below it', async () => {
  const world = await createWorkbench([
    { id: 'tool', x: 80, y: 45, w: 28, h: 30 },
    { id: 'platform', x: 80, y: 155, w: 55, h: 20, locked: true },
  ], 1);
  try {
    const tool = world.bodies.get('tool');
    assert.equal(world.touching('tool', 'platform'), false);
    for (let i = 0; i < 12; i++) world.step();
    assert.ok(tool.position.y > 45 && tool.position.y < 130);
    for (let i = 0; i < 180; i++) world.step();
    assert.ok(Math.abs(tool.position.y - 130) < .5);
    assert.equal(world.touching('tool', 'platform', true), true);
    assert.equal(world.touching('platform', 'tool', true), false);
    assert.equal(tool.position.z, 0);
    assert.ok(world.seat('tool', 80, 45));
    assert.equal(world.touching('tool', 'platform'), false);
    assert.ok(world.seat('tool', 80, 130));
    assert.equal(world.touching('tool', 'platform', true), true);
    world.grab('tool');
    world.move(80, 45, 52);
    for (let i = 0; i < 100; i++) world.step();
    assert.equal(world.touching('tool', 'platform'), false);
    assert.equal(world.release().z, 0);
  } finally { world.dispose(); }
});
