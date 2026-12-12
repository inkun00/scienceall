import { test } from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import { createMixturesApparatus } from '../app/labs/g5Mixtures3dRuntime.js';
import { createAcidsApparatus } from '../app/labs/g6Acids3dRuntime.js';
import { createMotionApparatus } from '../app/labs/g6Motion3dRuntime.js';
import { experimentLoop } from '../app/labs/experimentLoop.js';
import { rememberPose, sweepGrip } from '../app/labs/gripSweep.js';
import { createPhysicsBenchWorld } from '../app/labs/labPhysicsBench3d.js';

test('stationary scenes stop, wake once per paint and discard the idle interval',()=>{
  const canvas=new EventTarget(),clock=new EventTarget();
  let next,now=0,dirty,previous,active=false;
  clock.document=new EventTarget();
  clock.performance={now:()=>now};
  clock.requestAnimationFrame=fn=>{assert.ok(!next);next=fn;return 1;};
  clock.cancelAnimationFrame=()=>{next=null;};
  const paint=t=>{const fn=next;next=null;fn(now=t);};
  const bench={renderer:{domElement:canvas},cameraRig:{onViewChange:f=>{dirty=f;}}};
  const frames=[];
  const api=experimentLoop(bench,t=>{
    frames.push(t-previous||0);previous=t;
  },()=>active,()=>{previous=undefined;},{get wet(){return active;},reset(){active=false;},dispose(){}},clock);
  paint(10);paint(600);assert.ok(next,'one slow frame is insufficient for a stable reading');
  const settle=()=>{for(let i=0;i<16 && next;i++)paint(now+50);assert.ok(!next);};
  settle();
  const count=frames.length;
  now=7000;canvas.dispatchEvent(new Event('pointerdown'));dirty();active=true;
  paint(7020);paint(7600);assert.equal(frames[count],0);assert.ok(next);
  assert.equal(api.wet,true);api.reset();assert.equal(api.wet,false);settle();
  dirty();assert.ok(next);api.dispose();assert.ok(!next);
  canvas.dispatchEvent(new Event('pointermove'));assert.ok(!next);assert.equal(dirty,null);
});

test('a grip traverses free space in one input, stops at a thin wall and rolls back',async t=>{
  const physics=await createPhysicsBenchWorld();
  t.after(()=>physics.dispose());
  const {body}=physics.addDynamicBody({x:-.65,y:.2,z:0,shape:RAPIER.ColliderDesc.ball(.04)});
  physics.addStaticBox(.3,.2,0,.005,.20,.4);
  const undo=rememberPose(body);
  sweepGrip(physics,body,{x:0,y:.2,z:0});
  assert.ok(Math.abs(body.translation().x)<.004);
  sweepGrip(physics,body,{x:1,y:.2,z:0});
  assert.ok(body.translation().x>.24 && body.translation().x<.26);
  sweepGrip(physics,body,{x:.82,y:.66,z:0});
  assert.ok(body.translation().x>.81);
  undo();assert.ok(Math.abs(body.translation().x+.65)<1e-5);
});

test('a stripe and cones sweep together, respecting obstacles ahead of the cones', async t=>{
  const physics=await createPhysicsBenchWorld();
  t.after(()=>physics.dispose());
  const ball=x=>physics.addDynamicBody({x,y:.2,z:0,shape:RAPIER.ColliderDesc.ball(.04)}).body;
  const line=ball(-.65), cone=ball(-.45);
  physics.addStaticBox(.7,.2,0,.005,.20,.4);
  sweepGrip(physics,line,{x:0,y:.2,z:0},[cone]);
  assert.ok(Math.abs(line.translation().x)<.004);
  sweepGrip(physics,line,{x:1,y:.2,z:0},[cone]);
  assert.ok(Math.abs(cone.translation().x-.655)<.005);
  assert.ok(Math.abs(cone.translation().x-line.translation().x-.2)<.001);
});

