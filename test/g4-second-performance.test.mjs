import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Object3D, Vector3 } from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { initializePhysics } from '../app/physics/piston3d.js';
import { createBenchLoop, moveGrip, showGrip } from '../app/labs/g4BenchLoop.js';
import { moveScaleGrip } from '../app/labs/airScaleInteraction.js';

test('idle tables sleep, wake for view changes, and never simulate the idle interval',()=>{
  let pending=null,view,steps=0,frames=0,running=false;
  const clock={
    requestAnimationFrame(fn){assert.equal(pending,null);pending=fn;return 0;},
    cancelAnimationFrame(){pending=null;}
  };
  function tick(now){const fn=pending;pending=null;fn(now);}
  const bench={cameraRig:{onViewChange(fn){view=fn;}},renderer:{render(){frames++;}}};
  const loop=createBenchLoop(bench,1/120,()=>steps++,()=>running,()=>{},clock);
  loop.invalidate();loop.invalidate();
  tick(0);assert.equal(frames,1);assert.equal(pending,null);
  view();tick(9000);assert.equal(frames,2);assert.equal(steps,0);
  running=true;
  loop.invalidate();tick(12000);tick(12017);
  assert.equal(steps,2);
  running=false;tick(12034);
  assert.equal(pending,null);
  view();loop.dispose();loop.invalidate();
  assert.equal(view,null);assert.equal(pending,null);
});

test('a grab reversal updates the visible tool and hand before the next physics step',()=>{
  let next,hand;
  const item={mesh:new Object3D(),rb:{setNextKinematicTranslation(p){next=p.clone();}}};
  for(const x of [-1.2,1.2,-.8]){
    const target=new Vector3(x,.52,.3);
    moveGrip(item,target);
    showGrip({showHand(p){hand=p;}},item);
    assert.ok(next.equals(target));
    assert.ok(item.mesh.position.equals(target));
    assert.equal(hand.x,target.x+.05);
    assert.equal(hand.y,target.y+.13);
    assert.equal(hand.z,target.z+.06);
  }
});

test('scale grips cross clear space immediately but stop before a narrow obstacle',async()=>{
  await initializePhysics();
  const world=new RAPIER.World({x:0,y:-9.81,z:0});
  try{
    const floor=world.createCollider(RAPIER.ColliderDesc.cuboid(4,.12,2).setTranslation(0,-.12,0));
    world.createCollider(RAPIER.ColliderDesc.cuboid(.04,.32,.8).setTranslation(0,.32,0));
    for(const radius of [.39,.08]){
      const body=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(-1.9,radius,0));
      world.createCollider(RAPIER.ColliderDesc.ball(radius),body);
      const move=(x,y)=>moveScaleGrip({world,floor},body,{x,y,z:0});
      move(1.9,radius);
      assert.ok(Math.abs(body.translation().x+radius+.04)<.01);
      move(-1.9,1.4);move(1.9,1.4);
      assert.ok(body.translation().x>1.89);
      move(-1.9,1.4);
      assert.ok(body.translation().x< -1.89);
      world.removeRigidBody(body);
    }
  }finally{world.free();}
});
