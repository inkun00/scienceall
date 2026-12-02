import { liquidWaterHeatCapacity } from './water-ice-mixture.js';

// Vented vessel at 1 atm, temperatures in °C. Each node stores its own energy.
export const kettleCapacity = 250; // g
export const kettleRoom = 20;
export const kettleRating = 600; // W
export const kettleCutout = 85;
export const kettleHighCutout = 165;
export const kettleBoilingPoint = 100;
export const waterVaporizationHeat = 2257; // J/g
// IKA Plate specifies 600 W and a 135 mm aluminium plate. The 18 mm effective
// heated thickness, vessel mass and conductances below are apparatus assumptions.
// Manufacturer: https://www.ika.com/en/Products-LabEq/Magnetic-Stirrers-pg188/IKA-Plate-Package-10003302/Technical-Data-cptd.html
export const plateHeatCapacity = Math.PI * .0675 ** 2 * .018 * 2700 * 900; // J/K
export const emptyKettleMass = .14; // kg of stainless steel
export const potHeatCapacity = emptyKettleMass * 500; // J/K
const plateToPot = 17; // W/K, flat metal-to-metal contact
const baseRadius = .037; // m, interior of the 250 mL pot
const baseArea = Math.PI * baseRadius ** 2;
const plateToRoom = 1.1; // W/K, frame and exposed plate, convection and radiation lumped together
const potToRoom = .27; // W/K, sides and lid
const clamp = (n, low, high) => Math.max(low, Math.min(high, n));
const finite = (n, fallback) => Number.isFinite(n) ? n : fallback;

export function createKettle(saved, before = 15) {
  const waterMass = clamp(finite(saved?.waterMass, kettleCapacity), 0, kettleCapacity);
  const oldTemperature = finite(saved?.waterTemperature, finite(before, 15));
  const potTemperature = clamp(finite(saved?.potTemperature, oldTemperature), 0, kettleHighCutout);
  return {
    waterMass, potTemperature,
    waterTemperature: waterMass > 0 ? clamp(oldTemperature, 0, kettleBoilingPoint) : potTemperature,
    plateTemperature: clamp(finite(saved?.plateTemperature, kettleRoom), 0, kettleHighCutout),
    heaterOn: saved?.heaterOn === true,
    power: clamp(finite(saved?.power, 75), 0, 100),
    heatMode: saved?.heatMode === 'boil' ? 'boil' : 'low',
    evaporatedMass: Math.max(0, finite(saved?.evaporatedMass, 0)),
    cutoutTripped: saved?.cutoutTripped === true,
    poweredSeconds: Math.max(0, finite(saved?.poweredSeconds, 0)),
  };
}

// Effective wetted area of a cylindrical pot, with a diminishing footprint
// for the last film/drops (< 1 mm depth). Near boiling, nucleation increases
// heat transfer. These coefficients approximate a well-mixed bulk liquid.
function wallToWater(mass, wall, water) {
  const volume = mass * 1e-6; // m³, approximate for the heat transfer area only
  const bottom = baseArea * Math.min(1, (volume / (baseArea * .001)) ** (2 / 3));
  const wetArea = bottom + 2 * volume / baseRadius;
  const h = 350 + 160 * Math.cbrt(Math.abs(wall - water));
  const superheat = Math.max(0, wall - kettleBoilingPoint);
  const boiling = bottom * 75 * superheat ** 3; // W
  return wetArea * h * (wall - water) + boiling;
}

// NIST/IAPWS saturated vapour densities in g/m³ at 0, 10, ... 100 °C.
// https://tsapps.nist.gov/publication/get_pdf.cfm?pub_id=906704
const saturatedDensity = [4.85, 9.40, 17.31, 30.42, 51.18, 83.14, 130.43, 198.43, 293.67, 423.89, 598.16];
function openSurfaceEvaporation(mass, temperature, dt) {
  const interval = Math.min(9, Math.floor(temperature / 10));
  const fraction = temperature / 10 - interval;
  const density = saturatedDensity[interval] + fraction * (saturatedDensity[interval + 1] - saturatedDensity[interval]);
  const ambientDensity = .5 * saturatedDensity[2]; // 50% RH, 20 °C
  const area = baseArea * Math.min(1, (mass * 1e-6 / (.001 * baseArea)) ** (2 / 3));
  const flux = .003 * area * Math.max(0, density - ambientDensity); // g/s, still-air coefficient in m/s
  const latent = 2501 + (waterVaporizationHeat - 2501) * temperature / 100;
  // Sensible energy available before the liquid reaches the room-air dew point.
  const available = liquidWaterHeatCapacity * Math.max(0, temperature - 9.3);
  const removed = Math.min(flux * dt, mass * available / (latent + available));
  return { removed, latent };
}

