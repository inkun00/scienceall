import test from 'node:test';
import assert from 'node:assert/strict';
import { latchStep, waterPhase, waterStep, saturation, vaporStep, dewPoint, condensationStep,
  collectorStep, ashFlight, volcanoStep, rockStep, seismicWave } from '../app/physics/magnet-water-geology.js';
import { DAY, YEAR, fungiStep, microbeStep, craterStep, planets, orbit, northSky, pondStep,
  climateRecord, forcing, carbonStep, impactStep, planStep } from '../app/physics/microbes-astronomy-climate.js';

function near(actual, expected, tolerance = 1e-8) {
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} differs from ${expected}`);
}
function advance(step, controls, count, dt, initial = {}) {
  let state = initial;
  for (let i = 0; i < count; i++) state = step(state, controls, dt);
  return state;
}
test('dipole separation, quadratic wind pressure and door release', () => {
  const c = { gap: 0, offset: 0, wind: 5, pull: 30, mode: 0 };
  const closed = latchStep({}, c, 1 / 60);
  near(closed.opening, 0);
  near(latchStep({}, { ...c, gap: 12 }, 0).magnetic, closed.magnetic / 16);
  near(latchStep({}, { ...c, wind: 10 }, 0).load, closed.load * 4);
  assert.ok(advance(latchStep, { ...c, mode: 1 }, 60, 1 / 60).opening > .1);
});
test('sealed piston plateaus, reversible energy and conserved mass', () => {
  for (const h of [-1e6, 0, 100, 333.5, 600, 751.9, 1200, 1e6]) {
    const s = waterPhase(h);
    near(s.ice + s.water + s.steam, 100);
  }
  near(waterPhase(-1e6).temperature, -15);
  near(waterPhase(333.5 / 2).ice, 50);
  near(waterPhase(333.5 / 2).temperature, 0);
  near(waterPhase(751.9 + 2257 / 2).temperature, 100);
  near(waterPhase(751.9 + 2257 / 2).steam, 50);
  near(waterPhase(1e6).temperature, 115);
  const warm = waterStep({}, { power: 1000 }, 80);
  near(waterStep(warm, { power: -1000 }, 80).energy, -31.5);
});
test('surface evaporation before bulk boiling and conserved water inventory', () => {
  const c = { temp: 22, humidity: 50, power: 1000 };
  assert.ok(saturation(30) > saturation(20));
  const cold = vaporStep({}, c, 1);
  assert.ok(cold.wet < 20 && !cold.bubbling);
  near(cold.beaker, 100);
  const hot = vaporStep(cold, c, 42);
  assert.ok(hot.bubbling && hot.beaker < 100);
  near(hot.beaker + hot.wet + hot.vapor, 120);
  near(vaporStep({}, { ...c, humidity: 100 }, 5).wet, 20);
});
test('dew point separates dry and wet external surfaces', () => {
  near(dewPoint(24, 100), 24);
  const dry = condensationStep({}, { humidity: 65, plate: 24 }, 10);
  const wet = condensationStep(dry, { humidity: 65, plate: 5 }, 10);
  near(dry.outside, 0);
  assert.ok(wet.outside > 0);
  near(wet.inside, dry.inside);
});
test('collector pinning, gravitational release and conservation', () => {
  const c = { base: 60, lid: 12, tilt: 0 };
  const flat = advance(collectorStep, c, 500, .02);
  assert.ok(flat.film > .025);
  near(flat.cup, 0);
  const sloped = advance(collectorStep, { ...c, tilt: 30 }, 500, .02, flat);
  assert.ok(sloped.cup > 0);
  near(sloped.pool + sloped.mist + sloped.film + sloped.drop + sloped.cup, 20);
});
test('eruption threshold, viscous flow and ballistic ash', () => {
  const c = { pump: 20, viscosity: 150, wind: 2 };
  assert.equal(volcanoStep({}, c, 1).vent, false);
  const erupted = advance(volcanoStep, c, 60, .1);
  assert.ok(erupted.vent && erupted.gas > 0);
  near(advance(volcanoStep, { ...c, viscosity: 300 }, 60, .1).lava, erupted.lava / 2);
  assert.ok(ashFlight(.5, 2).y > 0);
  near(ashFlight(10, 2).y, 0);
  assert.ok(ashFlight(10, 2).landed);
});
test('longer cooling yields larger grains and waves arrive P before S', () => {
  const fast = rockStep({}, { cooling: 3 }, 50000);
  const slow = rockStep({}, { cooling: .018 }, 50000);
  assert.ok(slow.grain > fast.grain && slow.temperature > fast.temperature);
  const onset = seismicWave(1, 18);
  near(onset.displacement, 0);
  assert.ok(onset.p < onset.s);
  assert.ok(Math.abs(seismicWave(3.06, 18).displacement) > .1);
  assert.ok(Math.abs(seismicWave(40, 18).displacement) < 1e-8);
});
test('fungal growth responds to moisture and optical focus', () => {
  const c = { temp: 22, humidity: 95, focus: 50, zoom: 400 };
  const moist = fungiStep({}, c, DAY);
  const dry = fungiStep({}, { ...c, humidity: 30, focus: 30 }, DAY);
  assert.ok(moist.coverage > dry.coverage && moist.height > dry.height);
  assert.ok(moist.sharpness > dry.sharpness);
});
test('fermentation, substrate consumption, BOD and hygiene measurements', () => {
  const c = { temp: 22, wash: 0 };
  const s = microbeStep({}, c, DAY);
  near(s.gas, (2 - s.sugar) * 2 / 180.16 * 24000);
  assert.ok(s.volume > 100 && s.organic < 50 && s.bod < 18);
  assert.ok(s.ph >= 4.5 && s.ph < 4.65);
  near(s.plankton + s.grazed, 10);
  near(s.surface, 1);
  assert.ok(microbeStep({}, { ...c, wash: 1 }, 21).surface < .01);
});
test('crater formation waits for impact then scales with kinetic energy', () => {
  const c = { mass: 1, speed: 4 };
  near(craterStep({}, c, .01).diameter, 0);
  const first = craterStep({}, c, 10);
  near(craterStep({}, { ...c, speed: 8 }, 10).diameter / first.diameter, 4 ** (1 / 3.4));
});
test('eight Kepler orbits and pointer stars rotating at 15 degrees/hour', () => {
  assert.equal(planets.length, 8);
  near(planets[4][2], 11.2);
  for (const [,a] of planets) {
    const s = orbit(a, 0);
    near(s.period ** 2, a ** 3);
    near(orbit(a, YEAR * s.period).x, a);
  }
  const [a,b] = northSky(3600);
  near(Math.atan2(b[1], b[0]), Math.PI / 12);
  near(b[0] + 5 * (b[0] - a[0]), 0);
  near(b[1] + 5 * (b[1] - a[1]), 0);
});
test('pond carbon budget closes across trophic transfer and restoration', () => {
  const c = { light: 90, water: 80, path: 1, bin: 1, bank: 1 };
  const s = advance(pondStep, c, 60, DAY);
  near(s.plant + s.animal + s.litter + s.respired, 52 + s.production);
  assert.ok(s.recycled > 0 && s.grazed > 0 && s.quality > .9);
  near(pondStep({}, { ...c, light: 0 }, DAY).production, 0);
});
test('completed 30-year windows exclude future records', () => {
  assert.equal(climateRecord(29 * 365 * DAY).average, null);
  near(climateRecord(30 * 365 * DAY).average, 12.6);
  assert.equal(climateRecord(59 * 365 * DAY).last, null);
  near(climateRecord(60 * 365 * DAY).last, 14.2);
});
test('log forcing, radiative lag and negative net carbon emissions', () => {
  near(forcing(280), 0);
  near(forcing(560), 5.35 * Math.log(2));
  const c = { cars: 6, plant: 15, forest: 1 };
  const s = carbonStep({}, c, YEAR);
  assert.ok(s.ppm > 280 && s.warming > 0 && s.warming < s.flux / 1.25);
  assert.ok(carbonStep(s, { ...c, forest: 25 }, YEAR).ppm < s.ppm);
});
test('warming raises evaporation and hot days, reduces depth and crop yield', () => {
  const cool = impactStep({}, { warming: 0, rain: 3 }, 30 * DAY);
  const warm = impactStep({}, { warming: 4, rain: 3 }, 30 * DAY);
  assert.ok(warm.hot > cool.hot && warm.evaporation > cool.evaporation);
  assert.ok(warm.depth < cool.depth && warm.yieldIndex < cool.yieldIndex);
});
test('metered power savings and shade radiation', () => {
  const bright = planStep({}, { lightOff: 0, deviceOff: 0, shade: 0 }, 3600);
  const shaded = planStep({}, { lightOff: 1, deviceOff: 1, shade: 1 }, 3600);
  near(shaded.kwh, .2);
  near(shaded.co2, .084);
  assert.ok(shaded.radiant < bright.radiant);
});
