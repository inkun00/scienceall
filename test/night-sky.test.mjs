import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {signalPath,innerOrbit,bodies,position,lightSpeed} from '../app/physics/solarSystem.js';
import {phaseAt,northStars,extendPointers,guideAngle,sightError,validPlan,record} from '../app/physics/g4Term2AUnit3d.js';
import {altitude,lunarPoint,lunarSites,patchSize,reliefPoint,underLoupe} from '../app/physics/lunarTerrain.js';

for(const [id,site] of Object.entries(lunarSites))test('LOLA relief for '+id+' preserves centre, direction, units, extent and scale',()=>{
  const grid=readFileSync(new URL('../public/art/solar/'+id+'.i16',import.meta.url));
  assert.equal(grid.length,site.n*site.n*2);
  const values=new Int16Array(grid.buffer,grid.byteOffset,grid.length/2);
  const {lat,lon}=lunarPoint(site,.5,.5);
  assert.ok(Math.abs(lat-site.lat)<1e-8&&Math.abs(lon-site.lon)<1e-8);
  assert.ok(lunarPoint(site,.45,.5).lon<lon);
  assert.ok(lunarPoint(site,.5,.45).lat>lat);
  assert.equal(altitude(site,values,.5,.5),values[(values.length-1)/2]/2000);
  assert.ok(values.every(v=>Math.abs(v)<25000));
  const heights=Array.from(values,v=>v/2000);
  assert.ok(Math.max(...heights)-Math.min(...heights)>3);
  const center={x:0,z:0};
  assert.ok(underLoupe(center,center,site).inside);
  assert.ok(!underLoupe({x:.4,z:0},center,site).inside);
  assert.ok(!underLoupe({x:.5,z:0},center,site).over);
  const h=altitude(site,values,.3,.81);
  assert.ok(Math.abs(reliefPoint(site,h)*site.width/patchSize/site.exaggeration-h)<1e-7);
  if(id==='Crater'){
    const rim=Array.from({length:48},(_,i)=>altitude(site,values,.5+.24*Math.cos(i*Math.PI/24),.5+.24*Math.sin(i*Math.PI/24)));
    const floor=Array.from({length:48},(_,i)=>altitude(site,values,.5+.13*Math.cos(i*Math.PI/24),.5+.13*Math.sin(i*Math.PI/24)));
    assert.ok(rim.reduce((s,h,i)=>s+h-floor[i],0)/48>1.55);
  }
});
test('projecting the sun direction onto a lunar disc yields the phase fraction',()=>{
  for(const day of [1,3,8,15,23,28,30]){
    const {illuminated,sun}=phaseAt(day);
    let area=0,lit=0;
    for(let x=-1;x<=1;x+=.01)for(let y=-1;y<=1;y+=.01){
      const z=1-x*x-y*y;if(z<=0)continue;
      area++;if(sun[0]*x+sun[2]*Math.sqrt(z)>0)lit++;
    }
    assert.ok(Math.abs(lit/area-illuminated)<.003);
  }
  assert.ok(phaseAt(8).sun[0]>0&&phaseAt(23).sun[0]<0);
  assert.ok(validPlan('음력 3일','20:01'));
  assert.ok(!validPlan('','20:00')&&!validPlan('음력 31일','09:30')&&!validPlan('음력 2일','24:00'));
});
test('north star is close to the fifth additional spacing, not at the exact endpoint',()=>{
  const [a,b,c]=northStars.slice(5),end=extendPointers(a,b);
  assert.ok(Math.abs(sightError(guideAngle+Math.PI*2))<1e-7);
  assert.ok(Math.abs(sightError(guideAngle+Math.PI))>170);
  const deviation=Math.hypot(c.x-end.x,c.z-end.z);
  assert.ok(deviation<.107&&deviation>.03);
  const entries={SunBlock:'별',VenusBlock:'행성',NorthPin:'북극성'};
  assert.ok(!record('polaris-route',{entries}).ready);
  assert.ok(record('polaris-route',{entries:{Sight:'두 별',...entries}}).ready);
});
test('flight time and a reversible distance ruler use simultaneous centres for every pair',()=>{
  for(const days of [0,90,7200])for(const a of bodies)for(const b of bodies){
    if(a===b)continue;
    const start=signalPath(a,b,days,-1),end=signalPath(a,b,days,2);
    const mid=signalPath(a,b,days,.45),reverse=signalPath(b,a,days,.55);
    assert.deepEqual(start.point,position(a,days));
    assert.deepEqual(end.point,position(b,days));
    for(let j=0;j<3;j++){
      assert.ok(Math.abs(mid.point[j]-reverse.point[j])<.00001);
      assert.ok(Math.abs(end.point[j]-position(b,days)[j])<.00001);
    }
    assert.ok(Math.abs(mid.elapsed*lightSpeed-mid.length*.45)<.00001);
    assert.equal(end.elapsed,end.travel);
    assert.equal(start.elapsed,0);
  }
});
test('inner map preserves visible endpoints and stops only when a planet is replaced',()=>{
  for(const {index:source} of bodies)for(const {index:target} of bodies)for(const {index:other} of bodies){
    if(source===target||other===target)continue;
    const route=innerOrbit({target,other,source,progress:.39});
    assert.equal(route.level,0);
    assert.ok(route.target<=4&&route.source<=4);
    assert.notEqual(route.source,route.target);
    assert.notEqual(route.other,route.target);
    if(target<=4)assert.equal(route.target,target);
    if(source<=4)assert.equal(route.source,source);
    assert.equal(route.progress,Math.max(source,target)<=4?.39:0);
    assert.deepEqual(innerOrbit(route),route);
  }
});
