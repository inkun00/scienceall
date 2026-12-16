import test from 'node:test';
import assert from 'node:assert/strict';
import {sceneFrame,readingAt,chronicles,capturePhase,lessons,record} from '../app/physics/g4Term1BUnit3d.js';
import {swimmerPose,opticalField,featureInField} from '../app/physics/microscope.js';

test('low-power records and replay do not claim unresolved details',()=>{
  assert.doesNotMatch(featureInField('Algae',4),/꼬인 초록색 띠/);
  assert.match(featureInField('Algae',40),/꼬인 초록색 띠/);
  for(const obj of [4,10])assert.doesNotMatch(featureInField('Ciliate',obj),/길쭉한 몸/);
  assert.match(featureInField('Ciliate',40),/길쭉한 몸/);
  const old={entries:{Algae:'40× · 나선형 엽록체',Ciliate:'40× · 섬모가 있는 한 세포의 움직임'}};
  const restored=record('pond-slide',old);
  assert.ok(restored.ready);
  assert.match(restored.entries.Ciliate,/타원형/);
  assert.doesNotMatch(restored.entries.Algae,/엽록체/);
  assert.match(old.entries.Ciliate,/섬모/);
});

for(const q of Object.keys(chronicles)){
  test(q+' records both ends, in either order, and is independent of assembly order',()=>{
    const other=Object.keys(lessons[q][2]).filter(k=>k!=='compare');
    const marked=Object.fromEntries(other.map(k=>[k,'확인']));
    assert.equal(record(q,{entries:marked,ready:true}).ready,false);
    const first=capturePhase(capturePhase(null,.2),.5);
    assert.equal(first.late,undefined);
    assert.equal(capturePhase(first,.7999).late,undefined);
    const both=capturePhase(first,.8);
    assert.deepEqual(both,capturePhase(capturePhase(null,.8),.2));
    assert.notEqual(readingAt(q,both.early),readingAt(q,both.late));
    assert.equal(record(q,{entries:{compare:'비교',...marked}}).ready,true);
  });
}
test('illustrative balances and time reversal are independent of frame rate',()=>{
  assert.deepEqual(sceneFrame(2),sceneFrame(1));
  assert.deepEqual(sceneFrame(-1),sceneFrame(0));
  assert.deepEqual(sceneFrame(NaN),sceneFrame(.5));
  let prev=sceneFrame(0);
  for(let i=1;i<=200;i++){
    const next=sceneFrame(i/200);
    assert.ok(next.gas>prev.gas&&next.coverage>prev.coverage);
    assert.ok(next.litter<prev.litter&&next.remaining<prev.remaining);
    assert.ok(next.marks<=prev.marks&&next.marks>=0);
    assert.ok(Math.abs(next.volume-next.gas-120)<1e-8);
    assert.ok(Math.abs(next.litter-prev.litter*Math.exp(-1.57/200))<1e-7);
    assert.ok(Math.abs(next.remaining-prev.remaining*Math.exp(-2/200))<1e-7);
    prev=next;
  }
  assert.equal(sceneFrame(0).volume,120);
  assert.equal(sceneFrame(0).marks,20);
});
test('microscopic swimmer heading is tangent to the actual track',()=>{
  for(let i=-3;i<4;i++)for(let j=-3;j<4;j++)for(let t=0;t<16;t+=.31){
    const [x,y,a]=swimmerPose(i,j,t);
    const [x2,y2]=swimmerPose(i,j,t+.00001);
    const vx=x2-x,vy=y2-y;
    assert.ok((vx*Math.cos(a)+vy*Math.sin(a))/Math.hypot(vx,vy)>.999);
  }
  for(let t=0;t<60;t+=.3){
    assert.ok(opticalField('Ciliate',{objective:40,focus:.72},t).sharp);
    assert.equal(opticalField('Ciliate',{objective:40,focus:.72,light:0},t).sharp,false);
  }
});
