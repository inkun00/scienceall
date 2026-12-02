import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addKettleWater, createKettle, kettleCutout, kettleHighCutout, kettleVaporRate, plateHeatCapacity, potHeatCapacity, waterVaporizationHeat, refillKettle, stepKettle } from '../app/physics/kettle.js';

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
  assert.equal(refill.waterTemperature, 0);
  assert.equal(refill.potTemperature, light.potTemperature);
  assert.ok(stepKettle(refill, false, 1).waterTemperature > 0);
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
  assert.equal(filled.waterTemperature, (180 * 15) / 250);
  assert.equal(filled.potTemperature, 20);
  const hot = stepKettle({ ...filled, power: 100 }, false, 6, true);
  const residual = stepKettle(hot, true, 2, false);
  assert.ok(residual.waterTemperature > hot.waterTemperature && residual.plateTemperature < hot.plateTemperature);
});

test('liquid boils at 1 atm and latent heat, sensible heat and escaping mass balance over each step', () => {
  const s = { ...createKettle({ waterMass: 40, waterTemperature: 100, potTemperature: 108, plateTemperature: 124, heatMode:'boil' }), heaterOn: true, power:100 };
  const dt = .025;
  const result = stepKettle(s, true, dt);
  assert.equal(result.waterTemperature,100);
  assert.ok(Math.abs(result.waterMass+result.evaporatedMass-40)<1e-10);
  assert.ok(Math.abs(result.evaporatedMass-kettleVaporRate(s,true)*dt)<1e-10);
  const energy = v => plateHeatCapacity*v.plateTemperature + potHeatCapacity*v.potTemperature + 4.184*v.waterMass*v.waterTemperature
    + v.evaporatedMass*(waterVaporizationHeat+4.184*100);
  const heatToRoom = (1.1*(124-20)+.27*(108-20))*dt;
  assert.ok(Math.abs(energy(result)-energy(s)-600*dt+heatToRoom)<1e-7);
  const unplugged = stepKettle(s,true,.1,false);
  assert.ok(unplugged.evaporatedMass>0 && unplugged.plateTemperature<124);
  const lifted = stepKettle(s,false,1);
  assert.ok(lifted.evaporatedMass > 0);
  assert.ok(lifted.potTemperature < s.potTemperature);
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
  assert.equal(refill.waterMass,.2);
  assert.equal(refill.waterTemperature,15);
  assert.equal(refill.potTemperature,s.potTemperature);
  assert.ok(stepKettle(refill,false,1).evaporatedMass>s.evaporatedMass);
  const hot=stepKettle({...s,heatMode:'low'},false,.05);
  assert.ok(hot.plateTemperature>kettleCutout);
  assert.equal(createKettle({waterMass:40,heaterOn:true}).heatMode,'low');
});

test('the clock stops at disconnection, zero output and partway through a cut-out step', () => {
  const legacy = createKettle({ waterMass:100, waterTemperature:42, heaterOn:true });
  assert.equal(legacy.potTemperature,42);
  assert.equal(legacy.poweredSeconds,0);
  const on = stepKettle(legacy, true, 10);
  assert.ok(Math.abs(on.poweredSeconds-10) < 1e-9);
  assert.equal(stepKettle(on,true,60,false).poweredSeconds,on.poweredSeconds);
  assert.equal(stepKettle({...on,power:0},true,60).poweredSeconds,on.poweredSeconds);
  const near = createKettle({ waterMass:0, waterTemperature:20, plateTemperature:84.99, heaterOn:true, power:100 });
  const tripped = stepKettle(near,false,.1);
  assert.ok(tripped.cutoutTripped && tripped.poweredSeconds > 0 && tripped.poweredSeconds < .1);
  assert.equal(stepKettle(tripped,false,20).poweredSeconds,tripped.poweredSeconds);
});

test('cold start includes plate and vessel warm-up before the water reaches a boil', () => {
  const kettle = createKettle({ waterMass:250, waterTemperature:20, heaterOn:true, power:100, heatMode:'boil' });
  const firstMinute = stepKettle(kettle,true,60);
  assert.ok(firstMinute.waterTemperature > 25 && firstMinute.waterTemperature < 30);
  assert.ok(firstMinute.plateTemperature > firstMinute.potTemperature && firstMinute.potTemperature > firstMinute.waterTemperature);
  const split = stepKettle(stepKettle(kettle,true,20),true,40);
  assert.ok(Math.abs(firstMinute.waterTemperature - split.waterTemperature) < 1e-7);
  assert.ok(stepKettle(kettle,true,270).waterTemperature < 100);
  assert.equal(stepKettle(kettle,true,370).waterTemperature,100);
});

test('an uncovered warm surface loses both liquid mass and its latent heat even with power off', () => {
  const s = createKettle({ waterMass:100, waterTemperature:80, potTemperature:80 });
  const dt = .05;
  const closed = stepKettle(s,false,dt), open = stepKettle(s,false,dt,false,true);
  assert.equal(closed.waterMass,100);
  assert.ok(open.waterTemperature < closed.waterTemperature && open.waterMass < closed.waterMass);
  assert.ok(Math.abs(open.waterMass+open.evaporatedMass-100) < 1e-10);
  const energy = v => v.waterMass * 4.184 * v.waterTemperature + potHeatCapacity * v.potTemperature;
  const escaped = open.evaporatedMass * (4.184 * 80 + 2501 + (waterVaporizationHeat-2501)*.8);
  assert.ok(Math.abs(energy(closed) - energy(open) - escaped) < 1e-8);
});
