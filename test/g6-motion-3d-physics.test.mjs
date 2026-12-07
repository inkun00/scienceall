import test from 'node:test';
import assert from 'node:assert/strict';
import { Ray, Vector3 } from 'three';
import { brakeDragPoint, createMotionApparatus } from '../app/labs/g6Motion3dRuntime.js';
import { STEP } from '../app/labs/labPhysicsBench3d.js';

async function simulate(quest,check) {
  const lab=await createMotionApparatus(quest);
  try {await check(lab);}
  finally {lab.physics.dispose();}
}
function advance(lab,n) {
  for (let i=0;i<n;i++) lab.step();
}
function drag(lab,id,x,y,z) {
  lab.grab(id);lab.move({x,y,z});advance(lab,90);lab.release();advance(lab,30);
}
const near=(a,b,tol)=>assert.ok(Math.abs(a-b)<tol,`${a} vs ${b}`);

test('gravity settles the dynamic cart on its tyres; quarter-second strobes follow a real push',()=>
  simulate('position-time',lab=>{
    const {body}=lab.items.Cart;
    near(lab.physics.world.gravity.y,-9.81,1e-6);
    assert.ok(body.isDynamic() && body.isCcdEnabled());
    lab.grab('Cart');lab.move({x:-.7,y:.6,z:-.2});advance(lab,40);lab.release();
    advance(lab,100);near(body.translation().y,.17,.005);
    lab.pushCart();const start=body.translation().x;
    advance(lab,14);assert.equal(lab.state.marks.length,1);
    advance(lab,1);assert.equal(lab.state.marks.length,2);
    advance(lab,15);
    assert.ok(lab.state.saved.ready);
    near(lab.state.marks[0],start,.001);
    near(lab.state.marks[2],body.translation().x,.001);
  }));

test('solid arches collide, keep their released position, and time an unobstructed cart',()=>
  simulate('speed-gates',lab=>{
    const [a,b]=lab.gates;
    lab.grab('Gate0');lab.move({x:1.1,y:.079,z:.48});
    let touched=false;
    for (let i=0;i<120;i++) {
      lab.step();
      touched ||= lab.physics.hasContact(a.collider,b.collider) ||
        lab.physics.hasContact(a.body.collider(2),b.body.collider(2));
      assert.ok(a.body.translation().x+.05<b.body.translation().x);
    }
    lab.release();assert.ok(touched);
    for (const [i,x] of [-.67,.55].entries()) drag(lab,'Gate'+i,x,.24,-.2);
    for (const g of lab.gates) near(g.body.translation().z,-.2,.01);
    lab.pushCart();
    const seen=new Set();
    for (let i=0;i<140;i++) {
      lab.step();lab.state.flashes.forEach((f,j)=>{if (f>lab.state.elapsed) seen.add(j);});
    }
    assert.equal(seen.size,2);
    const [t0,t1]=lab.state.run.stamps;
    assert.ok(t1>t0 && Math.abs(t0/STEP-Math.round(t0/STEP))>.0001);
    assert.ok(lab.state.saved.ready);
    const [distance,seconds,speed]=lab.state.saved.entries.map(parseFloat);
    near(distance,Math.abs(lab.state.run.gateX[0]-lab.state.run.gateX[1])/.024,.051);
    near(seconds,t1-t0,.00051);
    near(speed,distance/seconds,.15);
    assert.ok(lab.items.Cart.body.translation().x>.55);
    drag(lab,'Cart',1.08,.176,-.2);
    lab.pushCart();advance(lab,125);
    const [reverseA,reverseB]=lab.state.run.stamps;
    assert.ok(reverseB>0 && reverseA>reverseB);
  }));

