import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { matterReady, matterGoals } from '../app/physics/matterEvidence.js';
import {
  scoreExtent, panLoad, MATTER_SPECIMENS, evaluateSpecimenMaterial, advanceCupExperiment, createAirCup, cupLocalPoint,
  passedCupLip, tipDeflection, cantileverFraction, evaluateDesignBox
} from '../app/physics/matterUnit3d.js';
import { flexSample, showAbrasion } from '../app/labs/matterModelDetails.js';
import { bindPointerController } from '../app/labs/matterUnit3dRuntime.js';

test('one ready flag cannot replace material records and false is valid evidence',()=>{
  for(const id of ['materials','properties','air','solid-liquid','design'])assert.equal(matterReady(id,{ready:true}),false);
  const state={evidence:{},classified:{}};
  for (const m of MATTER_SPECIMENS) {
    const {massG,magnetic}=evaluateSpecimenMaterial(m.index);
    state.evidence[m.id]={mass:massG,magnet:magnetic};
    state.classified[m.id]=m.id;
  }
  assert.equal(matterReady('materials',state),true);
  delete state.evidence.Wood.magnet;
  assert.equal(matterGoals('materials',state).filter(([,v])=>v).length,3);
  state.evidence.Wood.magnet=true;
  assert.equal(matterReady('materials',state),false);
});

test('two real coupons and all four observations are needed in any order',()=>{
  const tested={Wood:{bend:'0 mm',light:'0%',scratch:'긁힘',water:'뜸'}};
  assert.equal(matterReady('properties',{tested}),false);
  tested.Glass={water:'뜸'};
  assert.equal(matterReady('properties',{tested}),false);
  tested.Glass={light:'90%'};
  assert.equal(matterReady('properties',{tested}),true);
  delete tested.Wood.water;
  assert.equal(matterReady('properties',{tested}),false);
});

test('a traced load bends a cantilever continuously without lifting the clamp',()=>{
  assert.equal(cantileverFraction(-.12,.14),0);
  assert.ok(Math.abs(cantileverFraction(.14,.14)-1)<1e-8);
  assert.ok(Math.abs(cantileverFraction(.01,.14)-.3125)<1e-8);
  const node=new THREE.Group(),mesh=new THREE.Mesh(new THREE.BoxGeometry(.36,.036,.11,48,1,2));
  mesh.name='PropStripMesh_Rubber';node.add(mesh);
  const p=mesh.geometry.attributes.position,original=p.array.slice();
  const travel=tipDeflection(9.3,.14)*.0026;
  flexSample(node,travel,.14);
  for(let i=0;i<p.count;i++){
    if(p.getX(i)<-.12)assert.equal(p.getY(i),original[i*3+1]);
    if(p.getX(i)>.14)assert.ok(p.getY(i)<=original[i*3+1]-travel);
  }
  flexSample(node,0,.14);
  assert.deepEqual(p.array,original);
});

test('tilted mouth accepts insertion from below but not through the side',()=>{
  const a=Math.PI/6;
  const p=cupLocalPoint(-.2*Math.sin(a),-.2*Math.cos(a),30);
  assert.ok(Math.abs(p.x)<1e-8);
  assert.ok(passedCupLip(p,{x:0,y:0},false));
  assert.ok(!passedCupLip({x:.23,y:.01},{x:0,y:0},false));
  assert.ok(!passedCupLip({x:.2,y:-.18},{x:.02,y:.01},false));
});

test('an empty cup can submerge, compress and vent without recording a paper test',()=>{
  let s=createAirCup();
  const step=(y,angle,installed)=>{s=advanceCupExperiment(s,{x:50,y,angle},.05,installed);};
  step(72,0,false);
  assert.ok(s.airFraction<1);
  for(let j=0;j<12;j++)step(72,48,false);
  assert.ok(s.airFraction<.85);
  assert.equal(s.wet,false);
  step(20,48,false);
  assert.deepEqual(s.seen,[]);
  step(72,0,true);
  step(20,0,true);
  assert.deepEqual(s.seen,['upright']);
});

test('evidence requires a lossless pour and a separate solid observation',()=>{
  const v={volumes:[0,150,0],observedCubeInCup:true};
  assert.ok(matterReady('solid-liquid',v));
  for (const volumes of [[0,150,.1],[0,149,1],[10,140,0],[0,160,0]])assert.ok(!matterReady('solid-liquid',{...v,volumes}));
  assert.equal(matterReady('solid-liquid',{volumes:v.volumes}),false);
});

