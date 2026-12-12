import test from 'node:test';
import assert from 'node:assert/strict';
import {paperFits,rampReadingValid,restorePour,scratchTravel,settledSample} from '../app/physics/matterUnit3d.js';
import {TRANSFER_CUPS,retainedWater,transferWaterDepth,vesselLevel} from '../app/physics/matterUnit3d.js';
import {TRANSFER_CUPS as boardCups} from '../app/physics/water-transfer.js';

test('each 3D vessel holds 150 mL and the 10 cm³ block below the rim without changing the board',()=>{
  assert.equal(boardCups[1].heightCm,91/12);
  for (const cup of TRANSFER_CUPS) {
    const depth = transferWaterDepth(150,cup,true);
    assert.ok(depth < cup.heightCm);
    assert.ok(vesselLevel(depth,cup) < cup.fillHeight);
    assert.ok(retainedWater(cup,0) > 160);
    assert.ok(Math.abs(retainedWater(cup,0) - cup.baseArea*cup.heightCm) < 1e-9);
    assert.equal(retainedWater(cup,90),0);
  }
});

test('the tissue must enter the opening rather than contact the outside of the cup',()=>{
  assert.equal(paperFits(.01,-.16),true);
  assert.equal(paperFits(.19,-.16),false);
  assert.equal(paperFits(0,.17),false);
  assert.equal(paperFits(0,.015),false);
  assert.equal(paperFits(0,.015,true),true);
});

test('a balance reading needs a single stable sample and a zeroed pan',()=>{
  assert.equal(settledSample(1,0,.23),true);
  for(const input of [[2,0,.6],[1,9,.8],[1,0,.12]]) assert.equal(settledSample(...input),false);
});
test('holding a nail still earns no scratch evidence',()=>{
  assert.equal(scratchTravel(null,-.51),0);
  assert.equal(scratchTravel(-.51,-.51),0);
  assert.ok(scratchTravel(-.6,-.49)>.35);
});
test('restoring an interrupted pour conserves the original 150 mL',()=>{
  const volumes=[44.79,102.17,3.04];
  assert.deepEqual(restorePour({volumes}),{wide:44.79,narrow:102.17,spilled:3.04,spillX:200});
  for(const saved of [[45,103,3],[160,-10,0],[NaN,0,0]])assert.equal(restorePour({volumes:saved}).wide,150);
});
test('a new slope command cannot stand in for contact and a settled box',()=>{
  const p={target:30,angle:30,speed:.005,contact:true,slide:.01};
  assert.equal(rampReadingValid(p),true);
  for(const patch of [{angle:0},{speed:.12},{slide:.1},{contact:false}])assert.equal(rampReadingValid({...p,...patch}),false);
});
