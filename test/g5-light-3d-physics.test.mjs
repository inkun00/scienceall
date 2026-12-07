import test from 'node:test';
import assert from 'node:assert/strict';
import { createLightApparatus } from '../app/labs/g5Light3dRuntime.js';
import { STEP } from '../app/labs/labPhysicsBench3d.js';

const rad=Math.PI/180;
const near=(actual,expected,tolerance=.004)=>assert.ok(Math.abs(actual-expected)<=tolerance,
  `expected ${actual} within ${tolerance} of ${expected}`);
const point=(x,y,z)=>({x,y,z});
const position=(lab,id)=>lab.items[id].body.translation();
const run=(lab,count=90)=>{for (let i=0;i<count;i++) lab.step(STEP);return lab.state.optics;};
async function setup(t,q,options) {
  const lab=await createLightApparatus(q,options);
  t.after(()=>lab.dispose());
  for (const {body} of Object.values(lab.items)) assert.ok(body.isDynamic());
  return lab;
}
function drag(lab,id,target) {
  assert.ok(lab.grab(id));
  lab.move(target);
  run(lab);
  lab.release();
  return run(lab,30);
}

test('visibility uses the real nozzle, the first illuminated surface, and transmitted flux',async t=>{
  const lab=await setup(t,'visibility');
  assert.equal(lab.trace().sampleIntensity,0);
  const start=position(lab,'Lamp');
  assert.ok(lab.grab('Lamp'));
  lab.move(point(-1,.32,.01));
  near(position(lab,'Lamp').z,start.z,1e-6);
  lab.step();
  assert.ok(position(lab,'Lamp').z>0.01);
  run(lab);
  lab.release();
  const lit=run(lab);
  assert.equal(lit.observation.index,0);
  assert.ok(lit.eyeIntensity>0);
  assert.ok(lit.sampleIntensity>.5);
  assert.equal(lit.spots[0].id,'Sample');
  assert.ok(lab.state.saved.entries[0]);
  const blocked=drag(lab,'Block',point(-.12,.32,0));
  assert.equal(blocked.observation.index,1);
  assert.equal(blocked.rays.length,1);
  near(blocked.spots[0].point.x,position(lab,'Block').x-.025);
  assert.equal(blocked.sampleIntensity,0);
  assert.ok(lab.state.saved.ready);
  lab.toggleBlocker();
  const through=lab.trace();
  assert.equal(through.observation,null);
  assert.equal(through.rays.length,3);
  near(through.eyeIntensity,.38*lit.eyeIntensity,.01);
  near(through.sampleIntensity,.38*lit.sampleIntensity,.01);
  drag(lab,'Block',point(-.1,.32,.4));
  lab.aim('Lamp',Math.atan2(.55,1.8));
  const miss=run(lab);
  assert.equal(miss.message,'빛이 빗나감');
  assert.equal(miss.spots[0].id,'Back');
  near(miss.spots[0].point.z,-.53);
});

test('straight rays stop on successive gate faces and pass both level and tilted apertures',async t=>{
  const lab=await setup(t,'straight');
  for (let i=0;i<3;i++) {
    const blocked=lab.trace();
    assert.equal(blocked.spots[0].id,'Gate'+i);
    near(blocked.spots[0].point.x,(i-1)*.60-.0215);
    assert.ok(blocked.rays[0].to.distanceTo(blocked.spots[0].point)<1e-8);
    drag(lab,'Gate'+i,point((i-1)*.60,.48,0));
  }
  assert.equal(lab.trace().spots[0].id,'Screen');
  assert.ok(lab.state.saved.ready);
  lab.reset();
  const yaw=-3*rad,pitch=3.5*rad;
  drag(lab,'Lamp',point(-1.18,.39,-.085));
  lab.aim('Lamp',yaw,pitch);
  run(lab);
  // Independent line equation from the measured, pitched nozzle pose.
  const beam=lab.trace().rays[0], d=beam.to.clone().sub(beam.from).normalize();
  assert.ok(d.y>.045 && d.z>.04);
  for (let i=0;i<3;i++) {
    const x=(i-1)*.60,at=beam.from.clone().addScaledVector(d,(x-beam.from.x)/d.x);
    drag(lab,'Gate'+i,at);
  }
  assert.equal(lab.trace().spots[0].id,'Screen');
  assert.ok(lab.state.saved.ready);
  const gate=position(lab,'Gate1');
  const blocked=drag(lab,'Gate1',point(0,gate.y,gate.z+.10));
  assert.equal(blocked.spots[0].id,'Gate1');
  drag(lab,'Gate0',point(-.6,-1,0));
  assert.ok(position(lab,'Gate0').y>=.078+.23-.005);
});

