import { iceFusionHeat, liquidWaterHeatCapacity } from './water-ice-mixture.js';
import { waterVolume } from './water-density.js';

const room = 20;
const iceCapacity = 2.09; // J/(g·K)
const plateCapacity = 75; // J/K, effective metal plate and its local thermal mass
const plateContact = 6; // W/K between plate and beaker base
export const emptyBeakerMass = 48; // g
const beakerCapacity = emptyBeakerMass * .84; // J/K, glass
const waterContact = 18; // W/K between glass and sample
const plateAmbient = .45;
const sampleAmbient = .09;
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
  const maxStep = mass > 0 ? Math.min(.2, mass * iceCapacity / (2 * waterContact)) : .2;
  const steps = Math.ceil(seconds / maxStep);
  const dt = seconds / steps;
  for (let i = 0; i < steps; i++) {
    const { temperature } = measureFreezingSample({ mass, energy });
    const fromCold = dock === 'ice' ? plateContact * (coldPlate - glassTemperature) : 0;
    const fromHot = dock === 'water' ? plateContact * (hotPlate - glassTemperature) : 0;
    const glassToSample = mass ? waterContact * (glassTemperature - temperature) : 0;
    // Thermostatically limited refrigeration and resistive heating. Power
    // is an energy flow in W. Switching it off leaves the plate temperature intact.
    const refrigeration = coldOn ? clamp((-18 - coldPlate) * 12, -1.2 * clamp(coldPower, 0, 100), 0) : 0;
    const heating = hotOn ? clamp((65 - hotPlate) * 8, 0, clamp(hotPower, 0, 100)) : 0;
    coldPlate += dt * (refrigeration - fromCold + plateAmbient * (room - coldPlate)) / plateCapacity;
    hotPlate += dt * (heating - fromHot + plateAmbient * (room - hotPlate)) / plateCapacity;
    glassTemperature += dt * (fromCold + fromHot - glassToSample + .05 * (room - glassTemperature)) / beakerCapacity;
    if (mass) energy += dt * (glassToSample + sampleAmbient * (room - temperature));
  }
  return { mass, energy, coldPlate, hotPlate, glassTemperature };
}
