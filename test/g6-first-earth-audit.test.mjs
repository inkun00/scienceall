import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as sky from '../app/physics/earthMotion.js';
import { position } from '../app/physics/solarSystem.js';
import { stars,starById,figures } from '../app/labs/schoolSkyCatalogue.js';
import { brightStar,polePoint,zenithPoint } from '../app/labs/g6SkyChart.js';
import * as s from '../app/physics/g6Term1BUnit3d.js';

test('the physical sky track passes through the computed solar path',()=>{
  const data=readFileSync(new URL('../public/models/g6-earth-sun-path.glb',import.meta.url));
  const {nodes}=JSON.parse(data.subarray(20,20+data.readUInt32LE(12)));
  const arc=nodes.filter(n=>Math.abs(n.scale?.[0]-.014)<1e-5 && Math.abs(n.scale[2]-.014)<1e-5);
  assert.equal(arc.length,40);
  for(const n of arc){
    const [x,y,z]=n.translation;
    assert.ok(Math.abs(z-(y-.1)*Math.tan(37*Math.PI/180))<1e-5);
    assert.ok(Math.abs(Math.hypot(x,y-.1,z)-.95)<.001);
  }
});
test('intermediate positions have an outward view but no false station',()=>{
  assert.equal(s.orbitView(.91,0),null);
  for(const degrees of [45,62,-45,90]){
    const a=degrees*Math.PI/180,x=Math.cos(a),z=-Math.sin(a);
    const view=s.orbitView(.65*x,.65*z);
    assert.ok(Math.abs(view.x*x+view.z*z-1)<1e-9);
    assert.equal(view.station,degrees===90?1:null);
  }
});
test('the tangent ray is a boundary on both sides, not deep night',()=>{
  assert.equal(s.dayPhase(90),'낮밤 경계');
  assert.equal(s.dayPhase(-90),'낮밤 경계');
  assert.equal(s.dayPhase(120),'밤');
  assert.equal(s.dayPhase(360),'낮');
});

const near=(a,b,tolerance=1e-7)=>assert.ok(Math.abs(a-b)<tolerance,a+' vs '+b);
function move(o,id,value,cancel=false){o.begin(id);o.setValue(value);o.finish(cancel);}
function release(o,x,z,cancel=false){
  o.begin('Earth');o.setEarth(x,z,.64);o.finish(cancel);
}
function fall(o){for(let i=0;i<70;i++)o.advance(1/120);}
test('the shadow follows the projection of a vertical rod for 14,911 time and height pairs',()=>{
  for(let minute=480;minute<=960;minute++)for(let h=10;h<=40;h++){
    const p=s.sunPath(minute/60,h/100),H=(minute-720)*Math.PI/720,lat=37*Math.PI/180;
    near(p.y,Math.cos(lat)*Math.cos(H));
    near(p.shadowX*100,h*Math.tan(H)/Math.cos(lat));
    near(p.shadowZ*100,-h*Math.tan(lat));
    near(p.length,h/100/Math.tan(p.altitude*Math.PI/180));
    assert.ok(p.length<.94);
  }
  assert.deepEqual([8,12,16].map(t=>sky.bearing(s.sunPath(t).shadowBearing)),['서북서','북','동북동']);
});
test('the north pole stays fixed, Polaris moves slightly, and the Big Dipper turns counterclockwise',()=>{
  const polaris=starById.get(11767),dubhe=starById.get(54061);
  near(90-polaris.dec,.7359);
  const before=polePoint(dubhe,0),after=polePoint(dubhe,3);
  assert.ok(before[0]*after[1]-before[1]*after[0]<0); // screen Y increases down
  const drift=star=>{
    const p=polePoint(star,6),q=polePoint(star,0);
    return Math.hypot(p[0]-q[0],p[1]-q[1]);
  };
  assert.ok(drift(polaris)>.01&&drift(polaris)<.03);
  assert.ok(drift(dubhe)>drift(polaris)*33);
  for(const id of ['UMa','Cas'])for(const hip of figures[id].flat()){
    const star=starById.get(hip);
    for(let t=0;t<=6;t+=.25)assert.ok(sky.horizon(star.ra,star.dec,sky.polarTime(t)).altitude>0);
  }
  near(sky.starAngle(86164.09/3600),360);
});
test('all 437 stars have finite projections and the east and north directions follow the chart legend',()=>{
  assert.equal(stars.length,437);
  for(const star of stars){
    for(const lst of [0,45,90,180,270]){
      const {east,north,up}=sky.horizon(star.ra,star.dec,lst);
      const [x,y]=zenithPoint(star,lst);
      near(Math.hypot(east,north,up),1);
      assert.ok(x*east<=1e-8&&y*north<=1e-8);
      near(Math.hypot(x,y),1-2*Math.asin(up)/Math.PI);
    }
  }
});
test('lamp power, incidence and latitude give distinct evidence',()=>{
  for(const latitude of [-65,0,37,65])for(let m=0;m<1440;m++){
    const v=sky.village(m/4,latitude);
    near(v.light,Math.max(0,-v.x));
    near(Math.hypot(v.x,v.y,v.z),1);
    assert.ok(v.phase==='낮밤 경계'||(v.phase==='낮')===(v.light>0));
  }
  const lab=sky.createObservatory('day-night');
  lab.control('lamp');move(lab,'Globe',720);lab.control('evidence');
  assert.deepEqual(lab.state.saved.entries,['','']);
  lab.control('lamp');move(lab,'Globe',360);
  assert.deepEqual(lab.state.saved.entries,['','']);
  move(lab,'Globe',720);move(lab,'Globe',0,true);
  assert.ok(!lab.state.saved.ready&&lab.state.p.value===720);
  move(lab,'Globe',0);assert.ok(lab.state.saved.ready);
  lab.control('parameter',37);assert.equal(lab.state.saved.mixed,true);
  move(lab,'Globe',720);assert.ok(lab.state.saved.ready);
});

