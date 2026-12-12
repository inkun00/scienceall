import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyReady, habitatAt, sensorTarget, evaluateWaterAirSample, moleStroke,
  rabbitHop, paddleForce, bladeLoad, wormStep, duckHeave,
} from '../app/physics/animalUnit3d.js';

test('Correct bins require three independent lens observations', () => {
  const bins = {dragonfly:'wings', snail:'no-wings', frog:'no-wings'};
  const seen = new Set(['dragonfly', 'snail']);
  assert.equal(classifyReady(bins, seen), false);
  seen.add('frog');
  assert.equal(classifyReady(bins, seen), true);
  assert.equal(classifyReady({...bins, frog:'wings'}, seen), false);
});

test('Sensors use nearest visible animal, excluding distant targets', () => {
  const targets = {rabbit:{x:-1.5,y:.90}, mole:{x:-1.55,y:.34}, earthworm:{x:.55,y:.77}};
  assert.equal(sensorTarget({x:-1.55,y:.36},targets),'mole');
  assert.equal(sensorTarget({x:0,y:.77},targets),null);
  assert.equal(sensorTarget({x:.55,y:.77},targets),'earthworm');
});

test('Rabbit flight follows gravity and changing effort, worms conserve segment volume, soil opposes digging', () => {
  const apex = rabbitHop(1.4, 1);
  assert.ok(apex.height > rabbitHop(1.4,.8).height);
  assert.ok(Math.abs(apex.height - rabbitHop(1.5, 1).height - .5 * 9.81 * .01) < 1e-8);
  assert.equal(rabbitHop(2.85, 1).height, 0);
  assert.equal(moleStroke(.276, .4).speed, 0);
  assert.ok(moleStroke(.276, 1).speed > 0);
  const seg = wormStep(.25, 3, .85);
  assert.ok(Math.abs(seg.length * seg.radius ** 2 - 1) < 1e-8);
});

test('Lower fin speed reduces propulsion, weak flapping cannot sustain ascent', () => {
  assert.ok(evaluateWaterAirSample('fish', 2,.8).distCm < evaluateWaterAirSample('fish', 2, 1).distCm);
  assert.equal(evaluateWaterAirSample('butterfly', 2,.8).riseCm,0);
});

test('Habitat excludes dividers and approach strip, requires full footprint inside', () => {
  assert.equal(habitatAt({x:.7,z:0}), null);
  assert.equal(habitatAt({x:0,z:.8}), null);
  assert.equal(habitatAt({x:1.5,z:0}), 'desert');
});

test('Water buoyancy restores a displaced duck to equilibrium without sustained paddling', () => {
  const step = 1/60;
  assert.ok(duckHeave(.03,0,0,0,step).velocity < 0);
  assert.ok(duckHeave(-.03,0,0,0,step).velocity > 0);
  let state = {offset:.03,velocity:0};
  for(let i=0;i<180;i++) state = duckHeave(state.offset,state.velocity,i*step,0,step);
  assert.ok(Math.abs(state.offset)<.0001);
});

test('Blade acts on water only when immersed, resisting forward slip', () => {
  assert.equal(bladeLoad(250, 1, 0, 0),0);
  assert.equal(bladeLoad(250, 1, 0, 1),12.5);
  assert.equal(bladeLoad(250, 1, .5, 1),12.5/4);
  assert.equal(bladeLoad(250, 0, .5, .5),-.5*paddleForce(250,.5));
});
