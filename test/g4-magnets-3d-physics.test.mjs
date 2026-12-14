import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMagnetsApparatus } from '../app/labs/g4Magnets3dRuntime.js';

import { ironForce, needleTorque } from '../app/physics/g4Term1AUnit3d.js';

const point=(x,y,z)=>({x,y,z});
const zero=point(0,0,0);
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const position=(app,id)=>app.items[id].body.translation();
const yaw=body=>2*Math.atan2(body.rotation().y,body.rotation().w);
function advance(app,steps) {
  for (let i=0;i<steps;i++) app.step();
}
function fixture(app,id,p,yAngle=0) {
  const {body}=app.items[id];
  body.setTranslation(p,true);
  body.setRotation({x:0,y:Math.sin(yAngle/2),z:0,w:Math.cos(yAngle/2)},true);
  body.setLinvel(zero,true);
  body.setAngvel(zero,true);
}
async function simulate(q,run) {
  const app=await createMagnetsApparatus(q);
  try { run(app); } finally { app.dispose(); }
}

for (const [q,part,defaultHeight] of [
  ['metal-sort','Magnet',.18], ['pole-inspection','Magnet',.18],
  ['compass-bench','BarA',.12], ['magnetic-latch','Magnet',.18],
]) {
  test('apparatus reset restores the grip control and next grab height: '+q,async ()=>{
    let snapshot;
    const app=await createMagnetsApparatus(q,{
      initialValue:{gripHeight:.4}, onChange:value=>{snapshot=value;},
    });
    try {
      assert.equal(snapshot.gripHeight,.4);
      app.grabAtGripHeight(part);
      assert.ok(Math.abs(app.state.target.y-.4)<1e-6);
      app.setHeight(.68);
      assert.equal(snapshot.gripHeight,.68);
      assert.ok(Math.abs(app.state.target.y-.68)<1e-6);
      app.reset();
      assert.equal(snapshot.gripHeight,defaultHeight);
      assert.equal(app.state.held,null);
      assert.deepEqual(snapshot.entries,{});
      app.grabAtGripHeight(part);
      assert.ok(Math.abs(app.state.target.y-defaultHeight)<1e-6);
    } finally { app.dispose(); }
  });
}

test('sorting magnet picks up iron through contact, leaving the nonmagnetic samples on the tray',()=>
  simulate('metal-sort',app=>{
    for (const item of Object.values(app.items)) assert.ok(item.body.isDynamic());
    fixture(app,'Magnet',point(-.65,.123,.4));
    fixture(app,'Clip',point(-.35,.09,.4));
    fixture(app,'Button',point(-.68,.10,.60));
    const button=position(app,'Button');
    app.grab('Magnet');
    advance(app,100);
    assert.ok(app.physics.hasContact(app.items.Magnet.collider,app.items.Clip.collider));
    const before=position(app,'Magnet');
    app.move(point(before.x,.42,before.z));
    assert.deepEqual(position(app,'Magnet'),before);
    advance(app,60);
    assert.ok(position(app,'Clip').y>.30);
    assert.ok(app.items.Clip.body.isDynamic());
    assert.ok(Math.abs(position(app,'Button').z-button.z)<.01);
    app.release();
    advance(app,90);
    assert.ok(position(app,'Magnet').y<.20);
  }));

