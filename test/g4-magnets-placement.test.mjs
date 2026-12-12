import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMagnetsApparatus } from '../app/labs/g4Magnets3dRuntime.js';

const steps=(app,n)=>{for(let i=0;i<n;i++) app.step();};
const pointOf=(app,id)=>app.items[id].body.translation();
const closeTo=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)<.005;

for(const [quest,id] of [['metal-sort','Paper'],['pole-inspection','Mark0'],
  ['compass-bench','Compass'],['magnetic-latch','Wood']]) {
  test(quest+' cancels the grip and resumes the last released placement',async()=>{
    let save;
    const app=await createMagnetsApparatus(quest,{onChange:v=>{save=structuredClone(v);}});
    try {
      steps(app,25);
      const p=pointOf(app,id);
      app.grab(id);
      app.move({...p,y:.56});steps(app,45);
      assert.ok(pointOf(app,id).y>.50);
      app.release(true);
      assert.ok(closeTo(pointOf(app,id),p));
      assert.equal(app.state.held,null);
      assert.equal(app.state.saved.ready,false);
      app.grab(id);
      app.move({...p,y:.55});steps(app,45);
      app.move({...p,y:.55,z:id==='Paper'?-.68:.15});steps(app,50);
      app.release();steps(app,155);
      const placed=pointOf(app,id);
      assert.ok(Math.abs(placed.z-p.z)>.15);
      const reopened=await createMagnetsApparatus(quest,{initialValue:save});
      try {
        assert.equal(reopened.state.held,null);
        assert.ok(closeTo(pointOf(reopened,id),placed));
        assert.deepEqual(reopened.state.saved.entries,app.state.saved.entries);
        reopened.reset();
        assert.ok(closeTo(pointOf(reopened,id),app.items[id].home));
      } finally { reopened.dispose(); }
    } finally { app.dispose(); }
  });
}

test('a cancelled removal restores the sticker joint on the magnet',async()=>{
  const app=await createMagnetsApparatus('pole-inspection');
  try {
    app.grab('Mark0');
    app.move({x:-1,y:.41,z:.36});steps(app,35);
    app.move({x:0,y:.41,z:0});steps(app,45);
    app.release();steps(app,60);
    assert.equal(app.physics.world.impulseJoints.len(),1);
    app.grab('Mark0');
    assert.equal(app.physics.world.impulseJoints.len(),0);
    app.release(true);
    assert.equal(app.physics.world.impulseJoints.len(),1);
    assert.deepEqual(app.state.saved.entries,{});
  } finally { app.dispose(); }
});

test('fan power is variable, invalid input is ignored and a cancelled adjustment rolls back',async()=>{
  const app=await createMagnetsApparatus('magnetic-latch');
  try {
    app.setWind(.35);steps(app,25);
    const low=app.items.Door.body.rotation().y;
    assert.ok(low<0);
    app.setWind(NaN);assert.equal(app.state.windLevel,.35);
    app.grab('FanSwitch');app.setWind(3);steps(app,25);
    assert.equal(app.state.windLevel,1);
    app.release(true);
    assert.equal(app.state.windLevel,.35);
    assert.equal(app.state.held,null);
    app.reset();assert.equal(app.state.windLevel,0);
    app.setWind(1);steps(app,25);
    assert.ok(app.items.Door.body.rotation().y<low*2);
    assert.deepEqual(app.state.saved.entries,{});
  } finally { app.dispose(); }
});
