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

for(const [quest,id] of [['metal-sort','Magnet'],['pole-inspection','Mark0'],
  ['compass-bench','BarA'],['magnetic-latch','Wood']]) {
  test(quest+' lifts vertically, limits the height and restores a cancelled lift',async()=>{
    const app=await createMagnetsApparatus(quest);
    try {
      const start=pointOf(app,id);
      app.grabAtGripHeight(id);
      const p=app.state.target;
      app.lift(.35);
      assert.equal(app.state.target.x,p.x);
      assert.equal(app.state.target.z,p.z);
      assert.equal(app.state.target.y,p.y+.35);
      steps(app,180);
      assert.ok(pointOf(app,id).y>start.y+.16);
      app.lift(NaN);assert.equal(app.state.target.y,p.y+.35);
      app.lift(9);assert.equal(app.state.target.y,.9);
      app.lift(-9);assert.equal(app.state.target.y,.1);
      app.release(true);
      assert.ok(closeTo(pointOf(app,id),start));
      assert.equal(app.state.target,null);
      app.lift(.1);assert.equal(app.state.target,null);
    }finally{app.dispose();}
  });
}
test('height changes do not lift the handle or fan control off the apparatus',async()=>{
  const app=await createMagnetsApparatus('magnetic-latch');
  try {
    for(const id of ['Handle','FanSwitch']){
      app.grab(id);const p=app.state.target;
      app.lift(.35);app.setHeight(.8);
      assert.deepEqual(app.state.target,p);
      app.release(true);
    }
  } finally {app.dispose();}
});

test('dropping a magnet clears grip instructions and preserves newer observations',async()=>{
  const hints=[];
  const app=await createMagnetsApparatus('metal-sort',{onHint:text=>hints.push(text)});
  try {
    app.grabAtGripHeight('Magnet');
    app.holdHint('높이를 유지하며 옮겨요.');
    app.release();
    assert.match(hints.at(-1),/놓았어요/);
    app.grabAtGripHeight('Magnet');
    app.hint('클립을 관찰했어요.');
    app.release();
    assert.equal(hints.at(-1),'클립을 관찰했어요.');
    app.grabAtGripHeight('Magnet');
    app.release(true);
    assert.match(hints.at(-1),/되돌렸어요/);
  } finally {app.dispose();}
});

for(const [quest,id] of [['metal-sort','Magnet'],['pole-inspection','Mark0'],
  ['compass-bench','BarA'],['magnetic-latch','Wood']]){
  test(quest+' follows a fast grip and immediate reversal without release drift',async()=>{
    const app=await createMagnetsApparatus(quest);
    try{
      steps(app,45);
      const start=app.grab(id);
      const raised={x:start.x,y:.62,z:start.z};
      app.move(raised);app.step();
      assert.ok(closeTo(pointOf(app,id),raised));
      const across={...raised,x:start.x+.94};
      app.move(across);app.step();
      assert.ok(closeTo(pointOf(app,id),across));
      app.move(raised);app.step();
      assert.ok(closeTo(pointOf(app,id),raised));
      app.move(across);app.release();
      assert.ok(closeTo(pointOf(app,id),across));
      steps(app,5);
      assert.ok(Math.abs(pointOf(app,id).x-across.x)<.03);
      assert.ok(pointOf(app,id).y<across.y);
    }finally{app.dispose();}
  });
}
test('a fast grip sweep stops at the basket rim until the magnet is lifted',async()=>{
  const app=await createMagnetsApparatus('metal-sort');
  try{
    steps(app,40);
    app.grab('Magnet');
    app.move({x:1,y:.15,z:.31});app.step();
    assert.ok(pointOf(app,'Magnet').x<.55);
    app.move({x:.4,y:.55,z:.31});app.step();
    app.move({x:1,y:.55,z:.31});app.step();
    assert.ok(Math.abs(pointOf(app,'Magnet').x-1)<.01);
    app.release(true);
    assert.ok(pointOf(app,'Magnet').x<-.6);
  }finally{app.dispose();}
});

test('a block pressed against the front rail can reverse parallel to it on the very next step',async()=>{
  const app=await createMagnetsApparatus('magnetic-latch');
  try{
    steps(app,30);
    app.grab('Wood');
    app.move({x:.27,y:.50,z:.45});app.step();
    for(const x of [-.88,1.048,-.88,1.048]){
      app.move({x,y:.50,z:1});
      assert.ok(app.state.target.z<=.685);
      app.step();
      assert.ok(closeTo(pointOf(app,'Wood'),app.state.target));
    }
  }finally{app.dispose();}
});

for(const [quest,id,end] of [['metal-sort','Magnet',.31],['compass-bench','BarA',1.2]]){
  test(quest+' can slide along the tabletop without a zero-time floor hit',async()=>{
    const app=await createMagnetsApparatus(quest);
    try{
      steps(app,45);
      if(app.items.BarB){
        // Keep the second magnet out of the lane as the bars attract and turn.
        app.grab('BarB');
        app.move({x:.86,y:.15,z:-.53});steps(app,30);
        app.release();steps(app,30);
      }
      app.setHeight(.10);app.grabAtGripHeight(id);steps(app,38);
      for(let i=0;i<8;i++){
        const x=i%2?end:-1.2;
        app.move({x,y:.10,z:.59});app.step();
        const p=pointOf(app,id);
        assert.ok(Math.abs(p.x-x)<.025);
        assert.ok(p.y>=.116 && p.y<.12);
        steps(app,36);
      }
    }finally{app.dispose();}
  });
}

test('a horizontal sweep at minimum height hits the other bar and can immediately retreat',async()=>{
  const app=await createMagnetsApparatus('compass-bench');
  try{
    steps(app,45);
    app.setHeight(.10);app.grabAtGripHeight('BarA');steps(app,38);
    app.move({x:1.2,y:.10,z:.22});app.step();
    const a=pointOf(app,'BarA'),b=pointOf(app,'BarB');
    // Two aligned bars are each .44 m long. The second bar receives the push.
    assert.ok(Math.abs(b.x-a.x-.44)<.01);
    assert.ok(b.x>.86);
    app.move({x:-1.2,y:.10,z:.22});app.step();
    assert.ok(Math.abs(pointOf(app,'BarA').x+1.2)<.025);
  }finally{app.dispose();}
});