export function stepKettle(state, onPlate, seconds, connected = true, lidOpen = false) {
  if (!(seconds > 0) || !Number.isFinite(seconds)) return state;
  let { waterMass, waterTemperature, plateTemperature, heaterOn } = state;
  let potTemperature = state.potTemperature ?? waterTemperature;
  let evaporatedMass = state.evaporatedMass ?? 0, cutoutTripped = state.cutoutTripped ?? false;
  let poweredSeconds = state.poweredSeconds ?? 0;
  const power = connected ? state.power / 100 * kettleRating : 0;
  const threshold = state.heatMode === 'boil' ? kettleHighCutout : kettleCutout;
  const count = Math.ceil(seconds / .1);
  const dt = seconds / count;
  for (let i = 0; i < count; i++) {
    const fromPlate = onPlate ? plateToPot * (plateTemperature - potTemperature) * dt : 0;
    const leavingPlate = fromPlate + plateToRoom * (plateTemperature - kettleRoom) * dt;
    let electrical = heaterOn ? power * dt : 0;
    if (heaterOn && connected) {
      if (plateTemperature >= threshold) {
        electrical = 0; heaterOn = false; cutoutTripped = true;
      } else if (electrical - leavingPlate >= (threshold - plateTemperature) * plateHeatCapacity) {
        const untilCutout = (threshold - plateTemperature) * plateHeatCapacity / (power - leavingPlate / dt);
        electrical = power * untilCutout;
        heaterOn = false; cutoutTripped = true;
      } else cutoutTripped = false;
    }
    if (power > 0) poweredSeconds += electrical / power;
    const wallAmbient = potToRoom * (potTemperature - kettleRoom) * dt;
    // Each interface passes the same joules out of one node and into the next.
    // Bound finite-step transfers by equilibration, including phase change, so
    // even a last drop or a refill into hot, dry metal cannot overshoot.
    let toWater = 0, vapor = 0;
    if (waterMass > 0) {
      if (lidOpen) {
        const { removed, latent } = openSurfaceEvaporation(waterMass, waterTemperature, dt);
        waterMass -= removed;
        waterTemperature -= removed * latent / (waterMass * liquidWaterHeatCapacity);
        evaporatedMass += removed;
      }
      const waterCapacity = waterMass * liquidWaterHeatCapacity;
      const limitSensible = (potTemperature - waterTemperature) / (1 / potHeatCapacity + 1 / waterCapacity);
      const toSaturation = (kettleBoilingPoint - waterTemperature) * waterCapacity;
      const rate = wallToWater(waterMass, potTemperature, waterTemperature);
      if (limitSensible > toSaturation) {
        const latent = Math.min(waterMass * waterVaporizationHeat, (potTemperature - kettleBoilingPoint) * potHeatCapacity - toSaturation);
        toWater = Math.min(rate * dt, toSaturation + latent);
      } else {
        toWater = clamp(rate * dt, Math.min(0, limitSensible), Math.max(0, limitSensible));
      }
      const sensible = Math.min(toSaturation, toWater);
      waterTemperature = sensible === toSaturation ? kettleBoilingPoint : waterTemperature + sensible / waterCapacity;
      vapor = Math.min(waterMass, (toWater - sensible) / waterVaporizationHeat);
      waterMass -= vapor;
      evaporatedMass += vapor;
    }
    plateTemperature += (electrical - leavingPlate) / plateHeatCapacity;
    potTemperature += (fromPlate - wallAmbient - toWater) / potHeatCapacity;
    if (!waterMass) waterTemperature = potTemperature;
  }
  return { ...state, waterMass, waterTemperature, potTemperature, plateTemperature, heaterOn, evaporatedMass, cutoutTripped, poweredSeconds };
}

export function kettleVaporRate(state) {
  if (state.waterMass <= 0 || state.waterTemperature < kettleBoilingPoint) return 0;
  return Math.max(0, wallToWater(state.waterMass, state.potTemperature ?? state.waterTemperature, state.waterTemperature)) / waterVaporizationHeat;
}

export function refillKettle(state, freshTemperature) {
  return addKettleWater({ ...state, waterMass: 0 }, freshTemperature, kettleCapacity);
}

export function addKettleWater(state, freshTemperature, requestedMass) {
  const added = clamp(requestedMass, 0, kettleCapacity - state.waterMass);
  if (!added) return state;
  const waterMass = added + state.waterMass;
  // Incoming water mixes with the liquid. The metal retains its old energy
  // and heats or cools the new contents during subsequent physical time.
  const waterTemperature = (state.waterMass * state.waterTemperature + added * freshTemperature) / waterMass;
  return { ...state, potTemperature: state.potTemperature ?? state.waterTemperature, waterMass, waterTemperature };
}
