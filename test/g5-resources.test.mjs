import test from 'node:test';
import assert from 'node:assert/strict';
import * as s from '../app/physics/g5Term2BUnit3d.js';

test('10 minute cut-off, interrupted runs and depletion conserve fuel and energy',()=>{
  const t=s.resourceTrial();
  s.generate(t,0,200);
  s.generate(t,-1,900);
  assert.equal(t.mg,39600);
  s.generate(t,1,300);
  t.night=true;
  assert.equal(s.generate(t,1,600),0);
  assert.equal(t.total,500);
  t.night=false;
  s.generate(t,1,900);
  assert.equal(t.seconds,600);
  assert.equal(t.total,1100);
  for(let i=0;i<33;i++) {
    s.generate(t,-1,1);
    s.generate(t,0,700);
    assert.equal(t.seconds,600);
  }
  assert.equal(t.mg,0);
  assert.equal(s.generatorEntry(t),'10분 · 3.33 Wh · 연료 1.200 → 0.000 g');
  s.generate(t,-1,1);
  assert.equal(s.generate(t,0,600),0);
  assert.equal(t.seconds,0);
  assert.equal(t.total,20900);
  const short={...s.resourceTrial(),mg:1198};
  s.generate(short,0,600);
  assert.equal(short.seconds,599);
  assert.equal(short.mg,0);
  assert.equal(s.generatorEntry(short),null);
});

test('site readings use incident light and local wind, only like conditions qualify',()=>{
  const t=s.resourceTrial();
  const sun=s.siteReading(0,false,t);
  assert.equal(sun.input,850);
  assert.ok(sun.compare);
  t.turned=true;
  assert.ok(s.siteReading(0,false,t).watts<sun.watts);
  assert.ok(!s.siteReading(0,false,t).compare);
  assert.equal(s.siteReading(1,true,t).watts,56);
  t.night=true;
  assert.equal(s.siteReading(0,false,t).watts,0);
  assert.ok(!s.siteReading(1,true,t).compare);
  assert.ok(s.siteReading(0,true,t).watts>s.siteReading(1,true,t).watts);
});

test('each completed box consumes one available item or two wood units, in either order',()=>{
  for(const first of [0,4,7,10]){
    const t=s.resourceTrial();
    for(let i=0;i<first;i++) s.feedBox(t,'Timber');
    for(let i=0;i<20;i++) s.feedBox(t,'Used');
    assert.equal(t.old,Math.min(6,10-first));
    assert.equal(t.made,first);
    s.feedBox(t,null);
    for(let i=0;i<20;i++) s.feedBox(t,'Timber');
    assert.equal(t.made+t.old,10);
    assert.equal(s.boxEntry(t)!==null,first!==7);
  }
});

test('only simultaneous powered service accumulates, removing one bulb keeps the other powered',()=>{
  const t=s.resourceTrial();
  s.lightTime(t,true,900);
  assert.equal(t.seconds,0);
  t.power=true;
  s.lightTime(t,true,1200);
  s.lightTime(t,false,3600);
  assert.equal(t.seconds,1200);
  assert.ok(t.power);
  s.lightTime(t,[true,false],300);
  assert.deepEqual(t.lampTime,[1500,1200]);
  assert.equal(t.seconds,1200);
  s.lightTime(t,true,3000);
  assert.equal(t.seconds,3600);
  assert.ok(!t.power);
});

test('valid historical readings survive and unverifiable readings cannot unlock a comparison',()=>{
  const old=['상자 10/10개 · 새 목재 20단위 · 절약 0단위','상자 10/10개 · 새 목재 8단위 · 절약 12단위'];
  const a=s.record('reuse',{entries:old,ready:true});
  assert.ok(!a.ready && a.entries[0] && a.legacy.includes(old[1]));
  assert.deepEqual(s.record('reuse',a),a);
  const repaired=s.record('reuse',{...a,entries:[a.entries[0],s.boxEntry({old:6,made:4})]});
  assert.ok(repaired.ready);
  assert.deepEqual(repaired.legacy,a.legacy);
  const entries=['10분 · 3.33 Wh · 연료 40.0 → 38.8 g','10분 · 3.33 Wh · 햇빛 계속 공급'];
  assert.ok(s.record('resource-stocks',{entries}).ready);
  entries[0]='10분 · 0.00 Wh · 연료 0.0 → 0.0 g';
  assert.ok(!s.record('resource-stocks',{entries,ready:true}).ready);
  assert.ok(s.record('efficient-home',{entries:['800 lm · 9 W · 9 Wh','800 lm · 60 W · 60 Wh']}).ready);
  assert.ok(s.record('renewable-site',{entries:['61.2 W','51.8 W','9.4 W','4.9 W','56.0 W','0.6 W']}).ready);
  assert.ok(!s.record('renewable-site',{entries:Array(6).fill('61.2 W'),ready:true}).ready);
});

