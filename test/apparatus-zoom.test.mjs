
import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3, OrthographicCamera, PerspectiveCamera, Raycaster, Vector2, Vector3 } from 'three';
import { getApparatusZoom, registerApparatusZoom, attachProjectionZoom } from '../app/labs/apparatusZoom.js';
import { createLabCameraRig } from '../app/labs/labCamera3d.js';
import { frameApparatus } from '../app/labs/frameApparatus.js';

const canvasSize=()=>({clientWidth:375,clientHeight:600});
const envelope=()=>new Box3(new Vector3(-2,-1,-.5),new Vector3(2,1,.5));
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' != '+b);
test('3D apparatus zoom moves the view without resetting the pan or orbit, and survives resize',()=>{
  const canvas=canvasSize(), model=envelope();
  const rig=createLabCameraRig(canvas,model);
  const ctr=getApparatusZoom(canvas);
  near(ctr.getRatio(),1);
  rig.orbitBy(31,-24);
  rig.panBy(35,-42);
  const pose={azimuth:rig.state.azimuth,polar:rig.state.polar,pan:rig.state.panOffset.clone()};
  const target=model.getCenter(new Vector3()).add(pose.pan);
  const probe=target.clone().add(new Vector3(.3,0,0));
  const sep=()=>probe.clone().project(rig.camera).distanceTo(target.clone().project(rig.camera));
  const fitted=sep();
  near(ctr.change(1),1.25);
  assert.ok(sep()>fitted);
  near(ctr.change(1),1.5625);
  [canvas.clientWidth,canvas.clientHeight]=[600,375];
  rig.resize();
  near(ctr.getRatio(),1.5625);
  near(ctr.change(0),1);
  assert.deepEqual(rig.state.panOffset,pose.pan);
  near(rig.state.azimuth,pose.azimuth);
  near(rig.state.polar,pose.polar);
  for(let i=0;i<30;i++)ctr.change(1);
  near(ctr.getRatio(),1/.35);
  for(let i=0;i<30;i++)ctr.change(-1);
  near(ctr.getRatio(),1/1.65);
  rig.dispose();
  assert.equal(getApparatusZoom(canvas),undefined);
});
test('dedicated projection zoom keeps projected points and picking rays aligned after portrait/landscape changes',()=>{
  const model=envelope(),canvas=canvasSize();
  const direction=new Vector3(.20,.34,1);
  const point=new Vector3(.62,.4,.08);
  for(const camera of [new OrthographicCamera(-1,1,1,-1,.05,80),new PerspectiveCamera(35,1,.05,80)]){
    frameApparatus(camera,model,direction,375/600);
    const pose=camera.position.clone(), initial=point.clone().project(camera);
    let renders=0;
    const detach=attachProjectionZoom(canvas,camera,()=>renders++);
    const zoom=getApparatusZoom(canvas);
    near(zoom.change(1),1.25);
    near(renders,1);
    near(camera.position.distanceTo(pose),0);
    assert.ok(Math.abs(point.clone().project(camera).x)>Math.abs(initial.x));
    for(const aspect of [375/600,600/375]){
      frameApparatus(camera,model,direction,aspect);
      near(zoom.getRatio(),1.25);
      const p=point.clone().project(camera);
      const ray=new Raycaster();
      ray.setFromCamera(new Vector2(p.x,p.y),camera);
      near(ray.ray.distanceToPoint(point),0);
    }
    near(zoom.change(0),1);
    assert.equal(renders,2);
    detach();
    assert.equal(getApparatusZoom(canvas),undefined);
  }
});
test('cleanup from a replaced canvas binding does not remove the active camera',()=>{
  const canvas=canvasSize(), first={change:()=>1}, second={change:()=>2};
  const a=registerApparatusZoom(canvas,first);
  const b=registerApparatusZoom(canvas,second);
  a();
  assert.equal(getApparatusZoom(canvas),second);
  b();
  assert.equal(getApparatusZoom(canvas),undefined);
});
