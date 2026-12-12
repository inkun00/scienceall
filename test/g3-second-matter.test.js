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

import {assemblySocket,hasComparison,tipDeflection} from '../app/physics/matterUnit3d.js';
import {transferReadingComplete} from '../app/physics/water-transfer.js';
test('an off-centre load bends the tip in proportion to the cantilever solution',()=>{
  assert.equal(tipDeflection(16,.14),16);
  assert.equal(tipDeflection(16,.01),5);
  assert.equal(tipDeflection(16,-.12),0);
});
test('a window cannot latch to a foot slot or turn sideways',()=>{
  assert.ok(assemblySocket('win',0,.15));
  assert.ok(!assemblySocket('win',0,-.03));
  assert.ok(assemblySocket('foot',0,-.03));
  assert.ok(!assemblySocket('foot',0,.15));
  assert.ok(!assemblySocket('foot',0,0,Math.PI/2));
});
test('comparison requires distinct samples, all four methods and a lossless transfer in the vessel activity',()=>{
  const wood={light:0,bend:1,scratch:true,water:true};
  assert.ok(!hasComparison({wood}));
  assert.ok(!hasComparison({wood:{light:0,bend:1},iron:{light:0,bend:1}}));
  assert.ok(hasComparison({wood,iron:{light:0}}));
  assert.ok(!transferReadingComplete({wide:24,narrow:106,spilled:20},150));
  assert.ok(transferReadingComplete({wide:0,narrow:150,spilled:0},150));
});

import {tipOnCoupon,compute3DPourTrajectory} from '../app/physics/matterUnit3d.js';
test('a nail tip must actually meet the top face and be over the strip',()=>{
  const c={x:-.62,y:.378,z:-.16};
  assert.equal(tipOnCoupon({...c,y:.396},c),true);
  for (const outside of [{y:.83},{y:.27},{x:-.41,y:.396},{z:-.101,y:.396}])
    assert.equal(tipOnCoupon({...c,...outside},c),false);
});
test('a stream aligned in the front view can still miss in depth',()=>{
  const pose={cupId:'wide',cupPos:{x:.22,y:.62,z:-.04},angleDeg:75,
    targetPos:{x:.47,z:-.04},targetRadius:.145,targetRimY:.56,targetWaterY:.1};
  assert.equal(compute3DPourTrajectory(pose).hitsTarget,true);
  assert.equal(compute3DPourTrajectory({...pose,targetPos:{x:.47,z:.19}}).hitsTarget,false);
});

import {vesselShells,vesselWallSegments,blockHalfSide,blockInside} from '../app/physics/matterUnit3d.js';
test('a block outside the glass or above the liquid vessel is not seated',()=>{
  const base={x:.5,y:.036,z:-.04};
  for(const shell of Object.values(vesselShells)){
    const walls=vesselWallSegments(shell);
    assert.equal(walls.length,24);
    for(const wall of walls){
      assert.ok(wall.halfWidth>shell.radius*Math.tan(Math.PI/24));
      assert.equal(wall.halfHeight*2,shell.height);
    }
    assert.ok(!blockInside({...base,y:.72},base,shell));
    assert.ok(!blockInside({...base,x:.5+shell.radius,y:.22},base,shell));
    assert.ok(blockInside({...base,y:base.y+.018+blockHalfSide},base,shell));
  }
});
