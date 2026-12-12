import test from 'node:test';
import assert from 'node:assert/strict';
import {receiverHeight,receiverFits} from '../app/physics/g4Term1AUnit3d.js';

const cup={radius:.134,top:.24,bottom:0};
const at=(x,y)=>({x,y,z:-.21});
for(const [name,bottom,top] of [['Slope',.11,.12],['Flat',.018,.064],['Hole',.018,.064]]){
  test(name+' allows lateral insertion without crossing the cover',()=>{
    const lid={position:at(0,.54+bottom),radius:.327,bottom,top};
    const under=at(.31,.15), outside=at(1,.15), high=at(.31,.92);
    assert.ok(receiverFits(under));
    assert.equal(receiverHeight(outside,under,cup,lid),under.y);
    assert.equal(receiverHeight(under,outside,cup,lid),outside.y);
    assert.ok(receiverHeight(under,high,cup,lid)+cup.top<.54);
    assert.ok(receiverHeight(high,under,cup,lid)>lid.position.y+lid.top);
  });
}
