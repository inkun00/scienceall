import test from 'node:test';
import assert from 'node:assert/strict';
import {observeSeedDishes,seedExperimentView,seedExperimentNextDay,seedExperimentWater,seedExperimentFromLegacy} from '../app/physics/seed-germination.js';
import {dropZone} from '../app/physics/workbench.js';

test('same bean seeds show individual roots before shoots only when moisture is adequate',()=>{
  const water=[{dish:0,day:0}];
  assert.deepEqual(observeSeedDishes(water,0).map(d=>d.count),[0,0]);
  const first=observeSeedDishes(water,1);
  assert.deepEqual(first.map(d=>d.count),[1,0]);
  assert.equal(first[0].roots.filter(Boolean).length,1);
  assert.equal(first[0].shoots.filter(Boolean).length,0);
  assert.deepEqual(observeSeedDishes(water,2).map(d=>d.count),[3,0]);
  const third=observeSeedDishes(water,3);
  assert.deepEqual(third.map(d=>d.count),[5,0]);
  assert.ok(third[0].shoots.filter(Boolean).length < third[0].count);
  assert.deepEqual(observeSeedDishes([...water,{dish:1,day:3}],4).map(d=>d.count),[5,1]);
});

test('too much water delays modeled germination and water can later evaporate',()=>{
  const drops=[{dish:1,day:0},{dish:1,day:0}];
  const third=observeSeedDishes(drops,3);
  assert.equal(third[1].condition,'puddle');
  assert.equal(third[1].count,0);
  assert.equal(observeSeedDishes(drops,10)[1].count,5);
});

test('water given in preview, as well as preview time, never enters the real experiment',()=>{
  const ms=86400000, now=12345678;
  const empty=seedExperimentFromLegacy({},now);
  const live=seedExperimentWater(empty,0,now);
  const preview=seedExperimentWater(seedExperimentNextDay(live,now+ms),1,now+ms);
  assert.equal(seedExperimentView(preview,now+2*ms).day,2);
  assert.equal(seedExperimentView(preview,now+2*ms).events.length,2);
  const back={...preview,preview:null};
  assert.deepEqual(seedExperimentView(back,now+ms),{day:1,events:[{dish:0,day:0}]});
  assert.equal(seedExperimentWater(seedExperimentNextDay(empty,now),0,now).liveSince,null);
});

test('elliptical dish drop zones reject points in the rectangular corners',()=>{
  const zone={id:'dish',x:106,y:142,w:122,h:76,shape:'ellipse'};
  assert.equal(dropZone([zone],{x:106,y:142}),'dish');
  assert.equal(dropZone([zone],{x:164,y:177}),null);
  assert.equal(dropZone([zone],{x:106,y:104}),'dish');
});