test('solid start bar restrains both motors; lifting releases a race with a physical rebound',()=>
  simulate('compare',lab=>{
    advance(lab,120);
    const barrier=lab.items.Barrier;
    for (const c of lab.carts) {
      assert.ok(c.body.translation().x<barrier.body.translation().x-.14);
      assert.ok(lab.physics.hasContact(c.collider,barrier.bar));
    }
    lab.grab('Barrier');lab.move({x:-1.02,y:.61,z:-.13});
    let contact=false,rebound=false;
    for (let i=0;i<330;i++) {
      lab.step();
      if (i===65) lab.release();
      const b=lab.items.CartB;
      contact ||= lab.rails.some(r=>r.bumper && r.x>0 && lab.physics.hasContact(b.collider,r.collider));
      if (contact && b.body.linvel().x<-.1) rebound=true;
    }
    const [a,b]=lab.state.race.finish;
    assert.ok(b>0 && a>b);assert.ok(lab.state.saved.ready);
    const [da,db]=lab.state.saved.entries[0].match(/[\d.]+/g).map(Number);
    assert.ok(db>da && da>0);
    assert.equal(lab.state.saved.entries[2],'B가 더 빠름');
    assert.ok(contact && rebound);
  }));

async function brakingTrial(lane,wet,line) {
  const lab=await createMotionApparatus('braking');
  try {
    drag(lab,'Line',line,.19,-.2);
    if (wet) lab.toggleSurface();
    lab.chooseHeight(lane);lab.launchBrake();
    const {body}=lab.items.Cart, start=body.translation();
    advance(lab,15);
    assert.ok(body.translation().x>start.x+.015 && body.translation().y<start.y);
    assert.ok(body.linvel().x>.12);
    let tilted=false,knocked=false;
    for (let i=0;i<360;i++) {
      lab.step();
      tilted ||= Math.abs(body.rotation().z)>.04;
      knocked ||= lab.cones.some(c=>Math.abs(c.body.rotation().w)<.94);
    }
    assert.ok(tilted);assert.ok(Math.abs(body.linvel().x)<.03);
    return {x:body.translation().x,knocked,crash:lab.state.crash,message:lab.state.message,entries:lab.state.saved.entries};
  } finally {lab.physics.dispose();}
}
test('gravity and contact friction give longer stops from higher ramps and on wet pavement',async()=>{
  const low=await brakingTrial(0,false,1.28);
  const high=await brakingTrial(1,false,1.28);
  const wet=await brakingTrial(0,true,1.28);
  assert.ok(high.x>low.x+.15 && wet.x>low.x+.15);
  for (const result of [low,high,wet]) assert.ok(!result.knocked && !result.crash);
  assert.ok(low.entries[0] && high.entries[1]);
});

test('a close safety line produces a real cone knockdown; a safe high run completes the log',async()=>{
  const impact=await brakingTrial(1,false,-.19);
  assert.ok(impact.crash && impact.knocked);
  assert.equal(impact.message,'안전선 충돌! 제동 거리보다 가까워요');
  assert.equal(impact.entries[2],'');
  await simulate('braking',lab=>{
    drag(lab,'Line',1.28,.19,-.2);
    for (const lane of [0,1]) {
      lab.chooseHeight(lane);lab.launchBrake();advance(lab,360);
    }
    assert.ok(lab.state.saved.ready && !lab.state.crash);
    assert.ok(lab.cones.every(c=>Math.abs(c.body.rotation().w)>.98));
  });
});

test('an intermediate release uses the chosen height and keeps the full-height safety check open',()=>
  simulate('braking',lab=>{
    drag(lab,'Line',1.27,.19,-.2);
    lab.chooseHeight(0);lab.launchBrake();advance(lab,300);
    lab.grab('Cart');lab.move({x:-.79,y:.32,z:-.04});advance(lab,90);
    near(lab.items.Cart.body.translation().x,-.79,.025);
    lab.release();advance(lab,300);
    assert.ok(lab.state.saved.entries[1]);
    assert.equal(lab.state.saved.entries[2],'');
    assert.equal(lab.state.crash,false);
  }));

test('a second push cannot combine a new start with the previous timed readings',()=>
  simulate('position-time',lab=>{
    lab.pushCart();advance(lab,36);
    const first=lab.state.saved;
    assert.ok(first.ready);
    lab.pushCart();advance(lab,18);
    assert.deepEqual(lab.state.saved,first);
    advance(lab,15);
    assert.notEqual(lab.state.saved.entries[0],first.entries[0]);
  }));

