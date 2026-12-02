import assert from 'node:assert/strict';
import test from 'node:test';
import { advanceProbe, fixedProbeMedium, probeContact, probePoint, probeVessels } from '../app/physics/immersion-probe.js';
import { bowlCapacity, bowlContents } from '../app/physics/mixing-bowl.js';
import { waterVolume } from '../app/physics/water-density.js';

const plate = { x: 66, y: 125 }, rest = { x: 66, y: 43 };

test('floating ice displaces its mass in water, and a dry bowl of ice has no liquid surface', () => {
  const frozen = bowlContents({ liquidMass: 100, remainingIce: 20, temperature: 0 });
  const after = bowlContents({ liquidMass: 120, remainingIce: 0, meltedMass: 20, temperature: 0 });
  assert.ok(frozen.columnBases.every(y => y > 0));
  assert.ok(Math.abs(frozen.level * bowlCapacity - waterVolume(120, 0)) < .001);
  assert.ok(Math.abs(frozen.level - after.level) < .00001);
  const grounded = bowlContents({ liquidMass: 2, remainingIce: 20, temperature: 0 });
  assert.ok(grounded.columnBases.every(y => y === 0));
  assert.ok(grounded.level * bowlCapacity < 22);
  assert.equal(bowlContents({ liquidMass: 0, remainingIce: 20, temperature: 0 }).level, 0);
});

test('the probe measures a liquid only after the tip crosses its surface', () => {
  const kettle = { waterMass: 100, waterTemperature: 45 };
  const mixture = { liquidMass: 200, temperature: 12 };
  const vessels = probeVessels({}, kettle, mixture, plate);
  assert.equal(probeContact({ x: 66, y: 99 }, vessels), null);
  assert.equal(probeContact(probePoint('water', vessels), vessels), 'water');
  assert.equal(probeContact(probePoint('bowl', vessels), vessels), 'bowl');
  assert.equal(probeContact({ x: 235, y: 134 }, vessels), null);
  const dry = probeVessels({}, { ...kettle, waterMass: 0 }, mixture, plate);
  const dryTip = { x: 66, y: 110 };
  assert.equal(probeContact(dryTip, dry, true), 'water');
  assert.equal(probeContact(dryTip, dry), null);
});

test('a clipped probe follows its vessel and responds at a medium-dependent rate', () => {
  const vessels = probeVessels({ bowl: { x: 310, y: 115 } }, { waterMass: 0 }, { liquidMass: 150, temperature: 5 }, rest);
  assert.equal(probeContact(probePoint('bowl', vessels), vessels), 'bowl');
  const cold = advanceProbe(20, 5, 14.5);
  assert.ok(Math.abs(cold - 6.5) < 1e-12);
  const lifted = advanceProbe(cold, undefined, 14.5);
  assert.ok(lifted > cold && lifted < 20);
  assert.ok(advanceProbe(cold, 20, 14.5) > lifted);
  assert.ok(Math.abs(advanceProbe(cold, null, 420) - (20 + .1 * (cold - 20))) < 1e-12);
  assert.ok(Math.abs(advanceProbe(advanceProbe(20, 5, 7.25), 5, 7.25) - cold) < 1e-12);
});

test('the fixed beaker probe measures air until the contents cover the tip, and retains its reading when drained', () => {
  const dry = fixedProbeMedium({ volume: 5, temperature: 60 });
  assert.equal(dry, null);
  assert.equal(advanceProbe(20, dry, 60), 20);
  const wet = fixedProbeMedium({ volume: 6, temperature: 60 });
  assert.equal(wet, 60);
  const hot = advanceProbe(20, wet, 14.5);
  assert.ok(Math.abs(hot - 56) < 1e-12);
  const inAir = advanceProbe(hot, fixedProbeMedium({ volume: 0, temperature: null }), 10);
  assert.ok(inAir > 54 && inAir < hot);
});

test('tilting the kettle lifts its clipped probe clear of a shallow pool', () => {
  const kettle = { waterMass: 40, waterTemperature: 55 };
  const emptyBowl = { liquidMass: 0, temperature: 20 };
  const upright = probeVessels({}, kettle, emptyBowl, rest);
  assert.equal(probeContact(probePoint('water', upright), upright), 'water');
  const tipped = probeVessels({}, kettle, emptyBowl, rest, { kind: 'water', angle: Math.PI / 2 });
  const handle = probePoint('water', tipped);
  assert.equal(probeContact(handle, tipped), null);
  assert.equal(probeContact(handle, tipped, true), 'water');
  // The low side is still wet even though the clipped probe is exposed.
  assert.equal(probeContact({ x: 66, y: 43 + 14 - 31 }, tipped), 'water');
});

test('a probe in front of a vessel reads air even when its height and x coordinate match', () => {
  const vessels = probeVessels({}, { waterMass: 120, waterTemperature: 55 }, { liquidMass: 0 }, { x: 75, y: 64, z: -25 });
  const clipped = probePoint('water', vessels);
  assert.equal(probeContact(clipped, vessels), 'water');
  assert.equal(probeContact({ ...clipped, z: 0 }, vessels), null);
  assert.equal(probeContact({ ...clipped, z: 0 }, vessels, true), null);
});
