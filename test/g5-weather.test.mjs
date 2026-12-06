import test from 'node:test';
import assert from 'node:assert/strict';
import * as w from '../app/physics/g5Weather.js';

const sea='sea-breeze', dew='dew-fog-cloud', map='pressure-map', station='station';
test('cancelled taps, interrupted drags and missed drops preserve every tool',()=>{
  for(const [q,tools] of Object.entries(w.parts)) for(const id of tools){
    const s=w.restore(q).scene, point={x:w.positions(q)[0],z:w.centerZ};
    assert.ok(w.drop(q,s,id,point,false,false));
    const before={...s};
    for(const tap of [false,true]) assert.equal(w.drop(q,s,id,{...point,x:0},tap,true),false);
    assert.equal(w.drop(q,s,id,{x:1.4,z:-.2},false,false),false);
    assert.deepEqual(s,before);
  }
});
test('interrupting a station window clears the gauge and restarts the same hour',()=>{
  const s=w.restore(station).scene;
  const move=(id,x)=>w.drop(station,s,id,{x,z:w.centerZ},false,false);
  w.meters.forEach(id=>move(id,0));
  run(station,s,3);
  assert.ok(w.rainfall(s)>0);
  move('Wind',.91);
  assert.equal(run(station,s),-1);
  assert.equal(w.rainfall(s),0);
  move('Wind',0);
  assert.equal(run(station,s,2),-1);
  assert.equal(run(station,s),1);
});
function run(q,s,seconds=8) {
  for(let i=0;i<seconds*60;i++) w.advance(q,s,1/60);
  return w.slot(q,s);
}
test('lamp position and partial shade affect incident light independently',()=>{
  const s=w.restore(sea).scene;
  s.Shade=0;run(sea,s);s.Shade=2;
  assert.equal(run(sea,s),-1);
  assert.equal(s.land,s.sea);
  s.on=true;s.Lamp=-.65;
  assert.ok(w.light(s,-.65)>w.light(s,.65));
  s.Lamp=0;s.Shade=-.65;
  assert.ok(w.light(s,-.65)>0 && w.light(s,-.65)<w.light(s,.65));
});
test('equal heating and subsequent cooling pass through calm before reversal',()=>{
  for(const screen of [false,true]){
    let r=w.restore(sea);r.scene.on=true;
    assert.equal(run(sea,r.scene,4),0);
    r=w.capture(sea,r);
    const s=r.scene, before=w.flow(s);
    if(screen)s.Shade=0;else s.on=false;
    run(sea,s,.2);assert.ok(before<w.flow(s)&&w.flow(s)<0);
    let calm=false;
    for(let i=0;i<600;i++){w.advance(sea,s,1/60);calm ||= w.flow(s)===0}
    assert.ok(calm&&w.flow(s)>0);
    assert.ok(w.capture(sea,r).ready);
    assert.ok(!w.capture(sea,{...w.restore(sea),scene:s}).samples[1]);
  }
});
test('same cup, three cooling and moisture conditions, delayed growth and evaporation',()=>{
  const s={...w.restore(dew).scene,Parcel:0,Ice:0};
  assert.equal(w.air(s).point.toFixed(1),'9.5');
  assert.equal(run(dew,s),0);assert.equal(s.drops,0);
  s.Wet=0;
  assert.equal(w.air(s).point.toFixed(1),'18.4');
  assert.equal(run(dew,s,.1),-1);
  assert.equal(run(dew,s),1);assert.equal(s.t,14);
  assert.match(w.reading(dew,s)[2],/22 °C · 맑음/);
  s.weak=true;assert.equal(run(dew,s),0);assert.equal(s.t,20);assert.equal(s.drops,0);
});
test('air itself must cool for fog and cloud',()=>{
  for(const i of [1,2]){
    const s={...w.restore(dew).scene,Parcel:i,Wet:i,Ice:0};
    assert.equal(run(dew,s),-1);assert.equal(s.drops,0);
    s.Ice=i;assert.equal(run(dew,s),i+1);
  }
});
test('both pressures allow clear or cloudy skies depending on moisture and motion',()=>{
  let r=w.restore(map);
  for(const i of [1,0]){
    const s={...r.scene,Barometer:i,Lift:i,down:false,Wet:-1};
    assert.equal(run(map,s),i*2);
    r=w.capture(map,{...r,scene:s});
    s.Wet=i;assert.equal(run(map,s),i*2+1);
    r=w.capture(map,{...r,scene:s});
    s.down=true;assert.equal(run(map,s),i*2);
  }
  assert.ok(r.ready);
  assert.deepEqual(w.restore(map,JSON.parse(JSON.stringify(r))),r);
  assert.equal(r.scene.Barometer,0);
});
test('split sites, elevated sensors and partial windows cannot form fair station samples',()=>{
  let r=w.restore(station);
  for(const id of w.meters)for(let i=0;i<3;i++){
    const s={...w.restore(station).scene,[id]:i};
    run(station,s);r=w.capture(station,{...r,scene:s});
  }
  assert.ok(!r.entries.some(Boolean));
  for(const i of [2,1,0]){
    const s={Thermo:i,Wind:i,Rain:i,raised:2,minutes:0};
    assert.equal(run(station,s),-1);
    s.raised=s.minutes=0;
    assert.equal(run(station,s,2),-1);
    const halfway=w.rainfall(s);
    assert.equal(run(station,s),i);
    assert.ok(halfway>0&&halfway<w.rainfall(s));
    if(i===1)assert.deepEqual(w.wind(s),{speed:3.1,dx:1,dz:0});
    r=w.capture(station,{...r,scene:s});
  }
  assert.ok(r.ready);
  assert.match(r.entries[8],/09:00–10:00 · 0.5 m · 0.80 mm/);
  r.samples[1].raised=1;
  assert.ok(!w.restore(station,r).ready);
});
test('old strings remain readable, never unlock, and corrupt scenes reset safely',()=>{
  for(const q of Object.keys(w.lessons)){
    const entries=w.lessons[q][2].map(()=>'이전 관찰');
    const r=w.restore(q,{experiment:q,entries,ready:true});
    assert.deepEqual(r.legacy,entries);
    assert.ok(!r.ready);
    const bad={...r,entries,samples:entries,ready:true,scene:{...r.scene,bad:NaN}};
    assert.deepEqual(w.restore(q,bad),r);
  }
});
