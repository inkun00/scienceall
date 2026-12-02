import { liquidWaterHeatCapacity } from './water-ice-mixture.js';

// An open, well-mixed kettle at 1 atm. Water and the metal pot are in
// thermal equilibrium; the hotplate has a separate temperature and inertia.
export const kettleCapacity = 250; // g
export const kettleRoom = 20;
export const kettleRating = 600; // W
export const kettleCutout = 85; // °C, low-range plate cut-out
export const kettleHighCutout = 165; // °C, this appliance's upper plate cut-out
export const kettleBoilingPoint = 100; // °C, rounded for 101.325 kPa
export const waterVaporizationHeat = 2257; // J/g at the normal boiling point
const potHeatCapacity = 30; // J/K
const plateHeatCapacity = 75; // J/K
const plateToPot = 22; // W/K in contact
const plateToAir = 1.5; // W/K
const potToAir = .65; // W/K
const clamp = (n, low, high) => Math.max(low, Math.min(high, n));
const finite = (n, fallback) => Number.isFinite(n) ? n : fallback;

export function createKettle(saved, before = 15) {
  const waterMass = clamp(finite(saved?.waterMass, kettleCapacity), 0, kettleCapacity);
  return {
    waterMass,
    // For an empty kettle this field is solely the temperature of its metal.
    waterTemperature: clamp(finite(saved?.waterTemperature, finite(before, 15)), 0, waterMass > 0 ? kettleBoilingPoint : kettleHighCutout),
    plateTemperature: clamp(finite(saved?.plateTemperature, kettleRoom), 0, kettleHighCutout),
    heaterOn: saved?.heaterOn === true,
    power: clamp(finite(saved?.power, 75), 0, 100),
    heatMode: saved?.heatMode === 'boil' ? 'boil' : 'low',
    evaporatedMass: Math.max(0, finite(saved?.evaporatedMass, 0)),
    cutoutTripped: saved?.cutoutTripped === true,
  };
}

// Spend heat on reaching saturation, then on phase change. After the final
// drop evaporates, the remaining heat of this step goes into the bare metal.
function heatContents(mass, temperature, heat) {
  const capacity = mass * liquidWaterHeatCapacity + potHeatCapacity;
  const excess = heat - (kettleBoilingPoint - temperature) * capacity;
  if (mass === 0 || excess <= 0) return { mass, temperature: temperature + heat / capacity, vapor: 0 };
  const vapor = Math.min(mass, excess / waterVaporizationHeat);
  return { mass: mass - vapor, vapor, temperature: vapor < mass ? kettleBoilingPoint
    : kettleBoilingPoint + (excess - vapor * waterVaporizationHeat) / potHeatCapacity };
}

export function stepKettle(state, onPlate, seconds, connected = true) {
  if (!(seconds > 0) || !Number.isFinite(seconds)) return state;
  const dtTotal = Math.min(seconds, 600);
  const count = Math.ceil(dtTotal / .05);
  const dt = dtTotal / count;
  let { waterMass, waterTemperature, plateTemperature, heaterOn } = state;
  let evaporatedMass = state.evaporatedMass ?? 0, cutoutTripped = state.cutoutTripped ?? false;
  const power = connected ? state.power / 100 * kettleRating : 0;
  const threshold = state.heatMode === 'boil' ? kettleHighCutout : kettleCutout;
  for (let i = 0; i < count; i++) {
    const intoPot = onPlate ? plateToPot * (plateTemperature - waterTemperature) * dt : 0;
    const leavingPlate = intoPot + plateToAir * (plateTemperature - kettleRoom) * dt;
    let electrical = heaterOn ? power * dt : 0;
    if (heaterOn && connected) {
      if (plateTemperature >= threshold) {
        electrical = 0; heaterOn = false; cutoutTripped = true;
      } else if (electrical - leavingPlate >= (threshold - plateTemperature) * plateHeatCapacity) {
        // Only the electric energy up to switch opening is deposited; residual
        // heat can still flow in either direction after the contacts open.
        electrical = Math.max(0, (threshold - plateTemperature) * plateHeatCapacity + leavingPlate);
        heaterOn = false; cutoutTripped = true;
      } else cutoutTripped = false;
    }
    plateTemperature += (electrical - leavingPlate) / plateHeatCapacity;
    const heat = intoPot + potToAir * (kettleRoom - waterTemperature) * dt;
    const contents = heatContents(waterMass, waterTemperature, heat);
    waterMass = contents.mass;
    waterTemperature = contents.temperature;
    evaporatedMass += contents.vapor;
  }
  return { ...state, waterMass, waterTemperature, plateTemperature, heaterOn, evaporatedMass, cutoutTripped };
}

export function kettleVaporRate(state, onPlate) {
  if (!onPlate || state.waterMass <= 0 || state.waterTemperature < kettleBoilingPoint) return 0;
  const netHeat = plateToPot * (state.plateTemperature - kettleBoilingPoint) - potToAir * (kettleBoilingPoint - kettleRoom);
  return Math.max(0, netHeat) / waterVaporizationHeat;
}

export function refillKettle(state, freshTemperature) {
  return addKettleWater({ ...state, waterMass: 0 }, freshTemperature, kettleCapacity);
}

export function addKettleWater(state, freshTemperature, requestedMass) {
  const added = clamp(requestedMass, 0, kettleCapacity - state.waterMass);
  if (!added) return state;
  const mass = added + state.waterMass;
  const initialCapacity = potHeatCapacity + state.waterMass * liquidWaterHeatCapacity;
  const incoming = added * liquidWaterHeatCapacity;
  const sensible = initialCapacity * state.waterTemperature + incoming * freshTemperature;
  const mixture = heatContents(mass, 0, sensible);
  return { ...state, waterMass: mixture.mass, waterTemperature: mixture.temperature,
    evaporatedMass: (state.evaporatedMass ?? 0) + mixture.vapor };
}
