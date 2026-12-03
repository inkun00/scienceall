import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  evaluateDesignBox,
  evaluateSpecimenMaterial,
  magneticAttractionForce,
  tankBuoyancyAcceleration,
} from '../app/physics/matterUnit3d.js';

test('matter unit 3D GLB models exist and are non-empty', () => {
  const expected = [
    'public/models/g3-matter-materials.glb',
    'public/models/g3-matter-properties.glb',
    'public/models/g3-matter-liquid.glb',
    'public/models/g3-matter-air.glb',
    'public/models/g3-matter-design.glb',
  ];
  for (const file of expected) {
    assert.ok(fs.existsSync(file), `Missing ${file}`);
    assert.ok(fs.statSync(file).size > 20000, `${file} too small`);
  }
});

test('specimen materials have distinct physical masses, transparency, magnetism, and hardness', () => {
  const wood = evaluateSpecimenMaterial(0);
  const glass = evaluateSpecimenMaterial(1);
  const rubber = evaluateSpecimenMaterial(2);
  const iron = evaluateSpecimenMaterial(3);

  assert.equal(iron.magnetic, true);
  assert.equal(wood.magnetic, false);
  assert.equal(glass.lightPct, 90);
  assert.equal(wood.lightPct, 0);
  assert.equal(glass.scratchable, false);
  assert.equal(rubber.scratchable, true);
  assert.ok(iron.massG > glass.massG && glass.massG > rubber.massG && rubber.massG > wood.massG);
  assert.ok(rubber.bendMm > 10 * wood.bendMm);
});

test('magnetic attraction obeys inverse-square law for iron only', () => {
  assert.equal(magneticAttractionForce(0.15, false), 0);
  const near = magneticAttractionForce(0.15, true);
  const far = magneticAttractionForce(0.30, true);
  assert.ok(near > far * 3, `Expected strong inverse-square dropoff: near=${near}, far=${far}`);
  assert.equal(magneticAttractionForce(0.80, true), 0);
});

test('Archimedean buoyancy floats wood and sinks rubber, glass, and iron in the water tank', () => {
  const woodAcc = tankBuoyancyAcceleration(0, 0.30, 0.485, 0.04, 0);
  const glassAcc = tankBuoyancyAcceleration(1, 0.30, 0.485, 0.04, 0);
  const rubberAcc = tankBuoyancyAcceleration(2, 0.30, 0.485, 0.04, 0);
  const ironAcc = tankBuoyancyAcceleration(3, 0.30, 0.485, 0.04, 0);

  assert.ok(woodAcc > 0, `Wood should accelerate upward in water, got ${woodAcc}`);
  assert.ok(rubberAcc < 0 && glassAcc < 0 && ironAcc < 0, 'Rubber, glass, and iron should sink');
  assert.ok(ironAcc < rubberAcc, 'Iron should sink faster than rubber');
});

test('design box evaluates transparency and incline static friction accurately', () => {
  const glassBox = evaluateDesignBox({ windowId: 'Plastic', footId: 'Glass', rampDeg: 25 });
  assert.equal(glassBox.transparent, true);
  assert.equal(glassBox.slidesAtRamp, true);
  assert.equal(glassBox.ideal, false);

  const idealBox = evaluateDesignBox({ windowId: 'Plastic', footId: 'Rubber', rampDeg: 30 });
  assert.equal(idealBox.transparent, true);
  assert.equal(idealBox.slidesAtRamp, false);
  assert.equal(idealBox.ideal, true);
});

test('g3-2-matter registry wires all 5 quests to 3D mode', () => {
  const src = fs.readFileSync('app/labs/index.js', 'utf8');
  for (const id of ['materials', 'properties', 'solid-liquid', 'air', 'design']) {
    assert.ok(src.includes(`'g3-2-matter/${id}'`), `Missing 3D lab wiring for g3-2-matter/${id}`);
  }
});