test('the eccentric orbit agrees with the existing J2000 model, not a uniform calendar',()=>{
  const b=sky.earth;
  const v=Math.PI-b.peri;
  const E=2*Math.atan2(Math.sqrt(1-b.e)*Math.sin(v/2),Math.sqrt(1+b.e)*Math.cos(v/2));
  const spring=(E-b.e*Math.sin(E)-b.mean)*b.period/(Math.PI*2);
  for(let i=0;i<720;i++){
    const s=sky.seasonAt(i*.5);
    const [x,y,z]=position(b,spring+s.day);
    near(s.distance,Math.hypot(x,y,z),.001);
    near(-x/s.distance,s.x);near(-z/s.distance,s.z);
    near(sky.daysToLongitude(s.day),i*.5);
    assert.ok(s.seconds>490&&s.seconds<508);
    assert.ok(s.speed>29&&s.speed<31);
  }
  assert.ok(sky.seasonAt(90).day>b.period/4);
  for(const hour of [20,21,22,23,24])for(let i=0;i<4;i++)for(let t=-9;t<=9;t++){
    const s=sky.seasonAt(i*90+t,hour);
    assert.ok(brightStar(s).altitude>0&&s.solar.altitude<0);
    assert.equal(s.station,i);
  }
});
test('the diameter ratio and sight line remain physical across both zoom centres and all levels',()=>{
  for(let degrees=0;degrees<360;degrees+=15)for(const centre of ['sun','earth'])for(let i=0;i<=100;i++){
    const r=sky.solidScale(degrees,'scale',centre,i);
    near(r.sunRadius/r.earthRadius,sky.sun.radius/sky.earth.radius);
    near(Math.hypot(r.ex-r.sx,r.ez-r.sz)*r.unit,sky.seasonAt(degrees).distance,.001);
    if(centre==='earth'&&i>=7)near(Math.hypot(r.ex,r.ez),0);
  }
});
test('lift, park off-track, cancel, re-enter orbit and complete the seasons in reverse',()=>{
  let save;const lab=sky.createObservatory('orbit',{onChange:next=>save=next});
  lab.control('mode','bench');release(lab,0,0);assert.ok(lab.state.feedback);
  assert.ok(!lab.state.saved.entries.some(Boolean));
  release(lab,-1.14,.619);fall(lab);assert.ok(lab.state.p.off);
  lab.control('evidence');lab.control('value',90);assert.ok(!save.entries.some(Boolean));
  lab.control('mode','scale');lab.control('focus','sun');lab.control('zoom',68);
  const b=sky.createObservatory('orbit',{initialValue:save});
  assert.equal(b.state.p.zoom,68);b.control('mode','bench');assert.ok(b.state.p.off);
  release(b,0,-.66,true);assert.ok(b.state.p.off);
  for(let k=3;k>=0;k--){
    const {x,z}=sky.benchPoint(90*k);release(b,x,z);
    assert.ok(!b.state.saved.entries[k]);
    fall(b);assert.ok(b.state.saved.entries[k]);
  }
  assert.ok(b.state.saved.ready);
  b.control('parameter',24);assert.ok(b.state.saved.mixed&&!b.state.saved.ready);
  b.control('parameter',21);assert.ok(b.state.saved.ready);
  b.reposition();assert.ok(b.state.saved.ready);assert.equal(b.state.p.mode,'space');
  b.reset();assert.ok(!b.state.saved.entries.some(Boolean));
});
test('the last valid instrument state survives, a preview is uncommitted and inconsistent probes cannot complete',()=>{
  for(const q of Object.keys(sky.skyTargets)){
    let save;
    const lab=sky.createObservatory(q,{onChange:next=>{save=structuredClone(next);}});
    const targets=sky.skyTargets[q],v=save.skySetup.value;
    lab.begin('Scale');lab.preview('value',targets.at(-1));
    assert.equal(save.skySetup.value,v);lab.finish(true);
    assert.ok(!save.entries.some(Boolean));assert.equal(save.skySetup.value,v);
    for(const n of targets.slice().reverse())lab.control('value',n);
    assert.equal(s.record(q,save).ready,true);
    const restored=sky.createObservatory(q,{initialValue:save});
    assert.deepEqual(restored.state.p,lab.state.p);
    assert.equal(restored.state.saved.ready,true);
    save.entries[0]='invented';assert.equal(s.record(q,save).ready,false);
    save.observations[0]=[1,1000];assert.ok(!s.record(q,save).ready);
  }
});