test('basket floor supports a collected piece and its rim resists a sideways pull',()=>
  simulate('metal-sort',app=>{
    // Start with iron touching the underside of a pole inside the basket.
    fixture(app,'Magnet',point(.99,.151,.31));
    fixture(app,'Clip',point(1.17,.105,.31));
    advance(app,45);
    assert.ok(app.physics.hasContact(app.items.Magnet.collider,app.items.Clip.collider));
    assert.equal(app.state.saved.entries.Clip,undefined,'Contact after depositing is not collection');
    app.grab('Magnet');
    app.move(point(.99,.42,.31));advance(app,75);
    assert.ok(position(app,'Clip').y>.205);
    // Withdraw the magnet diagonally across the rim.
    app.move(point(-.50,.46,.55));
    advance(app,55);
    app.release();
    // Return the observed piece by hand if it clung to the withdrawing pole.
    app.grab('Clip');
    app.move(point(1,.50,.31));advance(app,90);
    app.move(point(1,.12,.31));advance(app,50);
    app.release();advance(app,80);
    assert.ok(app.state.saved.entries.Clip);
    assert.ok(position(app,'Clip').y<.15);
    app.grab('Clip');
    app.move(point(1,.11,.72));advance(app,50);
    assert.ok(position(app,'Clip').z<.50);
    assert.ok(app.items.Clip.body.isDynamic());
    app.move(point(1,.45,.31));advance(app,50);
    assert.ok(position(app,'Clip').y>.38);
  }));

test('both pole faces draw loose clips into sustained contact',()=>simulate('pole-inspection',app=>{
  const p=app.grab('Magnet');
  for (const [i,sign] of [-1,1].entries())
    fixture(app,'Clip'+i,point(p.x+sign*.37,.09,p.z));
  advance(app,90);
  for (const [i,sign] of [-1,1].entries()) {
    const id='Clip'+i;
    assert.ok(sign*(position(app,id).x-position(app,'Magnet').x)>.13);
    assert.ok(app.physics.hasContact(app.items.Magnet.collider,app.items[id].collider));
  }
}));

test('a sticker can bond at the middle, travel with the bar, and be peeled off again',()=>
  simulate('pole-inspection',app=>{
    app.grab('Magnet');advance(app,30);
    const bar=position(app,'Magnet');
    fixture(app,'Mark0',point(bar.x+.035,bar.y+.09,bar.z));
    app.grab('Mark0');app.release();
    advance(app,100);
    assert.equal(app.physics.world.impulseJoints.len(),1);
    assert.deepEqual(app.state.saved.entries,{});
    const p=position(app,'Magnet');
    app.grab('Magnet');app.move(point(p.x,.48,p.z));advance(app,75);
    assert.ok(position(app,'Mark0').y>.49);
    assert.ok(distance(position(app,'Mark0'),position(app,'Magnet'))<.09);
    for (let i=0;i<8;i++) assert.ok(app.items['Clip'+i].body.isDynamic());
    app.grab('Mark0');assert.equal(app.physics.world.impulseJoints.len(),0);
    app.move(point(.95,.35,.18));advance(app,60);app.release();advance(app,75);
    assert.ok(position(app,'Mark0').x>.83 && position(app,'Mark0').y<.12);
  }));

test('off-axis pole forces turn both free bars and reverse after one bar turns over',()=>
  simulate('compass-bench',app=>{
    for (const [angle,evidence] of [[0,'attract'],[Math.PI,'repel']]) {
      app.reset();
      fixture(app,'BarA',point(-.30,.13,.22));
      fixture(app,'BarB',point(.30,.13,.30),angle);
      advance(app,8);
      assert.ok(app.state.saved.entries[evidence]);
      for (const id of ['BarA','BarB']) {
        const body=app.items[id].body;
        assert.ok(Math.abs(body.angvel().y)>.02);
        assert.ok(Math.abs(body.rotation().x)+Math.abs(body.rotation().z)<.001);
      }
    }
  }));

test('the needle turns gradually and the solid compass can be pushed by a bar',()=>
  simulate('compass-bench',app=>{
    fixture(app,'BarA',point(-.57,.118,-.25));
    app.grab('BarA');
    const initial=app.state.needle;
    advance(app,1);
    const first=Math.abs(app.state.needle-initial);
    assert.ok(first>0 && first<.04);
    advance(app,80);
    assert.ok(Math.abs(app.state.needle)>first+.10);
    const center=position(app,'Compass');
    app.move(point(.10,.118,-.25));
    advance(app,90);
    assert.ok(position(app,'Compass').x>center.x+.10);
    assert.ok(position(app,'BarA').x<position(app,'Compass').x);
  }));

