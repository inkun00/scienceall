import test from 'node:test';
import assert from 'node:assert/strict';
import { meanHumidity, plantReady, windRecordValid, waterRecordValid } from '../app/physics/plantEvidence.js';
import { evaluateDesertWater, evaluateStemWindPair, POND_PLANTS } from '../app/physics/plantUnit3d.js';

test('a completed flag alone cannot substitute for a botany observation',()=>{
  for (const q of ['leaves','field','pond','desert','design']) {
    assert.ok(!plantReady(q,{ready:true}));
    assert.ok(!plantReady(q,null));
  }
});

test('a classification requires inspection and the tray for each leaf',()=>{
  const state={inspectedLeaves:['D','B','C'],leavesSorted:{A:'smooth',B:'teeth',C:'teeth',D:'teeth'}};
  assert.ok(!plantReady('leaves',state));
  state.inspectedLeaves.push('A');
  assert.ok(plantReady('leaves',state));
  state.leavesSorted.B='smooth';
  assert.ok(!plantReady('leaves',state));
});

test('stem wind is a pair of observed local speeds and corresponding deflections',()=>{
  for(const speed of [.5,.86,1,2,3,4,5,6]) {
    const {pineBendMm,dandelionBendMm}=evaluateStemWindPair(speed,1.5);
    const records={pine:{speed,bendMm:pineBendMm},dandelion:{speed,bendMm:dandelionBendMm}};
    const v={records,verifiedComparison:true};
    assert.ok(windRecordValid(v));
    assert.ok(!windRecordValid({records}));
    records.dandelion.speed=speed*.9;
    assert.ok(!windRecordValid(v));
    records.dandelion={speed,bendMm:999};
    assert.ok(!windRecordValid(v));
  }
});

test('plant records distinguish rooted, submerged, floating and floating-leaf specimens',()=>{
  const records=Object.fromEntries(Object.values(POND_PLANTS).map(p=>[p.id,{...p,heightCm:80}]));
  assert.ok(plantReady('pond',{records}));
  records.lily=records.hyacinth;
  assert.ok(!plantReady('pond',{records}));
});

test('a change of humidity cannot modify the water already lost',()=>{
  const history=[{day:0,humidity:30},{day:2,humidity:70},{day:6,humidity:50}];
  assert.equal(meanHumidity(0,history),30);
  assert.equal(meanHumidity(2,history),30);
  assert.equal(meanHumidity(4,history),50);
  const humidity=meanHumidity(7,history);
  assert.equal(humidity,390/7);
  const record={...evaluateDesertWater(7,humidity),humidity,preview:true};
  assert.ok(waterRecordValid(record));
  assert.ok(plantReady('desert',{days:0,desertRecord:record}));
  assert.ok(!waterRecordValid({...record,days:6}));
  assert.ok(!waterRecordValid({...record,broadWaterG:100}));
  assert.ok(!waterRecordValid({...record,humidity:15}));
});

test('a repeated pad does not fill the second force measurement',()=>{
  const records={15:{hooks:15,limitMarks:6}};
  assert.ok(!plantReady('design',{records}));
  records[5]=records[15];
  assert.ok(!plantReady('design',{records}));
  records[5]={hooks:5,limitMarks:2};
  assert.ok(plantReady('design',{records}));
});
