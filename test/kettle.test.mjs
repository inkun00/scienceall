import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addKettleWater, createKettle, kettleCutout, kettleHighCutout, kettleVaporRate, waterVaporizationHeat, refillKettle, stepKettle } from '../app/physics/kettle.js';

test('energizing the base heats the plate before the measured water; lifting the kettle removes the contact heat path', () => {
  const room = createKettle(null, 20);
  const idle = stepKettle({ ...room, power: 100 }, true, 5);
  assert.equal(idle.plateTemperature, 20);
  assert.equal(idle.waterTemperature, 20);
  const on = { ...idle, heaterOn: true };
  const away = stepKettle(on, false, 5);
  const seated = stepKettle(on, true, 5);
  assert.equal(away.waterTemperature, 20);
  assert.ok(away.plateTemperature > seated.plateTemperature);
  assert.ok(seated.plateTemperature > seated.waterTemperature && seated.waterTemperature > 20);
  const off = stepKettle({ ...seated, heaterOn: false }, true, 2);
  assert.ok(off.plateTemperature < seated.plateTemperature && off.waterTemperature > seated.waterTemperature);
});

test('water mass is finite, less water heats faster and the plate cut-out removes power', () => {
  const full = { ...createKettle(null, 20), heaterOn: true, power: 100 };
  const light = stepKettle({ ...full, waterMass: 60 }, true, 5);
  assert.ok(light.waterTemperature > stepKettle(full, true, 5).waterTemperature);
  const hot = stepKettle(full, false, 120);
  assert.equal(hot.heaterOn, false);
  assert.ok(hot.plateTemperature <= kettleCutout);
  assert.equal(hot.waterMass, 250);
  const refill = refillKettle(light, 0);
  assert.equal(refill.waterMass, 250);
  assert.ok(refill.waterTemperature > 0 && refill.waterTemperature < 2);
  assert.equal(refill.plateTemperature, light.plateTemperature);
});

test('unplugging cuts electrical input and a tap adds only the water that fits', () => {
  const pot = { ...createKettle({ waterMass: 0 }, 20), heaterOn: true };
  const unplugged = stepKettle(pot, false, 20, false);
  assert.equal(unplugged.plateTemperature, 20);
  const wet = addKettleWater(pot, 0, 70);
  assert.equal(wet.waterMass, 70);
  const filled = addKettleWater(wet, 15, 300);
  assert.equal(filled.waterMass, 250);
  assert.ok(Math.abs(filled.waterTemperature * (30 + 250 * 4.184) - (30 * 20 + 180 * 4.184 * 15)) < 1e-7);
  const hot = stepKettle({ ...filled, power: 100 }, false, 6, true);
  const residual = stepKettle(hot, true, 2, false);
  assert.ok(residual.waterTemperature > hot.waterTemperature && residual.plateTemperature < hot.plateTemperature);
});

test('liquid boils at 1 atm and latent heat, sensible heat and escaping mass balance over each step', () => {
  const s = { ...createKettle({ waterMass: 40, waterTemperature: 100, plateTemperature: 124, heatMode:'boil' }), heaterOn: true, power:100 };
  const dt = .025;
  const result = stepKettle(s, true, dt);
  assert.equal(result.waterTemperature,100);
  assert.ok(Math.abs(result.waterMass+result.evaporatedMass-40)<1e-10);
  assert.ok(Math.abs(result.evaporatedMass-kettleVaporRate(s,true)*dt)<1e-10);
  const energy = v => 75*v.plateTemperature + (30+4.184*v.waterMass)*v.waterTemperature
    + v.evaporatedMass*(waterVaporizationHeat+4.184*100);
  const heatToRoom = (1.5*(124-20)+.65*(100-20))*dt;
  assert.ok(Math.abs(energy(result)-energy(s)-600*dt+heatToRoom)<1e-7);
  const unplugged = stepKettle(s,true,.1,false);
  assert.ok(unplugged.evaporatedMass>0 && unplugged.plateTemperature<124);
  const lifted = stepKettle(s,false,1);
  assert.equal(lifted.evaporatedMass,0);
  assert.ok(lifted.waterTemperature<100);
});

test('dry metal can exceed 100 °C and the high-limit opens; the low range and old saves keep their original cut-out', () => {
  const initial = createKettle({ waterMass: 3, waterTemperature: 100, plateTemperature: 122, heatMode:'boil', heaterOn:true, power:100 });
  let s=initial, maxMetal=0, maxPlate=0;
  for(let i=0;i<1000&&!s.cutoutTripped;i++) {
    s=stepKettle(s,true,.2);
    maxMetal=Math.max(maxMetal,s.waterTemperature); maxPlate=Math.max(maxPlate,s.plateTemperature);
    if(s.waterMass>0) assert.equal(s.waterTemperature,100);
  }
  assert.equal(s.waterMass,0);
  assert.ok(Math.abs(s.evaporatedMass-3)<1e-9);
  assert.ok(maxMetal>100 && maxPlate<=kettleHighCutout+1e-8);
  assert.equal(s.heaterOn,false);
  assert.equal(s.cutoutTripped,true);
  assert.deepEqual(createKettle(JSON.parse(JSON.stringify(s))),s);
  const refill=addKettleWater(s,15,.2);
  assert.ok(refill.waterMass<.2 && refill.evaporatedMass>s.evaporatedMass);
  const hot=stepKettle({...s,heatMode:'low'},false,.05);
  assert.ok(hot.plateTemperature>kettleCutout);
  assert.equal(createKettle({waterMass:40,heaterOn:true}).heatMode,'low');
});