for (const id of ['Magnet','Plate','Wood','Rubber']) {
  test('hinged door under wind with '+id,()=>simulate('magnetic-latch',app=>{
    const door=app.items.Door.body;
    const pivot=door.translation();
    assert.ok(app.hinge && door.isDynamic());
    app.grab(id);
    const start=position(app,id);
    app.move(point(start.x,.70,start.z));advance(app,65);
    app.move(point(.18,.70,-.112));advance(app,75);
    app.move(point(.18,.595,-.112));advance(app,45);
    app.release();advance(app,60);
    assert.ok(app.items[id].body.isDynamic());
    app.action('wind');advance(app,120);
    if (id==='Wood' || id==='Rubber') {
      assert.ok(-yaw(door)>.20);
      assert.equal(app.state.saved.entries.wind,undefined);
    } else {
      assert.ok(-yaw(door)<.05);
      assert.ok(app.state.saved.entries.wind);
      const grip=app.grab('Handle');
      app.move(point(grip.x,grip.y,grip.z+.56));
      assert.ok(-yaw(door)<.05);
      advance(app,55);
      assert.ok(-yaw(door)>.20);
      assert.ok(app.state.saved.entries.pull);
      app.release();
    }
    assert.ok(distance(door.translation(),pivot)<.015);
    app.action('wind');assert.equal(app.state.wind,false);
  }));
}

test('field weakens with separation and only accelerates iron samples',()=>{
  const tip=point(0,0,0);
  const force=(id,d)=>ironForce(id,.02,point(d,0,0),tip);
  assert.ok(force('Clip',.15).x < force('Clip',.30).x);
  assert.ok(force('Screw',.30).x < 0);
  for (const id of ['Can','Button','Wood']) assert.deepEqual(force(id,.10),zero);
  assert.ok(needleTorque(0,.4,0)>0);
  assert.ok(needleTorque(0,-.4,0)<0);
  assert.ok(needleTorque(.4,.4,.5)<0);
});

test('unobserved iron resting on the basket floor earns no collection record',()=>
  simulate('metal-sort',app=>{
    fixture(app,'Clip',point(1,.12,.31));
    advance(app,45);
    assert.equal(app.state.saved.entries.Clip,undefined);
    assert.equal(app.state.saved.ready,false);
  }));

test('moving one sticker between occupied ends cannot finish the two-sticker task',()=>
  simulate('pole-inspection',app=>{
    app.grab('Magnet');advance(app,30);app.release();advance(app,30);
    function place(side,id) {
      // Restore a known horizontal bar and the clips at both ends for each trial.
      fixture(app,'Magnet',point(0,.118,0));
      for(const [index,sign] of [-1,1].entries())
        fixture(app,'Clip'+index,point(sign*.245,.09,0));
      app.grab(id);
      fixture(app,id,point(side*.17,.18,0));
      app.release();advance(app,50);
    }
    place(-1,'Mark0');
    assert.ok(app.state.saved.entries.left);
    place(1,'Mark0');
    assert.equal(app.state.saved.ready,false);
    place(-1,'Mark1');
    assert.equal(app.state.saved.ready,true);
    app.reset();
    assert.equal(app.physics.world.impulseJoints.len(),0);
    assert.deepEqual(app.state.saved.entries,{});
  }));

test('turning a held compass changes the housing without earning a pole observation',()=>
  simulate('compass-bench',app=>{
    app.grabAtGripHeight('Compass');
    app.rotateHeld(.8);advance(app,85);
    assert.ok(yaw(app.items.Compass.body)>.3);
    assert.deepEqual(app.state.saved.entries,{});
    app.reset();
    assert.equal(app.state.bearing,0);
    assert.equal(yaw(app.items.Compass.body),0);
  }));

