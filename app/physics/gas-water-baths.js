import { advanceCylinder, createCylinderState, readCylinder } from './gas-cylinder.js';
import { waterDensity, waterVolume } from './water-density.js';

export const sourceTemperatures = { cold: 4, warm: 55 };
export const waterBathIds = Object.keys(sourceTemperatures);
export const sourceMass = 260; // g of preconditioned water in each insulated dispenser
export const basinFloor = -1.226;
const roomTemp = 20;
const specificHeat = 4.184; // J/(g K)
const tubHeatCapacity = 12; // J/K in the thin metal lining
// Effective air convection and radiation at the free surface and basin walls.
const roomConductance = .16; // W/K for this open basin near room temperature
const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
const valid = (n, fallback) => Number.isFinite(n) ? n : fallback;

export function initWaterBaths(value = {}) {
  const legacy = !value.waterBaths && (value.bath || value.thermalObservations?.length);
  const bowls = {};
  for (const id of waterBathIds) {
    const saved = value.waterBaths?.[id];
    const mass = clamp(valid(saved?.mass, legacy ? sourceMass : 0), 0, sourceMass);
    bowls[id] = { mass, temp: clamp(valid(saved?.temp, legacy ? sourceTemperatures[id] : roomTemp), 0, 100),
      open: Boolean(saved?.open && mass < sourceMass) };
  }
  return { bowls, cylinder: createCylinderState({ temp: value.airTemp ?? roomTemp, snapshot: value.cylinderState }) };
}

// Water rises in the annular space around the inserted cylinder foot. Values
// are in GLB coordinates; 470 mL would fill .64 units in an empty tub.
export function bathGeometry(bowl, footY) {
  const freeDepth = .64 * waterVolume(bowl.mass, bowl.temp) / 470;
  const foot = Math.max(0, footY - basinFloor);
  const relativeArea = .35;
  const depth = freeDepth + relativeArea * Math.max(0, freeDepth - foot) / (1 - relativeArea);
  // Overflow is prevented by the amount stored in the dispenser and tub size.
  const surface = basinFloor + depth;
  const wetHeight = surface - footY;
  // GlassShell starts .332 above the base foot and is 2.07 high in the GLB.
  return { surface, contact: clamp(wetHeight / .49, 0, 1),
    baseWet: clamp(wetHeight / .332, 0, 1), wallWet: clamp((wetHeight - .332) / 2.07, 0, 1) };
}

function cylinderControls(bowls, pose) {
  const bowl = bowls[pose.id];
  if (!bowl || bowl.mass <= 0) return { onPlate: false, bathContact: 0 };
  const { contact, baseWet, wallWet } = bathGeometry(bowl, pose.footY);
  return { onPlate: false, bathTemp: bowl.temp, bathContact: contact, baseWet, wallWet };
}

export function bathReading(state, pose) {
  const controls = cylinderControls(state.bowls, pose);
  return { ...readCylinder(state.cylinder, controls), immersion: controls.bathContact };
}

export function advanceWaterBaths(state, pose, seconds) {
  if (!(seconds > 0) || !Number.isFinite(seconds)) return state;
  const count = Math.max(1, Math.ceil(seconds / .035));
  const dt = seconds / count;
  let { cylinder } = state;
  const bowls = Object.fromEntries(waterBathIds.map(id => [id, { ...state.bowls[id] }]));
  for (let i = 0; i < count; i++) {
    for (const id of waterBathIds) {
      const bowl = bowls[id];
      const remaining = sourceMass - bowl.mass;
      // Gravity-fed tap: discharge coefficient × outlet area × sqrt(2gh).
      const sourceDensity = waterDensity(sourceTemperatures[id]);
      const head = 18 * (remaining / sourceDensity) / 260; // cm; 260 mL fills 18 cm
      const flow = .62 * .70 * Math.sqrt(2 * 981 * head); // mL/s
      const incoming = bowl.open ? Math.min(remaining, sourceDensity * flow * dt) : 0;
      const capacity = specificHeat * bowl.mass + tubHeatCapacity;
      const energy = capacity * bowl.temp + specificHeat * incoming * sourceTemperatures[id]
        + roomConductance * (roomTemp - bowl.temp) * dt;
      bowl.mass += incoming;
      bowl.temp = energy / (specificHeat * bowl.mass + tubHeatCapacity);
      if (bowl.mass >= sourceMass) bowl.open = false;
    }
    const controls = cylinderControls(bowls, pose);
    const bowl = bowls[pose.id];
    const capacity = controls.bathContact > 0 ? specificHeat * bowl.mass + tubHeatCapacity : Infinity;
    const next = advanceCylinder(cylinder, controls, dt, capacity);
    cylinder = next.cylinder;
    if (controls.bathContact > 0) bowl.temp = next.bathTemp;
  }
  return { cylinder, bowls };
}