test('a rotated mirror obeys vector reflection and rough cardboard scatters seven rays',async t=>{
  const lab=await setup(t,'reflection');
  assert.ok(lab.trace().normal);
  lab.aim('Mirror',8*rad);
  const o=run(lab);
  near(o.normal.dir.x,Math.sin(8*rad),.004);
  near(o.incidence,o.reflection,.001);
  const incoming=o.rays[0].to.clone().sub(o.rays[0].from).normalize();
  const outgoing=o.rays[1].to.clone().sub(o.rays[1].from).normalize();
  assert.ok(incoming.reflect(o.normal.dir).distanceTo(outgoing)<1e-5);
  const target=o.normal.point.clone().addScaledVector(outgoing,.45);
  drag(lab,'Target',target);
  assert.equal(lab.trace().spots[0].id,'Target');
  assert.ok(lab.state.saved.ready);
  lab.toggleSurface();
  const diffuse=lab.trace().rays.filter(ray=>ray.kind==='diffuse');
  assert.equal(diffuse.length,7);
  near(diffuse.reduce((sum,ray)=>sum+ray.intensity,0),1,1e-9);
  for (const i of [0,6]) near(diffuse[i].to.clone().sub(diffuse[i].from).angleTo(lab.trace().normal.dir)/rad,65,.001);
  lab.aim('Laser',-Math.PI/2);
  const miss=run(lab);
  assert.equal(miss.rays.length,1);
  assert.equal(miss.spots[0].id,'Boundary');
});

test('Snell and Fresnel use the selected indices, including matched media and both critical angles',async t=>{
  const lab=await setup(t,'refraction');
  function verify(n1,n2) {
    const o=lab.trace(),i=o.incidence*rad,r=o.refraction*rad;
    near(n1*Math.sin(i),n2*Math.sin(r),1e-6);
    const a=n1*Math.cos(i),b=n2*Math.cos(r),c=n1*Math.cos(r),d=n2*Math.cos(i);
    near(o.reflectance,(((a-b)/(a+b))**2+((c-d)/(c+d))**2)/2,1e-6);
    near(o.rays.filter(ray=>ray.kind!=='incident').reduce((sum,ray)=>sum+ray.intensity,0),1,1e-6);
    assert.equal(o.rays.filter(ray=>ray.kind==='reflected').length,n1===n2?0:1);
  }
  lab.aim('Laser',70*rad);
  run(lab);
  verify(1,1.33);
  assert.ok(lab.state.saved.entries[0]);
  lab.aim('Laser',40*rad);
  run(lab);
  verify(1,1.33);
  assert.ok(lab.state.saved.ready);
  lab.cycleMedium();
  verify(1,1.50);
  lab.cycleMedium();
  verify(1,1);
  lab.cycleMedium();
  const before=position(lab,'Laser');
  lab.toggleSide();
  near(position(lab,'Laser').z,before.z,1e-7);
  let crossingHeight;
  for (let i=0;i<240;i++) {
    lab.step();
    const p=position(lab,'Laser');
    if (Math.abs(p.z)<.06) crossingHeight=p.y;
  }
  assert.ok(crossingHeight>.46);
  assert.ok(position(lab,'Laser').z<-.15);
  for (const n of [1.33,1.50]) {
    const critical=Math.asin(1/n)/rad;
    for (const delta of [-2,2]) {
      lab.aim('Laser',-(90-critical-delta)*rad);
      const o=run(lab);
      near(o.criticalAngle,critical,.001);
      assert.equal(o.tir,delta>0);
      if (delta<0) verify(n,1);
      else {
        assert.equal(o.reflectance,1);
        assert.ok(o.message.includes('전반사 발생!'));
        assert.deepEqual(o.rays.map(ray=>ray.kind),['incident','reflected']);
        assert.ok(o.rays[1].to.z<0);
      }
    }
    lab.cycleMedium();
  }
});

