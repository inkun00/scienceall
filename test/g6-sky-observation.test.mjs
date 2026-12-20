import test from 'node:test';
import assert from 'node:assert/strict';
import {bearing,southStar,horizon,polarTime,skyRecord,sighting} from '../app/physics/earthMotion.js';
import {starById} from '../app/labs/schoolSkyCatalogue.js';
test('남쪽을 향한 관측자의 별과 태양은 동쪽에서 서쪽으로',()=>{
  const {ra,dec}=starById.get(97649);
  for(const [i,h] of [0,3,6].entries()){
    const p=southStar(h);
    assert.deepEqual(p,horizon(ra,dec,polarTime(h)));
    const direction=['동남동','남','서남서'][i];
    assert.equal(bearing(p.azimuth),direction);
    assert.ok(sighting('star-path',h*60,0).text.includes('알타이르 '+direction+'쪽'));
    assert.ok(sighting('sun-path',480+240*i,30).text.includes('태양 '+direction+'쪽'));
  }
});
test('이전 별판 기록은 측정 시간과 일치할 때만 보존',()=>{
  const value={entries:['0.0° · 북극성은 극 가까이'],observations:[[0,0]]};
  assert.match(skyRecord('star-path',value).entries[0],/알타이르 동남동/);
  value.observations[0][0]=180;
  assert.equal(skyRecord('star-path',value).entries[0],'');
});
