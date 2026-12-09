import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  ECO_VERSION,
  ecoLessons,
  ecoQuests,
  ecoLabelsFor,
  initialEcoState,
  computeEnvironment,
  stepEcosystem,
  classifyComponent,
  classifyRole,
  validateFoodLink,
  validateProtectionPlacement,
  ecoRecord,
} from '../app/physics/g4Ecosystem.js';

function loadEcoGlb() {
  const bytes = readFileSync(new URL('../public/models/g4-eco-pond-world.glb', import.meta.url));
  assert.equal(bytes.toString('ascii', 0, 4), 'glTF');
  assert.equal(bytes.readUInt32LE(8), bytes.length);
  return JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)));
}

test('living pond ecosystem GLB contains realistic sculpted organisms, textures, and habitat nodes', () => {
  const doc = loadEcoGlb();
  const names = new Set(doc.nodes.map((n) => n.name));
  const required = [
    'PondTerrain', 'WaterSurface', 'Frog', 'FrogBody', 'FrogThroat',
    'Snail', 'Grasshopper', 'Moth', 'MothBody', 'MothWingL', 'MothWingR',
    'Snake', 'Fungus', 'Reed', 'ReedBack', 'BankReeds',
    'WaterLily0', 'WaterLily1', 'WaterLily2', 'Grass', 'Grass2',
    'FallenLog', 'Stone', 'Culvert', 'Litter', 'Deck', 'Bin', 'Sign',
  ];
  for (const name of required) {
    assert.ok(names.has(name), `missing GLB node ${name}`);
  }
  assert.ok((doc.images?.length ?? 0) >= 8, 'expected embedded photo-referenced PBR textures');
  assert.ok((doc.textures?.length ?? 0) >= 8, 'expected glTF textures');
  assert.ok(doc.materials.every((m) => (m.pbrMetallicRoughness?.metallicFactor ?? 0) <= 0.6));
});

test('abiotic sunlight and water level drive temperature, photosynthesis, dissolved O2, and frog activity', () => {
  const bright = initialEcoState('pond-components');
  const dark = { ...bright, sunlight: 0.2 };
  const shallow = { ...bright, waterLevel: 0.25 };

  const eBright = computeEnvironment(bright);
  const eDark = computeEnvironment(dark);
  const eShallow = computeEnvironment(shallow);

  assert.ok(eBright.temp > eDark.temp + 6);
  assert.ok(eBright.photoRate > eDark.photoRate * 2.5);
  assert.ok(eBright.dissolvedO2 > eDark.dissolvedO2 + 1.5);
  assert.ok(eBright.frogActivity > eShallow.frogActivity + 25);
  assert.ok(eBright.clarity > eShallow.clarity + 15);
});

test('pond-components classification requires inspection and rejects wrong biotic/abiotic category', () => {
  const s = initialEcoState('pond-components');
  assert.equal(classifyComponent(s, 'Water', 'Abiotic').ok, false);
  s.inspected.Water = true;
  s.inspected.Frog = true;
  assert.equal(classifyComponent(s, 'Water', 'Biotic').ok, false);
  assert.equal(classifyComponent(s, 'Water', 'Abiotic').ok, true);
  assert.equal(classifyComponent(s, 'Frog', 'Abiotic').ok, false);
  assert.equal(classifyComponent(s, 'Frog', 'Biotic').ok, true);
});

test('pond-roles nutrient cycling mineralizes detritus into soil nutrients via fungus decomposer', () => {
  let s = initialEcoState('pond-roles');
  s.detritus = 0.95;
  s.detritusAdded = true;
  const startNutrients = s.soilNutrients;
  for (let i = 0; i < 60; i++) s = stepEcosystem(s, 0.1);
  assert.ok(s.detritus < 0.7, 'detritus should decrease as fungus decomposes it');
  assert.ok(s.soilNutrients > startNutrients + 0.05, 'soil nutrients should rise from decomposition');

  assert.equal(classifyRole(s, 'Fungus', 'Decomposer').ok, false); // not yet inspected
  s.inspected.Fungus = true;
  assert.equal(classifyRole(s, 'Fungus', 'Producer').ok, false);
  assert.equal(classifyRole(s, 'Fungus', 'Decomposer').ok, true);
});

test('pond-food-web validates prey-to-predator direction and models prey-switching perturbation', () => {
  assert.equal(validateFoodLink('Frog', 'Grasshopper').ok, false);
  assert.equal(validateFoodLink('Grass', 'Snake').ok, false);
  assert.equal(validateFoodLink('Grass', 'Grasshopper').ok, true);
  assert.equal(validateFoodLink('Grasshopper', 'Frog').ok, true);
  assert.equal(validateFoodLink('Moth', 'Frog').ok, true);
  assert.equal(validateFoodLink('Frog', 'Snake').ok, true);

  let s = initialEcoState('pond-food-web');
  const initialMoth = s.moth;
  s.perturbed = true;
  s.grasshopper = 12;
  for (let i = 0; i < 60; i++) s = stepEcosystem(s, 0.1);
  assert.ok(s.moth < initialMoth, 'moth should decline as frogs shift predation');
  assert.ok(s.frog > 15, 'frog population should be buffered rather than crashing to zero');
});

test('pond-protection rejects mismatched zones and recovers clarity, DO, and health when all 3 measures are placed', () => {
  assert.equal(validateProtectionPlacement('Deck', 'Drain').ok, false);
  assert.equal(validateProtectionPlacement('Bin', 'Gate').ok, false);
  assert.equal(validateProtectionPlacement('Deck', 'Bank').ok, true);
  assert.equal(validateProtectionPlacement('Bin', 'Drain').ok, true);
  assert.equal(validateProtectionPlacement('Sign', 'Gate').ok, true);

  let s = initialEcoState('pond-protection');
  const before = computeEnvironment(s);
  assert.ok(before.health < 55);
  s.placed = { Deck: true, Bin: true, Sign: true };
  for (let i = 0; i < 120; i++) s = stepEcosystem(s, 0.1);
  const after = computeEnvironment(s);
  assert.ok(after.clarity > before.clarity + 25);
  assert.ok(after.dissolvedO2 > before.dissolvedO2 + 1.0);
  assert.ok(after.health > before.health + 25);
});

test('ecoRecord enforces ECO_VERSION and requires all observations before ready', () => {
  for (const quest of ecoQuests) {
    const labels = ecoLabelsFor(quest);
    const fullEntries = Object.fromEntries(Object.keys(labels).map((k) => [k, '완료']));
    assert.equal(ecoRecord(quest, { ecoVersion: 'old-version', entries: fullEntries, ready: true }).ready, false);
    assert.equal(ecoRecord(quest, { ecoVersion: ECO_VERSION, entries: fullEntries }).ready, true);
    for (const k of Object.keys(fullEntries)) {
      const partial = { ...fullEntries };
      delete partial[k];
      assert.equal(ecoRecord(quest, { ecoVersion: ECO_VERSION, entries: partial, ready: true }).ready, false);
    }
  }
});