test('rail optics measure the focal plane, inverse-area irradiance and a diverging virtual focus',async t=>{
  const lab=await setup(t,'lens');
  const before=lab.trace();
  assert.equal(before.rays.length,26);
  const focus=drag(lab,'Screen',point(.861,.42,0));
  near(focus.distance,.84,.003);
  assert.ok(focus.focused && focus.spotRadius<=.009);
  assert.ok(focus.irradiance>before.irradiance);
  assert.ok(lab.state.saved.ready);
  near(focus.spots[0].point.x,position(lab,'Screen').x-.021);
  const center=focus.spots[0].point;
  for (const ray of focus.rays.filter(r=>r.kind==='refracted')) assert.ok(ray.to.distanceTo(center)<.003);
  lab.toggleLens();
  const concave=lab.trace();
  assert.equal(concave.focused,false);
  near(concave.spotRadius,.34);
  const wider=drag(lab,'Screen',point(1.15,.42,0));
  assert.ok(wider.spotRadius>concave.spotRadius);
  near(wider.irradiance,1/wider.spotRadius**2,.001);
  drag(lab,'Screen',point(-.6,.42,0));
  assert.ok(position(lab,'Screen').x>.03);
  drag(lab,'Emitter',point(.65,.42,0));
  assert.ok(position(lab,'Emitter').x<0);
  drag(lab,'Screen',point(1.45,.42,0));
  assert.ok(position(lab,'Screen').x<=1.25);
});

test('release restores gravity, reset clears observations, and saved bench poses round-trip',async t=>{
  const lab=await setup(t,'visibility');
  lab.grab('Block');
  lab.move(point(.22,.72,.41));
  run(lab);
  lab.release();
  const resting=run(lab);
  assert.ok(resting.rays.length);
  const p=position(lab,'Block');
  near(p.y,.078+.24);
  near(p.z,.41);
  near(p.x,.22);
  lab.toggleBlocker();
  const saved=lab.state.saved;
  lab.reset(saved);
  near(position(lab,'Block').z,.41);
  assert.ok(lab.state.translucent);
  lab.reset();
  near(position(lab,'Block').z,-.4);
  assert.equal(lab.state.translucent,false);
  assert.deepEqual(lab.state.saved.entries,['','']);
});

test('the tank front arrests a pulled laser at the glass on either side',async t=>{
  const lab=await setup(t,'refraction');
  for (const side of [1,-1]) {
    if (side<0) {lab.toggleSide();run(lab,240);}
    lab.aim('Laser',side*Math.PI/2);
    run(lab);
    const p=position(lab,'Laser');
    lab.grab('Laser');
    lab.move(point(p.x,p.y,0));
    run(lab);
    // The target lies at the interface. The +X nozzle projects 15.05 cm from the origin.
    const clearance=side*position(lab,'Laser').z;
    assert.ok(clearance>.145 && clearance<.18,`laser clearance ${clearance}`);
    lab.release();
  }
});

test('a beam passing outside the gate frames can reach paper without earning the alignment entry',async t=>{
  const lab=await setup(t,'straight');
  for (let i=0;i<3;i++) drag(lab,'Gate'+i,point((i-1)*.6,.48,.42));
  assert.equal(lab.trace().spots[0].id,'Screen');
  assert.equal(lab.state.saved.ready,false);
});

test('a free blocker collides with the box back wall and can be drawn away again',async t=>{
  const lab=await setup(t,'visibility');
  lab.grab('Block');
  lab.move(point(.66,.42,.29));
  run(lab);
  lab.move(point(.66,.42,-.7));
  run(lab);
  const blocked=position(lab,'Block');
  near(blocked.z,-.53+.175,.012);
  lab.move(point(.66,.42,.34));
  run(lab);
  lab.release();
  assert.ok(position(lab,'Block').z>.3);
});

test('restoring an aperture keeps its fixed station and its adjustable depth and height',async t=>{
  const lab=await setup(t,'straight');
  lab.reset({heights:[.48,.48,.48],poses:{Gate1:point(1.38,.48,.12)}});
  near(position(lab,'Gate1').x,0);
  near(position(lab,'Gate1').y,.48);
  near(position(lab,'Gate1').z,.12);
  assert.equal(lab.trace().spots[0].id,'Gate1');
  assert.equal(lab.state.saved.ready,false);
  drag(lab,'Gate1',point(1.38,.48,0));
  assert.equal(lab.trace().spots[0].id,'Screen');
  assert.equal(lab.state.saved.ready,true);
});

test('reset during a lens pull clears pending credit and allows a fresh focal measurement',async t=>{
  const lab=await setup(t,'lens');
  lab.grab('Screen');
  lab.move(point(.861,.425,0));
  run(lab);
  assert.ok(lab.trace().focused);
  assert.equal(lab.state.saved.ready,false);
  lab.release();
  lab.reset();
  run(lab);
  near(position(lab,'Screen').x,.36);
  assert.deepEqual(lab.state.saved.entries,['']);
  assert.equal(lab.state.saved.ready,false);
  const retry=drag(lab,'Screen',point(.861,.425,0));
  near(retry.distance,.84);
  assert.ok(lab.state.saved.ready);
});
