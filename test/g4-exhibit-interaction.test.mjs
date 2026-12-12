import { test } from 'node:test';
import assert from 'node:assert/strict';
import { streamJet,inFocus,fitsSlide,fitsSlot,bedHeight } from '../app/physics/g4Term1BUnit3d.js';
const upstream={x:-.72,y:.84,z:-.16};
test('flow needs tilt and the jet must land on the sediment patch',()=>{
  assert.equal(streamJet(upstream,0).flow,0);
  const jet=streamJet(upstream,.85);
  assert.ok(jet.hits && jet.flow>streamJet(upstream,.52).flow && jet.y>bedHeight(jet.x));
  for(const d of [{x:.25},{y:.51},{z:.33}])assert.equal(streamJet({...upstream,...d},.85).hits,false);
});
test('magnification has a finite working distance',()=>{
  const s={x:0,y:.14,z:.35};
  assert.ok(inFocus({...s,y:.38},s));
  for(const d of [{x:.17},{z:.13},{y:.72},{y:.2}])assert.ok(!inFocus({...s,y:.38,...d},s));
});
test('stage rejects a crosswise or elevated slide, and a high card misses the rack',()=>{
  const stage={x:0,y:.34,z:-.19},p={...stage,y:.44};
  assert.ok(fitsSlide(p,stage,Math.PI));
  assert.ok(!fitsSlide(p,stage,Math.PI/2));
  assert.ok(!fitsSlide({...p,y:.66},stage,0));
  const station={x:.92,y:.085,z:-.23};
  assert.ok(fitsSlot({...station,y:.48},station));
  assert.ok(!fitsSlot({...station,y:.8},station));
  assert.ok(!fitsSlot({...station,z:.14},station));
});