test('an empty handle before a successful wind test earns no release record',()=>
  simulate('magnetic-latch',app=>{
    const p=app.grab('Handle');
    app.move(point(p.x,p.y,p.z+.6));advance(app,60);
    assert.ok(-yaw(app.items.Door.body)>.18);
    assert.deepEqual(app.state.saved.entries,{});
    app.action('wind');app.reset();
    assert.equal(app.state.held,null);
    assert.equal(app.state.wind,false);
    assert.equal(yaw(app.items.Door.body),0);
  }));

test('side-by-side bars exert forces without recording a face-to-face pole trial',()=>
  simulate('compass-bench',app=>{
    fixture(app,'BarA',point(-.60,.13,.18));
    fixture(app,'BarB',point(-.60,.13,-.18));
    advance(app,4);
    assert.equal(app.state.saved.entries.attract,undefined);
    assert.equal(app.state.saved.entries.repel,undefined);
  }));

test('a pull trial survives release and reentry, and only the same insert can complete it',async()=>{
  let value;
  const app=await createMagnetsApparatus('magnetic-latch',{onChange:v=>{value=v;}});
  try{
    fixture(app,'Plate',point(.18,.60,-.112));advance(app,100);
    const g=app.grab('Handle');
    app.move(point(g.x,g.y,g.z+.56));advance(app,60);
    app.release();
    assert.deepEqual(value.magnetKit.experiment.pulls,['Plate']);
    assert.match(value.entries.pull,/철판/);
    assert.equal(value.ready,false);
    app.reset(value);
    assert.match(value.entries.pull,/철판/);
    assert.deepEqual(value.magnetKit.experiment.pulls,['Plate']);
    fixture(app,'Plate',point(-.50,.12,.45));
    fixture(app,'Door',point(-.52,.09,-.22));
    fixture(app,'Magnet',point(.18,.60,-.112));advance(app,100);
    app.setWind(1);advance(app,140);
    assert.match(value.entries.wind,/자석/);
    assert.equal(value.entries.pull,undefined);
    assert.equal(value.ready,false);
    app.setWind(0);
    fixture(app,'Magnet',point(-.87,.12,.45));
    fixture(app,'Plate',point(.18,.60,-.112));advance(app,90);
    app.setWind(.85);advance(app,140);
    assert.equal(value.ready,true);
    for(const v of Object.values(value.entries))assert.match(v,/철판/);
    app.reset();
    assert.deepEqual(value.magnetKit.experiment.pulls,[]);
    assert.equal(value.ready,false);
  }finally{app.dispose();}
});

test('manual yaw operates on the iron bar, cancellation restores its pose and grip height',()=>simulate('pole-inspection',app=>{
  const bar=app.items.Magnet.body;
  app.grabAtGripHeight('Magnet');app.setHeight(.68);advance(app,20);
  app.rotateHeld(.6);advance(app,24);
  assert.ok(yaw(bar)>.12);
  app.release(true);
  assert.equal(yaw(bar),0);
  app.grabAtGripHeight('Magnet');
  assert.equal(app.state.target.y,.18);
  app.release();
}));
test('a running fan continues to save the moving door after a release',async()=>{
  let last;
  const a=await createMagnetsApparatus('magnetic-latch',{onChange:v=>{last=v;}});
  try {
    a.setWind(1);
    advance(a,530);
    const angle=yaw(a.items.Door.body);
    assert.ok(-angle>1);
    a.reset(last);
    assert.ok(Math.abs(angle-yaw(a.items.Door.body))<.025);
  }finally{a.dispose();}
});

for(const [q,id] of [['metal-sort','Button'],['pole-inspection','Mark0'],['pole-inspection','Mark1']]){
  test('an undisturbed '+id+' remains at rest on the level mat',()=>simulate(q,a=>{
    advance(a,130);const p=position(a,id);
    advance(a,770);
    assert.ok(distance(p,position(a,id))<.001);
  }));
}
