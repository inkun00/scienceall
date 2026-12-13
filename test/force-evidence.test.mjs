import { test } from 'node:test';
import assert from 'node:assert/strict';
import { staticFrictionLimit } from '../app/physics/cargoPush.js';
import { balanceTorque, canLoadDish, gripAngularVelocity, stepBalanceBeam } from '../app/physics/forceUnit3d.js';
import { forceReady, completedRun, panDirections, plankClear, recordCargo, panDropOffset } from '../app/physics/forceEvidence.js';

test('a saved ready bit, one-sided load or arbitrary checks alone cannot submit', () => {
  for (const check of Object.values(forceReady)) {
    assert.equal(check(undefined), false);
    assert.equal(check({ready:true, panChecks:[0,1,-1]}), false);
  }
  const trials = {
    0: { loads: {0:'left',2:'right'}, notch:4 },
    1: { loads: {0:'right',1:'left'}, notch:3 },
    '-1': { loads: {0:'left',1:'right'}, notch:2 },
  };
  assert.ok(forceReady.level({panTrials:trials}));
  trials[0].loads = {};
  assert.deepEqual(panDirections({panTrials:trials}), [1,-1]);
  assert.equal(balanceTorque({0:'left',1:'right'},4,2).torque,0);
});

test('cargo starts require measured input in addition to the calculated friction threshold', () => {
  const c = { doorMoved:true, drawerMoved:true, emptyStartForce:staticFrictionLimit(2),
    heavyStartForce:staticFrictionLimit(10), emptyBin:'heavy', heavyBin:'empty', emptySample:12, heavySample:52 };
  assert.ok(forceReady.move({cargoForce:c}));
  let state = {doorMoved:true, drawerMoved:true};
  state = recordCargo(state,'empty','heavy',10);
  state = recordCargo(state,'heavy','heavy',52);
  assert.equal(forceReady.move({cargoForce:state}),false);
  state = recordCargo(state,'empty','empty',13);
  assert.equal(forceReady.move({cargoForce:state}),true);
  assert.equal(forceReady.move({cargoForce:{...c,emptyBin:'empty'}}),false);
  assert.equal(forceReady.move({cargoForce:{...c,heavyBin:undefined}}),false);
  for (const sample of [0, 44, -1, 72, NaN, '52', null]) {
    assert.equal(forceReady.move({cargoForce:{...c, heavySample:sample}}),false);
  }
});

test('solo Hooke readings and a real lift survive apparatus resets, invalid samples do not', () => {
  const s = { selected:[1,0], springReadings:{0:2,1:5} };
  assert.ok(forceReady.spring(s));
  s.springReadings[1]=7;
  assert.equal(forceReady.spring(s),false);
  assert.equal(forceReady.lever({leverReading:{degrees:3,pivotX:.42}}),false);
  assert.ok(forceReady.lever({leverReading:{degrees:4,pivotX:.42}}));
});

test('a second weight clears the live off-centre load without moving it or rescuing off-rim drops', () => {
  for (const sign of [-1,1]) {
    for (const x of [.075,.09,.10,.125,.155,.18]) {
      const obstacle = {x:x*sign, z:-.03, r:.114};
      const p = panDropOffset(0,'right',.132,[obstacle]);
      assert.ok(Math.hypot(p.x-obstacle.x,p.z-obstacle.z) >= .132+.114+.006);
      assert.ok(Math.hypot(p.x,p.z)+.132 < .34);
    }
  }
  assert.deepEqual(panDropOffset(.46,'right',.132,[]),{x:.46,z:0});
});

test('a cart clear of the short plank need not return to the start marker', () => {
  assert.equal(plankClear(-3.45,'steep',null),true);
  assert.equal(plankClear(-3.45,'long',null),false);
  assert.equal(plankClear(-3.45,'steep','long'),false);
  assert.equal(plankClear(-4.1,'long',null),true);
  assert.equal(plankClear(.1,'steep',null),false);
  assert.equal(plankClear(2.2,'long','steep'),true);
});

test('arrival, peak and recorded distance must belong to the installed ramp', () => {
  const run = {id:'long',crossed:true,peak:5.9};
  const p = {x:1.7,y:1.25,z:0};
  assert.ok(completedRun(p,'long',run));
  for (const delta of [{x:1.66},{y:1.16},{z:.42}]) assert.equal(completedRun({...p,...delta},'long',run),false);
  assert.equal(completedRun(p,'steep',run),false);
  assert.equal(completedRun(p,null,null),false);
  assert.equal(completedRun(p,'long',{...run,crossed:false}),false);
  assert.ok(forceReady.ramp({forceChecks:{long:5.9,steep:8.7},travel:{long:5,steep:2}}));
  assert.equal(forceReady.ramp({forceChecks:{long:5.9,steep:8.7},travel:{long:2,steep:5}}),false);
});

test('uprighting a gripped weight uses the world axis even when yawed or inverted', () => {
  const s=Math.sin(.2), c=Math.cos(.2);
  for (const yaw of [0, Math.PI/2, Math.PI, 5.4]) {
    const a=Math.cos(yaw/2), b=Math.sin(yaw/2);
    const velocity=gripAngularVelocity({x:s*a,y:c*b,z:s*b,w:c*a},0);
    assert.ok(Math.abs(velocity.x+10.4)<1e-6);
    assert.ok(Math.abs(velocity.z)<1e-6);
  }
  assert.equal(gripAngularVelocity({x:1,y:0,z:0,w:0},0).x,14);
});

test('moving the load between arms cannot drop the pan faster than gravity', () => {
  let beam = {angle:0,omega:0};
  for (const torque of [8,-8,0,4,-4]) {
    for (let i=0;i<120;i++) {
      const next=stepBalanceBeam({...beam,torque});
      const a=1.52*((next.omega-beam.omega)*60*Math.cos(beam.angle) - beam.omega**2*Math.sin(beam.angle));
      assert.ok(Math.abs(a)<9.81);
      beam=next;
    }
    assert.ok(beam.settled);
  }
});

test('a rolling weight off the dish is irrelevant, falling and rim contacts still matter', () => {
  const pan={x:1.52,y:1.5,z:0};
  for (const [x,y,z,expected] of [[.84,.13,.9,false],[1.52,.13,0,false],[1.52,2.01,0,true],
    [1.96,.86,0,true],[2.1,.86,0,false],[1.52,.86,.50,true]]) {
    assert.equal(canLoadDish({x,y,z},.132,pan),expected);
  }
});
