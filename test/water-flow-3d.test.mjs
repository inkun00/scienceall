import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { waterJet, fallingBead } from '../app/labs/waterFlow3d.js';
import { createMixturesApparatus } from '../app/labs/g5Mixtures3dRuntime.js';
import { STEP } from '../app/labs/labPhysicsBench3d.js';
import { compute3DPourTrajectory } from '../app/physics/matterUnit3d.js';
import { G } from '../app/physics/biology-motion.js';

const close=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-6,actual+' != '+expected);

test('the same jet follows the tool and rising water without rebuilding geometry',()=>{
  const group=new THREE.Group(), draw=waterJet(group,'Test');
  const [jet,ring]=group.children, geometry=jet.geometry;
  assert.ok(!jet.visible && !ring.visible);
  const source=new THREE.Vector3(.12,.8,.5);
  draw(source,.11,.1);
  const x=geometry.attributes.position.getX(2);
  draw(source,.11,.14);
  assert.notEqual(geometry.attributes.position.getX(2),x);
  source.x=-.42;
  draw(source,.34,.21);
  assert.equal(jet.geometry,geometry);
  assert.equal(jet.position.x,source.x);
  close(jet.position.y+jet.scale.y/2,source.y);
  close(jet.position.y-jet.scale.y/2,.34);
  close(ring.position.y,.341);
  draw(source,.82,.3);
  assert.ok(!jet.visible && !ring.visible);
  draw(source,.1,.33);
  draw(null);
  assert.ok(!jet.visible && !ring.visible);
});

test('rain accelerates and flattens onto each receiver without crossing the surface',()=>{
  const drop=new THREE.Object3D();
  for (const y of [.081,.30,.48,.51]){
    const heights=[0,.2,.4,.6,.84,.96].map(t=>{
      fallingBead(drop,.9,y,t,.012);
      return drop.position.y-drop.scale.y;
    });
    assert.ok(heights[1]-heights[2]>heights[0]-heights[1]);
    assert.ok(heights.every(v=>v>=y-1e-6));
    close(heights.at(-1),y);
    close(heights.at(-2),y);
  }
});

test('the pouring arc hits the tray at its ballistic flight time',()=>{
  const path=compute3DPourTrajectory({cupId:'wide',cupPos:{x:0,y:.68,z:0},
    targetPos:{x:1.1,z:0},angleDeg:64,targetRadius:.13,targetRimY:.6,targetWaterY:.38});
  const t=(path.impactX-path.lipX)/.22;
  close(path.lipY-.06*t-.5*G*t*t,path.impactY);
  close(path.points.at(-1).y,path.impactY);
});

test('mud can pour and drain simultaneously and reset clears both paths',async t=>{
  const lab=await createMixturesApparatus('clean-water');
  t.after(()=>lab.dispose());
  const advance=n=>{for(let i=0;i<n;i++)lab.step(STEP);};
  advance(60);
  lab.grab('Mud');
  lab.move({x:1.07,y:1.12,z:.40});
  advance(120);
  lab.move({x:-.28,y:1.12,z:-.2});
  advance(120);
  lab.setTilt('Mud',1.25);
  for(let i=0;i<110 && !lab.state.filtrate;i++)lab.step(STEP);
  const {streams,filtrate,mud,columnWater}=lab.state;
  assert.deepEqual(streams.map(s=>s.receiver),['Column','Beaker']);
  assert.ok(filtrate>0 && mud>0);
  close(filtrate+mud+columnWater,100);
  lab.reset();
  assert.equal(lab.state.streams.length,0);
  assert.equal(lab.state.filtrate,0);
});

for(const [receiver,z] of [['Paper',-.2],['bench',.42]]){
  test('dry salt and sand fall onto '+receiver+' without making a jet or puddle',async t=>{
    const lab=await createMixturesApparatus('salt-sand');
    t.after(()=>lab.dispose());
    const advance=n=>{for(let i=0;i<n;i++)lab.step(STEP);};
    advance(60);
    lab.grab('Sample');
    lab.move({x:-.76,y:1.12,z:-.2});
    advance(120);
    lab.move({x:-.28,y:1.12,z});
    advance(120);
    lab.setTilt('Sample',1.25);
    let seen=false;
    for(let i=0;i<160;i++){
      const state=lab.step(STEP);
      seen ||=state.grainFlows.some(flow=>flow.receiver===receiver);
      assert.equal(state.streams.length,0);
      assert.equal(state.puddle,null);
    }
    assert.ok(seen);
    assert.equal(Boolean(lab.state.sediment),receiver==='bench');
    close(lab.state.mass[receiver].saltSolid,8);
    close(lab.state.mass[receiver].sand,12);
    close(lab.state.mass.Bottle.water,50);
    lab.reset();
    assert.equal(lab.state.grainFlows.length,0);
    assert.equal(lab.state.sediment,null);
  });
}
