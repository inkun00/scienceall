import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { DoubleSide, Raycaster, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createLightApparatus } from '../app/labs/g5Light3dRuntime.js';

async function setup(t,q) {
  const bytes=await readFile(new URL('../public/models/g5-light-'+q+'.glb',import.meta.url));
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer,'');
  scene.traverse(mesh=>{if (mesh.isMesh) mesh.material.side=DoubleSide;});
  const lab=await createLightApparatus(q);
  t.after(()=>lab.dispose());
  // Independent triangle intersections with the shipped meshes, not Rapier.
  function hit(id,ray) {
    const mesh=scene.getObjectByName(id),body=lab.items[id]?.body;
    if (body) {
      mesh.position.copy(body.translation());
      mesh.quaternion.copy(body.rotation());
    }
    mesh.updateWorldMatrix(true,true);
    const caster=new Raycaster(ray.from,ray.to.clone().sub(ray.from).normalize(),.0001);
    return caster.intersectObject(mesh)[0];
  }
  return {lab,hit};
}
function closePoint(a,b) {
  assert.ok(a.distanceTo(b)<.0002,JSON.stringify({a,b}));
}
const pose=(x,z,yaw=0,y=.30)=>({x,y,z,yaw});

test('the visible route starts at the nozzle, touches the GLB facet and leaves it toward the eye',async t=>{
  const {lab,hit}=await setup(t,'visibility');
  const poses={Lamp:pose(-1,.02)};
  lab.reset({poses});
  const seen=lab.trace();
  const [incoming,outgoing]=seen.rays;
  closePoint(incoming.from,new Vector3(-1+.1505,.30,.02));
  closePoint(incoming.to,hit('Sample',incoming).point);
  closePoint(incoming.to,outgoing.from);
  closePoint(outgoing.to,seen.eye);
  assert.equal(hit('Sample',outgoing),undefined);
  assert.equal(seen.observation.index,0);

  poses.Block=pose(.48,.42);
  lab.reset({poses});
  const blocked=lab.trace();
  closePoint(blocked.rays.at(-1).to,hit('Block',outgoing).point);
  assert.equal(blocked.sampleIntensity,seen.sampleIntensity);
  assert.equal(blocked.eyeIntensity,0);
  assert.equal(blocked.observation.index,1);
  lab.toggleBlocker();
  const partial=lab.trace();
  closePoint(partial.rays.at(-1).to,seen.eye);
  assert.equal(partial.sampleIntensity,seen.sampleIntensity);
  assert.equal(partial.eyeIntensity,seen.eyeIntensity*.38);
  assert.equal(partial.observation,null);

  // The stone itself is between its illuminated far side and the observer.
  poses.Lamp=pose(-1,-.09);
  lab.reset({poses});
  const back=lab.trace();
  assert.ok(back.sampleIntensity>0);
  assert.ok(hit('Sample',{from:back.rays[0].to,to:seen.eye}));
  assert.equal(back.eyeIntensity,0);
  assert.equal(back.observation,null);
  poses.Block=pose(-.10,-.09);
  lab.reset({poses});
  assert.equal(lab.trace().observation,null);
});

test('reflection stops at the first physical receiver and scores only its wide face',async t=>{
  const {lab,hit}=await setup(t,'reflection');
  const trace=(Laser,Target)=>{
    lab.reset({poses:{Laser,Target}});
    return lab.trace();
  };
  const normal=trace(pose(0,.34,Math.PI/2),pose(0,.6));
  assert.equal(normal.observation,null);
  assert.equal(normal.spots[0].id,'Laser');
  closePoint(normal.rays[1].to,hit('Laser',normal.rays[1]).point);
  const source=pose(-.4,.4,Math.PI/4);
  const valid=trace(source,pose(.50,.50));
  closePoint(valid.rays[0].to,hit('Mirror',valid.rays[0]).point);
  closePoint(valid.rays[1].to,hit('Target',valid.rays[1]).point);
  closePoint(valid.rays[1].to,new Vector3(.4865,.30,.4865));
  assert.ok(Math.abs(valid.incidence-45)<.001 && Math.abs(valid.reflection-45)<.001);
  assert.equal(valid.observation.index,0);
  lab.toggleSurface();
  assert.equal(lab.trace().observation,null);
  assert.equal(lab.trace().reflection,undefined);
  const edge=trace(source,pose(.585,.50));
  assert.equal(edge.spots[0].id,'Target');
  closePoint(edge.rays[1].to,hit('Target',edge.rays[1]).point);
  assert.equal(edge.observation,null);
  const direct=trace(source,pose(-.14,.14));
  assert.equal(direct.rays.length,1);
  assert.equal(direct.spots[0].id,'Target');
  assert.equal(direct.observation,null);
  const back=trace(pose(0,-.4,-Math.PI/2),pose(0,.6));
  closePoint(back.rays[0].to,hit('Detail37',back.rays[0]).point);
  assert.equal(back.observation,null);
});
