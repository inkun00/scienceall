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
