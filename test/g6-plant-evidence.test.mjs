import test from 'node:test';
import assert from 'node:assert/strict';
import {record,plantReading} from '../app/physics/g6Term1BUnit3d.js';
test('줄기 관찰 기록은 같은 조건의 옛 문구만 바꾼다',()=>{
  const entries=['물관을 따라 60 cm 상승','단면 둘레에 붉게 물든 물관'];
  const saved=record('stems',{entries});
  assert.equal(saved.ready,true);
  assert.doesNotMatch(saved.entries.join(' '),/물관/);
  assert.equal(record('stems',{entries:entries.reverse()}).ready,false);
});
test('같은 색 두 잎, 저배율만 관찰한 양파는 미완료',()=>{
  const entries=['32방울','0방울'];
  assert.equal(record('leaves',{entries,starch:'청람색 / 청람색',ready:true}).ready,false);
  assert.equal(record('leaves',{entries,starch:'황갈색 / 청람색'}).ready,true);
  const cell=[plantReading('cells',0,40),plantReading('cells',1,400)];
  assert.equal(record('cells',{entries:cell}).ready,false);
  cell[0]='100× · 작은 칸이 나란히 놓인 양파 세포';
  assert.equal(record('cells',{entries:cell}).ready,true);
  assert.match(record('cells',{entries:cell}).entries[0],/핵/);
});
