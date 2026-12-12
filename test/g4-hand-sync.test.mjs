import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Object3D, Vector3 } from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { initializePhysics } from '../app/physics/piston3d.js';
import { trackHeldTool } from '../app/labs/g4Term1BUnit3dRuntime.js';

test('a held tool follows every reversal between physics ticks without moving the solver clock',async()=>{
  await initializePhysics();
  const world=new RAPIER.World({x:0,y:-9.81,z:0});
  try{
    world.timestep=1/120;
    const body=world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
    const mesh=new Object3D();
    const target=new Vector3();
    const close=(p,q)=>assert.ok(new Vector3().copy(p).distanceTo(q)<1e-6);
    for(const x of [-1.2,1.2,-.7]){
      target.set(x,.48,.38);
      trackHeldTool({mesh,body},target);
      close(mesh.position,target);
      close(body.nextTranslation(),target);
      close(body.translation(),new Vector3());
    }
    world.step();
    close(body.translation(),mesh.position);
    target.y=.89;
    trackHeldTool({mesh,body},target);
    close(mesh.position,target);
    assert.ok(body.translation().y<.49);
    world.step();
    close(body.translation(),mesh.position);
    world.step();
    close(body.linvel(),new Vector3());
  }finally{world.free();}
});
