import { iceFusionHeat, liquidWaterHeatCapacity } from './water-ice-mixture.js';
import { waterVolume } from './water-density.js';

const room = 20;
const iceCapacity = 2.09; // J/(g·K)
// Model dimensions: each aluminium plate is 100 mm square and 8 mm thick.
const plateCapacity = .1 * .1 * .008 * 2700 * 900; // J/K
const baseArea = Math.PI * .023 ** 2; // m², 46 mm beaker base
// Dry interface plus a 1.5 mm borosilicate bottom in series. Glass
// conductivity (1.2 W/(m K)): https://www.schott.com/en-us/products/duran-p1000368
const plateContact = baseArea / (1 / 1500 + .0015 / 1.2); // W/K
export const emptyBeakerMass = 48; // g
const beakerCapacity = emptyBeakerMass * .84; // J/K, glass
const plateAmbient = .24; // W/K, exposed plate and supports
const sampleAmbient = .09;
// Full-power TEC-12706 family performance reference at nominal hot-side
// temperature: Qmax 49.63 W at zero lift; zero cooling at 66 K lift.
// https://www.tecooler.com/en/products/tec.cp.html
const maximumCooling = 49.63;
const maximumLift = 66;
const sinkTemperature = 25; // °C, assumed fan-cooled hot side during operation
const initialWaterEnergy = iceFusionHeat + liquidWaterHeatCapacity * room;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export function createFreezingSample(mass = 100, phase = 'water', saved) {
  const sampleMass = clamp(Number.isFinite(mass) ? mass : 100, 0, 120);
  const energy = Number.isFinite(saved?.energy) && saved.mass === sampleMass ? saved.energy
    : phase === 'ice' ? -5 * sampleMass * iceCapacity : initialWaterEnergy * sampleMass;
  return {
    mass: sampleMass,
    energy,
    glassTemperature: Number.isFinite(saved?.glassTemperature) ? saved.glassTemperature
      : measureFreezingSample({ mass: sampleMass, energy }).temperature ?? room,
    coldPlate: Number.isFinite(saved?.coldPlate) ? saved.coldPlate : room,
    hotPlate: Number.isFinite(saved?.hotPlate) ? saved.hotPlate : room,
  };
}

export function measureFreezingSample({ mass, energy }) {
  if (!mass) return { ice: 0, liquid: 0, temperature: null, volume: 0, phase: 'empty' };
  const liquid = clamp(energy / iceFusionHeat, 0, mass);
  const ice = mass - liquid;
  const temperature = energy < 0 ? energy / (mass * iceCapacity)
    : energy > mass * iceFusionHeat ? (energy - mass * iceFusionHeat) / (mass * liquidWaterHeatCapacity) : 0;
  return { ice, liquid, temperature, volume: ice / .917 + waterVolume(liquid, temperature), phase: ice === 0 ? 'water' : liquid === 0 ? 'ice' : 'mixed' };
}

export function resizeWaterSample(state, mass) {
  mass = clamp(mass, 0, 120);
  const difference = mass - state.mass;
  if (!difference) return state;
  // Added water comes from the room-temperature supply. Removals carry
  // away the corresponding share of the well-mixed liquid's enthalpy.
  const energy = difference > 0 ? state.energy + difference * initialWaterEnergy : state.energy * mass / state.mass;
  return { ...state, mass, energy };
}

export function stepFreezingSample(sample, { dock, coldOn, hotOn, coldPower = 100, hotPower = 100 }, seconds) {
  if (!Number.isFinite(seconds) || seconds <= 0) return sample;
  let { mass, energy, coldPlate, hotPlate } = sample;
  let glassTemperature = sample.glassTemperature ?? measureFreezingSample(sample).temperature ?? room;
  const steps = Math.ceil(seconds / .2);
  const dt = seconds / steps;
  for (let i = 0; i < steps; i++) {
    const { temperature, liquid, ice } = measureFreezingSample({ mass, energy });
    const fromCold = dock === 'ice' ? plateContact * (coldPlate - glassTemperature) : 0;
    const fromHot = dock === 'water' ? plateContact * (hotPlate - glassTemperature) : 0;
    // The lumped glass wall contacts both the base and the filled sides.
    // Ice adds a conduction resistance with characteristic length V_ice/A.
    const iceVolume = ice * .001 / 917; // m³
    const sampleVolume = liquid * 1e-6 + iceVolume;
    const wetArea = Math.min(baseArea, sampleVolume / .001) + 2 * sampleVolume / .023;
    const waterContact = wetArea ? wetArea / (1 / 450 + iceVolume / (2.2 * wetArea)) : 0;
    const glassToSample = waterContact * (glassTemperature - temperature);
    // Thermostatically limited refrigeration and resistive heating. Power
    // is an energy flow in W. Switching it off leaves the plate temperature intact.
    const capacity = maximumCooling * clamp(1 - (sinkTemperature - coldPlate) / maximumLift, 0, 1);
    const refrigeration = coldOn ? -Math.min(capacity * clamp(coldPower, 0, 100) / 100, Math.max(0, (coldPlate + 18) * 12)) : 0;
    const heating = hotOn ? clamp((65 - hotPlate) * 8, 0, clamp(hotPower, 0, 100)) : 0;
    coldPlate += dt * (refrigeration - fromCold + plateAmbient * (room - coldPlate)) / plateCapacity;
    hotPlate += dt * (heating - fromHot + plateAmbient * (room - hotPlate)) / plateCapacity;
    glassTemperature += dt * (fromCold + fromHot - glassToSample + .05 * (room - glassTemperature)) / beakerCapacity;
    if (mass) {
      const exposed = Math.min(1, mass * 1e-6 / (.001 * baseArea));
      energy += dt * (glassToSample + exposed * sampleAmbient * (room - temperature));
    }
  }
  return { mass, energy, coldPlate, hotPlate, glassTemperature };
}
