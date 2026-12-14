import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  ECO_VERSION,
  ecoLessons,
  ecoQuests,
  ecoLabelsFor,
  initialEcoState, oxygenAtSaturation, leap, addLeaves, reduceHoppers,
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
test('dissolved oxygen reference and actual model response remain distinct',()=>{
  for(const [t,mg] of [[0,14.62],[10,11.29],[20,9.09],[30,7.56]]){
    assert.ok(Math.abs(oxygenAtSaturation(t)-mg)<.01);
  }
  for(let i=10;i<=100;i+=5)for(let j=20;j<=100;j+=5){
    const s={...initialEcoState('pond-roles'),sunlight:i/100,waterLevel:j/100};
    const clean=computeEnvironment(s);
    assert.ok(clean.dissolvedO2>0);
    assert.ok(computeEnvironment(addLeaves(s)).dissolvedO2<clean.dissolvedO2);
  }
});

test('pond jumps connect the supports with constant local gravitational acceleration',()=>{
  for(const duration of [.228,.212])for(const step of [-.06,0,.078]){
    const h=t=>leap(t,duration,.07,.07+step).y;
    assert.equal(h(-.3),.07);
    assert.ok(Math.abs(h(1)-(.07+step))<1e-9);
    const v=.1,dt=.01;
    assert.ok(Math.abs(.45*(h(v-dt)-2*h(v)+h(v+dt))/dt**2+9.81)<1e-7);
  }
});

test('predictions before leaves arrive require evidence and decomposition conserves dry stock',()=>{
  let s=initialEcoState('pond-roles');
  s.inspected.Fungus=true;
  assert.equal(classifyRole(s,'Fungus','Decomposer').pending,true);
  assert.equal(classifyRole(s,'Fungus','Producer').pending,undefined);
  s=addLeaves(s);
  assert.equal(classifyRole(s,'Fungus','Decomposer').ok,false);
  for(let i=0;i<120;i++)s=stepEcosystem(s,1/60);
  assert.ok(Math.abs(s.detritus+s.decomposed-s.leafStart)<1e-12);
  assert.equal(classifyRole(s,'Fungus','Decomposer').ok,true);
  assert.ok(s.soilNutrients>s.nutrientsStart);
  assert.ok(addLeaves(s).detritus>s.detritus);
});

test('matched controls let the same pond be retested at different food reduction levels',()=>{
  let start=initialEcoState('pond-food-web');
  for(const ticks of [0,150,1200]){
    for(let i=0;i<ticks;i++)start=stepEcosystem(start,1/60);
    const advance=s=>{
      for(let i=0;i<80;i++)s=stepEcosystem(s,1/60);
      return s;
    };
    const control=advance(start),small=advance(reduceHoppers(start,10)),big=advance(reduceHoppers(start,95));
    assert.ok(control.frog>big.frog&&control.moth>big.moth);
    assert.ok(small.grasshopper>big.grasshopper&&small.frog>big.frog);
    assert.equal(start.perturbed,false);
  }
});

test('removing each conservation measure reverses its associated disturbance',()=>{
  for(const [id,key] of [['Bin','litterRunoff'],['Sign','unmanagedAccess'],['Deck','trampling']]){
    let s=initialEcoState('pond-protection');
    s.placed={Deck:true,Bin:true,Sign:true};
    for(let i=0;i<180;i++)s=stepEcosystem(s,1/60);
    const low=s[key];
    s.placed[id]=false;
    for(let i=0;i<180;i++)s=stepEcosystem(s,1/60);
    assert.ok(s[key]>low+.5);
  }
});
test('control and removal groups follow the same law for equal populations',()=>{
  for(const before of [0,60,360,6000]){
    let s=initialEcoState('pond-food-web');
    for(let i=0;i<before;i++)s=stepEcosystem(s,1/60);
    for(let cut=10;cut<=95;cut+=5){
      let control=s,reduced=reduceHoppers(s,cut),same={...reduced,grasshopper:s.grasshopper};
      for(let i=0;i<80;i++){
        control=stepEcosystem(control,1/60);
        same=stepEcosystem(same,1/60);
        reduced=stepEcosystem(reduced,1/60);
        assert.equal(same.grasshopper,control.grasshopper);
        assert.equal(same.frog,control.frog);
        assert.ok(reduced.grasshopper<control.grasshopper);
      }
      assert.ok(reduced.moth<control.moth&&reduced.frog<control.frog);
    }
  }
});
test('the shipped reed has branched panicles, and every conservation panel faces outward',()=>{
  const doc=loadEcoGlb();
  const bytes=readFileSync(new URL('../public/models/g4-eco-pond-world.glb',import.meta.url));
  const data=28+bytes.readUInt32LE(12);
  const mesh=name=>doc.meshes[doc.nodes.find(n=>n.name===name).mesh];
  const panicle=mesh('Reed').primitives.find(p=>doc.materials[p.material].name==='ReedPanicleMat');
  assert.ok(panicle);
  const span=doc.accessors[panicle.attributes.POSITION];
  assert.ok(span.max[1]>.51&&span.max[0]-span.min[0]>.11);
  const values=id=>{
    const a=doc.accessors[id],v=doc.bufferViews[a.bufferView];
    const offset=data+(v.byteOffset||0)+(a.byteOffset||0);
    return Array.from({length:a.count},(_,j)=>[0,4,8].map(i=>bytes.readFloatLE(offset+12*j+i)));
  };
  for(const name of ['Deck','Sign','Bin','Litter']){
    const attrs=mesh(name).primitives[0].attributes;
    const pos=values(attrs.POSITION),normals=values(attrs.NORMAL);
    assert.equal(pos.length%24,0);
    for(let k=0;k<pos.length;k+=24){
      const centre=[0,1,2].map(axis=>pos.slice(k,k+24).reduce((s,p)=>s+p[axis]/24,0));
      for(let i=k;i<k+24;i++){
        assert.ok(normals[i].reduce((d,n,j)=>d+n*(pos[i][j]-centre[j]),0)>0,name+' inward-facing panel');
      }
    }
  }
});