test('cancelling the start gate restores both carts and permits a new race', async t=>{
  const lab=await createMotionApparatus('compare',{directGrip:true});
  t.after(()=>lab.physics.dispose());
  const advance=n=>{for(let i=0;i<n;i++)lab.step();};
  advance(90);
  const start=lab.carts.map(c=>c.body.translation().x);
  const lift=()=>{
    lab.grab('Barrier');
    lab.move({...lab.items.Barrier.body.translation(),y:.65});
    advance(92);
    assert.ok(lab.carts.every((c,i)=>c.body.translation().x>start[i]+.2));
  };
  lift();
  lab.release(0,true);
  advance(150);
  assert.equal(lab.state.race,null);
  assert.ok(lab.carts.every((c,i)=>Math.abs(c.body.translation().x-start[i])<.01));
  assert.ok(!lab.state.saved.entries.some(Boolean));
  lift();
  advance(240);
  assert.equal(lab.state.saved.entries[2],'B가 더 빠름');
  lab.release();
});

test('new gravel clears the last grain at the lip before release',async t=>{
  const lab=await createMixturesApparatus('sieve',{directGrip:true});
  t.after(()=>lab.dispose());
  const step=n=>{for(let j=0;j<n;j++)lab.step();};
  step(60);
  lab.grab('Coarse');
  lab.move({x:.94,y:.70,z:-.2});step(35);
  lab.move({x:0,y:.70,z:-.2});step(4);
  lab.move({x:0,y:.52,z:-.2});step(55);
  lab.release();step(65);
  lab.grab('Sample');
  lab.move({x:-.4,y:1.12,z:.46});step(34);
  lab.move({x:-.23,y:1.12,z:-.18});step(30);
  lab.setTilt('Sample',1.25);
  let count=0;
  for(let j=0;j<300;j++){
    lab.step();
    if(count===lab.grains.length)continue;
    const g=lab.grains[count++];
    for(const h of lab.grains.slice(0,-1)){
      const a=g.body.translation(),b=h.body.translation();
      assert.ok(Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)>=g.radius+h.radius-.001);
    }
  }
  assert.equal(count,12);
  assert.equal(lab.state.spilledGrains,0);
  assert.equal(lab.state.inventory.Coarse[2],4);
});
test('a fast magnet drag carries contacting iron, leaving plastic behind',async t=>{
  const lab=await createMixturesApparatus('magnet-sort',{directGrip:true});
  t.after(()=>lab.dispose());
  const step=n=>{for(let j=0;j<n;j++)lab.step();};
  step(50);
  const {x,z}=lab.items.Iron0.body.translation();
  lab.grab('Magnet');
  lab.move({x:x+.11,y:.235,z});step(75);
  assert.ok(lab.items.Iron0.body.translation().y>.145);
  lab.move({x:x+.11,y:.495,z});step(5);
  for(let i=1;i<=8;i++){
    lab.move({x:x+.11+(1.06-x-.11)*i/8,y:.495,z:z+(-.2-z)*i/8});
    step(15);
  }
  lab.release(true);step(100);
  assert.equal(lab.state.iron,0);
  assert.ok(Math.abs(lab.items.Iron0.body.translation().x-x)<.005);
  assert.ok(!lab.state.past.some(Boolean));
  lab.grab('Magnet');
  lab.move({x:x+.11,y:.235,z});step(75);
  lab.move({x:x+.11,y:.495,z});step(5);
  lab.move({x:1.06,y:.495,z:-.2});step(15);
  lab.release();step(150);
  assert.ok(lab.state.saved.entries[0]);
  assert.equal(lab.state.plastic,0);
  const record=[...lab.state.saved.entries];
  lab.grab('Iron0');
  assert.equal(lab.state.saved.entries[0],'');
  lab.release(true);step(60);
  assert.deepEqual(lab.state.saved.entries,record);
});
test('a treated stain responds to real pad travel between frames, excluding lifts',async t=>{
  const lab=await createAcidsApparatus('daily-use',{directGrip:true});
  t.after(()=>lab.physics.dispose());
  const step=n=>{for(let j=0;j<n;j++)lab.step();};
  step(40);
  lab.grab('Cleaner0');
  lab.move({x:-.68,y:.22,z:-.2});step(80);
  assert.equal(lab.state.coating[0],'vinegar');
  const before=lab.state.stains[0];
  lab.move({x:-.82,y:.54,z:-.2});
  lab.move({x:-.52,y:.54,z:-.2});
  assert.equal(lab.state.stains[0],before);
  lab.move({x:-.52,y:.22,z:-.2});
  for(let i=0;i<8;i++)lab.move({x:i%2?-.52:-.84,y:.22,z:-.2});
  step(2);
  assert.equal(lab.state.saved.entries[0],'식초로 제거');
});
