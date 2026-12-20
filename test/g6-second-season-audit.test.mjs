import test from 'node:test';
import assert from 'node:assert/strict';
import * as a from '../app/physics/seasonBench.js';
import {clockLabel,sunPath} from '../app/physics/earthMotion.js';
import {record,radiantTrial,heatPlateStep,heatingBeam} from '../app/physics/g6Term2AUnit3d.js';

const near=(x,y,t=1e-8)=>assert.ok(Math.abs(x-y)<t,x+' vs '+y);
const {sin,cos,tan}=Math,r=a.degree;
const drop=(lab,id,x,z,y=.25)=>{
  assert.ok(lab.begin(id));lab.move(x,z,y);lab.finish();
  for(let i=0;i<60;i++)lab.advance(1/100);
};
const to=(lab,id,k)=>{const {x,z}=a.station(k);drop(lab,id,x,z);};
const cursor=lab=>{
  const m=a.measure(lab.state.p);
  assert.ok(lab.begin('Cursor'));
  lab.handleRuler(m.shadowX,m.shadowZ);lab.finish();
};
test('01: the gnomon needs a real radial and azimuth reading, reversible conditions and measured evidence',()=>{
  for(let minute=480;minute<=960;minute++)for(let h=10;h<=40;h++){
    const p={value:minute,parameter:h};
    const s=sunPath(minute/60,h/100);
    a.slideRuler(p,s.shadowX,s.shadowZ);
    const m=a.measure(p);
    assert.ok(m.aligned&&m.gap<=.1);
    near(p.radius*tan(m.calculated*r),h);
    near(m.calculated,s.altitude,.25);
  }
  let last;
  const q='solar-shadow',lab=a.makeSeasonTrial(q,{onChange:x=>last=x});
  lab.operate('observe');assert.ok(!last.entries[0]);
  lab.begin('Cursor');lab.handleRuler(.25,.15);lab.finish(true);
  near(lab.state.p.radius,64);
  for(const [t,h] of [[960,30],[480,32],[720,30]]){
    lab.operate('value',t);lab.operate('parameter',h);cursor(lab);
  }
  assert.ok(last.mixed&&!last.ready);
  lab.operate('value',480);cursor(lab);
  assert.equal(last.ready,false);
  lab.operate('value',840);cursor(lab);
  assert.match(last.entries[2],/예시 기온 27.0 °C/);
  assert.ok(a.airC(840)>a.airC(720)&&a.airC(840)>a.airC(960));
  const legacy={entries:[0,1,3].map(i=>last.entries[i].split(' · 예시')[0]),measurements:[0,1,3].map(i=>last.measurements[i])};
  assert.deepEqual(record(q,legacy).entries,last.entries.map((entry,i)=>i===2?'':entry));
  assert.ok(last.ready);
  lab.operate('value',743);lab.begin('Rod');lab.preview('parameter',13);lab.finish(true);
  const again=a.makeSeasonTrial(q,{initialValue:last});
  near(again.state.p.parameter,30);near(again.state.p.value,743);
  assert.ok(again.state.saved.ready);
  last.measurements[0]={...last.measurements[0],azimuth:11};
  assert.ok(!record(q,last).ready);
  again.reset();assert.ok(!again.state.saved.entries.some(Boolean));
});
test('02: hours above the horizon, declination and local solar noon also at negative tilts and at high latitudes',()=>{
  for(let lat=-80;lat<=80;lat+=5)for(let tilt=-35;tilt<=35;tilt+=5)for(let k=0;k<72;k++){
    const u=sin(k*5*r);
    const s=a.daylight(lat,tilt,u);
    near(s.daylight+a.daylight(lat,tilt,-u).daylight,24,.00001);
    near(s.elevation,s.altitude,.00001);
    if(!s.phase){
      near(a.daylight(lat,tilt,u,s.rise).elevation,0,.00001);
      near(a.daylight(lat,tilt,u,s.set).elevation,0,.00001);
    }
    const angle=a.longitudeAtNoon(u,cos(k*5*r),tilt);
    const x=cos(lat*r)*cos(angle)*cos(tilt*r)+sin(lat*r)*sin(tilt*r);
    const z=-cos(lat*r)*sin(angle);
    near(x*u+z*cos(k*5*r),sin(s.altitude*r));
  }
  const summer=a.daylight(37.5,23.5,1);
  assert.deepEqual([clockLabel(summer.riseMinute),clockLabel(summer.setMinute),summer.minutes],['04:42','19:18',876]);
  assert.equal(a.daylight(-80,23.5,1).phase,'극야');
  assert.equal(a.daylight(80,23.5,1).phase,'백야');
});
test('03: station order, submeridian exploration, off-ring parking, collisions and recovery during a fall',()=>{
  let last;
  const q='daylength',lab=a.makeSeasonTrial(q,{onChange:x=>last=x});
  lab.operate('light');to(lab,'Earth',1);assert.ok(!last.entries[1]);
  lab.operate('light');lab.operate('latitude',-30);lab.operate('observe');assert.ok(!last.entries[1]);
  lab.operate('latitude',37.5);assert.ok(last.entries[1]);
  const s=a.station(0);
  lab.begin('Earth');lab.move(s.x,s.z,.66);lab.finish();
  assert.ok(!last.entries[0]&&lab.state.falling);
  lab.advance(.06);const y=lab.state.height;
  lab.begin('Earth');lab.move(-.6,-.2,.8);lab.finish(true);near(lab.state.height,y);
  lab.advance(.09);assert.ok(!last.entries[0]);
  for(let i=0;i<5;i++)lab.advance(.1);
  assert.ok(last.entries[0]);
  drop(lab,'Earth',0,a.Z);near(lab.state.p.items[0].z,s.z);
  drop(lab,'Earth',.4,.17);near(last.seasonSetup.items[0].z,.17);
  assert.equal(a.solarReading(lab.state.p),null);
  to(lab,'Earth',3);to(lab,'Earth',2);
  assert.ok(last.ready);lab.reposition();assert.ok(last.ready);
  assert.ok(!record(q,{entries:last.entries}).ready);
});
test('04: the tilt, not the name of the globe, determines which comparison is recorded',()=>{
  const q='axis-tilt',lab=a.makeSeasonTrial(q);
  to(lab,'Straight',3);
  to(lab,'Tilted',3);
  near(lab.state.p.items[0].x,-1.091);
  assert.deepEqual(lab.state.saved.entries.map(Boolean),[false,false,false,true]);
  lab.operate('select',1);lab.operate('tilt',23.5);
  to(lab,'Straight',1);lab.operate('tilt',0);
  assert.ok(lab.state.saved.ready);
  const other={...lab.state.saved,seasonSetup:lab.state.p};
  assert.ok(a.makeSeasonTrial(q,{initialValue:other}).state.saved.ready);
  const samples=other.measurements.slice();
  for(const changes of [{latitude:45},{station:2},{lit:false},{tilt:24}]){
    assert.ok(!record(q,{...other,measurements:[{...samples[0],...changes},...samples.slice(1)]}).ready);
  }
});
test('05: lamp travel, thermal memory, rollback with running clock, equal-duration evidence and replacement plates',()=>{
  let state;
  const h=radiantTrial(null,x=>state=x);
  h.operate('plate',1);h.operate('power');
  h.advance(1);h.begin('Lamp');h.aim(8,.7);
  assert.equal(h.state.reading.irradiance,0);
  h.advance(.25);h.finish(true);h.advance(1);h.operate('power');
  const t=state.heat.reference;
  near(t.elapsed,2.25);near(t.end,heatPlateStep(20,heatingBeam(55).irradiance,2.25));
  h.operate('plate',0);h.operate('angle',25);h.operate('rate',0);
  h.operate('power');h.advance(3);near(h.state.elapsed,0);
  h.operate('rate',2);h.advance(1.5);assert.ok(h.state.sampleReady);
  h.operate('power');assert.ok(state.ready);
  near(state.heat.matched.elapsed,t.elapsed);
  near(state.heat.matched.end,heatPlateStep(20,heatingBeam(25).irradiance,2.25));
  h.operate('new');assert.ok(state.ready);assert.deepEqual(state.heat.temperatures,[20,20]);
  const forged={...state.heat,reference:{...t,end:21}};
  assert.ok(!record('heating-angle',{heat:forged}).ready);
  h.operate('clear');assert.ok(!state.ready);
  h.begin('Lamp');h.aim(100,.86);h.finish();assert.ok(!state.heat.aligned);
  const restored=radiantTrial(state);
  assert.ok(!restored.state.power&&!restored.state.arm.aligned);
  restored.operate('match');assert.ok(restored.state.arm.aligned);
});