test('variable load conserves joules and grams while restarting only comparable runs',()=>{
  const t=s.resourceTrial();
  for (let i=0;i<600;i++)s.generate(t,0,1,7);
  assert.equal(s.generatorEntry(t),null);
  assert.ok(Math.abs(t.mg-39580)<1e-6);
  assert.equal(t.workJ,4200);
  s.generate(t,0,300,20);
  assert.equal(t.seconds,300);
  s.generate(t,1,100,14);
  assert.equal(t.energyJ,11600);
  assert.equal(t.workJ,1400);
  assert.ok(Math.abs(t.mg-38980)<1e-6);
  t.night=true;
  s.generate(t,1,400,20);
  assert.equal(t.seconds,0);
  assert.equal(t.energyJ,11600);
  s.generate(t,0,600,20);
  assert.equal(s.generatorEntry(t),'10분 · 3.33 Wh · 연료 38.980 → 37.780 g');
  const last={...s.resourceTrial(),mg:21.7};
  s.generate(last,0,800,7);
  assert.equal(last.mg,0);
  assert.ok(Math.abs(last.energyJ-217)<1e-6);
  assert.equal(s.generatorEntry(last),null);
});
test('a full panel turn follows the dot product, only a normal reading counts',()=>{
  const t=s.resourceTrial();
  for(let yaw=-360;yaw<=360;yaw++){
    t.yaw=yaw;
    const {watts,compare}=s.siteReading(0,false,t);
    const d=Math.sin(.38),c=Math.cos(.38);
    assert.ok(Math.abs(watts-61.2*(d*d*Math.cos(yaw*Math.PI/180)+c*c))<1e-10);
    assert.equal(compare,yaw%360===0);
  }
  assert.ok(Math.abs(s.panelFactor(180)-Math.cos(.76))<1e-10);
});
test('airflow power stays within available wind energy, reaches rated power and cuts out',()=>{
  const speed=v=>s.sitePower({wind:v},true);
  assert.ok(s.rotor.cp<16/27);
  for(let v=0;v<40;v+=.1)assert.ok(speed(v)<=.5*1.2*.4*v**3*16/27+1e-8);
  assert.equal(speed(1.9),0);
  assert.ok(speed(2)>0);
  assert.ok(Math.abs(speed(4)/speed(2)-8)<1e-6);
  assert.equal(speed(10),speed(24));
  assert.equal(speed(25),0);
  const t=s.resourceTrial();t.offset=16;
  assert.equal(s.siteReading(1,true,t).compare,false);
  assert.equal(s.siteReading(1,true,t).watts,0);
  assert.ok(s.siteReading(1,false,t).compare);
  const a=s.rotorStep(0,9,.4);
  assert.ok(a>0&&a<14.4);
  assert.ok(s.rotorStep(a,0,1)<a);
});
test('a loose screw base cannot power the lamp, and a removed lamp keeps its own energy',()=>{
  const t=s.resourceTrial();
  t.power=true;
  assert.ok(!s.socketContact(-1,2)&&!s.socketContact(0,1.99));
  assert.ok(s.socketHeight(2)<s.socketHeight(1));
  for(let n=0;n<=8;n++)s.lightTime(t,[s.socketContact(1,n/4),s.socketContact(0,2)],120);
  assert.equal(t.seconds,120);
  assert.deepEqual(t.lampTime,[120,1080]);
  s.lightTime(t,[true,false],240);
  s.lightTime(t,true,3600);
  assert.equal(t.seconds,3600);
  assert.deepEqual(t.lampTime,[3840,4560]);
  assert.equal(t.power,false);
  assert.equal(s.lighting(true,3840).wh,9.6);
});
test('feeding is limited by remaining raw stock and order size for every sequence',()=>{
  for(let bits=0;bits<1024;bits++){
    const t=s.resourceTrial();
    for(let i=0;i<10;i++){
      const id=(bits>>i)&1?'Used':'Timber';
      s.feedBox(t,id);
      assert.equal(2*s.boxSupply(t,'Timber')+2*t.made,20);
      assert.equal(s.boxSupply(t,'Used')+t.old,6);
      assert.ok(t.old<=6&&t.old+t.made<=10);
    }
    assert.equal(Boolean(s.boxEntry(t)),t.old+t.made===10&&(t.old===6||t.old===0));
  }
});
