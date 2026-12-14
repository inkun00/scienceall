import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advancePour, bedHeight, compact, depositionRecord,
  maxPourRate, collectSpills, settle, settlingSpeed, stirColumn,
} from '../app/physics/g5Sediment.js';

const site={x:0,z:-.22};
function buildColumn(order) {
  const state=depositionRecord();
  for (const i of order) {
    const cup={i,position:{x:site.x-.23,y:.78,z:site.z},tilt:90,credit:0};
    advancePour(state,3/maxPourRate,cup);
    settle(state,6000);
  }
  return state;
}

test('grain diameter and submerged density control terminal velocity',()=>{
  assert.ok(settlingSpeed(.6)>settlingSpeed(.01));
  assert.ok(settlingSpeed(.6,{grainDensity:3000})>settlingSpeed(.6,{grainDensity:2000}));
  assert.equal(settlingSpeed(.6,{grainDensity:1000}),0);
  const positions=[2650,4000].map(sandDensity=>{
    const s=depositionRecord({sandDensity,speed:1});
    const cup={i:1,position:{x:0,y:.78,z:site.z},tilt:90,credit:0};
    advancePour(s,.125/maxPourRate,cup);
    settle(s,1);
    return depositionRecord(s).sinking[0].y;
  });
  assert.ok(positions[1]<positions[0]);
});

test('a reversed bed can be sampled but incomplete settling, a miss and packing alone earn no credit',()=>{
  const reversed=buildColumn([2,1,0]);
  assert.equal(stirColumn(reversed,site),true);
  compact(reversed,site,1);
  assert.equal(depositionRecord(reversed).ready,false);
  const normal=buildColumn([0,1,2]);
  assert.equal(stirColumn(normal,{x:1,z:.8}),false);
  compact(normal,site,1);
  assert.equal(depositionRecord(normal).ready,false);
});

test('stirring transfers a real sample, records arrivals across reload, then requires tamping',()=>{
  const state=buildColumn([0,1,2]);
  const before=bedHeight(state);
  assert.ok(stirColumn(state,site));
  assert.deepEqual(state.sinking.map(p=>[p.i,p.n,p.mixed]),[[0,.125,true],[1,.125,true],[2,.125,true]]);
  assert.ok(bedHeight(state)<before);
  assert.equal(stirColumn(state,site),false);
  settle(state,1);
  const resumed=depositionRecord(state);
  assert.deepEqual(resumed.sortArrival,[0]);
  settle(resumed,6000);
  assert.deepEqual(resumed.sortArrival,[0,1,2]);
  assert.deepEqual(resumed.remaining,[57,57,57]);
  assert.ok(Math.abs(bedHeight(resumed)-before)<1e-9);
  assert.equal(depositionRecord(resumed).ready,false);
  compact(resumed,site,1);
  assert.equal(depositionRecord(resumed).ready,true);
});

test('all six pouring orders allow a fresh sample, timed settling and compaction',()=>{
  for(const seq of [[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]]) {
    let s=buildColumn(seq);
    for(let trial=0;trial<2;trial++){
      assert.ok(stirColumn(s,site));
      assert.equal(depositionRecord(s).ready,false);
      settle(s,.8);
      s=depositionRecord(JSON.parse(JSON.stringify(s)));
      settle(s,6000);
      assert.deepEqual(s.sortArrival,[0,1,2]);
      assert.ok(s.swirl.arrivals[0].t<s.swirl.arrivals[1].t && s.swirl.arrivals[1].t<s.swirl.arrivals[2].t);
      compact(s,site,1);
      s=depositionRecord(s);
      assert.ok(s.ready);
      assert.deepEqual(s.remaining,[57,57,57]);
    }
  }
});
test('one soil can be stirred without a comparison, and the scoop only recovers real spills',()=>{
  let s=buildColumn([1]);
  assert.ok(stirColumn(s,site));
  settle(s,20);
  assert.deepEqual(s.swirl.arrivals.map(a=>a.i),[1]);
  assert.deepEqual(s.sortArrival,[]);
  assert.equal(depositionRecord(s).ready,false);
  const cup={i:2,position:{x:.67,y:.78,z:site.z},tilt:90,credit:0};
  const point={x:.90,z:site.z};
  advancePour(s,.1,cup);
  assert.ok(s.spilled[2]>0);
  assert.deepEqual(collectSpills(s,[point]),[0,0,0]);
  settle(s,2);
  assert.deepEqual(collectSpills(s,[site]),[0,0,0]);
  assert.equal(collectSpills(s,[point])[2],1.5);
  assert.deepEqual(depositionRecord(s).remaining,[60,57,60]);
});
