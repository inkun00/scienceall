import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {PerspectiveCamera} from 'three';
import { bindSafePointerController, touchLiftGesture, createDwellTracker, createPhysicsBenchWorld, STEP } from '../app/labs/labPhysicsBench3d.js';

test('a second touch ends long-press lift until that pickup ends, in either order',()=>{
  const previous=Object.getOwnPropertyDescriptor(globalThis,'window');
  const target=new EventTarget(),captures=new Set(),camera=new PerspectiveCamera();
  const canvas=Object.assign(target,{
    dataset:{},style:{},getBoundingClientRect:()=>({left:0,top:0,width:300,height:240}),
    setPointerCapture:id=>captures.add(id),releasePointerCapture:id=>captures.delete(id),
    hasPointerCapture:id=>captures.has(id),
  });
  let grip,adjustments=0,unbind;
  const moments=[];
  const touch=(kind,id,t,x=60)=>{
    const event=Object.assign(new Event('pointer'+kind,{cancelable:true}),{
      pointerType:'touch',pointerId:id,button:0,clientX:x,clientY:32,
    });
    Object.defineProperty(event,'timeStamp',{value:t});
    canvas.dispatchEvent(event);
  };
  try{
    Object.defineProperty(globalThis,'window',{value:new EventTarget(),configurable:true});
    unbind=bindSafePointerController(canvas,{camera},[],{
      pickMiss:()=>({part:'tool'}),
      onItemDown(hit,ray,e){grip={down:e.timeStamp};},
      onItemAdjust(){adjustments++;},
      onItemMove(ray,e,dx,dy,paired){
        grip.vertical=touchLiftGesture(grip,e,paired);
        moments.push(grip.vertical);grip.moved=true;
      },
    });
    touch('down',1,0);
    touch('down',2,60);touch('move',2,96);
    touch('move',1,1300,70);touch('up',2,1350);touch('move',1,1450,76);touch('up',1,1500);
    touch('down',1,2000);touch('move',1,3111);touch('move',1,3140);
    touch('down',2,3300);touch('move',1,3440);touch('up',2,3550);
    touch('move',1,4500);touch('up',1,4600);
    touch('down',1,5000);touch('move',1,6000);touch('up',1,6200);
    assert.deepEqual(moments,[false,false,true,true,false,false,true]);
    assert.equal(adjustments,1);assert.equal(captures.size,0);
    assert.equal(touchLiftGesture({down:0},{pointerType:'mouse',timeStamp:6000},false),false);
    assert.equal(touchLiftGesture({down:0},{pointerType:'touch',timeStamp:949},false,950),false);
    assert.equal(touchLiftGesture({down:0},{pointerType:'touch',timeStamp:950},false,950),true);
  }finally{
    unbind?.();
    if(previous)Object.defineProperty(globalThis,'window',previous);
    else delete globalThis.window;
  }
});

async function benchFor(t, options) {
  const bench = await createPhysicsBenchWorld(options);
  t.after(() => bench.dispose());
  return bench;
}

function ball(bench, x, y, z, radius = 0.04) {
  return bench.addDynamicBody({ x, y, z, shape: RAPIER.ColliderDesc.ball(radius), restitution: 0 });
}

function advance(bench, steps) {
  for (let i = 0; i < steps; i++) bench.stepFixed(STEP);
}

test('CCD keeps a dragged bead on the near side of a 4 mm glass wall at every step', async t => {
  const bench = await benchFor(t);
  const wall = bench.addStaticBox(0, 0.5, 0, 0.002, 0.5, 0.5);
  const bead = ball(bench, -0.8, 0.45, 0, 0.015);
  bench.pullBodyToward(bead.body, { x: 2, y: 0.45, z: 0 });
  let touched = false;
  for (let i = 0; i < 180; i++) {
    bench.stepFixed(STEP);
    assert.ok(bead.body.translation().x < 0, 'crossed the glass');
    touched ||= bench.hasContact(bead.collider, wall);
  }
  assert.ok(touched, 'the bead must actually reach the wall');
});