test('a staged car starts at rest even if the learner waits before release',()=>
  simulate('braking',lab=>{
    lab.chooseHeight(1);advance(lab,59);lab.launchBrake();
    near(lab.items.Cart.body.angvel().z,0,1e-5);
    near(lab.items.Cart.body.linvel().x,0,1e-5);
    near(lab.items.Cart.body.rotation().z,Math.sin(-Math.atan(.32/.8)/2),1e-5);
  }));

test('braking drag rays recover the chosen lane and track position at the grip height',()=>{
  const camera=new Vector3(.48,5,6.5), offset=new Vector3(-.07,-.12,.04);
  for(const [z,h] of [[-.36,.14],[-.04,.32]]) {
    for(const x of [-1.25,-.78,.40]) {
      const y=x<-.45 ? .15+h/2-(x+.85)*h/.8+.02*Math.hypot(1,h/.8)+.025 : .195;
      const origin=new Vector3(x,y,z);
      const direction=origin.clone().sub(offset).sub(camera).normalize();
      const target=brakeDragPoint(new Ray(camera,direction),offset);
      assert.ok(target && target.distanceTo(origin)<1e-6);
    }
  }
});

test('direct ramp release excludes hand clearance and horizontal drag speed',()=>
  simulate('braking',lab=>{
    lab.grab('Cart');
    lab.move({x:-.83,y:.53,z:-.04});advance(lab,100);
    const body=lab.items.Cart.body;
    body.setLinvel({x:1,y:0,z:0},true);
    const before=body.translation();
    lab.release();
    near(body.translation().x,before.x,1e-5);
    near(body.translation().y,.15+.16-(before.x+.85)*.4+.02*Math.hypot(1,.4)+.002,1e-5);
    near(body.linvel().x,0,1e-6);
  }));

test('a missed gate and a start between aligned gates cannot combine into a measurement',()=>
  simulate('speed-gates',lab=>{
    drag(lab,'Gate0',-.67,.23,-.2);
    lab.pushCart();advance(lab,160);
    assert.ok(lab.state.run.invalid && !lab.state.saved.ready);
    drag(lab,'Gate1',.55,.23,-.2);
    drag(lab,'Cart',0,.176,-.2);
    lab.pushCart();advance(lab,160);
    assert.deepEqual(lab.state.saved.entries,['','','']);
    assert.ok(lab.state.run.invalid);
    lab.reset();
    assert.equal(lab.state.run,null);
    assert.deepEqual(lab.state.marks,[]);
  }));

test('average speed includes the return path after a bumper collision',()=>
  simulate('position-time',lab=>{
    drag(lab,'Cart',.98,.176,-.2);
    lab.grab('Cart');lab.release(2.3);
    const start=lab.items.Cart.body.translation().x;
    advance(lab,30);
    const end=lab.items.Cart.body.translation().x;
    const average=parseFloat(lab.state.saved.entries[2].split(' · ')[1]);
    near(average,lab.state.run.travel/.024/.5,.051);
    assert.ok(average>Math.abs(end-start)/.024/.5+1);
    lab.reset();advance(lab,40);
    assert.equal(lab.state.saved.ready,false);
    assert.equal(lab.state.marks.length,0);
  }));

test('changing pavement during braking invalidates the trial and reset restores dry conditions',()=>
  simulate('braking',lab=>{
    drag(lab,'Line',1.28,.19,-.2);
    lab.launchBrake();advance(lab,15);lab.toggleSurface();
    advance(lab,360);
    assert.equal(lab.state.wet,true);
    assert.deepEqual(lab.state.saved.entries,['','','']);
    lab.grab('Line');
    lab.reset();
    assert.equal(lab.state.held,null);
    assert.equal(lab.state.wet,false);
    near(lab.items.Line.body.translation().x,lab.items.Line.home.x,.001);
    drag(lab,'Line',1.28,.19,-.2);
    lab.launchBrake();advance(lab,360);
    assert.ok(lab.state.saved.entries[0]);
    assert.equal(lab.state.saved.ready,false);
  }));