test('06: both exact tangencies have no pair of crossings, north and south on either side of the equator',()=>{
  for(let i=20;i<=70;i++)for(let side of [-1,1])for(let tilt of [-i/2,i/2]){
    const lat=side*(90-i/2),always=lat*tilt>0;
    const s=a.daylight(lat,tilt,1);
    assert.ok(s.phase.includes(always?'자정':'정오'));
    assert.equal(s.daylight,always?24:0);
    near(a.daylight(lat,tilt,1,always?0:720).incidence,0);
    assert.equal(a.daylight(lat-side*.0001,tilt,1).phase,'');
    assert.equal(a.daylight(lat+side*.0001,tilt,1).phase,always?'백야':'극야');
    assert.equal(s.meridian,lat>0?'남중 고도':'정오 고도(북쪽)');
  }
  assert.equal(a.daylight(0,0,0).meridian,'정오 고도');
});
test('07: legacy hundredths at one span are accepted only when they match the thermal prediction',()=>{
  const ref={plate:0,angle:30,start:20,elapsed:3,end:22.65};
  const m={plate:1,angle:90,start:20,elapsed:3,end:25.3};
  const report=(t)=>record('heating-angle',{heat:{reference:ref,matched:t}});
  assert.ok(report(m).ready);
  assert.ok(report({...m,distance:1}).ready);
  assert.ok(!report({...m,distance:1.01}).ready);
  assert.ok(!report({...m,end:25.31}).ready);
  assert.ok(!report({...m,end:25.299}).ready);
});
