import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import { initializePhysics } from '../app/physics/piston3d.js';
import { modeShape, partials, struckSurface, fitsSlot, impactStrength, initialRecord, lengths, noiseReading, observe, reception,
  rulerNote, rulerPlacement, rulerX, slot } from '../app/physics/soundUnit3d.js';

test('the same graduated ruler slides at the edge and needs a tightened clamp',()=>{
  const first=initialRecord('pitch');
  assert.equal(rulerNote('pitch',first,.4),null);
  for(const cm of lengths) {
    const p={x:rulerX(cm),z:.08};
    assert.equal(rulerPlacement('pitch',p),cm);
    assert.equal(rulerPlacement('pitch',p,Math.PI/2),null);
    assert.equal(rulerPlacement('pitch',{...p,z:.6}),null);
    assert.equal(rulerPlacement('volume',p),cm===12 ? 12 : null);
    const state={...first,length:cm,mount:'loose'};
    assert.equal(rulerNote('pitch',state,.4),null);
    state.mount='locked';
    assert.equal(rulerNote('pitch',state,.4).key,String(cm));
    assert.equal(rulerNote('pitch',state,.4).force,rulerNote('pitch',state,.9).force);
  }
});
test('fixed length volume comparisons require two distinct displacements',()=>{
  let state=initialRecord('volume',{mount:'locked',length:8});
  assert.equal(state.length,12);
  assert.equal(rulerNote('volume',state,0),null);
  for(const force of [.26,.34,.83]) {
    const note=rulerNote('volume',state,force);
    assert.equal(note.hz,220);
    state=observe('volume',state,note.key);
    assert.equal(state.ready,force>.58);
  }
  assert.deepEqual(initialRecord('volume',state),state);
});
test('a higher mallet gets a larger impact speed from gravity',()=>{
  assert.equal(impactStrength(.50,.55),0);
  assert.ok(impactStrength(1,.54)>impactStrength(.65,.54));
  assert.equal(impactStrength(2,.54),1);
});
test('only matching lanes receive a signal, speed and path length set the transit time',()=>{
  assert.equal(reception('Air',0,.08),null);
  assert.equal(reception('Water',0,.55),null);
  const wood=reception('Wood',-.9,.08),water=reception('Water',0,.08),air=reception('Air',.9,.08);
  assert.ok(wood.seconds<water.seconds && water.seconds<air.seconds);
  assert.ok(air.seconds<reception('Air',.9,.2).seconds);
  assert.ok(air.seconds<reception('Air',1.04,.08).seconds);
  assert.equal(air.animationSeconds,air.seconds*1200);
});
test('a turned panel misses the groove and the speaker level is independent of panel loss',()=>{
  assert.equal(fitsSlot(slot,Math.PI/2),false);
  assert.equal(fitsSlot(slot,Math.PI),true);
  assert.equal(noiseReading('Mat',60).db,50);
  assert.equal(noiseReading('Empty',60).db,60);
  const state=observe('noise',initialRecord('noise',{sourceDb:60}),'Foam');
  assert.deepEqual(initialRecord('noise',state),state);
  assert.equal(initialRecord('noise',{sourceDb:1000}).sourceDb,72);
});

test('the cursor alone cannot put a far tip into the clamp',()=>{
  for(const q of ['volume','pitch']) {
    assert.equal(rulerPlacement(q,{x:-.48-11.5/12,z:.08}),null);
    assert.equal(rulerPlacement(q,{x:-.35-.5/12,z:.08}),12);
  }
});
test('only the contacted bar rings, and a near miss transfers no impulse',async()=>{
  await initializePhysics();
  for(const [x,expected] of [[-.22,0],[0,1],[.22,2],[.445,null]]) {
    const world=new RAPIER.World({x:0,y:-9.81,z:0});
    try {
      world.timestep=1/120;
      const bars=new Map();
      for(let i=0;i<3;i++) {
        const c=world.createCollider(RAPIER.ColliderDesc.cuboid(.08,.025,(.35+i*.13)/2).setTranslation((i-1)*.22,.25,-.16));
        bars.set(c.handle,i);
      }
      const body=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(x,.88,-.16).lockRotations().setCcdEnabled(true));
      const head=world.createCollider(RAPIER.ColliderDesc.ball(.085),body);
      let hit=null;
      for(let step=0;step<72 && hit===null;step++) {
        world.step();
        hit=struckSurface(world,head,bars);
      }
      assert.equal(hit,expected);
    } finally {world.free();}
  }
});

test('intermediate lengths sound and restore without counting as the three comparison lengths',()=>{
  const x=rulerX(10.7);
  assert.equal(rulerPlacement('pitch',{x,z:.08}),10.7);
  for(const tilt of [-.2,.2]) assert.equal(rulerPlacement('pitch',{x,z:.08},0,tilt),null);
  const state=initialRecord('pitch',{mount:'locked',length:10.7});
  const note=rulerNote('pitch',state,.7);
  assert.ok(note.hz>220 && note.hz<495);
  const heard=observe('pitch',state,note.key);
  assert.deepEqual(heard.trials,[10.7]);
  assert.equal(heard.ready,false);
  assert.deepEqual(initialRecord('pitch',heard),heard);
});
test('the free end moves the most and each instrument has a distinct spectrum',()=>{
  assert.equal(modeShape(0),0);
  assert.equal(modeShape(1),1);
  assert.ok(modeShape(.25)<modeShape(.75));
  const ids=['Ruler','Skin','String1','Bar2'];
  assert.equal(new Set(ids.map(id=>partials(id)[1][0])).size,4);
});
test('the panel log keeps the source level for the observed material',()=>{
  const state=observe('noise',initialRecord('noise',{sourceDb:54}),'Curtain');
  assert.equal(state.heard.Curtain,54);
  assert.equal(Math.round(noiseReading('Curtain',state.heard.Curtain).db),49);
  assert.deepEqual(initialRecord('noise',state),state);
  let mixed={...state,sourceDb:72};
  for(const key of ['Empty','Foam','Mat']) mixed=observe('noise',mixed,key);
  assert.equal(mixed.ready,false);
  assert.equal(observe('noise',mixed,'Curtain').ready,true);
});