test('1.5 seconds of free fall advances 90 steps at both 30 and 144 FPS', async t => {
  async function fall(fps) {
    const bench = await benchFor(t);
    const bead = ball(bench, 0, 20, 0);
    let steps = 0;
    for (let frame = 0; frame < 1.5 * fps; frame++) {
      bench.stepFixed(1 / fps, dt => {
        assert.equal(dt, STEP);
        steps++;
      });
    }
    assert.equal(steps, 90);
    const y = bead.body.translation().y;
    assert.ok(y > 1 && y < 19);
    return y;
  }
  const at30 = await fall(30);
  const at144 = await fall(144);
  assert.ok(Math.abs(at30 - at144) <= 1e-4);
});

test('scale requires solver contact, low speed and 15 consecutive supported steps', async t => {
  const bench = await benchFor(t);
  const pan = bench.addStaticBox(0, 0.1, 0, 0.6, 0.1, 0.4);
  const weight = ball(bench, 0, 0.65, 0);
  const supported = () => bench.isSupportedOn(weight, pan);
  const dwell = createDwellTracker(0.25);
  assert.equal(supported(), false);
  let consecutive = 0;
  for (let i = 0; i < 180; i++) {
    bench.stepFixed(STEP);
    const resting = supported();
    consecutive = resting ? consecutive + 1 : 0;
    assert.equal(dwell.update(resting, STEP).settled, consecutive >= 15);
  }
  assert.ok(consecutive >= 15);
  weight.body.setLinvel({ x: 0.5, y: 0, z: 0 }, true);
  assert.ok(bench.hasContact(weight.collider, pan));
  assert.equal(supported(), false);
  assert.deepEqual(dwell.update(supported(), STEP), { elapsed: 0, settled: false });
});

test('releasing at an arbitrary bench position restores gravity and preserves placement', async t => {
  const bench = await benchFor(t);
  const cube = bench.addDynamicBody({ x: 0, y: 0.3, z: 0,
    shape: RAPIER.ColliderDesc.cuboid(0.05, 0.05, 0.05), lockRotations: true });
  const target = { x: 0.92, y: 0.67, z: -0.38 };
  bench.pullBodyToward(cube.body, target);
  advance(bench, 90);
  const held = cube.body.translation();
  assert.ok(Math.abs(held.y - target.y) < 0.005);
  bench.pullBodyToward(cube.body, null);
  assert.equal(cube.body.gravityScale(), 1);
  assert.deepEqual(cube.body.translation(), held);
  advance(bench, 180);
  const resting = cube.body.translation();
  assert.ok(bench.isSupportedOn(cube, bench.floor));
  assert.ok(Math.abs(resting.y - 0.05) < 0.01);
  assert.ok(Math.abs(resting.x - target.x) < 0.01 && Math.abs(resting.z - target.z) < 0.01);

  bench.pullBodyToward(cube.body, { x: 2, y: resting.y, z: resting.z });
  advance(bench, 90);
  assert.ok(cube.body.translation().x < 1.52);
  assert.ok(bench.rails.some(rail => bench.hasContact(cube.collider, rail)));
});

test('an open beaker catches a falling marble and blocks entry through its side', async t => {
  const bench = await benchFor(t);
  const vessel = bench.addHollowVessel(0, 0.12, 0, 0.35, 0.5, 0.025);
  const inside = ball(bench, 0.09, 1, -0.05);
  advance(bench, 180);
  assert.ok(bench.isSupportedOn(inside, vessel.floor));
  assert.ok(Math.abs(inside.body.translation().y - (0.12 + 0.025 + 0.04)) < 0.01);
  assert.equal(bench.hasContact(inside.collider, bench.floor), false);

  const outside = ball(bench, 0, 0.35, 0.7);
  bench.pullBodyToward(outside.body, { x: 0, y: 0.35, z: 0 });
  let touchedGlass = false;
  for (let i = 0; i < 120; i++) {
    bench.stepFixed(STEP);
    assert.ok(outside.body.translation().z >= 0.35);
    touchedGlass ||= vessel.walls.some(wall => bench.hasContact(outside.collider, wall));
  }
  assert.ok(touchedGlass);
});