test('the measured incline only counts with a stationary, correctly fitted box',()=>{
  const valid={rampDeg:31,displacementCm:0,testedSlide:true,windowId:'Plastic',footId:'Rubber'};
  assert.ok(matterReady('design',valid));
  assert.equal(evaluateDesignBox(valid).criticalDeg,40.7);
  for(const change of [{rampDeg:29},{displacementCm:6},{testedSlide:false},{footId:'Wood'},{windowId:null}]){
    assert.ok(!matterReady('design',{...valid,...change}));
  }
});

test('Escape restores one checkpoint and cannot drop or record a second time',()=>{
  const c=Object.assign(new EventTarget(),{style:{},getBoundingClientRect:()=>({left:0,top:0,width:100,height:100})});
  const camera=new THREE.PerspectiveCamera(45,1,.1,10);
  camera.position.z=4;camera.updateMatrixWorld();
  const t=new THREE.Mesh(new THREE.BoxGeometry(1,1,1));t.userData.part='sample';
  let value=4;
  const stop=bindPointerController(c,{camera},[t],{
    checkpoint(){ const p=value;return ()=>{value=p;}; },
    onItemDown(){value++;},onItemUp(){value+=50;},
  });
  const event=type=>c.dispatchEvent(Object.assign(new Event(type),{pointerId:1,button:0,clientX:50,clientY:50}));
  event('pointerdown');assert.equal(value,5);
  c.dispatchEvent(Object.assign(new Event('keydown'),{key:'Escape'}));
  event('pointerup');assert.equal(value,4);
  event('pointerdown');event('pointercancel');assert.equal(value,4);
  event('pointerdown');event('pointerup');assert.equal(value,55);stop();
});

test('only a lone sample earns a measurement, even with stacked or linked loads',()=>{
  const graph=(key,support)=>({Wood:'pan',Glass:'Wood',Iron:'Glass',magnet:'Iron',hammer:'pan'}[key]===support);
  const load=(...keys)=>panLoad(keys,graph);
  assert.deepEqual(load('Glass','Wood'),{grams:46.8,specimen:null,supported:['Wood','Glass']});
  assert.equal(load('magnet','Iron','Glass','Wood','hammer').grams,304.9);
  assert.equal(load('Wood','Iron','magnet').specimen,'Wood');
  assert.equal(load('hammer').specimen,null);
  assert.equal(load('Glass','magnet').grams,0);
  assert.equal(panLoad(['Iron','magnet'],(top,bottom)=>bottom===(top==='Iron'?'pan':'Iron')).grams,158.1);
});

test('deflections under the display resolution remain real measurements',()=>{
  const bend=value=>matterGoals('properties',{tested:{Wood:{bend:value}}})[1][1];
  assert.equal(bend('0.01 mm 미만'),true);
  assert.equal(bend('미측정'),false);
  assert.equal(bend('9.3 mm'),false);
  assert.equal(matterGoals('properties',{tested:{Rubber:{bend:'0.01 mm 미만'}}})[1][1],false);
});

test('a local scratch moves with its sample, flexes and restores from its measured endpoints',()=>{
  const node=new THREE.Group(),mesh=new THREE.Mesh(new THREE.BoxGeometry(.36,.036,.11,48,1,2));
  mesh.name='PropStripMesh_Rubber';node.add(mesh);
  const data=scoreExtent(scoreExtent(null,.118,-.018),-.055,-.016);
  assert.deepEqual(data,{left:-.055,right:.118,z0:-.016,z1:-.018});
  const show=distance=>{flexSample(node,distance,.14);showAbrasion(node,'Rubber',structuredClone(data));};
  show(0);
  const mark=node.getObjectByName('Abrasion_Rubber');
  assert.ok(mark.visible);
  assert.equal(node.getObjectByName('Abrasion_Wood'),undefined);
  const points=mark.geometry.attributes.position;
  const original=points.array.slice(),tip=points.count-3;
  const y=points.getY(tip);
  node.position.set(.88,.3,-.14);
  show(.023);
  assert.ok(points.getY(tip)<y-.01);
  assert.equal(mark.parent,node);
  show(0);
  assert.deepEqual(points.array,original);
  showAbrasion(node,'Rubber',null);
  assert.equal(mark.visible,false);
});
