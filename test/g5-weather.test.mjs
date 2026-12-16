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

test('one collector runs independently and reads catch, water column and rain depth',()=>{
  const s=w.restore(station).scene,point={x:.91,z:w.centerZ};
  w.drop(station,s,'Rain',point,false);
  run(station,s,2.5);
  assert.ok(Math.abs(w.timeFor(s,'Rain')-30)<1e-8);
  assert.equal(s.minutes,0);
  w.drop(station,s,'Wind',{...point,x:0},false);
  run(station,s,2.5);
  assert.ok(Math.abs(w.timeFor(s,'Wind')-30)<1e-8);
  const {mm,ml,depthMm}=w.rainGauge(s);
  assert.equal(mm,.8);
  assert.equal(depthMm,8);
  assert.ok(Math.abs(ml-25.9434)<.005);
  assert.equal(w.slot(station,s),-1);
  assert.match(w.reading(station,s).join('|'),/10:00 강가 우량계/);
  w.drop(station,s,'Wind',point,false);
  w.drop(station,s,'Thermo',point,false);
  assert.equal(w.rainGauge(s).ml,0);
  assert.equal(run(station,s),2);
  w.adjust(station,s,'Rain',1);
  assert.equal(w.height(s,2),1.5);
  assert.equal(run(station,s),-1);
  w.adjust(station,s,'Rain',-1);
  assert.equal(w.timeFor(s,'Rain'),0);
  assert.equal(run(station,s),2);
});
test('expanding air follows dry Poisson relation and only condensed mass makes clouds',()=>{
  for(const i of [0,1])for(const f of [-1,-.75,0,.35,.95,1]){
    const s={...w.restore(map).scene,Barometer:i,Lift:i,Wet:i};
    if(f!==1)w.adjust(map,s,'Lift',f-1);
    run(map,s);
    const a=w.air(s);
    assert.ok(Math.abs(a.p*Math.pow(a.volume,1.4)-w.ambient[i])<.0001);
    assert.equal(a.up,f>0);
    assert.equal(a.excess>0,a.threshold>s.t);
    assert.ok(a.point<=s.t+1e-7);
    assert.equal(a.excess>0,s.drops>0);
    assert.equal(a.ground,w.ambient[i]);
    if(f===1)assert.ok(a.excess>2&&a.excess<4);
    if(f===-1)assert.equal(s.t,26);
    if(f===0)assert.equal(s.t,22);
  }
});
test('partial thermal sleeve and sponge saturation independently control condensation',()=>{
  const s={...w.restore(dew).scene,Parcel:2,Wet:2,Ice:2};
  w.adjust(dew,s,'Ice',-.5);
  assert.equal(run(dew,s),3);
  assert.equal(s.t,18);
  w.adjust(dew,s,'Wet',-.4);
  assert.equal(run(dew,s),-1);
  assert.equal(w.air(s).rh,66);
  assert.equal(w.air(s).excess,0);
  w.adjust(dew,s,'Ice',1);
  assert.equal(run(dew,s),3);
  assert.equal(s.t,14);
  assert.equal(w.adjust(dew,s,'Ice',NaN),false);
});
test('lamp travel does not change power, and genuine early warming allows cooling first',()=>{
  let r=w.restore(sea);
  for(const x of [.55,0]){
    w.drop(sea,r.scene,'Lamp',{x,z:w.centerZ},false);
    assert.equal(w.light(r.scene,-.65),0);
    assert.equal(r.scene.on,false);
  }
  w.drop(sea,r.scene,'Lamp',{x:0,z:w.centerZ},true);
  const max=w.light(r.scene,-.65);
  w.adjust(sea,r.scene,'Lamp',-.5);
  assert.equal(w.light(r.scene,-.65),max/2);
  w.adjust(sea,r.scene,'Lamp',1);
  assert.equal(run(sea,r.scene,2.8),-1);
  assert.equal(w.warmPair(r.scene),true);
  r.warming={...r.scene};
  r.scene.on=false;
  assert.equal(run(sea,r.scene,10),1);
  r=w.restore(sea,w.capture(sea,r));
  assert.ok(r.samples[1]&&!r.samples[0]);
  assert.ok(!w.restore(sea,{...r,warming:{...r.warming,on:false}}).samples[1]);
  r.scene.on=true;
  run(sea,r.scene);
  assert.ok(w.capture(sea,r).ready);
});
test('bad time, moisture, piston and power values do not survive a reload',()=>{
  for(const [q,key] of [[sea,'power'],[map,'stroke'],[dew,'damp'],[station,'RainTime']]){
    const s=w.restore(q);s.scene[key]=91;
    assert.deepEqual(w.restore(q,s),w.restore(q));
  }
});

test('close view readout follows the selected meter and its own clock',()=>{
  const s={...w.restore(station).scene,Thermo:0,Wind:1,Rain:2,ThermoTime:60,WindTime:30,RainTime:0};
  assert.equal(w.stationDisplay(s,0),'10:00 · 23.0 °C · 69%');
  assert.equal(w.stationDisplay(s,1),'09:30 · 서풍 → 2.8 m/s');
  assert.equal(w.stationDisplay(s,2),'09:00 · 강수 0.00 mm · 0.0 mL');
  s.Rain=-1;
  assert.match(w.stationDisplay(s,2),/우량계 · 관측할/);
});
test('room humidity belongs to air above a cold lid, fog and rising cloud readings use remaining vapour',()=>{
  for(const [q,sites] of [[map,[0,1]],[dew,[0,1,2]]])for(const i of sites){
    const s=q===map?{...w.restore(q).scene,Barometer:i,Lift:i,Wet:i}:
      {...w.restore(q).scene,Parcel:i,Ice:i,Wet:i};
    run(q,s);
    const a=w.air(s);
    assert.equal(a.rh,80);
    assert.ok(a.excess>2);
    const surface=q===dew&&i===0;
    assert.equal(a.point.toFixed(1),surface?'18.4':'14.0');
    assert.equal(a.gasT,surface?22:14);
    assert.equal(Math.round(a.nowRh),surface?80:100);
    assert.ok(Math.abs(w.ratio(a.p,w.saturation(a.point))-a.remaining)<1e-9);
    assert.ok(Math.abs(a.remaining+(surface?0:a.excess)-a.initial)<1e-9);
    if(!surface)assert.equal(a.point.toFixed(1),'14.0');
    assert.match(w.reading(q,s).join('|'),surface?/주변 공기 22 °C/:/습도 80% → 100%/);
    if(q===map){
      s.down=true;run(q,s);
      const b=w.air(s);
      assert.equal(b.excess,0);assert.ok(b.nowRh<80);
      assert.ok(b.point<b.gasT);
    }
  }
});
